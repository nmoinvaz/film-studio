// Solid: how thick a figure is. A skeleton is only lines, so two arms cross, a hand sinks into a back and a heavy man's elbow goes
// into his side with every joint in its range. This measures the body and its clothes from the meshes themselves, whoever
// it is, and says how far any point is from the skin as the figure is posed now.
//
//   const solid = Solid.create(THREE, rig);          // rig at rest. rig needs bones and meshes, as People gives them
//   ...pose the figure...; solid.now();              // reads the skin where it is now
//   const s = solid.near(hand, { on: /spine|clavicle/ });   // { p, n, d, bone }: the nearest skin, the way out of it, how far off
//
//   Solid.create(THREE, rig, { cell: 0.022, skip })   takes a point of skin or cloth from every cell metres of the meshes, except
//     those whose names match skip, by default the hair, the eyes and what is in the mouth
//   now(among)     moves the points with the pose. Call it once the figure is posed, and again after moving it. among moves only some of them
//   near(at, { on, off, reach })   the skin nearest a point in the world, or null past reach metres (0.5). d is how far out of it
//     the point is, below 0 inside. on and off are patterns for the bones whose skin counts and doesn't
//   skin(at, { on, off, soft: 0.022, among })   the same from all the points about there, as one smooth surface, so that what rests on it
//     doesn't jump from point to point. p is straight under the point, and off is how far it is from any skin, more than d past an edge. among is a list from about(at, r, { on, off }), to look in fewer
//   out(at, r, o)    the way a ball of radius r at a point has to go to be clear, a vector of no length if it already is
//   girth    how thick each part is about its bone, in metres: thigh, calf, foot, upperarm, lowerarm, hand, finger, chest and belly,
//     the last two from front to back
//   parts    what stands for the body in a hurry, each { name, a, b, r }: a line between two bones and how thick it is
//   inside(other, { least: 0.02 })   where this body's parts are inside another Solid's, or its own if other is left out, deepest
//     first, each { a, b, deep }. It reads the bones as they are, with no need of now()
//   tangled({ least: 0.03 })   where a figure goes through itself, deepest first, each { a, b, deep, p }: a thigh in the belly, by the skin, an
//     arm or a hand in a leg, and one leg in the other. p is where. A thigh pressed on the belly gives a few centimetres
//   part({ k: 1, most: 0.9 })   swings each elbow about the line from its shoulder to its hand until the forearms are out of
//     each other and out of the chest, for two hands on one club. The hands don't move. k is how much of it to do
//     and most the furthest an elbow may go, in radians
//     legs: true takes them out of the legs too, for hands down at a shoe
//     A long way round twists the forearm against the hand, so call Body's settle() after it
//   shove(side, { k: 1 })   moves one hand and its forearm straight out of the chest, the belly and the other arm, k of the way
const Solid = (function () {
  'use strict';
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  // the closest two points of the lines a to b and c to d, as the way from the second to the first
  function between(a, b, c, d) {
    const u = b.clone().sub(a), v = d.clone().sub(c), r = a.clone().sub(c), A = u.dot(u) || 1e-9, C = v.dot(v) || 1e-9, m = u.dot(v), n = A * C - m * m;
    let s = n > 1e-9 ? clamp((m * v.dot(r) - C * u.dot(r)) / n) : 0; const e = clamp((m * s + v.dot(r)) / C); s = clamp((m * e - u.dot(r)) / A);
    return a.clone().addScaledVector(u, s).sub(c.clone().addScaledVector(v, e));
  }
  const LINES = [...'lr'].flatMap(s => [[`thigh_${s}`, `thigh_${s}`, `calf_${s}`, 'thigh'], [`calf_${s}`, `calf_${s}`, `foot_${s}`, 'calf'], [`foot_${s}`, `foot_${s}`, `ball_${s}`, 'foot'], [`upperarm_${s}`, `upperarm_${s}`, `lowerarm_${s}`, 'upperarm'], [`lowerarm_${s}`, `lowerarm_${s}`, `hand_${s}`, 'lowerarm'], [`hand_${s}`, `hand_${s}`, `middle_01_${s}`, 'hand'], [`finger_${s}`, `middle_01_${s}`, `middle_03_${s}`, 'finger']]).concat([['belly', 'pelvis', 'spine_02', 'belly'], ['chest', 'spine_02', 'neck_01', 'chest'], ['head', 'neck_01', 'head', 'head']]);
  // parts that always touch
  const JOINED = new Set(['thigh calf', 'calf foot', 'upperarm lowerarm', 'lowerarm hand', 'hand finger', 'lowerarm finger']);
  const kind = n => n.replace(/_[lr]$/, ''), side = n => (n.match(/_([lr])$/) || [])[1];
  const joined = (a, b) => { const [p, q] = [kind(a), kind(b)], [s, t] = [side(a), side(b)]; if (!s && !t) return true; if (s === t && (JOINED.has(`${p} ${q}`) || JOINED.has(`${q} ${p}`))) return true; if (p === 'thigh' && q === 'thigh') return true; return (!s && /thigh|upperarm/.test(q)) || (!t && /thigh|upperarm/.test(p)); };

  function create(THREE, rig, { cell = 0.022, skip = /hair|short|long0|bob|ponytail|afro|braid|eye|teeth|tongue|lash|brow/ } = {}) {
    const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), B = rig.bones, wp = n => B[n].getWorldPosition(V()), pts = [], name = new Map(Object.entries(B).map(([n, b]) => [b, n]));
    rig.root.updateMatrixWorld(true);
    for (const [k, m] of Object.entries(rig.meshes)) {
      if (!m.isSkinnedMesh || skip.test(k)) continue; m.skeleton.update(); const g = m.geometry.attributes, seen = new Set(), v = V(), full = V(), to = new THREE.Matrix4().multiplyMatrices(m.bindMatrixInverse, m.bindMatrix), nm = new THREE.Matrix3().getNormalMatrix(m.bindMatrix);
      for (let i = 0; i < g.position.count; i++) {
        full.copy(m.localToWorld(m.applyBoneTransform(i, v.fromBufferAttribute(g.position, i)))); const id = [full.x, full.y, full.z].map(x => Math.round(x / cell)).join(); if (seen.has(id)) continue; seen.add(id);
        const J = [], W = []; for (let j = 0; j < 4; j++) { const w = g.skinWeight.getComponent(i, j); if (w > 0.01) { J.push(g.skinIndex.getComponent(i, j)); W.push(w); } } const sum = W.reduce((a, b) => a + b, 0); if (!sum) continue;
        const most = J[W.indexOf(Math.max(...W))]; pts.push({ m, J, W: W.map(w => w / sum), p: V().fromBufferAttribute(g.position, i).applyMatrix4(m.bindMatrix), n: V().fromBufferAttribute(g.normal, i).applyMatrix3(nm).normalize(), bone: name.get(m.skeleton.bones[most]) || '', at: full.clone(), up: V() });
      }
    }
    const mats = new Map(), api = { points: pts };
    function now(among = pts) {
      rig.root.updateMatrixWorld(true); mats.clear(); const M = (m, j) => { const b = m.skeleton.bones[j], k = m.uuid + j; if (!mats.has(k)) mats.set(k, new THREE.Matrix4().multiplyMatrices(b.matrixWorld, m.skeleton.boneInverses[j])); return mats.get(k); }, a = V();
      for (const q of among) { q.at.set(0, 0, 0); q.up.set(0, 0, 0); q.J.forEach((j, i) => { const T = M(q.m, j); q.at.addScaledVector(a.copy(q.p).applyMatrix4(T), q.W[i]); q.up.addScaledVector(a.copy(q.n).transformDirection(T), q.W[i]); }); q.up.normalize(); }
      return api;
    }
    now();
    // how thick each part is about its line, from the points that go with its bone, away from the ends
    const thick = (a, b, bones, ahead) => {
      const p = wp(a), d = wp(b).sub(p), long = d.length(), u = d.clone().normalize(), R = [];
      for (const q of pts) { if (!bones.test(q.bone)) continue; const v = q.at.clone().sub(p), x = v.dot(u) / long; if (x < 0.15 || x > 0.85) continue; v.addScaledVector(u, -v.dot(u)); if (ahead) { if (Math.abs(v.x) < 0.05) R.push(Math.abs(v.z)); } else R.push(v.length()); }
      R.sort((x, y) => x - y); return R.length ? R[Math.floor(0.6 * (R.length - 1))] : null;
    };
    const girth = { hand: 0.022, finger: 0.011, foot: 0.036, head: 0.075 };
    for (const [k, a, b, re] of [['thigh', 'thigh_l', 'calf_l', /^thigh_l/], ['calf', 'calf_l', 'foot_l', /^calf_l/], ['upperarm', 'upperarm_l', 'lowerarm_l', /^upperarm_l/], ['lowerarm', 'lowerarm_l', 'hand_l', /^lowerarm_l/]]) girth[k] = thick(a, b, re) || 0.05;
    girth.chest = thick('spine_02', 'neck_01', /^spine_0[23]/, true) || 0.11; girth.belly = thick('pelvis', 'spine_02', /^(pelvis|spine_0[12])/, true) || 0.11;
    const parts = LINES.map(([n, a, b, k]) => ({ name: n, a, b, r: girth[k] }));
    function near(at, { on = null, off = null, reach = 0.5 } = {}) {
      let best = null, least = reach * reach; for (const q of pts) { if ((on && !on.test(q.bone)) || (off && off.test(q.bone))) continue; const d = q.at.distanceToSquared(at); if (d < least) { least = d; best = q; } }
      if (!best) return null; const v = at.clone().sub(best.at), d = v.dot(best.up); return { p: best.at.clone(), n: best.up.clone(), d: Math.abs(d) < 0.02 && least > cell * cell * 2 ? Math.sign(d || 1) * Math.sqrt(least) : d, bone: best.bone };
    }
    // the skin about a point as one smooth surface, from the points around it, so what rests on it doesn't jump from one to the next
    function skin(at, { on = null, off = null, soft = 0.022, among = pts } = {}) {
      let least = Infinity; const L = []; for (const q of among) { if ((on && !on.test(q.bone)) || (off && off.test(q.bone))) continue; const d = q.at.distanceTo(at); least = Math.min(least, d); L.push([d, q]); } if (!L.length) return null;
      const p = V(), n = V(); let w = 0; for (const [d, q] of L) { if (d > least + 3 * soft) continue; const k = Math.exp(-(((d - least) / soft) ** 2)); p.addScaledVector(q.at, k); n.addScaledVector(q.up, k); w += k; }
      p.multiplyScalar(1 / w); n.normalize(); const v = at.clone().sub(p), d = v.dot(n); return { p: at.clone().addScaledVector(n, -d), n, d, off: least };
    }
    const about = (at, r, { on = null, off = null } = {}) => pts.filter(q => (!on || on.test(q.bone)) && !(off && off.test(q.bone)) && q.at.distanceTo(at) < r);
    const out = (at, r, o) => { const s = near(at, { reach: 0.25, ...o }); return s && s.d < r ? s.n.multiplyScalar(r - s.d) : V(); };
    function inside(other = null, { least = 0.02 } = {}) {
      const mine = parts.map(q => ({ ...q, p: wp(q.a), q: wp(q.b) })), theirs = other ? other.lines() : mine, R = [];
      mine.forEach((a, i) => theirs.forEach((b, j) => { if (!other && (j <= i || joined(a.name, b.name))) return; const deep = a.r + b.r - between(a.p, a.q, b.p, b.q).length(); if (deep > least) R.push({ a: a.name, b: b.name, deep }); }));
      return R.sort((a, b) => b.deep - a.deep);
    }
    function tangled({ least = 0.03 } = {}) {
      const L = Object.fromEntries(lines().map(q => [q.name, q])), R = [], thin = { upperarm: [0.85, 0.85], thigh: [1, 0.75], calf: [1.1, 0.7], foot: [1, 1] }, belly = pts.filter(q => /^(spine|clavicle)/.test(q.bone)), wide = (n, u) => { const [a, b] = thin[kind(n)] || [1, 1]; return L[n].r * (a + (b - a) * u); }, on = (q, p) => { const u = q.q.clone().sub(q.p); return clamp(p.clone().sub(q.p).dot(u) / u.lengthSq()); }; now(belly);
      for (const s of 'lr') { const q = L[`thigh_${s}`]; let worst = null; for (const u of [0.45, 0.6, 0.75, 0.9]) { const p = q.p.clone().lerp(q.q, u), w = skin(p, { among: belly }); if (!w || w.off > 1.3 * Math.abs(w.d) + 0.025) continue; const deep = wide(q.name, u) - w.d; if (deep < 0.2 && deep > (worst ? worst.deep : least)) worst = { a: q.name, b: 'belly', deep, p }; } if (worst) R.push(worst); }
      const meet = (a, b) => { const x = L[a], y = L[b], v = between(x.p, x.q, y.p, y.q); if (v.length() > x.r + 1.1 * y.r) return; let u = 0, d = Infinity; for (let i = 0; i <= 10; i++) { const p = y.p.clone().lerp(y.q, i / 10), k = p.distanceTo(x.p.clone().lerp(x.q, on(x, p))); if (k < d) { d = k; u = i / 10; } } const deep = wide(a, 0.5) + wide(b, u) - v.length(); if (deep > least) R.push({ a, b, deep, p: y.p.clone().lerp(y.q, u) }); };
      for (const s of 'lr') for (const n of ['upperarm', 'lowerarm', 'hand']) for (const o of 'lr') for (const m of ['thigh', 'calf']) meet(`${n}_${s}`, `${m}_${o}`);
      for (const [a, b] of [['calf_l', 'calf_r'], ['foot_l', 'calf_r'], ['foot_r', 'calf_l'], ['foot_l', 'foot_r']]) meet(a, b);
      return R.sort((a, b) => b.deep - a.deep);
    }
    // both arms' elbows swung out until neither forearm is in the other or in the chest. The hands stay as they are
    function part({ k = 1, give = 0.008, most = 0.9, rounds = 5, legs = false } = {}) {
      const gone = { l: 0, r: 0 }, wq = b => b.getWorldQuaternion(new THREE.Quaternion()); if (k <= 0) return gone; const was = [...'lr'].map(s => [B[`upperarm_${s}`], B[`upperarm_${s}`].quaternion.clone(), B[`hand_${s}`], wq(B[`hand_${s}`])]);
      for (let n = 0; n < rounds; n++) {
        const L = Object.fromEntries(lines().map(q => [q.name, q])); let left = 0;
        for (const s of 'lr') {
          const o = s === 'l' ? 'r' : 'l', S = wp(`upperarm_${s}`), H = wp(`hand_${s}`), ax = H.clone().sub(S).normalize(), me = L[`lowerarm_${s}`]; let turn = 0;
          for (const [q, share] of [[L[`lowerarm_${o}`], 0.5], [L.chest, 1], ...(legs ? [...'lr'].flatMap(m => [[L[`thigh_${m}`], 1], [L[`calf_${m}`], 1]]) : [])]) {
            const v = between(me.p, me.q, q.p, q.q), deep = me.r + q.r - give - v.length(); if (deep <= 0) continue; const u = me.q.clone().sub(me.p), w = q.p.clone().sub(me.p), k = clamp(w.add(v).dot(u) / u.dot(u)), at = me.p.clone().addScaledVector(u, k), go = ax.clone().cross(at.sub(S)), a = go.dot(v.normalize());
            const g = Math.sign(a || 1) * deep * share * Math.min(1 / Math.max(1e-6, Math.abs(a)), 14); if (Math.abs(g) > Math.abs(turn)) turn = g;
          }
          turn = clamp(gone[s] + turn, -most, most) - gone[s]; if (Math.abs(turn) < 1e-4) continue; gone[s] += turn; left = Math.max(left, Math.abs(turn));
          const b = B[`upperarm_${s}`], h = B[`hand_${s}`], q = wq(h); b.quaternion.copy(wq(b.parent).invert().multiply(new THREE.Quaternion().setFromAxisAngle(ax, turn).multiply(wq(b)))); b.updateMatrixWorld(true); h.quaternion.copy(wq(h.parent).invert().multiply(q)); h.updateMatrixWorld(true);
        }
        if (left < 0.002) break;
      }
      if (k < 1) for (const [b, q, h, turned] of was) { b.quaternion.copy(q.slerp(b.quaternion, k)); b.updateMatrixWorld(true); h.quaternion.copy(wq(h.parent).invert().multiply(turned)); h.updateMatrixWorld(true); }
      return gone;
    }
    // a hand and its forearm moved straight out of the chest, the belly and the other arm, the hand turned as it was
    function shove(s, { k = 1, give = 0.006, rounds = 3 } = {}) {
      const o = s === 'l' ? 'r' : 'l', h = B[`hand_${s}`]; let far = 0;
      for (let n = 0; n < rounds; n++) {
        const L = Object.fromEntries(lines().map(q => [q.name, q])), go = V(); for (const m of [`lowerarm_${s}`, `hand_${s}`, `finger_${s}`]) for (const t of ['chest', 'belly', `lowerarm_${o}`, `hand_${o}`]) { const v = between(L[m].p, L[m].q, L[t].p, L[t].q), deep = L[m].r + L[t].r - give - v.length(); if (deep > go.length()) go.copy(v.normalize().multiplyScalar(deep)); }
        if (go.length() < 1e-3) break; go.multiplyScalar(k); far += go.length(); const q = h.getWorldQuaternion(new THREE.Quaternion()); rig.reach(s, wp(`hand_${s}`).add(go), wp(`lowerarm_${s}`).add(go)); h.quaternion.copy(h.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q)); h.updateMatrixWorld(true); if (k < 1) break;
      }
      return far;
    }
    const lines = () => parts.map(q => ({ ...q, p: wp(q.a), q: wp(q.b) }));
    return Object.assign(api, { now, near, skin, about, out, girth, parts, lines, inside, tangled, part, shove });
  }
  return { create, between };
})();
if (typeof module !== 'undefined') module.exports = Solid;
