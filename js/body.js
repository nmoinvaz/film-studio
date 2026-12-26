// Body: how the parts of a person work together, and what they can't do. Every other movement module looks after one action.
// This one looks after the joints under all of them: a neck and a head that share a turn and stop where a neck stops,
// fingers that only ever fold toward the palm, elbows and knees that bend the way the limb is facing, and a forearm that
// turns with its hand. It measures any rigged figure, puts a broken pose right, and finds the broken ones in a whole film.
//
//   const body = Body.create(THREE, rig);
//   rig.fingers = body.fingers; rig.look = body.look;     // every fist and every glance goes through it
//   ...pose the figure...; body.settle();                 // last, before what it holds is put in its hands
//
//   Body.create(THREE, rig)   rig needs bones (by the game-engine rig's names, pelvis to pinky_03_r) and reset().
//   look(target, k = 1, { turn: 70, up: 45, down: 45 })   turns the head to a point, the neck taking its part, by k and
//     no further than the degrees given. Something behind the shoulders is let go rather than looked at over the back.
//   fingers(side, { index, middle, ring, pinky, thumb, close, to, oppose, fold })   shapes a hand, each finger from 0 open
//     to 1 folded, stopping where its pad meets the palm. close brings the fingers together, which folding them does too, and
//     oppose swings the thumb to a joint (to, as 'index_03'), as in a pinch, where it stops at the finger's skin. With
//     to: 'index_02' and oppose: 1 the thumb of a fist lies across its first two fingers.
//   settle({ keep })   brings each joint that is past its range back into it, and leaves the rest as they are. The hands and
//     feet stay where they were put, and a limb only turns about its own length to suit them, unless a thigh is behind its
//     hip, which takes its whole leg round. A hand or a foot turned nearly right round, as in a bad recording, comes back
//     straight. keep names joints to leave alone, as ['wrist_r']. It returns the names of the joints it moved.
//   steady(t, pose, { span, steps, fast, keep })   poses the figure at t by calling pose(t), settles it, and eases each joint
//     that was past its range or turned faster than fast degrees a second across the span seconds either side. For a bad
//     recording, whose feet and hands jump from one frame to the next. It poses the figure 2 * steps + 1 times.
//   check()   the joints past their range, worst first, each { joint, what, is, by } in degrees, by being how far past
//   marks({ least, each })   where to ring the joints more than least past their range in the picture, each { p, r,
//     joints }: a point in the world, a radius and the joints' names. One hand's fingers share a ring unless each is true.
//   measure()   every joint's angles in degrees. back, neck, nod (the head on the neck) and head (on the chest) have flex,
//     side and turn, and the last three all, how much of their reach the pose uses with the three together, in per cent.
//     collar, how far the collarbone is from rest, has up and fore. shoulder has back, across and lift. elbow and knee have bend, and off, how far to the side of its own way it bends.
//     wrist has flex, aside and turn, ankle and toe flex, side and turn, and each finger joint, index1 to pinky3, flex, below 0 for
//     backward. fist has sunk, how deep a finger is in the palm, in hundredths of the palm's length, so about a millimeter
//     each. length is the bone furthest from its own length, in per cent.
//
// The ranges are Body.RANGE. In 12,009 recorded frames of real people, mostly dancers, every joint is inside its own at
// least 97 times in 100. The recordings have no fingers, so those come from anatomy.
//
//   Body.watch(THREE)   for shoot.js bodies: reads every figure a page draws, whoever made it. start(), then take() for them
//   Body.landings(track, fps)   where one figure comes down from a jump onto its feet, from its moments in order, each { t, at, feet } as take()
//     gives them. Each landing is { t, fell, tilt, toes }: how far its hips fell in leg lengths, then the worst of its feet in the
//     fifth of a second after: how far a sole that stays put is from level, and how far its toes are bent up, in degrees
//   Body.leaps(track, fps)   where one joint jumps in a single frame far more than in the frames round it, as a solver that changed its mind
//     makes it: { t, joint, by }, by in leg lengths. A frame where most of the body jumps is a cut, and left out
//   Body.draw(g, at, bad, { x, y, size })   a figure as sticks, from in front of its own chest, from its side and its hands
//     close up, what is broken ringed. at is where each bone is, as take() gives it. It is about 1.8 sizes wide and 1 high
//   Body.marks(at, bad, { each })   where to ring what is wrong in the picture, each { p, r, joints }
//   Body.core(rest)   the same on plain arrays, with no three.js. rest is each bone's matrix, unposed, or Body.plain() for a
//     person to try things on. A pose is { bone: its turn from rest, as [x, y, z, w] in the world }, and place(pose) puts it
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Body = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DEG = 180 / Math.PI, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(...a), norm = a => mul(a, 1 / (len(a) || 1)), flat = (a, ax) => norm(sub(a, mul(ax, dot(a, ax))));
  // quaternions as [x, y, z, w]
  const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const qinv = q => [-q[0], -q[1], -q[2], q[3]], turn = (q, v) => { const t = mul(cross(q, v), 2); return add(add(v, mul(t, q[3])), cross(q, t)); };

  // a 4x4 matrix, by columns as three.js keeps it, as a place, a turn and a size
  function parts(m) {
    const X = [m[0], m[1], m[2]], Y = [m[4], m[5], m[6]], Z = [m[8], m[9], m[10]], size = [len(X), len(Y), len(Z)], [a, b, c] = [norm(X), norm(Y), norm(Z)];
    const tr = a[0] + b[1] + c[2]; let q;
    if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = [(b[2] - c[1]) / s, (c[0] - a[2]) / s, (a[1] - b[0]) / s, s / 4]; }
    else if (a[0] > b[1] && a[0] > c[2]) { const s = Math.sqrt(1 + a[0] - b[1] - c[2]) * 2; q = [s / 4, (b[0] + a[1]) / s, (c[0] + a[2]) / s, (b[2] - c[1]) / s]; }
    else if (b[1] > c[2]) { const s = Math.sqrt(1 + b[1] - a[0] - c[2]) * 2; q = [(b[0] + a[1]) / s, s / 4, (c[1] + b[2]) / s, (c[0] - a[2]) / s]; }
    else { const s = Math.sqrt(1 + c[2] - a[0] - b[1]) * 2; q = [(c[0] + a[2]) / s, (c[1] + b[2]) / s, s / 4, (a[1] - b[0]) / s]; }
    return { p: [m[12], m[13], m[14]], q, size };
  }
  function inverse(m) {
    const [a, b, c, , d, e, f, , g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, k = 1 / (a * A + b * B + c * C);
    const r = [A * k, (c * h - b * i) * k, (b * f - c * e) * k, 0, B * k, (a * i - c * g) * k, (c * d - a * f) * k, 0, C * k, (b * g - a * h) * k, (a * e - b * d) * k, 0, 0, 0, 0, 1];
    for (let j = 0; j < 3; j++) r[12 + j] = -(r[j] * m[12] + r[4 + j] * m[13] + r[8 + j] * m[14]);
    return r;
  }

  const about = (ax, deg) => { const a = deg / DEG / 2; return [...mul(ax, Math.sin(a)), Math.cos(a)]; };
  // the shortest turn from one direction to another
  const arc = (a, b) => { const d = dot(a, b); if (d < -0.99999) return about(norm(cross(a, Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), 180); const q = [...cross(a, b), 1 + d], l = Math.hypot(...q); return q.map(v => v / l); };
  const slerp = (a, b, k) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1; if (d < 0) { d = -d; s = -1; } const o = Math.acos(clamp(d, -1, 1)), n = Math.sin(o), [x, y] = n < 1e-5 ? [1 - k, k * s] : [Math.sin((1 - k) * o) / n, Math.sin(k * o) / n * s]; return a.map((v, i) => v * x + b[i] * y); };
  const wrap = (x, mid = 0) => { while (x > mid + 180) x -= 360; while (x <= mid - 180) x += 360; return x; };
  const io = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
  // an angle held inside a range: let on by less and less from three quarters of the way, and never past the end
  const hold = (x, [a, b]) => { const e = x > 0 ? b : -a, v = Math.abs(x), k = e * 0.75; return v <= k ? x : Math.sign(x) * (k + (e - k) * (1 - Math.exp(-(v - k) / (e - k)))); };
  // a thigh straight out to the side is swung neither forward nor back, and the angle spins round as it gets there
  const swings = out => io((Math.sqrt(1 - out * out) - 0.3) / 0.35);
  // the same, let go of as it comes right round, so that it never whips from one side to the other
  const letgo = (x, r) => hold(x, r) * (1 - io((Math.abs(x) - 110) / 65));

  // a limb turned right round could be put right either way, so there it is left as it is, rather than snap between the two
  const nearly = deg => 1 - io((Math.abs(deg) - 140) / 40);

  const FINGERS = ['index', 'middle', 'ring', 'pinky'];
  // how far each joint goes, in degrees. A wrist's flex is toward the palm, its aside toward the thumb and its turn palm up
  const RANGE = {
    back: { flex: [-50, 90], side: [-40, 40], turn: [-50, 50] },
    neck: { flex: [-45, 45], side: [-35, 35], turn: [-60, 60], all: [0, 100] },
    nod: { flex: [-40, 40], side: [-25, 25], turn: [-55, 55], all: [0, 100] },
    head: { flex: [-70, 65], side: [-45, 45], turn: [-85, 85], all: [0, 100] },
    collar: { up: [-25, 50], fore: [-40, 45] },
    shoulder: { back: [-180, 70], across: [-180, 50] },
    elbow: { bend: [-8, 155], off: [-60, 60] },
    wrist: { flex: [-65, 50], aside: [-30, 30], turn: [-65, 95] },
    finger1: { flex: [-25, 102], aside: [-25, 25] }, finger2: { flex: [-8, 118], aside: [-16, 16] }, finger3: { flex: [-14, 90], aside: [-16, 16] },
    thumb: { flex: [-40, 90] },
    fist: { sunk: [-1000, 4] },
    hip: { flex: [-35, 165], aside: [-35, 88] },
    knee: { bend: [-8, 158], off: [-25, 25] },
    ankle: { flex: [-55, 60], side: [-32, 32], turn: [-45, 45] },
    toe: { flex: [-70, 40], side: [-15, 15], turn: [-15, 15] },
    length: { off: [-6, 6] },
  };
  const kind = j => { const n = j.replace(/_[lr]$/, ''), m = n.match(/^(index|middle|ring|pinky)([123])$/); return m ? `finger${m[2]}` : /^thumb/.test(n) ? 'thumb' : n; };
  // how much of a joint's reach a pose uses, as a neck turned right round can't also bend right down
  const reach = (r, g) => Math.hypot(...['flex', 'side', 'turn'].map(k => r[k] / g[k][r[k] < 0 ? 0 : 1]));
  // the joints of a measured pose that are past their range, worst first
  function over(m, range = RANGE) {
    const bad = [];
    for (const j in m) { const r = range[kind(j)]; for (const k in r) { const v = m[j][k]; if (v === undefined) continue; const by = Math.max(v - r[k][1], r[k][0] - v); if (by > 0.5) bad.push({ joint: j, what: k, is: Math.round(v), by: +by.toFixed(1), at: m[j].at }); } }
    return bad.sort((a, b) => b.by - a.by);
  }

  const UP = { spine_01: 'pelvis', spine_02: 'spine_01', spine_03: 'spine_02', neck_01: 'spine_03', head: 'neck_01', clavicle: 'spine_03', upperarm: 'clavicle', lowerarm: 'upperarm', hand: 'lowerarm', thigh: 'pelvis', calf: 'thigh', foot: 'calf', ball: 'foot' };
  const parent = (n, R) => { const m = n.match(/^(index|middle|ring|pinky|thumb)_0(\d)(_[lr])$/); if (m) return m[2] > 1 ? `${m[1]}_0${m[2] - 1}${m[3]}` : `hand${m[3]}`; const [, b, s] = n.match(/^(.*?)(_[lr])?$/), up = UP[b]; return R[up + (s || '')] ? up + (s || '') : up; };
  // a plain grown person to try things on, 1.75 m tall, arms out to the sides and palms down, as each bone's matrix
  function plain() {
    const at = { pelvis: [0, 0.95, 0], spine_01: [0, 1.05, 0], spine_02: [0, 1.17, 0], spine_03: [0, 1.3, 0], neck_01: [0, 1.5, 0], head: [0, 1.6, 0.01] };
    for (const [s, k] of [['l', 1], ['r', -1]]) {
      for (const [n, x, y, z] of [['clavicle', 0.03, 1.44, 0], ['upperarm', 0.18, 1.43, 0], ['lowerarm', 0.45, 1.43, 0], ['hand', 0.7, 1.43, 0], ['thigh', 0.09, 0.92, 0], ['calf', 0.09, 0.5, 0], ['foot', 0.09, 0.08, 0], ['ball', 0.09, 0.02, 0.13]]) at[`${n}_${s}`] = [x * k, y, z];
      FINGERS.forEach((q, i) => [0.088, 0.13, 0.156].forEach((x, j) => { at[`${q}_0${j + 1}_${s}`] = [(0.7 + x * [1, 1.04, 0.97, 0.82][i]) * k, 1.43 - 0.003 * j, 0.03 - i * 0.02 + (0.4 - i * 0.27) * (x - 0.088) * 0.3]; }));
      [[0.02, -0.012, 0.03], [0.055, -0.024, 0.055], [0.082, -0.03, 0.07]].forEach(([x, y, z], j) => { at[`thumb_0${j + 1}_${s}`] = [(0.7 + x) * k, 1.43 + y, z]; });
    }
    return Object.fromEntries(Object.entries(at).map(([n, p]) => [n, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...p, 1]]));
  }

  // rest is every bone's own matrix with the figure unposed, { name: 16 numbers }. A pose is each bone's turn from there.
  function core(rest) {
    const R = {}; for (const n in rest) R[n] = parts(rest[n]);
    for (const n of ['pelvis', 'neck_01', 'head', 'upperarm_l', 'upperarm_r', 'hand_l', 'hand_r', 'thigh_l', 'calf_l', 'foot_l']) if (!R[n]) throw new Error(`Body: the rig has no bone named ${n}`);
    const P = n => R[n].p, dir = (a, b) => norm(sub(P(b), P(a))), chest = ['spine_03', 'spine_02', 'spine_01'].find(n => R[n]);
    const L = dir('upperarm_r', 'upperarm_l'), U = flat(sub(P('head'), P('pelvis')), L), F = cross(L, U), A = cross(L, U), S = {};
    for (const s of 'lr') {
      const n = q => `${q}_${s}`, k = s === 'l' ? 1 : -1, o = S[s] = { k, out: mul(L, k), n, arm: dir(n('upperarm'), n('lowerarm')), fore: dir(n('lowerarm'), n('hand')), thigh: dir(n('thigh'), n('calf')), calf: dir(n('calf'), n('foot')) }; if (R[n('clavicle')]) o.collar = dir(n('clavicle'), n('upperarm'));
      if (R[n('middle_01')] && R[n('pinky_01')]) { const f = dir(n('hand'), n('middle_01')), u = flat(sub(P(n('index_01')), P(n('pinky_01'))), f), pn = mul(cross(f, u), k); o.hand = { f, u, n: pn, long: len(sub(P(n('middle_01')), P(n('hand')))) }; }
      // each finger's bones, which way they point, and the one line across the finger that all three joints fold about
      o.digits = {}; if (o.hand) for (const q of [...FINGERS, 'thumb']) { const b = [1, 2, 3].map(i => n(`${q}_0${i}`)); if (!R[b[2]]) continue; const d = [dir(b[0], b[1]), dir(b[1], b[2])]; o.digits[q] = { b, d: [...d, d[1]], ax: norm(cross(d[0], o.hand.n)) }; }
    }
    const split = q => { const t = dot(q, U), k = Math.hypot(t, q[3]) || 1, sw = qmul(q, qinv([...mul(U, t / k), q[3] / k])), g = sw[3] < 0 ? -1 : 1, v = sw.slice(0, 3), a = 2 * Math.atan2(len(v), sw[3] * g) * g * DEG, ax = norm(v); return { flex: dot(ax, L) * a, side: dot(ax, A) * a, turn: wrap(2 * Math.atan2(t, q[3]) * DEG) }; };
    const join = ({ flex, side, turn: y }) => { const v = add(mul(L, flex), mul(A, side)), a = len(v); return qmul(a > 1e-9 ? about(norm(v), a) : [0, 0, 0, 1], about(U, y)); };
    // a turn taken whole, as one angle about one line, which has no jump until it is right round
    const whole = q => { const g = q[3] < 0 ? -1 : 1, v = mul(q.slice(0, 3), g), a = 2 * Math.atan2(len(v), q[3] * g) * DEG, ax = norm(v); return { flex: dot(ax, L) * a, side: dot(ax, A) * a, turn: dot(ax, U) * a }; };
    const unwhole = ({ flex, side, turn: y }) => { const v = add(add(mul(L, flex), mul(A, side)), mul(U, y)), a = len(v); return a > 1e-9 ? about(norm(v), a) : [0, 0, 0, 1]; };
    // a turn as a twist about ax and the swing that is left
    const twist = (q, ax) => { const t = dot(q, ax), k = Math.hypot(t, q[3]) || 1, tw = [...mul(ax, t / k), q[3] / k]; return { tw, deg: wrap(2 * Math.atan2(t, q[3]) * DEG), sw: qmul(q, qinv(tw)) }; };

    // a hinge in its limb: how far it bends, and how far round from the way that limb is facing
    function hinge(D, a, b, a0, b0, ahead) {
      const e = turn(qinv(D[a]), turn(D[b], b0)), fr = flat(ahead, a0), bend = Math.acos(clamp(dot(a0, e), -1, 1)) * DEG;
      return { bend, way: Math.atan2(dot(e, cross(a0, fr)), dot(e, fr)) * DEG };
    }
    const limbs = o => [[o.n('upperarm'), o.n('lowerarm'), o.n('hand'), o.arm, o.fore, F, 'elbow'], [o.n('thigh'), o.n('calf'), o.n('foot'), o.thigh, o.calf, mul(F, -1), 'knee']];
    const palm = (D, o) => { const { tw, deg } = twist(qmul(qinv(D[o.n('lowerarm')]), D[o.n('hand')]), o.fore), H = o.hand, f = turn(qinv(qmul(D[o.n('lowerarm')], tw)), turn(D[o.n('hand')], H.f)); return { tw, flex: Math.atan2(dot(f, H.n), dot(f, H.f)) * DEG, aside: Math.asin(clamp(dot(f, H.u), -1, 1)) * DEG, turn: wrap(-deg * o.k, 15) }; };
    // a finger's joint against the bone before it
    function knuckle(D, o, g, i) {
      const H = o.hand, was = i ? g.d[i - 1] : H.f, before = i ? g.b[i - 1] : o.n('hand'), is = turn(qinv(D[before]), turn(D[g.b[i]], g.d[i])), to = flat(H.n, was), side = cross(to, was), base = i ? 0 : Math.asin(clamp(dot(dir(o.n('hand'), g.b[0]), side), -1, 1)) * DEG * clamp(dot(is, was), 0, 1);
      return { was, to, side, base, before, flex: Math.atan2(dot(is, to), dot(is, was)) * DEG, aside: Math.asin(clamp(dot(is, side), -1, 1)) * DEG - base };
    }

    function measure(D, at) {
      const rel = (a, b) => qmul(qinv(D[a]), D[b]), m = { back: split(rel('pelvis', chest)), neck: split(rel(chest, 'neck_01')), nod: split(rel('neck_01', 'head')), head: split(rel(chest, 'head')) };
      for (const k of ['neck', 'nod', 'head']) m[k].all = 100 * reach(m[k], RANGE[k]);
      for (const s of 'lr') {
        const o = S[s], n = o.n, a = turn(qinv(D[chest]), turn(D[n('upperarm')], o.arm));
        if (o.collar && D[n('clavicle')]) { const c = turn(qinv(D[chest]), turn(D[n('clavicle')], o.collar)), a0 = o.collar, up = v => Math.atan2(dot(v, U), dot(v, o.out)) * DEG, fore = v => Math.atan2(dot(v, F), Math.hypot(dot(v, o.out), dot(v, U))) * DEG; m[n('collar')] = { up: wrap(up(c) - up(a0)), fore: fore(c) - fore(a0) }; }
        m[n('shoulder')] = { back: Math.asin(clamp(-dot(a, F), -1, 1)) * DEG, across: Math.asin(clamp(-dot(a, o.out), -1, 1)) * DEG, lift: Math.acos(clamp(-dot(a, U), -1, 1)) * DEG };
        for (const [x, y, , a0, b0, ahead, name] of limbs(o)) { const { bend, way } = hinge(D, x, y, a0, b0, ahead); m[n(name)] = Math.abs(way) > 135 ? { bend: -bend, off: 0 } : { bend, off: bend > 25 ? way : 0 }; }
        if (o.hand) {
          const { flex, aside, turn: t } = palm(D, o); m[n('wrist')] = { flex, aside, turn: t };
          for (const q in o.digits) { const g = o.digits[q]; for (let i = q === 'thumb' ? 1 : 0; i < 3; i++) {
            if (!D[g.b[2]]) continue; if (q !== 'thumb') { const { flex: x, aside: y } = knuckle(D, o, g, i); m[n(`${q}${i + 1}`)] = { flex: x, aside: y }; continue; }
            const is = turn(qinv(D[g.b[i - 1]]), turn(D[g.b[i]], g.d[i])), to = flat(add(mul(o.hand.n, 0.5), mul(o.hand.u, -0.85)), g.d[i - 1]); m[n(`thumb${i + 1}`)] = { flex: Math.atan2(dot(is, to), dot(is, g.d[i - 1])) * DEG };
          } }
          const deep = FINGERS.filter(q => o.digits[q] && D[o.digits[q].b[2]]).map(q => sunk(o, q, held(D, o, q))); if (deep.length) m[n('fist')] = { sunk: 100 * Math.max(...deep) / o.hand.long };
        }
        const h = turn(qinv(D.pelvis), turn(D[n('thigh')], o.thigh)); const w = clamp(dot(h, o.out), -1, 1), [lo, hi] = RANGE.hip.flex, x = wrap(Math.atan2(dot(h, F), -dot(h, U)) * DEG, (lo + hi) / 2), e = clamp(x, lo, hi);
        // a leg straight out to the side is neither forward nor back
        m[n('hip')] = { flex: e + (x - e) * Math.sqrt(1 - w * w) * swings(w), aside: Math.asin(w) * DEG };
        m[n('ankle')] = whole(rel(n('calf'), n('foot'))); if (D[n('ball')]) m[n('toe')] = whole(rel(n('foot'), n('ball')));
      }
      if (at) {
        const pairs = [['pelvis', 'spine_01'], ['spine_01', 'spine_02'], ['spine_02', 'spine_03'], [chest, 'neck_01'], ['neck_01', 'head']]; for (const s of 'lr') for (const [a, b] of [['clavicle', 'upperarm'], ['upperarm', 'lowerarm'], ['lowerarm', 'hand'], ['thigh', 'calf'], ['calf', 'foot']]) pairs.push([`${a}_${s}`, `${b}_${s}`]);
        const long = pairs.filter(q => q.every(n => R[n] && at[n])).map(([a, b]) => [b, len(sub(at[a], at[b])) / len(sub(P(a), P(b)))]), whole = long.map(q => q[1]).sort((x, y) => x - y)[long.length >> 1];
        m.length = { off: 0, at: '' }; for (const [b, k] of long) { const v = (k / whole - 1) * 100; if (Math.abs(v) > Math.abs(m.length.off)) m.length = { off: v, at: b }; }
      }
      return m;
    }

    // the pose with every joint brought inside its range, and the names of those that moved
    function settle(was, { keep = [], range = RANGE } = {}) {
      const D = { ...was }, moved = new Set(), skip = new Set(keep), rel = (a, b) => qmul(qinv(D[a]), D[b]), far = (a, b) => Math.abs(a - b) > 1e-3;
      const three = (r, k) => { const v = { flex: letgo(r.flex, range[k].flex), side: letgo(r.side, range[k].side), turn: letgo(r.turn, range[k].turn) }, u = reach(v, range[k]), s = u > 0.9 ? (1 - 0.1 * Math.exp((0.9 - u) / 0.1)) / u : 1; return { flex: v.flex * s, side: v.side * s, turn: v.turn * s }; }, differs = (a, b) => far(a.flex, b.flex) || far(a.side, b.side) || far(a.turn, b.turn);
      const past = (r, k) => over({ [k]: r }, range).length > 0;
      // a back turned or bent too far, unwound from the hips up, with everything it carries
      if (!skip.has('back')) {
        const b = split(rel('pelvis', chest)), v = Object.fromEntries(['flex', 'side', 'turn'].map(k => [k, hold(b[k], range.back[k])]));
        if (differs(b, v)) { const q = qmul(qmul(D.pelvis, join(v)), qinv(D[chest])), spine = ['spine_01', 'spine_02', 'spine_03'].filter(n => D[n]); for (const n in D) if (!/^(root|pelvis|spine|thigh|calf|foot|ball)/.test(n)) D[n] = qmul(q, D[n]); spine.forEach((n, i) => { D[n] = qmul(slerp([0, 0, 0, 1], q, (i + 1) / spine.length), D[n]); }); if (past(b, 'back')) moved.add('back'); }
      }
      if (!skip.has('head')) {
        const h = split(rel(chest, 'head')), n = split(rel(chest, 'neck_01')), h1 = three(h, 'head'), n1 = three(n, 'neck');
        if (differs(h, h1) || differs(n, n1)) { const dh = differs(h, h1) ? qmul(D[chest], join(h1)) : D.head, dn = differs(n, n1) ? qmul(D[chest], join(n1)) : D.neck_01; D.head = dh; D.neck_01 = dn; moved.add('head'); }
        const nod = split(rel('neck_01', 'head')), k = three(nod, 'nod'); if (differs(nod, k)) { D.neck_01 = qmul(D.head, qinv(join(k))); moved.add('neck'); }
      }
      for (const s of 'lr') {
        // a thigh behind its hip comes round by the nearer way, out to the side, and brings its leg
        if (!skip.has(`hip_${s}`)) {
          const o = S[s], n = o.n, [lo, hi] = range.hip.flex, h = turn(qinv(D.pelvis), turn(D[n('thigh')], o.thigh)), a = clamp(dot(h, o.out), -1, 1), x = wrap(Math.atan2(dot(h, F), -dot(h, U)) * DEG, (lo + hi) / 2), e = x + (clamp(x, lo, hi) - x) * swings(a), off = Math.abs(x - e);
          if (off > 0.5) {
            const to = norm(add(mul(o.out, a), mul(add(mul(F, Math.sin(e / DEG)), mul(U, -Math.cos(e / DEG))), Math.max(0.02, Math.cos(off / DEG)) * Math.sqrt(1 - a * a)))), q = arc(turn(D[n('thigh')], o.thigh), turn(D.pelvis, to));
            for (const b of ['thigh', 'calf', 'foot', 'ball']) if (D[n(b)]) D[n(b)] = qmul(q, D[n(b)]); moved.add(n('hip'));
          }
        }
        const o = S[s], n = o.n, H = o.hand;
        for (const [a, b, c, a0, b0, ahead, name] of limbs(o)) {
          if (skip.has(n(name))) continue; const end = name === 'elbow' ? 'wrist' : 'ankle', e = range[name].off, { bend, way } = hinge(D, a, b, a0, b0, ahead), by = (way - hold(way, e)) * io((bend - 6) / 24) * nearly(way);
          if (Math.abs(by) > 1e-3) {
            const d = turn(D[b], b0), { tw } = twist(rel(a, b), b0); D[a] = qmul(about(turn(D[a], a0), by), D[a]); D[b] = qmul(D[a], qmul(arc(b0, turn(qinv(D[a]), d)), tw)); moved.add(n(name));
          }
          // the lower bone takes what its hand or foot turns past an easy twist
          const t = twist(rel(b, c), b0).deg, mid = end === 'wrist' ? -15 * o.k : 0, easy = end === 'wrist' ? (o.k > 0 ? [-65, 45] : [-45, 65]) : [-30, 30], x = wrap(t, mid), more = (x - hold(x, easy)) * (end === 'wrist' ? nearly(x - mid) : 1 - io((Math.abs(x) - 45) / 45));
          if (Math.abs(more) > 1e-3 && !skip.has(n(end))) { D[b] = qmul(about(turn(D[b], b0), more), D[b]); moved.add(n(end)); }
          // recordings often hold a foot turned right round on its shin
          if (end === 'ankle' && !skip.has(n(end))) {
            const f = whole(rel(b, c)), a = Math.hypot(f.flex, f.side, f.turn), most = a / Math.max(...['flex', 'side', 'turn'].map(k => f[k] / range.ankle[k][f[k] > 0 ? 1 : 0]));
            if (a > most) { const s = most * (1 - io((a - most) / (180 - most))) / a, to = qmul(D[b], unwhole({ flex: f.flex * s, side: f.side * s, turn: f.turn * s })), k = qmul(to, qinv(D[c])); D[c] = to; if (D[n('ball')]) D[n('ball')] = qmul(k, D[n('ball')]); moved.add(n(end)); }
          }
          if (end === 'ankle' && D[n('ball')] && !skip.has(n('toe'))) {
            const f = whole(rel(c, n('ball'))), h = Object.fromEntries(['flex', 'side', 'turn'].map(k => [k, hold(f[k], range.toe[k])]));
            if (Math.max(...['flex', 'side', 'turn'].map(k => Math.abs(h[k] - f[k]))) > 1e-3) { D[n('ball')] = qmul(D[c], unwhole(h)); moved.add(n('toe')); }
          }
        }
        if (!H) continue;
        const digits = Object.values(o.digits).filter(g => D[g.b[2]]), all = [n('hand'), ...digits.flatMap(g => g.b)];
        if (!skip.has(n('wrist'))) {
          // what the forearm couldn't take of a hand turned nearly right round
          const [lo, hi] = range.wrist.turn, mid = (lo + hi) / 2, t = palm(D, o).turn; if (t < lo - 0.5 || t > hi + 0.5) { const q = qmul(qmul(D[n('hand')], about(o.fore, (t - mid - letgo(t - mid, [lo - mid, hi - mid])) * o.k)), qinv(D[n('hand')])); for (const b of all) D[b] = qmul(q, D[b]); moved.add(n('wrist')); }
          const w = palm(D, o), x = letgo(w.flex, range.wrist.flex), y = hold(w.aside, range.wrist.aside);
          if (far(x, w.flex) || far(y, w.aside)) {
            const c = Math.cos(y / DEG), v = add(add(mul(H.f, c * Math.cos(x / DEG)), mul(H.n, c * Math.sin(x / DEG))), mul(H.u, Math.sin(y / DEG)));
            // bending a wrist turns it a little too, so it takes a few goes
            for (let go = 0; go < 4; go++) { const q = arc(turn(D[n('hand')], H.f), turn(qmul(D[n('lowerarm')], palm(D, o).tw), v)); for (const b of all) D[b] = qmul(q, D[b]); }
            moved.add(n('wrist'));
          }
        }
        if (!skip.has(n('fingers'))) for (const q of FINGERS) { const g = o.digits[q]; if (!g || !D[g.b[2]]) continue; for (let i = 0; i < 3; i++) {
          const k = knuckle(D, o, g, i), r = range[`finger${i + 1}`]; if (!past({ flex: k.flex, aside: k.aside }, `finger${i + 1}`)) continue;
          const x = clamp(k.flex, ...r.flex) / DEG, y = (clamp(k.aside, ...r.aside) + k.base) / DEG, v = add(add(mul(k.was, Math.cos(y) * Math.cos(x)), mul(k.to, Math.cos(y) * Math.sin(x))), mul(k.side, Math.sin(y))), t = arc(turn(D[g.b[i]], g.d[i]), turn(D[k.before], v));
          for (let j = i; j < 3; j++) D[g.b[j]] = qmul(t, D[g.b[j]]); moved.add(n(q));
        } }
        if (!skip.has(n('fingers'))) for (const q of FINGERS) {
          const g = o.digits[q]; if (!g || !D[g.b[2]]) continue; const out = held(D, o, q); if (sunk(o, q, out) <= range.fist.sunk[1] / 100 * o.hand.long) continue;
          const [a, b, c] = g.b.map(b => out[b]), ab = qmul(qinv(a), b), bc = qmul(qinv(b), c), I = [0, 0, 0, 1]; rest1(o, q, out, k => { out[g.b[1]] = qmul(a, slerp(I, ab, k)); out[g.b[2]] = qmul(out[g.b[1]], slerp(I, bc, k)); });
          for (const b of g.b) D[b] = qmul(D[n('hand')], out[b]); moved.add(n(q));
        }
      }
      return { D, moved: [...moved] };
    }

    // the head turned to face along a direction in the world
    function look(D, want, k = 1, { turn: most = 70, up = 45, down = 45 } = {}) {
      const v = turn(qinv(D[chest]), norm(want)), y = letgo(Math.atan2(dot(v, L), dot(v, F)) * DEG, [-most, most]), x = hold(-Math.asin(clamp(dot(v, U), -1, 1)) * DEG, [-up, down]) * (1 - 0.6 * io((Math.abs(y) - 30) / 40));
      const to = s => qmul(D[chest], qmul(about(U, y * s), about(L, x * s))); return { neck_01: slerp(D.neck_01, to(0.42), k), head: slerp(D.head, to(1), k) };
    }

    // ---------- flesh: where a hand's skin is, from its bones, in shares of the way from the wrist to the middle knuckle ----------
    const PLUMP = { index: 1, middle: 1, ring: 0.9, pinky: 0.7 }, GIVE = 0.022;
    // how far the palm's skin stands off its bones, at a share of the way along it and across it toward the thumb
    const pad = (a, b) => 0.215 + 0.085 * Math.exp(-(((a - 0.5) / 0.24) ** 2) - ((b - 0.31) / 0.17) ** 2) - 2 * Math.max(0, a - 0.92) - 2 * Math.max(0, -a);
    // a digit's joints and the middle of its flesh, with its turns in the hand's own space
    function digit(o, q, out) {
      const g = o.digits[q], H = o.hand, big = PLUMP[q] || 1, p = [P(g.b[0])]; for (let i = 0; i < 2; i++) p.push(add(p[i], turn(out[g.b[i]], sub(P(g.b[i + 1]), P(g.b[i])))));
      const under = i => mul(turn(out[g.b[i]], flat(H.n, g.d[i])), (q === 'thumb' ? 0 : i === 1 ? 0.045 : 0.033) * big * H.long), a = under(1), b = under(2), tip = add(p[2], mul(turn(out[g.b[2]], g.d[2]), (q === 'thumb' ? 0.19 : 0.195 * big) * H.long)), r = q === 'thumb' ? [0.095, 0.085] : [0.075 * big, 0.062 * big];
      return { p, rods: [[add(p[1], a), add(p[2], a), r[0] * H.long], [add(p[2], b), add(tip, b), r[1] * H.long]] };
    }
    // a finger of a pose, in the hand's own space
    const held = (D, o, q) => Object.fromEntries(o.digits[q].b.map(b => [b, qmul(qinv(D[o.n('hand')]), D[b])]));
    // how deep a finger's flesh is in the palm, below 0 when clear of it
    function sunk(o, q, out) {
      const H = o.hand, w = P(o.n('hand')); let deep = -1e9;
      for (const [a, b, r] of digit(o, q, out).rods) for (const t of [0.5, 1]) { const d = sub(add(a, mul(sub(b, a), t)), w); deep = Math.max(deep, pad(dot(d, H.f) / H.long, dot(d, H.u) / H.long) * H.long + r - dot(d, H.n)); }
      return deep;
    }
    // the most of a finger's last two bends that leaves it lying on the palm. bend(k) sets them
    function rest1(o, q, out, bend) { bend(1); const most = GIVE * o.hand.long; if (sunk(o, q, out) <= most) return; let a = 0, b = 1; for (let i = 0; i < 14; i++) { const k = (a + b) / 2; bend(k); if (sunk(o, q, out) > most) b = k; else a = k; } bend(a); }
    // the nearest points of two rods
    function near([a, b], [c, d]) {
      const u = sub(b, a), v = sub(d, c), w = sub(a, c), A1 = dot(u, u), B1 = dot(u, v), C1 = dot(v, v), D1 = dot(u, w), E1 = dot(v, w), den = A1 * C1 - B1 * B1; let s = den > 1e-12 ? clamp((B1 * E1 - C1 * D1) / den, 0, 1) : 0, t = clamp((B1 * s + E1) / C1, 0, 1); s = clamp((B1 * t - D1) / A1, 0, 1);
      return [add(a, mul(u, s)), add(c, mul(v, t))];
    }
    // the thumb moved off whatever finger it is in, about its own root
    function lay(o, out) {
      const g = o.digits.thumb, fingers = FINGERS.flatMap(q => digit(o, q, out).rods), most = GIVE * 0.6 * o.hand.long;
      for (let go = 0; go < 24; go++) {
        const me = digit(o, 'thumb', out); let worst = null; for (const a of me.rods) for (const b of fingers) { const [x, y] = near(a, b), d = sub(x, y), by = a[2] + b[2] - most - len(d); if (by > 1e-5 && (!worst || by > worst.by)) worst = { by, x, d }; }
        if (!worst) break; const arm = sub(worst.x, me.p[0]), k = arc(norm(arm), norm(add(arm, mul(norm(worst.d), worst.by * 0.7)))); for (const b of g.b) out[b] = qmul(k, out[b]);
      }
    }

    // the thumb laid across the outside of the first two fingers of a fist, by k
    function clench(o, out, k) {
      const g = o.digits.thumb, H = o.hand, big = H.long, mid = q => { const [a, b, r] = digit(o, q, out).rods[0]; return add(mul(add(a, b), 0.5), mul(H.n, r + 0.085 * big)); }, x = mid('index'), y = mid('middle'), d3 = norm(sub(y, x)), p0 = P(g.b[0]), l1 = len(sub(P(g.b[1]), p0)), l2 = len(sub(P(g.b[2]), P(g.b[1])));
      const p2 = add(add(x, mul(H.f, -0.12 * big)), mul(H.n, 0.07 * big)), to = sub(p2, p0), far = Math.min(len(to), (l1 + l2) * 0.998), ax = norm(to), c = (l1 * l1 + far * far - l2 * l2) / (2 * l1 * far), side = flat(add(add(H.u, mul(H.f, -0.5)), mul(H.n, 0.6)), ax), p1 = add(p0, add(mul(ax, l1 * c), mul(side, l1 * Math.sqrt(Math.max(0, 1 - c * c))))), at2 = add(p0, mul(ax, far));
      const lie = (d, pad0, to, pad1, w) => { const q = arc(d, to), now = flat(turn(q, flat(pad0, d)), to), want = flat(pad1, to); return qmul(about(to, Math.atan2(dot(cross(now, want), to), dot(now, want)) * DEG * w), q); }, soft = add(mul(H.n, 0.5), mul(H.u, -0.85)), down = mul(H.n, -1);
      // the last joint bends no further than a thumb's does
      const d2 = norm(sub(at2, p1)), bent = Math.acos(clamp(dot(d2, d3), -1, 1)) * DEG, end = turn(slerp([0, 0, 0, 1], arc(d2, d3), Math.min(1, 74 / bent)), d2);
      const T = [arc(g.d[0], norm(sub(p1, p0))), lie(g.d[1], soft, d2, down, 0.6), lie(g.d[2], soft, end, down, 1)]; g.b.forEach((b, i) => { out[b] = slerp(out[b], T[i], k); });
    }

    // a hand's fingers in the hand's own space, each { bone: turn from rest }
    const BEND = [1.2, 1.6, 1.05].map(v => v * DEG), FOLD = [1.35, 1.75, 1.1].map(v => v * DEG);
    function fingers(side, { index = 0.3, middle = index, ring = middle, pinky = ring, thumb = 0.25, close = 0.7, to = null, oppose = 0, fold = 0 } = {}) {
      const o = S[side], H = o.hand, out = {}, by = { index, middle: middle * 1.05, ring: ring * 1.1, pinky: pinky * 1.15 }, mid = o.digits.middle.d[0];
      for (const q of FINGERS) {
        const g = o.digits[q], a = flat(g.d[0], H.n), b = flat(mid, H.n); let t = about(H.n, Math.atan2(dot(cross(a, b), H.n), dot(a, b)) * DEG * (close + (1 - close) * io(fold && q !== 'index' ? fold : by[q])) * (q === 'pinky' ? 0.85 : 1));
        const root = t; rest1(o, q, out, k => { t = root; g.b.forEach((b, i) => { const deg = (fold && q !== 'index' ? FOLD[i] * fold : BEND[i] * by[q]) * (i ? k : 1); t = qmul(t, about(g.ax, deg)); out[b] = t; }); });
      }
      // where a digit's joints are once it is bent
      const joints = g => { const p = [P(g.b[0])]; for (let i = 0; i < 2; i++) p.push(add(p[i], turn(out[g.b[i]], sub(P(g.b[i + 1]), P(g.b[i]))))); return p; };
      const g = o.digits.thumb; if (g) {
        let t = [0, 0, 0, 1]; g.b.forEach((b, i) => { t = qmul(t, about(norm(cross(g.d[i], H.n)), thumb * [0.5, 0.8, 0.8][i] * DEG)); out[b] = t; });
        const shut = to && /_02$/.test(to) ? io((Math.min(by.index, by.middle) - 0.55) / 0.35) : 0; if (to && oppose > 0) { const [q, i] = [to.slice(0, -3), +to.slice(-1) - 1], p = joints(g), tip = add(p[2], mul(sub(p[2], p[1]), 0.6)), k = slerp([0, 0, 0, 1], arc(norm(sub(tip, p[0])), norm(sub(joints(o.digits[q])[i], p[0]))), oppose); for (const b of g.b) out[b] = qmul(k, out[b]); }
        if (shut > 0) clench(o, out, shut * oppose);
        lay(o, out);
      }
      return out;
    }
    // a pose from the matrices of its bones, and where they are
    const read = now => { const D = {}, at = {}; for (const n in R) if (now[n]) { const q = parts(now[n]); D[n] = qmul(q.q, qinv(R[n].q)); at[n] = q.p; } at.nose = nose(D, at); return { D, at }; };
    const nose = (D, at) => { const k = len(sub(at.neck_01, at.pelvis)) / len(sub(P('neck_01'), P('pelvis'))), h = len(sub(P('neck_01'), P('pelvis'))) * k; return add(at.head, turn(D.head, add(mul(F, h * 0.3), mul(U, h * 0.13)))); };
    // where every bone is for a pose, the hips at a point
    const place = (D, hips = P('pelvis')) => { const at = { pelvis: hips }, put = n => at[n] || (at[n] = (p => add(put(p), turn(D[p], sub(P(n), P(p)))))(parent(n, R))); for (const n in R) put(n); at.nose = nose(D, at); return at; };
    const still = () => Object.fromEntries(Object.keys(R).map(n => [n, [0, 0, 0, 1]]));
    // each sole against level ground, its toes up and its side up, and how far the toes are bent up from it, in degrees
    const feet = (D, m) => Object.fromEntries([...'lr'].map(s => { const q = D[`foot_${s}`], up = v => Math.asin(clamp(turn(q, v)[1], -1, 1)) * DEG; return [s, { pitch: up(F), roll: up(L), toes: m[`toe_${s}`] ? -m[`toe_${s}`].flex : 0 }]; }));
    return { measure, feet, settle, look, fingers, read, place, still, chest, rest: R, axes: { left: L, up: U, ahead: F } };
  }

  // which bones a joint's trouble shows in
  const LIMB = [[/^upperarm_/, ['elbow']], [/^lowerarm_/, ['elbow', 'wrist']], [/^hand_/, ['wrist']], [/^thigh_/, ['hip', 'knee']], [/^calf_/, ['hip', 'knee']], [/^(foot|ball)_/, ['hip', 'ankle']], [/^(neck_01|head)$/, ['neck', 'head']], [/^(clavicle|spine)/, []]];
  function create(THREE, rig) {
    const B = rig.bones, names = Object.keys(B).filter(n => /^(pelvis|spine|neck|head$|clavicle|upperarm|lowerarm|hand|thigh|calf|foot|ball|index|middle|ring|pinky|thumb)/.test(n)); rig.reset(); B.pelvis.updateWorldMatrix(true, true);
    const rest = {}; for (const n of names) rest[n] = Array.from(B[n].matrixWorld.elements); const C = core(rest), Q = q => new THREE.Quaternion(...q);
    const now = () => { B.pelvis.updateWorldMatrix(true, true); return C.read(Object.fromEntries(names.map(n => [n, B[n].matrixWorld.elements]))); };
    // from the hips out, so that every bone finds its parent already turned
    const order = names.map(n => { let d = 0; for (let b = B[n]; b; b = b.parent) d++; return [d, n]; }).sort((a, b) => a[0] - b[0]).map(q => q[1]);
    function wear(D, was) {
      const dirty = new Set(); for (const n of order) { const b = B[n], turned = !was || D[n].some((v, i) => Math.abs(v - was[n][i]) > 1e-9); if (!turned && !dirty.has(b.parent)) continue; b.quaternion.copy(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(Q(qmul(D[n], C.rest[n].q)))); b.updateWorldMatrix(false, false); dirty.add(b); }
      B.pelvis.updateWorldMatrix(false, true);
    }
    function look(target, k = 1, o) { if (!k) return rig; const { D, at } = now(); wear({ ...D, ...C.look(D, sub([target.x, target.y, target.z], at.head), k, o) }, D); return rig; }
    function fingers(side, shape) { const { D } = now(), h = D[`hand_${side}`], f = C.fingers(side, shape), to = { ...D }; for (const b in f) to[b] = qmul(h, f[b]); wear(to, D); return rig; }
    function settle(o) { const { D } = now(), r = C.settle(D, o); if (r.moved.length) wear(r.D, D); return r.moved; }
    // each moment is posed and settled, then a joint that was past its range or jumped is eased across them all
    function steady(t, pose, { span = 0.07, steps = 4, fast = 900, ...o } = {}) {
      const S = []; for (let i = -steps; i <= steps; i++) { if (!i) continue; const d = i / steps * span; pose(t + d); const moved = settle(o); S.push({ d, w: Math.cos(d / span * Math.PI / 2) ** 2, moved, q: order.map(n => B[n].quaternion.clone()) }); }
      pose(t); const moved = settle(o); S.push({ d: 0, w: 1, moved, q: order.map(n => B[n].quaternion.clone()) }); S.sort((a, b) => a.d - b.d);
      const all = S.reduce((s, q) => s + q.w, 0), own = S[steps].q, eased = [];
      order.forEach((n, i) => {
        const s = (n.match(/_[lr]$/) || [''])[0], limb = LIMB.find(q => q[0].test(n)); if (!limb) return; let bad = 0;
        S.forEach((q, j) => { const past = limb[1].some(k => q.moved.includes(k + s)), step = j ? q.q[i].angleTo(S[j - 1].q[i]) * DEG / (q.d - S[j - 1].d) : 0; bad += past ? q.w : j ? Math.min(q.w, S[j - 1].w) * clamp((step / fast - 1) * 2, 0, 1) : 0; });
        const k = io(bad / all * 3); if (!k) return; const v = [0, 0, 0, 0]; for (const q of S) { const g = q.q[i].dot(own[i]) < 0 ? -q.w : q.w; q.q[i].toArray().forEach((x, j) => { v[j] += x * g; }); }
        B[n].quaternion.copy(own[i]).slerp(new THREE.Quaternion(...v).normalize(), k); eased.push(n);
      });
      if (eased.length) { B.pelvis.updateWorldMatrix(false, true); settle(o); } return eased;
    }
    const measure = () => { const { D, at } = now(); return C.measure(D, at); };
    return { look, fingers, settle, steady, measure, check: () => over(measure()), marks: o => { const { D, at } = now(); return marks(at, over(C.measure(D, at)).filter(q => q.by > ((o || {}).least || 0)), o); }, core: C };
  }

  // the bone a joint's name stands for
  const BONE = { fist: 'hand', elbow: 'lowerarm', wrist: 'hand', knee: 'calf', ankle: 'foot', toe: 'ball', hip: 'thigh', shoulder: 'upperarm', collar: 'upperarm', back: 'spine_02', neck: 'neck_01', nod: 'head' }, where = j => { const [n, s] = j.split('_'), f = n.match(/^(index|middle|ring|pinky|thumb)(\d)$/); return f ? `${f[1]}_0${f[2]}_${s}` : (BONE[n] || n) + (s ? `_${s}` : ''); };
  // where a pose is wrong, to ring it in the picture: { p, r, joints }, a point and a radius in the figure's own units. A hand's
  // fingers share one ring unless each is true, and rings that would sit on one another become one
  const ROOM = { head: 0.17, neck_01: 0.13, spine_02: 0.18, upperarm: 0.1, lowerarm: 0.09, hand: 0.1, thigh: 0.15, calf: 0.12, foot: 0.11, ball: 0.09 };
  function marks(at, bad, { each = false } = {}) {
    const out = new Map(), mid = (a, b, k) => add(mul(at[a], 1 - k), mul(at[b], k));
    for (const { joint } of bad) {
      const b = where(joint === 'length' ? 'back' : joint), f = b.match(/^(index|middle|ring|pinky|thumb)_0\d(_[lr])$/), palm = joint.startsWith('fist'), s = b.slice(-2), one = f && each; if (!at[b]) continue;
      const key = one ? f[1] + s : f || palm ? `palm${s}` : b, p = one ? mid(`${f[1]}_02${s}`, `${f[1]}_03${s}`, 0.6) : f || palm ? mid(`hand${s}`, `middle_01${s}`, 0.9) : at[b], r = one ? 0.024 : f || palm ? 0.095 : ROOM[b.replace(/_[lr]$/, '')] || 0.1;
      if (out.has(key)) out.get(key).joints.push(joint); else out.set(key, { p, r, joints: [joint] });
    }
    const all = []; for (const m of [...out.values()].sort((a, b) => b.r - a.r)) { const near = all.find(q => len(sub(q.p, m.p)) < q.r * 0.75 && m.r > 0.03); if (near) near.joints.push(...m.joints); else all.push(m); }
    return all;
  }
  // a figure as sticks, from in front of its own chest and from its side, with both hands close up and what is broken ringed
  function draw(g, at, bad = [], { x = 0, y = 0, size = 260, line = '#23262d', left = '#c8413b', right = '#2f62c4', ring = '#ff2f6a' } = {}) {
    const L = norm(sub(at.upperarm_l, at.upperarm_r)), front = norm(cross(L, [0, 1, 0])), tall = len(sub(at.head, at.neck_01)) + ['l'].reduce((t, s) => t + len(sub(at[`thigh_${s}`], at[`calf_${s}`])) + len(sub(at[`calf_${s}`], at[`foot_${s}`])), len(sub(at.neck_01, at.pelvis))), k = size / tall * 0.62;
    const bones = [['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head']]; for (const s of 'lr') bones.push(['spine_03', 'clavicle', 'upperarm', 'lowerarm', 'hand', 'middle_01'].map(n => (n === 'spine_03' ? n : `${n}_${s}`)), ['pelvis', 'thigh', 'calf', 'foot', 'ball'].map(n => (n === 'pelvis' ? n : `${n}_${s}`)));
    const hurt = new Set(bad.map(q => where(q.joint)));
    const run = (list, to, w) => { const p = list.filter(n => at[n]); g.strokeStyle = /_l$/.test(list[list.length - 1]) ? left : /_r$/.test(list[list.length - 1]) ? right : line; g.lineWidth = w; g.beginPath(); p.forEach((n, i) => g[i ? 'lineTo' : 'moveTo'](...to(at[n]))); g.stroke(); };
    const rings = (list, to, r) => { g.strokeStyle = ring; g.lineWidth = 2.5; for (const n of list) if (hurt.has(n) && at[n]) { g.beginPath(); g.arc(...to(at[n]), r, 0, 7); g.stroke(); } };
    g.save(); g.lineCap = g.lineJoin = 'round';
    [[mul(L, 1), 0], [mul(front, 1), 1]].forEach(([ax, i]) => { const to = q => { const d = sub(q, at.pelvis); return [x + size * (0.36 + i * 0.68) + dot(d, ax) * k, y + size * 0.55 - d[1] * k]; }; for (const b of bones) run(b, to, size * 0.022); const h = to(add(at.head, mul(norm(sub(at.head, at.neck_01)), tall * 0.05))); g.strokeStyle = line; g.beginPath(); g.arc(...h, tall * 0.062 * k, 0, 7); g.stroke(); if (at.nose) { g.beginPath(); g.moveTo(...h); g.lineTo(...to(at.nose)); g.stroke(); } rings(bones.flat(), to, size * 0.045); });
    if (at.middle_01_l && at.pinky_03_l) for (const s of 'lr') {
      const n = q => `${q}_${s}`, H = at[n('hand')], f = norm(sub(at[n('middle_01')], H)), u = flat(sub(at[n('index_01')], at[n('pinky_01')]), f), pn = mul(cross(f, u), s === 'l' ? 1 : -1), z = size * 0.42 / (len(sub(at[n('middle_01')], H)) * 2.1), ax = norm(add(pn, mul(u, 0.45)));
      const to = q => { const d = sub(q, H); return [x + size * 1.5 + dot(d, ax) * z, y + size * (s === 'l' ? 0.47 : 0.97) - dot(d, f) * z]; }; for (const q of [...FINGERS, 'thumb'].reverse()) { const b = [1, 2, 3].map(i => n(`${q}_0${i}`)); at.tip = add(at[b[2]], mul(sub(at[b[2]], at[b[1]]), 0.8)); run([n('hand'), ...b], to, size * 0.02); const [a, c] = [to(at[b[2]]), to(at.tip)]; g.beginPath(); g.moveTo(...a); g.lineTo(...c); g.stroke(); rings(b, to, size * 0.03); } delete at.tip;
    }
    g.restore();
  }

  // every skeleton a page draws, read as three.js is about to use it
  function landings(track, fps) {
    const legs = q => len(sub(q.at.thigh_l, q.at.calf_l)) + len(sub(q.at.calf_l, q.at.foot_l)), out = [], n = track.length, y = track.map(q => q.at.pelvis[1] / legs(q)), v = y.map((_, i) => i ? (y[i] - y[i - 1]) * fps : 0), rest = Math.round(0.2 * fps);
    for (let i = 1; i < n; i++) {
      if (v[i] < -1.2 || !(v[i - 1] < -1.2)) continue;
      let top = i - 1; while (top > 0 && v[top] < 0.05 && track[top].t - track[top - 1].t < 1.5 / fps) top--;
      const fell = y[top] - y[i], q = { t: track[i].t, fell, tilt: 0, toes: 0 }; if (fell < 0.3 || [...'lr'].some(s => track[i].at.pelvis[1] - track[i].at[`foot_${s}`][1] < 0.3 * legs(track[i]))) continue;
      for (const s of 'lr') for (let j = i + 1; j <= Math.min(n - 1, i + rest); j++) {
        const a = track[j].at[`ball_${s}`], b = track[j - 1].at[`ball_${s}`], f = track[j].feet[s]; if (!a || !f || len(sub(a, b)) * fps > 0.35 * legs(track[j])) continue;
        q.tilt = Math.max(q.tilt, Math.abs(f.pitch), Math.abs(f.roll)); q.toes = Math.max(q.toes, f.toes); q.still = true;
      }
      if (!q.still) continue; delete q.still; const last = out.at(-1); if (last && q.t - last.t < 0.4) Object.assign(last, { fell: Math.max(last.fell, q.fell), tilt: Math.max(last.tilt, q.tilt), toes: Math.max(last.toes, q.toes) }); else out.push(q);
    }
    return out;
  }
  function leaps(track, fps) {
    const names = ['head', ...['lowerarm', 'hand', 'middle_03', 'calf', 'foot'].flatMap(n => [`${n}_l`, `${n}_r`])].filter(n => track[0] && track[0].at[n]), n = track.length, least = 0.025 * (60 / fps) ** 2, out = [];
    const whole = i => i > 0 && i < n - 1 && track[i + 1].t - track[i - 1].t < 2.5 / fps, legs = q => len(sub(q.at.thigh_l, q.at.calf_l)) + len(sub(q.at.calf_l, q.at.foot_l)), jerk = names.map(k => track.map((q, i) => whole(i) ? len(sub(sub(track[i + 1].at[k], q.at[k]), sub(q.at[k], track[i - 1].at[k]))) / legs(q) : 0));
    for (let i = 1; i < n - 1; i++) {
      const L = names.map((joint, j) => { const by = jerk[j][i]; if (by < least) return null; const W = []; for (let k = 3; k <= 8; k++) for (const m of [i - k, i + k]) if (m > 0 && m < n - 1) W.push(jerk[j][m]); W.sort((a, b) => a - b); return by > 4 * (W[W.length >> 1] || 0) ? { t: track[i].t, joint, by } : null; }).filter(Boolean);
      if (!L.length || L.length > names.length / 2) continue; const top = L.reduce((a, b) => b.by > a.by ? b : a), last = out.at(-1); if (last && top.t - last.t < 0.12) { if (top.by > last.by) Object.assign(last, top); } else out.push(top);
    }
    return out;
  }
  function watch(THREE) {
    const known = new Map(), up = THREE.Skeleton.prototype.update; let on = false, seen = [];
    THREE.Skeleton.prototype.update = function () {
      up.call(this); if (!on) return; let k = known.get(this);
      if (k === undefined) { const rest = {}; this.bones.forEach((b, i) => { rest[b.name] = inverse(this.boneInverses[i].elements); }); try { k = { id: known.size, core: core(rest) }; } catch { k = null; } known.set(this, k); }
      if (k) seen.push([k, Object.fromEntries(this.bones.map(b => [b.name, Array.from(b.matrixWorld.elements)]))]);
    };
    // a figure drawn in several passes is read once. Each is { id, at, bad }
    const take = () => { on = false; const all = new Map(); for (const [k, now] of seen) all.set(`${k.core.rest.head.p.map(v => v.toFixed(3))}|${now.head.map(v => v.toFixed(3))}|${now.hand_l.map(v => v.toFixed(3))}`, [k, now]); seen = []; return [...all.values()].map(([k, now]) => { const { D, at } = k.core.read(now), m = k.core.measure(D, at); return { id: k.id, at, bad: over(m), feet: k.core.feet(D, m) }; }); };
    return { start() { on = true; seen = []; }, take };
  }
  return { create, core, plain, about, watch, landings, leaps, over, marks, draw, RANGE };
});
