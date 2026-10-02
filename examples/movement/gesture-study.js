// Gesture study: every gesture in js/gesture.js on a man and a woman, in profile, at three-quarters and from the front.
// t picks what is drawn: mode * 1000 + gesture * 10 + seconds into the gesture.
//   mode 0  the six figures, with each touch's spot ringed in red and the hand's path traced in blue
//   mode 1  crops round the hands and the face, four times larger
//   mode 2  the gesture laid over standing, walking and sitting
//   mode 3  onion skins of the whole gesture, in profile and from the front
const GestureStudy = { create(env) {
  const ch = Charcoal.create(env, { ink: [30, 30, 36], paper: [238, 233, 222], tooth: 0.25 });
  const P = People.create(ch), B3 = Body3D.create(ch, P), G = Gesture;
  const HE = { body: 'man', hat: 'bowler', suit: 0.55 }, SHE = { body: 'woman', hair: 'long', hairT: 0.7, dress: 0.22 };
  const IDS = G.GESTURES.concat(['cheer:fists']);
  const YAWS = [0, Math.PI / 2 - 0.55, Math.PI / 2], VIEW = ['profile', 'three-quarter', 'front'];
  const AT = [175, -170, 45];
  const plans = {};
  const planOf = (k, look) => {
    const key = `${k}|${look.body}`;
    if (!plans[key]) { const [id, style] = IDS[k].split(':'); plans[key] = G.plan(id, { look, style, at: AT }); }
    return plans[key];
  };
  const forBody3D = p => (p.face === 'shout' ? Object.assign({}, p, { face: 'laugh' }) : p);
  const proj = (x0, y0, s, yaw, q) => {
    const el = B3.elev, X = q[0] * Math.cos(yaw) - q[2] * Math.sin(yaw), Z = q[0] * Math.sin(yaw) + q[2] * Math.cos(yaw);
    return [x0 + X * s, y0 + (q[1] * Math.cos(el) + Z * Math.sin(el)) * s];
  };
  const shapes = p => `${p.hands[0]} / ${p.hands[1]}`;
  // each hand's path through the whole gesture, in 3D, worked out once
  const paths = {};
  const pathOf = (look, pl) => {
    const key = `${pl.id}|${pl.length}|${look.body}`;
    if (!paths[key]) paths[key] = Array.from({ length: 61 }, (_, n) => G.joints(look, pl.at(pl.start + pl.length * n / 60)).hands.map(h => h.mid));
    return paths[key];
  };
  // red rings where each touch should put the hand, a dot on the surface spot, and the hand's path in blue
  function marks(look, pl, p, x0, y0, s, yaw, path = true) {
    const cg = ch.colour();
    cg.save();
    if (path) {
      const path = pathOf(look, pl), i = pl.main;
      cg.strokeStyle = 'rgba(40,90,200,0.55)'; cg.lineWidth = 0.8; cg.setLineDash([2, 2]);
      for (const k of [0, 1]) {
        cg.beginPath();
        path.forEach((h, n) => { const r = proj(x0, y0, s, yaw, h[k]); n ? cg.lineTo(r[0], r[1]) : cg.moveTo(r[0], r[1]); });
        if (k === i || (pl.at(pl.times.gesture + 0.01).arms[k] || {}).z != null) cg.stroke();
      }
      cg.setLineDash([]);
    }
    for (const c of p.contacts || []) {
      const T = proj(x0, y0, s, yaw, c.T);
      cg.strokeStyle = 'rgba(210,40,30,0.9)'; cg.lineWidth = 1; cg.beginPath(); cg.arc(T[0], T[1], Math.max(1.6, 0.9 * s), 0, Math.PI * 2); cg.stroke();
      if (c.P) { const Q = proj(x0, y0, s, yaw, c.P); cg.fillStyle = 'rgba(210,40,30,0.9)'; cg.beginPath(); cg.arc(Q[0], Q[1], Math.max(0.9, 0.35 * s), 0, Math.PI * 2); cg.fill(); }
    }
    cg.restore();
  }
  function figure(g, look, p, x, y, s, yaw, seed) { return G.draw(B3, g, look, forBody3D(p), x, y, s, yaw, { seed }); }
  function ground(g, x0, x1, y) { ch.stroke(g, [[x0, y + 1], [x1, y]], 1, { a: 0.45, halo: 0, taper: 0.3, seed: x0 }); }
  function stool(g, x, y, s, seat) {
    const top = y - (seat - 9) * s;
    ch.stroke(g, [[x - 16 * s, top], [x + 10 * s, top], [x + 10 * s, y], [x - 16 * s, y], [x - 16 * s, top]], 1, { a: 0.6, halo: 0, taper: 0, seed: 7 });
  }
  const label = (g, s, x, y, size = 11, a = 0.85) => ch.text(g, s, x, y, size, { a, family: 'Helvetica, Arial, sans-serif' });
  const summary = (look, p) => { const c = G.check(p, look); return `miss ${c.miss.toFixed(1)}  sunk ${c.sunk.toFixed(1)}  elbow over ${c.over.toFixed(0)}°`; };

  return { draw(ctx, t) {
    const g = ch.begin(t);
    g.setTransform(ch.S, 0, 0, ch.S, 0, 0);
    const mode = Math.floor(t / 1000), r = t - mode * 1000, k = Math.min(IDS.length - 1, Math.floor(r / 10)), tau = r - k * 10;
    const plH = planOf(k, HE), plS = planOf(k, SHE), pH = plH.at(tau), pS = plS.at(tau);
    label(g, `${k + 1}. ${IDS[k]}  ${tau.toFixed(2)} s of ${plH.length.toFixed(2)}  ${pH.phase}`, 16, 24, 15);
    if (mode === 0) {
      const xs = [100, 250, 400, 565, 715, 865], GY = 492, s = 1.42;
      ground(g, 20, 940, GY);
      [[HE, pH, plH], [SHE, pS, plS]].forEach(([look, p, pl], b) => YAWS.forEach((yaw, v) => {
        const x = xs[b * 3 + v];
        if (IDS[k] === 'point') { const q = proj(x, GY, s, yaw, AT); ch.stroke(g, [[q[0] - 4, q[1]], [q[0] + 4, q[1]]], 0.8, { a: 0.7, halo: 0 }); ch.stroke(g, [[q[0], q[1] - 4], [q[0], q[1] + 4]], 0.8, { a: 0.7, halo: 0 }); }
        figure(g, look, p, x, GY, s, yaw, b * 3 + v + 1);
        marks(look, pl, p, x, GY, s, yaw);
        label(g, VIEW[v], x - 30, GY + 18, 10, 0.6);
      }));
      label(g, `him: ${shapes(pH)}   ${summary(HE, pH)}`, 16, 44, 11, 0.7);
      label(g, `her: ${shapes(pS)}   ${summary(SHE, pS)}`, 486, 44, 11, 0.7);
    } else if (mode === 1) {
      // crops round the hands and the face: framed on the hold pose's touches and head, so the frame stays still
      const W = 300, H = 236, sc = 4;
      [[HE, pH, plH], [SHE, pS, plS]].forEach(([look, p, pl], b) => YAWS.forEach((yaw, v) => {
        const bx = 15 + v * (W + 15), by = 40 + b * (H + 16);
        const hold = pl.at((pl.times.gesture + pl.times.settle) / 2), J = G.joints(look, hold);
        const moved = hold.arms[pl.main] && hold.arms[pl.main].z != null;
        const pts = (hold.contacts.length ? hold.contacts.map(c => c.T) : moved ? [J.hands[pl.main].mid] : []).concat([J.head.c]);
        const f = pts.reduce((m, q) => [m[0] + q[0] / pts.length, m[1] + q[1] / pts.length, m[2] + q[2] / pts.length], [0, 0, 0]);
        const q0 = proj(0, 0, sc, yaw, f), x = bx + W / 2 - q0[0], y = by + H / 2 - q0[1];
        g.save(); g.beginPath(); g.rect(bx, by, W, H); g.clip();
        figure(g, look, p, x, y, sc, yaw, b * 3 + v + 1);
        g.restore();
        const cg = ch.colour(); cg.save(); cg.beginPath(); cg.rect(bx, by, W, H); cg.clip(); cg.restore();
        marks(look, pl, p, x, y, sc, yaw, false);
        g.save(); g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.6; g.strokeRect(bx, by, W, H); g.restore();
        label(g, `${b ? 'her' : 'him'}, ${VIEW[v]}: ${shapes(p)}`, bx + 6, by + H - 8, 10, 0.7);
      }));
    } else if (mode === 2) {
      // over standing, walking and sitting
      const xs = [100, 250, 400, 565, 715, 865], GY = 492, s = 1.42, walkP = (tau / 1.1) % 1;
      ground(g, 20, 940, GY);
      const bases = [['stand', P.stand()], ['walk', P.walk(walkP)], ['sit', P.sit()]];
      bases.forEach(([nm, base], j) => [[HE, plH, 0], [SHE, plS, Math.PI / 2 - 0.55]].forEach(([look, pl, yaw], b) => {
        const x = xs[b * 3 + j], p = pl.at(tau, base);
        if (base.seated) stool(g, x, GY, s, base.seat ?? (look.body === 'woman' ? 84 : 90) * 0.52);
        figure(g, look, p, x, GY, s, yaw, j + 1);
        marks(look, pl, p, x, GY, s, yaw, false);
        label(g, `${b ? 'her' : 'him'} ${nm}`, x - 24, GY + 18, 10, 0.6);
      }));
    } else {
      // onion skins: the gesture's key moments faint, the hold firm
      const s = 1.6, GY = 500;
      ground(g, 20, 940, GY);
      [[0, 170], [Math.PI / 2, 520]].forEach(([yaw, x]) => {
        const n = 7;
        for (let i = 0; i < n; i++) {
          const tt = plH.length * (i + 0.5) / n, p = plH.at(tt);
          figure(g, HE, p, x, GY, s, yaw, 1); // drawn on top of each other: the latest moment is firmest
        }
      });
      const p = plH.at(tau);
      figure(g, HE, p, 800, GY, s, 0, 2);
      marks(HE, plH, p, 800, GY, s, 0);
    }
    ch.finish(ctx);
  } };
} };
