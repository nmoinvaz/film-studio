// Clothes: a dressed, rigged figure whose clothes don't come through each other as it moves. A boot's shaft cuts through a trouser
// leg that bends otherwise than it does, and a seam tied to the wrong bone stands up in a spike when the figure folds.
//
//   rig.reset(); rig.place([0, 0, 0], 0);            // once, standing as it rests
//   Clothes.cover(THREE, trousers, boots);           // the boots under the trousers are no longer drawn
//   Clothes.mend(THREE, trousers);
//   Clothes.follow(THREE, skin, brows);              // the brows stay on the skin as a face moves
//
//   cover(THREE, over, under, { reach: 0.04, poke: 0.015, margin: 0.02, sink: 0, spare })   takes out every face of the mesh under that lies
//     wholly beneath the mesh over, up to reach metres below it, or no more than poke through it. Nothing goes within margin of a point the
//     cloth leaves bare, as at a hem. The insides of both are drawn, for where a bent ankle opens a gap. sink moves what is left under the
//     cloth that many metres in, easing off at its edge, so a neck or a wrist doesn't come up through it. Skin on the bones spare matches
//     is sunk but never taken out, such as /^(thigh|calf)/ under a skirt that flies up. It returns how many faces went.
//   thighs(THREE, rig, body, { to: 0.75, full: 1.05, rings: 6 })   carries each leg's skin on from the open edge where a figure's file ends it, under a
//     skirt, to that much of the way from the knee to the hip. full is how much wider the leg is there. It returns the mesh it adds beside the body, or null for legs that are whole.
//   mend(THREE, mesh, { off: 0.5, times: 4 })   gives each point that follows other bones than its neighbors do their mean instead. off is
//     how much of its weight may differ, 0 to 1. It returns how many points changed.
//   follow(THREE, skin, mesh, { which: /./, points: 4 })   gives a mesh that lies on the skin, such as eyebrows, the skin's own movement for
//     each morph target they share whose name matches which, so the skin never comes up through it.
//   soften(THREE, mesh, bone, child, tip, { over: 0.07 })   spreads the bend between a bone and its child over that many metres along the
//     way to the point tip, for a shoe that folds in one sharp line at the toes. Call it on the shoe and on the foot inside it.
//   fit(THREE, rig, mesh, { waist, hem, from, seat, gap: 0.008, sleeve: 0.011 })   refits a loose shirt and trousers that come as one mesh, so
//     the hem doesn't hang between the legs of someone who sits or squats. The trousers come up to the waist, the shirt ends just over
//     them and is closed against them, and from there down it moves with them. The heights are in metres above the floor, by default
//     from the rig's own hips and back, and sleeve is how much fuller the sleeves are. It returns false for clothes that have no loose hem.
//   paint(THREE, mesh, ground, { on: /./, least: 0.1, near: 75, reach: 80, out: 16 })   fills what a garment's picture leaves unpainted with the nearest
//     painted color. ground is the plain color between the painted parts, such as '#cfcfcf'. A face is filled when it moves with a bone that
//     on matches and at least least of it shows the ground. near is how close to the ground's color still counts as bare, 0 to 255, and
//     reach how far it looks in pixels. out is how far past the face it goes on, so the ground doesn't bleed in from a distance. It returns how many pixels it filled.
//   hips(THREE, rig, mesh, { back: 0.054, drop: 0.04, side: 0.104, inner: 0.008, tall })   gives trousers a person's hips. Many figures have the hip joint too
//     near the back, so the seat is flat and folds away to nothing when the leg comes up. back is how far the seat goes behind the joint, drop
//     how far below the joint it is fullest, side how far the hips go out from the middle, and inner how much each thigh fills in at the crotch,
//     all as parts of tall, the figure's height, found from its hips if not given. A seat that is full enough is left as it is. 0.05 to 0.06 suits
//     a man in jeans; past that, or fullest any higher, it reads as a shelf under the belt. Call it before anything that measures the figure, such as Solid.create.
//     It returns { back, side }, the metres added. Leave out long coats and skirts, which hang from the hips rather than lie on them.
//   soft(THREE, mesh, { wide: 0.035, fine: 0, round })   bends a garment as cloth over flesh. Skin tied to bones folds flat inside a joint and lifts
//     like a lid outside it: a hip past a right angle, a raised shoulder. This smooths the bent garment over about wide metres and puts
//     its own folds back on. Edges longer than fine metres are split and rounded first, 0 for none.
//     What follows a bone that round matches turns about the joint and keeps its distance from it, so /^thigh/ keeps the seat full in a squat and
//     the kneecap round. Use a fine of about 0.02 with it, and measure a chair from the mesh that wear() returns. It returns { mesh, wear, off }:
//     mesh to add to the scene, wear() to draw it instead of the garment as the rig is posed now, and off() to draw the garment again.
const Clothes = (function () {
  'use strict';
  // the points of a mesh as it stands, the ones in the same place counted as one, and its faces
  function shape(THREE, mesh) {
    mesh.updateWorldMatrix(true, false); if (mesh.skeleton) mesh.skeleton.update();
    const g = mesh.geometry, n = g.attributes.position.count, P = [], at = new Map(), id = new Int32Array(n);
    for (let i = 0; i < n; i++) { const v = mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld); P.push(v); const k = `${Math.round(v.x * 1e5)},${Math.round(v.y * 1e5)},${Math.round(v.z * 1e5)}`; if (!at.has(k)) at.set(k, i); id[i] = at.get(k); }
    return { P, id, ix: g.index ? g.index.array : Uint32Array.from({ length: n }, (_, i) => i) };
  }
  // the bone a point follows most
  function ruled(mesh, i) { const I = mesh.geometry.attributes.skinIndex, W = mesh.geometry.attributes.skinWeight; let b = 0; for (let c = 1; c < 4; c++) if (W.getComponent(i, c) > W.getComponent(i, b)) b = c; return mesh.skeleton.bones[I.getComponent(i, b)].name; }
  function cover(THREE, over, under, { reach = 0.04, poke = 0.015, margin = 0.02, sink = 0, spare = null } = {}) {
    const A = shape(THREE, over), B = shape(THREE, under), near = new THREE.Vector3(), face = new THREE.Vector3(), hid = new Set(), seen = [], far = Math.max(reach, poke), cell = 2 * far, at = (x, y, z) => `${x},${y},${z}`, by = new Map(), none = [];
    for (let i = 0; i < A.ix.length; i += 3) { const T = new THREE.Triangle(...[0, 1, 2].map(j => A.P[A.id[A.ix[i + j]]])); if (T.getArea() <= 1e-9) continue; const box = new THREE.Box3().setFromPoints([T.a, T.b, T.c]).expandByScalar(far), [a, b] = [box.min, box.max].map(v => v.toArray().map(x => Math.floor(x / cell))); for (let x = a[0]; x <= b[0]; x++) for (let y = a[1]; y <= b[1]; y++) for (let z = a[2]; z <= b[2]; z++) { const k = at(x, y, z); if (!by.has(k)) by.set(k, []); by.get(k).push(T); } }
    for (const i of new Set(B.id)) {
      const p = B.P[i]; let best = Infinity, d = 0; for (const T of by.get(at(...p.toArray().map(x => Math.floor(x / cell)))) || none) { T.closestPointToPoint(p, near); const e = near.distanceTo(p); if (e < best) { best = e; T.getNormal(face); d = p.clone().sub(near).dot(face); } }
      if (best < (d > 0 ? poke : reach) && Math.abs(d) > 0.8 * best) hid.add(i); else seen.push(p);
    }
    const down = new Map(), ease = 0.02, wide = Math.max(margin, sink ? ease : 0);
    if (wide > 0) { const bare = new Map(), of = p => p.toArray().map(x => Math.floor(x / wide)); for (const p of seen) { const k = at(...of(p)); if (!bare.has(k)) bare.set(k, []); bare.get(k).push(p); } for (const i of hid) { const [x, y, z] = of(B.P[i]); let e = Infinity; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (const p of bare.get(at(x + a, y + b, z + c)) || none) e = Math.min(e, p.distanceTo(B.P[i])); if (sink) down.set(i, sink * clamp(e / ease)); if (e < margin) hid.delete(i); } }
    if (spare && under.isSkinnedMesh) for (const i of hid) if (spare.test(ruled(under, i))) hid.delete(i);
    const keep = []; for (let i = 0; i < B.ix.length; i += 3) if (![0, 1, 2].every(j => hid.has(B.id[B.ix[i + j]]))) keep.push(B.ix[i], B.ix[i + 1], B.ix[i + 2]);
    for (const m of [over, under].flatMap(q => q.material)) { m.shadowSide ??= THREE.BackSide; m.side = THREE.DoubleSide; }
    const gone = (B.ix.length - keep.length) / 3; if (gone || down.size) { under.geometry = under.geometry.clone(); under.geometry.setIndex(keep); under.geometry.clearGroups(); }
    if (down.size) { const { position: p, normal: q } = under.geometry.attributes, size = under.getWorldScale(new THREE.Vector3()).x; for (let i = 0; i < p.count; i++) { const j = B.id[i], d = down.get(j); if (d) p.setXYZ(i, p.getX(i) - q.getX(j) * d / size, p.getY(i) - q.getY(j) * d / size, p.getZ(i) - q.getZ(j) * d / size); } p.needsUpdate = true; }
    return gone;
  }
  function thighs(THREE, rig, body, { to = 0.75, full = 1.05, rings = 6 } = {}) {
    const A = shape(THREE, body), g = body.geometry.attributes, back = body.matrixWorld.clone().invert(), bones = body.skeleton.bones, edge = new Map(), pos = [], nor = [], uv = [], J = [], W = [], idx = [], at = n => rig.bones[n].getWorldPosition(new THREE.Vector3());
    for (let i = 0; i < A.ix.length; i += 3) for (let k = 0; k < 3; k++) { const p = A.ix[i + k], q = A.ix[i + (k + 1) % 3], a = A.id[p], b = A.id[q]; if (a === b) continue; const id = a < b ? `${a},${b}` : `${b},${a}`; edge.set(id, edge.has(id) ? null : [p, q]); }
    for (const s of 'lr') {
      const H = at(`thigh_${s}`), K = at(`calf_${s}`), way = H.clone().sub(K), long = way.length(), row = new Map(), bone = bones.indexOf(rig.bones[`thigh_${s}`]), own = new RegExp(`^(thigh|calf)_${s}$`), high = i => A.P[i].clone().sub(K).dot(way) / long ** 2; if (bone < 0) continue;
      const line = i => { if (row.has(i)) return row.get(i); const u0 = high(i), out = A.P[i].clone().sub(K).addScaledVector(way, -u0), r = out.length(); out.normalize(); row.set(i, pos.length / 3); for (let k = 0; k <= rings; k++) { const f = k / rings, p = K.clone().addScaledVector(way, u0 + (Math.max(u0, to) - u0) * f).addScaledVector(out, r * (1 + (full - 1) * f)).applyMatrix4(back), n = out.clone().transformDirection(back).lerp(new THREE.Vector3().fromBufferAttribute(g.normal, i), 1 - f).normalize(); if (k) { pos.push(...p); nor.push(...n); J.push(bone, 0, 0, 0); W.push(1, 0, 0, 0); } else { pos.push(g.position.getX(i), g.position.getY(i), g.position.getZ(i)); nor.push(g.normal.getX(i), g.normal.getY(i), g.normal.getZ(i)); for (let c = 0; c < 4; c++) { J.push(g.skinIndex.getComponent(i, c)); W.push(g.skinWeight.getComponent(i, c)); } } uv.push(g.uv.getX(i), g.uv.getY(i)); } return row.get(i); };
      for (const e of edge.values()) { if (!e || !e.every(i => own.test(ruled(body, i)) && high(i) > 0.05 && high(i) < 0.95)) continue; const [a, b] = e.map(line); for (let k = 0; k < rings; k++) idx.push(b + k, a + k, a + k + 1, b + k, a + k + 1, b + k + 1); }
    }
    if (!idx.length) return null; const G = new THREE.BufferGeometry(); for (const [k, L, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['skinWeight', W, 4]]) G.setAttribute(k, new THREE.Float32BufferAttribute(L, n)); G.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(J, 4)); G.setIndex(idx);
    const m = new THREE.SkinnedMesh(G, body.material); m.position.copy(body.position); m.quaternion.copy(body.quaternion); m.scale.copy(body.scale); body.parent.add(m); m.bind(body.skeleton, body.bindMatrix); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m;
  }
  function mend(THREE, mesh, { off = 0.5, times = 4 } = {}) {
    const A = shape(THREE, mesh), g = mesh.geometry = mesh.geometry.clone(), I = g.attributes.skinIndex, W = g.attributes.skinWeight, n = A.P.length, by = Array.from({ length: n }, () => null), beside = new Map(), get = (a, i, c) => a.getComponent(i, c);
    for (let i = 0; i < n; i++) { const w = by[A.id[i]] ||= new Map(); if (A.id[i] === i) for (let c = 0; c < 4; c++) if (get(W, i, c) > 0) w.set(get(I, i, c), (w.get(get(I, i, c)) || 0) + get(W, i, c)); }
    for (let i = 0; i < A.ix.length; i += 3) for (let j = 0; j < 3; j++) { const a = A.id[A.ix[i + j]]; if (!beside.has(a)) beside.set(a, new Set()); for (const k of [1, 2]) beside.get(a).add(A.id[A.ix[i + (j + k) % 3]]); }
    const changed = new Set();
    for (let r = 0; r < times; r++) {
      const next = []; for (const [i, S] of beside) { const m = new Map(); for (const j of S) for (const [b, w] of by[j]) m.set(b, (m.get(b) || 0) + w / S.size); let d = 0; for (const b of new Set([...m.keys(), ...by[i].keys()])) d += Math.abs((m.get(b) || 0) - (by[i].get(b) || 0)) / 2; if (d > off) next.push([i, m]); }
      if (!next.length) break; for (const [i, m] of next) { by[i] = m; changed.add(i); }
    }
    for (let i = 0; i < n; i++) if (changed.has(A.id[i])) { const top = [...by[A.id[i]]].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, q) => s + q[1], 0); for (let c = 0; c < 4; c++) { I.setComponent(i, c, top[c] ? top[c][0] : 0); W.setComponent(i, c, top[c] ? top[c][1] / sum : 0); } }
    I.needsUpdate = W.needsUpdate = true; return changed.size;
  }
  function follow(THREE, skin, mesh, { which = /./, points = 4 } = {}) {
    const g = mesh.geometry = mesh.geometry.clone(), P = g.attributes.position, S = skin.geometry.attributes.position, V = (a, i) => new THREE.Vector3().fromBufferAttribute(a, i), near = [];
    for (let i = 0; i < P.count; i++) { const p = V(P, i), best = []; for (let j = 0; j < S.count; j++) { const d = p.distanceToSquared(V(S, j)); if (best.length < points || d < best[best.length - 1][0]) { best.push([d, j]); best.sort((a, b) => a[0] - b[0]); best.length = Math.min(points, best.length); } } const w = best.map(q => 1 / (Math.sqrt(q[0]) + 1e-4)), sum = w.reduce((a, b) => a + b, 0); near.push(best.map((q, k) => [q[1], w[k] / sum])); }
    g.morphAttributes.position = g.morphAttributes.position.map(a => a.clone()); let n = 0;
    for (const [name, k] of Object.entries(mesh.morphTargetDictionary || {})) {
      const from = (skin.morphTargetDictionary || {})[name]; if (from === undefined || !which.test(name)) continue; const A = skin.geometry.morphAttributes.position[from], B = g.morphAttributes.position[k], rel = skin.geometry.morphTargetsRelative, mine = g.morphTargetsRelative; n++;
      for (let i = 0; i < P.count; i++) { const d = new THREE.Vector3(); for (const [j, w] of near[i]) { const v = V(A, j); if (!rel) v.sub(V(S, j)); d.addScaledVector(v, w); } if (!mine) d.add(V(P, i)); B.setXYZ(i, d.x, d.y, d.z); }
    }
    mesh.updateMorphTargets(); return n;
  }
  // the weight two bones share is dealt out again by how far along each point lies
  function soften(THREE, mesh, bone, child, tip, { over = 0.07 } = {}) {
    const A = shape(THREE, mesh), g = mesh.geometry = mesh.geometry.clone(), I = g.attributes.skinIndex, W = g.attributes.skinWeight, names = mesh.skeleton.bones, a = names.indexOf(bone), b = names.indexOf(child), wp = q => q.getWorldPosition(new THREE.Vector3()); let n = 0; if (a < 0 || b < 0) return 0;
    const at = wp(child), way = (tip ? tip.clone() : at.clone().multiplyScalar(2).sub(wp(bone))).sub(at).normalize();
    for (let i = 0; i < I.count; i++) {
      const w = [0, 1, 2, 3].map(c => [I.getComponent(i, c), W.getComponent(i, c)]), sum = w.reduce((s, [j, v]) => s + (j === a || j === b ? v : 0), 0); if (sum <= 0) continue;
      const u = Math.min(1, Math.max(0, A.P[i].clone().sub(at).dot(way) / over + 0.5)), k = u * u * (3 - 2 * u), rest = w.filter(([j, v]) => j !== a && j !== b && v > 0).sort((x, y) => y[1] - x[1]).slice(0, 2), all = [[a, sum * (1 - k)], [b, sum * k], ...rest], total = all.reduce((s, q) => s + q[1], 0);
      for (let c = 0; c < 4; c++) { I.setComponent(i, c, all[c] ? all[c][0] : 0); W.setComponent(i, c, all[c] ? all[c][1] / total : 0); } n++;
    }
    I.needsUpdate = W.needsUpdate = true; return n;
  }
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), step = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
  function fit(THREE, rig, mesh, { waist, hem, from, seat, gap = 0.008, sleeve = 0.011 } = {}) {
    const g = mesh.geometry, N = g.attributes.normal, J = g.attributes.skinIndex, W = g.attributes.skinWeight, uv = g.attributes.uv, { P, id: weld, ix } = shape(THREE, mesh), I = Array.from(ix), n = P.length, names = mesh.skeleton.bones.map(b => b.name), high = b => rig.bones[b].getWorldPosition(new THREE.Vector3()).y, hip = high('thigh_l'), scale = hip / 0.967;
    waist ??= high('spine_01') + 0.02 * scale; hem ??= high('pelvis') + 0.034 * scale; from ??= high('spine_02') + 0.09 * scale; seat ??= hip - 0.067 * scale;
    const back = mesh.matrixWorld.clone().invert(), turn = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld), pos = P.map(p => p.toArray()), was = pos.map(p => p.slice()), nor = P.map((_, i) => new THREE.Vector3().fromBufferAttribute(N, i).applyMatrix3(turn).normalize().toArray());
    // points joined by faces are one garment, and the one that reaches the chest is the shirt
    const par = pos.map((_, i) => i), find = x => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; }; weld.forEach((w, i) => { par[find(i)] = find(w); }); for (let t = 0; t < I.length; t += 3) for (const k of [1, 2]) par[find(I[t + k])] = find(I[t]);
    const tops = {}; pos.forEach((p, i) => { const k = find(i); tops[k] = Math.max(tops[k] ?? -1, p[1]); }); const chest = high('spine_03'), shirt = pos.map((_, i) => tops[find(i)] > chest);
    const count = new Map(); for (let t = 0; t < I.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const k = [weld[I[t + a]], weld[I[t + b]]].sort((x, y) => x - y).join(); count.set(k, count.has(k) ? null : [I[t + a], I[t + b]]); }
    const open = [...count.values()].filter(Boolean), hems = open.filter(e => e.every(i => shirt[i] && was[i][1] < high('spine_02'))), rim = open.filter(e => e.every(i => !shirt[i] && was[i][1] > 0.75 * hip)); if (!hems.length || !rim.length) return false;
    const mid = (z => (Math.min(...z) + Math.max(...z)) / 2)(rim.flat().map(i => was[i][2])), round = i => Math.atan2(was[i][0], was[i][2] - mid);
    const skin = pos.map((_, i) => { const o = new Map(); for (let k = 0; k < 4; k++) { const w = W.getComponent(i, k), j = J.getComponent(i, k); if (w > 0) o.set(j, (o.get(j) || 0) + w); } return o; }), blend = list => { const o = new Map(); for (const [m, k] of list) if (k > 0) for (const [b, w] of m) o.set(b, (o.get(b) || 0) + w * k); return o; };
    // a garment as it is met going straight out from the middle at a height: how far, and the bones that move it there
    const surface = (keep, at, sk) => { const T = []; for (let t = 0; t < I.length; t += 3) { const v = [I[t], I[t + 1], I[t + 2]]; if (!keep(v[0])) continue; const y = v.map(i => at[i][1]); T.push([v, Math.min(...y), Math.max(...y)]); }
      return (a, y) => { const dx = Math.sin(a), dz = Math.cos(a); let best = null; for (const [v, lo, hi] of T) { if (y < lo - 1e-6 || y > hi + 1e-6) continue; const [A, B, C] = v.map(i => at[i]), e1 = B.map((x, k) => x - A[k]), e2 = C.map((x, k) => x - A[k]), h = [-dz * e2[1], dz * e2[0] - dx * e2[2], dx * e2[1]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]; if (Math.abs(det) < 1e-13) continue;
        const s = [-A[0], y - A[1], mid - A[2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det; if (u < -1e-4 || u > 1.0001) continue; const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], w = (dx * q[0] + dz * q[2]) / det; if (w < -1e-4 || u + w > 1.0001) continue; const r = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det; if (r > 0 && r < 0.45 * scale && (!best || r > best.r)) best = { r, v, k: [1 - u - w, u, w] }; }
        return best && { r: best.r, bones: blend(best.v.map((i, k) => [sk[i], clamp(best.k[k])])) }; }; };
    const heights = E => { const L = [...new Map(E.flat().map(i => [weld[i], [round(i), was[i][1]]])).values()].sort((a, b) => a[0] - b[0]); return a => { const k = L.findIndex(q => q[0] > a), [p, q] = k <= 0 ? [L[L.length - 1], L[0]] : [L[k - 1], L[k]], T = 2 * Math.PI, d = ((q[0] - p[0]) % T + T) % T, u = ((a - p[0]) % T + T) % T; return p[1] + (q[1] - p[1]) * clamp(d ? u / d : 0); }; };
    const top = heights(rim), bottom = heights(hems), cloth = surface(i => shirt[i], was, skin), moved = new Uint8Array(n), newSkin = skin.slice(), torso = i => { let w = 0; for (const [b, k] of skin[i]) if (/^(clavicle|upperarm|lowerarm|hand)/.test(names[b])) w += k; return w < 0.3; };
    // the trousers, up to the waist and in to it
    pos.forEach((p, i) => { if (shirt[i] || p[1] <= seat) return; const a = round(i), u = (p[1] - seat) / (top(a) - seat), y = seat + (waist - seat) * u, r = Math.hypot(p[0], p[2] - mid), c = cloth(a, Math.max(bottom(a) + 0.004, y)), k = step(0.25, 1, u), R = c ? r + (Math.min(c.r - gap - 0.006, r * 1.06) - r) * k : r, l = step(hem - 0.022 * scale, waist - 0.015 * scale, y); p[0] = Math.sin(a) * R; p[1] = y; p[2] = mid + Math.cos(a) * R; moved[i] = 1; if (c) newSkin[i] = blend([[skin[i], 1 - l], [c.bones, l]]); });
    const denim = surface(i => !shirt[i], pos, newSkin);
    // the shirt, taken up, lying on the trousers as far as they go
    pos.forEach((p, i) => { if (!shirt[i] || p[1] >= from || !torso(i)) return; const a = round(i), y = from - (from - p[1]) * (from - hem) / (from - bottom(a)), c = cloth(a, y), d = denim(a, Math.min(y, waist - 0.002)), low = step(waist + 0.035 * scale, waist - 0.005, y), s = step(from, hem, y), fold = (0.0016 * Math.sin(a * 9 + 0.6) + 0.0012 * Math.sin(a * 4 + 2)) * s; let R = c ? c.r : Math.hypot(p[0], p[2] - mid); if (d) R += (d.r + gap + 0.003 * step(hem, waist, y) - R) * low; R += fold;
      p[0] = Math.sin(a) * R; p[1] = y; p[2] = mid + Math.cos(a) * R; moved[i] = 1; newSkin[i] = blend([[c ? c.bones : skin[i], 1 - (d ? low : 0)], [d ? d.bones : skin[i], d ? low : 0]]); });
    // what of the trousers is under the shirt goes well in under it
    pos.forEach((p, i) => { if (shirt[i] || p[1] < hem + 0.004) return; const k = 1 - 0.028 * scale * step(hem + 0.002, hem + 0.03 * scale, p[1]) / Math.hypot(p[0], p[2] - mid); p[0] *= k; p[2] = mid + (p[2] - mid) * k; });
    const arm = new Set(names.flatMap((q, i) => /^(upperarm|lowerarm)/.test(q) ? [i] : []));
    pos.forEach((p, i) => { if (!shirt[i]) return; let w = 0; for (const [b, k] of skin[i]) if (arm.has(b)) w += k; if (w > 0.2) { const o = sleeve * step(0.2, 0.7, w); for (let c = 0; c < 3; c++) p[c] += nor[weld[i]][c] * o; } });
    // light falls on them as they lie now
    const sum = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); for (let t = 0; t < I.length; t += 3) { const v = [I[t], I[t + 1], I[t + 2]]; if (!v.some(i => moved[i])) continue; a.set(...pos[v[0]]); b.set(...pos[v[1]]).sub(a); c.set(...pos[v[2]]).sub(a); b.cross(c); for (const i of v) { const s = sum.get(weld[i]) || new THREE.Vector3(); s.add(b); sum.set(weld[i], s); } }
    pos.forEach((_, i) => { const s = moved[i] && sum.get(weld[i]); if (s && s.lengthSq() > 1e-16) nor[i] = s.clone().normalize().toArray(); });
    // the hem turned in to the trousers
    const UV = pos.map((_, i) => [uv.getX(i), uv.getY(i)]), idx = [], out = new Map(), into = new Map(), add = (p, i, q) => { pos.push(p); nor.push(q); UV.push(UV[i]); newSkin.push(newSkin[i]); return pos.length - 1; };
    for (let t = 0; t < I.length; t += 3) if ([0, 1, 2].some(k => shirt[I[t + k]] || pos[I[t + k]][1] < hem + 0.012 * scale)) idx.push(I[t], I[t + 1], I[t + 2]);
    const lip = i => { const w = weld[i]; if (!out.has(w)) { const p = pos[w], ang = Math.atan2(p[0], p[2] - mid), d = denim(ang, p[1]), r = (d ? d.r : Math.hypot(p[0], p[2] - mid) - gap) - 0.004; out.set(w, add(p.slice(), w, [0, -1, 0])); into.set(w, add([Math.sin(ang) * r, p[1] + 0.002, mid + Math.cos(ang) * r], w, [0, -1, 0])); } return [out.get(w), into.get(w)]; };
    for (const [i, j] of hems) { const [p, q] = lip(i), [r, s] = lip(j); idx.push(p, r, s, p, s, q); }
    for (const m of [mesh].flatMap(q => q.material)) { m.shadowSide ??= THREE.BackSide; m.side = THREE.DoubleSide; }
    const G = new THREE.BufferGeometry(), M = pos.length, js = new Uint16Array(M * 4), ws = new Float32Array(M * 4), un = new THREE.Matrix3().getNormalMatrix(back), v = new THREE.Vector3(); newSkin.forEach((m, i) => { const L = [...m].sort((x, y) => y[1] - x[1]).slice(0, 4), S = L.reduce((q, x) => q + x[1], 0) || 1; L.forEach(([bn, w], k) => { js[i * 4 + k] = bn; ws[i * 4 + k] = w / S; }); });
    G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos.flatMap(p => v.set(...p).applyMatrix4(back).toArray())), 3)); G.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor.flatMap(p => v.set(...p).applyMatrix3(un).normalize().toArray())), 3)); G.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(UV.flat()), 2)); G.setAttribute('skinIndex', new THREE.BufferAttribute(js, 4)); G.setAttribute('skinWeight', new THREE.BufferAttribute(ws, 4)); G.setIndex(idx); mesh.geometry = G; return true;
  }
  // the seat and the outer hips let out to a person's own size, and the gap between the thighs closed at the top
  function hips(THREE, rig, mesh, { back = 0.054, drop = 0.04, side = 0.104, inner = 0.008, tall } = {}) {
    const g = mesh.geometry, { P } = shape(THREE, mesh), at = b => rig.bones[b].getWorldPosition(new THREE.Vector3()), L = at('thigh_l'), c = L.clone().add(at('thigh_r')).multiplyScalar(0.5); tall ??= L.y / 0.535; const half = Math.abs(L.x - c.x), I = g.attributes.skinIndex, W = g.attributes.skinWeight, names = mesh.skeleton.bones.map(b => b.name), low = P.map((_, i) => { let w = 0; for (let k = 0; k < 4; k++) if (/^(pelvis|thigh|spine_01)/.test(names[I.getComponent(i, k)])) w += W.getComponent(i, k); return step(0.3, 0.8, w); });
    const bell = x => Math.exp(-0.5 * x * x), O = c.y - 0.016 * tall, hip = P.filter((p, i) => low[i] > 0.5 && Math.abs(p.y - O) < 0.03);
    // how far the seat goes behind the joint at each height, as it is and as it should be: fullest at drop below the joint, easing into the belt and the thigh
    const S = c.y - drop * tall, belt = c.y + 0.024 * tall, fold = S - 0.1 * tall, seat = P.filter((p, i) => low[i] > 0.5 && Math.abs(Math.abs(p.x - c.x) - 0.75 * half) < 0.03), steps = 18, H = Array.from({ length: steps + 1 }, (_, i) => fold + (belt - fold) * i / steps), deep = H.map(y => { let sum = 0, all = 0; for (const p of seat) if (p.z < c.z) { const w = bell((p.y - y) / (0.006 * tall)); sum += w * (c.z - p.z); all += w; } return sum / all; });
    const is = y => { const u = clamp((y - fold) / (belt - fold)) * steps, i = Math.min(steps - 1, Math.floor(u)); return deep[i] + (deep[i + 1] - deep[i]) * (u - i); }, full = back * tall, be = y => y > S ? deep[steps] + (full - deep[steps]) * step(belt, S, y) : deep[0] + (full - deep[0]) * step(fold, S, y);
    const more = Math.max(0, full - is(S)), wide = Math.max(0, side * tall - Math.max(...hip.map(p => Math.abs(p.x - c.x)))), inv = mesh.matrixWorld.clone().invert(), v = new THREE.Vector3(), pos = g.attributes.position.clone();
    P.forEach((p, i) => { if (!low[i]) return; const x = (p.x - c.x) / half, y = p.y, z = p.z - c.z, rear = step(0.006, -0.039, z / tall), k = low[i]; v.copy(p);
      if (more && y > fold && y < belt) v.z += k * rear * z * (be(y) / is(y) - 1) * (0.45 + 0.55 * bell((Math.abs(x) - 0.75) / 0.55)); v.x += k * Math.sign(x) * wide * step(0.55, 1.15, Math.abs(x)) * bell((y - O) / ((y > O ? 0.03 : 0.08) * tall));
      const crotch = c.y - 0.055 * tall; if (Math.abs(x) < 1 && y < crotch + 0.03 * tall) v.x -= k * Math.sign(x) * inner * tall * step(0.95, 0.35, Math.abs(x)) * step(0.03, 0.12, Math.abs(x)) * bell((y - crotch + 0.03 * tall) / (0.045 * tall)); v.applyMatrix4(inv); pos.setXYZ(i, v.x, v.y, v.z); });
    mesh.geometry = g.clone(); mesh.geometry.setAttribute('position', pos); const { P: Q, id, ix } = shape(THREE, mesh), sum = Q.map(() => new THREE.Vector3()), e = new THREE.Vector3(), f = new THREE.Vector3(); for (let t = 0; t < ix.length; t += 3) { const [i, j, k] = [ix[t], ix[t + 1], ix[t + 2]]; e.copy(Q[j]).sub(Q[i]); f.copy(Q[k]).sub(Q[i]); e.cross(f); for (const q of [i, j, k]) sum[id[q]].add(e); }
    const nor = g.attributes.normal.clone(), un = new THREE.Matrix3().getNormalMatrix(inv); Q.forEach((q, i) => { if (q.distanceTo(P[i]) < 1e-4) return; e.copy(sum[id[i]]).applyMatrix3(un).normalize(); if (e.lengthSq()) nor.setXYZ(i, e.x, e.y, e.z); }); mesh.geometry.setAttribute('normal', nor); return { back: more, side: wide };
  }

  // smoothed as it is made, each point's way from the smooth surface is kept in that surface's own frame, and put back on the bent one
  function paint(THREE, mesh, ground, { on = /./, least = 0.1, near = 75, reach = 80, out = 16 } = {}) {
    const t = mesh.material.map, im = t && t.image; if (!im) return 0; const g = mesh.geometry, uv = g.attributes.uv, ix = g.index ? g.index.array : Uint32Array.from({ length: uv.count }, (_, i) => i), c = document.createElement('canvas'), w = c.width = im.width, h = c.height = im.height, x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const D = x.getImageData(0, 0, w, h), d = D.data;
    const G = new THREE.Color(ground).getHexString().match(/../g).map(v => parseInt(v, 16)), off = i => Math.max(...G.map((v, j) => Math.abs(d[4 * i + j] - v))), bare = new Set();
    for (let f = 0; f < ix.length; f += 3) {
      if (mesh.isSkinnedMesh && ![0, 1, 2].some(j => on.test(ruled(mesh, ix[f + j])))) continue; const [A, B, C] = [0, 1, 2].map(j => { const i = ix[f + j], v = uv.getY(i); return [uv.getX(i) * w - 0.5, (t.flipY ? 1 - v : v) * h - 0.5]; }), all = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (Math.abs(all) < 0.5) continue;
      const box = [0, 1].map(j => [Math.max(0, Math.floor(Math.min(A[j], B[j], C[j])) - out), Math.min([w, h][j] - 1, Math.ceil(Math.max(A[j], B[j], C[j])) + out)]), edge = (P, Q, a, b) => Math.sign(all) * ((Q[0] - P[0]) * (b - P[1]) - (Q[1] - P[1]) * (a - P[0])) / Math.hypot(Q[0] - P[0], Q[1] - P[1]), L = []; let n = 0, none = 0;
      for (let b = box[1][0]; b <= box[1][1]; b++) for (let a = box[0][0]; a <= box[0][1]; a++) { const e = Math.min(edge(A, B, a, b), edge(B, C, a, b), edge(C, A, a, b)); if (!(e > -out)) continue; const i = b * w + a, k = off(i); if (e >= 0) { n++; if (k < 4) none++; } if (k < near) L.push(i); }
      if (n && none / n >= least) for (const i of L) bare.add(i);
    }
    // the painted colors spread in from the edge, a ring at a time
    const around = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1]; let left = [...bare], n = 0;
    for (let r = 0; r < reach && left.length; r++) { const put = [], wait = []; for (const i of left) { const L = around.map(k => i + k).filter(j => j >= 0 && j < w * h && !bare.has(j) && off(j) >= near); if (L.length) put.push([i, ...[0, 1, 2].map(c => L.reduce((s, j) => s + d[4 * j + c], 0) / L.length)]); else wait.push(i); } if (!put.length) break; for (const [i, ...v] of put) { for (let c = 0; c < 3; c++) d[4 * i + c] = v[c]; bare.delete(i); n++; } left = wait; }
    if (!n) return 0; x.putImageData(D, 0, 0); const map = t.clone(); map.source = new THREE.Source(c); map.needsUpdate = true; mesh.material.map = map; return n;
  }
  function soft(THREE, mesh, { wide = 0.035, fine = 0, round = null } = {}) {
    const A = shape(THREE, mesh), geo = mesh.geometry, I = geo.attributes.skinIndex, W = geo.attributes.skinWeight, first = [], key = new Map(), of = Array.from(A.id, i => { if (!key.has(i)) { key.set(i, first.length); first.push(i); } return key.get(i); }), n0 = first.length, uv = geo.attributes.uv ? Array.from(geo.attributes.uv.array) : null; let idx = Array.from(A.ix);
    const rest = first.flatMap(i => A.P[i].toArray()), from = [], V = i => new THREE.Vector3(rest[3 * i], rest[3 * i + 1], rest[3 * i + 2]), shades = () => { const N = Array.from({ length: rest.length / 3 }, () => new THREE.Vector3()); for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => of[idx[i + k]]), p = V(a), f = V(b).sub(p).cross(V(c).sub(p)); N[a].add(f); N[b].add(f); N[c].add(f); } return N.map(v => v.normalize()); };
    for (let round = 0; fine && round < 3; round++) { const N = shades(), made = new Map(), mids = new Map(), next = [];
      const half = (i, j) => { const a = of[i], b = of[j]; if (a === b) return -1; const p = V(a), q = V(b); if (p.distanceTo(q) <= fine) return -1; const id = i < j ? `${i},${j}` : `${j},${i}`; if (made.has(id)) return made.get(id); const w = a < b ? `${a},${b}` : `${b},${a}`; let m = mids.get(w); if (m === undefined) { m = rest.length / 3; mids.set(w, m); from.push(a, b); const c = p.clone().lerp(q, 0.5), x = c.clone().addScaledVector(N[a], -c.clone().sub(p).dot(N[a])), y = c.clone().addScaledVector(N[b], -c.clone().sub(q).dot(N[b])); if (N[a].dot(N[b]) > 0.5) c.lerp(x.lerp(y, 0.5), 0.7); rest.push(c.x, c.y, c.z); } of.push(m); if (uv) uv.push((uv[2 * i] + uv[2 * j]) / 2, (uv[2 * i + 1] + uv[2 * j + 1]) / 2); made.set(id, of.length - 1); return of.length - 1; };
      for (let i = 0; i < idx.length; i += 3) { let T = [idx[i], idx[i + 1], idx[i + 2]], m = [half(T[0], T[1]), half(T[1], T[2]), half(T[2], T[0])]; const c = m.filter(x => x >= 0).length, spin = k => { T = [T[k], T[(k + 1) % 3], T[(k + 2) % 3]]; m = [m[k], m[(k + 1) % 3], m[(k + 2) % 3]]; }; if (!c) next.push(...T); else if (c === 3) next.push(T[0], m[0], m[2], m[0], T[1], m[1], m[2], m[1], T[2], m[0], m[1], m[2]); else if (c === 1) { spin(m.findIndex(x => x >= 0)); next.push(T[0], m[0], T[2], m[0], T[1], T[2]); } else { spin((m.findIndex(x => x < 0) + 1) % 3); next.push(m[0], T[1], m[1], T[0], m[0], m[1], T[0], m[1], T[2]); } }
      idx = next; if (!made.size) break; }
    const n = rest.length / 3, count = of.length, tri = Int32Array.from(idx, i => of[i]), edge = new Map(); let sum = 0, many = 0; for (let i = 0; i < tri.length; i += 3) for (let k = 0; k < 3; k++) { const a = tri[i + k], b = tri[i + (k + 1) % 3]; if (a === b) continue; const id = a < b ? a * n + b : b * n + a; edge.set(id, (edge.get(id) || 0) + 1); }
    // an open edge is smoothed only along itself, so a cuff stays round the wrist
    const beside = Array.from({ length: n }, () => []), rim = new Uint8Array(n); for (const [id, c] of edge) if (c === 1) rim[Math.floor(id / n)] = rim[id % n] = 1; for (const [id, c] of edge) { const a = Math.floor(id / n), b = id % n; sum += V(a).distanceTo(V(b)); many++; if (!rim[a] || c === 1) beside[a].push(b); if (!rim[b] || c === 1) beside[b].push(a); }
    const long = sum / many, rounds = clamp(Math.round(4 * (wide / long) ** 2), 2, 60), start = new Int32Array(n + 1), near = []; beside.forEach((L, i) => { start[i] = near.length; near.push(...L); }); start[n] = near.length; const next = Int32Array.from(near), side = Int32Array.from(beside, (L, i) => L.length ? L.reduce((a, b) => V(i).distanceTo(V(b)) > V(i).distanceTo(V(a)) ? b : a) : i);
    let X = new Float64Array(3 * n), Y = new Float64Array(3 * n); const N = new Float64Array(3 * n), D = new Float64Array(3 * n);
    const smooth = () => { for (let r = 0; r < rounds; r++) { for (let i = 0; i < n; i++) { const a = start[i], b = start[i + 1], k = 3 * i; if (a === b) { Y[k] = X[k]; Y[k + 1] = X[k + 1]; Y[k + 2] = X[k + 2]; continue; } let x = 0, y = 0, z = 0; for (let j = a; j < b; j++) { const m = 3 * next[j]; x += X[m]; y += X[m + 1]; z += X[m + 2]; } const w = 0.5 / (b - a); Y[k] = 0.5 * X[k] + w * x; Y[k + 1] = 0.5 * X[k + 1] + w * y; Y[k + 2] = 0.5 * X[k + 2] + w * z; } const t = X; X = Y; Y = t; } };
    const normals = P => { N.fill(0); for (let i = 0; i < tri.length; i += 3) { const a = 3 * tri[i], b = 3 * tri[i + 1], c = 3 * tri[i + 2], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; N[a] += x; N[a + 1] += y; N[a + 2] += z; N[b] += x; N[b + 1] += y; N[b + 2] += z; N[c] += x; N[c + 1] += y; N[c + 2] += z; } for (let k = 0; k < 3 * n; k += 3) { const l = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1; N[k] /= l; N[k + 1] /= l; N[k + 2] /= l; } };
    // each point's frame on the smooth surface: out of it, toward one neighbor, and across. go(k, frame) for each
    const F = new Float64Array(9), frames = go => { normals(X); for (let i = 0; i < n; i++) { const k = 3 * i, m = 3 * side[i], a = N[k], b = N[k + 1], c = N[k + 2]; let x = X[m] - X[k], y = X[m + 1] - X[k + 1], z = X[m + 2] - X[k + 2]; const d = x * a + y * b + z * c; x -= d * a; y -= d * b; z -= d * c; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; F[0] = a; F[1] = b; F[2] = c; F[3] = x; F[4] = y; F[5] = z; F[6] = b * z - c * y; F[7] = c * x - a * z; F[8] = a * y - b * x; go(k); } };
    X.set(rest); smooth(); frames(k => { const x = rest[k] - X[k], y = rest[k + 1] - X[k + 1], z = rest[k + 2] - X[k + 2]; for (let j = 0; j < 3; j++) D[k + j] = x * F[3 * j] + y * F[3 * j + 1] + z * F[3 * j + 2]; });
    const G = new THREE.BufferGeometry(), PA = new THREE.BufferAttribute(new Float32Array(3 * count), 3), NA = new THREE.BufferAttribute(new Float32Array(3 * count), 3), out = new Float64Array(3 * n); G.setAttribute('position', PA); G.setAttribute('normal', NA); if (uv) G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(idx); const drawn = new THREE.Mesh(G, mesh.material); drawn.castShadow = drawn.receiveShadow = true; drawn.frustumCulled = false; drawn.visible = false;
    const raw = new Float64Array(3 * n0), J4 = new Int32Array(4 * n0), W4 = new Float64Array(4 * n0), bones = mesh.skeleton.bones, M = new Float64Array(12 * bones.length), T = new THREE.Matrix4(), v = new THREE.Vector3(); first.forEach((i, j) => { v.fromBufferAttribute(geo.attributes.position, i).applyMatrix4(mesh.bindMatrix); raw.set(v.toArray(), 3 * j); let s = 0; for (let c = 0; c < 4; c++) s += W.getComponent(i, c); for (let c = 0; c < 4; c++) { J4[4 * j + c] = I.getComponent(i, c); W4[4 * j + c] = W.getComponent(i, c) / (s || 1); } });
    // the points that turn about a joint, split ones too, with the bones each follows, and each bone's movement as a dual quaternion and a scale
    const turns = [], Q = new Float64Array(9 * bones.length), q0 = new THREE.Quaternion(), t0 = new THREE.Vector3(), s0 = new THREE.Vector3(), B = new Float64Array(9);
    if (round) { const all = [], turn = []; for (let i = 0; i < n; i++) { let w = new Map(), at, t = false; if (i < n0) { for (let c = 0; c < 4; c++) if (W4[4 * i + c]) w.set(J4[4 * i + c], (w.get(J4[4 * i + c]) || 0) + W4[4 * i + c]); at = [...raw.subarray(3 * i, 3 * i + 3)]; t = [...w.keys()].some(b => round.test(bones[b].name)); } else { const a = from[2 * (i - n0)], b = from[2 * (i - n0) + 1]; for (const m of [all[a].w, all[b].w]) for (const [j, v] of m) w.set(j, (w.get(j) || 0) + v / 2); at = all[a].at.map((v, c) => (v + all[b].at[c]) / 2); t = turn[a] || turn[b]; } all.push({ w, at }); turn.push(t); if (t) { const L = [...w].sort((a, b) => b[1] - a[1]); turns.push({ i, at, j: L.map(q => 9 * q[0]), w: L.map(q => q[1]) }); } } }
    const about = ({ i, at, j, w: W }) => { const k = 3 * i, l = j[0]; B.fill(0); for (let q = 0; q < j.length; q++) { const m = j[q], w = W[q], d = Q[m] * Q[l] + Q[m + 1] * Q[l + 1] + Q[m + 2] * Q[l + 2] + Q[m + 3] * Q[l + 3] < 0 ? -w : w; for (let c = 0; c < 8; c++) B[c] += d * Q[m + c]; B[8] += w * Q[m + 8]; }
      const u = 1 / Math.hypot(B[0], B[1], B[2], B[3]); for (let c = 0; c < 8; c++) B[c] *= u; const [x, y, z, w, X1, Y1, Z1, W1] = B, a = at[0] * B[8], b = at[1] * B[8], c = at[2] * B[8], ex = 2 * (y * c - z * b), ey = 2 * (z * a - x * c), ez = 2 * (x * b - y * a);
      X[k] = a + w * ex + y * ez - z * ey + 2 * (w * X1 - W1 * x + y * Z1 - z * Y1); X[k + 1] = b + w * ey + z * ex - x * ez + 2 * (w * Y1 - W1 * y + z * X1 - x * Z1); X[k + 2] = c + w * ez + x * ey - y * ex + 2 * (w * Z1 - W1 * z + x * Y1 - y * X1); };
    function wear() {
      bones.forEach((b, j) => { const e = T.multiplyMatrices(b.matrixWorld, mesh.skeleton.boneInverses[j]).elements; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) M[12 * j + 4 * r + c] = e[4 * c + r]; if (!round) return;
        T.decompose(t0, q0, s0); const { x, y, z, w } = q0; Q.set([x, y, z, w, 0.5 * (t0.x * w + t0.y * z - t0.z * y), 0.5 * (t0.y * w + t0.z * x - t0.x * z), 0.5 * (t0.z * w + t0.x * y - t0.y * x), -0.5 * (t0.x * x + t0.y * y + t0.z * z), (s0.x + s0.y + s0.z) / 3], 9 * j); });
      for (let i = 0; i < n0; i++) { const k = 3 * i, a = raw[k], b = raw[k + 1], c = raw[k + 2]; let x = 0, y = 0, z = 0; for (let q = 0; q < 4; q++) { const w = W4[4 * i + q]; if (!w) continue; const m = 12 * J4[4 * i + q]; x += w * (M[m] * a + M[m + 1] * b + M[m + 2] * c + M[m + 3]); y += w * (M[m + 4] * a + M[m + 5] * b + M[m + 6] * c + M[m + 7]); z += w * (M[m + 8] * a + M[m + 9] * b + M[m + 10] * c + M[m + 11]); } X[k] = x; X[k + 1] = y; X[k + 2] = z; }
      for (let i = n0; i < n; i++) { const a = 3 * from[2 * (i - n0)], b = 3 * from[2 * (i - n0) + 1]; for (let c = 0; c < 3; c++) X[3 * i + c] = (X[a + c] + X[b + c]) / 2; } turns.forEach(about);
      smooth(); frames(k => { for (let c = 0; c < 3; c++) out[k + c] = X[k + c] + D[k] * F[c] + D[k + 1] * F[3 + c] + D[k + 2] * F[6 + c]; }); normals(out);
      for (let i = 0; i < count; i++) { const k = 3 * of[i]; for (let c = 0; c < 3; c++) { PA.array[3 * i + c] = out[k + c]; NA.array[3 * i + c] = N[k + c]; } } PA.needsUpdate = NA.needsUpdate = true; mesh.visible = false; drawn.visible = true; return drawn;
    }
    return { mesh: drawn, wear, off() { drawn.visible = false; mesh.visible = true; }, points: n, rounds };
  }
  return { cover, thighs, mend, follow, paint, soften, fit, hips, soft };
})();
if (typeof module !== 'undefined') module.exports = Clothes;
