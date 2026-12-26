#!/usr/bin/env node
// movecheck: runs every movement module's own check over its presets and fails when a figure misses its contacts.
//
//   node js/movecheck.js                 every module: walk, jump, stand, seat, handle, throw, gesture, pair, grasp, typing, turn, swing, onbeat,
//                                        rain, umbrella, phone, body, solid, flow
//   node js/movecheck.js walk pair       just these
//   node js/movecheck.js --table         every case's worst numbers, not only the failures
//
// Each module measures its own poses as Body3D draws them. A planted foot that slides, sinks or hovers, a hand that
// misses what it holds or touches, a ball that leaves the hand, or an elbow bent past its limit is a failure once it
// passes the limit below. Some numbers only describe a move (how far a foot pivots in a turn, how far the hips dip,
// how fast a joint moves), so they are printed with --table but never fail. It exits 1 on any failure or throw.
'use strict';
const path = require('path');
const J = name => require(path.join(__dirname, name + '.js'));

// the most each measure may reach, in figure units (about 175 tall), or degrees for an elbow
const LIMIT = {
  slide: 0.5, sink: 0.5, hover: 0.5, scuff: 0.5, miss: 0.5, float: 0.5, floor: 0.5, reach: 0.5, ends: 0.5,
  hand: 0.5, hands: 0.5, back: 0.5, mouth: 0.5, prop: 0.5, knee: 0.5, body: 0.5, depth: 0.5,
  held: 0.5, release: 0.5, catch: 0.5, touch: 0.5,
  // an elbow past the body's middle, a hand inside the face, two working hands too close in the picture
  cross: 0.5, face: 0.5, apart: 0.5,
  // a hand or forearm laid on the body; a man's sleeve overlaps his coat's edge by about 1 at rest
  sunk: 1.5,
  over: 1,
  // a fingertip off the key or trackpad it presses or outside it, a finger sunk into keys it shouldn't press, a palm
  // in the palm rest, in centimetres
  fingertip: 0.15, offkey: 0.3, stray: 0.1, deck: 0.1,
  // a turn going the wrong way round, in degrees, and a turned figure at +-90 off the profile it cuts to, in centimetres
  wrong: 0.5, cut: 2,
};

// Limits that hold in one module only, where the same name in another module only describes a move. A swing's pop is a
// hand or an elbow jumping between frames by more than the swing's speed explains, in centimetres. Grasp's and
// Typing's pop is the largest step of a wrist between frames, which a fast reach makes large. Onbeat's late is how far
// a recorded dance's landing falls from the song's beat, and back how far it runs backwards, in milliseconds. Its reach
// and leg are how far a made move asks a hand or a foot past the length of the limb, in arm lengths and hip heights.
// Rain's measures are in px, an umbrella's in centimetres. A phone's off is in points of its screen, about 60 to a
// centimetre, and its early and brief in seconds. Body's past is how many degrees a joint is outside its range, snap how
// far a bone turns while the pose changes by one degree, slip how far settling moves a hand or a foot, in millimetres, and
// changed how many healthy poses it touches, wrong how far a joint's angle is from the one it was given.
// Flow's over is how far a curve passes its keys, jolt the largest change of its speed in a sixtieth of a second, as a share of
// what easing between the keys gives, and short how far a level falls below what it must clear, past its give.
const LIMIT_IN = { swing: { pop: 0.5 }, onbeat: { late: 1, back: 0.01, reach: 0.05, leg: 0.03, order: 0 },
  rain: { jump: 0.01, wet: 0.5, off: 0.5 }, umbrella: { stretch: 0.01, poke: 3, bare: 0 }, phone: { off: 2, early: 0.02, under: 0.01, brief: 0 },
  body: { past: 1, snap: 6, slip: 0.01, changed: 0, missed: 0, wrong: 1.5 }, solid: { wide: 1e-3 }, flow: { over: 1e-6, jolt: 1, short: 5e-4, key: 1e-6, off: 1e-6 }, face: { parted: 0.1, still: 0, jolt: 0.14, past: 0, late: 0.12 }, throw: { fall: 0.01, under: 0.01 } };

