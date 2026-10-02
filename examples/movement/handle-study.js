// Handle study: every pick-up, put-down, carry, push and pull from film-studio's js/handle.js, drawn with Body3D in
// profile, three-quarter and front, the props drawn at the place and angle Handle gives and the hands on their grips.
// t picks the scene and the moment: scene n runs t = n .. n + 1 in three views; t = 100 + n zooms in on it; t = 200 + n
// lays its telling moments over each other in profile, with red ticks where the feet are planted and the grips are.
const HandleStudy = { create(env) {
  const ch = Charcoal.create(env, { ink: [30, 30, 36], paper: [238, 233, 222], tooth: 0.25 });
  const P = People.create(ch), B3 = Body3D.create(ch, P), H = Handle;
  const HE = { body: 'man', hat: 'cap', suit: 0.4 }, SHE = { body: 'woman', hair: 'long', hairT: 0.7, dress: 0.22 };
  const GROUND = 440, ELEV = B3.elev;
  const TAU = Math.PI * 2, lerp = (a, b, u) => a + (b - a) * u;

  // ---------- the scenes ----------
  const plan = (f, o) => { const p = f(o); return { at: u => p.at(p.start + (p.end - p.start) * u), plan: p, keys: () => p.keys().map(k => (k.t - p.start) / (p.end - p.start)) }; };
  // walked in place: the feet are the walk's business, not checked here
  const walkCarry = (kind, o) => ({ at: u => Object.assign(H.carry(P.walk((u * 2) % 1), kind, o), { planted: [false, false], travel: 0 }), keys: () => [0, 0.25, 0.5] });
  const gait = (f, o) => ({ at: u => f(u * 2, o), keys: () => [0, 0.25, 0.5, 0.75], gait: true });
  const SCENES = [
    { name: 'pick up a box: hinge, soft knees', look: HE, m: plan(H.pick, { prop: 'box', from: 'floor' }) },
    { name: 'pick up a heavy crate: squat, back straight', look: HE, m: plan(H.pick, { prop: 'crate', from: 'floor' }) },
    { name: 'pick up a bucket, carry it at the side', look: HE, m: plan(H.pick, { prop: 'bucket', from: 'floor' }) },
    { name: 'pick up a basket onto the head', look: SHE, m: plan(H.pick, { prop: 'basket', from: 'floor', body: 'woman' }) },
    { name: 'pick up a sack onto the shoulder', look: HE, m: plan(H.pick, { prop: 'sack', from: 'floor' }) },
    { name: 'pick up a baby from a bed', look: SHE, m: plan(H.pick, { prop: 'baby', from: 'table', body: 'woman', top: -58 }), table: { top: -58 } },
    { name: 'put a box on a table', look: HE, m: plan(H.put, { prop: 'box', onto: 'table' }), table: { top: -74 } },
    { name: 'put a box up on a high shelf', look: HE, m: plan(H.put, { prop: 'shoebox', onto: 'shelf' }), shelf: { top: -180 } },
    { name: 'put a heavy crate down', look: HE, m: plan(H.put, { prop: 'crate', onto: 'floor' }) },
    { name: 'carry a box walking', look: HE, m: walkCarry('front', { prop: 'box' }) },
    { name: 'carry a bucket walking', look: HE, m: walkCarry('side', { prop: 'bucket' }) },
    { name: 'carry a water pot on the head', look: SHE, m: walkCarry('head', { prop: 'pot', body: 'woman' }) },
    { name: 'carry a sack on the shoulder', look: HE, m: walkCarry('shoulder', { prop: 'sack' }) },
    { name: 'carry a baby', look: SHE, m: walkCarry('cradle', { prop: 'baby', body: 'woman' }) },
    { name: 'push a cart', look: HE, m: gait(H.push, { kind: 'cart' }) },
    { name: 'push a heavy door', look: HE, m: gait(H.push, { kind: 'door', heavy: 0.8 }) },
    { name: 'pull a rope', look: HE, m: gait(H.pull, { kind: 'rope' }) },
    { name: 'pull a handcart', look: HE, m: gait(H.pull, { kind: 'cart' }) },
  ];
  const checks = {};
  const checkOf = i => {
    if (checks[i]) return checks[i];
    const S = SCENES[i], m = S.m;
    return (checks[i] = m.plan ? H.check(m.plan) : H.check(Array.from({ length: 81 }, (_, k) => m.at(k / 80))));
  };

  // ---------- drawing in the round ----------
  const proj = (p, yaw) => H.project(p, yaw, ELEV);
  const pt = (p, yaw, s) => { const q = proj(p, yaw); return [q[0] * s, q[1] * s]; };
  // Charcoal's strokes run a spline through their points, so a straight-sided shape gets points all along its edges
  const dense = (pts, step = 1.5) => pts.flatMap((p, i) => { const q = pts[(i + 1) % pts.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / step)); return Array.from({ length: n }, (_, k) => [lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)]); });
  function solid(g, pts, v, seed, w = 1.1, round = false) {
    if (pts.length < 3) return;
    ch.tone(g, ch.path(pts, { closed: true, seed, jitter: 0.3, sharp: !round }), v);
    ch.stroke(g, round ? pts : dense(pts), w, { closed: true, a: 0.85, halo: 0, seed, jitter: round ? 0.3 : 0.15, step: 2 });
  }
  function hull(points) {
    const Q = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], hi = [];
    for (const q of Q) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (let i = Q.length - 1; i >= 0; i--) { const q = Q[i]; while (hi.length > 1 && cr(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
    return lo.slice(0, -1).concat(hi.slice(0, -1));
  }
  // a box from its local corners, the faces toward us drawn back to front: tops in tones[0], ends in [1], sides in [2]
  function box(g, corner, yaw, s, tones, seed) {
    const C = [];
    for (const ix of [0, 1]) for (const iy of [0, 1]) for (const iz of [0, 1]) C.push(corner(ix, iy, iz));
    const avg = ids => [0, 1, 2].map(k => ids.reduce((a, i) => a + C[i][k], 0) / ids.length), ctr = avg([0, 1, 2, 3, 4, 5, 6, 7]);
    const faces = [[[0, 1, 3, 2], 1], [[4, 5, 7, 6], 1], [[0, 1, 5, 4], 0], [[2, 3, 7, 6], 0], [[0, 2, 6, 4], 2], [[1, 3, 7, 5], 2]];
    faces.map(([ids, tn]) => {
      const a = C[ids[0]], b = C[ids[1]], d = C[ids[3]], e1 = [0, 1, 2].map(k => b[k] - a[k]), e2 = [0, 1, 2].map(k => d[k] - a[k]);
      let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const fc = avg(ids);
      if (n[0] * (fc[0] - ctr[0]) + n[1] * (fc[1] - ctr[1]) + n[2] * (fc[2] - ctr[2]) < 0) n = n.map(v => -v);
      return { ids, tn, d: proj(n, yaw)[2], z: proj(fc, yaw)[2] };
    }).filter(e => e.d > 1e-6).sort((p, q) => p.z - q.z)
      .forEach((e, k) => solid(g, e.ids.map(i => pt(C[i], yaw, s)), tones[e.tn], seed + k));
  }
  // a turned shape from rings [radius, y] in the prop's frame, or rings round any axis given ring(i, a) points
  function lathe(g, ring, n, yaw, s, v, seed, rim) {
    const R = [];
    for (let i = 0; i < n; i++) { const pts = []; for (let k = 0; k < 18; k++) pts.push(pt(ring(i, k / 18 * TAU), yaw, s)); R.push(pts); }
    for (let i = 0; i + 1 < n; i++) {
      const h = hull(R[i].concat(R[i + 1]));
      ch.tone(g, ch.path(h, { closed: true, seed: seed + i, jitter: 0.2 }), v);
    }
    // the silhouette: each ring's leftmost and rightmost points, joined up both sides
    const side = (pick) => R.map(r => r.reduce((a, b) => (pick(b, a) ? b : a)));
    const L = side((b, a) => b[0] < a[0]), Rt = side((b, a) => b[0] > a[0]);
    ch.stroke(g, L, 1.1, { a: 0.85, halo: 0, seed, taper: 0.1, step: 2 });
    ch.stroke(g, Rt, 1.1, { a: 0.85, halo: 0, seed: seed + 3, taper: 0.1, step: 2 });
    ch.stroke(g, R[0], 0.9, { a: 0.6, halo: 0, seed: seed + 5, closed: true, step: 2 });
    if (rim) { const top = R[n - 1]; ch.tone(g, ch.path(top, { closed: true, seed: seed + 7, jitter: 0.2 }), rim); ch.stroke(g, top, 1, { a: 0.85, halo: 0, seed: seed + 8, closed: true, step: 2 }); }
    return R;
  }
  function drawProp(g, pr, yaw, s, seed, hands) {
    const W = q => H.world(pr, q), k = pr.kind;
    if (k === 'box') box(g, (ix, iy, iz) => W([(ix - 0.5) * pr.d, -iy * pr.h, (iz - 0.5) * pr.w]), yaw, s, [0.12, 0.22, 0.32], seed);
    else if (k === 'bag') {
      box(g, (ix, iy, iz) => W([(ix - 0.5) * pr.d, -iy * pr.h, (iz - 0.5) * pr.w]), yaw, s, [0.35, 0.45, 0.55], seed);
      const st = []; for (let i = 0; i <= 10; i++) { const a = Math.PI * i / 10; st.push(pt(W([-Math.cos(a) * pr.d * 0.3, -pr.h - Math.sin(a) * pr.strap, 0]), yaw, s)); }
      ch.stroke(g, st, 1.6, { a: 0.85, halo: 0, seed: seed + 9, taper: 0.1 });
    } else if (k === 'bucket') {
      const rs = [[pr.r * 0.82, 0], [pr.r, -pr.h]];
      lathe(g, (i, a) => W([Math.cos(a) * rs[i][0], rs[i][1], Math.sin(a) * rs[i][0]]), 2, yaw, s, 0.3, seed, 0.5);
      const bl = []; for (let i = 0; i <= 12; i++) { const a = Math.PI * i / 12; bl.push(pt(W([0, -pr.h - Math.sin(a) * pr.bail, -Math.cos(a) * pr.r]), yaw, s)); }
      ch.stroke(g, bl, 1.1, { a: 0.9, halo: 0, seed: seed + 9, taper: 0.1 });
    } else if (k === 'basket') {
      const rs = [[pr.r * 0.68, 0], [pr.r * 0.9, -pr.h * 0.6], [pr.r, -pr.h]];
      lathe(g, (i, a) => W([Math.cos(a) * rs[i][0], rs[i][1], Math.sin(a) * rs[i][0]]), 3, yaw, s, 0.18, seed, 0.12);
      // fruit heaped in it
      for (let i = 0; i < 5; i++) { const a = i * 1.3, c = pt(W([Math.cos(a) * pr.r * 0.45, -pr.h - 4, Math.sin(a) * pr.r * 0.45]), yaw, s); solid(g, circ(c, 4.2 * s), 0.4, seed + 20 + i, 0.8, true); }
    } else if (k === 'pot') {
      const rs = [[0.5, 0], [0.92, -0.18], [1, -0.4], [0.8, -0.66], [0.38, -0.84], [0.46, -1]];
      lathe(g, (i, a) => W([Math.cos(a) * rs[i][0] * pr.r, rs[i][1] * pr.h, Math.sin(a) * rs[i][0] * pr.r]), rs.length, yaw, s, 0.42, seed, 0.75);
    } else if (k === 'cup') {
      lathe(g, (i, a) => W([Math.cos(a) * pr.r * (i ? 1.15 : 1), -i * pr.h, Math.sin(a) * pr.r * (i ? 1.15 : 1)]), 2, yaw, s, 0.2, seed, 0.5);
    } else if (k === 'sack') {
      const n = 9;
      lathe(g, (i, a) => { const x = (i / (n - 1) - 0.5) * pr.l, r = pr.r * Math.pow(Math.max(0.05, 1 - Math.pow(Math.abs(x) / (pr.l / 2), 4)), 0.35); return W([x, Math.cos(a) * r, Math.sin(a) * r]); }, n, yaw, s, 0.3, seed);
      ch.stroke(g, [pt(W([pr.l * 0.42, -pr.r * 0.5, 0]), yaw, s), pt(W([pr.l * 0.42, pr.r * 0.5, 0]), yaw, s)], 1.3, { a: 0.8, halo: 0, seed: seed + 9 });
    } else if (k === 'baby') {
      const n = 7;
      lathe(g, (i, a) => { const z = lerp(-pr.l / 2 + pr.r * 1.8, pr.l / 2, i / (n - 1)), r = pr.r * (1 - 0.35 * Math.pow(i / (n - 1), 2)); return W([Math.cos(a) * r, Math.sin(a) * r, z]); }, n, yaw, s, 0.1, seed);
      const c = pt(W([0.5, -0.5, -pr.l / 2 + pr.r]), yaw, s);
      solid(g, circ(c, pr.r * 0.95 * s), 0.18, seed + 30, 1, true);
    } else if (k === 'cart') {
      const hx = pr.at[0], hy = pr.at[1], w = pr.w, x0 = hx + 14, bot = -pr.wheel - 6;
      [[x0 + pr.d * 0.25, -1], [x0 + pr.d * 0.8, -1], [x0 + pr.d * 0.25, 1], [x0 + pr.d * 0.8, 1]].sort((a, b) => proj([0, 0, a[1]], yaw)[2] - proj([0, 0, b[1]], yaw)[2]).slice(0, 2)
        .forEach(([x, sg], i) => wheel(g, [x, -pr.wheel, sg * (w / 2 - 3)], pr.wheel, yaw, s, seed + i));
      box(g, (ix, iy, iz) => [x0 + ix * pr.d, bot - iy * pr.h, (iz - 0.5) * w], yaw, s, [0.15, 0.3, 0.4], seed + 3);
      [[x0 + pr.d * 0.25, 1], [x0 + pr.d * 0.8, 1], [x0 + pr.d * 0.25, -1], [x0 + pr.d * 0.8, -1]].sort((a, b) => proj([0, 0, b[1]], yaw)[2] - proj([0, 0, a[1]], yaw)[2]).slice(0, 2)
        .forEach(([x, sg], i) => wheel(g, [x, -pr.wheel, sg * (w / 2 - 3)], pr.wheel, yaw, s, seed + 6 + i));
      for (const sg of [-1, 1]) ch.stroke(g, [pt([hx, hy, sg * w / 2], yaw, s), pt([x0, bot - pr.h, sg * w / 2], yaw, s)], 1.6, { a: 0.85, halo: 0, seed: seed + 10 + sg });
      ch.stroke(g, [pt([hx, hy, -w / 2], yaw, s), pt([hx, hy, w / 2], yaw, s)], 2.2, { a: 0.9, halo: 0, seed: seed + 13 });
    } else if (k === 'handcart') {
      const g0 = pr.shafts[0], w = pr.w, ax = g0[0] - pr.back - 25, ay = -pr.wheel, bedF = g0[0] - pr.back;
      for (const sg of [-1, 1]) ch.stroke(g, [pt([g0[0] + 6, g0[1] - 1, sg * w / 2], yaw, s), pt([bedF, ay - 8, sg * w / 2], yaw, s)], 1.8, { a: 0.9, halo: 0, seed: seed + sg });
      box(g, (ix, iy, iz) => [bedF - 50 + ix * 50, ay - 4 - iy * 16, (iz - 0.5) * w], yaw, s, [0.15, 0.3, 0.4], seed + 3);
      wheel(g, [ax, ay, w / 2 + 2], pr.wheel, yaw, s, seed + 5);
    } else if (k === 'door') {
      const [hx, , hz] = pr.hinge, W2 = pr.width, Hh = pr.height, th = pr.angle, fx = hx + W2 * Math.sin(th), fz = hz + W2 * Math.cos(th);
      // the frame it swung out of, and the door
      const fr = dense([pt([hx, 0, hz + W2], yaw, s), pt([hx, -Hh, hz + W2], yaw, s), pt([hx, -Hh, hz], yaw, s)]).slice(0, -Math.ceil(Math.hypot(...[0, 1].map(k => pt([hx, -Hh, hz], yaw, s)[k] - pt([hx, 0, hz + W2], yaw, s)[k])) / 1.5));
      ch.stroke(g, fr, 1.4, { a: 0.6, halo: 0, seed: seed + 1, taper: 0 });
      solid(g, [pt([hx, 0, hz], yaw, s), pt([fx, 0, fz], yaw, s), pt([fx, -Hh, fz], yaw, s), pt([hx, -Hh, hz], yaw, s)], 0.3, seed + 2);
    } else if (k === 'rope') {
      const h = hands.map(x => x.grip), line = [pr.ahead, h[0], h[1], ...pr.points].map(p => pt(p, yaw, s));
      ch.stroke(g, line, 1.8, { a: 0.9, halo: 0, seed: seed + 1, taper: 0.05, step: 2 });
    }
  }
  const circ = (c, r, n = 16) => Array.from({ length: n }, (_, i) => [c[0] + Math.cos(i / n * TAU) * r, c[1] + Math.sin(i / n * TAU) * r]);
  function wheel(g, c, r, yaw, s, seed) {
    const pts = []; for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; pts.push(pt([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2]], yaw, s)); }
    solid(g, pts, 0.55, seed, 1.1, true);
    ch.stroke(g, [pt([c[0] - r * 0.9, c[1], c[2]], yaw, s), pt([c[0] + r * 0.9, c[1], c[2]], yaw, s)], 0.8, { a: 0.6, halo: 0, seed: seed + 2 });
  }
  // a table or shelf, end-on in profile, in front of the figure
  function furniture(g, S, yaw, s, plan, seed) {
    if (S.table) {
      const t = S.table.top, e = (plan && plan.edge) || 27;
      box(g, (ix, iy, iz) => [e + ix * 60, t + 4 - iy * 4, (iz - 0.5) * 76], yaw, s, [0.1, 0.3, 0.35], seed);
      for (const [x, z] of [[e + 3, -35], [e + 57, -35], [e + 3, 35], [e + 57, 35]]) ch.stroke(g, [pt([x, t + 4, z], yaw, s), pt([x, 0, z], yaw, s)], 2, { a: 0.8, halo: 0, seed: seed + x + z, taper: 0 });
    }
    if (S.shelf) {
      const t = S.shelf.top, e = (plan && plan.edge) || 37;
      ch.stroke(g, [pt([e + 40, 0, -48], yaw, s), pt([e + 40, t - 30, -48], yaw, s)], 2, { a: 0.7, halo: 0, seed: seed + 9, taper: 0 });
      box(g, (ix, iy, iz) => [e + ix * 40, t + 3 - iy * 3, (iz - 0.5) * 96], yaw, s, [0.1, 0.35, 0.4], seed);
    }
  }
  // a figure with its prop: a side lean rolls it about its feet, as Dance.place does
  function figure(g, look, F, x, y, s, yaw, seed, o = {}) {
    const tr = proj([F.travel || 0, 0, 0], yaw), roll = -(F.pose.side || 0) * Math.sin(yaw);
    g.save(); g.translate(x + tr[0] * s, y + tr[1] * s); if (roll) g.rotate(roll);
    const bo = { seed, fade: o.fade };
    const prop = () => { if (!F.prop) return; g.save(); if (o.fade) g.globalAlpha = 1 - o.fade; drawProp(g, F.prop, yaw, s, seed * 7 + 400, F.hands); g.restore(); };
    if (F.layer === 'back') { prop(); B3.draw(g, look, F.pose, 0, 0, s, yaw, bo); }
    else if (F.layer === 'front') { B3.draw(g, look, F.pose, 0, 0, s, yaw, bo); prop(); }
    else { B3.draw(g, look, F.pose, 0, 0, s, yaw, Object.assign({ pass: 'body' }, bo)); prop(); B3.draw(g, look, F.pose, 0, 0, s, yaw, Object.assign({ pass: 'front' }, bo)); }
    g.restore();
  }
  // red ticks where each planted heel and toe touch (from the first moment), and crosses at the grips
  function marks(g, F0, F, x, y, s, yaw) {
    const cg = ch.colour();
    cg.save(); cg.translate(x, y); cg.strokeStyle = 'rgba(200,40,30,0.9)'; cg.lineWidth = 1;
    const J = H.joints(F0), tr = F0.travel || 0;
    J.feet.forEach((f, i) => { if (!F0.planted[i]) return; for (const p of [f.heel, f.toe]) { const q = pt([p[0] + tr, H.FLOOR, (i ? 1 : -1) * 8], yaw, s); cg.beginPath(); cg.moveTo(q[0], q[1] - 2); cg.lineTo(q[0], q[1] + 7); cg.stroke(); } });
    const t2 = proj([F.travel || 0, 0, 0], yaw);
    F.hands.forEach(h => { if (!h.grip) return; const q = pt(h.grip, yaw, s); const X = q[0] + t2[0] * s, Y = q[1] + t2[1] * s; cg.beginPath(); cg.moveTo(X - 3, Y - 3); cg.lineTo(X + 3, Y + 3); cg.moveTo(X - 3, Y + 3); cg.lineTo(X + 3, Y - 3); cg.stroke(); });
    cg.restore();
  }
  function label(g, s1, s2) {
    ch.text(g, s1, 24, 34, 18, { a: 0.85 });
    if (s2) ch.text(g, s2, 24, 56, 12, { a: 0.7, family: 'Helvetica, Arial, sans-serif' });
  }
  const fmt = c => `hand miss ${c.hand}  slide ${c.slide}  sink ${c.sink}  hover ${c.hover}  knee ${c.knee}  body ${c.body}  prop ${c.prop}`;

  return { draw(ctx, t) {
    const g = ch.begin(t);
    g.setTransform(ch.S, 0, 0, ch.S, 0, 0);
    const mode = t >= 200 ? 'onion' : t >= 100 ? 'zoom' : 'views', base = mode === 'onion' ? 200 : mode === 'zoom' ? 100 : 0;
    const n = Math.min(SCENES.length - 1, Math.floor(t - base + 1e-9)), u = Math.min(0.999, t - base - n), S = SCENES[n], m = S.m;
    const F = m.at(u), F0 = m.at(0), pl = m.plan;
    label(g, `${n}. ${S.name}`, `${F.phase} ${F.u.toFixed(2)}   hands ${F.hands.map(h => h.shape).join(' / ')}   layer ${F.layer}   ${fmt(checkOf(n))}`);
    const ground = (x0, x1, y) => ch.stroke(g, [[x0, y + 1], [x1, y]], 1, { a: 0.5, halo: 0, taper: 0.3, seed: 13 + x0 });
    if (mode === 'views') {
      const s = 1.15, xs = m.gait ? [110, 420, 760] : [180, 490, 790], yaws = [0, Math.PI / 2 - 0.55, Math.PI / 2];
      ground(30, 940, GROUND);
      yaws.forEach((yaw, i) => {
        g.save(); g.translate(xs[i], GROUND); furniture(g, S, yaw, s, pl, 50 + i); g.restore();
        figure(g, S.look, F, xs[i], GROUND, s, yaw, i + 1);
      });
      marks(g, F0, F, xs[0], GROUND, s, 0);
    } else if (mode === 'zoom') {
      const s = 2.3, yaws = [0, Math.PI / 2 - 0.55];
      [[250, 0], [700, 1]].forEach(([x, i]) => {
        const yaw = yaws[i], X = m.gait ? x - 120 : x;
        ground(X - 220, X + 220, 500);
        g.save(); g.translate(X, 500); furniture(g, S, yaw, s, pl, 60 + i); g.restore();
        figure(g, S.look, F, X, 500, s, yaw, i + 1);
        if (!i) marks(g, F0, F, X, 500, s, 0);
      });
    } else {
      // the telling moments laid over each other, faint, then this moment
      const s = 1.7, x = 330;
      ground(40, 920, 470);
      g.save(); g.translate(x, 470); furniture(g, S, 0, s, pl, 70); g.restore();
      m.keys().forEach((k, i) => figure(g, S.look, m.at(k), x, 470, s, 0, 9 + i, { fade: 0.72 }));
      figure(g, S.look, F, x, 470, s, 0, 1);
      marks(g, F0, F, x, 470, s, 0);
    }
    ch.finish(ctx);
  } };
} };
