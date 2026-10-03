// Swing: swinging a two-handed tool overhead, an axe splitting wood, a maul or a sledgehammer, the way a person who
// splits wood does it and an animator draws it. The feet stay planted a little wider than the shoulders, the knees
// soft. He lifts with the bottom hand at the handle's end and the top hand sliding up toward the head, the tool
// going up in front and over, the back straightening and arching a touch and the chin lifting. He holds a moment at
// the top with the head of the tool up behind his own. The strike is fast and accelerating and lands exactly on the
// hit: the top hand slides down to meet the bottom hand, the knees bend, the hips drop, the torso folds from the hips
// and the arms end long, the handle near level. The tool stops dead, or carries on down through the wood to the
// block, he settles, and the recovery flows into the next lift. Blows close together shorten the lift, and in a long
// gap he rests the tool across his thighs and breathes. Geometry and poses only, in Turn's terms. The film draws the
// figure with Turn.figure, and the wood.
//
// The floor frame is the figure's own, x forward, y down and z to its right, in centimetres from the floor point
// under the hips as he stands. Times are in seconds.
//
//   const P = Swing.plan({ tool: 'axe', hits: [1.76, 3.52, 5.28] });
//   const s = P.at(t);                                    // { phase, u, index, since, until, impact, bit, figure }
//   TN.figure(Ly, { at, look, face, ...Swing.figure(s, { yaw: 40, head: 25 }) });
//   // put the log's top at P.target, on a block P.through lower
//
//   Swing.plan(o)       the whole performance, every blow timed to its hit
//   Swing.figure(s, v)  a moment of it as Turn.figure's options, seen from yaw, the head turned a further head
//   Swing.check(plan)   the plan measured through Turn.pose: the bit off its mark, hands off the handle, feet, wrists
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(() => require('./turn.js'));
  else root.Swing = factory(() => (typeof Turn !== 'undefined' ? Turn : null));
})(typeof self !== 'undefined' ? self : this, function (turnLib) {
  'use strict';
  const DEG = Math.PI / 180;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, u) => a + (b - a) * u;
  const seg = (t, a, b) => (b > a ? clamp((t - a) / (b - a)) : t >= b ? 1 : 0);
  const smooth = u => { u = clamp(u); return u * u * (3 - 2 * u); };
  // a soft min: min(a, b) with the corner rounded over a width of k
  const smin = (a, b, k) => (a + b - Math.sqrt((a - b) * (a - b) + k * k)) / 2;
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const mix = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
  const lib = () => { const T = turnLib && turnLib(); if (!T) throw new Error('Swing: load turn.js first'); return T; };

  // ---------- time ----------
  // A smooth path through keys [[t, values], ...]: a monotone cubic, so it never overshoots a key and two equal keys
  // hold still between them. It is at rest at each end unless open says that end keeps its speed.
  function curve(keys, open = [false, false]) {
    const n = keys.length, ts = keys.map(k => k[0]), vs = keys.map(k => k[1]), m = vs[0].length;
    const tan = vs.map(() => new Array(m).fill(0));
    for (let c = 0; c < m; c++) {
      const del = [];
      for (let k = 0; k < n - 1; k++) del.push((vs[k + 1][c] - vs[k][c]) / (ts[k + 1] - ts[k]));
      for (let k = 1; k < n - 1; k++) {
        if (del[k - 1] * del[k] <= 0) continue;
        const h0 = ts[k] - ts[k - 1], h1 = ts[k + 1] - ts[k], w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
        tan[k][c] = (w1 + w2) / (w1 / del[k - 1] + w2 / del[k]);
      }
      if (open[0]) tan[0][c] = del[0];
      if (open[1]) tan[n - 1][c] = del[n - 2];
    }
    return t => {
      if (t <= ts[0]) return vs[0].slice();
      if (t >= ts[n - 1]) return vs[n - 1].slice();
      let k = 0;
      while (t > ts[k + 1]) k++;
      const h = ts[k + 1] - ts[k], s = (t - ts[k]) / h, s2 = s * s, s3 = s2 * s;
      const a = 2 * s3 - 3 * s2 + 1, b = s3 - 2 * s2 + s, c = -2 * s3 + 3 * s2, d = s3 - s2;
      return vs[k].map((v, i) => a * v + b * h * tan[k][i] + c * vs[k + 1][i] + d * h * tan[k + 1][i]);
    };
  }

  // ---------- the state ----------
  // A moment of the swing is a state: hx, the hips forward of the floor point; drop, how far the knees' bend lowers
  // them; lean, the torso folded forward from the hips, and head, the head's pitch down, in radians; heel, the heels
  // lifted; g, the middle of the bottom hand's grip in the floor frame; th, the handle's angle up from level and
  // forward, and ps, its swing out of that plane toward the top hand's side; slide, the top hand up the handle from
  // the bottom one. Keys are states, and the curve between them runs through each of these.
  const pack = s => [s.hx, s.drop, s.lean, s.head, s.heel, s.g[0], s.g[1], s.g[2], s.th, s.ps, s.slide];
  const unpack = v => ({ hx: v[0], drop: v[1], lean: v[2], head: v[3], heel: v[4], g: [v[5], v[6], v[7]], th: v[8], ps: v[9], slide: v[10] });

  // how long each part of a blow takes, in seconds: the strike, the hold at the top, the lift up from rest, coming
  // down to rest, the least rest worth taking, and each kind's carry after the bit lands
  const TIME = { strike: 0.24, hold: 0.14, up: 0.85, down: 0.7, rest: 0.4, split: 0.07, stick: 0.035, glance: 0.1 };
  // the strike's keys along its path, and the power that makes it late and fast
  const WHIP = { at: [0, 0.33, 0.68, 1], power: 1.7 };

  // Swing.plan(o): the performance. o:
  //   tool      'axe', 'maul' or 'sledge', or { kind, length, grip, slide, colors, ... } over Turn.TOOLS' sizes: grip is
  //             the bottom hand's middle from the butt (6) and slide how far up from it the top hand goes (40)
  //   hits      when the bit lands, in seconds, 0.7 s or more apart; or { t, kind, target } each, kind 'split' (through
  //             the wood to the block), 'stick' (buried and wrenched out) or 'glance' (off the side of it)
  //   target    where the bit lands, [forward, up as a negative y, right] from the floor point under the hips. Leave
  //             it out, or its forward part null, for where a level handle and long arms put it; P.target says where
  //   through   how far below the target a splitting blow carries on, to the block's top (30)
  //   hand      the top hand, 'right' or 'left'
  //   start     when he takes the tool up from rest, at most 1.4 s before the first hit; end, when he is at rest again
  //   amp       the size of the swing (1): how far up and back over his head the tool goes, and how deep he folds
  //   stance    half the gap between the ankles (20), and toe, how far each foot turns out in degrees (12)
  //   side      how far to the top hand's side the tool goes up and over (13), so it clears his face; 0 is dead centre
  //   body      Turn's BODY overrides
  // It returns { at(t), keys(i), hits, target, through, tool, start, end, hand, stance, body }.
  function plan(o = {}) {
    const TN = lib(), B = { ...TN.BODY, ...(o.body || {}) }, k = (B.thigh + B.shin) / 85;
    const to = typeof o.tool === 'string' ? { kind: o.tool } : o.tool || {}, kind = to.kind || 'axe';
    const tool = { grip: 6, slide: 40, ...(TN.TOOLS[kind] || TN.TOOLS.axe), ...to, kind };
    const s = o.hand === 'left' ? -1 : 1, amp = o.amp ?? 1, through = o.through ?? 30, w = o.stance ?? 20 * k, toe = o.toe ?? 12, side = o.side ?? 13 * k;
    // from the bottom grip along the handle and out along the bit to the middle of the edge
    const A1 = tool.length - tool.eye + tool.strike[1] - tool.grip, A2 = tool.strike[0], near = 9.5;
    const dirOf = (th, ps) => [Math.cos(th) * Math.cos(ps), -Math.sin(th), s * Math.cos(th) * Math.sin(ps)];
    const bitOf = (th, ps) => [Math.sin(th) * Math.cos(ps), Math.cos(th), s * Math.sin(th) * Math.sin(ps)];
    // an arm's reach to a grip, and how long it is at the end of a blow
    const reach = (B.upper + B.fore) * 0.9995 + 5.2, long = reach * 0.955;

    // the body: the hips as high as both legs reach less the knees' bend, and a point of the leaning torso
    const legs = (B.thigh + B.shin) * 0.997;
    const hipY = st => -B.ankle - 0.7 * st.heel - Math.sqrt(legs * legs - st.hx * st.hx - (w - B.hipW) * (w - B.hipW)) + st.drop;
    const torso = (st, p) => { const c = Math.cos(st.lean), q = Math.sin(st.lean); return [st.hx + p[0] * c - p[1] * q, hipY(st) + p[0] * q + p[1] * c, p[2] || 0]; };
    const shoulder = (st, side = 0) => torso(st, [B.sh[0], B.sh[1], side * B.sh[2]]);
    const eye = st => torso(st, [B.ear[0] + 6.5, B.ear[1] - 0.5, 0]);
    const edgeOf = st => add(st.g, add(mul(dirOf(st.th, st.ps), A1), mul(bitOf(st.th, st.ps), A2)));
    // the head's pitch that keeps the face on a point, the eyes doing the other half
    const watch = (st, p) => { const e = eye(st); return 0.5 * Math.atan2(p[1] - e[1], Math.max(1, p[0] - e[0])); };
    // the top hand no further up the handle than its arm reaches
    const slideTo = (st, want) => {
      const v = sub(st.g, shoulder(st, s)), d = dirOf(st.th, st.ps), b = dot(v, d), disc = b * b - dot(v, v) + (reach - 1) * (reach - 1);
      return Math.max(near, disc > 0 ? smin(want, -b + Math.sqrt(disc), 2) : near);
    };

    // ---------- the keys ----------
    // at rest, the tool across the thighs: the bottom hand at one hip, the top hand up by the head at the other
    const rest = () => {
      const st = { hx: 0, drop: 1.4 * k, lean: 0.04, head: 0.1, heel: 0, th: 14 * DEG, ps: 80 * DEG };
      st.g = [13 * k, hipY(st) + 12 * k, -s * 15 * k]; st.slide = slideTo(st, 38 * k);
      return st;
    };
    // the body at a blow's end: the hips back and down and the torso folded, further with each fold
    const folded = (a, fold = 0, more = 0) => ({ hx: (-9 * a - 0.1 * more + fold) * k, drop: (3 + 7 * a + 0.2 * more + fold) * k, lean: 0.3 + 0.28 * a + 0.005 * more + 0.06 * fold, heel: 0 });
    // The blow's end, the edge on the point e: the body folded, and the handle as near level as leaves the top
    // hand's arm long and the hands clear of the thighs. He folds further for a low or a far mark, and by more for a
    // blow that carries on down.
    const land = (e, a, ps, more = 0) => {
      let best = null;
      for (let fold = 0; fold <= 6; fold++) {
        const st = { ...folded(a, fold, more), ps, slide: near }, sh = shoulder(st, s);
        for (let d = -45; d <= 20; d += 0.5) {
          const th = d * DEG, dir = dirOf(th, ps), g = sub(e, add(mul(dir, A1), mul(bitOf(th, ps), A2))), far = len(sub(add(g, mul(dir, near)), sh));
          const cost = Math.abs(d) * (more ? 0.2 : 0.6) + fold * 2.5 + Math.max(0, far - long) * 4 + Math.max(0, long * 0.84 - far) * 1.5 + Math.max(0, st.hx + 24 * k - g[0]) * 3;
          if (!best || cost < best.cost) best = { cost, far: far - reach, st: { ...st, th, g } };
        }
      }
      best.st.head = watch(best.st, e);
      return best.st;
    };
    // where a level handle and long arms put the bit, at a height
    const natural = (y, a) => {
      for (let fold = 0; ; fold++) {
        const sh = shoulder(folded(a, fold), s), dy = y - A2 - sh[1], out = long * long - dy * dy - sh[2] * sh[2];
        if (out > 400 || fold === 6) return sh[0] + Math.sqrt(Math.max(400, out)) + A1 - near;
      }
    };
    // The top of the lift: the hands over the forehead, the handle back over the head, heels a little off the floor.
    // A smaller swing stops short of that, the hands lower and further forward and the handle less far over.
    const top = (a, e, more = 0) => {
      const st = { hx: -2 * a * k, drop: 0.8 * k, lean: -0.07 * a - 0.012 * more, heel: 2.2 * a, th: (58 + 64 * a + 4 * more) * DEG, ps: -4 * DEG };
      st.g = add(shoulder(st), [(28 - 16 * a) * k, -(6 + 32 * a + more) * k, s * side * 0.85]);
      st.slide = slideTo(st, 23 * k); st.head = watch(st, e) - 0.2 * a;
      return st;
    };
    // partway up: the tool upright in front of the chest, the top hand high on the handle
    const mid = (e, ps) => {
      const st = { hx: -1 * k, drop: 2 * k, lean: 0.12, heel: 0, th: 75 * DEG, ps };
      st.g = add(shoulder(st), [30 * k, 18 * k, s * side]); st.slide = slideTo(st, tool.slide * k); st.head = watch(st, e) - 0.05;
      return st;
    };
    // drawing the tool back off the block, the hands in at the belt and the head of it coming up
    const pull = (e, ps) => {
      const st = { hx: -5 * k, drop: 5 * k, lean: 0.3, heel: 0, th: 28 * DEG, ps };
      st.g = add(shoulder(st), [24 * k, 40 * k, s * side * 0.4]); st.slide = slideTo(st, 15 * k); st.head = watch(st, e);
      return st;
    };
    // The strike between the top and the landing: the hands swing round the shoulders, pressed in a little on the
    // way, the handle turns a little behind them and the body folds late.
    const between = (A, Z, wa, wb, e) => {
      const st = { hx: lerp(A.hx, Z.hx, wb), drop: lerp(A.drop, Z.drop, wb), lean: lerp(A.lean, Z.lean, wb), heel: A.heel * (1 - wa), th: lerp(A.th, Z.th, wa * 1.02), ps: lerp(A.ps, Z.ps, wa) };
      const ra = sub(A.g, shoulder(A)), rz = sub(Z.g, shoulder(Z)), ang = v => Math.atan2(v[0], -v[1]);
      const an = lerp(ang(ra), ang(rz), wa * 0.92), r = lerp(Math.hypot(ra[0], ra[1]), Math.hypot(rz[0], rz[1]), wa) - 9 * k * Math.sin(Math.PI * wa);
      // carried to the side until the hands are down past the face
      st.g = add(shoulder(st), [r * Math.sin(an), -r * Math.cos(an), lerp(ra[2], rz[2], smooth(seg(wa, 0.3, 0.95)))]);
      st.slide = slideTo(st, lerp(A.slide, near, clamp(wa * 1.45))); st.head = watch(st, e);
      return st;
    };
    // a state with the edge held on e as the handle turns to th
    const pinned = (st, e, th, o2 = {}) => {
      const dir = dirOf(th, st.ps), g = sub(e, add(mul(dir, A1), mul(bitOf(th, st.ps), A2)));
      return { ...st, ...o2, th, g };
    };

    // ---------- the hits ----------
    const list = (o.hits || [1.5]).map(h => (typeof h === 'number' ? { t: h } : { ...h })).sort((a, b) => a.t - b.t);
    const tgt = h => {
      const t = h.target || o.target || [], y = t[1] ?? -62 * k;
      return [t[0] ?? natural(y, amp), y, t[2] ?? 0];
    };
    const hits = list.map((h, i) => {
      const kind = h.kind || 'split', target = tgt(h), carry = TIME[kind] ?? TIME.split;
      // how long he has had since the last blow stopped, and so how big a swing he gets in
      const since = i ? h.t - TIME.strike - (list[i - 1].t + (TIME[list[i - 1].kind || 'split'] ?? TIME.split)) : Infinity;
      const resting = i > 0 && since >= TIME.down + TIME.up + TIME.hold + TIME.rest;
      const hold = i && !resting ? clamp(0.1 * since, 0.04, TIME.hold) : TIME.hold, a = amp * (i && !resting ? clamp(0.6 + 0.8 * (since - hold), 0.75, 1) : 1);
      // a glancing blow lands on the wood's edge and skids off it, down and out
      const lands = kind === 'glance' ? add(target, [0, 0, s * 8 * k]) : target;
      const ends = kind === 'split' ? add(target, [0, through, 0]) : kind === 'stick' ? add(target, [0, 3 * k, 0]) : add(target, [6 * k, through * 0.85, s * 20 * k]);
      const psOf = e => Math.asin(clamp(s * e[2] / A1, -0.5, 0.5));
      const X = land(lands, a, psOf(lands)), Xc = land(ends, a, psOf(ends), kind === 'stick' ? 4 : kind === 'glance' ? through * 1.3 : through);
      return { t: h.t, kind, target, lands, ends, carry, hold, amp: a, resting, X, Xc, T: top(a, target), T2: top(a, target, 1) };
    });
    const first = hits[0], last = hits[hits.length - 1], R = rest();
    const up0 = first.t - TIME.strike - TIME.hold, start = o.start != null ? clamp(o.start, first.t - 1.4, up0 - 0.3) : up0 - TIME.up;
    const end = Math.max(o.end ?? last.t + last.carry + 1.1, last.t + last.carry + 0.4);

    // ---------- the timeline: runs between the stops, each a curve through its keys ----------
    const runs = [];
    const run = (t0, t1, keys, names, index, o2 = {}) => runs.push({ t0, t1, f: curve(keys.map(([t, st]) => [t, pack(st)]), o2.open), names, index, ...o2 });
    // from a blow's stop: the settle, a stuck bit wrenched free, and the tool drawn back, as keys over span
    const after = (h, t0, span) => {
      // the tool has stopped, and the body gives a little further into the blow before it comes back
      const st = Math.min(0.12, 0.25 * span), X = h.Xc, keys = [[t0, X], [t0 + st, { ...X, drop: X.drop + 1 * k, lean: X.lean + 0.02 }]];
      let t = t0 + st;
      if (h.kind === 'stick') {
        // the butt levered up, pressed down, and the bit comes out
        const wr = Math.min(0.36, 0.34 * span);
        keys.push([t + wr * 0.4, pinned(X, h.ends, X.th - 8 * DEG, { drop: X.drop - 1 * k })], [t + wr * 0.75, pinned(X, h.ends, X.th + 4 * DEG, { drop: X.drop + 3 * k, lean: X.lean + 0.05 })]);
        t += wr;
      }
      return { keys, t };
    };
    runs.push({ t0: -Infinity, t1: start, f: () => pack(R), names: [[Infinity, 'rest']], index: 0, rest: [null, start] });
    hits.forEach((h, i) => {
      const prev = hits[i - 1], c = h.t - TIME.strike, b = c - h.hold;
      if (!prev) run(start, c, [[start, R], [lerp(start, b, 0.5), mid(h.target, 20 * DEG)], [b, h.T], [c, h.T2]], [[b, 'lift'], [c, 'top']], i);
      else {
        const t0 = prev.t + prev.carry;
        if (h.resting) {
          const t1 = t0 + TIME.down, t2 = b - TIME.up, A = after(prev, t0, TIME.down);
          run(t0, t1, [...A.keys, [lerp(A.t, t1, 0.45), pull(prev.target, 14 * DEG)], [t1, R]], [[prev.t + 0.3, 'impact'], [t1, 'recover']], i - 1);
          runs.push({ t0: t1, t1: t2, f: () => pack(R), names: [[Infinity, 'rest']], index: i, rest: [t1, t2] });
          run(t2, c, [[t2, R], [lerp(t2, b, 0.5), mid(h.target, 20 * DEG)], [b, h.T], [c, h.T2]], [[b, 'lift'], [c, 'top']], i);
        } else {
          const A = after(prev, t0, b - t0), tm = lerp(A.t, b, 0.58);
          run(t0, c, [...A.keys, [lerp(A.t, b, 0.27), pull(h.target, 0)], [tm, mid(h.target, 3 * DEG)], [b, h.T], [c, h.T2]],
            [[Math.min(prev.t + 0.3, lerp(A.t, b, 0.27)), 'impact'], [tm, 'recover'], [b, 'lift'], [c, 'top']], i, { after: i - 1 });
        }
      }
      // the strike, its keys along the path and its time bent so it lands late and fast
      const K = WHIP.at, ks = [[K[0], h.T2], [K[1], between(h.T2, h.X, 0.28, 0.2, h.lands)], [K[2], between(h.T2, h.X, 0.64, 0.6, h.lands)], [K[3], h.X]];
      runs.push({ t0: c, t1: h.t, f: (g => t => g(seg(t, c, h.t) ** WHIP.power))(curve(ks.map(([u, st]) => [u, pack(st)]), [false, true])), names: [[h.t, 'strike']], index: i });
      // the carry through the wood, quick at first, to a dead stop
      runs.push({ t0: h.t, t1: h.t + h.carry, f: (g => t => g(1 - (1 - seg(t, h.t, h.t + h.carry)) ** 1.6))(curve([[0, pack(h.X)], [1, pack(h.Xc)]], [true, false])), names: [[Infinity, 'impact']], index: i });
    });
    {
      const t0 = last.t + last.carry, A = after(last, t0, end - t0);
      run(t0, end, [...A.keys, [lerp(A.t, end, 0.45), pull(last.target, 14 * DEG)], [end, R]], [[last.t + 0.3, 'impact'], [end, 'recover']], hits.length - 1);
      runs.push({ t0: end, t1: Infinity, f: () => pack(R), names: [[Infinity, 'rest']], index: hits.length - 1, rest: [end, null] });
    }

    // ---------- a moment ----------
    // P.at(t) gives { phase, u, index, hit, since, until, impact, bit, tool, hands, state, figure }. phase is 'rest',
    // 'lift', 'top', 'strike', 'impact' or 'recover', u how far through it, index the hit it belongs to and hit that
    // hit; since and until are the seconds from the last hit and to the next (null without one); impact is 1 on a
    // hit, falling to 0 over 0.4 s, for dust and shakes. bit is the middle of the edge, tool { butt, top, dir, bit }
    // and hands the two grips, bottom then top, all in the floor frame, and state the plan's own numbers. figure is
    // { lean, nod, arms, tool, stance: { hip, feet } } in Turn.figure's terms but for the yaw, which Swing.figure adds.
    function at(t) {
      let r = runs[0];
      for (const q of runs) if (t >= q.t0) r = q;
      const st = unpack(r.f(t));
      // at rest he breathes, the chest lifting the hands a little
      if (r.rest) {
        const env = (r.rest[0] == null ? 1 : smooth(seg(t, r.rest[0], r.rest[0] + 0.5))) * (r.rest[1] == null ? 1 : 1 - smooth(seg(t, r.rest[1] - 0.5, r.rest[1]))), br = env * Math.sin(t * 2 * Math.PI / 3.4);
        st.lean -= 0.012 * br; st.g[1] -= 0.5 * br; st.head -= 0.02 * br;
      }
      st.slide = slideTo(st, st.slide);
      // the phase: the first of the run's names not yet over
      const ni = Math.max(0, r.names.findIndex(q => t < q[0])), name = r.names[ni][1], lo = ni ? r.names[ni - 1][0] : r.t0, hi = Math.min(r.t1, r.names[ni][0]);
      const was = hits.filter(h => h.t <= t).pop(), next = hits.find(h => h.t > t);
      // while he settles and draws back, the blow is still the one that landed
      const index = r.after != null && (name === 'impact' || name === 'recover') ? r.after : r.index, since = was ? t - was.t : null;
      const out = { phase: name, u: name === 'rest' ? 0 : name === 'impact' ? clamp(since / 0.3) : seg(t, lo, hi), index, hit: hits[index], since, until: next ? next.t - t : null, impact: since == null ? 0 : (1 - clamp(since / 0.4)) ** 2, state: st };
      return Object.assign(out, figureOf(st));
    }
    // a state as the tool and the hands in the floor frame, and the figure in Turn's terms
    function figureOf(st) {
      const hy = hipY(st), c = Math.cos(st.lean), q = Math.sin(st.lean), dir = dirOf(st.th, st.ps), bit = bitOf(st.th, st.ps);
      const butt = sub(st.g, mul(dir, tool.grip)), topEnd = add(butt, mul(dir, tool.length)), hi = add(st.g, mul(dir, st.slide));
      // into the leaning shoulders' frame, where Turn takes the grips and the tool
      const to = p => { const x = p[0] - st.hx, y = p[1] - hy; return [x * c + y * q, -x * q + y * c, p[2]]; }, way = d => [d[0] * c + d[1] * q, -d[0] * q + d[1] * c, d[2]];
      // the elbows down and out with the hands low, forward and out with them overhead
      const pole = (side, hand) => { const e = smooth((shoulder(st, side)[1] - hand[1] + 4 * k) / (34 * k)); return unit(mix([-0.35, 1, side * 0.75], [0.9, 0.2, side * 0.85], e)); };
      const arm = (side, hand) => ({ grip: { at: to(hand), axis: way(dir), r: tool.r + 0.1 }, pole: pole(side, hand) });
      const lower = arm(-s, st.g), upper = arm(s, hi);
      const feet = [-1, 1].map(side => ({ ankle: [0, -B.ankle - 0.7 * st.heel, side * w], yaw: side * toe, heel: st.heel, lift: 0, planted: true }));
      return {
        bit: edgeOf(st), tool: { butt, top: topEnd, dir, bit }, hands: [st.g, hi],
        figure: { lean: st.lean, nod: st.head - st.lean, arms: s > 0 ? { l: lower, r: upper } : { l: upper, r: lower }, tool: { ...tool, butt: to(butt), top: to(topEnd), bit: way(bit) },
          stance: { hip: [st.hx, hy, 0], feet }, ...(o.body ? { body: o.body } : {}) },
      };
    }
    // P.keys(i): the times of blow i's telling moments, for a filmstrip: the lift's start, partway up, the top, the
    // strike's start, the whip (the handle passing upright and the hands driving down), the hit, the stop and the settle
    function keys(i = 0) {
      const h = hits[clamp(i, 0, hits.length - 1)], c = h.t - TIME.strike, b = c - h.hold, r = runs.find(q => q.t1 === c && q.index === i);
      const from = r ? (r.after != null ? hits[i - 1].t + hits[i - 1].carry : r.t0) : start, whip = u => c + TIME.strike * u ** (1 / WHIP.power);
      return { lift: from, mid: lerp(from, b, 0.55), top: b, strike: c, whip: whip(WHIP.at[1]), drive: whip(WHIP.at[2]), hit: h.t, stop: h.t + h.carry, settle: h.t + h.carry + 0.2 };
    }
    return { at, keys, hits, target: first.target, through, tool, start, end, body: o.body, hand: s > 0 ? 'right' : 'left', stance: w, o };
  }

  // Swing.figure(s, { yaw, head }): a moment from P.at as Turn.figure's options, { yaw: { head, shoulders, hips, hip,
  // feet }, lean, nod, arms, tool }, the figure facing yaw (degrees, 90 in profile facing +x, 0 toward the viewer).
  // head turns the head that much further, for a film's own glance away.
  function figure(s, v = {}) {
    const R = lib().frame, yaw = v.yaw ?? 90, F = s.figure, to = R(yaw);
    const feet = F.stance.feet.map(f => ({ ...f, ankle: to(f.ankle), yaw: yaw + f.yaw }));
    const { stance, ...rest } = F;
    return { ...rest, yaw: { head: yaw + (v.head || 0), shoulders: yaw, hips: yaw, hip: to(stance.hip), feet } };
  }

  // ---------- checking ----------
  // the least distance between two segments, a..b and c..d
  function apart(a, b, c, d) {
    const u = sub(b, a), v = sub(d, c), w0 = sub(a, c), A = dot(u, u), Bq = dot(u, v), C = dot(v, v), D = dot(u, w0), E = dot(v, w0), den = A * C - Bq * Bq;
    let s = den > 1e-9 ? clamp((Bq * E - C * D) / den) : 0, t = C > 1e-9 ? clamp((Bq * s + E) / C) : 0;
    s = A > 1e-9 ? clamp((Bq * t - D) / A) : 0;
    return len(sub(add(a, mul(u, s)), add(c, mul(v, t))));
  }
  // Swing.check(plan, { fps, yaw }) measures the plan through Turn.pose, 30 times a second. In centimetres: miss,
  // the bit off where each hit lands; held, a hand off the handle; reach, an arm or a leg short of its target; slide,
  // sink and hover, the planted feet; body, how deep the handle or the head of the tool passes into his head or
  // torso; pop, the largest jump of a hand, an elbow or a knee in a 120th of a second beyond one and a half times the
  // steps either side of it, which is more than the swing's speed explains. In degrees: over, a wrist bent more than 45
  // from its forearm. bend, level, top and speed describe the swing: the most a wrist bends, the handle's angle off
  // level at a hit, how high the head of the tool goes and how fast the bit lands, in metres a second.
  function check(P, o = {}) {
    const TN = lib(), fps = o.fps || 30, yaw = o.yaw ?? 90, sub4 = 4, to = TN.frame(yaw);
    const r = { miss: 0, held: 0, reach: 0, slide: 0, sink: 0, hover: 0, body: 0, over: 0, pop: 0, bend: 0, level: 0, top: 0, speed: 0 };
    const poseAt = t => { const s = P.at(t), f = figure(s, { yaw }); return { s, G: TN.pose(f, f.yaw) }; };
    for (const h of P.hits) {
      const { s, G } = poseAt(h.t), e = P.at(h.t - 1 / 240).bit;
      r.miss = Math.max(r.miss, len(sub(G.tool.edge, to(h.lands))));
      r.level = Math.max(r.level, Math.abs(Math.asin(clamp(s.tool.dir[1], -1, 1))) / DEG);
      r.speed = Math.max(r.speed, len(sub(s.bit, e)) * 2.4);
    }
    const t0 = P.start - 0.2, n = Math.ceil((P.end + 0.2 - t0) * fps), track = [];
    let feet = null;
    for (let i = 0; i <= n * sub4; i++) {
      const t = t0 + i / (fps * sub4), { G } = poseAt(t), T = G.tool;
      track.push(G.arms.flatMap(A => [A.wr, A.el]).concat(G.legs.map(L => L.knee)));
      if (i % sub4) continue;
      r.reach = Math.max(r.reach, G.reach); r.held = Math.max(r.held, G.held); r.top = Math.max(r.top, -T.eye[1]);
      for (const A of G.arms) {
        r.held = Math.max(r.held, apart(A.hand.at, A.hand.at, T.butt, T.top));
        r.bend = Math.max(r.bend, A.hand.bend); r.over = Math.max(r.over, A.hand.bend - 45);
      }
      G.legs.forEach((L, j) => {
        r.sink = Math.max(r.sink, L.sole); r.hover = Math.max(r.hover, -L.sole);
        if (feet) r.slide = Math.max(r.slide, Math.hypot(L.ball[0] - feet[j][0], L.ball[2] - feet[j][2]));
      });
      feet = feet || G.legs.map(L => L.ball);
      // the handle and the head of the tool against his skull and the two halves of his torso
      const skull = G.shL([G.B.ear[0], G.B.ear[1] - 3.5 * G.B.head, 0]), rs = 10 * G.B.head, tip = T.at([T.strike[0] - 3, 0]), back = T.at([T.head[0][0] + 2.5, 0]);
      r.body = Math.max(r.body, rs + T.r - apart(skull, skull, T.butt, T.top), rs + 2.5 - apart(skull, skull, back, tip));
      for (const z of [-5, 5]) {
        const a = G.torsoPt([0, -44, z]), b = G.torsoPt([0, -2, z]);
        r.body = Math.max(r.body, 11.5 + T.r - apart(a, b, T.butt, T.top), 11.5 + 2.5 - apart(a, b, back, tip));
      }
    }
    for (let i = 1; i + 2 < track.length; i++) track[i].forEach((p, j) => {
      const d = len(sub(track[i + 1][j], p)), a = len(sub(p, track[i - 1][j])), b = len(sub(track[i + 2][j], track[i + 1][j]));
      r.pop = Math.max(r.pop, d - 1.5 * Math.max(a, b) - 0.05);
    });
    for (const key in r) r[key] = +Math.max(0, r[key]).toFixed(2);
    return r;
  }

  return { plan, figure, check, curve, TIME, WHIP };
});
