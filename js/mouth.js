// Mouth: chewing, drinking and blowing bubble gum on a rigged three.js face with the 52 ARKit face units. A jaw that only
// opens and shuts makes a mouth flap, and a ball grown in front of it goes through the nose. Here the jaw goes round as a
// chewing jaw does with the lips kept shut over it, and a bubble hangs from the lips clear of the nose and the chin.
//
//   const mouth = Mouth.create(THREE, rig), gum = Mouth.gum(THREE); scene.add(gum.mesh);
//   const b = mouth.bubble(t, { start: 3 }); rig.face(b.face); gum.set(mouth.seat(b));
//
//   Mouth.create(THREE, rig)   finds the lips. rig needs meshes, one of them with the face units as morph targets, bones.head,
//     reset() and face(units).
//   chew(t, { rate: 1.35, wide: 1, k: 1 })   the face units of someone chewing with their mouth shut. The jaw drops, swings to the
//     side the food is on and comes up and in, never twice the same, and changes sides every few bites. k eases it in and out.
//   sip(k)        lips to a rim, k from 0 away to 1 drinking. swallow(k) after it
//   bubble(t, { start, gather: 1.1, grow: 2.6, hold: 0.3, most: 0.036, clear: 0.7, ...chew })   chewing, then a bubble blown from
//     start, popped, and the gum taken back in: { face, r, burst, sheet }, r its radius in metres, burst 0 to 1 as it goes and
//     sheet what is left on the lips, 1 to 0
//   seat(b)       where that goes, for gum.set: hung from the lips along the way they point, tipped and let out on its neck just enough
//     to clear the face
//   shut(units)   how much mouthClose keeps the lips together with those units on
//   lips()        where the lips are now: { at, out, up, gap }, the gap between them in metres. deep(p, r) is how far a ball there goes into the face
//   tuck(by = 0.018)   call it after rig.face. It draws the teeth and tongue back while the lips are together, by metres, where they
//     would show at the corners of a mouth that doesn't quite shut. They come forward as it opens
//   check(b)      gap, in millimetres, how far the lips are apart, and sunk, how deep the bubble is in the face
const Mouth = (function () {
  'use strict';
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), io = k => { k = clamp(k); return k * k * (3 - 2 * k); }, seg = (t, a, b) => clamp((t - a) / (b - a)), hash = n => { const v = Math.sin(n * 91.7 + 13.1) * 43758.5453; return v - Math.floor(v); };
  function chew(t, { rate = 1.35, wide = 1, k = 1, seed = 0 } = {}) {
    // each bite has its own length and reach
    const x = t * rate + 0.09 * Math.sin(t * 1.9 + seed), i = Math.floor(x), u = x - i, big = (0.72 + 0.4 * hash(i + seed)) * wide * k, side = Math.floor((i + 3 * hash(seed)) / 5) % 2 ? 1 : -1, drop = u < 0.42 ? io(u / 0.42) : 1 - io((u - 0.42) / 0.36), swing = Math.sin(Math.PI * clamp((u - 0.12) / 0.72)) ** 1.5, bite = Math.exp(-(((u - 0.86) / 0.1) ** 2));
    const L = side > 0 ? 'Left' : 'Right', f = { jawOpen: 0.27 * drop * big, [`jaw${L}`]: 0.6 * swing * big, [`mouth${L}`]: 0.24 * swing * big, [`cheekSquint${L}`]: 0.25 * bite * k, [`mouthDimple${L}`]: 0.3 * bite * k, mouthPressLeft: 0.22 * bite * k, mouthPressRight: 0.22 * bite * k, mouthRollLower: 0.12 * k, mouthRollUpper: 0.08 * k, cheekPuff: 0.1 * swing * k };
    return f;
  }
  const over = (...fs) => { const o = {}; for (const f of fs) for (const n in f) o[n] = (o[n] || 0) + f[n]; return o; };
  const sip = k => ({ jawOpen: 0.11 * k, mouthFunnel: 0.22 * k, mouthPucker: 0.3 * k, mouthUpperUpLeft: 0.08 * k, mouthUpperUpRight: 0.08 * k, eyeBlinkLeft: 0.35 * k, eyeBlinkRight: 0.35 * k, browInnerUp: 0.12 * k });
  const swallow = k => ({ mouthPressLeft: 0.5 * k, mouthPressRight: 0.5 * k, mouthRollLower: 0.25 * k, mouthRollUpper: 0.2 * k, jawOpen: 0.03 * k });

  function create(THREE, rig) {
    const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), mesh = Object.values(rig.meshes).filter(m => m.morphTargetDictionary && 'jawOpen' in m.morphTargetDictionary).sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count)[0], G = mesh.geometry, P = G.attributes.position, D = mesh.morphTargetDictionary, A = n => G.morphAttributes.position[D[n]], J = A('jawOpen');
    rig.reset(); let most = 0; for (let i = 0; i < P.count; i++) most = Math.max(most, -J.getY(i));
    // the seam: the two points on the middle line, one that the jaw takes and one it leaves, closest and furthest forward
    const mid = []; for (let i = 0; i < P.count; i++) if (Math.abs(P.getX(i)) < 0.0012) mid.push(i); const low = mid.filter(i => -J.getY(i) > 0.6 * most), top = mid.filter(i => -J.getY(i) < 0.2 * most); let seam = null;
    for (const a of top) for (const b of low) { const d = Math.hypot(P.getY(a) - P.getY(b), P.getZ(a) - P.getZ(b)); if (d > 0.012) continue; const s = d - 0.8 * P.getZ(a); if (!seam || s < seam.s) seam = { s, a, b }; }
    const { a: U, b: L } = seam, rest = P.getY(U) - P.getY(L), parts = f => Object.entries(f).reduce((s, [n, w]) => n in D ? s + w * (A(n).getY(U) - A(n).getY(L)) : s, 0), close = -parts({ mouthClose: 1 });
    const shut = f => clamp((parts({ ...f, mouthClose: 0 })) / close, 0, 1);
    const head = rig.bones.head, toWorld = v => mesh.localToWorld(v), at0 = i => { const v = V(); mesh.getVertexPosition(i, v); return toWorld(v); };
    // the face in the head's own space, by how it lies with the lips pushed out to blow
    const space = () => { head.updateWorldMatrix(true, false); const p = V(), q = new THREE.Quaternion(); head.matrixWorld.decompose(p, q, V()); return new THREE.Matrix4().compose(p, q, V(1, 1, 1)); }, BLOW = { jawOpen: 0.1, mouthFunnel: 0.3, mouthPucker: 0.6 };
    const F = [], ax = {}; { rig.face(BLOW); mesh.updateMatrixWorld(true); const back = space().invert(), dir = back.clone().setPosition(0, 0, 0); ax.out = V(0, 0, 1).applyMatrix4(dir).normalize(); ax.up = V(0, 1, 0).applyMatrix4(dir).normalize(); ax.left = ax.up.clone().cross(ax.out); const c = at0(U); for (let i = 0; i < P.count; i++) { const v = at0(i); if (v.distanceTo(c) < 0.13 && v.z > c.z - 0.07) F.push(v.applyMatrix4(back)); } rig.reset(); }
    const lips = () => { mesh.updateMatrixWorld(true); const a = at0(U), b = at0(L), q = new THREE.Quaternion().setFromRotationMatrix(space()), out = ax.out.clone().applyQuaternion(q), up = ax.up.clone().applyQuaternion(q); return { at: a.clone().lerp(b, 0.5), top: a, low: b, out, up, gap: Math.max(0, a.clone().sub(b).dot(up)) }; };
    // for each size of bubble, how far its middle hangs from the lips and how far down it tips
    const seats = new Map(), seatOf = r => { const key = Math.round(r * 2000); if (seats.has(key)) return seats.get(key); const R = key / 2000, c = F0(); let best = { d: R, tip: 0, cost: Infinity }; for (let tip = 0; tip <= 0.62; tip += 0.04) { const dir = ax.out.clone().multiplyScalar(Math.cos(tip)).addScaledVector(ax.up, -Math.sin(tip)); let d = 0.94 * R; for (const v of F) { const w = v.clone().sub(c); if (w.length() < 0.009) continue; const x = w.dot(dir), y2 = w.lengthSq() - x * x, q = (R + 0.0012) ** 2 - y2; if (q > 0) d = Math.max(d, x + Math.sqrt(q)); } const cost = d - R + 0.012 * tip; if (cost < best.cost) best = { d, tip, cost }; } seats.set(key, best); return best; };
    let c0 = null; function F0() { if (c0) return c0; const kept = [...mesh.morphTargetInfluences]; mesh.morphTargetInfluences.fill(0); for (const n in BLOW) if (n in D) mesh.morphTargetInfluences[D[n]] = BLOW[n]; const l = lips(); c0 = l.at.applyMatrix4(space().invert()); kept.forEach((v, i) => { mesh.morphTargetInfluences[i] = v; }); return c0; }
    function bubble(t, { start = 2, gather = 1.1, grow = 2.6, hold = 0.3, most: size = 0.036, clear: tidy = 0.7, ...o } = {}) {
      const pop = start + grow + hold, away = 1 - io(seg(t, start - gather, start - gather * 0.45)) * (1 - io(seg(t, pop + tidy * 0.55, pop + tidy + 0.35))), g = io(seg(t, start - gather * 0.6, start)) * (1 - io(seg(t, pop, pop + 0.16))), q = seg(t, start, start + grow);
      // blown in two breaths, the first shorter
      const r = t >= pop ? size : t < start - gather * 0.4 ? 0 : t < start ? 0.007 * io(seg(t, start - gather * 0.4, start)) : 0.007 + (size - 0.007) * (0.38 * io(q / 0.36) + 0.62 * io((q - 0.44) / 0.56)), blow = q > 0 && q < 1 ? (q < 0.36 ? Math.sin(Math.PI * q / 0.36) : Math.sin(Math.PI * clamp((q - 0.44) / 0.56))) : 0;
      const burst = t < pop ? 0 : seg(t, pop, pop + 0.1), sheet = t < pop ? 0 : 1 - io(seg(t, pop + 0.18, pop + tidy)), lick = sheet > 0 && t > pop + 0.18 ? Math.sin(Math.PI * seg(t, pop + 0.18, pop + tidy)) : 0, start0 = t >= pop ? Math.max(0, 1 - (t - pop) / 0.35) : 0;
      const f = over(chew(t, { ...o, k: away * (o.k ?? 1) }), { jawOpen: 0.1 * g + 0.1 * lick, mouthFunnel: 0.3 * g, mouthPucker: 0.6 * g + 0.25 * lick, cheekPuff: 0.45 * blow, browInnerUp: 0.25 * g + 0.35 * start0, eyeWideLeft: 0.3 * start0, eyeWideRight: 0.3 * start0, mouthRollLower: 0.3 * lick, mouthRollUpper: 0.25 * lick });
      f.mouthClose = shut(f) * (1 - g) * (1 - 0.5 * lick); return { face: f, r, burst, sheet, wobble: t };
    }
    const seat = b => { const l = lips(), s = seatOf(Math.max(0.004, b.r)), dir = l.out.clone().multiplyScalar(Math.cos(s.tip)).addScaledVector(l.up, -Math.sin(s.tip)); return { ...b, at: l.at, dir, up: l.up, d: s.d, middle: l.at.clone().addScaledVector(dir, s.d), face: b.face, skin: b.sheet > 0 ? { F, m: space(), ax, c: l.at.clone().applyMatrix4(space().invert()) } : null }; };
    const inside = Object.entries(rig.meshes).filter(([n, m]) => /teeth|tongue/i.test(n) && !m.morphTargetInfluences?.length).map(q => q[1]); let back = false;
    const tuck = (by = 0.018) => {
      if (!back) { back = true; for (const m of inside) { const g = m.geometry = m.geometry.clone(), d = new Float32Array(g.attributes.position.count * 3); for (let i = 2; i < d.length; i += 3) d[i] = -1; g.morphAttributes.position = [new THREE.BufferAttribute(d, 3)]; g.morphTargetsRelative = true; m.updateMorphTargets(); m.material.needsUpdate = true; } }
      const k = 1 - io(seg(lips().gap - rest, 0.001, 0.008)); for (const m of inside) m.morphTargetInfluences[0] = k * by; return k;
    };
    const deep = (c, r) => { const m = space(); let d = 0; for (const v of F) { const w = v.clone().applyMatrix4(m); d = Math.max(d, r - w.distanceTo(c)); } return d; };
    const check = b => { const l = lips(), s = b && b.r > 0 && !b.burst ? seat(b) : null; return { gap: +(1000 * (l.gap - rest)).toFixed(1), sunk: s ? +(1000 * deep(s.middle, b.r)).toFixed(1) : 0 }; };
    return { chew: (t, o) => { const f = chew(t, o); f.mouthClose = shut(f); return f; }, sip, swallow, bubble, seat, shut, lips, tuck, deep, check, rest };
  }

  // the gum itself: a skin that thins as it is blown, and what is left on the lips when it goes
  function gum(THREE, { color = '#f06a9b' } = {}) {
    const N = 44, M = 56, geo = (n, m) => { const g = new THREE.BufferGeometry(), ix = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * (m + 1) * 3), 3)); for (let i = 0; i + 1 < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); } g.setIndex(ix); return g; };
    const mat = o => new THREE.MeshPhysicalMaterial({ color, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.12, transparent: true, side: THREE.DoubleSide, ...o }), ball = new THREE.Mesh(geo(N, M), mat({ depthWrite: false })), film = new THREE.Mesh(geo(14, M), mat({ roughness: 0.4, clearcoat: 0.4 })), mesh = new THREE.Group(); mesh.add(ball, film); ball.frustumCulled = film.frustumCulled = false; ball.castShadow = true; ball.renderOrder = 3;
    function set(s) {
      ball.visible = s.r > 0.0005 && s.burst < 1; film.visible = s.sheet > 0.02; const X = s.dir, Y = s.up.clone().addScaledVector(X, -s.up.dot(X)).normalize(), Z = X.clone().cross(Y);
      if (ball.visible) {
        const p = ball.geometry.attributes.position, { r, d } = s, small = (1 - s.burst) ** 1.6, neck = Math.min(0.0085, r * 0.85), v = s.at.clone(), wob = s.wobble || 0;
        for (let i = 0; i < N; i++) { const q = i / (N - 1), back = Math.PI * (1 - q), x = Math.max(0, d + r * Math.cos(back)), near = clamp(1 - x / Math.max(1e-4, d * 0.55)), ball1 = r * Math.sin(back), rad = x < d ? Math.max(ball1, neck * (1 - 0.25 * (1 - near))) : ball1;
          for (let j = 0; j <= M; j++) { const a = j / M * 2 * Math.PI, w = 1 + 0.012 * Math.sin(3 * a + wob * 5) * Math.sin(Math.PI * q) * (1 + 14 * s.burst), tall = 1 - 0.45 * near ** 2, k = rad * w * small; v.copy(s.at).addScaledVector(X, x * small - 0.002 * near).addScaledVector(Y, Math.cos(a) * k * tall).addScaledVector(Z, Math.sin(a) * k); p.setXYZ(i * (M + 1) + j, v.x, v.y, v.z); } }
        p.needsUpdate = true; ball.geometry.computeVertexNormals(); ball.material.opacity = 0.96 - 0.42 * clamp((r - 0.006) / 0.03) * small;
      }
      if (film.visible) {
        const p = film.geometry.attributes.position, { F, m, ax, c } = s.skin, R = 0.021 * s.sheet * (0.4 + 0.6 * s.burst), v = s.at.clone(), pts = F.map(q => { const w = q.clone().sub(c); return [w.dot(ax.left), w.dot(ax.up), w.dot(ax.out)]; }).filter(q => Math.hypot(q[0], q[1]) < 0.05 && q[2] > -0.02);
        const depth = (x, y) => { let a = 0, b = 0; for (const q of pts) { const e = (q[0] - x) ** 2 + (q[1] - y) ** 2; if (e > 6e-5) continue; const w = Math.exp(-e / 1.1e-5) * Math.exp(q[2] * 260); a += w; b += w * q[2]; } return a > 1e-9 ? b / a : 0; };
        for (let i = 0; i < 14; i++) for (let j = 0; j <= M; j++) { const a = (j % M) / M * 2 * Math.PI, u = i / 13, rag = 0.8 + 0.2 * Math.sin(a * 3 + 1.2) + 0.13 * Math.sin(a * 7 + 0.5), k = R * u * rag, x = Math.sin(a) * k * 1.12, y = Math.cos(a) * k * (Math.cos(a) > 0 ? 0.6 : 0.95) - 0.002 * s.sheet; v.copy(c).addScaledVector(ax.left, x).addScaledVector(ax.up, y).addScaledVector(ax.out, depth(x, y) + 0.0016 * (1 - u ** 4) + 0.0002).applyMatrix4(m); p.setXYZ(i * (M + 1) + j, v.x, v.y, v.z); }
        p.needsUpdate = true; film.geometry.computeVertexNormals(); film.material.opacity = 0.93;
      }
    }
    return { mesh, set, ball, film };
  }
  return { create, gum, chew, sip, swallow };
})();
if (typeof module !== 'undefined') module.exports = Mouth;
