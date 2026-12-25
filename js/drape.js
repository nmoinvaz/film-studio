// Drape: loose cloth and long hair on a rigged figure. A skirt weighted to the thighs is a second skin: it splits when the legs part,
// a knee comes through it, and it hangs still in a spin. Here the garment's own points are let go below where it fits, and
// swing, wrap and fall under their own weight, kept off the body that moves beneath them.
//
//   const skirt = Drape.create(THREE, rig, solid, { mesh: rig.meshes.suit, free: p => (0.95 - p.y) / 0.08 });
//   scene.add(skirt.mesh); skirt.bake(pose, { from: 0, to: 8 });       // once
//   pose(t); skirt.wear(t);
//
//   Drape.create(THREE, rig, solid, o)   rig at rest, solid from js/solid.js. It leaves the garment hidden and gives a mesh of its own. o takes:
//       mesh    the garment or hair, a skinned mesh of the rig
//       free    (p, piece) => how free the point at p is, the figure standing at rest at the origin: 0 or less where it is held as it was made
//         and 1 or more where it hangs, with the band between for the fall to begin in. piece is the part of the garment it is in, a
//         skirt sewn apart from its blouse, with its top and its low in metres and how many points it has
//       shape   p => p moved, to cut the loose part differently: longer, or wider toward the hem for a skirt that flies out
//       cut     (p, piece) => true where the cloth is taken out, p as it is made: a line down the front opens a coat
//       heavy   1 for cloth, more for what falls and settles faster. air (1.2) is how much the air holds it back, a second
//       stiff   how hard it is to fold, 0 to 1 (0.12), and keep how much it keeps to the shape it was made in, 0 to 1 (0), which hair needs
//       fine    the longest its edges may be, in metres (0.03). A garment made to be worn still is too coarse to fold
//       sew     how close open edges lie that are to be sewn together, in metres, such as either side of a vent (0, none)
//       off     how far it stands off the skin, in metres (0.006), and skip, a pattern for the bones it passes through
//       floor   the height of the floor, 0
//   bake(pose, { from, to, fps: 60, steps: 4, settle: 1 })   pose(t) puts the figure at t. It is gone through once from `from`, after settle seconds for
//     the cloth to come to rest, so any moment can then be drawn on its own
//   wear(t)     puts the cloth where it is at t
//   check()     of what was baked, in centimetres: inside, the deepest it is in the body, and jump, the furthest a point goes in a sixtieth
//     of a second beyond the point it hangs from, and stretch, the longest edge as a share of its length
const Drape = (function () {
  'use strict';
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), io = k => { k = clamp(k); return k * k * (3 - 2 * k); };
  // what stands for the body: a line from bone to bone, with its thickness at each end
  const LIMBS = [...[...'lr'].flatMap(s => [[`thigh_${s}`, `calf_${s}`, `^(thigh|calf)_${s}`], [`calf_${s}`, `foot_${s}`, `^(calf|foot)_${s}`], [`upperarm_${s}`, `lowerarm_${s}`, `^(upperarm|lowerarm|clavicle)_${s}`], [`lowerarm_${s}`, `hand_${s}`, `^lowerarm_${s}`], [`clavicle_${s}`, `upperarm_${s}`, `^(clavicle|upperarm)_${s}|spine_03`]]), ['thigh_l', 'thigh_r', '^pelvis'], ['pelvis', 'spine_03', '^(pelvis|spine)'], ['spine_03', 'neck_01', '^(spine_03|clavicle)'], ['neck_01', 'head', '^neck']];

  function create(THREE, rig, solid, { mesh, free, shape = p => p, cut = null, heavy = 1, air = 1.2, stiff = 0.12, keep = 0, off = 0.006, skip = null, floor = 0, fine = 0.03, sew = 0 }) {
    const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), B = rig.bones, v = V(), w = V(), wp = (n, o) => B[n].getWorldPosition(o || V());
    rig.reset(); rig.place([0, 0, 0], 0); rig.root.updateMatrixWorld(true); mesh.skeleton.update();
    const geo = mesh.geometry, count0 = geo.attributes.position.count, at = i => mesh.getVertexPosition(i, V()).applyMatrix4(mesh.matrixWorld);
    // points that lie on each other, along a seam, move as one
    const key = new Map(), of = [], first = []; for (let i = 0; i < count0; i++) { const p = at(i), k = `${Math.round(p.x * 5000)},${Math.round(p.y * 5000)},${Math.round(p.z * 5000)}`; if (!key.has(k)) { key.set(k, first.length); first.push(i); } of[i] = key.get(k); }
    let idx = geo.index ? Array.from(geo.index.array) : Array.from({ length: count0 }, (_, i) => i);
    const n0 = first.length, rest = [], loose = [];
    // the garment's separate pieces, such as a blouse and a skirt, each with how high it reaches
    const up = Int32Array.from({ length: n0 }, (_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; for (let i = 0; i < idx.length; i += 3) for (const k of [1, 2]) up[root(of[idx[i + k]])] = root(of[idx[i]]); const piece = new Map(); first.forEach((i, j) => { const y = at(i).y, r = root(j), q = piece.get(r) || { top: -Infinity, low: Infinity, points: 0 }; q.top = Math.max(q.top, y); q.low = Math.min(q.low, y); q.points++; piece.set(r, q); });
    // the cut is kept in the space of the bones too, so the shape follows the pose
    const bind = first.map((i, j) => { const p = at(i); const own = piece.get(root(j)); loose[j] = io(free(p, own)); const q = loose[j] > 0 ? shape(p.clone(), own) : p; rest.push(q.x, q.y, q.z); const S = geo.attributes.skinIndex, W = geo.attributes.skinWeight; return { d: q.clone().sub(p), b: S.getComponent(i, [0, 1, 2, 3].reduce((a, k) => W.getComponent(i, k) > W.getComponent(i, a) ? k : a, 0)) }; }), bones = mesh.skeleton.bones, q0 = bones.map(b => b.getWorldQuaternion(new THREE.Quaternion()).invert());
    if (cut) { const T = [], c = V(); for (let i = 0; i < idx.length; i += 3) { c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(at(idx[i + k])); if (!cut(c.multiplyScalar(1 / 3), piece.get(root(of[idx[i]])))) T.push(idx[i], idx[i + 1], idx[i + 2]); } idx = T; }
    // open edges that lie close together, as on either side of a vent, sewn into one
    if (sew) { const E = new Map(), id = (a, b) => a < b ? `${a},${b}` : `${b},${a}`; for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) { const e = id(of[idx[i + k]], of[idx[i + (k + 1) % 3]]); E.set(e, (E.get(e) || 0) + 1); } const edge = [...new Set([...E].filter(q => q[1] === 1).flatMap(q => q[0].split(',').map(Number)))].filter(j => loose[j] > 0), P = edge.map(j => at(first[j])), to = new Map(), used = new Set();
      edge.forEach((a, i) => { if (used.has(a)) return; let best = null; edge.forEach((b, k) => { if (k <= i || used.has(b) || E.has(id(a, b)) || root(a) !== root(b)) return; const d = P[i].distanceTo(P[k]); if (d < sew && (!best || d < best[1])) best = [b, d]; }); if (best) { to.set(best[0], a); used.add(a); used.add(best[0]); } }); for (let i = 0; i < of.length; i++) if (to.has(of[i])) of[i] = to.get(of[i]); for (const b of to.keys()) loose[b] = 0; }
    // long edges halved, and halved again, so that the cloth can fold and lie on a limb
    const from2 = [], uv = geo.attributes.uv ? Array.from(geo.attributes.uv.array) : null, mids = new Map(), gap = (a, b) => Math.hypot(rest[3 * a] - rest[3 * b], rest[3 * a + 1] - rest[3 * b + 1], rest[3 * a + 2] - rest[3 * b + 2]);
    for (let round = 0; round < 4; round++) { const made = new Map(), next = []; let any = false;
      const half = (i, j) => { const a = of[i], b = of[j]; if (a === b || (!loose[a] && !loose[b]) || gap(a, b) <= fine) return -1; const id = i < j ? `${i},${j}` : `${j},${i}`; if (made.has(id)) return made.get(id); const w = a < b ? `${a},${b}` : `${b},${a}`; let m = mids.get(w); if (m === undefined) { m = loose.length; mids.set(w, m); from2.push([a, b]); loose.push((loose[a] + loose[b]) / 2); for (let c = 0; c < 3; c++) rest.push((rest[3 * a + c] + rest[3 * b + c]) / 2); } const v1 = of.length; of.push(m); if (uv) uv.push((uv[2 * i] + uv[2 * j]) / 2, (uv[2 * i + 1] + uv[2 * j + 1]) / 2); made.set(id, v1); any = true; return v1; };
      for (let i = 0; i < idx.length; i += 3) { let T = [idx[i], idx[i + 1], idx[i + 2]], m = [half(T[0], T[1]), half(T[1], T[2]), half(T[2], T[0])], c = m.filter(x => x >= 0).length; if (!c) { next.push(...T); continue; } const spin = k => { T = [T[k], T[(k + 1) % 3], T[(k + 2) % 3]]; m = [m[k], m[(k + 1) % 3], m[(k + 2) % 3]]; }; if (c === 3) next.push(T[0], m[0], m[2], m[0], T[1], m[1], m[2], m[1], T[2], m[0], m[1], m[2]); else if (c === 1) { spin(m.findIndex(x => x >= 0)); next.push(T[0], m[0], T[2], m[0], T[1], T[2]); } else { spin((m.findIndex(x => x < 0) + 1) % 3); next.push(m[0], T[1], m[1], T[0], m[0], m[1], T[0], m[1], T[2]); } }
      idx = next; if (!any) break; }
    const n = loose.length, count = of.length;
    const L = [], seen = new Set(), far = new Map(), dist = (a, b) => Math.hypot(rest[3 * a] - rest[3 * b], rest[3 * a + 1] - rest[3 * b + 1], rest[3 * a + 2] - rest[3 * b + 2]);
    const link = (a, b, k) => { if (a === b || loose[a] + loose[b] === 0) return; const id = a < b ? a * n + b : b * n + a; if (seen.has(id)) return; seen.add(id); L.push([a, b, dist(a, b), k]); };
    for (let i = 0; i < idx.length; i += 3) { const T = [of[idx[i]], of[idx[i + 1]], of[idx[i + 2]]]; for (let k = 0; k < 3; k++) { const a = T[k], b = T[(k + 1) % 3], c = T[(k + 2) % 3], id = a < b ? a * n + b : b * n + a; link(a, b, 1); if (far.has(id)) far.get(id).push(c); else far.set(id, [c]); } }
    const edges = L.length; for (const C of far.values()) if (C.length === 2) link(C[0], C[1], 0);
    const LA = Int32Array.from(L, q => q[0]), LB = Int32Array.from(L, q => q[1]), LD = Float64Array.from(L, q => q[2]), LK = Float64Array.from(L, q => q[3]);
    // the body, measured: how thick each limb is at each end
    solid.now(); const parts = LIMBS.filter(([a, b]) => !(skip && (skip.test(a) || skip.test(b)))).map(([a, b, on]) => { const p = wp(a), u = wp(b).sub(p), l = u.length(), re = new RegExp(on), R = [[], []]; for (const q of solid.points) { if (!re.test(q.bone)) continue; w.copy(q.at).sub(p); const k = w.dot(u) / (l * l); if (k < -0.05 || k > 1.05) continue; const d = w.addScaledVector(u, -k).length(); if (d > 0.3) continue; if (k < 0.4) R[0].push(d); if (k > 0.6) R[1].push(d); } const [r0, r1] = R.map(D => D.length ? D.sort((x, y) => x - y)[Math.floor(D.length * (/^(thigh|calf)/.test(a) && a[0] === b[0] ? 0.5 : /^(thigh|calf)/.test(a) ? 0.75 : 0.55))] : 0.05); return { a, b, r0, r1, inset: /^thigh/.test(b) ? 0.3 : 0 }; });
    const head = skip && skip.test('head') ? null : (() => { const p = wp('head').add(V(0, 0.075, 0.015)); return { at: B.head.worldToLocal(p.clone()), r: 0.082 }; })();
    const G1 = new THREE.BufferGeometry(); if (uv) G1.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G1.setIndex(idx); const drawn = new THREE.Mesh(G1, Array.isArray(mesh.material) ? mesh.material.map(m => { const c = m.clone(); c.side = THREE.DoubleSide; return c; }) : Object.assign(mesh.material.clone(), { side: THREE.DoubleSide })); drawn.castShadow = drawn.receiveShadow = true; drawn.frustumCulled = false; mesh.visible = false; mesh.userData.draped = true; rig.reset();
    const hang = []; for (let j = 0; j < n; j++) if (loose[j] > 0) hang.push(j);
    let frames = [], T0 = 0, F = 60, report = null;

    function bake(pose, { from = 0, to, fps = 60, steps = 4, settle = 1 } = {}) {
      const N = Math.max(2, Math.round((to - from) * fps) + 1), X = new Float64Array(3 * n), O = new Float64Array(3 * n), goal = new Float64Array(3 * n), was = new Float64Array(3 * n), q = new THREE.Quaternion(), dt = 1 / fps / steps, C = parts.map(() => ({ p: V(), u: V(), p0: V(), u0: V() })), H = [V(), V()];
      frames = []; T0 = from; F = fps; let deep = 0, jump = 0, stretch = 0; const M = V();
      const read = t => { pose(t); rig.root.updateMatrixWorld(true); mesh.updateMatrixWorld(true); mesh.skeleton.update(); was.set(goal); const turn = bones.map((b, i) => b.getWorldQuaternion(new THREE.Quaternion()).multiply(q0[i])); for (let j = 0; j < n0; j++) { const b = bind[j]; mesh.getVertexPosition(first[j], v).applyMatrix4(mesh.matrixWorld); if (loose[j] > 0) v.add(w.copy(b.d).applyQuaternion(turn[b.b])); goal[3 * j] = v.x; goal[3 * j + 1] = v.y; goal[3 * j + 2] = v.z; } from2.forEach(([a, b], i) => { for (let c = 0; c < 3; c++) goal[3 * (n0 + i) + c] = (goal[3 * a + c] + goal[3 * b + c]) / 2; }); parts.forEach((c, i) => { C[i].p0.copy(C[i].p); C[i].u0.copy(C[i].u); wp(c.a, C[i].p); wp(c.b, C[i].u).sub(C[i].p); if (c.inset) { C[i].p.addScaledVector(C[i].u, c.inset); C[i].u.multiplyScalar(1 - 2 * c.inset); } }); if (head) { H[0].copy(H[1]); B.head.localToWorld(H[1].copy(head.at)); } };
      const collide = u => { for (let i = 0; i < parts.length; i++) { const c = parts[i], s = C[i], px = s.p0.x + (s.p.x - s.p0.x) * u, py = s.p0.y + (s.p.y - s.p0.y) * u, pz = s.p0.z + (s.p.z - s.p0.z) * u, ux = s.u0.x + (s.u.x - s.u0.x) * u, uy = s.u0.y + (s.u.y - s.u0.y) * u, uz = s.u0.z + (s.u.z - s.u0.z) * u, l = ux * ux + uy * uy + uz * uz, rmax = Math.max(c.r0, c.r1) + off;
          for (const j of hang) { const a = 3 * j, x = X[a] - px, y = X[a + 1] - py, z = X[a + 2] - pz; let k = (x * ux + y * uy + z * uz) / l; k = k < 0 ? 0 : k > 1 ? 1 : k; const dx = x - k * ux, dy = y - k * uy, dz = z - k * uz, d2 = dx * dx + dy * dy + dz * dz; if (d2 > rmax * rmax) continue; const r = c.r0 + (c.r1 - c.r0) * k + off, d = Math.sqrt(d2); if (d >= r || d < 1e-6) continue; const g = (r - d) / d * Math.min(1, loose[j] * 2); X[a] += dx * g; X[a + 1] += dy * g; X[a + 2] += dz * g; O[a] += (X[a] - O[a]) * 0.12; O[a + 1] += (X[a + 1] - O[a + 1]) * 0.12; O[a + 2] += (X[a + 2] - O[a + 2]) * 0.12; } }
        if (head) { M.lerpVectors(H[0], H[1], u); const r = head.r + off; for (const j of hang) { const a = 3 * j, x = X[a] - M.x, y = X[a + 1] - M.y, z = X[a + 2] - M.z, d = Math.hypot(x, y, z); if (d < r && d > 1e-6) { const g = (r - d) / d * Math.min(1, loose[j] * 2); X[a] += x * g; X[a + 1] += y * g; X[a + 2] += z * g; } } }
        for (const j of hang) if (X[3 * j + 1] < floor + 0.004) X[3 * j + 1] = floor + 0.004; };
      const step = u0 => { for (let s = 1; s <= steps; s++) { const u = u0 ? s / steps : 1, slow = Math.exp(-air * dt), fall = 9.81 * heavy * dt * dt;
          for (let j = 0; j < n; j++) { const a = 3 * j, l = loose[j], pull = 1 - l + l * keep * dt * 12; for (let c = 0; c < 3; c++) { const g = was[a + c] + (goal[a + c] - was[a + c]) * u; if (!l) { X[a + c] = O[a + c] = g; continue; } const x = X[a + c], next = x + (x - O[a + c]) * slow - (c === 1 ? fall : 0); O[a + c] = x; X[a + c] = next + (g - next) * pull; } }
          for (let r = 0; r < 7; r++) { for (let i = 0; i < LA.length; i++) { const a = 3 * LA[i], b = 3 * LB[i], x = X[b] - X[a], y = X[b + 1] - X[a + 1], z = X[b + 2] - X[a + 2], d = Math.sqrt(x * x + y * y + z * z) || 1e-9, long = LD[i], k = LK[i] ? (d > long ? 1 : 0.35) : (d < long ? stiff : 0); if (!k) continue; const wa = loose[LA[i]], wb = loose[LB[i]], sum = wa + wb; if (!sum) continue; const g = k * (d - long) / d / sum; X[a] += x * g * wa; X[a + 1] += y * g * wa; X[a + 2] += z * g * wa; X[b] -= x * g * wb; X[b + 1] -= y * g * wb; X[b + 2] -= z * g * wb; } if (r % 3 === 0) collide(u); }
          collide(u); } };
      read(from); was.set(goal); X.set(goal); O.set(goal); C.forEach(c => { c.p0.copy(c.p); c.u0.copy(c.u); }); H[0].copy(H[1]); for (let i = 0; i < settle * fps; i++) step(false); frames.push(Float32Array.from(X));
      for (let f = 1; f < N; f++) { read(from + f / fps); step(true); const g = Float32Array.from(X), p = frames[f - 1]; for (const j of hang) { const a = 3 * j, d = Math.hypot(g[a] - p[a] - goal[a] + was[a], g[a + 1] - p[a + 1] - goal[a + 1] + was[a + 1], g[a + 2] - p[a + 2] - goal[a + 2] + was[a + 2]); if (d > jump) jump = d; }
        if (f % 6 === 0) { for (let i = 0; i < edges; i++) { const a = 3 * LA[i], b = 3 * LB[i]; if (loose[LA[i]] < 1 || loose[LB[i]] < 1 || LD[i] < 0.004) continue; stretch = Math.max(stretch, Math.hypot(g[a] - g[b], g[a + 1] - g[b + 1], g[a + 2] - g[b + 2]) / LD[i]); } for (let i = 0; i < parts.length; i++) { const s = C[i], c = parts[i]; for (const j of hang) { if (loose[j] < 1) continue; v.set(X[3 * j], X[3 * j + 1], X[3 * j + 2]).sub(s.p); const k = clamp(v.dot(s.u) / s.u.lengthSq()), d = v.addScaledVector(s.u, -k).length(); deep = Math.max(deep, c.r0 + (c.r1 - c.r0) * k - d); } } }
        frames.push(g); }
      report = { inside: +(100 * deep).toFixed(1), jump: +(100 * jump).toFixed(1), stretch: +stretch.toFixed(2), points: hang.length }; return report;
    }
    const P = drawn.geometry.attributes.position = new THREE.BufferAttribute(new Float32Array(3 * count), 3);
    function wear(t) { const x = clamp((t - T0) * F, 0, frames.length - 1.001), i = Math.floor(x), u = x - i, a = frames[i], b = frames[Math.min(frames.length - 1, i + 1)]; for (let k = 0; k < count; k++) for (let c = 0, j = 3 * of[k]; c < 3; c++) P.array[3 * k + c] = a[j + c] + (b[j + c] - a[j + c]) * u; P.needsUpdate = true; smooth(); }
    // normals over the welded points, so a seam doesn't show as a line
    const N3 = new Float32Array(3 * n), NA = drawn.geometry.attributes.normal = new THREE.BufferAttribute(new Float32Array(3 * count), 3);
    function smooth() { N3.fill(0); const p = P.array; for (let i = 0; i < idx.length; i += 3) { const a = 3 * idx[i], b = 3 * idx[i + 1], c = 3 * idx[i + 2], ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const k of [idx[i], idx[i + 1], idx[i + 2]]) { const j = 3 * of[k]; N3[j] += x; N3[j + 1] += y; N3[j + 2] += z; } } for (let k = 0; k < count; k++) { const j = 3 * of[k], l = Math.hypot(N3[j], N3[j + 1], N3[j + 2]) || 1; NA.array[3 * k] = N3[j] / l; NA.array[3 * k + 1] = N3[j + 1] / l; NA.array[3 * k + 2] = N3[j + 2] / l; } NA.needsUpdate = true; }
    return { mesh: drawn, bake, wear, check: () => report, points: n, edges: L.length, pieces: [...piece.values()], body: parts.map(q => ({ ...q })) };
  }
  return { create };
})();
if (typeof module !== 'undefined') module.exports = Drape;
