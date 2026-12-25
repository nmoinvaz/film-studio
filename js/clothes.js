// Clothes: a dressed, rigged figure whose clothes don't come through each other as it moves. A boot's shaft cuts through a trouser
// leg that bends otherwise than it does, and a seam tied to the wrong bone stands up in a spike when the figure folds.
//
//   rig.reset(); rig.place([0, 0, 0], 0);            // once, standing as it rests
//   Clothes.cover(THREE, trousers, boots);           // the boots under the trousers are no longer drawn
//   Clothes.mend(THREE, trousers);
//   Clothes.follow(THREE, skin, brows);              // the brows stay on the skin as a face moves
//
//   cover(THREE, over, under, { reach: 0.04, poke: 0.015, margin: 0.02 })   takes out every face of the mesh under that lies wholly beneath the
//     mesh over, up to reach metres below it, or no more than poke through it. Nothing goes within margin of a point the
//     cloth leaves bare, as at a hem. The insides of both are drawn, for where a bent ankle opens a gap. It returns how many faces went.
//   mend(THREE, mesh, { off: 0.5, times: 4 })   gives each point that follows other bones than its neighbors do their mean instead. off is
//     how much of its weight may differ, 0 to 1. It returns how many points changed.
//   follow(THREE, skin, mesh, { which: /./, points: 4 })   gives a mesh that lies on the skin, such as eyebrows, the skin's own movement for
//     each morph target they share whose name matches which, so the skin never comes up through it.
//   soften(THREE, mesh, bone, child, tip, { over: 0.07 })   spreads the bend between a bone and its child over that many metres along the
//     way to the point tip, for a shoe that folds in one sharp line at the toes. Call it on the shoe and on the foot inside it.
const Clothes = (function () {
  'use strict';
  // the points of a mesh as it stands, the ones in the same place counted as one, and its faces
  function shape(THREE, mesh) {
    mesh.updateWorldMatrix(true, false); if (mesh.skeleton) mesh.skeleton.update();
    const g = mesh.geometry, n = g.attributes.position.count, P = [], at = new Map(), id = new Int32Array(n);
    for (let i = 0; i < n; i++) { const v = mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld); P.push(v); const k = `${Math.round(v.x * 1e5)},${Math.round(v.y * 1e5)},${Math.round(v.z * 1e5)}`; if (!at.has(k)) at.set(k, i); id[i] = at.get(k); }
    return { P, id, ix: g.index ? g.index.array : Uint32Array.from({ length: n }, (_, i) => i) };
  }
  function cover(THREE, over, under, { reach = 0.04, poke = 0.015, margin = 0.02 } = {}) {
    const A = shape(THREE, over), B = shape(THREE, under), box = new THREE.Box3().setFromPoints(B.P).expandByScalar(reach), tris = [], near = new THREE.Vector3(), face = new THREE.Vector3(), hid = new Set(), seen = [];
    for (let i = 0; i < A.ix.length; i += 3) { const T = new THREE.Triangle(...[0, 1, 2].map(j => A.P[A.id[A.ix[i + j]]])); if (T.getArea() > 1e-9 && T.intersectsBox(box)) tris.push(T); }
    for (const i of new Set(B.id)) {
      const p = B.P[i]; let best = Infinity, d = 0; for (const T of tris) { T.closestPointToPoint(p, near); const e = near.distanceTo(p); if (e < best) { best = e; T.getNormal(face); d = p.clone().sub(near).dot(face); } }
      if (best < (d > 0 ? poke : reach) && Math.abs(d) > 0.8 * best) hid.add(i); else seen.push(p);
    }
    for (const i of hid) if (seen.some(p => p.distanceTo(B.P[i]) < margin)) hid.delete(i);
    const keep = []; for (let i = 0; i < B.ix.length; i += 3) if (![0, 1, 2].every(j => hid.has(B.id[B.ix[i + j]]))) keep.push(B.ix[i], B.ix[i + 1], B.ix[i + 2]);
    for (const m of [over, under].flatMap(q => q.material)) { m.shadowSide ??= THREE.BackSide; m.side = THREE.DoubleSide; }
    const gone = (B.ix.length - keep.length) / 3; if (gone) { under.geometry = under.geometry.clone(); under.geometry.setIndex(keep); under.geometry.clearGroups(); } return gone;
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
  return { cover, mend, follow, soften };
})();
if (typeof module !== 'undefined') module.exports = Clothes;
