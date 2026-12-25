// Weight: makes a figure bear what it holds. People recorded miming with empty hands stand as if a crate weighed nothing, and one
// who leans on a car leans on air. Here the body leans as far as it takes to stay up: back from a load held in front, into what it
// pushes, away from what it pulls, with the feet left where they stand.
//
//   const weight = Weight.create(THREE, rig, { kg: 80 });
//   const brace = weight.plan(pose, { from: 0, to: 6, load: t => [{ kg: 25, at: box(t) }] });    // once
//   pose(t); brace(t);                                     // then put the hands back on what they hold
//
//   Weight.create(THREE, rig, { kg })   kg is what the figure weighs, 75 unless given. rig needs root, bones and step(side, ankle, pole)
//   center()    the middle of the body's weight, a point in the world, from the share each part has of a person's
//   plan(pose, { from, to, load, fps: 30, down, give: 0.015, most: 0.45 })   pose(t) poses the figure at t. It goes through that once, for where
//     the weight falls and how it is speeding up or slowing down, and smooths it. load(t) is called after pose and gives
//     what the body bears: { kg, at }, a weight at a point, and { force, at }, a push on the body in newtons, so a crate shoved
//     ahead pushes back. down(t) is how much of each foot is on the ground, as js/flow.js gives it, both unless given. give is how far
//     inside the edge of the feet the weight is brought, in metres, and most the furthest the body tips, in radians. It returns brace(t, k)
//   off(t)      how far outside the feet the weight fell in what was planned, { before, after } in centimetres, 0 for over them
//   Weight.heave({ at, hold: 0.35, long: 0.9 })   a clock for a load that doesn't come at once: time slows as it is taken up at `at` and
//     goes on hold seconds late. It returns a function of time
const Weight = (function () {
  'use strict';
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), io = k => { k = clamp(k); return k * k * (3 - 2 * k); }, G = 9.81;
  // each part's share of the whole, and how far along the bone its middle is
  const SHARE = [['head', null, 0.07, 0], ['spine_03', 'neck_01', 0.2, 0.3], ['spine_01', 'spine_03', 0.13, 0.5], ['pelvis', 'spine_01', 0.112, 0.2], ...[...'lr'].flatMap(s => [[`upperarm_${s}`, `lowerarm_${s}`, 0.026, 0.5], [`lowerarm_${s}`, `hand_${s}`, 0.015, 0.45], [`hand_${s}`, `middle_01_${s}`, 0.006, 0.8], [`thigh_${s}`, `calf_${s}`, 0.142, 0.41], [`calf_${s}`, `foot_${s}`, 0.042, 0.44], [`foot_${s}`, `ball_${s}`, 0.013, 0.5]])];
  // the outline round some points on the ground, and the way to the nearest point inside it
  function outline(P) { const L = [...P].sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = L => { const H = []; for (const p of L) { while (H.length > 1 && turn(H[H.length - 2], H[H.length - 1], p) <= 0) H.pop(); H.push(p); } H.pop(); return H; }; return [...half(L), ...half(L.reverse())]; }
  function into(P, x, z) { const H = outline(P); let best = null, inside = H.length > 2; for (let i = 0; i < H.length; i++) { const a = H[i], b = H[(i + 1) % H.length], e = [b[0] - a[0], b[1] - a[1]], w = [x - a[0], z - a[1]], k = clamp((w[0] * e[0] + w[1] * e[1]) / (e[0] ** 2 + e[1] ** 2 || 1)), v = [a[0] + k * e[0] - x, a[1] + k * e[1] - z], d = Math.hypot(...v); if (e[0] * w[1] - e[1] * w[0] < 0) inside = false; if (!best || d < best.d) best = { v, d }; } return inside ? [0, 0] : best.v; }

  function create(THREE, rig, { kg = 75 } = {}) {
    const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), B = rig.bones, wp = n => B[n].getWorldPosition(V()), wq = n => B[n].getWorldQuaternion(Q());
    const center = () => { const c = V(); for (const [a, b, m, k] of SHARE) c.addScaledVector(b ? wp(a).lerp(wp(b), k) : wp(a).add(V(0, 0.06, 0)), m); return c; };
    // the corners of the soles that are down, give inside their edges
    function base(on, give) { const P = []; for (const [i, s] of [...'lr'].entries()) { if (on[i] < 0.3) continue; const h = wp(`foot_${s}`), b = wp(`ball_${s}`), f = b.clone().sub(h).setY(0).normalize(), r = V(-f.z, 0, f.x), w = 0.045 - give; for (const [p, k] of [[h, -(0.055 - give)], [b, 0.075 - give]]) for (const x of [-w, w]) { const q = p.clone().addScaledVector(f, k).addScaledVector(r, x); P.push([q.x, q.z]); } } return P; }
    // the whole body tipped about its feet, which stay
    function tip(x, z, h) {
      const ax = V(z, 0, -x), a = Math.atan2(ax.length(), h); if (a < 1e-4) return; ax.normalize(); const F = [...'lr'].map(s => ({ s, p: wp(`foot_${s}`), q: wq(`foot_${s}`), knee: wp(`calf_${s}`) })), at = F[0].p.clone().lerp(F[1].p, 0.5), turn = Q().setFromAxisAngle(ax, a), R = rig.root;
      R.position.sub(at).applyQuaternion(turn).add(at); R.quaternion.premultiply(turn); R.updateMatrixWorld(true);
      for (const f of F) { const most = wp(`thigh_${f.s}`).distanceTo(wp(`calf_${f.s}`)) + wp(`calf_${f.s}`).distanceTo(wp(`foot_${f.s}`)), d = wp(`thigh_${f.s}`).distanceTo(f.p) - 0.992 * most; if (d > 0) { R.position.y -= d; R.updateMatrixWorld(true); } }
      for (const f of F) { rig.step(f.s, f.p, f.knee.clone().sub(at).applyQuaternion(turn).add(at).lerp(f.knee, 0.5)); const b = B[`foot_${f.s}`]; b.quaternion.copy(b.parent.getWorldQuaternion(Q()).invert().multiply(f.q)); b.updateMatrixWorld(true); }
    }
    function plan(pose, { from = 0, to, load = () => [], fps = 30, down = () => [1, 1], give = 0.015, most = 0.45 }) {
      const N = Math.max(3, Math.round((to - from) * fps) + 1), lean = Array.from({ length: N }, () => [0, 0]), times = lean.map((_, i) => from + i / fps); let first = null, last = null;
      const smooth = (L, s) => { const r = Math.ceil(2.5 * s * fps); return L.map((_, i) => { let x = 0, z = 0, w = 0; for (let j = -r; j <= r; j++) { const q = L[clamp(i + j, 0, N - 1)], g = Math.exp(-((j / (s * fps)) ** 2) / 2); x += g * q[0]; z += g * q[1]; w += g; } return [x / w, z / w]; }); };
      const look = () => {
        const S = times.map((t, i) => { pose(t); const c0 = center(); tip(...lean[i], c0.y); const c = center(), L = load(t).map(q => ({ ...q, at: q.at.clone() })), on = down(t), foot = Math.min(wp('ball_l').y, wp('ball_r').y); return { c, L, foot, wide: base(on, 0), inner: base(on, give) }; });
        // where the weight falls, what it carries and what pushes it reckoned in, and how it speeds up
        const P = smooth(S.map(q => [q.c.x, q.c.z]), 0.07); return S.map((q, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(N - 1, i + 1)], n = i > 0 && i < N - 1 ? fps * fps : 0, acc = [(a[0] + b[0] - 2 * P[i][0]) * n, (a[1] + b[1] - 2 * P[i][1]) * n], h = q.c.y - q.foot; let w = kg * G, x = kg * (G * q.c.x - h * acc[0]), z = kg * (G * q.c.z - h * acc[1]); for (const l of q.L) { if (l.kg) { w += l.kg * G; x += l.kg * G * l.at.x; z += l.kg * G * l.at.z; } if (l.force) { w -= l.force.y; x += l.force.x * (l.at.y - q.foot) - l.force.y * l.at.x; z += l.force.z * (l.at.y - q.foot) - l.force.y * l.at.z; } } x /= w; z /= w; const air = q.wide.length < 3; return { need: air ? [0, 0] : into(q.inner, x, z), off: air ? 0 : 100 * Math.hypot(...into(q.wide, x, z)), h }; });
      };
      for (let round = 0; round < 4; round++) { const S = look(); if (!round) first = S.map(q => q.off); const go = smooth(S.map(q => q.need), 0.12); go.forEach((v, i) => { const h = S[i].h; for (const c of [0, 1]) lean[i][c] += v[c] * 0.9; const l = Math.hypot(...lean[i]), top = h * Math.tan(most); if (l > top) for (const c of [0, 1]) lean[i][c] *= top / l; }); }
      last = look().map(q => q.off); const pick = (L, t) => { const x = clamp((t - from) * fps, 0, N - 1.001), i = Math.floor(x), u = x - i; return Array.isArray(L[0]) ? [0, 1].map(c => L[i][c] + (L[i + 1][c] - L[i][c]) * u) : L[i] + (L[i + 1] - L[i]) * u; };
      const brace = (t, k = 1) => { const v = pick(lean, t); tip(v[0] * k, v[1] * k, center().y); }; brace.off = t => ({ before: pick(first, t), after: pick(last, t) }); brace.lean = t => Math.hypot(...pick(lean, t)); return brace;
    }
    return { center, plan, tip, kg };
  }
  const heave = ({ at, hold = 0.35, long = 0.9 }) => t => t - hold * io((t - at) / long);
  return { create, heave, into };
})();
if (typeof module !== 'undefined') module.exports = Weight;
