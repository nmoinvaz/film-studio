// Pair: two people greeting and holding each other. A handshake, a high five, a fist bump, a hug, a hug that lifts
// one off the ground, a kiss on the cheek, a hand on the other's shoulder, a bow to each other, an adult lifting a
// child up and setting them down, and two people walking hand in hand. Two-person contact is where poses break most,
// because the hands have to meet exactly, so every contact here is solved from both bodies: a short and a tall figure
// still meet hand to hand, a hug's hands land on the other's back at the right height, and a kiss lands on the cheek.
// The taller one leans and looks down, the shorter looks up, and an adult crouches to a child when it has to.
//
// Each interaction is a plan with its own times, like Jump.plan: start to meet steps in and reaches, meet to release
// is the contact (the pumps, the squeeze and sway, the lift, the kiss), and release to end lets go. Times are in any
// one unit. Every moment is a pure function of t, so any frame can be drawn on its own and loops join.
//
// Units are the figure's own, about 175 tall, y down. The pair has its own frame: its origin is on the floor midway
// between the two, X runs from A toward B, and Z comes toward the viewer when the pair is seen in profile. A faces +X
// and B faces back at A (yaw PI), except walking (both face +X side by side) and a child riding on an adult's hip
// (facing the adult's side). Each pose is in its own figure's frame, x forward, its origin on the floor, in People's
// and Body3D's terms: lean, tilt, face, legs, feet, legOut, dx, dy, and arms as { to, z, pole } hands reached for in
// the round, so the elbows swing out to the side the way Body3D draws them.
//
//   const P = Pair.plan('hug', { a: 'man', b: 'woman', start: 0, meet: 1, release: 3, end: 4 });
//   const S = P.at(t);   // S.a, S.b: { pose, x, z, yaw, hands, planted, near }; S.contact, S.phase, S.layer
//   Pair.draw(B3, g, { a: HE, b: SHE }, S, x, GROUND, s, base);    // base 0 is profile, -0.55 three-quarter
//
// Drawing order matters as much as the poses. Pair.place gives the draws in order with Body3D's pass for each. A
// hug is drawn as the slow-dance embrace in first-last-everything: both far arms first, so they go behind the
// bodies, then the further body and the nearer one, then the near arms over the other's back, the arm that goes
// over the shoulders last. Four interlocking arms read as a tangle at 1080p, so the far arms always hide. A hand
// that rests on the other (a shoulder, an arm, a held child) is drawn after the other's body.
//
//   Pair.plan(kind, o)   kind and its own options:
//     'handshake'  { pumps (3) }            'highfive'   a slap high between them      'fistbump'
//     'hug'        { sway (2), over ('a' or 'b': whose arms go over the shoulders), press, dz }
//     'lift'       a hug that lifts B off the ground, { height }; a grown-up crouched to a child stands up with it
//     'kiss'       A kisses B's cheek       'shoulder'   A rests a hand on B's shoulder, { pats (2) }
//     'bow'        { depth (0.6 radians), lag (B after A), hands ('sides' or 'front') }
//     'carry'      adult A lifts child B, { hold: 'hip' | 'overhead' }
//     'walk'       hand in hand, { speed or rate (strides per unit), ahead (B ahead of A), apart, near ('a' or
//                  'b': who walks on the near side; the shorter by default) }
//     and for all: a, b (People's body names 'man', 'woman', 'child', 'old', 'big', or bone tables), start, meet,
//     release, end, step (how far each steps in; a child takes a shorter step)
//   P.at(t)     both figures (pose, where each stands and faces, the hand shapes, which feet are planted), the
//               contact point in the pair frame, phase, layer and top (for Pair.place), and the misses at contact
//   P.keys()    the telling moments with labels, for onion skins and studies
//   Pair.place(S, x, y, s, base, elev)  the draws in order: { who, x, y, yaw, roll, pass, near }
//   Pair.draw(B3, g, looks, S, x, y, s, base, o)  draws both through Body3D in that order
//   Pair.screen(p, x, y, s, base, elev)  where a pair-frame point lands on the screen, for ticks and crops
//   Pair.check(P, o)  how far the plan misses, worst over the whole plan, in figure units: hands (the two hands at
//               contact, or a hand from where it rests), back (a hug's hands from the other's back), mouth (a kiss
//               from the cheek), slide, sink and hover (planted feet)
//   Pair.joints(body, pose)  the joints as Body3D draws them, in the figure's frame; Pair.BODY the bodies
//   Pair.toPair(F, p), Pair.toOwn(F, P)  a point from a figure's frame (F is S.a or S.b) to the pair's, and back
//
// Hand shapes come with each pose, far then near, for js/hands.js: 'relaxed', 'open' (reaching, a palm on a back or
// a shoulder, a high five), 'fist' and 'hold' (gripping a hand or a child). Body3D draws every hand the same, so the
// shape is for films that can draw it. Body3D can't turn the head, so heads pass side by side in a hug and a kiss by
// standing the two a little apart in Z, and the kiss's head turn is returned as pose.turn for films that draw it.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Pair = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const PI = Math.PI;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, u) => a + (b - a) * u;
  const seg = (t, a, b) => (b > a ? clamp((t - a) / (b - a), 0, 1) : t >= b ? 1 : 0);
  const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  const ease = (t, a, b) => smooth(seg(t, a, b));
  // late and fast, landing on the key: a slap or a bump
  const hit = u => smooth((u - 0.3) / 0.7);
  const val = (v, t) => (typeof v === 'function' ? v(t) : v);
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = a => Math.hypot(a[0], a[1], a[2]), unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const lerp3 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
  const dist = (a, b) => len(sub(a, b));
  const rot = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];
  const sideOf = i => (i ? 1 : -1);

  // the palm's centre and a fist's knuckles past the wrist, and half a hand's thickness, as Body3D draws the hand (a
  // capsule from 1 to 10 past the wrist along the forearm)
  const PALM = 5, TIP = 11, HAND = 2.7;

  // People's bones and Body3D's widths: sh is the shoulder joint out from the spine, hipZ the hip joint, chest the
  // ribcage's half depth, height and width, waist the coat or bodice round the hips, coat what the clothes add
  const BODY = {
    man: { torso: 54, thigh: 43, shin: 42, up: 29, fore: 27, head: 1, sh: 17, hipZ: 8.5, chest: [11, 15, 14], waist: 12.5, coat: 1.5 },
    old: { torso: 52, thigh: 42, shin: 40, up: 28, fore: 26, head: 1, sh: 17, hipZ: 8.5, chest: [11, 15, 14], waist: 12.5, coat: 1.5 },
    woman: { torso: 50, thigh: 40, shin: 38, up: 26, fore: 24, head: 0.95, sh: 14.5, hipZ: 9, chest: [10, 14, 12], waist: 10.5, coat: 0.6, bare: true },
    big: { torso: 58, thigh: 44, shin: 42, up: 30, fore: 28, head: 1.08, sh: 20, hipZ: 10, chest: [13, 17, 17], waist: 14.5, coat: 3.5 },
    child: { torso: 34, thigh: 26, shin: 25, up: 18, fore: 16, head: 0.82, sh: 10.5, hipZ: 5.5, chest: [7.5, 10, 9], waist: 9.5, coat: 1.5 },
  };
  function dims(b) {
    if (b && b.reach && b.stand) return b;
    const name = typeof b === 'string' ? b : (b && b.body) || 'man';
    const D = Object.assign({ name }, BODY[name] || BODY.man, typeof b === 'object' ? b : {});
    D.leg = D.thigh + D.shin;
    D.reach = D.up + D.fore;
    // the hip joint's height standing easy, feet 4 either side of it and the knees all but straight
    D.stand = -(5 + Math.sqrt((D.leg * 0.997) ** 2 - 2.5 ** 2));
    return D;
  }

  // ---------- the figure as Body3D draws it ----------
  // Body3D's two-bone reach in 3D from shoulder S toward T, the elbow bowed toward pole
  function reach(S, T, a, b, pole) {
    const d = sub(T, S), full = len(d) || 1e-6, L = clamp(full, Math.abs(a - b) + 0.5, (a + b) * 0.999), u = mul(d, 1 / full);
    const cosA = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
    let n = sub(pole, mul(u, dot(pole, u)));
    if (len(n) < 1e-4) n = cross(u, [0, 0, 1]);
    n = unit(n);
    return { sh: S, el: add(S, add(mul(u, a * cosA), mul(n, a * sinA))), wr: add(S, mul(u, L)) };
  }
  // People's solve lifted into the round as Body3D's skeleton does it: the near limbs set out to +z, legs turned out
  // by legOut and the figure dropped so its lower foot stays down, hands given a z reached for in 3D
  function joints(body, pose) {
    const D = dims(body), T = D.torso, lean = pose.lean || 0, tilt = pose.tilt || 0;
    const L2 = pose.legs.map(([a, b], i) => {
      const hx = i ? 1.5 : -1.5, k = [hx + Math.sin(a) * D.thigh, Math.cos(a) * D.thigh];
      return { hx, k, an: [k[0] + Math.sin(a - b) * D.shin, k[1] + Math.cos(a - b) * D.shin] };
    });
    const low = Math.max(L2[0].an[1], L2[1].an[1]), LO = pose.legOut || [0, 0];
    const tc = [Math.cos(LO[0] || 0), Math.cos(LO[1] || 0)], ts = [-Math.sin(LO[0] || 0), Math.sin(LO[1] || 0)];
    const drop = low - Math.max(L2[0].an[1] * tc[0], L2[1].an[1] * tc[1]);
    const hx = pose.dx || 0, Y = -(low + 5) + (pose.dy || 0) + (pose.bob || 0) + drop;
    const legs = L2.map((L, i) => {
      const z = sideOf(i) * D.hipZ, P = p => [hx + p[0], Y + p[1] * tc[i], z + p[1] * ts[i]];
      return { hip: [hx + L.hx, Y, z], knee: P(L.k), ankle: P(L.an) };
    });
    const hip = [hx, Y, 0], neck = [hx + T * Math.sin(lean), Y - T * Math.cos(lean), 0];
    const ho = rot([3, -18 * D.head], lean + tilt * 0.3), head = [neck[0] + ho[0], neck[1] + ho[1], 0];
    const sh = [0, 1].map(i => { const o = rot([i ? 1.5 : -2.5, 3], lean); return [neck[0] + o[0], neck[1] + o[1], sideOf(i) * D.sh]; });
    const arms = sh.map((S, i) => {
      const q = (pose.arms || [])[i];
      if (q && q.to && q.z != null) return reach(S, [q.to[0], q.to[1] + drop, q.z], D.up, D.fore, q.pole || [-0.25, 1, sideOf(i)]);
      if (q && q.to) {
        // People's own reach in the profile plane
        const dx = q.to[0] - S[0], dy = q.to[1] + drop - S[1], full = Math.hypot(dx, dy), dd = Math.min(full, D.reach * 0.999);
        const ca = clamp((D.up * D.up + dd * dd - D.fore * D.fore) / (2 * D.up * dd), -1, 1), ang = Math.atan2(dy, dx) + (q.bend ?? 1) * Math.acos(ca), r = full > dd ? dd / full : 1;
        return { sh: S, el: [S[0] + Math.cos(ang) * D.up, S[1] + Math.sin(ang) * D.up, S[2]], wr: [S[0] + dx * r, S[1] + dy * r, S[2]] };
      }
      const A = Array.isArray(q) ? q : [0, 0.2], el = add(S, [Math.sin(A[0]) * D.up, Math.cos(A[0]) * D.up, 0]);
      return { sh: S, el, wr: add(el, [Math.sin(A[0] + A[1]) * D.fore, Math.cos(A[0] + A[1]) * D.fore, 0]) };
    });
    const hand = i => { const A = arms[i], d = unit(sub(A.wr, A.el)); return { d, wr: A.wr, palm: add(A.wr, mul(d, PALM)), tip: add(A.wr, mul(d, TIP)) }; };
    const along = (u, dx = 0) => { const q = rot([dx, -T * u], lean); return [hx + q[0], Y + q[1], 0]; };
    // a point on the head in its own frame (x forward, y down, z to the near side), turned by the lean and the nod
    const HL = p => { const q = rot([p[0] * D.head, p[1] * D.head], lean + tilt * 0.8); return [head[0] + q[0], head[1] + q[1], p[2] * D.head]; };
    return { D, hip, neck, head, sh, arms, legs, drop, lean, along, HL, hand };
  }
  // the torso's cross-section u along it (0 the hip joint, 1 the neck): half its depth and half its width, round the
  // coat or bodice Body3D draws, straight down the back to the hips and rounding over the top of the ribcage
  function section(D, u) {
    const rx = D.chest[0] + D.coat, rz = D.chest[2] + (D.bare ? 0 : 1.5);
    if (u <= 0.7) { const k = clamp(u / 0.7, 0, 1); return [lerp(D.waist, rx, k), lerp(D.waist, rz, k)]; }
    const e = clamp((u - 0.7) * D.torso / (D.chest[1] + 1), 0, 0.97), f = Math.sqrt(1 - e * e);
    return [rx * f, rz * f];
  }
  // a point on the back of the torso, u up it and q across it (-1 its far side, 0 the spine, 1 its near side), lifted
  // out off the surface; in the figure's frame
  function backAt(J, u, q, out = 0) {
    const [rx, rz] = section(J.D, u), c = J.along(u), f = [Math.cos(J.lean), Math.sin(J.lean)];
    const bx = -rx * Math.sqrt(Math.max(0, 1 - q * q)), bz = q * rz, nx = bx / (rx * rx), nz = bz / (rz * rz), nl = Math.hypot(nx, nz) || 1;
    const n = [f[0] * nx / nl, f[1] * nx / nl, nz / nl];
    return add([c[0] + f[0] * bx, c[1] + f[1] * bx, bz], mul(n, out));
  }
  // how far a point (figure frame) is outside the torso's surface; less than 0 inside it
  function toSurface(J, p) {
    const ax = [Math.sin(J.lean), -Math.cos(J.lean)], f = [Math.cos(J.lean), Math.sin(J.lean)], rel = [p[0] - J.hip[0], p[1] - J.hip[1]];
    const u = (rel[0] * ax[0] + rel[1] * ax[1]) / J.D.torso, x = rel[0] * f[0] + rel[1] * f[1], z = p[2];
    const [rx, rz] = section(J.D, clamp(u, 0, 1)), r = Math.hypot(x, z), rho = Math.hypot(x / rx, z / rz) || 1;
    return r - r / rho;
  }

  // ---------- frames ----------
  // F: { x, z, yaw } a figure's origin in the pair frame and its facing (0 along +X, PI back along -X)
  const toPair = (F, p) => { const c = Math.cos(F.yaw), s = Math.sin(F.yaw); return [F.x + p[0] * c - p[2] * s, p[1], F.z + p[0] * s + p[2] * c]; };
  const toOwn = (F, P) => { const c = Math.cos(F.yaw), s = Math.sin(F.yaw), dx = P[0] - F.x, dz = P[2] - F.z; return [dx * c + dz * s, P[1], -dx * s + dz * c]; };

  // ---------- legs and feet ----------
  // a two-bone leg reaching from its hip joint toward an ankle (dx, dy), the knee forward: [thigh angle, knee bend]
  function leg2(dx, dy, th, sh) {
    const d = Math.hypot(dx, dy) || 1e-6, r = Math.min(d, (th + sh) * 0.9999), ang = Math.atan2(dy, dx) - Math.acos(clamp((th * th + r * r - sh * sh) / (2 * th * r), -1, 1));
    const kx = Math.cos(ang) * th, ky = Math.sin(ang) * th, a = Math.atan2(kx, ky);
    return [a, a - Math.atan2(dx * r / d - kx, dy * r / d - ky)];
  }
  // a pose from a posture q: { hip: [x, y] (the hip joint in the figure's frame), lean, tilt, face, side, turn,
  // feet: [{ x, z, up, point, planted }, ..] (ankles over the floor: z out from the hip joint to the foot's own side),
  // legs and legW (leg angles to blend toward, for a figure off the ground), legOut (more turn-out for those), free
  // (don't lower the hips to reach the feet) }. The legs are solved to the feet in the round, turned out by just as
  // much as the feet stand apart, so a planted foot stays exactly where it is, and dy puts the hips where q says.
  function trunk(D, q) {
    const feet = q.feet, legs = [], rel = [], fa = [], LO = [], r = D.leg * 0.997;
    let hip = q.hip.slice();
    if (!q.free) for (let i = 0; i < 2; i++) {
      // the hips come down as far as a foot needs to stay in reach
      const f = feet[i], dx = f.x - (hip[0] + (i ? 1.5 : -1.5)), lat = f.z || 0;
      hip[1] = Math.max(hip[1], -5 - (f.up || 0) - Math.sqrt(Math.max(0, r * r - dx * dx - lat * lat)));
    }
    for (let i = 0; i < 2; i++) {
      const f = feet[i], lat = f.z || 0, Hy = Math.max(1e-3, -5 - (f.up || 0) - hip[1]), o = (lat ? Math.atan2(lat, Hy) : 0) + (q.legOut || 0);
      let [a, b] = leg2(f.x - (hip[0] + (i ? 1.5 : -1.5)), q.legOut ? Hy / Math.cos(o) : Math.hypot(Hy, lat), D.thigh, D.shin);
      if (q.legs && q.legW > 0) { a = lerp(a, q.legs[i][0], q.legW); b = lerp(b, q.legs[i][1], q.legW); }
      legs.push([a, b]);
      LO.push(o);
      rel.push((Math.cos(a) * D.thigh + Math.cos(a - b) * D.shin) * Math.cos(o));
      // Body3D draws the foot at (thigh - knee) * 0.45 - feet: flat on the floor, or pointed when lifted
      fa.push((a - b) * 0.45 + (f.point || 0));
    }
    const pose = {
      lean: q.lean || 0, tilt: q.tilt || 0, face: q.face || 'glad', legs, feet: fa, legOut: LO,
      dx: hip[0], dy: hip[1] + 5 + Math.max(rel[0], rel[1]), side: q.side || 0, turn: q.turn || 0, arms: [[0, 0.2], [0, 0.2]],
    };
    return { pose, J: joints(D, pose), planted: feet.map(f => f.planted !== false && !(f.up > 0.01)) };
  }
  // a foot from its steps [{ t0, t1, to, z }]: planted between steps, lifted on an arc during one
  function footAt(x0, z0, steps, t) {
    let x = x0, z = z0;
    for (const s of steps) {
      if (t >= s.t1) { x = s.to; z = s.z ?? z; continue; }
      if (t > s.t0) {
        const u = (t - s.t0) / (s.t1 - s.t0), e = smooth(u);
        return { x: lerp(x, s.to, e), z: lerp(z, s.z ?? z, e), up: Math.sin(PI * u) * (3 + 0.1 * Math.abs(s.to - x)), point: 0.3 * Math.sin(PI * u), planted: false };
      }
      break;
    }
    return { x, z, up: 0, point: 0, planted: true };
  }
  // where a figure stands over time: moves [[t0, t1, from, to]] each carry the stance's centre in two steps, leading
  // with the front foot going forward and the back foot going back; the hips go with them. o: { wide (each foot ahead
  // or behind the hips), z0 (the feet out from the hips at first), z (where the steps put them) }
  function stepper(moves, o = {}) {
    const wide = o.wide ?? 4, z0 = o.z0 ?? o.z ?? 0, z1 = o.z ?? z0, fs = [[], []], c0 = moves.length ? moves[0][2] : 0;
    for (const [t0, t1, from, to] of moves) {
      if (Math.abs(to - from) < 0.5) continue;
      const d = t1 - t0, lead = to > from ? 1 : 0;
      fs[lead].push({ t0, t1: t0 + 0.55 * d, to: to + sideOf(lead) * wide, z: z1 });
      fs[1 - lead].push({ t0: t0 + 0.4 * d, t1, to: to - sideOf(lead) * wide, z: z1 });
    }
    return {
      hip: t => { let c = c0; for (const [t0, t1, from, to] of moves) if (t > t0) c = lerp(from, to, ease(t, t0 + 0.08 * (t1 - t0), t1 - 0.04 * (t1 - t0))); return c; },
      foot: (i, t) => footAt(c0 + sideOf(i) * wide, z0, fs[i], t),
    };
  }
  // crouching k (0 standing .. 1 a deep squat): the hips drop and go back and the body leans over. The knees part
  // only as far as the feet stand apart (Body3D turns the whole leg out), so a figure that will crouch deep stands
  // with its feet out to the sides, SPREAD at the deepest
  const crouch = (D, k) => ({ drop: k * 0.5 * D.leg, back: k * 0.32 * D.thigh, lean: k * 0.42 });
  const SPREAD = k => 2 + 11 * k;
  // a standing posture over a stepper; q's numbers may be functions of t: k (crouch), lean, tilt, face, side, turn,
  // dx (the hips moved), rise (the hips raised)
  function posture(D, st, t, q = {}) {
    const cr = crouch(D, val(q.k, t) || 0);
    return {
      hip: [st.hip(t) - cr.back + (val(q.dx, t) || 0), D.stand + cr.drop - (val(q.rise, t) || 0)],
      lean: (val(q.lean, t) || 0) + cr.lean, tilt: val(q.tilt, t) || 0, face: val(q.face, t) || 'glad', side: val(q.side, t) || 0, turn: val(q.turn, t) || 0,
      feet: [st.foot(0, t), st.foot(1, t)],
    };
  }
  const STILL = stepper([]);
  const figAt = (D, q) => trunk(D, posture(D, q.k ? stepper([], { z: SPREAD(q.k) }) : STILL, 0, q)).J;
  // the smallest k in 0..1 where f(k) reaches 0, for f rising with k
  function solveK(f) {
    if (f(0) >= 0) return 0;
    if (f(1) <= 0) return 1;
    let lo = 0, hi = 1;
    for (let n = 0; n < 26; n++) { const m = (lo + hi) / 2; if (f(m) < 0) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }

  // ---------- arms ----------
  // an arm moved through keys [time, target, shape, ease]. A target is a function of the moment (ctx, arm index)
  // giving { p: the point in the pair frame, k: how far past the wrist that point is (0 the wrist, PALM, TIP), pole:
  // which way the elbow bows, in the figure's frame }. Targets are worked out afresh each frame from both bodies, so
  // a hand on the other's back stays on it as they sway. A hand closes on a grip only as it arrives.
  function track(keys) {
    return (t, ctx, i) => {
      let n = 0;
      while (n < keys.length - 1 && t >= keys[n + 1][0]) n++;
      const K0 = keys[n], K1 = keys[n + 1], g0 = K0[1](ctx, i);
      if (!K1 || t <= K0[0]) return Object.assign({ shape: K0[2] }, g0);
      const u = (t - K0[0]) / (K1[0] - K0[0]), e = (K1[3] || smooth)(u), g1 = K1[1](ctx, i);
      return { p: lerp3(g0.p, g1.p, e), k: lerp(g0.k, g1.k, e), pole: unit(lerp3(g0.pole, g1.pole, e)), shape: u >= (K1[2] === 'hold' ? 0.97 : 0.45) ? K1[2] : K0[2] };
    };
  }
  // the wrist target that brings the point k past the wrist onto P, the forearm's direction found by reaching
  function aim(S, P, k, pole, D) {
    let W = P;
    for (let n = 0; n < 12 && k; n++) { const R = reach(S, W, D.up, D.fore, pole), d = unit(sub(R.wr, R.el)); W = lerp3(W, sub(P, mul(d, k)), n ? 0.75 : 1); }
    return W;
  }
  const pole = (x, y, z) => i => [x, y, z * sideOf(i)];
  const REST = pole(-1, 0.1, 0.25);
  // the arm hanging from its shoulder, fwd ahead of it and a little out
  const restOwn = (J, i, fwd = 2) => { const S = J.sh[i], r = J.D.reach * 0.955; return [S[0] + fwd, S[1] + Math.sqrt(Math.max(0, r * r - fwd * fwd)), S[2] + sideOf(i) * 1.5]; };
  // a target in the figure's own frame, from its joints
  const own = (fn, k = 0, pl = REST) => (ctx, i) => ({ p: toPair(ctx.me.F, fn(ctx.me.J, i, ctx)), k, pole: pl(i) });
  const rest = (fwd = 2) => own((J, i) => restOwn(J, i, fwd));
  // a target in the pair frame
  const at = (fn, k, pl) => (ctx, i) => ({ p: fn(ctx, i), k, pole: pl(i) });
  // a target on the other figure, in its frame
  const onOther = (fn, k, pl) => (ctx, i) => ({ p: toPair(ctx.other.F, fn(ctx.other.J, i, ctx)), k, pole: pl(i) });
  // a hand on the other's back, u up its torso and q across it, on the side that faces this arm
  const onBack = (u, q, pl) => (ctx, i) => {
    const s = sideOf(i) * (Math.cos(ctx.me.F.yaw - ctx.other.F.yaw) >= 0 ? 1 : -1);
    return { p: toPair(ctx.other.F, backAt(ctx.other.J, u, q * s, HAND)), k: PALM, pole: pl(i) };
  };
  // partway from where the hand hangs to a point, as it comes up to meet it
  const toward = (target, u, k, pl, lift = 0) => (ctx, i) => {
    const r = toPair(ctx.me.F, restOwn(ctx.me.J, i)), g = target(ctx, i);
    return { p: add(lerp3(r, g.p, u), [0, lift, 0]), k: lerp(0, g.k, u), pole: pl(i) };
  };

  // how much taller one is, and the lean and the look that go with it: the taller leans in and looks down
  function heights(A, B) {
    const na = figAt(A, {}).neck[1], nb = figAt(B, {}).neck[1], tall = clamp(Math.abs(na - nb) / 60, 0, 1), aT = na <= nb;
    const T = { lean: 0.05 + 0.3 * tall, tilt: 0.12 + 0.28 * tall }, S = { lean: 0.03, tilt: -0.06 - 0.24 * tall };
    return { tall, aTaller: aT, a: aT ? T : S, b: aT ? S : T, dh: nb - na };
  }
  // how far ahead of shoulder S a hand reaching f of its arm lands on a point at height y and depth z; a point far
  // above or below the shoulder is still reached out to at least min of the arm ahead, so nobody stands on top of
  // the other with the arm hanging straight down
  const across = (S, y, z, D, f, min = 0.42) => {
    const dy = y - S[1], dz = z - S[2], r = Math.min(Math.max(f * D.reach + PALM, Math.hypot(dy, dz, min * D.reach)), 0.96 * D.reach + PALM);
    return Math.sqrt(Math.max(4, r * r - dy * dy - dz * dz));
  };
  // stepping in over t0..t1 from step behind, a child taking a shorter step
  const stepIn = (D, t0, t1, step, o) => stepper([[t0, t1, -step * D.leg / 85, 0]], o);
  const mirrorZ = p => [p[0], p[1], -p[2]];
  const actor = (who, D, place, body, arms) => ({ who, D, place, body, arms });
  const palmOf = (f, i) => toPair(f.F, f.J.hand(i).palm), tipOf = (f, i) => toPair(f.F, f.J.hand(i).tip);
  const faceTo = (a, b) => t => (t >= a && t <= b ? 'closed' : 'glad');

  // ---------- the kinds ----------
  const KINDS = {};

  // a handshake: both step in and reach, the right hands meet at one point between them, pump and let go
  KINDS.handshake = (A, B, T, o) => {
    const { start, meet, release, end } = T, d = meet - start, h = release - meet, e = end - release, H = heights(A, B);
    const JA = figAt(A, H.a), JB = figAt(B, H.b), SA = JA.sh[1], SB = mirrorZ(JB.sh[1]);
    // the hands meet at elbow height, nearer the shorter one's, between the two right shoulders
    const el = J => J.sh[1][1] + J.D.up * 0.95, Cy = H.aTaller ? lerp(el(JA), el(JB), 0.5) : lerp(el(JB), el(JA), 0.5), Cz = (SA[2] + SB[2]) / 2;
    const dA = across(SA, Cy, Cz, A, 0.72), dB = across(SB, Cy, Cz, B, 0.72), gap = SA[0] + dA + SB[0] + dB, XA = -gap / 2, XB = gap / 2;
    const pumps = o.pumps ?? 3, pump = t => { const u = seg(t, meet + 0.06 * h, release - 0.12 * h); return 4.5 * Math.sin(2 * PI * pumps * u) * (1 - 0.4 * u); };
    const C = t => [XA + SA[0] + dA, Cy + pump(t), Cz];
    const step = o.step ?? 16, sA = stepIn(A, start, start + 0.6 * d, step), sB = stepIn(B, start, start + 0.6 * d, step);
    const grip = at(ctx => C(ctx.t), PALM, pole(0, 1, 0.35));
    const arm = track([[start, rest(), 'relaxed'], [start + 0.3 * d, rest(), 'relaxed'], [start + 0.75 * d, toward(grip, 0.6, PALM, pole(-0.4, 1, 0.3), 5), 'open'],
      [meet, grip, 'hold'], [release, grip, 'hold'], [release + 0.25 * e, toward(grip, 0.65, PALM, pole(-0.4, 1, 0.3), 3), 'open'], [release + 0.7 * e, rest(), 'relaxed']]);
    const hang = track([[start, rest(), 'relaxed']]);
    return {
      actors: [actor('a', A, () => ({ x: XA, z: 0, yaw: 0 }), t => posture(A, sA, t, H.a), [hang, arm]), actor('b', B, () => ({ x: XB, z: 0, yaw: PI }), t => posture(B, sB, t, H.b), [hang, arm])],
      layer: 'hold', top: 'a', contact: C, touch: t => t >= meet && t <= release,
      phase: t => (t < start + 0.6 * d ? 'step in' : t < meet ? 'reach' : t < release ? 'shake' : 'let go'),
      misses: f => [{ kind: 'hands', miss: dist(palmOf(f.a, 1), palmOf(f.b, 1)) }],
      keys: [[start + 0.4 * d, 'step in'], [meet, 'grip'], [meet + 0.06 * h + (release - meet) * 0.82 / pumps / 4, 'pump'], [release + 0.3 * e, 'let go']],
    };
  };

  // a high five: a small step in, the right hands drawn back by the head, a fast slap high between them, the hands
  // bouncing apart and down
  KINDS.highfive = (A, B, T, o) => {
    const { start, meet, release, end } = T, d = meet - start, e = end - release, H = heights(A, B);
    const qa = Object.assign({}, H.a, { lean: t => H.a.lean + 0.06 * Math.sin(PI * seg(t, meet - 0.3 * d, release + 0.3 * e)), tilt: t => H.a.tilt - 0.15 * Math.sin(PI * seg(t, meet - 0.5 * d, release + 0.5 * e)) });
    const qb = Object.assign({}, H.b, { lean: t => H.b.lean + 0.06 * Math.sin(PI * seg(t, meet - 0.3 * d, release + 0.3 * e)), tilt: t => H.b.tilt - 0.15 * Math.sin(PI * seg(t, meet - 0.5 * d, release + 0.5 * e)) });
    const JA = figAt(A, { lean: H.a.lean + 0.06 }), JB = figAt(B, { lean: H.b.lean + 0.06 }), SA = JA.sh[1], SB = mirrorZ(JB.sh[1]);
    // as high as the shorter one reaches with its arm raised, the taller one reaching to meet it
    const top = J => J.sh[1][1] - J.D.reach * 0.86 * Math.sin(lerp(1.0, 0.45, H.tall)) - 4, Cy = Math.max(top(JA), top(JB)), Cz = (SA[2] + SB[2]) / 2;
    const dA = across(SA, Cy, Cz, A, 0.84), dB = across(SB, Cy, Cz, B, 0.84), gap = SA[0] + dA + SB[0] + dB, XA = -gap / 2, XB = gap / 2;
    const C = [XA + SA[0] + dA, Cy, Cz];
    const step = o.step ?? 10, sA = stepIn(A, start, start + 0.55 * d, step), sB = stepIn(B, start, start + 0.55 * d, step);
    const slap = at(() => C, PALM, pole(0, 1, 0.6));
    const cock = own((J, i) => add(J.sh[i], [-3, -J.D.reach * 0.6, sideOf(i) * 7]), PALM, pole(0.2, 1, 0.9));
    const bounce = own((J, i) => add(J.sh[i], [J.D.reach * 0.25, -J.D.reach * 0.45, sideOf(i) * 4]), PALM, pole(0.1, 1, 0.7));
    const arm = track([[start, rest(), 'relaxed'], [meet - 0.55 * d, rest(), 'relaxed'], [meet - 0.18 * d, cock, 'open'], [meet, slap, 'open', hit], [release, slap, 'open'],
      [release + 0.18 * e, bounce, 'open'], [release + 0.65 * e, rest(), 'relaxed']]);
    const hang = track([[start, rest(), 'relaxed']]);
    return {
      actors: [actor('a', A, () => ({ x: XA, z: 0, yaw: 0 }), t => posture(A, sA, t, qa), [hang, arm]), actor('b', B, () => ({ x: XB, z: 0, yaw: PI }), t => posture(B, sB, t, qb), [hang, arm])],
      layer: 'hold', top: 'a', contact: () => C, touch: t => t >= meet && t <= release,
      phase: t => (t < meet - 0.55 * d ? 'step in' : t < meet - 0.18 * d ? 'wind up' : t < meet ? 'swing' : t <= release ? 'slap' : 'down'),
      misses: f => [{ kind: 'hands', miss: dist(palmOf(f.a, 1), palmOf(f.b, 1)) }],
      keys: [[meet - 0.18 * d, 'wind up'], [meet, 'slap'], [release + 0.18 * e, 'bounce'], [release + 0.8 * e, 'down']],
    };
  };

  // a fist bump: the right fists cocked by the chest, pushed out to knock knuckles between them, and back
  KINDS.fistbump = (A, B, T, o) => {
    const { start, meet, release, end } = T, d = meet - start, e = end - release, H = heights(A, B);
    const JA = figAt(A, H.a), JB = figAt(B, H.b), SA = JA.sh[1], SB = mirrorZ(JB.sh[1]);
    // at chest height, nearer the shorter one's
    const ch = J => J.along(0.6)[1], Cy = H.aTaller ? lerp(ch(JA), ch(JB), 0.65) : lerp(ch(JB), ch(JA), 0.65), Cz = (SA[2] + SB[2]) / 2;
    const dA = across(SA, Cy, Cz, A, 0.6) + TIP - PALM, dB = across(SB, Cy, Cz, B, 0.6) + TIP - PALM, gap = SA[0] + dA + SB[0] + dB, XA = -gap / 2, XB = gap / 2;
    const C = [XA + SA[0] + dA, Cy, Cz];
    const step = o.step ?? 10, sA = stepIn(A, start, start + 0.55 * d, step), sB = stepIn(B, start, start + 0.55 * d, step);
    const bump = at(() => C, TIP, pole(0, 1, 0.4));
    const cock = own((J, i) => add(J.along(0.6), [J.D.chest[0] + 8, 2, sideOf(i) * (J.D.sh - 3)]), TIP, pole(-0.5, 1, 0.5));
    const back = (ctx, i) => { const g = bump(ctx, i), me = toPair(ctx.me.F, ctx.me.J.sh[i]); return { p: add(g.p, mul(unit(sub(me, g.p)), 7)), k: TIP, pole: g.pole }; };
    const arm = track([[start, rest(), 'relaxed'], [meet - 0.6 * d, rest(), 'relaxed'], [meet - 0.2 * d, cock, 'fist'], [meet, bump, 'fist', hit], [release, bump, 'fist'],
      [release + 0.15 * e, back, 'fist'], [release + 0.6 * e, rest(), 'relaxed']]);
    const hang = track([[start, rest(), 'relaxed']]);
    return {
      actors: [actor('a', A, () => ({ x: XA, z: 0, yaw: 0 }), t => posture(A, sA, t, H.a), [hang, arm]), actor('b', B, () => ({ x: XB, z: 0, yaw: PI }), t => posture(B, sB, t, H.b), [hang, arm])],
      layer: 'hold', top: 'a', contact: () => C, touch: t => t >= meet && t <= release,
      phase: t => (t < meet - 0.6 * d ? 'step in' : t < meet - 0.2 * d ? 'make a fist' : t < meet ? 'push' : t <= release ? 'bump' : 'back'),
      misses: f => [{ kind: 'hands', miss: dist(tipOf(f.a, 1), tipOf(f.b, 1)) }],
      keys: [[meet - 0.2 * d, 'cock'], [meet, 'bump'], [release + 0.15 * e, 'back'], [release + 0.8 * e, 'down']],
    };
  };

  // the bodies of a hug: who crouches to whom, how far apart they stand, whose arms go over the shoulders
  function embrace(A, B, o) {
    const H = heights(A, B), child = A.name === 'child' || B.name === 'child';
    // a grown-up crouches to a child, until its shoulders are about level with the child's chin
    let kA = 0, kB = 0;
    const lean = 0.06;
    if (child && H.tall > 0.4) {
      const low = H.aTaller ? B : A, hi = H.aTaller ? A : B, chin = figAt(low, {}).neck[1] + 3;
      const k = solveK(k => figAt(hi, { k, lean }).neck[1] - chin);
      if (H.aTaller) kA = k; else kB = k;
    }
    const over = o.over || (child ? (A.name === 'child' ? 'a' : 'b') : H.aTaller ? 'a' : 'b');
    const qa = { k: kA, lean, tilt: H.aTaller ? 0.25 : -0.05 }, qb = { k: kB, lean, tilt: H.aTaller ? -0.05 : 0.25 };
    const JA = figAt(A, qa), JB = figAt(B, qb), front = J => { const c = J.along(0.62); return c[0] + section(J.D, 0.62)[0] * Math.cos(J.lean); };
    // the chests touch, pressed a little; the heads pass side by side
    const gap = front(JA) + front(JB) - (o.press ?? 2.5), dz = o.dz ?? 5.5;
    // the shorter one stands on the near side, so its head is in front of the taller one's chest, not its face
    const sg = H.aTaller ? -1 : 1;
    return { H, qa, qb, over, gap, XA: -gap / 2, XB: gap / 2, ZA: sg * dz, ZB: -sg * dz, child };
  }

  // a hug: both step in, open their arms and put them round each other, squeeze and sway, and let go. The one whose
  // arms go over the shoulders holds the upper back, the other the middle of the back.
  KINDS.hug = (A, B, T, o) => {
    const { start, meet, release, end } = T, d = meet - start, h = release - meet, e = end - release, E = embrace(A, B, o);
    const sq = t => Math.sin(PI * seg(t, meet + 0.06 * h, meet + 0.45 * h));
    const n = o.sway ?? 2, sw = t => 0.055 * Math.sin(2 * PI * n * seg(t, meet + 0.3 * h, release - 0.05 * h)) * Math.sin(PI * seg(t, meet + 0.3 * h, release - 0.05 * h)) ** 0.3;
    const face = faceTo(meet + 0.08 * h, release - 0.02 * h);
    const q = (Q, sgn) => Object.assign({}, Q, { lean: t => Q.lean + 0.05 * sq(t), side: t => sgn * sw(t), face, k: t => Q.k * ease(t, start, meet - 0.1 * d) * (1 - ease(t, release + 0.2 * e, end - 0.1 * e)) });
    const qa = q(E.qa, 1), qb = q(E.qb, -1);
    const step = o.step ?? 14, sA = stepIn(A, start, start + 0.6 * d, step, { z0: 0, z: SPREAD(E.qa.k) }), sB = stepIn(B, start, start + 0.6 * d, step, { z0: 0, z: SPREAD(E.qb.k) });
    const arms = who => {
      const over = E.over === who, other = who === 'a' ? B : A;
      // over the shoulders: high on the upper back, elbows out; under: round the middle, elbows down
      const u = over ? (other.name === 'child' ? 0.78 : 0.74) : E.child ? 0.86 : 0.42, qx = over ? 0.45 : E.child ? 0.3 : 0.5;
      const pl = over ? pole(0, 0.35, 1) : E.child ? pole(0, 0.5, 1) : pole(0, 0.8, 0.8);
      const wrap = onBack(u, qx, pl);
      const open = own((J, i) => add(J.sh[i], [J.D.reach * 0.5, over ? 6 : 14, sideOf(i) * J.D.reach * 0.22]), PALM, pole(0, 0.7, 1));
      return track([[start, rest(), 'relaxed'], [start + 0.3 * d, rest(), 'relaxed'], [start + 0.7 * d, open, 'open'], [meet, wrap, 'open'], [release, wrap, 'open'],
        [release + 0.3 * e, open, 'open'], [release + 0.75 * e, rest(), 'relaxed']]);
    };
    const aa = arms('a'), ab = arms('b');
    const chests = (t, f) => (f ? lerp3(toPair(f.a.F, f.a.J.along(0.62)), toPair(f.b.F, f.b.J.along(0.62)), 0.5) : null);
    return {
      actors: [actor('a', A, () => ({ x: E.XA, z: E.ZA, yaw: 0 }), t => posture(A, sA, t, qa), [aa, aa]), actor('b', B, () => ({ x: E.XB, z: E.ZB, yaw: PI }), t => posture(B, sB, t, qb), [ab, ab])],
      layer: 'embrace', top: E.over, contact: chests, touch: t => t >= meet && t <= release,
      phase: t => (t < start + 0.6 * d ? 'step in' : t < meet ? 'arms round' : t < meet + 0.45 * h ? 'squeeze' : t < release ? 'sway' : 'let go'),
      misses: f => [0, 1].map(i => ({ kind: 'back', miss: Math.abs(toSurface(f.b.J, toOwn(f.b.F, palmOf(f.a, i))) - HAND) }))
        .concat([0, 1].map(i => ({ kind: 'back', miss: Math.abs(toSurface(f.a.J, toOwn(f.a.F, palmOf(f.b, i))) - HAND) }))),
      keys: [[start + 0.7 * d, 'arms open'], [meet + 0.25 * h, 'squeeze'], [meet + 0.3 * h + 0.65 * h / (4 * n), 'sway'], [release + 0.3 * e, 'let go']],
    };
  };

  // a hug that lifts B off the ground: A dips, straightens and leans back as B rises with its knees bent up behind,
  // holds a moment, and sets B down where B stood
  KINDS.lift = (A, B, T, o) => {
    const { start, meet, release, end } = T, d = meet - start, h = release - meet, e = end - release;
    // a grown-up crouched to hug a child stands up with it, the child's chin coming up to its shoulder
    const E = embrace(A, B, Object.assign({ over: 'b' }, o)), kid = E.qa.k > 0;
    const height = o.height ?? (kid ? figAt(B, {}).neck[1] - figAt(A, { lean: E.qa.lean }).neck[1] - 6 : 16);
    const up = t => ease(t, meet + 0.2 * h, meet + 0.42 * h) * (1 - ease(t, release - 0.38 * h, release - 0.12 * h));
    const dip = t => 0.12 * Math.sin(PI * seg(t, meet, meet + 0.36 * h)) + 0.1 * Math.sin(PI * seg(t, release - 0.36 * h, release - 0.04 * h));
    const sw = t => 0.05 * Math.sin(2 * PI * seg(t, meet + 0.42 * h, release - 0.38 * h));
    const low = t => E.qa.k * ease(t, start, meet - 0.1 * d) * (1 - up(t)) * (1 - ease(t, release + 0.2 * e, end - 0.1 * e));
    const qa = { lean: t => E.qa.lean - (kid ? 0.1 : 0.2) * up(t), dx: t => 3 * up(t), tilt: t => E.qa.tilt - 0.2 * up(t), k: t => low(t) + dip(t), side: sw, face: faceTo(meet + 0.05 * h, meet + 0.25 * h) };
    const step = o.step ?? 14, sA = stepIn(A, start, start + 0.6 * d, step, { z0: 0, z: SPREAD(E.qa.k) }), sB = stepIn(B, start, start + 0.6 * d, step);
    const frontA = J => { const c = J.along(0.62); return c[0] + section(J.D, 0.62)[0] * Math.cos(J.lean); };
    const JBc = figAt(B, E.qb), frontB0 = (() => { const c = JBc.along(0.62); return c[0] + section(B, 0.62)[0] * Math.cos(JBc.lean); })();
    const bodyB = (t, fig) => {
      const L = height * up(t), w = smooth(L / height), q = posture(B, sB, t, Object.assign({}, E.qb, { lean: E.qb.lean + 0.12 * w, side: -sw(t), face: 'glad' }));
      // B's chest stays against A's as A leans back and B rises; B's feet leave the floor, knees bending up behind
      if (t > meet && t < release && fig.a) {
        const want = E.XB - (E.XA + frontA(fig.a.J)) + (o.press ?? 2.5);
        q.hip = [q.hip[0] + (want - frontB0) - 0.12 * w * 0.62 * B.torso, q.hip[1] - L];
      }
      if (L > 0.01) {
        // the feet go with the hips as they leave the floor, so nothing jumps at take-off
        const c = q.hip[0] * w, k = B.leg / 80;
        q.free = true;
        q.feet = [{ x: c - 4 - 8 * k * w, up: L + 6 * k * w, point: 0.5 * w, planted: false }, { x: c + 4 - 22 * k * w, up: L + 24 * k * w, point: 0.7 * w, planted: false }];
      }
      return q;
    };
    const wrapA = onBack(0.32, 0.5, pole(0, 0.8, 0.8)), wrapB = onBack(0.88, 0.35, pole(0, 0.3, 1));
    const openA = own((J, i) => add(J.sh[i], [J.D.reach * 0.45, 10, sideOf(i) * J.D.reach * 0.35]), PALM, pole(0, 0.6, 1));
    const openB = own((J, i) => add(J.sh[i], [J.D.reach * 0.45, 0, sideOf(i) * J.D.reach * 0.35]), PALM, pole(0, 0.6, 1));
    const arms = (wrap, open) => track([[start, rest(), 'relaxed'], [start + 0.25 * d, rest(), 'relaxed'], [start + 0.62 * d, open, 'open'], [meet, wrap, 'open'], [release, wrap, 'open'],
      [release + 0.3 * e, open, 'open'], [release + 0.75 * e, rest(), 'relaxed']]);
    const aa = arms(wrapA, openA), ab = arms(wrapB, openB);
    return {
      actors: [actor('a', A, () => ({ x: E.XA, z: E.ZA, yaw: 0 }), t => posture(A, sA, t, qa), [aa, aa]), actor('b', B, () => ({ x: E.XB, z: E.ZB, yaw: PI }), bodyB, [ab, ab])],
      layer: 'embrace', top: 'b', contact: (t, f) => (f ? lerp3(toPair(f.a.F, f.a.J.along(0.62)), toPair(f.b.F, f.b.J.along(0.62)), 0.5) : null), touch: t => t >= meet && t <= release,
      phase: t => (t < meet ? 'step in' : t < meet + 0.2 * h ? 'dip' : t < meet + 0.42 * h ? 'lift' : t < release - 0.38 * h ? 'hold' : t < release - 0.12 * h ? 'set down' : t < release ? 'land' : 'let go'),
      misses: f => [0, 1].map(i => ({ kind: 'back', miss: Math.abs(toSurface(f.b.J, toOwn(f.b.F, palmOf(f.a, i))) - HAND) }))
        .concat([0, 1].map(i => ({ kind: 'back', miss: Math.abs(toSurface(f.a.J, toOwn(f.a.F, palmOf(f.b, i))) - HAND) }))),
      keys: [[meet, 'hug'], [meet + 0.18 * h, 'dip'], [meet + 0.5 * h, 'up'], [release - 0.05 * h, 'down']],
    };
  };

  // a kiss on the cheek: A steps in, rests a hand on B's arm, leans in and lowers to B's height, and kisses B's near
  // cheek, the two heads side by side; then A leans back
  KINDS.kiss = (A, B, T, o) => {
    const { start, meet, release, end } = T, d = meet - start, h = release - meet, e = end - release;
    const MOUTH = [9.8, 7.4, 0], CHEEK = [5.8, 3.4, -7.8], H = heights(A, B);
    const lean = 0.14, tA = 0.22, tB = H.aTaller ? -0.06 : 0.2;
    const mY = k => figAt(A, { k, lean, tilt: tA }).HL(MOUTH)[1], cY = k => figAt(B, { k, lean: 0.03, tilt: tB }).HL(CHEEK)[1];
    // the taller one comes down: A crouches to reach B's cheek, or B crouches to A
    let kA = 0, kB = 0;
    if (mY(0) < cY(0)) kA = solveK(k => mY(k) - cY(0)); else kB = solveK(k => cY(k) - mY(0));
    const JA = figAt(A, { k: kA, lean, tilt: tA }), JB = figAt(B, { k: kB, lean: 0.03, tilt: tB }), M = JA.HL(MOUTH), K = JB.HL(CHEEK);
    const gap = M[0] + K[0], XA = -gap / 2, XB = gap / 2, ZA = -K[2] / 2, ZB = K[2] / 2;
    const into = t => ease(t, meet - 0.55 * d, meet) * (1 - ease(t, release, release + 0.6 * e));
    const face = faceTo(meet - 0.05 * d, release + 0.1 * e);
    const qa = { k: t => kA * into(t), lean: t => 0.02 + (lean - 0.02) * into(t), tilt: t => tA * into(t), face, turn: t => 0.35 * into(t) };
    const qb = { k: t => kB * into(t), lean: 0.03, tilt: t => tB * into(t), face };
    const step = o.step ?? 14, sA = stepIn(A, start, start + 0.55 * d, step, { z0: 0, z: SPREAD(kA) }), sB = stepper([], { z: SPREAD(kB) });
    // A's near hand on the outside of B's near upper arm
    const upper = J => { const S = J.sh[0]; return [S[0] + 1, S[1] + J.D.up * 0.42, S[2] - (J.D.bare ? 4.4 : 5.2) - HAND]; };
    const onArm = onOther(upper, PALM, pole(0, 1, 0.5));
    const armA = track([[start, rest(), 'relaxed'], [meet - 0.6 * d, rest(), 'relaxed'], [meet - 0.2 * d, onArm, 'open'], [release + 0.1 * e, onArm, 'open'], [release + 0.6 * e, rest(), 'relaxed']]);
    const hang = track([[start, rest(), 'relaxed']]);
    const mouth = f => toPair(f.a.F, f.a.J.HL(MOUTH)), cheek = f => toPair(f.b.F, f.b.J.HL(CHEEK));
    return {
      actors: [actor('a', A, () => ({ x: XA, z: ZA, yaw: 0 }), t => posture(A, sA, t, qa), [hang, armA]), actor('b', B, () => ({ x: XB, z: ZB, yaw: PI }), t => posture(B, sB, t, qb), [hang, hang])],
      layer: 'hold', top: 'a', contact: () => [XA + M[0], M[1], ZA], touch: t => t >= meet && t <= release,
      phase: t => (t < meet - 0.55 * d ? 'step in' : t < meet ? 'lean in' : t <= release ? 'kiss' : 'lean back'),
      misses: f => [{ kind: 'mouth', miss: dist(mouth(f), cheek(f)) }, { kind: 'hands', miss: dist(palmOf(f.a, 1), toPair(f.b.F, upper(f.b.J))) }],
      keys: [[meet - 0.5 * d, 'step in'], [meet - 0.2 * d, 'lean in'], [meet + 0.5 * h, 'kiss'], [release + 0.6 * e, 'lean back']],
    };
  };

  // a hand on the shoulder: A steps in and rests its near hand on top of B's near shoulder, pats it, and lifts it
  // away; B nods. If B's shoulder is out of A's reach, B crouches to it.
  KINDS.shoulder = (A, B, T, o) => {
    const { start, meet, release, end } = T, d = meet - start, h = release - meet, e = end - release, H = heights(A, B);
    // the palm on the cap of B's near shoulder, a little out over the arm, so A's forearm comes in below B's face
    const top = J => { const S = J.sh[0]; return [S[0] - 0.5, S[1] - (J.D.bare ? 5.4 : 6.5) * 0.8 - HAND, S[2] - 1.5]; };
    const JA = figAt(A, H.a), SA = JA.sh[1];
    const kB = solveK(k => J0(k)[1] - (SA[1] - 0.55 * A.reach));
    function J0(k) { return top(figAt(B, Object.assign({}, H.b, { k }))); }
    const JB = figAt(B, Object.assign({}, H.b, { k: kB })), P = mirrorZ(top(JB));
    const dA = across(SA, P[1], P[2], A, 0.64, 0.38), gap = SA[0] + dA + P[0], XA = -gap / 2, XB = gap / 2;
    const pats = o.pats ?? 2, pat = t => { const u = seg(t, meet + 0.15 * h, release - 0.2 * h); return u > 0 && u < 1 ? 3.5 * Math.max(0, Math.sin(2 * PI * pats * u)) : 0; };
    const nod = t => 0.14 * Math.sin(PI * seg(t, meet - 0.05 * d, meet + 0.5 * h));
    const qa = H.a, qb = Object.assign({}, H.b, { k: t => kB * ease(t, start, meet - 0.2 * d) * (1 - ease(t, release, end)), tilt: t => H.b.tilt + nod(t) });
    const step = o.step ?? 14, sA = stepIn(A, start, start + 0.55 * d, step), sB = stepper([], { z: SPREAD(kB) });
    const rest_ = onOther(top, PALM, pole(0, 1, 0.45)), on = (ctx, i) => { const g = rest_(ctx, i); return { p: add(g.p, [0, -pat(ctx.t), 0]), k: g.k, pole: g.pole }; };
    const above = (ctx, i) => { const g = rest_(ctx, i); return { p: add(g.p, [-4, -7, 0]), k: PALM, pole: g.pole }; };
    const arm = track([[start, rest(), 'relaxed'], [meet - 0.65 * d, rest(), 'relaxed'], [meet - 0.18 * d, above, 'open'], [meet, on, 'open'], [release, on, 'open'],
      [release + 0.2 * e, above, 'open'], [release + 0.65 * e, rest(), 'relaxed']]);
    const hang = track([[start, rest(), 'relaxed']]);
    return {
      actors: [actor('a', A, () => ({ x: XA, z: 0, yaw: 0 }), t => posture(A, sA, t, qa), [hang, arm]), actor('b', B, () => ({ x: XB, z: 0, yaw: PI }), t => posture(B, sB, t, qb), [hang, hang])],
      layer: 'hold', top: 'a', contact: () => [XB - P[0], P[1], P[2]], touch: t => t >= meet && t <= release,
      phase: t => (t < meet - 0.65 * d ? 'step in' : t < meet ? 'reach' : t <= release ? 'rest' : 'lift away'),
      misses: f => [{ kind: 'hands', miss: Math.max(0, dist(palmOf(f.a, 1), toPair(f.b.F, top(f.b.J))) - 3.6) }],
      keys: [[meet - 0.18 * d, 'reach'], [meet + 0.1 * h, 'rest'], [meet + 0.15 * h + 0.25 * (0.65 * h) / pats, 'pat'], [release + 0.4 * e, 'lift away']],
    };
  };

  // bowing to each other: both bend from the hips, the hips going back over the heels, heads down, and hold it, then
  // come up. B follows A by lag. Men's hands slide down the sides of the thighs, women's meet in front.
  KINDS.bow = (A, B, T, o) => {
    const { start, meet, release, end } = T, d = meet - start, e = end - release, lag = o.lag ?? 0.12 * d;
    const deep = D => (o.depth ?? 0.6) * (D.name === 'child' ? 0.9 : 1);
    const reachOf = D => (D.torso + 20 * D.head) * Math.sin(deep(D)) + 12, gap = reachOf(A) + reachOf(B) + 30, XA = -gap / 2, XB = gap / 2;
    const bowQ = (D, lagT) => {
      const w = t => ease(t, start + lagT, meet + lagT) * (1 - ease(t, release + lagT, end - 0.05 * e)), lam = deep(D);
      return { w, q: { lean: t => 0.02 + lam * w(t), tilt: t => 0.3 * w(t), dx: t => -0.18 * D.torso * Math.sin(lam * w(t)), face: t => (w(t) > 0.6 ? 'closed' : 'glad') } };
    };
    const QA = bowQ(A, 0), QB = bowQ(B, lag);
    const arms = (D, W) => {
      const front = (o.hands || (D.name === 'woman' ? 'front' : 'sides')) === 'front';
      const tg = own((J, i, ctx) => {
        const w = W(ctx.t), S = J.sh[i], r = J.D.reach * 0.93;
        if (front) return [J.hip[0] + 12 + 10 * w, J.hip[1] - 4 + 10 * w, -sideOf(i) * 1.5 + sideOf(i) * (1 - w) * 6];
        const x = lerp(S[0] + 2, J.hip[0] + 6, 0.45 * w), dx = x - S[0];
        return [x, S[1] + Math.sqrt(Math.max(0, r * r - dx * dx)), sideOf(i) * (J.D.hipZ + 6)];
      }, 0, front ? pole(-0.3, 1, 1) : pole(-1, 0.2, 0.4));
      return track([[start, tg, 'relaxed']]);
    };
    const aA = arms(A, QA.w), aB = arms(B, QB.w);
    return {
      actors: [actor('a', A, () => ({ x: XA, z: 0, yaw: 0 }), t => posture(A, STILL, t, QA.q), [aA, aA]), actor('b', B, () => ({ x: XB, z: 0, yaw: PI }), t => posture(B, STILL, t, QB.q), [aB, aB])],
      layer: 'apart', top: 'a', contact: () => null, touch: () => false,
      phase: t => (t < meet ? 'bow' : t < release ? 'hold' : 'rise'),
      misses: () => [],
      keys: [[start, 'stand'], [start + 0.5 * d, 'bow'], [meet + lag, 'low'], [release + 0.6 * e, 'rise']],
    };
  };

  // an adult lifting a child: A crouches with its hands under B's arms while B lifts its arms, stands up with B, and
  // either sits B on its near hip (B's legs round A's waist, A's arm across B's back, B's arms round A's neck) or swings
  // B up overhead, arms straight; then lowers B onto its feet where B stood and lets go
  KINDS.carry = (A, B, T, o) => {
    const { start, meet, release, end } = T, d = meet - start, h = release - meet, e = end - release, mode = o.hold || 'hip';
    const up = meet + 0.42 * h, down = release - 0.42 * h;
    const lift = t => ease(t, meet, up) * (1 - ease(t, down, release));
    // B's sides under its arms, in B's frame
    const sideB = (J, s) => { const c = J.along(0.64), rz = section(J.D, 0.64)[1]; return [c[0] - 1, c[1] + 2, s * (rz + HAND)]; };
    const qB0 = { lean: 0.02, tilt: -0.25 }, JB0 = figAt(B, qB0);
    // A crouches until its shoulders are 0.45 of its reach above B's armpits
    const goal = sideB(JB0, 1)[1] - 0.45 * A.reach, kG = solveK(k => figAt(A, { k, lean: 0.06 }).sh[1][1] - goal);
    const JAg = figAt(A, { k: kG, lean: 0.06 }), SA = JAg.sh[1], sd = mirrorZ(sideB(JB0, -1));
    const dA = across(SA, sd[1], sd[2], A, 0.8), XB0 = SA[0] + dA + sd[0], XA = -XB0 / 2, XB = XB0 / 2;
    const bend = t => ease(t, start + 0.1 * d, meet - 0.05 * d) * (1 - ease(t, release + 0.05 * e, end - 0.15 * e));
    const rise = t => ease(t, meet + 0.03 * h, up - 0.06 * h) * (1 - ease(t, down + 0.06 * h, release - 0.03 * h));
    const over = mode === 'overhead';
    const qa = {
      k: t => kG * Math.max(0, bend(t) - rise(t)), lean: t => lerp(0.06, over ? -0.07 : 0.02, lift(t)),
      tilt: t => (over ? lerp(0.15 * bend(t), -0.4, lift(t)) : lerp(0.15 * bend(t), 0.12, lift(t))), face: 'glad',
    };
    const FA = { x: XA, z: 0, yaw: 0 }, sA = stepper([], { z: SPREAD(kG) });
    // where B rides: overhead, its chest on an arc round A's shoulders from where it stood up to above A's head; on the
    // hip, its seat on A's near hip, B turned to face A's side
    const mid = J => lerp3(J.sh[0], J.sh[1], 0.5), Cg = toPair({ x: XB, z: 0, yaw: PI }, JB0.along(0.64)), Mg = toPair(FA, mid(JAg));
    const r0 = Math.hypot(Cg[0] - Mg[0], Cg[1] - Mg[1]), th0 = Math.atan2(-(Cg[1] - Mg[1]), Cg[0] - Mg[0]);
    const r1 = 0.88 * A.reach + 3, th1 = 1.05;
    const JAs = figAt(A, { lean: 0.02 });
    const seat = [XA + JAs.hip[0] + 2, JAs.hip[1] - 9, A.waist + 7];
    const placeB = (t, fig) => {
      const L = lift(t);
      if (L <= 0) return { x: XB, z: 0, yaw: PI, hip: [0, B.stand], L: 0, lean: qB0.lean };
      if (over) {
        const M = toPair(FA, mid(fig.a.J)), r = lerp(r0, r1, L), th = lerp(th0, th1, L), lean = lerp(qB0.lean, 0.12, L);
        const C = [M[0] + r * Math.cos(th), M[1] - r * Math.sin(th)], off = rot([0, -B.torso * 0.64], lean);
        // B's hip, in the pair frame: B faces -X, so its forward lean moves the chest toward -X
        const hp = [C[0] + off[0], C[1] - off[1]];
        return { x: hp[0], z: 0, yaw: PI, hip: [0, Math.min(B.stand, hp[1])], L: Math.max(0, B.stand - hp[1]), lean };
      }
      // up and out to A's near side first, then in onto the hip, so B never passes in front of A's face
      const x = lerp(XB, seat[0], smooth(seg(L, 0.35, 1))), z = lerp(0, seat[2], smooth(seg(L, 0, 0.7))), y = lerp(B.stand, seat[1], smooth(seg(L, 0, 0.8)));
      return { x, z, yaw: PI + PI / 2 * smooth(seg(L, 0.1, 0.9)), hip: [0, Math.min(B.stand, y)], L: Math.max(0, B.stand - y), lean: lerp(qB0.lean, -0.05, L) };
    };
    // overhead the legs hang, one a little bent; on the hip they part round A's waist, knees bent
    const LEGS = over ? [[0.1, 0.3], [0.28, 0.6]] : [[0.7, 1.0], [0.7, 1.0]];
    const bodyB = (t, fig) => {
      const P = placeB(t, fig), w = smooth(P.L / 10), q = posture(B, STILL, t, { lean: P.lean, tilt: over ? lerp(-0.25, 0.35, lift(t)) : lerp(-0.25, 0.1, lift(t)), face: 'glad' });
      q.hip = P.hip;
      if (P.L > 0.01) {
        q.free = true; q.legs = LEGS; q.legW = w; q.legOut = over ? 0 : 0.55 * smooth(seg(lift(t), 0.3, 0.9));
        q.feet = q.feet.map(f => ({ x: f.x, up: P.L, point: 0.5 * w, planted: false }));
      }
      return q;
    };
    const placeOf = (t, fig) => { const P = placeB(t, fig); return { x: P.x, z: P.z, yaw: P.yaw }; };
    // A's hands: under B's arms, then for the hip across B's back and on B's front knee
    const under = onOther((J, i) => sideB(J, -sideOf(i)), PALM, pole(0, 0.9, 0.7));
    const backB = onOther(J => backAt(J, 0.14, 0, HAND), PALM, pole(0, 0.4, 1));
    const knee = onOther(J => add(J.legs[1].knee, [0, -5.5, 0]), PALM, pole(0, 1, 0.6));
    const hold = (ctx, i) => (over ? under(ctx, i) : i ? backB(ctx, i) : knee(ctx, i));
    const reachIn = toward(under, 0.55, PALM, pole(0, 1, 0.6), -4);
    const armA = track([[start, rest(), 'relaxed'], [start + 0.25 * d, rest(), 'relaxed'], [meet - 0.3 * d, reachIn, 'open'], [meet, under, 'hold'], [meet + 0.12 * h, under, 'hold'],
      [up, hold, 'hold'], [down, hold, 'hold'], [release - 0.12 * h, under, 'hold'], [release, under, 'hold'], [release + 0.45 * e, rest(), 'relaxed']]);
    // B's arms: up to be lifted, then flying out wide overhead, or one on A's chest and one round the back of its neck
    const upB = own((J, i) => add(J.sh[i], [J.D.reach * 0.25, -J.D.reach * 0.8, sideOf(i) * 5]), PALM, pole(0, 0.6, 1));
    const wide = own((J, i) => add(J.sh[i], [J.D.reach * 0.3, -J.D.reach * 0.25, sideOf(i) * J.D.reach * 0.75]), PALM, pole(0, 1, 0.3));
    const neck = onOther(J => [J.neck[0] - 9, J.neck[1] + 3, -2], PALM, pole(0, 0.4, 1)), chest = onOther(J => add(J.sh[1], [6, 9, -5]), PALM, pole(0, 1, 0.5));
    const ride = over ? wide : (ctx, i) => (i ? chest(ctx, i) : neck(ctx, i));
    const armB = track([[start, rest(), 'relaxed'], [meet - 0.5 * d, rest(), 'relaxed'], [meet - 0.1 * d, upB, 'open'], [meet + 0.15 * h, upB, 'open'], [up, ride, over ? 'open' : 'hold'],
      [down, ride, over ? 'open' : 'hold'], [release - 0.1 * h, upB, 'open'], [release + 0.2 * e, upB, 'open'], [release + 0.6 * e, rest(), 'relaxed']]);
    const turned = t => !over && lift(t) > 0.5;
    return {
      actors: [actor('a', A, () => FA, t => posture(A, sA, t, qa), [armA, armA]), actor('b', B, placeOf, bodyB, [armB, armB])],
      layer: t => (turned(t) ? 'embrace' : 'hold'), top: 'a', near: { b: t => (turned(t) ? 1 : null) },
      contact: (t, fig) => (fig ? palmOf(fig.a, 1) : null), touch: t => t >= meet && t <= release,
      phase: t => (t < meet - 0.3 * d ? 'crouch' : t < meet ? 'reach' : t < up ? 'lift' : t < down ? 'hold' : t < release ? 'set down' : 'let go'),
      misses: f => [0, 1].map(i => {
        const grip = f.t <= meet + 0.12 * h || f.t >= release - 0.12 * h || over, held = f.t >= up && f.t <= down;
        const tg = grip ? toPair(f.b.F, sideB(f.b.J, -sideOf(i))) : held ? hold({ me: f.a, other: f.b }, i).p : null;
        return tg ? { kind: 'hands', miss: dist(palmOf(f.a, i), tg) } : null;
      }).filter(Boolean),
      keys: [[meet, 'grip'], [lerp(meet, up, 0.5), 'lift'], [lerp(up, down, 0.5), over ? 'overhead' : 'on the hip'], [release + 0.5 * e, 'let go']],
    };
  };

  // walking hand in hand: side by side, A on the near side, B's near hand in A's far hand, the joined hands swinging
  // between them in time with the taller one's stride; each takes its own steps, so a child takes more of them
  KINDS.walk = (A, B, T, o) => {
    const { start, end } = T, nA = figAt(A, {}).neck[1], nB = figAt(B, {}).neck[1], aT = nA <= nB;
    // the shorter one walks on the near side unless o.near says; the hands joined are the two inner ones
    const aNear = o.near ? o.near === 'a' : !aT, ia = aNear ? 0 : 1, ib = 1 - ia;
    const w = A.sh + B.sh + 8 + 0.35 * Math.abs(nA - nB) + (o.apart || 0), ZA = (aNear ? 1 : -1) * w / 2, ZB = -ZA, ahead = o.ahead || 0;
    const stride = D => 0.9 * D.leg, speed = o.speed ?? stride(aT ? A : B) * (o.rate ?? 1);
    // the hips' travel and each figure's stride phase; B steps with the other foot, so the joined arms swing as one
    const phase = (D, off) => t => (speed / stride(D)) * (t - start) + off;
    const pA = phase(A, 0), pB = phase(B, 0.5), DUTY = 0.62;
    const feet = (D, p) => [0, 1].map(j => {
      const L = stride(D), f0 = p - (j ? 0 : 0.5), n = Math.floor(f0), f = f0 - n, spot = m => L * (m + (j ? 0 : 0.5) + 0.27) - L * p;
      if (f < DUTY) return { x: spot(n), up: 0, planted: true };
      const u = (f - DUTY) / (1 - DUTY);
      return { x: lerp(spot(n), spot(n + 1), smooth(u)), up: Math.sin(PI * u) * (2 + 0.06 * L), point: 0.25 * Math.sin(PI * u), planted: false };
    });
    // the hips lowest as both feet are down, highest over the standing foot
    const bob = (D, p) => { const L = stride(D), r = D.leg * 0.997, low = -(5 + Math.sqrt(r * r - (0.35 * L + 1.5) ** 2)) + 0.5; return lerp(D.stand + 0.5, low, 0.5 + 0.5 * Math.cos(4 * PI * (p - 0.06))); };
    const body = (D, P, lean) => t => { const p = P(t); return { hip: [0, bob(D, p)], lean, tilt: 0.02, face: 'glad', feet: feet(D, p) }; };
    const travel = t => speed * (t - start);
    const FA = t => ({ x: travel(t), z: ZA, yaw: 0 }), FB = t => ({ x: travel(t) + ahead, z: ZB, yaw: 0 });
    const JA = figAt(A, { lean: 0.05 }), JB = figAt(B, { lean: 0.04 }), SA = toPair({ x: 0, z: ZA, yaw: 0 }, JA.sh[ia]), SB = toPair({ x: ahead, z: ZB, yaw: 0 }, JB.sh[ib]);
    const Cz = (SA[2] + SB[2]) / 2, ST = aT ? SA : SB, DT = aT ? A : B, dz = Math.abs(Cz - ST[2]);
    const Cy = ST[1] + Math.sqrt(Math.max(0, (0.93 * DT.reach) ** 2 - dz * dz)) + PALM * 0.9;
    // the taller one's inner arm swings forward with its outer leg
    const swing = t => 10 * Math.cos(2 * PI * ((aT ? pA(t) : pB(t)) - ((aT ? ia : ib) ? 0.5 : 0)));
    const C = t => [travel(t) + ahead / 2 + 3 + swing(t), Cy, Cz];
    const joined = at(ctx => C(ctx.t), PALM, pole(-0.6, 1, 0.5));
    // the free arm swings against its own side's leg
    const free = P => own((J, i, ctx) => { const sw = 9 * Math.cos(2 * PI * (P(ctx.t) - (i ? 0.5 : 0))); return restOwn(J, i, 2 + sw); });
    const arm = (P, inner) => (t, ctx, i) => Object.assign({ shape: i === inner ? 'hold' : 'relaxed' }, i === inner ? joined(ctx, i) : free(P)(ctx, i));
    const armA = arm(pA, ia), armB = arm(pB, ib);
    return {
      actors: [actor('a', A, FA, body(A, pA, 0.05), [armA, armA]), actor('b', B, FB, body(B, pB, 0.04), [armB, armB])],
      layer: 'apart', top: 'a', contact: C, touch: () => true, phase: () => 'walk',
      misses: f => [{ kind: 'hands', miss: dist(palmOf(f.a, ia), palmOf(f.b, ib)) }],
      keys: [[start, 'stride'], [start + 0.25 * stride(DT) / speed, 'swing'], [start + 0.5 * stride(DT) / speed, 'stride'], [start + 0.75 * stride(DT) / speed, 'swing']],
      speed,
    };
  };

  // ---------- planning ----------
  function times(o) {
    const start = o.start ?? 0, meet = o.meet ?? start + 1;
    const release = o.release ?? meet + 1.5, end = o.end ?? release + 1;
    return { start, meet, release, end };
  }
  function plan(kind, o = {}) {
    const make = KINDS[kind];
    if (!make) throw new Error(`Pair: no interaction "${kind}"; there are ${Object.keys(KINDS).join(', ')}`);
    const kids = kind === 'carry' ? ['man', 'child'] : ['man', 'woman'];
    const A = dims(o.a || kids[0]), B = dims(o.b || kids[1]), T = times(o);
    if ((kind === 'highfive' || kind === 'fistbump') && o.release == null) T.release = T.meet + 0.06 * (T.end - T.start);
    const K = make(A, B, T, o);
    function at(t) {
      const fig = { t };
      for (const ac of K.actors) {
        const F = ac.place(t, fig), q = ac.body(t, fig), R = trunk(ac.D, q);
        fig[ac.who] = { who: ac.who, D: ac.D, F, q, pose: R.pose, J: R.J, planted: R.planted };
      }
      for (const ac of K.actors) {
        const me = fig[ac.who], ctx = { t, me, other: fig[ac.who === 'a' ? 'b' : 'a'] }, arms = [], hands = [];
        ac.arms.forEach((tr, i) => {
          const g = tr(t, ctx, i), W = aim(me.J.sh[i], toOwn(me.F, g.p), g.k, g.pole, me.D);
          arms.push({ to: [W[0], W[1] - me.J.drop], z: W[2], pole: g.pole, bend: 1 });
          hands.push(g.shape);
        });
        me.pose.arms = arms;
        me.hands = hands;
      }
      for (const ac of K.actors) fig[ac.who].J = joints(ac.D, fig[ac.who].pose);
      const touch = !!K.touch(t), S = { kind, t, phase: K.phase(t), layer: val(K.layer, t), top: K.top, touch, contact: K.contact(t, fig) };
      for (const w of ['a', 'b']) {
        const f = fig[w], nr = K.near && K.near[w] ? K.near[w](t) : null;
        S[w] = { pose: f.pose, x: f.F.x, z: f.F.z, yaw: f.F.yaw, hands: f.hands, planted: f.planted, near: nr, J: f.J, body: f.D.name };
      }
      S.misses = touch ? K.misses(fig) : [];
      return S;
    }
    const keys = () => K.keys.map(([t, label]) => ({ t, label }));
    return Object.assign({ kind, a: A, b: B, at, keys, speed: K.speed }, T);
  }

  // ---------- drawing ----------
  // the draws in order, each a figure with its screen point, yaw, a roll for a side bend, Body3D's pass and which
  // arm counts as near. 'embrace': both far arms, the further body, the nearer one, the near arms, top's last.
  // 'hold': the further body, the nearer one (each without its near arm), then the near arms, top's last. 'apart':
  // the further figure, then the nearer.
  function place(S, x, y, s, base = 0, elev = 0.1) {
    const c = Math.cos(base), sn = Math.sin(base);
    const fig = who => {
      const f = S[who], yaw = base + f.yaw, ch = toPair(f, f.J.along(0.6)), depth = ch[0] * sn + ch[2] * c;
      return { who, x: x + (f.x * c - f.z * sn) * s, y: y + (f.x * sn + f.z * c) * Math.sin(elev) * s, yaw, roll: -(f.pose.side || 0) * Math.sin(yaw), near: f.near ?? (Math.cos(yaw) >= -1e-9 ? 1 : 0), depth };
    };
    const A = fig('a'), B = fig('b'), [far, near] = A.depth <= B.depth + 1e-6 ? [A, B] : [B, A];
    const top = S.top === 'b' ? B : A, other = top === A ? B : A, d = (f, pass) => Object.assign({}, f, { pass });
    if (S.layer === 'embrace') return [d(far, 'far'), d(near, 'far'), d(far, 'trunk'), d(near, 'trunk'), d(other, 'front'), d(top, 'front')];
    if (S.layer === 'hold') return [d(far, 'body'), d(near, 'body'), d(other, 'front'), d(top, 'front')];
    return [d(far, null), d(near, null)];
  }
  // draws both figures through Body3D in order; o.a and o.b add to each one's Body3D options, o.all to both
  function draw(B3, g, looks, S, x, y, s, base = 0, o = {}) {
    const out = {};
    for (const q of place(S, x, y, s, base, B3.elev)) {
      g.save();
      g.translate(q.x, q.y);
      if (q.roll) g.rotate(q.roll);
      const opt = Object.assign({ seed: q.who === 'a' ? 2 : 1 }, o.all, o[q.who], q.pass ? { pass: q.pass, near: q.near } : {});
      out[q.who] = B3.draw(g, looks[q.who], S[q.who].pose, 0, 0, s, q.yaw, opt);
      g.restore();
    }
    return out;
  }
  // a point in the pair frame on the screen, for the pair drawn at (x, y) with scale s seen from base
  function screen(p, x, y, s, base = 0, elev = 0.1) {
    const c = Math.cos(base), sn = Math.sin(base), depth = p[0] * sn + p[2] * c;
    return [x + (p[0] * c - p[2] * sn) * s, y + (p[1] * Math.cos(elev) + depth * Math.sin(elev)) * s];
  }

  // ---------- checking ----------
  // how far a plan misses, worst over it: hands (the two hands, or a hand from where it rests, at contact), back (a
  // hug's palms from the other's back, less half a hand), mouth (a kiss from the cheek), and for planted feet slide
  // (how far a foot moves while it is down), sink and hover (the ankle below or above its 5 units over the floor)
  function check(P, o = {}) {
    const n = o.samples || 200, out = { hands: 0, back: 0, mouth: 0, slide: 0, sink: 0, hover: 0 }, down = { a: [null, null], b: [null, null] };
    const ts = [];
    for (let k = 0; k <= n; k++) ts.push(lerp(P.start, P.end, k / n));
    for (const t of ts) {
      const S = P.at(t);
      for (const m of S.misses) out[m.kind] = Math.max(out[m.kind], m.miss);
      for (const w of ['a', 'b']) {
        const f = S[w];
        f.J.legs.forEach((L, i) => {
          const p = toPair(f, L.ankle);
          if (!f.planted[i]) { down[w][i] = null; return; }
          const p0 = down[w][i] || (down[w][i] = p);
          out.slide = Math.max(out.slide, Math.hypot(p[0] - p0[0], p[2] - p0[2]));
          out.sink = Math.max(out.sink, p[1] + 5);
          out.hover = Math.max(out.hover, -5 - p[1]);
        });
      }
    }
    for (const k of Object.keys(out)) out[k] = +Math.max(0, out[k]).toFixed(2);
    return out;
  }

  return { plan, place, draw, screen, check, joints, dims, toPair, toOwn, BODY, KINDS: Object.keys(KINDS), PALM, TIP, HAND };
});
