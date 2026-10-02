// Stand: standing figures that are alive. A figure frozen in one standing pose reads as a mannequin, so this
// gives standing as an animator sees it: the chest rising with each breath, the weight drifting from one leg to
// the other into contrapposto (that hip out, the free knee bent and its heel up, the shoulders over the standing
// foot), the head moving a little, a blink, and now and then a fidget, all as a pure function of time and a seed so
// no two figures idle in unison. Moods are presets of the same machinery. On top of that it turns on the spot,
// pivoting on one foot and stepping the other round, looks at a point, and leans on a wall, a post, a rail or a
// counter with the contact point given. Any of these blends into any other without a pop: the body's numbers are
// blended and a foot that has to move is lifted and stepped, never slid. Geometry and poses only, in People's and
// Body3D's terms, and the film draws the figure.
//
// Units are the figure's own, about 175 tall, y down with the floor at y = 0. Places on the floor are [x, z] in the
// film's base frame (x the way the figure faces before any yaw, z to its right, toward us for a figure facing
// right), and points in space are [x, y, z]. Yaw is + to the figure's right. Nothing accumulates between frames,
// so any moment can be rendered on its own, and with o.loop the idle repeats exactly every loop seconds.
//
//   const P = Stand.plan({ body: 'man', mood: 'relaxed', seed: 3, at: [0, 0] }, [
//     { t: 4, look: [120, -150, 160] },                       // head and shoulders, then the body if it's far round
//     { t: 7, look: null },
//     { t: 8, turn: Math.PI / 2, over: 1.3 },                  // a quarter turn to the right
//     { t: 11, mood: 'impatient', over: 1.5 },
//     { t: 15, lean: { on: 'wall', at: [-40, -128, 0] }, over: 1.6 },
//   ]);
//   const p = P.at(t);                                          // the pose at time t
//   Stand.draw(B3, g, look, p, x, y, scale, base);              // or B3.draw with Stand.place(p, x, y, scale, base)
//
// A pose has Body3D's fields (lean, tilt, face, bob, legs, arms as { rel, z, pole }, legOut, feet) and where and
// how to draw it: travel (the pelvis on the floor), yaw (the facing to draw) and side (a roll of the whole figure
// about the floor point pivot, for leaning on a post beside). It also carries what Body3D can't draw, for films
// that can: turn (the head's yaw from the body), hips (the feet's facing), breath (0..1), weight (-1 on the far
// foot .. 1 on the near), footTurn (toes turned out), hands (hands.js shapes) and noHands (hands in pockets, for
// Body3D's o.noHands). stance gives the feet's toe points on the floor and planted says which are down.
//
// Feet are held by their toe points. A foot whose heel is up pivots on its toes, so a body turning over a planted
// foot swivels it on the ball as people do; the heel lifts whenever the body has turned from where that foot was
// set down. Stand.check runs a pose, a list of poses or a function of time through the same joints Body3D builds
// and reports how far planted feet slide, sink or hover, and how far a lean misses its contact.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Stand = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, u) => a + (b - a) * u;
  const lerp2 = (p, q, u) => [lerp(p[0], q[0], u), lerp(p[1], q[1], u)];
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  const smoother = u => { u = clamp(u, 0, 1); return u * u * u * (u * (u * 6 - 15) + 10); };
  const ease = (t, a, b) => smooth(seg(t, a, b));
  const bump = (t, a, b) => (t <= a || t >= b ? 0 : Math.sin(Math.PI * (t - a) / (b - a)));
  // up over a..b, held, and down over c..d
  const plateau = (t, a, b, c, d) => ease(t, a, b) * (1 - ease(t, c, d));
  const mod = (a, n) => ((a % n) + n) % n;
  const wrap = a => a - TAU * Math.round(a / TAU);
  const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const rot = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];
  const clone = v => JSON.parse(JSON.stringify(v));

  // ---------- bodies ----------
  // People's bone lengths, and Body3D's half widths at the hips and shoulders and the chest's and pelvis's depth
  const BODIES = {
    man: { torso: 54, thigh: 43, shin: 42, up: 29, fore: 27, hip: 8.5, sh: 17, chest: 11, pelvis: 10, head: 1 },
    old: { torso: 52, thigh: 42, shin: 40, up: 28, fore: 26, hip: 8.5, sh: 17, chest: 11, pelvis: 10, head: 1 },
    woman: { torso: 50, thigh: 40, shin: 38, up: 26, fore: 24, hip: 9, sh: 14.5, chest: 10, pelvis: 10.5, head: 0.95 },
    big: { torso: 58, thigh: 44, shin: 42, up: 30, fore: 28, hip: 10, sh: 20, chest: 13, pelvis: 12, head: 1.08 },
    child: { torso: 34, thigh: 26, shin: 25, up: 18, fore: 16, hip: 5.5, sh: 10.5, chest: 7.5, pelvis: 7, head: 0.82 },
  };
  function dims(b) {
    const B = b && typeof b === 'object' ? Object.assign({}, BODIES.man, b) : BODIES[b] || BODIES.man;
    return Object.assign({ name: typeof b === 'string' ? b : 'man', leg: B.thigh + B.shin, arm: B.up + B.fore, k: (B.thigh + B.shin) / 85 }, B);
  }
  // Body3D's foot, the same size on every body: the toe 18 ahead of the ankle, the ankle 5 above a flat sole
  const TOE = 18, ANK = 5;

  // ---------- moods ----------
  // lean and tilt (radians); sink (knees soft, units); width (feet apart beyond the hips) and stagger (one foot
  // ahead), in a man's units; shift (seconds between weight shifts); depth (0 weight even .. 1 full contrapposto);
  // heel (the free heel's lift); breath (breaths a minute) and deep (its size); head (how much the head moves);
  // fidget (fidgets a minute) and kinds; arms (far, near) and sets (the places the hands settle into, one picked
  // with each weight shift); face; tap (a tapping foot), shiver, tremor
  const MOODS = {
    relaxed: { lean: 0.03, tilt: 0.04, sink: 1, width: 3, stagger: 7, shift: 7, depth: 0.9, heel: 3.5, breath: 12, deep: 1, head: 1, fidget: 5, kinds: ['glance', 'scratch', 'shuffle', 'glance', 'sigh'], arms: ['loose', 'loose'], sets: [['loose', 'loose'], ['loose', 'loose'], ['loose', 'pockets'], ['pockets', 'loose'], ['pockets', 'pockets'], ['loose', 'hips']], face: 'rest' },
    attentive: { lean: 0.06, tilt: -0.03, sink: 0.4, width: 2, stagger: 3, shift: 13, depth: 0.25, heel: 1, breath: 15, deep: 0.8, head: 1.3, fidget: 4, kinds: ['glance', 'nod', 'glance'], arms: ['hang', 'hang'], sets: [['hang', 'hang'], ['hang', 'hang'], ['behind', 'behind']], face: 'rest' },
    proud: { lean: -0.06, tilt: -0.14, sink: 0, width: 7, stagger: 2, shift: 12, depth: 0.35, heel: 1.5, breath: 10, deep: 1.3, head: 0.5, fidget: 2, kinds: ['glance', 'chin'], arms: ['hips', 'hips'], sets: [['hips', 'hips'], ['hips', 'hips'], ['behind', 'behind']], face: 'glad' },
    tired: { lean: 0.2, tilt: 0.3, sink: 3, width: 4, stagger: 5, shift: 9, depth: 1, heel: 4, breath: 9, deep: 1.5, head: 0.6, fidget: 3, kinds: ['sigh', 'yawn', 'neck'], arms: ['dangle', 'dangle'], sets: [['dangle', 'dangle'], ['dangle', 'dangle'], ['pockets', 'pockets'], ['dangle', 'pockets']], face: 'sad' },
    nervous: { lean: 0.07, tilt: 0.1, sink: 1, width: 1, stagger: 3, shift: 2.6, depth: 0.7, heel: 3, breath: 22, deep: 0.7, head: 2, fidget: 12, kinds: ['rub', 'glance', 'neck', 'scratch', 'glance', 'shuffle'], arms: ['wring', 'wring'], sets: [['wring', 'wring'], ['wring', 'wring'], ['crossed', 'crossed'], ['pockets', 'pockets']], face: 'rest' },
    impatient: { lean: 0.02, tilt: 0, sink: 0.5, width: 4, stagger: 5, shift: 6, depth: 0.9, heel: 0, breath: 16, deep: 1, head: 1.4, fidget: 5, kinds: ['watch', 'sigh', 'glance'], arms: ['crossed', 'crossed'], sets: [['crossed', 'crossed'], ['crossed', 'crossed'], ['hips', 'hips'], ['pockets', 'pockets']], face: 'rest', tap: 1 },
    cold: { lean: 0.14, tilt: 0.16, sink: 2, width: -1.5, stagger: 1, shift: 4, depth: 0.3, heel: 1.5, breath: 20, deep: 0.9, head: 0.8, fidget: 6, kinds: ['rubarms', 'blow', 'bounce'], arms: ['hug', 'hug'], sets: [['hug', 'hug'], ['hug', 'hug'], ['pockets', 'pockets']], face: 'sad', shiver: 1 },
    old: { lean: 0.32, tilt: -0.3, sink: 5, width: 8, stagger: 4, shift: 12, depth: 0.35, heel: 1, breath: 14, deep: 1, head: 0.6, fidget: 3, kinds: ['back', 'glance', 'shuffle'], arms: ['behind', 'behind'], sets: [['behind', 'behind'], ['behind', 'behind'], ['hang', 'behind']], face: 'rest', tremor: 1 },
  };
  const moodOf = m => (typeof m === 'string' ? MOODS[m] || MOODS.relaxed : Object.assign({}, MOODS.relaxed, m || {}));

  // ---------- arms ----------
  // Where each hand goes, as the wrist. 'hang' hands hang from their own shoulder under gravity: [forward, down,
  // out]. 'torso' hands sit in the torso's frame from the hip centre: [forward, down (- is up the torso), out from
  // the middle (- is across)], and turn with the lean. near overrides the place for the near arm, so crossed
  // forearms lie one over the other. pole is the way the elbow points, in the same frame.
  const ARMS = {
    hang: { hang: [3, 53.5, 0.5], pole: [-0.6, 0.5, 0.6], hand: 'relaxed' },
    loose: { hang: [5.5, 53, 1.5], pole: [-0.6, 0.5, 0.7], hand: 'relaxed' },
    dangle: { hang: [10, 53, -1], pole: [-0.3, 0.6, 0.6], hand: 'relaxed' },
    pockets: { torso: [7.5, 3, 10.5], pole: [-0.7, 0.2, 1], hand: 'relaxed', hidden: true },
    hips: { torso: [-7, -6, 14], pole: [-0.4, 0, 1], hand: 'open' },
    behind: { torso: [-14, -3, 3], near: [-14.5, -5, 2], pole: [-0.4, 0.6, 0.9], hand: 'hold' },
    crossed: { torso: [14, -26, -4], near: [16.5, -28, -3], pole: [0.15, 1, 0.5], hand: 'relaxed' },
    hug: { torso: [9, -37, -7], near: [10.5, -39.5, -6], pole: [0.5, 1, 0.4], hand: 'open' },
    wring: { torso: [18, -15, -1.5], near: [19, -16, -1], pole: [-0.2, 0.8, 0.8], hand: 'hold' },
  };
  // a hand place from a preset, as a point from its own shoulder in the body's frame (z out from the middle)
  function armPlace(name, i, lean, B) {
    const A = ARMS[name] || ARMS.hang, ks = B.torso / 54, kz = B.sh / 17, ka = B.arm / 56;
    if (A.hang) return { hand: [A.hang[0] * ka, A.hang[1] * ka, A.hang[2] * kz], pole: A.pole.slice(), shape: A.hand, hidden: !!A.hidden };
    const p = (i && A.near) || A.torso;
    return Object.assign(fromTorso([p[0] * ks, p[1] * ks, p[2] * kz], i, lean, B), { pole: torsoDir(A.pole, lean), shape: A.hand, hidden: !!A.hidden });
  }
  // the arm's shoulder from the hip centre, in the body's frame (People's shoulder, Body3D's width)
  function shoulderOf(i, lean, B) {
    const n = rot([0, -B.torso], lean), o = rot([i ? 1.5 : -2.5, 3], lean);
    return [n[0] + o[0], n[1] + o[1], B.sh];
  }
  // a point in the torso's frame from the hip centre, as a hand place from that arm's shoulder
  function fromTorso(p, i, lean, B) {
    const q = rot([p[0], p[1]], lean), s = shoulderOf(i, lean, B);
    return { hand: [q[0] - s[0], q[1] - s[1], p[2] - s[2]] };
  }
  const torsoDir = (d, lean) => { const q = rot([d[0], d[1]], lean); return [q[0], q[1], d[2]]; };
  // two hand places between, for arm i on a torso leaning by lean: a straight line, pushed out round the torso
  // wherever it would pass through it (an elliptic column from the hips to the shoulders), so a hand never goes in
  // through the chest or the belly. The ends stay where they are, even on the body's surface, like a hip pocket.
  function armBlend(A, Bm, u, i, lean, B) {
    if (u <= 0) return A;
    if (u >= 1) return Bm;
    let hand = A.hand.map((v, k) => lerp(v, Bm.hand[k], u));
    if (B) {
      const s = shoulderOf(i, lean, B), q = rot([s[0] + hand[0], s[1] + hand[1]], -lean), z = s[2] + hand[2];
      const ax = B.chest + 4, az = B.sh - 1, r = Math.hypot(q[0] / ax, z / az);
      if (q[1] > -B.torso - 4 && q[1] < 12 && r < 1) {
        // out to the surface, leaning toward the arm's own side so a line through the middle goes round that side
        const px = q[0] / ax, pz = z / az + 0.35 * (1 - r), n = Math.hypot(px, pz) || 1, w = Math.min(1, 2 * Math.sin(Math.PI * u));
        const nx = lerp(q[0] / ax, px / n, w) * ax, nz = lerp(z / az, pz / n, w) * az, back = rot([nx, q[1]], lean);
        hand = [back[0] - s[0], back[1] - s[1], nz - s[2]];
      }
    }
    return { hand, pole: A.pole.map((v, k) => lerp(v, Bm.pole[k], u)), shape: u < 0.5 ? A.shape : Bm.shape, hidden: (A.hidden && u < 0.12) || (Bm.hidden && u > 0.88) };
  }
  const nudge = (A, d) => (A.world ? A : Object.assign({}, A, { hand: [A.hand[0] + d[0], A.hand[1] + d[1], A.hand[2] + d[2]] }));

  // ---------- smooth wobbles and the seed ----------
  // a seeded wobble in -1..1 at about f cycles a second; with a loop its frequencies divide the loop exactly
  function wob(t, f, s, L) {
    const mul = [1, 1.73, 2.91], amp = [1, 0.55, 0.3];
    let v = 0;
    for (let k = 0; k < 3; k++) {
      let fk = f * mul[k] * (0.85 + 0.3 * hash(s + k * 7.13));
      if (L) fk = Math.max(1, Math.round(fk * L)) / L;
      v += amp[k] * Math.sin(TAU * (fk * t + hash(s + k * 3.31)));
    }
    return v / 1.85;
  }
  // a frequency that repeats a whole number of times in the loop
  const hz = (f, L) => (L ? Math.max(1, Math.round(f * L)) / L : f);
  // a period that divides the loop a whole (and with even, even) number of times
  const fit = (P, L, even) => (L ? L / Math.max(even ? 2 : 1, (even ? 2 : 1) * Math.round(L / ((even ? 2 : 1) * P))) : P);

  // the weight over time: -1 on the far foot, 1 on the near, settling on one leg after another. moving is 0..1
  // through each shift.
  function weightAt(t, M, sd, L) {
    const P = fit(M.shift * (0.85 + 0.3 * hash(sd * 2.71)), L, true), n = L ? Math.round(L / P) : 0;
    const edge = k => k * P + P * 0.3 * (hash(sd * 3.1 + (n ? mod(k, n) : k) * 1.7) - 0.5);
    let k = Math.floor(t / P);
    if (t < edge(k)) k--; else if (t >= edge(k + 1)) k++;
    const first = hash(sd * 1.9) < 0.5 ? 0 : 1;
    const target = j => {
      const jj = n ? mod(j, n) : j, side = mod(j + first, 2) ? 1 : -1;
      return hash(sd * 5.3 + jj * 2.9) < 0.15 ? side * 0.2 : side * (0.7 + 0.3 * hash(sd * 7.7 + jj * 4.1));
    };
    const tr = clamp(P * 0.3, 0.6, 1.8), u = seg(t, edge(k), edge(k) + tr);
    return { W: lerp(target(k - 1), target(k), smoother(u)), moving: Math.sin(Math.PI * u), k: n ? mod(k, n) : k, kp: n ? mod(k - 1, n) : k - 1, u };
  }

  // the fidget going on at t, if any: kind, progress s (0..1), envelope e, and which arm
  const FIDGETS = { glance: 1.8, scratch: 2.4, shuffle: 1.1, sigh: 3, nod: 1.4, chin: 2.6, yawn: 3.2, neck: 2.8, rub: 3, watch: 2.6, rubarms: 2.6, blow: 2.6, bounce: 1.8, back: 3.2 };
  function fidgetAt(t, M, sd, L) {
    if (!M.fidget || !M.kinds || !M.kinds.length) return null;
    const slot = fit(60 / M.fidget, L), n = L ? Math.round(L / slot) : 0, k = Math.floor(t / slot), kk = n ? mod(k, n) : k;
    if (hash(sd * 1.31 + kk * 3.7) > 0.78) return null;
    const kind = M.kinds[Math.floor(hash(sd * 2.17 + kk * 5.3) * M.kinds.length)];
    const d = Math.min(FIDGETS[kind] || 2, slot * 0.92), t0 = k * slot + (slot - d) * hash(sd * 4.1 + kk * 1.9);
    if (t < t0 || t > t0 + d) return null;
    const r = Math.min(0.6, d * 0.28);
    return { kind, s: (t - t0) / d, e: smooth((t - t0) / r) * smooth((t0 + d - t) / r), side: hash(sd * 6.7 + kk * 2.3) < 0.5 ? 0 : 1, dir: hash(sd * 8.3 + kk * 1.1) < 0.5 ? -1 : 1, lt: t - t0 };
  }
  // a blink now and then, sometimes two together
  function blinkAt(t, sd, L) {
    const slot = fit(3.6, L), n = L ? Math.round(L / slot) : 0, k = Math.floor(t / slot), kk = n ? mod(k, n) : k;
    const t0 = k * slot + (slot - 0.6) * hash(sd * 9.7 + kk * 2.1), x = t - t0;
    return (x > 0 && x < 0.13) || (hash(sd * 3.9 + kk) < 0.25 && x > 0.3 && x < 0.42);
  }
  // bursts of a tapping toe: on for a few seconds, then still
  function tapAt(t, sd, L) {
    const slot = fit(6.5, L), n = L ? Math.round(L / slot) : 0, k = Math.floor(t / slot), kk = n ? mod(k, n) : k;
    const on = slot * (0.45 + 0.25 * hash(sd * 5.9 + kk)), x = t - k * slot;
    if (x > on) return 0;
    const rate = 2.4 + 0.5 * hash(sd * 2.3 + kk), env = smooth(x / 0.3) * smooth((on - x) / 0.3);
    return env * Math.pow(Math.abs(Math.sin(Math.PI * rate * x)), 0.7);
  }

  // ---------- the stance ----------
  // the feet for a mood, standing at C (the floor under the pelvis) facing th: their toe points on the floor
  function layout(C, th, M, B, lead) {
    const w = B.hip + M.width * B.k, st = M.stagger * B.k * lead, c = Math.cos(th), s = Math.sin(th);
    return [-1, 1].map(sg => {
      const x = TOE - 3 + sg * st / 2, z = sg * w;
      return { at: [C[0] + x * c - z * s, C[1] + x * s + z * c], yaw: th };
    });
  }
  const footDir = th => [Math.cos(th), Math.sin(th)];
  // where the body balances over a foot: over the arch when it is flat, the ball when its heel is up
  function balance(F, th) {
    const f = footDir(th), r = lerp(15, 5, smooth((F.heel || 0) / 3));
    return [F.at[0] - r * f[0], F.at[1] - r * f[1]];
  }
  const centre = (feet, th) => { const a = balance({ at: feet[0].at }, th), b = balance({ at: feet[1].at }, th); return lerp2(a, b, 0.5); };

  // ---------- posture and life ----------
  // The core of every pose. A stance (feet and facing) and a mood make the standing figure; the life (breathing,
  // weight shifts, head, blinks, fidgets) goes on top. ov overrides parts for turns, looks and leans: W, yaw, busy
  // (0..1 quietens the fidgets and weight shifts), feet (each foot's heel, lift, pitch, tap), pelvis, lean, sink,
  // roll and pivot, arms ({ i: preset name or hand place }), tilt, turn, face, contact.
  function posture(t, M, B, o, stance, ov = {}) {
    const sd = o.seed ?? 1, L = o.loop, th = ov.yaw ?? stance.yaw, calm = 1 - (ov.busy || 0), live = ov.quiet ? 0 : 1;
    const wt = weightAt(t, M, sd, L), W = ov.W ?? wt.W * calm, moving = ov.W == null ? wt.moving * calm : 0;
    const F = calm > 0.01 && live ? fidgetAt(t, M, sd, L) : null, fe = F ? F.e * calm : 0;
    const feet = stance.feet.map((f, i) => Object.assign({ at: f.at.slice(), yaw: f.yaw ?? th, heel: 0, lift: 0, pitch: 0, tap: 0 }, ov.feet && ov.feet[i]));
    // contrapposto: the free heel lifts as the weight leaves that foot
    if (!ov.still) feet.forEach((f, i) => { f.heel = Math.max(f.heel, M.heel * smooth(clamp(i ? -W : W, 0, 1) * M.depth * 1.2)); });
    // breathing: in over 40% of the breath and out over the rest; a sigh is a deep one
    const rate = hz(M.breath / 60 * (0.88 + 0.24 * hash(sd * 3.37)), L), ph = t * rate + hash(sd * 9.1), x = ph - Math.floor(ph);
    let breath = (x < 0.4 ? smooth(x / 0.4) : 1 - smooth((x - 0.4) / 0.6)) * M.deep * live;
    let lean = ov.lean ?? M.lean, tilt = M.tilt + (ov.tilt || 0), turn = ov.turn || 0, sink = ov.sink ?? M.sink * B.k * (1 - 0.6 * Math.abs(W) * M.depth);
    let face = ov.face || M.face;
    sink += 1.2 * B.k * moving * M.depth;
    // the head drifts; a mood that moves its head more drifts further
    tilt += M.head * 0.035 * wob(t, 0.11, sd * 13.7, L) * live;
    turn += M.head * 0.2 * wob(t, 0.06, sd * 17.3, L) * calm * live;
    // arms: the mood's places, drifting a little
    // with each weight shift the hands may settle somewhere new: into a pocket, onto a hip
    const sets = M.sets || [M.arms], setOf = k => sets[Math.floor(hash(sd * 6.1 + k * 3.7) * sets.length)];
    const was = setOf(wt.kp), now = setOf(wt.k), au = smoother(seg(wt.u, 0.1, 0.9));
    const arms = [0, 1].map(i => {
      const o2 = ov.arms && ov.arms[i];
      if (o2 && typeof o2 === 'object') return o2;
      const A = o2 ? armPlace(o2, i, lean, B) : armBlend(armPlace(was[i], i, lean, B), armPlace(now[i], i, lean, B), ov.still ? 1 : au, i, lean, B);
      return nudge(A, [1.1 * wob(t, 0.08, sd * 3.3 + i * 31, L) * live, 0.6 * wob(t, 0.07, sd * 5.9 + i * 17, L) * live, 0.6 * wob(t, 0.09, sd * 7.1 + i * 11, L) * live]);
    });
    let lift = [0, 0], heels = 0;
    // fidgets
    if (F) {
      const e = fe, s = F.s, sg = F.dir, T = B.torso, ks = T / 54, kz = B.sh / 17;
      const place = (i, p, pole, shape) => Object.assign(fromTorso([p[0] * ks, p[1] * ks, p[2] * kz], i, lean, B), { pole: torsoDir(pole, lean), shape: shape || 'relaxed', hidden: false });
      const to = (i, A) => { if (!arms[i].world) arms[i] = armBlend(arms[i], A, e, i, lean, B); };
      const free = W >= 0 ? 0 : 1;
      switch (F.kind) {
        case 'glance': turn += e * sg * (0.5 + 0.5 * hash(sd + F.side * 3.7)); tilt += e * (hash(sd * 2 + sg) - 0.6) * 0.15; break;
        case 'nod': tilt += 0.13 * (bump(s, 0.1, 0.45) + bump(s, 0.5, 0.85)) * e; break;
        case 'chin': tilt -= 0.09 * e; lean -= 0.025 * e; breath += 0.6 * bump(s, 0.05, 0.6); break;
        case 'scratch': to(F.side, place(F.side, [12, -(54 + 6) + 1.2 * Math.sin(TAU * 4.5 * F.lt), 6], [0.35, 1, 0.3], 'point')); tilt += 0.05 * e; break;
        case 'neck': to(F.side, place(F.side, [-5, -55 + Math.sin(TAU * 1.6 * F.lt), 3], [0.8, -0.1, 0.6], 'open')); tilt += 0.16 * e; break;
        case 'rub': [0, 1].forEach(i => to(i, place(i, [18 + (i ? 1 : -1) * 1.3 * Math.sin(TAU * 2.6 * F.lt), -17 + 0.8 * Math.cos(TAU * 2.6 * F.lt), -1.5], [-0.2, 0.8, 0.8], 'hold'))); tilt += 0.06 * e; break;
        case 'watch': to(0, place(0, [16, -31, -4], [0, 1, 0.9], 'fist')); to(1, armPlace('hang', 1, lean, B)); tilt += 0.32 * bump(s, 0.05, 0.95); turn -= 0.25 * e; break;
        case 'sigh': breath += 1.4 * bump(s, 0, 0.45); { const d = smooth(seg(s, 0.35, 0.65)) * e; lean += 0.05 * d; tilt += 0.12 * d; sink += 1.5 * B.k * d; } break;
        case 'yawn': to(0, place(0, [14, -62, -2], [0.4, 1, 0.35], 'open')); tilt -= 0.22 * bump(s, 0.1, 0.8); breath += 1.2 * bump(s, 0, 0.6); lean -= 0.03 * e; if (s > 0.2 && s < 0.7) face = 'shout'; break;
        case 'rubarms': [0, 1].forEach(i => { const A = armPlace('hug', i, lean, B); to(i, nudge(A, [0, 4 * Math.sin(TAU * 1.7 * F.lt + i * Math.PI), 0])); }); break;
        case 'blow': [0, 1].forEach(i => to(i, place(i, [14, -59, -2.5], [0.4, 1, 0.35], 'open'))); tilt += 0.12 * e; breath += 0.8 * bump(s, 0.3, 0.8); break;
        case 'bounce': heels = 3 * e * Math.abs(Math.sin(Math.PI * 2.5 * F.lt)); break;
        case 'back': to(1, place(1, [-13, -10, 7], [-0.6, 0.2, 1], 'open')); lean -= 0.09 * e; tilt -= 0.05 * e; break;
        case 'shuffle': if (Math.abs(W) > 0.35) lift[free] = 2.6 * B.k * bump(s, 0.15, 0.85); break;
      }
    }
    // the impatient toe taps on the free foot; the cold shiver; the old tremor
    if (M.tap && !ov.still) {
      const free = W >= 0 ? 0 : 1, a = tapAt(t, sd, L) * M.tap * calm * smooth((Math.abs(W) - 0.45) / 0.3);
      if (feet[free].heel < 0.5) feet[free].tap = Math.max(feet[free].tap, 0.3 * a);
    }
    if (M.shiver && live) {
      const on = M.shiver * calm * smooth(wob(t, 0.05, sd * 4.4, L) * 2), v = Math.sin(TAU * hz(6.5, L) * t) * on;
      arms.forEach((A, i) => { arms[i] = nudge(A, [0, 0.45 * v * (i ? 1 : -1), 0.35 * v]); });
      lean += 0.004 * v; tilt += 0.008 * v;
    }
    if (M.tremor && live) { const v = Math.sin(TAU * hz(5.2, L) * t) * 0.6 + Math.sin(TAU * hz(7.9, L) * t) * 0.4; arms.forEach((A, i) => { arms[i] = nudge(A, [0.3 * v, 0.2 * v, 0]); }); tilt += 0.008 * M.tremor * v; }
    if (heels) feet.forEach(f => { f.heel = Math.max(f.heel, heels); });
    feet.forEach((f, i) => { f.lift = Math.max(f.lift, lift[i]); });
    // breath: the chest lifts the torso back a hair and the hanging hands come forward and out
    lean -= 0.014 * breath * (ov.breathe ?? 1); tilt -= 0.01 * breath;
    arms.forEach((A, i) => { arms[i] = nudge(A, [0.6 * breath, 0, 0.4 * breath]); });
    // the pelvis over the feet: the weight carries it over one foot, and a forward lean sets the hips back
    let pelvis = ov.pelvis;
    if (!pelvis) {
      const f = footDir(th), b0 = balance(feet[0], th), b1 = balance(feet[1], th), m = 0.5 + 0.42 * W * (ov.W != null ? 1 : M.depth);
      const back = 0.35 * B.torso * Math.sin(lean);
      pelvis = [lerp(b0[0], b1[0], m) - back * f[0], lerp(b0[1], b1[1], m) - back * f[1]];
    }
    if (live && blinkAt(t, sd, L) && face !== 'shout') face = face === 'sad' ? 'down' : 'closed';
    const st = {
      feet, pelvis, yaw: th, hips: ov.hips ?? stance.yaw, lean, tilt, turn, sink, face, arms,
      roll: ov.roll || 0, pivot: ov.pivot || pelvis.slice(), breath: clamp(breath / 1.6, 0, 1), weight: W,
      footTurn: feet.map((f, i) => (f.heel > 0.5 ? 0.25 * smooth(f.heel / 3) : 0)), contact: ov.contact || null, pins: ov.pins || null,
      kind: ov.kind || 'idle', fidget: F ? F.kind : null,
    };
    return st;
  }

  // ---------- solving a state into Body3D's pose ----------
  // a two-bone leg in its own plane, from the hip to (px forward, py down), the knee forward: [thigh, knee bend]
  function leg2(px, py, a, b) {
    const d = Math.hypot(px, py) || 1e-6, r = Math.min(d, (a + b) * 0.99999), base = Math.atan2(px, py);
    const th = base + Math.acos(clamp((a * a + r * r - b * b) / (2 * a * r), -1, 1));
    const kx = Math.sin(th) * a, ky = Math.cos(th) * a, k = r / d;
    return [th, th - Math.atan2(px * k - kx, py * k - ky)];
  }
  // a world floor point in the body's frame: x forward from the pelvis, z to the right
  const toBody = (P, th) => q => { const dx = q[0] - P[0], dz = q[1] - P[1], c = Math.cos(th), s = Math.sin(th); return [dx * c + dz * s, -dx * s + dz * c]; };
  const toWorld = (P, th) => q => { const c = Math.cos(th), s = Math.sin(th); return [P[0] + q[0] * c - q[1] * s, P[1] + q[0] * s + q[1] * c]; };
  // a point the figure rolls about the pivot (body x axis), roll + toward the right: forward, and back again
  const rollFwd = (q, Q, r) => { const z = q[2] - Q[2], y = q[1]; return [q[0], z * Math.sin(r) + y * Math.cos(r), Q[2] + z * Math.cos(r) - y * Math.sin(r)]; };
  const rollBack = (q, Q, r) => { const z = q[2] - Q[2], y = q[1]; return [q[0], -z * Math.sin(r) + y * Math.cos(r), Q[2] + z * Math.cos(r) + y * Math.sin(r)]; };

  // the legs for a state: hip height, and each leg's angles, its swing out of the profile plane and its foot
  function solveLegs(st, B) {
    const th = st.yaw, P = st.pelvis, tb = toBody(P, th), Q = tb(st.pivot), Q3 = [Q[0], 0, Q[1]];
    const feet = st.feet.map((f, i) => {
      // a planted foot turned from where it was set down swivels on its toes with the heel up
      // (the heel is 21.5 behind the toe, so lifting it 30 times the turn keeps it off the floor as it swings)
      const dev = f.lift > 0.01 ? 0 : Math.abs(wrap(th - f.yaw)), heel = Math.max(f.heel || 0, Math.min(4.5, 30 * dev + 0.6 * smooth(dev / 0.01)));
      // the foot's pitch: a raised heel pivots it on the toes, a tapping toe on the heel, and the two net out
      const hp = Math.asin(clamp(heel / TOE, 0, 0.9)), lifted = f.lift > 0.01;
      const p = lifted ? Math.max(f.pitch || 0, hp) : Math.max(0, hp - (f.tap || 0)), tap = lifted ? 0 : Math.max(0, (f.tap || 0) - hp);
      const toe = tb(f.at), ankle = [toe[0] - TOE * Math.cos(p), ANK + (f.lift || 0) + TOE * Math.sin(p), toe[1]];
      // undo the roll, so after it the ankle lands where it should
      const a = st.roll ? rollBack([ankle[0], -ankle[1], ankle[2]], Q3, st.roll) : [ankle[0], -ankle[1], ankle[2]];
      return { i, sg: i ? 1 : -1, x: a[0], e: -a[1], z: a[2], foot: tap - p, planted: !lifted, heel };
    });
    // the hips as high as the planted legs reach, less the knees' sink
    let H = Infinity;
    // a lifted foot still has to be reached, so it eases off this limit as it rises instead of dropping it at once
    for (const f of feet) {
      const fx = f.x - f.sg * 1.5, fz = f.z - f.sg * B.hip, d2 = fx * fx + fz * fz, R = B.leg * 0.997;
      H = Math.min(H, f.e + Math.sqrt(Math.max(0, R * R - d2)));
    }
    if (!isFinite(H)) H = ANK + B.leg * 0.997;
    H -= Math.max(0, st.sink || 0);
    const legs = feet.map(f => {
      const fx = f.x - f.sg * 1.5, fz = (f.z - f.sg * B.hip) * f.sg, v = Math.max(1, H - f.e);
      const o = Math.atan2(fz, v), [a, b] = leg2(fx, Math.hypot(v, fz), B.thigh, B.shin);
      const py = B.thigh * Math.cos(a) + B.shin * Math.cos(a - b);
      return { a, b, o, v: py * Math.cos(o), foot: f.foot };
    });
    const mv = Math.max(legs[0].v, legs[1].v);
    // the lowest planted foot on its mark: People stands the lower ankle 5 above the floor, so bob makes up the rest
    const sup = feet.filter(f => f.planted).sort((p, q) => q.e - p.e).pop() || feet[0];
    const bob = ANK - sup.e - legs[sup.i].v + mv;
    return { H, legs, feet, bob, Q3 };
  }

  // a state as a pose for People and Body3D, with where and how to draw it
  function solve(st, B) {
    const S = solveLegs(st, B), lean = st.lean, H = S.H;
    const neck = [B.torso * Math.sin(lean), -H - B.torso * Math.cos(lean)];
    const tb = toBody(st.pelvis, st.yaw);
    const arms = st.arms.map((A, i) => {
      const sg = i ? 1 : -1, s = shoulderOf(i, lean, B);
      let hand = A.hand, pole = A.pole;
      if (A.rest) {
        // an elbow resting on a surface at height rest.y, from wherever its shoulder is, and the forearm along it
        const R = restArm(A, i, s, H, tb, B);
        hand = R.hand; pole = R.pole;
      } else if (A.world) {
        // a hand held at a point in the world, like on a rail or a counter: into the body's frame, before the roll
        const q = tb([A.world[0], A.world[2]]), w = [q[0], A.world[1], q[1]];
        const b = st.roll ? rollBack(w, S.Q3, st.roll) : w;
        hand = [b[0] - s[0], b[1] - (s[1] - H), b[2] * sg - s[2]];
        if (A.elbow) { const qe = tb([A.elbow[0], A.elbow[2]]), we = [qe[0], A.elbow[1], qe[1]], be = st.roll ? rollBack(we, S.Q3, st.roll) : we; pole = [be[0] - s[0], be[1] - (s[1] - H), be[2] * sg - s[2]]; }
      }
      const hx = s[0] + hand[0], hy = s[1] - H + hand[1], hz = sg * (s[2] + hand[2]);
      return { rel: [hx - neck[0], hy - neck[1]], z: hz, pole: [pole[0], pole[1], sg * pole[2]], bend: 1 };
    });
    const hips = st.hips ?? st.yaw;
    return {
      lean, tilt: st.tilt, face: st.face, bob: S.bob,
      legs: S.legs.map(l => [l.a, l.b]), legOut: S.legs.map(l => l.o), feet: S.legs.map(l => (l.a - l.b) * 0.45 - l.foot),
      arms, armOut: [0, 0], armRoll: [0, 0],
      yaw: st.yaw, travel: st.pelvis.slice(), side: st.roll || 0, pivot: (st.pivot || st.pelvis).slice(),
      turn: st.turn || 0, hips, twist: wrap(st.yaw - hips), breath: st.breath, weight: st.weight, footTurn: st.footTurn,
      hands: st.arms.map(A => A.shape || 'relaxed'), noHands: st.arms.map(A => !!A.hidden),
      stance: st.feet.map(f => f.at.slice()), planted: st.feet.map(f => f.lift <= 0.01), height: H,
      kind: st.kind, fidget: st.fidget, contact: st.contact, state: st,
    };
  }

  // ---------- blending ----------
  // two states between, u from 0 (A) to 1 (B). The body's numbers blend; a foot that has to move is lifted and
  // stepped, one foot at a time, the weight going over the other foot while it is up. Ease u yourself.
  function blendState(A, Bs, u, B) {
    if (u <= 0) return A;
    if (u >= 1) return Bs;
    const m = (a, b) => lerp(a, b, u), th = m(A.yaw, Bs.yaw);
    const moves = A.feet.map((f, i) => Math.hypot(Bs.feet[i].at[0] - f.at[0], Bs.feet[i].at[1] - f.at[1]) + 12 * Math.abs(wrap(Bs.feet[i].yaw - f.yaw)));
    const order = moves[0] >= moves[1] ? [0, 1] : [1, 0], both = moves[0] > 0.3 && moves[1] > 0.3;
    // each step's window, and when the weight is over the other foot for it
    const win = {};
    if (both) { win[order[0]] = [0.1, 0.4]; win[order[1]] = [0.6, 0.9]; } else order.forEach(i => { if (moves[i] > 0.3) win[i] = [0.2, 0.75]; });
    let sup = -1, wk = 0, reach = 0.8;
    const feet = A.feet.map((f, i) => {
      const g = Bs.feet[i], w = win[i];
      if (!w) return { at: lerp2(f.at, g.at, u), yaw: m(f.yaw, g.yaw), heel: m(f.heel, g.heel), lift: m(f.lift, g.lift), pitch: m(f.pitch, g.pitch), tap: m(f.tap, g.tap) };
      const s = seg(u, w[0], w[1]), k = smoother(s), up = Math.sin(Math.PI * s), size = clamp(moves[i] / 10, 0.3, 1);
      // the weight goes over the other foot before this one lifts, and comes back after it lands; a small step
      // needs less of it
      const over = plateau(u, w[0] - 0.12, w[0] + 0.02, w[1] - 0.02, w[1] + 0.12);
      if (over > wk) { wk = over; sup = 1 - i; reach = lerp(0.55, 0.8, size); }
      return { at: lerp2(f.at, g.at, k), yaw: lerp(f.yaw, g.yaw, k), heel: lerp(f.heel, g.heel, k), lift: lerp(f.lift, g.lift, k) + (2 + 5 * size) * B.k * up, pitch: 0.25 * up * size, tap: lerp(f.tap, g.tap, k) * (1 - up) };
    });
    let pelvis = lerp2(A.pelvis, Bs.pelvis, smooth(u)), weight = m(A.weight, Bs.weight);
    if (sup >= 0) {
      // the supporting foot flat, and the pelvis over its ball
      feet[sup].heel *= 1 - wk; feet[sup].tap *= 1 - wk;
      pelvis = lerp2(pelvis, balance(feet[sup], th), reach * wk);
      weight = lerp(weight, sup ? 1 : -1, wk);
    }
    const shift = wk;
    const arms = A.arms.map((a, i) => {
      const b = Bs.arms[i];
      if (a.world || b.world || a.rest || b.rest) {
        // a held hand: blend where it is in the world, and the elbow with it, lifted on the way so it clears the
        // edge of what it is put on
        const wa = worldArm(A, i, B), wb = worldArm(Bs, i, B), up = 10 * B.k * Math.sin(Math.PI * u);
        const mix = (p, q) => p.map((v, k) => lerp(v, q[k], u) - (k === 1 ? up : 0));
        return { world: mix(wa.world, wb.world), elbow: wa.elbow && wb.elbow ? mix(wa.elbow, wb.elbow) : null, pole: a.pole.map((v, k) => lerp(v, b.pole[k], u)), shape: u < 0.5 ? a.shape : b.shape, hidden: false };
      }
      return armBlend(a, b, u, i, lerp(A.lean, Bs.lean, u), B);
    });
    return {
      feet, pelvis, yaw: th, hips: m(A.hips ?? A.yaw, Bs.hips ?? Bs.yaw), lean: m(A.lean, Bs.lean), tilt: m(A.tilt, Bs.tilt), turn: m(A.turn, Bs.turn), sink: m(A.sink, Bs.sink) + 1.5 * B.k * shift,
      face: u < 0.5 ? A.face : Bs.face, arms, roll: m(A.roll, Bs.roll), pivot: A.roll && Bs.roll ? lerp2(A.pivot, Bs.pivot, u) : (Math.abs(A.roll) > Math.abs(Bs.roll) ? A.pivot : Bs.pivot),
      breath: m(A.breath, Bs.breath), weight, footTurn: A.footTurn.map((v, i) => m(v, Bs.footTurn[i])),
      contact: null, pins: u < 0.5 ? A.pins : Bs.pins, kind: u < 0.5 ? A.kind : Bs.kind, fidget: u < 0.5 ? A.fidget : Bs.fidget, blend: u,
    };
  }
  // a forearm resting on a surface: the elbow on it as far forward as the upper arm reaches from the shoulder s
  // (from the hip centre, body frame), the hand along the top and in toward the middle
  function restArm(A, i, s, H, tb, B) {
    const sg = i ? 1 : -1, q = tb(A.rest.at), sb = [s[0], s[1] - H, sg * s[2]];
    const ey = A.rest.y, ez = q[1], dy = ey - sb[1], dz = ez - sb[2], dx = Math.sqrt(Math.max(0, B.up * B.up - dy * dy - dz * dz));
    const E = [sb[0] + dx, ey, ez], Wr = [E[0] + B.fore * 0.97, ey - 0.6, ez - sg * A.rest.inward];
    return { hand: [Wr[0] - s[0], Wr[1] - (s[1] - H), Wr[2] * sg - s[2]], pole: [E[0] - sb[0], E[1] - sb[1], (E[2] - sb[2]) * sg], E, Wr };
  }
  // a hand given from its shoulder, as a point in the world, for blending with a held hand
  function worldArm(st, i, B) {
    const A0 = st.arms[i];
    if (A0.world && !A0.rest) return A0;
    if (A0.rest) {
      const S = solveLegs(st, B), s = shoulderOf(i, st.lean, B), R = restArm(A0, i, s, S.H, toBody(st.pelvis, st.yaw), B), W = toWorld(st.pelvis, st.yaw);
      const w = W([R.Wr[0], R.Wr[2]]), e = W([R.E[0], R.E[2]]);
      return { world: [w[0], R.Wr[1], w[1]], elbow: [e[0], R.E[1], e[1]] };
    }
    const S = solveLegs(st, B), s = shoulderOf(i, st.lean, B), sg = i ? 1 : -1, A = st.arms[i];
    const b = [s[0] + A.hand[0], s[1] - S.H + A.hand[1], sg * (s[2] + A.hand[2])];
    const w = st.roll ? rollFwd(b, S.Q3, st.roll) : b, q = toWorld(st.pelvis, st.yaw)([w[0], w[2]]);
    const e = [s[0] + A.pole[0] * 12, s[1] - S.H + A.pole[1] * 12, sg * (s[2] + A.pole[2] * 12)], we = st.roll ? rollFwd(e, S.Q3, st.roll) : e, qe = toWorld(st.pelvis, st.yaw)([we[0], we[2]]);
    return { world: [q[0], w[1], q[1]], elbow: [qe[0], we[1], qe[1]] };
  }

  // ---------- turning on the spot ----------
  // A turn by `by` radians (+ to the right) over u 0..1: the weight goes over the pivot foot, the head turns first,
  // the body follows as the pivot foot swivels on its ball with the heel up, and the other foot steps round in one
  // step a quarter turn, two a half and four a full one, then the heel comes down and the weight settles.
  function turnPlan(stance, by, o = {}) {
    const th0 = stance.yaw, th1 = th0 + by, p = o.pivot != null ? (o.pivot === 'left' ? 0 : o.pivot === 'right' ? 1 : o.pivot) : by >= 0 ? 1 : 0, q = 1 - p;
    const N = o.steps || Math.max(1, Math.ceil(Math.abs(by) / (0.6 * Math.PI) - 1e-9));
    const P0 = stance.feet[p].at, tb = toBody(P0, th0), rel = tb(stance.feet[q].at);
    const a0 = 0.2, a1 = 0.84, w = (a1 - a0) / N;
    const steps = Array.from({ length: N }, (_, k) => [a0 + k * w, a0 + k * w + w * 0.82]);
    // the body turns with each step and a little between, finishing as the last foot lands
    const yawAt = u => {
      const smoothPart = smooth(seg(u, 0.08, steps[N - 1][1]));
      let stair = 0;
      steps.forEach(([a, b]) => { stair += smooth(seg(u, a - 0.04, b)) / N; });
      return th0 + by * lerp(smoothPart, stair, 0.55);
    };
    const land = steps.map(s => yawAt(s[1]));
    const spot = y => toWorld(P0, y)(rel);
    const end = { yaw: th1, feet: stance.feet.map((f, i) => ({ at: i === p ? P0.slice() : spot(land[N - 1]), yaw: i === p ? th1 : land[N - 1] })) };
    return { th0, th1, by, p, q, N, steps, yawAt, land, spot, end, P0 };
  }
  function turnState(t, T, start, end, M, B, o, stance) {
    const u = seg(t, start, end), y = T.yawAt(u), base = weightAt(t, M, o.seed ?? 1, o.loop).W;
    const toPivot = T.p ? 1.15 : -1.15, wIn = smoother(seg(u, 0, 0.22)), wOut = smoother(seg(u, 0.78, 1));
    const W = lerp(lerp(base, toPivot, wIn), base, wOut);
    // the free foot: planted, then stepping round its arc to each landing
    let fq = { at: stance.feet[T.q].at.slice(), yaw: stance.feet[T.q].yaw, lift: 0, pitch: 0, heel: 0 };
    T.steps.forEach(([a, b], k) => {
      const from = k ? T.land[k - 1] : T.th0;
      if (u >= b) fq = { at: T.spot(T.land[k]), yaw: T.land[k], lift: 0, pitch: 0, heel: 0 };
      else if (u > a) {
        const s = seg(u, a, b), up = Math.sin(Math.PI * s);
        fq = { at: T.spot(lerp(from, T.land[k], smoother(s))), yaw: y, lift: 7 * B.k * up, pitch: 0.3 * up, heel: 0 };
      }
    });
    const fp = { at: T.P0.slice(), yaw: y, heel: 4 * plateau(u, 0.06, 0.2, 0.82, 0.96), lift: 0, pitch: 0 };
    const feet = T.p ? [fq, fp] : [fp, fq];
    // the head leads the body round, and gets there first
    const head = T.th0 + T.by * smooth(seg(u, 0, 0.6)), busy = Math.sin(Math.PI * u);
    return posture(t, M, B, o, { yaw: y, feet }, { yaw: y, hips: y, W, busy: clamp(busy * 1.5, 0, 1), feet, turn: clamp(wrap(head - y), -1.3, 1.3), lean: M.lean + 0.04 * busy, kind: 'turn' });
  }

  // ---------- leaning ----------
  // A lean's stance and body from its contact. on: 'wall' (behind, the shoulder blades on it; at is the point on
  // the wall they touch), 'post' (beside, a shoulder on it; at is that point on the post's surface), 'rail' (beside,
  // the hand on it; at is the point on the rail) and 'counter' (in front, the forearms on it; at is the top of its
  // front edge). It keeps the facing yaw. touch: 'back' puts the whole back flat on the wall (sliding down it to
  // meet a low contact); foot: 'far' or 'near' puts that foot flat on the wall behind; cross: true crosses the
  // ankles; side: 1 or -1 says which side a post or rail is on; roll is how far the body leans onto a post; feet:
  // [x, z] keeps the feet there and leans as far as it takes to reach a wall or a post.
  // The body is placed by a description in the facing's frame (x along the facing, z to its right), then nudged
  // until its joints, built as Body3D builds them, touch the contact.
  function leanPlan(spec, yaw, M, B, o) {
    const on = spec.on || 'wall', at = spec.at || [0, -120, 0], th = spec.yaw ?? yaw, c = Math.cos(th), s = Math.sin(th);
    const fx = at[0] * c + at[2] * s, fz = -at[0] * s + at[2] * c, Y = -at[1], fy = at[1];
    const Wd = (x, z) => [x * c - z * s, x * s + z * c], Fr = (X, Z) => [X * c + Z * s, -X * s + Z * c];
    const hipW = B.hip, T = B.torso, k1 = spec.side != null ? (spec.side > 0 ? 1 : 0) : fz >= 0 ? 1 : 0, sg = k1 ? 1 : -1;
    const keep = spec.feet ? Fr(spec.feet[0], spec.feet[1]) : null;
    // the description into world places, and the quiet pose it makes
    const finish = F => {
      const L = { on, th, at: at.slice(), F, lean: F.lean, sink: F.sink, roll: F.roll || 0, tilt: F.tilt || 0, weight: F.weight || 0, breathe: 0.3 };
      L.pelvis = Wd(F.hip[0], F.hip[1]);
      L.pivot = F.pivot ? Wd(F.pivot[0], F.pivot[1]) : null;
      L.toes = F.feet.map(f => ({ at: Wd(f.x, f.z), yaw: th, heel: f.heel || 0 }));
      const P3 = q => { const w = Wd(q[0], q[2]); return [w[0], q[1], w[1]]; };
      if (F.hold) L.hold = { i: F.hold.i, at: P3(F.hold.at) };
      if (F.rest) L.rest = F.rest.map(q => ({ y: q.y, at: Wd(fx, q.z), inward: q.inward }));
      if (F.wallFoot) L.wallFoot = { i: F.wallFoot.i, at: Wd(F.wallFoot.x, F.wallFoot.z), y: F.wallFoot.y };
      L.contact = { on, part: F.part, at: P3(F.contact), arm: F.arm, side: sg };
      return L;
    };
    const measure = L => { const st = leanState(0, L, M, B, o, true), p = solve(st, B); return { p, J: joints(p, B) }; };
    const inFrame = q => { const r = Fr(q[0], q[2]); return [r[0], q[1], r[1]]; };
    // Newton's method on a few numbers of the description, with the jacobian by small nudges
    function refine(make, x0, resid, n = 8) {
      let x = x0.slice();
      for (let it = 0; it < n; it++) {
        const r0 = resid(make(x));
        if (Math.hypot(...r0) < 0.02) break;
        const Jm = x.map((_, j) => { const x2 = x.slice(); x2[j] += 1e-3; const r = resid(make(x2)); return r.map((v, i) => (v - r0[i]) / 1e-3); });
        if (x.length === 1) x[0] -= r0[0] / (Jm[0][0] || 1);
        else {
          const a = Jm[0][0], b2 = Jm[1][0], c2 = Jm[0][1], d = Jm[1][1], det = a * d - b2 * c2 || 1e-9;
          x = [x[0] - (d * r0[0] - b2 * r0[1]) / det, x[1] - (-c2 * r0[0] + a * r0[1]) / det];
        }
      }
      return make(x);
    }
    let make, x0, resid;
    if (on === 'wall') {
      const flat = spec.touch === 'back', fit = at[1] != null && spec.fit !== false;
      // flat: the back upright on the wall, the knees giving to slide it down. Otherwise the body is a plank from
      // the feet to the shoulder blades, inclined back by inc.
      make = ([dx, v]) => {
        const inc = flat ? 0.17 : v, sink = flat ? v : 0.6 * B.k, lean = flat ? 0.012 : -inc * 1.15;
        const hipX = fx + dx, drop = B.leg * 0.99 - sink, ankX = hipX + drop * Math.tan(inc) * (flat ? 1.15 : 1);
        const F = { part: 'back', lean, sink, tilt: -lean * 0.9, hip: [hipX, fz], contact: [fx, fy, fz] };
        F.feet = [-1, 1].map(g => ({ x: ankX + TOE, z: fz + g * (hipW + 2 * B.k) }));
        if (keep) F.feet = F.feet.map(f => ({ x: f.x + keep[0] - (ankX + TOE), z: f.z - fz + keep[1] }));
        if (spec.cross && !flat) { const k = spec.cross === 'left' ? 0 : 1, kz = k ? 1 : -1, f0 = F.feet[0]; F.feet[1 - k] = { x: f0.x, z: fz - kz * 1 }; F.feet[k] = { x: f0.x + 10, z: fz - kz * 9, heel: 3.5 }; }
        // the toes point down, so the toe sits under the ankle and the sole's back (6.9 behind it) is on the wall
        if (flat && spec.foot) { const k = spec.foot === 'near' || spec.foot === 1 ? 1 : 0; F.wallFoot = { i: k, x: fx + 7.5, y: 30 * B.k, z: fz + (k ? 1 : -1) * (hipW + 1) }; }
        F.weight = F.wallFoot ? (F.wallFoot.i ? -1 : 1) : 0;
        return finish(F);
      };
      x0 = [B.chest + 0.78 * T * 0.2, flat ? 2 * B.k : 0.2];
      resid = L => {
        const m = measure(L), cb = inFrame(m.J.chestBack), r = [cb[0] - fx];
        if (keep) r[0] = cb[0] - fx;
        r.push(fit ? cb[1] - fy : 0);
        return r;
      };
      if (keep) {
        // the feet stay put, so only the incline moves, until the shoulder blades reach the wall
        const mk = ([v]) => {
          // place the hips so the feet land on keep: the feet are drop*tan(inc) ahead of the hips
          const sink = flat ? 2 * B.k : 0.6 * B.k, drop = B.leg * 0.99 - sink, inc = flat ? 0.17 : v;
          const dx = keep[0] - TOE - drop * Math.tan(inc) * (flat ? 1.15 : 1) - fx;
          return make([dx, flat ? sink : v]);
        };
        return refine(mk, [flat ? 0.17 : 0.2], L => [inFrame(measure(L).J.chestBack)[0] - fx]);
      }
      return refine(make, x0, resid);
    }
    if (on === 'post') {
      // a plank from the inner foot to the shoulder, rolled onto the post about that foot; the outer foot crosses
      // over in front onto its toes
      make = ([dx, dz, rl]) => {
        const roll = sg * (rl ?? spec.roll ?? 0.13), ax = fx - 4 + dx, z0 = fz - sg * (B.sh + 5 + 18) + dz;
        const F = { part: 'shoulder', arm: k1, roll, lean: 0.015, sink: 0.6 * B.k, weight: sg * 1.1, hip: [ax + 3, z0 - sg * hipW * 0.55], pivot: [ax, z0], contact: [fx, fy, fz], feet: [] };
        F.feet[k1] = { x: ax + TOE, z: z0 };
        F.feet[1 - k1] = spec.cross === false ? { x: ax + TOE - 2, z: z0 - sg * (2 * hipW + 3 * B.k) } : { x: ax + TOE + 9, z: z0 + sg * 6, heel: 3.5 };
        return finish(F);
      };
      const shAt = L => inFrame(measure(L).J.shoulderOut[k1]);
      if (keep) {
        const dx = keep[0] - (fx - 4 + TOE), dz = keep[1] - (fz - sg * (B.sh + 23));
        return refine(([rl]) => make([dx, dz, rl]), [spec.roll ?? 0.13], L => [(shAt(L)[2] - fz) * sg]);
      }
      return refine(([dx, dz]) => make([dx, dz]), [0, 0], L => { const q = shAt(L); return [q[0] - fx, q[2] - fz]; });
    }
    if (on === 'rail') {
      // the hand on the rail, the body a little toward it and the weight on the inner foot
      make = ([dx, dz]) => {
        const ax = fx - 6 + dx, z0 = fz - sg * (B.sh + 10 * B.k) + dz;
        const F = { part: 'hand', arm: k1, roll: sg * 0.04, lean: 0.03, sink: 0.8 * B.k, weight: sg * 0.85, hip: [ax + 3, z0 + sg * 3], pivot: [ax, z0 + sg * (hipW - 1)], contact: [fx, fy, fz], hold: { i: k1, at: [fx, fy, fz] }, feet: [] };
        F.feet[k1] = { x: ax + TOE, z: z0 + sg * (hipW - 1) };
        F.feet[1 - k1] = spec.cross ? { x: ax + TOE + 9, z: z0 + sg * 3, heel: 3.5 } : { x: ax + TOE - 4, z: z0 - sg * (hipW + 5 * B.k) };
        return finish(F);
      };
      // the shoulder about 0.8 of the arm from the hand, a little behind it
      return refine(make, [0, 0], L => {
        const m = measure(L), sh = inFrame(m.J.arms[k1].sh), d = Math.hypot(sh[0] - fx, sh[1] - fy, sh[2] - fz);
        return [sh[0] - (fx - 3), d - 0.7 * B.arm];
      });
    }
    // counter: lean in over it with the elbows on the top, the forearms along it and the hips back
    const phi = 0.42, elbowY = fy - 3.6, ex = fx + 5 * B.k;
    make = ([lean, hx]) => {
      const F = { part: 'forearm', lean, sink: 1.5 * B.k, tilt: -lean * 0.75, hip: [hx, fz], contact: [fx, fy, fz] };
      F.feet = [-1, 1].map(g => ({ x: hx + 1 + TOE, z: fz + g * (hipW + 1.5 * B.k) }));
      if (spec.cross) { const k = spec.cross === 'left' ? 0 : 1; F.feet[k] = { x: hx + 1 + TOE - 6, z: fz - (k ? 1 : -1) * 2, heel: 4.5 }; }
      F.rest = [0, 1].map(i => ({ y: elbowY, z: fz + (i ? 1 : -1) * (B.sh + 1), inward: 7 * B.k }));
      return finish(F);
    };
    return refine(make, [0.3, fx - 30], L => {
      // the far elbow (its shoulder sits further back) just on the top, the near upper arm angled forward by phi
      const m = measure(L), a = m.J.arms[1], el = inFrame(a.el), sh = inFrame(a.sh), far = inFrame(m.J.arms[0].el);
      return [far[0] - ex, (el[0] - sh[0]) - B.up * Math.sin(phi)];
    });
  }
  function leanState(t, L, M, B, o, quiet) {
    const feet = L.toes.map(f => ({ at: f.at, yaw: f.yaw })), ovFeet = L.toes.map(f => ({ heel: f.heel || 0 }));
    const arms = {};
    if (L.rest) L.rest.forEach((R, i) => { arms[i] = { rest: R, world: true, pole: [0.3, 1, 0], shape: 'relaxed' }; });
    if (L.hold) arms[L.hold.i] = { world: L.hold.at, elbow: null, pole: [-1, 0.25, 0.35], shape: 'hold' };
    // a foot flat on the wall behind: the toes pointing down, the sole against it
    if (L.wallFoot) { feet[L.wallFoot.i] = { at: L.wallFoot.at, yaw: L.th }; ovFeet[L.wallFoot.i] = { lift: L.wallFoot.y, pitch: Math.PI / 2 - 0.04, wall: true }; }
    const st = posture(t, M, B, o, { yaw: L.th, feet }, {
      feet: ovFeet, pelvis: L.pelvis, lean: L.lean, sink: L.sink, roll: L.roll, pivot: L.pivot, arms, W: L.weight, still: true, busy: 0.5,
      breathe: L.breathe, quiet, tilt: L.tilt, kind: 'lean', contact: L.contact,
    });
    return st;
  }

  // ---------- looking ----------
  // How a look at a point shares out between the head, the shoulders and the body. Far round, the body turns on
  // its feet to face part way, and the head and shoulders take the rest.
  function lookShare(stance, target, B, fixed) {
    const th = stance.yaw, C = centre(stance.feet, th), head = [C[0], -(ANK + B.leg + B.torso + 16 * B.head), C[1]];
    const dx = target[0] - head[0], dz = target[2] - head[2], phi = wrap(Math.atan2(dz, dx) - th);
    const pitch = Math.atan2(target[1] - head[1], Math.hypot(dx, dz));
    const body = !fixed && Math.abs(phi) > 1.0 ? phi - Math.sign(phi) * 0.55 : 0;
    const rest = phi - body, twist = clamp(rest * 0.4, -0.25, 0.25);
    return { phi, pitch, body, twist, head: rest - twist };
  }

  // ---------- plans ----------
  // A plan strings these together: o is { body, mood, seed, at: [x, z], yaw, loop, lead (which foot is ahead) }
  // and each key is { t, ... } with one of
  //   mood: name or object, over       blend into another mood
  //   turn: radians, over, pivot       turn on the spot ('left' or 'right' pivot foot; by default the inside one)
  //   look: [x, y, z] or null, over    look at a point until the next look, or back ahead
  //   lean: { on, at, ... } or null    lean on something, or stand off it again, over `over`
  //   face: name                       a face to keep from now on
  // Keys run in time order; a turn or a lean takes `over` seconds from t.
  function plan(o = {}, keys = []) {
    const B = dims(o.body), lead = o.lead ?? (hash((o.seed ?? 1) * 4.7) < 0.5 ? 1 : -1);
    const ks = keys.slice().sort((a, b) => a.t - b.t);
    let mood = moodOf(o.mood || 'relaxed'), yaw = o.yaw || 0, C = (o.at || [0, 0]).slice();
    const mk = (C2, y2, M2) => ({ yaw: y2, feet: layout(C2, y2, M2, B, lead), C: C2.slice() });
    let stance = mk(C, yaw, mood), lean = null, look = null, face = null;
    const segs = [{ t: -Infinity, stance, mood, lean, look, face, kind: 'start' }];
    for (const k of ks) {
      const prev = segs[segs.length - 1], over = k.over ?? (k.turn != null ? 0.7 + 0.3 * Math.abs(k.turn) : k.lean !== undefined ? 1.6 : k.look !== undefined ? 0.6 : 1.5);
      const S = { t: k.t, over, prev, stance: prev.stance, mood: prev.mood, lean: prev.lean, look: prev.look, face: prev.face };
      if (k.mood) {
        S.kind = 'mood'; S.mood = moodOf(k.mood); S.from = prev.mood;
        // the new mood's stance, unless the feet are already within a few units of it
        if (!prev.lean) { const n = mk(prev.stance.C, prev.stance.yaw, S.mood); if (n.feet.some((f, i) => Math.hypot(f.at[0] - prev.stance.feet[i].at[0], f.at[1] - prev.stance.feet[i].at[1]) > 3 * B.k)) S.stance = n; }
      }
      else if (k.turn != null) {
        S.kind = 'turn'; S.turn = turnPlan(prev.stance, k.turn, { pivot: k.pivot, steps: k.steps });
        const C2 = centre(S.turn.end.feet, S.turn.th1);
        S.stance = { yaw: S.turn.th1, feet: S.turn.end.feet.map(f => ({ at: f.at, yaw: f.yaw })), C: C2 };
        S.look = null;
      } else if (k.look !== undefined) {
        S.kind = 'look'; S.look = k.look ? { at: k.look.slice(), t: k.t, share: lookShare(prev.stance, k.look, B, !!prev.lean), yaw0: prev.stance.yaw, over } : null; S.lookFrom = prev.look;
        if (S.look && S.look.share.body && !prev.lean) {
          // far round: the body turns on its feet to face part way
          const T = turnPlan(prev.stance, S.look.share.body, {});
          S.turn = T; S.turnAt = [k.t + 0.2, k.t + 0.2 + 0.7 + 0.35 * Math.abs(T.by)];
          S.stance = { yaw: T.th1, feet: T.end.feet.map(f => ({ at: f.at, yaw: f.yaw })), C: centre(T.end.feet, T.th1) };
        }
      } else if (k.lean !== undefined) {
        S.kind = 'lean';
        if (k.lean) { S.lean = leanPlan(k.lean, prev.stance.yaw, prev.mood, B, o); S.from = prev.lean; }
        else {
          S.lean = null; S.from = prev.lean;
          if (prev.lean) { const toes = prev.lean.toes, th = prev.lean.th, C2 = centre(toes, th); S.stance = mk(C2, th, prev.mood); }
        }
      } else if (k.face !== undefined) { S.kind = 'face'; S.face = k.face; S.over = 0; }
      segs.push(S);
    }
    const oo = { seed: o.seed ?? 1, loop: o.loop };
    // the standing figure for a segment's settled state at t
    const settled = (S, t, M) => (S.lean ? leanState(t, S.lean, M, B, oo) : posture(t, M, B, oo, S.stance, { kind: 'idle' }));
    function stateAt(t) {
      let i = segs.length - 1;
      while (i > 0 && segs[i].t > t) i--;
      const S = segs[i], u = S.over > 0 ? seg(t, S.t, S.t + S.over) : 1;
      let st;
      if (S.kind === 'mood' && u < 1) {
        const A = S.lean ? leanState(t, S.lean, S.from, B, oo) : posture(t, S.from, B, oo, S.prev.stance, {}), Bs = settled(S, t, S.mood);
        st = blendState(A, Bs, smooth(u), B);
      } else if (S.kind === 'turn' && u < 1) st = turnState(t, S.turn, S.t, S.t + S.over, S.mood, B, oo, S.prev.stance);
      else if (S.kind === 'lean' && u < 1) {
        const A = S.from ? leanState(t, S.from, S.mood, B, oo) : posture(t, S.mood, B, oo, S.prev.stance, {});
        const Bs = S.lean ? leanState(t, S.lean, S.mood, B, oo) : posture(t, S.mood, B, oo, S.stance, {});
        st = blendState(A, Bs, smoother(u), B);
      } else if (S.kind === 'look' && S.turn && t < S.turnAt[1]) st = turnState(t, S.turn, S.turnAt[0], S.turnAt[1], S.mood, B, oo, S.prev.stance);
      else st = settled(S, t, S.mood);
      if (S.face) st.face = st.face === 'closed' || st.face === 'down' ? st.face : S.face;
      return applyLook(st, t, S);
    }
    // the head, shoulders and drawn facing taken round to a look, from the last look or from ahead, and back
    // ahead when it ends. The head gets there first; the shoulders follow, leading a little past where they settle.
    function applyLook(st, t, S) {
      const cur = S.look, prev = S.kind === 'look' ? S.lookFrom : null;
      const val = Lk => { const sh = Lk.share, lead = Math.sign(sh.twist) * Math.min(0.08, Math.abs(sh.twist)) * (1 - smooth((t - Lk.t - 1.2) / 0.8)); return { head: Lk.yaw0 + sh.phi, twist: sh.twist + lead, pitch: sh.pitch }; };
      const none = { head: st.yaw + (st.turn || 0), twist: 0, pitch: null };
      let A, V, kh, ks;
      if (cur) { const dt = t - cur.t; A = prev ? val(prev) : none; V = val(cur); kh = smooth(dt / 0.35); ks = smooth((dt - 0.08) / 0.55); }
      else if (prev) { A = val(prev); V = none; kh = ks = smooth((t - S.t) / Math.max(0.3, S.over)); }
      else return st;
      const s2 = Object.assign({}, st);
      s2.yaw = st.yaw + lerp(A.twist, V.twist, ks);
      s2.turn = clamp(wrap(lerp(A.head, A.head + wrap(V.head - A.head), kh) - s2.yaw), -1.4, 1.4);
      // the head's nod to the target's height, through the lean and Body3D's nod
      const tiltOf = q => (q == null ? st.tilt : clamp((q - st.lean) / 0.8, -0.7, 0.8));
      s2.tilt = lerp(tiltOf(A.pitch), tiltOf(V.pitch), kh);
      return s2;
    }
    const at = t => solve(stateAt(o.loop ? mod(t, o.loop) : t), B);
    return { at, state: stateAt, body: B, segs, keys: ks };
  }

  // ---------- one-off helpers ----------
  // idling in a mood at time t: o { body, mood, seed, at: [x, z], yaw, loop }
  const idle = (t, o = {}) => plan(o, []).at(t);
  // a turn by `by` from start to end: o { by, start, end, pivot, steps, body, mood, seed, at, yaw }. at(t) gives
  // the pose; keys() gives poses at the turn's landmarks for an onion skin
  function turn(o = {}) {
    const start = o.start ?? 0, end = o.end ?? start + 0.7 + 0.3 * Math.abs(o.by ?? Math.PI / 2);
    const P = plan(o, [{ t: start, turn: o.by ?? Math.PI / 2, over: end - start, pivot: o.pivot, steps: o.steps }]);
    const T = P.segs[1].turn;
    const keys = () => [0, ...T.steps.map(s => (s[0] + s[1]) / 2), 1].map(u => Object.assign({ t: lerp(start, end, u) }, P.at(lerp(start, end, u))));
    return { at: P.at, keys, start, end, plan: T, body: P.body };
  }
  // looking at a point from `start`: o { target: [x, y, z], start, end (looking back ahead), body, mood, ... }
  function look(t, o = {}) {
    const k = [{ t: o.start ?? 0, look: o.target || [100, -150, 0] }];
    if (o.end != null) k.push({ t: o.end, look: null });
    return plan(o, k).at(t);
  }
  // leaning at time t: o { on, at, touch, foot, cross, side, roll, body, mood, seed, yaw }
  function lean(t, o = {}) {
    const B = dims(o.body), M = moodOf(o.mood || 'relaxed'), L = leanPlan(o, o.yaw || 0, M, B, o);
    return solve(leanState(t, L, M, B, { seed: o.seed ?? 1, loop: o.loop }), B);
  }
  // two Stand poses between, u 0..1, stepping any foot that moves
  const blend = (A, Bp, u, body) => solve(blendState(A.state, Bp.state, u, dims(body)), dims(body));

  // ---------- drawing ----------
  // where and how to draw a pose: the screen point of its pelvis on the floor, the facing for Body3D (base is the
  // facing before the pose turns it: 0 right, PI left, PI/2 toward us) and the roll about the pivot's screen point
  function project(p3, x, y, s, base = 0, elev = 0.1) {
    const cb = Math.cos(base), sb = Math.sin(base), X = p3[0], Y = p3.length > 2 ? p3[1] : 0, Z = p3.length > 2 ? p3[2] : p3[1];
    return [x + (X * cb - Z * sb) * s, y + (Y * Math.cos(elev) + (X * sb + Z * cb) * Math.sin(elev)) * s];
  }
  function place(p, x, y, s, base = 0, elev = 0.1) {
    const q = project(p.travel, x, y, s, base, elev), yaw = base + p.yaw, pv = project(p.pivot || p.travel, x, y, s, base, elev);
    return { x: q[0], y: q[1], yaw, roll: -(p.side || 0) * Math.sin(yaw), px: pv[0], py: pv[1] };
  }
  function draw(B3, g, look, p, x, y, s, base = 0, o = {}) {
    const q = place(p, x, y, s, base, B3.elev);
    g.save();
    if (q.roll) { g.translate(q.px, q.py); g.rotate(q.roll); g.translate(-q.px, -q.py); }
    const J = B3.draw(g, look, p, q.x, q.y, s, q.yaw, Object.assign({ noHands: p.noHands }, o));
    g.restore();
    return J;
  }

  // ---------- joints, as Body3D builds them ----------
  // The pose's joints in the world, rebuilt from its Body3D fields the way People and Body3D build them (so this
  // checks the solve, not its intentions): ankles, heels and toes with their heights above the floor, knees,
  // shoulders, elbows, wrists and the head, as [x, y, z] in the base frame.
  function reach3(S, T, a, b, pole) {
    const d = [T[0] - S[0], T[1] - S[1], T[2] - S[2]], full = Math.hypot(...d) || 1e-6, L = clamp(full, Math.abs(a - b) + 0.5, (a + b) * 0.999), u = d.map(v => v / full);
    const cosA = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
    const pu = pole[0] * u[0] + pole[1] * u[1] + pole[2] * u[2];
    let n = [pole[0] - u[0] * pu, pole[1] - u[1] * pu, pole[2] - u[2] * pu];
    const ln = Math.hypot(...n) || 1;
    n = n.map(v => v / ln);
    return { el: [0, 1, 2].map(k => S[k] + u[k] * a * cosA + n[k] * a * sinA), wr: [0, 1, 2].map(k => S[k] + u[k] * L) };
  }
  function joints(p, body) {
    const B = dims(body);
    const legs = p.legs.map(([a, b], i) => { const hx = i ? 1.5 : -1.5, kx = hx + Math.sin(a) * B.thigh, ky = Math.cos(a) * B.thigh; return { hx, kx, ky, ax: kx + Math.sin(a - b) * B.shin, ay: ky + Math.cos(a - b) * B.shin, a, b }; });
    const lift = Math.max(legs[0].ay, legs[1].ay) + 5, hipY = -lift + (p.dy || 0) + (p.bob || 0), lean = p.lean || 0;
    const tl = legs.map((L, i) => {
      const sg = i ? 1 : -1, ang = sg * ((p.legOut || [])[i] || 0), z0 = sg * B.hip, tr = (x, y) => [x, y * Math.cos(ang), z0 + y * Math.sin(ang)];
      return { knee: tr(L.kx, L.ky), ankle: tr(L.ax, L.ay) };
    });
    const drop = Math.max(legs[0].ay, legs[1].ay) - Math.max(tl[0].ankle[1], tl[1].ankle[1]), Y = v => [v[0], v[1] + hipY + drop, v[2]];
    const hip = [p.dx || 0, hipY + drop, 0], sh = [hip[0] + B.torso * Math.sin(lean), hip[1] - B.torso * Math.cos(lean)];
    const feet = tl.map((L, i) => {
      const an = Y(L.ankle), A = (legs[i].a - legs[i].b) * 0.45 - ((p.feet || [])[i] || 0);
      const heel = [an[0] - 3.5, an[1] + 4, an[2]], toe = [an[0] + 18 * Math.cos(A), an[1] - 18 * Math.sin(A) + 4.5, an[2]];
      return { ankle: an, knee: Y(L.knee), heel, toe, heelH: -(heel[1] + 3.4 - 2.4), toeH: -(toe[1] + 2.6 - 2.1) };
    });
    const arms = p.arms.map((q, i) => {
      const o = rot([i ? 1.5 : -2.5, 3], lean), S = [sh[0] + o[0], sh[1] + o[1], (i ? 1 : -1) * B.sh];
      if (q && q.z != null && (q.to || q.rel)) {
        const to = q.rel ? [sh[0] + q.rel[0], sh[1] + q.rel[1]] : [q.to[0], q.to[1] + drop];
        const R = reach3(S, [to[0], to[1], q.z], B.up, B.fore, q.pole || [-0.25, 1, Math.sign(S[2])]);
        return { sh: S, el: R.el, wr: R.wr };
      }
      const a = Array.isArray(q) ? q : [0, 0], el = [S[0] + Math.sin(a[0]) * B.up, S[1] + Math.cos(a[0]) * B.up, S[2]];
      return { sh: S, el, wr: [el[0] + Math.sin(a[0] + a[1]) * B.fore, el[1] + Math.cos(a[0] + a[1]) * B.fore, S[2]] };
    });
    const head = [sh[0] + rot([3, -18 * B.head], lean + (p.tilt || 0) * 0.3)[0], sh[1] + rot([3, -18 * B.head], lean + (p.tilt || 0) * 0.3)[1], 0];
    // into the world: the roll about the pivot, then the yaw about the pelvis
    const th = p.yaw || 0, P = p.travel || [0, 0], Qb = toBody(P, th)(p.pivot || P), Q3 = [Qb[0], 0, Qb[1]], W = toWorld(P, th);
    const world = v => { const r = p.side ? rollFwd(v, Q3, p.side) : v, w = W([r[0], r[2]]); return [w[0], r[1], w[1]]; };
    const out = {
      hip: world(hip), neck: world([sh[0], sh[1], 0]), head: world(head),
      feet: feet.map(f => ({ ankle: world(f.ankle), knee: world(f.knee), heel: world(f.heel), toe: world(f.toe), heelH: 0, toeH: 0 })),
      arms: arms.map(a => ({ sh: world(a.sh), el: world(a.el), wr: world(a.wr) })),
      body: { hip, sh, feet, arms },
    };
    // heights above the floor after the roll (a rolled foot can lift or sink)
    out.feet.forEach((f, i) => { const dh = f.heel[1] - feet[i].heel[1], dt = f.toe[1] - feet[i].toe[1]; f.heelH = feet[i].heelH - dh; f.toeH = feet[i].toeH - dt; });
    out.chestBack = world([hip[0] + rot([-B.chest, -0.78 * B.torso], lean)[0], hip[1] + rot([-B.chest, -0.78 * B.torso], lean)[1], 0]);
    out.shoulderOut = [0, 1].map(i => world([arms[i].sh[0], arms[i].sh[1], arms[i].sh[2] + (i ? 1 : -1) * 5]));
    return out;
  }

  // ---------- checking ----------
  // How a pose, a list of poses or a function of time (o: { from, to, fps }) misses: slide (the most a planted toe
  // or heel moves between frames while it is on the floor), sink and hover (how far a planted foot's lowest point is
  // below or above the floor) and miss (how far a lean's body part is from its contact), all in units.
  function check(src, o = {}) {
    const B = dims(o.body);
    let poses = src;
    if (typeof src === 'function') { const fps = o.fps || 24, out = []; for (let t = o.from ?? 0; t <= (o.to ?? 4) + 1e-9; t += 1 / fps) out.push(src(t)); poses = out; }
    else if (!Array.isArray(src)) poses = [src];
    let slide = 0, sink = 0, hover = 0, miss = 0, prev = null;
    const where = { slide: '', sink: '', hover: '', miss: '' };
    poses.forEach((p, n) => {
      const J = joints(p, B), st = p.state || {};
      J.feet.forEach((f, i) => {
        if (!p.planted[i] || (st.feet && st.feet[i] && st.feet[i].wall)) return;
        const low = -Math.min(f.heelH, f.toeH);
        if (low > sink) { sink = low; where.sink = `frame ${n} foot ${i}`; }
        if (-low > hover) { hover = -low; where.hover = `frame ${n} foot ${i}`; }
        if (prev && prev.p.planted[i]) {
          const g = prev.J.feet[i];
          for (const k of ['toe', 'heel']) {
            if (f[k + 'H'] < 0.35 && g[k + 'H'] < 0.35) { const d = Math.hypot(f[k][0] - g[k][0], f[k][2] - g[k][2]); if (d > slide) { slide = d; where.slide = `frame ${n} foot ${i} ${k}`; } }
          }
        }
      });
      const c = p.contact;
      if (c) {
        let d = 0;
        if (c.part === 'back') { const fx = Math.cos(p.yaw), fz = Math.sin(p.yaw); d = Math.abs((J.chestBack[0] - c.at[0]) * fx + (J.chestBack[2] - c.at[2]) * fz); }
        else if (c.part === 'shoulder') { const s = J.shoulderOut[c.arm]; d = Math.abs(Math.hypot(s[0] - c.at[0], s[2] - c.at[2])); }
        else if (c.part === 'hand') { const w = J.arms[c.arm].wr; d = Math.hypot(w[0] - c.at[0], w[1] - c.at[1], w[2] - c.at[2]); }
        // the elbows 3.6 above the top (the forearm's thickness), and on it rather than off its front edge
        else if (c.part === 'forearm') d = Math.max(...J.arms.map(a => Math.abs(a.el[1] + 3.6 - c.at[1]) + Math.max(0, 2 - ((a.el[0] - c.at[0]) * Math.cos(p.yaw) + (a.el[2] - c.at[2]) * Math.sin(p.yaw)))));
        if (d > miss) { miss = d; where.miss = `frame ${n} ${c.part}`; }
      }
      prev = { p, J };
    });
    const r = v => +v.toFixed(2);
    return { slide: r(slide), sink: r(sink), hover: r(hover), miss: r(miss), frames: poses.length, where };
  }

  return { plan, idle, turn, look, lean, blend, place, project, draw, joints, check, solve: (st, body) => solve(st, dims(body)), MOODS, ARMS, BODIES };
});
