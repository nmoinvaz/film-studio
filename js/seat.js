// Seat: sitting a side-view figure on a chair, bench, stool, bed, bike or the floor. Give it where the seat's top
// surface and front edge are and where the floor is. It rests the hips on the seat (not floating above it or sunk
// into it) and solves each leg as a two-bone chain so the feet land on the floor, or hang when the seat is too high.
// Guessing a hip height by eye is what makes seated figures look wrong, so pose every seated figure through this.
//
// Units are the figure's own, y down, x forward (the way the figure faces). Put the figure's origin at the seat's
// front edge on the floor, so seat = { top: -(seat height), edge: 0, floor: 0 }, and draw the figure there.
//
//   const S = Seat.sit({ thigh: 43, shin: 42, hipDrop: 9, ankle: 5 }, { top: -45, edge: 0, floor: 0 });
//   // S.hip, S.knees, S.ankles are joints; S.legs are [thigh angle, knee bend] pairs measured from straight down,
//   // + forward (the convention of the ink and charcoal films' figures); S.lap is where hands rest on the thighs
//   draw(figure, { seated: true, seat: -S.hip[1], dx: S.hip[0], legs: S.legs, arms: [{ to: S.lap }, ...] });
//
// A standing figure's feet are at y = 0; a seated one's hip joint sits hipDrop above the seat top (about the
// thickness of the thigh). Seat.check reports how far a solved pose misses the seat and the floor, in units.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Seat = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // a two-bone leg from the hip to an ankle target, the knee bending forward (toward +x); if the target is out of
  // reach, the leg points straight at it
  function leg(hip, target, thigh, shin) {
    const dx = target[0] - hip[0], dy = target[1] - hip[1], d = Math.hypot(dx, dy) || 1e-6;
    const reach = Math.min(d, (thigh + shin) * 0.9999), base = Math.atan2(dy, dx);
    const cosA = clamp((thigh * thigh + reach * reach - shin * shin) / (2 * thigh * reach), -1, 1);
    const a = base - Math.acos(cosA);
    const knee = [hip[0] + Math.cos(a) * thigh, hip[1] + Math.sin(a) * thigh];
    const sa = Math.atan2(target[1] - knee[1], target[0] - knee[0]);
    const ankle = d > thigh + shin ? [knee[0] + Math.cos(sa) * shin, knee[1] + Math.sin(sa) * shin] : target.slice();
    return { knee, ankle, reached: d <= thigh + shin };
  }
  // joint points to [thigh angle, knee bend], angles from straight down, + forward
  function angles(hip, knee, ankle) {
    const ta = Math.atan2(knee[0] - hip[0], knee[1] - hip[1]), sa = Math.atan2(ankle[0] - knee[0], ankle[1] - knee[1]);
    return [ta, ta - sa];
  }

  // body: { thigh, shin, hipDrop (hip joint above the seat surface), ankle (ankle joint above the floor),
  //         hipBack (hip joint behind the front edge; default 0.8 of the thigh), hipSpread (the two hips apart in x) }
  // seat: { top, edge, floor } as above
  // o: { reach (feet forward of straight-under-the-knee, in units; negative tucks them under the seat),
  //      spread (front foot ahead of the back one), feet ([x, y] to plant the feet somewhere else, like bike pegs),
  //      back (override of hipBack), dangle (let the feet hang even if they could reach the floor) }
  function sit(body, seat, o = {}) {
    const { thigh, shin } = body, drop = body.hipDrop ?? thigh * 0.2, ankleUp = body.ankle ?? 5;
    const back = o.back ?? body.hipBack ?? thigh * 0.8, hs = (body.hipSpread ?? 3) / 2;
    const hip = [seat.edge - back, seat.top - drop];
    const floorY = (o.feet ? o.feet[1] : seat.floor) - ankleUp;
    const out = { hip, knees: [], ankles: [], legs: [], dangling: false };
    [-1, 1].forEach((side, i) => {
      const h = [hip[0] + side * hs, hip[1]];
      let target;
      if (o.feet) target = [o.feet[0] + (i ? (o.spread ?? 0) : 0), floorY];
      else target = [h[0] + thigh * 0.97 + (o.reach ?? 0) + (i ? (o.spread ?? 4) : 0), floorY];
      let L;
      // the feet hang only when the floor is further below the hip than the leg is long; a target that is merely
      // too far forward gets a straight leg pointing at it
      if (o.dangle || target[1] - h[1] > (thigh + shin) * 0.985) {
        // too high for the feet to reach: the thigh along the seat and the shin hanging, swung a little forward
        const knee = [h[0] + thigh * 0.98, h[1] + thigh * 0.18];
        const sw = (o.swing ?? 0.15) + (i ? 0.08 : 0);
        L = { knee, ankle: [knee[0] + Math.sin(sw) * shin, knee[1] + Math.cos(sw) * shin], reached: false };
        out.dangling = true;
      } else L = leg(h, target, thigh, shin);
      out.knees.push(L.knee);
      out.ankles.push(L.ankle);
      out.legs.push(angles(h, L.knee, L.ankle));
    });
    // where hands rest: on top of the thighs, about two thirds of the way to the knees
    const k = out.knees[1];
    out.lap = [hip[0] + (k[0] - hip[0]) * 0.65, hip[1] + (k[1] - hip[1]) * 0.65 - drop];
    out.knee = k;
    out.seat = -hip[1];
    out.dx = hip[0];
    return out;
  }
  // sitting on the floor itself (or a mattress, the bed of a truck, a step): the seat top is the floor, and the
  // knees come up; o.knees 0 (legs out) .. 1 (hugged to the chest)
  function floor(body, y = 0, o = {}) {
    const k = clamp(o.knees ?? 0.8, 0, 1), L = (body.thigh + body.shin) * 0.97 - 6;
    const D = L * (1 - k) + body.thigh * 0.5 * k;
    return sit(body, { top: y, edge: 0, floor: y }, { back: 0, spread: 3, ...o, reach: D - body.thigh * 0.97 });
  }
  // how far a pose misses: sink (> 0 when the hips are sunk into the seat), float (> 0 when they hover above it),
  // feet (how far the lowest ankle is from its floor, + below), overhang (the knee behind the front edge)
  function check(S, body, seat) {
    const drop = body.hipDrop ?? body.thigh * 0.2, bottom = S.hip[1] + drop;
    const lowest = Math.max(...S.ankles.map(a => a[1])) + (body.ankle ?? 5);
    return {
      sink: +(bottom - seat.top).toFixed(2) > 0 ? +(bottom - seat.top).toFixed(2) : 0,
      float: +(seat.top - bottom).toFixed(2) > 0 ? +(seat.top - bottom).toFixed(2) : 0,
      feet: S.dangling ? 0 : +(lowest - seat.floor).toFixed(2),
      overhang: +(seat.edge - S.knee[0]).toFixed(2) > 0 ? +(seat.edge - S.knee[0]).toFixed(2) : 0,
    };
  }

  // ---------- sitting down and standing up ----------
  // Each move is a pure function of u, 0 at its start and 1 at its end. Inside, it is keys in seconds for the hip,
  // the lean and the head, steps for the feet and holds for the hands, eased through monotone cubics so nothing
  // overshoots a key or changes speed in a jump. The legs are solved to the planted feet every frame.
  const lerp = (a, b, u) => a + (b - a) * u;
  const lerp2 = (p, q, u) => [lerp(p[0], q[0], u), lerp(p[1], q[1], u)];
  const smoother = u => { u = clamp(u, 0, 1); return u * u * u * (u * (u * 6 - 15) + 10); };
  const rot = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];
  const add = (p, q) => [p[0] + q[0], p[1] + q[1]];

  // bone lengths, with People's proportions for any a body leaves out
  function dims(body) {
    const thigh = body.thigh, shin = body.shin;
    return {
      thigh, shin, L: thigh + shin, drop: body.hipDrop ?? thigh * 0.2, ankle: body.ankle ?? 5, hs: (body.hipSpread ?? 3) / 2,
      torso: body.torso ?? thigh * 1.25, up: body.up ?? thigh * 0.68, fore: body.fore ?? thigh * 0.63, head: body.head ?? 1,
      thick: body.thick ?? thigh * 0.16, foot: body.foot ?? 21, hand: body.hand ?? 3, finger: body.finger ?? 12,
    };
  }
  // how hard the move is for him: 0 young and fresh .. 1 old or worn out. It slows him, leans him further and puts
  // his hands to work.
  const effort = o => clamp(o.effort ?? Math.max(o.age ?? 0, (o.tired ?? 0) * 0.85), 0, 1);

  // a monotone cubic through keys [[t, v, still], ...], flat at both ends, at still keys and wherever the motion turns
  function spline(K, t) {
    const n = K.length;
    if (n === 1 || t <= K[0][0]) return K[0][1];
    if (t >= K[n - 1][0]) return K[n - 1][1];
    let i = 0;
    while (t > K[i + 1][0]) i++;
    const d = j => (K[j + 1][1] - K[j][1]) / (K[j + 1][0] - K[j][0]);
    const tan = j => {
      if (j === 0 || j === n - 1 || K[j][2]) return 0;
      const a = d(j - 1), b = d(j), h0 = K[j][0] - K[j - 1][0], h1 = K[j + 1][0] - K[j][0];
      return a * b <= 0 ? 0 : 3 * (h0 + h1) / ((2 * h1 + h0) / a + (h1 + 2 * h0) / b);
    };
    const h = K[i + 1][0] - K[i][0], s = (t - K[i][0]) / h, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * K[i][1] + (s3 - 2 * s2 + s) * tan(i) * h + (3 * s2 - 2 * s3) * K[i + 1][1] + (s3 - s2) * tan(i + 1) * h;
  }
  // one channel of a move's keys, [[t, value], ...], from the keys that set it
  function chan(keys, name) {
    const K = [];
    for (const k of keys) {
      if (!k || k[name] == null) continue;
      if (K.length && k.t <= K[K.length - 1][0] + 1e-6) K[K.length - 1] = [K[K.length - 1][0], k[name], !!k.still];
      else K.push([k.t, k[name], !!k.still]);
    }
    return K;
  }
  // a foot resting at F.at ([x, y] of the ankle) that steps elsewhere: F.steps [{ t0, t1, to, lift, hang, toe }]. It
  // rises by lift mid-step and sets down softly. F.hang, or a step's hang, leaves it hanging in the air rather than
  // planted; toe is how far its toes point down at the end of the step (up on the balls of the feet, or hanging).
  function footAt(F, t) {
    let p = F.at, hang = !!F.hang, toe = F.toe ?? (hang ? 0.4 : 0);
    for (const s of F.steps) {
      if (t <= s.t0) break;
      const toe1 = s.toe ?? (s.hang ? 0.4 : 0);
      if (t < s.t1) {
        const v = (t - s.t0) / (s.t1 - s.t0), w = Math.sin(Math.PI * v), up = (s.lift ?? 3) * w * w, q = lerp2(p, s.to, smoother(v));
        return { p: [q[0], q[1] - up], up, planted: false, toe: lerp(toe, toe1, smoother(v)) + 0.08 * up };
      }
      p = s.to;
      hang = !!s.hang;
      toe = toe1;
    }
    return { p, up: 0, planted: !hang, toe };
  }
  // a hand's holds [{ t0, t1, at(C), hand, touch }] in time order. Between two holds it moves from one to the next.
  function handAt(H, t, C) {
    let j = 0;
    while (j < H.length - 1 && t > H[j].t1) j++;
    const h = H[j];
    if (t >= h.t0 || j === 0) { const on = t >= h.t0 && t <= h.t1 && h.touch; return { to: h.at(C), hand: h.hand, touch: on ? h.touch : null, contact: on && h.contact ? h.contact : null }; }
    const p = H[j - 1], v = smoother((t - p.t1) / (h.t0 - p.t1));
    return { to: lerp2(p.at(C), h.at(C), v), hand: v < 0.5 ? p.hand : h.hand, touch: null };
  }

  // People's shoulders for a hip and lean: the neck point, each arm's own a little below it, the head and the nose
  function upper(D, hip, lean, tilt = 0) {
    const sh = add(hip, rot([0, -D.torso], lean));
    const head = add(sh, rot([3, -18 * D.head], lean + tilt * 0.3));
    return { sh, arm: [add(sh, rot([-2.5, 3], lean)), add(sh, rot([1.5, 3], lean))], head, nose: add(head, rot([10.5 * D.head, 1.5 * D.head], lean + tilt * 0.8)) };
  }
  // both legs from the hip to the ankles, knees forward
  function legsTo(D, hip, ankles) {
    const out = { hips: [], knees: [], ankles: [], legs: [] };
    ankles.forEach((a, i) => {
      const h = [hip[0] + (i ? D.hs : -D.hs), hip[1]], L = leg(h, a, D.thigh, D.shin);
      out.hips.push(h);
      out.knees.push(L.knee);
      out.ankles.push(L.ankle);
      out.legs.push(angles(h, L.knee, L.ankle));
    });
    return out;
  }
  // standing over feet at xs, the hips over their middle at Ground.stand's height for that spread
  function standHip(D, xs, fy) {
    const sp = Math.abs(xs[1] - xs[0]);
    return [(xs[0] + xs[1]) / 2, fy - Math.sqrt(Math.max(0, D.L * D.L - (sp / 2) ** 2)) * 0.995];
  }
  // a crouch over feet centred on cx, with Ground.crouch's numbers: k 0 standing tall .. 1 a full squat
  const crouchHip = (D, cx, fy, k) => [cx - lerp(2, D.thigh * 0.55, k), fy - D.L * lerp(0.97, 0.42, k)];
  const crouchLean = k => lerp(0.04, 0.55, k);
  // where a foot goes when it is drawn back under the knee, the shin sloping back by sa: the ankle's x
  function tuckX(D, hip, fy, sa) {
    const ky = fy - D.shin * Math.cos(sa), dy = ky - hip[1];
    return hip[0] + Math.sqrt(Math.max(0, D.thigh * D.thigh - dy * dy)) - D.shin * Math.sin(sa);
  }
  // an arm's hand from its shoulder, swung s from straight down with the elbow bent b (People's arm angles)
  const fk = (D, s, b) => [D.up * Math.sin(s) + D.fore * Math.sin(s + b), D.up * Math.cos(s) + D.fore * Math.cos(s + b)];
  const reachOf = D => (D.up + D.fore) * 0.97;

  // where hands go, each a function of this frame's body C
  const HAND = {
    // hanging at the side as People's standing arms do
    hang: i => C => add(C.arm[i], fk(C.D, i ? 0.08 : -0.08, i ? 0.25 : 0.2)),
    // the arm swung s from straight down, the elbow bent b
    swing: (i, s, b) => C => add(C.arm[i], fk(C.D, s, b)),
    // resting on the lap at Seat.sit's lap point, or as far up the thighs toward it as the hand can reach
    lap: (i, off) => C => {
      const k = C.knees[1], o = [C.hip[0] + off[0], C.hip[1] - C.D.drop + off[1]], d = [k[0] - C.hip[0], k[1] - C.hip[1]];
      return along2(o, d, C.arm[i], reachOf(C.D), 0.65, 0.2);
    },
    // pressed flat on top of a thigh, f of the way from the hip to the knee (f may be a function of time); the hand
    // slides along the thigh as far as it must to stay within reach of the shoulder
    thigh: (i, f) => C => {
      const h = C.hips[i], k = C.knees[i], d = [k[0] - h[0], k[1] - h[1]], l = Math.hypot(d[0], d[1]) || 1, up = C.D.thick * 0.85 + C.D.hand;
      return along2([h[0] + d[1] / l * up, h[1] - d[0] / l * up], d, C.arm[i], reachOf(C.D), typeof f === 'function' ? f(C.t) : f, 0.1);
    },
    // cupped over the top of a knee
    knee: i => C => { const k = C.knees[i]; return [k[0] - 1, k[1] - C.D.thick * 0.8 - C.D.hand]; },
  };
  // the point o + d v on a line, with v as near f as keeps it within reach R of the shoulder s (and no less than lo)
  function along2(o, d, s, R, f, lo) {
    const w = [o[0] - s[0], o[1] - s[1]], a = d[0] * d[0] + d[1] * d[1] || 1e-9, b = 2 * (w[0] * d[0] + w[1] * d[1]), c = w[0] * w[0] + w[1] * w[1] - R * R, q = b * b - 4 * a * c;
    const v = clamp(q >= 0 ? softMax(softMin(f, (-b + Math.sqrt(q)) / (2 * a)), (-b - Math.sqrt(q)) / (2 * a)) : -b / (2 * a), lo, 1);
    return [o[0] + d[0] * v, o[1] + d[1] * v];
  }
  // min and max with the corner rounded, so a hand that meets the end of its reach slows into it
  const softMin = (a, b, k = 0.08) => (a + b - Math.sqrt((a - b) * (a - b) + k * k)) / 2, softMax = (a, b, k = 0.08) => (a + b + Math.sqrt((a - b) * (a - b) + k * k)) / 2;
  const hold = (t0, t1, at, hand = 'relaxed', touch = null) => ({ t0, t1, at, hand, touch });
  // a hold on something fixed and level (a seat, an armrest, the floor) at height y between xa and xb. Once the keys
  // are known it takes the place nearest x that the hand can reach over the first part of the hold, and the hold is
  // trimmed to the time the hand can really reach it.
  const fixed = (D, i, top, xa, xb, x, t0, t1, hand, touch) => Object.assign(hold(t0, t1, null, hand, touch), {
    place: (M, h) => {
      const R = reachOf(D), sh = t => upper(D, hipAt(M, t), spline(M.lean, t)).arm[i];
      // the hand is drawn in line with the forearm: flat, the wrist rests a palm's thickness above the surface;
      // straight down, it stands a hand's length above so the fingertips touch
      const s0 = sh(h.t0), dx0 = x - s0[0], dy0 = top - s0[1], y = top - D.hand - (D.finger - D.hand) * Math.abs(dy0) / (Math.hypot(dx0, dy0) || 1);
      h.contact = null;
      const span = t => { const s = sh(t), dy = y - s[1]; if (Math.abs(dy) >= R) return null; const w = Math.sqrt(R * R - dy * dy); return [s[0] - w, s[0] + w]; };
      let lo = xa, hi = xb, p = null;
      for (const t of [h.t0, lerp(h.t0, h.t1, 0.2), lerp(h.t0, h.t1, 0.4)]) {
        const w = span(t);
        if (!w || Math.max(lo, w[0]) > Math.min(hi, w[1])) break;
        lo = Math.max(lo, w[0]); hi = Math.min(hi, w[1]);
        p = [clamp(x, lo, hi), y];
      }
      if (!p) { const s = sh(h.t0); p = [clamp(s[0], xa, xb), y]; }
      const ok = t => { const s = sh(t); return Math.hypot(p[0] - s[0], p[1] - s[1]) <= (D.up + D.fore) * 0.99; }, n = 24;
      let a = null, b = null;
      for (let k = 0; k <= n; k++) { const t = lerp(h.t0, h.t1, k / n); if (ok(t)) { if (a == null) a = t; b = t; } else if (a != null) break; }
      if (a == null) h.touch = null;
      else { h.t0 = a; h.t1 = b; }
      h.contact = [p[0], top];
      return p;
    },
  });

  // the hip along a cubic Bezier from p[0] to p[3] between t0 and t1, starting and stopping without a jolt
  function along(path, t) {
    const s = smoother((t - path.t0) / (path.t1 - path.t0)), r = 1 - s, [a, b, c, d] = path.p;
    return [0, 1].map(j => r * r * r * a[j] + 3 * r * r * s * b[j] + 3 * r * s * s * c[j] + s * s * s * d[j]);
  }
  const hipAt = (M, t) => { const w = M.paths.find(p => t > p.t0 && t < p.t1); return clear(M, w ? along(w, t) : [spline(M.hx, t), spline(M.hy, t)]); };
  // keeps the seat of the pants (a ball of radius r about the hip) out of the seat's box, easing it round the front
  // corner rather than through it: the hip is pushed out from the box to at least r, smoothly from r + k in
  function clear(M, h) {
    if (!M.box) return h;
    const [x0, x1, y0, y1, r, k] = M.box, n = [clamp(h[0], x0, x1), clamp(h[1], y0, y1)], d = Math.hypot(h[0] - n[0], h[1] - n[1]), x = (d - r) / k;
    if (x >= 1 || d < 1e-6) return h;
    const m = r + k * (x <= -1 ? 0 : (x + 1) * (x + 1) / 4);
    return [n[0] + (h[0] - n[0]) * m / d, n[1] + (h[1] - n[1]) * m / d];
  }

  // a move's pose at time t in seconds, from its keys (hip, lean, tilt, turn), hip paths, feet and hand holds
  function frame(D, M, t) {
    const hip = hipAt(M, t), lean = spline(M.lean, t), tilt = spline(M.tilt, t);
    const F = M.feet.map(f => footAt(f, t)), Lg = legsTo(D, hip, F.map((f, i) => (f.planted ? f.p : within(D, hip, i, f.p))));
    const U = upper(D, hip, lean, tilt), C = { D, t, hip, lean, arm: U.arm, knees: Lg.knees, hips: Lg.hips };
    const hands = M.hands.map(H => handAt(H, t, C)), k = Lg.knees[1];
    let phase = M.phases[M.phases.length - 1][1];
    for (const [t1, name] of M.phases) if (t < t1) { phase = name; break; }
    return {
      phase, secs: M.T, u: clamp(t / M.T, 0, 1),
      // People's and Body3D's pose: seated only places the hip by seat and dx, so the feet stay where they are planted
      seated: true, seat: -hip[1], dx: hip[0], lean, tilt, face: 'rest', turn: M.turn ? spline(M.turn, t) : 0,
      legs: Lg.legs, arms: hands.map(h => ({ to: h.to, bend: 1, hand: h.hand })),
      // Body3D foot angles: soles flat on what they stand on, the toes dropping a little when a foot is lifted or hangs
      feet: Lg.legs.map(([a, b], i) => (a - b) * 0.45 + F[i].toe),
      yaw: 0, side: 0, travel: [0, 0],
      // the joints and what touches what: on (the hips rest on the seat), planted feet and where their ankles rest,
      // what each hand touches ('seat', 'arm', 'floor', 'thigh', 'knee', 'lap' or null) and the point on a seat, armrest or
      // floor its fingers or palm rest on
      hip, knees: Lg.knees, ankles: Lg.ankles, knee: k, shoulder: U.sh, head: U.head, nose: U.nose,
      lap: [hip[0] + (k[0] - hip[0]) * 0.65, hip[1] + (k[1] - hip[1]) * 0.65 - D.drop],
      on: M.on(t), planted: F.map(f => f.planted), rests: F.map(f => (f.planted ? f.p[1] : null)), touch: hands.map(h => h.touch), contact: hands.map(h => h.contact || null),
    };
  }
  // a lifted foot drawn toward the hip as it nears the end of the leg's reach, so the knee never snaps straight
  function within(D, hip, i, p) {
    const h = [hip[0] + (i ? D.hs : -D.hs), hip[1]], d = Math.hypot(p[0] - h[0], p[1] - h[1]), c = D.L * 0.9, w = D.L * 0.07;
    if (d <= c) return p;
    const m = c + w * Math.tanh((d - c) / w);
    return [h[0] + (p[0] - h[0]) * m / d, h[1] + (p[1] - h[1]) * m / d];
  }
  // the lean at which the nose comes over the toes (and past them by `past`), for the moment of lifting off a seat
  function noseOver(D, hip, toes, past = 0) {
    let lo = 0, hi = 1.4;
    for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (upper(D, hip, m, 0.05).nose[0] < toes + past) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  // turns a move's keys into channels, places its fixed holds, and gives the pose at u; the seated end (at 0 or 1)
  // is S, Seat.sit's or Seat.floor's pose, exactly
  function run(D, M, u, S, at) {
    M.paths = M.paths || [];
    M.paths.forEach(p => M.keys.push({ t: p.t0, h: p.p[0], still: true }, { t: p.t1, h: p.p[3], still: true }));
    M.keys = M.keys.filter(Boolean).sort((a, b) => a.t - b.t);
    M.keys.forEach(k => { if (k.h) { k.hx = k.h[0]; k.hy = k.h[1]; } });
    M.hx = chan(M.keys, 'hx'); M.hy = chan(M.keys, 'hy'); M.lean = chan(M.keys, 'lean'); M.tilt = chan(M.keys, 'tilt');
    const turn = chan(M.keys, 'turn');
    M.turn = turn.length ? turn : null;
    M.phases = M.phases.filter(([t1], i, a) => t1 > (i ? a[i - 1][0] : 0) || i === a.length - 1);
    M.hands.forEach(H => H.forEach(h => { if (h.place) { const p = h.place(M, h); h.at = () => p; } }));
    const P = frame(D, M, clamp(u, 0, 1) * M.T);
    if ((at === 1 && u >= 1) || (at === 0 && u <= 0)) Object.assign(P, { hip: S.hip, knees: S.knees, ankles: S.ankles, legs: S.legs, knee: S.knee, lap: S.lap, seat: S.seat, dx: S.dx });
    return P;
  }
  const SIT_ARMS = [[-2, -1], [3, -2]];
  // where the hands take hold of the armrests: near their front ends, or at seat.armX
  const armX = seat => seat.armX ?? seat.edge - 6;

  // sitting down onto a seat from standing in front of it with his back to it. He glances back, the hips go back
  // and down as the chest leans over the knees, the near hand reaches back and finds the seat as he lands, and he
  // settles back into Seat.sit's pose.
  // o: Seat.sit's options for the end pose, and age, tired or effort (0..1); hands ('seat': the near hand back to
  //    the seat, 'arms': both on the armrests, 'thighs': the far hand braced on its thigh, 'none'); glance (false
  //    for none); land (how far forward of his end place the hips touch down, then slide back); lean (the end lean)
  function sitDown(body, seat, u, o = {}) {
    const D = dims(body), e = effort(o), S = sit(body, seat, o), fy = seat.floor - D.ankle;
    if (S.dangling || o.feet) return perch(body, seat, u, o, S, false);
    // he stands with his feet where they end up, unless they end well forward or under the seat; then he stands
    // close to the seat and steps them there as he settles
    const r = o.reach ?? 0, rc = clamp(r, -4, 2), St = rc === r ? S : sit(body, seat, { ...o, reach: rc });
    const A = standHip(D, St.ankles.map(a => a[0]), fy), B = [S.hip[0] + (o.land ?? D.thigh * 0.15), S.hip[1]];
    const g = o.glance === false ? 0 : lerp(0.35, 0.6, e), lw = lerp(1.15, 1.8, e), st = lerp(0.7, 1.05, e) + (St !== S ? 0.5 : 0);
    const Tl = g + lw, T = Tl + st, dx = A[0] - B[0], dy = B[1] - A[1];
    // the hips go back as they start down, and come down onto the seat from above
    const paths = [{ t0: g, t1: Tl, p: [A, [A[0] - dx * 0.4, A[1] + dy * 0.2], [B[0] + dx * 0.1, B[1] - dy * 0.4], B] }];
    const keys = [
      { t: 0, lean: 0.02, tilt: 0, turn: 0 },
      g && { t: g * 0.5, tilt: 0.18, turn: 1 },
      g && { t: g, lean: 0.04, turn: 0.6 },
      { t: g + lw * 0.3, turn: 0, tilt: 0.12 },
      { t: g + lw * 0.68, lean: 0.64 + 0.22 * e },
      { t: Tl, lean: 0.5 + 0.2 * e, tilt: 0.05 },
      { t: Tl + st * 0.55, h: S.hip, lean: 0.12 },
      { t: T, h: S.hip, lean: o.lean ?? -0.02, tilt: 0 },
    ];
    const feet = [0, 1].map(i => ({ at: St.ankles[i], steps: St === S ? [] : [{ t0: Tl + 0.12 + i * 0.22, t1: Tl + 0.5 + i * 0.22, to: S.ankles[i] }] }));
    // the hands: the near one reaches back for the seat and finds it as he lands, the far one swings forward to
    // balance him (or braces on its thigh); with armrests both take hold of them; both end on the lap
    let mode = o.hands ?? (seat.arms != null && e >= 0.35 ? 'arms' : e >= 0.35 ? 'thighs' : 'seat');
    if (mode === 'arms' && seat.arms == null) mode = 'thighs';
    const back = seat.edge - (seat.depth ?? 45);
    const far = [hold(0, g * 0.5, HAND.hang(0))], near = [hold(0, g * 0.3, HAND.hang(1))];
    if (mode === 'arms') {
      [far, near].forEach((H, i) => H.push(fixed(D, i, seat.arms, back + 4, seat.edge - 3, armX(seat), g + lw * 0.62, Tl + st * 0.35, 'hold', 'arm')));
    } else {
      if (mode === 'thighs') far.push(hold(g + lw * 0.3, Tl + st * 0.2, HAND.thigh(0, 0.65), 'open', 'thigh'));
      else far.push(hold(g + lw * 0.45, g + lw * 0.8, HAND.swing(0, 0.75, 0.55)));
      if (mode !== 'none') near.push(fixed(D, 1, seat.top, back + 4, seat.edge - 2, S.hip[0] + D.thigh * 0.3, Tl, Tl + st * 0.4, 'open', 'seat'));
      else near.push(hold(g + lw * 0.4, g + lw * 0.8, HAND.swing(1, 0.6, 0.6)));
    }
    far.push(hold(T - st * 0.15, Infinity, HAND.lap(0, SIT_ARMS[0]), 'relaxed', 'lap'));
    near.push(hold(T - st * 0.05, Infinity, HAND.lap(1, SIT_ARMS[1]), 'relaxed', 'lap'));
    const M = { T, fy, keys, paths, feet, hands: [far, near], on: t => t >= Tl - 1e-9, phases: [[g, 'glance'], [Tl, 'lower'], [T, 'settle'], [Infinity, 'sit']] };
    return run(D, M, u, S, 1);
  }

  // standing up from a seat: he scoots to the edge, draws his feet under him, leans until his nose is over his toes,
  // lifts off (pushing on his thighs or the armrests if he needs to), and rises and straightens over his feet.
  // o: Seat.sit's options for the start pose, and age, tired or effort; hands ('none': the arms swing forward,
  //    'thighs', 'arms'); scoot (how far behind the front edge the hips come to); tuck (how far back the shins
  //    slope once the feet are drawn in, radians); rock (rocks forward and back before the real go); lean
  function standUp(body, seat, u, o = {}) {
    const D = dims(body), e = effort(o), S = sit(body, seat, o), fy = seat.floor - D.ankle;
    if (S.dangling || o.feet) return perch(body, seat, u, o, S, true);
    const y0 = S.hip[1], x1 = Math.max(S.hip[0], seat.edge - (o.scoot ?? D.thigh * 0.5)), Q = [x1, y0];
    const tk = tuckX(D, [x1 - D.hs, y0], fy, o.tuck ?? 0.3), want = [Math.min(S.ankles[0][0], tk), Math.min(S.ankles[1][0], tk + 4)];
    const moves = want.map((x, i) => Math.abs(x - S.ankles[i][0]) > 1.5), xs = want.map((x, i) => (moves[i] ? x : S.ankles[i][0]));
    const sc = x1 - S.hip[0] > 1 ? lerp(0.4, 0.7, e) * clamp((x1 - S.hip[0]) / 12, 0.6, 1.3) : 0;
    const tt = moves[0] || moves[1] ? lerp(0.5, 0.8, e) : 0, nr = Math.max(0, Math.round(o.rock ?? 0)), rk = lerp(0.8, 1.1, e);
    const ln = lerp(0.4, 0.7, e), rs = lerp(0.9, 1.45, e);
    const T0 = sc * 0.6, Tt = Math.max(sc, T0 + tt), Tr = Tt + nr * rk, Toff = Tr + ln, T = Toff + rs;
    const E = standHip(D, xs, fy);
    // the hips lift forward off the seat, then rise straight up over the feet
    const paths = [{ t0: Toff, t1: T, p: [Q, [lerp(Q[0], E[0], 0.65), lerp(Q[1], E[1], 0.08)], [E[0], lerp(E[1], Q[1], 0.45)], E] }];
    // the lean at lift-off: the nose over the toes, further for an old or tired body
    const L1 = noseOver(D, Q, (xs[0] + xs[1]) / 2 + D.foot * 0.8, 7 * e);
    const keys = [
      { t: 0, h: S.hip, lean: o.lean ?? -0.02, tilt: 0 },
      sc && { t: sc, h: Q, lean: 0.14 },
      { t: Tt, h: Q, lean: 0.16, tilt: 0.1 },
    ];
    for (let k = 0; k < nr; k++) keys.push({ t: Tt + rk * (k + 0.5), lean: lerp(0.16, L1, 0.7) }, { t: Tt + rk * (k + 1), lean: 0.2 });
    keys.push(
      { t: Toff, lean: L1, tilt: 0.05 },
      { t: Toff + rs * 0.18, lean: L1 + 0.04 + 0.04 * e },
      { t: Toff + rs * 0.55, lean: lerp(L1, 0.02, 0.6) },
      { t: Toff + rs * 0.8, lean: 0.06 },
      { t: T, lean: 0.02, tilt: 0 },
    );
    const feet = [0, 1].map(i => ({ at: S.ankles[i], steps: moves[i] ? [{ t0: T0 + tt * 0.4 * i, t1: T0 + tt * (0.6 + 0.4 * i), to: [xs[i], fy], lift: 2.5 }] : [] }));
    let mode = o.hands ?? (e >= 0.35 ? (seat.arms != null ? 'arms' : 'thighs') : 'none');
    if (mode === 'arms' && seat.arms == null) mode = 'thighs';
    const back = seat.edge - (seat.depth ?? 45);
    const hands = [0, 1].map(i => {
      const H = [hold(0, Math.max(sc * 0.5, Tt - 0.3), HAND.lap(i, SIT_ARMS[i]), 'relaxed', 'lap')];
      if (mode === 'arms') H.push(fixed(D, i, seat.arms, back + 4, seat.edge - 3, armX(seat), Tr + ln * 0.25, Toff + rs * 0.2, 'hold', 'arm'));
      else if (mode === 'thighs') H.push(hold(Tr + ln * 0.25, Toff + rs * 0.3, HAND.thigh(i, t => lerp(0.8, 0.55, smoother((t - Toff) / (rs * 0.3)))), 'open', 'thigh'));
      else H.push(hold(Toff - 0.05, Toff + rs * 0.15, HAND.swing(i, i ? 1.0 : 0.9, 0.35)));
      H.push(hold(T - rs * 0.05, Infinity, HAND.hang(i)));
      return H;
    });
    const M = { T, fy, keys, paths, feet, hands, on: t => t <= Toff + 1e-9, phases: [[sc, 'scoot'], [Tt, 'tuck'], [Tr, 'rock'], [Toff, 'lean'], [T, 'rise'], [Infinity, 'stand']] };
    return run(D, M, u, S, 0);
  }

  // a seat the feet hang from (a stool too high for them, a child on a grown-up's chair) or rest off the floor (o.feet,
  // like a bar stool's rung). Getting on, he takes the seat in both hands behind him, dips, rises onto his toes (or
  // hops, if even that won't do) and pushes himself up and back onto it, and the feet come off the floor to hang or
  // onto the rung. Getting off, he slides forward with his hands on the seat until his toes find the floor, comes
  // down onto his feet, and straightens up.
  function perch(body, seat, u, o, S, up) {
    const D = dims(body), e = effort(o), fy = seat.floor - D.ankle, back = seat.edge - (seat.depth ?? 45);
    const xs = [seat.edge + D.foot * 0.3, seat.edge + D.foot * 0.3 + 5], A = standHip(D, xs, fy);
    // on tiptoe the ankle rises and the heel comes up, the ball of the foot staying where it is
    const rise = D.foot * 0.22, toes = xs.map(x => [x + 0.6, fy - rise]), dip = [A[0] - 1, A[1] + D.L * 0.13], box = [back, seat.edge, seat.top, seat.floor, D.drop - 1.5, 1.5];
    // the height the hip must reach to carry the seat of the pants over the front edge
    const lift = Math.min(S.hip[1], seat.top - D.drop) - 1.5, B = [Math.max(S.hip[0], seat.edge - D.drop * 1.4), S.hip[1]];
    const ends = S.ankles.map(a => ({ to: a, hang: S.dangling, lift: S.dangling ? 0 : 2.5, toe: S.dangling ? 0.4 : 0 }));
    const handsOn = (i, t0, t1) => fixed(D, i, seat.top, back + 4, seat.edge - 2, seat.edge - 4 + i * 1.5, t0, t1, 'open', 'seat');
    // the first time along a path that a foot on tiptoe can (or can no longer) reach the floor
    const reachable = (path, want) => {
      for (let k = 0; k <= 60; k++) {
        const t = lerp(path.t0, path.t1, k / 60), h = along(path, t);
        if ((Math.max(...toes.map((q, i) => Math.hypot(q[0] - h[0] - (i ? D.hs : -D.hs), q[1] - h[1]))) <= D.L * 0.93) === want) return t;
      }
      return want ? path.t1 : path.t0;
    };
    if (!up) {
      const g = lerp(0.35, 0.6, e), dp = lerp(0.5, 0.8, e), ho = lerp(0.7, 1, e), st = lerp(1, 1.4, e), Td = g + dp, Tl = Td + ho, T = Tl + st;
      const paths = [
        { t0: g * 0.5, t1: Td, p: [A, [A[0], A[1] + 2], [dip[0], dip[1] - 1], dip] },
        { t0: Td, t1: Tl, p: [dip, [dip[0] + 1, lift - 3], [seat.edge - D.drop * 0.3, lift - 1], B] },
      ];
      // up onto the toes as he pushes off; the feet leave the floor once the hip rises out of their reach, or as he
      // lands on the seat
      const tt = Math.max(Td - dp * 0.3 + 0.12, Math.min(reachable(paths[1], false), Td + ho * 0.25)), off = Math.max(tt + 0.02, Math.min(reachable(paths[1], false), Tl + 0.05));
      const feet = [0, 1].map(i => ({ at: [xs[i], fy], steps: [
        { t0: Td - dp * 0.3, t1: tt, to: toes[i], lift: 0, toe: 0.45 },
        { t0: off + i * 0.06, t1: Math.max(off + 0.4, Tl + st * 0.45) + i * 0.1, ...ends[i] },
      ] }));
      const keys = [
        { t: 0, lean: 0.02, tilt: 0, turn: 0 }, { t: g * 0.5, tilt: 0.18, turn: 1 }, { t: g, turn: 0.3 },
        { t: Td, lean: 0.06 + 0.1 * e, tilt: 0.1, turn: 0 }, { t: Td + ho * 0.45, lean: 0.12 }, { t: Tl, lean: 0.12 },
        { t: Tl + st * 0.7, h: S.hip, lean: 0.08 }, { t: T, h: S.hip, lean: o.lean ?? -0.02, tilt: 0 },
      ];
      const hands = [0, 1].map(i => [hold(0, g * 0.4, HAND.hang(i)), handsOn(i, g + dp * 0.5, Tl + st * 0.6), hold(T - st * 0.1, Infinity, HAND.lap(i, SIT_ARMS[i]), 'relaxed', 'lap')]);
      return run(D, { T, fy, keys, paths, box, feet, hands, on: t => t >= Tl - 1e-9, phases: [[g, 'glance'], [Td, 'dip'], [Tl, 'push'], [T, 'scoot'], [Infinity, 'sit']] }, u, S, 1);
    }
    const sc = lerp(0.45, 0.7, e), sl = lerp(0.8, 1.2, e), rs = lerp(0.7, 1.1, e), Ts = sc, Tf = Ts + sl, T = Tf + rs;
    const edgeHip = [Math.max(S.hip[0], seat.edge - D.thigh * 0.35), S.hip[1]];
    const paths = [
      { t0: 0, t1: Ts, p: [S.hip, lerp2(S.hip, edgeHip, 0.35), lerp2(S.hip, edgeHip, 0.65), edgeHip] },
      { t0: Ts, t1: Tf, p: [edgeHip, [seat.edge - 2, S.hip[1]], [seat.edge + D.drop * 0.8, seat.top - D.drop * 0.7], dip] },
      { t0: Tf, t1: T, p: [dip, [dip[0], dip[1] - 1], [A[0], A[1] + 1.5], A] },
    ];
    // the toes reach for the floor and find it as soon as the hip comes low enough, then the heels come down
    const on = Math.max(reachable(paths[1], true), Ts + sl * 0.3);
    const feet = [0, 1].map(i => ({ at: S.ankles[i], hang: S.dangling, steps: [
      { t0: Ts * 0.6 + i * 0.05, t1: on, to: toes[i], lift: 0, toe: 0.45 },
      { t0: on + 0.02, t1: Math.max(on + 0.25, Tf), to: [xs[i], fy], lift: 0 },
    ] }));
    const keys = [
      { t: 0, lean: o.lean ?? -0.02, tilt: 0 }, { t: Ts, lean: 0.42, tilt: 0.15 },
      { t: Tf, lean: 0.3 + 0.1 * e }, { t: T, lean: 0.02, tilt: 0 },
    ];
    const hands = [0, 1].map(i => [hold(0, 0, HAND.lap(i, SIT_ARMS[i]), 'relaxed', 'lap'), handsOn(i, Ts, Ts + sl * 0.6), hold(T - rs * 0.1, Infinity, HAND.hang(i))]);
    return run(D, { T, fy, keys, paths, box, feet, hands, on: t => t <= Ts + sl * 0.4, phases: [[Ts, 'scoot'], [Tf, 'slide'], [T, 'rise'], [Infinity, 'stand']] }, u, S, 0);
  }

  // sitting down on the floor (or a mattress, a step) from standing: down into a squat over his feet with the arms
  // forward to balance (or the hands on the knees), then back onto the seat of the pants as the hands reach back to
  // the floor, ending in Seat.floor's pose. The feet never move.
  // o: Seat.floor's options (knees) for the end pose, and age, tired or effort; depth (of the squat, 0..1); lean
  function floorDown(body, y = 0, u, o = {}) {
    const D = dims(body), e = effort(o), S = floor(body, y, o), fy = y - D.ankle;
    const xs = S.ankles.map(a => a[0]), cx = (xs[0] + xs[1]) / 2, A = standHip(D, xs, fy);
    const k = o.depth ?? lerp(1, 0.92, e), H = crouchHip(D, cx, fy, k);
    const cr = lerp(1, 1.6, e), sb = lerp(0.8, 1.3, e), st = lerp(1.3, 1.7, e), Ts = cr + 0.12, Tl = Ts + sb, T = Tl + st;
    const dx = A[0] - H[0], dy = H[1] - A[1], bx = H[0] - S.hip[0], by = S.hip[1] - H[1];
    // down into the squat, the hips going back over the heels; then back and down onto the seat of the pants
    const paths = [
      { t0: cr * 0.1, t1: cr, p: [A, [A[0] - dx * 0.25, A[1] + dy * 0.3], [H[0] + dx * 0.15, H[1] - dy * 0.25], H] },
      { t0: Ts, t1: Tl, p: [H, [H[0] - bx * 0.1, H[1] + by * 0.45], [S.hip[0] + bx * 0.35, S.hip[1] - by * 0.3], S.hip] },
    ];
    const keys = [
      { t: 0, lean: 0.02, tilt: 0 },
      { t: cr * 0.3, tilt: 0.3 },
      { t: cr, lean: crouchLean(k) + 0.08 + 0.1 * e, tilt: 0.2 },
      { t: Ts + sb * 0.6, lean: crouchLean(k) + 0.05 },
      { t: Tl, lean: 0.3 },
      { t: Tl + st * 0.35, lean: -0.22 },
      { t: T, lean: o.lean ?? 0.02, tilt: 0 },
    ];
    const feet = [0, 1].map(i => ({ at: S.ankles[i], steps: [] }));
    const hands = [0, 1].map(i => [
      hold(0, 0, HAND.hang(i)),
      e >= 0.35 ? hold(cr * 0.45, Ts + sb * 0.2, HAND.thigh(i, 0.95), 'open', 'thigh') : hold(cr * 0.7, Ts, HAND.swing(i, 0.95 - 0.1 * i, 0.35)),
      fixed(D, i, y, S.hip[0] - 26, S.hip[0] + 4, S.hip[0] - 9 + 3 * i, Tl + st * 0.15, Tl + st * 0.5, 'open', 'floor'),
      hold(T - st * 0.08, Infinity, HAND.lap(i, SIT_ARMS[i]), 'relaxed', 'lap'),
    ]);
    return run(D, { T, fy, keys, paths, feet, hands, on: t => t >= Tl - 1e-9, phases: [[Ts, 'crouch'], [Tl, 'sit back'], [T, 'settle'], [Infinity, 'sit']] }, u, S, 1);
  }

  // getting up off the floor: he draws his feet in, leans back onto his hands, pushes his hips up and rocks forward
  // over his feet into a squat with the arms reaching forward (an old body pushes up off its knees instead), and
  // rises to standing.
  // o: Seat.floor's options (knees) for the start pose, and age, tired or effort; tuck (knees once the feet are
  //    drawn in, 0..1); depth (of the squat); lean
  function floorUp(body, y = 0, u, o = {}) {
    const D = dims(body), e = effort(o), S = floor(body, y, o), fy = y - D.ankle;
    const S1 = floor(body, y, { ...o, knees: Math.max(o.knees ?? 0.8, o.tuck ?? 1) });
    const moves = S1.ankles.map((a, i) => Math.abs(a[0] - S.ankles[i][0]) > 1.5), xs = S1.ankles.map((a, i) => (moves[i] ? a[0] : S.ankles[i][0]));
    const cx = (xs[0] + xs[1]) / 2, k = o.depth ?? lerp(1, 0.92, e), H = crouchHip(D, cx, fy, k), E = standHip(D, xs, fy);
    const tk = moves[0] || moves[1] ? lerp(0.5, 0.8, e) : 0, hb = lerp(0.6, 0.9, e), pu = lerp(0.35, 0.55, e), fw = lerp(0.6, 0.8, e), rk = lerp(0.6, 0.8, e), rs = lerp(1, 1.7, e);
    const Th = tk + hb, Tu = Th + pu, Tf = Tu + fw, Tp = Tf + rk, Tr = Tp + 0.1, T = Tr + rs;
    // the hips pushed up off the floor on the hands; the chest swings forward over the knees with the arms, which
    // rocks the hips up and forward over the feet into a squat; then up out of the squat
    const U = [S.hip[0] + 1, S.hip[1] - 5];
    const paths = [
      { t0: Th, t1: Tu, p: [S.hip, [S.hip[0], S.hip[1] - 2], [U[0], U[1] + 2], U] },
      { t0: Tu, t1: Tp, p: [U, [lerp(U[0], H[0], 0.15), lerp(U[1], H[1], 0.5)], [H[0] - 4, H[1] + 4], H] },
      { t0: Tr, t1: T, p: [H, [lerp(H[0], E[0], 0.5), lerp(H[1], E[1], 0.15)], [E[0], lerp(E[1], H[1], 0.45)], E] },
    ];
    const keys = [
      { t: 0, h: S.hip, lean: o.lean ?? 0.02, tilt: 0 },
      { t: tk, lean: 0.1 },
      { t: Th, lean: -0.24, tilt: 0.1 },
      { t: Tu, lean: -0.2 },
      { t: Tf, lean: 0.5 + 0.1 * e, tilt: 0.2 },
      { t: Tp, lean: crouchLean(k) + 0.15 + 0.1 * e, tilt: 0.15 },
      { t: Tr + rs * 0.5, lean: crouchLean(k * 0.45) + 0.1 + 0.12 * e },
      { t: T, lean: 0.02, tilt: 0 },
    ];
    const feet = [0, 1].map(i => ({ at: S.ankles[i], steps: moves[i] ? [{ t0: tk * 0.45 * i, t1: tk * (0.55 + 0.45 * i), to: [xs[i], fy], lift: 2.5 }] : [] }));
    const hands = [0, 1].map(i => [
      hold(0, tk * 0.4, HAND.lap(i, SIT_ARMS[i]), 'relaxed', 'lap'),
      fixed(D, i, y, S.hip[0] - 26, S.hip[0] + 4, S.hip[0] - 9 + 3 * i, Th - hb * 0.2, Tu + 0.05, 'open', 'floor'),
      e >= 0.35 ? hold(Tp, Tr + rs * 0.4, HAND.thigh(i, 0.85), 'open', 'thigh') : hold(Tf + rk * 0.4, Tr + rs * 0.3, HAND.swing(i, 1.15 - 0.1 * i, 0.3)),
      hold(T - rs * 0.05, Infinity, HAND.hang(i)),
    ]);
    return run(D, { T, fy, keys, paths, feet, hands, on: t => t <= Th + 1e-9, phases: [[tk, 'tuck'], [Th, 'hands back'], [Tu, 'push'], [Tp, 'rock up'], [T, 'rise'], [Infinity, 'stand']] }, u, S, 0);
  }

  // the body's centre of mass in x, from Winter's segment weights: head, arms and trunk, thighs, shins and feet
  function massX(D, P) {
    const sh = upper(D, P.hip, P.lean).sh, trunk = lerp(P.hip[0], sh[0], 0.62);
    let x = 0.678 * trunk;
    P.knees.forEach((k, i) => { const h = P.hip[0] + (i ? D.hs : -D.hs); x += 0.1 * lerp(h, k[0], 0.43) + 0.061 * (lerp(k[0], P.ankles[i][0], 0.6) + 2); });
    return x;
  }
  // runs a move from end to end and reports, in units, the worst it misses anywhere along the way. at(u) gives the
  // pose at u (a move above, or a film's own); seat is what it sits on, or a number, the height of the floor it sits
  // on. o: the move's options (to build the seated end pose it should match), fps (24), secs (the move's length).
  //   sink   the seat of the pants (a ball of radius hipDrop about the hip joint) pushed into the seat or the floor,
  //          or through the seat's front edge
  //   float  the seat of the pants above the seat while the pose says it rests there (pose.on)
  //   slide  a planted foot moving, or a hand moving on the seat, armrest or floor it holds
  //   floor  a planted foot off what it stands on, or any foot below the floor
  //   reach  a hand short of what it touches
  //   ends   how far the seated end is from Seat.sit's (or Seat.floor's) pose
  //   step   the fastest joint, in units a frame; kick  the biggest change in a joint's step from one frame to the
  //          next. A pop shows as a kick as big as the step.
  //   tip    how far the centre of mass falls outside the feet while nothing else holds the body up, at the worst
  function checkMove(body, seat, at, o = {}) {
    const D = dims(body), onFloor = typeof seat === 'number';
    const top = onFloor ? seat : seat.top, fl = onFloor ? seat : seat.floor, fy = fl - D.ankle;
    const x1 = onFloor ? Infinity : seat.edge, x0 = onFloor ? -Infinity : seat.edge - (seat.depth ?? 45);
    const P0 = at(0), secs = o.secs ?? P0.secs ?? 2, n = Math.max(8, Math.ceil(secs * (o.fps ?? 24)));
    const r = { sink: 0, float: 0, slide: 0, floor: 0, reach: 0, ends: 0, step: 0, kick: 0, tip: 0 };
    const foot = [null, null], hand = [null, null], prev = [], R = (D.up + D.fore) * 0.999;
    for (let k = 0; k <= n; k++) {
      const P = at(k / n), hip = P.hip;
      // the joints from the hip and leg angles, as People places them
      const knees = [], ankles = [];
      P.legs.forEach(([a, b], i) => {
        const h = [hip[0] + (i ? D.hs : -D.hs), hip[1]], kn = [h[0] + Math.sin(a) * D.thigh, h[1] + Math.cos(a) * D.thigh];
        knees.push(kn);
        ankles.push([kn[0] + Math.sin(a - b) * D.shin, kn[1] + Math.cos(a - b) * D.shin]);
      });
      // the seat of the pants against the seat (a box from its top down to the floor) or against the floor
      const nx = clamp(hip[0], x0, x1), ny = Math.max(hip[1], top), dist = Math.hypot(hip[0] - nx, hip[1] - ny);
      const inside = hip[0] > x0 && hip[0] < x1 && hip[1] > top;
      r.sink = Math.max(r.sink, inside ? D.drop + Math.min(hip[1] - top, x1 - hip[0], hip[0] - x0) : D.drop - dist);
      if (P.on) r.float = Math.max(r.float, dist - D.drop);
      // the feet: planted ones stay put on what they stand on, the rest stay above the floor
      ankles.forEach((a, i) => {
        if (P.planted[i]) {
          if (!foot[i]) foot[i] = a.slice();
          r.slide = Math.max(r.slide, Math.hypot(a[0] - foot[i][0], a[1] - foot[i][1]));
          r.floor = Math.max(r.floor, Math.abs(a[1] - (P.rests ? P.rests[i] : fy)));
        } else foot[i] = null;
        r.floor = Math.max(r.floor, a[1] - fy);
      });
      // the hands: what they touch is within reach, and what they hold doesn't move under them
      const U = upper(D, hip, P.lean, P.tilt), wrists = [];
      P.arms.forEach((A, i) => {
        const s = U.arm[i], d = Math.hypot(A.to[0] - s[0], A.to[1] - s[1]), f = Math.min(1, R / (d || 1)), t = P.touch[i];
        wrists.push([s[0] + (A.to[0] - s[0]) * f, s[1] + (A.to[1] - s[1]) * f]);
        if (t) r.reach = Math.max(r.reach, d - R);
        if (t === 'seat' || t === 'arm' || t === 'floor') {
          if (!hand[i]) hand[i] = A.to.slice();
          r.slide = Math.max(r.slide, Math.hypot(A.to[0] - hand[i][0], A.to[1] - hand[i][1]));
        } else hand[i] = null;
      });
      // the weight over the feet, while neither the seat nor a hand on something firm holds it
      const held = P.on || P.touch.some(t => t === 'seat' || t === 'arm' || t === 'floor'), feet = ankles.filter((a, i) => P.planted[i]);
      if (!held && feet.length) {
        const cx = massX(D, { hip, lean: P.lean, knees, ankles });
        r.tip = Math.max(r.tip, Math.min(...feet.map(a => a[0])) - D.foot * 0.25 - cx, cx - Math.max(...feet.map(a => a[0])) - D.foot * 0.75);
      }
      // speed and pops over every joint People draws
      const pts = [hip, ...knees, ...ankles, U.sh, U.head, ...wrists];
      if (prev.length) pts.forEach((p, j) => {
        const a = prev[0][j];
        r.step = Math.max(r.step, Math.hypot(p[0] - a[0], p[1] - a[1]));
        if (prev.length > 1) { const b = prev[1][j]; r.kick = Math.max(r.kick, Math.hypot(p[0] - 2 * a[0] + b[0], p[1] - 2 * a[1] + b[1])); }
      });
      prev.unshift(pts);
      if (prev.length > 2) prev.pop();
    }
    // the seated end against the pose it should be
    const S = onFloor ? floor(body, seat, o) : sit(body, seat, o), P1 = at(1);
    const off = P => Math.max(...[[P.hip, S.hip], ...P.knees.map((q, i) => [q, S.knees[i]]), ...P.ankles.map((q, i) => [q, S.ankles[i]])].map(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1])));
    r.ends = Math.min(off(P0), off(P1));
    for (const k in r) r[k] = Math.max(0, +r[k].toFixed(2));
    return r;
  }

  return { sit, floor, leg, angles, check, sitDown, standUp, floorDown, floorUp, checkMove };
});
