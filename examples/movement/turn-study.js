// Turn study: a figure turning round in the round through js/turn.js, never flipped or squeezed. Three turns, each
// eased on a beat of 120 BPM: a swivel round in an office chair with a mug in both hands, from one profile through
// the front to the other; a turn round on the spot standing, stepping on the beat; and a slow spin all the way round.
// t picks what is drawn:
//   0-20         the three turns played through: the swivel at 1 s, the turn round at 5 s and the spin at 10 s
//   100 + k      turn k as a filmstrip of nine moments, profile, three-quarter, front, three-quarter, profile
//   200 + k + u  turn k close up at u, 0 to 1 through the turn
// Each board has a dial from above: the head red, the shoulders green, the hips blue, and the feet, filled when
// planted. Loaded with three.js the study is lit and painted as Focus is; without it the drawing is shown flat.
// Defines: LOOK=raw paints without strokes, ALB=1 shows the flat drawing even when three.js is loaded.
const TurnStudy = { create(env) {
  const W = env.width, H = env.height, BEAT = 0.5, B = n => n * BEAT;
  const painted = typeof THREE !== 'undefined' && typeof Paint !== 'undefined' && !(typeof self !== 'undefined' && self.ALB);
  const albC = env.makeCanvas(W, H), datC = env.makeCanvas(W, H), looseC = env.makeCanvas(W, H);
  const alb = albC.getContext('2d'), dat = datC.getContext('2d'), loose = looseC.getContext('2d');
  let glc = null, paint = null;
  if (painted) {
    glc = env.makeCanvas(W, H);
    const renderer = new THREE.WebGLRenderer({ canvas: glc, antialias: false, preserveDrawingBuffer: true });
    renderer.setSize(W, H, false);
    paint = Paint.flat(THREE, renderer, W, H);
  }
  const TN = Turn.create(env);
  const ID = { wall: 1, floor: 2 };

  // the three turns: each a figure, a turn and the span of the playthrough it fills
  const SC = [
    { name: 'swivel round in an office chair, a mug in both hands', span: [0, 4],
      turn: { from: 90, to: -90, start: B(2), end: B(5) },
      fig: { seat: { top: -48, edge: 34.4, floor: 0 }, chair: true, hold: 'mug', lean: 0.08, face: { browUp: 0.4, wide: 0.4 } } },
    { name: 'turning round on the spot, a step on each beat', span: [4, 9],
      turn: { from: 90, to: -90, start: B(10), end: B(14), stand: true },
      fig: { arms: 'hang', face: {} } },
    { name: 'a slow spin all the way round', span: [9, 20],
      turn: { from: 90, to: 90, spins: 1, start: B(20), end: B(36), stand: true, ease: 'sine' },
      fig: { arms: 'hang', face: { smile: 0.35 } } },
  ];
  const checks = SC.map(sc => Turn.check({ ...sc.fig, turn: sc.turn }));
  const fmt = r => Object.entries(r).map(([k, v]) => `${k} ${v}`).join('  ');

  // the camera: its centre and height in centimetres
  let cam = { c: [0, -95], h: 240 };
  const k = () => H / cam.h;
  const toScreen = p => [(p[0] - cam.c[0]) * k() + W / 2, (p[1] - cam.c[1]) * k() + H / 2];
  const world = c => c.setTransform(k(), 0, 0, k(), W / 2 - cam.c[0] * k(), H / 2 - cam.c[1] * k());

  // the room: a dark wall and a floor below y 0, lit as far flat planes
  function room(Ly) {
    const x0 = cam.c[0] - cam.h * W / H, y0 = cam.c[1] - cam.h, w = cam.h * W / H * 2;
    const g = alb.createLinearGradient(x0, 0, x0 + w, 0);
    g.addColorStop(0, '#3a2a20'); g.addColorStop(0.5, '#2a2826'); g.addColorStop(1, '#232a30');
    alb.fillStyle = g; alb.fillRect(x0, y0, w, -y0 + 0.01);
    alb.fillStyle = '#4a3a2e'; alb.fillRect(x0, 0, w, cam.h * 2);
    dat.fillStyle = `rgb(${ID.wall},0,0)`; dat.fillRect(x0, y0, w, -y0);
    dat.fillStyle = `rgb(${ID.floor},20,0)`; dat.fillRect(x0, 0, w, cam.h * 2);
    loose.fillStyle = 'rgb(204,0,0)'; loose.fillRect(x0, y0, w, cam.h * 3);
    Ly.prims.push({ a: [0, 0], b: [0, 0], r0: 0, r1: 0, z: -140, id: ID.wall }, { a: [0, 0], b: [0, 0], r0: 0, r1: 0, z: -60, id: ID.floor });
  }

  // one figure of turn sc at time t, at x
  function figureAt(Ly, sc, t, x, i) {
    const Y = Turn.at(sc.turn, t);
    const out = TN.figure(Ly, { ...sc.fig, at: [x, 0], yaw: Y, idBase: 20 + i * 18 });
    return { Y, out };
  }
  // the dial from above: which way the head, shoulders and hips face, and where the feet are
  function dial(ctx, Y, cx, cy, r) {
    const fx = ctx.canvas.width / W;
    ctx.save(); ctx.scale(fx, fx);
    ctx.fillStyle = 'rgba(20,20,24,0.55)'; ctx.beginPath(); ctx.arc(cx, cy, r * 1.25, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('viewer', cx, cy + r * 1.2);
    const s = r / 40;
    if (Y.feet) for (const f of Y.feet) {
      const p = [cx + f.ankle[0] * s, cy + f.ankle[2] * s], a = f.yaw * Math.PI / 180;
      ctx.save(); ctx.translate(...p); ctx.rotate(Math.atan2(Math.cos(a), Math.sin(a))); ctx.beginPath(); ctx.ellipse(5 * s, 0, 11 * s, 4 * s, 0, 0, Math.PI * 2);
      ctx.fillStyle = f.planted ? 'rgba(240,220,160,0.9)' : 'rgba(240,220,160,0)'; ctx.strokeStyle = 'rgba(240,220,160,0.9)'; ctx.fill(); ctx.stroke(); ctx.restore();
    }
    const c0 = Y.hip ? [cx + Y.hip[0] * s, cy + Y.hip[2] * s] : [cx, cy];
    for (const [key, col, len] of [['hips', '#5aa0ff', 0.7], ['shoulders', '#6ad07a', 0.85], ['head', '#ff6a5a', 1]]) {
      const a = Y[key] * Math.PI / 180;
      ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(...c0); ctx.lineTo(c0[0] + Math.sin(a) * r * len, c0[1] + Math.cos(a) * r * len); ctx.stroke();
    }
    ctx.restore();
  }
  function label(ctx, text, x, y, size = 16, col = 'rgba(255,255,255,0.88)') {
    const fx = ctx.canvas.width / W;
    ctx.save(); ctx.scale(fx, fx); ctx.font = `${size}px sans-serif`; ctx.fillStyle = col; ctx.textAlign = 'left'; ctx.fillText(text, x, y); ctx.restore();
  }

  function draw(ctx, t) {
    // what this board shows: figures as [scenario, time, x], the camera, and its labels
    let figs, caption, sc0;
    if (t < 100) {
      const i = Math.max(0, SC.findIndex(s => t < s.span[1])), sc = SC[i < 0 ? SC.length - 1 : i];
      sc0 = sc; figs = [[sc, t, 0]];
      cam = sc.fig.seat ? { c: [8, -88], h: 210 } : { c: [8, -98], h: 225 };
      caption = `${sc.name}   t ${t.toFixed(2)} s`;
    } else if (t < 200) {
      const sc = SC[Math.floor(t - 100) % SC.length], n = 9, gap = sc.fig.seat ? 74 : 66;
      sc0 = sc; figs = Array.from({ length: n }, (_, j) => [sc, sc.turn.start + (sc.turn.end - sc.turn.start) * j / (n - 1), (j - (n - 1) / 2) * gap]);
      cam = { c: [0, sc.fig.seat ? -82 : -96], h: (n * gap + 30) * H / W };
      caption = `${sc.name}: a filmstrip through the turn`;
    } else {
      const j = Math.floor(t - 200), u = Math.min(1, t - 200 - j), sc = SC[j % SC.length];
      sc0 = sc; figs = [[sc, sc.turn.start + (sc.turn.end - sc.turn.start) * u, 0]];
      cam = sc.fig.seat ? { c: [8, -100], h: 95 } : { c: [4, -130], h: 105 };
      caption = `${sc.name}, close   u ${u.toFixed(2)}`;
    }
    for (const c of [alb, dat, loose]) { c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = c === loose ? 'rgb(128,0,0)' : '#000'; c.fillRect(0, 0, W, H); }
    world(alb); world(dat); world(loose);
    const Ly = { alb, dat, loose, prims: [] };
    room(Ly);
    // each figure's solids, so a filmstrip can light one figure at a time within Paint.flat's limit on solids
    const ranges = [], drawn = figs.map(([sc, tt, x], i) => { const a = Ly.prims.length, d = figureAt(Ly, sc, tt, x, i); ranges.push([a, Ly.prims.length]); return d; });
    for (const c of [alb, dat, loose]) c.setTransform(1, 0, 0, 1, 0, 0);
    if (painted) {
      const lit = prims => ({
        prims, cam: cam.c, k: k(), exposure: 1.5, shadowLen: 45,
        lamp: { pos: [cam.c[0] + cam.h * 0.7, cam.c[1] - cam.h * 0.6, 200], color: [1.9, 1.32, 0.8], range: cam.h * 1.3 }, warmEdge: 0.8, shadowFade: 18, loseEdges: 0.45, coolShadow: 0.7,
        moon: { dir: [-0.4, -0.5, -0.4], color: [0.05, 0.07, 0.13] },
        ambient: { up: [0.05, 0.065, 0.08], down: [0.03, 0.028, 0.025] }, fill: { dir: [0.35, -0.35, 1], color: [0.08, 0.07, 0.07] },
      });
      const room0 = Ly.prims.slice(0, ranges[0][0]), fx = ctx.canvas.width / W;
      const xs = figs.map(f => toScreen([f[2], 0])[0]), cuts = xs.map((x, i) => (i ? (xs[i - 1] + x) / 2 : 0)).concat([W]);
      drawn.forEach((d, i) => {
        const e = d.out.eye || d.out.ear;
        paint.render(albC, datC, { ...Paint.LOOKS.oil, layered: true, focus: toScreen(e), focusR: drawn.length > 1 ? 0.5 : 0.8, seed: 7, lit: lit(room0.concat(Ly.prims.slice(...ranges[i]))), loose: looseC, raw: self.LOOK === 'raw' });
        ctx.drawImage(glc, cuts[i], 0, cuts[i + 1] - cuts[i], H, cuts[i] * fx, 0, (cuts[i + 1] - cuts[i]) * fx, ctx.canvas.height);
      });
    } else ctx.drawImage(albC, 0, 0, ctx.canvas.width, ctx.canvas.height);
    // the labels and the dials
    label(ctx, caption, 30, 40, 20);
    label(ctx, `check: ${fmt(checks[SC.indexOf(sc0)])}`, 30, 66, 13, 'rgba(255,255,255,0.7)');
    if (drawn.length === 1) {
      const Y = drawn[0].Y;
      label(ctx, `head ${Y.head.toFixed(0)}   shoulders ${Y.shoulders.toFixed(0)}   hips ${Y.hips.toFixed(0)}`, 30, 92, 15);
      dial(ctx, Y, W - 120, 130, 70);
    } else drawn.forEach((d, i) => {
      const x = toScreen([figs[i][2], 0])[0];
      dial(ctx, d.Y, x, H - 70, 26);
      label(ctx, `${d.Y.shoulders.toFixed(0)}`, x - 10, H - 116, 13);
    });
  }
  return { draw, cues: () => [] };
} };
