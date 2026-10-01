// Dance: dance moves as data, posed on the beat for People's jointed figures and drawn by Body3D. A move is a cycle of
// counts with key poses on counts or eighths. Each key names only the body elements that change, in degrees and figure
// units, and holds everything else from the key before. Left and right are the dancer's own, and mirroring swaps them.
// docs/dance-moves.md has the fifty moves here and what every limb does on each count.
//
// The body elements a key can name (degrees unless given):
//   lean     torso forward (+) or back            side     torso bent to the dancer's right (+)
//   twist    shoulders turned right of the hips   nod      head down (+) or back
//   turn     head turned to the right             sway     hips out to the right, in figure units, feet planted
//   weight   'L', 'R' or 'both': which foot carries the body (shifts the hips over it)
//   yaw      the whole body turned to the right   dx, dz   travel forward and to the right, in figure units
//   hop      the body off the floor, in units     spin     0..1, a skirt flaring as she turns
//   hold     0..1, partners' joined hands raised for a turn under them
//   face     People's face: 'glad', 'closed', 'down' ...
//   legL, legR   { thigh, knee, out, point } or [thigh, knee, out, point]: the thigh from straight down (+ forward), the
//                knee bend, the leg swung out to its side (+) or across (-), and the toes pointed down (+)
//   armL, armR   { swing, bend, raise, roll } or [swing, bend, raise, roll]: the upper arm swung from straight down
//                (+ forward, 90 level, 180 straight up), then raised out of that plane to its own side (+, 90 straight
//                out sideways) or across the body (-); the elbow bend, which brings the forearm the way the swing
//                goes (forward from hanging, up from level, back from overhead); and the forearm rolled about the
//                upper arm, in toward the body (+) or out (-). Or { rel: [dx, dy], bend } for the hand from the
//                shoulder's neck point (People's units, +y down), or { to: [x, y], bend } for a hand held at a point
//                in the figure's frame.
//
//   Dance.pose(move, beats, o)  the pose at a time in beats from count 1, for People and Body3D:
//     { lean, tilt, face, legs: [[thigh, knee] left, right], arms: [left, right], legOut, armOut, armRoll, feet,
//       yaw, spin, bob, travel: [dx, dz], side, twist, turn, sway, shift }
//     o: amp (size of the move), age (0..1 slows and stoops), mirror, skirt (keeps kicks lower), body (bone lengths
//     for rel arms), role ('lead' or 'follow' in a partner move), gap (partners' hips apart, figure units)
//   Dance.couple(move, beats, o)  both partners of a partner move, holds and all
//   Dance.place(p, x, y, s, base)  where and which way to draw it: base is the facing before the move turns it,
//     0 right, PI left, PI/2 toward us
//   Dance.draw(B3, g, look, p, x, y, s, base, o)  place and draw through Body3D
//   Dance.move(def)  checks and registers a new move. Dance.MOVES, Dance.list(), Dance.ARMS, Dance.LEGS
//
// Left is People's far limb (index 0) and right its near one, for a dancer facing right. Body3D draws legOut,
// armOut, armRoll and feet only with its limbs-out patch; without it the limbs stay in the profile plane.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Dance = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const D = Math.PI / 180;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, u) => a + (b - a) * u;
  const mod = (a, n) => ((a % n) + n) % n;
  const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };

  // arm and leg lengths, for hands given as rel or to points
  const BONES = { man: { up: 29, fore: 27, leg: 85 }, old: { up: 28, fore: 26, leg: 82 }, woman: { up: 26, fore: 24, leg: 78 },
    big: { up: 30, fore: 28, leg: 86 }, child: { up: 18, fore: 16, leg: 51 } };

  // ---------- the body elements ----------
  const BODY = ['lean', 'side', 'twist', 'nod', 'turn', 'sway', 'weight', 'yaw', 'dx', 'dz', 'hop', 'spin', 'hold'];
  const LEG = ['thigh', 'knee', 'out', 'point'], ARM = ['swing', 'bend', 'raise', 'roll'];
  const LIMBS = { legL: LEG, legR: LEG, armL: ARM, armR: ARM };
  const OTHER = ['face', 'ease'];
  // standing easy: weight on both feet, knees soft, arms hanging a little forward of the body
  const STANCE = {
    lean: 2, side: 0, twist: 0, nod: -2, turn: 0, sway: 0, weight: 0, yaw: 0, dx: 0, dz: 0, hop: 0, spin: 0, hold: 0, face: 'glad',
    legL: { thigh: -3, knee: 3, out: 1, point: 0 }, legR: { thigh: 3, knee: 3, out: 1, point: 0 },
    armL: { swing: 6, bend: 14, raise: 4, roll: 0 }, armR: { swing: 8, bend: 14, raise: 4, roll: 0 },
  };

  // shapes to write moves with, for either side ([swing, bend, raise, roll] and [thigh, knee, out, point])
  const ARMS = {
    hang: [6, 14, 4, 0], swingF: [35, 25, 0, 0], swingB: [-30, 12, 2, 0], pump: [10, 95, 4, 0], pumpF: [40, 100, 0, 0], pumpB: [-25, 90, 4, 0],
    fwd: [88, 4, 0, 0], up: [175, 6, 8, 0], side: [90, 6, 88, 0], Y: [180, 6, 35, 0], M: [180, 120, 60, 90], A: [180, 10, -12, 0], low: [0, 6, 40, 0],
    hips: [-15, 100, 40, 70], head: [180, 130, 70, 40], chest: [10, 95, -5, 20], clap: [40, 75, -8, 26], fist: [20, 100, 8, 0],
    shoulder: [50, 110, -20, 90], hipF: [20, 70, -10, 80], hipB: [-30, 60, 15, 90], crossed: [35, 100, -15, 55], surrender: [60, 100, 60, -60],
    pointUp: [150, 4, 40, 0], pointDown: [28, 4, -28, 0],
  };
  const LEGS = {
    stand: [0, 3, 1, 0], soft: [6, 14, 2, 0], stepF: [20, 4, 1, 0], stepB: [-18, 6, 1, 0], kick: [55, 8, 0, 20], kickLow: [32, 6, 0, 15],
    knee: [72, 95, 0, 15], flick: [-14, 85, 0, 25], touch: [6, 22, 1, 25], heel: [24, 2, 1, -25], side: [0, 4, 13, 0],
    crossB: [-10, 10, -9, 10], crossF: [12, 10, -10, 10], lunge: [38, 55, 2, 0], bent: [14, 30, 3, 0],
  };

  // ---------- reading a move ----------
  const limbOf = (name, v) => {
    if (Array.isArray(v)) { const o = {}; LIMBS[name].forEach((k, i) => { if (v[i] != null) o[k] = v[i]; }); return o; }
    return v;
  };
  // a hand at rel from the neck point, as [swing, bend]: the arm's own shoulder sits a little off the neck point,
  // as People has it, and the elbow bends the way People's bend says (1 down and back, -1 up and out)
  function fromRel(rel, bend, right, lean, B) {
    const L = lean * D, ox = (right ? 1.5 : -2.5) * Math.cos(L) - 3 * Math.sin(L), oy = (right ? 1.5 : -2.5) * Math.sin(L) + 3 * Math.cos(L);
    const dx = rel[0] - ox, dy = rel[1] - oy, full = Math.hypot(dx, dy), d = Math.min(full, (B.up + B.fore) * 0.999);
    const base = Math.atan2(dy, dx), cosA = (B.up * B.up + d * d - B.fore * B.fore) / (2 * B.up * d);
    const ang = base + (bend ?? 1) * Math.acos(clamp(cosA, -1, 1)), ex = Math.cos(ang) * B.up, ey = Math.sin(ang) * B.up;
    const sw = Math.atan2(ex, ey), r = full > d ? d / full : 1, fa = Math.atan2(dx * r - ex, dy * r - ey);
    let bd = fa - sw; while (bd > Math.PI) bd -= 2 * Math.PI; while (bd < -Math.PI) bd += 2 * Math.PI;
    return [sw / D, bd / D];
  }
  // keys as [count, changes] sorted by count, from an object keyed by count or a list of pairs
  const keyList = keys => (Array.isArray(keys) ? keys.map(k => [k[0], k[1]]) : Object.keys(keys).map(c => [Number(c), keys[c]])).sort((a, b) => a[0] - b[0]);
  const SWAP = { legL: 'legR', legR: 'legL', armL: 'armR', armR: 'armL' };
  // the move danced on the other side: left and right swapped, turns and sideways travel the other way
  function mirrorKey(k) {
    const o = {};
    for (const [n, v] of Object.entries(k)) {
      if (SWAP[n]) o[SWAP[n]] = v;
      else if (['side', 'twist', 'turn', 'sway', 'yaw', 'dz'].includes(n)) o[n] = -v;
      else if (n === 'weight') o[n] = v === 'L' ? 'R' : v === 'R' ? 'L' : typeof v === 'number' ? -v : v;
      else o[n] = v;
    }
    return o;
  }
  // a partner facing the dancer in a closed hold: the mirror image with forward and back swapped, so as one steps
  // forward the other steps back, and the two turn together
  function reflectKey(k) {
    const o = mirrorKey(k);
    for (const n of ['lean', 'dx', 'yaw']) if (o[n] != null) o[n] = -o[n];
    for (const n of ['legL', 'legR']) if (o[n] != null) { const l = limbOf(n, o[n]); o[n] = Object.assign({}, l, l.thigh != null ? { thigh: -l.thigh } : {}); }
    return o;
  }
  const clone = p => JSON.parse(JSON.stringify(p));
  // a key's changes laid over the pose before it
  function apply(prev, ch, B, where) {
    const p = clone(prev);
    for (const [n, v] of Object.entries(ch)) {
      if (BODY.includes(n)) p[n] = n === 'weight' ? (v === 'L' ? -1 : v === 'R' ? 1 : v === 'both' ? 0 : v) : v;
      else if (n === 'face') p.face = v;
      else if (LIMBS[n]) {
        const l = limbOf(n, v);
        if (n[0] === 'a' && l.to) p[n] = { to: l.to.slice(), bend: l.bend ?? 1 };
        else if (n[0] === 'a' && l.rel) {
          const a = fromRel(l.rel, l.bend, n === 'armR', p.lean, B), was = p[n].to ? STANCE[n] : p[n];
          p[n] = { swing: a[0], bend: a[1], raise: l.raise ?? was.raise, roll: l.roll ?? 0 };
        } else {
          const was = p[n].to ? STANCE[n] : p[n];
          for (const k of Object.keys(l)) if (!LIMBS[n].includes(k)) throw new Error(`Dance: ${where}: ${n} has no "${k}"`);
          p[n] = Object.assign({}, was, l);
        }
      } else if (!OTHER.includes(n)) throw new Error(`Dance: ${where}: unknown body element "${n}"`);
    }
    return p;
  }

  // ---------- compiling ----------
  const cache = new Map();
  function compile(def, o) {
    const body = o.body || 'man', role = o.role || 'lead', mode = role === 'follow' ? (def.partner && def.partner.follow) || 'mirror' : 'same';
    const id = `${def.id}|${body}|${role}|${!!o.mirror}`;
    if (cache.has(id) && cache.get(id).def === def) return cache.get(id);
    const B = BONES[body] || BONES.man, tf = mode === 'reflect' ? reflectKey : mode === 'mirror' ? mirrorKey : k => k;
    let src = keyList(def.keys).map(([c, k]) => [c, tf(k)]);
    // the follower's own changes, laid over the counts they name
    if (role === 'follow' && def.partner && def.partner.keys) for (const [c, k] of keyList(def.partner.keys)) {
      const at = src.find(e => e[0] === c);
      if (at) at[1] = Object.assign({}, at[1], k); else src.push([c, k]);
    }
    src.sort((a, b) => a[0] - b[0]);
    let base = def.base ? tf(def.base) : {};
    if (o.mirror) { src = src.map(([c, k]) => [c, mirrorKey(k)]); base = mirrorKey(base); }
    let cur = apply(STANCE, base, B, `${def.name} base`);
    const keys = src.map(([c, k]) => {
      if (!(c >= 1 && c < def.beats + 1)) throw new Error(`Dance: ${def.name}: count ${c} is outside its ${def.beats} counts`);
      cur = apply(cur, k, B, `${def.name} count ${c}`);
      return { at: c - 1, pose: cur, ease: k.ease || def.ease || 'hit' };
    });
    const C = { def, keys, B };
    cache.set(id, C);
    return C;
  }

  // ---------- between keys ----------
  // how a key is reached from the one before: 'hit' moves late and fast and lands on the count, 'smooth' eases over
  // the whole gap, 'linear' glides, 'spline' curves through the keys either side (for circles and rolls)
  const EASE = { hit: u => smooth((u - 0.55) / 0.45), smooth, linear: u => u, spline: u => u };
  function walk(fn, ...ps) {
    const [A, B] = [ps[1], ps[2]], out = {};
    for (const k of Object.keys(B)) {
      const v = B[k];
      if (typeof v === 'number') out[k] = fn(...ps.map(p => p[k]));
      else if (Array.isArray(v)) out[k] = v.map((_, i) => fn(...ps.map(p => p[k][i])));
      else if (v && typeof v === 'object') {
        // an arm held at a point and an arm posed by angles don't blend: it changes over halfway
        if (!!A[k].to !== !!v.to || ps.some(p => !!p[k].to !== !!v.to)) out[k] = clone(fn.half ? v : A[k]);
        else out[k] = walk(fn, ...ps.map(p => p[k]));
      } else out[k] = fn.half ? v : A[k];
    }
    return out;
  }
  function between(K, c, L) {
    const n = K.length;
    let i = n - 1;
    for (let k = 0; k < n; k++) if (K[k].at <= c) i = k;
    const A = K[i], B = K[(i + 1) % n];
    let t0 = A.at, t1 = B.at, cc = c;
    if (t1 <= t0) t1 += L;
    if (cc < t0) cc += L;
    const u = n === 1 ? 0 : clamp((cc - t0) / (t1 - t0), 0, 1), ease = B.ease, e = (EASE[ease] || EASE.hit)(u);
    // a turn carries on round rather than unwinding: each key's yaw is taken the nearest way round from the last
    const unwrap = (p, ref) => (p.yaw === ref ? p : Object.assign({}, p, { yaw: p.yaw + 360 * Math.round((ref - p.yaw) / 360) }));
    const pa = A.pose, pb = unwrap(B.pose, pa.yaw);
    if (ease === 'spline' && n > 2) {
      const p0 = unwrap(K[(i - 1 + n) % n].pose, pa.yaw), p3 = unwrap(K[(i + 2) % n].pose, pb.yaw);
      const f = (a, b, cq, d) => 0.5 * (2 * b + (-a + cq) * u + (2 * a - 5 * b + 4 * cq - d) * u * u + (-a + 3 * b - 3 * cq + d) * u * u * u);
      f.half = u >= 0.5;
      return walk(f, p0, pa, pb, p3);
    }
    const f = (_, a, b) => lerp(a, b, e);
    f.half = e >= 0.5;
    return walk(f, pa, pa, pb);
  }

  // ---------- arms in the round ----------
  // An arm as Body3D's limbs-out patch draws it: People's arm in the profile plane, [swing, bend], turned out about
  // the forward axis through the shoulder (out) and its forearm rolled about the upper arm (roll), all on the arm's
  // own side (x forward, y down, z away from the body). The upper arm points at latitude raise from the swing's
  // plane, and the bend folds the forearm the way the swing goes, then rolls it in by roll. An arm with no raise and
  // no roll stays People's own, so it draws the same without the patch.
  const v3 = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    unit: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  };
  const rotAbout = (v, k, t) => v3.add(v3.add(v3.mul(v, Math.cos(t)), v3.mul(v3.cross(k, v), Math.sin(t))), v3.mul(k, v3.dot(k, v) * (1 - Math.cos(t))));
  function armOf(a) {
    const sw = a.swing * D, bd = a.bend * D, ra = a.raise * D, ro = a.roll * D;
    if (Math.abs(a.raise) < 1e-6 && Math.abs(a.roll) < 1e-6) return { arm: [sw, bd] };
    // where the upper arm and the forearm point
    const u = [Math.sin(sw) * Math.cos(ra), Math.cos(sw) * Math.cos(ra), Math.sin(ra)], r = [Math.cos(sw), -Math.sin(sw), 0];
    const f = rotAbout(v3.add(v3.mul(u, Math.cos(bd)), v3.mul(r, Math.sin(bd))), u, ro);
    // People's arm hanging in the profile plane, turned out to point the upper arm at u
    const s2 = Math.asin(clamp(u[0], -1, 1)), out = Math.hypot(u[1], u[2]) < 1e-9 ? 0 : Math.atan2(u[2], u[1]);
    const b2 = Math.acos(clamp(v3.dot(u, f), -1, 1));
    // the forearm's fold in that plane, turned out with it, then rolled about the upper arm onto f
    const r0 = [Math.cos(s2), -Math.sin(s2) * Math.cos(out), -Math.sin(s2) * Math.sin(out)];
    const fp = v3.add(f, v3.mul(u, -v3.dot(u, f)));
    const roll = Math.hypot(...fp) < 1e-6 ? 0 : Math.atan2(v3.dot(fp, v3.cross(u, r0)), v3.dot(fp, r0));
    return { arm: [s2, b2], out, roll };
  }

  // ---------- partner holds ----------
  // closed: his left hand holds her right out to the side, his right on her back, her left on his shoulder. open:
  // one hand joined low between them, his left in her right, and the free arms dance. up raises the joined hands
  // overhead for a turn under them, kept over the middle as the follower turns.
  const HOLDS = {
    closed: (role, gap, up, yaw) => {
      const j = { to: [lerp(gap / 2, gap / 2 * Math.cos(yaw), up), lerp(-122, -172, up)], bend: -1 };
      return role === 'lead' ? { armL: j, armR: { to: [gap + 6, -92], bend: 1 } } : { armR: j, armL: { to: [gap - 6, -136], bend: 1 } };
    },
    open: (role, gap, up, yaw) => {
      const j = { to: [lerp(gap / 2, gap / 2 * Math.cos(yaw), up), lerp(-100, -172, up)], bend: -1 };
      return role === 'lead' ? { armL: j } : { armR: j };
    },
  };

  // ---------- the pose ----------
  function get(move) {
    const def = typeof move === 'string' ? MOVES[move] : move;
    if (!def) throw new Error(`Dance: no move "${move}"`);
    return def;
  }
  function pose(move, beats, o = {}) {
    const def = get(move), age = o.age || 0, bt = beats * (age >= 0.6 ? 0.5 : 1);
    const C = compile(def, o), q = between(C.keys, mod(bt, def.beats), def.beats);
    const amp = (o.amp ?? 1) * (1 - 0.45 * age);
    // the size of the move: everything but turns scaled about standing easy
    const sc = (v, s) => s + (v - s) * amp;
    for (const k of ['lean', 'side', 'twist', 'nod', 'turn', 'sway', 'weight', 'dx', 'dz', 'hop']) q[k] = sc(q[k], STANCE[k]);
    for (const n of ['legL', 'legR', 'armL', 'armR']) if (!q[n].to) for (const k of LIMBS[n]) q[n][k] = sc(q[n][k], STANCE[n][k]);
    // a dip in the knees on the beat
    const b = def.bounce || 0, dip = b * Math.exp(-5 * mod(bt - (def.bounceAt || 0), 1)) * amp + 5 * age;
    for (const n of ['legL', 'legR']) { q[n].knee += dip; q[n].thigh += dip / 2; }
    q.lean += 8 * age; q.nod += 5 * age;
    if (o.skirt) for (const n of ['legL', 'legR']) { q[n].thigh = clamp(q[n].thigh, -40, 75); q[n].knee = Math.min(q[n].knee, 110); }
    // partners' hands
    const P = def.partner;
    if (o.role && P && P.hold && HOLDS[P.hold]) Object.assign(q, HOLDS[P.hold](o.role, o.gap ?? P.gap ?? 70, clamp(q.hold, 0, 1), q.yaw * D));
    // the hips over the weighted foot, and swayed: the legs lean in under them and the body moves over
    const B = C.B, sway = q.sway + 4 * q.weight, s = Math.asin(clamp(sway / B.leg, -0.9, 0.9)) / D;
    const yaw = q.yaw * D, travel = [q.dx - sway * Math.sin(yaw), q.dz + sway * Math.cos(yaw)];
    const arms = [q.armL, q.armR].map(a => (a.to ? { to: a.to, bend: a.bend } : armOf(a)));
    return {
      lean: q.lean * D, tilt: q.nod * D, face: q.face, yaw, spin: q.spin, bob: -q.hop,
      legs: [[q.legL.thigh * D, q.legL.knee * D], [q.legR.thigh * D, q.legR.knee * D]],
      arms: arms.map(a => a.arm || a),
      legOut: [(q.legL.out + s) * D, (q.legR.out - s) * D],
      armOut: arms.map(a => a.out || 0), armRoll: arms.map(a => a.roll || 0),
      feet: [q.legL.point * D, q.legR.point * D],
      travel, shift: travel[0], side: q.side * D, twist: q.twist * D, turn: q.turn * D, sway,
    };
  }
  // both partners: the lead faces right and the follow faces him, gap apart
  function couple(move, beats, o = {}) {
    const def = get(move), gap = o.gap ?? (def.partner && def.partner.gap) ?? 70;
    return {
      gap,
      lead: pose(def, beats, Object.assign({}, o, o.lead, { role: 'lead', gap })),
      follow: pose(def, beats, Object.assign({ skirt: true }, o, o.follow, { role: 'follow', gap })),
    };
  }

  // ---------- drawing ----------
  // where to draw a posed dancer: the feet's screen point after the travel, the yaw for Body3D, and a roll of the
  // whole figure about its feet for a side bend (seen from the front). Body3D can't twist the torso, so a twist turns
  // the body most of the way with the shoulders.
  function place(p, x, y, s, base = 0, elev = 0.1) {
    const [dx, dz] = p.travel || [0, 0], cb = Math.cos(base), sb = Math.sin(base), yaw = base + (p.yaw || 0) + 0.6 * (p.twist || 0);
    return { x: x + (dx * cb - dz * sb) * s, y: y + (dx * sb + dz * cb) * Math.sin(elev) * s, yaw, roll: -(p.side || 0) * Math.sin(yaw) };
  }
  function draw(B3, g, look, p, x, y, s, base = 0, o = {}) {
    const q = place(p, x, y, s, base, B3.elev);
    g.save(); g.translate(q.x, q.y); if (q.roll) g.rotate(q.roll);
    const J = B3.draw(g, look, p, 0, 0, s, q.yaw, Object.assign({ spin: p.spin || 0 }, o));
    g.restore();
    return J;
  }

  // ---------- the moves ----------
  const MOVES = {};
  // a new move: { id, name, style, view: 'profile' | 'three' | 'front', beats (counts in a cycle), keys: { count:
  // changes }, base, ease, bounce, bounceAt, peak (its most telling count), from (where a short sample starts),
  // partner: { hold: 'closed' | 'open' | null, follow: 'mirror' | 'reflect' | 'same', gap, keys } }. It is checked
  // as it is added, so a misnamed element or a count past the cycle fails here.
  function move(def) {
    if (!def.id || !def.beats || !def.keys) throw new Error('Dance: a move needs an id, beats and keys');
    def.name = def.name || def.id;
    compile(def, {});
    if (def.partner) compile(def, { role: 'follow' });
    MOVES[def.id] = def;
    return def;
  }
  const list = () => Object.values(MOVES).map((m, i) => ({ n: i + 1, id: m.id, name: m.name, style: m.style, view: m.view, partner: !!m.partner, beats: m.beats }));

  const A = ARMS, G = LEGS;
  const MOVE_DEFS = [];
  const M = def => MOVE_DEFS.push(def);

  // ===== swing era =====
  // 1-4: back, tap behind, forward, kick; the arms scissor against the legs and the body swivels on the balls
  M({ id: 'charleston', name: 'Charleston', style: 'Swing era', view: 'profile', beats: 4, bounce: 8, peak: 4, keys: {
    1: { lean: -1, yaw: 12, legL: [-18, 3], legR: [5, 3], armL: { rel: [14, 30] }, armR: { rel: [-10, 36] } },
    2: { lean: 1, yaw: -12, legL: [-2, 7], legR: [-26, 20, 0, 25], armL: { rel: [24, 22] }, armR: { rel: [-14, 32] } },
    3: { lean: 3, yaw: 12, legL: [-8, 3], legR: [15, 3, 0, 0], armL: { rel: [-6, 36] }, armR: { rel: [16, 30] } },
    4: { lean: 7, nod: 3, yaw: -12, legL: [56, 9, 0, 25], legR: [1, 9], armL: { rel: [-16, 28] }, armR: { rel: [28, 18] } },
  } });
  // rock step back and replace, a triple step, a kick and step, a triple; open position, one hand joined; she turns
  // under on 5 to 8
  M({ id: 'lindy', name: 'Lindy hop', style: 'Swing era', view: 'profile', beats: 8, bounce: 9, peak: 5, partner: { hold: 'open', follow: 'mirror', gap: 86,
    keys: { 5: { yaw: 0, legL: [-12, 75, 0, 25], legR: [3, 8] }, 6: { yaw: 120, spin: 0.8, hold: 1, ease: 'smooth' }, 7: { yaw: 240, spin: 1, ease: 'smooth' }, 8: { yaw: 360, spin: 0.2, hold: 0, ease: 'smooth' } } },
  keys: {
    1: { lean: -6, legL: [-21, 3], legR: [6, 5], armR: [-15, 60, 10] },
    2: { lean: 2, legL: [-2, 5], legR: [7, 5] },
    3: { lean: 3, legL: [8, 24], legR: [-2, 6] }, 3.5: { legL: [-1, 6], legR: [9, 24] }, 4: { legL: [8, 24], legR: [-2, 6] },
    5: { lean: 6, legL: [-2, 7], legR: [36, 7, 0, 20], armR: [10, 80, 15] },
    6: { lean: 2, legL: [-3, 3], legR: [6, 3, 0, 0] },
    7: { lean: 3, legL: [-1, 6], legR: [9, 24] }, 7.5: { legL: [8, 24], legR: [-2, 6] }, 8: { legL: [-1, 6], legR: [9, 24], armR: [-15, 60, 10] },
  } });
  // East Coast swing, six counts: triple step left, triple step right, rock step back
  M({ id: 'jitterbug', name: 'Jitterbug', style: 'Swing era', view: 'profile', beats: 6, bounce: 11, peak: 5, partner: { hold: 'open', follow: 'mirror', gap: 74 }, keys: {
    1: { lean: 4, weight: 'L', legL: [6, 20], legR: [-3, 8], armR: [-10, 60, 18] }, 1.5: { weight: 'R', legL: [0, 8], legR: [5, 20] }, 2: { weight: 'L', legL: [6, 20], legR: [-3, 8] },
    3: { weight: 'R', legL: [-3, 8], legR: [6, 20], armR: [0, 70, 22] }, 3.5: { weight: 'L', legL: [5, 20], legR: [0, 8] }, 4: { weight: 'R', legL: [-3, 8], legR: [6, 20] },
    5: { lean: -7, weight: 'L', legL: [-24, 4, 0, 20], legR: [6, 6], armR: [-20, 50, 15] },
    6: { lean: 3, weight: 'R', legL: [-3, 6, 0, 0], legR: [5, 6], armR: [-10, 60, 18] },
  } });

  // ===== 1950s and 60s =====
  // pat the thighs, clap, wave the right hand over the left and the left over the right, fist on fist each way, and
  // thumb over each shoulder like a hitchhiker; the knees keep time
  M({ id: 'handjive', name: 'Hand jive', style: '1950s and 60s', view: 'front', beats: 8, bounce: 7, peak: 5, base: { legL: [4, 14, 4], legR: [4, 14, 4] }, keys: {
    1: { armL: [22, 20, -6, 0], armR: [22, 20, -6, 0], nod: 4 },
    2: { armL: A.clap, armR: A.clap, nod: -2 },
    3: { armL: [30, 95, -10, 70], armR: [38, 100, -10, 75] },
    4: { armL: [38, 100, -10, 75], armR: [30, 95, -10, 70] },
    5: { armL: [26, 105, -14, 60], armR: [36, 110, -14, 65], face: 'glad' },
    6: { armL: [36, 110, -14, 65], armR: [26, 105, -14, 60] },
    7: { armL: A.hang, armR: [40, 140, 30, -30], turn: 20 },
    8: { armR: A.hang, armL: [40, 140, 30, -30], turn: -20 },
  } });
  // facing us, the hips, knees and feet swivel together each beat and the forearms swing against them, working down
  // low over a bar and back up
  M({ id: 'twist', name: 'The twist', style: '1950s and 60s', view: 'three', beats: 8, ease: 'smooth', peak: 5, keys: {
    1: { yaw: 35, lean: 6, legL: [12, 18, 4], legR: [12, 18, 4], armL: [5, 85, 18], armR: [35, 55, 18] },
    2: { yaw: -35, legL: [20, 34], legR: [20, 34], armL: [35, 55, 18], armR: [5, 85, 18] },
    3: { yaw: 35, lean: 10, legL: [28, 50], legR: [28, 50], armL: [5, 85, 18], armR: [35, 55, 18] },
    4: { yaw: -35, legL: [34, 62], legR: [34, 62], armL: [35, 55, 18], armR: [5, 85, 18] },
    5: { yaw: 35, lean: 14, legL: [38, 70], legR: [38, 70], armL: [5, 85, 18], armR: [35, 55, 18] },
    6: { yaw: -35, legL: [32, 58], legR: [32, 58], armL: [35, 55, 18], armR: [5, 85, 18] },
    7: { yaw: 35, lean: 9, legL: [24, 42], legR: [24, 42], armL: [5, 85, 18], armR: [35, 55, 18] },
    8: { yaw: -35, legL: [16, 26], legR: [16, 26], armL: [35, 55, 18], armR: [5, 85, 18] },
  } });
  // up on the balls of the feet, the heels swivel out and in as one foot steps back, the other, each beat
  M({ id: 'mashedpotato', name: 'Mashed potato', style: '1950s and 60s', view: 'three', beats: 2, bounce: 8, peak: 1, base: { lean: 8 }, keys: {
    1: { yaw: 14, legL: [4, 16, -2, 15], legR: [-10, 55, 10, 30], armL: [30, 90, 10, 20], armR: [0, 90, 10, 20] },
    2: { yaw: -14, legL: [-10, 55, 10, 30], legR: [4, 16, -2, 15], armL: [0, 90, 10, 20], armR: [30, 90, 10, 20] },
  } });
  // a crawl stroke with each arm in turn while the hip pops out the other way
  M({ id: 'swim', name: 'The swim', style: '1950s and 60s', view: 'profile', beats: 4, ease: 'smooth', bounce: 6, peak: 1.5, base: { legL: [6, 18, 4], legR: [6, 18, 4] }, keys: {
    1: { sway: -6, lean: 8, armR: [150, 20, 10], armL: [-20, 40, 8] },
    2: { sway: 6, armR: [60, 30, 6], armL: [70, 90, 10] },
    3: { sway: -6, armR: [-20, 40, 8], armL: [150, 20, 10] },
    4: { sway: 6, armR: [70, 90, 10], armL: [60, 30, 6] },
  } });
  // a trotting hop-step, "1 and 2": the free knee comes up high on each count, the fists bounce at the waist
  M({ id: 'pony', name: 'The pony', style: '1950s and 60s', view: 'three', beats: 2, peak: 1, base: { lean: 6, armL: [10, 120, 8, 20], armR: [10, 120, 8, 20] }, keys: {
    1: { hop: 4, legR: [4, 12], legL: [48, 75, 2, 20], armL: [18, 125, 8, 20], armR: [0, 115, 8, 20] },
    1.5: { hop: 0, legL: [4, 18], legR: [8, 20] },
    2: { hop: 4, legL: [4, 12], legR: [48, 75, 2, 20], armL: [0, 115, 8, 20], armR: [18, 125, 8, 20] },
    2.5: { hop: 0, legR: [4, 18], legL: [8, 20] },
  } });
  // a fighter's crouch with the feet apart, and the hands climbing an imaginary tree in turn as the head bobs
  M({ id: 'monkey', name: 'The monkey', style: '1950s and 60s', view: 'front', beats: 2, bounce: 9, peak: 1, base: { lean: 10, legL: [14, 30, 8], legR: [14, 30, 8] }, keys: {
    1: { nod: 10, armR: [160, 30, 15], armL: [40, 110, 10] },
    2: { nod: -4, armL: [160, 30, 15], armR: [40, 110, 10] },
  } });
  // the hands at face level, wrists crossed in front of the chest, then thrown out to the sides on the beat with a jerk
  // of the head back
  M({ id: 'jerk', name: 'The jerk', style: '1950s and 60s', view: 'front', beats: 2, bounce: 8, peak: 1, base: { legL: [8, 20, 5], legR: [8, 20, 5] }, keys: {
    1: { lean: -5, nod: -8, armL: A.surrender, armR: A.surrender },
    2: { lean: 4, nod: 4, armL: A.crossed, armR: A.crossed },
  } });

  // ===== disco =====
  // "and 1 2 3": rock back on the and, replace on 1, step forward on 2, close on 3, a three-beat basic over the
  // music's fours; one hand joined, and she turns under on the second basic
  M({ id: 'hustle', name: 'Hustle', style: 'Disco', view: 'profile', beats: 6, bounce: 8, peak: 2, partner: { hold: 'open', follow: 'mirror', gap: 70,
    keys: { 4: { yaw: 0, hold: 0.5 }, 5: { yaw: 180, spin: 1, hold: 1, ease: 'smooth' }, 6: { yaw: 360, spin: 0.2, hold: 0, ease: 'smooth' } } },
  keys: {
    1: { lean: 2, legL: [-3, 7], legR: [6, 7], armR: [-10, 90, 10] }, 2: { lean: 5, legL: [-7, 3], legR: [17, 3] }, 3: { lean: 2, legL: [-1, 3], legR: [2, 3] },
    3.5: { lean: -3, legL: [-20, 3], legR: [5, 3] },
    4: { lean: 2, legL: [-3, 7], legR: [6, 7] }, 5: { lean: 5, legL: [-7, 3], legR: [17, 3] }, 6: { lean: 2, legL: [-1, 3], legR: [2, 3] },
    6.5: { lean: -3, legL: [-20, 3], legR: [5, 3] },
  } });
  // a line walking back three and touching with a clap, forward three and touching with a clap
  M({ id: 'busstop', name: 'Bus Stop', style: 'Disco', view: 'profile', beats: 8, bounce: 7, peak: 4, keys: {
    1: { lean: -2, dx: -14, legL: [-14, 3], legR: [10, 3], armL: { rel: [-8, 40] }, armR: { rel: [14, 40] } },
    2: { dx: -28, legL: [10, 3], legR: [-14, 3], armL: { rel: [14, 40] }, armR: { rel: [-8, 40] } },
    3: { dx: -42, legL: [-14, 3], legR: [10, 3], armL: { rel: [-8, 40] }, armR: { rel: [14, 40] } },
    4: { lean: 1, legL: [-1, 5], legR: [10, 23, 0, 20], armL: { rel: [24, 21] }, armR: { rel: [25, 20] } },
    5: { lean: 3, dx: -28, legL: [14, 3], legR: [-11, 3, 0, 0], armL: { rel: [-8, 40] }, armR: { rel: [14, 40] } },
    6: { dx: -14, legL: [-11, 3], legR: [14, 3], armL: { rel: [14, 40] }, armR: { rel: [-8, 40] } },
    7: { dx: 0, legL: [14, 3], legR: [-11, 3], armL: { rel: [-8, 40] }, armR: { rel: [14, 40] } },
    8: { lean: 1, legL: [-1, 5], legR: [10, 23, 0, 20], armL: { rel: [24, 21] }, armR: { rel: [25, 20] } },
  } });
  // point up and out on 1, down across the body to the hip on 2, the hip popping with it; then four beats of hand rolls
  M({ id: 'point', name: 'Disco point', style: 'Disco', view: 'three', beats: 8, bounce: 10, peak: 2, base: { armL: A.hips }, keys: {
    1: { lean: -1, nod: 5, sway: -3, legL: [-1, 8], legR: [5, 8], armR: A.pointDown },
    2: { lean: 5, nod: -9, sway: 5, legL: [-3, 5], legR: [13, 12, 3, 15], armR: A.pointUp },
    3: { lean: -1, nod: 5, sway: -3, legL: [-1, 8], legR: [5, 8], armR: A.pointDown },
    4: { lean: 5, nod: -9, sway: 5, legL: [-3, 5], legR: [13, 12, 3, 15], armR: A.pointUp },
    5: { lean: 2, nod: 0, sway: 0, legL: [-2, 6], legR: [12, 7], armL: [30, 100, 10, 0], armR: [40, 100, 10, 0], ease: 'spline' },
    5.5: { legL: [-9, 6], legR: [2, 7], armL: [45, 80, 10], armR: [25, 110, 10], ease: 'spline' },
    6: { legL: [-2, 6], legR: [12, 7], armL: [40, 100, 10], armR: [30, 100, 10], ease: 'spline' },
    6.5: { legL: [-9, 6], legR: [2, 7], armL: [25, 110, 10], armR: [45, 80, 10], ease: 'spline' },
    7: { legL: [-2, 6], legR: [12, 7], armL: [30, 100, 10], armR: [40, 100, 10], ease: 'spline' },
    7.5: { legL: [-9, 6], legR: [2, 7], armL: [45, 80, 10], armR: [25, 110, 10], ease: 'spline' },
    8: { legL: [-2, 6], legR: [12, 7], armL: [40, 100, 10], armR: [30, 100, 10], ease: 'spline' },
    8.5: { legL: [-9, 6], legR: [2, 7], armL: [25, 110, 10], armR: [45, 80, 10], ease: 'spline' },
  } });
  // side by side facing us: apart on 1 and 3, the hips swung out into the partner's on 2 and 4, knees bent, hands up
  M({ id: 'bump', name: 'The bump', style: 'Disco', view: 'front', beats: 2, bounce: 6, peak: 2, partner: { hold: null, follow: 'mirror', gap: 60 }, keys: {
    1: { lean: 2, side: 0, sway: 0, yaw: 0, legL: [-2, 6, 3], legR: [4, 6, 3], armL: [20, 90, 12], armR: [20, 90, 12] },
    2: { lean: -2, side: 10, sway: -11, yaw: 25, dz: -6, legL: [12, 30, 5], legR: [14, 30, 3], armL: [120, 60, 30], armR: [130, 60, 30] },
  } });
  // the letters with the arms: Y up and out, M hands to the head, C curved to one side, A hands meeting overhead; then
  // two claps overhead
  M({ id: 'ymca', name: 'YMCA', style: 'Disco', view: 'front', beats: 8, bounce: 7, peak: 1, keys: {
    1: { armL: A.Y, armR: A.Y, nod: -6, legL: [0, 6, 6], legR: [0, 6, 6] },
    2: { armL: A.M, armR: A.M, nod: 4 },
    3: { side: 8, armR: [150, 70, 40, 100], armL: [70, 40, -50, 30], nod: 0 },
    4: { side: 0, armL: A.A, armR: A.A },
    5: { armL: [180, 20, -8], armR: [180, 20, -8], weight: 'R', legL: [6, 22, 3, 20] },
    6: { armL: A.Y, armR: A.Y, weight: 'both', legL: [0, 6, 6, 0] },
    7: { armL: [180, 20, -8], armR: [180, 20, -8], weight: 'L', legR: [6, 22, 3, 20] },
    8: { armL: A.Y, armR: A.Y, weight: 'both', legR: [0, 6, 6, 0] },
  } });

  // ===== line and party dances =====
  // a vine right and left with a scuff, back three with a touch, a rock forward and back; a sample starts at 9
  M({ id: 'electricslide', name: 'Electric slide', style: 'Line and party', view: 'three', beats: 16, bounce: 6, peak: 11, from: 9, keys: {
    1: { dz: 10, legR: [0, 4, 12], legL: [0, 4, 4], armL: A.hang, armR: A.hang },
    2: { dz: 20, legL: [-8, 10, -10, 10], legR: [0, 4, 4] },
    3: { dz: 30, legR: [0, 4, 12], legL: [0, 4, 4] },
    4: { legL: [24, 4, 0, -10], legR: [0, 6, 2] },
    5: { dz: 20, legL: [0, 4, 12], legR: [0, 4, 4] },
    6: { dz: 10, legR: [-8, 10, -10, 10], legL: [0, 4, 4] },
    7: { dz: 0, legL: [0, 4, 12], legR: [0, 4, 4] },
    8: { legR: [24, 4, 0, -10], legL: [0, 6, 2] },
    9: { dx: -10, legR: [-14, 4, 2, 0], legL: [10, 4, 2], armL: A.swingF, armR: A.swingB },
    10: { dx: -20, legL: [-14, 4, 2], legR: [10, 4, 2], armL: A.swingB, armR: A.swingF },
    11: { dx: -30, legR: [-14, 4, 2], legL: [10, 4, 2], armL: A.swingF, armR: A.swingB },
    12: { legL: [4, 22, 2, 25], legR: [0, 4, 2], armL: A.clap, armR: A.clap },
    13: { dx: -18, lean: 6, legL: [18, 4, 2, 0], legR: [-8, 6, 2], armL: A.hang, armR: A.hang },
    14: { legR: [6, 22, 2, 25], legL: [4, 4, 2] },
    15: { dx: -30, lean: -2, legR: [-16, 4, 2, 0], legL: [8, 6, 2] },
    16: { dx: 0, lean: 2, legL: [6, 22, 2, 25], legR: [0, 4, 2] },
  } });
  // both arms out in turn, palms down then up, hands to the other shoulders, behind the head, to the front of the
  // other hip, to the back of the hips, and a roll of the hips
  M({ id: 'macarena', name: 'Macarena', style: 'Line and party', view: 'three', beats: 16, bounce: 6, peak: 5, keys: {
    1: { armR: [88, 4, -8, 0] }, 2: { armL: [88, 4, -8, 0] },
    3: { armR: [88, 10, -8, 0] }, 4: { armL: [88, 10, -8, 0] },
    5: { armR: A.shoulder }, 6: { armL: A.shoulder },
    7: { armR: A.head }, 8: { armL: A.head },
    9: { armR: A.hipF }, 10: { armL: A.hipF },
    11: { armR: A.hipB }, 12: { armL: A.hipB },
    13: { sway: 8, legL: [6, 16, 4], legR: [6, 16, 4] }, 14: { sway: -8 }, 15: { sway: 8 },
    16: { sway: 0, hop: 3, armL: A.hang, armR: A.hang, legL: [0, 6, 2], legR: [0, 6, 2] },
  } });
  // "to the right": four side-togethers right, four left, heel touches, and walking it out; a sample starts at 5
  M({ id: 'cupidshuffle', name: 'Cupid shuffle', style: 'Line and party', view: 'front', beats: 16, bounce: 8, peak: 9, from: 5, keys: {
    1: { dz: 9, legR: [0, 6, 10], legL: [0, 6, 2], armL: [20, 70, 15], armR: [20, 70, 15] }, 1.5: { legR: [0, 6, 2], legL: [0, 10, 4, 20] },
    2: { dz: 18, legR: [0, 6, 10], legL: [0, 6, 2] }, 2.5: { legR: [0, 6, 2], legL: [0, 10, 4, 20] },
    3: { dz: 27, legR: [0, 6, 10], legL: [0, 6, 2] }, 3.5: { legR: [0, 6, 2], legL: [0, 10, 4, 20] },
    4: { dz: 36, legR: [0, 6, 10], legL: [0, 6, 2] }, 4.5: { legR: [0, 10, 4, 20], legL: [0, 6, 2] },
    5: { dz: 27, legL: [0, 6, 10], legR: [0, 6, 2] }, 5.5: { legL: [0, 6, 2], legR: [0, 10, 4, 20] },
    6: { dz: 18, legL: [0, 6, 10], legR: [0, 6, 2] }, 6.5: { legL: [0, 6, 2], legR: [0, 10, 4, 20] },
    7: { dz: 9, legL: [0, 6, 10], legR: [0, 6, 2] }, 7.5: { legL: [0, 6, 2], legR: [0, 10, 4, 20] },
    8: { dz: 0, legL: [0, 6, 10], legR: [0, 6, 2] }, 8.5: { legL: [0, 6, 2], legR: [0, 6, 2, 0] },
    9: { legR: [26, 2, 6, -25], legL: [0, 12, 2], armL: [15, 30, 20], armR: [15, 30, 20] }, 9.5: { legR: [0, 6, 2, 0] },
    10: { legL: [26, 2, 6, -25], legR: [0, 12, 2] }, 10.5: { legL: [0, 6, 2, 0] },
    11: { legR: [26, 2, 6, -25], legL: [0, 12, 2] }, 11.5: { legR: [0, 6, 2, 0] },
    12: { legL: [26, 2, 6, -25], legR: [0, 12, 2] }, 12.5: { legL: [0, 6, 2, 0] },
    13: { legL: [30, 50, 2], armL: A.swingB, armR: A.swingF }, 14: { legL: [0, 6, 2], legR: [30, 50, 2], armL: A.swingF, armR: A.swingB },
    15: { legR: [0, 6, 2], legL: [30, 50, 2], armL: A.swingB, armR: A.swingF }, 16: { legL: [0, 6, 2], legR: [0, 6, 2], armL: A.hang, armR: A.hang },
  } });
  // side right, left behind, side right, touch and clap; and back the other way
  M({ id: 'grapevine', name: 'Grapevine', style: 'Line and party', view: 'front', beats: 8, bounce: 6, peak: 2, keys: {
    1: { dz: 10, legR: [0, 4, 12], legL: [0, 4, 4], armL: [10, 30, 25], armR: [10, 30, 25] },
    2: { dz: 20, legL: [-10, 12, -10, 10], legR: [0, 4, 6] },
    3: { dz: 30, legR: [0, 4, 12], legL: [0, 4, 4] },
    4: { legL: [4, 22, 0, 25], legR: [0, 6, 2], armL: A.clap, armR: A.clap },
    5: { dz: 20, legL: [0, 4, 12], legR: [0, 4, 4], armL: [10, 30, 25], armR: [10, 30, 25] },
    6: { dz: 10, legR: [-10, 12, -10, 10], legL: [0, 4, 6] },
    7: { dz: 0, legL: [0, 4, 12], legR: [0, 4, 4] },
    8: { legR: [4, 22, 0, 25], legL: [0, 6, 2], armL: A.clap, armR: A.clap },
  } });
  // a square on the floor: forward left, side right, close; back right, side left, close
  M({ id: 'boxstep', name: 'Box step', style: 'Line and party', view: 'three', beats: 8, ease: 'smooth', peak: 3, keys: {
    1: { dx: 8, legL: [20, 4], legR: [-12, 6], armL: A.swingB, armR: A.swingF },
    3: { dx: 14, dz: 10, legL: [-2, 4, 2], legR: [0, 6, 14], armL: A.hang, armR: A.hang },
    4: { legL: [0, 4, 2], legR: [0, 4, 2] },
    5: { dx: 6, legR: [-20, 4], legL: [12, 6], armR: A.swingB, armL: A.swingF },
    7: { dx: 0, dz: 0, legR: [2, 4, 2], legL: [0, 6, 14], armL: A.hang, armR: A.hang },
    8: { legL: [0, 4, 2], legR: [0, 4, 2] },
  } });
  // step right, touch left beside it with a clap; step left, touch right
  M({ id: 'steptouch', name: 'Step touch', style: 'Line and party', view: 'front', beats: 4, bounce: 9, peak: 2, keys: {
    1: { dz: 10, weight: 'R', legR: [0, 6, 4], legL: [0, 6, 10], armL: [20, 40, 30], armR: [20, 40, 30] },
    2: { legL: [2, 24, 0, 25], legR: [0, 6, 2], armL: A.clap, armR: A.clap },
    3: { dz: 0, weight: 'L', legL: [0, 6, 4], legR: [0, 6, 10], armL: [20, 40, 30], armR: [20, 40, 30] },
    4: { legR: [2, 24, 0, 25], legL: [0, 6, 2], armL: A.clap, armR: A.clap },
  } });
  // kick forward, step down on the ball of that foot, change the weight to the other; each foot in turn
  M({ id: 'kickballchange', name: 'Kick ball change', style: 'Line and party', view: 'three', beats: 4, peak: 1, base: { legL: [0, 8], legR: [0, 8] }, keys: {
    1: { lean: -3, legR: [45, 6, 0, 30], legL: [0, 10], armL: [30, 60, 15], armR: [-10, 40, 15] },
    1.5: { lean: 2, legR: [-6, 16, 0, 25], legL: [4, 10] },
    2: { legR: [-2, 8, 0, 0], legL: [4, 8], armL: A.hang, armR: A.hang },
    3: { lean: -3, legL: [45, 6, 0, 30], legR: [0, 10], armR: [30, 60, 15], armL: [-10, 40, 15] },
    3.5: { lean: 2, legL: [-6, 16, 0, 25], legR: [4, 10] },
    4: { legL: [-2, 8, 0, 0], legR: [4, 8], armL: A.hang, armR: A.hang },
  } });
  // pushing a cart down an aisle, then reaching up to a shelf, taking something down and dropping it in
  M({ id: 'shoppingcart', name: 'Shopping cart', style: 'Line and party', view: 'three', beats: 4, bounce: 8, peak: 3, keys: {
    1: { lean: 10, dx: 6, legL: [16, 8], legR: [-10, 8], armL: [55, 60, -6], armR: [55, 60, -6] },
    2: { dx: 0, legL: [-10, 8], legR: [16, 8], armL: [45, 65, -6], armR: [45, 65, -6] },
    3: { lean: -4, yaw: 30, nod: -12, legL: [0, 6], legR: [6, 6, 0, 15], armR: [130, 10, 50] },
    4: { lean: 8, yaw: 0, nod: 4, armR: [50, 50, -10] },
  } });
  // a hand behind the head and the other arm straight out, ticking round in three jerks and sweeping back
  M({ id: 'sprinkler', name: 'Sprinkler', style: 'Line and party', view: 'three', beats: 4, peak: 2, base: { armL: A.head, legL: [6, 14, 5], legR: [6, 14, 5] }, keys: {
    1: { yaw: 25, armR: [90, 4, 88, 0], ease: 'smooth' },
    2: { yaw: 5, armR: [90, 4, 60, 0] },
    3: { yaw: -15, armR: [90, 4, 32, 0] },
    4: { yaw: -35, armR: [90, 4, 5, 0] },
  } });

  // ===== hip hop =====
  // a knee up while the standing foot slides back, then the foot drops in front as the back foot slides on and lifts;
  // the legs swap each beat and the arms pump
  M({ id: 'runningman', name: 'Running man', style: 'Hip hop', view: 'profile', beats: 2, ease: 'smooth', peak: 1.5, base: { lean: 7, nod: 2 }, keys: {
    1: { legL: [-23, 52], legR: [18, 6, 0, 0], armL: A.pumpF, armR: A.pumpB },
    1.5: { legL: [69, 97, 0, 20], legR: [-6, 6] },
    2: { legL: [18, 6, 0, 0], legR: [-23, 52], armL: A.pumpB, armR: A.pumpF },
    2.5: { legR: [69, 97, 0, 20], legL: [-6, 6] },
  } });
  // a backward skip: one foot kicks back as the other scoots, chest back and arms flung down; then it steps down
  // behind as the other knee hitches up, chest forward and elbows up
  M({ id: 'rogerrabbit', name: 'Roger Rabbit', style: 'Hip hop', view: 'profile', beats: 2, peak: 1, keys: {
    1: { lean: -6, hop: 3, legR: [-32, 22, 0, 30], legL: [6, 18], armL: [-10, 10, 25], armR: [-10, 10, 25] },
    1.5: { lean: 2, hop: 0, legR: [-12, 14, 0, 10], legL: [44, 70, 0, 20], armL: [25, 110, 10], armR: [25, 110, 10] },
    2: { lean: -6, hop: 3, legL: [-32, 22, 0, 30], legR: [6, 18], armL: [-10, 10, 25], armR: [-10, 10, 25] },
    2.5: { lean: 2, hop: 0, legL: [-12, 14, 0, 10], legR: [44, 70, 0, 20], armL: [25, 110, 10], armR: [25, 110, 10] },
  } });
  // fists together stirring a big pot in front of the chest, the body rocking with them, knees bent
  M({ id: 'cabbagepatch', name: 'Cabbage patch', style: 'Hip hop', view: 'three', beats: 2, ease: 'spline', bounce: 8, peak: 1, base: { lean: 8, legL: [10, 24, 6], legR: [10, 24, 6] }, keys: {
    1: { sway: 6, side: -5, armR: [20, 75, 22, 30], armL: [28, 72, -32, 40] },
    1.5: { sway: 0, side: 0, armR: [40, 52, -10, 28], armL: [40, 52, -10, 28] },
    2: { sway: -6, side: 5, armL: [20, 75, 22, 30], armR: [28, 72, -32, 40] },
    2.5: { sway: 0, side: 0, armL: [8, 100, -8, 30], armR: [8, 100, -8, 30] },
  } });
  // facing each other, each hops and kicks a foot out at the other, the feet passing, then the other foot
  M({ id: 'kidnplay', name: 'Kid \'n Play kick step', style: 'Hip hop', view: 'profile', beats: 2, peak: 1, partner: { hold: null, follow: 'mirror', gap: 120 }, keys: {
    1: { hop: 5, lean: -4, legR: [3, 14], legL: [55, 10, 0, 25], armL: [-25, 40, 12], armR: [35, 60, 12] },
    1.5: { hop: 0, lean: 2, legL: [8, 30, 0, 10], legR: [3, 12] },
    2: { hop: 5, lean: -4, legL: [3, 14], legR: [55, 10, 0, 25], armR: [-25, 40, 12], armL: [35, 60, 12] },
    2.5: { hop: 0, lean: 2, legR: [8, 30, 0, 10], legL: [3, 12] },
  } });
  // stiff, square and stopped dead between moves: the forearms come up at right angles one at a time, the body turns
  // in jerks and the head follows late
  M({ id: 'robot', name: 'Robot', style: 'Hip hop', view: 'three', beats: 8, peak: 3, base: { lean: 0, nod: 0, legL: [0, 2, 4], legR: [0, 2, 4], face: 'glad' }, keys: {
    1: { armR: [0, 90, 6, 0], armL: [0, 0, 6, 0] },
    2: { armL: [0, 90, 6, 0] },
    3: { yaw: 30, armR: [90, 90, 0, 0] },
    4: { nod: 10 },
    5: { yaw: -30, nod: 0, armR: [0, 90, 6, 0], armL: [90, 90, 0, 0] },
    6: { armL: [90, 0, 0, 0] },
    7: { yaw: 0, armL: [0, 90, 6, 0], armR: [0, 0, 6, 0] },
    8: { armL: [0, 0, 6, 0] },
  } });
  // the body dropping to one side on each beat, a shoulder and the knees going down with it, the fists swinging
  M({ id: 'wop', name: 'The wop', style: 'Hip hop', view: 'front', beats: 8, peak: 1, base: { legL: [4, 10, 6], legR: [4, 10, 6] }, keys: {
    1: { side: 12, sway: -5, legL: [14, 34, 6], legR: [14, 34, 6], armR: [-5, 70, 30], armL: [40, 100, 10] }, 1.5: { side: 0, sway: 0, legL: [4, 10, 6], legR: [4, 10, 6], armR: [20, 90, 10], armL: [20, 90, 10] },
    2: { side: 12, sway: -5, legL: [14, 34, 6], legR: [14, 34, 6], armR: [-5, 70, 30], armL: [40, 100, 10] }, 2.5: { side: 0, sway: 0, legL: [4, 10, 6], legR: [4, 10, 6], armR: [20, 90, 10], armL: [20, 90, 10] },
    3: { side: 12, sway: -5, legL: [14, 34, 6], legR: [14, 34, 6], armR: [-5, 70, 30], armL: [40, 100, 10] }, 3.5: { side: 0, sway: 0, legL: [4, 10, 6], legR: [4, 10, 6], armR: [20, 90, 10], armL: [20, 90, 10] },
    4: { side: 12, sway: -5, legL: [14, 34, 6], legR: [14, 34, 6], armR: [-5, 70, 30], armL: [40, 100, 10] }, 4.5: { side: 0, sway: 0, legL: [4, 10, 6], legR: [4, 10, 6], armR: [20, 90, 10], armL: [20, 90, 10] },
    5: { side: -12, sway: 5, legL: [14, 34, 6], legR: [14, 34, 6], armL: [-5, 70, 30], armR: [40, 100, 10] }, 5.5: { side: 0, sway: 0, legL: [4, 10, 6], legR: [4, 10, 6], armR: [20, 90, 10], armL: [20, 90, 10] },
    6: { side: -12, sway: 5, legL: [14, 34, 6], legR: [14, 34, 6], armL: [-5, 70, 30], armR: [40, 100, 10] }, 6.5: { side: 0, sway: 0, legL: [4, 10, 6], legR: [4, 10, 6], armR: [20, 90, 10], armL: [20, 90, 10] },
    7: { side: -12, sway: 5, legL: [14, 34, 6], legR: [14, 34, 6], armL: [-5, 70, 30], armR: [40, 100, 10] }, 7.5: { side: 0, sway: 0, legL: [4, 10, 6], legR: [4, 10, 6], armR: [20, 90, 10], armL: [20, 90, 10] },
    8: { side: -12, sway: 5, legL: [14, 34, 6], legR: [14, 34, 6], armL: [-5, 70, 30], armR: [40, 100, 10] }, 8.5: { side: 0, sway: 0, legL: [4, 10, 6], legR: [4, 10, 6], armR: [20, 90, 10], armL: [20, 90, 10] },
  } });
  // gliding backward: one foot slides back flat while the other stands on its ball with the knee bent, swapping each
  // beat; four counts back, a turn, and four back the other way
  M({ id: 'moonwalk', name: 'Moonwalk', style: 'Hip hop', view: 'profile', beats: 8, ease: 'linear', peak: 2, base: { lean: 4, armL: [10, 70, 6], armR: [10, 70, 6] }, keys: {
    1: { dx: 0, legL: [-8, 2, 1, 0], legR: [12, 32, 1, 45] }, 2: { dx: -10, legR: [-8, 2, 1, 0], legL: [12, 32, 1, 45] },
    3: { dx: -20, legL: [-8, 2, 1, 0], legR: [12, 32, 1, 45] }, 4: { dx: -30, legR: [-8, 2, 1, 0], legL: [12, 32, 1, 45] },
    4.5: { dx: -34, yaw: 0, legL: [0, 6], legR: [0, 6, 1, 0] },
    5: { dx: -40, yaw: 180, legL: [-8, 2, 1, 0], legR: [12, 32, 1, 45], ease: 'smooth' }, 6: { dx: -30, legR: [-8, 2, 1, 0], legL: [12, 32, 1, 45] },
    7: { dx: -20, legL: [-8, 2, 1, 0], legR: [12, 32, 1, 45] }, 8: { dx: -10, legR: [-8, 2, 1, 0], legL: [12, 32, 1, 45] },
    8.5: { dx: -5, yaw: 180, legL: [0, 6], legR: [0, 6, 1, 0] },
  } });
  // leaning back a little, the shoulders rocking side to side as each hand in turn brushes back over the hair
  M({ id: 'dougie', name: 'Dougie', style: 'Hip hop', view: 'front', beats: 4, bounce: 9, peak: 1, base: { lean: -4, legL: [6, 16, 6], legR: [6, 16, 6] }, keys: {
    1: { side: 8, sway: -4, nod: -6, armR: [150, 120, 40, -20], armL: [10, 30, 12] },
    2: { side: -8, sway: 4, nod: 0, armR: [10, 30, 12], armL: [20, 40, 12] },
    3: { side: -8, sway: 4, nod: -6, armL: [150, 120, 40, -20], armR: [10, 30, 12] },
    4: { side: 8, sway: -4, nod: 0, armL: [10, 30, 12], armR: [20, 40, 12] },
  } });
  // one leg out to the side, knee bent, its knee rolling in and out, the body leaning away; the other leg after four
  M({ id: 'stankyleg', name: 'Stanky leg', style: 'Hip hop', view: 'front', beats: 8, ease: 'smooth', peak: 1.5, base: { armL: [20, 50, 30], armR: [20, 50, 30] }, keys: {
    1: { side: 10, sway: 6, legR: [6, 12, 2], legL: [16, 50, 2] }, 1.5: { legL: [16, 50, 30] },
    2: { legL: [16, 50, 2] }, 2.5: { legL: [16, 50, 30] }, 3: { legL: [16, 50, 2] }, 3.5: { legL: [16, 50, 30] }, 4: { legL: [16, 50, 2] }, 4.5: { legL: [16, 50, 30] },
    5: { side: -10, sway: -6, legL: [6, 12, 2], legR: [16, 50, 2] }, 5.5: { legR: [16, 50, 30] },
    6: { legR: [16, 50, 2] }, 6.5: { legR: [16, 50, 30] }, 7: { legR: [16, 50, 2] }, 7.5: { legR: [16, 50, 30] }, 8: { legR: [16, 50, 2] }, 8.5: { legR: [16, 50, 30] },
  } });
  // a lunge out to the side with the knee bent, one arm cracking forward like a whip, the other fist at the chest
  M({ id: 'whip', name: 'Whip', style: 'Hip hop', view: 'front', beats: 4, peak: 1, keys: {
    1: { lean: 8, sway: 8, legR: [12, 40, 14], legL: [0, 4, 12], armR: [85, 15, 30, 0], armL: A.chest },
    2: { lean: 3, sway: 2, legR: [6, 16, 8], legL: [2, 8, 8], armR: [30, 90, 20, 0], armL: [15, 80, 10] },
    3: { lean: 8, sway: 8, legR: [12, 40, 14], legL: [0, 4, 12], armR: [85, 15, 30, 0], armL: A.chest },
    4: { lean: 3, sway: 2, legR: [6, 16, 8], legL: [2, 8, 8], armR: [30, 90, 20, 0], armL: [15, 80, 10] },
  } });
  // one hand up in the air, swaying, while the body rocks side to side over bent knees
  M({ id: 'naenae', name: 'Nae nae', style: 'Hip hop', view: 'front', beats: 4, ease: 'smooth', bounce: 8, peak: 1, base: { legL: [10, 26, 6], legR: [10, 26, 6] }, keys: {
    1: { side: -7, sway: 6, armR: [170, 25, 25], armL: [15, 40, 15] },
    2: { side: 7, sway: -6, armR: [170, 25, 5], armL: [25, 60, 15] },
    3: { side: -7, sway: 6, armR: [170, 25, 25], armL: [15, 40, 15] },
    4: { side: 7, sway: -6, armR: [170, 25, 5], armL: [25, 60, 15] },
  } });
  // the head dropped into the crook of one elbow, the other arm thrown straight up and out; then the other way
  M({ id: 'dab', name: 'Dab', style: 'Hip hop', view: 'front', beats: 4, peak: 2, keys: {
    1: { lean: 2, nod: 0, turn: 0, armL: A.hang, armR: A.hang },
    2: { lean: 10, nod: 24, turn: -30, side: -6, armL: [95, 120, -40, 100], armR: [180, 4, 45, 0] },
    3: { lean: 2, nod: 0, turn: 0, side: 0, armL: A.hang, armR: A.hang },
    4: { lean: 10, nod: 24, turn: 30, side: 6, armR: [95, 120, -40, 100], armL: [180, 4, 45, 0] },
  } });
  // both arms straight, swung to one side and the other, one passing in front of the body and one behind, the hips
  // swinging the opposite way
  M({ id: 'floss', name: 'Floss', style: 'Hip hop', view: 'front', beats: 2, ease: 'smooth', peak: 1, base: { legL: [4, 10, 4], legR: [4, 10, 4] }, keys: {
    1: { sway: -11, armL: [30, 4, -42, 0], armR: [-30, 4, 42, 0] },
    1.5: { sway: 0, armL: [-24, 4, 8, 0], armR: [24, 4, 8, 0] },
    2: { sway: 11, armL: [-30, 4, 42, 0], armR: [30, 4, -42, 0] },
    2.5: { sway: 0, armL: [24, 4, 8, 0], armR: [-24, 4, 8, 0] },
  } });

  // ===== shuffle =====
  // standing on one foot and gliding sideways on its heel and toe while the free knee kicks out to the side each beat;
  // four beats out and four back on the other foot
  M({ id: 'tstep', name: 'T-step', style: 'Shuffle', view: 'front', beats: 8, ease: 'spline', peak: 1.25, base: { lean: 4, armL: [16, 70, 20], armR: [16, 70, 20] }, keys: {
    1: { dz: 0, yaw: 0, legL: [0, 12, 2], legR: [3, 14, 10] }, 1.25: { yaw: 16, legR: [6, 26, 34, 20] }, 1.5: { dz: 4, yaw: 0, legR: [4, 18, 18] }, 1.75: { yaw: -16, legR: [2, 12, 8] },
    2: { dz: 7, yaw: 0, legR: [3, 14, 10] }, 2.25: { yaw: 16, legR: [6, 26, 34, 20] }, 2.5: { dz: 11, yaw: 0, legR: [4, 18, 18] }, 2.75: { yaw: -16, legR: [2, 12, 8] },
    3: { dz: 14, yaw: 0, legR: [3, 14, 10] }, 3.25: { yaw: 16, legR: [6, 26, 34, 20] }, 3.5: { dz: 18, yaw: 0, legR: [4, 18, 18] }, 3.75: { yaw: -16, legR: [2, 12, 8] },
    4: { dz: 21, yaw: 0, legR: [3, 14, 10] }, 4.25: { yaw: 16, legR: [6, 26, 34, 20] }, 4.5: { dz: 25, yaw: 0, legR: [4, 18, 18] }, 4.75: { yaw: -16, legR: [0, 12, 2] },
    5: { dz: 28, yaw: 0, legR: [0, 12, 2], legL: [3, 14, 10] }, 5.25: { yaw: -16, legL: [6, 26, 34, 20] }, 5.5: { dz: 24, yaw: 0, legL: [4, 18, 18] }, 5.75: { yaw: 16, legL: [2, 12, 8] },
    6: { dz: 21, yaw: 0, legL: [3, 14, 10] }, 6.25: { yaw: -16, legL: [6, 26, 34, 20] }, 6.5: { dz: 17, yaw: 0, legL: [4, 18, 18] }, 6.75: { yaw: 16, legL: [2, 12, 8] },
    7: { dz: 14, yaw: 0, legL: [3, 14, 10] }, 7.25: { yaw: -16, legL: [6, 26, 34, 20] }, 7.5: { dz: 10, yaw: 0, legL: [4, 18, 18] }, 7.75: { yaw: 16, legL: [2, 12, 8] },
    8: { dz: 7, yaw: 0, legL: [3, 14, 10] }, 8.25: { yaw: -16, legL: [6, 26, 34, 20] }, 8.5: { dz: 3, yaw: 0, legL: [4, 18, 18] }, 8.75: { yaw: 16, legL: [0, 12, 2] },
  } });
  // the shuffle's Charleston: kick forward across with the toe turned in, step back, kick back, step forward, the
  // standing heel swivelling with each kick
  M({ id: 'shufflecharleston', name: 'Charleston shuffle', style: 'Shuffle', view: 'three', beats: 4, bounce: 7, peak: 1, base: { lean: 4, armL: [10, 70, 15], armR: [10, 70, 15] }, keys: {
    1: { yaw: 15, legR: [42, 10, -8, 25], legL: [2, 14], armL: [40, 70, 15], armR: [-20, 60, 15] },
    2: { yaw: -10, legR: [-6, 12], legL: [6, 10], armL: [10, 70, 15], armR: [10, 70, 15] },
    3: { yaw: -15, legL: [-30, 40, 6, 25], legR: [2, 14], armR: [40, 70, 15], armL: [-20, 60, 15] },
    4: { yaw: 10, legL: [6, 10, 1, 0], legR: [-4, 12], armL: [10, 70, 15], armR: [10, 70, 15] },
  } });

  // ===== Latin =====
  // forward and back break, "1 2 3, 5 6 7": forward left, replace, close; back right, replace, close; the hips over
  // each weighted foot
  M({ id: 'salsa', name: 'Salsa', style: 'Latin', view: 'profile', beats: 8, peak: 1, partner: { hold: 'closed', follow: 'reflect', gap: 46 }, keys: {
    1: { lean: 4, weight: 'L', legL: [18, 6], legR: [-12, 8, 1, 15] },
    2: { lean: 1, weight: 'R', legL: [14, 4, 1, 10], legR: [-6, 14] },
    3: { lean: 2, weight: 'both', legL: [0, 8], legR: [2, 8, 1, 0] },
    5: { lean: -2, weight: 'R', legR: [-18, 6], legL: [10, 8, 1, 15] },
    6: { lean: 1, weight: 'L', legR: [-14, 4, 1, 10], legL: [6, 14] },
    7: { lean: 2, weight: 'both', legR: [0, 8, 1, 0], legL: [2, 8, 1, 0] },
  } });
  // "2 3 4 and 1": rock forward, replace, a chasse to the side; rock back, replace, chasse the other way
  M({ id: 'chacha', name: 'Cha-cha', style: 'Latin', view: 'three', beats: 8, peak: 4.5, partner: { hold: 'closed', follow: 'reflect', gap: 56 }, keys: {
    1: { dz: 0, weight: 'R', legR: [0, 6, 6], legL: [0, 8, 2] },
    2: { lean: 4, weight: 'L', legL: [18, 4], legR: [-12, 10, 1, 15] },
    3: { lean: 1, weight: 'R', legL: [10, 6, 1, 10], legR: [-4, 10] },
    4: { lean: 2, dz: -8, weight: 'L', legL: [0, 6, 10], legR: [0, 8, 2] }, 4.5: { dz: -11, weight: 'R', legR: [0, 8, 3], legL: [0, 8, 3] },
    5: { dz: -19, weight: 'L', legL: [0, 6, 10], legR: [0, 8, 2] },
    6: { lean: -1, weight: 'R', legR: [-18, 4], legL: [12, 10, 1, 15] },
    7: { lean: 2, weight: 'L', legR: [-10, 6, 1, 10], legL: [4, 10] },
    8: { dz: -11, weight: 'R', legR: [0, 6, 10], legL: [0, 8, 2] }, 8.5: { dz: -8, weight: 'L', legL: [0, 8, 3], legR: [0, 8, 3] },
  } });
  // salsa's older cousin danced as a shine on its own and breaking on 2, with the arms up and bent at the elbows
  M({ id: 'mambo', name: 'Mambo', style: 'Latin', view: 'three', beats: 8, bounce: 4, peak: 2, base: { armL: [40, 90, 40, -20], armR: [40, 90, 40, -20] }, keys: {
    1: { weight: 'both', legL: [2, 10, 1, 15], legR: [0, 8] },
    2: { lean: 5, weight: 'L', legL: [20, 6, 1, 0], legR: [-12, 10, 1, 20], armL: [60, 70, 40, -20], armR: [20, 100, 40, -20] },
    3: { lean: 1, weight: 'R', legL: [14, 4, 1, 10], legR: [-5, 14], armL: [40, 90, 40, -20], armR: [40, 90, 40, -20] },
    4: { lean: 2, weight: 'both', legL: [0, 8, 1, 0], legR: [2, 8] },
    5: { legR: [2, 10, 1, 15] },
    6: { lean: -2, weight: 'R', legR: [-20, 6, 1, 0], legL: [10, 10, 1, 20], armR: [60, 70, 40, -20], armL: [20, 100, 40, -20] },
    7: { lean: 1, weight: 'L', legR: [-14, 4, 1, 10], legL: [5, 14], armL: [40, 90, 40, -20], armR: [40, 90, 40, -20] },
    8: { lean: 2, weight: 'both', legR: [0, 8, 1, 0], legL: [2, 8] },
  } });
  // a march, one step a beat, the knee of the free leg bending in and the hips rolling over the standing foot;
  // closed hold, sidestepping four and back four
  M({ id: 'merengue', name: 'Merengue', style: 'Latin', view: 'three', beats: 8, ease: 'smooth', peak: 1, partner: { hold: 'closed', follow: 'reflect', gap: 52 }, keys: {
    1: { dz: -6, weight: 'L', legL: [0, 4, 6], legR: [6, 26, 0, 15] }, 2: { dz: -6, weight: 'R', legR: [0, 4, 2], legL: [6, 26, 0, 15] },
    3: { dz: -12, weight: 'L', legL: [0, 4, 6], legR: [6, 26, 0, 15] }, 4: { dz: -12, weight: 'R', legR: [0, 4, 2], legL: [6, 26, 0, 15] },
    5: { dz: -6, weight: 'L', legL: [0, 4, 2], legR: [6, 26, 0, 15] }, 6: { dz: -6, weight: 'R', legR: [0, 4, 6], legL: [6, 26, 0, 15] },
    7: { dz: 0, weight: 'L', legL: [0, 4, 2], legR: [6, 26, 0, 15] }, 8: { dz: 0, weight: 'R', legR: [0, 4, 6], legL: [6, 26, 0, 15] },
  } });
  // "1 a 2": forward right, the left closes on its ball, the weight goes back to the right, with the samba bounce in the
  // knees; then back on the left
  M({ id: 'samba', name: 'Samba', style: 'Latin', view: 'three', beats: 4, bounce: 13, peak: 1, base: { armL: [40, 60, 50, 0], armR: [60, 80, 20, 0] }, keys: {
    1: { lean: 5, weight: 'R', legR: [16, 14], legL: [-8, 20, 1, 20], armR: [80, 40, 20], armL: [10, 40, 50] },
    1.75: { lean: -2, weight: 'L', legL: [8, 10, 1, 25], legR: [10, 24] },
    2: { lean: 2, weight: 'R', legR: [10, 18], legL: [8, 12, 1, 15] },
    3: { lean: -5, weight: 'L', legL: [-16, 14], legR: [8, 20, 1, 20], armL: [80, 40, 20], armR: [10, 40, 50] },
    3.75: { lean: 2, weight: 'R', legR: [-8, 10, 1, 25], legL: [-10, 24] },
    4: { lean: -1, weight: 'L', legL: [-10, 18], legR: [-8, 12, 1, 15] },
  } });

  // ===== ballroom =====
  // three counts to a half box: forward left down into the knee, side right rising onto the toes, close and lower;
  // back right, side left, close
  M({ id: 'waltz', name: 'Waltz box', style: 'Ballroom', view: 'three', beats: 6, ease: 'smooth', peak: 2, partner: { hold: 'closed', follow: 'reflect', gap: 52 }, keys: {
    1: { dx: 10, hop: 0, legL: [16, 18], legR: [-14, 16, 1, 20] },
    2: { dz: 10, hop: 2, legR: [0, 2, 12, 20], legL: [0, 2, 2, 20] },
    3: { hop: 1, legR: [0, 4, 2, 10], legL: [0, 4, 2, 10] },
    4: { dx: 0, hop: 0, legR: [-16, 18], legL: [14, 16, 1, 20] },
    5: { dz: 0, hop: 2, legL: [0, 2, 12, 20], legR: [0, 2, 2, 20] },
    6: { hop: 1, legL: [0, 4, 2, 10], legR: [0, 4, 2, 10] },
  } });
  // slow, slow, quick, quick: two long walks forward, a side step and a close; then the same back
  M({ id: 'foxtrot', name: 'Foxtrot', style: 'Ballroom', view: 'profile', beats: 12, ease: 'smooth', peak: 3, partner: { hold: 'closed', follow: 'reflect', gap: 46 }, keys: {
    1: { dx: 14, legL: [22, 6], legR: [-16, 10, 1, 20] },
    3: { dx: 28, legR: [22, 6, 1, 0], legL: [-16, 10, 1, 20] },
    5: { dz: -8, hop: 1, legL: [0, 4, 10, 10], legR: [0, 4, 2, 10] },
    6: { hop: 0, legR: [0, 6, 2, 0], legL: [0, 6, 2, 0] },
    7: { dx: 14, legR: [-22, 6], legL: [16, 10, 1, 20] },
    9: { dx: 0, legL: [-22, 6, 1, 0], legR: [16, 10, 1, 20] },
    11: { dz: 0, hop: 1, legR: [0, 4, 10, 10], legL: [0, 4, 2, 10] },
    12: { hop: 0, legL: [0, 6, 2, 0], legR: [0, 6, 2, 0] },
  } });
  // stalking walks low in the knees, slow, slow, then quick, quick, slow with a snap of the heads; and back
  M({ id: 'tango', name: 'Tango walk', style: 'Ballroom', view: 'profile', beats: 16, peak: 6, partner: { hold: 'closed', follow: 'reflect', gap: 46 }, base: { legL: [0, 16], legR: [0, 16] }, keys: {
    1: { dx: 12, legL: [24, 16], legR: [-18, 20, 1, 20] },
    3: { dx: 24, legR: [24, 16, 1, 0], legL: [-18, 20, 1, 20] },
    5: { dx: 32, legL: [16, 16, 1, 0], legR: [-14, 20, 1, 20] },
    6: { dz: 8, turn: -60, legR: [0, 16, 12, 0], legL: [0, 18, 2] },
    7: { turn: 0, legL: [0, 18, 2, 20], legR: [0, 16, 6, 0] },
    9: { dx: 20, dz: 0, legR: [-24, 16, 1, 0], legL: [18, 20, 1, 20] },
    11: { dx: 8, legL: [-24, 16, 1, 0], legR: [18, 20, 1, 20] },
    13: { dx: 0, legR: [-16, 16], legL: [14, 20, 1, 20] },
    14: { dz: 0, turn: -60, legL: [0, 16, 2, 0], legR: [0, 18, 2] },
    15: { turn: 0, legR: [0, 18, 2, 0], legL: [0, 16, 2] },
  } });
  // the New Yorker: from facing, both turn open toward us and step through, replace, and chasse back to face; then
  // the other way
  M({ id: 'chachacross', name: 'Cha-cha cross', style: 'Ballroom', view: 'profile', beats: 8, peak: 2, partner: { hold: 'open', follow: 'mirror', gap: 64 }, keys: {
    1: { yaw: 0, legL: [0, 6, 3], legR: [0, 8, 6] },
    2: { yaw: 75, lean: 4, legL: [22, 4, 0, 0], legR: [-14, 10, 1, 20], armR: A.side },
    3: { yaw: 40, lean: 1, legL: [10, 6, 1, 10], legR: [-4, 10], armR: [10, 40, 40] },
    4: { yaw: 0, legR: [0, 6, 8], legL: [0, 8, 2], armR: A.hang }, 4.5: { legR: [0, 8, 3], legL: [0, 8, 3] }, 5: { legR: [0, 6, 8], legL: [0, 8, 2] },
    6: { yaw: -75, lean: 4, legR: [22, 4, 0, 0], legL: [-14, 10, 1, 20], armR: A.side },
    7: { yaw: -40, lean: 1, legR: [10, 6, 1, 10], legL: [-4, 10], armR: [10, 40, 40] },
    8: { yaw: 0, legL: [0, 6, 8], legR: [0, 8, 2], armR: A.hang }, 8.5: { legL: [0, 8, 3], legR: [0, 8, 3] },
  } });
  // two walks, then he lunges forward into his knee and lowers her back over his arm, her leg extended and pointed;
  // held, and brought up
  M({ id: 'dip', name: 'Dip', style: 'Ballroom', view: 'profile', beats: 8, ease: 'smooth', peak: 5, partner: { hold: 'closed', follow: 'reflect', gap: 44,
    keys: { 3: { lean: 0 }, 4: { lean: -40, nod: -18, face: 'closed', legL: [40, 2, 1, 35], legR: [-6, 30] }, 6: { lean: -44, nod: -20, legL: [44, 2, 1, 40], legR: [-6, 34] },
      7: { lean: -10, nod: -4, face: 'glad', legL: [10, 6, 1, 10], legR: [-2, 10] }, 8: { lean: 2, nod: -2, legL: [0, 4, 1, 0], legR: [0, 4] } } },
  keys: {
    1: { dx: 8, legL: [18, 6], legR: [-14, 8, 1, 20] },
    2: { dx: 16, legR: [18, 6, 1, 0], legL: [-14, 8, 1, 20] },
    3: { dx: 16, legL: [0, 6, 1, 0], legR: [0, 6] },
    4: { dx: 24, lean: 16, nod: 6, legL: [36, 52, 1, 0], legR: [-30, 6, 1, 25] },
    6: { lean: 18, nod: 8, legL: [38, 56], legR: [-32, 6, 1, 25] },
    7: { dx: 18, lean: 6, nod: 0, legL: [14, 18], legR: [-12, 8, 1, 10] },
    8: { dx: 16, lean: 2, legL: [2, 6], legR: [-2, 6, 1, 0] },
  } });
  // slow, slow: a small step on 1, a close on 3, a soft rise and fall, heads close in a closed hold
  M({ id: 'slow', name: 'Slow dance', style: 'Ballroom', view: 'profile', beats: 4, ease: 'smooth', bounce: 6, peak: 1, partner: { hold: 'closed', follow: 'reflect', gap: 58 }, base: { lean: 5 }, keys: {
    1: { nod: -5, legL: [-6, 7], legR: [9, 7] },
    3: { nod: -7, legL: [-1, 3], legR: [2, 3] },
  } });

  MOVE_DEFS.forEach(move);
  return { pose, couple, place, draw, move, list, MOVES, ARMS, LEGS, STANCE, BONES };
});
