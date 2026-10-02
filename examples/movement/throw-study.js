// Throw study: throws, catches, kicks and passes between two figures drawn with Body3D, with the ball, a faint arc
// along its flight and red ticks where each planted foot should stay. Scenes are 10 s apart: scene n runs from
// t = 10n and its local time is t % 10. Each pass runs 0..3: the wind-up from 0, the release at 1.1, the catch at 1.9.
//   0 overhand pass, chest catch     1 underhand pass, low catch     2 chest pass      3 overhead pass, high catch
//   (each in profile above and at three-quarters below)
//   4 tossing it up and catching it yourself, profile, three-quarter, front     5 a kick, profile and three-quarter
//   6 the overhand thrower, close, in profile and three-quarter     7 the catch, close     8 the kick, close
//   9 key poses onion-skinned: the overhand throw, and the three catches
const ThrowStudy = { create(env) {
  const ch = Charcoal.create(env, { ink: [30, 30, 36], paper: [238, 233, 222], tooth: 0.25 });
  const P = People.create(ch), B3 = Body3D.create(ch, P);
  const HE = { body: 'man', suit: 0.55 }, SHE = { body: 'woman', hair: 'long', hairT: 0.7, dress: 0.22 }, ELEV = B3.elev;
  const looks = { man: HE, woman: SHE };
  let g = null;
  const scr = (O, s, p) => { const q = Throw.screen(p, ELEV); return [O[0] + q[0] * s, O[1] + q[1] * s]; };
  function ball(O, s, p, r, a = 1) {
    const [x, y] = scr(O, s, p), pts = ch.circle(x, y, r * s, 18);
    const path = ch.path(pts, { closed: true, jitter: 0.2 });
    ch.tone(g, path, 0.08 * a);
    const cg = ch.colour(); cg.save(); cg.globalAlpha = a; cg.fillStyle = 'rgba(214,92,40,0.85)'; cg.fill(path); cg.restore();
    ch.stroke(g, pts, 0.9, { closed: true, a: 0.85 * a, halo: 0, taper: 0, jitter: 0.2, seed: 5 });
  }
  function tick(O, s, p) {
    const [x, y] = scr(O, s, p), cg = ch.colour();
    cg.save(); cg.strokeStyle = 'rgba(200,30,30,0.9)'; cg.lineWidth = 1.2; cg.beginPath(); cg.moveTo(x - 5, y); cg.lineTo(x + 5, y); cg.moveTo(x, y - 3); cg.lineTo(x, y + 3); cg.stroke(); cg.restore();
  }
  function arc(O, s, fl) {
    const pts = []; for (let i = 0; i <= 40; i++) pts.push(scr(O, s, fl.arc(i / 40)));
    for (let i = 0; i < 40; i += 2) ch.stroke(g, [pts[i], pts[i + 1]], 0.6, { a: 0.35, halo: 0, taper: 0, jitter: 0 });
  }
  function fig(f, O, s, o = {}) {
    return B3.draw(g, looks[f.body] || HE, f.pose, O[0] + f.x * s, O[1] + f.z * Math.sin(ELEV) * s, s, f.yaw, Object.assign({ near: f.near, seed: f.body === 'woman' ? 7 : 3 }, o));
  }
  // figures and a ball in Body3D's passes, so the ball sits in front of, between or behind the hands as it should
  function layered(figs, O, s, drawBall, layer) {
    figs = figs.slice().sort((a, b) => a.z - b.z);
    if (layer === 'front') { figs.forEach(f => fig(f, O, s)); drawBall(); return; }
    if (layer === 'behind') { figs.forEach(f => fig(f, O, s, { pass: 'far' })); drawBall(); figs.forEach(f => fig(f, O, s, { pass: 'trunk' })); }
    else { figs.forEach(f => fig(f, O, s, { pass: 'body' })); drawBall(); }
    figs.forEach(f => fig(f, O, s, { pass: 'front' }));
  }
  const ground = (O, x0, x1, k = 0) => ch.stroke(g, [[x0, O[1] + 1], [x1, O[1]]], 1, { a: 0.4, halo: 0, taper: 0.3, seed: 13 + k });
  const label = (s, x, y, size = 11) => ch.text(g, s, x, y, size);
  // one plan's frame at t: the arc, the figures and the ball, the ticks, and each figure's phase and hands
  function show(pl, t, O, s, o = {}) {
    if (pl.flight && o.arc !== false) arc(O, s, pl.flight);
    const fr = pl.frame(t), b = fr.ball;
    layered(fr.figs, O, s, () => ball(O, s, b.p, pl.r), b.layer);
    fr.figs.forEach(f => {
      f.anchors.forEach(a => a && tick(O, s, a));
      if (o.label !== false) { const q = scr(O, s, [f.x, 0, f.z]); label(`${f.phase}  ${f.hands.join(' / ')}`, q[0] - 40, q[1] + 18 + (f.z > 0 ? 12 : 0)); }
    });
    return fr;
  }
  // the two rows of a scene: profile above, three-quarter below
  const ROWS = [[480, 250], [480, 505]];
  const passes = (kind, catchAt) => [
    Throw.pass({ kind, catchAt, from: { at: [-125, 0] }, to: { at: [125, 0], body: 'woman' }, start: 0, release: 1.1, catch: 1.9, end: 3 }),
    Throw.pass({ kind, catchAt, from: { at: [-105, 70] }, to: { at: [105, -70], body: 'woman' }, start: 0, release: 1.1, catch: 1.9, end: 3 }),
  ];
  const passScene = (pls, title) => lt => {
    label(title, 30, 30, 18);
    pls.forEach((pl, k) => { const O = ROWS[k]; ground(O, 140, 820, k); show(pl, lt, O, 1); });
  };
  const PASSES = [passes('overhand', 'chest'), passes('underhand', 'low'), passes('chest', 'chest'), passes('overhead', 'high')];
  const tosses = [0, 0.7, Math.PI / 2].map(yaw => Throw.toss({ yaw, start: 0, release: 0.8, catch: 1.9, end: 3 }));
  const kicks = [0, 0.6].map((yaw, k) => Throw.kick({ yaw, ball: [k ? 10 : 30, -11, k ? -20 : 0], start: 0, plant: 1, contact: 1.4, end: 3 }));
  const closeOver = Throw.plan({ kind: 'overhand', start: 0, release: 1.1, end: 2.2 });
  const closeOvers = [0, 0.6].map(yaw => Throw.plan({ kind: 'overhand', start: 0, release: 1.1, end: 2.2, yaw }));
  const closeCatch = Throw.catch({ kind: 'chest', ready: 0.6, catch: 1.4, end: 2.6, flight: Throw.flight([300, -150, 0], Throw.catchPoint('chest', 'man'), 0.6, 1.4, 25), yaw: 0 });
  const closeKick = Throw.kick({ start: 0, plant: 1, contact: 1.4, end: 3 });
  const catches = ['high', 'chest', 'low'].map(kind => { const P0 = Throw.catchPoint(kind, 'man'), A = [P0[0] + 260, P0[1] - 40, 0]; return Throw.catch({ kind, ready: 0.5, catch: 1.3, end: 2.6, flight: Throw.flight(A, P0, 0.5, 1.3, 20), at: [0, 0], yaw: 0 }); });
  function onion(pl, ts, O, s, dx) {
    ts.forEach((t, i) => {
      const o = [O[0] + i * dx, O[1]], fr = pl.frame(t);
      ground(o, o[0] - 50, o[0] + 70, i);
      layered(fr.figs, o, s, () => ball(o, s, fr.ball.p, pl.r), fr.ball.layer);
      fr.figs[0].anchors.forEach(a => a && tick(o, s, a));
      label(`${fr.figs[0].phase}`, o[0] - 20, o[1] + 16);
      label(`${fr.figs[0].hands.join('/')}`, o[0] - 20, o[1] + 28, 9);
    });
  }
  const scenes = [
    passScene(PASSES[0], 'overhand pass, chest catch'),
    passScene(PASSES[1], 'underhand toss, low catch'),
    passScene(PASSES[2], 'chest pass'),
    passScene(PASSES[3], 'two-handed overhead throw, high catch'),
    lt => { label('toss it up, catch it', 30, 30, 18); const O = [0, 430]; ground(O, 60, 900); [200, 480, 760].forEach((x, k) => show(tosses[k], lt, [x, 430], 1.3)); },
    lt => { label('kick', 30, 30, 18); kicks.forEach((pl, k) => { const O = [k ? 600 : 260, ROWS[k][1]]; ground(O, O[0] - 150, O[0] + 300, k); show(pl, lt, O, 1); }); },
    lt => { label('overhand, close', 30, 30, 18); [[150, 0], [600, 0.6]].forEach(([x, yaw], k) => { const O = [x, 515]; ground(O, x - 140, x + 300, k); show(closeOvers[k], lt, O, 2.3); }); },
    lt => { const O = [420, 515]; label('chest catch, close', 30, 30, 18); ground(O, 0, 960); show(closeCatch, lt, O, 2.7); },
    lt => { const O = [300, 515]; label('kick, close', 30, 30, 18); ground(O, 0, 960); show(closeKick, lt, O, 2.4); },
    lt => {
      label('overhand: key poses', 30, 30, 16);
      onion(closeOver, [0, 0.33, 0.62, 0.8, 0.95, 1.1, 1.3, 1.6], [70, 250], 0.95, 118);
      label('catches: reach, meet, give', 30, 290, 16);
      catches.forEach((pl, k) => onion(pl, [0.9, 1.3, 1.6], [70 + k * 320, 515], 0.95, 100));
    },
  ];
  return { draw(ctx, t) {
    g = ch.begin(t);
    g.setTransform(ch.S, 0, 0, ch.S, 0, 0);
    const n = Math.floor(t / 10 + 1e-9), lt = +(t - n * 10).toFixed(4);
    (scenes[n] || scenes[0])(lt);
    label(`t ${lt.toFixed(2)}`, 900, 30, 14);
    ch.finish(ctx);
  } };
} };
