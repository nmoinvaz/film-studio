// Walk study: each 20-second slot is a board.
//   slots 0-12   one gait's four keys (contact, down, passing, up) in profile, then contact and passing in
//                three-quarter and front, with red ticks where the planted feet are
//   slot 13+     onion skins of a gait over a stride (slot 13 + gait index), feet that should stay planted overlap
//   slot 30      a route: start, walk, brisk, a turn and a stop, seen from a little above, the time in the slot
//   slot 31      stairs up and down; slot 32 a slope; slot 33 a crop of feet; slot 34 the route in three views
const WalkStudy = { create(env) {
  const ch = Charcoal.create(env, { ink: [30, 30, 36], paper: [238, 233, 222], tooth: 0.25 });
  const P = People.create(ch), B3 = Body3D.create(ch, P);
  const HE = { body: 'man', suit: 0.55, trousers: 0.4 };
  const SHE = { body: 'woman', hair: 'long', hairT: 0.7, dress: 0.22 };
  const GAITS = Object.keys(Walk.GAITS), E = () => B3.elev;
  // world (x, y, z) to the screen, for a figure origin at (X0, Y0) and scale s
  const scr = (X0, Y0, s, p) => [X0 + p[0] * s, Y0 + (p[1] * Math.cos(E()) + p[2] * Math.sin(E())) * s];
  const label = (c, txt, x, y, size = 11, col = '#b02020', align = 'center') => { c.fillStyle = col; c.font = `${size}px sans-serif`; c.textAlign = align; c.fillText(txt, x, y); };
  const tick = (c, x, y, col = '#d02020', w = 7) => { c.strokeStyle = col; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x - w, y); c.lineTo(x + w, y); c.moveTo(x, y - 3); c.lineTo(x, y + 3); c.stroke(); };
  const groundLine = (g, x0, x1, y, seed) => ch.stroke(g, [[x0, y + 0.5], [x1, y]], 1, { a: 0.45, halo: 0, taper: 0.2, seed });
  function figure(g, look, p, X0, Y0, s, o = {}) {
    const q = Walk.place(p, X0, Y0, s, o.base || 0, E());
    g.save(); g.translate(q.x, q.y); if (q.roll) g.rotate(q.roll);
    B3.draw(g, look, p, 0, 0, s, q.yaw + (o.yaw || 0), { seed: o.seed || 1 });
    g.restore();
  }
  // a pose drawn with its travel taken off, at x (so the four keys sit side by side)
  const still = p => Object.assign({}, p, { travel: [0, p.travel[1]] });

  function keysBoard(g, c, gi) {
    const name = GAITS[gi], R = Walk.route({ plan: [{ gait: name, steps: 10 }, { stop: true }] });
    const mid = R.steps[5].t, K = R.keys(mid + 1e-4), s = 1.05;
    label(c, `${name}`, 20, 26, 18, '#202020', 'left');
    const sp = Walk.cycle(name, 0).speed;
    label(c, `${Walk.GAITS[name].step ?? 68} step, ${(R.at(mid).speed).toFixed(0)} u/s`, 20, 44, 11, '#555', 'left');
    // row 1: profile keys, each figure at its own x; ticks under the planted feet at their places
    K.forEach((k, j) => {
      const p = R.at(k.t), X0 = 130 + j * 225, Y0 = 250;
      groundLine(g, X0 - 95, X0 + 95, Y0, j + 3);
      const sp = still(p);
      figure(g, HE, sp, X0, Y0, s, { seed: j + 1 });
      p.support.forEach((st, i) => {
        if (st === 'swing') return;
        const a = p.ankles[i], pt = scr(X0, Y0, s, [a[0] - p.travel[0], 0, a[2]]);
        tick(c, pt[0], pt[1] + 3, i ? '#d02020' : '#2050d0');
        label(c, `${i ? 'near' : 'far'} ${st}`, pt[0], pt[1] + 16, 9, i ? '#d02020' : '#2050d0');
      });
      label(c, `${k.key}`, X0, 34 + 30, 13);
      label(c, `t ${(k.t - K[0].t).toFixed(2)}s  bob ${p.bob.toFixed(1)}`, X0, 78, 9, '#555');
    });
    // row 2: contact and passing in three-quarter and front
    [[K[0], 0.9], [K[2], 0.9], [K[0], Math.PI / 2], [K[2], Math.PI / 2]].forEach(([k, yaw], j) => {
      const p = R.at(k.t), X0 = 130 + j * 225, Y0 = 510;
      groundLine(g, X0 - 95, X0 + 95, Y0, j + 9);
      figure(g, HE, still(p), X0, Y0, s, { yaw, seed: j + 5 });
      label(c, `${k.key} ${yaw > 1.2 ? 'front' : '3/4'}`, X0, 300, 12);
    });
  }
  function onionBoard(g, c, gi, look = HE) {
    const name = GAITS[gi], R = Walk.route({ plan: [{ gait: name, steps: 10 }, { stop: true }] });
    const ta = R.steps[4].t, tb = R.steps[6].t, s = 1.0, X0 = 120 - R.at(ta).travel[0] * s, Y0 = 330;
    label(c, `${name}: a stride every 1/15 s`, 20, 26, 16, '#202020', 'left');
    groundLine(g, 20, 940, Y0, 3);
    const n = Math.round((tb - ta) * 15);
    for (let k = 0; k <= n; k++) {
      const t = ta + (tb - ta) * k / n, p = R.at(t);
      if (k === n) figure(g, look, p, X0, Y0, s, { seed: 2 });
      else ch.ghost(g, 0.22, gg => figure(gg, look, p, X0, Y0, s, { seed: 2 }));
      p.support.forEach((st, i) => { if (st !== 'swing') { const a = p.ankles[i], pt = scr(X0, Y0, s, [a[0], 0, a[2]]); tick(c, pt[0], pt[1] + 4 + i * 3, i ? '#d02020' : '#2050d0', 4); } });
    }
    // the hip path
    c.strokeStyle = 'rgba(30,120,30,.7)'; c.lineWidth = 1; c.beginPath();
    for (let t = ta; t <= tb; t += 0.005) { const p = R.at(t), q = scr(X0, Y0, s, p.hip); t === ta ? c.moveTo(...q) : c.lineTo(...q); }
    c.stroke();
    // ankle paths
    [0, 1].forEach(i => {
      c.strokeStyle = i ? 'rgba(200,40,40,.6)' : 'rgba(40,80,200,.6)'; c.beginPath();
      for (let t = ta; t <= tb; t += 0.005) { const p = R.at(t), q = scr(X0, Y0, s, p.ankles[i]); t === ta ? c.moveTo(...q) : c.lineTo(...q); }
      c.stroke();
    });
  }
  // a route seen a little from above: footholds as ticks, the path, the figure at tau
  function routeBoard(g, c, tau, views) {
    const R = Walk.route({ start: 0.5, plan: [{ gait: 'walk', dist: 260 }, { gait: 'brisk', dist: 200, turn: 70 }, { gait: 'walk', dist: 120 }, { stop: true }, { stand: 0.6 }, { gait: 'jog', dist: 240, turn: -70 }, { stop: true }] });
    const s = 0.55, X0 = 70, Y0 = 250;
    B3.elev = 0.45;
    label(c, `route: walk, brisk with a 70 deg turn, walk, stop, stand, jog back round, stop   t=${tau.toFixed(2)}  (R.t1 ${R.t1.toFixed(2)})`, 20, 26, 12, '#202020', 'left');
    // the path and footholds
    c.strokeStyle = 'rgba(0,0,0,.25)'; c.beginPath();
    for (let sx = -20; sx < 1100; sx += 5) { const q = R.path(sx), pt = scr(X0, Y0, s, [q.x, 0, q.z]); sx === -20 ? c.moveTo(...pt) : c.lineTo(...pt); }
    c.stroke();
    R.steps.forEach(st => { const pt = scr(X0, Y0, s, [st.at[0], 0, st.at[2]]); tick(c, pt[0], pt[1], st.foot ? '#d02020' : '#2050d0', 3); });
    const p = R.at(tau);
    figure(g, HE, p, X0, Y0, s);
    p.support.forEach((st, i) => { if (st !== 'swing') { const a = p.ankles[i], pt = scr(X0, Y0, s, [a[0], 0, a[2]]); c.fillStyle = i ? '#d02020' : '#2050d0'; c.beginPath(); c.arc(pt[0], pt[1], 2.5, 0, 7); c.fill(); } });
    label(c, `${p.gait} ${p.key} speed ${p.speed.toFixed(0)} yaw ${(p.yaw * 57.3).toFixed(0)}`, 20, 44, 11, '#555', 'left');
    B3.elev = 0.1;
  }
  function stairsBoard(g, c, tau, look = HE) {
    const R = Walk.route({ start: 0.3, plan: [{ gait: 'walk', dist: 900 }, { stop: true }], ground: [{ at: 150, rise: 17, run: 28, count: 6 }, { at: 420, rise: -17, run: 28, count: 6 }] });
    const s = 0.85, X0 = 40, Y0 = 470;
    label(c, `stairs: rise 17, run 28, six up and six down   t=${tau.toFixed(2)}`, 20, 26, 12, '#202020', 'left');
    // the staircase profile
    const pts = [];
    for (let sx = -40; sx < 1100; sx += 0.5) pts.push(scr(X0, Y0, s, [sx, -R.floor(sx), 0]));
    ch.stroke(g, pts, 1.1, { a: 0.6, halo: 0, taper: 0, seed: 4, jitter: 0.2, step: 1 });
    R.steps.forEach(st => { const pt = scr(X0, Y0, s, [st.at[0], st.at[1] + 5, 0]); tick(c, pt[0], pt[1] + 2, st.foot ? '#d02020' : '#2050d0', 3); });
    const p = R.at(tau);
    figure(g, look, p, X0, Y0, s);
    label(c, `${p.key} ${p.support.join('/')}`, 20, 44, 11, '#555', 'left');
  }
  function stairsOnion(g, c, which) {
    const R = Walk.route({ start: 0.3, plan: [{ gait: 'walk', dist: 900 }, { stop: true }], ground: [{ at: 150, rise: 17, run: 28, count: 6 }, { at: 420, rise: -17, run: 28, count: 6 }] });
    const st = R.steps.filter(q => q.kind === 'stair'), first = which ? st[6] : st[1];
    const ta = first.t, tb = ta + 1.0, s = 1.5, p0 = R.at(ta);
    const X0 = 300 - p0.travel[0] * s, Y0 = 430 - (p0.hip[1] + 90) * s * Math.cos(E());
    const pts = [];
    for (let sx = -40; sx < 1100; sx += 0.5) pts.push(scr(X0, Y0, s, [sx, -R.floor(sx), 0]));
    ch.stroke(g, pts, 1.1, { a: 0.6, halo: 0, taper: 0, seed: 4, jitter: 0.2, step: 1 });
    label(c, `stairs ${which ? 'down' : 'up'}: rise 17, run 28, every 1/12 s, toe paths in colour`, 20, 26, 14, '#202020', 'left');
    for (let t = ta; t <= tb + 1e-6; t += 1 / 12) {
      const p = R.at(t);
      if (t + 1 / 12 > tb + 1e-6) figure(g, HE, p, X0, Y0, s); else ch.ghost(g, 0.2, gg => figure(gg, HE, p, X0, Y0, s));
    }
    [0, 1].forEach(i => {
      c.strokeStyle = i ? 'rgba(200,40,40,.8)' : 'rgba(40,80,200,.8)'; c.lineWidth = 1; c.beginPath();
      for (let t = ta; t <= tb; t += 0.004) { const p = R.at(t), W = Walk.feetOf(p, R.bones)[i], q = scr(X0, Y0, s, W.toe); t === ta ? c.moveTo(...q) : c.lineTo(...q); }
      c.stroke();
    });
  }
  // the 90 degree turn seen straight from above as footprints: every 1/20 s each planted foot's sole, heel to toe, in
  // charcoal, so a foot pivoting on its heel or ball fans about that end and a sliding foot would smear
  function turnOnion(g, c) {
    const R = Walk.route({ plan: [{ gait: 'walk', dist: 300 }, { gait: 'brisk', dist: 200, turn: 90 }, { stop: true }] });
    const s = 2.6, X0 = 480 - 380 * s, Y0 = 60;
    const top = q => [X0 + q[0] * s, Y0 + q[2] * s];
    label(c, 'walk into a 90 degree turn, footprints from above every 1/20 s: blue far foot, red near, dot = heel', 20, 26, 13, '#202020', 'left');
    for (let t = R.steps[3].t; t <= R.t1; t += 0.05) {
      const p = R.at(t);
      Walk.feetOf(p, R.bones).forEach((W, i) => {
        if (p.support[i] === 'swing') return;
        ch.stroke(g, [top(W.heel), top(W.toe)], 1.1, { a: 0.5, halo: 0, taper: 0, jitter: 0, seed: i });
        const h = top(W.heel); c.fillStyle = i ? '#d02020' : '#2050d0'; c.fillRect(h[0] - 1, h[1] - 1, 2, 2);
      });
    }
    // the hips' path
    c.strokeStyle = 'rgba(30,120,30,.7)'; c.beginPath();
    for (let t = R.steps[3].t; t <= R.t1; t += 0.01) { const p = R.at(t), q = top([p.travel[0], 0, p.travel[1]]); t === R.steps[3].t ? c.moveTo(...q) : c.lineTo(...q); }
    c.stroke();
  }
  function slopeBoard(g, c, tau) {
    const R = Walk.route({ start: 0.3, plan: [{ gait: 'walk', dist: 800 }, { stop: true }], ground: [{ at: 150, grade: 0.2, length: 250 }, { at: 400, grade: -0.2, length: 250 }] });
    const s = 0.9, X0 = 40, Y0 = 470;
    label(c, `slope 0.2 up and down   t=${tau.toFixed(2)}`, 20, 26, 12, '#202020', 'left');
    const pts = [];
    for (let sx = -40; sx < 1000; sx += 2) pts.push(scr(X0, Y0, s, [sx, -R.floor(sx), 0]));
    ch.stroke(g, pts, 1.1, { a: 0.6, halo: 0, taper: 0, seed: 4, jitter: 0.2, step: 1 });
    const p = R.at(tau);
    figure(g, HE, p, X0, Y0, s);
  }
  // a big crop of the feet over a step
  function feetBoard(g, c, gi) {
    const name = GAITS[gi], R = Walk.route({ plan: [{ gait: name, steps: 10 }, { stop: true }] });
    const ta = R.steps[4].t, tb = R.steps[6].t, s = 3.2;
    const p0 = R.at(ta), X0 = 480 - p0.travel[0] * s - 20 * s, Y0 = 500;
    label(c, `${name} feet, a stride every 1/20 s (ankle 5 above the line is on the floor)`, 20, 26, 14, '#202020', 'left');
    groundLine(g, 0, 960, Y0, 3);
    for (let t = ta; t <= tb; t += 1 / 20) {
      const p = R.at(t);
      ch.ghost(g, 0.25, gg => figure(gg, HE, p, X0, Y0, s, { seed: 2 }));
    }
  }
  return { draw(ctx, t) {
    const g = ch.begin(t);
    g.setTransform(ch.S, 0, 0, ch.S, 0, 0);
    const c = ch.colour();
    const slot = Math.floor(t / 20 + 1e-9), tau = t - slot * 20;
    if (slot < GAITS.length) keysBoard(g, c, slot);
    else if (slot < 13 + GAITS.length && slot >= 13) onionBoard(g, c, slot - 13);
    else if (slot === 30) routeBoard(g, c, tau);
    else if (slot === 31) stairsBoard(g, c, tau);
    else if (slot === 32) slopeBoard(g, c, tau);
    else if (slot >= 40 && slot < 40 + GAITS.length) feetBoard(g, c, slot - 40);
    else if (slot === 35) stairsOnion(g, c, Math.round(tau) % 2);
    else if (slot === 36) stairsBoard(g, c, tau, SHE);
    else if (slot === 37) turnOnion(g, c);
    ch.finish(ctx);
  } };
} };
