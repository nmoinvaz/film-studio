// Stand study: idling moods, turns, looks, leans and blends, drawn with Body3D. The page is t / 100 and the time on
// the page is t % 100, so one sheet command can pick pages and moments.
//   0 moods three-quarter   1 moods front   2 moods profile   3 idle onion skin   4 turns   5 turn onion skins
//   6 looks   7 leans   8 a plan with blends   9 feet close up   10-24 leans close up (three-quarter, front,
//   profile)   25 women and a child   30-37 each mood in three views
const StandStudy = { create(env) {
  const ch = Charcoal.create(env, { ink: [30, 30, 36], paper: [238, 233, 222], tooth: 0.25 });
  const P = People.create(ch), B3 = Body3D.create(ch, P);
  const HE = { body: 'man', suit: 0.55 }, SHE = { body: 'woman', hair: 'long', hairT: 0.7, dress: 0.22 }, OLD = { body: 'old', suit: 0.4, hair: 'short', hairT: 0.2 };
  const MOODS = ['relaxed', 'attentive', 'proud', 'tired', 'nervous', 'impatient', 'cold', 'old'];
  const label = (g, s, x, y, size = 13, a = 0.85) => ch.text(g, s, x, y, size, { a, align: 'center', family: 'Helvetica, Arial, sans-serif' });
  const ground = (g, x0, x1, y) => ch.stroke(g, [[x0, y + 1], [x1, y]], 1, { a: 0.4, halo: 0, taper: 0.3, seed: 13 });
  const tick = (g, q, a = 0.8, w = 1.2) => { g.save(); g.strokeStyle = `rgba(200,40,30,${a})`; g.lineWidth = w; g.beginPath(); g.moveTo(q[0] - 5, q[1]); g.lineTo(q[0] + 5, q[1]); g.moveTo(q[0], q[1] - 3); g.lineTo(q[0], q[1] + 3); g.stroke(); g.restore(); };
  const dot = (g, q, r = 2.5, a = 0.9) => { g.save(); g.fillStyle = `rgba(160,30,30,${a})`; g.beginPath(); g.arc(q[0], q[1], r, 0, Math.PI * 2); g.fill(); g.restore(); };
  // the planted toe points, drawn as ticks on the floor
  const ticks = (g, p, x, y, s, base) => p.stance.forEach((q, i) => { if (p.planted[i]) tick(g, Stand.project(q, x, y, s, base, B3.elev), 0.85); });
  const fig = (g, look, p, x, y, s, base, o = {}) => Stand.draw(B3, g, look, p, x, y, s, base, Object.assign({ seed: 3 }, o));
  const THREE = Math.PI / 2 - 0.6, FRONT = Math.PI / 2, PROFILE = 0;

  function moods(g, t, base) {
    MOODS.forEach((m, i) => {
      const col = i % 4, row = Math.floor(i / 4), x = 140 + col * 225, y = 255 + row * 262;
      if (col === 0) ground(g, 30, 930, y);
      const p = Stand.idle(t, { mood: m, seed: 2 + i * 3, body: m === 'old' ? 'old' : 'man' });
      fig(g, m === 'old' ? OLD : HE, p, x, y, 1.05, base, { seed: i + 1 });
      ticks(g, p, x, y, 1.05, base);
      label(g, `${m}${p.fidget ? ' · ' + p.fidget : ''}  w ${p.weight.toFixed(2)}`, x, y + 22);
    });
  }

  function onion(g, t) {
    const ts = [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5];
    [[FRONT, 250, 'front'], [PROFILE, 650, 'profile']].forEach(([base, x, name]) => {
      ground(g, x - 180, x + 180, 470);
      ts.forEach((tt, k) => { const p = Stand.idle(t + tt, { mood: 'relaxed', seed: 5 }); fig(g, HE, p, x, 470, 2.2, base, { fade: k === ts.length - 1 ? 0 : 0.82, guides: 0 }); });
      const p = Stand.idle(t + ts[ts.length - 1], { mood: 'relaxed', seed: 5 });
      ticks(g, p, x, 470, 2.2, base);
      label(g, `relaxed ${name}, 8 moments over 10.5 s from ${t}s`, x, 505, 14);
    });
  }

  const TURNS = [['quarter', Math.PI / 2], ['half', Math.PI], ['full', Math.PI * 2]];
  function turns(g, t) {
    [[THREE, 210], [FRONT, 470]].forEach(([base, y], r) => {
      ground(g, 30, 930, y);
      TURNS.forEach(([name, by], i) => {
        const x = 180 + i * 300, T = Stand.turn({ by, start: 1, end: 1 + 0.9 + 0.35 * by, seed: 4 + i, mood: 'relaxed' }), p = T.at(t);
        fig(g, HE, p, x, y, 0.95, base, { seed: i + 1 });
        ticks(g, p, x, y, 0.95, base);
        // the pivot toe never moves: a red dot where it was set down
        dot(g, Stand.project(T.plan.P0, x, y, 0.95, base, B3.elev), 2.2);
        label(g, `${name} turn  yaw ${(p.yaw * 180 / Math.PI).toFixed(0)}°  head ${(p.turn * 180 / Math.PI).toFixed(0)}°`, x, y + 22, 12);
      });
    });
  }
  function turnSkins(g, t) {
    TURNS.forEach(([name, by], i) => {
      const y = 170 + i * 175, T = Stand.turn({ by, start: 0, end: 0.9 + 0.35 * by, seed: 4 + i, mood: 'relaxed' });
      ground(g, 30, 930, y);
      const n = 9;
      for (let k = 0; k < n; k++) {
        const tt = T.start + (T.end - T.start) * k / (n - 1), p = T.at(tt), x = 70 + k * 103;
        fig(g, HE, p, x, y, 0.75, FRONT, { seed: k + 1, guides: 0 });
        ticks(g, p, x, y, 0.75, FRONT);
        dot(g, Stand.project(T.plan.P0, x, y, 0.75, FRONT, B3.elev), 1.8);
        label(g, `${(tt).toFixed(2)}s ${(p.yaw * 180 / Math.PI).toFixed(0)}°`, x, y + 16, 10);
      }
      label(g, `${name} turn, front`, 70, y - 150, 12);
    });
  }

  function looks(g, t) {
    // three targets: a little to the right and up, behind to the left, and low ahead
    const targets = [['right, up', [80, -200, 120]], ['far round left', [-60, -150, -140]], ['down ahead', [70, -10, 10]]];
    [[THREE, 240], [PROFILE, 500]].forEach(([base, y]) => {
      ground(g, 30, 930, y);
      targets.forEach(([name, at], i) => {
        const x = 170 + i * 310, p = Stand.look(t, { target: at, start: 1, end: 6, seed: 7 + i, mood: 'attentive' });
        fig(g, HE, p, x, y, 0.95, base, { seed: i + 1 });
        ticks(g, p, x, y, 0.95, base);
        dot(g, Stand.project(at, x, y, 0.95, base, B3.elev), 4);
        label(g, `${name}  yaw ${(p.yaw * 180 / Math.PI).toFixed(0)}°  head ${(p.turn * 180 / Math.PI).toFixed(0)}°`, x, y + 20, 12);
      });
    });
  }

  // the leans with their props, drawn from the same contact points the poses use
  const LEANS = [
    ['wall', { on: 'wall', at: [-30, -128, 0] }],
    ['wall, back', { on: 'wall', at: [-30, -126, 0], touch: 'back', foot: 'far' }],
    ['post', { on: 'post', at: [0, -140, 30] }],
    ['rail', { on: 'rail', at: [4, -100, 34] }],
    ['counter', { on: 'counter', at: [30, -106, 0], cross: true }],
  ];
  function prop(g, L, x, y, s, base) {
    const pr = q => Stand.project(q, x, y, s, base, B3.elev), a = L.at;
    g.save(); g.strokeStyle = 'rgba(60,60,70,0.75)'; g.lineWidth = 1.4;
    const line = pts => { g.beginPath(); pts.forEach((q, k) => { const r = pr(q); if (k) g.lineTo(r[0], r[1]); else g.moveTo(r[0], r[1]); }); g.stroke(); };
    if (L.on === 'wall') { for (const z of [-40, 40]) line([[a[0], 0, z], [a[0], -200, z]]); line([[a[0], -200, -40], [a[0], -200, 40]]); line([[a[0], 0, -40], [a[0], 0, 40]]); }
    if (L.on === 'post') { line([[a[0], 0, a[2] + 3], [a[0], -200, a[2] + 3]]); line([[a[0], 0, a[2] + 9], [a[0], -200, a[2] + 9]]); }
    if (L.on === 'rail') { line([[a[0] - 60, a[1], a[2]], [a[0] + 60, a[1], a[2]]]); for (const dx of [-50, 50]) line([[a[0] + dx, 0, a[2]], [a[0] + dx, a[1], a[2]]]); }
    if (L.on === 'counter') { line([[a[0], a[1], -40], [a[0], a[1], 40], [a[0] + 50, a[1], 40]]); line([[a[0], 0, -40], [a[0], a[1], -40]]); line([[a[0], 0, 40], [a[0], a[1], 40]]); line([[a[0], a[1], -40], [a[0] + 50, a[1], -40]]); }
    g.restore();
    dot(g, pr(a), 2.6);
  }
  function leans(g, t, bases = [[THREE, 240], [FRONT, 505]], s = 0.95) {
    bases.forEach(([base, y]) => {
      ground(g, 20, 940, y);
      LEANS.forEach(([name, L], i) => {
        const x = 110 + i * 185, p = Stand.lean(t, Object.assign({ seed: 3 + i, mood: 'relaxed' }, L));
        prop(g, L, x, y, s, base);
        fig(g, HE, p, x, y, s, base, { seed: i + 1 });
        ticks(g, p, x, y, s, base);
        const c = Stand.check(p);
        label(g, `${name}  miss ${c.miss}`, x, y + 20, 12);
      });
    });
  }
  function leanZoom(g, t, i, base) {
    const [name, L] = LEANS[i], x = 480, y = 500, s = 2.5;
    ground(g, 20, 940, y);
    const p = Stand.lean(t, Object.assign({ seed: 3 + i, mood: 'relaxed' }, L));
    prop(g, L, x, y, s, base);
    fig(g, HE, p, x, y, s, base, { seed: i + 1 });
    ticks(g, p, x, y, s, base);
    label(g, `${name} ${['three-quarter', 'front', 'profile'][[THREE, FRONT, PROFILE].indexOf(base)] || ''}  miss ${Stand.check(p).miss}`, x, 525, 14);
  }

  // a plan: idle, look, turn, a mood change, a lean on a wall and off it
  const PLAN = Stand.plan({ body: 'man', mood: 'relaxed', seed: 11, at: [0, 0] }, [
    { t: 2, look: [100, -160, -150] }, { t: 4.5, look: null }, { t: 5.5, turn: Math.PI / 2, over: 1.3 }, { t: 8, mood: 'impatient', over: 1.5 },
    { t: 11, lean: { on: 'wall', at: [32, -128, -42] }, over: 1.8 }, { t: 16, lean: null, over: 1.6 },
  ]);
  function planned(g, t) {
    [[THREE, 300, 260], [PROFILE, 700, 260]].forEach(([base, x, y]) => {
      ground(g, x - 190, x + 190, y);
      const p = PLAN.at(t);
      if (t > 10.5) prop(g, { on: 'wall', at: [32, -128, -42] }, x, y, 1.1, base);
      fig(g, HE, p, x, y, 1.1, base);
      ticks(g, p, x, y, 1.1, base);
      label(g, `${t}s ${p.kind}${p.fidget ? ' ' + p.fidget : ''} yaw ${(p.yaw * 180 / Math.PI).toFixed(0)}°`, x, y + 22, 13);
    });
    // a strip of the whole plan, every second
    ground(g, 20, 940, 500);
    for (let k = 0; k < 19; k++) { const p = PLAN.at(k), x = 35 + k * 49; fig(g, HE, p, x, 500, 0.45, THREE, { guides: 0, seed: k }); label(g, `${k}`, x, 516, 9); }
  }

  function feetZoom(g, t) {
    [[FRONT, 250], [PROFILE, 710]].forEach(([base, x]) => {
      const y = 515, s = 4;
      const p = Stand.idle(t, { mood: 'relaxed', seed: 5 });
      ground(g, x - 220, x + 220, y);
      fig(g, HE, p, x, y, s, base);
      ticks(g, p, x, y, s, base);
      label(g, `relaxed feet, w ${p.weight.toFixed(2)}`, x, 525, 14);
    });
  }

  function moodDetail(g, t, i) {
    const m = MOODS[i], body = m === 'old' ? 'old' : 'man', look = m === 'old' ? OLD : HE;
    [[THREE, 170, 'three-quarter'], [FRONT, 480, 'front'], [PROFILE, 790, 'profile']].forEach(([base, x, name]) => {
      const y = 480, s = 2.2, p = Stand.idle(t, { mood: m, seed: 2 + i * 3, body });
      ground(g, x - 150, x + 150, y);
      fig(g, look, p, x, y, s, base, { seed: i + 1 });
      ticks(g, p, x, y, s, base);
      label(g, `${m} ${name} ${t}s${p.fidget ? ' · ' + p.fidget : ''}  w ${p.weight.toFixed(2)}`, x, y + 30, 14);
    });
  }

  function others(g, t) {
    const who = [['woman relaxed', SHE, 'woman', 'relaxed'], ['woman proud', SHE, 'woman', 'proud'], ['woman nervous', SHE, 'woman', 'nervous'], ['child cold', { body: 'child' }, 'child', 'cold']];
    [[THREE, 250], [FRONT, 510]].forEach(([base, y]) => {
      ground(g, 30, 930, y);
      who.forEach(([name, look, body, mood], i) => {
        const x = 140 + i * 225, p = Stand.idle(t, { mood, body, seed: 21 + i });
        fig(g, look, p, x, y, 1.05, base, { seed: i + 1 });
        ticks(g, p, x, y, 1.05, base);
        label(g, name, x, y + 20);
      });
    });
  }

  return { draw(ctx, t) {
    const g = ch.begin(t);
    g.setTransform(ch.S, 0, 0, ch.S, 0, 0);
    const page = Math.floor(t / 100 + 1e-9), lt = +(t - page * 100).toFixed(4);
    if (page === 0) moods(g, lt, THREE);
    else if (page === 1) moods(g, lt, FRONT);
    else if (page === 2) moods(g, lt, PROFILE);
    else if (page === 3) onion(g, lt);
    else if (page === 4) turns(g, lt);
    else if (page === 5) turnSkins(g, lt);
    else if (page === 6) looks(g, lt);
    else if (page === 7) leans(g, lt);
    else if (page === 8) planned(g, lt);
    else if (page === 9) feetZoom(g, lt);
    else if (page >= 10 && page < 25) leanZoom(g, lt, (page - 10) % 5, [THREE, FRONT, PROFILE][Math.floor((page - 10) / 5)]);
    else if (page === 25) others(g, lt);
    else if (page >= 30 && page < 38) moodDetail(g, lt, page - 30);
    ch.finish(ctx);
  } };
} };
