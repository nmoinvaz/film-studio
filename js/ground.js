// Ground: kneeling, crouching and lying side-view figures whose knees, feet, hips and hands rest on the floor, and
// blends between those poses and standing that keep the figure on the floor the whole way. Eyeballed poses sink
// knees and feet into the floor or leave them hovering, and blending two poses measured from different places makes
// the figure jump, so pose every figure that kneels, crouches or lies through this.
//
// Units are the figure's own, y down, x forward (the way the figure faces), the same as js/seat.js. Every pose here
// is in one frame: its origin is a point on the floor, so poses can be blended joint by joint.
//
//   const body = { thigh: 43, shin: 42, torso: 54, up: 29, fore: 27 };
//   const A = Ground.stand(body), B = Ground.kneel(body, { x: 30, over: 0.8 }), C = Ground.lie(body, { x: 0 });
//   const P = Ground.blend(body, B, C, ease(u));
//   // P.hip, P.lean, P.legs ([thigh angle, knee bend] from straight down, + forward), P.feet (foot angles) and
//   // P.hands (hand targets, or null) go to the figure; P.knees, P.ankles, P.shoulder are its joints
//   draw(figure, { hipAt: P.hip, lean: P.lean, legs: P.legs, feet: P.feet, arms: P.hands && P.hands.map(to => ({ to })) });
//
// Foot angles: 0 is the sole flat on the floor with the toes forward, + lifts the toes, and -pi is the top of the
// foot on the floor with the toes pointing back (the foot has turned down through pointed toes, as feet do).
// Ground.check reports how far a pose sinks into the floor or hovers above it, in units.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Ground = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, u) => a + (b - a) * u;
  const lerp2 = (p, q, u) => [lerp(p[0], q[0], u), lerp(p[1], q[1], u)];

  // body: { thigh, shin, torso, up, fore (bone lengths), knee (half the leg's thickness at the knee), ankle (the
  //         ankle joint above the sole), foot (heel to toe), belly (the hip joint above the floor lying on the
  //         belly), elbow (the elbow joint above the floor resting on it), hand (the wrist above a planted palm),
  //         hipSpread (the two hip joints apart in x) }
  function dims(body) {
    return {
      thigh: body.thigh, shin: body.shin, torso: body.torso ?? body.thigh * 1.25, up: body.up ?? body.thigh * 0.68, fore: body.fore ?? body.thigh * 0.63,
      knee: body.knee ?? body.shin * 0.13, ankle: body.ankle ?? 5, foot: body.foot ?? 21, belly: body.belly ?? body.thigh * 0.24,
      elbow: body.elbow ?? 4, hand: body.hand ?? 3, hs: (body.hipSpread ?? 3) / 2,
    };
  }

  // a two-bone leg from the hip to an ankle target, the knee bending forward (toward +x)
  function leg(hip, target, thigh, shin) {
    const dx = target[0] - hip[0], dy = target[1] - hip[1], d = Math.hypot(dx, dy) || 1e-6;
    const reach = Math.min(d, (thigh + shin) * 0.9999), base = Math.atan2(dy, dx);
    const cosA = clamp((thigh * thigh + reach * reach - shin * shin) / (2 * thigh * reach), -1, 1);
    const a = base - Math.acos(cosA);
    const knee = [hip[0] + Math.cos(a) * thigh, hip[1] + Math.sin(a) * thigh];
    const sa = Math.atan2(target[1] - knee[1], target[0] - knee[0]);
    const ankle = d > thigh + shin ? [knee[0] + Math.cos(sa) * shin, knee[1] + Math.sin(sa) * shin] : target.slice();
    return { knee, ankle };
  }
  // joint points to [thigh angle, knee bend], angles from straight down, + forward
  function angles(hip, knee, ankle) {
    const ta = Math.atan2(knee[0] - hip[0], knee[1] - hip[1]), sa = Math.atan2(ankle[0] - knee[0], ankle[1] - knee[1]);
    return [ta, ta - sa];
  }
  // the lowest point of a foot at angle a below its ankle: the heel and ball of the sole, and the top of the foot
  function footLow(d, a) {
    const pts = [[-d.foot * 0.25, d.ankle], [d.foot * 0.72, d.ankle * 0.55], [d.foot * 0.8, d.ankle * 0.1], [0, -d.ankle * 0.6], [d.foot * 0.6, -d.ankle * 0.3]];
    return Math.max(...pts.map(([x, y]) => -Math.sin(a) * x + Math.cos(a) * y));
  }

  // fills in a pose's joints from its hip, legs and lean, and lists the points that can rest on the floor
  function joints(body, P) {
    const d = dims(body);
    const knees = [], ankles = [];
    P.legs.forEach(([a, b], i) => {
      const h = [P.hip[0] + (i ? d.hs : -d.hs), P.hip[1]];
      const k = [h[0] + Math.sin(a) * d.thigh, h[1] + Math.cos(a) * d.thigh];
      knees.push(k);
      ankles.push([k[0] + Math.sin(a - b) * d.shin, k[1] + Math.cos(a - b) * d.shin]);
    });
    const shoulder = [P.hip[0] + Math.sin(P.lean) * d.torso, P.hip[1] - Math.cos(P.lean) * d.torso];
    const low = [
      ...knees.map((k, i) => ['knee', i, k[1] + d.knee]),
      ...ankles.map((k, i) => ['foot', i, k[1] + footLow(d, P.feet ? P.feet[i] : 0)]),
      ['hip', 0, P.hip[1] + (P.hipR ?? d.knee)],
    ];
    if (P.elbows) P.elbows.forEach((e, i) => low.push(['elbow', i, e[1] + d.elbow]));
    if (P.hands && P.planted) P.hands.forEach((w, i) => low.push(['hand', i, w[1] + d.hand]));
    return { ...P, knees, ankles, shoulder, low };
  }

  // standing, feet flat; o: { floor, x (the hips over it), spread (the front foot ahead of the back one) }
  function stand(body, o = {}) {
    const d = dims(body), floor = o.floor ?? 0, x = o.x ?? 0, sp = o.spread ?? 4;
    const hip = [x, floor - d.ankle - Math.sqrt(Math.max(0, (d.thigh + d.shin) ** 2 - (sp / 2) ** 2)) * 0.995];
    const legs = [-1, 1].map((s, i) => { const h = [hip[0] + (i ? d.hs : -d.hs), hip[1]]; const L = leg(h, [x + s * sp / 2, floor - d.ankle], d.thigh, d.shin); return angles(h, L.knee, L.ankle); });
    return joints(body, { kind: 'stand', hip, lean: o.lean ?? 0.02, legs, feet: [0, 0], hands: null });
  }

  // crouching on flat feet; o: { floor, x (the feet), depth (0 standing tall .. 1 a full squat), heels (lift the
  // heels and stand on the balls of the feet) }
  function crouch(body, o = {}) {
    const d = dims(body), floor = o.floor ?? 0, x = o.x ?? 0, k = clamp(o.depth ?? 0.7, 0, 1);
    const heel = o.heels ? d.foot * 0.35 : 0, footA = o.heels ? -0.55 : 0;
    const ay = floor - (o.heels ? footLow(d, footA) : d.ankle);
    const drop = (d.thigh + d.shin) * lerp(0.97, 0.42, k), back = lerp(2, d.thigh * 0.55, k);
    const hip = [x - back, ay - drop];
    const legs = [0, 1].map(i => { const h = [hip[0] + (i ? d.hs : -d.hs), hip[1]]; const L = leg(h, [x + (i ? 3 : -3) - heel * 0, ay], d.thigh, d.shin); return angles(h, L.knee, L.ankle); });
    return joints(body, { kind: 'crouch', hip, lean: lerp(0.04, 0.55, k), legs, feet: [footA, footA], hands: null });
  }

  // kneeling; o: { floor, x (where the knees touch the floor), over (0 upright .. 1 bent right over, hands planted
  //               ahead), sit (0 up on the knees .. 1 sitting back on the heels), toes ('flat' tops of the feet on
  //               the floor, or 'tucked' balls of the feet on it), one (one knee: the front foot flat ahead) }
  function kneel(body, o = {}) {
    const d = dims(body), floor = o.floor ?? 0, x = o.x ?? 0, over = clamp(o.over ?? 0, 0, 1), sit = clamp(o.sit ?? 0, 0, 1);
    const tucked = o.toes === 'tucked', footA = tucked ? -1.25 : -Math.PI + 0.12;
    const knee = [x, floor - d.knee];
    // the thigh swings forward from the hip as he sits back toward his heels
    const ta = lerp(0.1, 1.2, sit), hip = [knee[0] - Math.sin(ta) * d.thigh, knee[1] - Math.cos(ta) * d.thigh];
    // the shin lies back along the floor, the ankle raised by the foot beneath it
    const ankleY = floor - footLow(d, footA), sd = -Math.acos(clamp((ankleY - knee[1]) / d.shin, -1, 1));
    const back = [ta, ta - sd];
    let front = back;
    if (o.one) {
      // the front foot flat on the floor ahead, the shin about upright
      const h = [hip[0] + d.hs, hip[1]], L = leg(h, [hip[0] + d.thigh * 0.95, floor - d.ankle], d.thigh, d.shin);
      front = angles(h, L.knee, L.ankle);
    }
    const lean = lerp(0.08, 0.95, over) + (o.lean || 0);
    const P = { kind: 'kneel', hip, lean, legs: [back, front], feet: [footA, o.one ? 0 : footA], hands: null, planted: false };
    // the hands: planted on the floor ahead when he bends far enough over to reach it, else on the thighs
    const sh = [hip[0] + Math.sin(lean) * d.torso, hip[1] - Math.cos(lean) * d.torso], L = (d.up + d.fore) * 0.9, dy = floor - d.hand - sh[1];
    if (dy < L * 0.98 && over > 0.5) {
      const dx = Math.sqrt(Math.max(0, L * L - dy * dy)) * 0.7;
      P.hands = [[sh[0] + dx - 4, floor - d.hand], [sh[0] + dx + 4, floor - d.hand]];
      P.planted = true;
    } else {
      const lap = lerp2(hip, knee, 0.65);
      P.hands = [[lap[0] - 2, lap[1] - d.knee * 1.4], [lap[0] + 3, lap[1] - d.knee * 1.4]];
    }
    return joints(body, P);
  }

  // lying face down; o: { floor, x (the hip), prop (0 chest on the floor .. 1 up on the elbows), lip (the x of a
  //                      ledge the forearms hang over, if any; the hands then drop past it) }
  function lie(body, o = {}) {
    const d = dims(body), floor = o.floor ?? 0, x = o.x ?? 0, prop = clamp(o.prop ?? 1, 0, 1);
    const hip = [x, floor - d.belly];
    // the legs stretched back along the floor, the tops of the feet down
    const footA = -Math.PI + 0.25, kneeY = floor - d.knee, ankleY = floor - footLow(d, footA);
    const ta = -Math.acos(clamp((kneeY - hip[1]) / d.thigh, -1, 1)), kneeX = hip[0] + Math.sin(ta) * d.thigh;
    const sd = -Math.acos(clamp((ankleY - kneeY) / d.shin, -1, 1));
    const legs = [[ta, ta - sd], [ta - 0.03, ta - 0.03 - sd]];
    // the chest: on the floor, or raised with the upper arms upright under the shoulders and the elbows down
    const chest = floor - d.belly * 1.5, propped = floor - d.elbow - d.up * 0.96;
    const shY = lerp(chest, propped, prop), lean = Math.acos(clamp((hip[1] - shY) / d.torso, -1, 1));
    const sh = [hip[0] + Math.sin(lean) * d.torso, shY];
    const elbows = [[sh[0] - 2, floor - d.elbow], [sh[0] + 2, floor - d.elbow]];
    let hands = elbows.map(e => [e[0] + d.fore * 0.98, floor - d.hand]);
    if (o.lip != null) hands = elbows.map((e, i) => { const over = Math.max(0, e[0] + d.fore - o.lip); return [Math.min(e[0] + d.fore, o.lip + over * 0.3) + i * 3, floor - d.hand + over * 0.9]; });
    return joints(body, { kind: 'lie', hipR: d.belly, hip, lean, legs, feet: [footA, footA - 0.03], elbows, hands, planted: o.lip == null });
  }

  // moves the pose up or down so its lowest point rests on the floor: nothing sunk into it, nothing hovering
  function ground(body, P, floor = 0) {
    const J = joints(body, P), low = Math.max(...J.low.map(c => c[2])), dy = floor - low;
    const move = p => [p[0], p[1] + dy];
    return joints(body, { ...P, hip: move(P.hip), hands: P.hands && P.hands.map(move), elbows: P.elbows && P.elbows.map(move) });
  }

  // a pose between A and B, u from 0 (A) to 1 (B): the hip moves, and the lean, the leg angles, the feet and the
  // hands turn and move, all in the one frame, then the pose is set down on the floor. Ease u yourself.
  function blend(body, A, B, u, o = {}) {
    const m = (a, b) => lerp(a, b, u);
    const P = {
      kind: u < 0.5 ? A.kind : B.kind, hipR: A.hipR != null || B.hipR != null ? m(A.hipR ?? dims(body).knee, B.hipR ?? dims(body).knee) : undefined,
      hip: lerp2(A.hip, B.hip, u), lean: m(A.lean, B.lean),
      legs: A.legs.map((l, i) => [m(l[0], B.legs[i][0]), m(l[1], B.legs[i][1])]),
      // a foot that turns over (from flat to its top, or back) waits until the knees are nearly down
      feet: [0, 1].map(i => { const turn = Math.abs(B.feet[i] - A.feet[i]) > Math.PI / 2, v = turn ? clamp((u - 0.55) / 0.45, 0, 1) : u; return lerp(A.feet[i], B.feet[i], v); }),
      hands: A.hands && B.hands ? A.hands.map((h, i) => lerp2(h, B.hands[i], u)) : (u < 0.5 ? A.hands : B.hands),
      planted: u < 0.5 ? A.planted : B.planted,
      elbows: A.elbows && B.elbows ? A.elbows.map((e, i) => lerp2(e, B.elbows[i], u)) : null,
    };
    return o.free ? joints(body, P) : ground(body, P, o.floor ?? 0);
  }

  // how far a pose misses the floor: sunk (> 0 when anything goes below it) and gap (> 0 when nothing touches it)
  function check(body, P, floor = 0) {
    const J = joints(body, P), low = Math.max(...J.low.map(c => c[2]));
    return { sunk: +Math.max(0, low - floor).toFixed(2), gap: +Math.max(0, floor - low).toFixed(2), lowest: J.low.reduce((a, c) => (c[2] > a[2] ? c : a)).slice(0, 2).join(' ') };
  }

  return { stand, crouch, kneel, lie, blend, ground, joints, check, leg, angles };
});
