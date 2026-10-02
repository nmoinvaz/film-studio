// Walk: walking and running as an animator draws them. People's own walk and run swing the limbs on sine waves, so
// the feet skate, nothing strikes the floor and nothing carries weight. Here every step has the four keys an animator
// draws. The contact has the front leg straight with the heel down and the toes up, and the back foot on its toes. In
// the down the front knee takes the weight and the body is lowest. In the passing the standing leg is straight under
// the body and the free foot swings past it. In the up the body is highest as the back heel lifts and pushes off. A
// run has the same four, with the up a moment in the air.
//
// The planted foot never slides. It is set down at a foothold and stays there while it carries weight, rolling from
// heel to flat to toe, and the hips travel over it. Each leg is solved from the hip to the foot as a two-bone chain, so
// the figure's travel comes out of its legs. A film moves the figure by what this returns instead of guessing a speed.
// The arms swing against the legs, the elbows bend more and the body leans further as the pace rises.
//
// Units are the figure's own, about 175 tall, y down, x forward. On the floor x runs to the right and z toward the
// viewer, and yaw turns the figure from facing right (0) toward the viewer (PI/2), as Body3D draws it.
//
//   const R = Walk.route({ body: 'man', start: 1, plan: [
//     { gait: 'walk', dist: 300 },                  // set off from standing and walk 300 units
//     { gait: 'brisk', dist: 200, turn: 90 },       // speed up and curve 90 degrees to his right
//     { stop: true }, { stand: 1.5 },               // close the feet and settle, then stand a while
//     { gait: 'run', steps: 12 },                   // and run off; a route ends with a stop
//   ], ground: [{ at: 500, rise: 17, run: 28, count: 8 }] });   // a flight of stairs on the way
//   const p = R.at(t);                              // a pose in People's and Body3D's terms
//   const q = Walk.place(p, X0, Y0, s, 0, B3.elev); // where to draw it
//   B3.draw(g, look, p, q.x, q.y, s, q.yaw);
//
// Walk.route(spec) plans every foothold up front and gives R.at(t), a pure function of time. spec: { body ('man',
// 'woman', 'old', 'big', 'child' or bone lengths), start (seconds when he sets off), from ([x, z] on the floor), yaw
// (the path's first heading), foot (which foot steps first, 1 near or 0 far), gap (the feet apart, heel to heel, when
// standing), plan, ground }. The plan is a list of segments:
//   { gait, steps | dist | to | for, turn, ...overrides }  walk with a gait for so many steps, units along the path, to
//                    a point along it or for so many seconds. turn curves the path by that many degrees (+ to his
//                    right) over the segment. Any gait field given here overrides the preset, like { step: 60 }.
//   { stop: true }   close the feet side by side and settle into a stand
//   { stand: s }     stand still for s seconds, stopping first if moving
// A route keeps the facing of its first gait, so start a new route to walk backwards or step sideways.
// ground lists stairs { at, rise, run, count } (rise < 0 goes down) and slopes { at, grade, length } along the path.
// The approach steps stretch or shorten so a foot lands just before the first riser, then one foot lands on each tread.
// A climbing foot rises before it swings forward, and a descending one slides down past each nosing.
//
// R.at(t) returns { lean, tilt, face, bob, legs, arms, feet, legOut, armOut, hands, yaw, travel: [x, z], side } and
// some facts to draw by: speed, key ('contact', 'down', 'passing', 'up', 'stand'), gait, support (each foot's 'heel',
// 'flat', 'toe' or 'swing'), ankles (world [x, y, z]), hip, floor, miss (a foot out of reach, in units). R.steps lists the
// footholds ({ foot, t, at: [x, y, z], s, kind }), R.keys(t) the four key times of the step in progress, R.path(s)
// and R.floor(s) the path and the floor height along it, and R.t0, R.t1 when he sets off and when he is still again.
//
// Walk.cycle(gait, t, o) is one gait kept up forever with no start or stop, for walkers in the background.
// Walk.place(p, x, y, s, base, elev) gives the screen point, yaw and roll to draw at, like Dance.place.
// Walk.check(R) samples a route and reports in units how far a planted foot slides, sinks or hovers, how deep a
// swinging foot scuffs the floor or a stair, how far a foot falls out of reach, and in degrees how much a planted foot
// swivels in a turn; { when: true } adds the time of each worst value. Walk.GAITS holds the presets and Walk.list()
// names them.
//
// Body3D draws every foot pointing the way the body faces, so the body turns only while no foot is flat: a planted
// foot pivots on its heel just after it lands or on its ball as it pushes off, and a run turns in the air. A tight turn
// (180 degrees in three steps) pivots each foot a long way. Body3D can't turn the head (no head yaw) or bend the torso
// sideways. A limp's side lean rolls the whole figure about its feet (Walk.place gives the roll), which only shows
// seen from the front.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Walk = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const PI = Math.PI;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, u) => a + (b - a) * u;
  const seg = (t, a, b) => (b > a ? clamp((t - a) / (b - a), 0, 1) : t < a ? 0 : 1);
  const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  const quint = u => { u = clamp(u, 0, 1); return u * u * u * (10 - 15 * u + 6 * u * u); };
  // turns a floor vector (along, across) by yaw into world [x, z]
  const rot = (x, z, a) => [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)];
  const softmin = (vals, k) => {
    const m = Math.min(...vals);
    let s = 0;
    for (const v of vals) s += Math.exp(-(v - m) / k);
    return m - k * Math.log(s);
  };

  // People's bones and Body3D's hip half-width (each leg's distance out from the middle)
  const BODIES = {
    man: { thigh: 43, shin: 42, hipW: 8.5 }, old: { thigh: 42, shin: 40, hipW: 8.5 }, woman: { thigh: 40, shin: 38, hipW: 9 },
    big: { thigh: 44, shin: 42, hipW: 10 }, child: { thigh: 26, shin: 25, hipW: 5.5 },
  };
  const bonesOf = b => (b && typeof b === 'object' ? { thigh: b.thigh, shin: b.shin, hipW: b.hipW ?? 8.5 } : BODIES[b || 'man'] || BODIES.man);

  // The foot as Body3D draws it: the heel 3.5 behind the ankle and fixed to it, the toe 18 ahead along the foot. People
  // stands the ankle 5 above the floor, so the sole is 5 below the ankle. A foot angle phi tips the toes up (+) or down.
  const HEEL = 3.5, TOE = 18, SOLE = 5;
  const HIPX = 1.5;                       // People sets the near hip 1.5 ahead of the far one

  // ---------- the gaits ----------
  // Lengths are for the man and scale with the legs. cadence is steps a second. stance is the share of a stride each foot
  // is down: over a half walks with both feet down at each step, under a half runs with both feet up in between.
  //   step, cadence, stance       the step (one foothold to the next), its rate, and the duty of each foot
  //   bounce, sink, dn, up        the hip's rise and fall, how far the knees stay bent, and where in a step (0 contact,
  //                               1 the next) the hip is lowest and highest
  //   lift, liftAt, reach         how high the free ankle rises and when in its swing, and how far ahead it is thrown
  //   land, heel, flat            how the foot lands ('heel', 'flat' or 'toe'), the foot's angle as it lands (+ toes
  //                               up), and when in the stance it is flat (1 never: it stays on its toes at tip)
  //   leave, push, heelOff        how it leaves ('toe' or 'heel'), its angle as it leaves, and when the heel comes up
  //   lean, tilt, face, hands     the torso, the head, People's face and the hand shape for hands.js
  //   arm, armMean, elbow, elbowFwd, lag   the arm swing, its middle, the elbow bend and how much more it bends in front,
  //                               and how far the arms lag the legs, in steps; armOut holds both arms out to the sides
  //   track, sway, lead           the feet out from the line of travel (in hip widths), the hips swaying over the
  //                               standing foot, and how far behind the landing foot the hips are at each contact
  //   facing, pattern             the body turned from the way it travels (PI backwards, PI/2 sideways), and 'alt' for
  //                               feet passing each other or 'pair' for a side step that closes the feet
  const BASE = {
    step: 64, cadence: 1.85, stance: 0.6, bounce: 1.8, sink: 1.8, dn: 0.22, up: 0.7,
    lift: 4, liftAt: 0.3, reach: 0, land: 'heel', heel: 0.32, flat: 0.14, tip: 0, leave: 'toe', push: -1, heelOff: 0.5,
    lean: 0.05, tilt: 0, face: 'rest', hands: 'relaxed', arm: 0.3, armMean: 0.04, elbow: 0.22, elbowFwd: 0.3, lag: 0.08,
    track: 0.8, sway: 2.2, lead: 0.42, facing: 0, pattern: 'alt', limp: 0, limpLeg: 1, armOut: 0,
  };
  const GAITS = {
    walk: {},
    stroll: { step: 56, cadence: 1.55, bounce: 1.1, lift: 7, heel: 0.26, push: -0.7, lean: 0.02, tilt: -0.05, face: 'glad', arm: 0.2, elbow: 0.18, elbowFwd: 0.15 },
    brisk: { step: 80, cadence: 2.1, stance: 0.6, bounce: 1.6, lift: 11, heel: 0.38, push: -0.95, lean: 0.09, arm: 0.55, armMean: 0.02, elbow: 0.4, elbowFwd: 0.35 },
    march: { step: 70, cadence: 2, stance: 0.6, bounce: 0.8, lift: 34, liftAt: 0.5, reach: 24, heel: 0.22, push: -0.7, lean: -0.02, tilt: -0.08, arm: 0.62, armMean: 0.32, elbow: 0.06, elbowFwd: 0.04, sway: 1.5 },
    tiptoe: { step: 38, cadence: 1.7, stance: 0.66, bounce: 1, sink: 0, lift: 12, land: 'toe', heel: -0.62, flat: 1, tip: -0.55, push: -0.95, heelOff: 0.6, lean: 0.08, tilt: 0.05, face: 'closed', hands: 'open', arm: 0.08, armMean: 0.05, armOut: 0.5, elbow: 0.55, elbowFwd: 0.1, sway: 1.6 },
    sneak: { step: 64, cadence: 0.95, stance: 0.72, bounce: 1.2, sink: 16, lift: 16, liftAt: 0.45, land: 'toe', heel: -0.3, flat: 0.3, push: -0.9, heelOff: 0.62, lean: 0.36, tilt: -0.25, arm: 0.1, armMean: 0.55, elbow: 1.9, elbowFwd: 0.1, sway: 1.8, lead: 0.4 },
    trudge: { step: 46, cadence: 1.3, stance: 0.68, bounce: 1.4, sink: 3, lift: 4.5, liftAt: 0.5, heel: 0.14, push: -0.45, heelOff: 0.6, lean: 0.3, tilt: 0.35, face: 'sad', arm: 0.12, armMean: 0, elbow: 0.12, elbowFwd: 0.04, sway: 3 },
    limp: { step: 54, cadence: 1.5, stance: 0.66, bounce: 1.2, lift: 7, heel: 0.24, push: -0.65, lean: 0.06, tilt: 0.06, face: 'sad', arm: 0.18, elbow: 0.25, elbowFwd: 0.1, sway: 2.6, limp: 0.8 },
    jog: { step: 96, cadence: 2.6, stance: 0.4, bounce: 3, sink: 4, lift: 24, liftAt: 0.42, heel: 0.16, flat: 0.15, push: -0.9, heelOff: 0.45, lean: 0.12, arm: 0.45, armMean: 0.14, elbow: 1.4, elbowFwd: 0.25, lag: 0.04, track: 0.5, sway: 1, lead: 0.26, hands: 'fist' },
    run: { step: 135, cadence: 2.9, stance: 0.31, bounce: 3.5, sink: 3, lift: 30, liftAt: 0.42, land: 'flat', heel: 0.05, flat: 0.05, push: -1, heelOff: 0.4, lean: 0.18, tilt: -0.04, arm: 0.65, armMean: 0.16, elbow: 1.5, elbowFwd: 0.25, lag: 0.03, track: 0.35, sway: 0.6, lead: 0.22, hands: 'fist' },
    sprint: { step: 175, cadence: 3.6, stance: 0.22, bounce: 3, sink: 3, lift: 40, liftAt: 0.4, land: 'toe', heel: -0.25, flat: 1, tip: -0.2, push: -1.1, heelOff: 0.3, lean: 0.3, arm: 0.95, armMean: 0.2, elbow: 1.45, elbowFwd: 0.35, lag: 0.02, track: 0.25, sway: 0.3, lead: 0.15, hands: 'open' },
    back: { step: 44, cadence: 1.6, stance: 0.6, lead: 0.6, facing: PI, land: 'toe', heel: -0.35, flat: 0.25, leave: 'heel', push: 0.4, heelOff: 0.6, lift: 9, lean: 0.04, tilt: 0.12, arm: 0.18, elbow: 0.3, elbowFwd: 0.1 },
    side: { step: 32, cadence: 2, stance: 0.72, facing: PI / 2, pattern: 'pair', land: 'toe', heel: -0.2, flat: 0.2, push: -0.5, heelOff: 0.7, lift: 7, bounce: 1, sink: 4, track: 1, sway: 0, lead: 0.5, lean: 0.06, arm: 0.04, armMean: 0.1, elbow: 0.45, elbowFwd: 0 },
  };
  const LENGTHS = ['step', 'bounce', 'sink', 'lift', 'sway', 'reach'];
  // what a figure settles into when it stops: People's standing pose
  const STAND = { lean: 0.02, tilt: 0, sink: 0, armMean: 0, elbow: 0.22 };
  const POSTURE = ['lean', 'tilt', 'sink', 'armMean', 'elbow'];

  // a gait's fields scaled to the body: lengths with the legs, the step rate as the square root of the legs, so a child
  // takes quicker, shorter steps than a man at the same pace
  function gaitOf(name, over, B) {
    if (name && !GAITS[name]) throw new Error(`Walk: no gait "${name}"`);
    const g = Object.assign({ name: name || 'walk' }, BASE, GAITS[name || 'walk']);
    for (const k of Object.keys(over || {})) if (k in BASE && over[k] != null) g[k] = over[k];
    // a run is lowest in the middle of its stance and highest early in its flight, so it is falling as it lands
    if (g.stance < 0.5) { if (!over || over.dn == null) g.dn = g.stance; if (!over || over.up == null) g.up = g.stance + 0.42; }
    const kL = (B.thigh + B.shin) / 85;
    for (const k of LENGTHS) g[k] *= kL;
    g.cadence *= Math.sqrt(1 / kL);
    g.track *= B.hipW;
    return g;
  }
  // a gait between two others, numbers blended and words switched halfway
  function mix(a, b, u) {
    if (u <= 0) return a;
    if (u >= 1) return b;
    const o = {};
    for (const k of Object.keys(b)) o[k] = typeof b[k] === 'number' && typeof a[k] === 'number' ? lerp(a[k], b[k], u) : u < 0.5 ? a[k] : b[k];
    return o;
  }

  // a smooth curve through knots that never overshoots them (Steffen's monotone cubic), at rest at both ends; gives
  // the value and its rate
  function curve(xs, ys) {
    const n = xs.length, h = [], d = [], m = new Array(n).fill(0);
    for (let i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; d[i] = (ys[i + 1] - ys[i]) / h[i]; }
    for (let i = 1; i < n - 1; i++) {
      const p = (d[i - 1] * h[i] + d[i] * h[i - 1]) / (h[i - 1] + h[i]);
      m[i] = (Math.sign(d[i - 1]) + Math.sign(d[i])) * Math.min(Math.abs(d[i - 1]), Math.abs(d[i]), 0.5 * Math.abs(p));
    }
    return x => {
      if (n < 2 || x <= xs[0]) return [ys[0], 0];
      if (x >= xs[n - 1]) return [ys[n - 1], 0];
      let lo = 0, hi = n - 1;
      while (hi - lo > 1) { const md = (lo + hi) >> 1; if (xs[md] <= x) lo = md; else hi = md; }
      const H = h[lo], t = (x - xs[lo]) / H, t2 = t * t, t3 = t2 * t;
      const y = (2 * t3 - 3 * t2 + 1) * ys[lo] + (t3 - 2 * t2 + t) * H * m[lo] + (3 * t2 - 2 * t3) * ys[lo + 1] + (t3 - t2) * H * m[lo + 1];
      const dy = ((6 * t2 - 6 * t) * (ys[lo] - ys[lo + 1])) / H + (3 * t2 - 4 * t + 1) * m[lo] + (3 * t2 - 2 * t) * m[lo + 1];
      return [y, dy];
    };
  }

  // the hip's rise and fall through a step: lowest (-1) at dn, highest (+1) at up, smooth through both
  function bobShape(u, dn, up) {
    const w = u < dn ? 1 + (u + 1 - up) / (1 + dn - up) : u < up ? (u - dn) / (up - dn) : 1 + (u - up) / (1 + dn - up);
    return -Math.cos(PI * w);
  }
  // a hump from 0 to 1 and back over u, peaking at a (0.25..0.75), flat at both ends
  function hump(u, a) {
    a = clamp(a, 0.26, 0.74);
    const p = 4 * a, q = 4 * (1 - a);
    return u <= 0 || u >= 1 ? 0 : Math.pow(u / a, p) * Math.pow((1 - u) / (1 - a), q);
  }

  // a two-bone leg from the hip to the ankle, the knee forward. The leg's plane tilts out of the profile by out (about
  // the forward axis, + toward the near side), as Body3D's legOut turns it. Gives People's [thigh angle, knee bend].
  function leg(hip, A, T, S) {
    const dx = A[0] - hip[0], dy = A[1] - hip[1], dz = A[2] - hip[2];
    const out = Math.atan2(dz, dy), dyp = Math.hypot(dy, dz), d = Math.hypot(dx, dyp) || 1e-6;
    const r = Math.min(d, (T + S) * 0.99999), base = Math.atan2(dx, dyp);
    const cA = clamp((T * T + r * r - S * S) / (2 * T * r), -1, 1), cK = clamp((T * T + S * S - r * r) / (2 * T * S), -1, 1);
    return { thigh: base + Math.acos(cA), knee: PI - Math.acos(cK), out, miss: Math.max(0, d - (T + S)), dy: dy * r / d };
  }

  // ---------- the path ----------
  // the line of travel on the floor: its heading turns smoothly through each turn, so the curvature starts and ends at 0
  function makePath(from, yaw0, turns, s0, s1) {
    const th = s => { let a = yaw0; for (const q of turns) a += q.d * smooth(seg(s, q.s0, q.s1)); return a; };
    if (!turns.length) return { th, at: s => [from[0] + s * Math.cos(yaw0), from[1] + s * Math.sin(yaw0)] };
    // integrated a unit at a time both ways from s = 0, which is at from
    const lo = Math.floor(Math.min(s0, 0)) - 10, hi = Math.ceil(Math.max(s1, 0)) + 10, n = hi - lo, i0 = -lo;
    const X = new Float64Array(n + 1), Z = new Float64Array(n + 1);
    X[i0] = from[0]; Z[i0] = from[1];
    for (let i = i0; i < n; i++) { const a = th(lo + i + 0.5); X[i + 1] = X[i] + Math.cos(a); Z[i + 1] = Z[i] + Math.sin(a); }
    for (let i = i0; i > 0; i--) { const a = th(lo + i - 0.5); X[i - 1] = X[i] - Math.cos(a); Z[i - 1] = Z[i] - Math.sin(a); }
    const at = s => {
      const x = s - lo;
      if (x <= 0) { const a = th(lo); return [X[0] + x * Math.cos(a), Z[0] + x * Math.sin(a)]; }
      if (x >= n) { const a = th(hi); return [X[n] + (x - n) * Math.cos(a), Z[n] + (x - n) * Math.sin(a)]; }
      const i = Math.floor(x), f = x - i;
      return [lerp(X[i], X[i + 1], f), lerp(Z[i], Z[i + 1], f)];
    };
    return { th, at };
  }

  // ---------- a route ----------
  function route(spec = {}) {
    const B = bonesOf(spec.body), LEG = B.thigh + B.shin, H = LEG + SOLE, kL = LEG / 85;
    const from = spec.from || [0, 0], yaw0 = spec.yaw || 0, start = spec.start ?? 0;
    const ground = (spec.ground || []).map(f => Object.assign({}, f)).sort((a, b) => a.at - b.at);
    // the floor's height along the path (up +), and its grade
    const floor = s => {
      let h = 0;
      for (const f of ground) {
        if (f.rise != null) { if (s >= f.at) h += f.rise * Math.min(f.count, Math.floor((s - f.at) / f.run) + 1); }
        else if (f.grade != null) h += f.grade * clamp(s - f.at, 0, f.length ?? Infinity);
      }
      return h;
    };
    // the floor a swinging foot keeps above: the floor, with a steep ramp falling away past every edge the floor drops
    // from, so the foot clears a nosing and slides down past it instead of dropping as it passes the edge
    const clear = s => {
      let h = floor(s);
      for (const f of ground) {
        if (f.rise == null) continue;
        const n0 = Math.floor((s - f.at) / f.run) + 1;
        for (let n = Math.max(1, n0 - 1); n <= Math.min(f.count, n0 + 2); n++) {
          const e = f.at + (n - 1) * f.run, before = floor(e - 0.01);
          if (s > e && before > floor(e + 0.01)) h = Math.max(h, before - 1.6 * (s - e));
        }
      }
      return h;
    };
    // every edge the floor rises at, with the height on top
    const risers = [];
    for (const f of ground) if (f.rise != null) for (let n = 1; n <= f.count; n++) {
      const e = f.at + (n - 1) * f.run, hi = floor(e + 0.01), lo = floor(e - 0.01);
      if (hi > lo) risers.push({ s: e, h: hi }); else risers.push({ s: e - 0.01, h: lo, down: true });
    }
    const drops = risers.filter(e => e.down);
    for (let i = risers.length - 1; i >= 0; i--) if (risers[i].down) risers.splice(i, 1);
    const grade = s => { for (const f of ground) if (f.grade != null && s > f.at && s < f.at + (f.length ?? Infinity)) return f.grade; return 0; };
    const treads = [];
    for (const f of ground) if (f.rise != null) for (let n = 1; n <= f.count; n++) { const a = f.at + (n - 1) * f.run; treads.push({ s0: a, s1: n < f.count ? a + f.run : a + 200, h: floor(a + 0.01) }); }

    // the plan, as segments
    const plan = (spec.plan || [{ gait: 'walk', steps: 8 }]).map(x => (x === 'stop' ? { stop: true } : typeof x === 'string' ? { gait: x, steps: 8 } : x));
    const firstMove = plan.find(x => !x.stop && x.stand == null) || { gait: 'walk' };
    const g0 = gaitOf(firstMove.gait, firstMove, B), FACING = g0.facing, PAIR = g0.pattern === 'pair';
    const gap = PAIR ? 0 : (spec.gap ?? 6) * kL;

    const ev = [], plants = [[], []], turns = [];
    const sF = [-gap / 2, gap / 2];              // each foot's foothold along the path, far then near
    let T = start, moving = false, next = PAIR ? (FACING > 0 ? 0 : 1) : spec.foot ?? 1, gNow = g0, sinceStart = 0;
    const lead = () => Math.max(sF[0], sF[1]);
    const settle = 0.6;
    for (const f of [0, 1]) plants[f].push({ foot: f, s: sF[f], t_on: -Infinity, swing: 0, g: g0, kind: 'stand' });
    ev.push({ kind: 'stand', t: -Infinity, foot: next, g: g0, amp: 0, pw: 0, sMid: 0, facing: FACING });

    // the stair geometry: where a foot stands before the first riser, and on each tread
    const footBack = HEEL + 3.4, footFront = TOE + 2.6;
    const approach = f => f.at - (f.rise > 0 ? footFront + 2 : TOE + 1);
    const treadAt = (f, n) => f.at + (n - 0.5) * f.run - (footFront - footBack) / 2;

    function emitShift() {
      const stance = 1 - next;
      ev.push({ kind: 'shift', t: T, foot: stance, g: gNow, amp: 0, pw: 0, sMid: (sF[0] + sF[1]) / 2, facing: FACING });
      moving = true;
      sinceStart = 0;
    }
    // a foot set down at s along the path; o: kind, slow (a longer step), amp (how much bounce and swing), g
    function emitAt(s, g, o = {}) {
      const f = next, other = 1 - f, prev = ev[ev.length - 1];
      let P = (o.slow || 1) / g.cadence;
      // a limp: the step onto the bad leg comes late and the step off it early, and the good leg's step is short
      if (g.limp > 0 && o.kind !== 'close') P *= f === g.limpLeg ? 1 + 0.28 * g.limp : 1 - 0.28 * g.limp;
      let swing = (1 - g.stance) * 2 * P;
      const t_on = prev.kind === 'shift' ? prev.t + 0.3 * P + swing : prev.t + P;
      const last = plants[f][plants[f].length - 1];
      if (isFinite(last.t_on)) swing = Math.min(swing, t_on - last.t_on - 0.3 * P);
      const pl = { foot: f, s, t_on, swing, g, kind: o.kind || 'step', durNom: g.stance * 2 / g.cadence, climb: 0 };
      plants[f].push(pl);
      ev.push({ kind: pl.kind, t: t_on, foot: f, g, amp: o.amp ?? 1, pw: o.pw ?? 1, plant: pl, len: s - sF[other], sOther: sF[other], sMid: (s + sF[other]) / 2, facing: FACING });
      sF[f] = s;
      next = other;
      sinceStart++;
    }
    const RAMP = [0.55, 0.85], AMP = [0.5, 0.85], SLOW = [1.12, 1.04];
    // steps of about the gait's length from the lead foot to land a foot exactly at sTarget, the first steps from a
    // stand shorter, the gait blended in over the first steps of a segment and the last step shorter before a stop
    function runTo(sTarget, gOf, o = {}) {
      const rem = sTarget - lead();
      if (rem < 1) return;
      const nominal = (j, n) => {
        const g = gOf(j), foot = j % 2 ? 1 - next : next;
        let r = (RAMP[sinceStart + j] ?? 1) * (o.brake && j === n - 1 ? 0.8 : 1);
        // a limp: the good leg's step, taken while the bad leg stands alone, is short
        if (g.limp > 0 && !PAIR) r *= foot === g.limpLeg ? 1 + 0.1 * g.limp : 1 - 0.22 * g.limp;
        return g.step * r;
      };
      let best = 1, err = Infinity;
      for (let n = 1; n < 400; n++) {
        let sum = 0;
        for (let j = 0; j < n; j++) sum += nominal(j, n);
        const e = Math.abs(rem / sum - 1);
        if (e < err) { err = e; best = n; }
        if (sum > rem * 1.6) break;
      }
      // every length first: emitting a step moves on the ramp and the foot that nominal reads
      const lens = [], gs = [], i0 = sinceStart;
      for (let j = 0; j < best; j++) { lens.push(nominal(j, best)); gs.push(gOf(j)); }
      const k = rem / lens.reduce((a, b) => a + b, 0);
      lens.forEach((l, j) => {
        const g = gs[j], len = l * k, i = i0 + j * (PAIR ? 1 : 1);
        if (PAIR) {
          // the lead foot steps out, then the other closes up to it
          emitAt(lead() + len, g, { amp: AMP[i] ?? 1, slow: SLOW[i] });
          emitAt(lead(), g, { amp: AMP[i] ?? 1 });
        } else emitAt(lead() + len, g, { amp: AMP[i] ?? 1, slow: SLOW[i] });
      });
    }
    // up or down a flight: one foot on each tread, then a foot on the floor beyond
    function stairs(f, gOf) {
      const up = f.rise > 0, R = Math.abs(f.rise);
      const gs = g => Object.assign({}, g, up
        ? { land: 'flat', heel: 0.04, flat: 0.04, leave: 'toe', push: -0.5, heelOff: 0.55, lead: 0.3 }
        : { land: 'toe', heel: -0.32, flat: 0.32, leave: 'toe', push: -0.45, heelOff: 0.6, lead: 0.3 },
      { lift: g.lift * 0.4 + R * (up ? 1.1 : 0.6) + 6, stance: Math.max(g.stance, 0.64), bounce: g.bounce * 0.5 });
      for (let n = 1; n <= f.count; n++) emitAt(treadAt(f, n), gs(gOf(0)), { kind: 'stair', slow: up ? 1.3 : 1.15, amp: 0.5 });
      sinceStart = 1;
    }
    function close() {
      if (!moving) return;
      if (PAIR) { if (next !== (FACING > 0 ? 0 : 1)) emitAt(lead(), gNow, { kind: 'close', amp: 0.4 }); else ev[ev.length - 1].kind = 'close'; }
      else emitAt(sF[1 - next] + gap, gNow, { kind: 'close', slow: 1.15, amp: 0.35 });
      const tc = ev[ev.length - 1].t;
      ev.push({ kind: 'stand', t: tc + settle, foot: ev[ev.length - 1].foot, g: gNow, amp: 0, pw: 0, sMid: (sF[0] + sF[1]) / 2, facing: FACING });
      T = tc + settle;
      moving = false;
    }

    plan.forEach((sg, idx) => {
      if (sg.stop) { close(); return; }
      if (sg.stand != null) { close(); T += sg.stand; ev[ev.length - 1].hold = sg.stand; return; }
      const g1 = gaitOf(sg.gait || gNow.name, sg, B);
      if (g1.facing !== FACING || (g1.pattern === 'pair') !== PAIR) throw new Error(`Walk: segment ${idx + 1} (${g1.name}) faces another way than the route; start a new route for it`);
      const was = moving ? gNow : null;
      if (!moving) { gNow = g1; emitShift(); }
      // the gait blended in over the first steps of the segment, more of them the more the pace changes
      let count = 0;
      const nb = was ? 1 + clamp(Math.round(Math.abs(g1.step * g1.cadence - was.step * was.cadence) / (90 * Math.sqrt(kL))), 2, 6) : 1;
      const gOf = j => (was ? mix(was, g1, Math.min(1, (count + j + 1) / nb)) : g1);
      const s0 = lead(), nx = plan[idx + 1], stopping = !nx || nx.stop || nx.stand != null;
      let sEnd;
      if (sg.to != null) sEnd = sg.to;
      else if (sg.dist != null) sEnd = s0 + sg.dist;
      else {
        const n = sg.steps ?? (sg.for != null ? Math.max(1, Math.round(sg.for * g1.cadence)) : 8);
        sEnd = s0;
        for (let j = 0; j < n; j++) sEnd += gOf(j).step * (RAMP[sinceStart + j] ?? 1) * (PAIR ? 0.5 : 1);
        if (PAIR) sEnd = s0 + Math.round((sEnd - s0) / g1.step) * g1.step;
      }
      if (sg.turn) turns.push({ s0, s1: sEnd, d: sg.turn * PI / 180 });
      const before = ev.length;
      const mark = () => { count = ev.length - before; };
      for (const f of ground) {
        if (f.rise == null || approach(f) < lead() - 1 || approach(f) > sEnd) continue;
        runTo(approach(f), j => gOf(j));
        mark();
        stairs(f, j => gOf(j));
        mark();
      }
      runTo(sEnd, j => gOf(j), { brake: stopping });
      gNow = g1;
    });
    close();

    // when each foot leaves each foothold
    for (const P of plants) P.forEach((pl, j) => { pl.t_off = P[j + 1] ? P[j + 1].t_on - P[j + 1].swing : Infinity; });

    // the hips along the path: at each contact they are lead x the step behind the foot landing, and at rest between
    const kx = [], ky = [];
    ev.forEach((e, i) => {
      if (!isFinite(e.t)) return;
      let s = e.sMid;
      if (e.plant && e.kind !== 'close') s = e.plant.s - e.g.lead * Math.max(0, e.len);
      else if (e.kind === 'close') s = lerp(ky.length ? ky[ky.length - 1] : s, e.sMid, 0.8);
      if (ky.length) s = Math.max(s, ky[ky.length - 1]);
      kx.push(e.t); ky.push(s);
    });
    if (!kx.length) { kx.push(start); ky.push(ev[0].sMid); }
    const pelvis = curve(kx, ky);
    // a foot stays down only until the hips have passed it by about a leg's reach; past that it would have to leave the
    // floor, so a stance that would outlast it (as a run slows to a walk) ends there and the next swing starts
    for (const P of plants) P.forEach((pl, j) => {
      const nx = P[j + 1];
      if (!nx || !isFinite(pl.t_on) || !isFinite(pl.t_off)) return;
      const far = pl.s + 0.72 * LEG;
      if (pelvis(pl.t_off)[0] <= far) return;
      let lo = pl.t_on, hi = pl.t_off;
      for (let k = 0; k < 40; k++) { const md = (lo + hi) / 2; if (pelvis(md)[0] > far) hi = md; else lo = md; }
      const t = Math.max(lo, pl.t_on + 0.35 * pl.durNom);
      if (t < pl.t_off) { pl.t_off = t; nx.swing = nx.t_on - t; }
    });
    // the path, and the body's heading at each event: the path's heading midway between the feet, plus the facing
    const sMax = Math.max(...ev.map(e => e.sMid || 0)) + 400, sMin = Math.min(...ev.map(e => e.sMid || 0)) - 400;
    const path = makePath(from, yaw0, turns, sMin, sMax);
    ev.forEach(e => { e.psi = path.th(e.sMid) + e.facing; });
    ev[0].psi = ev[1] ? ev[1].psi : path.th(0) + FACING;
    // each foothold placed on the floor: the ankle over it with the foot flat, the foot's side of the line of travel
    const place1 = (pl, psi) => {
      const g = pl.g, side = pl.foot ? 1 : -1, c = path.at(pl.s), o = rot(0, side * g.track, psi);
      const fx = Math.cos(psi), fz = Math.sin(psi), th = path.th(pl.s), along = Math.cos(psi - th);
      // the slope along the foot, and the angle that puts heel and toe on it (Body3D's heel doesn't turn with the foot)
      const a = Math.atan(grade(pl.s) * along);
      pl.phiFlat = a + Math.asin(HEEL * Math.sin(a) / TOE);
      const off = o[0] * Math.cos(th) + o[1] * Math.sin(th), sHeel = pl.s + off - HEEL * along;
      pl.h = floor(pl.s + off + ((footFront - footBack) / 2) * along);
      // a stair's tread is level, so the foot stands on the tread under its middle; on a slope its heel is down
      pl.A = [c[0] + o[0], -(grade(pl.s) ? floor(sHeel) : pl.h) - SOLE, c[1] + o[1]];
      pl.psi = psi;
      pl.dir = [fx, fz];
    };
    for (const P of plants) P.forEach(pl => { const e = ev.find(q => q.plant === pl); place1(pl, e ? e.psi : ev[0].psi); });
    // whether each swing climbs or drops
    for (const P of plants) P.forEach((pl, j) => { if (j) pl.climb = Math.sign(Math.round(pl.h - P[j - 1].h)); });

    // ---------- the timeline ----------
    const entryAt = t => {
      let lo = 0, hi = ev.length - 1;
      if (t >= ev[hi].t) return hi;
      while (hi - lo > 1) { const md = (lo + hi) >> 1; if (ev[md].t <= t) lo = md; else hi = md; }
      return lo;
    };
    const uOf = (i, t) => (ev[i + 1] && isFinite(ev[i].t) ? clamp((t - ev[i].t) / (ev[i + 1].t - ev[i].t), 0, 1) : 0);

    // when a foot is flat on the floor: from flat (or landing flat) until its heel comes up
    const phasesOf = pl => {
      const dur = isFinite(pl.t_on) && isFinite(pl.t_off) ? pl.t_off - pl.t_on : pl.durNom, g = pl.g;
      let tFlat = pl.t_on + g.flat * Math.min(dur, pl.durNom);
      if (g.flat >= 1) tFlat = isFinite(pl.t_off) ? Infinity : pl.t_on + 0.5 * pl.durNom;
      if (!isFinite(pl.t_on)) tFlat = -Infinity;
      return { dur, tFlat, tHo: pl.t_off - (1 - g.heelOff) * Math.min(dur, pl.durNom) };
    };
    // The body turns only while no foot is flat, so a planted foot pivots on its heel or its ball, whichever is down,
    // and never slides. Its heading follows the path's (midway between the feet at each step) and catches up in each
    // such window, eased in and out.
    const flats = [];
    for (const P of plants) for (const pl of P) {
      const ph = phasesOf(pl), a = pl.g.land === 'flat' ? pl.t_on : ph.tFlat;
      if (ph.tHo > a) flats.push([a, ph.tHo]);
    }
    flats.sort((x, y) => x[0] - y[0]);
    const turnWins = [];
    let flatTo = -Infinity;
    for (const f of flats) { if (isFinite(flatTo) && f[0] - flatTo > 0.03) turnWins.push([flatTo, f[0]]); flatTo = Math.max(flatTo, f[1]); }
    const fin = ev.filter(e => isFinite(e.t));
    const headed = t => {
      if (!fin.length || t <= fin[0].t) return (fin[0] || ev[0]).psi;
      for (let k = 1; k < fin.length; k++) if (t <= fin[k].t) return lerp(fin[k - 1].psi, fin[k].psi, (t - fin[k - 1].t) / (fin[k].t - fin[k - 1].t));
      return fin[fin.length - 1].psi;
    };
    let carried = headed(-Infinity);
    for (const w of turnWins) { w.push(carried, headed(w[1])); carried = w[3]; }
    function yaw(t) {
      let lo = -1, hi = turnWins.length;
      while (hi - lo > 1) { const md = (lo + hi) >> 1; if (turnWins[md][0] <= t) lo = md; else hi = md; }
      if (lo < 0) return headed(-Infinity);
      const w = turnWins[lo];
      return t >= w[1] ? w[3] : lerp(w[2], w[3], smooth((t - w[0]) / (w[1] - w[0])));
    }

    // the floor under the feet, risen to after a foot lands higher and dropped to as a foot lands lower
    const bx = [], by = [];
    ev.forEach(e => {
      if (!e.plant) return;
      const pl = e.plant, prevH = by.length ? by[by.length - 1] : plants[pl.foot][0].h, P = 1 / pl.g.cadence;
      const t = pl.t_on + (pl.h > prevH ? 0.55 * P : 0);
      if (bx.length && t <= bx[bx.length - 1]) return;
      bx.push(t); by.push(pl.h);
    });
    if (!bx.length) { bx.push(start); by.push(plants[0][0].h); }
    const baseOf = curve([bx[0] - 1, ...bx], [plants[0][0].h, ...by]);

    // ---------- the feet ----------
    const fromPivot = (P, x, psi) => { const o = rot(x, 0, psi); return [P[0] - o[0], P[2] - o[1]]; };
    const pivotAt = (A, x, psi) => { const o = rot(x, 0, psi); return [A[0] + o[0], A[2] + o[1]]; };
    // a foot standing on its foothold at t: where its ankle is, its angle and what touches the floor. It rolls about
    // the heel as it lands, stands flat, then rolls up onto the ball of the foot; each pivot stays where it touched.
    function stanceAt(pl, t) {
      const g = pl.g, phf = pl.phiFlat, { dur, tFlat, tHo } = phasesOf(pl);
      if (t >= tHo) {
        // rolling off: about the ball for a toe-off, about the heel for a foot that leaves heel last
        const S0 = standing(pl, tHo, tFlat, dur), ps = yaw(tHo), e = Math.pow(seg(t, tHo, pl.t_off), 1.7), phi = lerp(S0.phi, phf + g.push, e), psi = yaw(t);
        if (g.leave === 'heel') {
          const Hp = pivotAt(S0.A, -HEEL, ps), a = fromPivot([Hp[0], 0, Hp[1]], -HEEL, psi);
          return { A: [a[0], S0.A[1], a[1]], phi, state: 'heel' };
        }
        const Tp = pivotAt(S0.A, TOE * Math.cos(S0.phi), ps), ty = S0.A[1] + SOLE - TOE * Math.sin(S0.phi);
        const a = fromPivot([Tp[0], 0, Tp[1]], TOE * Math.cos(phi), psi);
        return { A: [a[0], ty - SOLE + TOE * Math.sin(phi), a[1]], phi, state: 'toe' };
      }
      return standing(pl, t, tFlat, dur);
    }
    function standing(pl, t, tFlat, dur) {
      const g = pl.g, phf = pl.phiFlat, ps = pl.psi;
      if (t >= tFlat) {
        if (!isFinite(tFlat)) return { A: pl.A.slice(), phi: phf, state: 'flat' };
        const S = landing(pl, tFlat, tFlat, dur);
        return { A: S.A, phi: phf, state: 'flat' };
      }
      return landing(pl, t, tFlat, dur);
      function landing(pl, t, tF, dur) {
        const psi = yaw(t);
        if (g.land === 'heel') {
          const e = smooth(seg(t, pl.t_on, tF)), Hp = pivotAt(pl.A, -HEEL, ps), a = fromPivot([Hp[0], 0, Hp[1]], -HEEL, psi);
          return { A: [a[0], pl.A[1], a[1]], phi: phf + g.heel * (1 - e), state: 'heel' };
        }
        if (g.land === 'toe') {
          // on the ball: it lowers to flat, or (on tiptoe) settles to its tip angle and stays up
          const toTip = g.flat >= 1 && isFinite(pl.t_off);
          const e = toTip ? smooth(seg(t, pl.t_on, pl.t_on + 0.35 * dur)) : smooth(seg(t, pl.t_on, tF));
          const phi = toTip ? phf + lerp(g.heel, g.tip, e) : phf + g.heel * (1 - e);
          const Tp = pivotAt(pl.A, TOE * Math.cos(phf), ps), ty = pl.A[1] + SOLE - TOE * Math.sin(phf);
          const a = fromPivot([Tp[0], 0, Tp[1]], TOE * Math.cos(phi), psi);
          return { A: [a[0], ty - SOLE + TOE * Math.sin(phi), a[1]], phi, state: 'toe' };
        }
        return { A: pl.A.slice(), phi: phf, state: 'flat' };
      }
    }
    // a foot in the air from one foothold to the next. It travels with the hips: from where it left the floor behind
    // them to where it lands ahead, leaving at the speed it rolled off its toes and landing still, so after a toe-off
    // it trails the hips a moment before it swings through. It rises over anything in its way, like a stair's nosing.
    const hipsAt = t => { const [s, v] = pelvis(t), c = path.at(s), a = path.th(s); return { c, v: [Math.cos(a) * v, Math.sin(a) * v] }; };
    function swingAt(pv, nx, t) {
      const t0 = pv.t_off, t1 = nx.t_on, D = t1 - t0, u = seg(t, t0, t1), g = nx.g;
      const S0 = stanceAt(pv, t0), S1 = stanceAt(nx, t1), Sb = stanceAt(pv, t0 - 1e-3);
      const V0 = [(S0.A[0] - Sb.A[0]) / 1e-3, (S0.A[1] - Sb.A[1]) / 1e-3, (S0.A[2] - Sb.A[2]) / 1e-3];
      const H0 = hipsAt(t0), H1 = hipsAt(t1), Ht = hipsAt(t);
      const h00 = 2 * u ** 3 - 3 * u * u + 1, h10 = u ** 3 - 2 * u * u + u, h01 = 3 * u * u - 2 * u ** 3, h11 = u ** 3 - u * u;
      const rel = k => h00 * (S0.A[k] - H0.c[k / 2]) + h10 * D * (V0[k] - H0.v[k / 2]) + h01 * (S1.A[k] - H1.c[k / 2]) - h11 * D * H1.v[k / 2];
      // a foot climbing a riser goes up before it goes forward, so its toes don't drive into the riser's face
      const climbs = risers.some(e => e.s > pv.s + TOE * 0.5 && e.s <= nx.s);
      const qy = climbs ? smooth(seg(u, 0, 0.5)) : nx.climb > 0 ? smooth(seg(u, 0.05, 0.6)) : nx.climb < 0 ? smooth(seg(u, 0.35, 0.95)) : quint(u);
      const bad = g.limp > 0 && nx.foot === g.limpLeg;
      const lift = g.lift * (bad ? 0.3 : 1) * (nx.kind === 'close' ? 0.6 : 1);
      const qx = quint(seg(u, 0.2, 0.95));
      const A = climbs
        ? [lerp(S0.A[0], S1.A[0], qx), lerp(S0.A[1], S1.A[1], qy) + D * V0[1] * h10 - lift * hump(u, g.liftAt), lerp(S0.A[2], S1.A[2], qx)]
        : [Ht.c[0] + rel(0), lerp(S0.A[1], S1.A[1], qy) + D * V0[1] * h10 - lift * hump(u, g.liftAt), Ht.c[1] + rel(2)];
      // a march throws the foot out ahead, under a high knee; a stiff leg swings out round the side
      const psi = yaw(t), fw = rot(g.reach * hump(u, 0.55), 0, psi);
      A[0] += fw[0]; A[2] += fw[1];
      if (bad) { const o = rot(0, (nx.foot ? 1 : -1) * 13 * kL * g.limp * Math.sin(PI * u), psi); A[0] += o[0]; A[2] += o[1]; }
      // where it is along the path, for the floor under it, and the ankle kept a sole's depth above that floor
      const dx = S1.A[0] - S0.A[0], dz = S1.A[2] - S0.A[2], k = dx * dx + dz * dz > 1e-6 ? clamp(((A[0] - S0.A[0]) * dx + (A[2] - S0.A[2]) * dz) / (dx * dx + dz * dz), 0, 1) : u;
      const sOn = (pl, S) => { const a = path.th(pl.s); return pl.s + (S.A[0] - pl.A[0]) * Math.cos(a) + (S.A[2] - pl.A[2]) * Math.sin(a); };
      const sAt = lerp(sOn(pv, S0), sOn(nx, S1), k), along = Math.cos(psi - path.th(sAt));
      let need = Math.max(clear(sAt), clear(sAt - HEEL * along)) + SOLE + 0.4 * Math.sin(PI * u);
      // each riser it climbs between the two footholds: the sole carried over its top while the riser is under the
      // foot or just ahead of the toes, eased in after the toe-off
      for (const e of risers) {
        if (e.s <= pv.s + TOE * 0.5 || e.s > nx.s) continue;
        const d = (e.s - sAt) * Math.sign(along || 1);
        const w = smooth(seg(d, -HEEL - 7, -HEEL - 1)) * (1 - smooth(seg(d, TOE + 3, TOE + 15)));
        if (w > 0) need = Math.max(need, lerp(need, e.h + SOLE + 0.8 * Math.sin(PI * u), w * smooth(u / 0.18)));
      }
      A[1] = softmin([A[1], -need], 0.4 * Math.sin(PI * u) + 1e-6);
      return { A, phi: null, state: 'swing', u, S0, S1, t0, t1, sAt, along };
    }
    function footAt(i, t) {
      const P = plants[i];
      let lo = 0, hi = P.length - 1;
      if (t >= P[hi].t_on) lo = hi;
      else while (hi - lo > 1) { const md = (lo + hi) >> 1; if (P[md].t_on <= t) lo = md; else hi = md; }
      const cur = P[lo], nx = P[lo + 1];
      const S = nx && t >= cur.t_off ? swingAt(cur, nx, t) : stanceAt(cur, t);
      S.plant = nx && t >= cur.t_off ? nx : cur;
      return S;
    }

    // ---------- the body ----------
    // the hips, the legs solved to the feet, everything but the swinging feet's angles
    // where the hips and feet are at t, and how high the hips may be: the floor under the feet, the legs' length less
    // the knee bend and the rise and fall of the step, but never higher than a leg reaches, so near a contact the hips
    // come down to the feet
    function hipsHere(t) {
      const i = entryAt(t), e = ev[i], n = ev[i + 1] || e, u = uOf(i, t), w = smooth(u);
      const psi = yaw(t), [sp, vp] = pelvis(t), C = path.at(sp);
      const g = mix(e.g, n.g, w), amp = lerp(e.amp, n.amp, w), pw = lerp(e.pw, n.pw, w);
      // the hips sway over the foot taking the weight
      const toward = e.foot ? 1 : -1, bad = g.limp > 0 && e.foot === g.limpLeg;
      const sway = g.sway * amp * toward * Math.sin(PI * u) * (bad ? 1.4 : 1);
      const so = rot(0, sway, psi), O = [C[0] + so[0], C[1] + so[1]];
      const F = [footAt(0, t), footAt(1, t)];
      const sink = lerp(STAND.sink, g.sink, pw);
      const sh = (gg, uu) => bobShape(uu, gg.dn, gg.up);
      let bob = lerp(sh(e.g, u), sh(n.g, u), w) * g.bounce * amp;
      if (bad) bob += 1.6 * g.limp * kL;
      if (e.kind === 'close' || (n.kind === 'stand' && e.plant)) bob -= 1.2 * kL * Math.sin(PI * seg(t, e.t, e.t + 0.6 * (n.t - e.t)));
      const hDes = baseOf(t)[0] + H - sink + bob;
      const cp = Math.cos(psi), sp2 = Math.sin(psi);
      const joint = j => { const hx = j ? HIPX : -HIPX, hz = j ? B.hipW : -B.hipW; return [O[0] + hx * cp - hz * sp2, O[1] + hx * sp2 + hz * cp]; };
      const lim = F.map((f, j) => {
        const J = joint(j), d2 = (f.A[0] - J[0]) ** 2 + (f.A[2] - J[1]) ** 2;
        let l = -f.A[1] + Math.sqrt(Math.max(0, (LEG * 0.9995) ** 2 - d2));
        // a foot in the air holds the hips down only as it leaves the floor and as it comes down to land
        if (f.state === 'swing') l += 60 * kL * Math.min(seg(f.u, 0, 0.55) ** 3, smooth((1 - f.u) / 0.3));
        return l;
      });
      return { i, e, n, u, w, g, amp, pw, psi, sp, vp, O, F, hDes, joint, h: softmin([hDes, ...lim], 0.5 * kL) };
    }
    // the body at t: the hips' height averaged over a sixth of a second, so they ease down into a contact and up out
    // of it, but never higher than the legs reach at t; then the legs solved to the feet
    function bodyAt(t) {
      const b = hipsHere(t), WIN = [[-0.06, 1], [-0.03, 2], [0.03, 2], [0.06, 1]];
      let acc = 3 * b.h;
      for (const [dt, wt] of WIN) acc += wt * hipsHere(t + dt).h;
      const h = Math.min(b.h, acc / 9), Yh = -h, { F, O, psi, joint } = b;
      // a swinging foot out of the leg's reach comes up toward the hips: the knee folds instead of the hips dropping
      F.forEach((f, j) => {
        if (f.state !== 'swing') return;
        const J = joint(j), d2 = (f.A[0] - J[0]) ** 2 + (f.A[2] - J[1]) ** 2, v = Math.sqrt(Math.max(0, (LEG * 0.998) ** 2 - d2));
        if (f.A[1] - Yh > v) f.A[1] = Yh + v;
      });
      const L = F.map((f, j) => {
        const r = rot(f.A[0] - O[0], f.A[2] - O[1], -psi);
        return leg([j ? HIPX : -HIPX, Yh, j ? B.hipW : -B.hipW], [r[0], f.A[1], r[1]], B.thigh, B.shin);
      });
      return Object.assign(b, { L, Yh, h, bad: b.g.limp > 0 && b.e.foot === b.g.limpLeg });
    }

    function at(t) {
      const b = bodyAt(t), { e, n, u, g, amp, pw, psi, F, L } = b;
      // the feet: a standing foot keeps its angle on the floor, a swinging foot follows its shin and turns from how it
      // left the floor to how it will land
      const phis = F.map((f, j) => {
        if (f.phi != null) return f.phi;
        const shin = L[j].thigh - L[j].knee;
        const at0 = bodyAt(f.t0).L[j], at1 = bodyAt(f.t1).L[j];
        const r0 = f.S0.phi - (at0.thigh - at0.knee), r1 = f.S1.phi - (at1.thigh - at1.knee);
        const phi = shin + lerp(lerp(r0, r1, smooth(f.u)), 0.15, 0.75 * Math.sin(PI * f.u) ** 2);
        // the sole kept clear of the floor and any stair edge under it: the foot keeps its own angle if it clears,
        // else the toes tip up just as far as they must
        const ah = -f.A[1], want = 0.6 * Math.sin(PI * f.u);
        const margin = ph => {
          let m = Infinity;
          const tx = TOE * Math.cos(ph), ty = TOE * Math.sin(ph);
          for (const a of [0.33, 0.66, 1]) m = Math.min(m, ah - SOLE + ty * a - clear(f.sAt + lerp(-HEEL, tx, a) * f.along) - want);
          // and right at any stair edge the sole passes over
          for (const e of drops) {
            const a = ((e.s - f.sAt) / (f.along || 1) + HEEL) / (tx + HEEL);
            if (a > 0 && a < 1) m = Math.min(m, ah - SOLE + ty * a - e.h - want);
          }
          return m;
        };
        let m0 = margin(phi);
        if (m0 >= 0) return phi;
        let best = phi, bm = m0;
        for (let ph = phi + 0.02; ph < phi + 1.4; ph += 0.02) {
          const m = margin(ph);
          if (m >= 0) return ph - 0.02 * m / (m - m0);
          if (m > bm) { bm = m; best = ph; }
          m0 = m;
        }
        return best;
      });
      const legs = L.map(l => [l.thigh, l.knee]);
      const feet = L.map((l, j) => (l.thigh - l.knee) * 0.45 - phis[j]);
      const legOut = L.map((l, j) => (j ? 1 : -1) * l.out);
      // People stands the lower ankle 5 above the floor and Body3D drops the figure after turning the legs out, so bob
      // lifts the figure until the hips are where they were solved
      const bob = b.Yh + SOLE + Math.max(L[0].dy, L[1].dy);
      // the arms swing against the legs, a little behind them
      const c = Math.cos(PI * (u - g.lag)), fwd = [0, 0];
      fwd[e.foot] = c; fwd[1 - e.foot] = -c;
      const A = g.arm * amp, mean = lerp(STAND.armMean, g.armMean, pw), elbow = lerp(STAND.elbow, g.elbow, pw);
      const arms = [0, 1].map(j => {
        const sw = -fwd[j] * A + (j ? 0.04 : -0.04) * (1 - amp);
        return [mean + sw, elbow + g.elbowFwd * amp * Math.max(0, -fwd[j])];
      });
      // lean: the gait's, more as he speeds up and less as he slows, into a climb, and a nod down at the steps
      const dv = (pelvis(t + 0.03)[1] - pelvis(t - 0.03)[1]) / 0.06;
      const climb = e.plant && n.plant ? n.plant.h - e.plant.h : 0;
      let lean = lerp(STAND.lean, g.lean, pw) + clamp(dv * 0.00045 / kL, -0.09, 0.12) + clamp(climb * 0.006 / kL, -0.02, 0.12);
      let tilt = lerp(STAND.tilt, g.tilt, pw) + clamp(Math.abs(climb) * (climb < 0 ? 0.016 : 0.008) / kL, 0, 0.3);
      // a limp: the body tips over the bad leg while it stands, and the head drops as the good foot lands
      let side = 0;
      if (g.limp > 0) {
        const s = (e.foot === g.limpLeg ? 1 : -0.4) * (g.limpLeg ? 1 : -1);
        side = 0.07 * g.limp * amp * s * Math.sin(PI * u);
        if (e.foot !== g.limpLeg) tilt += 0.07 * g.limp * amp * Math.sin(PI * clamp(u * 2, 0, 1));
      }
      // which of the four keys the step is nearest
      let key = 'stand';
      if (amp > 0.05 && e.kind !== 'stand') {
        const K = keyAt(e.g);
        let best = 0;
        K.forEach((k, j) => { const d = Math.min(Math.abs(u - k), Math.abs(u - 1 - k)); if (d < Math.min(Math.abs(u - K[best]), Math.abs(u - 1 - K[best]))) best = j; });
        key = NAMES[best];
      }
      return {
        lean, tilt, face: g.face, bob, legs, arms, feet, legOut, armOut: [g.armOut * pw, g.armOut * pw], hands: [g.hands, g.hands],
        yaw: psi, travel: [b.O[0], b.O[1]], side,
        speed: b.vp, key, gait: g.name, step: b.i, support: F.map(f => f.state), ankles: F.map(f => f.A.slice()),
        hip: [b.O[0], b.Yh, b.O[1]], floor: baseOf(t)[0], miss: Math.max(L[0].miss, L[1].miss), dip: Math.max(0, b.hDes - b.h),
      };
    }

    // the four keys of a step, as fractions of it: a walk's fall on its quarters, a run's at the contact, the middle of
    // the stance (lowest), the push off the toe and the top of the flight
    const keyAt = g => (g.stance < 0.5 ? [0, g.stance, 2 * g.stance, g.stance + 0.5] : [0, 0.25, 0.5, 0.75]);
    const NAMES = ['contact', 'down', 'passing', 'up'];
    // the four keys of the step in progress at t (or of step i): contact, down, passing and up, with their times
    function keys(t, i) {
      i = i ?? entryAt(t);
      let e = ev[i];
      while (e && !e.plant && i < ev.length - 1) e = ev[++i];
      const n = ev[i + 1];
      if (!e || !n) return [];
      const P = n.t - e.t;
      return keyAt(e.g).map((k, j) => ({ key: NAMES[j], t: e.t + k * P }));
    }
    const steps = [];
    for (const P of plants) for (const pl of P) if (isFinite(pl.t_on)) steps.push({ foot: pl.foot, t: pl.t_on, off: pl.t_off, at: pl.A.slice(), s: pl.s, kind: pl.kind });
    steps.sort((a, b) => a.t - b.t);
    const sOf = (x, z, hint = 0) => {
      // the point along the path nearest a floor point, searched near hint
      let best = hint, bd = Infinity;
      for (let s = hint - 120; s <= hint + 120; s += 2) { const c = path.at(s), d = (c[0] - x) ** 2 + (c[1] - z) ** 2; if (d < bd) { bd = d; best = s; } }
      for (let s = best - 2; s <= best + 2; s += 0.1) { const c = path.at(s), d = (c[0] - x) ** 2 + (c[1] - z) ** 2; if (d < bd) { bd = d; best = s; } }
      return best;
    };
    const firstT = ev.length > 1 ? ev[1].t : start;
    return {
      at, keys, steps, plants, events: ev, bones: B, path: s => { const c = path.at(s); return { x: c[0], z: c[1], heading: path.th(s) }; }, floor, treads, sOf,
      t0: firstT, t1: ev[ev.length - 1].t + (ev[ev.length - 1].hold || 0), contact: (i, t) => footAt(i, t), yaw,
    };
  }

  // ---------- one gait forever ----------
  const steadyMemo = new Map();
  function steady(gait, o) {
    const key = JSON.stringify([gait, o.body, o.over || null]);
    if (steadyMemo.has(key)) return steadyMemo.get(key);
    const R = route({ body: o.body, start: 0, plan: [Object.assign({ gait, steps: 24 }, o.over || {})] });
    const ss = R.steps, mid = ss[12].t, per = ss[14].t - mid;
    const out = { R, mid, per, x0: R.at(mid).travel, x1: R.at(mid + per).travel };
    if (steadyMemo.size > 64) steadyMemo.clear();
    steadyMemo.set(key, out);
    return out;
  }
  // the pose of a gait kept up forever at time t (seconds): it repeats every two steps and travels on by the distance
  // its legs carry it; o: body, over (gait fields to override)
  function cycle(gait, t, o = {}) {
    const S = steady(gait || 'walk', o), n = Math.floor(t / S.per), p = S.R.at(S.mid + (t - n * S.per));
    p.travel = [p.travel[0] - S.x0[0] + n * (S.x1[0] - S.x0[0]), p.travel[1] - S.x0[1] + n * (S.x1[1] - S.x0[1])];
    p.period = S.per;
    return p;
  }

  // where to draw a posed walker: the floor point after the travel, the yaw for Body3D and a roll for a side lean.
  // base turns the whole route: 0 leaves it as planned, PI walks it leftward
  function place(p, x, y, s, base = 0, elev = 0.1) {
    const [dx, dz] = p.travel || [0, 0], cb = Math.cos(base), sb = Math.sin(base), yaw = base + (p.yaw || 0);
    return { x: x + (dx * cb - dz * sb) * s, y: y + (dx * sb + dz * cb) * Math.sin(elev) * s, yaw, roll: -(p.side || 0) * Math.sin(yaw) };
  }

  // ---------- checking ----------
  // the feet as People and Body3D draw them from a pose: People's two-bone legs, its lower ankle stood 5 above the
  // floor, then Body3D's legs turned out and the figure dropped; gives each foot's ankle, heel and toe on the floor
  function feetOf(p, B) {
    const LO = p.legOut || [0, 0], w = B.hipW;
    const rel = p.legs.map(([a, b], i) => {
      const hx = i ? HIPX : -HIPX;
      return [hx + Math.sin(a) * B.thigh + Math.sin(a - b) * B.shin, Math.cos(a) * B.thigh + Math.cos(a - b) * B.shin];
    });
    const lift = Math.max(rel[0][1], rel[1][1]) + SOLE, hipY = -lift + (p.dy || 0) + (p.bob || 0);
    const r3 = rel.map(([x, y], i) => { const sg = i ? 1 : -1, a = sg * LO[i]; return [x, y * Math.cos(a), sg * w + y * Math.sin(a)]; });
    const drop = Math.max(rel[0][1], rel[1][1]) - Math.max(r3[0][1], r3[1][1]);
    const toW = (x, y, z) => { const r = rot(x, z, p.yaw || 0); return [p.travel[0] + r[0], y, p.travel[1] + r[1]]; };
    return [0, 1].map(i => {
      const A = [r3[i][0], hipY + r3[i][1] + drop, r3[i][2]];
      const phi = (p.legs[i][0] - p.legs[i][1]) * 0.45 - (p.feet ? p.feet[i] : 0);
      const heel = [A[0] - HEEL, A[1] + SOLE, A[2]], toe = [A[0] + TOE * Math.cos(phi), A[1] + SOLE - TOE * Math.sin(phi), A[2]];
      return { ankle: toW(...A), heel: toW(...heel), toe: toW(...toe), mid: toW((heel[0] + toe[0]) / 2, (heel[1] + toe[1]) / 2, A[2]) };
    });
  }
  // samples a route (or a gait, walked from a stand for 10 steps and stopped) and measures, in units: slide (how far
  // a heel or toe moves while it is down), sink and hover (how far below or above the floor it is while down), scuff
  // (how deep any part of a foot goes into the floor or a stair while it isn't down), miss (a foot out of reach) and
  // swivel (degrees a planted foot turns on its pivot in a turn), with dip (how far the legs pulled the hips down from
  // the step's rise and fall) for tuning
  function check(R, o = {}) {
    if (typeof R === 'string') R = route({ body: o.body, plan: [{ gait: R, steps: o.steps ?? 10 }, { stop: true }] });
    const dt = o.dt ?? 1 / 240, B = R.bones, out = { slide: 0, sink: 0, hover: 0, scuff: 0, miss: 0, swivel: 0, dip: 0 }, when = {};
    const first = new Map(), turnFrom = new Map();
    const worst = (k, v, t) => { if (v > out[k]) { out[k] = v; when[k] = +t.toFixed(3); } };
    for (let t = R.t0 - 0.1; t <= R.t1 + 0.2; t += dt) {
      const p = R.at(t), W = feetOf(p, B);
      worst('miss', p.miss, t);
      worst('dip', p.dip, t);
      for (let i = 0; i < 2; i++) {
        const c = R.contact(i, t), st = c.state, pl = c.plant;
        const down = { heel: st === 'heel' || st === 'flat', toe: st === 'toe' || st === 'flat', mid: false };
        for (const k of ['heel', 'mid', 'toe']) {
          const q = W[i][k], fl = -R.floor(R.sOf(q[0], q[2], pl.s));
          if (down[k]) {
            const id = pl.foot + ':' + pl.t_on + ':' + k;
            if (!first.has(id)) first.set(id, q);
            const q0 = first.get(id);
            worst('slide', Math.hypot(q[0] - q0[0], q[2] - q0[2]), t);
            worst('sink', q[1] - fl, t);
            worst('hover', fl - q[1], t);
          } else worst('scuff', q[1] - fl, t);
        }
        if (st !== 'swing') {
          const id = pl.foot + ':' + pl.t_on;
          if (!turnFrom.has(id)) turnFrom.set(id, p.yaw);
          worst('swivel', Math.abs(p.yaw - turnFrom.get(id)) * 180 / PI, t);
        }
      }
    }
    for (const k of Object.keys(out)) out[k] = +Math.max(0, out[k]).toFixed(2);
    if (o.when) out.when = when;
    return out;
  }

  const list = () => Object.keys(GAITS).map(id => { const g = Object.assign({}, BASE, GAITS[id]); return { id, step: g.step, cadence: g.cadence, speed: +(g.step * g.cadence * (g.pattern === 'pair' ? 0.5 : 1)).toFixed(0), run: g.stance < 0.5 }; });

  return { route, cycle, place, check, feetOf, GAITS, BASE, BODIES, list };
});
