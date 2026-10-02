// Seat study: sitting down and standing up on chairs, benches, stools and the floor, through js/seat.js.
// t in [k, k + 1)        scenario k in profile, three-quarter and front at u = t - k
// t in [100 + k, ...)    scenario k as an onion skin in profile, the hip's path in red, planted feet ticked
// t in [200 + k, ...)    scenario k close up at u = t - 200 - k, profile and three-quarter
const SeatStudy = { create(env) {
  const ch = Charcoal.create(env, { ink: [30, 30, 36], paper: [238, 233, 222], tooth: 0.25 });
  const P = People.create(ch), B3 = Body3D.create(ch, P);
  const LOOKS = {
    man: { body: 'man', hat: 'bowler', glasses: true, suit: 0.55, shorts: true },
    suited: { body: 'man', hat: 'bowler', glasses: true, suit: 0.55 },
    old: { body: 'old', suit: 0.35, hat: 'cap', age: 1, shorts: true },
    woman: { body: 'woman', hair: 'long', hairT: 0.7, dress: 0.22 },
    child: { body: 'child', shorts: true },
  };
  const bodyOf = look => { const B = P.BODY[look.body]; return { thigh: B.thigh, shin: B.shin, torso: B.torso, up: B.up, fore: B.fore, head: B.head, hipDrop: B.thighW[0] + 1, ankle: 5 }; };
  // seats in the figure's frame: front edge at x 0, top at y top, depth back from the edge, width across (z)
  const CHAIR = { top: -45, edge: 0, floor: 0, depth: 47, width: 44, back: -95 };
  const ARMCHAIR = { top: -44, edge: 0, floor: 0, depth: 48, width: 58, back: -98, arms: -64 };
  const BENCH = { top: -43, edge: 0, floor: 0, depth: 34, width: 130 };
  const STOOL = { top: -27, edge: 0, floor: 0, depth: 26, width: 28 };
  const BAR = { top: -82, edge: 0, floor: 0, depth: 34, width: 34, rung: -26 };
  const RUNG = { top: -70, edge: 0, floor: 0, depth: 34, width: 34, rung: -24 };
  const GROWN = { top: -47, edge: 0, floor: 0, depth: 44, width: 44, back: -95 };
  const SC = [
    { name: 'sit down: chair', look: 'man', seat: CHAIR, move: 'sitDown', o: {} },
    { name: 'stand up: chair', look: 'man', seat: CHAIR, move: 'standUp', o: {} },
    { name: 'sit down: old, armchair', look: 'old', seat: ARMCHAIR, move: 'sitDown', o: { age: 1 } },
    { name: 'stand up: old, armchair', look: 'old', seat: ARMCHAIR, move: 'standUp', o: { age: 1 } },
    { name: 'stand up: tired, bench, rocks once', look: 'woman', seat: BENCH, move: 'standUp', o: { tired: 1, rock: 1 } },
    { name: 'sit down: bench, feet forward', look: 'woman', seat: BENCH, move: 'sitDown', o: { reach: 12 } },
    { name: 'floor down', look: 'man', seat: 0, move: 'floorDown', o: {} },
    { name: 'floor up', look: 'man', seat: 0, move: 'floorUp', o: {} },
    { name: 'floor down: old', look: 'old', seat: 0, move: 'floorDown', o: { age: 1 } },
    { name: 'floor up: old', look: 'old', seat: 0, move: 'floorUp', o: { age: 1 } },
    { name: 'sit down: child, stool', look: 'child', seat: STOOL, move: 'sitDown', o: {} },
    { name: 'stand up: child, stool', look: 'child', seat: STOOL, move: 'standUp', o: {} },
    { name: 'sit down: bar stool, feet hang', look: 'man', seat: BAR, move: 'sitDown', o: {} },
    { name: 'stand up: bar stool', look: 'man', seat: BAR, move: 'standUp', o: {} },
    { name: 'sit down: stool, feet on the rung', look: 'woman', seat: RUNG, move: 'sitDown', o: { feet: [3, -24] } },
    { name: 'stand up: child off a grown-up chair', look: 'child', seat: GROWN, move: 'standUp', o: {} },
    { name: 'sit down: child onto a grown-up chair', look: 'child', seat: GROWN, move: 'sitDown', o: {} },
  ];
  const poseOf = (sc, u) => {
    const body = bodyOf(LOOKS[sc.look]);
    return typeof sc.seat === 'number' ? Seat[sc.move](body, sc.seat, u, sc.o) : Seat[sc.move](body, sc.seat, u, sc.o);
  };
  const checks = SC.map(sc => (Seat.checkMove ? Seat.checkMove(bodyOf(LOOKS[sc.look]), sc.seat, u => poseOf(sc, u), sc.o) : null));

  // Body3D's view: turned by yaw, tipped by elev
  const view = (x, y, s, yaw) => {
    const E = B3.elev, cy = Math.cos(yaw), sy = Math.sin(yaw), ce = Math.cos(E), se = Math.sin(E);
    const pr = p => { const X = p[0] * cy - (p[2] || 0) * sy, Z = p[0] * sy + (p[2] || 0) * cy; return [x + X * s, y + (p[1] * ce + Z * se) * s]; };
    pr.depth = p => (p[0] * sy + (p[2] || 0) * cy) * ce - p[1] * se;
    return pr;
  };
  // a seat's edges as 3D segments
  function seatSegs(st) {
    const e = st.edge, t = st.top, f = st.floor, d = st.depth, w = st.width / 2, b = e - d, segs = [];
    const S = (p, q, k = 1) => segs.push([p, q, k]);
    for (const z of [-w, w]) { S([e, t, z], [b, t, z]); S([e, t + 4, z], [b, t + 4, z], 0.6); S([e - 2, t + 4, z * 0.94], [e - 2, f, z * 0.94]); S([b + 2, t + 4, z * 0.94], [b + 2, f, z * 0.94]); }
    S([e, t, -w], [e, t, w]); S([b, t, -w], [b, t, w]); S([e, t + 4, -w], [e, t + 4, w], 0.6);
    if (st.back != null) for (const z of [-w, w]) { S([b + 1, t, z], [b - 3, st.back, z]); }
    if (st.back != null) { S([b - 3, st.back, -w], [b - 3, st.back, w]); S([b - 2, st.back + 10, -w], [b - 2, st.back + 10, w], 0.7); }
    if (st.arms != null) for (const z of [-w, w]) { S([b, st.arms, z], [e - 2, st.arms, z]); S([e - 4, st.arms, z], [e - 4, t, z]); }
    if (st.rung != null) { for (const z of [-w, w]) S([e - 2, st.rung, z * 0.94], [b + 2, st.rung, z * 0.94], 0.8); S([e - 2, st.rung, -w * 0.94], [e - 2, st.rung, w * 0.94], 0.8); }
    return segs;
  }
  function floorLine(pr, s) { ch.stroke(g0(), [pr([-150, 0, 0]), pr([150, 0, 0])], 1, { a: 0.4, halo: 0, taper: 0.3, seed: 3 }); }
  let G = null;
  const g0 = () => G;
  function drawSeat(pr, st, near, seed) {
    if (typeof st === 'number') return;
    const hip = pr.depth([-30, -50, 0]);
    seatSegs(st).forEach(([p, q, k], i) => {
      const dd = (pr.depth(p) + pr.depth(q)) / 2 - hip;
      if ((dd > 14) === near) ch.stroke(G, [pr(p), pr(q)], 1.3 * k, { a: 0.75, halo: 0, taper: 0.1, seed: seed + i });
    });
  }
  // a figure with its seat at (x, y), scale s, yaw
  function scene(sc, u, x, y, s, yaw, o = {}) {
    const pr = view(x, y, s, yaw), look = LOOKS[sc.look], p = poseOf(sc, u);
    ch.stroke(G, [pr([-120, 0, 0]), pr([120, 0, 0])], 1, { a: 0.35, halo: 0, taper: 0.3, seed: 3 });
    drawSeat(pr, sc.seat, false, 10);
    B3.draw(G, look, p, x, y, s, yaw, { seed: 5, ...o });
    drawSeat(pr, sc.seat, true, 40);
    return { pr, p };
  }
  // the places each foot is planted along the move, for ticks
  function plants(sc) {
    const out = [[], []];
    for (let k = 0; k <= 60; k++) {
      const p = poseOf(sc, k / 60);
      p.planted.forEach((pl, i) => { if (pl && !out[i].some(x => Math.abs(x - p.ankles[i][0]) < 0.6)) out[i].push(p.ankles[i][0]); });
    }
    return out;
  }
  const marks = [];
  function tick(pr, x, z, col, floorY = 0) { marks.push({ kind: 'tick', a: pr([x, floorY + 2, z]), b: pr([x, floorY + 9, z]), col }); }
  function dot(q, col, r = 2.2) { marks.push({ kind: 'dot', q, col, r }); }
  function label(txt, x, y, size = 13, col = 'rgba(30,30,40,0.9)', align = 'left') { marks.push({ kind: 'text', txt, x, y, size, col, align }); }
  function path(pts, col) { marks.push({ kind: 'path', pts, col }); }
  function overlay(ctx) {
    ctx.save();
    ctx.setTransform(ch.S, 0, 0, ch.S, 0, 0);
    for (const m of marks) {
      ctx.strokeStyle = ctx.fillStyle = m.col;
      if (m.kind === 'tick') { ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(...m.a); ctx.lineTo(...m.b); ctx.stroke(); }
      if (m.kind === 'dot') { ctx.beginPath(); ctx.arc(m.q[0], m.q[1], m.r, 0, Math.PI * 2); ctx.fill(); }
      if (m.kind === 'poly') { ctx.lineWidth = m.w || 1; ctx.lineJoin = 'round'; ctx.beginPath(); m.pts.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q))); ctx.stroke(); }
      if (m.kind === 'ring') { ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(m.q[0], m.q[1], m.r, 0, Math.PI * 2); ctx.stroke(); }
      if (m.kind === 'path') { ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.beginPath(); m.pts.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q))); ctx.stroke(); ctx.setLineDash([]); }
      if (m.kind === 'text') { ctx.font = `${m.size}px Helvetica, Arial, sans-serif`; ctx.textAlign = m.align; ctx.fillText(m.txt, m.x, m.y); }
    }
    ctx.restore();
    marks.length = 0;
  }
  const fmt = c => (c ? `sink ${c.sink}  float ${c.float}  slide ${c.slide}  floor ${c.floor}  reach ${c.reach}  ends ${c.ends}  kick ${c.kick}  tip ${c.tip}` : '');
  const RED = 'rgba(200,40,30,0.9)', BLUE = 'rgba(30,80,200,0.85)';
  // feet ticks and ankle dots for one view
  function feetMarks(sc, pr, p, fl) {
    const pl = plants(sc);
    pl.forEach((xs, i) => xs.forEach(x => tick(pr, x, i ? 7 : -7, RED, fl)));
    p.ankles.forEach((a, i) => dot(pr([a[0], a[1], i ? 7 : -7]), p.planted[i] ? RED : BLUE));
  }

  return { draw(ctx, t) {
    G = ch.begin(t, 0);
    G.setTransform(ch.S, 0, 0, ch.S, 0, 0);
    if (t < 100) {
      const k = Math.floor(t), u = t - k > 0.995 ? 1 : t - k, sc = SC[k % SC.length], fl = typeof sc.seat === 'number' ? sc.seat : sc.seat.floor;
      const s = sc.look === 'child' ? 2 : 1.45;
      [[180, 0], [480, Math.PI / 2 - 0.6], [790, Math.PI / 2]].forEach(([x, yaw]) => {
        const { pr, p } = scene(sc, u, x, 470, s, yaw);
        feetMarks(sc, pr, p, fl);
      });
      const p = poseOf(sc, u);
      label(`${sc.name}   u ${u.toFixed(2)}   ${p.phase}   ${p.secs.toFixed(1)} s`, 30, 40, 16);
      label(fmt(checks[k % SC.length]), 30, 60, 12);
      label(`lean ${p.lean.toFixed(2)}  hip ${p.hip.map(v => v.toFixed(1)).join(', ')}  touch ${p.touch.map(v => v || '-').join(' ')}  on ${p.on ? 'seat' : '-'}`, 30, 520, 12);
    } else if (t < 200) {
      const k = Math.floor(t - 100), sc = SC[k % SC.length], fl = typeof sc.seat === 'number' ? sc.seat : sc.seat.floor;
      const look = LOOKS[sc.look], kid = sc.look === 'child';
      // a filmstrip of the move in Body3D across the top
      const us = [0, 0.2, 0.4, 0.55, 0.7, 0.85, 1];
      us.forEach((u, i) => {
        const x = 80 + i * 133, pr = view(x, 240, kid ? 1.3 : 0.92, 0), p = poseOf(sc, u);
        ch.stroke(G, [pr([-60, 0, 0]), pr([60, 0, 0])], 0.8, { a: 0.3, halo: 0, taper: 0.3, seed: 3 + i });
        drawSeat(pr, sc.seat, false, 10 + i);
        B3.draw(G, look, p, x, 240, kid ? 1.3 : 0.92, 0, { seed: 5 });
        drawSeat(pr, sc.seat, true, 40 + i);
        label(`${u.toFixed(2)} ${p.phase}`, x, 262, 11, 'rgba(30,30,40,0.85)', 'center');
      });
      // stick onion skins from People's own joints, profile and front, coloured from blue (start) to red (end)
      [[300, 0], [720, Math.PI / 2]].forEach(([x, yaw]) => {
        const s = kid ? 2.2 : 1.5, pr = view(x, 520, s, yaw);
        ch.stroke(G, [pr([-130, 0, 0]), pr([130, 0, 0])], 1, { a: 0.35, halo: 0, taper: 0.3, seed: 3 });
        drawSeat(pr, sc.seat, false, 10);
        drawSeat(pr, sc.seat, true, 40);
        const n = 10;
        for (let j = 0; j <= n; j++) {
          const p = poseOf(sc, j / n), J = P.solve(look.body, p), c = `hsla(${230 - 230 * j / n}, 70%, 42%, ${j % 5 ? 0.45 : 0.95})`;
          const z = (q, zz) => pr([q[0], q[1], zz]);
          J.legs.forEach((L, i) => marks.push({ kind: 'poly', pts: [z(L.hip, i ? 6 : -6), z(L.knee, i ? 6 : -6), z(L.ankle, i ? 6 : -6)], col: c, w: j % 5 ? 1 : 1.8 }));
          marks.push({ kind: 'poly', pts: [z(J.hip, 0), z(J.sh, 0), z(J.head, 0)], col: c, w: j % 5 ? 1 : 1.8 });
          J.arms.forEach((A, i) => marks.push({ kind: 'poly', pts: [z(A.sh, i ? 11 : -11), z(A.el, i ? 11 : -11), z(A.wr, i ? 11 : -11)], col: c, w: j % 5 ? 0.8 : 1.4 }));
          marks.push({ kind: 'ring', q: z(J.head, 0), r: 9 * s * (kid ? 0.82 : 1), col: c });
          p.arms.forEach((a, i) => { if (p.touch[i] && p.touch[i] !== 'lap') dot(z(a.to, i ? 11 : -11), c, 2.4); });
        }
        if (!yaw) {
          const hp = [];
          for (let j = 0; j <= 80; j++) hp.push(pr(poseOf(sc, j / 80).hip));
          path(hp, 'rgba(200,40,30,0.9)');
        }
        plants(sc).forEach((xs, i) => xs.forEach(xx => tick(pr, xx, i ? 6 : -6, i ? RED : BLUE, fl)));
      });
      label(`${sc.name}: filmstrip, and onion skins blue to red (hip path dashed red, planted feet ticked)`, 30, 30, 15);
      label(fmt(checks[k % SC.length]), 30, 48, 12);
    } else {
      const k = Math.floor(t - 200), u = t - 200 - k > 0.995 ? 1 : t - 200 - k, sc = SC[k % SC.length], fl = typeof sc.seat === 'number' ? sc.seat : sc.seat.floor;
      const s = sc.look === 'child' ? 4.4 : 3, p = poseOf(sc, u);
      [[330, 0], [760, Math.PI / 2 - 0.6]].forEach(([x, yaw]) => {
        const r = scene(sc, u, x, 520, s, yaw);
        feetMarks(sc, r.pr, r.p, fl);
        if (yaw === 0) {
          // the seat of the pants as a ball about the hip joint, and the hands' targets
          const d = bodyOf(LOOKS[sc.look]).hipDrop, c = r.pr(p.hip);
          marks.push({ kind: 'dot', q: c, col: 'rgba(200,40,30,0.12)', r: d * s });
          p.arms.forEach((a, i) => dot(r.pr(a.to), p.touch[i] ? RED : BLUE, 2));
        }
      });
      label(`${sc.name}   u ${u.toFixed(2)}   ${p.phase}`, 30, 40, 16);
    }
    ch.finish(ctx, { dust: 0 });
    overlay(ctx);
  } };
} };
