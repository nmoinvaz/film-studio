// Swing study: a man splitting wood with an axe through js/swing.js, drawn by js/turn.js. The log stands on a block
// where Swing lands the bit, so the contact can be judged. t picks what is drawn:
//   0-15         the chop played through in profile: two blows on the beat, a third that sticks and is wrenched
//                free, a flurry of three, a rest with the axe across the thighs and a blow that glances off
//   100 + k      one blow as a filmstrip of its keys, seen from yaw 90 (k 0), 40 (k 1) and 0 (k 2)
//   200 + u      that blow at u, from the lift at 0 through the hit at 0.75 to the settle at 1, seen from 90, 40
//                and 0 side by side, bare handed
// Each board prints Swing.check's numbers. Loaded with three.js the study is lit and painted as Focus is; without
// it the drawing is shown flat. Defines: LOOK=raw paints without strokes, ALB=1 shows the flat drawing even when
// three.js is loaded.
const SwingStudy = { create(env) {
  const W = env.width, H = env.height, BEAT = 0.44, B = n => n * BEAT;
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
  const ID = { wall: 1, floor: 2, block: 3, log: 4 };
  const LOOK = { shirt: '#a63f33', plaid: true, sleeves: 'rolled', boots: true, gloves: '#c9a25c' };
  const WOOD = { block: '#6a5038', bark: '#8a6a48', cut: '#dcbb84' };

  // the performance, and one steady blow of it for the filmstrip and the three views
  const P = Swing.plan({ tool: 'axe', hits: [B(4), B(8), { t: B(12), kind: 'stick' }, B(16), B(18), B(20), { t: B(29), kind: 'glance' }], end: B(32) });
  const check = Swing.check(P), K = P.keys(1);
  const fmt = r => Object.entries(r).map(([k, v]) => `${k} ${v}`).join('  ');
  const STRIP = [['drawn back', K.lift + 0.3], ['partway up', K.mid], ['top', K.top], ['held', K.strike], ['over', K.whip], ['driving down', K.drive], ['the hit', K.hit], ['through', K.stop], ['settled', K.settle]];
  const VIEWS = [90, 40, 0];

  // the camera: its centre and height in centimetres
  let cam = { c: [0, -95], h: 240 };
  const k = () => H / cam.h;
  const toScreen = p => [(p[0] - cam.c[0]) * k() + W / 2, (p[1] - cam.c[1]) * k() + H / 2];
  const world = c => c.setTransform(k(), 0, 0, k(), W / 2 - cam.c[0] * k(), H / 2 - cam.c[1] * k());

  // the yard: a dark wall and a floor below y 0, lit as far flat planes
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

  // The block and the log on it at time t, for a figure at x seen from yaw. The log is a box in the floor frame,
  // or two halves of one: a split throws the halves off to either side, a glancing blow knocks the log over, and a
  // fresh log is set up while he lifts.
  function wood(Ly, t, x, yaw) {
    const pr = Turn.project(yaw, [x, 0]), top = P.target[1] + P.through, at = P.target, z = pr.depth(at);
    const box = (c, half, tilt, spin, col, id) => {
      // corners about the middle of the box's foot, tipped by tilt about the forward axis, then spun about the upright
      const cs = Math.cos(tilt), sn = Math.sin(tilt), cy = Math.cos(spin), sy = Math.sin(spin), pts = [];
      for (const dx of [-half[0], half[0]]) for (const dy of [0, -half[1]]) for (const dz of [-half[2], half[2]]) {
        const y = dy * cs - dz * sn, z1 = dz * cs + dy * sn;
        pts.push(pr([c[0] + dx * cy + z1 * sy, c[1] + y, c[2] + z1 * cy - dx * sy]));
      }
      TN.fill(Ly, TN.hull(pts, 0.8), col, id, { loose: 0.6 });
      const m = pts.reduce((a, p) => [a[0] + p[0] / 8, a[1] + p[1] / 8], [0, 0]);
      Ly.prims.push({ a: m, b: m, r0: half[0], r1: half[0], z, id, k: 3 });
    };
    box([at[0], 0, 0], [24, -top, 24], 0, 0, WOOD.block, ID.block);
    const s = P.at(t), h = s.hit, fresh = s.since == null || ['lift', 'top', 'strike'].includes(s.phase) || (s.phase === 'rest' && s.until != null), since = fresh ? null : t - h.t;
    if (since == null || since < 0.02 || h.kind === 'stick') return box([at[0], top, 0], [9, P.through, 9], 0, 0, WOOD.bark, ID.log);
    const u = Math.min(1, since / 0.45), fall = u * u, away = P.hand === 'left' ? 1 : -1;
    if (h.kind === 'glance') return box([at[0], top + fall * (-top - 9), away * (9 + 34 * u)], [9, P.through, 9], -away * u * Math.PI / 2, u * 1.2, WOOD.bark, ID.log);
    // the halves fall away to either side and come to lie along the block's foot
    for (const side of [-1, 1]) box([at[0] + side * 10 * u, top + fall * (-top - 4.5), side * (5 + 33 * u)], [9, P.through, 4.5], -side * u * Math.PI / 2, u * Math.PI / 2, WOOD.cut, ID.log);
  }

  // one figure at time t, at x, seen from yaw, with its wood behind it in profile and in front otherwise
  function figureAt(Ly, t, x, yaw, i, look) {
    const s = P.at(t), behind = Math.abs(yaw) >= 60;
    if (behind) wood(Ly, t, x, yaw);
    const out = TN.figure(Ly, { at: [x, 0], look, face: { browDown: 0.3, lookDown: 0.4 }, hair: 'short', idBase: 20 + i * 24, ...Swing.figure(s, { yaw }) });
    if (!behind) wood(Ly, t, x, yaw);
    return { s, out };
  }
  function label(ctx, text, x, y, size = 16, col = 'rgba(255,255,255,0.88)', align = 'left') {
    const fx = ctx.canvas.width / W;
    ctx.save(); ctx.scale(fx, fx); ctx.font = `${size}px sans-serif`; ctx.fillStyle = col; ctx.textAlign = align; ctx.fillText(text, x, y); ctx.restore();
  }

  function draw(ctx, t) {
    // what this board shows: figures as [time, x, yaw, look, note], the camera and its caption
    let figs, caption;
    if (t < 100) {
      figs = [[t, 0, 90, LOOK]];
      cam = { c: [-20, -108], h: 280 };
      caption = `splitting wood on the beat   t ${t.toFixed(2)} s`;
    } else if (t < 200) {
      const yaw = VIEWS[Math.floor(t - 100) % VIEWS.length], gap = yaw > 60 ? 172 : yaw > 20 ? 158 : 112, n = STRIP.length;
      figs = STRIP.map(([note, tt], j) => [tt, (j - (n - 1) / 2) * gap - (yaw > 20 ? 40 : 0), yaw, LOOK, note]);
      const h = (n * gap + 40) * H / W;
      cam = { c: [0, -0.24 * h], h };
      caption = `one blow from yaw ${yaw}: a filmstrip of its keys`;
    } else {
      const u = Math.min(1, t - 200), tt = K.lift + (K.hit - K.lift) * u / 0.75;
      figs = VIEWS.map((yaw, j) => [tt, (j - 1) * 215 - 45 + j * 22, yaw, { ...LOOK, gloves: null }, `yaw ${yaw}`]);
      cam = { c: [0, -112], h: 270 * 1.45 };
      caption = `one blow from 90, 40 and 0   u ${u.toFixed(2)}   ${P.at(tt).phase}`;
    }
    for (const c of [alb, dat, loose]) { c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = c === loose ? 'rgb(128,0,0)' : '#000'; c.fillRect(0, 0, W, H); }
    world(alb); world(dat); world(loose);
    const Ly = { alb, dat, loose, prims: [] };
    room(Ly);
    // each figure's solids, so a filmstrip can light one figure at a time within Paint.flat's limit on solids
    const ranges = [], drawn = figs.map(([tt, x, yaw, look], i) => { const a = Ly.prims.length, d = figureAt(Ly, tt, x, yaw, i, look); ranges.push([a, Ly.prims.length]); return d; });
    for (const c of [alb, dat, loose]) c.setTransform(1, 0, 0, 1, 0, 0);
    if (painted) {
      const lit = prims => ({
        prims, cam: cam.c, k: k(), exposure: 1.5, shadowLen: 45,
        lamp: { pos: [cam.c[0] + cam.h * 0.7, cam.c[1] - cam.h * 0.6, 200], color: [1.9, 1.32, 0.8], range: cam.h * 1.3 }, warmEdge: 0.8, shadowFade: 18, loseEdges: 0.45, coolShadow: 0.7,
        moon: { dir: [-0.4, -0.5, -0.4], color: [0.05, 0.07, 0.13] },
        ambient: { up: [0.05, 0.065, 0.08], down: [0.03, 0.028, 0.025] }, fill: { dir: [0.35, -0.35, 1], color: [0.08, 0.07, 0.07] },
      });
      const room0 = Ly.prims.slice(0, ranges[0][0]), fx = ctx.canvas.width / W;
      const xs = figs.map(f => toScreen([f[1], 0])[0]), cuts = xs.map((x, i) => (i ? (xs[i - 1] + x) / 2 : 0)).concat([W]);
      drawn.forEach((d, i) => {
        const e = d.out.eye || d.out.ear;
        paint.render(albC, datC, { ...Paint.LOOKS.oil, layered: true, focus: toScreen(e), focusR: drawn.length > 1 ? 0.5 : 0.8, seed: 7, lit: lit(room0.concat(Ly.prims.slice(...ranges[i]))), loose: looseC, raw: self.LOOK === 'raw' });
        ctx.drawImage(glc, cuts[i], 0, cuts[i + 1] - cuts[i], H, cuts[i] * fx, 0, (cuts[i + 1] - cuts[i]) * fx, ctx.canvas.height);
      });
    } else ctx.drawImage(albC, 0, 0, ctx.canvas.width, ctx.canvas.height);
    // the labels
    label(ctx, caption, 30, 40, 20);
    label(ctx, `check: ${fmt(check)}`, 30, 66, 13, 'rgba(255,255,255,0.7)');
    if (drawn.length === 1) {
      const s = drawn[0].s;
      label(ctx, `${s.phase} ${s.u.toFixed(2)}   blow ${s.index + 1}, a ${s.hit.kind}   impact ${s.impact.toFixed(2)}`, 30, 92, 15);
    } else drawn.forEach((d, i) => {
      const x = toScreen([figs[i][1], 0])[0];
      label(ctx, figs[i][4], x, H - 60, 15, 'rgba(255,255,255,0.88)', 'center');
      label(ctx, d.s.phase, x, H - 38, 13, 'rgba(255,255,255,0.6)', 'center');
    });
  }
  return { draw, cues: () => [] };
} };
