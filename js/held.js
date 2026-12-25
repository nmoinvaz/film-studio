// Held: things people hold and play with, sized from life, as three.js meshes that know their own shape and how a hand
// takes them. Each goes straight to grip.js, which fits the hand to it.
//
//   const mug = Held.mug(THREE), hold = Grip.thing(THREE, rig, { side: 'r', ...mug.grip });
//   scene.add(mug.mesh); ...pose the arm...; hold.wear(); mug.mesh.matrix.copy(hold.at());
//
//   Held.mug(THREE, { r, tall, color })   a mug by its handle, three fingers through it. Its origin is the middle of its foot, y up
//     and the handle along x. pour(tilt) keeps the coffee level as the mug leans, given its matrix, and rim(angle) is a point
//     on its lip, angle round from the handle.
//   Held.scissors(THREE, { color })   two levers, fingers and thumb, for Grip.scissors, which returns a matrix for each. They
//     turn on the origin with the blades along y.
//   Held.ball(THREE, kind)    'basketball', 'soccer', 'baseball', 'golf' or 'football', whose points are along y. r is its radius
//   Held.bat(THREE), Held.club(THREE)   along y from the hands at the origin to the end that hits. head is that end's place
//
// Each has mesh, whose matrix is set by hand, grip, the shape and the hold for Grip.thing, and dist(p), how far a point in its own
// space is outside it, in metres and below 0 within.
const Held = (function () {
  'use strict';
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  // how far a point is from a bent rod
  const rod = (path, r) => { const L = path.map(p => [p[0], p[1], p[2] || 0]); return p => { let d = Infinity; for (let i = 0; i + 1 < L.length; i++) { const a = L[i], b = L[i + 1], e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [p.x - a[0], p.y - a[1], p.z - a[2]], k = clamp((v[0] * e[0] + v[1] * e[1] + v[2] * e[2]) / (e[0] ** 2 + e[1] ** 2 + e[2] ** 2 || 1)); d = Math.min(d, Math.hypot(v[0] - e[0] * k, v[1] - e[1] * k, v[2] - e[2] * k)); } return d - r; }; };
  const ellipsoid = (rx, ry) => p => { const a = Math.hypot(p.x / rx, p.y / ry, p.z / rx), b = Math.hypot(p.x / rx ** 2, p.y / ry ** 2, p.z / rx ** 2); return b < 1e-9 ? -Math.min(rx, ry) : a * (a - 1) / b; };
  const solid = (THREE, geo, o) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial(o)); m.castShadow = m.receiveShadow = true; return m; };
  const group = (THREE, ...parts) => { const g = new THREE.Group(); g.add(...parts); g.matrixAutoUpdate = false; return g; };
  // across the palm from the heel of the hand to the first finger, as a handle lies in it, slant more along the fingers
  const across = (r, slant = 0) => ({ THREE, f, n, wp, flesh }) => { const i = wp('index_01'), q = wp('pinky_01'), y = i.clone().addScaledVector(f, -0.012).sub(q.clone().addScaledVector(f, -0.03)).normalize().addScaledVector(f, slant).normalize(), x = n.clone().addScaledVector(y, -n.dot(y)).normalize(); return basis(THREE, x, y, i.lerp(q, 0.5).addScaledVector(f, -0.02).addScaledVector(n, 1.75 * flesh + r)); };
  const basis = (THREE, x, y, at) => new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)).setPosition(at);
  // the thumb round the far side of a handle, just past the first finger
  const over = r => ({ THREE, m, wp, flesh }) => { const [x, y, z, o] = [0, 0, 0, 0].map(() => new THREE.Vector3()); o.setFromMatrixPosition(m); m.extractBasis(x, y, z); const up = wp('index_02').sub(o).dot(y) + 2.1 * flesh; return o.addScaledVector(y, up).addScaledVector(x, r + flesh); };
  const bar = (r, dist, slant) => ({ dist, lay: across(r, slant), thumb: over(r), from: [1.0, 1.3, 0.8] });

  function mug(THREE, { r = 0.041, tall = 0.1, reach = 0.033, foot = 0.06, color = '#e9e4da' } = {}) {
    const t = 0.0055, top = tall * 0.83, low = tall * foot, path = [[r - 0.002, top], [r + reach * 0.62, top], [r + reach * 0.93, top - 0.006], [r + reach, top - 0.017], [r + reach, low + 0.02], [r + reach * 0.9, low + 0.008], [r + reach * 0.55, low], [r - 0.002, low]], handle = rod(path, t);
    const wall = p => { const a = Math.hypot(p.x, p.z) - r, b = Math.max(-p.y, p.y - tall); return Math.hypot(Math.max(0, a), Math.max(0, b)) + Math.min(0, Math.max(a, b)); }, dist = p => Math.min(wall(p), handle(p));
    const cup = solid(THREE, new THREE.LatheGeometry([[0, 0], [r - 0.004, 0], [r - 0.0006, 0.004], [r, 0.012], [r, tall - 0.001], [r - 0.0014, tall], [r - 0.003, tall - 0.001], [r - 0.0032, 0.008], [0, 0.006]].map(q => new THREE.Vector2(...q)), 72), { color, roughness: 0.28, side: THREE.DoubleSide });
    const ear = solid(THREE, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'centripetal'), 60, t, 14), { color, roughness: 0.28 });
    const coffee = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshStandardMaterial({ color: '#2b1508', roughness: 0.12 })), g = group(THREE, cup, ear, coffee); coffee.matrixAutoUpdate = false;
    // the coffee's top is flat to the world, and an oval in a leaning mug. It drops as the mug leans, so none crosses the lip
    const pour = (m, full = 0.82) => { const up = new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion().setFromRotationMatrix(m).invert()), a = Math.min(1.1, Math.acos(clamp(up.y, -1, 1))), in1 = r - 0.0034, way = new THREE.Vector3(up.x, 0, up.z); if (way.lengthSq() < 1e-8) way.set(1, 0, 0); way.normalize(); const n = new THREE.Vector3(0, Math.cos(a), 0).addScaledVector(way, Math.sin(a)), h = Math.min(tall * full, tall - 0.004 - in1 * Math.tan(a)), X = way.clone().multiplyScalar(Math.cos(a)).setY(-Math.sin(a)), Z = X.clone().cross(n).negate(); coffee.matrix.makeBasis(X.multiplyScalar(in1 / Math.cos(a)), Z.multiplyScalar(in1), n).setPosition(0, Math.max(0.012, h), 0); return h; };
    pour(new THREE.Matrix4());
    const lay = ({ f, t: y, n, wp, flesh }) => { const k = wp('middle_01'), far = Math.min(...['index', 'middle', 'ring'].map(q => wp(`${q}_02`).sub(k).dot(f))), x = f.clone().negate(), bar1 = k.clone().addScaledVector(f, far - flesh - t).addScaledVector(n, 1.2 * flesh + t); return basis(THREE, x, y, bar1.addScaledVector(x, -(r + reach)).addScaledVector(y, -(top + low) / 2 + 0.001)); };
    const thumb = ({ m, flesh }) => new THREE.Vector3(r + reach * 0.5, top + t + flesh, 0).applyMatrix4(m);
    return { mesh: g, dist, r, tall, pour, rim: a => new THREE.Vector3(Math.cos(a) * r, tall, Math.sin(a) * r), grip: { dist, lay, thumb, from: { index: [0.1, 1.5, 1.0], middle: [0.2, 1.5, 1.0], ring: [0.2, 1.5, 1.0], pinky: [0.6, 1.3, 0.8] } } };
  }

  // the two levers' middle lines. The loops are ovals: middle, half widths, and how far their long way leans from the blades
  const SHEARS = { thick: 0.0034, blade: 0.098, fingers: { loop: [-0.0205, -0.09], half: [0.0152, 0.0245], lean: 0.18 }, thumb: { loop: [0.0315, -0.084], half: [0.021, 0.025], lean: -0.15 } };
  const loop = ({ loop: [x, y], half: [a, b], lean }, n = 28) => Array.from({ length: n + 1 }, (_, i) => { const q = i / n * 2 * Math.PI, u = a * Math.cos(q), v = b * Math.sin(q); return [x + u * Math.cos(lean) + v * Math.sin(lean), y - u * Math.sin(lean) + v * Math.cos(lean)]; });
  const shank = ({ loop: [x, y], half: [a, b] }) => [[0, 0.004], [Math.sign(x) * 0.0065, -0.02], [x + Math.sign(-x) * a * 0.35, y + b * 0.93]];
  function scissors(THREE, { color = '#1f8f8a' } = {}) {
    const T = SHEARS, out = {}; for (const k of ['fingers', 'thumb']) {
      const S = T[k], way = Math.sign(S.loop[0]), tube = (path, closed) => solid(THREE, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path.map(([x, y]) => new THREE.Vector3(x, y, 0)), closed), 72, T.thick, 12, closed), { color, roughness: 0.4 });
      const s = new THREE.Shape(); [[-0.0068 * way, -0.012], [-0.0055 * way, 0.004], [-0.0012 * way, T.blade], [0.0012 * way, T.blade - 0.004], [0.0075 * way, 0.006], [0.0062 * way, -0.014]].forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y)); s.closePath();
      const steel = solid(THREE, new THREE.ExtrudeGeometry(s, { depth: 0.0013, bevelEnabled: true, bevelSize: 0.0004, bevelThickness: 0.0003, bevelSegments: 2 }), { color: '#c9ced6', roughness: 0.22, metalness: 0.75 }); steel.position.z = k === 'fingers' ? 0.0003 : -0.0019;
      const parts = [steel, tube(shank(S)), tube(loop(S).slice(0, -1), true)]; if (k === 'fingers') { const pin = solid(THREE, new THREE.CylinderGeometry(0.0038, 0.0038, 0.006, 24), { color: '#8d939c', roughness: 0.3, metalness: 0.8 }); pin.rotation.x = Math.PI / 2; parts.push(pin); }
      const a = rod(loop(S), T.thick), b = rod(shank(S), T.thick); out[k] = { mesh: group(THREE, ...parts), dist: p => Math.min(a(p), b(p)), loop: S.loop, lean: S.lean };
    }
    return { ...out, blade: T.blade, meshes: [out.fingers.mesh, out.thumb.mesh] };
  }

  // a ball's skin painted from the direction each point of it faces
  function skin(THREE, paint, w = 1024) { const c = document.createElement('canvas'), h = w / 2; c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const u = i / w * 2 * Math.PI, v = (j + 0.5) / h * Math.PI, q = paint(-Math.cos(u) * Math.sin(v), Math.cos(v), Math.sin(u) * Math.sin(v)); im.data.set([q[0], q[1], q[2], 255], (j * w + i) * 4); } g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * clamp(k)), line = (d, w, soft = 0.012) => 1 - clamp((Math.abs(d) - w) / soft);
  const PAINT = {
    basketball: () => (x, y, z) => mix([206, 98, 38], [34, 24, 22], Math.max(line(x, 0.012), line(y, 0.012), line(Math.abs(x) - 0.66 + 0.16 * (y * y - z * z), 0.012))),
    soccer: () => { const p = (1 + Math.sqrt(5)) / 2, V = [], L = Math.hypot(1, p); for (const a of [-1, 1]) for (const b of [-p, p]) V.push([0, a / L, b / L], [a / L, b / L, 0], [b / L, 0, a / L]); const F = []; for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) { const d = (a, b) => V[a][0] * V[b][0] + V[a][1] * V[b][1] + V[a][2] * V[b][2]; if (d(i, j) > 0.4 && d(j, k) > 0.4 && d(i, k) > 0.4) { const s = [0, 1, 2].map(q => V[i][q] + V[j][q] + V[k][q]), l = Math.hypot(...s); F.push(s.map(q => q / l)); } } return (x, y, z) => { const at = q => q[0] * x + q[1] * y + q[2] * z, five = Math.max(...V.map(at)), six = F.map(at).sort((a, b) => b - a), e = five - six[0] - 0.0255; return mix(mix([238, 238, 234], [28, 30, 36], e / 0.006), [120, 122, 126], 0.8 * Math.max(line(e, 0.003, 0.006), e < 0 ? line(six[0] - six[1], 0.003, 0.006) : 0)); }; },
    baseball: () => { const S = Array.from({ length: 260 }, (_, i) => { const t = i / 260 * 2 * Math.PI, a = 0.44, v = [Math.cos(t) + a * Math.cos(3 * t) * 0.6, Math.sin(t) - a * Math.sin(3 * t) * 0.6, 1.25 * Math.sin(2 * t) * 0.9], l = Math.hypot(...v); return v.map(q => q / l); }); return (x, y, z) => { let d = 9, at = 0; S.forEach((q, i) => { const e = Math.hypot(q[0] - x, q[1] - y, q[2] - z); if (e < d) { d = e; at = i; } }); return mix([240, 236, 226], [196, 30, 40], line(d - 0.055, 0.03, 0.02) * (at % 5 < 3 ? 1 : 0.1) + 0.35 * line(d, 0.004, 0.01)); }; },
    golf: () => () => [246, 246, 242],
    football: () => (x, y) => mix([128, 66, 34], [236, 232, 222], line(Math.abs(y) - 0.76, 0.045, 0.012)),
  }, SIZE = { basketball: 0.12, soccer: 0.11, baseball: 0.0368, golf: 0.0214, football: 0.085 };
  function ball(THREE, kind = 'basketball') {
    const r = SIZE[kind], long = kind === 'football' ? 0.14 : r, dist = long > r ? ellipsoid(r, long) : p => p.length() - r, m = solid(THREE, new THREE.SphereGeometry(r, 64, 48), { map: skin(THREE, PAINT[kind](), kind === 'golf' ? 8 : kind === 'baseball' ? 512 : 1024), roughness: kind === 'golf' ? 0.3 : 0.62 }), parts = [m];
    if (long > r) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / r, w = Math.hypot(p.getX(i), p.getZ(i)) || 1, k = r * (1 - Math.abs(y) ** 1.75) ** 0.9 / w; p.setXYZ(i, p.getX(i) * k, y * long, p.getZ(i) * k); } m.geometry.computeVertexNormals(); for (let i = -3; i <= 3; i++) { const b = solid(THREE, new THREE.BoxGeometry(0.022, 0.003, 0.0035), { color: '#ece8de', roughness: 0.7 }); b.position.set(0, i * 0.0125, r * (1 - Math.abs(i * 0.0125 / long) ** 1.75) ** 0.9 + 0.001); parts.push(b); } }
    const lay = ({ f, t, n, wp, flesh }) => { const small = r < 0.06, at = wp('middle_01').addScaledVector(f, small ? 0.034 : 0.02).addScaledVector(n, r + (small ? 1.6 : 1.5) * flesh); return basis(THREE, n.clone(), t.clone(), at); };
    return { mesh: group(THREE, ...parts), dist, r, long, grip: { dist, lay, from: r < 0.06 ? [0.4, 1.0, 0.6] : [0.2, 0.3, 0.2], spread: r < 0.06 ? 0.4 : 0.9, fan: 1 } };
  }

  // a round tool along y: its radius by its place, as [y, r] from the butt to the end
  const turned = P => { const at = y => { if (y <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (y <= P[i][0]) return P[i - 1][1] + (P[i][1] - P[i - 1][1]) * (y - P[i - 1][0]) / (P[i][0] - P[i - 1][0]); return P[P.length - 1][1]; }; return p => { const a = Math.hypot(p.x, p.z) - at(p.y), b = Math.max(P[0][0] - p.y, p.y - P[P.length - 1][0]); return Math.hypot(Math.max(0, a), Math.max(0, b)) + Math.min(0, Math.max(a, b)); }; };
  function bat(THREE, { color = '#c99a5b' } = {}) {
    const P = [[-0.112, 0.021], [-0.104, 0.024], [-0.098, 0.021], [-0.09, 0.0135], [0.12, 0.0122], [0.24, 0.0145], [0.42, 0.024], [0.56, 0.0318], [0.7, 0.033], [0.728, 0.031], [0.738, 0.02]], dist = turned(P);
    const wood = solid(THREE, new THREE.LatheGeometry([[0, -0.112], ...P.map(([y, r]) => [r, y]), [0, 0.739]].map(q => new THREE.Vector2(...q)), 48), { color, roughness: 0.42 }), wrap = solid(THREE, new THREE.CylinderGeometry(0.0128, 0.014, 0.2, 40), { color: '#2b2b31', roughness: 0.9 }); wrap.position.y = 0.012;
    return { mesh: group(THREE, wood, wrap), dist, head: 0.63, grip: bar(0.0128, dist) };
  }
  function club(THREE, { long = 0.98, slant = 0.45 } = {}) {
    const P = [[-0.12, 0.0125], [0.13, 0.0105], [0.16, 0.0062], [long, 0.0045]], dist = turned(P);
    const shaft = solid(THREE, new THREE.LatheGeometry([[0.0062, 0.13], [0.0045, long]].map(q => new THREE.Vector2(...q)), 24), { color: '#b9bec6', roughness: 0.25, metalness: 0.8 }), rubber = solid(THREE, new THREE.LatheGeometry([[0, -0.121], [0.0125, -0.12], [0.0105, 0.13], [0, 0.131]].map(q => new THREE.Vector2(...q)), 32), { color: '#26272c', roughness: 0.95 });
    const wood = solid(THREE, new THREE.SphereGeometry(1, 40, 28), { color: '#23262e', roughness: 0.22, metalness: 0.35 }); wood.scale.set(0.05, 0.028, 0.055); wood.position.set(0, long + 0.004, 0.038);
    return { mesh: group(THREE, shaft, rubber, wood), dist, wood, head: long, grip: bar(0.0115, dist, slant) };
  }
  return { mug, scissors, ball, bat, club, rod, ellipsoid, SHEARS };
})();
if (typeof module !== 'undefined') module.exports = Held;
