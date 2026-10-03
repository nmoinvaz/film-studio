// Turn: a figure drawn flat that turns round in the round, for films lit and painted with Paint.flat. A turn is
// never a mirror flip or a profile squeezed across. The figure is built in its own frame, x forward, y down and z
// out of its right side, in centimetres, and turned by yaw about the upright: 90 faces +x, 0 faces the viewer and
// -90 faces -x. The head and hair are Face2D's. The shirt is cut in level sections, each a rounded box, twisted from
// the hips up to the shoulders. The arms, legs, hands, a held prop and an office chair are solids in the body's own
// frame, projected straight onto the picture. Far parts are drawn first. Where a limb passes behind the shirt a
// small depth test cuts it, so a forearm comes out in front of the chest exactly where it should.
//
//   const T = { from: 90, to: -90, start: 1, end: 2.5 };           // round toward us, past the front
//   const Y = Turn.at(T, t);                                         // { head, shoulders, hips } in degrees
//   const TN = Turn.create(env, { tex });                            // Face2D's heads, Path2D and the textures
//   TN.figure(layers, { at: [x, 0], yaw: Y, look, face, seat: { top: -50 }, hold: 'mug', chair: true, idBase: 20 });
//
// layers are Paint.flat's { alb, dat, loose, prims }, already in world centimetres. at is the floor point under the
// turning axis, which is the hips' middle (or the chair's post). Turn.at turns the head first, the shoulders after
// it and the hips last, and a standing turn steps round on its feet. Turn.check measures a turn as Turn.figure draws
// it. Turn.project maps the body's frame onto the picture for drawing anything else that turns with it.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(() => require('./seat.js'), () => require('./face2d.js'));
  else root.Turn = factory(() => (typeof Seat !== 'undefined' ? Seat : null), () => (typeof Face2D !== 'undefined' ? Face2D : null));
})(typeof self !== 'undefined' ? self : this, function (seatLib, faceLib) {
  'use strict';
  const TAU = Math.PI * 2, DEG = Math.PI / 180;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, u) => a + (b - a) * u;
  const seg = (t, a, b) => (b > a ? clamp((t - a) / (b - a)) : t >= b ? 1 : 0);
  const mod = (v, m) => ((v % m) + m) % m;
  const wrap = d => mod(d + 180, 360) - 180;
  const add = (a, b) => a.map((v, i) => v + b[i]), sub = (a, b) => a.map((v, i) => v - b[i]), mul = (a, k) => a.map(v => v * k);
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), norm = a => Math.hypot(...a);
  const unit = a => { const l = norm(a) || 1; return a.map(v => v / l); };
  const mix = (a, b, u) => a.map((v, i) => lerp(v, b[i], u));
  const EASE = {
    linear: u => u,
    smooth: u => u * u * (3 - 2 * u),
    smoother: u => u * u * u * (u * (u * 6 - 15) + 10),
    sine: u => (1 - Math.cos(Math.PI * u)) / 2,
  };
  const smooth = EASE.smooth;

  // ---------- the body ----------
  // A man's proportions as Figure2D draws him in profile, so the figure cuts to and from a profile figure at yaw
  // +-90. Lengths in centimetres. The hips' middle is the origin of the body's frame. sh is the right shoulder
  // joint and ear the ear (the head's origin), both upright; torso the shirt's sections.
  // TORSO rows are [height above the hip joints, front, back, half width]: the collar's ring at the neck's base, the
  // slope of the shoulders, the chest, the waist and the hem. Each section is a rounded box between front and back.
  const TORSO = [
    [52.6, 1.6, -4.6, 5.6], [51.2, 3.6, -6.4, 8.1], [49.8, 6.0, -8.2, 12.6], [48.1, 8.4, -9.6, 16.4], [46.2, 10.2, -10.8, 17.8],
    [43.0, 11.6, -11.8, 17.7], [36.0, 12.4, -12.2, 17.2], [24.0, 12.0, -12.4, 16.2], [12.0, 11.0, -11.8, 15.6], [2.0, 10.6, -11.2, 16.4],
    [-4.0, 10.4, -10.8, 16.8],
  ];
  const BODY = {
    thigh: 43, shin: 42, ankle: 7, hipW: 9, hipDrop: 9, upper: 29, fore: 26.5,
    sh: [-1, -44.5, 16.5], ear: [2.5, -66.5], head: 0.9, neck: 21,
    // limb radii at each end, and the hand's palm and fingers
    r: { upper: [5.0, 3.9], fore: [3.9, 2.7], thigh: [8.0, 6.2], shin: [6.0, 4.6], palm: [2.7, 2.5], finger: [2.1, 1.7] },
    // half the gap between the feet standing, how far each toe turns out (degrees), the ankle to the ball, and
    // how far ahead of the ankle a standing turn swivels the pivot foot
    stance: 10, toeOut: 7, ball: 13, pivot: 4,
    torso: TORSO,
  };
  // Figure2D's man seen in profile facing +x, in the body's frame: where the chest's front and back are 36 above the
  // hips, the right shoulder joint and the ear. Turn.check compares the turned figure at +-90 against these.
  const PROFILE = { chest: [12.6, -12.2], shoulder: [-1.5, -45], ear: [2.9, -66.9] };
  const bodyOf = o => {
    const B = { ...BODY, ...(o.body || {}) };
    B.r = { ...BODY.r, ...((o.body && o.body.r) || {}) };
    return B;
  };
  const torsoAt = (T, h) => {
    if (h >= T[0][0]) return T[0].slice(1);
    for (let i = 0; i + 1 < T.length; i++) if (h >= T[i + 1][0]) { const u = smooth((T[i][0] - h) / (T[i][0] - T[i + 1][0])); return [1, 2, 3].map(j => lerp(T[i][j], T[i + 1][j], u)); }
    return T[T.length - 1].slice(1);
  };

  // ---------- frames ----------
  // A frame turned by yaw (degrees) about the upright through c, leaning forward by lean (radians) about c: a point
  // of the body's frame [x forward, y down, z right] to the world [x right, y down, z toward the viewer].
  const frame = (yaw, c = [0, 0, 0], lean = 0) => {
    const a = yaw * DEG, sn = Math.sin(a), cs = Math.cos(a), cl = Math.cos(lean), sl = Math.sin(lean);
    const f = p => { const x = p[0] * cl - p[1] * sl, y = p[0] * sl + p[1] * cl; return [c[0] + x * sn - p[2] * cs, c[1] + y, c[2] + x * cs + p[2] * sn]; };
    f.dir = p => [p[0] * sn - p[2] * cs, p[1], p[0] * cs + p[2] * sn];
    return f;
  };
  // Turn.project(yaw, origin, s): a point of the body's frame on the picture, with P.depth its depth toward the viewer
  function project(yaw, origin = [0, 0], s = 1) {
    const a = yaw * DEG, sn = Math.sin(a), cs = Math.cos(a);
    const P = p => [origin[0] + (p[0] * sn - p[2] * cs) * s, origin[1] + p[1] * s];
    P.depth = p => (p[0] * cs + p[2] * sn) * s;
    return P;
  }

  // ---------- the turn ----------
  // Turn.plan(o): a turn from yaw `from` to `to` (degrees) between `start` and `end` (seconds). It goes the way that
  // brings the face round to the viewer, through 0, unless via is 'back'. spins adds whole turns (dir +1 or -1 picks
  // the way when it can't be told), and by gives the signed sweep outright. The head leads the shoulders and the
  // shoulders lead the hips by `lag` seconds, never by more than `lead` degrees. ease is 'smooth', 'smoother', 'sine',
  // 'linear' or a function. stand steps round on the feet, a step every 108 degrees or `steps`, the body turning
  // with each step. cut gives `side` +1 or -1 while every part is within cut degrees of a profile.
  function plan(o) {
    const via = o.via || 'front', from = o.from ?? 90, start = o.start ?? 0, end = o.end ?? start + 1, dur = Math.max(1e-6, end - start);
    let by = o.by;
    if (by == null) {
      const d = mod((o.to ?? -from) - from, 360);
      // how far the face stays toward the viewer along a sweep (or the back, via the back)
      const score = b => { let m = 1e9, M = -1e9; for (let i = 0; i <= 48; i++) { const c = Math.cos((from + b * i / 48) * DEG); m = Math.min(m, c); M = Math.max(M, c); } return via === 'back' ? -M : m; };
      if (d < 1e-9) by = 0;
      else {
        const a = d, b = d - 360, sa = score(a), sb = score(b);
        by = Math.abs(sa - sb) > 1e-6 ? (sa > sb ? a : b) : o.dir > 0 ? a : o.dir < 0 ? b : Math.abs(a) < Math.abs(b) ? a : b;
      }
      if (o.spins) {
        const toFront = -Math.sign(Math.sin(from * DEG)) || -1, dir = by ? Math.sign(by) : o.dir || (via === 'back' ? -toFront : toFront);
        by += dir * 360 * o.spins;
      }
    }
    const ease = typeof o.ease === 'function' ? o.ease : EASE[o.ease || 'smooth'];
    const N = o.stand && by ? (o.steps ?? Math.max(1, Math.ceil(Math.abs(by) / 108 - 1e-9))) : 0;
    // a standing body turns with each step and a little between them, finishing as the last foot lands
    const a0 = 0.04, a1 = 0.98, w = N ? (a1 - a0) / N : 0;
    const steps = Array.from({ length: N }, (_, k) => [a0 + k * w, a0 + k * w + w * 0.85]);
    const curve = u => {
      if (!N) return ease(u);
      let stair = 0;
      for (const [a, b] of steps) stair += smooth(seg(u, a - 0.03, b)) / N;
      return lerp(ease(seg(u, 0, steps[N - 1][1])), stair, 0.5);
    };
    // each part's window: the head's first, the hips' last, each `lag` behind the one before
    const win = (k, tau) => [start + k * tau, end - (2 - k) * tau];
    const yawOf = (k, tau, t) => { const [a, b] = win(k, tau); return from + by * curve(seg(t, a, b)); };
    const lead = o.lead ?? 22;
    const spread = tau => { let m = 0; for (let i = 0; i <= 160; i++) { const t = start + dur * i / 160; m = Math.max(m, Math.abs(yawOf(1, tau, t) - yawOf(2, tau, t))); } return m; };
    let tau = Math.min(o.lag ?? 0.14, dur * 0.12);
    if (spread(tau) > lead) { let lo = 0, hi = tau; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (spread(m) > lead) hi = m; else lo = m; } tau = lo; }
    const P = { from, by, to: from + by, start, end, via, N, steps, tau, curve, o };
    P.hipsU = t => seg(t, ...win(2, tau));
    P.at = t => {
      const r = { head: yawOf(0, tau, t), shoulders: yawOf(1, tau, t), hips: yawOf(2, tau, t), u: seg(t, start, end), by, side: 0 };
      const cut = o.cut ?? 0, near = s => [r.head, r.shoulders, r.hips].every(y => Math.abs(wrap(y - s * 90)) <= cut + 1e-6);
      r.side = near(1) ? 1 : near(-1) ? -1 : 0;
      if (o.stand) Object.assign(r, stance(P, bodyOf(o), t, r.hips));
      return r;
    };
    return P;
  }
  const PLANS = typeof WeakMap === 'function' ? new WeakMap() : null;
  const planOf = o => { if (!PLANS) return plan(o); let P = PLANS.get(o); if (!P) { P = plan(o); PLANS.set(o, P); } return P; };
  // Turn.at(o, t): the yaws at t, { head, shoulders, hips, u, by, side }, and for a standing turn its feet and hip
  const at = (o, t) => planOf(o).at(t);

  // A standing turn on the spot, after Stand: the weight goes over the pivot foot (the right one turning right), which
  // swivels on the floor with the heel up, and the other foot steps round it, landing as the body gets there. Feet
  // are { ankle, yaw, heel, lift, planted } in the world, from the stance's middle on the floor; hip is the hips'
  // middle, low enough for both legs to reach. The pivot foot swivels B.pivot ahead of its ankle, so a half turn
  // ends twice that along (8 by default); hip says where.
  function stance(P, B, t, hipsYaw) {
    const R = y => frame(y), w = B.stance, sp = P.by < 0 ? 1 : -1, sq = -sp, toe = s => s * B.toeOut;
    const u = P.hipsU(t), y0 = P.from, ball = (y, s) => R(y + toe(s)).dir([B.pivot, 0, 0]);
    const P0 = R(y0)([0, -B.ankle, sp * w]), B0 = add(P0, ball(y0, sp));
    const pivotAt = y => sub(B0, ball(y, sp));
    const rel = [0, 0, (sq - sp) * w];
    const spot = y => add(pivotAt(y), R(y).dir(rel));
    const land = P.steps.map(([, b]) => P.from + P.by * P.curve(b));
    const plateau = (x, a, b, c, d) => smooth(seg(x, a, b)) * (1 - smooth(seg(x, c, d)));
    let free = { ankle: R(y0)([0, -B.ankle, sq * w]), yaw: y0 + toe(sq), lift: 0, planted: true };
    P.steps.forEach(([a, b], k) => {
      const yf = k ? land[k - 1] : y0;
      if (u >= b) free = { ankle: spot(land[k]), yaw: land[k] + toe(sq), lift: 0, planted: true };
      else if (u > a) { const s = seg(u, a, b), y = lerp(yf, land[k], EASE.smoother(s)), up = Math.sin(Math.PI * s); free = { ankle: add(spot(y), [0, -6 * up, 0]), yaw: y + toe(sq), lift: 6 * up, planted: false }; }
    });
    const turning = P.N && u > 0 && u < 1;
    const heel = turning ? 2 * plateau(u, 0, 0.1, 0.9, 1) : 0;
    const pivot = { ankle: add(pivotAt(turning ? hipsYaw : u >= 1 ? P.to : y0), [0, -heel * 0.7, 0]), yaw: (turning ? hipsYaw : u >= 1 ? P.to : y0) + toe(sp), heel, lift: 0, planted: true, pivot: true };
    const feet = sp > 0 ? [free, pivot] : [pivot, free];
    // the hips over the feet, leaning onto the pivot while turning, and low enough for both legs to reach
    const busy = turning ? Math.sin(Math.PI * u) : 0, mid = mix(feet[0].ankle, feet[1].ankle, 0.5), lean = mix(mid, pivot.ankle, 0.3 * busy);
    const L = (B.thigh + B.shin) * 0.998, Rh = frame(hipsYaw);
    let hy = -(B.thigh + B.shin + B.ankle) + 0.8 + 1.2 * busy;
    feet.forEach((f, i) => {
      const j = add([lean[0], 0, lean[2]], Rh.dir([0, 0, (i ? 1 : -1) * B.hipW])), dh = Math.hypot(f.ankle[0] - j[0], f.ankle[2] - j[2]);
      hy = Math.max(hy, f.ankle[1] - Math.sqrt(Math.max(0, L * L - dh * dh)));
    });
    return { feet, hip: [lean[0], hy, lean[2]] };
  }

  // ---------- the figure's solids ----------
  // a two-bone limb in 3D from root a to target t, the joint toward pole; reach is how far the target is beyond it
  function twoBone(a, t, l1, l2, pole) {
    const d0 = sub(t, a), D = norm(d0), u = unit(d0), d = clamp(D, Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.9995);
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    let v = sub(pole, mul(u, dot(pole, u)));
    if (norm(v) < 1e-6) v = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    v = unit(sub(v, mul(u, dot(v, u))));
    return { j: add(add(a, mul(u, along)), mul(v, h)), end: add(a, mul(u, d)), reach: Math.max(0, D - (l1 + l2) * 0.9995) };
  }
  const sitFor = (B, seat) => {
    const S = seatLib && seatLib();
    if (!S) throw new Error('Turn: give o.sit (a Seat.sit result) or load seat.js');
    return S.sit({ thigh: B.thigh, shin: B.shin, hipDrop: B.hipDrop, ankle: B.ankle }, { edge: 0, floor: 0, ...seat }, seat.o || {});
  };
  // a mug's handle is an angle about its upright in the holder's frame, 0 forward and 180 toward the chest
  const PROPS = { mug: { r: 4, h: 9, color: '#c45a3a', handle: 180, at: [24, -34, 0] } };

  // The figure in the world at the given yaws, before any drawing: every joint and solid, from the floor point under
  // the turning axis, unscaled. Used by figure and by check.
  function pose(o, Y) {
    const B = bodyOf(o), lean = o.lean || 0, seated = !!(o.sit || o.seat);
    let S = null, H;
    const ax = (o.chair && o.chair.axis) || 0;
    if (seated) {
      S = o.sit || sitFor(B, o.seat);
      const floor = (o.seat && o.seat.floor) || 0;
      H = add([0, S.hip[1] - floor, 0], frame(Y.hips).dir([-ax, 0, 0]));
    } else H = Y.hip ? Y.hip.slice() : [0, -(B.thigh + B.shin + B.ankle) + 0.8, 0];
    const hips = frame(Y.hips, H), shL = frame(Y.shoulders, H, lean), shU = frame(Y.shoulders, H);
    const twist = h => lerp(Y.hips, Y.shoulders, smooth(clamp((h - 6) / 36)));
    const torsoPt = p => frame(twist(-p[1]), H, lean)(p);
    const G = { B, H, Y, lean, seated, S, hips, shL, shU, torsoPt, legs: [], arms: [], reach: 0, held: 0 };

    // the shirt's sections from the collar to the hem, each ring turned with the body at its height
    const T = B.torso, top = T[0][0], hem = T[T.length - 1][0], rings = [];
    for (let h = top; h >= hem - 1e-6; h -= 0.5) {
      const [fx, bx, hw] = torsoAt(T, h), cx = (fx + bx) / 2, hd = (fx - bx) / 2, pts = [];
      for (let i = 0; i < 64; i++) {
        const a = i / 64 * TAU, c = Math.cos(a), q = Math.sin(a);
        pts.push(torsoPt([cx + hd * Math.sign(c) * Math.abs(c) ** 0.85, -h, hw * Math.sign(q) * Math.abs(q) ** 0.85]));
      }
      rings.push({ h, pts });
    }
    G.rings = rings;
    // the collar's ring round the neck's base, high at the nape and low at the throat
    G.collar = [];
    for (let i = 0; i <= 48; i++) {
      const a = i / 48 * TAU, c = Math.cos(a), q = Math.sin(a), x = c > 0 ? -1.2 + 5.4 * c : -1.2 + 3.5 * c;
      G.collar.push(shL([x, -(50.9 - 2.4 * c + 0.3 * q * q), 5.8 * q]));
    }
    G.ear = shL([B.ear[0], B.ear[1], 0]);

    // legs: seated, from Seat's joints in the hips' frame; standing, solved from the hips to the feet
    const sides = [-1, 1];
    sides.forEach((s, i) => {
      const hipJ = hips([0, 0, s * B.hipW]);
      let knee, ankle, fyaw, heel = 0;
      if (seated) {
        const k = S.knees[i], a = S.ankles[i];
        knee = hips([k[0] - S.hip[0], k[1] - S.hip[1], s * (B.hipW + 1)]);
        ankle = hips([a[0] - S.hip[0], a[1] - S.hip[1], s * (B.hipW + 2)]);
        fyaw = Y.hips + s * B.toeOut;
      } else {
        const f = (Y.feet && Y.feet[i]) || { ankle: frame(Y.hips)([0, -B.ankle, s * B.stance]), yaw: Y.hips + s * B.toeOut, heel: 0 };
        fyaw = f.yaw; heel = f.heel || 0;
        const fwd = frame(fyaw).dir([1, 0, 0]), r = twoBone(hipJ, f.ankle, B.thigh, B.shin, add(fwd, [0, -0.15, 0]));
        knee = r.j; ankle = r.end; G.reach = Math.max(G.reach, r.reach);
      }
      // the shoe: heel to toe along the foot, on the floor unless the foot is lifted, its heel raised on a pivot
      const fd = frame(fyaw).dir([1, 0, 0]), sole = ankle[1] + B.ankle + 0.7 * heel;
      const hp = add(ankle, mul(fd, -4.5)), tp = add(ankle, mul(fd, 15));
      hp[1] = sole - 3.6 - heel; tp[1] = sole - 2.8;
      const instep = [add(ankle, [0, 1.5, 0]), add(add(ankle, mul(fd, 9)), [0, sole - ankle[1] - 3.4, 0])];
      G.legs.push({ s, hip: hipJ, knee, ankle, fyaw, shoe: [{ a: hp, b: tp, r0: 3.6, r1: 2.8 }, { a: instep[0], b: instep[1], r0: 3.5, r1: 3.1 }], ball: add(ankle, mul(fd, B.pivot)), sole });
    });

    // the held prop, upright in front of the chest, turned with the shoulders
    const hold = typeof o.hold === 'string' ? { kind: o.hold } : o.hold;
    if (hold) {
      const pr = { ...(PROPS[hold.kind] || {}), ...hold };
      G.prop = { ...pr, c: shL(pr.at || [24, -34, 0]), yaw: Y.shoulders };
    }
    // arms: shoulders, elbows and wrists, and each hand as palm, fingers and thumb
    const Rs = shU.dir, armsO = o.arms || {};
    const trail = clamp(Y.hips - Y.shoulders, -25, 25);
    sides.forEach((s, i) => {
      const side = i ? 'r' : 'l', sh = shL([B.sh[0], B.sh[1], s * B.sh[2]]);
      const A = typeof armsO === 'string' ? { kind: armsO } : typeof armsO[side] === 'string' ? { kind: armsO[side] } : armsO[side] || armsO;
      const kind = A.kind || (A.wrist ? 'at' : G.prop ? 'hold' : seated ? 'lap' : 'hang');
      let wr, pole, hand;
      if (kind === 'hold' && G.prop) {
        // round the prop's side, the palm along it and the fingers wrapped round its front
        const P = G.prop, r = P.r || 4, c = P.c, rel = q => add(c, Rs(q));
        wr = rel([-4.6, 2.2, s * (r + 2.4)]); pole = Rs([-0.5, 1, s * 0.9]);
        hand = { palm: [wr, rel([1.2, 1.4, s * (r + 1.5)])], finger: [rel([1.6, 1.4, s * (r + 1.2)]), rel([r + 0.4, 1.0, s * 1.9])], thumb: [rel([-1.6, -0.6, s * (r + 2.2)]), rel([1.0, -3.2, s * (r + 0.9)])] };
      } else if (kind === 'lap' && seated) {
        // resting on the thigh, two thirds of the way to the knee, the fingers toward the knee
        const L = G.legs[i], on = mix(L.hip, L.knee, 0.62), along = unit(sub(L.knee, L.hip)), up = [0, -1, 0];
        wr = add(add(on, mul(up, B.r.thigh[0] * 0.92)), mul(along, -5)); pole = Rs([-0.6, 0.4, s * 1]);
        const kn = add(wr, mul(along, 7.5));
        hand = { palm: [wr, kn], finger: [kn, add(add(kn, mul(along, 3.5)), [0, 1.4, 0])], thumb: [add(wr, Rs([1, 0, -s * 1.6])), add(wr, Rs([5, 0.5, -s * 2.6]))] };
      } else if (kind === 'at') {
        wr = shL(A.wrist); pole = A.pole ? shU.dir(A.pole) : Rs([-1, 0.3, s * 0.4]);
      } else {
        // hanging at the side, trailing a little behind a turn
        const tr = frame(Y.shoulders + trail * 0.6).dir;
        wr = add(sh, tr([2.5, 53, s * 1.5])); pole = tr([-1, 0, s * 0.3]);
      }
      const r = twoBone(sh, wr, B.upper, B.fore, pole), W = r.end;
      G.reach = Math.max(G.reach, r.reach);
      if (kind === 'hold') G.held = Math.max(G.held, norm(sub(W, wr)));
      if (!hand) {
        const d = unit(sub(W, r.j)), kn = add(W, mul(d, 7.5)), fw = Rs([1, 0, 0]);
        hand = { palm: [W, kn], finger: [kn, add(add(kn, mul(d, 2.8)), mul(fw, 1.8))], thumb: [add(W, mul(fw, 1.2)), add(add(W, mul(d, 4.2)), mul(fw, 2.6))] };
      } else hand = { ...hand, palm: [W, hand.palm[1]] };
      G.arms.push({ s, side, kind, sh, el: r.j, wr: W, hand });
    });

    // the office chair under him, turning with the seat: the cushion, the backrest on its stem, the gas lift and
    // the five-star base on its casters (held still with chair.base, in degrees)
    if (o.chair && seated) {
      const C = o.chair === true ? {} : o.chair, top = ((o.seat && o.seat.top) ?? (S.hip[1] + B.hipDrop)) - ((o.seat && o.seat.floor) || 0);
      const yT = top - (S.hip[1] - ((o.seat && o.seat.floor) || 0)), front = C.front ?? (((o.seat && o.seat.edge) ?? (S.hip[0] + B.thigh * 0.8)) - S.hip[0] - 2);
      const post = hips([ax, 0, 0]), floorY = 0;
      const box = (x0, x1, y0, y1, z) => { const out = []; for (const x of [x0, x1]) for (const y of [y0, y1]) for (const zz of [-z, z]) out.push(hips([x, y, zz])); return out; };
      G.chair = {
        cushion: box(C.back ?? -18, front, yT, yT + 7, C.width ?? 22),
        backrest: box(-24, -18.5, yT - 8, yT - (C.height ?? 52), C.backWidth ?? 20),
        stem: [hips([-16, yT + 3, 0]), hips([-21.5, yT - 9, 0])],
        post: [add(post, [0, yT + 7, 0]), [post[0], floorY - 14, post[2]]],
        legs: Array.from({ length: 5 }, (_, k) => {
          const a = ((C.base ?? Y.hips) + 18 + k * 72) * DEG, e = [post[0] + 26 * Math.sin(a), floorY - 5.5, post[2] + 26 * Math.cos(a)];
          return { a: [post[0], floorY - 14, post[2]], b: e, caster: [e[0], floorY - 2.6, e[2]] };
        }),
        top, yT,
      };
    }
    return G;
  }

  // ---------- drawing ----------
  const data = (id, spec = 0.1, skin = false) => `rgb(${id},${Math.round(spec * 255)},${skin ? 255 : 0})`;
  const ID = { armL: 0, armR: 1, handL: 2, handR: 3, legL: 4, legR: 5, shoeL: 6, shoeR: 7, shirt: 8, head: 9, hair: 10, sleeveL: 11, sleeveR: 12, seat: 13, prop: 14, chair: 15, base: 16 };
  const LOOK = { skin: '#c99272', lip: '#b05a50', hair: '#4b3324', brow: '#3a281c', iris: '#5a3a22', shirt: '#e9dfc8', pants: 'denim', shoe: '#2a2420', stubble: 0.1 };
  const CHAIR = { fabric: '#24262b', steel: '#6a6e75', base: '#2c2e33', caster: '#121315' };

  // Turn.create(env, { tex, face2d }): the drawing half, which needs Path2D, Face2D and the film's textures
  function create(env, cfg = {}) {
    const P2 = env.Path2D, tex = cfg.tex || {};
    const FL = faceLib && faceLib(), FC = cfg.face2d || (FL ? FL.create(env) : null);
    const DM = typeof DOMMatrix === 'function' ? DOMMatrix : null;
    // a colour or a texture ({ tex, tile, tint, ang }) into the albedo, the object's number and shine into the data
    // and how loosely to paint it into the loose layer, as Figure2D does
    function fill(Ly, path, mat, id, o = {}) {
      const g = Ly.alb;
      if (typeof mat === 'string') { g.fillStyle = mat; g.fill(path); }
      else if (mat && mat.tex && tex[mat.tex] && DM) {
        const pat = g.createPattern(tex[mat.tex], 'repeat'), s = (mat.tile || 20) / tex[mat.tex].width;
        pat.setTransform(new DM().translate(...(mat.at || [0, 0])).rotate((mat.ang || 0) / DEG).scale(s));
        g.fillStyle = mat.tint || '#888'; g.fill(path);
        g.save(); g.globalCompositeOperation = 'soft-light'; g.globalAlpha = mat.amount ?? 1; g.fillStyle = pat; g.fill(path); g.restore();
      } else { g.fillStyle = (mat && mat.tint) || '#888'; g.fill(path); }
      Ly.dat.fillStyle = data(id, o.spec ?? 0.08, o.skin); Ly.dat.fill(path);
      if (Ly.loose) { Ly.loose.fillStyle = `rgb(${Math.round((o.loose ?? (o.skin ? 0.48 : 0.5)) * 255)},0,0)`; Ly.loose.fill(path); }
    }
    // the outline of a capsule (two circles and the lines tangent to both)
    function capsule(p, q, r0, r1) {
      const dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy), path = new P2();
      if (d <= Math.abs(r0 - r1) + 1e-6) { const [c, r] = r0 >= r1 ? [p, r0] : [q, r1]; path.arc(c[0], c[1], r, 0, TAU); return path; }
      const a = Math.atan2(dy, dx), th = Math.acos(clamp((r0 - r1) / d, -1, 1));
      path.arc(p[0], p[1], r0, a + th, a - th + TAU);
      path.arc(q[0], q[1], r1, a - th, a + th);
      path.closePath();
      return path;
    }
    // a convex polygon round points, its corners rounded
    function hull(pts, rad = 1) {
      const P = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const lo = [], hi = [];
      for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
      for (const p of P.slice().reverse()) { while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
      const H = lo.slice(0, -1).concat(hi.slice(0, -1)), path = new P2(), n = H.length;
      if (n < 3) return path;
      for (let i = 0; i < n; i++) {
        const a = H[(i + n - 1) % n], b = H[i], c = H[(i + 1) % n];
        const k1 = Math.min(rad, Math.hypot(b[0] - a[0], b[1] - a[1]) / 2) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
        const k2 = Math.min(rad, Math.hypot(c[0] - b[0], c[1] - b[1]) / 2) / (Math.hypot(c[0] - b[0], c[1] - b[1]) || 1);
        const p1 = [b[0] + (a[0] - b[0]) * k1, b[1] + (a[1] - b[1]) * k1], p2 = [b[0] + (c[0] - b[0]) * k2, b[1] + (c[1] - b[1]) * k2];
        if (i) path.lineTo(p1[0], p1[1]); else path.moveTo(p1[0], p1[1]);
        path.quadraticCurveTo(b[0], b[1], p2[0], p2[1]);
      }
      path.closePath();
      return path;
    }

    // TN.figure(layers, o) draws the figure. o:
    //   at [x, y]      the floor point under the turning axis, in the layers' world; scale, z the figure's depth
    //   yaw            degrees, or Turn.at's { head, shoulders, hips } (and a standing turn's feet and hip)
    //   look           colours: skin, lip, hair, brow, iris, stubble, shirt, pants ('denim' or a colour), shoe
    //   face, prop     Face2D's face and proportions; hair 'short' or 'bun'; light, Face2D's catchlight direction
    //   seat           seated: { top, edge, floor } solved by Seat.sit, or sit, a Seat.sit result, given outright
    //   lean, nod      the upper body's forward lean and the head's nod, radians
    //   arms           'hang', 'lap', 'hold' or per side { l, r }, each a kind or { wrist: [x, y, z], pole }
    //   hold           'mug' or { kind, r, h, color, handle (degrees), at } in both hands; or { draw(Ly, part) } for your own
    //   chair          true or { axis, front, back, width, height, backWidth, base, colors } for an office chair
    //   idBase, ids    object numbers for the lit pass, idBase plus Turn.ID unless ids says otherwise
    //   planes         paints the skin in planes as strongly as this (Figure2D's look.planes), 0 by default
    //   grid           the depth test's cell in centimetres (0.35)
    // It returns where the eye, mouth and grip are in the world, and each part's depth.
    function figure(Ly, o) {
      const Y = typeof o.yaw === 'number' ? { head: o.yaw, shoulders: o.yaw, hips: o.yaw } : o.yaw;
      const G = pose(o, Y), B = G.B, sc = o.scale ?? 1, base = o.at || [0, 0], Z0 = o.z || 0;
      const look = { ...LOOK, ...(o.look || {}) }, idOf = k => (o.ids && o.ids[k] != null ? o.ids[k] : (o.idBase ?? 20) + ID[k]);
      const pic = q => [base[0] + q[0] * sc, base[1] + q[1] * sc], dep = q => Z0 + q[2] * sc;
      const planes = o.planes || 0, skinO = { skin: true, spec: 0.03 };
      const cap = (a, b, r0, r1, id, k = 3, skin) => Ly.prims.push({ a: pic(a), b: pic(b), r0: r0 * sc, r1: r1 * sc, z: (dep(a) + dep(b)) / 2, id, k: k * sc, ...(skin && planes ? { planes } : {}) });
      const denim = (a, b) => (look.pants === 'denim' ? { tex: 'denim', tile: 26, tint: look.denim || '#4a6a90', ang: Math.atan2(b[1] - a[1], b[0] - a[0]) } : look.pants);
      const cotton = { tex: 'cotton', tile: 16, tint: look.shirt };

      // ---------- parts: each a list of capsules for the depth test, a draw and its solids ----------
      const parts = [];
      const limb = (key, a, b, r0, r1, mat, id, fo = {}, extra, leg) => parts.push({
        key, caps: [{ a, b, r0, r1 }], depth: (a[2] + b[2]) / 2, body: !leg, leg,
        draw: L => { fill(L, capsule(pic(a), pic(b), r0 * sc, r1 * sc), typeof mat === 'function' ? mat(pic(a), pic(b)) : mat, id, fo); if (extra) extra.draw(L); },
        prims: () => { cap(a, b, r0, r1, id, 3, fo.skin); if (extra) extra.prims(); },
      });
      // the legs, the seat of the jeans between them, and the shoes
      G.legs.forEach((L, i) => {
        const id = idOf(i ? 'legR' : 'legL');
        limb('thigh' + i, L.hip, L.knee, ...B.r.thigh, denim, id, { loose: 0.85 }, null, true);
        limb('shin' + i, L.knee, L.ankle, ...B.r.shin, denim, id, { loose: 0.85 }, null, true);
        const sid = idOf(i ? 'shoeR' : 'shoeL');
        parts.push({ key: 'shoe' + i, caps: L.shoe, depth: (L.shoe[0].a[2] + L.shoe[0].b[2]) / 2, leg: true,
          draw: Lr => { for (const c of L.shoe) fill(Lr, capsule(pic(c.a), pic(c.b), c.r0 * sc, c.r1 * sc), look.shoe, sid, { spec: 0.25, loose: 0.3 }); },
          prims: () => { for (const c of L.shoe) cap(c.a, c.b, c.r0, c.r1, sid, 2); } });
      });
      const seatA = G.hips([-1, 1.5, -7.5]), seatB = G.hips([-1, 1.5, 7.5]);
      limb('seat', seatA, seatB, 9, 9, denim, idOf('seat'), { loose: 0.85 }, null, true);
      // the arms with the sleeves over their tops, then the hands
      G.arms.forEach((A, i) => {
        const id = idOf(i ? 'armR' : 'armL'), slid = idOf(i ? 'sleeveR' : 'sleeveL'), d = unit(sub(A.el, A.sh));
        const s0 = add(A.sh, add(mul(d, -1.2), [0, 1.4, 0])), s1 = add(A.sh, mul(sub(A.el, A.sh), 0.48)), rs = B.r.upper[0];
        const sleeve = { draw: L => fill(L, capsule(pic(s0), pic(s1), (rs + 0.6) * sc, (rs + 0.6) * sc), cotton, slid, { loose: 0.9 }), prims: () => cap(s0, s1, rs + 0.6, rs + 0.6, slid, 2) };
        limb('upper' + i, A.sh, A.el, ...B.r.upper, look.skin, id, skinO, sleeve);
        limb('fore' + i, A.el, A.wr, ...B.r.fore, look.skin, id, skinO);
        const hid = idOf(i ? 'handR' : 'handL'), H = A.hand, hc = [{ a: H.palm[0], b: H.palm[1], r0: B.r.palm[0], r1: B.r.palm[1] }, { a: H.finger[0], b: H.finger[1], r0: B.r.finger[0], r1: B.r.finger[1] }, { a: H.thumb[0], b: H.thumb[1], r0: 1.5, r1: 1.2 }];
        parts.push({ key: 'hand' + i, caps: hc, depth: hc.reduce((m, c) => m + c.a[2] + c.b[2], 0) / 6, body: true, hand: A,
          draw: L => { for (const c of hc) fill(L, capsule(pic(c.a), pic(c.b), c.r0 * sc, c.r1 * sc), look.skin, hid, skinO); },
          prims: () => { cap(hc[0].a, hc[0].b, hc[0].r0, hc[0].r1, hid, 2, true); cap(hc[1].a, hc[1].b, hc[1].r0, hc[1].r1, hid, 1.5, true); } });
      });
      // the held prop
      if (G.prop) {
        const Pp = G.prop, pid = idOf('prop');
        if (Pp.draw) parts.push({ key: 'prop', caps: [{ a: Pp.c, b: Pp.c, r0: Pp.r || 4, r1: Pp.r || 4 }], depth: Pp.c[2], body: true, draw: L => Pp.draw(L, { ...Pp, pic, dep, sc }), prims: () => {} });
        else {
          const r = Pp.r, h = Pp.h, c0 = add(Pp.c, [0, -h / 2, 0]), c1 = add(Pp.c, [0, h / 2, 0]), hd = frame(Pp.yaw).dir([Math.cos((Pp.handle ?? 180) * DEG), 0, Math.sin((Pp.handle ?? 180) * DEG)]), hc = add(Pp.c, mul(hd, r + 1.6));
          const handleIn = hd[2] > -0.15 || Math.abs(hd[0]) * (r + 1.6) > r * 0.9;
          const handle = L => {
            if (!handleIn) return;
            const p = pic(hc), rx = Math.max(0.35, Math.abs(hd[0]) * 2.4) * sc, g = L.alb;
            g.save(); g.strokeStyle = Pp.color; g.lineWidth = 1.1 * sc; g.beginPath(); g.ellipse(p[0], p[1] - 0.4 * sc, rx, 3 * sc, 0, 0, TAU); g.stroke(); g.restore();
          };
          parts.push({ key: 'prop', caps: [{ a: c0, b: c1, r0: r, r1: r }], depth: Pp.c[2], body: true,
            draw: L => {
              if (hd[2] < 0) handle(L);
              const a = pic(c0), b = pic(c1), path = new P2();
              path.moveTo(a[0] - r * sc, a[1]); path.lineTo(a[0] + r * sc, a[1]); path.lineTo(b[0] + r * sc, b[1] - 0.6 * sc);
              path.quadraticCurveTo(b[0] + r * sc, b[1] + 0.4 * sc, b[0] + r * sc - 0.8 * sc, b[1] + 0.4 * sc); path.lineTo(b[0] - r * sc + 0.8 * sc, b[1] + 0.4 * sc);
              path.quadraticCurveTo(b[0] - r * sc, b[1] + 0.4 * sc, b[0] - r * sc, b[1] - 0.6 * sc); path.closePath();
              fill(L, path, Pp.color, pid, { spec: 0.3, loose: 0.3 });
              if (hd[2] >= 0) handle(L);
            },
            prims: () => cap(add(c0, [0, 1, 0]), add(c1, [0, -1, 0]), r, r, pid, 1) });
        }
      }
      // the chair
      if (G.chair) {
        const C = G.chair, CC = { ...CHAIR, ...((o.chair && o.chair.colors) || {}) }, cid = idOf('chair'), bid = idOf('base');
        const mean = pts => pts.reduce((m, p) => add(m, p), [0, 0, 0]).map(v => v / pts.length);
        const slab = (key, pts, rad, k) => { const m = mean(pts); parts.push({ key, caps: [], depth: m[2], draw: L => fill(L, hull(pts.map(pic), rad * sc), CC.fabric, cid, { loose: 0.55 }), prims: () => cap(add(m, [0, -0.01, 0]), m, k, k, cid, 4) }); };
        slab('cushion', C.cushion, 2.5, 6);
        slab('backrest', C.backrest, 3, 6);
        const bar = (key, a, b, r0, r1, col, id, spec, k = 1) => parts.push({ key, caps: [], depth: (a[2] + b[2]) / 2, draw: L => fill(L, capsule(pic(a), pic(b), r0 * sc, r1 * sc), col, id, { spec, loose: 0.4 }), prims: () => cap(a, b, r0, r1, id, k) });
        bar('stem', C.stem[0], C.stem[1], 1.8, 1.8, CC.base, bid, 0.4);
        bar('post', C.post[0], add(C.post[0], mul(sub(C.post[1], C.post[0]), 0.45)), 2.6, 2.6, CC.base, bid, 0.4);
        bar('lift', C.post[0], C.post[1], 1.4, 1.4, CC.steel, bid, 0.7);
        C.legs.forEach((l, k) => { bar('leg' + k, l.a, l.b, 1.7, 1.2, CC.base, bid, 0.5); bar('caster' + k, l.caster, l.caster, 2.5, 2.5, CC.caster, bid, 0.4); });
      }

      // ---------- the depth test against the shirt ----------
      // The shirt's front surface on a grid of cells, from its rings; a body part is hidden where the shirt is nearer.
      const cell = o.grid ?? 0.35;
      let gx0 = 1e9, gy0 = 1e9, gx1 = -1e9, gy1 = -1e9;
      for (const R of G.rings) for (const p of R.pts) { gx0 = Math.min(gx0, p[0]); gx1 = Math.max(gx1, p[0]); gy0 = Math.min(gy0, p[1]); gy1 = Math.max(gy1, p[1]); }
      gx0 -= 2; gy0 -= 2; gx1 += 2; gy1 += 2;
      const nx = Math.ceil((gx1 - gx0) / cell) + 1, ny = Math.ceil((gy1 - gy0) / cell) + 1, TD = new Float32Array(nx * ny).fill(-1e9);
      for (let k = 0; k + 1 < G.rings.length; k++) {
        const A = G.rings[k].pts, Bq = G.rings[k + 1].pts, n = A.length;
        for (let i = 0; i < n; i++) {
          // each patch of the shirt between two rings, filled in finely enough to leave no gaps
          const p00 = A[i], p01 = A[(i + 1) % n], p10 = Bq[i];
          const ux = p01[0] - p00[0], uy = p01[1] - p00[1], uz = p01[2] - p00[2], vx = p10[0] - p00[0], vy = p10[1] - p00[1], vz = p10[2] - p00[2];
          const steps = Math.max(1, Math.ceil(Math.max(Math.abs(ux), Math.abs(uy), Math.abs(vx), Math.abs(vy)) / (cell * 0.7)));
          for (let a = 0; a <= steps; a++) for (let b = 0; b <= steps; b++) {
            const u = a / steps, v = b / steps, qx = p00[0] + ux * u + vx * v, qy = p00[1] + uy * u + vy * v, qz = p00[2] + uz * u + vz * v;
            const ci = Math.round((qx - gx0) / cell), cj = Math.round((qy - gy0) / cell), at = cj * nx + ci;
            if (ci >= 0 && cj >= 0 && ci < nx && cj < ny && qz > TD[at]) TD[at] = qz;
          }
        }
      }
      // a part's front surface at a point of the picture, from samples along its capsules
      const samples = caps => {
        const S = [];
        for (const c of caps) for (let k = 0; k <= 12; k++) { const t = k / 12; S.push(c.a[0] + (c.b[0] - c.a[0]) * t, c.a[1] + (c.b[1] - c.a[1]) * t, c.a[2] + (c.b[2] - c.a[2]) * t, lerp(c.r0, c.r1, t)); }
        return S;
      };
      const front = (S, x, y) => {
        let best = -1e9;
        for (let i = 0; i < S.length; i += 4) { const dx = x - S[i], dy = y - S[i + 1], r = S[i + 3], d2 = dx * dx + dy * dy; if (d2 < r * r) { const h = S[i + 2] + Math.sqrt(r * r - d2); if (h > best) best = h; } }
        return best;
      };
      // a mask of cells as a path: its runs on each row as rectangles, clockwise or not
      const maskPath = (M, path, ccw) => {
        for (let j = 0; j < ny; j++) {
          let i = 0;
          while (i < nx) {
            if (!M[j * nx + i]) { i++; continue; }
            let e = i; while (e < nx && M[j * nx + e]) e++;
            const a = pic([gx0 + (i - 0.5) * cell, gy0 + (j - 0.5) * cell]), b = pic([gx0 + (e - 0.5) * cell, gy0 + (j + 0.5) * cell]);
            if (ccw) { path.moveTo(a[0], a[1]); path.lineTo(a[0], b[1]); path.lineTo(b[0], b[1]); path.lineTo(b[0], a[1]); path.closePath(); }
            else path.rect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
            i = e;
          }
        }
        return path;
      };
      const grow = (M, by) => {
        const out = new Uint8Array(M.length);
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
          let v = by > 0 ? 0 : 1;
          for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
            const ii = i + di, jj = j + dj, m = ii >= 0 && jj >= 0 && ii < nx && jj < ny ? M[jj * nx + ii] : 0;
            if (by > 0 && m) v = 1; if (by < 0 && !m) v = 0;
          }
          out[j * nx + i] = v;
        }
        return out;
      };
      for (const p of parts) {
        // the shirt's hem lies over the lap: seated legs that come toward the viewer go in front of it, the rest behind
        if (p.leg) { p.place = G.seated && p.key !== 'seat' && p.depth > G.H[2] ? 'front' : 'back'; continue; }
        if (!p.body || !p.caps.length) { p.place = p.depth < G.H[2] ? 'back' : 'front'; continue; }
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (const c of p.caps) for (const [q, r] of [[c.a, c.r0], [c.b, c.r1]]) { x0 = Math.min(x0, q[0] - r); x1 = Math.max(x1, q[0] + r); y0 = Math.min(y0, q[1] - r); y1 = Math.max(y1, q[1] + r); }
        const i0 = Math.max(0, Math.floor((x0 - gx0) / cell)), i1 = Math.min(nx - 1, Math.ceil((x1 - gx0) / cell)), j0 = Math.max(0, Math.floor((y0 - gy0) / cell)), j1 = Math.min(ny - 1, Math.ceil((y1 - gy0) / cell));
        const hid = new Uint8Array(nx * ny), fr = new Uint8Array(nx * ny), SM = samples(p.caps);
        let nh = 0, nf = 0;
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const td = TD[j * nx + i];
          if (td < -1e8) continue;
          const d = front(SM, gx0 + i * cell, gy0 + j * cell);
          if (d < -1e8) continue;
          if (td > d + 0.2) { hid[j * nx + i] = 1; nh++; } else { fr[j * nx + i] = 1; nf++; }
        }
        if (!nh) p.place = nf ? 'front' : p.depth < G.H[2] ? 'back' : 'front';
        else if (!nf) p.place = 'back';
        else if (nh >= nf) { p.place = 'back'; p.redraw = maskPath(grow(fr, 1), new P2(), false); p.rule = 'nonzero'; }
        else {
          const path = new P2(), ex = pic([gx0 - 50, gy0 - 50]), ey = pic([gx1 + 50, gy1 + 50]);
          path.rect(Math.min(ex[0], ey[0]) - 1e4, Math.min(ex[1], ey[1]) - 1e4, 3e4, 3e4);
          p.place = 'front'; p.clip = maskPath(grow(hid, -1), path, true); p.rule = 'nonzero';
        }
      }
      // the hands round a held prop, beside it with it: the near hand in front, the far one behind once the
      // figure has turned more than about 40 degrees from facing the viewer
      if (G.prop) {
        const prop = parts.find(p => p.key === 'prop'), sn = Math.sin(G.prop.yaw * DEG), cs = Math.cos(G.prop.yaw * DEG);
        for (const p of parts) if (p.hand && p.hand.kind === 'hold') {
          p.depth = prop.depth + (p.hand.s * sn > -0.62 || cs > 0.78 ? 0.01 : -0.01);
          p.place = prop.place; delete p.clip; delete p.redraw;
        }
      }

      // ---------- in order: far parts, the head, the shirt, near parts ----------
      const ctxs = [Ly.alb, Ly.dat].concat(Ly.loose ? [Ly.loose] : []);
      const clipped = (path, rule, fn) => { for (const c of ctxs) { c.save(); c.clip(path, rule); } try { fn(); } finally { for (const c of ctxs) c.restore(); } };
      const byDepth = (a, b) => a.depth - b.depth;
      for (const p of parts.filter(p => p.place === 'back').sort(byDepth)) { p.draw(Ly); p.prims(); }
      // the head and hair, the head's frame put at the ear and nodding with the lean
      const ear = G.ear, eP = pic(ear), hs = B.head * sc, hy = Y.head, pitch = (G.lean + (o.nod || 0)) * Math.sin(hy * DEG);
      const J = [-1.2 * Math.sin(hy * DEG) * hs, 10 * hs], cP = Math.cos(pitch), sP = Math.sin(pitch);
      const headTo = p => { const d = sub(p, J); return [eP[0] + J[0] + d[0] * cP - d[1] * sP, eP[1] + J[1] + d[0] * sP + d[1] * cP]; };
      let face = null;
      if (FC) {
        for (const c of ctxs) { c.save(); c.translate(eP[0], eP[1]); c.translate(J[0], J[1]); c.rotate(pitch); c.translate(-J[0], -J[1]); }
        const HL = { alb: Ly.alb, dat: Ly.dat, loose: Ly.loose, prims: Ly.prims, headTo };
        try {
          face = FC.head(HL, look, o.face || {}, { yaw: hy, s: hs, id: idOf('head'), z: dep(ear), prop: o.prop || FC.PROPS.he, neck: B.neck, light: o.light });
          if (o.hair !== false) FC.hair(HL, look, o.hair || 'short', { yaw: hy, s: hs, id: idOf('hair'), z: dep(ear), prop: o.prop || FC.PROPS.he });
        } finally { for (const c of ctxs) c.restore(); }
      }
      // the shirt: each ring's outermost points on either side, the neck showing above the collar's near half
      const Lp = [], Rp = [];
      for (const R of G.rings) {
        let mn = R.pts[0], mx = R.pts[0];
        for (const p of R.pts) { if (p[0] < mn[0]) mn = p; if (p[0] > mx[0]) mx = p; }
        Lp.push(pic(mn)); Rp.push(pic(mx));
      }
      const shirt = new P2();
      shirt.moveTo(Lp[0][0], Lp[0][1]); for (const p of Rp) shirt.lineTo(p[0], p[1]); for (const p of Lp.slice().reverse()) shirt.lineTo(p[0], p[1]); shirt.closePath();
      const cm = G.collar.slice(0, 48), iMax = cm.reduce((m, p, i) => (p[2] > cm[m][2] ? i : m), 0), frontArc = [];
      for (let j = -12; j <= 12; j++) frontArc.push(pic(cm[(iMax + j + 48) % 48]));
      const neckHole = new P2();
      neckHole.rect(-1e5, -1e5, 2e5, 2e5);
      neckHole.moveTo(frontArc[0][0], -1e5); frontArc.forEach(p => neckHole.lineTo(p[0], p[1])); neckHole.lineTo(frontArc[frontArc.length - 1][0], -1e5); neckHole.closePath();
      const shid = idOf('shirt');
      clipped(neckHole, 'evenodd', () => fill(Ly, shirt, cotton, shid, { loose: 0.9 }));
      {
        const g = Ly.alb;
        g.save(); g.clip(shirt); g.lineCap = 'round'; g.strokeStyle = look.collar || 'rgba(205,195,175,0.9)'; g.lineWidth = 0.9 * sc;
        g.beginPath(); frontArc.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke();
        // the hem's fold
        g.strokeStyle = 'rgba(90,90,100,0.25)'; g.lineWidth = 0.5 * sc; g.beginPath();
        const hemR = G.rings[G.rings.length - 4].pts, side = hemR.filter(p => p[2] > G.H[2] - 2);
        side.sort((a, b) => a[0] - b[0]); side.forEach((p, i) => { const q = pic(p); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.stroke();
        g.restore();
      }
      // the shirt's solids: the two halves of the chest and back, side by side, and the shoulders across the top
      for (const s of [-1, 1]) cap(G.torsoPt([0, -44, s * 4.5]), G.torsoPt([0, -2, s * 4.5]), 12.2, 11.8, shid, 8);
      cap(G.torsoPt([-1, -46, -15]), G.torsoPt([-1, -46, 15]), 5.5, 5.5, shid, 5);
      for (const p of parts.filter(p => p.redraw)) clipped(p.redraw, p.rule, () => p.draw(Ly));
      for (const p of parts.filter(p => p.place === 'front').sort(byDepth)) {
        if (p.clip) clipped(p.clip, p.rule, () => p.draw(Ly)); else p.draw(Ly);
        p.prims();
      }
      const out = { parts: parts.map(p => ({ key: p.key, place: p.place, depth: p.depth })), ear: pic(ear), reach: G.reach, held: G.held };
      if (face) { out.eye = headTo(face.eye); out.mouth = headTo(face.mouth); }
      if (G.prop) out.prop = pic(G.prop.c);
      return out;
    }
    return { figure, fill, capsule, hull, pose, FC };
  }

  // ---------- checking ----------
  // Turn.check(o) runs the turn o.turn (Turn.plan's options) over the figure o (Turn.figure's options) at fps and
  // reports, in degrees: wrong, how far a turn via the front passes nearer the back than its ends (or via the back,
  // nearer the front); over, how far the head leads the shoulders or the shoulders the hips past 25; ends, how far
  // the yaws miss from and to. In centimetres: slide, how far a planted foot moves where it swivels; sink and hover, a planted
  // sole under or over the floor; reach, a hand or foot short of its target; held, a hand off the prop; float and
  // sink of the hips over the chair's seat; cut, how far the figure at +-90 is from the profile it cuts to (o.profile,
  // Figure2D's man by default). lead, speed and steps describe the turn.
  function check(o) {
    const T = o.turn, P = plan(T), fps = o.fps || 30, r = { wrong: 0, over: 0, ends: 0, slide: 0, sink: 0, hover: 0, reach: 0, held: 0, float: 0, cut: 0, lead: 0, speed: 0, steps: P.N };
    const lo = Math.min(P.from, P.to), hi = Math.max(P.from, P.to), whole = Math.abs(P.by) >= 360 - 1e-6;
    const y0 = P.at(P.start - 1), y1 = P.at(P.end + 1);
    r.ends = Math.max(...['head', 'shoulders', 'hips'].map(k => Math.max(Math.abs(y0[k] - P.from), Math.abs(y1[k] - P.to))));
    let prev = null, prevYaw = null;
    const n = Math.ceil((P.end - P.start) * fps) + 2;
    for (let i = -1; i <= n; i++) {
      const t = P.start + i / fps, Y = P.at(t), G = pose({ ...o, stand: undefined }, Y);
      for (const k of ['head', 'shoulders', 'hips']) {
        const y = Y[k];
        if (!whole && (y < lo - 1e-6 || y > hi + 1e-6)) r.wrong = Math.max(r.wrong, Math.max(lo - y, y - hi));
        // via the front the face never turns further from the viewer than at the ends; via the back, never nearer
        if (!whole) {
          const c = Math.cos(y * DEG), c0 = Math.cos(P.from * DEG), c1 = Math.cos(P.to * DEG);
          if (P.via === 'back' ? c > Math.max(c0, c1) + 1e-6 : c < Math.min(c0, c1) - 1e-6) r.wrong = Math.max(r.wrong, Math.abs(Math.acos(clamp(c, -1, 1)) - Math.acos(clamp(P.via === 'back' ? Math.max(c0, c1) : Math.min(c0, c1), -1, 1))) / DEG);
        }
      }
      const tw = Math.max(Math.abs(Y.head - Y.shoulders), Math.abs(Y.shoulders - Y.hips));
      r.lead = Math.max(r.lead, tw); r.over = Math.max(r.over, tw - 25);
      if (prevYaw != null) r.speed = Math.max(r.speed, Math.abs(Y.hips - prevYaw) * fps);
      prevYaw = Y.hips;
      r.reach = Math.max(r.reach, G.reach); r.held = Math.max(r.held, G.held);
      if (G.chair) { const d = (G.H[1] + G.B.hipDrop) - G.chair.top; r.float = Math.max(r.float, -d); r.sink = Math.max(r.sink, d); }
      if (!G.seated) {
        G.legs.forEach((L, k) => {
          const f = Y.feet && Y.feet[k];
          if (!f || !f.planted) return;
          r.sink = Math.max(r.sink, L.sole); r.hover = Math.max(r.hover, -L.sole);
          if (prev && prev[k] && prev[k].planted) r.slide = Math.max(r.slide, Math.hypot(L.ball[0] - prev[k].ball[0], L.ball[2] - prev[k].ball[2]));
        });
        prev = G.legs.map((L, k) => ({ ball: L.ball, planted: Y.feet && Y.feet[k] ? Y.feet[k].planted : true }));
      }
      // at a profile, the chest, the near shoulder and the ear against the profile figure's
      const side = Math.abs(wrap(Y.shoulders - 90)) < 0.5 ? 1 : Math.abs(wrap(Y.shoulders + 90)) < 0.5 ? -1 : 0;
      if (side && Math.abs(wrap(Y.head - Y.shoulders)) < 0.5) {
        const ref = o.profile || PROFILE, ring = G.rings.reduce((m, R) => (Math.abs(R.h - 36) < Math.abs(m.h - 36) ? R : m)), xs = ring.pts.map(q => q[0]);
        const fx = side > 0 ? Math.max(...xs) : Math.min(...xs), bx = side > 0 ? Math.min(...xs) : Math.max(...xs);
        const at2 = q => G.shL([q[0], q[1], 0]), sh = G.shL([G.B.sh[0], G.B.sh[1], side * G.B.sh[2]]), rs = at2(ref.shoulder), re = at2(ref.ear);
        r.cut = Math.max(r.cut, Math.abs(fx - at2([ref.chest[0], -ring.h])[0]), Math.abs(bx - at2([ref.chest[1], -ring.h])[0]),
          Math.hypot(sh[0] - rs[0], sh[1] - rs[1]), Math.hypot(G.ear[0] - re[0], G.ear[1] - re[1]));
      }
    }
    for (const k in r) r[k] = +r[k].toFixed(2);
    return r;
  }

  return { plan, at, project, frame, pose, create, check, BODY, TORSO, PROFILE, ID, LOOK, EASE, PROPS };
});
