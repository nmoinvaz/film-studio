// Grasp poses a drawn hand that reaches for a thing, closes on it in a grip that fits it, holds it, carries it and
// sets it down, with the wrist, the forearm's turn and the elbow kept inside a real arm's limits. A hand posed by eye
// bends at the wrist like a hinge, folds the forearm across the chest and pinches with its fingers pointing back at
// the elbow. Here the hand is a skeleton in the round and every grip is fitted to the thing's width. The approach,
// the turn of the hand about its grip and the elbow's swing are chosen together as the least strained arm.
//
// Units are the figure's own, centimetres for a figure about 175 tall. The figure's frame has x forward (the way it
// faces), y down and z toward the viewer for a figure facing right, so its right side is +z. A hand's own frame is a
// right hand's, x from the wrist to the fingertips, y toward the thumb and z out of its back. Hand shapes are joint
// angles in degrees, { fingers: [[mcp, pip, dip, spread] x4], thumb: { oppose, flex: [3], abd } }.
//
//   const G = Grasp.solve({ shoulder: [x, y, 17], side: 'r', arm: [29, 26.5], object: { shape: 'box', at, size } });
//   pose.arms.r = G.arm;   // { el, wr, hand, roll, grip, gripKind }, an arm for a figure drawn in profile
//   drawThing(G.object);   // the thing where the hand holds it, { at, turn, rot }
//
//   Grasp.solve(o)   puts one hand on one thing. o takes shoulder ([x, y, z], z + on the right), side ('r' or 'l'),
//     arm ([upper, fore]), object, grip (a kind, to force one), hand, body and view ('profile' keeps the fingers in
//     the picture). It returns arm, el and wr for a profile figure, el3 and wr3 in the round, frame { X, T, N }, grip
//     (the contact in 3D), kind, shape (the fitted hand), close (0 open to 1 shut), width, approach, wrist { flex,
//     dev, pron, bend }, over (degrees past a limit), reach { ok, short, step, rise, lean }, object and cost.
//   Grasp.explain(o, n)   the best n ways to hold a thing, with the parts of what each costs.
//   Grasp.pick(o), Grasp.put(o), Grasp.plan(o)   keyed plans with at(t). A pick runs start, contact, lift and end.
//     The hand reaches, opens widest about three quarters of the way, closes on the thing, lifts it clear and carries
//     it to o.to, a place ('waist', 'chest', 'side' or 'look') or a pose. A put runs start, lower, set, release and
//     end. The thing goes down onto o.to, the fingers open, and the hand backs off along its approach and hangs. A
//     plan takes both sets of times. o.path is 'lift', 'line' or 'pivot' (the thing turns about o.pivot, as a fallen
//     domino is stood up on its edge), and o.hands 2 carries a wide thing in both hands. The grip is chosen for
//     comfort where it ends more than where it starts, so a grip that will turn the thing may start awkward.
//   Grasp.hold(o)   a steady hold of a carried thing at o.at, a place or a point, in one hand or in two with o.hands 2
//     (a wide thing held by its sides, a box against the belly).
//   Grasp.rest(o)   a free hand laid on the body, o.on being 'hang', 'hip', 'thigh', 'belly' or 'chest'.
//   Grasp.task(o)   two hands at one job. o.work { side, at, object } leads and o.hold { side, object } holds what the
//     work draws from. The holding hand stays back, lower and apart from the working hand and clear of the face.
//   Grasp.check(src, o)   the worst numbers over a plan, a list of frames or one frame. over is how far a wrist or
//     forearm passes its limit in degrees, cross how far an elbow crosses the body's middle, miss how far the drawn
//     grip misses the thing's grip point, reach how far a hand falls short, face how far a hand sits inside the face
//     in the picture, apart how far two working hands are closer than o.apart, and pop the largest jump of a wrist
//     between frames, which only describes.
//   Grasp.body(o), Grasp.joints(frame), Grasp.picture(frame), Grasp.THINGS, Grasp.SHAPES, Grasp.GRIPS   helpers.
//
// A thing is { shape, at: [x, y, z], size: [x, y, z], turn (radians about z, in the picture) or rot (columns of its
// own axes), axis (its long axis for a 'cyl' or 'stick'), rests ('on', 'up', 'hangs' or 'held'), surface (y of the
// top it rests on), hold ([x, y, z], where to hold it as fractions of its half sizes), weight (0..1), use }. Shapes
// are 'box', 'cyl', 'ball', 'stick', 'card', 'string' (a thing hanging at hang.len below the held point) and 'face'
// (a patch of a surface, its outward normal in normal). A 'stick' used to write or paint (use 'write') has its tip
// at its own +axis end. Grasp.THINGS has presets.
//
// Grips follow the hand surgeon's and the robot hand's taxonomies. A pinch takes anything under about 3 cm, a tripod
// a pencil or brush, a power grip a can or handle, a spread the top of a ball or box up to about 9 cm, a lateral
// pinch a card, a hook a heavy string or bail, a flat palm a surface, and two hands anything wider. The fingers close
// to the thing's width, the hand's shape mixed from an open shape toward a shut one until the gap between the thumb
// and the fingers, or round the palm, is the width.
//
// The wrist is held inside 70 degrees of flexion, 60 of extension, 20 radial and 35 ulnar, and is cheapest within
// half of that. The forearm turns at most 80 into pronation and 85 into supination, cheapest within 50. The elbow
// hangs out to its own side and down, never crosses the body's middle, and costs more as it rises. A hand reaches
// for a small thing on a surface from above and for an upright one from the side.
//
// o.hand describes the hand model. It takes size (1 for a man's hand), joints (the model's own shape-to-joints
// function, so fits are measured on the hand that is drawn), shapes (named shapes to use) and mirror. A model that
// draws both hands alike, as the Focus film's Hand2D does, takes mirror false, so the right hand's thumb is placed
// where that model draws it.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Grasp = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const { sin, cos, atan2, hypot, sqrt, abs, max, min, acos, PI } = Math;
  const D = PI / 180;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, u) => a + (b - a) * u;
  const seg = (t, a, b) => (b > a ? clamp((t - a) / (b - a), 0, 1) : t >= b ? 1 : 0);
  const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  const ease = (t, a, b) => smooth(seg(t, a, b));
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => hypot(a[0], a[1], a[2]);
  const unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const mix = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
  const flat3 = p => (p.length > 2 ? p.slice(0, 3) : [p[0], p[1], 0]);
  const r2 = v => Math.round(v * 100) / 100;
  const wrapA = a => a - 2 * PI * Math.floor((a + PI) / (2 * PI));
  // v turned about a unit axis by a
  const turn = (v, ax, a) => {
    const c = cos(a), s = sin(a), d = dot(ax, v), cr = cross(ax, v);
    return [v[0] * c + cr[0] * s + ax[0] * d * (1 - c), v[1] * c + cr[1] * s + ax[1] * d * (1 - c), v[2] * c + cr[2] * s + ax[2] * d * (1 - c)];
  };

  // ---------- rotations, as their three columns ----------
  const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const app = (M, q) => add(add(mul(M[0], q[0]), mul(M[1], q[1])), mul(M[2], q[2]));
  const mm = (A, B) => B.map(c => app(A, c));
  const tr = M => [[M[0][0], M[1][0], M[2][0]], [M[0][1], M[1][1], M[2][1]], [M[0][2], M[1][2], M[2][2]]];
  const rotAxis = (ax, a) => [turn([1, 0, 0], ax, a), turn([0, 1, 0], ax, a), turn([0, 0, 1], ax, a)];
  const rotZ = a => [[cos(a), sin(a), 0], [-sin(a), cos(a), 0], [0, 0, 1]];
  // the least turn that takes unit a onto unit b
  function between(a, b) {
    const c = clamp(dot(a, b), -1, 1), ax = cross(a, b), s = len(ax);
    if (s < 1e-6) {
      if (c > 0) return I3;
      const p = abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
      return rotAxis(unit(cross(a, p)), PI);
    }
    return rotAxis(mul(ax, 1 / s), atan2(s, c));
  }
  function quatOf(M) {
    const m = (i, j) => M[j][i], t = m(0, 0) + m(1, 1) + m(2, 2);
    let q;
    if (t > 0) { const s = sqrt(t + 1) * 2; q = [s / 4, (m(2, 1) - m(1, 2)) / s, (m(0, 2) - m(2, 0)) / s, (m(1, 0) - m(0, 1)) / s]; }
    else if (m(0, 0) > m(1, 1) && m(0, 0) > m(2, 2)) { const s = sqrt(1 + m(0, 0) - m(1, 1) - m(2, 2)) * 2; q = [(m(2, 1) - m(1, 2)) / s, s / 4, (m(0, 1) + m(1, 0)) / s, (m(0, 2) + m(2, 0)) / s]; }
    else if (m(1, 1) > m(2, 2)) { const s = sqrt(1 + m(1, 1) - m(0, 0) - m(2, 2)) * 2; q = [(m(0, 2) - m(2, 0)) / s, (m(0, 1) + m(1, 0)) / s, s / 4, (m(1, 2) + m(2, 1)) / s]; }
    else { const s = sqrt(1 + m(2, 2) - m(0, 0) - m(1, 1)) * 2; q = [(m(1, 0) - m(0, 1)) / s, (m(0, 2) + m(2, 0)) / s, (m(1, 2) + m(2, 1)) / s, s / 4]; }
    return q;
  }
  function matOf([w, x, y, z]) {
    return [[1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)], [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
      [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]];
  }
  function slerp(A, B, u) {
    if (u <= 0) return A; if (u >= 1) return B;
    const a = quatOf(A); let b = quatOf(B), d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    if (d < 0) { b = b.map(v => -v); d = -d; }
    let q;
    if (d > 0.9995) q = a.map((v, i) => lerp(v, b[i], u));
    else { const th = acos(d), s = sin(th); q = a.map((v, i) => (v * sin((1 - u) * th) + b[i] * sin(u * th)) / s); }
    const l = hypot(...q);
    return matOf(q.map(v => v / l));
  }
  // the angle of a rotation, for how far two hand frames differ
  const angleOf = M => acos(clamp((M[0][0] + M[1][1] + M[2][2] - 1) / 2, -1, 1));

  // ---------- the hand ----------
  // An adult man's hand, with where each finger's knuckle sits on the palm, its three bones and their thickness, and
  // the thumb's root and bones, in centimetres in the hand's own frame
  const SKEL = {
    fingers: [
      { base: [8.4, 2.35, 0.2], len: [4.4, 2.6, 2.15], r: 0.98, splay: 4 },
      { base: [8.75, 0.55, 0.3], len: [4.9, 3.0, 2.3], r: 1.0, splay: 0 },
      { base: [8.35, -1.25, 0.2], len: [4.55, 2.85, 2.2], r: 0.95, splay: -4 },
      { base: [7.45, -2.85, 0.0], len: [3.6, 2.15, 1.95], r: 0.84, splay: -9 },
    ],
    thumb: { base: [1.5, 2.6, -0.7], len: [4.3, 3.1, 2.6], r: 1.15 },
    palm: 9, front: 1.25, back: 1.05,
  };
  // shapes as joint angles, the eight a drawn hand often has and the open and shut ends of the grips below
  const SHAPES = {
    flat: { fingers: [[4, 4, 2, 2], [4, 4, 2, 0], [4, 5, 2, -2], [5, 6, 3, -3]], thumb: { oppose: 8, flex: [4, 5, 4], abd: 25 } },
    rest: { fingers: [[16, 26, 12, 3], [20, 32, 14, 0], [24, 38, 16, -3], [28, 42, 18, -5]], thumb: { oppose: 25, flex: [10, 14, 12], abd: 22 } },
    open: { fingers: [[0, 2, 0, 12], [0, 2, 0, 2], [0, 3, 0, -9], [2, 4, 2, -18]], thumb: { oppose: 5, flex: [0, 0, 0], abd: 45 } },
    fist: { fingers: [[78, 98, 40, 0], [82, 100, 42, 0], [84, 100, 42, 0], [86, 98, 40, 0]], thumb: { oppose: 62, flex: [12, 30, 22], abd: 12 } },
    grip: { fingers: [[62, 84, 34, 0], [66, 86, 36, 0], [68, 86, 36, 0], [70, 84, 34, 0]], thumb: { oppose: 58, flex: [10, 26, 18], abd: 14 } },
    pinch: { fingers: [[38, 46, 18, 4], [52, 78, 34, 0], [60, 86, 38, -2], [64, 86, 38, -4]], thumb: { oppose: 52, flex: [16, 22, 14], abd: 18 } },
    point: { fingers: [[2, 4, 2, 2], [80, 96, 40, 0], [84, 98, 40, 0], [86, 96, 38, 0]], thumb: { oppose: 50, flex: [12, 26, 20], abd: 12 } },
    pencil: { fingers: [[30, 40, 14, 3], [42, 56, 22, 0], [64, 88, 38, -2], [70, 88, 38, -4]], thumb: { oppose: 50, flex: [16, 20, 10], abd: 20 } },
    // the index's tip pressed onto the thumb's, for anything down to a grain
    tip: { fingers: [[48, 60, 24, 4], [56, 80, 34, 0], [62, 86, 38, -2], [66, 86, 38, -4]], thumb: { oppose: 52, flex: [20, 20, 10], abd: 16 } },
    // a pinch opened to its widest before it closes, the other fingers following loosely
    wide: { fingers: [[6, 8, 4, 6], [16, 22, 10, 0], [22, 30, 12, -4], [26, 34, 14, -7]], thumb: { oppose: 30, flex: [2, 2, 2], abd: 48 } },
    // the fingers round in a wide C, for a can or a jar
    wrap: { fingers: [[22, 34, 16, 2], [24, 36, 16, 0], [26, 36, 16, -2], [28, 36, 16, -4]], thumb: { oppose: 50, flex: [6, 10, 8], abd: 34 } },
    // the fingers hooked at their middle joints with the knuckles nearly straight, the thumb alongside
    hook: { fingers: [[14, 88, 52, 0], [16, 90, 54, 0], [18, 90, 54, 0], [20, 88, 52, 0]], thumb: { oppose: 18, flex: [6, 10, 8], abd: 20 } },
    // the fingers curled loosely and the thumb's pad pressed down onto the side of the index finger
    lateral: { fingers: [[50, 60, 30, 0], [70, 92, 40, 0], [76, 94, 40, 0], [80, 92, 40, 0]], thumb: { oppose: 48, flex: [0, 5, 35], abd: 40 } },
    latopen: { fingers: [[30, 48, 20, 2], [50, 70, 30, 0], [58, 76, 32, -2], [62, 76, 32, -4]], thumb: { oppose: 8, flex: [2, 2, 2], abd: 34 } },
    // a palm pressed on the side of a thing, the fingers together and a little curved, the thumb alongside
    press: { fingers: [[10, 14, 6, -3], [10, 14, 6, 0], [12, 16, 7, 3], [14, 18, 8, 7]], thumb: { oppose: 15, flex: [6, 8, 6], abd: 12 } },
    // fingers and thumb spread over the top of a ball or a box, curving down round it
    cup: { fingers: [[44, 50, 24, 7], [48, 54, 26, 1], [50, 54, 26, -6], [52, 54, 26, -12]], thumb: { oppose: 66, flex: [8, 24, 24], abd: 36 } },
  };
  const mixShape = (a, b, u) => ({
    fingers: a.fingers.map((f, i) => f.map((v, j) => lerp(v, b.fingers[i][j], u))),
    thumb: { oppose: lerp(a.thumb.oppose, b.thumb.oppose, u), abd: lerp(a.thumb.abd, b.thumb.abd, u), flex: a.thumb.flex.map((v, j) => lerp(v, b.thumb.flex[j], u)) },
  });
  // The posed joints in the hand's frame, as a joint-angle hand bends them. Each finger leaves its knuckle along x,
  // spread about the back's normal, and bends toward the palm at each joint. The thumb leaves the heel of the palm
  // angled toward the fingers, swings across the palm and bends.
  function skelJoints(p, k = 1) {
    const fingers = SKEL.fingers.map((F, i) => {
      const [mcp, pip, dip, spread] = p.fingers[i];
      let dir = turn([1, 0, 0], [0, 0, 1], (F.splay + spread) * D), up = [0, 0, 1];
      const side = unit(cross(up, dir));
      let pos = mul(F.base, k); const pts = [pos];
      [mcp, pip, dip].forEach((a, j) => { dir = turn(dir, side, a * D); up = turn(up, side, a * D); pos = add(pos, mul(dir, F.len[j] * k)); pts.push(pos); });
      return { pts, r: F.r * k };
    });
    const T = p.thumb;
    let dir = unit([0.62, 0.72, -0.3]);
    dir = turn(dir, [0, 0, 1], -T.abd * D + 25 * D);
    dir = turn(dir, [1, 0, 0], -T.oppose * D);
    let up = unit(cross(dir, [1, 0, 0])); if (up[2] < 0) up = mul(up, -1);
    up = turn(up, dir, -T.oppose * 0.8 * D);
    const side = unit(cross(up, dir));
    let pos = mul(SKEL.thumb.base, k); const pts = [pos];
    T.flex.forEach((a, j) => { const b = (j > 0 ? a : a * 0.5) * D; dir = turn(dir, side, b); up = turn(up, side, b); pos = add(pos, mul(dir, SKEL.thumb.len[j] * k)); pts.push(pos); });
    return { fingers, thumb: { pts, r: SKEL.thumb.r * k } };
  }

  // ---------- grips ----------
  // Each grip has its open and shut shapes and how its gap is measured (tips from thumb to index, span from thumb
  // to middle, side from the thumb onto the index's middle bone, wrap round the palm, hook and flat fixed). It has
  // the hand line a thing's axis lies along (the closing line, or a fixed line in the hand), the way the hand comes
  // in, how deep into the thing it reaches, the kind a drawn hand's grip point is named by, and the nearest
  // js/hands.js shape.
  const GRIPS = {
    pinch: { open: 'wide', shut: 'tip', gap: 'tips', depth: 1.4, model: 'pinch', name: 'pinch', margin: 0.5 },
    tripod: { open: 'pencil', shut: 'pencil', gap: 'tips', fixed: true, line: [-0.8, 0.3, 0.52], depth: 1e9, model: 'pencil', name: 'pinch', margin: 0.5 },
    lateral: { open: 'latopen', shut: 'lateral', gap: 'side', depth: 1.6, model: 'pinch', name: 'pinch', margin: 0.4 },
    spread: { open: 'open', shut: 'cup', gap: 'span', depth: 2.6, approach: [0.2, 0, -1], model: 'grip', name: 'hold', margin: 0.3 },
    power: { open: 'wrap', shut: 'fist', gap: 'wrap', line: [0.42, 0.91, 0], depth: 1e9, approach: [0.25, 0, -1], model: 'grip', name: 'hold', margin: 0.35 },
    hook: { open: 'rest', shut: 'hook', gap: 'hook', line: [0, 1, 0], depth: 1e9, approach: [0.3, 0, -1], model: 'grip', name: 'hold', margin: 0 },
    flat: { open: 'flat', shut: 'flat', gap: 'flat', depth: 0, approach: [0, 0, -1], model: 'flat', name: 'open', margin: 0 },
    side: { open: 'press', shut: 'press', gap: 'flat', depth: 0, approach: [0, 0, -1], model: 'flat', name: 'open', margin: 0, curl: 1 },
  };
  // the hand's size, joints and shapes, from o.hand
  function handOf(h = {}, k = 1) {
    const size = h.size ?? k, shapes = Object.assign({}, SHAPES, h.shapes || {});
    const joints = h.joints || (p => skelJoints(p, size));
    return { size, shapes, joints, mirror: h.mirror !== false, cache: new Map() };
  }
  // a grip's gap, the point a thing's middle sits at and the closing line, all in the hand's frame, for one shape
  function measure(H, kind, p, width = 0) {
    const G = GRIPS[kind], J = H.joints(p), k = H.size, th = J.thumb.pts[3];
    const tip = i => J.fingers[i].pts[3];
    if (G.gap === 'tips' || G.gap === 'span') {
      const f = tip(G.gap === 'tips' ? 0 : 1), d = len(sub(th, f));
      return { gap: d - 1.35 * k, at: mul(add(th, f), 0.5), line: unit(sub(th, f)) };
    }
    if (G.gap === 'side') {
      const P = J.fingers[0].pts, f = mix(P[1], P[2], 0.5), d = len(sub(th, f));
      return { gap: d - 1.7 * k, at: mul(add(th, f), 0.5), line: unit(sub(th, f)) };
    }
    if (G.gap === 'wrap') {
      // the widest round thing the middle finger closes on, lying in the palm by the knuckle crease
      const P = J.fingers[1].pts, r = J.fingers[1].r * 0.9, x0 = 6.6 * k, z0 = -SKEL.front * k;
      const room = d => {
        const c = [x0, 0, z0 - d / 2];
        let m = 1e9;
        for (let i = 0; i < 3; i++) { const a = [P[i][0], 0, P[i][2]], b = [P[i + 1][0], 0, P[i + 1][2]], e = sub(b, a), t = clamp(dot(sub(c, a), e) / (dot(e, e) || 1), 0, 1); m = min(m, len(sub(c, add(a, mul(e, t))))); }
        return m - r - d / 2;
      };
      let lo = 0.2 * k, hi = 14 * k;
      if (room(hi) > 0) lo = hi;
      else for (let n = 0; n < 30; n++) { const d = (lo + hi) / 2; if (room(d) > 0) lo = d; else hi = d; }
      const d = max(lo, width);
      return { gap: lo, at: [x0, 0.4 * k, z0 - d / 2], line: unit(G.line) };
    }
    if (G.gap === 'hook') {
      const P = J.fingers[1].pts, crook = mix(mix(P[1], P[2], 0.5), mix(P[0], P[3], 0.5), 0.55);
      return { gap: 1.5 * k, at: [crook[0], 0, crook[2]], line: unit(G.line) };
    }
    return { gap: 0, at: [5 * k, 0.3 * k, -(SKEL.front + 0.1) * k], line: null };
  }
  // The shape that closes a grip to a gap, mixed from its open shape toward its shut one until the gap is reached.
  // Returns the shape, how far it is closed (0 open .. 1 shut), the gap it reaches (more than asked when the
  // thing is too big for it), the point a thing's middle sits at and the line the grip closes along.
  function fit(H, kind, gap) {
    const G = GRIPS[kind], key = kind + ':' + gap.toFixed(2);
    if (H.cache.has(key)) return H.cache.get(key);
    const A = H.shapes[G.open], B = H.shapes[G.shut];
    let out;
    if (G.fixed || G.gap === 'flat' || G.gap === 'hook') {
      const u = G.curl ?? 1, p = mixShape(A, B, u), m = measure(H, kind, p, gap);
      out = { shape: p, close: u, gap: m.gap, at: m.at, line: m.line, fits: true };
    } else {
      const at = u => measure(H, kind, mixShape(A, B, u), gap);
      const g0 = at(0).gap, g1 = at(1).gap;
      let u;
      if (gap >= g0) u = 0; else if (gap <= g1) u = 1;
      else { let lo = 0, hi = 1; for (let n = 0; n < 24; n++) { const m = (lo + hi) / 2; if (at(m).gap > gap) lo = m; else hi = m; } u = (lo + hi) / 2; }
      const p = mixShape(A, B, u), m = measure(H, kind, p, gap);
      out = { shape: p, close: u, gap: m.gap, at: m.at, line: G.line ? unit(G.line) : m.line, fits: gap <= g0 + 0.3 };
    }
    H.cache.set(key, out);
    return out;
  }

  // ---------- things ----------
  // presets with real sizes in centimetres
  const THINGS = {
    marble: { shape: 'ball', size: [1.6, 1.6, 1.6] },
    domino: { shape: 'box', size: [0.8, 4.8, 2.4] },
    card: { shape: 'card', size: [8.6, 0.06, 5.4] },
    pencil: { shape: 'stick', size: [0.75, 17.5, 0.75], use: 'write' },
    brush: { shape: 'stick', size: [0.9, 22, 0.9], use: 'write' },
    spool: { shape: 'cyl', size: [4.2, 6, 4.2] },
    can: { shape: 'cyl', size: [6.6, 12.2, 6.6] },
    mug: { shape: 'cyl', size: [8.2, 9.5, 8.2] },
    apple: { shape: 'ball', size: [7.5, 7.5, 7.5] },
    book: { shape: 'box', size: [3, 23, 15.5], weight: 0.3 },
    handle: { shape: 'cyl', size: [3.2, 12, 3.2] },
    truck: { shape: 'box', size: [24, 12.6, 10], weight: 0.3 },
    board: { shape: 'box', size: [60, 1.8, 15], weight: 0.4 },
    box: { shape: 'box', size: [34, 26, 28], weight: 0.3 },
    crystal: { shape: 'string', size: [0.2, 4, 0.2], hang: { len: 7.5, size: [5, 9, 3] } },
  };
  // a thing made whole with its place, axes, half sizes and shape, from a preset name or an object (a preset in
  // o.thing is filled in by what o gives)
  function thingOf(o, k = 1) {
    const base = typeof o === 'string' ? THINGS[o] : o.thing ? THINGS[o.thing] : null;
    const t = Object.assign({}, base || {}, typeof o === 'string' ? {} : o);
    const size = t.size || (t.r != null ? [2 * t.r, 2 * t.r, 2 * t.r] : t.shape === 'face' ? [0, 0, 0] : [4, 4, 4]);
    const R = t.rot || rotZ(t.turn || 0);
    const shape = t.shape || 'box', axis = t.axis ?? (shape === 'cyl' || shape === 'stick' || shape === 'string' ? 1 : null);
    return Object.assign(t, { at: flat3(t.at || [0, 0, 0]), size, h: size.map(v => v / 2), R, shape, axis, weight: t.weight ?? 0.1 });
  }
  // the thing's half extent along a world direction
  function extent(T, d) {
    const l = [dot(T.R[0], d), dot(T.R[1], d), dot(T.R[2], d)];
    if (T.shape === 'ball') return T.h[0];
    if (T.axis != null) { const a = T.axis, r = max(...T.h.filter((_, i) => i !== a)); return abs(l[a]) * T.h[a] + sqrt(max(0, 1 - l[a] * l[a])) * r; }
    return abs(l[0]) * T.h[0] + abs(l[1]) * T.h[1] + abs(l[2]) * T.h[2];
  }
  // how far from p inside the thing to its surface along a world direction
  function exitAlong(T, p, d) {
    const q = [dot(T.R[0], sub(p, T.at)), dot(T.R[1], sub(p, T.at)), dot(T.R[2], sub(p, T.at))], l = [dot(T.R[0], d), dot(T.R[1], d), dot(T.R[2], d)];
    const slab = i => (abs(l[i]) < 1e-9 ? 1e9 : ((l[i] > 0 ? T.h[i] : -T.h[i]) - q[i]) / l[i]);
    if (T.shape === 'ball') { const b = dot(q, l), c = dot(q, q) - T.h[0] * T.h[0]; return -b + sqrt(max(0, b * b - c)); }
    if (T.axis != null) {
      const a = T.axis, r = max(...T.h.filter((_, i) => i !== a)), qr = q.map((v, i) => (i === a ? 0 : v)), lr = l.map((v, i) => (i === a ? 0 : v));
      const A = dot(lr, lr), B = dot(qr, lr), C = dot(qr, qr) - r * r;
      const rad = A < 1e-9 ? 1e9 : (-B + sqrt(max(0, B * B - A * C))) / A;
      return max(0, min(rad, slab(a)));
    }
    return max(0, min(slab(0), slab(1), slab(2)));
  }
  const world = (T, q) => add(T.at, app(T.R, q));
  // the thing's own axes in the world, and their half sizes
  const axesOf = T => [0, 1, 2].map(i => ({ i, d: T.R[i], h: T.h[i] }));

  // The grips worth trying on a thing, best first, each with the thing's axis it lines up with, its width there,
  // whether that axis may be taken either way round, and a small cost for being less usual.
  function gripsFor(T, o) {
    const forced = o.grip, out = [];
    const push = (kind, axis, width, cost = 0, both = true) => { if (!forced || forced === kind) out.push({ kind, axis, width, cost, both }); };
    const ax = axesOf(T), sorted = ax.slice().sort((a, b) => a.h - b.h);
    if (T.shape === 'face') { push('flat', null, 0); if (out.length) out[0].normal = unit(T.normal || [0, -1, 0]); return out; }
    // across a round thing any diameter will do, so try one every 30 degrees about its axis
    const across = i => [0, 1, 2, 3, 4, 5].map(n => turn(T.R[(i + 1) % 3], T.R[i], n * 30 * D));
    // a string bends where it leaves the fingers, so they may close on it from any side
    if (T.shape === 'string') {
      const n = 40, dirs = Array.from({ length: n }, (_, i) => { const y = 1 - 2 * (i + 0.5) / n, r = sqrt(1 - y * y), th = i * 2.39996; return [r * cos(th), y, r * sin(th)]; });
      for (const d of dirs) { if (T.weight > 0.3 || forced === 'hook') push('hook', d, 0.4, 0, false); push('pinch', d, 0.3, T.weight > 0.3 ? 1 : 0, false); }
      return out;
    }
    if (T.shape === 'ball') {
      const d = T.size[0];
      for (const a of ax) { if (d <= 3.2) push('pinch', a.d, d); if (d > 2 && d <= 10) push('spread', a.d, d, d < 3 ? 0.8 : 0); }
      return out;
    }
    if (T.shape === 'stick' || T.shape === 'cyl') {
      const a = T.R[T.axis], dia = 2 * max(...T.h.filter((_, i) => i !== T.axis)), L = T.size[T.axis];
      // a pencil's own +axis points to its tip, and the tripod's line runs from the tip back over the web
      if (T.use === 'write') push('tripod', mul(a, -1), dia, 0, false);
      if (dia <= 7.8 && L >= dia * 0.5) push('power', a, dia, dia < 2.4 ? 0.6 : 0);
      for (const d of across(T.axis)) { if (dia <= 3.2) push('pinch', d, dia, 0.2); if (dia > 3 && dia <= 9.5) push('spread', d, dia, 0.5); }
      if (dia <= 9.5 && L <= 9.5) push('spread', a, L, 0.6);
      if (forced === 'hook') push('hook', a, dia);
      return out;
    }
    if (T.shape === 'card' || (sorted[0].h * 2 <= 0.8 && sorted[1].h * 2 >= 3)) {
      push('lateral', sorted[0].d, sorted[0].h * 2);
      push('pinch', sorted[0].d, sorted[0].h * 2, 0.4);
      return out;
    }
    // a thing too big for one hand gets a palm against each face it could be steadied by, which two hands replace
    if (sorted[0].h * 2 > 9.5) { for (const a of ax) for (const s of [1, -1]) push('side', null, 0, 1.5, false), out[out.length - 1].normal = mul(a.d, s); return out; }
    for (const a of ax) {
      const w = a.h * 2;
      if (w <= 6) push('pinch', a.d, w, w <= 3.2 ? 0 : 0.3);
      if (w > 3 && w <= 9.5) push('spread', a.d, w, 0.3);
      // a power grip round a box only when its section is chunky enough to fill the hand, as a handle's is
      const long = [0, 1, 2].reduce((m, i) => (T.size[i] > T.size[m] ? i : m), 0), sect = T.size.filter((_, i) => i !== long);
      if (a.i !== long && min(...sect) >= 2.5 && max(...sect) <= 7 && T.size[long] >= 6) push('power', T.R[long], max(...sect), 0.6);
    }
    return out;
  }

  // ---------- the body ----------
  // A torso as an elliptic column from the hip to the neck, leaning by lean (radians, + forward), front and back its
  // depth before and behind the spine, width its half width, and the head as a circle in the picture. Defaults are a
  // man's, scaled by k.
  function body(o = {}, k = 1) {
    if (o && o.inside) return o;
    const lean = o.lean || 0, hip = o.hip ? flat3(o.hip) : [0, -92 * k, 0], torso = o.torso ?? 52 * k;
    const up = [sin(lean), -cos(lean), 0], fw = [cos(lean), sin(lean), 0], neck = add(hip, mul(up, torso));
    const front = o.front ?? 12 * k, back = o.back ?? 12 * k, width = o.width ?? 15 * k;
    const head = o.head ? flat3(o.head) : add(neck, add(mul(up, 15 * k), mul(fw, 3 * k))), headR = o.headR ?? 12 * k;
    function inside(p) {
      const s = clamp(dot(sub(p, hip), up) / torso, -0.1, 1.02), c = add(hip, mul(up, s * torso)), q = sub(p, c);
      const x = dot(q, fw), r = hypot(x / (x > 0 ? front : back), q[2] / width);
      return r < 1 ? (1 - r) * min(front, width) : 0;
    }
    // the shoulders a little below the neck and behind the spine, out to either side
    // (the far one drawn a little higher and further forward, as a figure in profile has it)
    const sh = (z, d, f) => add(add(add(hip, mul(up, torso * (o.shoulderAt ?? 0.865) + d)), mul(fw, f)), [0, 0, z]);
    const shoulders = { r: sh((o.shoulderW ?? 17) * k, 0, -1.5 * k), l: sh(-(o.shoulderW ?? 17) * k, 1.5 * k, 1.5 * k) };
    return { lean, hip, torso, up, fw, neck, front, back, width, head, headR, shoulders, eye: o.eye ? flat3(o.eye) : add(head, mul(fw, 8 * k)), inside };
  }

  // ---------- the arm ----------
  // the way the elbow hangs, down and a little back
  const HANG = unit([-0.3, 1, 0]);
  // the elbow on its circle about the shoulder-to-wrist line, swivel 0 hanging it and + swinging it to the arm's side
  function elbowAt(S, W, a, b, phi, sg) {
    const d = sub(W, S), dl = len(d), L = clamp(dl, abs(a - b) + 0.5, (a + b) * 0.9995), u = mul(d, 1 / (dl || 1));
    const along = (a * a - b * b + L * L) / (2 * L), r = sqrt(max(0, a * a - along * along));
    let e1 = sub(HANG, mul(u, dot(HANG, u)));
    if (len(e1) < 1e-3) e1 = sub([-1, 0, 0], mul(u, u[0]));
    e1 = unit(e1);
    const e2 = mul(cross(u, e1), sg), c = add(S, mul(u, along));
    return { E: add(c, add(mul(e1, r * cos(phi)), mul(e2, r * sin(phi)))), W: add(S, mul(u, L)), short: dl - L };
  }
  // The joint angles of an arm that holds a hand frame. They are the wrist's flexion (+) or extension (-), its
  // radial (+) or ulnar (-) deviation, the forearm's pronation (+) or supination (-) from thumb up with the elbow
  // bent, and the elbow's bend, all in degrees.
  function anglesOf(S, E, W, X, N, Tt, right) {
    const F = unit(sub(W, E)), U = unit(sub(E, S)), fx = dot(F, X);
    const flex = atan2(dot(F, N), fx) / D, dev = atan2(-dot(F, Tt), fx) / D;
    let Tn = sub(mul(U, -1), mul(F, dot(mul(U, -1), F)));
    const bendS = len(Tn);
    Tn = mul(Tn, 1 / (bendS || 1));
    const Tp = unit(sub(Tt, mul(F, dot(Tt, F))));
    const pron = (right ? 1 : -1) * atan2(dot(cross(Tn, Tp), F), dot(Tn, Tp)) / D;
    return { flex, dev, pron, bend: acos(clamp(dot(U, F), -1, 1)) / D, bendS };
  }
  // how far past the wrist's and the forearm's limits a pose is, in degrees
  const overOf = A => max(0, A.flex - 70, -60 - A.flex) + max(0, A.dev - 20, -35 - A.dev) + (A.bendS > 0.25 ? max(0, A.pron - 80, -85 - A.pron) : 0) + max(0, A.bend - 150);
  // The strain of an arm holding a hand frame, with its parts. ctx holds { a, b, sg, right, body, view }.
  function armCost(ctx, S, W, X, N, Tt, phi) {
    const { a, b, sg } = ctx, el = elbowAt(S, W, a, b, phi, sg), E = el.E, A = anglesOf(S, E, el.W, X, N, Tt, ctx.right);
    const p = {};
    // the wrist, easy within half its range
    p.wrist = (A.flex / (A.flex > 0 ? 40 : 34)) ** 2 + (A.dev / (A.dev > 0 ? 12 : 20)) ** 2;
    // the forearm's turn, easy within fifty degrees either way, unless the arm is nearly straight and the shoulder
    // can turn it
    const kb = smooth((A.bendS - 0.1) / 0.3);
    p.turn = kb * (A.pron / 55) ** 2;
    const over = overOf(A);
    p.over = 0.05 * over * over;
    // an elbow bent tight costs, as does one raised above the shoulder or tucked inside it
    p.bend = max(0, A.bend - 135) ** 2 / 200;
    p.raise = max(0, S[1] - E[1] + 8 * ctx.k) ** 2 / 40;
    const inward = sg * (S[2] - E[2]);
    p.inward = max(0, inward - 2) ** 2 / 25;
    // never across the body's middle
    const crossed = max(0, -sg * E[2]);
    p.cross = 4 * crossed * crossed;
    // a little out to the side reads as relaxed
    p.swivel = 0.25 * ((phi - 20 * D) / (70 * D)) ** 2;
    // the arm and hand clear of the torso
    if (ctx.body) {
      let deep = 0;
      for (let i = 1; i <= 4; i++) { deep = max(deep, ctx.body.inside(mix(E, el.W, i / 4)), ctx.body.inside(mix(S, E, 0.5 + i / 8))); }
      deep = max(deep, ctx.body.inside(add(el.W, mul(X, 9 * ctx.k))));
      p.body = 2 * deep * deep;
    }
    // a hand drawn flat reads best with its fingers in the picture
    if (ctx.view === 'profile') p.view = 2 * X[2] * X[2];
    let c = 0;
    for (const k in p) c += p[k];
    return { c, parts: p, E, W: el.W, short: el.short, A, over, crossed };
  }
  // the best swivel for a wrist and hand frame, searched coarse then fine, or near a given swivel
  function bestArm(ctx, S, W, X, N, Tt, near) {
    let best = null;
    const tryPhi = phi => { const r = armCost(ctx, S, W, X, N, Tt, phi); if (near != null) r.c += 0.6 * ((phi - near) / (40 * D)) ** 2; r.phi = phi; if (!best || r.c < best.c) best = r; };
    if (near != null) for (let p = -60; p <= 60; p += 10) tryPhi(near + p * D);
    else for (let p = -60; p <= 150; p += 15) tryPhi(p * D);
    for (let step = 5; step >= 0.6; step /= 2) { const p0 = best.phi; tryPhi(p0 - step * D); tryPhi(p0 + step * D); }
    return best;
  }

  // ---------- one hand on one thing ----------
  function setup(o) {
    const arm = o.arm || [29, 26.5], k = (arm[0] + arm[1]) / 55.5;
    const side = o.side === 'l' || o.side === -1 || o.side === 0 ? 'l' : 'r', sg = side === 'r' ? 1 : -1;
    const H = o.H || handOf(o.hand, k);
    const S = o.shoulder ? (o.shoulder.length > 2 ? o.shoulder.slice() : [o.shoulder[0], o.shoulder[1], sg * 17 * k]) : [0, -137 * k, sg * 17 * k];
    // a drawing model that draws both hands alike puts a right hand's thumb where a left hand's would be
    const m = side === 'r' && H.mirror ? -1 : 1;
    return { a: arm[0], b: arm[1], k, side, sg, right: side === 'r', H, S, m, body: o.body ? body(o.body, k) : null, view: o.view ?? 'profile' };
  }
  // the hand's frame from a turn, with the fingers X, the back N, the drawn thumb Td and the true thumb Tt
  function frameOf(ctx, R) {
    const X = R[0], N = R[2], Yr = R[1];
    return { X, N, Td: mul(Yr, ctx.m), Tt: ctx.right ? cross(X, N) : cross(N, X), R };
  }
  // a hand-frame point placed in the world for a hand turned by R at wrist W
  const place = (ctx, R, W, q) => add(W, app(R, [q[0], ctx.m * q[1], q[2]]));
  // Candidate hand turns for a grip on a thing. The grip's line lies along the thing's axis (either way round),
  // turned about it every 15 degrees. A flat hand's back lies along a face's outward normal.
  function turnsFor(ctx, g, f) {
    const G = GRIPS[g.kind], out = [];
    if (G.gap === 'flat') {
      for (let s = 0; s < 24; s++) out.push(mm(rotAxis(g.normal, s * 15 * D), between([0, 0, 1], g.normal)));
      return out;
    }
    // A thin handle lies across the palm on a slant, about 65 degrees from the hand's length, and a can lies square
    // across it. Either may sit 15 degrees off that.
    const lines = g.kind === 'power' ? [-15, 0, 15].map(d => { const th = (lerp(65, 90, smooth((g.width - 3) / 3)) + d) * D; return [cos(th), sin(th), 0]; }) : [f.line];
    for (const l of lines) {
      const lineM = unit([l[0], ctx.m * l[1], l[2]]);
      for (const sign of g.both ? [1, -1] : [1]) {
        const axis = mul(g.axis, sign), R0 = between(lineM, axis);
        for (let s = 0; s < 24; s++) out.push(mm(rotAxis(axis, s * 15 * D), R0));
      }
    }
    return out;
  }
  // where the hand closes on a thing for a hand turn, the hold point moved in from the thing's surface by the
  // grip's depth along the way the hand comes in
  function contactOf(ctx, T, g, R, f) {
    const G = GRIPS[g.kind], ah = unit(G.approach || add(unit(f.at), [0, 0, -0.7])), a = app(R, [ah[0], ctx.m * ah[1], ah[2]]);
    const hold = T.hold || g.hold || [0, 0, 0], G0 = world(T, hold.map((v, i) => v * T.h[i]));
    if (G.gap === 'flat') return { G: sub(G0, mul(a, exitAlong(T, G0, mul(a, -1)))), a };
    const s = exitAlong(T, G0, mul(a, -1));
    return { G: s > G.depth ? sub(G0, mul(a, s - G.depth)) : G0, a };
  }
  // the cost of where the hand comes from, small things on a surface taken from above and upright ones from the side
  function approachCost(T, g, a) {
    if (T.shape === 'face') return 0;
    const tall = T.size[1] > 1.5 * max(T.size[0], T.size[2]);
    if (T.rests === 'hangs' || T.shape === 'string') return 0.5 * a[1] * a[1];
    if (T.rests === 'up' || (tall && T.rests === 'on')) return g.kind === 'pinch' ? 0 : 0.8 * a[1] * a[1];
    if (T.rests === 'on') return 1.2 * ((1 - a[1]) / 2) ** 2;
    return 0;
  }
  // how far the hand's wrist, knuckles, thumb and index sink below the surface the thing stands on
  // (the other fingers curl up out of the way or rest on the surface)
  function sinkOf(ctx, R, W, J, surface) {
    if (surface == null) return 0;
    let deep = 0;
    const pts = [[0, 0, 0], [SKEL.palm * ctx.k, 0, 0], J.fingers[0].pts[3], J.thumb.pts[3]];
    for (const q of pts) deep = max(deep, place(ctx, R, W, q)[1] - surface + 0.2 * ctx.k);
    return deep;
  }
  // every way to hold a thing in one hand, each with its strain
  function options(ctx, T, o) {
    const grips = o.grips || gripsFor(T, o), out = [];
    const surface = o.surface ?? T.surface ?? (T.rests === 'on' || T.rests === 'up' ? max(...[0, 1].flatMap(sx => [0, 1].flatMap(sy => [0, 1].map(sz => world(T, [(sx * 2 - 1) * T.h[0], (sy * 2 - 1) * T.h[1], (sz * 2 - 1) * T.h[2]])[1])))) : null);
    for (const g of grips) {
      const G = GRIPS[g.kind], f = fit(ctx.H, g.kind, g.width + (G.gap === 'wrap' ? 0 : 0)), J = ctx.H.joints(f.shape);
      if (!f.fits) continue;
      for (const R of turnsFor(ctx, g, f)) {
        const C = contactOf(ctx, T, g, R, f), W = sub(C.G, app(R, [f.at[0], ctx.m * f.at[1], f.at[2]]));
        const fr = frameOf(ctx, R), arm = bestArm(ctx, ctx.S, W, fr.X, fr.N, fr.Tt, o.near);
        let c = arm.c + g.cost + approachCost(T, g, C.a) + (o.extra ? o.extra(R, W, C) : 0);
        const sink = sinkOf(ctx, R, W, J, surface);
        c += 40 * sink * sink;
        if (arm.short > 0) c += 30 + 2 * arm.short * arm.short;
        if (g.kind === 'power' || g.kind === 'hook') c += 0.6 * max(0, fr.Tt[1]);
        // a thing hanging from the fingers hangs clear below the hand, not down beside the palm
        if (T.hang) {
          const hs = T.hang.size || [4, 8, 4];
          for (const q of [[0, 0, 0], [SKEL.palm * ctx.k * 0.5, 0, 0], [SKEL.palm * ctx.k, 0, 0]]) {
            const p = place(ctx, R, W, q), dy = p[1] - C.G[1] - 1 * ctx.k, dx = hs[0] / 2 + 5 * ctx.k - abs(p[0] - C.G[0]);
            if (dy > 0 && dx > 0) c += 0.5 * min(dy, dx) ** 2;
          }
        }
        if (ctx.body && ctx.body.head) {
          const hd = hypot(W[0] - ctx.body.head[0], W[1] - ctx.body.head[1]) - ctx.body.headR - 3 * ctx.k;
          c += hd < 0 ? hd * hd : 0;
        }
        out.push({ c, g, f, R, W, G: C.G, a: C.a, arm, fr, sink, parts: Object.assign({ grip: g.cost, approach: approachCost(T, g, C.a), sink: 40 * sink * sink }, arm.parts) });
      }
    }
    return out.sort((p, q) => p.c - q.c);
  }
  // the reach a figure lacks for a wrist, with how far it falls short, the step forward that brings it in at this lean,
  // the rise or drop it needs, and the extra lean that does it instead when o.shoulderAt is given
  function reachOf(ctx, W, o) {
    const S = ctx.S, L = (ctx.a + ctx.b) * 0.97, d = len(sub(W, S)), short = max(0, d - L);
    const out = { ok: short <= 0, short: r2(short), step: 0, rise: 0, lean: 0 };
    if (out.ok) return out;
    const dy = W[1] - S[1], dz = W[2] - S[2], q = L * L - dy * dy - dz * dz;
    if (q > 0) out.step = r2(W[0] - S[0] - sqrt(q));
    else { out.step = r2(W[0] - S[0]); out.rise = r2(dy > 0 ? dy - sqrt(max(0, L * L - dz * dz)) : dy + sqrt(max(0, L * L - dz * dz))); }
    if (o.shoulderAt) {
      const l0 = o.lean || 0;
      for (let k = 1; k <= 60; k++) { const l = l0 + k * 0.025, S2 = flat3(o.shoulderAt(l)); S2[2] = S2[2] || S[2]; if (len(sub(W, S2)) <= L) { out.lean = r2(l - l0); break; } }
    }
    return out;
  }
  // The arm in the picture for a figure drawn in profile. The elbow and wrist drop onto the picture, the hand gets its
  // angle and its roll about its length (0 its back to the viewer, as a flat-drawn hand takes it), and the wrist
  // moved so the drawn hand's grip lands where the 3D one does.
  function picture(r) {
    const X = r.frame.X, N = r.frame.N, F = sub(r.wr3, r.el3);
    let a = atan2(X[1], X[0]);
    if (hypot(X[0], X[1]) < 0.15) a = atan2(F[1], F[0]);
    const Xi = [cos(a), sin(a), 0], side = [sin(a), -cos(a), 0];
    let n = sub(N, mul(Xi, dot(N, Xi)));
    if (len(n) < 1e-6) n = [0, 0, 1];
    n = unit(n);
    const roll = atan2(dot(n, side), n[2]);
    // the drawn hand's fingers lie along Xi, its back along Nd and its thumb where the drawing puts it
    const Nd = add(mul([0, 0, 1], cos(roll)), mul(side, sin(roll))), Td = cross(Nd, Xi), c = r.contact;
    const off = add(add(mul(Xi, c[0]), mul(Td, r.m * c[1] * (r.mirrorDraw ? -1 : 1))), mul(Nd, c[2]));
    const wr = [r.grip[0] - off[0], r.grip[1] - off[1]];
    return { angle: a, roll, wr, el: [r.el3[0], r.el3[1]] };
  }
  // a result from a chosen option, with the 3D arm, the angles, the fitted hand and the 2D arm a profile figure takes
  function resultOf(ctx, T, opt, o, objPose) {
    const { arm, fr, f, g } = opt, E = arm.E, W = arm.W;
    const r = {
      kind: g.kind, width: g.width, shape: f.shape, close: f.close, contact: f.at, m: ctx.m, mirrorDraw: false,
      el3: E, wr3: W, grip: add(W, app(opt.R, [f.at[0], ctx.m * f.at[1], f.at[2]])), frame: { X: fr.X, T: fr.Tt, N: fr.N, R: opt.R },
      approach: opt.a, wrist: { flex: r2(arm.A.flex), dev: r2(arm.A.dev), pron: r2(arm.A.pron), bend: r2(arm.A.bend) }, over: r2(arm.over), cross: r2(arm.crossed),
      phi: arm.phi, cost: r2(opt.c), side: ctx.side, sink: r2(opt.sink),
    };
    r.reach = reachOf(ctx, opt.W, o);
    const P = picture(r);
    r.el = P.el; r.wr = P.wr; r.angle = P.angle; r.roll = P.roll;
    r.gripKind = GRIPS[g.kind].model; r.name = GRIPS[g.kind].name;
    r.arm = { el: P.el, wr: P.wr, hand: P.angle, roll: P.roll, grip: f.shape, gripKind: r.gripKind };
    r.object = objPose || objectOut(T);
    // the hand-in-thing turn and offset, so a plan can carry the hand with the thing
    r.inThing = { R: mm(tr(T.R), opt.R), W: app(tr(T.R), sub(opt.W, T.at)), G: app(tr(T.R), sub(r.grip, T.at)) };
    return r;
  }
  // the thing's pose for drawing, its middle (or for a thing on a string, the hung thing's middle), its turn in the
  // picture and its axes
  function objectOut(T) {
    const at = T.shape === 'string' && T.hang ? add(T.at, [0, T.hang.len, 0]) : T.at;
    return { at, turn: atan2(T.R[0][1], T.R[0][0]), rot: T.R, string: T.shape === 'string' ? T.at : null };
  }
  // the best few ways to hold a thing, with what each costs and why, for seeing how a grip was chosen
  function explain(o, n = 6) {
    const ctx = setup(o), T = thingOf(o.object || o.thing || 'domino', ctx.k);
    return options(ctx, T, o).slice(0, n).map(op => ({ kind: op.g.kind, cost: r2(op.c), X: op.fr.X.map(r2), N: op.fr.N.map(r2), wrist: { flex: r2(op.arm.A.flex), dev: r2(op.arm.A.dev), pron: r2(op.arm.A.pron), bend: r2(op.arm.A.bend) },
      parts: Object.fromEntries(Object.entries(op.parts).filter(([, v]) => v > 0.005).map(([k, v]) => [k, r2(v)])) }));
  }
  function solve(o) {
    const ctx = setup(o), T = thingOf(o.object || o.thing || 'domino', ctx.k);
    const opts = options(ctx, T, o);
    if (!opts.length) throw new Error('grasp: no grip fits this thing');
    return resultOf(ctx, T, opts[0], o);
  }

  // ---------- holding ----------
  // where a carried thing sits from the shoulder, in arm lengths, at the waist with the forearm level, at the chest
  // with the forearm raised, hanging at the side, held up before the eyes to look at
  function placeOf(ctx, where, T) {
    if (Array.isArray(where)) return flat3(where);
    const S = ctx.S, L = ctx.a + ctx.b, sg = ctx.sg;
    const P = { waist: [0.56, 0.62, 0.06], chest: [0.5, 0.3, -0.12], side: [0.06, 1.12, 0.14], look: [0.6, 0.22, -0.12] }[where] || [0.56, 0.62, 0.06];
    const p = [S[0] + P[0] * L, S[1] + P[1] * L, S[2] + sg * P[2] * L];
    // held to look at, before the face a little below the eyes, so the arm is not raised to hold it there
    if (ctx.body && where === 'look') { const e = ctx.body.eye; p[1] = e[1] + 0.3 * L; p[0] = max(p[0], e[0] + 0.32 * L); }
    // a thing on a string is placed by the hung thing, so the hand holds above it
    if (T && T.shape === 'string' && T.hang) p[1] -= T.hang.len;
    return p;
  }
  // a thing in two hands, each hand on the side of it facing that hand's side (its z faces unless o.across says
  // which of its own axes), flat on a deep thing and pinching the edge of a thin one
  function twoGrips(T, o, sg) {
    const across = o.across ?? 2, ax = T.R[across], s = dot(ax, [0, 0, sg]) >= 0 ? 1 : -1, n = mul(ax, s);
    const others = [0, 1, 2].filter(i => i !== across), thin = others.reduce((m, i) => (T.size[i] < T.size[m] ? i : m), others[0]);
    const hold = [0, 0, 0]; hold[across] = s * 0.8;
    if (T.size[thin] <= 4) return { grips: [{ kind: 'pinch', axis: T.R[thin], width: T.size[thin], cost: 0, both: true, hold: hold.map((v, i) => (i === across ? s * 0.75 : v)) }], hold: null };
    // palms on the sides high up, near the top edge, so the fingers have room to reach down the side
    const ver = others.reduce((m, i) => (abs(T.R[i][1]) > abs(T.R[m][1]) ? i : m), others[0]);
    hold[ver] = (T.R[ver][1] > 0 ? -1 : 1) * 0.45;
    const along = others.find(i => i !== ver);
    if (along != null && T.size[along] > 12) hold[along] = (T.R[along][0] > 0 ? -1 : 1) * 0.35;
    return { grips: [{ kind: 'side', axis: null, normal: n, width: 0, cost: 0, both: false }], hold: hold.map((v, i) => (i === across ? s : v)) };
  }
  function hold(o) {
    const sides = o.hands === 2 ? ['r', 'l'] : [o.side || 'r'];
    const out = { phase: 'hold', arms: {}, hands: {} };
    let T = null;
    for (const side of sides) {
      const ctx = setup(Object.assign({}, o, { side, shoulder: o.shoulders ? o.shoulders[side] : o.shoulder }));
      if (!T) {
        T = thingOf(o.object || o.thing, ctx.k);
        T.rests = 'held';
        const at = o.at ? (Array.isArray(o.at) ? flat3(o.at) : placeOf(ctx, o.at, T)) : placeOf(ctx, 'waist', T);
        if (o.hands === 2 && o.at === 'belly' && ctx.body) { const B = ctx.body; T.at = add(add(B.hip, mul(B.up, 0.32 * B.torso)), mul(B.fw, B.front + T.h[0] + 1 * ctx.k)); }
        else T.at = at;
      }
      const two = o.hands === 2 ? twoGrips(T, o, ctx.sg) : null;
      const opts = options(ctx, two && two.hold ? Object.assign({}, T, { hold: two.hold }) : T, Object.assign({}, o, two ? { grips: two.grips } : {}));
      if (!opts.length) throw new Error('grasp: no grip fits this thing');
      const r = resultOf(ctx, T, opts[0], o);
      out.arms[side] = r.arm; out.hands[side] = r;
    }
    out.object = objectOut(T);
    if (sides.length === 1) Object.assign(out, out.hands[sides[0]], { arms: out.arms, hands: out.hands });
    return out;
  }
  // a free hand laid on the body, hanging beside the thigh, on the hip, on the front of the thigh, flat on the belly
  // or on the chest
  function rest(o) {
    const ctx = setup(o), B = ctx.body || body({}, ctx.k), k = ctx.k, sg = ctx.sg, on = o.on || 'hang', L = ctx.a + ctx.b;
    if (on === 'hang') {
      // the arm hanging with the elbow soft, the palm toward the thigh and the thumb forward
      const W = add(ctx.S, [0.08 * L, 0.93 * L, sg * 3 * k]), N = [0, 0, sg];
      let R = [unit([0.12, 1, 0]), cross(N, unit([0.12, 1, 0])), N], fr = frameOf(ctx, R), arm = bestArm(ctx, ctx.S, W, fr.X, fr.N, fr.Tt);
      // the hand straight on from the forearm
      const X = unit(sub(arm.W, arm.E));
      R = [X, cross(N, X), N]; fr = frameOf(ctx, R); arm = bestArm(ctx, ctx.S, W, fr.X, fr.N, fr.Tt);
      const f = { shape: ctx.H.shapes.rest, close: 0, at: [0, 0, 0] };
      return resultOf(ctx, { at: W, R: I3, h: [0, 0, 0], size: [0, 0, 0], shape: 'face' }, { arm, fr, f, g: { kind: 'flat', width: 0 }, R, W, c: arm.c, sink: 0 }, o);
    }
    const spots = {
      hip: [add(add(B.hip, mul(B.up, 4 * k)), [-2 * k, 0, sg * (B.width + 1 * k)]), [0, 0, sg]],
      thigh: [add(B.hip, [6 * k, 16 * k, sg * 8 * k]), unit([1, -0.6, 0])],
      belly: [add(add(B.hip, mul(B.up, 0.25 * B.torso)), add(mul(B.fw, B.front + 0.5 * k), [0, 0, sg * 4 * k])), B.fw],
      chest: [add(add(B.hip, mul(B.up, 0.72 * B.torso)), add(mul(B.fw, B.front + 0.5 * k), [0, 0, -sg * 2 * k])), B.fw],
    };
    const [p, n] = spots[on] || spots.belly;
    const T = { shape: 'face', at: p, R: I3, h: [0, 0, 0], size: [0, 0, 0], normal: n };
    const opts = options(Object.assign({}, ctx, { body: null }), T, Object.assign({}, o, { grips: [{ kind: 'flat', axis: null, normal: n, width: 0, cost: 0 }] }));
    return resultOf(ctx, T, opts[0], o);
  }

  // ---------- two hands at one job ----------
  // The working hand goes to the work and leads. The holding hand holds what the work draws from back toward the
  // body, lower, apart from the working hand and out of the face, so the two never stack up before the face.
  function task(o) {
    const wk = o.work, hd = o.hold, ws = wk.side || 'r', hs = hd.side || (ws === 'r' ? 'l' : 'r');
    const base = Object.assign({}, o, { work: undefined, hold: undefined });
    const shoulders = o.shoulders || {};
    const wctx = setup(Object.assign({}, base, { side: ws, shoulder: shoulders[ws] || o.shoulder }));
    const work = solve(Object.assign({}, base, { side: ws, shoulder: wctx.S, object: Object.assign({ shape: 'string', size: [0.3, 3, 0.3] }, wk.object || {}, { at: wk.at }), grip: wk.grip }));
    const hctx = setup(Object.assign({}, base, { side: hs, shoulder: shoulders[hs] }));
    const L = hctx.a + hctx.b, k = hctx.k, apart = o.apart ?? 0.32 * L, B = hctx.body;
    const T0 = thingOf(hd.object || hd.thing || 'spool', k);
    T0.rests = 'held';
    // places tried for the held thing, in front of the body between the waist and the chest, behind and below
    // the working hand, on the holding hand's own side
    let best = null;
    const wg = work.grip;
    for (let fx = 0.2; fx <= 0.76; fx += 0.08) for (let fy = 0.15; fy <= 0.76; fy += 0.08) for (const fz of [-0.1, 0.1]) {
      const at = [hctx.S[0] + fx * L, hctx.S[1] + fy * L, hctx.S[2] + hctx.sg * fz * L];
      const T = Object.assign({}, T0, { at });
      const opts = options(hctx, T, Object.assign({}, base, { grips: hd.grip ? undefined : undefined, grip: hd.grip }));
      if (!opts.length) continue;
      const op = opts[0];
      const g = add(op.W, app(op.R, [op.f.at[0], hctx.m * op.f.at[1], op.f.at[2]]));
      const d2 = hypot(g[0] - wg[0], g[1] - wg[1]);
      let c = op.c + 0.8 * max(0, apart - d2) ** 2 / (k * k) + 0.5 * max(0, g[0] - (wg[0] - 0.12 * L)) ** 2 / (k * k);
      // below the working hand and below the eyes
      c += 0.3 * max(0, wg[1] + 0.08 * L - g[1]) ** 2 / (k * k);
      if (B) { const ey = B.eye[1] + 0.1 * L; c += 0.4 * max(0, ey - g[1]) ** 2 / (k * k); }
      if (!best || c < best.c) best = { c, T, op };
    }
    const held = resultOf(hctx, best.T, best.op, base);
    const out = { phase: 'task', arms: { [ws]: work.arm, [hs]: held.arm }, hands: { [ws]: work, [hs]: held }, object: held.object, work: work.grip, link: [held.grip, work.grip] };
    return out;
  }

  // ---------- plans ----------
  // The rest a hand starts from and goes back to, hanging at the side or at o.rest, a place on the body
  const restOf = (ctx, o) => rest(Object.assign({}, o, { side: ctx.side, shoulder: ctx.S, on: o.rest || 'hang' }));
  // a thing's pose, its middle and its turn
  const poseOf = (T, p) => Object.assign({}, T, { at: p.at ? flat3(p.at) : T.at, R: p.rot || (p.turn != null ? rotZ(p.turn) : T.R) });
  // The hand's frame from the arm and the joint angles, the forearm's turn from thumb up, then the wrist's flexion
  // and deviation. Moving a hand by these angles, as an animator turns joints, keeps every frame between two good
  // poses inside the limits, where turning the hand in the world would wring the wrist.
  function handFrom(ctx, S, E, W, A) {
    const F = unit(sub(W, E)), U = unit(sub(E, S));
    let Tn = sub(mul(U, -1), mul(F, dot(mul(U, -1), F)));
    if (len(Tn) < 1e-3) Tn = sub([0, -1, 0], mul(F, -F[1]));
    Tn = unit(Tn);
    let T = turn(Tn, F, (ctx.right ? 1 : -1) * A.pron * D), N = ctx.right ? cross(T, F) : cross(F, T), X = F;
    const th = A.flex * D, dv = A.dev * D;
    [X, N] = [sub(mul(X, cos(th)), mul(N, sin(th))), add(mul(N, cos(th)), mul(X, sin(th)))];
    [X, T] = [add(mul(X, cos(dv)), mul(T, sin(dv))), sub(mul(T, cos(dv)), mul(X, sin(dv)))];
    X = unit(X); N = unit(sub(N, mul(X, dot(N, X))));
    return [X, cross(N, X), N];
  }
  // an arm's key, with its wrist, swivel and joint angles, and the hand frame they give
  const keyOf = (ctx, W, phi, R) => { const fr = frameOf(ctx, R), el = elbowAt(ctx.S, W, ctx.a, ctx.b, phi, ctx.sg), A = anglesOf(ctx.S, el.E, el.W, fr.X, fr.N, fr.Tt, ctx.right); return { W, phi, A, R }; };
  const mixA = (A, B, u) => ({ flex: lerp(A.flex, B.flex, u), dev: lerp(A.dev, B.dev, u), pron: lerp(A.pron, B.pron, u) });
  // Two hands on one thing, a plan for each hand on its own side of the thing and one path for the thing. A
  // place to carry it to becomes a pose there, square to the figure.
  function planTwo(o) {
    const sh = o.shoulders || {}, side = s => Object.assign({}, o, { hands: 1, side: s, shoulder: sh[s] });
    const c = setup(side('r')), T = thingOf(o.object || o.thing, c.k);
    let to = o.to;
    if (to == null || typeof to === 'string' || Array.isArray(to)) {
      const at = to == null ? T.at : placeOf(c, to, T);
      to = { at: [at[0], at[1], 0], turn: 0, rests: 'held' };
    }
    const plans = {};
    for (const s of ['r', 'l']) {
      const cs = setup(side(s)), two = twoGrips(T, o, cs.sg);
      plans[s] = plan(Object.assign(side(s), { to, grips: two.grips, keep: o.keep ?? (o.release == null), object: Object.assign({}, typeof o.object === 'string' ? { thing: o.object } : o.object, two.hold ? { hold: two.hold } : {}) }));
    }
    const at = t => { const r = plans.r.at(t), l = plans.l.at(t); return { phase: r.phase, u: r.u, arms: { r: r.arm, l: l.arm }, hands: { r, l }, object: r.object, holding: r.holding }; };
    const P = plans.r;
    return { at, keys: () => [P.contact, (P.lift + P.set) / 2, P.set].map(t => Object.assign({ t }, at(t))), plans, start: P.start, contact: P.contact, lift: P.lift, set: P.set, release: P.release, end: P.end, kind: 'two' };
  }
  function plan(o) {
    if (o.hands === 2) return planTwo(o);
    const ctx0 = setup(o), shoulderAt = typeof o.shoulder === 'function' ? o.shoulder : null;
    const S_at = t => { const s = shoulderAt ? shoulderAt(t) : o.shoulder; return s ? (s.length > 2 ? s.slice() : [s[0], s[1], ctx0.sg * 17 * ctx0.k]) : ctx0.S; };
    const ctxAt = t => Object.assign({}, ctx0, { S: S_at(t) });
    const T0 = thingOf(o.object || o.thing, ctx0.k);
    const t0 = o.start ?? 0, t4 = o.end ?? 1;
    // a thing already carried may start at a place, 'chest', 'waist', 'side' or 'look'
    if (typeof o.from === 'string') Object.assign(T0, { at: placeOf(ctxAt(t0), o.from, T0), rests: 'held' });
    // the times of the reach, contact, lift (the thing starts to move), set (it arrives) and release (the fingers open)
    const contact = o.contact ?? lerp(t0, t4, 0.3), lift = o.lift ?? o.lower ?? lerp(contact, t4, 0.15);
    const keep = o.keep ?? (o.release == null && !o.letGo);
    const set = o.set ?? (keep ? t4 : lerp(lift, t4, 0.6)), release = o.release ?? (keep ? t4 : lerp(set, t4, 0.3));
    const held0 = o.held || contact <= t0;
    // Where it ends. Carried to a place, the thing rides in the hand and turns as the hand does. Set down in a pose,
    // the hand rides on the thing.
    const cE = ctxAt(set), carried = o.to == null || typeof o.to === 'string' || Array.isArray(o.to);
    let Tend = carried ? null : Object.assign(poseOf(T0, o.to), { rests: o.to.rests || (keep ? 'held' : 'on'), surface: o.to.surface });
    const c0 = ctxAt(contact), opts0 = options(c0, T0, o);
    if (!opts0.length) throw new Error('grasp: no grip fits this thing');
    // the path of a thing set down in a pose, up clear of the surface, over and down, or turned about a pivot
    const pathOf = o.path || 'lift', up = [0, -1, 0], clear = (o.clear ?? 6) * ctx0.k;
    function thingAt(u) {
      const qA = T0, qB = Tend, dist = len(sub(qB.at, qA.at));
      if (u <= 0) return qA; if (u >= 1) return qB;
      if (pathOf === 'pivot') {
        const P = flat3(o.pivot), Rrel = mm(qB.R, tr(qA.R)), q = quatOf(Rrel), s = len([q[1], q[2], q[3]]);
        const Ru = s < 1e-9 ? I3 : rotAxis(mul([q[1], q[2], q[3]], 1 / s), 2 * atan2(s, q[0]) * smooth(u));
        return Object.assign({}, qA, { at: add(P, app(Ru, sub(qA.at, P))), R: mm(Ru, qA.R) });
      }
      const e = smooth(u);
      let at;
      if (pathOf === 'line') at = mix(qA.at, qB.at, e);
      else {
        const lift0 = qA.rests === 'held' ? 0 : clear + 0.2 * dist, lift1 = qB.rests === 'on' || qB.rests === 'up' ? clear + 0.2 * dist : 0;
        const P0 = qA.at, P1 = add(qA.at, mul(up, lift0)), P2 = add(qB.at, mul(up, lift1)), P3 = qB.at, w = 1 - e;
        at = add(add(mul(P0, w * w * w), mul(P1, 3 * w * w * e)), add(mul(P2, 3 * w * e * e), mul(P3, e * e * e)));
      }
      return Object.assign({}, qA, { at, R: slerp(qA.R, qB.R, ease(u, 0.1, 0.9)) });
    }
    // A thing held in the fingertips turns between the pads as it is turned, so the hand follows only part of a
    // turn about the line the grip closes along.
    const slipOf = op => o.slip ?? (op.g.kind === 'pinch' || op.g.kind === 'lateral' || op.g.kind === 'tripod' ? 0.6 : 0);
    function heldOn(T, op, inT, ctx) {
      const Rrel = mm(T.R, tr(T0.R)), q = quatOf(Rrel), aW = inT.line, tau = wrapA(2 * atan2(dot([q[1], q[2], q[3]], aW), q[0]));
      const R = mm(mm(Rrel, rotAxis(aW, -slipOf(op) * tau)), op.R), G = add(T.at, app(T.R, inT.G));
      return { R, W: sub(G, app(R, [op.f.at[0], ctx.m * op.f.at[1], op.f.at[2]])), G };
    }
    const inThing = op => {
      const l = op.f.line || [0, 0, 1];
      return { R: mm(tr(T0.R), op.R), W: app(tr(T0.R), sub(op.W, T0.at)), G: app(tr(T0.R), sub(op.G, T0.at)), line: unit(app(op.R, [l[0], c0.m * l[1], l[2]])) };
    };
    // The grip, chosen by its strain where it starts and, more, where it ends (and halfway, for a thing turned on
    // the way), so a grip that will turn the thing may start awkward and end easy.
    let best = null;
    const carryEnd = {};
    for (const op of opts0.slice(0, 160)) {
      const inT = inThing(op);
      let c1, end;
      if (carried) {
        // the best way to hold the thing where it is carried to, in the same grip
        const k = op.g.kind + ':' + op.g.width;
        if (!carryEnd[k]) {
          const Tc = Object.assign({}, T0, { rests: 'held' });
          Tc.at = o.to == null ? T0.at : placeOf(cE, o.to, T0);
          // the thing turns freely in the hand on the way, so any way round in the same grip will do
          const same = gripsFor(Tc, o).filter(g => g.kind === op.g.kind && abs(g.width - op.g.width) < 0.5);
          const oc = options(cE, Tc, Object.assign({}, o, { grips: same.length ? same : [op.g] }))[0];
          carryEnd[k] = oc ? { c: oc.c, R: oc.R, W: oc.W, arm: oc.arm } : { c: 1e6 };
        }
        end = carryEnd[k]; c1 = end.c;
      } else {
        const h = heldOn(Tend, op, inT, cE), fr = frameOf(cE, h.R), arm = bestArm(cE, cE.S, h.W, fr.X, fr.N, fr.Tt);
        c1 = arm.c + (arm.short > 0 ? 30 + 2 * arm.short * arm.short : 0);
        if (!keep || Tend.rests === 'on') c1 += 40 * sinkOf(cE, h.R, h.W, cE.H.joints(op.f.shape), Tend.surface ?? null) ** 2;
        const hm = heldOn(thingAt(0.5), op, inT, cE), frm = frameOf(cE, hm.R), armM = bestArm(cE, cE.S, hm.W, frm.X, frm.N, frm.Tt);
        c1 += 0.4 * armM.c;
        end = { R: h.R, W: h.W, arm };
      }
      const c = 0.6 * op.c + c1;
      if (!best || c < best.c) best = { c, op, inT, end };
    }
    const op = best.op, inT = best.inT, f = op.f, kind = op.g.kind, Gk = GRIPS[kind];
    const cm = [f.at[0], ctx0.m * f.at[1], f.at[2]];
    // a carried thing ends where the hand holding it ends
    if (carried) {
      const R = best.end.R, G = add(best.end.W, app(R, cm)), Rt = mm(R, tr(inT.R));
      Tend = Object.assign({}, T0, { R: Rt, at: sub(G, app(Rt, inT.G)), rests: 'held' });
    }
    const pre = fit(ctx0.H, kind, op.g.width + (2 + 0.3 * op.g.width) * ctx0.k);
    const R0 = restOf(c0, o), restShape = R0.shape;
    const back = (5 + 0.3 * op.g.width) * ctx0.k;
    // the keys the hand moves between by its joint angles, at rest, at contact, carried to its place and let go
    const kRest = keyOf(Object.assign({}, c0, { S: R0.el3 && c0.S }), R0.wr3, R0.phi, R0.frame.R);
    const kC = keyOf(c0, op.W, op.arm.phi, op.R);
    const kE = carried ? keyOf(cE, best.end.W, best.end.arm.phi, best.end.R) : null;
    function frameAt(ctx, R, W, phi, shape, phase, u, T, holding, search) {
      let arm;
      const fr = frameOf(ctx, R);
      if (search) arm = bestArm(ctx, ctx.S, W, fr.X, fr.N, fr.Tt, phi);
      else { const el = elbowAt(ctx.S, W, ctx.a, ctx.b, phi, ctx.sg); arm = { E: el.E, W: el.W, A: anglesOf(ctx.S, el.E, el.W, fr.X, fr.N, fr.Tt, ctx.right), phi, crossed: max(0, -ctx.sg * el.E[2]) }; arm.over = overOf(arm.A); }
      const r = {
        kind, width: op.g.width, shape, contact: f.at, m: ctx.m, el3: arm.E, wr3: arm.W, grip: add(arm.W, app(R, cm)), frame: { X: fr.X, T: fr.Tt, N: fr.N, R },
        wrist: { flex: r2(arm.A.flex), dev: r2(arm.A.dev), pron: r2(arm.A.pron), bend: r2(arm.A.bend) }, over: r2(arm.over), cross: r2(arm.crossed),
        phi: arm.phi, side: ctx.side, phase, u, holding,
      };
      r.reach = reachOf(ctx, W, o);
      const P = picture(r);
      r.el = P.el; r.wr = P.wr; r.angle = P.angle; r.roll = P.roll; r.gripKind = Gk.model; r.name = holding ? Gk.name : 'relaxed';
      r.arm = { el: P.el, wr: P.wr, hand: P.angle, roll: P.roll, grip: shape, gripKind: Gk.model };
      r.object = objectOut(T); r.thing = T;
      return r;
    }
    // The swivel through a lift that the thing leads is the cheapest smooth path over a grid of swivels at steps along
    // the lift, so the elbow never flips from one side of its circle to the other between two frames.
    let phiTrack = null;
    if (!carried && set > lift) {
      const n = 24, grid = [];
      for (let p = -90; p <= 180; p += 5) grid.push(p * D);
      let prev = grid.map(p => (abs(p - op.arm.phi) < 3 * D ? 0 : 1e9)), back = [];
      for (let i = 1; i <= n; i++) {
        const ctx = ctxAt(lerp(lift, set, i / n)), { R, W } = heldOn(thingAt(i / n), op, inT, ctx), fr = frameOf(ctx, R);
        const cost = grid.map(p => armCost(ctx, ctx.S, W, fr.X, fr.N, fr.Tt, p).c);
        const cur = [], bk = [];
        grid.forEach((p, j) => { let m = 1e18, mk = 0; grid.forEach((q, k) => { const c = prev[k] + 0.15 * ((p - q) / (10 * D)) ** 2; if (c < m) { m = c; mk = k; } }); cur.push(m + cost[j]); bk.push(mk); });
        prev = cur; back.push(bk);
      }
      let j = prev.indexOf(min(...prev));
      const path = [grid[j]];
      for (let i = n - 1; i >= 0; i--) { j = back[i][j]; path.unshift(grid[j]); }
      path[0] = op.arm.phi;
      phiTrack = u => { const f = clamp(u, 0, 1) * n, i = min(n - 1, Math.floor(f)); return lerp(path[i], path[i + 1], f - i); };
    }
    // a hand moved between two keys by its joint angles, the wrist along a path, the swivel eased
    const between2 = (ctx, A, B, W, u) => { const phi = lerp(A.phi, B.phi, u); const el = elbowAt(ctx.S, W, ctx.a, ctx.b, phi, ctx.sg); return { R: handFrom(ctx, ctx.S, el.E, el.W, mixA(A.A, B.A, u)), phi }; };
    function at(t) {
      const ctx = ctxAt(t);
      // The reach runs from the rest along a bow out to the hand's side to a point short of the thing along the way
      // the hand comes in, then in. The hand turns on the way and opens widest at three quarters of the reach.
      if (!held0 && t < contact) {
        const u = seg(t, t0, contact), v = ease(u, 0, 0.78), w = ease(u, 0.72, 1);
        // short of the thing along the way the hand comes in, but never out of reach
        let Wp = sub(op.W, mul(op.a, back));
        const L = (ctx.a + ctx.b) * 0.96, dp = len(sub(Wp, ctx.S));
        if (dp > L) Wp = mix(op.W, Wp, clamp((L - len(sub(op.W, ctx.S))) / max(1e-6, dp - len(sub(op.W, ctx.S))), 0, 1));
        let W = mix(kRest.W, Wp, v);
        W = add(W, [0, 0, ctx.sg * 5 * ctx.k * sin(PI * v)]);
        W = mix(W, op.W, w);
        const h = between2(ctx, kRest, kC, W, ease(u, 0, 0.85));
        const shape = u < 0.75 ? mixShape(restShape, pre.shape, smooth(u / 0.75)) : mixShape(pre.shape, f.shape, ease(u, 0.75, 1));
        return frameAt(ctx, h.R, W, h.phi, shape, 'reach', u, T0, false, false);
      }
      if (t < release || (keep && t >= release)) {
        const ph = t < lift ? 'grasp' : t < set ? (o.put ? 'lower' : 'lift') : keep ? 'carry' : 'set';
        const u = t < lift ? seg(t, contact, lift) : t < set ? seg(t, lift, set) : seg(t, set, release);
        if (carried && t >= lift) {
          // Carried, the wrist goes up clear of the surface and over to its place, the hand turning by its joints and
          // the thing riding in it.
          const e = t < set ? smooth(seg(t, lift, set)) : 1, lift0 = T0.rests === 'held' ? 0 : clear;
          const P0 = op.W, P1 = add(op.W, mul(up, lift0)), P3 = kE.W, P2 = add(P3, mul(up, 0)), w = 1 - e;
          const W = add(add(mul(P0, w * w * w), mul(P1, 3 * w * w * e)), add(mul(P2, 3 * w * e * e), mul(P3, e * e * e)));
          const h = between2(Object.assign({}, ctx, { S: ctx.S }), kC, kE, W, e);
          const G = add(W, app(h.R, cm)), Rt = mm(h.R, tr(inT.R)), T = Object.assign({}, T0, { R: Rt, at: sub(G, app(Rt, inT.G)) });
          return frameAt(ctx, h.R, W, h.phi, f.shape, ph, u, T, true, false);
        }
        const T = t < lift ? T0 : t < set ? thingAt(seg(t, lift, set)) : Tend;
        const { R, W } = heldOn(T, op, inT, ctx);
        if (phiTrack) return frameAt(ctx, R, W, phiTrack(t < lift ? 0 : seg(t, lift, set)), f.shape, ph, u, T, true, false);
        const near = lerp(op.arm.phi, best.end.arm.phi, t < lift ? 0 : t < set ? smooth(seg(t, lift, set)) : 1);
        return frameAt(ctx, R, W, near, f.shape, ph, u, T, true, true);
      }
      // letting go, the fingers open and the hand backs off along its approach, then hangs again
      const u = seg(t, release, t4), hE = carried ? { R: kE.R, W: kE.W } : heldOn(Tend, op, inT, ctx), aE = app(mm(hE.R, tr(op.R)), op.a);
      const kS = keyOf(ctx, hE.W, carried ? kE.phi : phiTrack ? phiTrack(1) : best.end.arm.phi, hE.R);
      const off = sub(hE.W, mul(aE, back)), v = ease(u, 0, 0.35), w = ease(u, 0.3, 1);
      let W = mix(hE.W, off, v);
      W = mix(W, kRest.W, w);
      W = add(W, [0, 0, ctx.sg * 4 * ctx.k * sin(PI * w)]);
      const h = between2(ctx, kS, kRest, W, w);
      const shape = u < 0.3 ? mixShape(f.shape, pre.shape, smooth(u / 0.3)) : mixShape(pre.shape, restShape, ease(u, 0.3, 1));
      return frameAt(ctx, h.R, W, h.phi, shape, u < 0.35 ? 'release' : 'withdraw', u, Tend, false, false);
    }
    const times = { start: t0, contact, lift, set, release, end: t4 };
    // the telling moments, hands on it, halfway, where it ends, and let go
    const keys = () => [contact, (lift + set) / 2, set].concat(keep ? [] : [release]).map(t => Object.assign({ t }, at(t)));
    return Object.assign({ at, keys, kind, grip: op.g, inThing: inT, from: T0, to: Tend }, times);
  }
  // A pick runs start, contact, lift and end, the thing held at the end in o.to (a place or a pose).
  const pick = o => plan(Object.assign({}, o, { set: o.set ?? o.end, release: undefined, keep: true }));
  // A put runs start, lower, set, release and end, from a carry to o.to, let go and back to rest. From a place (o.from
  // 'chest', 'waist', 'side' or 'look') it is a pick from o.to run backward, so the hold it starts in is as easy as
  // the one a pick would end in. From a pose in o.object the hand rides on the thing all the way down.
  const NAMES = { reach: 'withdraw', grasp: 'release', lift: 'lower', carry: 'carry' };
  function put(o) {
    const t0 = o.start ?? 0, t4 = o.end ?? 1, R = t => t0 + t4 - t;
    const lower = o.lower ?? lerp(t0, t4, 0.15), set = o.set ?? lerp(t0, t4, 0.55), release = o.release ?? lerp(t0, t4, 0.65);
    if (typeof o.from !== 'string') return plan(Object.assign({}, o, { put: true, held: true, contact: t0, lift: lower, set, release, letGo: true }));
    const to = o.to || {}, object = Object.assign({}, o.object || {}, { at: to.at || (o.object || {}).at, turn: to.turn ?? (o.object || {}).turn, rot: to.rot, rests: to.rests || 'on', surface: to.surface ?? (o.object || {}).surface });
    const P = pick(Object.assign({}, o, { object, to: o.from, from: undefined, start: t0, contact: R(release), lift: R(set), set: R(lower), end: t4 }));
    const at = t => { const F = P.at(R(t)); F.phase = NAMES[F.phase] || F.phase; F.u = 1 - F.u; F.holding = F.phase !== 'withdraw'; if (F.phase === 'release') F.holding = F.u < 0.5; return F; };
    const keys = () => [lower, (lower + set) / 2, set, release].map(t => Object.assign({ t }, at(t)));
    return Object.assign({}, P, { at, keys, start: t0, lower, set, release, end: t4, from: P.to, to: P.from });
  }

  // ---------- checking ----------
  // a frame's hands, whether it has one or two
  const handsIn = F => (F.hands && !Array.isArray(F.hands) ? Object.values(F.hands) : F.wr3 ? [F] : []);
  // The worst of a frame, with over (degrees past a joint's limit), cross (how far an elbow crosses the body's middle),
  // miss (how far the drawn hand's grip lies from the thing's grip point in the picture, while holding), reach (how
  // far short of its wrist an arm falls), face (how far a hand sits inside the face's circle in the picture) and
  // apart (how far a working hand and a holding hand are closer than o.apart in the picture)
  function frameCheck(F, o = {}) {
    const r = { over: 0, cross: 0, miss: 0, reach: 0, face: 0, apart: 0 };
    for (const h of handsIn(F)) {
      r.over = max(r.over, h.over || 0);
      r.cross = max(r.cross, h.cross || 0);
      if (h.reach) r.reach = max(r.reach, h.reach.short || 0);
      if (h.holding !== false && h.contact && h.grip) {
        // the grip point of the hand as it is drawn, from the 2D wrist, angle and roll and the hand's contact point
        const Xi = [cos(h.angle), sin(h.angle), 0], side = [sin(h.angle), -cos(h.angle), 0], Nd = add(mul([0, 0, 1], cos(h.roll)), mul(side, sin(h.roll))), Td = cross(Nd, Xi);
        const c = h.contact, g = add(add(mul(Xi, c[0]), mul(Td, h.m * c[1])), mul(Nd, c[2]));
        r.miss = max(r.miss, hypot(h.wr[0] + g[0] - h.grip[0], h.wr[1] + g[1] - h.grip[1]));
      }
      if (o.body) {
        const B = body(o.body), hd = B.headR - hypot(h.wr[0] - B.head[0], h.wr[1] - B.head[1]);
        r.face = max(r.face, hd);
      }
    }
    if (F.link && o.apart) r.apart = max(0, o.apart - hypot(F.link[0][0] - F.link[1][0], F.link[0][1] - F.link[1][1]));
    return r;
  }
  function check(src, o = {}) {
    let frames;
    if (Array.isArray(src)) frames = src;
    else if (src && src.at && src.start != null) { const n = o.n ?? 80; frames = Array.from({ length: n + 1 }, (_, i) => src.at(src.start + (src.end - src.start) * i / n)); }
    else frames = [src];
    const out = { over: 0, cross: 0, miss: 0, reach: 0, face: 0, apart: 0, pop: 0, frames: frames.length };
    let prev = null;
    for (const F of frames) {
      const r = frameCheck(F, o);
      for (const k of Object.keys(r)) out[k] = max(out[k], r[k]);
      const hs = handsIn(F);
      if (prev) hs.forEach((h, i) => { if (prev[i]) out.pop = max(out.pop, hypot(h.wr[0] - prev[i].wr[0], h.wr[1] - prev[i].wr[1])); });
      prev = hs;
    }
    for (const k of Object.keys(out)) if (k !== 'frames') out[k] = r2(out[k]);
    return out;
  }
  // a frame's hand in the world, its joints placed at the 3D wrist, for drawing a hand in the round
  function joints(h, o = {}) {
    const H = handOf(o.hand, h.k || 1), J = H.joints(h.shape), R = h.frame.R, W = h.wr3, m = h.m;
    const P = q => add(W, app(R, [q[0], m * q[1], q[2]]));
    const palm = [[0, -2.75, 0], [7.2, -3.55, 0], [8.6, -2.2, 0], [8.9, 0.5, 0], [8.6, 2.9, 0], [5.2, 3.55, 0], [0.6, 3.1, 0]].map(q => P(q.map(v => v * (H.size))));
    return { palm, fingers: J.fingers.map(f => ({ pts: f.pts.map(P), r: f.r })), thumb: { pts: J.thumb.pts.map(P), r: J.thumb.r }, wrist: W };
  }

  return { solve, explain, pick, put, plan, hold, rest, task, check, body, joints, picture, fit: (kind, gap, hand) => fit(handOf(hand), kind, gap), measure: (kind, shape, hand) => measure(handOf(hand), kind, shape), skelJoints, mixShape, THINGS, SHAPES, GRIPS };
});
