// Typing: two hands on a laptop or desk keyboard and its trackpad, posed from the keys they press. Hands posed by
// eye float over a keyboard with their fingers splayed, or lie with their backs flat to the camera. Here each hand is
// a skeleton in the round, palm down with its thumb side a little raised, its wrist level with the keys or just
// above, and every finger is solved onto its key so the fingertip lands on the key top and goes down with it.
//
// Units are centimetres. The frame is the picture's, x forward the way the typist faces, y down and z toward the
// viewer, so the typist's right side is +z and the right hand is the near one. Typists face +x. Joint angles are in
// degrees, in the shape Hand2D and Grasp take, { fingers: [[mcp, pip, dip, spread] x4], thumb: { oppose, flex, abd } }.
// A hand's own frame is the skeleton's, x from the wrist to the fingertips, y toward the thumb and z out of its back.
//
//   const K = Typing.keyboard({ kind: 'laptop', home: [52, -81.5, 0] });
//   const T = Typing.plan({ keyboard: K, shoulders: { r: [12, -135, 17], l: [15, -136, -17] }, origin: [0, 0] }, [
//     { t: 1, type: 'npm test' }, { t: 3.2, enter: 'flourish' }, { t: 4, end: 6, hover: 3 },
//     { t: 7, end: 10, pad: [{ t: 8, to: [0.7, 0.4] }, { t: 9, click: true }] }]);
//   const F = T.at(t);   // F.arms.r = { el, wr, hand, roll, grip } for Figure2D, F.hands.r for everything else
//
//   Typing.keyboard(o)   a keyboard's keys, trackpad and palm rest. o: { kind ('laptop' or 'desk'), home (the top
//     of the home row on the line between G and H, [x, y, z]), pitch (key to key), travel (how far a key goes
//     down), slope (how much higher each row back is), deck (how far below the key tops the palm rest is), pad
//     ({ at, size } or false) }. It returns { keys, list, pad, deck, front, back, left, right, key(name) }.
//   Typing.plan(o, moves)   a performance. o: { keyboard, shoulders ({ r, l } as picture points with their depth,
//     [x, y, z], or a function of t), arm ([upper, fore]), hand, view, origin (the figure's feet in the picture, so
//     arms come back in its own frame), rest, seed }. Each move is { t, ... } with one of these.
//       { type: 'npm test', at: [times] | rate }   types a string, a key on each time of at (the music's onsets) or
//         at rate keys a second with a typist's unevenness. {enter}, {bksp}, {tab}, {esc}, {left} and the other
//         arrows, and chords like {cmd+s}, go in braces. Capitals hold shift with the other hand's little finger.
//       { burst: n, at | rate, end }   n plausible keys, or one on each time of at between t and end.
//       { enter: 'pinky' | 'flourish', cmd: 'left' | 'right' }   Enter lands at t. The pinky reaches over and
//         presses it. The flourish lifts the whole hand, cocks it, holds a moment and drops it onto the key, bouncing
//         off after. cmd holds Command with that thumb from a moment before to a moment after.
//       { hover: h, end, hands }   the hands lift off the keys h centimetres to think, and come back down at end.
//       { palms: true, end }   the heels of the hands come down onto the palm rest, the fingers still on the keys.
//       { pad: steps, end, from, hand }   the right hand (or o.hand 'l') goes down to the trackpad and back at end.
//         Steps are { t, to: [u, v] } (glide there by t), { t, tap: true } and { t, click: true | 'thumb' }. A pad
//         point is [u, v], u across from left to right and v from the far edge to the near one, both 0 to 1.
//     Moves blend in and out over o.over seconds (hover, palms, pad), and between them the hands rest on the home
//     row. plan returns { at, strokes, keyboard, picture, start, end }, each stroke { t, key, char, side, f } with t
//     when the key bottoms out. at(t) gives { hands, arms, pressed, phase }.
//   Typing.check(plan, o)   the worst numbers over o.from to o.to. fingertip is how far a fingertip that should touch
//     a key or the trackpad is off its surface, and offkey how far it lands outside the key. stray is how far a finger
//     that shouldn't press sinks below the key tops, deck how far a palm sinks into the palm rest, reach how far an arm
//     falls short and over how many degrees a joint passes its limit. pop, snap and strain only describe, as the
//     largest jump of a wrist and of any joint between frames (at 30 a second) and the wrist's extension past a
//     comfortable 25 degrees.
//   Typing.lean(o)   the forward lean that brings the forearms to o.slope degrees (20, sloping gently down from the
//     elbow), for a figure whose shoulders are o.shoulders(lean). Standing at a low desk takes a deep lean.
//
// A hand is { wr, el, sh (picture points), wr3, el3, sh3, angle, roll, shape, tips, tips3, touch, on, joints, ext,
// wrist, over, reach }. angle is the hand's direction in the picture and roll its turn about its length, 0 showing
// the back of the hand, PI / 2 the back up and PI the palm, as Hand2D draws it. tips are where each fingertip meets
// what it touches, the thumb last, as drawn in the picture, tips3 the same in the round, touch whether each should
// be touching, on the key it is on. joints has every bone in the round, for drawing a hand from any side.
//
// The posture rules come from ergonomics studies of typists and from watching hands on laptops.
//   The wrists float level with the key tops or a little above (2.4 cm to the joint), never high in the air, and
//   are extended about 20 degrees (Simoneau and Marklin measured 17 right, 21 left), so the knuckles are the hand's
//   highest point and the fingers curve down onto the keys, the middle finger most and the little finger nearly
//   straight. The forearm turns about 65 degrees from thumb up rather than the full 90, so the thumb side is raised
//   and the thumb hangs over the space bar. The forearms slope gently down from elbows that hang near the body.
//   A keystroke lifts the fingertip about 6 mm, strikes down ballistically and presses the key through its travel
//   and the pad of the finger (laptops 2 mm, desk keyboards 4 mm), holds 70 ms and lifts off. The neighbours lift a
//   little with it, the ring and little finger most. A key past a finger's reach shifts the whole hand toward it,
//   as Enter, Backspace, the number row and the arrows do. On a trackpad the index finger lies flatter and glides,
//   the others curl loosely, and a click presses the finger and dips the wrist, or the thumb presses the bottom.
//   In pure profile the far hand sits behind the near one, a little further along by view.far, and its wrist a
//   little higher as the left wrist is more extended. view.far shifts in x only, so both hands' fingertips stay on
//   a keyboard drawn as a flat slab.
//
// The hand model: o.hand { size (1 for a man's hand), joints (the model's own (shape) => { fingers: [{ pts, r }],
// thumb: { pts, r } } in its frame, as Grasp takes) }. Without joints it is the adult man's skeleton Hand2D and
// Grasp draw. The fingers are solved for this model's bones, measured from it straight. Hands are solved as a true
// right and left hand, the right one mirroring the skeleton's y, as Hand2D draws them.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Typing = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const { sin, cos, atan2, hypot, sqrt, abs, max, min, PI } = Math;
  const D = PI / 180;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, u) => a + (b - a) * u;
  const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  const seg = (t, a, b) => (b > a ? clamp((t - a) / (b - a), 0, 1) : t >= b ? 1 : 0);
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
  const hash = n => { const v = sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  // v turned about a unit axis by a
  const turn = (v, ax, a) => {
    const c = cos(a), s = sin(a), d = dot(ax, v), cr = cross(ax, v);
    return [v[0] * c + cr[0] * s + ax[0] * d * (1 - c), v[1] * c + cr[1] * s + ax[1] * d * (1 - c), v[2] * c + cr[2] * s + ax[2] * d * (1 - c)];
  };

  // ---------- the hand ----------
  // An adult man's hand, the one Hand2D draws and Grasp fits, as each finger's knuckle on the palm, its three bones
  // and thickness, and the thumb's root and bones, in centimetres in the hand's own frame
  const SKEL = {
    fingers: [
      { base: [8.4, 2.35, 0.2], len: [4.4, 2.6, 2.15], r: 0.98, splay: 4 },
      { base: [8.75, 0.55, 0.3], len: [4.9, 3.0, 2.3], r: 1.0, splay: 0 },
      { base: [8.35, -1.25, 0.2], len: [4.55, 2.85, 2.2], r: 0.95, splay: -4 },
      { base: [7.45, -2.85, 0.0], len: [3.6, 2.15, 1.95], r: 0.84, splay: -9 },
    ],
    thumb: { base: [1.5, 2.6, -0.7], len: [4.3, 3.1, 2.6], r: 1.15 },
  };
  // the palm's outline, on its back and its palm side, the thumb's mound below
  const PALM = [[0, -2.75], [3.4, -3.5], [7.2, -3.55], [8.6, -2.2], [9.0, 0.5], [8.6, 2.9], [5.2, 3.55], [2.6, 3.9], [0.6, 3.1]];
  const PALMPTS = PALM.map(([x, y]) => [x, y, 1.05 - 0.05 * x]).concat(PALM.map(([x, y]) => [x, y, -1.25 + (y > 2 && x < 5 ? -0.6 : 0)]));
  // the end joint bends with the middle one, about two thirds as far, as tendons couple them
  const DIP = 0.7;
  const ZERO = { fingers: [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], thumb: { oppose: 0, flex: [0, 0, 0], abd: 25 } };
  // shapes the hands relax into, hanging loose in the air and tucked under the palm beside a finger on the trackpad
  const SHAPES = {
    rest: { fingers: [[16, 26, 12, 3], [20, 32, 14, 0], [24, 38, 16, -3], [28, 42, 18, -5]], thumb: { oppose: 25, flex: [10, 14, 12], abd: 22 } },
    loose: { fingers: [[30, 50, 30, 2], [62, 84, 46, 0], [68, 88, 46, -3], [72, 86, 44, -6]], thumb: { oppose: 30, flex: [10, 16, 12], abd: 24 } },
  };
  const mixShape = (a, b, u) => ({
    fingers: a.fingers.map((f, i) => f.map((v, j) => lerp(v, b.fingers[i][j], u))),
    thumb: { oppose: lerp(a.thumb.oppose, b.thumb.oppose, u), abd: lerp(a.thumb.abd, b.thumb.abd, u), flex: a.thumb.flex.map((v, j) => lerp(v, b.thumb.flex[j], u)) },
  });
  // The posed joints in the hand's frame, bent as a joint-angle hand bends them. Each finger leaves its knuckle along
  // x, spread about the back's normal, and bends toward the palm at each joint. The thumb leaves the heel of the palm
  // angled toward the fingers, swings across the palm and bends.
  function skelJoints(p, k = 1) {
    const fingers = SKEL.fingers.map((F, i) => {
      const [mcp, pip, dip, spread] = p.fingers[i];
      let dir = turn([1, 0, 0], [0, 0, 1], (F.splay + spread) * D);
      const side = unit(cross([0, 0, 1], dir));
      let pos = mul(F.base, k); const pts = [pos];
      [mcp, pip, dip].forEach((a, j) => { dir = turn(dir, side, a * D); pos = add(pos, mul(dir, F.len[j] * k)); pts.push(pos); });
      return { pts, r: F.r * k };
    });
    return { fingers, thumb: thumbJoints(p.thumb, k) };
  }
  function thumbJoints(T, k = 1) {
    let dir = unit([0.62, 0.72, -0.3]);
    dir = turn(dir, [0, 0, 1], -T.abd * D + 25 * D);
    dir = turn(dir, [1, 0, 0], -T.oppose * D);
    let up = unit(cross(dir, [1, 0, 0])); if (up[2] < 0) up = mul(up, -1);
    up = turn(up, dir, -T.oppose * 0.8 * D);
    const side = unit(cross(up, dir));
    let pos = mul(SKEL.thumb.base, k); const pts = [pos];
    T.flex.forEach((a, j) => { const b = (j > 0 ? a : a * 0.5) * D; dir = turn(dir, side, b); pos = add(pos, mul(dir, SKEL.thumb.len[j] * k)); pts.push(pos); });
    return { pts, r: SKEL.thumb.r * k };
  }
  // The hand model and its bones, measured from the model held straight. Each finger's knuckle, the way it points,
  // its bones' lengths and its thickness come from it, so the fingers are solved for the hand that is drawn.
  function handOf(h = {}) {
    const size = h.size ?? 1, own = !!h.joints, joints = h.joints || (p => skelJoints(p, size));
    const J = joints(ZERO);
    const fingers = J.fingers.map(f => {
      const d = sub(f.pts[1], f.pts[0]);
      return { base: f.pts[0], len: [0, 1, 2].map(j => len(sub(f.pts[j + 1], f.pts[j]))), splay: atan2(d[1], d[0]) / D, r: f.r };
    });
    const thumb = own ? (T => joints({ fingers: ZERO.fingers, thumb: T }).thumb) : (T => thumbJoints(T, size));
    return { size, joints, fingers, thumb, tipR: J.fingers.map(f => f.r * 0.68).concat([J.thumb.r * 0.68]) };
  }

  // a hand's frame from its wrist W, the angle its length points in the picture (a, y down), its roll r about its length
  // (0 the back toward the viewer, PI / 2 the back up), and m, -1 for a right hand, which mirrors the skeleton's y
  function frameOf(W, a, r, m, k) {
    const X = [cos(a), sin(a), 0], side = [sin(a), -cos(a), 0];
    const N = add(mul([0, 0, 1], cos(r)), mul(side, sin(r))), T = cross(N, X);
    const P = q => add(W, add(add(mul(X, q[0]), mul(T, m * q[1])), mul(N, q[2])));
    const Q = p => { const d = sub(p, W); return [dot(d, X), m * dot(d, T), dot(d, N)]; };
    return { W, a, r, m, k, X, T, N, P, Q };
  }
  // A finger whose tip end lands on q, in the hand's frame. It turns in the palm's plane to face q, then bends at its
  // middle joint (the end joint following) until it is long enough, and at its knuckle to aim. It returns [mcp, pip,
  // dip, spread] and how far the tip falls short of q.
  function solveFinger(F, q, c = DIP) {
    const d = sub(q, F.base), th = atan2(d[1], d[0]), spread = clamp(th / D - F.splay, -24, 24), t2 = (F.splay + spread) * D;
    const u = d[0] * cos(t2) + d[1] * sin(t2), v = -d[2], dist = hypot(u, v);
    const [l1, l2, l3] = F.len, PM = 105 * D;
    const tip = s => [l1 + l2 * cos(s) + l3 * cos(s * (1 + c)), l2 * sin(s) + l3 * sin(s * (1 + c))];
    const R = s => hypot(...tip(s));
    let s;
    if (dist >= R(0)) s = 0;
    else if (dist <= R(PM)) s = PM;
    else { let lo = 0, hi = PM; for (let n = 0; n < 30; n++) { const m = (lo + hi) / 2; if (R(m) > dist) lo = m; else hi = m; } s = (lo + hi) / 2; }
    const [tx, ty] = tip(s), mcp = clamp(atan2(v, u) - atan2(ty, tx), -30 * D, 95 * D);
    // what it misses by, along its reach and to the side when its spread is at its limit
    const off = abs(-d[0] * sin(t2) + d[1] * cos(t2));
    return { angles: [mcp / D, s / D, (c * s) / D, spread], short: hypot(max(0, dist - R(s)), off) };
  }

  // ---------- keyboards ----------
  // An ANSI keyboard with a laptop's bottom row. Each key has its labels (unshifted then shifted), its width in keys
  // and the finger that types it, l or r and 0 index, 1 middle, 2 ring, 3 little finger, 4 thumb. Row 0 is home.
  const ROWS = [
    [2, [['`~', 1, 'l3'], ['1!', 1, 'l3'], ['2@', 1, 'l2'], ['3#', 1, 'l1'], ['4$', 1, 'l0'], ['5%', 1, 'l0'], ['6^', 1, 'r0'], ['7&', 1, 'r0'],
      ['8*', 1, 'r1'], ['9(', 1, 'r2'], ['0)', 1, 'r3'], ['-_', 1, 'r3'], ['=+', 1, 'r3'], ['backspace', 2, 'r3']]],
    [1, [['tab', 1.5, 'l3'], ['qQ', 1, 'l3'], ['wW', 1, 'l2'], ['eE', 1, 'l1'], ['rR', 1, 'l0'], ['tT', 1, 'l0'], ['yY', 1, 'r0'], ['uU', 1, 'r0'],
      ['iI', 1, 'r1'], ['oO', 1, 'r2'], ['pP', 1, 'r3'], ['[{', 1, 'r3'], [']}', 1, 'r3'], ['\\|', 1.5, 'r3']]],
    [0, [['caps', 1.75, 'l3'], ['aA', 1, 'l3'], ['sS', 1, 'l2'], ['dD', 1, 'l1'], ['fF', 1, 'l0'], ['gG', 1, 'l0'], ['hH', 1, 'r0'], ['jJ', 1, 'r0'],
      ['kK', 1, 'r1'], ['lL', 1, 'r2'], [';:', 1, 'r3'], ["'\"", 1, 'r3'], ['enter', 2.25, 'r3']]],
    [-1, [['shift', 2.25, 'l3'], ['zZ', 1, 'l3'], ['xX', 1, 'l2'], ['cC', 1, 'l1'], ['vV', 1, 'l0'], ['bB', 1, 'l0'], ['nN', 1, 'r0'], ['mM', 1, 'r0'],
      [',<', 1, 'r1'], ['.>', 1, 'r2'], ['/?', 1, 'r3'], ['rshift', 2.75, 'r3']]],
    [3, [['esc', 1.5, 'l3']]],
    [-2, [['fn', 1, 'l3'], ['ctrl', 1, 'l3'], ['alt', 1, 'l3'], ['cmd', 1.25, 'l4'], ['space', 5, 'r4'], ['rcmd', 1.25, 'r4'], ['ralt', 1.5, 'r4'],
      ['left', 1, 'r0'], ['updown', 1, 'r1'], ['right', 1, 'r2']]],
  ];
  // each finger's home key, and the keys a thumb hovers over
  const HOME = { l: ['f', 'd', 's', 'a', 'space'], r: ['j', 'k', 'l', ';', 'space'] };
  const MID = 6.75;
  function keyboard(o = {}) {
    const kind = o.kind || 'laptop', desk = kind === 'desk';
    const pitch = o.pitch ?? (desk ? 1.905 : 1.85), away = o.away ?? 1;
    const home = flat3(o.home || [0, 0, 0]), slope = o.slope ?? (desk ? 0.2 : 0), travel = o.travel ?? (desk ? 0.38 : 0.12);
    const keys = {}, list = [], chars = {};
    const place = (name, row, c0, w, f, labels, hx = 0.42) => {
      const k = { name, row, x: home[0] + away * row * pitch, y: home[1] - slope * row, z: home[2] + (c0 + w / 2 - MID) * pitch,
        hx: hx * pitch, hz: w * pitch / 2 - 0.06 * pitch, side: f[0], finger: +f[1], labels };
      keys[name] = k; list.push(k);
      return k;
    };
    for (const [row, ks] of ROWS) {
      let c = 0;
      for (const [lab, w, f] of ks) {
        // the arrow keys up and down share a key's place, each half as deep, and the function row's keys are short
        if (lab === 'updown') { for (const [nm, dr] of [['up', 0.25], ['down', -0.25]]) place(nm, row + dr, c, w, f, null, 0.2); }
        else if (row === 3) place(lab, row - 0.2, c, w, f, null, 0.25);
        else if (lab.length === 2 && lab !== 'fn') { const k = place(lab[0], row, c, w, f, lab); chars[lab[0]] = { key: k.name }; chars[lab[1]] = { key: k.name, shift: true }; }
        else place(lab, row, c, w, f, null);
        c += w;
      }
    }
    for (const ch of 'abcdefghijklmnopqrstuvwxyz') chars[ch.toUpperCase()] = { key: ch, shift: true };
    Object.assign(chars, { ' ': { key: 'space' }, '\n': { key: 'enter' }, '\t': { key: 'tab' }, '\b': { key: 'backspace' } });
    const deckY = home[1] + (o.deck ?? (desk ? 3 : 0.05));
    // the trackpad, centred a little right of the space bar's middle, its far edge a little in front of the space row
    let pad = null;
    if (o.pad !== false && (!desk || o.pad)) {
      const P = o.pad || {}, size = P.size || [8, 12.5], gap = P.gap ?? 1.2;
      const at = P.at ? flat3(P.at) : [home[0] - away * (2.5 * pitch + gap + size[0] / 2), deckY, home[2] + 0.75 * pitch];
      pad = { at, size, y: at[1], point: ([u, v]) => [at[0] + away * size[0] * (0.5 - v), at[1], at[2] + size[1] * (u - 0.5)] };
    }
    const rowX = r => home[0] + away * r * pitch;
    const front = pad ? pad.at[0] - away * (size => size / 2 + 1.6)(pad.size[0]) : rowX(-2.5) - away * 1.5;
    return { kind, pitch, away, home, slope, travel, keys, list, chars, pad, deck: deckY, front, back: rowX(2.5) + away * 2.4,
      left: home[2] - (MID + 0.6) * pitch, right: home[2] + (15 - MID + 0.6) * pitch, key: n => keys[n] };
  }
  // the lowest point of a finger in the world, over all its bones and their thickness
  function lowOf(c) {
    let best = null;
    for (let j = 0; j < 3; j++) for (let s = 0; s <= 2; s++) {
      const u = s / 2, p = mix(c.pts[j], c.pts[j + 1], u), rr = c.r * lerp([1, 0.9, 0.82][j], [0.9, 0.82, 0.68][j], u), y = p[1] + rr;
      if (!best || y > best[1]) best = [p[0], y, p[2]];
    }
    return best;
  }
  // the height of what lies under a point, the key tops over the keys and the deck or the desk elsewhere
  function surfaceAt(K, p) {
    const row = (p[0] - K.home[0]) * K.away / K.pitch;
    return row > -2.5 && row < 2.5 && p[2] > K.left + 0.6 * K.pitch && p[2] < K.right - 0.6 * K.pitch ? K.home[1] - K.slope * Math.round(row) : K.deck;
  }
  // the top of a key at a point on it, and how far a point lies outside a key's top in x and z
  const keyTop = K => [K.x, K.y, K.z];
  const outside = (K, p) => hypot(max(0, abs(p[0] - K.x) - K.hx), max(0, abs(p[2] - K.z) - K.hz));

  // ---------- typing a string ----------
  const NAMED = { enter: 'enter', return: 'enter', bksp: 'backspace', backspace: 'backspace', tab: 'tab', esc: 'esc', left: 'left', right: 'right', up: 'up',
    down: 'down', space: 'space', cmd: 'cmd', shift: 'shift', ctrl: 'ctrl', alt: 'alt' };
  // a string as keystrokes: [{ key, shift, mods }], with {name} and chords like {cmd+s} in braces
  function parse(K, text) {
    const out = [];
    for (let i = 0; i < text.length; i++) {
      if (text[i] === '{') {
        const j = text.indexOf('}', i);
        if (j > i) {
          const parts = text.slice(i + 1, j).toLowerCase().split('+'), main = parts.pop(), mods = parts.map(p => NAMED[p] || p);
          const name = NAMED[main] || (K.chars[main] ? K.chars[main].key : main);
          if (K.keys[name]) out.push({ key: name, mods, char: '' });
          i = j; continue;
        }
      }
      const c = K.chars[text[i]];
      if (c) out.push({ key: c.key, shift: !!c.shift, mods: [], char: text[i] });
    }
    return out;
  }
  // a run of plausible keys, letters by how often English uses them, with a space every few
  const FREQ = 'eeeeeeeeeeeettttttttaaaaaaaaoooooooiiiiiiinnnnnnnsssssshhhhhhrrrrrrddddllllccuummwwffggyyppbbvkjxqz';
  function burstText(n, seed) {
    let s = '', w = 0, next = 3 + Math.floor(hash(seed) * 5);
    for (let i = 0; i < n; i++) {
      if (w >= next) { s += ' '; w = 0; next = 2 + Math.floor(hash(seed + i * 3.1) * 6); continue; }
      s += FREQ[Math.floor(hash(seed * 1.7 + i * 7.3) * FREQ.length)]; w++;
    }
    return s;
  }

  // ---------- one plan ----------
  // The resting posture's numbers. They are the wrist joint's height over the key tops, the hand's slope (the knuckles
  // above the wrist), the angle each fingertip's last bone meets its key at (0 ahead, 90 straight down) and about how far
  // its middle joint bends, how far the thumb side is raised from flat, the thumb's height over the space bar, and
  // the most the wrist extends before the hand tips down with the forearm. The far hand's wrist sits a little higher
  // and more extended, as the left wrist is.
  const REST = {
    laptop: { wrist: 2.4, slope: -18, attack: [62, 66, 62, 50], curl: [46, 54, 48, 24], tilt: 22, thumb: 0.6, ext: 42, far: { wrist: 0.35, slope: -3, tilt: 0 } },
    desk: { wrist: 1.8, slope: -14, attack: [62, 66, 62, 50], curl: [46, 54, 48, 24], tilt: 22, thumb: 0.6, ext: 42, far: { wrist: 0.35, slope: -3, tilt: 0 } },
  };
  // the trackpad hand, with the wrist's height over the deck, the hand's slope, the angle the index finger meets the
  // pad at and its middle joint's bend, how far the others curled loose stay clear of it, and a click's press and dip
  const PAD = { wrist: 3.3, slope: -12, attack: 34, curl: 28, clear: 0.5, press: 0.08, dip: 0.12 };
  // a keystroke's shape, with the fingertip's lift before the strike, how long the reach and strike take, how long it
  // holds the key down, how long it takes to come back, and how far it lifts as it comes off
  const STROKE = { lift: 0.6, pre: 0.13, hold: 0.07, post: 0.11, up: 0.2, contact: 0.014 };
  const FLOURISH = { lift: 7, wind: 0.42, hold: 0.12, drop: 0.08, press: 0.14, recoil: 1.6, back: 0.18, settle: 0.5, cock: 18, finger: 3 };

  function plan(o = {}, moves = []) {
    const K = o.keyboard && o.keyboard.keys ? o.keyboard : keyboard(o.keyboard || {}), H = handOf(o.hand), k = H.size;
    const [A1, A2] = o.arm || [29, 26.5];
    const rest = Object.assign({}, REST[K.kind] || REST.laptop, o.rest || {}), seed = o.seed ?? 1;
    const view = o.view || {}, far = view.far || [0.05, 0];
    const homeZ = side => (HOME[side].slice(0, 4).reduce((s, n) => s + K.keys[n].z, 0) / 4);
    const z0 = view.z0 ?? homeZ('r');
    const picture = p => [p[0] + far[0] * (z0 - p[2]), p[1] + far[1] * (z0 - p[2])];
    const unpicture = p => [p[0] - far[0] * (z0 - p[2]), p[1] - far[1] * (z0 - p[2]), p[2]];
    const origin = o.origin || [0, 0];
    const shouldersAt = typeof o.shoulders === 'function' ? o.shoulders : () => o.shoulders || { r: [K.home[0] - 40, K.home[1] - 50, 17], l: [K.home[0] - 37, K.home[1] - 51, -17] };
    const sideM = side => (side === 'r' ? -1 : 1), sg = side => (side === 'r' ? 1 : -1);
    const restOf = side => (side === 'l' ? { ...rest, wrist: rest.wrist + rest.far.wrist, slope: rest.slope + rest.far.slope, tilt: rest.tilt + rest.far.tilt } : rest);
    const rollOf = (side, tilt) => PI / 2 - sg(side) * tilt * D;

    // ---------- strokes ----------
    const strokes = [], flourishes = [], over = o.over ?? 0.35;
    const fingerOf = name => { const k2 = K.keys[name]; return { side: k2.side, f: k2.finger }; };
    function addStroke(t, name, opts = {}) {
      const K2 = K.keys[name]; if (!K2) return null;
      const f = opts.side != null ? { side: opts.side, f: opts.f } : fingerOf(name);
      const S = Object.assign({ t, key: name, side: f.side, f: f.f, depth: K.travel + 0.08 }, STROKE, opts);
      strokes.push(S);
      return S;
    }
    const pad = [], hovers = [], palms = [];
    moves.forEach((mv, mi) => {
      if (mv.type != null || mv.burst != null) {
        const text = mv.type != null ? String(mv.type) : burstText(mv.burst === true ? 64 : mv.burst, seed + mi * 13.7);
        const ks = parse(K, text);
        let times;
        if (mv.at) {
          const at = mv.at.filter(x => x >= mv.t - 1e-6 && (mv.end == null || x <= mv.end + 1e-6));
          const gaps = at.slice(1).map((x, i) => x - at[i]).sort((a, b) => a - b), dt = gaps.length ? gaps[gaps.length >> 1] : 0.2;
          times = ks.map((_, i) => (i < at.length ? at[i] : at[at.length - 1] + (i - at.length + 1) * dt));
        } else {
          const rate = mv.rate ?? 6;
          times = []; let t = mv.t;
          ks.forEach((s, i) => {
            times.push(t);
            const nx = ks[i + 1]; if (!nx) return;
            const same = K.keys[nx.key].side === K.keys[s.key].side;
            t += (1 / rate) * (0.72 + 0.56 * hash(seed * 3.3 + mi * 7.1 + i * 1.37)) * (s.key === 'space' ? 1.25 : 1) * (same ? 1.1 : 0.9);
          });
        }
        ks.forEach((s, i) => {
          const t = times[i]; if (mv.end != null && t > mv.end + 1e-6) return;
          const main = K.keys[s.key];
          const side = main.finger === 4 ? (s.key === 'space' ? 'r' : main.side) : main.side;
          // each stroke keeps the character it types, so a film can print the text as it is typed
          addStroke(t, s.key, Object.assign({ char: s.char }, main.finger === 4 ? { side, f: 4, lift: 0.35, hold: 0.05, post: 0.08 } : {}));
          // shift and modifiers are held by the other hand, from just before to just after
          const mods = (s.shift ? ['shift'] : []).concat(s.mods || []);
          for (const md of mods) {
            const other = side === 'r' ? 'l' : 'r';
            const name = md === 'shift' ? (other === 'l' ? 'shift' : 'rshift') : md === 'cmd' ? (other === 'l' ? 'cmd' : 'rcmd') : md === 'alt' ? (other === 'l' ? 'alt' : 'ralt') : md;
            const hand = K.keys[name]; if (!hand) continue;
            addStroke(t - 0.1, name, { side: hand.side, f: hand.finger, hold: 0.18, pre: 0.12, post: 0.12, lift: 0.3 });
          }
        });
      } else if (mv.enter) {
        const style = mv.enter === true ? 'pinky' : mv.enter, cmd = mv.cmd;
        if (cmd) {
          const name = cmd === 'right' ? 'rcmd' : 'cmd';
          addStroke(mv.t - 0.06, name, { side: cmd === 'right' ? 'r' : 'l', f: 4, hold: 0.22, pre: 0.2, post: 0.16, lift: 0.3 });
        }
        if (style === 'flourish') flourishes.push(Object.assign({ t: mv.t, key: 'enter' }, FLOURISH, mv.flourish || {}, mv.finger != null ? { finger: mv.finger } : {}));
        else addStroke(mv.t, 'enter', { lift: mv.lift ?? 1.1, hold: 0.12, pre: 0.2, post: 0.18, depth: K.travel + 0.1 });
      } else if (mv.hover != null) hovers.push({ t0: mv.t, t1: mv.end ?? mv.t + 1, h: mv.hover === true ? 3 : mv.hover, hands: mv.hands || 'both', over: mv.over ?? over });
      else if (mv.palms) palms.push({ t0: mv.t, t1: mv.end ?? mv.t + 1, over: mv.over ?? over });
      else if (mv.pad) {
        if (!K.pad) throw new Error('Typing: this keyboard has no trackpad');
        const steps = (Array.isArray(mv.pad) ? mv.pad : []).slice().sort((a, b) => a.t - b.t);
        pad.push({ t0: mv.t, t1: mv.end ?? mv.t + 2, side: mv.hand === 'l' ? 'l' : 'r', from: mv.from || [0.5, 0.45], steps, over: mv.over ?? over });
      }
    });
    strokes.sort((a, b) => a.t - b.t);
    // Strokes by one finger never overlap. When two come close, the first lets go sooner and the next reaches later.
    for (const side of ['l', 'r']) for (let f = 0; f < 5; f++) {
      const S = strokes.filter(s => s.side === side && s.f === f);
      for (let i = 1; i < S.length; i++) {
        const A = S[i - 1], B = S[i], gap = B.t - A.t;
        A.hold = min(A.hold, max(0.03, gap * 0.4));
        const room = gap - A.hold, need = A.post + B.pre;
        if (need > room) { const k2 = max(0.02, room) / need; A.post *= k2; B.pre *= k2; }
      }
    }
    // How far the hand moves for a key off the home row. It moves a little toward any such key, and the rest of the
    // way past what the finger reaches nearly straight (STRETCH of its length) or swings sideways (SWING) from rest.
    const STRETCH = 0.94, SWING = 2.0;
    const shiftFor = S => {
      if (S.f === 4) return [0, 0, 0];
      const Kk = K.keys[S.key], home = K.keys[HOME[S.side][S.f]], d = [Kk.x - home.x, 0, Kk.z - home.z];
      const base = restEnd(S.side, 0), Fr = frameOf(base.W, base.a, base.r, sideM(S.side), k), Fb = H.fingers[S.f];
      const lean = mul(d, 0.15), v = sub(sub(tipAt(S.f, keyTop(Kk)), Fr.P(Fb.base)), lean), dxz = hypot(v[0], v[2]) || 1e-6;
      const most = Fb.len.reduce((a2, b2) => a2 + b2, 0) * STRETCH * k, room = sqrt(max(0, most * most - v[1] * v[1]));
      const need = max(0, dxz - room), side = max(0, abs(d[2]) - SWING * k) * Math.sign(d[2]);
      return [lean[0] + v[0] / dxz * need * 1.05, 0, lean[2] + v[2] / dxz * need * 1.05 + side * 0.85];
    };
    const shiftOf = S => S.shift || (S.shift = shiftFor(S));
    const flourishShift = F => F.shift || (F.shift = (() => { const Kk = K.keys[F.key], home = K.keys[HOME.r[F.finger]]; return [0.9 * (Kk.x - home.x), 0, 0.85 * (Kk.z - home.z)]; })());
    const t0s = strokes.map(s => s.t - s.pre).concat(moves.map(m => m.t));
    const t1s = strokes.map(s => s.t + s.hold + s.post).concat(moves.map(m => m.end ?? m.t), flourishes.map(F => F.t + F.press + F.back + F.settle));
    const start = t0s.length ? min(...t0s) : 0, end = t1s.length ? max(...t1s) : start;

    // ---------- the hand's state over time ----------
    // a soft bump over [-1, 1]
    const bump = u => (abs(u) >= 1 ? 0 : (1 - u * u) * (1 - u * u));
    // the hand's shift toward far keys, each stroke's shift weighted by a bump round its strike
    function shiftAt(side, t) {
      let sx = 0, sz = 0, w = 0;
      for (const S of strokes) {
        if (S.side !== side || S.f === 4) continue;
        const s = t - S.t, b = bump(s < 0 ? s / (S.pre * 1.3) : s / ((S.hold + S.post) * 1.3));
        if (!b) continue;
        const sh = shiftOf(S);
        sx += sh[0] * b; sz += sh[2] * b; w += b;
      }
      const n = max(1, w);
      return [sx / n, 0, sz / n];
    }
    // one finger's stroke at time t, as the fingertip's height over the key top (negative is pressed in), how far it has
    // gone from its home key toward the struck key, and whether it touches
    function strokeAt(S, t) {
      const s = t - S.t;
      if (s < -S.pre || s > S.hold + S.post) return null;
      const ap = S.pre * 0.42;
      if (s < -ap) { const u = (s + S.pre) / (S.pre - ap); return { h: S.lift * sin(u * PI / 2), go: smooth(u), touch: false }; }
      if (s < -S.contact) { const u = (s + ap) / (ap - S.contact); return { h: S.lift * (1 - u * u), go: 1, touch: false }; }
      if (s < 0) return { h: -S.depth * (s + S.contact) / S.contact, go: 1, touch: true };
      if (s < S.hold) return { h: -S.depth, go: 1, touch: true };
      const u = (s - S.hold) / S.post, h = -S.depth * (1 - smooth(u * 3)) + S.up * sin(PI * u);
      return { h, go: 1 - smooth(u), touch: h <= 0.01 || u > 0.98 };
    }
    // the flourish on Enter at time t, as the wrist's lift, the hand's extra cock (degrees up), how far the hand has
    // gone over to Enter, the striking finger's height over Enter, and how far the others curl away
    function flourishAt(t) {
      for (const F of flourishes) {
        const t0 = F.t - F.drop - F.hold - F.wind, t3 = F.t + F.press, t4 = t3 + F.back, t5 = t4 + F.settle;
        if (t < t0 || t > t5) continue;
        let up, cock, go, h, curl, touch = false;
        if (t < F.t - F.drop - F.hold) { const u = seg(t, t0, t0 + F.wind); up = F.lift * (1 - (1 - u) * (1 - u)); cock = F.cock * smooth(u); go = smooth(u); curl = u; }
        else if (t < F.t - F.drop) { const u = seg(t, F.t - F.drop - F.hold, F.t - F.drop); up = F.lift * (1 + 0.05 * sin(u * PI / 2)); cock = F.cock * (1 + 0.15 * u); go = 1; curl = 1; }
        else if (t < F.t) { const u = seg(t, F.t - F.drop, F.t); up = F.lift * 1.05 * (1 - u * u); cock = F.cock * 1.15 * (1 - u); go = 1; curl = 1; }
        else if (t < t3) { up = 0; cock = 0; go = 1; curl = 1; touch = true; }
        else if (t < t4) { const u = seg(t, t3, t4); up = F.recoil * sin(u * PI / 2); cock = -4 * u; go = 1; curl = 1; }
        else { const u = smooth(seg(t, t4, t5)); up = F.recoil * (1 - u); cock = -4 * (1 - u); go = 1 - u; curl = 1 - u; }
        // the striking finger leads the hand down, reaching further than the rest and pressing the key at the bottom
        h = touch ? -(K.travel + 0.12) * (1 - smooth(seg(t, t3 - 0.04, t3))) : up * 0.45;
        if (t >= t3) h = max(h, up * 0.5 + 0.2 * (t < t4 ? seg(t, t3, t4) : 1 - seg(t, t4, t5)));
        return { F, up, cock, go, h, curl, touch };
      }
      return null;
    }
    // how far a timed state is in at t, easing in from t0 and out to t1
    const inOut = (t, t0, t1, ov) => smooth(seg(t, t0, t0 + ov)) * (1 - smooth(seg(t, t1 - ov, t1)));
    const hoverAt = (side, t) => {
      let h = 0;
      for (const V of hovers) if (V.hands === 'both' || V.hands === side) h = max(h, V.h * inOut(t, V.t0, V.t1, V.over));
      return h;
    };
    const palmsAt = t => palms.reduce((w, P) => max(w, inOut(t, P.t0, P.t1, P.over)), 0);

    // ---------- placing a hand ----------
    // The wrist's place for a hand frame turned by a and r with its wrist at height y and depth z. It is the one that
    // lets each finger reach its target with its last bone meeting it at the angle `attack` asks and its middle joint
    // bent about as `curl` asks, as near as the fingers allow
    function placeX(side, a, r, y, z, targets, attack, curl) {
      const m = sideM(side);
      const cost = x => {
        const Fr = frameOf([x, y, z], a, r, m, k);
        let c = 0;
        targets.forEach((G, i) => {
          if (!G) return;
          const s = solveFinger(H.fingers[i], Fr.Q(G));
          c += ((attackOf(Fr, i, s.angles) - attack[i]) / 10) ** 2 + ((s.angles[1] - curl[i]) / 22) ** 2 + 400 * s.short * s.short + max(0, -s.angles[0] - 10) ** 2 / 40;
        });
        return c;
      };
      const G0 = targets.find(Boolean);
      let lo = G0[0] - 22 * k, hi = G0[0] - 5 * k;
      for (let n = 0; n < 34; n++) { const m1 = lo + (hi - lo) * 0.382, m2 = lo + (hi - lo) * 0.618; if (cost(m1) < cost(m2)) hi = m2; else lo = m1; }
      return (lo + hi) / 2;
    }
    // the angle a finger's last bone turns down from pointing ahead, in the world, for a hand frame and the finger's
    // angles. 0 points ahead, 90 straight down, and past 90 the tip curls back toward the palm.
    function attackOf(Fr, i, ang) {
      const t2 = (H.fingers[i].splay + ang[3]) * D, S = (ang[0] + ang[1] + ang[2]) * D, d = [cos(t2) * cos(S), sin(t2) * cos(S), -sin(S)];
      const w = add(add(mul(Fr.X, d[0]), mul(Fr.T, Fr.m * d[1])), mul(Fr.N, d[2]));
      return atan2(w[1], w[0] * K.away) / D;
    }
    // The depth that centres the fingertips over the keys they rest on, curled straight ahead. A hand with its thumb
    // side raised curls its fingers out toward the little finger, so its knuckles sit a little toward the thumb.
    function placeZ(side, a, r, targets, curls, shape0) {
      const Fr = frameOf([0, 0, 0], a, r, sideM(side), k), ks = [], gs = [];
      const shape = shape0 || { fingers: [0, 1, 2, 3].map(i => { const p = (curls || REST.laptop.curl)[i]; return [15, p, p * DIP, 0]; }), thumb: SHAPES.rest.thumb };
      const J = H.joints(shape);
      targets.forEach((G, i) => { if (G) { ks.push(Fr.P(J.fingers[i].pts[3])[2]); gs.push(G[2]); } });
      return gs.reduce((s, v) => s + v, 0) / gs.length - ks.reduce((s, v) => s + v, 0) / ks.length;
    }
    // a contact point on a surface, as the tip end's centre must sit for the fingertip's round to touch it
    const tipAt = (i, p) => [p[0], p[1] - H.tipR[i], p[2]];
    // each hand at rest on its home keys, worked out once with its wrist floating and once with the heel of the
    // hand down on the palm rest, as its wrist, slope, roll and the knuckle it turns about
    const restCache = {};
    function restEnd(side, down) {
      const key = side + down;
      if (restCache[key]) return restCache[key];
      const R = restOf(side), r = rollOf(side, R.tilt), S0 = unpicture(flat3(shouldersAt(start)[side]));
      const targets = HOME[side].slice(0, 4).map((n, i) => tipAt(i, keyTop(K.keys[n])));
      const y = down ? K.deck - 1.5 * k : K.home[1] - R.wrist * k;
      let a = (R.slope - 8 * down) * D, x, z, yW = y;
      const placeAll = () => {
        z = placeZ(side, a, r, targets, R.curl); x = placeX(side, a, r, yW, z, targets, R.attack, R.curl);
        // placed again for the fingers as they are solved, straightened in the palm's plane, so they need no spread
        for (let n = 0; n < 2; n++) {
          const Fr0 = frameOf([x, yW, z], a, r, sideM(side), k);
          const fs = targets.map((G, i) => { const s2 = solveFinger(H.fingers[i], Fr0.Q(G)).angles; return [s2[0], s2[1], s2[2], 0]; });
          z = placeZ(side, a, r, targets, R.curl, { fingers: fs, thumb: SHAPES.rest.thumb }); x = placeX(side, a, r, yW, z, targets, R.attack, R.curl);
        }
      };
      placeAll();
      // a forearm that slopes steeply tips the hand down with it about its knuckles, the wrist rising a little, so the
      // wrist stays inside its comfortable extension and the fingers keep their curl
      const knY = frameOf([x, yW, z], a, r, sideM(side), k).P(H.fingers[1].base)[1];
      for (let n = 0; n < 4; n++) {
        const A = elbow(S0, [x, yW, z], side), fa = sub(A.W, A.E), f = atan2(fa[1], hypot(fa[0], fa[2])), lim = (R.ext - 2) * D;
        if (f - a <= lim + 1e-3) break;
        a = f - lim; yW = knY - frameOf([0, 0, 0], a, r, sideM(side), k).P(H.fingers[1].base)[1]; placeAll();
      }
      const W = [x, yW, z], Fr = frameOf(W, a, r, sideM(side), k);
      return (restCache[key] = { W, a, r, knuckle: Fr.P(H.fingers[1].base) });
    }
    function restPose(side, pw = 0) {
      const A = restEnd(side, 0);
      if (pw <= 0) return A;
      const B = restEnd(side, 1);
      return { W: mix(A.W, B.W, pw), a: lerp(A.a, B.a, pw), r: A.r, knuckle: mix(A.knuckle, B.knuckle, pw) };
    }
    // the thumb hanging over the space bar with the hand at rest, solved once in full, so that from frame to frame
    // only its bend and a little of its swing change
    const thumbCache = {};
    function restThumb(side) {
      if (thumbCache[side]) return thumbCache[side];
      const B = restEnd(side, 0), Fr = frameOf(B.W, B.a, B.r, sideM(side), k), sp = K.keys.space, R = restOf(side);
      const at = [sp.x - K.away * 0.32 * K.pitch, sp.y - R.thumb, clamp(B.W[2] - sg(side) * 2.2 * k, sp.z - sp.hz - 2 * K.pitch, sp.z + sp.hz - 0.5)];
      return (thumbCache[side] = solveThumb(null, SHAPES.rest.thumb, 0.0012, { Fr, at, floor: K.home[1] - 0.1 }).thumb);
    }
    // the hand turned by da about its middle knuckle
    const pivot = (W, Kn, da) => { const d = sub(W, Kn), c = cos(da), s = sin(da); return [Kn[0] + d[0] * c - d[1] * s, Kn[1] + d[0] * s + d[1] * c, W[2]]; };
    // The lowest point of a thumb's last bone in the world, where its pad meets a key or the trackpad
    const thumbLow = (Fr, T) => { let best = null; for (let s2 = 0; s2 <= 4; s2++) { const u = s2 / 4, p = Fr.P(mix(T.pts[2], T.pts[3], u)), y = p[1] + T.r * lerp(0.82, 0.68, u); if (!best || y > best[1]) best = [p[0], y, p[2]]; } return best; };
    // The thumb's shape that brings its tip end to q in the hand's frame, or with o.at its pad onto that world point,
    // staying near its resting shape. o.floor keeps its pad above that height in the world.
    function solveThumb(q, base = SHAPES.rest.thumb, reg = 0.0012, o = {}) {
      let p = [base.abd, base.oppose, base.flex[0], base.flex[1]];
      const shape = v => ({ abd: clamp(v[0], 0, 60), oppose: clamp(v[1], 0, 80), flex: [clamp(v[2], -10, 50), clamp(v[3], 0, 70), clamp(v[3] * 0.85, 0, 70)] });
      const below = T => (o.floor != null ? max(0, thumbLow(o.Fr, T)[1] - o.floor) : 0);
      const miss = T => (o.at ? sub(thumbLow(o.Fr, T), o.at) : sub(T.pts[3], q));
      // the thumb swings across the palm stiffly and bends easily, so it presses a key by bending
      const cost = v => { const T = H.thumb(shape(v)), d = miss(T); return dot(d, d) + 60 * below(T) ** 2 + reg * (4 * (v[0] - base.abd) ** 2 + 4 * (v[1] - base.oppose) ** 2 + 0.15 * (v[2] - base.flex[0]) ** 2 + 0.15 * (v[3] - base.flex[1]) ** 2) / 4; };
      let c = cost(p);
      for (let step = 12; step >= 0.75; step /= 2) {
        for (let it = 0; it < 12; it++) {
          let moved = false;
          for (let j = 0; j < 4; j++) for (const s of [step, -step]) { if (o.fix && o.fix.includes(j)) continue; const v = p.slice(); v[j] += s; const cv = cost(v); if (cv < c) { c = cv; p = v; moved = true; } }
          if (!moved) break;
        }
      }
      const T = shape(p);
      return { thumb: T, short: len(miss(H.thumb(T))) };
    }

    // ---------- the arm ----------
    // the elbow for a shoulder S and wrist W, hanging down and a little back and out to its own side, near the body
    function elbow(S, W, side) {
      const d = sub(W, S), full = len(d) || 1e-6, L = clamp(full, abs(A1 - A2) + 0.5, (A1 + A2) * 0.999), u = mul(d, 1 / full);
      const ca = clamp((A1 * A1 + L * L - A2 * A2) / (2 * A1 * L), -1, 1), sa = sqrt(1 - ca * ca);
      let n = sub([-0.35, 1, 0.22 * sg(side)], mul(u, dot([-0.35, 1, 0.22 * sg(side)], u)));
      n = unit(len(n) < 1e-4 ? cross(u, [0, 0, 1]) : n);
      return { E: add(S, add(mul(u, A1 * ca), mul(n, A1 * sa))), W: add(S, mul(u, L)), short: full - L, bend: 180 - Math.acos(clamp((A1 * A1 + A2 * A2 - L * L) / (2 * A1 * A2), -1, 1)) / D };
    }

    // ---------- one hand at time t ----------
    function handAt(side, t, Sh) {
      const m = sideM(side), R = restOf(side), fl = side === 'r' ? flourishAt(t) : null;
      const pw = palmsAt(t), hv = hoverAt(side, t);
      // the trackpad, if this hand is on it or on its way
      const P = pad.find(p => p.side === side && t >= p.t0 && t <= p.t1);
      const wp = P ? inOut(t, P.t0, P.t1, P.over) : 0;
      // ---- on the keys ----
      const base = restPose(side, pw), sh = shiftAt(side, t), drift = 0.07 * sin(t * 1.3 + seed + (side === 'r' ? 0 : 2.1));
      const flShift = fl ? mul(flourishShift(fl.F), fl.go) : [0, 0, 0];
      const lift = hv + (fl ? fl.up : 0);
      let a = base.a - (fl ? fl.cock * D : 0) - hv * 0.02, r = base.r - (fl ? sg(side) * 10 * D * fl.curl : 0);
      let Kn = add(add(base.knuckle, add(sh, flShift)), [0, -lift + drift, 0]);
      let W = add(add(base.W, add(sh, flShift)), [0, -lift + drift, 0]);
      W = pivot(W, Kn, a - base.a);
      // what each finger does, as its target key, its height over the key top and whether it should touch
      // the thumb hangs over the space bar under its own side of the hand
      const sp = K.keys.space, under = clamp(base.W[2] + sh[2] + flShift[2] - sg(side) * 2.2 * k, sp.z - sp.hz - 2 * K.pitch, sp.z + sp.hz - 0.5);
      // a hovering thumb rides along with the hand, and reaches for a key only to press it
      const thumbHome = [sp.x - K.away * 0.32 * K.pitch + sh[0] + flShift[0], sp.y, under];
      const fingers = [0, 1, 2, 3, 4].map(f => {
        // a finger's home rides with the hand when it shifts, so a stroke comes back to where the hand now is
        const home = K.keys[HOME[side][f]], from = f === 4 ? thumbHome : add(keyTop(home), add(sh, flShift));
        let tgt = from, h = f === 4 ? R.thumb : 0, touch = f < 4, key = home.name, active = false, depth = 0, go = 0;
        for (const S of strokes) {
          if (S.side !== side || S.f !== f) continue;
          const st = strokeAt(S, t); if (!st) continue;
          const Kk = K.keys[S.key], to = f === 4 && Kk === sp ? [sp.x - K.away * 0.2 * K.pitch, sp.y, under] : keyTop(Kk);
          tgt = mix(from, to, st.go);
          h = (f === 4 ? R.thumb * (1 - st.go) : 0) + st.h; touch = st.touch; key = st.go > 0.5 ? S.key : home.name; active = true; depth = max(0, -st.h); go = st.go;
          break;
        }
        return { f, tgt, h, touch: touch && (f < 4 || active), key, active, depth, go };
      });
      // while one finger strikes, the others hover a hair over their keys, as a touch typist's do, and touch at rest
      if (fingers.some(F => F.active)) for (const F of fingers) if (!F.active && F.f < 4) { F.h = max(F.h, 0.1); F.touch = false; }
      // the neighbours of a striking finger lift a little with it
      const lifts = fingers.map(F => (F.active && F.f < 4 ? max(0, F.h) : 0));
      for (const F of fingers) if (!F.active && F.f < 4) {
        const nb = [F.f - 1, F.f + 1].filter(j => j >= 0 && j < 4).map(j => lifts[j] * ((F.f + j === 5) ? 0.42 : 0.26));
        const up = max(0, ...nb); if (up > 0.02) { F.h = max(F.h, up); F.touch = false; }
      }
      // a hand shifted off its home keys lifts its idle fingers off whatever they are over, and those coming home
      const off = hypot(sh[0] + flShift[0], sh[2] + flShift[2]) / K.pitch;
      if (off > 0.05) for (const F of fingers) if (F.f < 4 && (!F.active || (F.go < 0.5 && F.depth <= 0))) {
        F.h = max(F.h, 0.45 * min(1, off)); F.touch = false; F.key = null;
      }
      if (fl) {
        // in the flourish the striking finger goes over Enter and the others curl up away from the keys
        for (const F of fingers) {
          if (F.f === fl.F.finger) { F.tgt = mix(F.tgt, keyTop(K.keys[fl.F.key]), fl.go); F.h = fl.h; F.touch = fl.touch; F.key = fl.go > 0.5 ? fl.F.key : F.key; F.active = true; F.depth = max(0, -fl.h); }
          else if (F.f < 4) { F.h = max(F.h, fl.up + 0.9 * fl.curl); F.touch = false; }
          else F.h = max(F.h, fl.up + R.thumb);
        }
      }
      // hovering lifts every finger with the hand, the fingertips hanging a little lower than the knuckles rise
      if (lift > 0.01) for (const F of fingers) if (!(fl && F.f === fl.F.finger)) { F.h = max(F.h, lift * 0.88 + (F.f === 4 ? R.thumb : 0)); if (lift > 0.05) F.touch = false; }
      // ---- the frame, with the wrist kept within its extension ----
      let arm, ext = 0;
      for (let it = 0; it < 3; it++) {
        arm = elbow(Sh, W, side);
        const fa = sub(arm.W, arm.E), slopeF = atan2(fa[1], hypot(fa[0], fa[2]));
        ext = (slopeF - a) / D;
        if (ext > R.ext + 0.5) { const da = (ext - R.ext) * D; a += da; W = pivot(W, Kn, da); }
        else if (ext < -40) { const da = (ext + 40) * D; a += da; W = pivot(W, Kn, da); }
        else break;
      }
      let Fr = frameOf(W, a, r, m, k);
      const solveOn = (Fr2, Fs) => {
        const out = { fingers: [], short: [] };
        for (const F of Fs) {
          if (F.f === 4) continue;
          const G = tipAt(F.f, add(F.tgt, [0, -F.h, 0]));
          const s = solveFinger(H.fingers[F.f], Fr2.Q(G));
          out.fingers[F.f] = s.angles; out.short[F.f] = s.short;
        }
        const T = fingers[4], thumbTarget = add(T.tgt, [0, -T.h, 0]);
        // one cost for hovering and pressing alike, so the thumb never jumps between them. Its pad goes on the point,
        // and never below the key tops unless the point is pressed into a key.
        const th = solveThumb(null, restThumb(side), 0.0003, { Fr: Fr2, at: thumbTarget, floor: max(thumbTarget[1] + 0.02, K.home[1] - 0.1), fix: [1] });
        out.thumb = th.thumb; out.thumbShort = th.short; out.thumbAt = thumbTarget;
        return out;
      };
      let sol = solveOn(Fr, fingers);
      // Fingers that should touch but cannot reach bring the whole hand toward their keys, each by what it misses
      // by, weighted by how near it is to its key, so the hand moves smoothly as fingers come and go
      for (let pass = 0; pass < 3; pass++) {
        const J0 = H.joints({ fingers: sol.fingers, thumb: sol.thumb });
        let mv = [0, 0, 0], wsum = 0;
        for (const F of fingers) {
          if (!(F.touch || F.active)) continue;
          const w2 = F.touch ? 1 : 1 - smooth(F.h / 0.5), goal = add(F.tgt, [0, -F.h, 0]);
          if (w2 <= 0) continue;
          const d2 = F.f === 4 ? sub(goal, thumbLow(Fr, J0.thumb)) : sub(tipAt(F.f, goal), Fr.P(J0.fingers[F.f].pts[3]));
          const short = F.f === 4 ? sol.thumbShort : sol.short[F.f];
          if (short < 0.005) continue;
          mv = add(mv, mul(d2, w2 * smooth(short / 0.05))); wsum += w2;
        }
        if (wsum <= 0) break;
        mv = mul(mv, 1 / max(1, wsum));
        // never so far down that the palm meets the deck
        const sink = palmLow(frameOf(add(W, mv), a, r, m, k)) - (K.deck - 0.04);
        if (sink > 0) mv[1] -= sink;
        W = add(W, mv); Kn = add(Kn, mv); Fr = frameOf(W, a, r, m, k); sol = solveOn(Fr, fingers);
      }
      arm = elbow(Sh, W, side);
      let shape = { fingers: sol.fingers, thumb: sol.thumb };
      clear(shape, Fr, fingers.map(F => F.touch || (F.active && F.h <= 0)));
      // hovering, the fingers ease toward a looser curl
      if (hv > 0.05) shape = mixShape(shape, SHAPES.rest, 0.35 * min(1, hv / 2));
      let touch = fingers.map(F => F.touch), on = fingers.map(F => (F.touch ? F.key : null)), want = fingers.map(F => (F.touch ? tipAt(F.f, add(F.tgt, [0, -F.h, 0])) : null));
      let depthOf = fingers.map(F => F.depth), phase = fl ? 'enter' : hv > 0.05 ? 'hover' : fingers.some(F => F.active) ? 'type' : pw > 0.05 ? 'palms' : 'rest';
      // ---- on the trackpad ----
      if (P && wp > 0) {
        const PD = padAt(P, t, side), Rp = { a: PAD.slope * D, r: rollOf(side, R.tilt) };
        const tgt = tipAt(0, add(PD.point, [0, -PD.h, 0]));
        const yW = K.deck - PAD.wrist * k + PD.dip;
        const zW = placeZ(side, Rp.a, Rp.r, [tgt], [24]);
        // for a thumb click the index curls more, bringing the hand forward so the thumb reaches the pad
        const near = PD.thumb ? PD.thumb.near : 0, xW0 = placeX(side, Rp.a, Rp.r, yW, zW, [tgt], [PAD.attack], [PAD.curl]);
        const xW = near > 0 ? lerp(xW0, placeX(side, Rp.a, Rp.r, yW, zW, [tgt], [PAD.attack + 30], [PAD.curl + 30]), near) : xW0;
        let Wp = [xW, yW, zW], Fp = frameOf(Wp, Rp.a, Rp.r, m, k);
        const s0 = solveFinger(H.fingers[0], Fp.Q(tgt));
        const loose = SHAPES.loose.fingers.map(f => f.slice());
        const pf = [s0.angles, loose[1], loose[2], loose[3]];
        // the curled fingers rest just clear of the deck
        clear({ fingers: pf, thumb: SHAPES.loose.thumb }, Fp, [true, false, false, false], PAD.clear);
        // the thumb lies loose beside the index, clear of the deck, or comes down on the pad's bottom for a click
        let pthumb = SHAPES.loose.thumb, thumbAt = null;
        const tl = Fp.P(H.thumb(pthumb).pts[3]);
        if (tl[1] + H.tipR[4] > K.deck - 0.4) pthumb = solveThumb(Fp.Q([tl[0], K.deck - 0.4 - H.tipR[4], tl[2]]), pthumb).thumb;
        if (PD.thumb) {
          // a thumb click comes down where the thumb lies, kept inside the pad's near edge
          const lie = thumbLow(Fp, H.thumb(pthumb)), P2 = K.pad, nearX = P2.at[0] - K.away * (P2.size[0] / 2 - 0.9);
          thumbAt = [K.away > 0 ? max(lie[0], nearX) : min(lie[0], nearX), P2.y - PD.thumb.h, clamp(lie[2], P2.at[2] - P2.size[1] / 2 + 0.8, P2.at[2] + P2.size[1] / 2 - 0.8)];
          let th2 = solveThumb(null, pthumb, 0.0003, { Fr: Fp, at: thumbAt });
          // a thumb that still falls short brings the hand along, the index sliding with it
          if (th2.short > 0.002) {
            const d2 = sub(thumbAt, thumbLow(Fp, H.thumb(th2.thumb))), mv = mul([d2[0], 0, d2[2]], PD.thumb.near * smooth(th2.short / 0.3));
            Wp = add(Wp, mv); Fp = frameOf(Wp, Rp.a, Rp.r, m, k); pf[0] = solveFinger(H.fingers[0], Fp.Q(tgt)).angles;
            th2 = solveThumb(null, th2.thumb, 0.0003, { Fr: Fp, at: thumbAt });
          }
          pthumb = mixShape({ fingers: pf, thumb: pthumb }, { fingers: pf, thumb: th2.thumb }, PD.thumb.near).thumb;
        }
        const pshape = { fingers: pf, thumb: pthumb };
        // from the keys to the pad the wrist travels with a little lift and every joint eases across
        const e = smooth(wp);
        a = lerp(a, Rp.a, e); r = lerp(r, Rp.r, e);
        W = add(mix(W, Wp, e), [0, -2.2 * sin(PI * e), 0]);
        shape = mixShape(shape, pshape, e);
        Fr = frameOf(W, a, r, m, k);
        if (e < 0.98) clear(shape, Fr, [false, false, false, false]);
        arm = elbow(Sh, W, side);
        if (e > 0.98) {
          touch = [PD.h <= 0.001, false, false, false, !!(PD.thumb && PD.thumb.h <= 0.001)];
          on = touch.map(v => (v ? 'pad' : null)); want = [tgt, null, null, null, thumbAt ? tipAt(4, thumbAt) : null].map((g, i) => (touch[i] ? g : null));
          if (thumbAt && PD.thumb.near < 0.999) { touch[4] = false; on[4] = null; want[4] = null; }
          depthOf = [PD.press, 0, 0, 0, PD.thumb ? PD.thumb.press : 0]; phase = 'pad';
        } else { touch = [false, false, false, false, false]; on = [null, null, null, null, null]; want = [null, null, null, null, null]; phase = 'pad'; }
        const fa = sub(arm.W, arm.E); ext = (atan2(fa[1], hypot(fa[0], fa[2])) - a) / D;
      }
      // ---- what is drawn ----
      const J = H.joints(shape), P3 = q => Fr.P(q);
      const fingersW = J.fingers.map(f => ({ pts: f.pts.map(P3), r: f.r })), thumbW = { pts: J.thumb.pts.map(P3), r: J.thumb.r };
      const chains = fingersW.concat([thumbW]);
      // the lowest point of each fingertip's last bone, where it meets a surface
      const tips3 = chains.map((c, i) => {
        let best = null;
        for (let s = 0; s <= 4; s++) {
          const u = s / 4, p = mix(c.pts[2], c.pts[3], u), rr = c.r * lerp(0.82, 0.68, u), y = p[1] + rr;
          if (!best || y > best[1]) best = [p[0], y, p[2]];
        }
        return best;
      });
      const low3 = chains.slice(0, 4).map(lowOf);
      const wr = picture(W), drawn = p => [wr[0] + p[0] - W[0], wr[1] + p[1] - W[1]];
      const palm = PALMPTS.map(q => P3(mul(q, k)));
      const over = overOf(shape, ext);
      return {
        side, phase, wr3: W, el3: arm.E, sh3: Sh, wr, el: picture(arm.E), sh: picture(Sh), angle: a, roll: r, shape, frame: Fr,
        tips3, tips: tips3.map(drawn), low3, want, touch, on, depth: depthOf, joints: { wrist: W, palm, fingers: fingersW, thumb: thumbW },
        ext, wrist: K.home[1] - W[1], reach: max(0, arm.short), bend: arm.bend, over, palmLow: max(...palm.map(p => p[1])),
      };
    }
    // where the hand is on the trackpad at t, as the index fingertip's point, its height over the pad (lifted for a tap,
    // pressed for a click), the wrist's dip and the thumb's press for a thumb click
    function padAt(P, t, side) {
      let uv = P.from.slice(), h = 0, press = 0, dip = 0, thumb = null, prev = { t: P.t0 + P.over, uv: P.from.slice() };
      for (const s of P.steps) {
        if (s.to) {
          const t0 = s.from ?? prev.t, u = smooth(seg(t, t0, s.t));
          if (t >= t0) uv = [lerp(prev.uv[0], s.to[0], u), lerp(prev.uv[1], s.to[1], u)];
          prev = { t: s.t, uv: s.to.slice() };
        } else if (s.tap) {
          // a tap lifts the fingertip, comes down faster than it rose, touching at the step's time, and presses lightly
          const d = t - s.t;
          if (d > -0.2 && d < 0) { const u = (d + 0.2) / 0.2; h = 0.65 * (u < 0.6 ? sin(u / 0.6 * PI / 2) : 1 - ((u - 0.6) / 0.4) ** 2); }
          else if (d >= 0 && d < 0.08) { press = PAD.press * 0.6 * sin(PI * d / 0.08); h = -press; }
        } else if (s.click) {
          // a click presses through the pad's travel, the wrist dipping with it, or the thumb comes down on the bottom
          const d = t - s.t, w = d > -0.08 && d < 0.16 ? (d < 0 ? smooth((d + 0.08) / 0.08) : 1 - smooth((d - 0.06) / 0.1)) : 0;
          if (s.click === 'thumb') { const near = smooth(seg(t, s.t - 0.4, s.t - 0.15)) * (1 - smooth(seg(t, s.t + 0.2, s.t + 0.45))); if (near > 0) thumb = { h: lerp(1.2, 0, near) - PAD.press * w, press: PAD.press * w, near }; }
          else { h = -PAD.press * w; press = PAD.press * w; dip = PAD.dip * w; }
        }
      }
      return { uv, point: K.pad.point(uv), h, press, dip, thumb };
    }
    // Fingers that should not touch anything lifted clear of what is under them, turning up at the knuckle
    function clear(shape, Fr, keep, gap = 0.06) {
      for (let i = 0; i < 4; i++) {
        if (keep[i]) continue;
        for (let n = 0; n < 14; n++) {
          const J = H.joints(shape), low = lowOf({ pts: J.fingers[i].pts.map(Fr.P), r: J.fingers[i].r }), under = surfaceAt(K, low) - gap;
          if (low[1] <= under) break;
          shape.fingers[i] = shape.fingers[i].slice(); shape.fingers[i][0] -= max(1.5, (low[1] - under) * 9);
        }
      }
      return shape;
    }
    // the lowest point of the palm in the world
    const palmLow = Fr => max(...PALMPTS.map(q => Fr.P(mul(q, k))[1]));
    // how far a shape and a wrist pass their limits, in degrees
    function overOf(shape, ext) {
      let o2 = max(0, ext - 60, -60 - ext);
      for (const f of shape.fingers) o2 = max(o2, -30 - f[0], f[0] - 95, f[1] - 110, -f[1], f[2] - 90, abs(f[3]) - 25);
      return o2;
    }

    function at(t) {
      const S = shouldersAt(t), Sr = unpicture(flat3(S.r)), Sl = unpicture(flat3(S.l));
      const hands = { r: handAt('r', t, Sr), l: handAt('l', t, Sl) };
      const o2 = origin;
      const arms = {};
      for (const side of ['r', 'l']) {
        const h = hands[side];
        arms[side] = { el: [h.el[0] - o2[0], h.el[1] - o2[1]], wr: [h.wr[0] - o2[0], h.wr[1] - o2[1]], hand: h.angle, roll: h.roll, grip: h.shape };
      }
      const pressed = [];
      for (const side of ['r', 'l']) hands[side].on.forEach((n, i) => { if (n && n !== 'pad' && hands[side].depth[i] > 0.005) pressed.push({ key: n, side, finger: i, depth: hands[side].depth[i] }); });
      const phase = hands.r.phase === 'rest' ? hands.l.phase : hands.r.phase;
      return { t, hands, arms, pressed, phase };
    }
    return { at, strokes, flourishes, keyboard: K, picture, unpicture, start, end, hand: H };
  }

  // ---------- checking ----------
  function check(P, o = {}) {
    const from = o.from ?? P.start, to = o.to ?? P.end, fps = o.fps ?? 30, K = P.keyboard;
    const out = { fingertip: 0, offkey: 0, stray: 0, deck: 0, reach: 0, over: 0, pop: 0, snap: 0, strain: 0, frames: 0 };
    const angles = h => [...h.shape.fingers.flat(), h.shape.thumb.abd, h.shape.thumb.oppose, ...h.shape.thumb.flex];
    let prev = null;
    for (let t = from; t <= to + 1e-9; t += 1 / fps) {
      const F = P.at(t);
      out.frames++;
      for (const side of ['r', 'l']) {
        const h = F.hands[side];
        h.tips3.forEach((c, i) => {
          if (h.touch[i] && h.want[i]) {
            const want = [h.want[i][0], h.want[i][1] + P.hand.tipR[i], h.want[i][2]];
            out.fingertip = max(out.fingertip, abs(c[1] - want[1]));
            const Kk = h.on[i] === 'pad' ? null : K.keys[h.on[i]];
            if (Kk) out.offkey = max(out.offkey, outside(Kk, c));
            else if (K.pad) out.offkey = max(out.offkey, hypot(max(0, abs(c[0] - K.pad.at[0]) - K.pad.size[0] / 2), max(0, abs(c[2] - K.pad.at[2]) - K.pad.size[1] / 2)));
          } else {
            // a finger not meant to press, any part of it sunk below the key tops or the deck under it
            const q = i < 4 ? h.low3[i] : c;
            out.stray = max(out.stray, q[1] - (surfaceAt(K, q) + 0.03));
          }
        });
        out.deck = max(out.deck, h.palmLow - K.deck);
        out.reach = max(out.reach, h.reach);
        out.over = max(out.over, h.over);
        out.strain = max(out.strain, h.ext - 25);
        if (prev) {
          out.pop = max(out.pop, hypot(h.wr[0] - prev[side].wr[0], h.wr[1] - prev[side].wr[1]));
          const A = angles(h), B = angles(prev[side]);
          out.snap = max(out.snap, ...A.map((v, i) => abs(v - B[i]) * fps / 30));
        }
      }
      prev = F.hands;
    }
    for (const k of Object.keys(out)) if (k !== 'frames') out[k] = r2(max(0, out[k]));
    return out;
  }
  // The lean that brings the forearms to slope degrees down from the elbow, for a figure whose shoulders at a lean
  // are o.shoulders(lean), as picture points with their depth. Returns { lean, slope, bend, reach }.
  function lean(o) {
    const target = o.slope ?? 20, [l0, l1] = o.range || [0, 1.2];
    let best = null;
    for (let L = l0; L <= l1 + 1e-9; L += 0.01) {
      const P = plan(Object.assign({}, o, { shoulders: o.shoulders(L) }), []), h = P.at(0).hands.r, fa = sub(h.wr3, h.el3);
      const slope = atan2(fa[1], hypot(fa[0], fa[2])) / D, c = (slope - target) ** 2 + 400 * h.reach * h.reach;
      if (!best || c < best.c) best = { c, lean: r2(L), slope: r2(slope), bend: r2(h.bend), reach: r2(h.reach) };
    }
    delete best.c;
    return best;
  }
  // two Figure2D arms blended, for easing between typing and something else
  function mixArm(A, B, u) {
    const m2 = (p, q) => [lerp(p[0], q[0], u), lerp(p[1], q[1], u)];
    const gA = typeof A.grip === 'object' ? A.grip : SHAPES.rest, gB = typeof B.grip === 'object' ? B.grip : SHAPES.rest;
    return { el: A.el && B.el ? m2(A.el, B.el) : undefined, wr: m2(A.wr, B.wr), hand: lerp(A.hand ?? 0, B.hand ?? 0, u), roll: lerp(A.roll ?? 0, B.roll ?? 0, u), grip: mixShape(gA, gB, u) };
  }

  return { keyboard, plan, check, lean, mixArm, mixShape, parse, skelJoints, SHAPES, REST, STROKE, FLOURISH, PAD, HOME };
});
