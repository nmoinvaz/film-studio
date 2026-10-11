// Leap study: a run with leaps through js/jump.js (Jump.runner), drawn by Body3D. t picks the board:
//   0-20      a run over four roofs, played through: a gap, a roof higher, a roof lower
//   100 + k   one leap as a filmstrip of its keys, asked for as the foot comes down (k 0), with the weight over
//             it (1), as the toe leaves (2) and with both feet just off the floor (3)
//   200 + k   that leap as an onion skin every 1/24 s with the hips' path, in profile (k 0), at three-quarters
//             (1) and on a woman (2)
//   300-306   running off an edge; 320-326 a leap that meets the wall of a higher roof
//   400 + k   catching a ledge and climbing up, as a filmstrip: a ledge overhead, from a hang (k 0), the far
//             side of a gap too wide to clear (1), a ledge chest high, which is a scramble (2)
//   500-506   a foot coming down on a trap, and the fall along the floor
//   600-606   a leap under a beam that hangs over the floor, which knocks him down onto his back
// Red and blue ticks mark where the near and far feet are planted. Each board prints Jump.check's numbers.
const LeapStudy = { create(env) {
  const ch = Charcoal.create(env, { ink: [30, 30, 36], paper: [238, 233, 222], tooth: 0.25 });
  const P = People.create(ch), B3 = Body3D.create(ch, P);
  const HE = { body: 'man', suit: 0.55, trousers: 0.4, hat: 'bowler' };
  const SHE = { body: 'woman', hair: 'long', hairT: 0.7, dress: 0.22 };
  const E = () => B3.elev;
  // world (x, y, z) to the screen, for a figure origin at (X0, Y0) and scale s
  const scr = (X0, Y0, s, p) => [X0 + p[0] * s, Y0 + (p[1] * Math.cos(E()) + p[2] * Math.sin(E())) * s];
  const label = (c, txt, x, y, size = 11, col = '#b02020', align = 'center') => { c.fillStyle = col; c.font = `${size}px sans-serif`; c.textAlign = align; c.fillText(txt, x, y); };
  const tick = (c, x, y, col = '#d02020', w = 7) => { c.strokeStyle = col; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x - w, y); c.lineTo(x + w, y); c.moveTo(x, y - 3); c.lineTo(x, y + 3); c.stroke(); };
  const fmt = r => Object.entries(r).map(([k, v]) => `${k} ${v}`).join('  ');
  // roofs as [x0, x1, height], and the floor they make
  const floorOf = roofs => x => { for (const [a, b, h] of roofs) if (x >= a && x < b) return h; return null; };
  function drawRoofs(g, roofs, X0, Y0, s) {
    roofs.forEach(([a, b, h], i) => {
      const p0 = scr(X0, Y0, s, [a, -h, 0]), p1 = scr(X0, Y0, s, [b, -h, 0]);
      if (p1[0] < -50 || p0[0] > 1010) return;
      ch.stroke(g, [p0, p1], 1.4, { a: 0.8, halo: 0, taper: 0, seed: i + 3, jitter: 0.2 });
      for (const q of [p0, p1]) ch.stroke(g, [q, [q[0], 560]], 1.1, { a: 0.6, halo: 0, taper: 0, seed: i + 9, jitter: 0.2 });
    });
  }
  function figure(g, look, p, X0, Y0, s, o = {}) {
    const q = Walk.place(p, X0, Y0, s, 0, E());
    g.save();
    // a falling figure turns about its hips
    if (p.roll) { const h = scr(X0, Y0, s, p.hip); g.translate(h[0], h[1]); g.rotate(p.roll); g.translate(-h[0], -h[1]); }
    B3.draw(g, look, p, q.x, q.y, s, q.yaw + (o.yaw || 0), { seed: o.seed || 1 });
    g.restore();
  }
  // ticks under the feet that are down, where their toes or heels stand
  function ticks(c, R, p, X0, Y0, s) {
    const F = Walk.feetOf(p, R.bones);
    p.support.forEach((st, i) => {
      if (st === 'swing') return;
      const q = scr(X0, Y0, s, F[i][st === 'heel' ? 'heel' : 'toe']);
      tick(c, q[0], q[1] + 3, i ? '#d02020' : '#2050d0', 5);
    });
  }
  // a leap over a gap, asked for at a moment of the last stride before the edge
  const GAP = [[-400, 1000, 0], [1150, 9000, 0]];
  const MOMENTS = [['as the foot comes down', 0.02], ['with the weight over the foot', 0.3], ['as the toe leaves', 0.58], ['with both feet just off the floor', 0.7]];
  function leapAt(k, body = 'man') {
    const R = Jump.runner({ body, ground: floorOf(GAP) });
    // the last foot before the edge comes down with the hips this far behind it
    let t = 0;
    while (R.at(t).travel[0] < 1000 - 24 - R.contact[0].lead - 1) t += 1 / 480;
    const tp = t + MOMENTS[k][1] * R.period / 2;
    R.press(tp);
    return { R, tp, L: R.leaps[0] };
  }

  function playBoard(g, c, tau) {
    const roofs = [[-400, 900, 0], [1080, 1900, 0], [2070, 2800, 25], [2990, 6000, -30]], R = Jump.runner({ ground: floorOf(roofs) });
    // each gap is leapt from the last foot before it, a little after it comes down
    let n = 0;
    for (let t = 0; t < 12 && n < 3; t += 1 / 240) { const p = R.at(t); if (p.phase !== 'leap' && roofs[n][1] - p.travel[0] < 20) { R.press(t); n++; } }
    const s = 0.9, p = R.at(tau), X0 = 300 - p.travel[0] * s, Y0 = 400;
    label(c, `a run over four roofs   t=${tau.toFixed(2)}   ${p.phase}   ${fmt(Jump.check(R, { to: 12 }))}`, 20, 26, 12, '#202020', 'left');
    drawRoofs(g, roofs, X0, Y0, s);
    figure(g, HE, p, X0, Y0, s);
    ticks(c, R, p, X0, Y0, s);
  }
  function keysBoard(g, c, k) {
    const { R, tp, L } = leapAt(k), fl = L.land - L.off, s = 0.72, Y0 = 430;
    const edges = t => GAP.flatMap(r => [r[0], r[1]]).map(x => x - R.at(t).travel[0]).filter(x => Math.abs(x) < 80);
    const K = [['asked', tp], ['the toe leaves', L.off], ['drive', L.off + fl * 0.18], ['float', L.off + fl * 0.5], ['reach', L.off + fl * 0.82], ['down', L.land], ['the knee gives', L.land + 0.06], ['running on', L.land + 0.2]];
    label(c, `a leap asked for ${MOMENTS[k][0]}: ${((L.off - tp) * 1000).toFixed(0)} ms to leave the floor, ${fl.toFixed(2)} s in the air   ${fmt(Jump.check(R, { to: 4 }))}`, 20, 26, 13, '#202020', 'left');
    K.forEach(([name, t], j) => {
      const p = R.at(t), X0 = 70 + j * 118 - p.travel[0] * s;
      // the floor under each drawing, with the roof's edge where it is near
      const fl0 = x => R.ground(p.travel[0] + x) != null;
      for (let x = -70; x < 70; x += 4) if (fl0(x) && fl0(x + 4)) ch.stroke(g, [[70 + j * 118 + x * s, Y0], [70 + j * 118 + (x + 4) * s, Y0]], 1, { a: 0.5, halo: 0, taper: 0, seed: j + 3, jitter: 0 });
      for (const x of edges(t)) ch.stroke(g, [[70 + j * 118 + x * s, Y0], [70 + j * 118 + x * s, Y0 + 40]], 1, { a: 0.5, halo: 0, taper: 0, seed: j + 5, jitter: 0 });
      figure(g, HE, p, X0, Y0, s, { seed: j + 1 });
      ticks(c, R, p, X0, Y0, s);
      label(c, name, 70 + j * 118, 70, 12);
      label(c, `${p.phase}  up ${p.up.toFixed(0)}`, 70 + j * 118, 84, 9, '#555');
    });
  }
  function onionBoard(g, c, k) {
    const look = k === 2 ? SHE : HE, { R, tp, L } = leapAt(1, look.body), yaw = k === 1 ? 0.7 : 0;
    const ta = tp - 0.12, tb = L.land + 0.25, s = 0.95, X0 = 480 - (L.from + L.to) / 2 * s, Y0 = 440, n = Math.round((tb - ta) * 24);
    label(c, `a leap every 1/24 s, ${k === 1 ? 'at three-quarters' : 'in profile'}: the hips' path in green, the toes' in colour`, 20, 26, 13, '#202020', 'left');
    drawRoofs(g, GAP, X0, Y0, s);
    for (let i = 0; i <= n; i++) {
      const p = R.at(ta + (tb - ta) * i / n);
      if (i % 4 === 0 || i === n) figure(g, look, p, X0, Y0, s, { seed: 2, yaw });
      else ch.ghost(g, 0.16, gg => figure(gg, look, p, X0, Y0, s, { seed: 2, yaw }));
    }
    const pathOf = (col, pt) => {
      c.strokeStyle = col; c.lineWidth = 1; c.beginPath();
      for (let t = ta; t <= tb; t += 0.004) { const q = scr(X0, Y0, s, pt(R.at(t))); t === ta ? c.moveTo(...q) : c.lineTo(...q); }
      c.stroke();
    };
    pathOf('rgba(30,120,30,.7)', p => p.hip);
    if (!yaw) [0, 1].forEach(i => pathOf(i ? 'rgba(200,40,40,.6)' : 'rgba(40,80,200,.6)', p => Walk.feetOf(p, R.bones)[i].toe));
  }
  function fallBoard(g, c, tau, wall) {
    const roofs = wall ? [[-400, 1000, 0], [1170, 3000, 80]] : [[-400, 1000, 0]], R = Jump.runner({ ground: floorOf(roofs) });
    if (wall) { let t = 0; while (R.at(t).travel[0] < 985) t += 1 / 240; R.press(t); }
    const s = 0.8, X0 = 480 - 1080 * s, Y0 = 330, t0 = wall ? 2.3 : 2.2;
    label(c, `${wall ? 'a leap into the wall of a roof too high' : 'running off an edge'}   t=${tau.toFixed(2)}`, 20, 26, 13, '#202020', 'left');
    drawRoofs(g, roofs, X0, Y0, s);
    for (let i = 0; i < 7; i++) {
      const p = R.at(t0 + tau * 0.2 + i * 0.14);
      figure(g, HE, p, X0, Y0, s, { seed: i + 1 });
    }
  }
  function climbBoard(g, c, k) {
    const [name, gap, rise] = [['a ledge overhead: caught, hung from, climbed', 160, 205], ['the far side of a gap too wide to clear', 250, 0], ['a ledge chest high: a scramble', 170, 60]][k];
    const roofs = [[-400, 1000, 0], [1000 + gap, 9000, rise]], R = Jump.runner({ ground: floorOf(roofs), grab: true });
    let t = 0;
    while (R.at(t).travel[0] < 975) t += 1 / 240;
    R.press(t);
    R.at(t + 3);
    const L = R.leaps[0], n = 8, s = 0.6, Y0 = 330 + rise * s;
    label(c, `${name}: ${(L.up - L.grab).toFixed(2)} s from the hands on it to running on   ${fmt(Jump.check(R, { to: t + 3 }))}`, 20, 26, 13, '#202020', 'left');
    for (let j = 0; j < n; j++) {
      const tj = lerp(L.grab - 0.07, L.up + 0.04, j / (n - 1)), p = R.at(tj), cx = 66 + j * 118, X0 = cx - (1000 + gap - 20) * s;
      g.save(); g.beginPath(); g.rect(cx - 58, 40, 116, 500); g.clip();
      drawRoofs(g, roofs, X0, Y0, s);
      figure(g, HE, p, X0, Y0, s, { seed: j + 1 });
      g.restore();
      ticks(c, R, p, X0, Y0, s);
      label(c, `${p.phase} ${p.key}`, cx, 60, 11);
      label(c, `+${(tj - L.grab).toFixed(2)} s`, cx, 74, 9, '#555');
    }
  }
  function tripBoard(g, c, tau) {
    const R = Jump.runner({ trap: x => x >= 1000 && x < 1140 }), s = 0.8, X0 = 480 - 1080 * s, Y0 = 330;
    label(c, `a foot down on a trap from x 1000: he trips and goes down   t=${tau.toFixed(2)}`, 20, 26, 13, '#202020', 'left');
    drawRoofs(g, [[-400, 9000, 0]], X0, Y0, s);
    for (let x = 1000; x < 1140; x += 8) { const q = scr(X0, Y0, s, [x, 0, 0]); tick(c, q[0], q[1] - 3, '#d02020', 2); }
    for (let i = 0; i < 6; i++) figure(g, HE, R.at(2.45 + tau * 0.2 + i * 0.13), X0, Y0, s, { seed: i + 1 });
  }
  function beamBoard(g, c, tau) {
    const R = Jump.runner({ ceiling: x => (x >= 1000 && x < 1400 ? 200 : null) }), s = 0.8, X0 = 480 - 1180 * s, Y0 = 330;
    let tp = 0;
    while (R.at(tp).hip[0] < 1040) tp += 1 / 240;
    R.press(tp);
    label(c, `a leap under a beam 200 up from x 1000: his head meets it and he goes down on his back   t=${tau.toFixed(2)}`, 20, 26, 13, '#202020', 'left');
    drawRoofs(g, [[-400, 9000, 0]], X0, Y0, s);
    const a = scr(X0, Y0, s, [1000, -200, 0]), b = scr(X0, Y0, s, [1400, -200, 0]);
    ch.stroke(g, [a, b], 3, { a: 0.9, halo: 0, taper: 0, seed: 5, jitter: 0.2 });
    for (let i = 0; i < 6; i++) figure(g, HE, R.at(tp - 0.34 + tau * 0.2 + i * 0.17), X0, Y0, s, { seed: i + 1 });
  }
  const lerp = (a, b, u) => a + (b - a) * u;
  return { draw(ctx, t) {
    const g = ch.begin(t);
    g.setTransform(ch.S, 0, 0, ch.S, 0, 0);
    const c = ch.colour(), k = Math.floor(t % 100 + 1e-9);
    if (t < 100) playBoard(g, c, t);
    else if (t < 200) keysBoard(g, c, Math.min(3, k));
    else if (t < 300) onionBoard(g, c, Math.min(2, k));
    else if (t < 320) fallBoard(g, c, t - 300, false);
    else if (t < 400) fallBoard(g, c, t - 320, true);
    else if (t < 500) climbBoard(g, c, Math.min(2, k));
    else if (t < 600) tripBoard(g, c, t - 500);
    else beamBoard(g, c, t - 600);
    ch.finish(ctx, { dust: 0 });
  } };
} };
