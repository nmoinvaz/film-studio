// Mocap: real people's movement on a rigged three.js figure. py/mocap.py turns a recording into clips, and this lays a clip's
// frame on the rig, whole or as a layer over a pose already made: the hips and chest of someone really waiting under an arm
// that holds a phone, or a real run with the feet put back on the film's own ground.
//
//   const M = Mocap.create(THREE, rig, JSON.parse(CLIPS));
//   const f = M.frame('wait', t);                     // or { mirror: true }, or M.mix(f, g, k) between two
//   rig.reset(); rig.place(M.under(f, at, yaw), yaw);  // the root, so that his hips are as high over `at` as the clip's
//   M.apply(f);                                       // or { k: 0.5, only: /spine|neck|head|clavicle|arm_r|hand_r/ }
//
//   Mocap.create(THREE, rig, clips)   rig needs root and bones (by the game-engine rig's names, pelvis to ball_r) and reset().
//   frame(name, t, o)   the clip at t seconds, with q (each bone's turn in the figure's own space, away from its T-pose), hip
//     (the hips' place, in hip heights) and down (how much of each foot is on the ground, [left, right], 0 to 1). A loop comes
//     round and any other clip holds its ends, or with pong: true runs back and forth. o.mirror swaps left and right.
//   at(name, u, o)      the same by share of the clip, 0 to 1
//   mix(a, b, k)        between two frames
//   under(f, at, yaw, o)  where to put the root. o.sway is how much of the hips' sideways movement to keep, 1 unless given.
//   apply(f, o)         o.k is how strongly, 0 to 1, and o.only which bones, a pattern or a function of the name giving 0 to 1
//   calm(name)          takes a standing clip's average lean out of the pelvis, spine and head of every clip after it, for a
//     recording whose zero pose isn't upright
//   clips               what there is, each with seconds, mean (its hips' average place) and for a stride its pace in metres
//   high, ball          the hips' height over the balls of the feet on this rig, and theirs over the ground
const Mocap = (function () {
  'use strict';
  function create(THREE, rig, data) {
    const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), B = rig.bones, NAMES = data.bones, wp = n => B[n].getWorldPosition(V()), wq = b => b.getWorldQuaternion(Q()), ID = Q();
    const other = NAMES.map(n => NAMES.indexOf(/_l$/.test(n) ? n.slice(0, -1) + 'r' : /_r$/.test(n) ? n.slice(0, -1) + 'l' : n)), lean = {};
    // the rig's own T-pose: arms straight out, legs straight down, everything else as it rests
    rig.reset(); const root0 = rig.root.quaternion.clone(), rootInv = root0.clone().invert(), hipRest = rig.root.worldToLocal(wp('pelvis')), ball = Math.min(rig.root.worldToLocal(wp('ball_l')).y, rig.root.worldToLocal(wp('ball_r')).y), high = hipRest.y - ball, T = {};
    const point = (n, child, dir) => { const from = wp(child).sub(wp(n)).normalize(), to = V(...dir).applyQuaternion(root0), b = B[n]; b.quaternion.copy(wq(b.parent).invert().multiply(Q().setFromUnitVectors(from, to).multiply(wq(b)))); b.updateMatrixWorld(true); };
    for (const [s, x] of [['l', 1], ['r', -1]]) { point(`upperarm_${s}`, `lowerarm_${s}`, [x, 0, 0]); point(`lowerarm_${s}`, `hand_${s}`, [x, 0, 0]); point(`hand_${s}`, `middle_01_${s}`, [x, 0, 0]); const foot = wq(B[`foot_${s}`]); point(`thigh_${s}`, `calf_${s}`, [0, -1, 0]); point(`calf_${s}`, `foot_${s}`, [0, -1, 0]); B[`foot_${s}`].quaternion.copy(wq(B[`calf_${s}`]).invert().multiply(foot)); B[`foot_${s}`].updateMatrixWorld(true); }
    for (const n of NAMES) T[n] = rootInv.clone().multiply(wq(B[n])); rig.reset();

    const CL = data.clips, W = NAMES.length * 4, get = (c, i, j) => Q().set(c.q[i * W + j * 4], c.q[i * W + j * 4 + 1], c.q[i * W + j * 4 + 2], c.q[i * W + j * 4 + 3]).normalize();
    function frame(name, t, { mirror = false, pong = false } = {}) {
      const c = CL[name]; let x = t * c.fps; if (c.loop) x = ((x % c.n) + c.n) % c.n; else { const m = c.n - 1; if (pong) { x = ((x % (2 * m)) + 2 * m) % (2 * m); if (x > m) x = 2 * m - x; } x = Math.min(m, Math.max(0, x)); }
      const i = Math.min(c.n - 1, Math.floor(x)), j = c.loop ? (i + 1) % c.n : Math.min(c.n - 1, i + 1), k = x - i, f = { q: {}, hip: V(), down: [0, 1].map(s => (c.down[i * 2 + s] * (1 - k) + c.down[j * 2 + s] * k) / 100) };
      f.hip.set(...[0, 1, 2].map(a => (c.hip[i * 3 + a] * (1 - k) + c.hip[j * 3 + a] * k) / 1e4)); NAMES.forEach((n, b) => { const q = get(c, i, b).slerp(get(c, j, b), k); if (lean[n]) q.multiply(lean[n]); f.q[n] = q; });
      if (mirror) { const q = {}; NAMES.forEach((n, b) => { const o = f.q[NAMES[other[b]]]; q[n] = Q().set(o.x, -o.y, -o.z, o.w); }); f.q = q; f.hip.x *= -1; f.down.reverse(); }
      return f;
    }
    const at = (name, u, o) => frame(name, u * (CL[name].n - (CL[name].loop ? 0 : 1)) / CL[name].fps, o);
    const mix = (a, b, k) => { const f = { q: {}, hip: a.hip.clone().lerp(b.hip, k), down: a.down.map((v, i) => v + (b.down[i] - v) * k) }; for (const n of NAMES) f.q[n] = a.q[n].clone().slerp(b.q[n], k); return f; };
    const under = (f, p, yaw = 0, { sway = 1 } = {}) => { const o = V(f.hip.x * high * sway - hipRest.x, ball + f.hip.y * high - hipRest.y, f.hip.z * high * sway - hipRest.z).applyAxisAngle(V(0, 1, 0), yaw); return [p.x + o.x, p.y + o.y, p.z + o.z]; };
    function apply(f, { k = 1, only = null } = {}) {
      const r = rig.root.getWorldQuaternion(Q()); for (const n of NAMES) { const w = k * (only ? only instanceof RegExp ? +only.test(n) : only(n) : 1); if (w <= 0) continue; const b = B[n], want = wq(b.parent).invert().multiply(r.clone().multiply(f.q[n]).multiply(T[n])); if (w >= 1) b.quaternion.copy(want); else b.quaternion.slerp(want, w); b.updateMatrixWorld(true); }
    }
    function calm(name, bones = /pelvis|spine|neck|head/) { const c = CL[name]; for (const n of NAMES) { if (!bones.test(n)) continue; const j = NAMES.indexOf(n), s = [0, 0, 0, 0], q0 = get(c, 0, j); for (let i = 0; i < c.n; i++) { const q = get(c, i, j), g = q.dot(q0) < 0 ? -1 : 1; s[0] += g * q.x; s[1] += g * q.y; s[2] += g * q.z; s[3] += g * q.w; } lean[n] = Q().set(...s).normalize().invert(); } }
    const clips = Object.fromEntries(Object.entries(CL).map(([n, c]) => [n, { seconds: (c.loop ? c.n : c.n - 1) / c.fps, loop: !!c.loop, pace: c.pace ? c.pace * high : 0, mean: [0, 1, 2].map(a => { let m = 0; for (let i = 0; i < c.n; i++) m += c.hip[i * 3 + a]; return m / c.n / 1e4; }) }]));
    return { frame, at, mix, under, apply, calm, clips, high, ball, T };
  }
  return { create };
})();
if (typeof module !== 'undefined') module.exports = Mocap;
