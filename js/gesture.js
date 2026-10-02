// Gesture: the gestures one person makes, timed as an animator times them and laid over whatever the body is doing.
// Every gesture is a short action in three parts: an anticipation (a small move the other way, so the eye knows
// something is coming), the gesture itself, and a settle back into the pose underneath. A gesture moves only the arms
// it uses, the head and a little lean, so it plays over standing, walking or sitting, and it blends in from the pose
// underneath and back out to it without a pop. Waves, claps, applause, nods, head shakes, scratching, beckoning, sobs
// and cheers repeat for as many times as asked. The user's films are wordless, so every gesture is big enough to read
// at a glance at 1080p and finishes on screen.
//
// Hands that touch the body land on the surface Body3D draws, found from the joints solved for this frame. The chin,
// brow, eyes, temple and crown are on the hull of Body3D's skull, jaw, hair and hat, the heart and hips on the coat or
// bodice round the chest and waist, and an elbow or wrist on the other arm as that arm is solved. Body3D draws the
// hand as a capsule along the forearm from the wrist, so a touch says which point along it (at: 0 the wrist .. 1 the
// fingertips) rests on the spot, and that point sits one hand's thickness off the surface along its normal. Arms are
// reached for in 3D as { to, z, pole } with the pole set to the solved elbow, so Body3D draws exactly the elbow solved
// here, and a hand going to the face brings the elbow forward and down instead of folding it out sideways. Each arm
// also carries el, its elbow in profile, so People's flat figures draw the same arm.
//
// Units are the figure's own: about 175 tall, feet on y 0, y down, x forward (the way it faces) and z toward the
// viewer for a figure facing right, so arms[1] (right) is the near arm and arms[0] (left) the far one.
//
//   const look = { body: 'man', hair: 'short' };
//   const wave = Gesture.plan('wave', { start: 12, reps: 4, look });
//   const p = wave.at(t, P.walk(t % 1));          // the walk with the wave laid over it
//   Gesture.draw(B3, g, look, p, x, GROUND, s, 0); // Body3D, with the head turned on its neck for a shake
//
// Gesture.plan(id, o) -> { at(t, base), length, start, end, times }
//   at(t, base) gives base (a People or Dance pose) with the gesture laid over it at time t, in seconds. It adds
//   hands (the hand shape of each arm for js/hands.js: relaxed, open, point, fist, hold or pinch), phase
//   ('anticipation', 'gesture', 'settle' or 'none'), w (how far the gesture has taken over, 0..1), turn (the head
//   turned to the figure's right, radians), contacts (the touches held this frame, for check and for drawing marks)
//   and, for 'watch', watch: the watch face on the wrist ({ p, n } in 3D) for the film to draw.
//   o: start (s), speed (1 normal, 2 twice as fast), reps (how many times a repeating gesture repeats), hold (how
//      long a held gesture holds, or how long a repeating one goes on, s), hand ('right' or 'left', or 1 or 0: which
//      hand a one-handed gesture uses), look (the figure's look, for its body, hair and hat, so touches land on what
//      is drawn), at ([x, y, z] what 'point' points at, in the figure's frame), style ('arms' or 'fists' for 'cheer'),
//      deep (0..1, how low a bow goes) and face (instead of the gesture's own).
// Gesture.pose(id, t, base, o) does the same in one call, t from the gesture's start.
// Gesture.check(pose, look) reports, in figure units, how far each touching hand misses its spot (miss) and whether it
//   sits on the surface (depth: + floating off it, - sunk in), how deep any hand or forearm the gesture placed sinks
//   into the head, a hat's brim, the neck, the chest or the other arm (sunk, and sunkAt says which), and each elbow's
//   bend and twist in degrees with how far either goes past a natural limit (over): an elbow folds at most 150
//   degrees, and the forearm swings out to the side (+) at most 100 degrees or in across the body (-) at most 125
//   degrees from where it folds with the arm hanging, palm forward. Past those the elbow is bending sideways or
//   backwards. An arm left as the pose underneath has it is reported apart (rest): Body3D draws his coat as the hull
//   from the chest down to the seat, so a sleeve hanging at his side overlaps it by about 0.9 as drawn.
// Gesture.draw(B3, g, look, pose, x, y, s, yaw, o) draws through Body3D. Body3D can't turn the head on its own, so for
//   a turn (the head shake) it draws the figure twice: once at its own yaw with the head cut away, and once at the
//   yaw plus the turn, clipped to the head and set back on the neck. The face swings left and right on still
//   shoulders, which is what reads as no.
// Gesture.joints(look, pose) gives the 3D joints as Body3D will draw them: the shoulders, elbows and wrists, the hand
//   points, the head's centre and nod. Gesture.list() and Gesture.GESTURES name the gestures, and Gesture.DEFS holds
//   them as keys (see "keys" below), so a film can add its own with Gesture.fk and Gesture.touch.
//
// A palm laid on the face, brow, heart or hips lies flat along the surface: of the places the elbow can go, the one
// near the gesture's pole that sinks the hand least is taken, inside the elbow's limits. Fingertips (the salute, a
// scratch, a tap) and a fist under the chin come in end on. Under a bowler's brim the spot slides down the head until
// the whole hand fits beneath it.
//
// The gestures: wave (hello), goodbye, bigwave (overhead), beckon, point, shrug, nod, shake, clap, applause, salute,
// thumbsup, heart (hand on heart), crossed (arms crossed), hips (hands on hips), think (hand to chin), scratch (the
// head), facepalm, cheer (style 'arms' or 'fists'), cry (covering the face), wipe (the brow), watch (checking a
// wristwatch), stretch (stretching and yawning) and bow.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Gesture = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TAU = Math.PI * 2, DEG = 180 / Math.PI;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, u) => a + (b - a) * u;
  const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  // 3D vectors as [x, y, z]
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(a[0], a[1], a[2]), unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const mix = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
  const rotZ = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a), p[2]];
  // v turned by t about the unit axis k
  const rotAbout = (v, k, t) => add(add(mul(v, Math.cos(t)), mul(cross(k, v), Math.sin(t))), mul(k, dot(k, v) * (1 - Math.cos(t))));
  // p turned by a about the forward axis through r, as Body3D swings a limb out to its side
  const turnX = (p, r, a) => { const dy = p[1] - r[1], dz = p[2] - r[2], c = Math.cos(a), s = Math.sin(a); return [p[0], r[1] + dy * c - dz * s, r[2] + dy * s + dz * c]; };

  // ---------- the bodies ----------
  // People's bone lengths and head size, and Body3D's half-widths: the shoulders apart (sh), the chest egg and the
  // pelvis, which the coat or bodice is drawn round
  const BODY = {
    man: { hip: 90, torso: 54, thigh: 43, shin: 42, up: 29, fore: 27, head: 1, sh: 17, chest: [11, 15, 14], pelvis: 11 },
    old: { hip: 86, torso: 52, thigh: 42, shin: 40, up: 28, fore: 26, head: 1, sh: 17, chest: [11, 15, 14], pelvis: 11 },
    woman: { hip: 84, torso: 50, thigh: 40, shin: 38, up: 26, fore: 24, head: 0.95, sh: 14.5, chest: [10, 14, 12], pelvis: 12.5 },
    big: { hip: 92, torso: 58, thigh: 44, shin: 42, up: 30, fore: 28, head: 1.08, sh: 20, chest: [13, 17, 17], pelvis: 13 },
    child: { hip: 52, torso: 34, thigh: 26, shin: 25, up: 18, fore: 16, head: 0.82, sh: 10.5, chest: [7.5, 10, 9], pelvis: 8 },
  };
  // Body3D's hand: a capsule from 1 to 10 past the wrist along the forearm, 3 thick at the wrist and 2.4 at the tips
  const HAND = { from: 1, len: 9, r0: 3, r1: 2.4 };
  const handR = at => lerp(HAND.r0, HAND.r1, at), handOff = at => HAND.from + HAND.len * at;
  // the arm's half-thickness at the shoulder, elbow and wrist: bare arms (hers, or rolled sleeves) or sleeves
  const armR = bare => (bare ? { up: [3.8, 3], fore: [3, 2.2] } : { up: [5, 4.2], fore: [4.2, 3.4] });

  // ---------- convex shapes ----------
  // A convex shape is kept as its support distance h along a fixed set of directions spread evenly over the sphere.
  // That gives how far a point is outside it (negative inside), a smooth outward normal, and where a ray from inside
  // leaves it, which is enough to set a hand on its surface and to tell when anything has sunk into it.
  const NK = 320, DIRS = [];
  for (let i = 0; i < NK; i++) { const y = 1 - 2 * (i + 0.5) / NK, r = Math.sqrt(1 - y * y), a = i * 2.399963229728653; DIRS.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
  function convex(support) {
    const H = DIRS.map(support);
    const sd = q => { let m = -1e9; for (let k = 0; k < NK; k++) { const v = dot(q, DIRS[k]) - H[k]; if (v > m) m = v; } return m; };
    // the soft maximum of the supporting planes, so the normal turns smoothly as a hand slides over the surface
    const normal = (q, tau = 0.6) => {
      const m = sd(q); let n = [0, 0, 0];
      for (let k = 0; k < NK; k++) { const w = Math.exp((dot(q, DIRS[k]) - H[k] - m) / tau); if (w > 1e-4) n = add(n, mul(DIRS[k], w)); }
      return unit(n);
    };
    const exit = (c, v) => {
      let t = 1e9;
      for (let k = 0; k < NK; k++) { const vn = dot(v, DIRS[k]); if (vn > 1e-6) t = Math.min(t, (H[k] - dot(c, DIRS[k])) / vn); }
      const p = add(c, mul(v, t));
      return { p, n: normal(p) };
    };
    return { sd, normal, exit };
  }
  const pointsSupport = pts => n => { let m = -1e9; for (const p of pts) m = Math.max(m, dot(p, n)); return m; };

  // The head as Body3D draws it, in its own units before the head's scale: the face (two great circles of the skull,
  // the nose, jaw and chin), the hair over the crown and the back, and a hat
  const HEADS = {};
  function headShape(look) {
    const hair = look.hair || '', hat = look.hat || '', key = `${hair}|${hat}`;
    if (HEADS[key]) return HEADS[key];
    const P = [];
    for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; P.push([Math.cos(a) * 10.5, Math.sin(a) * 10.5 - 1, 0], [Math.cos(a) * 9.6, -1, Math.sin(a) * 9.6]); }
    P.push([12.4, 3, 0], [9.6, 11.8, 0], [6, 13.2, 0], [1, 11.6, 0], [7, 11, 4.5], [7, 11, -4.5]);
    if (hair === 'bob' || hair === 'short' || hair === 'long') {
      const r = hair === 'short' ? 11.2 : 12.2;
      for (let i = 0; i <= 10; i++) for (let j = 0; j < 14; j++) {
        const th = Math.PI * i / 10, ph = j / 14 * TAU, q = [Math.sin(th) * Math.cos(ph) * r - 1.5, -Math.cos(th) * r - 1.4, Math.sin(th) * Math.sin(ph) * r];
        if (q[0] < 2.6 - (q[1] < -6 ? -8 : 0) && q[1] < (hair === 'short' ? 3 : 9)) P.push(q);
      }
    }
    // a bowler's brim stands out round the head like a plate; it is kept apart as a thin disc (brim), so a hand
    // reaches the face under it rather than resting on a cone from the brim's edge to the chin
    let brim = null;
    if (hat === 'bowler') {
      for (let i = 0; i <= 8; i++) for (let j = 0; j < 12; j++) { const th = Math.PI / 2 * i / 8, ph = j / 12 * TAU; P.push([Math.sin(th) * Math.cos(ph) * 9.6 - 0.5, -10 - Math.cos(th) * 11, Math.sin(th) * Math.sin(ph) * 9.6]); }
      brim = { c: [0.5, -9.4, 0], r: 13.6, t: 0.8 };
    } else if (hat === 'cap') {
      for (let i = 0; i <= 6; i++) for (let j = 0; j < 12; j++) { const th = Math.PI / 2 * i / 6, ph = j / 12 * TAU; P.push([Math.sin(th) * Math.cos(ph) * 11.4, -6 - Math.cos(th) * 7, Math.sin(th) * Math.sin(ph) * 11.4]); }
      for (let j = 0; j < 14; j++) { const ph = j / 14 * TAU; P.push([10 + Math.cos(ph) * 7, -6.6, Math.sin(ph) * 7]); }
    }
    const all = brim ? P.concat(Array.from({ length: 24 }, (_, j) => [0.5 + Math.cos(j / 24 * TAU) * 13.6, -9.4, Math.sin(j / 24 * TAU) * 13.6])) : P;
    return (HEADS[key] = { pts: all, face: 58, shape: convex(pointsSupport(P)), brim });
  }

  // ---------- the skeleton ----------
  // Where People and Body3D put the hip, the neck, the shoulders and the head for a pose, and the shapes round them
  function frame(look, pose) {
    const body = (look && look.body) || 'man', B = BODY[body] || BODY.man, woman = body === 'woman';
    const legs = pose.legs || [[0, 0], [0, 0]];
    // the lower ankle stands on the ground, 5 units of foot below it, unless seated
    const low = Math.max(...legs.map(([a, b]) => Math.cos(a) * B.thigh + Math.cos(a - b) * B.shin));
    const lift = pose.seated ? (pose.seat ?? B.hip * 0.52) : low + 5;
    const hip = [pose.dx || 0, -lift + (pose.dy || 0) + (pose.bob || 0), 0];
    const lean = pose.lean || 0, tilt = pose.tilt || 0, hs = B.head, ts = B.torso / 54;
    const R = v => rotZ(v, lean);
    const neck = add(hip, R([0, -B.torso, 0]));
    const hc = add(neck, rotZ([3, -18 * hs, 0], lean + tilt * 0.3)), nod = lean + tilt * 0.8;
    const S = [0, 1].map(i => { const q = R([i ? 1.5 : -2.5, 3, 0]); return [neck[0] + q[0], neck[1] + q[1], (i ? 1 : -1) * B.sh]; });
    const along = (u, dx = 0) => add(hip, R([dx, -B.torso * u, 0]));
    // the head, its points carried from its own frame into the figure's
    const H = headShape(look || {}), toFig = p => add(hc, rotZ(mul(p, hs), nod)), toLoc = q => mul(rotZ(sub(q, hc), -nod), 1 / hs);
    const head = {
      toFig, toLoc, dirFig: n => rotZ(n, nod),
      sd: q => H.shape.sd(toLoc(q)) * hs, normal: q => rotZ(H.shape.normal(toLoc(q)), nod),
      // where a ray from the middle of the head, along v in the head's own frame, comes out of it
      exit: v => { const e = H.shape.exit([0, 1, 0], unit(v)); return { p: toFig(e.p), n: rotZ(e.n, nod) }; },
      pts: H.pts, facePts: H.pts.slice(0, H.face), brimLocal: H.brim,
      // how far a point is outside the brim (negative inside), in figure units
      brim: H.brim && (q => { const l = toLoc(q), b = H.brim, dy = Math.abs(l[1] - b.c[1]) - b.t, dr = Math.hypot(l[0] - b.c[0], l[2] - b.c[2]) - b.r; return (dy > 0 && dr > 0 ? Math.hypot(dy, dr) : Math.max(dy, dr)) * hs; }),
    };
    // the coat round his chest, shoulders and seat, or her bodice and the top of her skirt
    const bk = body === 'big' ? 2 : 0;
    const er = woman ? [B.chest[0] + 0.6, B.chest[1], B.chest[2]] : [B.chest[0] + 1.5 + bk, B.chest[1] + 1, B.chest[2] + 1.5];
    const C = along(0.7), ax = [R([er[0], 0, 0]), R([0, er[1], 0]), [0, 0, er[2]]], rs = woman ? 4.6 : 6.5 + bk;
    const disc = woman ? { c: along(0.1), r: 11.5 } : { c: along(-0.04), r: B.pelvis + 1.5 };
    const egg = n => dot(C, n) + Math.sqrt(ax.reduce((s, a) => s + dot(a, n) ** 2, 0)), seat = n => dot(disc.c, n) + disc.r * Math.hypot(n[0], n[2]);
    const torso = convex(n => Math.max(egg(n), seat(n), ...S.map(p => dot(p, n) + rs)));
    // the body inside the coat, without the shoulders' roundness, which an arm hanging at the side overlaps as drawn
    const core = convex(n => Math.max(egg(n), seat(n)));
    // the neck, from the top of the chest to the base of the skull
    const neckCap = [neck, toFig([-1, 9, 0]), 5.2, 4.6];
    return { look: look || {}, body, B, woman, lean, tilt, nod, hip, neck, hc, hs, ts, S, R, along, head, torso, core, neckCap, bare: woman || !!(look && look.rolled) };
  }

  // Body3D's two-bone reach in 3D, from shoulder S toward T, upper arm a and forearm b, the elbow bowed toward pole
  function reach(S, T, a, b, pole) {
    const d = sub(T, S), full = len(d) || 1e-6, L = clamp(full, Math.abs(a - b) + 0.5, (a + b) * 0.999), u = mul(d, 1 / full);
    const cosA = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
    let n = sub(pole, mul(u, dot(pole, u)));
    if (len(n) < 1e-4) n = cross(u, [0, 0, 1]);
    n = unit(n);
    return { el: add(S, add(mul(u, a * cosA), mul(n, a * sinA))), wr: add(S, mul(u, L)) };
  }
  // an arm whose hand point (at along the hand) lands on T: the hand lies along the forearm, so the forearm and hand
  // are one long bone from the elbow to that point
  function armTo(F, i, T, at, pole) {
    const B = F.B, S = F.S[i], h = handOff(at), R = reach(S, T, B.up, B.fore + h, pole);
    return { sh: S, el: R.el, wr: add(R.el, mul(sub(R.wr, R.el), B.fore / (B.fore + h))) };
  }
  // the arm a pose already has, in 3D, exactly as Body3D solves it: angles, a hand target, a hand target in 3D, or
  // swung out and rolled
  function poseArm(F, pose, i) {
    const B = F.B, q = (pose.arms || [])[i], sg = i ? 1 : -1, S = F.S[i];
    if (q && q.to && q.z != null) { const R = reach(S, [q.to[0], q.to[1], q.z], B.up, B.fore, q.pole || [-0.25, 1, sg]); return { sh: S, el: R.el, wr: R.wr }; }
    let e, w;
    if (Array.isArray(q)) {
      e = [S[0] + Math.sin(q[0]) * B.up, S[1] + Math.cos(q[0]) * B.up];
      w = [e[0] + Math.sin(q[0] + q[1]) * B.fore, e[1] + Math.cos(q[0] + q[1]) * B.fore];
    } else if (q && q.el && q.to) { e = q.el; w = q.to; }
    else if (q && (q.to || q.rel)) {
      // People's flat reach; bend 1 hangs the elbow down and back, -1 lifts it up and out
      const t = q.to || [F.neck[0] + q.rel[0], F.neck[1] + q.rel[1]], dx = t[0] - S[0], dy = t[1] - S[1], full = Math.hypot(dx, dy), d = Math.min(full, (B.up + B.fore) * 0.999);
      const ang = Math.atan2(dy, dx) + (q.bend ?? 1) * Math.acos(clamp((B.up * B.up + d * d - B.fore * B.fore) / (2 * B.up * d), -1, 1)), r = full > d ? d / full : 1;
      e = [S[0] + Math.cos(ang) * B.up, S[1] + Math.sin(ang) * B.up]; w = [S[0] + dx * r, S[1] + dy * r];
    } else { e = [S[0], S[1] + B.up]; w = [S[0], S[1] + B.up + B.fore]; }
    let el = [e[0], e[1], S[2]], wr = [w[0], w[1], S[2]];
    const AO = (pose.armOut || [])[i] || 0, AR = (pose.armRoll || [])[i] || 0;
    if (AO) { el = turnX(el, S, sg * AO); wr = turnX(wr, S, sg * AO); }
    if (AR) wr = add(el, rotAbout(sub(wr, el), unit(sub(el, S)), sg * AR));
    return { sh: S, el, wr };
  }
  // distance from q to the segment a..b, and how far along it
  function toSeg(q, a, b) { const ab = sub(b, a), l2 = dot(ab, ab), u = l2 > 1e-9 ? clamp(dot(sub(q, a), ab) / l2, 0, 1) : 0; return { d: len(sub(q, add(a, mul(ab, u)))), u }; }
  const handPoint = (A, at) => add(A.wr, mul(unit(sub(A.wr, A.el)), handOff(at)));
  // the arm for Body3D ({ to, z, pole } with the pole at the solved elbow) and for People (el, its elbow in profile)
  const armOut = A => ({ to: [A.wr[0], A.wr[1]], z: A.wr[2], pole: sub(A.el, A.sh), el: [A.el[0], A.el[1]] });

  // ---------- spots the hands touch ----------
  // on: the head (dir in the head's frame from its middle), the torso (dir in the torso's frame from a point `from`
  // up it, 0 the hip joint .. 1 the neck) or the other arm. z is on the touching arm's own side unless side says
  // 'left' or 'right' (the figure's own: the heart is on the left whichever hand covers it) or 'other'.
  const SPOTS = {
    chin: { on: 'head', dir: [0.5, 0.86, 0] },
    mouth: { on: 'head', dir: [1, 0.45, 0] },
    eye: { on: 'head', dir: [0.95, -0.25, 0.5] },
    face: { on: 'head', dir: [1, -0.3, 0.05] },
    brow: { on: 'head', dir: [0.8, -0.6, 0] },
    temple: { on: 'head', dir: [0.55, -0.45, 0.7] },
    crown: { on: 'head', dir: [-0.3, -0.8, 0.55] },
    heart: { on: 'torso', from: 0.72, dir: [1, -0.12, -0.5], side: 'left' },
    chest: { on: 'torso', from: 0.45, dir: [1, 0.05, 0.75], side: 'other' },
    hip: { on: 'torso', from: 0.13, dir: [0.15, 0, 1] },
    upper: { on: 'arm', part: 'upper', u: 0.72, dir: [0.75, 0, 0.65] },
    elbow: { on: 'arm', part: 'elbow', dir: [0, 1, 0] },
    wrist: { on: 'arm', part: 'fore', u: 0.85, dir: [0.2, -0.6, -0.8] },
  };
  // where a touch puts the hand: the spot on the surface P, its outward normal n, and the hand point T one hand's
  // thickness off it
  function touchAt(F, i, sp, arms) {
    const def = SPOTS[sp.touch] || {}, on = sp.on || def.on, side = sp.side || def.side, at = sp.at ?? 0.5, r = handR(at) + (sp.gap || 0);
    const sg = i ? 1 : -1, zs = side === 'left' ? -1 : side === 'right' ? 1 : side === 'other' ? -sg : sg;
    const d0 = sp.dir || def.dir, nd = sp.nudge || [0, 0, 0], dir = [d0[0] + nd[0], d0[1] + nd[1], (d0[2] + nd[2]) * zs];
    let P, n;
    if (on === 'head') {
      ({ p: P, n } = F.head.exit(dir));
      // under a brim: a spot the hand can't reach below the brim moves down the head until it can
      const b = F.head.brimLocal;
      for (let k = 0; k < 24 && b; k++) {
        const q = F.head.toLoc(add(P, mul(n, r)));
        if (q[1] - b.c[1] > b.t + r / F.hs + 0.6 || Math.hypot(q[0] - b.c[0], q[2] - b.c[2]) > b.r + r / F.hs) break;
        dir[1] += 0.08;
        ({ p: P, n } = F.head.exit(dir));
      }
    }
    else if (on === 'torso') ({ p: P, n } = F.torso.exit(F.along(sp.from ?? def.from ?? 0.7), unit(F.R(dir))));
    else {
      // the other arm, solved already: a point along the upper arm or the forearm, or the elbow, on the side dir faces
      const j = 1 - i, A = arms[j], rr = armR(F.bare), part = sp.part || def.part, u = sp.u ?? def.u ?? 0.5;
      const [a, b, ra, rb] = part === 'upper' ? [A.sh, A.el, ...rr.up] : part === 'fore' ? [A.el, A.wr, ...rr.fore] : [A.el, A.el, rr.fore[0], rr.fore[0]];
      const axis = len(sub(b, a)) > 1e-6 ? unit(sub(b, a)) : unit(sub(A.el, A.sh)), v = F.R([d0[0] + nd[0], d0[1] + nd[1], (d0[2] + nd[2]) * (j ? 1 : -1)]);
      n = part === 'elbow' ? unit(v) : unit(sub(v, mul(axis, dot(v, axis))));
      P = add(mix(a, b, part === 'elbow' ? 0 : u), mul(n, lerp(ra, rb, part === 'elbow' ? 0 : u)));
    }
    return { P, n, T: add(P, mul(n, r)), at, on, spot: sp.touch };
  }

  // ---------- keys ----------
  // An arm in a key is one of:
  //   'base'                  the arm the pose underneath has
  //   { fk: [up, fore] }      the directions of the upper arm and the forearm, in the torso's frame (x forward, y down,
  //                           z out to the arm's own side), or the figure's with world: true (arms hanging in a bow)
  //   { touch: spot }         a hand on a spot (SPOTS), with at, gap (lifted off by that much), nudge (added to the
  //                           spot's direction) and pole (where the elbow goes, in the torso's frame, z outward)
  //   { clap: [x, y], gap }   the hands together in front, x forward and y down from the neck, gap apart
  //   { aim: true }           reaching straight out at o.at, as far as ext of the arm's length
  // and names the hand's shape with hand. A key also gives tilt, lean and turn (added to the pose's), face, look (the
  // head turns down or up to look at 'at', the hand 'A' or 'B', or the 'watch'), push (the hips pushed back over the
  // heels, for a bow), the ease it is reached with and w (0 in the pose underneath, 1 in the gesture).
  const fk = (u, f, o) => Object.assign({ fk: [u, f] }, o);
  const touch = (spot, o) => Object.assign({ touch: spot }, o);
  const BASE = { A: 'base', B: 'base', tilt: 0, lean: 0, turn: 0, push: 0, face: null, look: null, w: 0 };
  const EASE = {
    smooth, linear: u => clamp(u, 0, 1),
    // speeds into a contact, like a hand smacking the face; slows into place; overshoots a little and settles back
    in: u => Math.pow(clamp(u, 0, 1), 2.2), out: u => 1 - Math.pow(1 - clamp(u, 0, 1), 2.2),
    over: u => { u = clamp(u, 0, 1); const c = 1.5; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); },
  };

  // the swing of a wave: the forearm sweeps through a plane that runs forward and in across the body, so it reads in
  // profile (forward and back), at three-quarters and from the front (side to side)
  const WAG = unit([0.75, 0, 0.65]);
  const wagged = (spec, t, both) => fk(both ? rotAbout(spec.fk[0], WAG, t) : spec.fk[0], rotAbout(spec.fk[1], WAG, t), { hand: spec.hand });
  // a wave from the elbow: the forearm sweeps through a plane that runs forward and out, so the hand moves forward and
  // back in profile and side to side from the front, and at three-quarters it swings away from the face, never across
  const SWEEP = unit([-0.8, 0, 0.6]);
  const swept = (spec, t) => fk(spec.fk[0], rotAbout(spec.fk[1], SWEEP, t), { hand: spec.hand });
  const pulse = ph => 0.5 - 0.5 * Math.cos(TAU * ph);

  const D = {};
  // ----- waves -----
  // hello: the hand thrown up beside the head, palm out, the forearm sweeping from the elbow
  D.wave = { name: 'wave hello', hand: 'right',
    in: [[0.16, { A: fk([-0.2, 1, 0.3], [0.2, 1, 0.1], { hand: 'relaxed' }) }],
      [0.5, { A: fk([0.55, -0.05, 0.83], [0.35, -1, -0.1], { hand: 'open' }), tilt: -0.05, face: 'glad', ease: 'over' }]],
    loop: { period: 0.44, reps: 3, fn: (H, ph) => ({ A: swept(H.A, 0.5 * Math.sin(TAU * ph)) }) },
    out: [[0.2, { A: fk([0.35, 0.6, 0.5], [0.5, -0.3, 0], { hand: 'relaxed' }), tilt: 0 }], [0.62, BASE]] };
  // goodbye: the arm up ahead toward whoever is leaving, a slower, smaller sweep
  D.goodbye = { name: 'wave goodbye', hand: 'right',
    in: [[0.2, { A: fk([0.1, 1, 0.25], [0.5, 0.6, 0], { hand: 'relaxed' }) }],
      [0.6, { A: fk([0.6, 0.35, 0.72], [0.35, -1, 0], { hand: 'open' }), tilt: 0.02, face: 'glad', ease: 'smooth' }]],
    loop: { period: 0.62, reps: 3, fn: (H, ph) => ({ A: swept(H.A, 0.32 * Math.sin(TAU * ph)) }) },
    out: [[0.25, { A: fk([0.4, 0.8, 0.3], [0.6, 0.2, 0], { hand: 'relaxed' }) }], [0.7, BASE]] };
  // overhead: the whole arm up and swinging from the shoulder, big enough to be seen across a field
  D.bigwave = { name: 'big overhead wave', hand: 'right',
    in: [[0.2, { A: fk([-0.3, 1, 0.35], [-0.1, 1, 0.2], { hand: 'relaxed' }) }],
      [0.6, { A: fk([0.15, -1, 0.42], [0.1, -1, 0.35], { hand: 'open' }), tilt: -0.1, lean: -0.03, face: 'glad', ease: 'over' }]],
    loop: { period: 0.8, reps: 3, fn: (H, ph) => ({ A: wagged(H.A, 0.42 * Math.sin(TAU * ph), true) }) },
    out: [[0.3, { A: fk([0.3, -0.2, 0.9], [0.3, 0.2, 0.8], { hand: 'relaxed' }), tilt: 0, lean: 0 }], [0.8, BASE]] };
  // ----- calling, pointing, shrugging -----
  // come here: palm up, the forearm curling in toward the shoulder and opening out again
  D.beckon = { name: 'beckon', hand: 'right',
    in: [[0.18, { A: fk([0, 1, 0.15], [0.3, 1, 0], { hand: 'relaxed' }) }],
      [0.5, { A: fk([0.4, 0.92, 0.12], [1, 0.05, -0.12], { hand: 'open' }), tilt: 0.04, face: 'glad', ease: 'out' }]],
    loop: { period: 0.6, reps: 3, fn: (H, ph) => {
      // a quick pull in and a slower open
      const c = ph < 0.35 ? smooth(ph / 0.35) : 1 - smooth((ph - 0.35) / 0.65);
      return { A: fk(H.A.fk[0], mix([1, 0.05, -0.12], [0.55, -0.85, -0.1], c), { hand: c > 0.5 ? 'hold' : 'open' }), tilt: 0.04 - 0.06 * c };
    } },
    out: [[0.2, { A: fk([0.2, 1, 0.1], [0.6, 0.4, -0.05], { hand: 'relaxed' }), tilt: 0 }], [0.6, BASE]] };
  // drawn back, then thrust straight out at the thing, head turned down or up to look at it
  D.point = { name: 'point', hand: 'right',
    in: [[0.22, { A: fk([-0.4, 0.9, 0.2], [0.85, -0.45, -0.1], { hand: 'fist' }), lean: -0.02 }],
      [0.48, { A: { aim: true, ext: 0.97, pole: [-0.1, 1, 0.35], hand: 'point' }, lean: 0.04, look: 'at', face: 'rest', ease: 'over' }]],
    hold: 1.1,
    out: [[0.2, { A: fk([0.3, 0.8, 0.2], [0.6, 0.5, 0], { hand: 'relaxed' }), lean: 0.01, look: null }], [0.6, BASE]] };
  // forearms out to the sides, palms up, the head drawn down a little and the body back
  D.shrug = { name: 'shrug', hand: 'right',
    in: [[0.15, { A: fk([0.05, 1, 0.08], [0.25, 1, -0.1], { hand: 'relaxed' }), B: fk([0.05, 1, 0.08], [0.25, 1, -0.1], { hand: 'relaxed' }), tilt: -0.04 }],
      [0.38, { A: fk([0.15, 1, 0.14], [0.7, -0.15, 0.7], { hand: 'open' }), B: fk([0.15, 1, 0.14], [0.7, -0.15, 0.7], { hand: 'open' }), tilt: 0.12, lean: -0.05, face: 'rest', ease: 'over' }]],
    hold: 0.7,
    out: [[0.6, BASE]] };
  // ----- the head -----
  D.nod = { name: 'nod yes',
    in: [[0.15, { tilt: -0.08, face: 'glad', w: 1 }]],
    loop: { period: 0.46, reps: 3, fn: (H, ph, k, n) => ({ tilt: -0.08 + (0.36 - 0.06 * k) * pulse(ph) }) },
    out: [[0.4, BASE]] };
  // the head swings left and right on still shoulders (drawn by Gesture.draw), slowing as it stops
  D.shake = { name: 'shake no',
    in: [[0.15, { tilt: 0.06, face: 'rest', w: 1 }]],
    loop: { period: 0.52, reps: 3, fn: (H, ph, k) => ({ turn: (0.42 - 0.06 * k) * Math.sin(TAU * ph) }) },
    out: [[0.35, BASE]] };
  // ----- the hands together -----
  // slow, big claps: the hands meet hard at the midline and spring apart
  D.clap = { name: 'clap', hand: 'right',
    in: [[0.2, { A: fk([0.1, 1, 0.1], [0.5, 0.8, -0.2], { hand: 'relaxed' }), B: fk([0.1, 1, 0.1], [0.5, 0.8, -0.2], { hand: 'relaxed' }) }],
      [0.5, { A: { clap: [26, 30], gap: 26, at: 0.95, pole: [-0.1, 1, 0.5], hand: 'open' }, B: { clap: [26, 30], gap: 26, at: 0.95, pole: [-0.1, 1, 0.5], hand: 'open' }, tilt: 0.03, face: 'glad', ease: 'smooth' }]],
    loop: { period: 0.5, reps: 4, fn: (H, ph) => { const g = 26 * Math.pow(1 - pulse(ph), 0.7); return { A: Object.assign({}, H.A, { gap: g }), B: Object.assign({}, H.B, { gap: g }) }; } },
    out: [[0.6, BASE]] };
  // applause: quick small claps, the hands higher and the body leaning in
  D.applause = { name: 'applause', hand: 'right',
    in: [[0.2, { A: fk([0.1, 1, 0.1], [0.5, 0.8, -0.2], { hand: 'relaxed' }), B: fk([0.1, 1, 0.1], [0.5, 0.8, -0.2], { hand: 'relaxed' }) }],
      [0.5, { A: { clap: [30, 22], gap: 11, at: 0.95, pole: [-0.1, 1, 0.45], hand: 'open' }, B: { clap: [30, 22], gap: 11, at: 0.95, pole: [-0.1, 1, 0.45], hand: 'open' }, lean: 0.05, tilt: -0.02, face: 'glad', ease: 'smooth' }]],
    loop: { period: 0.21, reps: 10, fn: (H, ph) => { const g = 11 * Math.pow(1 - pulse(ph), 0.7); return { A: Object.assign({}, H.A, { gap: g }), B: Object.assign({}, H.B, { gap: g }) }; } },
    out: [[0.6, BASE]] };
  // ----- signs -----
  // the right fingertips snapped to the temple, the elbow out at the shoulder, held, then cut away forward
  D.salute = { name: 'salute', hand: 'right',
    in: [[0.18, { A: fk([0.35, 0.9, 0.35], [0.45, -0.7, 0.05], { hand: 'open' }), tilt: -0.02 }],
      [0.38, { A: touch('temple', { at: 1, pole: [0.35, 0.05, 1], hand: 'open' }), tilt: -0.05, lean: -0.02, face: 'rest', ease: 'in' }]],
    hold: 1,
    out: [[0.18, { A: fk([0.85, 0.2, 0.45], [0.75, 0.1, -0.2], { hand: 'open' }) }], [0.62, BASE]] };
  D.thumbsup = { name: 'thumbs up', hand: 'right',
    in: [[0.18, { A: fk([0.05, 1, 0.2], [0.6, 0.4, 0], { hand: 'fist' }) }],
      [0.42, { A: fk([0.45, 0.85, 0.32], [0.5, -0.85, 0.12], { hand: 'fist' }), tilt: 0.1, face: 'glad', ease: 'over' }]],
    hold: 0.9,
    out: [[0.6, BASE]] };
  // the right palm flat over the heart, on the left of the chest, the head bowed a little
  D.heart = { name: 'hand on heart', hand: 'right',
    in: [[0.2, { A: fk([0.05, 1, 0.25], [0.4, 0.8, -0.2], { hand: 'relaxed' }) }],
      [0.7, { A: touch('heart', { at: 0.5, pole: [0.25, 1, 0.5], hand: 'open' }), tilt: 0.14, lean: 0.03, face: 'closed', ease: 'smooth' }]],
    hold: 1.2,
    out: [[0.7, BASE]] };
  // ----- holding still -----
  // the left forearm against the body with its hand tucked under the right arm, the right forearm over it gripping
  // the left upper arm
  D.crossed = { name: 'arms crossed', hand: 'right',
    in: [[0.2, { A: fk([0.1, 1, 0.15], [0.4, 0.8, -0.2], { hand: 'relaxed' }), B: fk([0.1, 1, 0.15], [0.4, 0.8, -0.2], { hand: 'relaxed' }) }],
      [0.5, { A: fk([0.6, 0.78, 0.25], [0.85, -0.35, -0.25], { hand: 'relaxed' }), B: fk([0.5, 0.86, 0.12], [0.3, 0.3, -1], { hand: 'relaxed' }), ease: 'smooth' }],
      [0.8, { A: touch('upper', { u: 0.8, dir: [0.6, -0.45, 0.65], at: 0.45, pole: [0.7, 1, 0.4], hand: 'hold' }), tilt: -0.05, lean: -0.03, face: 'rest', ease: 'smooth' }]],
    hold: 1.4,
    out: [[0.25, { A: fk([0.6, 0.78, 0.25], [0.85, -0.35, -0.25], { hand: 'relaxed' }), tilt: 0, lean: 0 }],
      [0.5, { B: fk([0.5, 0.86, 0.2], [0.9, 0.1, 0.15], { hand: 'relaxed' }) }], [0.95, BASE]] };
  D.hips = { name: 'hands on hips', hand: 'right',
    in: [[0.2, { A: fk([-0.2, 1, 0.3], [0.1, 1, 0.1], { hand: 'relaxed' }), B: fk([-0.2, 1, 0.3], [0.1, 1, 0.1], { hand: 'relaxed' }) }],
      [0.6, { A: touch('hip', { at: 0.35, pole: [-0.6, 0.1, 1], hand: 'open' }), B: touch('hip', { at: 0.35, pole: [-0.6, 0.1, 1], hand: 'open' }), tilt: -0.04, lean: -0.03, face: 'rest', ease: 'smooth' }]],
    hold: 1.4,
    out: [[0.65, BASE]] };
  // the knuckles of the right fist under the chin, its elbow resting in the left palm across the waist
  D.think = { name: 'thinking', hand: 'right',
    in: [[0.25, { A: fk([0.3, 0.9, 0.2], [0.4, -0.6, -0.1], { hand: 'relaxed' }), B: fk([0.35, 0.92, 0.2], [0.9, 0.3, 0], { hand: 'relaxed' }), tilt: -0.04 }],
      [0.75, { A: touch('chin', { at: 0.95, pole: [1.5, 1, 0.4], hand: 'fist' }), B: touch('elbow', { at: 0.5, pole: [0.6, 0.5, 0.2], hand: 'open' }), tilt: 0.05, lean: 0.02, face: 'rest', ease: 'smooth' }]],
    hold: 1.6,
    out: [[0.3, { A: fk([0.55, 0.8, 0.2], [0.8, -0.45, -0.05], { hand: 'relaxed' }), B: fk([0.45, 0.88, 0.15], [0.9, 0.2, -0.3], { hand: 'relaxed' }), tilt: 0, lean: 0 }], [0.8, BASE]] };
  // the fingertips on the crown behind the ear, scratching, the elbow up and out
  D.scratch = { name: 'scratch the head', hand: 'right',
    in: [[0.2, { A: fk([0.3, 0.9, 0.35], [0.3, -0.8, 0.1], { hand: 'relaxed' }) }],
      [0.55, { A: touch('crown', { at: 1, pole: [0.4, -0.35, 1], hand: 'hold' }), tilt: 0.1, face: 'rest', ease: 'smooth' }]],
    loop: { period: 0.2, reps: 5, fn: (H, ph) => ({ A: Object.assign({}, H.A, { nudge: [0.12 * Math.sin(TAU * ph), 0.05 * Math.sin(TAU * ph), 0] }) }) },
    out: [[0.22, { A: fk([0.35, 0.1, 1], [0.35, -0.2, 0.9], { hand: 'relaxed' }), tilt: 0.03 }], [0.7, BASE]] };
  // the palm smacks over the eyes as the head drops into it
  D.facepalm = { name: 'facepalm', hand: 'right',
    in: [[0.2, { A: fk([0.3, 0.9, 0.25], [0.5, -0.6, 0], { hand: 'open' }), tilt: -0.06 }],
      [0.42, { A: touch('face', { at: 0.5, pole: [0.35, 1, 0.12], hand: 'open' }), tilt: 0.36, lean: 0.1, face: 'closed', ease: 'in' }]],
    hold: 1.2,
    out: [[0.3, { A: fk([0.5, 0.8, 0.35], [0.75, -0.3, 0.2], { hand: 'relaxed' }), tilt: 0.12, lean: 0.04 }], [0.8, BASE]] };
  // ----- big feelings -----
  // arms thrown up in a V, fists, pumping; or style 'fists', the fists pumped down at the shoulders
  D.cheer = { name: 'cheer', hand: 'right',
    in: [[0.2, { A: fk([-0.3, 1, 0.15], [0.1, 1, 0], { hand: 'fist' }), B: fk([-0.3, 1, 0.15], [0.1, 1, 0], { hand: 'fist' }), lean: 0.04 }],
      [0.45, { A: fk([0.12, -1, 0.5], [0.08, -1, 0.42], { hand: 'fist' }), B: fk([0.12, -1, 0.5], [0.08, -1, 0.42], { hand: 'fist' }), tilt: -0.16, lean: -0.06, face: 'shout', ease: 'over' }]],
    loop: { period: 0.46, reps: 3, fn: (H, ph) => { const b = 0.75 * pulse(ph), f = s => rotAbout(s.fk[1], unit(cross(s.fk[1], [1, 0.4, -0.3])), b); return { A: fk(H.A.fk[0], f(H.A), { hand: 'fist' }), B: fk(H.B.fk[0], f(H.B), { hand: 'fist' }) }; } },
    out: [[0.65, BASE]] };
  D.cheerFists = { name: 'cheer with fists', hand: 'right',
    in: [[0.18, { A: fk([0.1, 1, 0.3], [0.3, -0.9, 0.1], { hand: 'fist' }), B: fk([0.1, 1, 0.3], [0.3, -0.9, 0.1], { hand: 'fist' }), tilt: -0.06, lean: -0.03 }],
      [0.4, { A: fk([0.35, 0.3, 0.9], [0.2, -1, 0.05], { hand: 'fist' }), B: fk([0.35, 0.3, 0.9], [0.2, -1, 0.05], { hand: 'fist' }), tilt: 0.05, lean: 0.06, face: 'shout', ease: 'over' }]],
    loop: { period: 0.42, reps: 3, fn: (H, ph) => { const b = 0.55 * pulse(ph), dn = s => rotAbout(s, unit([1, 0, 0.1]), b); return { A: fk(dn(H.A.fk[0]), H.A.fk[1], { hand: 'fist' }), B: fk(dn(H.B.fk[0]), H.B.fk[1], { hand: 'fist' }), lean: 0.06 + 0.04 * pulse(ph) }; } },
    out: [[0.6, BASE]] };
  // both palms over the eyes, the head down into them, the shoulders heaving with sobs
  D.cry = { name: 'cover the face to cry', hand: 'right',
    in: [[0.3, { A: fk([0.3, 0.9, 0.2], [0.5, -0.5, -0.1], { hand: 'relaxed' }), B: fk([0.3, 0.9, 0.2], [0.5, -0.5, -0.1], { hand: 'relaxed' }), tilt: 0.1, face: 'sad' }],
      [0.8, { A: touch('eye', { at: 0.55, pole: [0.35, 1, 0.35], hand: 'open' }), B: touch('eye', { at: 0.55, pole: [0.35, 1, 0.35], hand: 'open' }), tilt: 0.3, lean: 0.14, face: 'sad', ease: 'smooth' }]],
    loop: { period: 0.75, reps: 3, fn: (H, ph) => { const s = Math.pow(pulse(ph), 2); return { lean: 0.14 + 0.05 * s, tilt: 0.3 + 0.05 * s }; } },
    out: [[0.35, { A: fk([0.45, 0.85, 0.3], [0.65, -0.55, 0.1], { hand: 'relaxed' }), B: fk([0.45, 0.85, 0.3], [0.65, -0.55, 0.1], { hand: 'relaxed' }), tilt: 0.2, lean: 0.05 }], [0.9, BASE]] };
  // the side of the hand drawn across the brow from the far side to the near, then flicked away; a relieved breath
  D.wipe = { name: 'wipe the brow', hand: 'right',
    in: [[0.25, { A: fk([0.4, 0.6, 0.6], [0.3, -0.9, -0.3], { hand: 'open' }) }],
      [0.5, { A: touch('brow', { dir: [0.75, -0.6, -0.5], at: 0.55, pole: [0.5, 0.3, 1], hand: 'open' }), tilt: 0.1, face: 'closed', ease: 'smooth' }],
      [0.95, { A: touch('brow', { dir: [0.7, -0.6, 0.55], at: 0.55, pole: [0.5, 0.3, 1], hand: 'open' }), tilt: 0.06, ease: 'smooth' }]],
    hold: 0.05,
    out: [[0.22, { A: fk([0.2, 0.25, 1], [0.2, 0.5, 0.9], { hand: 'open' }), tilt: -0.06, lean: -0.03, face: 'glad', ease: 'out' }], [0.75, BASE]] };
  // the left wrist raised before the chest, the head bowed to look, the right forefinger tapping the face twice
  D.watch = { name: 'check a wristwatch', hand: 'left',
    in: [[0.25, { A: fk([0.2, 1, 0.25], [0.6, 0.6, -0.2], { hand: 'relaxed' }) }],
      [0.6, { A: fk([0.7, 0.68, 0.25], [0.85, -0.4, -0.35], { hand: 'relaxed' }), look: 'watch', face: 'rest', ease: 'smooth' }],
      [0.8, { B: fk([0.45, 0.88, 0.2], [0.85, -0.5, -0.35], { hand: 'point' }), ease: 'smooth' }],
      [1.05, { B: touch('wrist', { at: 1, gap: 5, pole: [0.3, 0.8, 1], hand: 'point' }), ease: 'smooth' }]],
    loop: { period: 0.34, reps: 2, fn: (H, ph) => ({ B: Object.assign({}, H.B, { gap: 5 * (1 - pulse(ph)) }) }) },
    out: [[0.2, { B: touch('wrist', { at: 1, gap: 14, pole: [0.3, 0.8, 1], hand: 'point' }) }], [0.45, { B: fk([0.25, 0.9, 0.45], [0.5, 0.5, 0.6], { hand: 'relaxed' }) }], [0.85, BASE]] };
  // elbows bent with the fists by the shoulders, then straight up overhead with the back arched and the mouth wide in
  // a yawn, held, and swept out to the sides and down
  D.stretch = { name: 'stretch and yawn', hand: 'right',
    in: [[0.35, { A: fk([0.3, 0.9, 0.35], [0.15, -1, -0.05], { hand: 'fist' }), B: fk([0.3, 0.9, 0.35], [0.15, -1, -0.05], { hand: 'fist' }), lean: 0.04, tilt: 0.06, face: 'closed' }],
      [0.95, { A: fk([0.05, -1, 0.24], [0.03, -1, 0.2], { hand: 'open' }), B: fk([0.05, -1, 0.24], [0.03, -1, 0.2], { hand: 'open' }), lean: -0.12, tilt: -0.25, face: 'shout', ease: 'smooth' }]],
    hold: 1.1,
    out: [[0.5, { A: fk([0.15, -0.1, 1], [0.1, 0.1, 1], { hand: 'open' }), B: fk([0.15, -0.1, 1], [0.1, 0.1, 1], { hand: 'open' }), lean: -0.03, tilt: 0, face: 'closed' }], [1.1, BASE]] };
  // straightening first, then folding from the hips with the hips pushed back over the heels and the arms hanging
  D.bow = { name: 'bow', hand: 'right',
    in: [[0.2, { lean: -0.03, tilt: -0.04, w: 1 }],
      [0.85, { A: fk([0.02, 1, 0.14], [0.08, 1, 0.04], { hand: 'relaxed', world: true }), B: fk([0.02, 1, 0.14], [0.08, 1, 0.04], { hand: 'relaxed', world: true }), lean: 'deep', tilt: 0.3, push: 7, face: 'closed', ease: 'smooth' }]],
    hold: 0.5,
    out: [[0.8, { A: fk([0.02, 1, 0.14], [0.08, 1, 0.04], { hand: 'relaxed', world: true }), B: fk([0.02, 1, 0.14], [0.08, 1, 0.04], { hand: 'relaxed', world: true }), lean: 0.08, tilt: 0.05, push: 1, face: 'glad', ease: 'smooth' }], [1.2, BASE]] };

  const GESTURES = Object.keys(D);

  // ---------- resolving keys ----------
  // own-side directions in the torso's frame into the figure's
  const own = (F, i, v, world) => { const q = [v[0], v[1], v[2] * (i ? 1 : -1)]; return world ? q : F.R(q); };
  // an arm spec as the hand point it puts the hand at, the pole its elbow bows toward, the point along the hand and
  // the contact it holds
  function resolve(F, i, sp, base, at0, ctx) {
    if (sp === 'base') { const A = base[i], at = at0 ?? 0.5; return { T: handPoint(A, at), pole: sub(A.el, A.sh), at, base: true }; }
    const at = sp.at ?? 0.5, S = F.S[i], B = F.B;
    if (sp.fk) {
      const E = add(S, mul(unit(own(F, i, sp.fk[0], sp.world)), B.up));
      return { T: add(E, mul(unit(own(F, i, sp.fk[1], sp.world)), B.fore + handOff(at))), pole: sub(E, S), at };
    }
    const pole = own(F, i, sp.pole || [0.2, 1, 0.3]);
    if (sp.touch) {
      const c = touchAt(F, i, sp, ctx.arms), off = (sp.gap || 0) > 0.05;
      // a palm laid on the head or the body lies flat along it, so no part of it sinks in; fingertips (at near 1) and
      // a fist under the chin come in end on
      const flat = (c.on === 'head' || c.on === 'torso') && at < 0.9;
      const shape = c.on === 'head' ? F.head : F.core;
      let C = c, q = sp, P0 = flat ? flatPole(F, i, c.T, shape, at, pole) : pole;
      // under a brim the whole hand has to fit: the spot slides down the head until the fingers clear it
      for (let k = 0; k < 16 && F.head.brim && C.on === 'head'; k++) {
        const A = armTo(F, i, C.T, at, P0), d = unit(sub(A.wr, A.el));
        let worst = 1e9;
        for (let m = 0; m <= 4; m++) { const u = m / 4; worst = Math.min(worst, F.head.brim(add(A.wr, mul(d, handOff(u)))) - handR(u)); }
        if (worst > -0.05) break;
        q = Object.assign({}, q, { nudge: add(q.nudge || [0, 0, 0], [0, 0.08, 0]) });
        C = touchAt(F, i, q, ctx.arms); P0 = flat ? flatPole(F, i, C.T, shape, at, pole) : pole;
      }
      return { T: C.T, pole: P0, at, contact: off ? null : Object.assign(C, { arm: i, spec: q }) };
    }
    if (sp.clap) {
      const T = add(F.neck, F.R([sp.clap[0] * F.ts, sp.clap[1] * F.ts, (i ? 1 : -1) * (handR(at) + (sp.gap || 0) / 2)]));
      return { T, pole, at, contact: (sp.gap || 0) < 0.05 ? { arm: i, on: 'hand', spot: 'hand', T, at, spec: sp } : null };
    }
    if (sp.aim) {
      const tgt = ctx.at, d = unit(sub(tgt, S));
      return { T: add(S, mul(d, (B.up + B.fore + handOff(at)) * (sp.ext ?? 0.97))), pole, at };
    }
    throw new Error('Gesture: an arm needs fk, touch, clap or aim');
  }
  // The elbow for a hand laid on a surface at T: the elbow can be anywhere on a circle round the line from the
  // shoulder to T, and each place points the forearm and hand a different way. The place taken sinks the hand least
  // into the shape it touches, keeps the elbow on its own side of the body and inside its limits, and stays near the
  // pole.
  function flatPole(F, i, T, shape, at, pole) {
    const B = F.B, S = F.S[i], sg = i ? 1 : -1, a = B.up, b = B.fore + handOff(at), d = sub(T, S), L = clamp(len(d), Math.abs(a - b) + 0.5, (a + b) * 0.999), u = unit(d);
    const cosA = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1), C = add(S, mul(u, a * cosA)), rho = a * Math.sqrt(1 - cosA * cosA);
    let e1 = sub(pole, mul(u, dot(pole, u)));
    if (len(e1) < 1e-4) e1 = cross(u, [0, 0, 1]);
    e1 = unit(e1); const e2 = cross(u, e1), rf = armR(F.bare).fore;
    const E = f => add(C, add(mul(e1, rho * Math.cos(f)), mul(e2, rho * Math.sin(f))));
    const cost = f => {
      const El = E(f), dir = unit(sub(T, El)), W = add(El, mul(dir, B.fore));
      let sink = 0;
      for (let m = 0; m <= 4; m++) { const v = m / 4; sink = Math.max(sink, handR(v) - shape.sd(add(W, mul(dir, handOff(v))))); }
      for (let m = 1; m <= 3; m++) { const v = 0.55 + 0.15 * m; sink = Math.max(sink, lerp(rf[0], rf[1], v) - shape.sd(mix(El, W, v))); }
      // and never past the elbow's natural limits
      const over = elbowOf({ sh: S, el: El, wr: W }, i, F.lean).over;
      return 4 * sink + 0.6 * Math.max(0, 3 - sg * El[2]) + 0.3 * (over + (over > 0 ? 2 : 0)) + 1.5 * Math.abs(f);
    };
    // only within reach of where the pole puts it: a palm on the face keeps its elbow down and forward
    const W = 0.9;
    let best = 0, bc = cost(0);
    for (let k = -18; k <= 18; k++) { const f = W * k / 18, c = cost(f); if (c < bc) { bc = c; best = f; } }
    for (const step of [W / 36, W / 144]) for (const f of [best - step, best + step]) { if (Math.abs(f) > W) continue; const c = cost(f); if (c < bc) { bc = c; best = f; } }
    return sub(E(best), S);
  }
  // the hand point from p to q round the shoulder S, so a hand swings round the body rather than through it
  function arc(S, p, q, e) {
    const a = sub(p, S), b = sub(q, S), la = len(a), lb = len(b);
    if (la < 1e-6 || lb < 1e-6) return mix(p, q, e);
    const ua = mul(a, 1 / la), ub = mul(b, 1 / lb), ang = Math.acos(clamp(dot(ua, ub), -1, 1));
    if (ang < 1e-4) return mix(p, q, e);
    let k = cross(ua, ub);
    if (len(k) < 1e-5) k = cross(ua, [1, 0, 0]);
    return add(S, mul(rotAbout(ua, unit(k), ang * e), lerp(la, lb, e)));
  }
  // a hand point kept out of the head and the torso by r
  function keepOut(F, T, r, other) {
    for (const s of [F.head, F.core]) { const d = s.sd(T); if (d < r) T = add(T, mul(s.normal(T), r - d)); }
    if (F.head.brim) { const d = F.head.brim(T); if (d < r) T = add(T, mul(F.head.dirFig([0, 1, 0]), r - d)); }
    if (other) {
      const rr = armR(F.bare).fore, tip = handPoint(other, 1), s = toSeg(T, other.el, tip), q = add(other.el, mul(sub(tip, other.el), s.u)), d = s.d - lerp(rr[0], HAND.r1, s.u);
      if (d < r && s.d > 1e-6) T = add(T, mul(sub(T, q), (r - d) / s.d));
    }
    return T;
  }
  const sameSurface = (a, b) => a && b && a.touch && b.touch && (SPOTS[a.touch] || {}).on === (SPOTS[b.touch] || {}).on && (SPOTS[a.touch] || {}).on !== 'arm';
  // a touch spec between two on the same surface: its direction turns from one to the other, so the hand slides over
  // the surface in contact all the way
  function mixTouch(a, b, e) {
    const da = a.dir || SPOTS[a.touch].dir, db = b.dir || SPOTS[b.touch].dir, na = a.nudge || [0, 0, 0], nb = b.nudge || [0, 0, 0];
    return Object.assign({}, e < 0.5 ? a : b, {
      dir: unit(mix(unit(da), unit(db), e)), nudge: mix(na, nb, e), at: lerp(a.at ?? 0.5, b.at ?? 0.5, e), gap: lerp(a.gap || 0, b.gap || 0, e),
      pole: mix(a.pole || [0.2, 1, 0.3], b.pole || [0.2, 1, 0.3], e), from: lerp(a.from ?? SPOTS[a.touch].from ?? 0.7, b.from ?? SPOTS[b.touch].from ?? 0.7, e),
    });
  }
  // the arm between two keys' specs, e from 0 (a) to 1 (b)
  function between(F, i, a, b, e, base, ctx) {
    if (a === 'base' && b === 'base') return { A: base[i], keep: true, hand: base.hands[i] };
    const atOf = s => (s === 'base' ? null : s.at ?? 0.5);
    let T, pole, at, contact = null;
    if (sameSurface(a, b)) {
      const r = resolve(F, i, mixTouch(a, b, e), base, null, ctx);
      ({ T, pole, at, contact } = r);
    } else {
      const ra = resolve(F, i, a, base, atOf(b), ctx), rb = resolve(F, i, b, base, atOf(a), ctx);
      at = lerp(ra.at, rb.at, clamp(e, 0, 1));
      T = arc(F.S[i], ra.T, rb.T, e);
      pole = mix(unit(ra.pole), unit(rb.pole), e);
      // clear by the hand's thickness and a little more mid-move, nothing at either end so nothing jumps
      const m = Math.min(1, 6 * e, 6 * (1 - e));
      if (m > 0) T = keepOut(F, T, (handR(at) + 0.6) * m, ctx.arms[1 - i]);
      contact = e >= 0.999 ? rb.contact : e <= 0.001 ? ra.contact : null;
    }
    const A = armTo(F, i, T, at, pole);
    const hand = (e < 0.5 ? (a === 'base' ? base.hands[i] : a.hand) : (b === 'base' ? base.hands[i] : b.hand)) || 'relaxed';
    return { A, hand, contact: contact && Object.assign({}, contact, { at }) };
  }

  // ---------- planning ----------
  const sideOf = (h, def) => { const v = h ?? def; return v === 'left' || v === 0 || v === 'far' ? 0 : 1; };
  function plan(id, o = {}) {
    const def = D[id === 'cheer' && o.style === 'fists' ? 'cheerFists' : id];
    if (!def) throw new Error(`Gesture: no gesture "${id}"`);
    const sp = o.speed || 1, start = o.start || 0, look = o.look || { body: o.body || 'man' };
    const main = sideOf(o.hand, def.hand);
    // the keys, each holding what it doesn't name from the key before
    const fill = (prev, k) => Object.assign({}, prev, k, { ease: k.ease || 'smooth' });
    const ins = [{ t: 0, k: BASE }];
    for (const [t, k] of def.in) ins.push({ t, k: fill(ins[ins.length - 1].k, k), ph: ins.length === 1 && def.in.length > 1 ? 'anticipation' : 'gesture' });
    const tIn = ins[ins.length - 1].t, H = ins[ins.length - 1].k, L = def.loop;
    const reps = L ? Math.max(1, Math.round(o.reps ?? (o.hold != null ? o.hold * sp / L.period : L.reps))) : 0;
    const hold = L ? reps * L.period : (o.hold != null ? o.hold * sp : def.hold || 0);
    const outs = [{ t: 0, k: H }];
    for (const [t, k] of def.out) outs.push({ t, k: fill(outs[outs.length - 1].k, k) });
    const total = tIn + hold + outs[outs.length - 1].t, length = total / sp;
    const times = { start, anticipation: ins.length > 2 ? start + ins[1].t / sp : start, gesture: start + tIn / sp, settle: start + (tIn + hold) / sp, end: start + length };

    // the key at a time in the gesture's own clock: two keys and how far between them
    function keysAt(tt) {
      if (tt < tIn) {
        let j = 1; while (j < ins.length - 1 && ins[j].t <= tt) j++;
        const A = ins[j - 1], B = ins[j], u = (tt - A.t) / (B.t - A.t);
        return { a: A.k, b: B.k, e: (EASE[B.k.ease] || smooth)(u), phase: j === 1 && ins.length > 2 ? 'anticipation' : 'gesture' };
      }
      if (tt < tIn + hold) {
        if (!L) return { a: H, b: H, e: 1, phase: 'gesture' };
        const x = (tt - tIn) / L.period, k = Math.min(reps - 1, Math.floor(x)), K = Object.assign({}, H, L.fn(H, x - k, k, reps, o));
        return { a: K, b: K, e: 1, phase: 'gesture' };
      }
      const to = tt - tIn - hold;
      let j = 1; while (j < outs.length - 1 && outs[j].t <= to) j++;
      const A = outs[j - 1], B = outs[j], u = clamp((to - A.t) / (B.t - A.t), 0, 1);
      return { a: A.k, b: B.k, e: (EASE[B.k.ease] || smooth)(u), phase: 'settle' };
    }

    function at(t, base) {
      base = base || { lean: 0.02, tilt: 0, legs: [[-0.04, 0.02], [0.05, 0.02]], arms: [[-0.08, 0.2], [0.08, 0.25]], face: 'rest' };
      const tt = (t - start) * sp;
      const baseHands = base.hands || ['relaxed', 'relaxed'];
      if (!(tt > 0 && tt < total)) return Object.assign({}, base, { hands: baseHands, turn: base.turn || 0, phase: 'none', w: 0, gesture: id, contacts: [] });
      const { a, b, e, phase } = keysAt(tt);
      const deep = 0.4 + 0.42 * (o.deep ?? 0.8);
      const lv = k => (k.lean === 'deep' ? (base.seated ? deep * 0.55 : deep) : k.lean || 0);
      const p = Object.assign({}, base);
      p.lean = (base.lean || 0) + lerp(lv(a), lv(b), e);
      p.tilt = (base.tilt || 0) + lerp(a.tilt || 0, b.tilt || 0, e);
      p.turn = (base.turn || 0) + lerp(a.turn || 0, b.turn || 0, e);
      // the hips pushed back over the heels with the feet kept where they are: the legs lean forward under the hips
      const push = base.seated ? 0 : lerp(a.push || 0, b.push || 0, e) * (BODY[look.body] || BODY.man).torso / 54;
      if (push && base.legs) {
        const Bd = BODY[look.body] || BODY.man, da = Math.asin(clamp(push / (Bd.thigh + Bd.shin), -0.5, 0.5));
        p.dx = (base.dx || 0) - push;
        p.legs = base.legs.map(([th, kn]) => [th + da, kn]);
        p.feet = [0, 1].map(i => ((base.feet || [0, 0])[i] || 0) + da * 0.45);
      }
      const F = frame(look, p), base3 = [0, 1].map(i => poseArm(F, base, i));
      base3.hands = baseHands;
      // A is the main hand, B the other
      const slot = i => (i === main ? 'A' : 'B'), order = [main, 1 - main];
      // an arm that touches the other arm waits until that one is solved
      const onArm = s => s && s.touch && (SPOTS[s.touch] || {}).on === 'arm', dep = i => onArm(a[slot(i)]) || onArm(b[slot(i)]);
      if (dep(main)) order.reverse();
      const ctx = { arms: base3.slice(), at: o.at || add(F.S[main], [140, -20, 0]) };
      const arms = (base.arms || [[0, 0], [0, 0]]).slice(), hands = baseHands.slice(), contacts = [];
      for (const i of order) {
        const r = between(F, i, a[slot(i)], b[slot(i)], e, base3, ctx);
        hands[i] = r.hand;
        if (r.keep) continue;
        ctx.arms[i] = r.A;
        arms[i] = armOut(r.A);
        if (r.contact) contacts.push(r.contact);
      }
      // a clap is a contact between the hands
      p.arms = arms;
      // the head turned down or up to look at something
      const lw = lerp(a.look ? 1 : 0, b.look ? 1 : 0, e), lk = b.look || a.look;
      let watch = null;
      const wi = main;
      if (id === 'watch' && ctx.arms[wi]) {
        const A = ctx.arms[wi], d = unit(sub(A.wr, A.el)), upv = unit(sub([0, -1, 0], mul(d, dot([0, -1, 0], d))));
        watch = { p: add(add(A.wr, mul(d, -1.5)), mul(upv, armR(F.bare).fore[1])), n: upv };
      }
      if (lw > 0 && lk) {
        const Q = lk === 'at' ? ctx.at : lk === 'watch' && watch ? watch.p : handPoint(ctx.arms[lk === 'A' ? main : 1 - main], 0.5);
        const ang = Math.atan2(Q[1] - F.hc[1], Math.max(6, Q[0] - F.hc[0]));
        p.tilt = lerp(p.tilt, clamp((ang - p.lean) / 0.8, -0.45, 0.7), lw);
      }
      p.face = o.face && e > 0 ? o.face : (e < 0.5 ? a.face : b.face) || base.face;
      p.hands = hands;
      p.phase = phase;
      p.w = lerp(a.w ?? 1, b.w ?? 1, e);
      p.gesture = id;
      p.contacts = contacts;
      if (watch) p.watch = watch;
      return p;
    }
    return { id, at, length, start, end: start + length, times, reps, main };
  }
  const pose = (id, t, base, o = {}) => plan(id, Object.assign({}, o, { start: 0 })).at(t, base);

  // ---------- checking ----------
  function joints(look, p) {
    const F = frame(look || {}, p), arms = [0, 1].map(i => poseArm(F, p, i));
    return { F, arms, hands: arms.map(A => ({ wr: A.wr, dir: unit(sub(A.wr, A.el)), mid: handPoint(A, 0.5), tip: handPoint(A, 1) })), head: { c: F.hc, nod: F.nod, scale: F.hs }, shoulders: F.S };
  }
  // the elbow's bend, and its twist: where the forearm folds, measured from where it would fold if the upper arm had
  // swung straight there from hanging with the palm forward; + out to the arm's own side, - in across the body
  function elbowOf(A, i, lean) {
    const u = unit(rotZ(sub(A.el, A.sh), -lean)), f = unit(rotZ(sub(A.wr, A.el), -lean)), sg = i ? 1 : -1;
    const bend = Math.acos(clamp(dot(u, f), -1, 1)) * DEG;
    const c = u[1], k = cross([0, 1, 0], u), s = len(k), ang = Math.atan2(s, c), kk = s > 1e-6 ? mul(k, 1 / s) : [1, 0, 0];
    const fwd = rotAbout([1, 0, 0], kk, ang), lat = rotAbout([0, 0, sg], kk, ang), fp = sub(f, mul(u, dot(f, u)));
    const twist = Math.atan2(dot(fp, lat), dot(fp, fwd)) * DEG;
    // a nearly straight arm, or one held straight up, has no telling twist
    const free = bend < 25 || c < -0.9;
    const over = Math.max(0, bend - 150) + (free ? 0 : Math.max(0, twist - 100, -125 - twist));
    return { bend: +bend.toFixed(1), twist: free ? null : +twist.toFixed(1), over: +over.toFixed(1) };
  }
  function check(p, look = {}) {
    const J = joints(look, p), F = J.F, arms = J.arms, rr = armR(F.bare);
    const out = { contacts: [], sunk: 0, sunkAt: '', rest: 0, elbows: [], miss: 0, over: 0 };
    // each touch: where the hand point is against where it should be, and how far it sits off the surface
    for (const c of p.contacts || []) {
      const A = arms[c.arm], at = c.at ?? 0.5, Hp = handPoint(A, at);
      let miss, depth;
      if (c.on === 'hand') {
        const Q = handPoint(arms[1 - c.arm], at);
        depth = len(sub(Hp, Q)) - 2 * handR(at); miss = Math.abs(depth);
      } else {
        const R = touchAt(F, c.arm, c.spec, arms);
        miss = len(sub(Hp, R.T));
        if (R.on === 'head') depth = F.head.sd(Hp) - handR(at);
        else if (R.on === 'torso') depth = F.torso.sd(Hp) - handR(at);
        else depth = dot(sub(Hp, R.P), R.n) - handR(at);
      }
      out.contacts.push({ arm: c.arm, spot: c.spot, miss: +miss.toFixed(2), depth: +depth.toFixed(2) });
      out.miss = Math.max(out.miss, miss);
    }
    // anything sunk: the hands and forearms into the head, the neck and the torso, and the upper arms into the head;
    // and each hand and forearm into the other arm, unless the two are touching on purpose
    const nc = F.neckCap;
    const sinkInto = (name, q, r, i) => {
      const parts = [['head', F.head.sd(q)], ['neck', toSeg(q, nc[0], nc[1]).d - lerp(nc[2], nc[3], toSeg(q, nc[0], nc[1]).u)]];
      if (F.head.brim) parts.push(['brim', F.head.brim(q)]);
      if (name !== 'upper') parts.push(['torso', F.core.sd(q)]);
      if (name !== 'upper') {
        const O = arms[1 - i];
        const segs = [['other forearm', O.el, O.wr, rr.fore], ['other hand', add(O.wr, mul(unit(sub(O.wr, O.el)), HAND.from)), handPoint(O, 1), [HAND.r0, HAND.r1]]];
        for (const [nm, a, b, w] of segs) { const s = toSeg(q, a, b); parts.push([nm, s.d - lerp(w[0], w[1], s.u)]); }
      }
      // an arm left as the pose underneath has it is reported apart (rest): Body3D's coat is the hull from the chest down
      // to the seat, fuller at the waist than the line of an arm hanging at the side, so a hanging sleeve overlaps it
      const own = p.arms && p.arms[i] && p.arms[i].z != null;
      for (const [nm, d] of parts) { const k = r - d; if (!own) out.rest = Math.max(out.rest, k); else if (k > out.sunk) { out.sunk = k; out.sunkAt = `${i ? 'right' : 'left'} ${name} in ${nm}`; } }
    };
    arms.forEach((A, i) => {
      const d = unit(sub(A.wr, A.el));
      for (let k = 0; k <= 4; k++) { const u = k / 4; sinkInto('hand', add(A.wr, mul(d, HAND.from + HAND.len * u)), handR(u), i); }
      for (let k = 1; k <= 4; k++) { const u = k / 4; sinkInto('forearm', mix(A.el, A.wr, u), lerp(rr.fore[0], rr.fore[1], u), i); }
      for (let k = 2; k <= 4; k++) { const u = k / 4; sinkInto('upper', mix(A.sh, A.el, u), lerp(rr.up[0], rr.up[1], u), i); }
      const E = elbowOf(A, i, F.lean);
      out.elbows.push(Object.assign({ arm: i }, E));
      out.over = Math.max(out.over, E.over);
    });
    out.sunk = +out.sunk.toFixed(2); out.rest = +Math.max(0, out.rest).toFixed(2); out.miss = +out.miss.toFixed(2);
    return out;
  }

  // ---------- drawing a turned head ----------
  // Body3D turns only the whole figure, so a head turned on its neck is drawn in two passes: the figure at its yaw
  // with the head cut away, then the figure at the yaw plus the turn, clipped to the head and moved so the base of
  // the skull sits where it was. The clip is the head's outline at both turns (face, hair and hat), a little larger,
  // cut off level with the jaw so the shoulders and collar come from the first pass. Long hair below the jaw stays
  // with the shoulders.
  const hullOf = pts => {
    const Q = pts.slice().sort((m, n) => m[0] - n[0] || m[1] - n[1]), cr = (o, m, n) => (m[0] - o[0]) * (n[1] - o[1]) - (m[1] - o[1]) * (n[0] - o[0]);
    const lo = [], hi = [];
    for (const q of Q) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (let i = Q.length - 1; i >= 0; i--) { const q = Q[i]; while (hi.length > 1 && cr(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
    return lo.slice(0, -1).concat(hi.slice(0, -1));
  };
  // the part of a polygon on one side of a line through c with normal m
  const halve = (poly, c, m) => {
    const side = q => (q[0] - c[0]) * m[0] + (q[1] - c[1]) * m[1], kept = [];
    poly.forEach((q, i) => {
      const r = poly[(i + 1) % poly.length], sq = side(q), sr = side(r);
      if (sq >= 0) kept.push(q);
      if ((sq >= 0) !== (sr >= 0)) { const u = sq / (sq - sr); kept.push([lerp(q[0], r[0], u), lerp(q[1], r[1], u)]); }
    });
    return kept;
  };
  function draw(B3, g, look, p, x, y, s, yaw = 0, o = {}) {
    const turn = p.turn || 0;
    if (Math.abs(turn) < 0.003 || o.pass) return B3.draw(g, look, p, x, y, s, yaw, o);
    const F = frame(look || {}, p), el = B3.elev ?? 0.1;
    const P = (q, yw) => { const X = q[0] * Math.cos(yw) - q[2] * Math.sin(yw), Z = q[0] * Math.sin(yw) + q[2] * Math.cos(yw); return [x + X * s, y + (q[1] * Math.cos(el) + Z * Math.sin(el)) * s]; };
    const piv = F.head.toFig([-1, 9, 0]), a = P(piv, yaw), b = P(piv, yaw + turn), dx = a[0] - b[0], dy = a[1] - b[1];
    const P2 = q => { const r = P(q, yaw + turn); return [r[0] + dx, r[1] + dy]; };
    const pts3 = F.head.pts.map(F.head.toFig), hullPts = hullOf(pts3.map(q => P(q, yaw)).concat(pts3.map(P2)));
    // the outline grown by 1.5 units and cut under the jaw across the neck
    const cx = hullPts.reduce((m, q) => m + q[0], 0) / hullPts.length, cy = hullPts.reduce((m, q) => m + q[1], 0) / hullPts.length;
    let poly = hullPts.map(q => { const l = Math.hypot(q[0] - cx, q[1] - cy) || 1; return [q[0] + (q[0] - cx) / l * 1.5 * s, q[1] + (q[1] - cy) / l * 1.5 * s]; });
    const up = (() => { const h = P(F.hc, yaw), n = P(F.neck, yaw), l = Math.hypot(h[0] - n[0], h[1] - n[1]) || 1; return [(h[0] - n[0]) / l, (h[1] - n[1]) / l]; })();
    poly = halve(poly, P(F.head.toFig([0, 13.9, 0]), yaw), up);
    const trace = q => { g.moveTo(q[0][0], q[0][1]); for (const r of q.slice(1)) g.lineTo(r[0], r[1]); g.closePath(); };
    g.save(); g.beginPath(); g.rect(-1e5, -1e5, 2e5, 2e5); trace(poly); g.clip('evenodd');
    const J = B3.draw(g, look, p, x, y, s, yaw, o);
    g.restore();
    g.save(); g.beginPath(); trace(poly); g.clip();
    B3.draw(g, look, p, x + dx, y + dy, s, yaw + turn, o);
    g.restore();
    return J;
  }

  const list = () => GESTURES.filter(k => k !== 'cheerFists').map((k, i) => ({ n: i + 1, id: k, name: D[k].name, loops: !!D[k].loop, hands: (D[k].in.some(([, q]) => q.B && q.B !== 'base') ? 2 : D[k].in.some(([, q]) => q.A) ? 1 : 0) }));
  return { plan, pose, check, draw, joints, list, frame, GESTURES: GESTURES.filter(k => k !== 'cheerFists'), DEFS: D, SPOTS, BODY, HAND, fk, touch, BASE };
});