// ---------- the cases ----------
// each module gives [name, fn] pairs; fn returns its check's numbers
const CASES = {
  walk() {
    const W = J('walk'), R = (plan, ground, body = 'man') => () => W.check(W.route({ body, start: 1, plan, ground }));
    return [
      ...W.list().map(g => g.id || g.name || g).map(g => [g, () => W.check(g)]),
      ['turn 90', R([{ gait: 'walk', dist: 300 }, { gait: 'brisk', dist: 200, turn: 90 }, { stop: true }])],
      ['turn 180 in 200', R([{ gait: 'walk', dist: 200 }, { gait: 'walk', dist: 200, turn: 180 }, { stop: true }])],
      ['run turn -120', R([{ gait: 'run', dist: 400 }, { gait: 'run', dist: 300, turn: -120 }, { stop: true }])],
      ['woman turn 90', R([{ gait: 'walk', dist: 300 }, { gait: 'walk', dist: 200, turn: 90 }, { stop: true }], undefined, 'woman')],
      ['stairs up', R([{ gait: 'walk', dist: 700 }, { stop: true }], [{ at: 200, rise: 17, run: 28, count: 8 }])],
      ['stairs down', R([{ gait: 'walk', dist: 700 }, { stop: true }], [{ at: 200, rise: -17, run: 28, count: 8 }])],
      ['slope', R([{ gait: 'walk', dist: 700 }, { stop: true }], [{ at: 200, grade: 0.15, length: 300 }])],
      ['stop, stand, run', R([{ gait: 'walk', dist: 300 }, { stop: true }, { stand: 1.5 }, { gait: 'run', steps: 12 }])],
      ['walk run walk', R([{ gait: 'walk', dist: 300 }, { gait: 'run', dist: 500 }, { gait: 'walk', dist: 300 }, { stop: true }])],
      ['turn onto stairs', R([{ gait: 'walk', dist: 300 }, { gait: 'brisk', dist: 200, turn: 90 }, { stop: true }, { stand: 1.5 }, { gait: 'run', steps: 12 }],
        [{ at: 500, rise: 17, run: 28, count: 8 }])],
      ['child run', R([{ gait: 'run', dist: 400 }, { stop: true }], undefined, 'child')],
    ];
  },
  jump() {
    const Jp = J('jump');
    // a run over roofs [x0, x1, height], leapt from the last step before each gap, some way into that step
    const run = (roofs, into = 0.3, body) => () => {
      const R = Jp.runner({ body, ground: x => { for (const [a, b, h] of roofs) if (x >= a && x < b) return h; return null; } });
      // the last foot before an edge comes down with the hips this far short of it
      const back = R.contact[0].lead + 24 * (R.bones.thigh + R.bones.shin) / 85 + 0.5;
      let n = 0;
      for (let t = 0; t < 20 && n < roofs.length - 1; t += 1 / 240) {
        const p = R.at(t);
        if (p.phase === 'fall') break;
        if (p.stride && roofs[n][1] - p.hip[0] < back && p.stride.tau >= into * R.period / 2) { R.press(t); n++; }
      }
      const c = Jp.check(R, { to: 20 });
      // a run that should clear every gap and didn't is a miss
      if (c.leaps < roofs.length - 1) c.miss = Math.max(c.miss, 99);
      return c;
    };
    const flat = [[-400, 1000, 0], [1150, 2000, 0], [2155, 3000, 0], [3150, 9000, 0]], steps = [[-400, 1000, 0], [1160, 2000, 25], [2230, 3000, -40], [3250, 4000, -110], [4160, 9000, -85]];
    return [
      ['leap as the foot comes down', run(flat, 0.02)], ['leap with the weight over the foot', run(flat, 0.3)], ['leap as the toe leaves', run(flat, 0.58)],
      ['leap with both feet off the floor', run(flat, 0.7)], ['roofs higher and lower', run(steps)],
      ['woman', run(flat.map(([a, b, h]) => [a * 0.95, b * 0.95, h]), 0.3, 'woman')], ['child', run(flat.map(([a, b, h]) => [a * 0.7, b * 0.7, h]), 0.3, 'child')],
      ['leaps one after another', () => { const R = Jp.runner({}); for (const t of [1, 1.2, 1.9, 2.1, 2.4]) R.press(t); return Jp.check(R, { to: 5 }); }],
      ['a run off an edge onto a roof lower down', () => Jp.check(Jp.runner({ ground: x => (x < 1000 ? 0 : x < 1040 ? null : -60) }), { to: 5 })],
      // ledges caught with the press held: overhead from a hang, the far side of a wide gap, chest high
      ...[['a ledge overhead', 160, 205], ['a far ledge', 250, 0], ['a ledge chest high', 170, 60]].map(([name, gap, rise]) => [`catch ${name} and climb`, () => {
        const R = Jp.runner({ ground: x => (x < 1000 ? 0 : x < 1000 + gap ? null : rise), grab: true });
        let t = 0;
        while (R.at(t).hip[0] < 975) t += 1 / 240;
        R.press(t);
        const c = Jp.check(R, { to: t + 4 });
        if (!R.leaps[0].caught) c.miss = Math.max(c.miss, 99);
        return c;
      }]),
      ['leap a trap', () => { const R = Jp.runner({ trap: x => x >= 1000 && x < 1140 }); let t = 0; while (R.at(t).hip[0] < 975) t += 1 / 240; R.press(t); return Jp.check(R, { to: t + 3 }); }],
      // a beam over the floor: a run passes under it, and a leap under it is knocked down onto the floor
      ['run under a beam, and be knocked down by a leap under it', () => {
        const beam = () => Jp.runner({ ceiling: x => (x >= 1000 && x < 1400 ? 200 : null) }), A = beam(), B = beam(), c = Jp.check(A, { to: 6 });
        let t = 0;
        while (B.at(t).hip[0] < 1100) t += 1 / 240;
        B.press(t);
        const p = B.at(t + 2), lying = 12 * (B.bones.thigh + B.bones.shin) / 85;
        if (c.fell || B.fell() == null || p.cause !== 'bonk') c.miss = Math.max(c.miss, 99);
        c.sink = Math.max(c.sink, lying - p.up); c.hover = Math.max(c.hover, p.up - lying);
        return c;
      }],
    ];
  },
  stand() {
    const S = J('stand'), run = (o, keys, to, body) => () => { const P = S.plan(o, keys); return S.check(t => P.at(t), { from: 0, to, fps: 24, body }); };
    return [
      ...Object.keys(S.MOODS).map(m => [m, run({ body: 'man', mood: m, seed: 3, at: [0, 0] }, [], 20)]),
      ['look, turn, mood, lean', run({ body: 'man', mood: 'relaxed', seed: 3, at: [0, 0] }, [
        { t: 4, look: [120, -150, 160] }, { t: 7, look: null }, { t: 8, turn: Math.PI / 2, over: 1.3 },
        { t: 11, mood: 'impatient', over: 1.5 }, { t: 15, lean: { on: 'wall', at: [-40, -128, 0] }, over: 1.6 }], 20)],
      ['half turn, woman', run({ body: 'woman', mood: 'relaxed', seed: 1, at: [0, 0] }, [{ t: 1, turn: Math.PI, over: 1.6 }], 4, 'woman')],
      ['full turn', run({ body: 'man', mood: 'relaxed', seed: 2, at: [0, 0] }, [{ t: 1, turn: 2 * Math.PI, over: 3 }], 5)],
    ];
  },
  seat() {
    const S = J('seat'), man = { thigh: 43, shin: 42, hipDrop: 9, ankle: 5 };
    const chair = { top: -45, edge: 0, floor: 0 }, arms = { top: -45, edge: 0, floor: 0, arms: -68 };
    const move = (fn, seat, o) => () => S.checkMove(man, seat, u => fn(man, seat, u, o), o);
    return [
      ['sit down', move(S.sitDown, chair, {})], ['stand up', move(S.standUp, chair, {})],
      ['sit down, old', move(S.sitDown, chair, { age: 1 })], ['stand up, old', move(S.standUp, chair, { age: 1 })],
      ['sit down, armrests', move(S.sitDown, arms, { hands: 'arms' })], ['stand up, armrests', move(S.standUp, arms, { hands: 'arms', age: 1 })],
      ['floor down', move(S.floorDown, 0, {})], ['floor up', move(S.floorUp, 0, {})], ['floor up, old', move(S.floorUp, 0, { age: 1 })],
    ];
  },
  handle() {
    const H = J('handle'), props = Object.keys(H.PROPS), stride = Array.from({ length: 49 }, (_, i) => i / 12);
    return [
      ...props.flatMap(p => ['floor', 'table'].map(from => [`pick ${p} off the ${from}`, () => H.check(H.pick({ prop: p, from, start: 0, end: 4 }))])),
      ...props.map(p => [`put ${p} on the floor`, () => H.check(H.put({ prop: p, onto: 'floor', start: 0, end: 4 }))]),
      ['put box on a shelf', () => H.check(H.put({ prop: 'box', onto: 'shelf', start: 0, end: 4 }))],
      ['push', () => H.check(t => H.push(t, {}), { times: stride })],
      ['pull', () => H.check(t => H.pull(t, {}), { times: stride })],
    ];
  },
  throw() {
    const T = J('throw'), pass = (o, b = 'woman') => () => T.check(T.pass(Object.assign({ from: { at: [-110, 0] }, to: { at: [110, 0], body: b }, start: 0, release: 1, catch: 1.8, end: 3 }, o)));
    return [
      ...T.KINDS.flatMap(kind => ['chest', 'high', 'low'].map(at => [`pass ${kind}, catch ${at}`, pass({ kind, catchAt: at })])),
      ['pass to a child', pass({}, 'child')],
      ['pass, left hand', () => T.check(T.pass({ from: { at: [-110, 0], hand: 0 }, to: { at: [110, 0] }, start: 0, release: 1, catch: 1.8, end: 3 }))],
      ['toss', () => T.check(T.toss({ start: 0, end: 3 }))],
      ['toss, left hand', () => T.check(T.toss({ start: 0, end: 3, hand: 0, body: 'woman' }))],
      ['kick', () => T.check(T.kick({ start: 0, end: 3 }))],
      ['kick, left foot', () => T.check(T.kick({ start: 0, end: 3, foot: 0 }))],
      ['kick, child', () => T.check(T.kick({ start: 0, end: 3, body: 'child' }))],
      ...[['a dribble', [0, 0.9, 0], [0.2, 0.8, 0], 0.6], ['a bounce pass', [0, 1.1, 0], [3, 1.2, 0], 0.9], ['off a low hand', [0, 0.3, 0], [0, 0.7, 0], 0.5]].map(([name, a, b, long]) => [name, () => {
        const q = T.bounce(a, b, 1, 1 + long, { r: 0.12, fall: 9.81, up: 1 }), d = 1e-3; let fall = 0, under = 0;
        for (let t = 1 + 2 * d; t < 1 + long - 2 * d; t += 0.01) { const [x, y, z] = [t - d, t, t + d].map(s => q.at(s)[1]); under = Math.max(under, 0.12 - y); if (Math.abs(t - q.hit) > 3 * d) fall = Math.max(fall, Math.abs((x + z - 2 * y) / d / d + 9.81)); }
        return { fall, under, miss: Math.max(Math.hypot(...q.at(1).map((v, i) => v - a[i])), Math.hypot(...q.at(1 + long).map((v, i) => v - b[i]))) * 100 }; }]),
    ];
  },
  gesture() {
    const G = J('gesture'), base = { lean: 0.02, tilt: 0, legs: [[-0.04, 0.02], [0.05, 0.02]], arms: [[-0.08, 0.2], [0.08, 0.25]], face: 'rest' };
    // the worst of every frame of a gesture, its contacts and elbows included
    const plan = (id, look) => () => {
      const P = G.plan(id, { start: 0, look, reps: 2 }), w = {}, worst = (k, v) => { if (typeof v === 'number') w[k] = Math.max(w[k] ?? 0, Math.abs(v)); };
      for (let i = 0; i <= 40; i++) {
        const c = G.check(P.at(P.start + (P.end - P.start) * i / 40, base), look);
        for (const [k, v] of Object.entries(c)) if (Array.isArray(v)) v.forEach(x => x && typeof x === 'object' && Object.entries(x).forEach(e => worst(...e))); else worst(k, v);
      }
      return w;
    };
    return [{ body: 'man', hat: 'bowler' }, { body: 'woman', hair: 'long' }].flatMap(look => G.GESTURES.map(id => [`${look.body} ${id}`, plan(id, look)]));
  },
  grasp() {
    const G = J('grasp'), at = lean => ({ lean, hip: [0, -92] }), S = lean => G.body(at(lean)).shoulders;
    // a thing on a bench 80 high, in front and to the hand's side, picked up into a carry and put down again
    const small = ['marble', 'domino', 'pencil', 'spool', 'can', 'mug', 'apple', 'book', 'handle'];
    const bench = (thing, side) => { const T = G.THINGS[thing], h = T.size[1] / 2; return { thing, at: [30, -80 - h, side === 'r' ? 26 : -26], rests: 'on', surface: -80 }; };
    const pick = (thing, side, to) => () => G.check(G.pick({ shoulder: S(0.35)[side], side, body: at(0.35), object: bench(thing, side), to, start: 0, contact: 1, lift: 1.3, end: 2.4 }), { body: at(0.35) });
    const put = (thing, side) => () => { const o = bench(thing, side); return G.check(G.put({ shoulder: S(0.35)[side], side, body: at(0.35), object: o, from: 'chest', to: { at: o.at, rests: 'on', surface: -80 }, start: 0, lower: 0.2, set: 1.2, release: 1.4, end: 2.4 }), { body: at(0.35) }); };
    // a fallen domino leaning on the next, stood back up about its foot
    const stand = lean => () => {
      const P0 = [24.9, -83.5, 28], c = [-0.9, -5], r = [c[0] * Math.cos(lean) - c[1] * Math.sin(lean), c[0] * Math.sin(lean) + c[1] * Math.cos(lean)];
      return G.check(G.plan({ shoulder: S(0.42).r, side: 'r', body: at(0.42), object: { shape: 'box', size: [1.8, 10, 4.6], at: [P0[0] + r[0], P0[1] + r[1], 28], turn: lean, rests: 'on', surface: -83.5, hold: [0, -0.75, 0] },
        to: { at: [24, -88.5, 28], turn: 0, rests: 'up' }, path: 'pivot', pivot: P0, start: 0, contact: 1, lift: 1.2, set: 2, release: 2.2, end: 3 }), { body: at(0.42) });
    };
    const hold = (thing, where, side = 'r', o = {}) => () => G.check(G.hold(Object.assign({ shoulder: S(0.1)[side], shoulders: S(0.1), side, body: at(0.1), object: thing, at: where }, o)), { body: at(0.1) });
    return [
      ...small.flatMap(t => ['r', 'l'].map(s => [`pick ${t} to the chest, ${s}`, pick(t, s, 'chest')])),
      ...['spool', 'can', 'domino'].map(t => [`pick ${t} to the waist`, pick(t, 'r', 'waist')]),
      ...['can', 'book', 'mug'].map(t => [`put ${t} on the bench`, put(t, 'r')]),
      ...[0.9, 1.1, 1.3].map(l => [`stand a domino leaning ${l}`, stand(l)]),
      ['hold a can at the waist', hold('can', 'waist')], ['hold a card to read', hold({ thing: 'card', turn: Math.PI / 2 }, 'look')], ['hold a can at the chest, l', hold('can', 'chest', 'l')],
      ['hold a crystal to look at', hold('crystal', 'look')], ['hold a drill handle', hold({ thing: 'handle', size: [3.4, 11, 3.4] }, [44, -130, 22])],
      ['hold a truck in two hands', hold('truck', [40, -100, 0], 'r', { hands: 2 })],
      ['lift a truck onto a ramp in two hands', () => G.check(G.plan({ hands: 2, shoulders: S(0.45), body: at(0.45), object: { thing: 'truck', at: [38, -86.3, 0], rests: 'on', surface: -80 },
        to: { at: [44, -102.3, 0], turn: -0.3, rests: 'on' }, start: 0, contact: 0.3, lift: 0.38, set: 0.72, release: 0.8, end: 1 }), { body: at(0.45) })], ['hold a box against the belly', hold({ thing: 'box', size: [24, 18, 26] }, 'belly', 'r', { hands: 2 })],
      ...['hang', 'hip', 'belly'].map(on => [`rest a hand, ${on}`, () => G.check(G.rest({ shoulder: S(0.1).l, side: 'l', body: at(0.1), on }), { body: at(0.1) })]),
      ['spool and string', () => G.check(G.task({ shoulders: S(0.12), body: at(0.12), work: { side: 'r', at: [44, -150, 4] }, hold: { side: 'l', object: 'spool' } }), { body: at(0.12), apart: 17 })],
    ];
  },
  pair() {
    const P = J('pair');
    return P.KINDS.flatMap(k => [['man', 'woman'], ['man', 'child'], ['woman', 'man']]
      .filter(([, b]) => k !== 'carry' || b === 'child')
      .map(([a, b]) => [`${k}, ${a} and ${b}`, () => P.check(P.plan(k, { a, b, start: 0, meet: 1, release: 3, end: 4 }))]));
  },
  typing() {
    const T = J('typing');
    // a man's shoulders for a lean, standing (the hip 92 up) or on a stool (70 up, 6 back from his feet)
    const sh = (L, hip) => {
      const up = [Math.sin(L), -Math.cos(L)], fw = [Math.cos(L), Math.sin(L)], at = (h, f, z) => [hip[0] + up[0] * h + fw[0] * f, hip[1] + up[1] * h + fw[1] * f, z];
      return { r: at(45, -1.5, 17), l: at(46.5, 1.5, -17) };
    };
    const laptop = T.keyboard({ kind: 'laptop', home: [51.4, -81.5, 0], deck: 0.12 }), desk = T.keyboard({ kind: 'desk', home: [50, -83, 0] });
    const run = (K, hip, slope, moves) => () => {
      const L = T.lean({ keyboard: K, shoulders: l => sh(l, hip), slope }).lean;
      return T.check(T.plan({ keyboard: K, shoulders: sh(L, hip), seed: 3 }, moves));
    };
    const eighths = (t0, n) => Array.from({ length: n }, (_, i) => t0 + i * 30 / 130);
    const stand = [0, -92], stool = [-6, -70];
    return [
      ['laptop standing: type, flourish, hover, palms', run(laptop, stand, 30, [{ t: 0.5, type: 'npm run deploy', rate: 6.5 }, { t: 4, enter: 'flourish' }, { t: 5, end: 6.4, hover: 3 },
        { t: 7, end: 8.6, palms: true }, { t: 9, end: 10.6, burst: true, at: eighths(9, 7) }, { t: 11.2, enter: 'pinky' }])],
      ['laptop seated: on the beat, cmd+enter', run(laptop, stool, 12, [{ t: 0.5, type: 'git push origin main', at: eighths(0.5, 24) }, { t: 6.2, enter: 'pinky', cmd: 'left' }])],
      ['laptop seated: trackpad', run(laptop, stool, 12, [{ t: 0.5, end: 6, pad: [{ t: 1.8, to: [0.72, 0.32] }, { t: 2.5, tap: true }, { t: 3.4, to: [0.5, 0.62] }, { t: 4.2, click: true }, { t: 5, click: 'thumb' }] }])],
      ['laptop seated: capitals, chords, arrows', run(laptop, stool, 12, [{ t: 0.5, type: 'Hello, World!{cmd+s}{left}{left}{bksp}{enter}', rate: 6 }])],
      ['laptop seated: a burst on the beat', run(laptop, stool, 12, [{ t: 0.5, end: 4, burst: true, at: eighths(0.5, 16) }])],
      ['desk seated: type, flourish with cmd', run(desk, stool, 12, [{ t: 0.5, type: 'make test{enter}', rate: 7 }, { t: 3, enter: 'flourish', cmd: 'right' }, { t: 4, end: 5.5, hover: 2 }])],
    ];
  },
  turn() {
    const T = J('turn'), chair = { seat: { top: -48, edge: 34.4, floor: 0 }, chair: true };
    const run = (fig, turn) => () => T.check({ ...fig, turn });
    return [
      ['swivel in a chair, a mug in both hands', run({ ...chair, hold: 'mug' }, { from: 90, to: -90, start: 0, end: 1.5 })],
      ['swivel the other way, via the back', run({ ...chair, hold: 'mug' }, { from: -90, to: 90, via: 'back', start: 0, end: 1.5 })],
      ['swivel, leaning, hands in the lap', run({ ...chair, arms: 'lap', lean: 0.2 }, { from: 90, to: 20, start: 0, end: 0.8 })],
      ['spin in a chair', run({ ...chair, arms: 'lap' }, { from: 90, to: 90, spins: 1, start: 0, end: 3 })],
      ['turn round standing', run({ arms: 'hang' }, { from: 90, to: -90, start: 0, end: 2, stand: true })],
      ['quarter turn standing, a mug held', run({ hold: 'mug' }, { from: 90, to: 0, start: 0, end: 1, stand: true })],
      ['slow spin standing', run({ arms: 'hang' }, { from: 90, to: 90, spins: 1, start: 0, end: 8, stand: true, ease: 'sine' })],
      ['two spins standing, quick', run({ arms: 'hang' }, { from: -90, to: -90, spins: 2, start: 0, end: 3, stand: true })],
    ];
  },
  swing() {
    const S = J('swing'), run = o => () => S.check(S.plan(o));
    return [
      ['an axe at a steady beat', run({ tool: 'axe', hits: [1.76, 3.52, 5.28] })],
      ['a fast flurry', run({ hits: [1.5, 2.38, 3.26, 4.14] })],
      ['as fast as it goes', run({ hits: [1.5, 2.2, 2.9] })],
      ['a long gap', run({ hits: [1.5, 5.5] })],
      ['a glance, then a stuck bit', run({ hits: [{ t: 1.5, kind: 'glance' }, { t: 3.3, kind: 'stick' }, 5] })],
      ['a maul', run({ tool: 'maul', hits: [1.6, 3.6] })],
      ['a sledge, left handed', run({ tool: 'sledge', hand: 'left', hits: [1.6, 3.2] })],
      ['a small swing at a low block', run({ amp: 0.6, target: [null, -40, 0], through: 20, hits: [1.6, 3.2] })],
    ];
  },
  onbeat() {
    // a dancer whose count wanders by up to 60 ms either way, against songs slower, faster and far off it
    const beats = Array.from({ length: 40 }, (_, i) => 0.4 + i * 0.52 + 0.06 * Math.sin(i * 1.7)), clips = { made: { fps: 60, n: 1300, beats, period: 0.52 } };
    const run = (bpm, o) => () => J('onbeat').create({ clips }, { bpm }).check('made', o), fits = m => () => J('onbeat').fits(m);
    // arms shut across the chest and a knee thrown up as they open, then a step to the side with a heel up
    const hand = { beats: 4, both: true, keys: [{ at: 0, hip: [0, -0.1, 0], l: [-0.42, -0.3, 0.42], r: [-0.42, -0.1, 0.5] }, { at: 2, l: [0.62, -0.1, 0.44], r: [0.62, -0.1, 0.44], lf: [0.12, 0.42, 0.42] }, { at: 3, hip: [0.12, -0.16, 0.08], l: [0.5, -0.5, -0.4], r: 'grab', lf: [0.2, 0, 0.3], rf: [0.24, 0, -0.16], rt: [20, 30] }] };
    // a spin starts and ends facing the way it began, and no 240th of it turns more than twice as far as an even one would
    const whirl = o => () => { const T = 2 * Math.PI * (o.turns || 1), at = u => J('onbeat').whirl(u, o), N = 240, step = i => Math.abs(at(i / N) - at((i - 1) / N)); let order = 0; for (let i = 1; i < N; i++) if (step(i) > 2.6 * Math.abs(T) / N) order++; return { reach: Math.max(Math.abs(at(0)), Math.abs(at(1)), Math.abs(at(1 - 1e-6) - T), Math.abs(at(1e-6))), order }; };
    // a somersault leaves and meets the floor upright, never turns back, and is fastest in the middle of the air
    const flip = o => () => { const T = 2 * Math.PI * (o.turns || -1), at = u => J('onbeat').flip(u, o), N = 240, step = i => (at(i / N).turn - at((i - 1) / N).turn) * Math.sign(T); let order = 0; for (let i = 1; i <= N; i++) if (step(i) < 0 || step(i) > step(N / 2) + 1e-9) order++; return { reach: Math.max(Math.abs(at(0).turn), Math.abs(at(1).turn - T), Math.abs(at(0).up), Math.abs(at(1).up), Math.abs(at(0.5).up - (o.high || 0.5))), order }; };
    // a recording pinned to beats is at each second on its beat, never runs back, and crosses between them slower than it hangs
    const pinned = hang => () => { const P = [[0, 0.4], [1, 1.1], [2, 2.6], [4, 3.1], [5, 4.6]], at = b => J('onbeat').pinned(P, b, hang), N = 500; let order = 0; for (let i = 1; i <= N; i++) if (at(i / N * 5) < at((i - 1) / N * 5) - 1e-9) order++; return { reach: Math.max(...P.map(([b, s]) => Math.abs(at(b) - s)), Math.abs(at(9) - 4.6), Math.abs(at(-1) - 0.4)), order }; };
    return [
      ['a recording pinned to beats', pinned(0.35)], ['pinned hard', pinned(1)],
      ['a backflip', flip({})], ['a front flip', flip({ turns: 1, high: 0.8 })], ['twice over', flip({ turns: -2, high: 1.1 })],
      ['a spin', whirl({})], ['a spin the other way', whirl({ turns: -1 })], ['two turns, no wind-up', whirl({ turns: 2, wind: 0 })],
      ['a move made by hand', fits(hand)],
      ['near its own tempo', run(116, { from: 1, beats: 16 })], ['faster song', run(174, { from: 1, beats: 16 })], ['slower song', run(80, { from: 1, beats: 16 })],
      ['hard hits', run(130, { from: 3, beats: 16, hit: 0.9 })], ['even', run(130, { from: 3, beats: 16, hit: 0 })], ['two beats a landing', run(130, { from: 0, beats: 16, every: 2 })], ['half a beat a landing', run(130, { from: 0, beats: 8, every: 0.5 })], ['to the end', run(130, { from: 5 })],
    ];
  },
  rain() {
    const Rn = J('rain'), U = J('umbrella').create(), held = U.pose({ hand: [414, 312], tilt: -0.1 }).cover, roof = { x0: 200, x1: 500, y: 200 };
    const run = (o, made) => () => Rn.create({ ground: [430, 520], ...made }).check(o);
    return [
      ['open ground', run({})], ['an umbrella', run({ covers: [held] })], ['an umbrella in a gale', run({ covers: [held], slant: 0.6 })], ['a roof, blown to the left', run({ covers: [roof], slant: -0.3 })],
      ['a roof and an umbrella', run({ covers: [roof, held], slant: t => 0.1 + 0.2 * Math.sin(t) })], ['stairs', run({}, { ground: x => 500 - 20 * Math.floor(x / 120) })],
      ['slowed, stopped, run back', run({ seconds: 4 }, { clock: Rn.clock([[0, 1], [1, 1], [1.4, 0], [3, 0], [3.4, -0.5]]) })],
    ];
  },
  umbrella() {
    const Um = J('umbrella'), U = Um.create();
    // the canopy over a head from a hand held before the chest, behind it or right at it, bare being how far it falls short
    const over = (hand, lean = 0) => () => { const head = [4, -152], p = U.pose({ hand, ...U.over({ head, hand, lean }) }), c = p.cover; return { clear: U.clear(p, head), bare: Math.max(0, c.x0 - (head[0] - 14), head[0] + 14 - c.x1) }; };
    return [['open, shut and blown out', () => U.check()], ['a child\'s', () => Um.create({ length: 60, radius: 36, dome: 18, ribs: 6 }).check()], ['held before her', over([17, -106])], ['held behind', over([-12, -104])], ['into the wind', over([17, -106], -0.25)]];
  },
  phone() {
    const P = J('phone').create(null, { dock: ['call'] }), run = o => () => P.check(o);
    return [['every icon', run({ taps: P.icons.map((q, i) => ({ at: i, app: q.id })) })], ['a quick tap', run({ taps: [{ at: 2, app: 'music', reach: 0.2, hold: 0.05 }] })], ['a button', run({ taps: [{ at: 2, to: [104, 690] }] })], ['words that stay', run({ lines: [{ at: 1 }, { at: 3.5 }], end: 6 })]];
  },
  body() {
    const Bd = J('body'), C = Bd.core(Bd.plain()), rad = Math.PI / 180, mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
    const turn = (D, re, ax, deg) => { const q = Bd.about(ax, deg); return Object.fromEntries(Object.entries(D).map(([n, v]) => [n, re.test(n) ? mul(q, v) : v])); }, HAND = /^(hand|index|middle|ring|pinky|thumb).*_l$/, ARM = /^(lowerarm|hand|index|middle|ring|pinky|thumb).*_l$/, SHOULDER = /^(clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb).*_l$/;
    const past = D => Bd.over(C.measure(D, C.place(D))).reduce((m, q) => Math.max(m, q.by), 0), apart = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.reduce((s, v, i) => s + v * b[i], 0)))) / rad;
    // a pose taken through a sweep one degree at a time
    const sweep = (from, to, pose) => { let last = null, worst = 0, snap = 0; for (let a = from; a <= to; a++) { const D = pose(a); worst = Math.max(worst, past(D)); if (last) for (const n in D) snap = Math.max(snap, apart(D[n], last[n])); last = D; } return { past: worst, snap }; };
    const settled = (from, to, pose, moves) => () => { let slip = 0; const r = sweep(from, to, a => { const D = pose(a), E = C.settle(D).D, p = C.place(D), q = C.place(E); for (const n of ['hand_l', 'hand_r', 'foot_l', 'foot_r', 'lowerarm_l', 'calf_l']) slip = Math.max(slip, 1000 * Math.hypot(...p[n].map((v, i) => v - q[n][i]))); return E; }); return moves ? r : { ...r, slip }; };
    const fists = o => () => { let worst = 0; for (const s of 'lr') for (let k = 0; k <= 1.001; k += 0.05) { const D = { ...C.still() }, f = C.fingers(s, { index: k, thumb: k * 0.6, ...o(k) }); for (const b in f) D[b] = f[b]; worst = Math.max(worst, past(D)); } return { past: worst }; };
    const breaks = [['head', /^head$/, [0, 1, 0], 150], ['finger', /^index_0[23]_l$/, [0, 0, 1], 60], ['knee', /^(calf|foot|ball)_l$/, [0, 0, 1], 60], ['wrist', HAND, [1, 0, 0], 130], ['toe', /^ball_l$/, [1, 0, 0], -90], ['collar', SHOULDER, [0, 0, 1], 75]];
    return [
      ['a glance right round her', () => sweep(0, 720, a => { const r = a * rad; return { ...C.still(), ...C.look(C.still(), [Math.sin(r), Math.sin(r / 3), Math.cos(r)]) }; })],
      ['every fist', fists(() => ({}))], ['every fist, fingers spread', fists(() => ({ close: 0 }))], ['folded into the palm', fists(k => ({ index: 0.1, fold: k }))], ['a pinch', fists(() => ({ to: 'index_03', oppose: 0.9 }))],
      ['a head put on backward', settled(-175, 175, a => turn(C.still(), /^head$/, [0, 1, 0], a))], ['a head turned, bent and tilted at once', settled(0, 100, a => turn(turn(turn(C.still(), /^head$/, [0, 1, 0], a * 0.75), /^head$/, [1, 0, 0], a * 0.6), /^head$/, [0, 0, 1], a * 0.4))], ['a hand turned over', settled(-120, 110, a => turn(C.still(), HAND, [1, 0, 0], a))], ['a wrist bent back', settled(-130, 130, a => turn(C.still(), HAND, [0, 0, 1], a))],
      ['an elbow facing the wrong way', settled(-130, 130, a => { const r = a * rad; return turn(C.still(), ARM, [0, -Math.cos(r), Math.sin(r)], 70); })], ['a finger folded back', settled(-120, 100, a => turn(C.still(), /^index_0[23]_l$/, [0, 0, 1], a))],
      ['a foot turned right round', settled(-180, 180, a => turn(C.still(), /^(foot|ball)_l$/, [0, 1, 0], a))], ['a foot rolled right over', settled(-180, 180, a => turn(C.still(), /^(foot|ball)_l$/, [0, 0, 1], a))],
      ['toes folded up and under', settled(-120, 120, a => turn(C.still(), /^ball_l$/, [1, 0, 0], a))], ['toes turned aside', settled(-90, 90, a => turn(C.still(), /^ball_l$/, [0, 1, 0], a))],
      ['a thigh swung behind the hip', () => ({ past: Math.max(...Array.from({ length: 37 }, (_, i) => past(C.settle(turn(C.still(), /^(thigh|calf|foot|ball)_l$/, [1, 0, 0], i * 5)).D))) })],
      ['fingers sunk in the palm', () => { let missed = 0, worst = 0; for (const [a, b, c] of [[85, 100, 60], [90, 100, 75], [95, 110, 80]]) { const D = [[/_0[123]_l$/, a], [/_0[23]_l$/, b], [/_03_l$/, c]].reduce((D, [re, deg]) => turn(D, new RegExp(`^(index|middle|ring|pinky)${re.source}`), [0, 0, 1], -deg), C.still()); if (!Bd.over(C.measure(D)).some(q => q.joint === 'fist_l')) missed++; worst = Math.max(worst, past(C.settle(D).D)); } return { missed, past: worst }; }],
      ['a thumb across every fist', fists(k => ({ thumb: k * 0.45, to: 'index_02', oppose: k }))],
      ['healthy poses left alone', () => { let changed = 0; for (let a = -30; a <= 30; a += 5) for (const D of [turn(C.still(), /^(neck_01|head)$/, [0, 1, 0], a), turn(C.still(), HAND, [0, 0, 1], a / 2), turn(C.still(), /^(calf|foot|ball)_l$/, [1, 0, 0], 40 + a)]) if (C.settle(D).moved.length) changed++; return { changed }; }],
      ['a joint read at the angle it was bent', () => { let wrong = 0; const UPPER = /^(neck_01|head)$/, SHIN = /^(calf|foot|ball)_l$/;
        for (const [re, ax, j, k, sign] of [[/^head$/, [1, 0, 0], 'nod', 'flex', 1], [/^head$/, [0, 0, 1], 'nod', 'side', 1], [/^head$/, [0, 1, 0], 'nod', 'turn', 1], [UPPER, [1, 0, 0], 'neck', 'flex', 1], [UPPER, [1, 0, 0], 'head', 'flex', 1], [UPPER, [0, 0, 1], 'head', 'side', 1], [/^(pelvis|thigh|calf|foot|ball)/, [1, 0, 0], 'back', 'flex', -1], [SHIN, [1, 0, 0], 'knee_l', 'bend', 1], [/^ball_l$/, [1, 0, 0], 'toe_l', 'flex', 1], [HAND, [0, 0, 1], 'wrist_l', 'flex', -1], [HAND, [1, 0, 0], 'wrist_l', 'turn', -1], [/^index_0[23]_l$/, [0, 0, 1], 'index2_l', 'flex', -1], [SHOULDER, [0, 0, 1], 'collar_l', 'up', 1]])
          { const was = C.measure(C.still())[j][k]; for (let a = 5; a <= 40; a += 5) wrong = Math.max(wrong, Math.abs((C.measure(turn(C.still(), re, ax, a))[j][k] - was) * sign - a)); } return { wrong }; }],
      ['a jammed neck found', () => ({ missed: Bd.over(C.measure(turn(turn(turn(C.still(), /^head$/, [0, 1, 0], 64), /^head$/, [1, 0, 0], 38), /^head$/, [0, 0, 1], 25))).some(q => q.what === 'all') ? 0 : 1 })],
      ['a back twisted right round', settled(-150, 150, a => turn(C.still(), /^(neck_01|head|clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb|spine_0[23])/, [0, 1, 0], a), true)],
      ['an elbow that leaps', () => { const go = hop => Bd.leaps(Array.from({ length: 60 }, (_, i) => { const t = i / 60, at = C.place(turn(C.still(), /^(upperarm|lowerarm|hand)_l$/, [0, 0, 1], -40 * Math.sin(t * 5) - (hop && i > 30 ? 25 : 0))); return { t, at }; }), 60); const hops = go(true); return { missed: +(hops.length !== 1 || Math.abs(hops[0].t - 0.5) > 0.04) + go(false).length }; }],
      ['a landing on bent toes', () => { const fall = (deg, tip) => { const track = Array.from({ length: 40 }, (_, i) => { const t = i / 30, h = t < 0.6 ? 0 : t < 0.9 ? 0.45 * (1 - ((t - 0.6) / 0.3) ** 2) - 0.45 : -0.45, D = turn(turn(C.still(), /^ball_[lr]$/, [1, 0, 0], -deg), /^(foot|ball)_[lr]$/, [1, 0, 0], -tip), at = C.place(D); for (const n in at) at[n] = [at[n][0], at[n][1] + h, at[n][2]]; return { t, at, feet: C.feet(D, C.measure(D, at)) }; }); return Bd.landings(track, 30); }; const [flat] = fall(0, 0), [toes] = fall(60, 0), [heel] = fall(0, 40); return { missed: +(!flat || flat.toes > 5 || flat.tilt > 5) + +(!toes || Math.abs(toes.toes - 60) > 3) + +(!heel || Math.abs(heel.tilt - 40) > 3) + +(fall(0, 0).length !== 1) }; }],
      ['every break found', () => ({ missed: breaks.filter(([j, re, ax, deg]) => { const D = turn(C.still(), re, ax, deg), bad = Bd.over(C.measure(D, C.place(D))); return !bad.some(q => (j === 'finger' ? /^index/ : new RegExp(`^${j}`)).test(q.joint)); }).length })],
    ];
  },
  solid() {
    const S = J('solid'); class P { constructor(x, y, z) { this.v = [x, y, z]; } clone() { return new P(...this.v); } sub(o) { this.v = this.v.map((x, i) => x - o.v[i]); return this; } dot(o) { return this.v.reduce((s, x, i) => s + x * o.v[i], 0); } addScaledVector(o, k) { this.v = this.v.map((x, i) => x + k * o.v[i]); return this; } length() { return Math.sqrt(this.dot(this)); } }
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 * 2 - 1, any = () => new P(rnd(), rnd(), rnd());
    const searched = (a, b, c, d) => { let m = Infinity; for (let i = 0; i <= 60; i++) for (let j = 0; j <= 60; j++) m = Math.min(m, a.clone().addScaledVector(b.clone().sub(a), i / 60).sub(c.clone().addScaledVector(d.clone().sub(c), j / 60)).length()); return m; };
    const off = make => () => { let wide = 0; for (let i = 0; i < 40; i++) { const q = make(), is = S.between(...q).length(), least = searched(...q); wide = Math.max(wide, is - least, least - is - 0.03); } return { wide }; };
    return [['two arms any way round', off(() => [any(), any(), any(), any()])], ['two arms side by side', off(() => { const a = any(), b = any(), by = any(); return [a, b, a.clone().addScaledVector(by, 0.3), b.clone().addScaledVector(by, 0.3)]; })], ['an arm that is only a point', off(() => { const a = any(); return [a, a.clone(), any(), any()]; })]];
  },
  flow() {
    const F = J('flow'), io = k => k * k * (3 - 2 * k), sharp = f => { let m = 0; for (let t = 0.05; t < 3.95; t += 1 / 60) m = Math.max(m, Math.abs(f(t + 1 / 60) - 2 * f(t) + f(t - 1 / 60))); return m; };
    const eased = K => t => { let i = 0; while (i < K.length - 2 && t >= K[i + 1][0]) i++; const [a, p] = K[i], [b, q] = K[i + 1]; return p + (q - p) * io(Math.min(1, Math.max(0, (t - a) / (b - a)))); };
    const path = K => () => { const f = F.path(K); let over = 0; for (let t = 0; t <= 4; t += 0.01) { let i = 0; while (i < K.length - 2 && t >= K[i + 1][0]) i++; const lo = Math.min(K[i][1], K[i + 1][1]), hi = Math.max(K[i][1], K[i + 1][1]); over = Math.max(over, f(t) - hi, lo - f(t)); } return { over, key: Math.max(...K.map(([t, v]) => Math.abs(f(t) - v))), jolt: sharp(f) / sharp(eased(K)) }; };
    const level = (need, o = {}) => () => { const f = F.level(need, { from: 0, to: 4, give: 0.01, ...o }); let short = 0; for (let t = 0; t <= 4; t += 1 / 60) short = Math.max(short, need(t) - f(t) - 0.01); return { short, jolt: sharp(f) / sharp(need) }; };
    return [
      ['through four poses', path([[0, 0], [1, 40], [2.2, 90], [3, 110], [4, 180]])], ['there and back', path([[0, 0], [1, 60], [2, 20], [3, 20], [4, 90]])], ['a quick one between slow ones', path([[0, 0], [1.8, 10], [2.1, 80], [4, 95]])],
      ['a roll over corners', level(t => Math.max(...[[0.9, 0.3], [0.9, -0.3], [-0.9, 0.3], [-0.9, -0.3]].map(([x, y]) => -(x * Math.sin(t * 3) + y * Math.cos(t * 3)))))], ['hands and feet in turn', level(t => Math.abs(Math.sin(t * 4)) * 0.2)],
      ['steps, a ramp and a hill', () => { const g = F.ground([{ x: [-1, 1], z: [1, 2], y: 0.2 }, { x: [-1, 1], z: [1.5, 2], y: 0.4 }, { x: [-1, 1], z: [3, 5], y: [0, 0.5] }, (x, z) => z > 6 ? (z - 6) * 0.1 : 0]); return { off: Math.max(...[[0, 0, 0], [0, 1.2, 0.2], [0, 1.7, 0.4], [2, 1.7, 0], [0, 4, 0.25], [0, 8, 0.2]].map(([x, z, y]) => Math.abs(g.at(x, z) - y)), Math.abs(g.slope(0, 4)[1] - 0.25), Math.abs(g.slope(0, 8)[1] - 0.1), Math.abs(g.slope(0, 1.2)[1])) }; }],
    ];
  },
  face() {
    const F = J('face'), step = 1 / 60, line = L => { let t = 0.2; const sounds = L.map(([n, d]) => { const q = [t, t + d, n]; t += d; return q; }); return { seconds: t + 0.2, sounds, words: [[0.2, t, 'word', 1]] }; };
    const over = (f, to) => { let jolt = 0, past = 0, last = null; for (let t = 0; t < to; t += step) { const v = f(t), u = { ...v.units, breath: 5 * v.chest, nod: 3 * v.head, tip: 3 * v.side, shrug: v.shoulders }; for (const n in u) { if (!(n in v.units)) { if (last) jolt = Math.max(jolt, Math.abs(u[n] - last[n])); continue; } past = Math.max(past, u[n] - 1, -u[n]); if (last) jolt = Math.max(jolt, Math.abs(u[n] - (last[n] || 0))); } last = u; } return { past: Math.max(0, past - 1e-9), jolt }; };
    // the lips come together on every m, b and p, and the jaw drops between them
    const talk = L => () => { const q = line(L), f = t => F.talk(t, { sounds: q }); let parted = 0, still = 0, late = 0; for (const [a, b, n] of q.sounds) { const S = Array.from({ length: 9 }, (_, i) => f(a + (b - a) * i / 8)); if (/^[MBP]$/.test(n)) { const shut = S.map(v => v.shut || 0); parted = Math.max(parted, 1 - Math.max(...shut)); late = Math.max(late, Math.abs((shut.indexOf(Math.max(...shut)) / 8 - 0.5) * (b - a))); } if (/^A[AE]$/.test(n) && Math.max(...S.map(v => v.units.jawOpen || 0)) < 0.25) still++; } return { parted, still, late, ...over(f, q.seconds) }; };
    return [
      ['mama, baby, papa', talk([['M', 0.08], ['AA', 0.14], ['M', 0.07], ['AH', 0.1], ['B', 0.07], ['EY', 0.16], ['B', 0.06], ['IY', 0.12], ['P', 0.08], ['AA', 0.14], ['P', 0.08], ['AH', 0.12]])],
      ['said slowly', talk([['M', 0.16], ['AE', 0.3], ['P', 0.16], ['AA', 0.32], ['B', 0.15], ['OW', 0.34]])],
      ['a laugh', () => over(t => F.laugh(t, { from: 0.3, to: 7 }), 8)], ['crying', () => over(t => F.cry(t, { from: 0.3, to: 8 }), 9)], ['someone listening', () => over(t => F.listen(t, { from: 0.3, to: 6, seed: 2 }), 7)],
    ];
  },
};

