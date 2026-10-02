// The grasp study picks up, holds, carries and sets down things with js/grasp.js, a man drawn with Body3D in
// profile, three-quarter and front, his arms reaching in the round to the elbows Grasp solves and his hands drawn
// from Grasp's skeleton, so the wrist's bend and the fingers' fit show from every side. Each scene runs a plan or a
// hold from t = n to n + 1, and t = 100 + n draws it larger, in profile and three-quarter, with the wrist's angles.
const GraspStudy = { create(env) {
  const ch = Charcoal.create(env, { ink: [30, 30, 36], paper: [238, 233, 222], tooth: 0.25 });
  const P = People.create(ch), B3 = Body3D.create(ch, P), H = Handle, G = Grasp;
  const HE = { body: 'man', hat: 'cap', suit: 0.4, rolled: true };
  const TAU = Math.PI * 2, GROUND = 450, TABLE = -74;
  const ARM = [H.BODY.man.up, H.BODY.man.fore];

  // ---------- the scenes ----------
  // a standing frame bent forward by lean, its shoulders and trunk as Body3D draws them
  const standAt = lean => { const F = H.stand({ lean }), J = H.joints(F); return { F, J, sh: { l: J.T.shoulders[0], r: J.T.shoulders[1] }, body: { hip: J.T.hip, lean, torso: H.BODY.man.torso, head: J.T.head } }; };
  const on = (thing, x, z, extra = {}) => Object.assign({ thing, at: [x, TABLE - G.THINGS[thing].size[1] / 2, z], rests: 'on', surface: TABLE }, extra);
  const SCENES = [
    { name: 'pick a can off the table, carry it at the chest', lean: 0.32, make: S => G.pick({ shoulder: S.sh.r, side: 'r', arm: ARM, body: S.body, object: on('can', 40, 24), to: 'chest', start: 0, contact: 0.35, lift: 0.45, end: 1 }) },
    { name: 'put a book down on the table', lean: 0.3, make: S => G.put({ shoulder: S.sh.r, side: 'r', arm: ARM, body: S.body, object: { thing: 'book' }, from: 'chest', to: { at: [42, TABLE - 11.5, 22], rests: 'up', surface: TABLE }, start: 0, lower: 0.15, set: 0.6, release: 0.7, end: 1 }) },
    { name: 'stand a fallen domino back up', lean: 0.38, make: S => {
      const P0 = [36.9, TABLE, 24], a = 1.1, c = [-0.9 * Math.cos(a) + 5 * Math.sin(a), -0.9 * Math.sin(a) - 5 * Math.cos(a)];
      return G.plan({ shoulder: S.sh.r, side: 'r', arm: ARM, body: S.body, object: { shape: 'box', size: [1.8, 10, 4.6], at: [P0[0] + c[0], P0[1] + c[1], 24], turn: a, rests: 'on', surface: TABLE, hold: [0, -0.75, 0] },
        to: { at: [36, TABLE - 5, 24], turn: 0, rests: 'up' }, path: 'pivot', pivot: P0, start: 0, contact: 0.32, lift: 0.4, set: 0.7, release: 0.78, end: 1 });
    } },
    { name: 'pick a marble, hold it at the waist', lean: 0.32, make: S => G.pick({ shoulder: S.sh.r, side: 'r', arm: ARM, body: S.body, object: on('marble', 44, 22), to: 'waist', start: 0, contact: 0.35, lift: 0.45, end: 1 }) },
    { name: 'pencil to paper in a tripod grip', lean: 0.35, hold: S => u => { const a = -0.65, tip = [34 + 8 * u, TABLE - 0.3]; return G.hold({ shoulder: S.sh.r, side: 'r', arm: ARM, body: S.body, object: { thing: 'pencil', turn: a, hold: [0, 0.6, 0] }, at: [tip[0] + 8.75 * Math.sin(a), tip[1] - 8.75 * Math.cos(a), 22], grip: 'tripod' }); } },
    { name: 'a box against the belly in both hands', lean: -0.04, hold: S => { const r = G.hold({ shoulders: S.sh, hands: 2, arm: ARM, body: S.body, object: { thing: 'box', size: [22, 16, 26] }, at: 'belly' }); return () => r; } },
    { name: 'feed a string into a hole, the spool held back', lean: 0.1, hold: S => { const T = G.task({ shoulders: S.sh, arm: ARM, body: S.body, work: { side: 'r', at: [46, -150, 4] }, hold: { side: 'l', object: 'spool' } }); return () => T; } },
    { name: 'a crystal held up by its string to look at', lean: 0.05, hold: S => { const r = G.hold({ shoulder: S.sh.r, side: 'r', arm: ARM, body: S.body, object: 'crystal', at: 'look' }); return () => r; } },
    { name: 'a drill by its handle, the other hand on the hip', lean: 0.15, hold: S => { const l = G.rest({ shoulder: S.sh.l, side: 'l', arm: ARM, body: S.body, on: 'hip' }); return u => { const r = G.hold({ shoulder: S.sh.r, side: 'r', arm: ARM, body: S.body, object: { thing: 'handle', size: [3.4, 11, 3.4], turn: -0.25 }, at: [44 + 3 * u, -126, 20], grip: 'power' }); return { hands: { r, l }, object: r.object }; }; } },
    { name: 'a toy truck lifted in both hands onto a ramp', lean: 0.45, make: S => G.plan({ hands: 2, shoulders: S.sh, arm: ARM, body: S.body, object: on('truck', 38, 0), to: { at: [44, TABLE - 22.3, 0], turn: -0.3, rests: 'on' }, start: 0, contact: 0.3, lift: 0.38, set: 0.72, release: 0.8, end: 1 }) },
  ];
  const memo = {};
  const sceneOf = n => {
    if (memo[n]) return memo[n];
    const sc = SCENES[n], S = standAt(sc.lean);
    let at;
    if (sc.make) { const p = sc.make(S); at = u => p.at(p.start + (p.end - p.start) * u); }
    else at = sc.hold(S);
    return (memo[n] = { S, at, check: G.check(Array.from({ length: 41 }, (_, i) => at(i / 40)), { body: S.body }) });
  };
  // a frame's hands, by side
  const handsOf = F => (F.hands && !F.wr3 ? F.hands : { [F.side || 'r']: F });

  // ---------- drawing in the round ----------
  const proj = (p, yaw) => H.project(p, yaw, B3.elev);
  const pt = (p, yaw, s) => { const q = proj(p, yaw); return [q[0] * s, q[1] * s]; };
  function solid(g, pts, v, seed, w = 1.1) {
    if (pts.length < 3) return;
    ch.tone(g, ch.path(pts, { closed: true, seed, jitter: 0.3 }), v);
    ch.stroke(g, pts, w, { closed: true, a: 0.85, halo: 0, seed, jitter: 0.2, step: 2 });
  }
  function hull(points) {
    const Q = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], hi = [];
    for (const q of Q) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (let i = Q.length - 1; i >= 0; i--) { const q = Q[i]; while (hi.length > 1 && cr(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
    return lo.slice(0, -1).concat(hi.slice(0, -1));
  }
  // a thing as the hull of its corners (a box), its rings (a cylinder) or a circle (a ball), in its own frame
  function drawThing(g, o, th, yaw, s, seed) {
    if (!o) return;
    const T = Object.assign({}, typeof th === 'string' ? G.THINGS[th] : th);
    const R = o.rot, size = T.size || [4, 4, 4], h = size.map(v => v / 2), W = q => [o.at[0] + R[0][0] * q[0] + R[1][0] * q[1] + R[2][0] * q[2], o.at[1] + R[0][1] * q[0] + R[1][1] * q[1] + R[2][1] * q[2], o.at[2] + R[0][2] * q[0] + R[1][2] * q[1] + R[2][2] * q[2]];
    if (T.shape === 'string') {
      // the string from the fingers, and the hung thing plumb below
      const top = pt(o.string, yaw, s), c = pt(o.at, yaw, s);
      ch.stroke(g, [top, c], 0.6, { a: 0.8, halo: 0, seed });
      solid(g, [[c[0], c[1] - 4.5 * s], [c[0] + 2.4 * s, c[1]], [c[0], c[1] + 4.5 * s], [c[0] - 2.4 * s, c[1]]], 0.12, seed + 1);
      return;
    }
    if (T.shape === 'ball') { const c = pt(o.at, yaw, s); solid(g, Array.from({ length: 14 }, (_, i) => [c[0] + Math.cos(i / 14 * TAU) * h[0] * s, c[1] + Math.sin(i / 14 * TAU) * h[0] * s]), 0.45, seed); return; }
    const pts = [];
    if (T.shape === 'cyl' || T.shape === 'stick') { for (const e of [-1, 1]) for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; pts.push(pt(W([Math.cos(a) * h[0], e * h[1], Math.sin(a) * h[2]]), yaw, s)); } }
    else for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) pts.push(pt(W([x * h[0], y * h[1], z * h[2]]), yaw, s));
    solid(g, hull(pts), T.shape === 'stick' ? 0.5 : 0.25, seed);
  }
  // Grasp's hand in the round, the palm and each bone of the fingers and thumb drawn as light solids, back to front
  function drawHand(g, h, yaw, s, seed) {
    const J = G.joints(h), P2 = p => pt(p, yaw, s), ring = (c, r) => Array.from({ length: 10 }, (_, i) => [c[0] + Math.cos(i / 10 * TAU) * r, c[1] + Math.sin(i / 10 * TAU) * r]);
    const parts = [{ z: proj(J.palm[3], yaw)[2] - 0.5, f: () => solid(g, hull(J.palm.concat([J.wrist]).map(P2)), 0.06, seed, 0.9) }];
    J.fingers.concat([J.thumb]).forEach((f, i) => {
      for (let j = 0; j < 3; j++) {
        const a = f.pts[j], b = f.pts[j + 1], r = f.r * [1, 0.9, 0.8][j] * s;
        parts.push({ z: (proj(a, yaw)[2] + proj(b, yaw)[2]) / 2, f: () => solid(g, hull(ring(P2(a), r).concat(ring(P2(b), r * 0.88))), 0.06, seed + i * 3 + j, 0.7) });
      }
    });
    parts.sort((a, b) => a.z - b.z).forEach(p => p.f());
  }
  // the man with his arms reaching in the round to Grasp's elbows, Body3D's own hands left off
  function figure(g, sc, F, x, y, s, yaw, seed) {
    const S = sc.S, pose = Object.assign({}, S.F.pose, { arms: S.F.pose.arms.slice() }), hs = handsOf(F), th = SCENES.indexOf(sc.def) >= 0 ? sc.def : null;
    for (const [side, h] of Object.entries(hs)) {
      if (!h || !h.wr3) continue;
      const i = side === 'r' ? 1 : 0, sh = S.sh[side];
      pose.arms[i] = { to: [h.wr3[0], h.wr3[1]], z: h.wr3[2], pole: [h.el3[0] - sh[0], h.el3[1] - sh[1], h.el3[2] - sh[2]] };
    }
    g.save(); g.translate(x, y);
    const o = { seed, noHands: [true, true] };
    if (hs.l && hs.l.wr3) drawHand(g, hs.l, yaw, s, seed + 70);
    B3.draw(g, HE, pose, 0, 0, s, yaw, Object.assign({ pass: 'body' }, o));
    drawThing(g, F.object, sc.thing, yaw, s, seed + 40);
    B3.draw(g, HE, pose, 0, 0, s, yaw, Object.assign({ pass: 'front' }, o));
    if (hs.r && hs.r.wr3) drawHand(g, hs.r, yaw, s, seed + 80);
    g.restore();
  }
  function table(g, x, y, s, yaw, seed) {
    const C = [];
    for (const ix of [0, 1]) for (const iy of [0, 1]) for (const iz of [0, 1]) C.push(pt([28 + ix * 60, TABLE + iy * 4, -10 + iz * 70], yaw, s));
    g.save(); g.translate(x, y); solid(g, hull(C), 0.3, seed);
    for (const [px, pz] of [[31, -7], [85, -7], [31, 57], [85, 57]]) ch.stroke(g, [pt([px, TABLE + 4, pz], yaw, s), pt([px, 0, pz], yaw, s)], 1.6, { a: 0.7, halo: 0, seed: seed + px + pz, taper: 0 });
    g.restore();
  }
  const label = (g, a, b) => { ch.text(g, a, 24, 34, 18, { a: 0.85 }); if (b) ch.text(g, b, 24, 56, 12, { a: 0.7, family: 'Helvetica, Arial, sans-serif' }); };
  const angles = h => (h && h.wrist ? `${h.kind} flex ${Math.round(h.wrist.flex)} dev ${Math.round(h.wrist.dev)} turn ${Math.round(h.wrist.pron)} elbow ${Math.round(h.wrist.bend)}` : '');

  return { draw(ctx, t) {
    const g = ch.begin(t);
    g.setTransform(ch.S, 0, 0, ch.S, 0, 0);
    const zoom = t >= 100, base = zoom ? 100 : 0, n = Math.min(SCENES.length - 1, Math.floor(t - base + 1e-9)), u = Math.min(1, t - base - n);
    const def = SCENES[n], sc = Object.assign(sceneOf(n), { def, thing: def.thing || null });
    const F = sc.at(u), hs = handsOf(F), c = sc.check;
    // the thing the scene picked up or held, for drawing it
    sc.thing = (F.hands && (F.hands.r || F.hands.l) && (F.hands.r || F.hands.l).thing) || (F.thing) || thingOf(n);
    label(g, `${n}. ${def.name}`, `${F.phase || 'hold'}   ${angles(hs.r)}   over ${c.over}  cross ${c.cross}  miss ${c.miss}  reach ${c.reach}  face ${c.face}`);
    const ground = (x0, x1, y) => ch.stroke(g, [[x0, y + 1], [x1, y]], 1, { a: 0.5, halo: 0, taper: 0.3, seed: 13 + x0 });
    const yaws = [0, Math.PI / 2 - 0.55, Math.PI / 2];
    if (!zoom) {
      const s = 1.15, xs = [170, 480, 790];
      ground(30, 940, GROUND);
      yaws.forEach((yaw, i) => { if (n < 5 || n === 9) table(g, xs[i], GROUND, s, yaw, 50 + i); figure(g, sc, F, xs[i], GROUND, s, yaw, i + 1); });
    } else {
      const s = 2.4;
      [[200, 0], [650, 1]].forEach(([x, i]) => { ground(x - 200, x + 220, 640); if (n < 5 || n === 9) table(g, x, 640, s, yaws[i], 60 + i); figure(g, sc, F, x, 640, s, yaws[i], i + 1); });
    }
    ch.finish(ctx);
  } };
  // the thing each scene handles, for drawing it in the round
  function thingOf(n) {
    return [G.THINGS.can, { shape: 'box', size: G.THINGS.book.size }, { shape: 'box', size: [1.8, 10, 4.6] }, G.THINGS.marble, G.THINGS.pencil, { shape: 'box', size: [22, 16, 26] }, G.THINGS.spool, G.THINGS.crystal, { shape: 'cyl', size: [3.4, 11, 3.4] }, G.THINGS.truck][n];
  }
} };
