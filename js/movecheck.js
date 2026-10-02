#!/usr/bin/env node
// movecheck: runs every movement module's own check over its presets and fails when a figure misses its contacts.
//
//   node js/movecheck.js                 every module: walk, stand, seat, handle, throw, gesture, pair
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
  // a hand or forearm laid on the body; a man's sleeve overlaps his coat's edge by about 1 at rest
  sunk: 1.5,
  over: 1,
};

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
  pair() {
    const P = J('pair');
    return P.KINDS.flatMap(k => [['man', 'woman'], ['man', 'child'], ['woman', 'man']]
      .filter(([, b]) => k !== 'carry' || b === 'child')
      .map(([a, b]) => [`${k}, ${a} and ${b}`, () => P.check(P.plan(k, { a, b, start: 0, meet: 1, release: 3, end: 4 }))]));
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
    const over = nums.filter(([k, v]) => LIMIT[k] != null && Math.abs(v) > LIMIT[k]);
    if (over.length) bad.push(`${name}: ${over.map(([k, v]) => `${k} ${fmt(v)} (limit ${LIMIT[k]})`).join(', ')}`);
    if (table) console.log(`  ${mod.padEnd(8)} ${name.padEnd(30)} ${nums.filter(([, v]) => v).map(([k, v]) => `${k} ${fmt(v)}`).join('  ') || 'all 0'}`);
  }
  total += n; failed += bad.length;
  console.log(`${bad.length ? 'FAIL' : 'ok  '} ${mod.padEnd(8)} ${n} cases, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  for (const b of bad) console.log(`       ${b}`);
}
console.log(failed ? `${failed} of ${total} cases failed` : `all ${total} cases pass`);
process.exit(failed ? 1 : 0);