// ---------- running ----------
const argv = process.argv.slice(2), table = argv.includes('--table'), only = argv.filter(a => !a.startsWith('--'));
for (const m of only) if (!CASES[m]) { console.error(`movecheck: no module "${m}" (${Object.keys(CASES).join(', ')})`); process.exit(2); }
const fmt = v => (Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(2).replace(/\.?0+$/, '') || '0');
let failed = 0, total = 0;
for (const mod of only.length ? only : Object.keys(CASES)) {
  const t0 = Date.now(), bad = [];
  let n = 0;
  for (const [name, fn] of CASES[mod]()) {
    n++;
    let r;
    try { r = fn(); } catch (e) { bad.push(`${name}: throws ${e.message}`); continue; }
    const nums = Object.entries(r || {}).filter(([k, v]) => typeof v === 'number' && k !== 'frames' && k !== 'arm');
    const limit = k => (LIMIT_IN[mod] && LIMIT_IN[mod][k]) ?? LIMIT[k];
    const over = nums.filter(([k, v]) => limit(k) != null && Math.abs(v) > limit(k));
    if (over.length) bad.push(`${name}: ${over.map(([k, v]) => `${k} ${fmt(v)} (limit ${limit(k)})`).join(', ')}`);
    if (table) console.log(`  ${mod.padEnd(8)} ${name.padEnd(30)} ${nums.filter(([, v]) => v).map(([k, v]) => `${k} ${fmt(v)}`).join('  ') || 'all 0'}`);
  }
  total += n; failed += bad.length;
  console.log(`${bad.length ? 'FAIL' : 'ok  '} ${mod.padEnd(8)} ${n} cases, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  for (const b of bad) console.log(`       ${b}`);
}
console.log(failed ? `${failed} of ${total} cases failed` : `all ${total} cases pass`);
process.exit(failed ? 1 : 0);
