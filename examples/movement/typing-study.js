// Typing study: hands on a laptop through js/typing.js. Body3D draws the man and the hands are drawn from the bones
// the module poses, so the same moment shows in profile, at three-quarters and from the front.
// t picks what is drawn, as mode * 100 + seconds into the performance.
//   mode 0  standing at a standing desk, a command typed, Enter with a flourish, lifting off to think, palms down
//   mode 1  seated at a desk, typing on the beat, Cmd+Enter, then the trackpad (glide, tap, click, thumb click)
//   mode 2  the seated hands close, in profile and from above, over the keys
// Red rings are where a fingertip should touch, green dots where it does. Pressed keys are drawn dark.
const TypingStudy = { create(env) {
  const ch = Charcoal.create(env, { ink: [30, 30, 36], paper: [238, 233, 222], tooth: 0.25 });
  const P = People.create(ch), B3 = Body3D.create(ch, P);
  const LOOK = { body: 'man', rolled: true, glasses: true };
  const ARM = [P.BODY.man.up, P.BODY.man.fore], BEAT = 60 / 130;
  const eighths = (t0, n) => Array.from({ length: n }, (_, i) => t0 + i * BEAT / 2);
  // People's shoulders for a pose, with their depth, the near (right) one toward us
  const shouldersOf = pose => { const J = P.solve('man', { ...pose, arms: [[0, 0], [0, 0]] }); return { l: [...J.arms[0].sh, -17], r: [...J.arms[1].sh, 17] }; };
  // standing at a standing desk 100 high, its front edge 25 ahead of his toes
  const standDesk = { top: -100, front: 25 }, standKB = Typing.keyboard({ kind: 'laptop', home: [standDesk.front + 17, standDesk.top - 1.6, 0] });
  const STAND = { look: LOOK, desk: standDesk, kb: standKB, base: { ...P.stand(), face: 'rest', tilt: 0.12 } };
  // seated on a chair 46 high at a desk 74 high, the figure's origin at the seat's front edge
  const SEAT46 = { top: -46, edge: 0, floor: 0 }, S = Seat.sit({ thigh: 43, shin: 42, hipDrop: 9, ankle: 5 }, SEAT46, { reach: 4 });
  const sitDesk = { top: -74, front: 4 }, sitKB = Typing.keyboard({ kind: 'laptop', home: [sitDesk.front + 17, sitDesk.top - 1.6, 0] });
  const SIT = { look: LOOK, desk: sitDesk, kb: sitKB, seat: SEAT46, base: { face: 'rest', tilt: 0.1, seated: true, seat: -S.hip[1], dx: S.hip[0], legs: S.legs } };
  for (const [who, slope, moves] of [
    [STAND, 20, [{ t: 0.5, type: 'npm run deploy', rate: 6.5 }, { t: 4, enter: 'flourish' }, { t: 5, end: 6.4, hover: 3 }, { t: 7, end: 8.6, palms: true }]],
    [SIT, 14, [{ t: 0.5, type: 'git push origin main', at: eighths(0.5, 24) }, { t: 6.2, enter: 'pinky', cmd: 'left' },
      { t: 7, end: 12.5, from: [0.45, 0.5], pad: [{ t: 8.2, to: [0.72, 0.32] }, { t: 8.9, tap: true }, { t: 9.8, to: [0.5, 0.62] }, { t: 10.6, click: true }, { t: 11.5, click: 'thumb' }] }]],
  ]) {
    who.lean = Typing.lean({ keyboard: who.kb, shoulders: L => shouldersOf({ ...who.base, lean: L }), slope, arm: ARM, view: { far: [0, 0] } }).lean;
    who.pose = { ...who.base, lean: who.lean };
    who.plan = Typing.plan({ keyboard: who.kb, shoulders: shouldersOf(who.pose), arm: ARM, view: { far: [0, 0] }, seed: 3 }, moves);
    who.check = Typing.check(who.plan);
  }

  // Body3D's view, turned by yaw and tipped by elev
  const view = (x, y, s, yaw) => {
    const E = B3.elev, cy = Math.cos(yaw), sy = Math.sin(yaw), ce = Math.cos(E), se = Math.sin(E);
    const pr = p => { const X = p[0] * cy - (p[2] || 0) * sy, Z = p[0] * sy + (p[2] || 0) * cy; return [x + X * s, y + (p[1] * ce + Z * se) * s]; };
    pr.depth = p => (p[0] * sy + (p[2] || 0) * cy) * ce - p[1] * se;
    return pr;
  };
  // seen from straight above, the typist at the bottom, his right to the right
  const above = (x, y, s) => { const pr = p => [x + p[2] * s, y - p[0] * s]; pr.depth = p => -p[1]; return pr; };
  let G = null;
  const line = (pr, pts, w, a, seed) => ch.stroke(G, pts.map(pr), w, { a, halo: 0, taper: 0.15, seed });
  // the desk and the laptop on it, with the base, every key, the trackpad and the lid hinged at the far end
  function desk(pr, who, pressed, keysToo = true) {
    const K = who.kb, d = who.desk, deck = K.deck, base = deck + 1.5, w = 60;
    for (const z of [-w, w]) line(pr, [[d.front, base, z], [d.front + 75, base, z]], 1.2, 0.7, 2);
    line(pr, [[d.front, base, -w], [d.front, base, w]], 1.2, 0.7, 3);
    for (const z of [-w + 4, w - 4]) line(pr, [[d.front + 3, base, z], [d.front + 3, 0, z]], 1, 0.55, 4);
    const x0 = K.front, x1 = K.back, z0 = K.left - 1.5, z1 = K.right + 1.5;
    line(pr, [[x0, deck, z0], [x1, deck, z0], [x1, deck, z1], [x0, deck, z1], [x0, deck, z0]], 0.9, 0.75, 5);
    line(pr, [[x0, base, z0], [x0, base, z1]], 0.7, 0.5, 6);
    const lid = a => [x1 + Math.sin(0.26) * a, deck - Math.cos(0.26) * a];
    line(pr, [[x1, deck, z0], [...lid(21), z0], [...lid(21), z1], [x1, deck, z1]], 0.9, 0.75, 7);
    const pd = K.pad;
    line(pr, [[pd.at[0] - pd.size[0] / 2, deck, pd.at[2] - pd.size[1] / 2], [pd.at[0] + pd.size[0] / 2, deck, pd.at[2] - pd.size[1] / 2],
      [pd.at[0] + pd.size[0] / 2, deck, pd.at[2] + pd.size[1] / 2], [pd.at[0] - pd.size[0] / 2, deck, pd.at[2] + pd.size[1] / 2], [pd.at[0] - pd.size[0] / 2, deck, pd.at[2] - pd.size[1] / 2]], 0.5, 0.5, 8);
    if (!keysToo) return;
    K.list.forEach((k, i) => {
      const down = pressed.some(p => p.key === k.name), y = k.y + (down ? K.travel : 0);
      const c = [[k.x - k.hx, y, k.z - k.hz], [k.x + k.hx, y, k.z - k.hz], [k.x + k.hx, y, k.z + k.hz], [k.x - k.hx, y, k.z + k.hz]];
      if (down) { G.save(); G.fillStyle = 'rgba(40,40,48,0.55)'; G.beginPath(); c.map(pr).forEach((q, j) => (j ? G.lineTo(...q) : G.moveTo(...q))); G.fill(); G.restore(); }
      line(pr, c.concat([c[0]]), 0.35, 0.35, 20 + i);
    });
  }
  // a hand from its bones, the palm and each finger's bones as rounded strokes, back to front so near ones cover
  function hand(pr, h, s) {
    const J = h.joints, parts = [{ d: J.palm.reduce((m, p) => m + pr.depth(p), 0) / J.palm.length - 1, fn: () => palm(pr, J.palm) }];
    J.fingers.concat([J.thumb]).forEach((f, i) => {
      for (let j = 0; j < 3; j++) {
        const a = f.pts[j], b = f.pts[j + 1], r = f.r * [1, 0.9, 0.8][j];
        parts.push({ d: (pr.depth(a) + pr.depth(b)) / 2, fn: () => bone(pr(a), pr(b), r * s, i * 3 + j) });
      }
    });
    parts.sort((p, q) => p.d - q.d).forEach(p => p.fn());
  }
  // each piece clears the paper under it, takes a light tone and is outlined, so nearer pieces cover farther ones
  function bone(a, b, r, seed) {
    const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d) || 1, n = [-d[1] / l * r * 0.85, d[0] / l * r * 0.85];
    const p = new env.Path2D();
    p.moveTo(a[0] + n[0], a[1] + n[1]); p.lineTo(b[0] + n[0], b[1] + n[1]); p.arc(b[0], b[1], r * 0.85, Math.atan2(n[1], n[0]), Math.atan2(-n[1], -n[0]), true);
    p.lineTo(a[0] - n[0], a[1] - n[1]); p.arc(a[0], a[1], r * 0.85, Math.atan2(-n[1], -n[0]), Math.atan2(n[1], n[0]), true); p.closePath();
    ch.erase(G, p); ch.tone(G, p, 0.08, { cover: false });
    ch.stroke(G, [[a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]]], 0.7, { a: 0.75, halo: 0, taper: 0.3, seed });
    ch.stroke(G, [[a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]]], 0.7, { a: 0.75, halo: 0, taper: 0.3, seed: seed + 50 });
  }
  function palm(pr, pts) {
    const q = hull(pts.map(pr)), p = new env.Path2D();
    q.forEach((c, i) => (i ? p.lineTo(...c) : p.moveTo(...c))); p.closePath();
    ch.erase(G, p); ch.tone(G, p, 0.1, { cover: false });
    ch.stroke(G, q.concat([q[0]]), 0.8, { a: 0.7, halo: 0, taper: 0, seed: 90 });
  }
  function hull(pts) {
    const P2 = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], hi = [];
    for (const p of P2) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (const p of P2.reverse()) { while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
    return lo.slice(0, -1).concat(hi.slice(0, -1));
  }
  // red rings where a fingertip should touch, green dots where it is
  const marks = [];
  function contacts(pr, F, plan) {
    for (const side of ['l', 'r']) {
      const h = F.hands[side];
      h.want.forEach((g, i) => { if (g) marks.push({ kind: 'ring', q: pr([g[0], g[1] + plan.hand.tipR[i], g[2]]), col: 'rgba(200,40,30,0.9)' }); });
      h.tips3.forEach((c, i) => marks.push({ kind: 'dot', q: pr(c), col: h.touch[i] ? 'rgba(30,160,60,0.95)' : 'rgba(30,80,200,0.6)' }));
    }
  }
  function label(txt, x, y, size = 13) { marks.push({ kind: 'text', txt, x, y, size }); }
  function overlay(ctx) {
    ctx.save(); ctx.setTransform(ch.S, 0, 0, ch.S, 0, 0);
    for (const m of marks) {
      ctx.strokeStyle = ctx.fillStyle = m.col || 'rgba(30,30,40,0.9)';
      if (m.kind === 'ring') { ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(m.q[0], m.q[1], 2.6, 0, Math.PI * 2); ctx.stroke(); }
      if (m.kind === 'dot') { ctx.beginPath(); ctx.arc(m.q[0], m.q[1], 1.1, 0, Math.PI * 2); ctx.fill(); }
      if (m.kind === 'text') { ctx.font = `${m.size}px Helvetica, Arial, sans-serif`; ctx.fillText(m.txt, m.x, m.y); }
    }
    ctx.restore(); marks.length = 0;
  }
  // the man, his laptop and his hands in one view, drawn as the body and far arm, the far hand, the near arm and hand
  function scene(who, u, x, y, s, yaw) {
    const pr = view(x, y, s, yaw), F = who.plan.at(u), arm = side => ({ to: [F.hands[side].wr3[0], F.hands[side].wr3[1]], z: F.hands[side].wr3[2], pole: [-0.35, 1, side === 'r' ? 0.22 : -0.22] });
    const pose = { ...who.pose, arms: [arm('l'), arm('r')] };
    ch.stroke(G, [pr([-120, 0, 0]), pr([140, 0, 0])], 1, { a: 0.35, halo: 0, taper: 0.3, seed: 3 });
    const front = yaw > 1.2;
    if (!front) desk(pr, who, F.pressed, s > 2);
    B3.draw(G, who.look, pose, x, y, s, yaw, { seed: 5, noHands: [true, true], pass: 'body' });
    hand(pr, F.hands.l, s);
    if (front) desk(pr, who, F.pressed, s > 2);
    B3.draw(G, who.look, pose, x, y, s, yaw, { seed: 5, noHands: [true, true], pass: 'front' });
    hand(pr, F.hands.r, s);
    if (s > 2) contacts(pr, F, who.plan);
    return F;
  }
  const fmt = c => Object.entries(c).filter(([k]) => k !== 'frames').map(([k, v]) => `${k} ${v}`).join('  ');

  return { draw(ctx, t) {
    G = ch.begin(t, 0);
    G.setTransform(ch.S, 0, 0, ch.S, 0, 0);
    const mode = Math.floor(t / 100), u = t - mode * 100;
    if (mode < 2) {
      const who = mode ? SIT : STAND;
      let F;
      [[170, 0], [470, Math.PI / 2 - 0.6], [790, Math.PI / 2]].forEach(([x, yaw]) => { F = scene(who, u, x, 470, 1.45, yaw); });
      label(`${mode ? 'seated at a desk' : 'standing at a standing desk'}   ${u.toFixed(2)} s   ${F.hands.r.phase} / ${F.hands.l.phase}   lean ${who.lean}`, 30, 40, 16);
      label(fmt(who.check), 30, 60, 12);
    } else {
      const who = SIT, F = scene(who, u, 75, 1060, 9, 0), pa = above(720, 591, 9);
      desk(pa, who, F.pressed);
      hand(pa, F.hands.l, 9); hand(pa, F.hands.r, 9);
      contacts(pa, F, who.plan);
      label(`seated, close: in profile, and from above   ${u.toFixed(2)} s   ${F.hands.r.phase} / ${F.hands.l.phase}   ${F.pressed.map(p => p.key).join(' ')}`, 30, 30, 15);
    }
    ch.finish(ctx, { dust: 0 });
    overlay(ctx);
  } };
} };
