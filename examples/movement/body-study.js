// The joints under every movement: a glance at something circling, a closing fist and a hand turning over, each drawn as a
// rig does it alone on the left and through js/body.js on the right, with what is broken ringed.
//
//   0-8        all three, moving
//   100        the head at eight places of the circle
//   200        the fist at eight amounts
//   300        the hand at eight turns
const BodyStudy = { create(env) {
  const C = Body.core(Body.plain()), W = env.width, H = env.height, still = C.still(), T = Math.PI * 2;
  const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const turned = (D, re, q) => Object.fromEntries(Object.entries(D).map(([n, v]) => [n, re.test(n) ? mul(q, v) : v]));
  // arms down, elbows a little bent
  const base = () => { let D = still; for (const [s, k] of [['l', 1], ['r', -1]]) { D = turned(D, new RegExp(`^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb).*_${s}$`), Body.about([0, 0, 1], -72 * k)); D = turned(D, new RegExp(`^(lowerarm|hand|index|middle|ring|pinky|thumb).*_${s}$`), Body.about([1, 0, 0], -35)); } return D; };
  const glance = (a, ours) => { const D = base(), r = a * Math.PI / 180; return ours ? { ...D, ...C.look(D, [Math.sin(r), 0, Math.cos(r)]) } : turned(turned(D, /^(neck_01|head)$/, Body.about([0, 1, 0], a * 0.5)), /^head$/, Body.about([0, 1, 0], a * 0.5)); };
  const shape = (D, f) => { const to = { ...D }; for (const b in f) to[b] = mul(D[`hand${b.slice(-2)}`], f[b]); return to; };
  // a fist whose joints each bend about a line taken from where the finger points by then, which turns over past a right angle
  const naive = (s, k) => { const f = {}; for (const [i, q] of ['index', 'middle', 'ring', 'pinky'].entries()) { let t = [0, 0, 0, 1], sum = 0; for (let j = 1; j <= 3; j++) { const a = k * (1 + i * 0.05) * (j === 1 ? 72 : 83); const g = sum < 90 ? a : -a; t = mul(Body.about([0, 0, s === 'l' ? -1 : 1], g), t); sum += g; f[`${q}_0${j}_${s}`] = t; } } return f; };
  const fist = (k, ours) => { let D = base(); for (const s of 'lr') D = shape(D, ours ? C.fingers(s, { index: k, thumb: k * 0.6 }) : naive(s, k)); return D; };
  const over = (a, ours) => { let D = base(); for (const [s, k] of [['l', 1], ['r', -1]]) { const p = C.place(D), d = p[`hand_${s}`].map((v, i) => v - p[`lowerarm_${s}`][i]), l = Math.hypot(...d); D = turned(D, new RegExp(`^(hand|index|middle|ring|pinky|thumb).*_${s}$`), Body.about(d.map(v => v / l), -a * k)); } return ours ? C.settle(D).D : D; };
  const show = (g, D, x, y, size, name) => { const at = C.place(D), bad = Body.over(C.measure(D, at)); Body.draw(g, at, bad, { x, y, size }); g.fillStyle = bad.length ? '#c0265c' : '#4a4f5a'; g.font = '20px Arial'; g.fillText(bad.length ? `${name}: ${bad[0].joint.replace(/_([lr])$/, '')} ${Math.round(bad[0].by)}° past` : name, x + 10, y + 26); };
  function draw(g, t) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#f6f3ea'; g.fillRect(0, 0, W, H);
    if (t >= 100) { const f = t < 200 ? k => o => glance(k * 45, o) : t < 300 ? k => o => fist(k / 7, o) : k => o => over(-150 + k * 300 / 7, o); for (let k = 0; k < 8; k++) for (const o of [0, 1]) show(g, f(k)(o), (k % 4) * 480 + 5, Math.floor(k / 4) * 540 + o * 268, 250, o ? 'body.js' : 'alone'); return; }
    const u = t / 8, rows = [o => glance(u * 720 % 360 > 180 ? u * 720 % 360 - 360 : u * 720 % 360, o), o => fist(0.5 - 0.5 * Math.cos(u * T * 2), o), o => over(150 * Math.sin(u * T * 2), o)];
    rows.forEach((f, i) => [0, 1].forEach(o => show(g, f(o), 180 + o * 900, i * 358 + 4, 345, o ? 'through body.js' : 'the rig alone')));
  }
  return { draw };
} };
