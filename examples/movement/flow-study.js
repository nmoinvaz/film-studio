// What makes a movement flow: an arm that waves through the same four poses on the left as a puppet does, each joint stopping at every
// pose at once, and on the right through Flow.path with each joint a little later than the one before it. Below, a rolling body kept
// off the floor afresh each frame and through Flow.level, and a ball dribbled through Throw.bounce.
//
//   0-8        moving
//   100        the arm's path at every sixtieth of a second
const FlowStudy = { create(env) {
  const W = env.width, H = env.height, LONG = 8, KEYS = [[0, [20, 30, 10]], [1.2, [75, 70, 40]], [2.0, [100, 20, -35]], [2.7, [140, 60, 30]], [4, [20, 30, 10]]], io = k => k * k * (3 - 2 * k), rad = Math.PI / 180;
  const stops = t => { let i = 0; while (i < KEYS.length - 2 && t >= KEYS[i + 1][0]) i++; const [a, p] = KEYS[i], [b, q] = KEYS[i + 1], k = io(Math.min(1, Math.max(0, (t - a) / (b - a)))); return p.map((v, j) => v + (q[j] - v) * k); };
  const run = Flow.path([...KEYS.map(([t, v]) => [t - 4, v]), ...KEYS.slice(1), ...KEYS.slice(1).map(([t, v]) => [t + 4, v])]), later = [0, 0.09, 0.17], flows = t => later.map((by, j) => Flow.late(run, by)(t)[j]);
  const arm = (A, x, y) => { const P = [[x, y]]; let d = 90; for (const [j, l] of [125, 110, 60].entries()) { d -= j ? A[j] : A[j]; const p = P[P.length - 1]; P.push([p[0] + l * Math.cos(d * rad), p[1] + l * Math.sin(d * rad)]); } return P; };
  // a long body turning over: how high its middle must be for its lower corner to clear the floor
  const need = t => { const a = t * 1.6; return Math.max(...[[95, 34], [95, -34], [-95, 34], [-95, -34]].map(([x, y]) => -(x * Math.sin(a) + y * Math.cos(a)))); }, level = Flow.level(need, { from: -0.5, to: LONG + 0.5, give: 2, ease: 0.12 });
  const ball = t => { const T = 0.75, i = Math.floor(t / T), u = t - i * T; return u < 0.12 ? [0, 210 + 18 * Math.sin(u / 0.12 * Math.PI), 0] : Throw.bounce([0, 210, 0], [0, 210, 0], 0.12, T, { r: 24, fall: 1700, up: 1 }).at(u); };
  function draw(g, t) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#f6f3ea'; g.fillRect(0, 0, W, H); g.lineCap = g.lineJoin = 'round'; const all = t >= 100, u = all ? 0 : t % 4;
    g.fillStyle = '#4a4f5a'; g.font = '30px Arial'; for (const [s, x] of [['eased from pose to pose', 60], ['Flow.path and Flow.late', 1020], ['lifted off the floor afresh each frame', 60], ['Flow.level', 1020], ['Throw.bounce', 1560]]) g.fillText(s, x, /afresh|level|bounce/.test(s) ? 650 : 60);
    for (const [f, x] of [[stops, 380], [flows, 1340]]) {
      const dots = all ? 240 : 40; for (let i = 0; i < dots; i++) { const p = arm(f(all ? i / 60 : ((u - i / 60) % 4 + 4) % 4), x, 330)[3]; g.fillStyle = `rgba(192,38,92,${all ? 0.7 : 0.7 * (1 - i / dots)})`; g.beginPath(); g.arc(p[0], p[1], 4, 0, 7); g.fill(); }
      const P = arm(f(u), x, 330); g.strokeStyle = '#2b2f38'; g.lineWidth = 26; g.beginPath(); P.forEach(p => g.lineTo(...p)); g.stroke(); g.fillStyle = '#f6f3ea'; for (const p of P.slice(0, 3)) { g.beginPath(); g.arc(p[0], p[1], 6, 0, 7); g.fill(); }
    }
    const v = all ? 1 : t; g.strokeStyle = '#9aa0ab'; g.lineWidth = 3; g.beginPath(); g.moveTo(60, 960); g.lineTo(W - 60, 960); g.stroke();
    for (const [f, x] of [[need, 380], [level, 1240]]) {
      g.strokeStyle = 'rgba(192,38,92,.7)'; g.beginPath(); for (let i = 0; i <= 90; i++) g.lineTo(x - i * 3, 960 - f(Math.max(-0.4, v - i / 60))); g.stroke(); g.save(); g.translate(x, 960 - f(v)); g.rotate(v * 1.6); g.fillStyle = '#2b2f38'; g.beginPath(); g.roundRect(-95, -34, 190, 68, 8); g.fill(); g.restore();
    }
    g.fillStyle = '#d9772b'; g.beginPath(); g.arc(1680, 960 - ball(v)[1], 24, 0, 7); g.fill();
  }
  return { draw };
} };
