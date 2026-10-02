// Pair study: two people greeting and holding each other, through js/pair.js.
// t in [k, k + 1)        scene k at its four key moments, profile above and three-quarter below
// t in [100 + k, ...)    scene k close up on the contact at the same moments, profile above and three-quarter below
// t in [200 + k, ...)    scene k as an onion skin in profile, planted feet ticked in red
// t in [300 + k, ...)    scene k at u = t - 300 - k through the whole plan, profile and three-quarter side by side
const PairStudy = { create(env) {
  const ch = Charcoal.create(env, { ink: [30, 30, 36], paper: [238, 233, 222], tooth: 0.25 });
  const P = People.create(ch), B3 = Body3D.create(ch, P);
  const LOOK = {
    man: { body: 'man', hat: 'bowler', glasses: true, suit: 0.55 },
    woman: { body: 'woman', hair: 'long', hairT: 0.7, dress: 0.22 },
    child: { body: 'child', shorts: true },
  };
  const KINDS = [
    ['handshake', {}], ['highfive', {}], ['fistbump', {}], ['hug', {}], ['lift', {}], ['kiss', {}], ['shoulder', {}], ['bow', {}],
    ['carry', { hold: 'hip' }], ['carry', { hold: 'overhead' }], ['walk', {}],
  ];
  const SC = [];
  for (const [kind, o] of KINDS) {
    const pairs = kind === 'carry' ? [['man', 'child'], ['woman', 'child']] : kind === 'lift' ? [['man', 'woman'], ['woman', 'child']] : [['man', 'woman'], ['man', 'child']];
    for (const [a, b] of pairs) {
      const opts = Object.assign({ a, b, start: 0, meet: 1, release: 2.6, end: 3.6 }, o);
      if (kind === 'walk') Object.assign(opts, { start: 0, end: 2 });
      if (kind === 'highfive' || kind === 'fistbump') { delete opts.release; opts.end = 2.2; }
      const plan = Pair.plan(kind, opts);
      // walking is seen from in front, the rest from behind A, so B's face shows; a child held overhead needs headroom
      const sc = { name: `${kind}${o.hold ? ' ' + o.hold : ''}: ${a} and ${b}`, plan, looks: { a: LOOK[a], b: LOOK[b] }, base3: kind === 'walk' ? 0.55 : -0.55, s: o.hold === 'overhead' ? 0.8 : 1.05 };
      let ck = null;
      Object.defineProperty(sc, 'check', { get: () => ck || (ck = Pair.check(plan, { samples: 120 })) });
      SC.push(sc);
    }
  }
  const label = (g, s, x, y, size = 11, a = 0.85) => ch.text(g, s, x, y, size, { family: 'Helvetica, Arial, sans-serif', a });
  const red = (g, fn) => { const cg = ch.colour(); cg.save(); cg.setTransform(g.getTransform()); fn(cg); cg.restore(); };
  const dot = (g, p, r = 2.2, col = 'rgba(210,40,30,0.9)') => red(g, cg => { cg.fillStyle = col; cg.beginPath(); cg.arc(p[0], p[1], r, 0, Math.PI * 2); cg.fill(); });
  const ring = (g, p, r = 4, col = 'rgba(210,40,30,0.9)', w = 1) => red(g, cg => { cg.strokeStyle = col; cg.lineWidth = w; cg.beginPath(); cg.arc(p[0], p[1], r, 0, Math.PI * 2); cg.stroke(); });
  const tick = (g, p, col = 'rgba(210,40,30,0.85)') => red(g, cg => { cg.strokeStyle = col; cg.lineWidth = 1.2; cg.beginPath(); cg.moveTo(p[0] - 4, p[1] + 2); cg.lineTo(p[0] + 4, p[1] + 2); cg.moveTo(p[0], p[1] - 2); cg.lineTo(p[0], p[1] + 5); cg.stroke(); });
  const floor = (g, x0, x1, y) => ch.stroke(g, [[x0, y + 1], [x1, y]], 0.8, { a: 0.4, halo: 0, taper: 0.3, seed: 13 });
  const clip = (g, x, y, w, h, fn) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); fn(); g.restore(); };
  const fmt = c => Object.entries(c).map(([k, v]) => `${k} ${v}`).join('   ');
  // the pair drawn at (x, y): ticks under planted feet and a ring on the contact
  function pair(g, sc, S, x, y, s, base, marks = true) {
    Pair.draw(B3, g, sc.looks, S, x, y, s, base);
    if (!marks) return;
    for (const w of ['a', 'b']) S[w].J.legs.forEach((L, i) => { if (S[w].planted[i]) tick(g, Pair.screen(Pair.toPair(S[w], [L.ankle[0] + 4, 0, L.ankle[2]]), x, y, s, base, B3.elev)); });
    if (S.contact) ring(g, Pair.screen(S.contact, x, y, s, base, B3.elev), 3);
  }
  // the pair's middle on the screen, to centre a crop or a cell on
  const centre = S => [(S.a.x + S.b.x) / 2, (S.a.z + S.b.z) / 2];

  function sheet(g, sc) {
    const keys = sc.plan.keys(), W = 240, s = sc.s;
    label(g, sc.name, 14, 18, 15);
    label(g, fmt(sc.check), 14, 34, 10, 0.7);
    [0, sc.base3].forEach((base, r) => {
      const gy = 258 + r * 252;
      keys.forEach((k, c) => {
        const S = sc.plan.at(k.t), x0 = c * W, [mx, mz] = centre(S);
        clip(g, x0 + 2, gy - 222, W - 4, 252, () => {
          const cx = x0 + W / 2 - (mx * Math.cos(base) - mz * Math.sin(base)) * s;
          floor(g, x0 + 10, x0 + W - 10, gy);
          pair(g, sc, S, cx, gy, s, base);
        });
        label(g, `${k.label}  t ${k.t.toFixed(2)}  ${S.phase}`, x0 + 10, gy + 18, 10);
      });
      label(g, r ? 'three-quarter' : 'profile', 892, gy - 200, 10, 0.6);
    });
  }
  function crops(g, sc) {
    const keys = sc.plan.keys(), W = 240, s = 3.1;
    label(g, `${sc.name}: contact close up`, 14, 18, 15);
    label(g, fmt(sc.check), 14, 34, 10, 0.7);
    [0, sc.base3].forEach((base, r) => {
      const top = 44 + r * 248;
      keys.forEach((k, c) => {
        const S = sc.plan.at(k.t), x0 = c * W;
        const p = S.contact || [centre(S)[0], -100, centre(S)[1]];
        const q = Pair.screen(p, 0, 0, s, base, B3.elev);
        clip(g, x0 + 2, top, W - 4, 232, () => {
          const x = x0 + W / 2 - q[0], y = top + 116 - q[1];
          pair(g, sc, S, x, y, s, base);
        });
        label(g, `${k.label}  ${S.misses.map(m => `${m.kind} ${m.miss.toFixed(1)}`).join(' ')}`, x0 + 10, top + 228, 10);
      });
    });
  }
  function onion(g, sc) {
    const pl = sc.plan, n = 7, s = 1.5, gy = 470;
    label(g, `${sc.name}: onion skin in profile`, 14, 18, 15);
    label(g, fmt(sc.check), 14, 34, 10, 0.7);
    const ts = Array.from({ length: n }, (_, i) => pl.start + (pl.end - pl.start) * i / (n - 1));
    const S0 = pl.at(pl.meet ?? pl.start), [mx] = centre(S0), cx = 480 - mx * s;
    floor(g, 40, 920, gy);
    ts.forEach((t, i) => { if (Math.abs(t - pl.meet) > 1e-6) ch.ghost(g, 0.22, gg => pair(gg, sc, pl.at(t), cx, gy, s, 0, false)); });
    pair(g, sc, S0, cx, gy, s, 0);
    // every planted foot over the whole plan, ticked where it stood
    for (let k = 0; k <= 60; k++) {
      const S = pl.at(pl.start + (pl.end - pl.start) * k / 60);
      for (const w of ['a', 'b']) S[w].J.legs.forEach((L, i) => { if (S[w].planted[i]) dot(g, Pair.screen(Pair.toPair(S[w], [L.ankle[0], 0, L.ankle[2]]), cx, gy, s, 0, B3.elev), 1.4, 'rgba(210,40,30,0.5)'); });
    }
  }
  function moment(g, sc, u) {
    const pl = sc.plan, t = pl.start + (pl.end - pl.start) * u, S = pl.at(t), s = 1.9, gy = 470, [mx, mz] = centre(S);
    label(g, `${sc.name}: t ${t.toFixed(2)} ${S.phase}  hands ${S.a.hands.join('/')} | ${S.b.hands.join('/')}`, 14, 18, 15);
    [0, sc.base3].forEach((base, c) => {
      const x0 = c * 480;
      clip(g, x0 + 2, 40, 476, 498, () => { floor(g, x0 + 20, x0 + 460, gy); pair(g, sc, S, x0 + 240 - (mx * Math.cos(base) - mz * Math.sin(base)) * s, gy, s, base); });
    });
  }
  return {
    scenes: SC.map((sc, i) => `${i} ${sc.name}`),
    draw(ctx, t) {
      const g = ch.begin(0);
      g.setTransform(ch.S, 0, 0, ch.S, 0, 0);
      const mode = Math.floor(t / 100), k = Math.floor(t - mode * 100), sc = SC[Math.min(SC.length - 1, k)];
      if (mode === 0) sheet(g, sc);
      else if (mode === 1) crops(g, sc);
      else if (mode === 2) onion(g, sc);
      else moment(g, sc, t - mode * 100 - k);
      ch.finish(ctx);
    },
  };
} };
