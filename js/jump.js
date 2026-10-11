// Jump: a figure jumping from one place to another as an animator draws it. It sinks into its knees with the arms
// swinging back (the anticipation), pops off with the legs straight and the arms thrown up, tucks in the air, reaches
// its feet down and takes the landing in its knees before it straightens. Geometry and poses only, in People's terms:
// legs as [thigh angle from straight down, + forward; knee bend] pairs and hands as { rel: [dx, dy] } from the
// shoulder, far then near. The film draws the figure.
//
// Jump.runner is a figure that runs on and leaps when it is told to, for a run over gaps or a game. The run is
// Walk's, so load walk.js first. A leap goes off one foot and lands on the other, as a long high stride. The
// hips leave on their arc the moment it is asked for. A foot that is down stays where it is planted, rolling up
// onto its toes until the leg can reach no further. The lead knee drives up, the legs split at the top, the lead
// foot reaches down, and it lands in the run's own contact, the knee giving under the weight.
//
//   const R = Jump.runner({ body: 'man', ground: x => (x > 900 && x < 1020 ? null : 0) });
//   R.press(2.1);                                   // leap at 2.1 s; the time it leaves, or null if it can't
//   const p = R.at(t);                              // a pose in Walk's terms, with phase, roll and up
//   const q = Walk.place(p, X0, Y0, s, 0, B3.elev);
//   B3.draw(g, look, p, q.x, q.y, s, q.yaw);
//
// runner(o): body, gait ('run'), start (seconds, as a foot comes down), from (the hips' x then), height (how
// far the hips rise, 46), gravity (1800), buffer and grace (seconds, see press) and ground, the floor's height
// at x (up +), or null over a gap. A foot that comes down over a gap, or a leap that meets a wall, is a fall.
// trap(x) says where a foot may not come down, like a bed of spikes: a foot that does trips him, and he goes
// down on the floor. ceiling(x) gives the height of the underside of what hangs over the floor at x (up +), or
// null. He runs under it, and a leap whose head meets it is knocked down onto his back. On each floor the strides stretch or shorten a little, as a long jumper's do, so that a
// foot comes down just before its edge or a trap, and a leap off that foot goes from the same place every time.
// stretch is how short and how long a stride's flight may be made for that, [0.5, 1.8] of its own: on a floor
// of one stride a longer limit, about 2.65, lets that stride reach the edge wherever he landed.
// R.at(t) is a pure function of the presses so far. Its pose has Walk's fields, with the floor's height in bob.
// phase is 'run', 'leap', 'land', 'climb' or 'fall', roll turns a falling figure about its hips in the picture,
// and up is the hips' height. R.press(t) takes times in order. It leaps at once while a foot is down, or up to
// grace after it left, and otherwise as the next foot lands. A press up to buffer before a landing leaps as it
// lands. R.release(t) lets go. A leap that meets a wall with its press still held, or with another press
// made in the air, and the ledge within reach of the hands, catches the ledge instead of falling: he hangs,
// pulls himself up and runs on, his hands given as { to } for the figure to reach. A drop off an edge catches
// one on a press made as he falls. grab: true catches every ledge, for a film.
// R.leaps lists each leap: when it was asked for (t), left the floor (off) and came down (land), the hips' x at
// each end (from, to), where the feet left and met the floor (foot, onto), y down, and for a ledge it caught,
// where (caught), when the hands took it (grab) and when he was up and running (up).
// R.fell() is when a fall began, or null. R.events(from, to) lists what happened between two times, for
// sounds: each foot down, leap, landing, catch, trip and fall. The gait must be a run, with one foot down at a time.
// Jump.check(R) reports in units how far planted feet slide, sink or hover, and how far a leg is out of reach.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(() => require('./walk.js'));
  else root.Jump = factory(() => (typeof Walk !== 'undefined' ? Walk : null));
})(typeof self !== 'undefined' ? self : this, function (walkLib) {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, u) => a + (b - a) * u;
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  const ease = (t, a, b) => smooth(seg(t, a, b));

  // plan({ from: [x, y], to: [x, y], start, pop, land, end, height, scale: [s0, s1], yaw: [crouch, pop, land] })
  // Times are in any one unit (bars, beats or seconds): the crouch runs start to pop, the flight pop to land, and
  // the landing and recovery land to end. height is how far the arc rises above the straight line between from and
  // to; scale grows or shrinks the figure along the way, as when it jumps toward us out of a picture; yaw turns it,
  // from facing one way as it crouches to another as it lands.
  function plan(o) {
    const from = o.from, to = o.to, start = o.start, pop = o.pop, land = o.land, end = o.end;
    const height = o.height ?? 60, sc = o.scale || [1, 1], yaw = o.yaw || [0, 0, 0];
    const base = { lean: 0.02, tilt: -0.05, face: 'glad' };
    // the flight path at u (0 at the pop, 1 at the landing)
    function arc(u) {
      return { x: lerp(from[0], to[0], u), y: lerp(from[1], to[1], u) - Math.sin(u * Math.PI) * height, s: lerp(sc[0], sc[1], smooth(u)), yaw: lerp(yaw[1], yaw[2], smooth(u)) };
    }
    // where the figure is, how big, which way it faces and its pose at time t; phase is 'crouch', 'air' or 'land'
    function at(t) {
      if (t < pop) {
        // down into the knees, leaning in, arms swinging back
        const d = ease(t, start, start + (pop - start) * 0.9);
        const pose = Object.assign({}, base, {
          lean: 0.3 * d, tilt: 0.1 * d, legs: [[0.55 * d, 1.15 * d], [0.5 * d, 1.1 * d]],
          arms: [{ rel: [lerp(6, -18, d), lerp(36, 28, d)] }, { rel: [lerp(14, -14, d), lerp(34, 26, d)] }],
        });
        return { phase: 'crouch', u: d, pose, x: from[0], y: from[1], s: sc[0], yaw: lerp(yaw[0], yaw[1], d), flare: 0 };
      }
      if (t < land) {
        // legs straight off the ground, then tucked, then reaching down; arms high, out wide, then forward to meet it
        const u = seg(t, pop, land), A = arc(u), up = ease(u, 0, 0.18), tuck = Math.sin(Math.PI * seg(u, 0.12, 0.85)), reach = ease(u, 0.75, 1);
        const pose = Object.assign({}, base, {
          lean: 0.12 - 0.15 * up + 0.1 * tuck,
          legs: [[lerp(-0.05, 0.75, tuck) - 0.2 * reach, lerp(0.05, 1.35, tuck) * (1 - reach) + 0.15], [lerp(0.1, 0.4, tuck) + 0.1 * reach, lerp(0, 0.95, tuck) * (1 - reach) + 0.1]],
          arms: u < 0.5 ? [{ rel: [lerp(4, -20, tuck), lerp(-44, 4, tuck)] }, { rel: [lerp(10, 24, tuck), lerp(-46, 2, tuck)] }]
            : [{ rel: [lerp(-20, 18, reach), lerp(4, 22, reach)] }, { rel: [lerp(24, 26, reach), lerp(2, 20, reach)] }],
        });
        return { phase: 'air', u, pose, x: A.x, y: A.y, s: A.s, yaw: A.yaw, flare: 0.5 * tuck };
      }
      // the landing, taken in the knees, then up
      const d = Math.sin(Math.PI * seg(t, land, end));
      const pose = Object.assign({}, base, {
        lean: 0.22 * d, legs: [[0.5 * d, 1.05 * d], [0.45 * d, d]],
        arms: [{ rel: [lerp(6, 20, d), lerp(36, 14, d)] }, { rel: [lerp(14, 26, d), lerp(34, 12, d)] }],
      });
      return { phase: 'land', u: seg(t, land, end), pose, x: to[0], y: to[1], s: sc[1], yaw: yaw[2], flare: 0 };
    }
    // the key poses for an onion skin: the deepest crouch, the top of the flight and the landing, with when each falls
    function keys() {
      const top = pop + (land - pop) * 0.5;
      return [pop - (pop - start) * 0.08, top, land + (end - land) * 0.3].map(t => Object.assign({ t }, at(t)));
    }
    return { at, arc, keys, from, to, start, pop, land, end };
  }

  // ---------- a run with leaps ----------
  // Body3D's foot and hips, as Walk has them
  const PI = Math.PI, HEEL = 3.5, TOE = 18, SOLE = 5, HIPX = 1.5;
  const walk = () => { const W = walkLib && walkLib(); if (!W) throw new Error('Jump: load walk.js first'); return W; };
  const mix = (a, b, u) => (u <= 0 ? a : u >= 1 ? b : a.map((v, i) => lerp(v, b[i], u)));
  // Walk's two-bone leg from the hip joint to the ankle, the knee forward, its plane tilted out of the profile
  function leg(hip, A, T, S) {
    const dx = A[0] - hip[0], dy = A[1] - hip[1], dz = A[2] - hip[2];
    const out = Math.atan2(dz, dy), dyp = Math.hypot(dy, dz), d = Math.hypot(dx, dyp) || 1e-6;
    const r = Math.min(d, (T + S) * 0.99999), base = Math.atan2(dx, dyp);
    const cA = clamp((T * T + r * r - S * S) / (2 * T * r), -1, 1), cK = clamp((T * T + S * S - r * r) / (2 * T * S), -1, 1);
    return { thigh: base + Math.acos(cA), knee: PI - Math.acos(cK), out, miss: Math.max(0, d - (T + S)), dy: dy * r / d };
  }
  // a smooth curve through rows of numbers keyed at xs, each key's slope taken from its neighbours
  function through(xs, rows) {
    const n = xs.length;
    const slope = rows.map((r, i) => r.map((v, c) => { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); return (rows[b][c] - rows[a][c]) / (xs[b] - xs[a]); }));
    return x => {
      x = clamp(x, xs[0], xs[n - 1]);
      let i = 0;
      while (i < n - 2 && x > xs[i + 1]) i++;
      const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
      return rows[i].map((v, c) => (2 * t3 - 3 * t2 + 1) * v + (t3 - 2 * t2 + t) * h * slope[i][c] + (3 * t2 - 2 * t3) * rows[i + 1][c] + (t3 - t2) * h * slope[i + 1][c]);
    };
  }
  // A leap's keys at fractions of its flight: the drive off the ground, the float at the top, the reach for the
  // landing and the landing. A row is the takeoff leg as [thigh, knee, foot], the lead leg, the arm on the takeoff
  // leg's side as [shoulder, elbow], the arm on the lead leg's side, the lean, the head's tilt, and how far each
  // leg's plane tilts out of the profile.
  const LEAP = through([0, 0.45, 0.8, 1], [
    [-0.5, 0.2, -0.9, 1.25, 1.8, -0.3, 1.5, 1.3, -1.0, 0.9, 0.22, -0.08, 0, 0],
    [-0.75, 0.95, -0.8, 1.1, 0.55, 0, 1.25, 0.7, -0.8, 0.6, 0.1, -0.05, 0, 0],
    [-0.3, 1.55, -0.6, 0.7, 0.15, 0.15, 0.9, 1.2, -0.6, 1.2, 0.14, 0, 0, 0],
    [0.1, 1.9, -0.9, 0.4, 0.08, 0.1, 0.8, 1.7, -0.5, 1.5, 0.18, 0, 0, 0],
  ]);
  // People's torsos and arms, for a figure that hangs from a ledge by its hands
  const UPPER = { man: { torso: 54, up: 29, fore: 27 }, old: { torso: 52, up: 28, fore: 26 }, woman: { torso: 50, up: 26, fore: 24 },
    big: { torso: 58, up: 30, fore: 28 }, child: { torso: 34, up: 18, fore: 16 } };
  // each gait's contacts, measured once
  const CONTACTS = new Map();
  // a trip's row: flung forward on the floor, the arms out ahead
  const SPRAWL = [-0.1, 0.15, -0.7, 0.08, 0.3, -0.7, 2.3, 0.3, 2.6, 0.2, 0.12, -0.35, 0, 0];
  // a fall's row: the legs kick and the arms flail overhead
  const flail = s => [0.3 + 0.5 * Math.sin(13 * s), 0.9 + 0.4 * Math.sin(13 * s + 1), -0.5, 0.3 - 0.5 * Math.sin(13 * s), 0.9 - 0.4 * Math.sin(13 * s + 1), -0.5,
    2.6 + 0.3 * Math.sin(17 * s), 0.4, 2.9 - 0.3 * Math.sin(17 * s), 0.3, 0.3, -0.25, 0, 0];

  function runner(o = {}) {
    const W = walk(), body = o.body || 'man', gait = o.gait || 'run';
    const legs = typeof body === 'object' ? { thigh: body.thigh, shin: body.shin, hipW: body.hipW ?? 8.5 } : W.BODIES[body] || W.BODIES.man;
    const B = Object.assign({}, UPPER[typeof body === 'string' ? body : 'man'] || UPPER.man, typeof body === 'object' ? body : null, legs);
    const LEG = B.thigh + B.shin, kL = LEG / 85, ARM = B.up + B.fore, start = o.start ?? 0, ground = o.ground || (() => 0);
    // a foot is on a trap if its ankle or the ball of the foot is
    const trapAt = o.trap ? x => !!(o.trap(x) || o.trap(x + 10)) : () => false;
    // what hangs over the floor, and how far the crown of his head is above his hips
    const ceil = o.ceiling || null, HEAD = B.torso + 31 * kL;
    const G = (o.gravity ?? 1800) * kL, VY = Math.sqrt(2 * G * (o.height ?? 46) * kL), FLIGHT = 2 * VY / G;
    // LATE is how long before a wall the press may be let go and still catch its ledge
    const BUFFER = o.buffer ?? 0.15, GRACE = o.grace ?? 0.06, LATE = o.late ?? 0.12;
    // how far below its landing a leap may come in and still step up onto it, the heel's lift at its most, the
    // seconds a leap takes to blend out of the run and back into it, and how fast a landing's dip dies away
    const TOL = 8 * kL, PHI_MIN = -1.25, IN = 0.1, OUT = 0.12, SOFT = 0.055;
    const cyc = s => W.cycle(gait, s, { body, over: o.over });
    const C0 = cyc(0), PER = C0.period, HALF = PER / 2;
    // the foot that lands at stride time 0; the other lands half a stride on
    const FIRST = C0.support[0] === 'swing' ? 1 : 0, footOf = k => (((k % 2) + 2) % 2 === 0 ? FIRST : 1 - FIRST);
    // each foot's contact: the hips' height and how fast they are falling, the ankle ahead of them, the travel
    // and how long the foot stays down
    const key = JSON.stringify([gait, body, o.over || null]);
    if (!CONTACTS.has(key)) CONTACTS.set(key, [0, 1].map(f => {
      const s = f === FIRST ? 0 : HALF, c = cyc(s), e = 0.02;
      let down = 0;
      while (down < HALF && cyc(s + down + 1 / 480).support[f] !== 'swing') down += 1 / 480;
      return { s, hip: -c.hip[1], lead: c.ankles[f][0] - c.hip[0], travel: c.travel[0], fall: (cyc(s + e).hip[1] - cyc(s - e).hip[1]) / (2 * e), down };
    }));
    const AT = CONTACTS.get(key), V = C0.speed;
    // A stride is a foot's time on the floor and then a flight. A run fits its strides to its floor by the flight
    // alone, from half as long to nearly twice (o.stretch gives other limits), so the feet that are down never
    // slide. EDGE is how far before the floor's end the last foot comes down, and RISE how far the hips rise in an
    // ordinary flight.
    const DOWN = Math.max(AT[0].down, AT[1].down) + 1 / 240, FL = HALF - DOWN, [SHORT, LONG] = o.stretch || [0.5, 1.8], EDGE = 24 * kL, RISE = 3.2 * kL;
    // the floor under a foot whose ankle is over x: the ankle or the ball of the foot on it will do
    const under = x => { let h = null; for (const d of [0, 10]) { const g = ground(x + d); if (g != null && (h == null || g > h)) h = g; } return h; };

    // a row of the numbers a leap blends, from a run pose; T is the takeoff foot
    const rowOf = (p, T) => {
      const L = 1 - T, phi = i => (p.legs[i][0] - p.legs[i][1]) * 0.45 - p.feet[i], out = i => (i ? 1 : -1) * p.legOut[i];
      return [p.legs[T][0], p.legs[T][1], phi(T), p.legs[L][0], p.legs[L][1], phi(L), p.arms[T][0], p.arms[T][1], p.arms[L][0], p.arms[L][1], p.lean, p.tilt, out(T), out(L)];
    };
    // A pose from a row with the hips at [X, Yh, Z]. Each leg is solved from its hip to its ankle, which the row
    // places unless pin holds it on the floor. With floor, a free foot is lifted clear of the floor under it.
    function build(row, T, X, Yh, Z, o2 = {}) {
      const L = 1 - T, legs = [], feet = [], legOut = [], ankles = [], dys = [], support = ['swing', 'swing'];
      let miss = 0;
      for (const [f, k] of [[T, 0], [L, 3]]) {
        const sg = f ? 1 : -1, J = [X + sg * HIPX, Yh, Z + sg * B.hipW], pin = o2.pin && o2.pin[f];
        let phi = row[k + 2], A;
        if (pin) { A = pin.A; phi = pin.phi; support[f] = pin.state; }
        else {
          const a = row[k], b = row[k + 1], out = row[k ? 13 : 12];
          const dx = Math.sin(a) * B.thigh + Math.sin(a - b) * B.shin, dp = Math.cos(a) * B.thigh + Math.cos(a - b) * B.shin;
          A = [J[0] + dx, J[1] + dp * Math.cos(out), J[2] + dp * Math.sin(out)];
          if (o2.floor) {
            let deep = 0;
            for (const [px, py] of [[A[0] - HEEL, A[1] + SOLE], [A[0] + TOE * Math.cos(phi), A[1] + SOLE - TOE * Math.sin(phi)]]) { const g = ground(px); if (g != null) deep = Math.max(deep, py + g); }
            A[1] -= deep;
          }
        }
        const S = leg(J, A, B.thigh, B.shin);
        legs[f] = [S.thigh, S.knee]; feet[f] = (S.thigh - S.knee) * 0.45 - phi; legOut[f] = sg * S.out; ankles[f] = A; dys[f] = S.dy;
        miss = Math.max(miss, S.miss);
      }
      const arms = [];
      arms[T] = [row[6], row[7]]; arms[L] = [row[8], row[9]];
      return { lean: row[10], tilt: row[11], legs, arms, feet, legOut, bob: Yh + SOLE + Math.max(dys[0], dys[1]), travel: [X, Z], yaw: 0, side: 0, hip: [X, Yh, Z], ankles, support, miss };
    }
    const dress = (p, c, more) => Object.assign(p, { face: c.face, armOut: c.armOut, hands: c.hands, gait: c.gait, roll: 0, up: -p.hip[1] }, more);

    // ---------- the plan: runs, leaps and falls, each from t0 to t1 ----------
    const segs = [], leaps = [];
    const segAt = t => { for (let i = segs.length - 1; i > 0; i--) if (segs[i].t0 <= t) return segs[i]; return segs[0]; };
    const onFloor = (x, h) => { const g = under(x); return g != null && Math.abs(g - h) <= 2 && !trapAt(x); };
    // A run from a foot's contact at t0, the hips at X0 on a floor h up; k0 says which foot. Its first n strides
    // are all stretched or shortened alike, so that the last of them comes down just before the floor's edge.
    function runFrom(t0, X0, h, k0, dip) {
      const a0 = X0 + AT[footOf(k0)].lead, sg = { kind: 'run', t0, t1: Infinity, X0, h, k0, dip, n: 0, d: HALF, f: 1, j: 1, id: segs.length };
      let x = a0, far = 0;
      while (far < 3000 && onFloor(x + 4, h)) { x += 4; far++; }
      if (far < 3000) {
        // the last place an ankle can stand, and the strides that reach it nearest their own length
        let lo = x, hi = x + 4;
        for (let i = 0; i < 12; i++) { const md = (lo + hi) / 2; if (onFloor(md, h)) lo = md; else hi = md; }
        const D = lo - EDGE - a0, least = V * (DOWN + FL * SHORT), most = V * (DOWN + FL * LONG);
        let n = Math.max(0, Math.floor(D / least));
        while (n > 1 && Math.abs(D / (n - 1) - V * HALF) < Math.abs(D / n - V * HALF) && D / (n - 1) <= most) n--;
        if (n) { sg.n = n; sg.d = Math.min(D / n, most) / V; sg.f = (sg.d - DOWN) / FL; }
        sg.edge = lo;
      }
      segs.push(sg);
      return sg;
    }
    // when a run's foot j comes down, and where the run is in its strides at t: the step, how long since its foot
    // came down, how far through its flight, the stride's own time, and the hips' rise for a longer flight
    const downAt = (sg, j) => sg.t0 + Math.min(j, sg.n) * sg.d + Math.max(0, j - sg.n) * HALF;
    function stride(sg, t) {
      const q = t - sg.t0, na = sg.n * sg.d, j = q < na ? Math.floor(q / sg.d + 1e-9) : sg.n + Math.floor((q - na) / HALF + 1e-9);
      const f = j < sg.n ? sg.f : 1, tau = t - downAt(sg, j), k = sg.k0 + j, u = tau <= DOWN ? 0 : (tau - DOWN) / (FL * f);
      // left is how many more feet come down before the floor's edge or a trap, if there is one ahead
      return { j, k, tau, s: k * HALF + (tau <= DOWN ? tau : DOWN + (tau - DOWN) / f), rise: (f * f - 1) * RISE * 4 * u * (1 - u), left: sg.edge == null ? null : sg.n - j };
    }
    // Each foot of a run comes down on its floor, or the run drops from there, or trips on a trap. And a leap
    // that has met a wall catches its ledge, if its press was held or another came in the air.
    function plan(t) {
      for (;;) {
        const sg = segs[segs.length - 1];
        if (sg.kind === 'leap' && sg.crash && sg.crash.reach && sg.caught == null && t >= sg.crash.t) {
          // caught if the press that leapt is still held as he meets the wall, or was let go only a moment
          // before, or if he pressed again in the air
          const c = sg.crash.t, own = sg.hold != null && holds[sg.hold][1] > c - LATE;
          sg.caught = !!o.grab || own || holds.some((h, i) => i !== sg.hold && h[0] > sg.t0 && h[0] <= c);
          if (sg.caught) climbFrom(sg);
          continue;
        }
        if (sg.kind !== 'run') return;
        const tj = downAt(sg, sg.j);
        if (tj > t) return;
        const k = sg.k0 + sg.j, f = footOf(k), X = sg.X0 + V * (tj - sg.t0), a = X + AT[f].lead, g = under(a);
        if (g != null && Math.abs(g - sg.h) <= 2 && !trapAt(a)) { sg.j++; continue; }
        sg.t1 = tj;
        if (g != null && Math.abs(g - sg.h) <= 2) segs.push({ kind: 'trip', t0: tj, t1: Infinity, X0: X, h: sg.h, s: k * HALF, T: 1 - f, L: f });
        else leapFrom(tj, X, sg.h + AT[f].hip, V, k * HALF, f, null, null, -AT[f].fall);
      }
    }
    // the press is held at t if the last press by then has not been let go
    const holds = [];
    const held = t => { for (let i = holds.length - 1; i >= 0; i--) if (holds[i][0] <= t) return holds[i][1] > t; return false; };

    // ---------- running ----------
    function runPose(sg, t) {
      const st = stride(sg, t), c = cyc(st.s), X = sg.X0 + V * (t - sg.t0), Z = c.travel[1], lift = sg.h + st.rise;
      const ankles = c.ankles.map(a => [X + a[0] - c.hip[0], a[1] - lift, Z + a[2] - c.hip[2]]), plant = [sg.id + ':' + st.k, sg.id + ':' + st.k];
      const u = t - sg.t0, D = sg.dip, d = D ? (D.d0 + (D.v + D.d0 / SOFT) * u) * Math.exp(-u / SOFT) : 0, Yh = c.hip[1] - lift + d;
      const more = { phase: D && u < 0.3 ? 'land' : 'run', plant, speed: V, floor: sg.h, vy: 0, key: c.key, stride: st };
      if (d < 0.01) return dress(Object.assign({}, c, { bob: c.bob - lift, travel: [X, Z], hip: [X, Yh, Z], ankles, miss: c.miss }), c, more);
      // a landing's dip: the hips lower, the feet that are down held where they are
      const pin = [0, 1].map(f => (c.support[f] === 'swing' ? null : { A: ankles[f], phi: (c.legs[f][0] - c.legs[f][1]) * 0.45 - c.feet[f], state: c.support[f] }));
      return dress(build(rowOf(c, 0), 0, X, Yh, Z, { pin, floor: true }), c, more);
    }

    // ---------- leaping ----------
    // the planted foot of a leap at s seconds into it: its ankle and angle with the heel lifted as far as the leg
    // needs to reach it, or null once it can't
    function pinAt(sg, s) {
      const P = sg.pin, sgn = sg.T ? 1 : -1, J = [sg.X0 + sg.v * s + sgn * HIPX, -(sg.up0 + sg.vy * s - 0.5 * G * s * s), P.z - P.dz];
      const A = phi => [P.toe[0] - TOE * Math.cos(phi), P.toe[1] - SOLE + TOE * Math.sin(phi), P.z];
      const ok = phi => { const a = A(phi); return Math.hypot(a[0] - J[0], a[1] - J[1], a[2] - J[2]) <= LEG * 0.999; };
      if (ok(P.phi)) return { A: A(P.phi), phi: P.phi, state: 'toe' };
      if (!ok(PHI_MIN)) return null;
      let lo = PHI_MIN, hi = P.phi;
      for (let i = 0; i < 24; i++) { const md = (lo + hi) / 2; if (ok(md)) lo = md; else hi = md; }
      return { A: A(lo), phi: lo, state: 'toe' };
    }
    // A leap from the hips at X and up, moving at v, at stride time s, with L the lead foot. p is the run pose it
    // leaves, when a foot may be down. It lands where the lead foot first comes down on a floor. Given vy, the
    // hips' speed upward, it is a drop instead: a foot found no floor, and the legs run on in the air.
    function leapFrom(t, X, up, v, s, L, p, id, vy, hold) {
      const drop = vy != null, VY0 = drop ? vy : VY, T = 1 - L;
      const sg = { kind: 'leap', t0: t, t1: Infinity, X0: X, up0: up, v, vy: VY0, drop, s, T, L, pin: null, tOff: t, tL: Infinity, tFall: Infinity, crash: null, hold, id: segs.length };
      const upAt = q => up + VY0 * q - 0.5 * G * q * q, dt = 1 / 480;
      if (p && p.support[T] !== 'swing') {
        const A = p.ankles[T], phi = (p.legs[T][0] - p.legs[T][1]) * 0.45 - p.feet[T];
        sg.pin = { toe: [A[0] + TOE * Math.cos(phi), A[1] + SOLE - TOE * Math.sin(phi)], z: A[2], dz: A[2] - p.hip[2] - (T ? 1 : -1) * B.hipW, phi, id };
        let last = pinAt(sg, 0), q = 0;
        while (q < 0.3) { const n = pinAt(sg, q + dt); if (!n) break; last = n; q += dt; }
        // the leg as it leaves the floor, for the foot to swing on from
        const S = leg([X + v * q + (T ? 1 : -1) * HIPX, -upAt(q), sg.pin.z - sg.pin.dz], last.A, B.thigh, B.shin);
        sg.tOff = t + q; sg.off = [S.thigh, S.knee, last.phi, S.out];
      }
      // down the arc until the lead foot meets a floor: from above it lands, from the side it hits the wall
      // a leap may come in a little low and step up onto its floor, but a drop has to come down on one
      const lead = AT[L].lead, need = AT[L].hip, h0 = under(X + lead), tol = drop ? 0 : TOL;
      let hp = h0, low = h0 ?? Infinity;
      for (let q = dt; q < 6; q += dt) {
        const x = X + v * q + lead, h = under(x), y = upAt(q), vy = VY0 - G * q;
        // his head meets what hangs over the floor: the leap ends there
        if (ceil && !drop) { const c = ceil(X + v * q); if (c != null && y + HEAD >= c) { sg.bonk = { t: t + q, X: X + v * q, up: y, h: under(X + v * q) }; sg.tFall = t + q; break; } }
        if (h != null) low = Math.min(low, h);
        if (h != null && y <= h + need) {
          const same = hp != null && Math.abs(hp - h) < 2;
          if (vy < 0 && (same || h + need - y <= tol)) {
            let a = q - dt, b = q;
            if (same) for (let i = 0; i < 20; i++) { const md = (a + b) / 2; if (upAt(md) <= h + need) b = md; else a = md; }
            Object.assign(sg, { tL: t + b, t1: t + b, tFall: Infinity, hL: h, XL: X + v * b, d0: Math.max(0, h + need - upAt(b)), vL: G * b - VY0 });
            break;
          }
          if (!same && h + need - y > tol) {
            // the wall: its ledge can be caught if the hands can reach it, or all but, from the shoulders as they are
            const E = x + 10, sx = X + v * q + 0.14 * B.torso, sy = y + 0.99 * B.torso;
            sg.crash = { t: t + q, X: X + v * q, up: y, vy, E, h, reach: sy >= h || Math.hypot(E - sx, h - sy) <= ARM * 1.12 };
            sg.tFall = t + q;
            break;
          }
        }
        if (vy < 0 && !isFinite(sg.tFall) && y < (isFinite(low) ? low : 0) + need - 25 * kL && h == null) sg.tFall = t + q;
        if (y < (isFinite(low) ? low : 0) - 2000) break;
        hp = h;
      }
      segs.push(sg);
      const lands = isFinite(sg.tL);
      // a drop that meets no floor is a fall from the step that missed
      if (drop && !lands) sg.tFall = t;
      const rec = { t, off: sg.tOff, land: lands ? sg.tL : null, from: X, to: lands ? sg.XL : null, floor: lands ? sg.hL : null, foot: sg.pin ? sg.pin.toe.slice() : null, onto: lands ? [sg.XL + lead, -sg.hL] : null };
      sg.rec = rec;
      if (!drop) leaps.push(rec);
      // knocked down over a floor, he lands on it; over a gap he falls as from any leap
      if (sg.bonk && sg.bonk.h != null) {
        const b = sg.bonk;
        sg.t1 = b.t;
        segs.push({ kind: 'knock', t0: b.t, t1: Infinity, X0: b.X, up0: b.up, h: b.h, v, s: s + b.t - t, T, L, row: leapRow(sg, b.t) });
      }
      // a foot that comes down on a trap trips him; on a floor, he runs on
      if (lands && trapAt(sg.XL + lead)) segs.push({ kind: 'trip', t0: sg.tL, t1: Infinity, X0: sg.XL, h: sg.hL, s: AT[L].s, T, L });
      else if (lands) runFrom(sg.tL, sg.XL, sg.hL, L === FIRST ? 0 : 1, { d0: sg.d0, v: sg.vL - AT[L].fall });
      return rec;
    }
    // a leap's row before it lands or falls: out of the run and through its keys
    function leapRow(sg, t) {
      const q = t - sg.t0, c = cyc(sg.s + q), u = q / (isFinite(sg.tL) ? sg.tL - sg.t0 : FLIGHT);
      return sg.drop ? rowOf(c, sg.T) : mix(rowOf(c, sg.T), LEAP(u), smooth(q / IN));
    }
    function leapPose(sg, t) {
      const q = t - sg.t0, T = sg.T, c = cyc(sg.s + q), lands = isFinite(sg.tL);
      let X = sg.X0 + sg.v * q, Z = c.travel[1], roll = 0, face = c.face;
      const up = sg.up0 + sg.vy * q - 0.5 * G * q * q;
      let row = leapRow(sg, t);
      if (lands) {
        const w = smooth((t - (sg.tL - OUT)) / OUT);
        if (w > 0) { const n = cyc(AT[sg.L].s + (t - sg.tL)); row = mix(row, rowOf(n, T), w); Z = lerp(Z, n.travel[1], w); }
      } else if (t > sg.tFall) {
        // falling: the legs kick and the arms go up, and he pitches over, or slides back down a wall he has hit
        const f = t - sg.tFall, hit = sg.crash ? t - sg.crash.t : -1;
        row = mix(row, flail(f), smooth(f / (sg.drop ? 0.4 : 0.3))); face = 'laugh';
        roll = 0.9 * smooth(f / 0.9);
        if (hit > 0) { X = sg.crash.X - 22 * kL * (1 - Math.exp(-hit / 0.12)); roll = 0.9 * smooth((sg.crash.t - sg.tFall) / 0.9) * (1 - smooth(hit / 0.25)) - 0.4 * smooth(hit / 0.5); }
      }
      // the takeoff foot: planted until the leg runs out, then swinging on from how it left the floor
      const pin = [null, null];
      if (sg.pin && t < sg.tOff) pin[T] = pinAt(sg, q) || null;
      else if (sg.off) { const w = smooth((t - sg.tOff) / 0.1); row = row.slice(); for (const [i, j] of [[0, 0], [1, 1], [2, 2], [12, 3]]) row[i] = lerp(sg.off[j], row[i], w); }
      // a free foot is kept clear of the floor, but not lifted onto a roof whose wall the leap is about to meet
      const p = build(row, T, X, -up, Z, { pin, floor: !isFinite(sg.tFall) && !sg.crash });
      const plant = [null, null];
      if (pin[T]) plant[T] = sg.pin.id;
      return dress(p, c, { face, roll, phase: t > sg.tFall ? 'fall' : 'leap', plant, speed: sg.crash && t > sg.crash.t ? 0 : sg.v, floor: null, vy: sg.vy - G * q, key: sg.drop ? 'drop' : 'leap' });
    }

    // ---------- tripping ----------
    // a foot came down on a trap: he pitches forward and goes down along the floor
    function tripPose(sg, t) {
      const q = t - sg.t0, c = cyc(sg.s + q), d = Math.min(q, 0.5), X = sg.X0 + V * (d - d * d), up = sg.h + lerp(AT[sg.L].hip, 16 * kL, smooth(q / 0.4));
      const p = build(mix(rowOf(c, sg.T), SPRAWL, smooth(q / 0.3)), sg.T, X, -up, c.travel[1], {});
      return dress(p, c, { face: 'laugh', roll: 1.45 * smooth(q / 0.4), phase: 'fall', cause: 'trap', plant: [null, null], speed: V * Math.max(0, 1 - 2 * d), floor: sg.h, vy: 0, key: 'trip' });
    }

    // ---------- knocked down ----------
    // his head met something that hangs over the floor: his feet run on from under him and he lands on his back
    function knockPose(sg, t) {
      const q = t - sg.t0, c = cyc(sg.s + q), d = Math.min(q, 0.4), X = sg.X0 + sg.v * 0.5 * (d - d * d / 0.8), up = Math.max(sg.h + 12 * kL, sg.up0 - 0.5 * G * q * q);
      const p = build(mix(sg.row, SPRAWL, smooth(q / 0.3)), sg.T, X, -up, c.travel[1], {});
      return dress(p, c, { face: 'laugh', roll: -1.5 * smooth(q / 0.35), phase: 'fall', cause: 'bonk', plant: [null, null], speed: sg.v * 0.5 * Math.max(0, 1 - d / 0.4), floor: sg.h, vy: 0, key: 'knock' });
    }

    // ---------- catching a ledge and climbing up ----------
    // A climb's keys at fractions of the whole, from hanging at arm's length: the hips from the ledge's corner,
    // forward and up, and a row as a leap's, the trailing leg first and then the leg that goes up first. It ends
    // in the run's contact, the trailing leg stepped through onto its foothold.
    // He hangs with his hips OFF the wall, leaning in a little, his arms near straight to the ledge: HANG is how
    // far below it his hips are then. GRIP is where the hands hold, from the ledge's corner.
    const OFF = -24 * kL, TILT = 0.1, GRIP = [3 * kL, 1.5 * kL];
    const HANG = Math.cos(TILT) * B.torso + Math.sqrt((ARM * 0.95) ** 2 - (GRIP[0] - OFF - Math.sin(TILT) * B.torso) ** 2) - GRIP[1], kB = HANG / 102;
    const US = [0, 0.3, 0.52, 0.74, 1], CATCH = 0.2, FULL = 0.95, FIRSTUP = 14 * kL, STEP = 62 * kL;
    function climbFrom(leap) {
      const c = leap.crash, T = leap.T, L = leap.L, tau = c.t - leap.t0, end = rowOf(cyc(AT[T].s), T);
      const hips = through(US, [[OFF, -HANG], [-21 * kL, -58 * kB], [-6 * kL, -16 * kB], [16 * kL, 40 * kB], [STEP - AT[T].lead, AT[T].hip]]);
      const rows = through(US, [
        [0.12, 0.3, -0.5, 0.3, 0.5, -0.4, 2.9, 0.2, 2.9, 0.2, TILT, -0.3, 0, 0],
        [0.1, 0.45, -0.6, 0.35, 0.95, -0.5, 2.6, 0.9, 2.6, 0.9, 0.16, -0.3, 0, 0],
        [-0.2, 0.6, -0.8, 1.9, 2.3, 0, 0.3, 0.4, 0.3, 0.4, 0.75, 0.1, 0, 0],
        [0.6, 1.9, -0.3, 1.2, 2.2, 0, 0.5, 1.2, 0.2, 1.3, 0.6, 0.1, 0, 0],
        end,
      ]);
      // he starts as far up the climb as he already is: a ledge met chest high is a scramble, not a hang
      let u0 = 0;
      while (u0 < 0.7 && hips(u0 + 0.01)[1] <= c.up - c.h) u0 += 0.01;
      const hold = u0 < 0.08 ? 0.16 : 0, D = (1 - u0) * FULL, sg = {
        kind: 'climb', t0: c.t, t1: c.t + hold + D, T, L, E: c.E, h: c.h, u0, hold, D, hips, rows, id: segs.length,
        from: { X: c.X, up: c.up, v: leap.v, vy: c.vy, row: leapRow(leap, c.t) }, z: [(T ? 1 : -1) * B.hipW, (L ? 1 : -1) * B.hipW],
      };
      leap.t1 = c.t; leap.tFall = Infinity;
      Object.assign(leap.rec, { caught: [c.E, -c.h], grab: c.t, up: sg.t1 });
      segs.push(sg);
      runFrom(sg.t1, c.E + STEP - AT[T].lead, c.h, T === FIRST ? 0 : 1, null);
    }
    // where a leg's row puts its ankle, from its hip joint J
    const ankleOf = (row, k, J) => {
      const a = row[k], b = row[k + 1], out = row[k ? 13 : 12], dp = Math.cos(a) * B.thigh + Math.cos(a - b) * B.shin;
      return [J[0] + Math.sin(a) * B.thigh + Math.sin(a - b) * B.shin, J[1] + dp * Math.cos(out), J[2] + dp * Math.sin(out)];
    };
    function climbPose(sg, t) {
      const q = t - sg.t0, T = sg.T, L = sg.L, x = clamp((q - sg.hold) / sg.D, 0, 1), u = sg.u0 + (1 - sg.u0) * x * x * (3 - x) / 2, w = smooth(q / CATCH);
      const [dx, dy] = sg.hips(u), F = sg.from;
      // out of the leap and onto the ledge: the hips come in to the wall and are caught as they fall
      let X = lerp(F.X + (sg.E + OFF - F.X) * (1 - Math.exp(-q / 0.06)), sg.E + dx, w), up = lerp(F.up + F.vy * q - 0.5 * G * q * q, sg.h + dy, w);
      const row = mix(F.row, sg.rows(u), w), c = cyc(AT[T].s), grip = [sg.E + GRIP[0], -sg.h - GRIP[1]];
      // the hands have the ledge: until he is over it, the arms hold the shoulders within their reach of it
      const taut = 1 - smooth((u - 0.6) / 0.2), s0 = [X + Math.sin(row[10]) * B.torso, -up - Math.cos(row[10]) * B.torso], d0 = Math.hypot(grip[0] - s0[0], grip[1] - s0[1]);
      if (taut > 0 && d0 > ARM * 0.96) { const k = taut * (1 - ARM * 0.96 / d0); X += (grip[0] - s0[0]) * k; up -= (grip[1] - s0[1]) * k; }
      const Yh = -up;
      // the first foot up is set on the roof as he mantles, stands there, and lifts as he steps through
      const on = smooth((u - 0.36) / 0.14) * (1 - smooth((u - 0.9) / 0.1)), pin = [null, null], sgn = L ? 1 : -1;
      if (on > 0) {
        const J = [X + sgn * HIPX, Yh, sgn * B.hipW], free = ankleOf(row, 3, J), roof = [sg.E + FIRSTUP, -sg.h - SOLE, J[2]];
        pin[L] = { A: free.map((v, i) => lerp(v, roof[i], on)), phi: lerp(row[5], 0, on), state: on > 0.999 ? 'flat' : 'swing' };
      }
      const p = build(row, T, X, Yh, 0, { pin, floor: u > 0.5 });
      // The hands hold the ledge while the arms can reach it, and push down on it as he comes over. When the
      // shoulders have risen past their reach, the arms swing free.
      const sh = [X + Math.sin(p.lean) * B.torso, Yh - Math.cos(p.lean) * B.torso];
      const far = Math.hypot(grip[0] - sh[0], grip[1] - sh[1]), holdOn = smooth((ARM * 1.01 - far) / (4 * kL)) * (1 - smooth((u - 0.8) / 0.1));
      p.grip = holdOn;
      if (holdOn > 0.5) p.arms = [0, 1].map(i => ({ to: [grip[0] - X + (i ? 0 : 3 * kL), grip[1]], bend: 1 }));
      p.miss = Math.max(p.miss, holdOn > 0.5 ? far - ARM : 0);
      const plant = [null, null];
      if (pin[L] && pin[L].state === 'flat') plant[L] = sg.id + ':up';
      return dress(p, c, { face: c.face, phase: 'climb', plant, speed: 0, floor: sg.h, vy: 0, key: u < 0.08 ? 'hang' : 'climb', hands: holdOn > 0.5 ? ['hold', 'hold'] : c.hands, ledge: [sg.E, -sg.h] });
    }

    runFrom(start, o.from ?? 0, under((o.from ?? 0) + AT[FIRST].lead) ?? 0, 0, null);
    function at(t) {
      t = Math.max(t, start);
      plan(t);
      const sg = segAt(t);
      return sg.kind === 'run' ? runPose(sg, t) : sg.kind === 'leap' ? leapPose(sg, t) : sg.kind === 'climb' ? climbPose(sg, t) : sg.kind === 'knock' ? knockPose(sg, t) : tripPose(sg, t);
    }
    // Leap at t. A leap pushes off the floor, so it goes at once while a foot is down or has only just left. Later
    // in the stride it goes as the next foot lands, and a press within the buffer before a landing goes as it lands.
    function press(t) {
      if (t < start) return null;
      holds.push([t, Infinity]);
      return go(t, holds.length - 1);
    }
    // the leap a press asks for, now or as the next foot lands; hold is which press it was
    function go(t, hold) {
      plan(t);
      const sg = segAt(t), last = segs[segs.length - 1];
      if (sg.kind === 'run' && sg === last) {
        const st = stride(sg, t);
        if (st.tau > AT[footOf(st.k)].down + GRACE) {
          const tn = downAt(sg, st.j + 1);
          plan(tn);
          return segs[segs.length - 1] === sg ? go(tn, hold) : null;
        }
        const p = runPose(sg, t);
        sg.t1 = t;
        return leapFrom(t, p.hip[0], -p.hip[1], V, st.s, footOf(st.k + 1), p, sg.id + ':' + st.k, undefined, hold).t;
      }
      if (sg.kind === 'leap' && !sg.drop && last.kind === 'run' && last.t0 === sg.tL && sg.tL - t <= BUFFER) return go(sg.tL, hold);
      return null;
    }
    // the press is let go at t
    function release(t) { for (let i = holds.length - 1; i >= 0; i--) if (holds[i][0] <= t) { if (holds[i][1] === Infinity) holds[i][1] = t; return; } }
    // when the fall began, once the plan has reached one
    function fell() {
      const sg = segs[segs.length - 1];
      return sg.kind === 'trip' || sg.kind === 'knock' ? sg.t0 : sg.kind === 'leap' && isFinite(sg.tFall) ? sg.tFall : null;
    }
    // What happened after `from` and up to `to`, for sounds and dust: each is { t, kind, x, y }, with y down. The
    // kinds are 'step' (a foot comes down in the run), 'leap', 'land', 'grab' (the hands take a ledge), 'up' (he is
    // over it and running), 'hit' (a wall met and not caught, or his head on what hangs over him), 'slip' (a foot
    // finds no floor), 'fall' (he drops into a gap) and 'trip'.
    function events(from, to) {
      plan(to);
      const out = [], add = (t, kind, x, y, foot) => { if (t > from && t <= to) out.push({ t, kind, x, y, foot }); };
      for (const sg of segs) {
        if (sg.t0 > to) break;
        if (sg.kind === 'run') {
          for (let j = Math.max(1, stride(sg, Math.max(from, sg.t0)).j); downAt(sg, j) <= to && downAt(sg, j) < sg.t1; j++) {
            const f = footOf(sg.k0 + j), t = downAt(sg, j);
            add(t, 'step', sg.X0 + V * (t - sg.t0) + AT[f].lead, -sg.h, f);
          }
        } else if (sg.kind === 'leap') {
          add(sg.t0, sg.drop ? 'slip' : 'leap', sg.X0, -sg.up0, sg.T);
          if (isFinite(sg.tL)) add(sg.tL, 'land', sg.XL + AT[sg.L].lead, -sg.hL, sg.L);
          else if (sg.bonk) add(sg.bonk.t, 'hit', sg.bonk.X, -sg.bonk.up - HEAD);
          else if (sg.crash && (sg.caught != null || !sg.crash.reach)) add(sg.crash.t, sg.caught ? 'grab' : 'hit', sg.crash.E, -sg.crash.h);
          else if (!sg.crash && isFinite(sg.tFall)) add(sg.tFall, 'fall', sg.X0 + sg.v * (sg.tFall - sg.t0), -sg.up0);
        } else if (sg.kind === 'climb') add(sg.t1, 'up', sg.E, -sg.h);
        else if (sg.kind === 'trip') add(sg.t0, 'trip', sg.X0, -sg.h, sg.L);
      }
      return out;
    }
    for (const t of o.presses || []) press(t);
    return { at, press, release, held, fell, events, leaps, segs, start, period: PER, speed: V, flight: FLIGHT, bones: B, ground, contact: AT };
  }

  // samples a runner from o.from to o.to, as far as it stays on its feet, and measures in units, as Body3D draws
  // the feet: slide (how far a planted heel or toe moves), sink and hover (how far below or above the floor it
  // is) and miss (a leg out of reach)
  function check(R, o = {}) {
    const W = walk(), from = o.from ?? R.start, to = o.to ?? from + 6, dt = o.dt ?? 1 / 240;
    const out = { slide: 0, sink: 0, hover: 0, miss: 0 }, first = new Map();
    for (let t = from; t <= to; t += dt) {
      const p = R.at(t);
      if (p.phase === 'fall') break;
      out.miss = Math.max(out.miss, p.miss || 0);
      const F = W.feetOf(p, R.bones);
      for (let i = 0; i < 2; i++) {
        if (p.support[i] === 'swing') continue;
        for (const k of p.support[i] === 'flat' ? ['heel', 'toe'] : [p.support[i]]) {
          const q = F[i][k], id = i + ':' + p.plant[i] + ':' + k, g = R.ground(q[0]);
          if (!first.has(id)) first.set(id, q);
          const q0 = first.get(id);
          out.slide = Math.max(out.slide, Math.hypot(q[0] - q0[0], q[2] - q0[2]));
          if (g != null) { out.sink = Math.max(out.sink, q[1] + g); out.hover = Math.max(out.hover, -g - q[1]); }
        }
      }
    }
    for (const k of Object.keys(out)) out[k] = +Math.max(0, out[k]).toFixed(2);
    out.leaps = R.leaps.length;
    out.fell = R.fell() == null ? 0 : 1;
    return out;
  }

  return { plan, runner, check };
});
