// Mocap: real people's movement on a rigged three.js figure. py/mocap.py turns a recording into clips, and this lays a clip's
// frame on the rig, whole or as a layer over a pose already made: the hips and chest of someone really waiting under an arm
// that holds a phone, or a real run with the feet put back on the film's own ground.
//
//   const M = Mocap.create(THREE, rig, JSON.parse(CLIPS));
//   const f = M.frame('wait', t);                     // or { mirror: true }, or M.mix(f, g, k) between two
//   rig.reset(); rig.place(M.under(f, at, yaw), yaw);  // the root, so that his hips are as high over `at` as the clip's
//   M.apply(f);                                       // or { k: 0.5, only: /spine|neck|head|clavicle|arm_r|hand_r/ }
//
//   Mocap.create(THREE, rig, clips, { span })   span is how many metres one hip height of travel across the floor is, the rig's own unless given.
//     Give two people recorded together the same one, such as the mean of their two high, so they keep the distance between them.
//     rig needs root and bones (by the game-engine rig's names, pelvis to ball_r) and reset().
//   frame(name, t, o)   the clip at t seconds, with q (each bone's turn in the figure's own space, away from its T-pose), hip
//     (the hips' place, in hip heights) and down (how much of each foot is on the ground, [left, right], 0 to 1). A loop comes
//     round and any other clip holds its ends, or with pong: true runs back and forth. o.mirror swaps left and right.
//   at(name, u, o)      the same by share of the clip, 0 to 1
//   mix(a, b, k)        between two frames
//   under(f, at, yaw, o)  where to put the root. o.sway is how much of the hips' sideways movement to keep, 1 unless given.
//   apply(f, o)         o.k is how strongly, 0 to 1, and o.only which bones, a pattern or a function of the name giving 0 to 1
//   calm(name)          takes a standing clip's average lean out of the pelvis, spine and head of every clip after it, for a
//     recording whose zero pose isn't upright
//   bound(jump, spots, o)   a recorded jump done over and over from place to place, as one movement. jump is the clip and its own
//     times in seconds, { clip, dip, off, land, deep, up }: down into the knees, off, touching, deepest, and stood up again. spots
//     are { at, yaw, land, off }, at a point or a function of time that gives one, the times in seconds, without land on the
//     first and without off on the last. yaw is [as he lands, as he leaves] if he turns there, on the balls of his feet. It returns a
//     function of time giving { f, hips, on, yaw, air, spot }: the frame to apply, where his hips are, where the ball of each
//     foot stands ({ l, r } and its yaw, with f.down for how much of it bears), and which spot he was last on. His hips keep their speed as he leaves and as he lands. o takes fall (gravity, 7, below the real
//     9.8 for a longer hang), lead (how far ahead of his feet his hips are as he leaves, 0.3 m), sink (how much further than
//     the landing itself takes him he goes down, 0.16 m) and wide (between his feet, 0.24 m).
//   clips               what there is, each with seconds, mean (its hips' average place) and for a stride its pace in metres
//   high, ball          the hips' height over the balls of the feet on this rig, and theirs over the ground
const Mocap = (function () {
  'use strict';
  function create(THREE, rig, data, { span = 0 } = {}) {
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
    const under = (f, p, yaw = 0, { sway = 1 } = {}) => { const w = (span || high) * sway, o = V(f.hip.x * w - hipRest.x, ball + f.hip.y * high - hipRest.y, f.hip.z * w - hipRest.z).applyAxisAngle(V(0, 1, 0), yaw); return [p.x + o.x, p.y + o.y, p.z + o.z]; };
    function apply(f, { k = 1, only = null } = {}) {
      const r = rig.root.getWorldQuaternion(Q()); for (const n of NAMES) { const w = k * (only ? only instanceof RegExp ? +only.test(n) : only(n) : 1); if (w <= 0) continue; const b = B[n], want = wq(b.parent).invert().multiply(r.clone().multiply(f.q[n]).multiply(T[n])); if (w >= 1) b.quaternion.copy(want); else b.quaternion.slerp(want, w); b.updateMatrixWorld(true); }
    }
    function calm(name, bones = /pelvis|spine|neck|head/) { const c = CL[name]; for (const n of NAMES) { if (!bones.test(n)) continue; const j = NAMES.indexOf(n), s = [0, 0, 0, 0], q0 = get(c, 0, j); for (let i = 0; i < c.n; i++) { const q = get(c, i, j), g = q.dot(q0) < 0 ? -1 : 1; s[0] += g * q.x; s[1] += g * q.y; s[2] += g * q.z; s[3] += g * q.w; } lean[n] = Q().set(...s).normalize().invert(); } }
    function bound(J, spots, { fall = 7, lead = 0.3, sink = 0.16, wide = 0.24, give = 0.12 } = {}) {
      const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), io = k => k * k * (3 - 2 * k), seg = (t, a, b) => clamp((t - a) / (b - a)), lerp = (a, b, k) => a + (b - a) * k, Y = V(0, 1, 0), high1 = s => ball + frame(J.clip, s).hip.y * high, tall = { off: high1(J.off), land: high1(J.land), up: high1(J.up) };
      const S = spots.map(o => ({ ...o, yaw: [].concat(o.yaw, o.yaw).slice(0, 2), place: typeof o.at === 'function' ? o.at : () => o.at })), hop = i => { const a = S[i], b = S[i + 1], p = a.place(a.off).clone(), q = b.place(b.land).clone(), way = q.clone().sub(p).setY(0), d = way.length(), T = b.land - a.off; way.normalize().multiplyScalar(d < 1e-6 ? 0 : lead * clamp(d / 1.2)); p.add(way); q.sub(way); p.y += tall.off; q.y += tall.land; const v = q.clone().sub(p).divideScalar(T), rise = fall * T / 2; const flows = (o, t) => o.place(t + 1e-3).clone().sub(o.place(t - 1e-3)).multiplyScalar(500), leave = v.clone().setY(v.y + rise), come = v.clone().setY(v.y - rise); return { p, q, v, T, out: leave.sub(flows(a, a.off)), into: come.sub(flows(b, b.land)), at: t => { const u = t - a.off, w = p.clone().addScaledVector(v, u); w.y += rise * u - fall * u * u / 2; return w; } }; };
      const H = S.slice(1).map((_, i) => hop(i)), turned = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
      // the clip's own time at t, running evenly through each jump and easing in and out of it
      const down = (i, t) => { const s = t - S[i].land, r = (J.land - J.off) / H[i - 1].T, a = J.up - J.land; return J.land + a * (1 - Math.exp(-s * r / a)); }, up = (i, t) => { const s = S[i].off - t, r = (J.land - J.off) / H[i].T, a = J.off - J.dip + 0.3; return J.off - a * (1 - Math.exp(-s * r / a * 1.3)); };
      return t => {
        let i = 0; while (i + 1 < S.length && t >= S[i + 1].land) i++; const a = S[i], fly = a.off !== undefined && t >= a.off, h = H[i], c = H[i - 1], ball0 = (o, t, yaw) => { const p = o.place(t), x = V(wide / 2, 0, 0).applyAxisAngle(Y, yaw); return { l: p.clone().add(x), r: p.clone().sub(x), yaw }; };
        if (fly) { const u = seg(t, a.off, a.off + h.T), n = S[i + 1], f = frame(J.clip, lerp(J.off, J.land, u)), left = t - a.off, soon = Math.min(0.16, h.T * 0.3), k = left < h.T / 2 ? 1 - io(seg(left, 0, soon)) : io(seg(left, h.T - soon, h.T)); f.down = [k, k]; f.hip.x = f.hip.z = 0; return { f, hips: h.at(t), on: left < h.T / 2 ? ball0(a, t, a.yaw[1]) : ball0(n, t, n.yaw[0]), yaw: turned(a.yaw[1], n.yaw[0], io(u)), air: 1, spot: i }; }
        const end = a.off ?? Infinity, s0 = c ? t - a.land : 0, s1 = end - t, Tg = c && h ? a.off - a.land : 1, w = !c ? 1 : !h ? 0 : io(seg(s0 / Tg, 0.2, 0.8)), here = a.place(t), one = c && frame(J.clip, down(i, t)), two = h && frame(J.clip, up(i, t)), f = !one ? two : !two ? one : mix(one, two, w); f.hip.x = f.hip.z = 0; f.down = [1, 1];
        const from = c ? c.q.clone().sub(a.place(a.land)) : V(0, tall.up, 0), to = h ? h.p.clone().sub(a.place(a.off)) : V(0, tall.up, 0), k = c && h ? io(s0 / Tg) : c ? 1 - Math.exp(-((s0 / 0.32) ** 2)) : Math.exp(-((s1 / 0.22) ** 2)), hips = here.clone().add(from.lerp(to, k));
        if (c) hips.addScaledVector(c.into, s0 * Math.exp(-s0 / give)); if (h) hips.addScaledVector(h.out, -s1 * Math.exp(-s1 / give)); hips.y -= sink * (c && h ? Math.sin(Math.PI * s0 / Tg) ** 2 : c ? (s0 / 0.2) ** 2 * Math.exp(2 - 2 * s0 / 0.2) : (s1 / 0.26) ** 2 * Math.exp(2 - 2 * s1 / 0.26));
        const yaw = c && h ? turned(a.yaw[0], a.yaw[1], io(seg(s0 / Tg, 0.25, 0.75))) : a.yaw[c ? 0 : 1]; return { f, hips, on: ball0(a, t, yaw), yaw, air: 0, spot: i };
      };
    }
    const clips = Object.fromEntries(Object.entries(CL).map(([n, c]) => [n, { seconds: (c.loop ? c.n : c.n - 1) / c.fps, loop: !!c.loop, pace: c.pace ? c.pace * high : 0, mean: [0, 1, 2].map(a => { let m = 0; for (let i = 0; i < c.n; i++) m += c.hip[i * 3 + a]; return m / c.n / 1e4; }) }]));
    return { frame, at, mix, under, apply, calm, bound, clips, high, ball, T };
  }
  return { create };
})();
if (typeof module !== 'undefined') module.exports = Mocap;
