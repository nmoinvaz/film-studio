// Rain study: rain and an umbrella, through js/rain.js and js/umbrella.js, drawn by js/brush.js.
// t in [0, 10)          in charcoal: rain begins, she puts her umbrella up, and at 7 the wind turns it inside out
// t in [100, 101)       the umbrella going up at six moments, then from the side, above and below, blown out and shut
// t in [200, 210)       one rain over one umbrella in ink, in charcoal and in flat colour, with a puddle in the wet
// t in [300, 306)       rain that slows, hangs in the air from 302 and falls up from 304
const RainStudy = { create(env) {
  const ch = Charcoal.create(env, { ink: [30, 30, 36], paper: [238, 233, 222], tooth: 0.25 }), P = People.create(ch), B3 = Body3D.create(ch, P), pen = Ink.create(env);
  const W = 960, H = 540, S = env.width / W, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = u => { u = clamp(u); return u * u * (3 - 2 * u); }, lerp = (a, b, u) => a + (b - a) * u;
  const RED = ['#c43e3c'], TWO = ['#23262d', '#f4f1ea'], U = Umbrella.create();

  // ---------- she opens it ----------
  const SHE = { body: 'woman', hair: 'long', hairT: 0.7, dress: 0.22 }, Z = 1.75, AT = [430, 470], BIG = Umbrella.create({ length: 88 * Z, radius: 52 * Z, dome: 23 * Z });
  const wind = t => 0.12 + 0.4 * smooth((t - 5.6) / 1.2) * (1 - 0.5 * smooth((t - 8.4) / 1)), storm = Rain.create({ width: W, height: H, ground: [462, 520], count: 300, size: Z });
  function live(ctx, t) {
    const g = ch.begin(t), B = Brush.charcoal(ch, g);
    ch.tone(g, ch.path([[-10, -10], [970, -10], [970, 452], [-10, 452]], { closed: true, sharp: true }), 0.62, { cover: false });
    ch.tone(g, ch.path([[-10, 452], [970, 452], [970, 550], [-10, 550]], { closed: true, sharp: true }), 0.4, { cover: false });
    const up = smooth((t - 1.5) / 0.6), gust = wind(t) - 0.12, pose = P.stand({ lean: 0.02 + 0.2 * gust, tilt: -0.02, face: t < 2.4 ? 'o' : 'smile', arms: [[-0.06, 0.16], { to: [lerp(8, 17, up), lerp(-72, -106, up)], bend: 1 }] });
    const J = P.solve('woman', pose), hand = [AT[0] + J.arms[1].wr[0] * Z, AT[1] + J.arms[1].wr[1] * Z], head = [AT[0] + 4 * Z, AT[1] - 152 * Z];
    const held = BIG.pose({ hand, tilt: lerp(2.75, BIG.over({ head, hand, lean: 0.05 - 0.55 * gust }).tilt, up), open: Umbrella.open(t - 2), blown: smooth((t - 7) / 0.18), elev: 0.12 });
    const o = { level: q => (q < 0.8 ? 0 : 1), slant: wind(t), covers: [held.cover] };
    Rain.draw(B, storm.fall(t, { ...o, z: [0, 0.5] }), { w: 1.3 });
    B3.draw(g, SHE, pose, ...AT, Z, 0, { seed: 7, pass: 'body' });
    Umbrella.draw(B, held, { colors: ['#e9e4d8', '#6b6f78'], line: 1.4 });
    B3.draw(g, SHE, pose, ...AT, Z, 0, { seed: 7, pass: 'front' });
    Rain.draw(B, storm.fall(t, { ...o, z: [0.5, 1] }), { w: 1.7 });
    ch.finish(ctx);
  }

  // ---------- how it moves, and from where ----------
  function sheet(ctx) {
    ctx.setTransform(S, 0, 0, S, 0, 0); ctx.fillStyle = '#e8e4da'; ctx.fillRect(0, 0, W, H);
    const B = Brush.flat(ctx), at = (x, y, o, label) => { Umbrella.draw(B, U.pose({ hand: [x, y], ...o }), { colors: RED, lining: '#8d2a2a' }); B.text(label, x, y > 300 ? 484 : y + 34, 13, { align: 'center', color: '#5a5f68' }); };
    [0.1, 0.25, 0.34, 0.39, 0.45, 0.8].forEach((a, i) => at(95 + i * 154, 190, { open: Umbrella.open(a), tilt: 0.06 }, `${a.toFixed(2)} s`));
    [['side', { tilt: 0.2 }], ['a little above', { elev: 0.5, tilt: 0.2 }], ['from above', { elev: Math.PI / 2, spin: 0.2 }], ['from below', { elev: -0.8 }], ['blown out', { blown: 1, tilt: 0.25, elev: 0.15 }], ['shut', { open: 0, tilt: -0.1 }]].forEach(([l, o], i) => at(95 + i * 154, l === 'from above' ? 380 : 440, o, l));
  }

  // ---------- one rain, three mediums ----------
  const POOL = { x: 72, y: 486, rx: 62, ry: 13 }, shower = Rain.create({ width: 320, height: H, ground: [440, 520], count: 120 }), OVER = U.pose({ hand: [205, 372], tilt: -0.06, elev: 0.14 });
  const slab = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], pool = Array.from({ length: 24 }, (_, i) => { const a = i / 24 * Math.PI * 2; return [POOL.x + Math.cos(a) * POOL.rx, POOL.y + Math.sin(a) * POOL.ry]; });
  function scene(B, t) {
    const wet = z => shower.fall(t, { slant: 0.14, covers: [OVER.cover], puddles: [POOL], z });
    B.shape(slab(-8, -8, 328, 432), { fill: '#4d6076', line: 0 }); B.shape(slab(-8, 432, 328, 548), { fill: '#8b93a0', line: 0 }); B.shape(pool, { fill: '#5b6b80', line: 0.8 });
    Rain.draw(B, wet([0, 0.5]));
    B.shape(slab(160, 418, 250, 476), { fill: '#c9a56b', line: 1.4 }); for (const y of [437, 456]) B.line([[160, y], [250, y]], 1, { color: '#6b4d24' });
    B.line([[205, 372], [205, 418]], 3, { color: '#23262d' });
    Umbrella.draw(B, OVER, { colors: B.medium === 'flat' ? ['#c43e3c', '#e8604c'] : TWO, line: 1 });
    Rain.draw(B, wet([0.5, 1]));
  }
  const panel = env.makeCanvas(env.width, env.height), pc = panel.getContext('2d');
  function three(ctx, t) {
    const third = env.width / 3;
    [g => { pen.begin(g); scene(Brush.ink(pen, g), t); g.setTransform(S, 0, 0, S, 0, 0); }, g => { scene(Brush.charcoal(ch, ch.begin(t)), t); ch.finish(g); }, g => { g.setTransform(S, 0, 0, S, 0, 0); scene(Brush.flat(g, { paper: '#eef4fb' }), t); }]
      .forEach((paint, i) => { pc.setTransform(1, 0, 0, 1, 0, 0); pc.clearRect(0, 0, env.width, env.height); paint(pc); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(panel, 0, 0, third, env.height, i * third, 0, third, env.height); });
    ctx.fillStyle = '#ffffff'; for (const i of [1, 2]) ctx.fillRect(i * third - 3, 0, 6, env.height);
  }

  const HANG = Rain.create({ width: W, height: H, ground: [450, 530], count: 220, clock: Rain.clock([[0, 1], [1.4, 1], [2, 0], [4, 0], [4.6, -0.6]]) });
  function hung(ctx, t) {
    ctx.setTransform(S, 0, 0, S, 0, 0); ctx.fillStyle = '#24303f'; ctx.fillRect(0, 0, W, 440); ctx.fillStyle = '#3a4757'; ctx.fillRect(0, 440, W, 100);
    Rain.draw(Brush.flat(ctx, { ink: '#9fb4cc' }), HANG.fall(t), {});
  }
  return { draw(ctx, t) { if (t >= 300) hung(ctx, t - 300); else if (t >= 200) three(ctx, t - 200); else if (t >= 100) sheet(ctx); else live(ctx, t); } };
} };
