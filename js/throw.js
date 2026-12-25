// Throw: throwing, catching and kicking a ball as an animator draws them, with the ball a closed-form function of
// time. An overhand throw winds up with the weight back and the ball cocked behind the head, strides toward the
// target on the opposite foot, opens the hips and then the shoulders, whips the arm through, lets go in front of the
// head and follows through across the body. A catch reaches the hands out to meet the ball's path, high, at the chest
// or low in a scoop, and gives with it, the arms drawing in and the knees bending. A kick steps in, plants the other
// foot beside the ball, swings the leg back with the knee bent and through from the hip, snapping the knee straight
// as it meets the ball, with the arms out for balance. The ball is in the hand while it is held, leaves from the
// exact hand point on the release frame, flies a parabola and arrives in the catcher's hands on the catch frame.
// Geometry and poses only, in People's and Body3D's terms. The film draws the figures and the ball.
//
// Units are the figure's own, about 175 tall, y down, feet on y = 0. Each figure has a base frame, its spot on the
// floor with x toward its target and z to its right (toward the viewer when it faces right). The world frame is the
// one Body3D draws in: X to the right of the screen, Y down, Z toward the viewer. A figure standing at [x, z] and
// facing yaw (0 right, PI left, PI/2 toward us) maps a base point p to the world as
//   X = x + p[0] cos(yaw) - p[2] sin(yaw),  Y = p[1],  Z = z + p[0] sin(yaw) + p[2] cos(yaw)
// and a world point is on the screen at Throw.screen(P, elev) times the figure scale, from the world origin's
// screen point. Draw a figure with B3.draw(g, look, f.pose, ox + f.x * s, oy + f.z * Math.sin(elev) * s, s, f.yaw,
// { near: f.near }), and the ball at ox + S[0] * s, oy + S[1] * s with S = Throw.screen(ball.p, elev).
//
//   const P = Throw.pass({ from: { at: [-110, 0] }, to: { at: [110, 0], body: 'woman' }, start: 0, release: 1,
//                          catch: 1.8, end: 3, kind: 'overhand', catchAt: 'chest' });
//   const now = P.at(t);  // now.a and now.b are the two figures, now.ball is { p, held, by, layer, r }
//   // ball.layer says where the ball goes among Body3D's passes: 'front' after the figures (in the fingers of a
//   // near hand, or flying), 'between' after their bodies (pass 'body') and before their near arms (pass 'front'),
//   // as when it is held in both hands, and 'behind' after a far arm (pass 'far') and before the rest
//
//   Throw.plan(o)    one figure throwing: 'overhand', 'underhand', 'chest' (two hands) or 'overhead' (two hands)
//   Throw.catch(o)   one figure catching a flight, 'high', 'chest' or 'low', the hands reaching and giving
//   Throw.toss(o)    tossing it up and catching it yourself
//   Throw.kick(o)    kicking a ball off the floor
//   Throw.pass(o)    a throw and a catch timed to the one ball, as Jump.plan times one jump
//   Throw.flight(from, to, t0, t1, height)   the ball's parabola as a closed-form function of time
//   Throw.bounce(from, to, t0, t1, o)        a dribble or a bounce pass: down to the floor and up again, in any units
//   Throw.check(plan)                         the ball off the hands, and feet sliding, sinking or hovering
//
// Every plan takes its times in any one unit (beats, bars or seconds), like Jump.plan: the poses between are
// fractions of the gaps. at(t) gives each figure as { phase, pose, x, z, yaw, near, hands, feet } where pose is
// People's and Body3D's (lean, tilt, face, legs, legOut, feet, arms with 3D hand targets, armOut, armRoll, plus
// twist, the shoulders turned past the hips, and turn, the head turned, for films that can draw them). x, z and yaw
// place it. near is the arm nearer the viewer for Body3D's two-pass drawing. hands names the hand shapes, far then
// near, for js/hands.js: 'hold' round the ball, 'open' to receive it or just after letting go, 'fist' tucked in as
// the body turns, 'relaxed' otherwise. feet says which feet are planted, for checking.
//
// Body3D turns the hips and shoulders as one. The figure's yaw here is between the two, weighted to the shoulders,
// and twist carries the rest. Planted feet stay where they are on the floor while the body turns over them: each
// leg is solved in the round (legOut swings it out of the profile plane) and the foot pivots on its ball, so a foot
// turns with the body but does not slide. Throw.check measures that, and how far the ball strays from the hands.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Throw = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, u) => a + (b - a) * u;
  const seg = (t, a, b) => (b > a ? clamp((t - a) / (b - a), 0, 1) : t < a ? 0 : 1);
  const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  const ease = (t, a, b) => smooth(seg(t, a, b));
  // a soft max: max(a, b) with the corner rounded over a width of k
  const smax = (a, b, k) => (a + b + Math.sqrt((a - b) * (a - b) + k * k)) / 2;
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const mix = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];

  // People's bone lengths, and Body3D's shoulder and hip joints out from the middle (z)
  const BODY = {
    man: { torso: 54, thigh: 43, shin: 42, up: 29, fore: 27, sh: 17, hip: 8.5 },
    old: { torso: 52, thigh: 42, shin: 40, up: 28, fore: 26, sh: 17, hip: 8.5 },
    woman: { torso: 50, thigh: 40, shin: 38, up: 26, fore: 24, sh: 14.5, hip: 9 },
    big: { torso: 58, thigh: 44, shin: 42, up: 30, fore: 28, sh: 20, hip: 10 },
    child: { torso: 34, thigh: 26, shin: 25, up: 18, fore: 16, sh: 10.5, hip: 5.5 },
  };
  const bodyOf = name => BODY[name] || BODY.man;
  // Body3D's foot: the toe end 18 along the foot from the ankle and 4.5 below it, the ball of the foot 13 along. A
  // flat foot has its ankle 5 above the floor and the line through the toe 0.5 above it.
  const TOE = 18, BALL = 13, SOLE = 4.5;
  // where a held ball sits: one hand holds it at the fingers, past the wrist along the hand; two hands hold it from
  // either side, their palms GRIP2 past the wrists and HAND (the hand's half thickness) out from its surface
  const GRIP1 = 5, GRIP2 = 5.5, HAND = 2.8;
  const grip1 = r => GRIP1 + 0.55 * r;

  // ---------- time ----------
  // A smooth path through keys [[u, value], ...], values numbers or arrays: monotone cubic (it never overshoots a
  // key, and two equal keys hold still between them), at rest at both ends.
  function curve(keys) {
    const n = keys.length, us = keys.map(k => k[0]), arr = Array.isArray(keys[0][1]);
    const vs = keys.map(k => (arr ? k[1] : [k[1]])), m = vs[0].length;
    const tan = vs.map(() => new Array(m).fill(0));
    for (let c = 0; c < m; c++) {
      const del = [];
      for (let k = 0; k < n - 1; k++) del.push((vs[k + 1][c] - vs[k][c]) / (us[k + 1] - us[k]));
      for (let k = 1; k < n - 1; k++) {
        if (del[k - 1] * del[k] <= 0) continue;
        const h0 = us[k] - us[k - 1], h1 = us[k + 1] - us[k], w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
        tan[k][c] = (w1 + w2) / (w1 / del[k - 1] + w2 / del[k]);
      }
    }
    return u => {
      let r;
      if (u <= us[0]) r = vs[0].slice();
      else if (u >= us[n - 1]) r = vs[n - 1].slice();
      else {
        let k = 0;
        while (u > us[k + 1]) k++;
        const h = us[k + 1] - us[k], s = (u - us[k]) / h, s2 = s * s, s3 = s2 * s;
        const a = 2 * s3 - 3 * s2 + 1, b = s3 - 2 * s2 + s, c = -2 * s3 + 3 * s2, d = s3 - s2;
        r = vs[k].map((v, i) => a * v + b * h * tan[k][i] + c * vs[k + 1][i] + d * h * tan[k + 1][i]);
      }
      return arr ? r : r[0];
    };
  }

  // ---------- the flight ----------
  // flight(from, to, t0, t1, height): the ball from point from at t0 to point to at t1, along a parabola that rises
  // height above the straight line between them at its middle (as a thrown ball does, the same speed across all the
  // way). at(t) is the point, held at either end outside t0..t1; vel(t) its velocity per unit of time; arc(u) the
  // point at u from 0 to 1, for a faint line along the path.
  function flight(from, to, t0, t1, height = 0) {
    const T = t1 - t0 || 1e-6;
    const arc = u => { const p = mix(from, to, u); p[1] -= 4 * height * u * (1 - u); return p; };
    const at = t => arc(clamp((t - t0) / T, 0, 1));
    const vel = t => { const u = clamp((t - t0) / T, 0, 1), v = mul(sub(to, from), 1 / T); v[1] -= 4 * height * (1 - 2 * u) / T; return v; };
    return { at, vel, arc, from, to, t0, t1, height };
  }

  // bounce(from, to, t0, t1, o): the ball pushed at the floor from point from at t0 and back up to point to at t1, as in a dribble or a
  // bounce pass, with gravity all the way and one bounce that keeps o.keep of its speed. o.r is its radius, o.floor the floor's height,
  // o.fall gravity in these units and o.up -1 where y runs down, as here, or 1 where it runs up. hit is when it touches the floor.
  function bounce(from, to, t0, t1, { r = 12, floor = 0, fall = 981, keep = 0.8, up = -1 } = {}) {
    const T = t1 - t0 || 1e-6, h0 = Math.max(0, up * (from[1] - floor) - r), h1 = Math.max(0, up * (to[1] - floor) - r), land = a => fall * a / 2 + h0 / a;
    let lo = T * 1e-4, hi = T; for (let i = 0; i < 50; i++) { const a = (lo + hi) / 2, b = T - a; if (keep * land(a) * b - fall * b * b / 2 > h1) lo = a; else hi = a; }
    const a = (lo + hi) / 2, w = land(a), at = t => { const s = clamp(t - t0, 0, T), p = mix(from, to, s / T), v = s - a, h = s < a ? w * -v - fall * v * v / 2 : keep * w * v - fall * v * v / 2; p[1] = floor + up * (Math.max(0, h) + r); return p; };
    return { at, hit: t0 + a, speed: w, from, to, t0, t1 };
  }

  // ---------- the figure, forward: what Body3D draws from a pose ----------
  // skeleton(body, pose) gives the joints in the figure's frame as Body3D places them: People's profile skeleton,
  // the legs turned out by legOut and the figure dropped so its lower foot is on the floor, the arms reached in the
  // round to hand targets with a depth (z) or swung by angles. Each arm also has dir (along the hand) and each foot
  // its heel and toe, the ends of the line through Body3D's foot.
  function reach(S, T, a, b, pole) {
    const d = sub(T, S), full = len(d) || 1e-6, L = clamp(full, Math.abs(a - b) + 0.5, (a + b) * 0.999), u = mul(d, 1 / full);
    const cosA = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
    let nrm = sub(pole, mul(u, dot(pole, u)));
    if (len(nrm) < 1e-4) nrm = cross(u, [0, 0, 1]);
    nrm = unit(nrm);
    return { el: add(S, add(mul(u, a * cosA), mul(nrm, a * sinA))), wr: add(S, mul(u, L)) };
  }
  function skeleton(name, pose) {
    const B = bodyOf(name), LO = pose.legOut || [0, 0], AO = pose.armOut || [0, 0], AR = pose.armRoll || [0, 0], lean = pose.lean || 0;
    const legs2 = pose.legs.map(([a, b], i) => {
      const hx = i ? 1.5 : -1.5, k = [hx + Math.sin(a) * B.thigh, Math.cos(a) * B.thigh];
      return { hx, a, b, k, an: [k[0] + Math.sin(a - b) * B.shin, k[1] + Math.cos(a - b) * B.shin] };
    });
    const lift = Math.max(legs2[0].an[1], legs2[1].an[1]) + 5;
    const hip = [pose.dx || 0, -lift + (pose.dy || 0) + (pose.bob || 0)];
    // the legs turned out about the forward axis through each hip joint, then the drop that keeps the lower foot down
    const turned = legs2.map((L, i) => { const sg = i ? 1 : -1, o = sg * (LO[i] || 0), z = sg * B.hip; return { o, z }; });
    const low3 = Math.max(...legs2.map((L, i) => hip[1] + L.an[1] * Math.cos(turned[i].o)));
    const drop = Math.max(hip[1] + legs2[0].an[1], hip[1] + legs2[1].an[1]) - low3;
    const legs = legs2.map((L, i) => {
      const { o, z } = turned[i], at = p => [hip[0] + p[0], hip[1] + p[1] * Math.cos(o) + drop, z + p[1] * Math.sin(o)];
      const ankle = at(L.an), fa = (L.a - L.b) * 0.45 - ((pose.feet || [])[i] || 0), f = [Math.cos(fa), -Math.sin(fa), 0];
      return { hip: at([L.hx, 0]), knee: at(L.k), ankle, heel: add(ankle, [-3.5, 4, 0]), toe: add(ankle, add(mul(f, TOE), [0, SOLE, 0])), foot: fa };
    });
    const rot = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];
    const neck2 = [hip[0] + Math.sin(lean) * B.torso, hip[1] - Math.cos(lean) * B.torso];
    const arms = pose.arms.map((q, i) => {
      const sg = i ? 1 : -1, z = sg * B.sh, o = rot([i ? 1.5 : -2.5, 3], lean), s2 = [neck2[0] + o[0], neck2[1] + o[1]], S = [s2[0], s2[1] + drop, z];
      let el, wr;
      if (q && q.to && q.z != null) ({ el, wr } = reach(S, [q.to[0], q.to[1] + drop, q.z], B.up, B.fore, q.pole || [-0.25, 1, sg]));
      else {
        let e2, w2;
        if (Array.isArray(q)) {
          e2 = [s2[0] + Math.sin(q[0]) * B.up, s2[1] + Math.cos(q[0]) * B.up];
          w2 = [e2[0] + Math.sin(q[0] + q[1]) * B.fore, e2[1] + Math.cos(q[0] + q[1]) * B.fore];
        } else {
          const t = q.rel ? [neck2[0] + q.rel[0], neck2[1] + q.rel[1]] : q.to, dx = t[0] - s2[0], dy = t[1] - s2[1], full = Math.hypot(dx, dy), d = Math.min(full, (B.up + B.fore) * 0.999);
          const ang = Math.atan2(dy, dx) + (q.bend ?? 1) * Math.acos(clamp((B.up * B.up + d * d - B.fore * B.fore) / (2 * B.up * d), -1, 1));
          e2 = [s2[0] + Math.cos(ang) * B.up, s2[1] + Math.sin(ang) * B.up];
          const k = full > d ? d / full : 1;
          w2 = [s2[0] + dx * k, s2[1] + dy * k];
        }
        // Body3D's arms out to the side and forearms rolled
        const out = p => { const a = sg * (AO[i] || 0), dy = p[1] + drop - S[1]; return [p[0], S[1] + dy * Math.cos(a), z + dy * Math.sin(a)]; };
        el = out(e2); wr = out(w2);
        if (AR[i]) {
          const k = unit(sub(el, S)), v = sub(wr, el), c = Math.cos(sg * AR[i]), s = Math.sin(sg * AR[i]);
          wr = add(el, add(add(mul(v, c), mul(cross(k, v), s)), mul(k, dot(k, v) * (1 - c))));
        }
      }
      return { sh: S, el, wr, dir: unit(sub(wr, el)) };
    });
    return { hip: [hip[0], hip[1] + drop, 0], neck: [neck2[0], neck2[1] + drop, 0], legs, arms, drop, B };
  }
  // where a held ball's centre sits in hand i (0 or 1) of a solved skeleton, at the fingers
  function gripOf(K, hand, r) {
    const A = K.arms[hand];
    return add(A.wr, mul(A.dir, grip1(r)));
  }
  // the middle of a palm, GRIP2 past the wrist along the hand
  const palmOf = A => add(A.wr, mul(A.dir, GRIP2));
  // how far a ball at p is from sitting in the hands: from the fingers of hand 0 or 1, or for 'both' how far either
  // palm is from resting on the ball's surface
  function missOf(K, hand, r, p) {
    if (hand !== 'both') return len(sub(p, gripOf(K, hand, r)));
    return Math.max(...K.arms.map(A => Math.abs(len(sub(p, palmOf(A))) - (r + HAND))));
  }

  // ---------- the figure, solved from a state ----------
  // A state says, in the base frame: hip, the point on the floor under the hip; hy, how high the hip joint is (it
  // comes down if a planted foot can't otherwise reach the floor); psi, the body's yaw from the base facing; lean,
  // tilt, twist, turn, face; r, the ball's radius; feet, each one of
  //   { ball: [x, z], a }        planted, the ball of the foot on that spot, a lifting the heel (- toes down)
  //   { ankle: [x, y, z], a }    in the air, the ankle there
  //   { leg: [thigh, knee], a }  in the air, swung by angles (People's, from straight down, + forward)
  // and hands, each one of
  //   { rel: [x, y, z] }         the wrist from its shoulder, in the figure's frame
  //   { grip: [x, y, z] }        the ball held in this hand at that point of the figure's frame
  //   { pair: [x, y, z], n, cup }  the ball held in both hands there, given to hand 0: the palms on either side of
  //                              it, turned cup radians round behind it from n, the way it faces out of the hands;
  //                              with free: [rel, rel] and w the hands leave it for wrists at those points from their
  //                              shoulders, w from 0 to 1
  // with an optional pole, the way the elbow points (figure frame).
  function solve(name, st) {
    const B = bodyOf(name), c = Math.cos(st.psi), s = Math.sin(st.psi);
    const toFig = p => { const x = p[0] - st.hip[0], z = p[2] - st.hip[1]; return [x * c + z * s, p[1], -x * s + z * c]; };
    const toBase = q => [st.hip[0] + q[0] * c - q[2] * s, q[1], st.hip[1] + q[0] * s + q[2] * c];
    const feet = st.feet.map(f => {
      const a = f.a || 0, fa = [Math.cos(a), -Math.sin(a), 0];
      if (f.ball) {
        // the toe end on the floor 5 past the ball of the foot, so the foot turns on its ball and rocks on its toe
        const b = toFig([f.ball[0], -0.5, f.ball[1]]), toe = [b[0] + TOE - BALL, b[1], b[2]];
        return { planted: true, a, ankle: [toe[0] - TOE * fa[0], toe[1] - TOE * fa[1] - SOLE, toe[2]] };
      }
      if (f.leg) return { planted: false, a, leg: f.leg, out: f.out || 0 };
      return { planted: false, a, ankle: toFig(f.ankle) };
    });
    const hj = (i, y) => [i ? 1.5 : -1.5, y, (i ? 1 : -1) * B.hip];
    // the hip as high as asked, but low enough for each planted foot to reach the floor with its knee a little bent
    const Lmax = (B.thigh + B.shin) * 0.985;
    let hy = st.hy;
    feet.forEach((f, i) => {
      if (!f.planted) return;
      const j = hj(i, 0), h2 = (f.ankle[0] - j[0]) ** 2 + (f.ankle[2] - j[2]) ** 2;
      hy = smax(hy, f.ankle[1] - Math.sqrt(Math.max(0, Lmax * Lmax - h2)), 3);
    });
    // each leg in the round: swung out of the profile plane to its foot's side, then a two-bone leg in that plane
    const legs = [], legOut = [];
    feet.forEach((f, i) => {
      if (f.leg) { legs.push(f.leg.slice()); legOut.push(f.out); return; }
      const sg = i ? 1 : -1, j = hj(i, hy), dx = f.ankle[0] - j[0], dy = f.ankle[1] - j[1], dz = f.ankle[2] - j[2];
      const o = clamp(Math.abs(dy) < 1e-6 ? 0 : Math.atan(dz / dy), -1.2, 1.2), D = dy * Math.cos(o) + dz * Math.sin(o);
      const d = Math.hypot(dx, D) || 1e-6, rr = Math.min(d, (B.thigh + B.shin) * 0.9999), base = Math.atan2(D, dx);
      const ang = base - Math.acos(clamp((B.thigh * B.thigh + rr * rr - B.shin * B.shin) / (2 * B.thigh * rr), -1, 1));
      const k = [Math.cos(ang) * B.thigh, Math.sin(ang) * B.thigh], an = [dx * rr / d, D * rr / d];
      const ta = Math.atan2(k[0], k[1]);
      legs.push([ta, ta - Math.atan2(an[0] - k[0], an[1] - k[1])]);
      legOut.push(sg * o);
    });
    // People stands the lower ankle on the floor; bob lifts the body when that ankle is meant to be higher, as when
    // the only foot down is up on its toe
    const low = Math.max(...legs.map(([a, b], i) => {
      const o = legOut[i], D = Math.cos(a) * B.thigh + Math.cos(a - b) * B.shin;
      return hy + D * Math.cos(o);
    }));
    const pose = {
      lean: st.lean || 0, tilt: st.tilt || 0, face: st.face || 'glad', legs, legOut,
      feet: legs.map((L, i) => (L[0] - L[1]) * 0.45 - feet[i].a), arms: [[0, 0], [0, 0]], armOut: [0, 0], armRoll: [0, 0],
      dx: 0, bob: Math.min(0, low + 5), twist: st.twist || 0, turn: st.turn || 0,
    };
    // the body as drawn so far, for the shoulders the hands are reached from
    const K0 = skeleton(name, pose), drop = K0.drop;
    const shoulder = i => K0.arms[i].sh;
    const arm = (i, wr, pole) => {
      const p = pole || [-0.25, 1, i ? 1 : -1], R = reach(shoulder(i), wr, B.up, B.fore, p);
      // People's own 2D arm bends its elbow to the same side of the line from shoulder to hand
      const S = shoulder(i), bend = (R.wr[0] - S[0]) * (R.el[1] - S[1]) - (R.wr[1] - S[1]) * (R.el[0] - S[0]) >= 0 ? 1 : -1;
      return { q: { to: [wr[0], wr[1] - drop], z: wr[2], pole: p, bend }, R, wr };
    };
    // a hand put so the ball at c sits in it: the wrist back along the hand from the grip, found in a few rounds
    const r = st.r ?? 5;
    const holdOne = (i, c, pole) => {
      let d = unit(sub(c, shoulder(i))), A;
      for (let n = 0; n < 4; n++) { A = arm(i, sub(c, mul(d, grip1(r))), pole); d = unit(sub(A.R.wr, A.R.el)); }
      return A;
    };
    const holdBoth = (c, poles, n0, cup) => [0, 1].map(i => {
      // each palm on the ball's surface, out to its own side and round behind the ball from the way it faces
      const n = unit(n0), e = unit(sub([0, 0, 1], mul(n, n[2])));
      const side = add(mul(e, (i ? 1 : -1) * (r + HAND) * Math.cos(cup)), mul(n, -(r + HAND) * Math.sin(cup)));
      let d = unit(sub(add(c, side), shoulder(i))), A;
      for (let k = 0; k < 12; k++) { A = arm(i, sub(add(c, side), mul(d, GRIP2)), poles[i]); d = unit(sub(A.R.wr, A.R.el)); }
      return A;
    });
    const H = st.hands, arms = [null, null];
    if (H[0].pair) {
      const h = H[0], poles = [h.pole, H[1] && H[1].pole], both = holdBoth(h.pair, poles, h.n || [1, 0, 0], h.cup ?? (r < 8 ? 0.95 : 0.35)), w = h.free ? smooth(h.w ?? 1) : 0;
      for (let i = 0; i < 2; i++) arms[i] = w > 0 ? arm(i, mix(both[i].wr, add(shoulder(i), H[0].free[i]), w), poles[i]) : both[i];
    }
    for (let i = 0; i < 2; i++) {
      if (arms[i]) continue;
      const h = H[i];
      arms[i] = h.grip ? holdOne(i, h.grip, h.pole) : arm(i, add(shoulder(i), h.rel), h.pole);
    }
    pose.arms = arms.map(A => A.q);
    const K = skeleton(name, pose);
    return { pose, K, toFig, toBase, feet, hy, B };
  }

  // a state with its right and left swapped, for a left-handed (or left-footed) figure
  function mirror(st) {
    const z = p => p && [p[0], p[1], -p[2]];
    const foot = f => (f.ball ? { ball: [f.ball[0], -f.ball[1]], a: f.a } : f.leg ? f : { ankle: z(f.ankle), a: f.a });
    const hand = h => {
      const o = {};
      for (const k of ['rel', 'grip', 'pair', 'pole', 'n']) if (h[k]) o[k] = z(h[k]);
      if (h.cup != null) o.cup = h.cup;
      if (h.free) { o.free = h.free.map(z).reverse(); o.w = h.w; }
      return o;
    };
    let hands = [hand(st.hands[1]), hand(st.hands[0])];
    // a ball held in both hands stays with hand 0
    if (hands[1].pair) { const P = hands[1], Q = hands[0]; hands = [Object.assign({}, P, { pole: Q.pole }), { pole: P.pole }]; }
    return Object.assign({}, st, { hip: [st.hip[0], -st.hip[1]], psi: -st.psi, twist: -(st.twist || 0), turn: -(st.turn || 0), feet: [foot(st.feet[1]), foot(st.feet[0])], hands });
  }

  // ---------- placing a figure in the world ----------
  // a figure's spot and facing: { at: [x, z], yaw }, or facing a world point target
  function spotOf(o, target) {
    const at = o.at || [0, 0], yaw = o.yaw ?? (target ? Math.atan2(target[2] - at[1], target[0] - at[0]) : 0);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    return { at, yaw, world: p => [at[0] + p[0] * c - p[2] * s, p[1], at[1] + p[0] * s + p[2] * c],
      base: P => { const x = P[0] - at[0], z = P[2] - at[1]; return [x * c + z * s, P[1], -x * s + z * c]; },
      dir: v => [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c] };
  }
  // the figure record a plan's at(t) gives: the pose, where and which way to draw it, and the solved joints
  function figure(name, sp, st, solved, extra) {
    const g = sp.world([st.hip[0], 0, st.hip[1]]), yaw = sp.yaw + st.psi;
    return Object.assign({ pose: solved.pose, x: g[0], z: g[2], yaw, near: Math.cos(yaw) >= 0 ? 1 : 0, body: name, K: solved.K,
      world: q => sp.world(solved.toBase(q)), feet: solved.feet.map(f => f.planted),
      anchors: st.feet.map(f => (f.ball ? sp.world([f.ball[0], 0, f.ball[1]]) : null)) }, extra);
  }
  // the ankle of a foot on its spot [x, z] in the base frame, the body turned psi and the heel lifted a
  function ankleAt(ball, psi, a) {
    const f = [Math.cos(psi), Math.sin(psi)], toe = [ball[0] + f[0] * (TOE - BALL), ball[1] + f[1] * (TOE - BALL)], h = TOE * Math.cos(a);
    return [toe[0] - f[0] * h, -0.5 + TOE * Math.sin(a) - SOLE, toe[1] - f[1] * h];
  }
  // a foot stepping from spot from (heel lifted a0) to spot to between u0 and u1, its ankle lifted lift at the middle;
  // psiAt gives the body's yaw, which the foot turns with
  function stepFoot(u, u0, u1, from, to, a0, lift, psiAt) {
    const s = seg(u, u0, u1), e = smooth(s), A0 = Array.isArray(from[0]) ? from[0] : ankleAt(from, psiAt(u0), a0), A1 = ankleAt(to, psiAt(u1), 0);
    const p = mix(A0, A1, e);
    p[1] -= lift * Math.sin(Math.PI * s);
    return { ankle: p, a: lerp(a0, 0, e) - 0.3 * Math.sin(Math.PI * s) };
  }
  // the figure's own frame, turned psi, from the base frame
  const turnTo = (v, psi) => [v[0] * Math.cos(psi) + v[2] * Math.sin(psi), v[1], -v[0] * Math.sin(psi) + v[2] * Math.cos(psi)];
  const scaled = (k, keys) => curve(keys.map(([u, p]) => [u, typeof p === 'number' ? p * k : mul(p, k)]));
  // where the head looks: the nod (lean plus tilt) that points the face at a point, as a tilt
  function lookAt(K, p, lean, lo = -0.9, hi = 0.6) {
    const h = add(K.neck, [3, -18, 0]), nod = Math.atan2(p[1] - h[1], Math.max(4, p[0] - h[0]));
    return clamp((nod - lean) / 0.8, lo, hi);
  }

  // ---------- the throws ----------
  // Each kind gives its keys in u: 0 the set, 1 the release and 2 the end, so the wind-up runs start..release and the
  // follow-through release..end in whatever unit the times are in. Lengths are the man's, scaled by k to the body.
  // They are for a right-hander: the far foot (0) leads and the near hand (1) throws, or both hands do.
  //   hipYaw, shYaw  the hips and the shoulders turned from the target (+ side on, the throwing side away)
  //   set            the balls of the feet at the set, lead then back, in the figure's frame
  //   lead, back     steps: { u0, u1, to: [x, z] in the base frame, lift }; heel lifts the back heel (- toes down)
  //   ball           one hand: the ball from the throwing shoulder; two hands: the ball from the neck (figure frame)
  //   pole           the throwing elbow's way (two hands: the near elbow's, mirrored for the far one)
  //   free           one hand: the other hand, (u, ctx) => { rel, pole }; two hands: { w, rel } the hands letting go
  const KINDS = {
    overhand: k => ({
      r: 5, height: 20, two: false,
      // he faces the target at the set, turns side on as the arm goes back, and opens the hips, then the shoulders.
      // Drawn, the turn is held to about 26 degrees so the cocked arm and the glove arm read in profile.
      hipYaw: curve([[0, 0.12], [0.35, 0.36], [0.72, 0.38], [0.86, 0.12], [1, -0.1], [1.25, -0.3], [1.75, 0], [2, 0]]),
      shYaw: curve([[0, 0.12], [0.35, 0.5], [0.72, 0.52], [0.86, 0.4], [1, 0], [1.25, -0.4], [1.75, 0], [2, 0]]),
      lean: curve([[0, 0.03], [0.4, -0.1], [0.72, -0.06], [0.9, 0.1], [1, 0.25], [1.2, 0.38], [1.45, 0.24], [1.75, 0.06], [2, 0.03]]),
      tilt: curve([[0, -0.03], [0.4, 0.05], [1, -0.2], [1.2, -0.32], [1.5, -0.18], [2, -0.03]]),
      hipX: scaled(k, [[0, 0], [0.38, -6], [0.72, 18], [1, 32], [1.3, 44], [1.65, 50], [2, 52]]),
      hy: scaled(k, [[0, -89], [0.38, -85], [0.72, -80], [1, -80], [1.3, -79], [1.65, -86], [2, -89]]),
      set: [[9 * k, -12 * k], [9 * k, 12 * k]],
      lead: { u0: 0.42, u1: 0.72, to: [66 * k, -4 * k], lift: 14 * k },
      heel: curve([[0.8, 0], [1.05, -0.5], [1.25, -0.9]]),
      back: { u0: 1.3, u1: 1.6, to: [58 * k, 22 * k], lift: 10 * k },
      // down past the hip, back and up until the ball is cocked behind the head, the elbow leading with the forearm
      // laid back, over the top, out in front of the head, then down across the body toward the far hip
      ball: scaled(k, [[0, [10, 28, -17]], [0.12, [9, 34, -12]], [0.25, [0, 50, 4]], [0.38, [-28, 32, 12]], [0.46, [-30, -6, 4]],
        [0.54, [-22, -26, -4]], [0.75, [-22, -26, -4]], [0.86, [-8, -34, 4]], [0.94, [12, -40, 4]], [1, [34, -30, 4]],
        [1.08, [40, 2, -8]], [1.2, [20, 42, -30]], [1.42, [16, 44, -24]], [1.7, [6, 48, -6]], [2, [4, 50, 0]]]),
      pole: curve([[0, [-0.3, 1, 0.6]], [0.25, [-0.4, 1, 0.4]], [0.38, [-0.6, 0.6, 0.6]], [0.46, [-0.4, 0.5, 1]], [0.54, [-0.3, 0.4, 1]], [0.75, [-0.3, 0.4, 1]],
        [0.86, [0, 0.4, 1]], [1, [0.1, 0.5, 1]], [1.2, [0.3, 0.1, 1]], [1.45, [0, 0.8, 1]], [1.8, [-0.25, 1, 0.5]], [2, [-0.25, 1, 0.6]]]),
      both: u => u < 0.12,
      // the glove hand: on the ball, then pointed at the target, then pulled in to the chest, then hanging
      free: (u, x) => {
        const aim = sub(x.toFig(add(x.toBase(x.S0), [50 * k, -4 * k, 0])), x.S0);
        const wBall = 1 - ease(u, 0.1, 0.2), wAim = ease(u, 0.12, 0.35) * (1 - ease(u, 0.78, 0.95)), wTuck = ease(u, 0.78, 0.95) * (1 - ease(u, 1.35, 1.75)), wHang = ease(u, 1.35, 1.75);
        const onBall = sub(add(x.c, [0, 0, -(x.r + HAND + 2)]), x.S0), tuck = [16 * k, 26 * k, 14 * k], hang = [3 * k, 50 * k, 2 * k];
        const W = wBall + wAim + wTuck + wHang || 1;
        return { rel: mul(add(add(mul(onBall, wBall), mul(aim, wAim)), add(mul(tuck, wTuck), mul(hang, wHang))), 1 / W), pole: wTuck > 0.5 ? [0, 1, -1] : [-0.1, 1, -0.4] };
      },
      shapes: u => [u < 0.15 ? 'hold' : u < 0.78 ? 'open' : u < 1.35 ? 'fist' : 'relaxed', u < 1 ? 'hold' : u < 1.3 ? 'open' : 'relaxed'],
      phases: [[0.15, 'set'], [0.42, 'windup'], [0.72, 'stride'], [1, 'throw'], [1.4, 'follow'], [2, 'recover']],
    }),
    underhand: k => ({
      r: 5, height: 45, two: false,
      hipYaw: curve([[0, 0.15], [0.5, 0.45], [1, 0], [1.3, -0.15], [2, 0]]),
      shYaw: curve([[0, 0.15], [0.5, 0.55], [1, 0], [1.3, -0.2], [2, 0]]),
      lean: curve([[0, 0.04], [0.5, 0.14], [0.8, 0.2], [1, 0.1], [1.3, 0], [2, 0.03]]),
      tilt: curve([[0, 0], [0.5, -0.08], [1, -0.14], [1.3, -0.2], [2, -0.02]]),
      hipX: scaled(k, [[0, 0], [0.4, -4], [0.75, 14], [1, 20], [1.3, 24], [1.7, 30], [2, 32]]),
      hy: scaled(k, [[0, -89], [0.5, -84], [0.8, -81], [1, -83], [1.3, -86], [2, -89]]),
      set: [[9 * k, -12 * k], [9 * k, 12 * k]],
      lead: { u0: 0.35, u1: 0.7, to: [46 * k, -10 * k], lift: 8 * k },
      heel: curve([[0.9, 0], [1.2, -0.35]]),
      back: { u0: 1.3, u1: 1.6, to: [40 * k, 14 * k], lift: 7 * k },
      // a pendulum: back past the hip at arm's length, forward low, let go in front at the waist, and up after it
      ball: scaled(k, [[0, [14, 44, -8]], [0.25, [6, 50, -2]], [0.5, [-24, 46, 4]], [0.62, [-26, 44, 4]], [0.8, [2, 54, 0]],
        [1, [32, 36, -6]], [1.15, [42, 6, -6]], [1.3, [38, -8, -6]], [1.6, [12, 46, -4]], [2, [4, 50, 0]]]),
      pole: curve([[0, [-0.3, 1, 0.4]], [0.5, [-0.6, 0.8, 0.3]], [1, [-0.5, 1, 0.2]], [1.3, [-0.2, 1, 0.5]], [2, [-0.25, 1, 0.6]]]),
      both: () => false,
      // the other arm swings the other way, forward as the ball goes back
      free: (u) => ({ rel: scaled(k, [[0, [10, 46, 2]], [0.5, [24, 38, -6]], [1, [6, 48, -2]], [1.3, [-6, 47, -4]], [2, [3, 50, 2]]])(u), pole: [-0.25, 1, -0.6] }),
      shapes: u => ['relaxed', u < 1 ? 'hold' : u < 1.35 ? 'open' : 'relaxed'],
      phases: [[0.25, 'set'], [0.62, 'backswing'], [1, 'swing'], [1.4, 'follow'], [2, 'recover']],
    }),
    chest: k => ({
      r: 12, height: 6, two: true,
      hipYaw: curve([[0, 0], [2, 0]]), shYaw: curve([[0, 0], [2, 0]]),
      lean: curve([[0, 0.06], [0.45, 0.14], [0.8, 0.12], [1, 0.2], [1.3, 0.22], [2, 0.04]]),
      tilt: curve([[0, -0.06], [0.45, -0.1], [1, -0.18], [1.3, -0.2], [2, -0.04]]),
      hipX: scaled(k, [[0, 0], [0.4, -3], [0.75, 14], [1, 22], [1.3, 26], [1.7, 30], [2, 30]]),
      hy: scaled(k, [[0, -88], [0.45, -82], [0.8, -81], [1, -83], [1.3, -84], [2, -89]]),
      set: [[9 * k, -12 * k], [9 * k, 12 * k]],
      lead: { u0: 0.4, u1: 0.75, to: [46 * k, -12 * k], lift: 6 * k },
      heel: curve([[0.85, 0], [1.1, -0.4]]),
      back: { u0: 1.35, u1: 1.65, to: [40 * k, 12 * k], lift: 6 * k },
      // pulled in to the chest, then pushed straight out at chest height
      ball: scaled(k, [[0, [24, 34, 0]], [0.45, [17, 33, 0]], [0.75, [22, 32, 0]], [1, [50, 30, 0]], [1.25, [54, 34, 0]], [1.45, [48, 40, 0]]]),
      pole: curve([[0, [-0.4, 0.5, 1]], [0.45, [-0.6, 0.4, 1]], [1, [0, 0.6, 1]], [1.3, [0, 0.8, 1]], [1.8, [-0.25, 1, 0.6]]]),
      free: { w: curve([[1.3, 0], [1.75, 1]]), rel: [mul([3, 50, 2], k), mul([3, 50, -2], k)] },
      shapes: u => { const h = u < 1 ? 'hold' : u < 1.4 ? 'open' : 'relaxed'; return [h, h]; },
      phases: [[0.4, 'set'], [0.75, 'step'], [1, 'push'], [1.4, 'follow'], [2, 'recover']],
    }),
    overhead: k => ({
      r: 11, height: 25, two: true,
      hipYaw: curve([[0, 0], [2, 0]]), shYaw: curve([[0, 0], [2, 0]]),
      lean: curve([[0, 0.04], [0.55, -0.28], [0.75, -0.2], [1, 0.25], [1.25, 0.42], [1.6, 0.15], [2, 0.04]]),
      tilt: curve([[0, -0.05], [0.55, -0.15], [1, -0.2], [1.25, -0.3], [2, -0.03]]),
      hipX: scaled(k, [[0, 0], [0.3, -2], [0.6, 14], [1, 24], [1.3, 28], [1.8, 32], [2, 32]]),
      hy: scaled(k, [[0, -89], [0.6, -82], [1, -82], [1.3, -81], [2, -88]]),
      set: [[9 * k, -12 * k], [9 * k, 12 * k]],
      lead: { u0: 0.25, u1: 0.6, to: [52 * k, -10 * k], lift: 8 * k },
      // the back foot drags on its toe, as a throw-in keeps both feet on the ground
      heel: curve([[0.55, 0], [0.8, -0.5], [1.2, -0.9]]),
      back: { u0: 1.55, u1: 1.85, to: [46 * k, 12 * k], lift: 6 * k },
      // up over the head and back behind it, then whipped forward and let go in front of the forehead
      ball: scaled(k, [[0, [24, 34, 0]], [0.2, [22, 10, 0]], [0.45, [2, -44, 0]], [0.62, [-16, -36, 0]], [0.8, [-8, -48, 0]],
        [1, [30, -36, 0]], [1.15, [44, -6, 0]], [1.35, [42, 20, 0]]]),
      pole: curve([[0, [-0.4, 0.5, 1]], [0.3, [0.2, 0, 1]], [0.62, [0.5, -0.4, 1]], [1, [0.3, -0.2, 1]], [1.3, [0, 0.6, 1]], [1.8, [-0.25, 1, 0.6]]]),
      free: { w: curve([[1.35, 0], [1.75, 1]]), rel: [mul([3, 50, 2], k), mul([3, 50, -2], k)] },
      shapes: u => { const h = u < 1 ? 'hold' : u < 1.4 ? 'open' : 'relaxed'; return [h, h]; },
      phases: [[0.2, 'set'], [0.62, 'lift'], [1, 'throw'], [1.4, 'follow'], [2, 'recover']],
    }),
  };

  // plan({ kind, start, release, end, at, yaw, target, arrive, height, body, hand, r }): one figure throwing. kind
  // is 'overhand' (the default), 'underhand', 'chest' or 'overhead'. at and yaw place it, or target (a world point)
  // turns it to face there; the ball flies from the release point to target, arriving at arrive, height above the
  // straight line. hand 'left' throws left-handed, stepping with the right foot.
  function plan(o) {
    const kind = o.kind || 'overhand', make = KINDS[kind];
    if (!make) throw new Error(`Throw: no throw "${kind}"`);
    const name = o.body || 'man', B = bodyOf(name), k = (B.thigh + B.shin) / 85, K = make(k), r = o.r ?? K.r;
    const left = o.hand === 'left', ih = left ? 0 : 1, start = o.start ?? 0, release = o.release ?? 1, end = o.end ?? 2;
    const sp = spotOf(o, o.target);
    const U = t => (t < release ? seg(t, start, release) : 1 + seg(t, release, end));
    const psiAt = u => 0.35 * K.hipYaw(u) + 0.65 * K.shYaw(u);
    // the set stance, its feet under the hips a little wide, turned with the body
    const p0 = psiAt(0), toBase0 = ([x, z]) => [x * Math.cos(p0) - z * Math.sin(p0), x * Math.sin(p0) + z * Math.cos(p0)];
    const L0 = toBase0(K.set[0]), R0 = toBase0(K.set[1]);
    function state(u) {
      const hipYaw = K.hipYaw(u), shYaw = K.shYaw(u), ld = K.lead, bk = K.back, ha = K.heel(u);
      const lead = u < ld.u0 ? { ball: L0, a: 0 } : u < ld.u1 ? stepFoot(u, ld.u0, ld.u1, L0, ld.to, 0, ld.lift, psiAt) : { ball: ld.to, a: 0 };
      const back = u < bk.u0 ? { ball: R0, a: ha } : u < bk.u1 ? stepFoot(u, bk.u0, bk.u1, R0, bk.to, K.heel(bk.u0), bk.lift, psiAt) : { ball: bk.to, a: 0 };
      return { hip: [K.hipX(u), 0], hy: K.hy(u), psi: psiAt(u), lean: K.lean(u), tilt: K.tilt(u), twist: shYaw - hipYaw, face: 'glad', r, feet: [lead, back] };
    }
    function at(t) {
      const u = U(t), st = state(u);
      // the shoulders to hang the ball's path from: the body solved once with its arms hanging
      const pre = solve(name, Object.assign({}, st, { hands: [{ rel: [0, 50, 0] }, { rel: [0, 50, 0] }] }));
      if (K.two) {
        const c = add(pre.K.neck, K.ball(u)), pl = K.pole(u), w = K.free.w(u);
        st.hands = [{ pair: c, n: sub(c, pre.K.neck), pole: [pl[0], pl[1], -pl[2]], free: K.free.rel, w }, { pole: pl }];
      } else {
        const S0 = pre.K.arms[0].sh, S1 = pre.K.arms[1].sh, c = add(S1, K.ball(u));
        st.hands = [K.free(u, { S0, S1, c, r, toFig: pre.toFig, toBase: pre.toBase }), { grip: c, pole: K.pole(u) }];
      }
      const sm = left ? mirror(st) : st, S = solve(name, sm), sh = K.shapes(u), hands = left ? [sh[1], sh[0]] : sh;
      const f = figure(name, sp, sm, S, { phase: K.phases.find(([e]) => u < e || e === 2)[1], hands, u });
      f.holding = u >= 1 ? null : K.two ? 'both' : ih;
      f.cover = !K.two && K.both(u);
      f.grip = K.two ? f.world(left ? [st.hands[0].pair[0], st.hands[0].pair[1], -st.hands[0].pair[2]] : st.hands[0].pair) : f.world(gripOf(S.K, ih, r));
      return f;
    }
    const from = at(release).grip, target = o.target || sp.world([sp.base(from)[0] + 300, from[1], 0]);
    const fl = flight(from, target, release, o.arrive ?? release + (release - start) * 0.8, o.height ?? K.height * k);
    // layer says when to draw the ball: 'front' over the whole figure (in the fingers of the near hand, or flying),
    // 'behind' after the far arm and before the rest (in the far hand), 'between' after the body and before the near
    // arm (held in both hands)
    function ball(t) {
      if (t >= release) return { p: fl.at(t), held: null, by: null, layer: 'front', r };
      const f = at(t), h = f.holding;
      return { p: f.grip, held: h, by: 0, layer: h === 'both' || f.cover ? 'between' : h === f.near ? 'front' : 'behind', r, fig: f };
    }
    function frame(t) { const b = ball(t), f = b.fig || at(t); delete b.fig; return { figs: [f], ball: b }; }
    const keys = () => [0.38, 0.72, 0.9, 1, 1.25].map(u => (u <= 1 ? lerp(start, release, u) : lerp(release, end, u - 1)));
    return { at, ball, frame, flight: fl, start, release, end, r, kind, spot: sp, keys,
      events: [{ name: 'release', t: release, fig: 0, hand: K.two ? 'both' : ih, point: from }] };
  }

  // ---------- catching ----------
  // where the hands meet the ball for each kind of catch, in the base frame of the man (scaled to the body), and the
  // hip height, lean and elbows for it
  const CATCH = {
    high: { at: [30, -178], hy: -86, lean: [-0.04, 0.04], pole: [0.2, 0.2, 1], hold: [20, -112] },
    chest: { at: [42, -120], hy: -84, lean: [0.12, 0], pole: [-0.2, 1, 0.7], hold: [20, -110] },
    // a low ball is scooped, the palms up and forward under it
    low: { at: [46, -56], hy: -62, lean: [0.58, 0.35], pole: [-0.8, 0.3, 0.6], hold: [22, -104], n: [0.7, -0.7, 0], give: [-12, -8, 0] },
  };
  function catchPoint(kind, body) { const k = (bodyOf(body).thigh + bodyOf(body).shin) / 85, c = CATCH[kind] || CATCH.chest; return [c.at[0] * k, c.at[1] * k, 0]; }
  // catch({ kind, ready, catch, end, at, yaw, body, r, flight, from }): one figure catching. The hands rise to meet
  // the ball from ready, reach out along its path, take it at catch and give with it, the arms drawing in and the
  // knees bending, then hold it at the chest by end. flight is the ball's flight (Throw.flight), which should end in
  // the hands: the catch is where it ends, and its kind, if not given, is 'high', 'chest' or 'low' by that height.
  // Without a flight the catch is at the kind's own point and the ball comes from from (a world point), or ahead.
  function catchPlan(o) {
    const name = o.body || 'man', B = bodyOf(name), k = (B.thigh + B.shin) / 85, r = o.r ?? 5;
    const tc = o.catch ?? 1, ready = o.ready ?? tc - 0.6, end = o.end ?? tc + 1;
    const fl = o.flight, sp = spotOf(o, o.from || (fl && fl.from));
    const P = fl ? sp.base(fl.to) : catchPoint(o.kind, name);
    const kind = o.kind || (P[1] < -150 * k ? 'high' : P[1] > -80 * k ? 'low' : 'chest'), C = CATCH[kind];
    // the ball's way as it arrives, in the base frame
    const v = fl ? unit(sp.dir(fl.vel(tc))) : unit([-1, 0.15, 0]);
    const reachPt = sub(P, mul(v, 6 * k)), givePt = C.give ? add(P, mul(C.give, k)) : add(P, mul(v, 12 * k)), holdPt = [C.hold[0] * k, C.hold[1] * k, 0];
    const U = t => (t < tc ? (t - ready) / (tc - ready) : 1 + seg(t, tc, end));
    // the knees flex as the hands come up, and bend deeper as the hands give with the ball
    const hy = scaled(k, [[0, -89], [0.7, C.hy - (kind === 'low' ? 0 : 2)], [1, C.hy], [1.3, C.hy + (kind === 'low' ? 3 : 9)], [2, -89]]);
    const lean = curve([[0, 0.03], [0.8, C.lean[0]], [1, C.lean[0]], [1.3, C.lean[1]], [2, 0.03]]);
    const hipX = scaled(k, [[0, 0], [1, 0], [1.3, -3], [2, -3]]);
    const feet = [[9 * k, -13 * k], [9 * k, 13 * k]];
    const hang = [mul([3, 50, 2], k), mul([3, 50, -2], k)];
    function at(t) {
      const u = U(t), uu = Math.max(0, u);
      const st = { hip: [hipX(uu), 0], hy: hy(uu), psi: 0, lean: lean(uu), tilt: 0, face: 'glad', r, feet: feet.map(b => ({ ball: b, a: 0 })) };
      // the hands: hanging, then up to meet the ball's path, back with it at the catch, giving, and in to the chest
      let c, w;
      if (u < 1) { const m = seg(u, 0.75, 1); c = mix(reachPt, P, m * m); w = 1 - ease(u, 0, 0.65); }
      else if (u < 1.3) { const m = seg(u, 1, 1.3); c = mix(P, givePt, 1 - (1 - m) * (1 - m)); w = 0; }
      else { c = mix(givePt, holdPt, ease(u, 1.3, 1.8)); w = 0; }
      const pre = solve(name, Object.assign({}, st, { hands: [{ rel: [0, 50, 0] }, { rel: [0, 50, 0] }] }));
      const pl = u < 1.3 ? C.pole : mix(C.pole, CATCH.chest.pole, ease(u, 1.3, 1.8));
      // the palms face the ball as it comes, then turn in behind it at the chest
      const cf = pre.toFig(c);
      const face = C.n || mul(v, -1), n = mix(unit(face), unit(sub(cf, pre.K.neck)), ease(u, 1.15, 1.6));
      st.hands = [{ pair: cf, n, pole: [pl[0], pl[1], -pl[2]], free: hang, w }, { pole: pl }];
      // eyes on the ball until it is in the hands
      if (fl && t < tc + (end - tc) * 0.2) st.tilt = lookAt(pre.K, pre.toFig(sp.base(fl.at(Math.min(t, tc)))), st.lean);
      else st.tilt = lerp(0.1, 0.25, ease(u, 1.2, 1.5)) - st.lean * 0.5;
      const S = solve(name, st), shape = u < 0 ? 'relaxed' : u < 1 ? 'open' : 'hold';
      const f = figure(name, sp, st, S, { phase: u < 0 ? 'wait' : u < 0.75 ? 'reach' : u < 1 ? 'meet' : u < 1.3 ? 'give' : 'hold', hands: [shape, shape], u, kind });
      f.holding = t >= tc ? 'both' : null;
      f.grip = f.world(cf);
      return f;
    }
    const point = sp.world(P);
    function ball(t) {
      if (t >= tc) { const f = at(t); return { p: f.grip, held: 'both', by: 0, layer: 'between', r, fig: f }; }
      return { p: fl ? fl.at(t) : point, held: null, by: null, layer: 'between', r };
    }
    function frame(t) { const b = ball(t), f = b.fig || at(t); delete b.fig; return { figs: [f], ball: b }; }
    return { at, ball, frame, start: ready, ready, catch: tc, end, r, kind, point, spot: sp, flight: fl,
      events: [{ name: 'catch', t: tc, fig: 0, hand: 'both', point: fl ? fl.to : point }] };
  }

  // ---------- tossing it up and catching it yourself ----------
  // toss({ start, release, catch, end, height, at, yaw, body, hand, r }): a dip with the ball in one hand, a toss up
  // from the shoulder, eyes following it up and down, both hands meeting it in front of the chest and giving with it.
  function toss(o) {
    const name = o.body || 'man', B = bodyOf(name), k = (B.thigh + B.shin) / 85, r = o.r ?? 5, left = o.hand === 'left', ih = left ? 0 : 1;
    const start = o.start ?? 0, release = o.release ?? 1, tc = o.catch ?? 2, end = o.end ?? 3, sp = spotOf(o);
    const U = t => (t < release ? seg(t, start, release) : t < tc ? 1 + seg(t, release, tc) : 2 + seg(t, tc, end));
    // the key past the release keeps the hand moving up as it lets go
    const ballPath = scaled(k, [[0, [16, 46, -6]], [0.55, [16, 52, -4]], [1, [24, 6, -10]], [1.15, [25, -8, -10]]]);
    const leftFree = mul([6, 48, 4], k), POLE = [-0.2, 1, 0.7];
    const hy = scaled(k, [[0, -89], [0.55, -84], [1, -90], [1.9, -88], [2, -88], [2.25, -82], [2.8, -88], [3, -89]]);
    const lean = curve([[0, 0.03], [0.55, 0.06], [1, -0.02], [2, 0.04], [2.25, 0.08], [3, 0.03]]);
    const feet = [[9 * k, -12 * k], [9 * k, 12 * k]];
    const Pc = [26 * k, -122 * k, 0], holdPt = [20 * k, -108 * k, 0];
    function state(u) { return { hip: [0, 0], hy: hy(u), psi: 0, lean: lean(u), tilt: 0.15, face: 'glad', r, feet: feet.map(b => ({ ball: b, a: 0 })) }; }
    const pre0 = u => solve(name, Object.assign({}, state(u), { hands: [{ rel: [0, 50, 0] }, { rel: [0, 50, 0] }] }));
    // the release point, as a right-hander's (it is mirrored with the rest)
    const preR = pre0(1), relC = add(preR.K.arms[1].sh, ballPath(1));
    const relSt = Object.assign({}, state(1), { hands: [{ rel: leftFree }, { grip: relC, pole: POLE }] });
    const flip = p => (left ? [p[0], p[1], -p[2]] : p), relM = solve(name, left ? mirror(relSt) : relSt), fromB = relM.toBase(gripOf(relM.K, ih, r));
    // after letting go the hand carries on up a little from where it let go, then comes down to meet the ball
    const wr0 = flip(sub(relM.K.arms[ih].wr, relM.K.arms[ih].sh));
    const rightFree = curve([[0.9, add(wr0, mul([-1, 18, 0], k))], [1, wr0], [1.12, add(wr0, mul([1, -9, 0], k))], [1.45, add(wr0, mul([-4, 14, 2], k))]]);
    const fl = flight(sp.world(fromB), sp.world(Pc), release, tc, o.height ?? 60 * k);
    const v = flip(unit(sp.dir(fl.vel(tc)))), reachPt = sub(Pc, mul(v, 6 * k)), givePt = add(Pc, mul(v, 10 * k));
    function at(t) {
      const u = U(t), st = state(u), pre = pre0(u);
      if (u < 1) st.hands = [{ rel: leftFree }, { grip: add(pre.K.arms[1].sh, ballPath(u)), pole: POLE }];
      else {
        let c;
        if (u < 2) { const m = seg(u, 1.8, 2); c = mix(reachPt, Pc, m * m); }
        else if (u < 2.3) { const m = seg(u, 2, 2.3); c = mix(Pc, givePt, 1 - (1 - m) * (1 - m)); }
        else c = mix(givePt, holdPt, ease(u, 2.3, 2.8));
        // the palms up under the falling ball, then turned in behind it at the chest
        const n = mix(unit([0.25, -1, 0]), unit(sub(c, pre.K.neck)), ease(u, 2.15, 2.6));
        st.hands = [{ pair: c, n, pole: [POLE[0], POLE[1], -POLE[2]], free: [leftFree, rightFree(u)], w: u < 2 ? 1 - ease(u, 1.25, 1.8) : 0 }, { pole: POLE }];
      }
      // eyes on the ball while it is up
      const bp = flip(sp.base(fl.at(clamp(t, release, tc))));
      st.tilt = u < 0.8 ? 0.15 : u < 2.15 ? lerp(0.15, lookAt(pre.K, bp, st.lean), ease(u, 0.8, 1)) : lerp(lookAt(pre.K, bp, st.lean), 0.2, ease(u, 2.15, 2.5));
      const sm = left ? mirror(st) : st, S = solve(name, sm);
      const sh = u < 1 ? ['relaxed', 'hold'] : u < 2 ? ['open', 'open'] : ['hold', 'hold'];
      const f = figure(name, sp, sm, S, { phase: u < 0.55 ? 'dip' : u < 1 ? 'toss' : u < 1.75 ? 'watch' : u < 2 ? 'reach' : u < 2.4 ? 'catch' : 'hold', hands: left ? [sh[1], sh[0]] : sh, u });
      f.holding = u < 1 ? ih : u < 2 ? null : 'both';
      f.grip = f.holding == null ? null : f.holding === 'both' ? f.world(flip(st.hands[0].pair)) : f.world(gripOf(S.K, f.holding, r));
      return f;
    }
    function ball(t) {
      if (t >= release && t < tc) return { p: fl.at(t), held: null, by: null, layer: 'front', r };
      const f = at(t), h = f.holding;
      return { p: f.grip, held: h, by: 0, layer: h === 'both' ? 'between' : h === f.near ? 'front' : 'behind', r, fig: f };
    }
    function frame(t) { const b = ball(t), f = b.fig || at(t); delete b.fig; return { figs: [f], ball: b }; }
    return { at, ball, frame, flight: fl, start, release, catch: tc, end, r, spot: sp,
      events: [{ name: 'release', t: release, fig: 0, hand: ih, point: fl.from }, { name: 'catch', t: tc, fig: 0, hand: 'both', point: fl.to }] };
  }

  // ---------- kicking ----------
  // kick({ start, plant, contact, end, ball, at, yaw, target, height, body, foot, r }): two approach steps, the
  // second planting the other foot beside the ball at plant; the kicking leg swings back with the knee bent, then
  // through from the hip, the knee snapping straight as the foot meets the ball at contact, and on up in the follow-
  // through with the arms out for balance; the kicking foot lands ahead and the figure settles by end. ball is where
  // the ball rests (a world point on the floor); the figure is placed so its foot meets it. foot 'left' kicks left-
  // footed. The ball rests until contact and then flies to target, height above the straight line.
  function kick(o) {
    const name = o.body || 'man', B = bodyOf(name), k = (B.thigh + B.shin) / 85, r = o.r ?? 11 * Math.min(1, k * 1.15), left = o.foot === 'left';
    const start = o.start ?? 0, plant = o.plant ?? 1, contact = o.contact ?? 1.5, end = o.end ?? 2.5;
    const U = t => (t < plant ? seg(t, start, plant) : t < contact ? 1 + seg(t, plant, contact) : 2 + seg(t, contact, end));
    const psiAt = curve([[0, 0.05], [1, 0.12], [2, 0], [2.4, -0.12], [3, 0]]);
    const hipX = scaled(k, [[0, -62], [0.45, -36], [1, -8], [2, 0], [2.35, 10], [2.7, 26], [3, 30]]);
    const hy = scaled(k, [[0, -88], [0.45, -84], [1, -82], [1.5, -84], [2, -84.5], [2.35, -86], [2.7, -84], [3, -88]]);
    const lean = curve([[0, 0.1], [0.5, 0.12], [1, -0.04], [1.6, 0.02], [2, -0.12], [2.35, -0.22], [2.7, 0.05], [3, 0.04]]);
    // the plant foot (0) and the kicking foot (1): their spots, and the kicking leg's swing by angles
    const R0 = [-70 * k, 10 * k], R1 = [-24 * k, 9 * k], L0 = [-40 * k, -10 * k], Lp = [27 * k, -14 * k];
    const swing = [[1.3, [-0.4, 1.9, -0.9]], [1.75, [0.35, 1.7, -0.8]], [2, [0.9, 1.35, -0.8]], [2.2, [1.1, 0.2, -0.45]], [2.35, [1.12, 0.15, -0.35]]];
    function state(u, legAt) {
      const psi = psiAt(u);
      const plantFoot = u < 0.5 ? { ball: L0, a: lerp(0, -0.3, ease(u, 0.3, 0.5)) } : u < 1 ? stepFoot(u, 0.5, 1, L0, Lp, -0.3, 10 * k, psiAt) : { ball: Lp, a: 0 };
      let kf;
      if (u < 0.05) kf = { ball: R0, a: 0 };
      else if (u < 0.45) kf = stepFoot(u, 0.05, 0.45, R0, R1, 0, 10 * k, psiAt);
      else if (u < 0.75) kf = { ball: R1, a: -0.6 * ease(u, 0.55, 0.75) };
      else if (u < 2.35) kf = { leg: legAt(u), a: legA(u), out: 0 };
      else if (u < 2.7) kf = stepFoot(u, 2.35, 2.7, [follow], [52 * k, 8 * k], -0.35, 0, psiAt);
      else kf = { ball: [52 * k, 8 * k], a: 0 };
      return { hip: [hipX(u), 0], hy: hy(u), psi, lean: lean(u), tilt: -lean(u) * 0.6 + 0.12, face: 'glad', r, feet: [plantFoot, kf] };
    }
    // the kicking leg's angles where it leaves the floor, so its swing starts from there
    let legA = () => 0, follow = [0, 0, 0];
    const toeOff = solve(name, Object.assign(state(0.7499, () => [0, 0]), { hands: [{ rel: [0, 50, 0] }, { rel: [0, 50, 0] }] }));
    const legKeys = curve([[0.75, toeOff.pose.legs[1]], ...swing.map(([u, v]) => [u, [v[0], v[1]]])]);
    legA = curve([[0.75, -0.6], ...swing.map(([u, v]) => [u, v[2]])]);
    // the kicking ankle at the end of the follow-through, where the step down starts
    { const S = solve(name, Object.assign(state(2.3499, legKeys), { hands: [{ rel: [0, 50, 0] }, { rel: [0, 50, 0] }] })); follow = S.toBase(S.K.legs[1].ankle); }
    // the arms: a small swing in the approach, then out wide for balance, the far one forward and the near one back
    const armsAt = u => {
      const bal = ease(u, 0.8, 1.6) * (1 - ease(u, 2.5, 3));
      const sw = Math.sin(Math.PI * clamp(u / 0.5, 0, 2)) * (1 - ease(u, 0.8, 1.2));
      const far = mix(mul([4 - 14 * sw, 48, 4], k), mul([22, -2, -44], k), bal), nearA = mix(mul([4 + 14 * sw, 48, -4], k), mul([-26, 30, 26], k), bal);
      return [{ rel: far, pole: [0, 1, -1] }, { rel: nearA, pole: [-0.3, 1, 1] }];
    };
    const flipSt = st => (left ? mirror(st) : st);
    // where the foot meets the ball: the top of the foot 10 along from the ankle, and the ball resting against it
    const footTop = (K, i) => {
      const L = K.legs[i], f = unit(sub(L.toe, add(L.ankle, [0, SOLE, 0]))), n = [f[1], -f[0], 0];
      return add(add(add(L.ankle, mul(f, 10)), [0, 4.3, 0]), mul(n, 3));
    };
    // solved on the body as drawn (mirrored for a left foot), since People's two sides are not quite alike
    const Sc = solve(name, flipSt(Object.assign(state(2, legKeys), { hands: armsAt(2) })));
    const top = Sc.toBase(footTop(Sc.K, left ? 0 : 1)), dy = -r - top[1], ballFig = [top[0] + Math.sqrt(Math.max(0, r * r - dy * dy)), -r, top[2]];
    // place the figure so its foot meets the ball where it rests
    const yaw0 = o.yaw ?? (o.target && o.ball ? Math.atan2(o.target[2] - o.ball[2], o.target[0] - o.ball[0]) : 0);
    const c0 = Math.cos(yaw0), s0 = Math.sin(yaw0);
    const atSpot = o.ball ? [o.ball[0] - (ballFig[0] * c0 - ballFig[2] * s0), o.ball[2] - (ballFig[0] * s0 + ballFig[2] * c0)] : o.at || [0, 0];
    const sp = spotOf({ at: atSpot, yaw: yaw0 }), rest = sp.world(ballFig);
    const target = o.target || sp.world([ballFig[0] + 320 * k, -r, ballFig[2]]);
    const fl = flight(rest, target, contact, o.arrive ?? contact + (end - contact) * 0.9, o.height ?? 70 * k);
    function at(t) {
      const u = U(t), st = state(u, legKeys);
      st.hands = armsAt(u);
      const sm = flipSt(st), S = solve(name, sm), bal = u > 0.9 && u < 2.6 ? 'open' : 'relaxed';
      const ph = u < 0.5 ? 'approach' : u < 1 ? 'plant' : u < 1.6 ? 'backswing' : u < 2 ? 'swing' : u < 2.6 ? 'follow' : 'recover';
      const f = figure(name, sp, sm, S, { phase: ph, hands: [bal, bal], u });
      f.holding = null;
      f.foot = f.world(footTop(S.K, left ? 0 : 1));
      return f;
    }
    function ball(t) { return { p: t < contact ? rest : fl.at(t), held: null, by: null, layer: 'front', r }; }
    function frame(t) { return { figs: [at(t)], ball: ball(t) }; }
    return { at, ball, frame, flight: fl, start, plant, contact, end, r, rest, spot: sp,
      events: [{ name: 'contact', t: contact, fig: 0, hand: 'foot', foot: left ? 0 : 1, point: rest }] };
  }

  // ---------- a pass between two figures ----------
  // pass({ from, to, kind, catchAt, start, release, catch, ready, end, throwEnd, height, r }): one figure throws to
  // another and the other catches it, both timed to the one ball. from and to are the figures, each { at: [x, z],
  // body, hand }; they face each other. kind is the throw ('overhand', 'underhand', 'chest' or 'overhead') and
  // catchAt where it is caught ('high', 'chest' or 'low'). The thrower winds up from start and lets go at release,
  // the ball flies to the catcher's hands and arrives at catch, and the catcher's hands rise from ready (by default
  // a little before the release) and give with it. throwEnd is when the thrower's follow-through settles (end).
  // at(t) gives { a, b, ball }: the thrower, the catcher and the ball ({ p, held, by: 'a' | 'b' | null, layer, r }).
  function pass(o) {
    const A = o.from || {}, Bo = o.to || {}, aAt = A.at || [-120, 0], bAt = Bo.at || [120, 0];
    const yawA = Math.atan2(bAt[1] - aAt[1], bAt[0] - aAt[0]), yawB = yawA + Math.PI;
    const start = o.start ?? 0, release = o.release ?? 1, tc = o.catch ?? 2, end = o.end ?? 3;
    const kind = o.kind || 'overhand', catchAt = o.catchAt || (kind === 'underhand' ? 'chest' : 'chest');
    const spB = spotOf({ at: bAt, yaw: yawB }), P = spB.world(catchPoint(catchAt, Bo.body));
    const thrower = plan({ kind, start, release, end: o.throwEnd ?? end, at: aAt, yaw: yawA, body: A.body, hand: A.hand, r: o.r, target: P, arrive: tc, height: o.height });
    const r = thrower.r, fl = thrower.flight;
    const catcher = catchPlan({ kind: catchAt, ready: o.ready ?? release - (release - start) * 0.3, catch: tc, end, at: bAt, yaw: yawB, body: Bo.body, r, flight: fl });
    function at(t) {
      const a = thrower.at(t), b = catcher.at(t);
      let ball;
      if (t < release) ball = { p: a.grip, held: a.holding, by: 'a', r, layer: a.holding === 'both' || a.cover ? 'between' : a.holding === a.near ? 'front' : 'behind' };
      else if (t < tc) {
        const p = fl.at(t), near = len(sub(p, P)) < 2 * r + 34;
        ball = { p, held: null, by: null, r, layer: near ? 'between' : 'front' };
      } else ball = { p: b.grip, held: 'both', by: 'b', r, layer: 'between' };
      return { a, b, ball };
    }
    function frame(t) { const n = at(t); return { figs: [n.a, n.b], ball: Object.assign({}, n.ball, { by: n.ball.by === 'a' ? 0 : n.ball.by === 'b' ? 1 : null }) }; }
    return { at, frame, flight: fl, thrower, catcher, start, release, catch: tc, end, r, arc: fl.arc,
      events: [{ name: 'release', t: release, fig: 0, hand: thrower.events[0].hand, point: fl.from }, { name: 'catch', t: tc, fig: 1, hand: 'both', point: fl.to }],
      keys: () => thrower.keys().concat([tc]) };
  }

  // ---------- checking ----------
  // check(plan, { n }): samples a plan (any of the above) n times from its start to its end and at its release,
  // catch or contact, and measures the figures as Body3D draws them from their poses: held, how far the ball strays
  // from the hands holding it; release and catch, how far it is from the hands there; touch, how far the kicking foot
  // misses the ball at contact; slide, how far a planted foot's ball moves while it is down; sink and hover, how far
  // a planted foot goes into the floor or floats above it. All in figure units.
  function check(pl, o = {}) {
    const n = o.n ?? 80, t0 = pl.start, t1 = pl.end, ts = [];
    for (let i = 0; i <= n; i++) ts.push(lerp(t0, t1, i / n));
    pl.events.forEach(e => ts.push(e.t));
    ts.sort((a, b) => a - b);
    const out = { held: 0, release: null, catch: null, touch: null, slide: 0, sink: 0, hover: 0 };
    const down = {};
    const placeOf = f => q => [f.x + q[0] * Math.cos(f.yaw) - q[2] * Math.sin(f.yaw), q[1], f.z + q[0] * Math.sin(f.yaw) + q[2] * Math.cos(f.yaw)];
    // a world point in a figure's own frame
    const local = (f, P) => { const x = P[0] - f.x, z = P[2] - f.z, c = Math.cos(f.yaw), s = Math.sin(f.yaw); return [x * c + z * s, P[1], -x * s + z * c]; };
    for (const t of ts) {
      const fr = pl.frame(t);
      fr.figs.forEach((f, j) => {
        const K = skeleton(f.body, f.pose), W = placeOf(f), fw = [Math.cos(f.yaw), 0, Math.sin(f.yaw)];
        K.legs.forEach((L, i) => {
          const key = `${j}.${i}`;
          if (!f.feet[i]) { delete down[key]; return; }
          const toe = W(L.toe), heel = W(L.heel), b = sub(toe, mul(fw, TOE - BALL));
          if (!down[key]) down[key] = b;
          out.slide = Math.max(out.slide, Math.hypot(b[0] - down[key][0], b[2] - down[key][2]));
          const touch = Math.max(heel[1] + 1, toe[1] + 0.5);
          out.sink = Math.max(out.sink, touch); out.hover = Math.max(out.hover, -touch);
        });
        if (fr.ball.by === j && fr.ball.held != null) out.held = Math.max(out.held, missOf(K, fr.ball.held, pl.r, local(f, fr.ball.p)));
      });
      pl.events.forEach(e => {
        if (e.t !== t) return;
        const f = fr.figs[e.fig], K = skeleton(f.body, f.pose), W = placeOf(f);
        if (e.hand === 'foot') {
          const L = K.legs[e.foot], fd = unit(sub(L.toe, add(L.ankle, [0, SOLE, 0]))), top = add(add(add(L.ankle, mul(fd, 10)), [0, 4.3, 0]), mul([fd[1], -fd[0], 0], 3));
          out.touch = +(len(sub(W(top), e.point)) - pl.r).toFixed(2);
        } else out[e.name] = +missOf(K, e.hand, pl.r, local(f, e.point)).toFixed(2);
      });
    }
    for (const k of ['held', 'slide', 'sink', 'hover']) out[k] = +out[k].toFixed(2);
    return out;
  }

  // ---------- on screen ----------
  // a world point on the screen, in figure units from the world origin's screen point, seen from a little above
  const screen = (P, elev = 0.1) => [P[0], P[1] * Math.cos(elev) + P[2] * Math.sin(elev)];
  // where to draw a figure record: its screen point (origin x, y and scale s) and yaw, as Dance.place gives them
  const place = (f, x, y, s, elev = 0.1) => ({ x: x + f.x * s, y: y + f.z * Math.sin(elev) * s, yaw: f.yaw, near: f.near });

  return { plan, catch: catchPlan, toss, kick, pass, flight, bounce, check, skeleton, gripOf, missOf, solve, mirror, screen, place, curve, catchPoint, BODY, KINDS: Object.keys(KINDS) };
});
