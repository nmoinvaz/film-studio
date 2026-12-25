// Face: a face that talks, laughs, cries and watches things, over time, on a rigged three.js figure with the 52 ARKit face units. One
// expression held is a mask, and a mouth that only opens and shuts is a puppet's. Here the parts of a face come on one after
// another, the breath behind a laugh or a sob shakes the chest and shoulders too, and the eyes get to a thing before the head does.
//
//   const face = Face.create(THREE, rig);
//   const f = face.laugh(t, { from: 1, to: 4 });
//   ...pose the figure...; face.wear(f); face.watch(t, ball);
//
//   Face.create(THREE, rig)   rig needs bones, meshes, face(units), look(target, k) and gazeAt(target), as People gives them
//   talk(t, { from, to, track, sounds, fps: 30, k: 1, seed })   someone talking. track is what py/mouth.py makes of a voice, { open, round, wide }, for the
//     words of a real one. Without it the mouth goes through made-up syllables, about five a second, with its lips meeting now
//     and then, and stops for breath between phrases. The brows go up on the words that count, and the head nods with them
//     sounds is what py/lipsync.py makes of a recording and its words. Then the lips meet on every m, b and p, the lower one goes under the teeth
//     for f and v, they round before an oo, and the tongue goes up for an l and out for a th. Each sound leans on the ones next to it,
//     as a real mouth is always on its way to the next. gaze and nods come with the words the voice leans on
//   listen(t, { from, to, sounds, k: 1, seed })   someone hearing that said: a slight smile, and a nod just after the words that count
//   saying(sounds, t)  { sound, word } being said at t, or nulls, for a caption
//   laugh(t, { from, to, k: 1 })   a smile, then bursts of breath that shake the shoulders and die away, a gasp, and more
//   cry(t, { from, to, k: 1 })     the brows draw up in the middle, the lip trembles, then sobs, each let out in shakes and caught back in jerks
//     Each returns { units, chest, head, side, shoulders }: the face units, how far the chest folds, the head nods and tips in radians, and how
//     far the shoulders rise, 0 to 1. from and to are when it starts and stops, all the way through if left out
//   mix(a, b, k)       between two of them. k at 0 is a. blend(...) puts several on at once
//   wear(f, { body: 1 })   puts the face on, and the breath into the chest, neck and shoulders. Call it once the body is posed. With js/mouth.js
//     loaded the teeth stay behind lips that are shut
//   watch(t, target, { late: 0.16, share: 0.7, max: 0.5 })   the eyes on target(t), a point in the world at any time. They jump to what moves away
//     and the head comes round late seconds after, taking share of the turn. The lids go with the eyes, and shut for a moment on a big jump
//   blink(t, seed)     the lids at t, 0 to 1, a blink every two to five seconds
//   tears(scene, { side: 'l' })   tears that run from that eye down the skin, with set(k), k from 0 none to 1 at the jaw. Call it after wear
const Face = (function () {
  'use strict';
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), io = k => { k = clamp(k); return k * k * (3 - 2 * k); }, seg = (t, a, b) => clamp((t - a) / (b - a)), hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }, lerp = (a, b, k) => a + (b - a) * k;
  const noise = (t, s = 0) => { const i = Math.floor(t), u = io(t - i); return lerp(hash(i + 57 * s), hash(i + 1 + 57 * s), u) * 2 - 1; }, both = (n, v, w = v) => ({ [`${n}Left`]: v, [`${n}Right`]: w }), span = (t, from, to, a, b) => (from === undefined ? 1 : io(seg(t, from, from + a))) * (to === undefined ? 1 : 1 - io(seg(t, to - b, to)));
  const none = () => ({ units: {}, chest: 0, head: 0, side: 0, shoulders: 0 });
  const mix = (a, b, k) => { const r = none(); for (const n of ['shut', 'bite']) if (a[n] || b[n]) r[n] = lerp(a[n] || 0, b[n] || 0, k); if (a.tongue || b.tongue) { const n = { tip: 0, out: 0 }, p = a.tongue || n, q = b.tongue || n; r.tongue = { tip: lerp(p.tip, q.tip, k), out: lerp(p.out, q.out, k) }; } for (const n of new Set([...Object.keys(a.units), ...Object.keys(b.units)])) r.units[n] = lerp(a.units[n] || 0, b.units[n] || 0, k); for (const n of ['chest', 'head', 'side', 'shoulders']) r[n] = lerp(a[n], b[n], k); return r; };
  const blend = (...L) => { const r = none(); for (const q of L) { for (const n of ['shut', 'bite']) if (q[n]) r[n] = Math.max(r[n] || 0, q[n]); if (q.tongue) r.tongue = q.tongue; for (const [n, v] of Object.entries(q.units)) r.units[n] = clamp((r.units[n] || 0) + v); for (const n of ['chest', 'head', 'side', 'shoulders']) r[n] += q[n]; } return r; };

  // the shapes a mouth goes through as it speaks: how far the jaw drops, and what the lips do
  const SOUNDS = [['a', { jawOpen: 0.42, mouthLowerDown: 0.35, mouthUpperUp: 0.18, mouthStretch: 0.1 }], ['e', { jawOpen: 0.22, mouthStretch: 0.38, mouthLowerDown: 0.3, mouthUpperUp: 0.14, mouthSmile: 0.12 }], ['i', { jawOpen: 0.12, mouthStretch: 0.42, mouthLowerDown: 0.28, mouthUpperUp: 0.18, mouthSmile: 0.18 }], ['o', { jawOpen: 0.3, mouthFunnel: 0.55, mouthPucker: 0.12 }], ['u', { jawOpen: 0.14, mouthPucker: 0.55, mouthFunnel: 0.25 }], ['uh', { jawOpen: 0.26, mouthLowerDown: 0.22 }]];
  const SHUT = [{ jawOpen: 0.04, mouthClose: 0.05, mouthPress: 0.4, mouthRollLower: 0.25 }, { jawOpen: 0.08, mouthRollLower: 0.42, mouthUpperUp: 0.2 }, { jawOpen: 0.1, mouthLowerDown: 0.16, mouthStretch: 0.1 }, { jawOpen: 0.07, mouthShrugUpper: 0.15 }], PAIRED = /^mouth(LowerDown|UpperUp|Stretch|Smile|Press|Frown|Dimple)$|^cheekSquint$/;
  const spread = o => { const r = {}; for (const [n, v] of Object.entries(o)) if (PAIRED.test(n)) { r[`${n}Left`] = v; r[`${n}Right`] = v; } else r[n] = v; return r; }, S = SOUNDS.map(q => spread(q[1])), C = SHUT.map(spread);
  const weigh = L => { const r = {}; for (const [o, w] of L) for (const [n, v] of Object.entries(o)) r[n] = (r[n] || 0) + v * w; return r; };
  // what each sound asks of the lips, the jaw and the tongue, and how much it cares: [units, lips, jaw, tongue]. An l doesn't mind what the lips
  // do, so they are already round in 'blue'. shut is the lips together, tip and out the tongue's
  const SHAPES = { M: [{ jawOpen: 0.06, mouthPress: 0.22, mouthRollLower: 0.14, mouthRollUpper: 0.1, shut: 1 }, 7, 5, 0.1], B: [{ jawOpen: 0.06, mouthPress: 0.3, mouthRollLower: 0.18, mouthRollUpper: 0.12, shut: 1 }, 7, 5, 0.1], P: [{ jawOpen: 0.07, mouthPress: 0.32, mouthRollLower: 0.2, mouthRollUpper: 0.12, shut: 1 }, 7, 5, 0.1],
    F: [{ jawOpen: 0.05, mouthRollLower: 0.34, mouthUpperUp: 0.5, bite: 1 }, 9, 9, 0.1], V: [{ jawOpen: 0.05, mouthRollLower: 0.3, mouthUpperUp: 0.46, bite: 1 }, 9, 9, 0.1], TH: [{ jawOpen: 0.13, mouthLowerDown: 0.14, mouthUpperUp: 0.34, mouthStretch: 0.08, tip: 0.3, out: 1 }, 1.2, 1.6, 5], DH: [{ jawOpen: 0.12, mouthLowerDown: 0.12, mouthUpperUp: 0.28, tip: 0.3, out: 0.8 }, 0.9, 1.3, 4],
    T: [{ jawOpen: 0.09, mouthLowerDown: 0.18, mouthUpperUp: 0.1, mouthStretch: 0.1, tip: 0.9 }, 0.5, 1.3, 3], D: [{ jawOpen: 0.1, mouthLowerDown: 0.18, mouthUpperUp: 0.1, mouthStretch: 0.1, tip: 0.9 }, 0.5, 1.2, 3], N: [{ jawOpen: 0.1, mouthLowerDown: 0.15, mouthStretch: 0.08, tip: 0.9 }, 0.4, 1, 3], L: [{ jawOpen: 0.2, mouthLowerDown: 0.2, mouthUpperUp: 0.1, tip: 1 }, 0.4, 1, 5],
    S: [{ jawOpen: 0.035, mouthStretch: 0.26, mouthLowerDown: 0.32, mouthUpperUp: 0.2, mouthSmile: 0.1, tip: 0.4 }, 1.1, 3.4, 1], Z: [{ jawOpen: 0.04, mouthStretch: 0.24, mouthLowerDown: 0.3, mouthUpperUp: 0.18, mouthSmile: 0.1, tip: 0.4 }, 1, 3, 1], SH: [{ jawOpen: 0.05, mouthFunnel: 0.62, mouthPucker: 0.12, mouthLowerDown: 0.22, mouthUpperUp: 0.18, tip: 0.3 }, 3, 3, 1],
    R: [{ jawOpen: 0.12, mouthFunnel: 0.3, mouthPucker: 0.32 }, 1.8, 1, 0.5], ER: [{ jawOpen: 0.15, mouthFunnel: 0.34, mouthPucker: 0.22, mouthLowerDown: 0.12 }, 1.6, 1.1, 0.5], W: [{ jawOpen: 0.07, mouthPucker: 0.85, mouthFunnel: 0.15 }, 5, 1.6, 0.2], Y: [{ jawOpen: 0.1, mouthStretch: 0.24, mouthLowerDown: 0.18, mouthSmile: 0.12 }, 0.6, 0.9, 0.5], K: [{ jawOpen: 0.14, mouthLowerDown: 0.14, mouthUpperUp: 0.06 }, 0.3, 0.7, 0.5], HH: [{ jawOpen: 0.2, mouthLowerDown: 0.12 }, 0.15, 0.3, 0.2],
    AA: [{ jawOpen: 0.62, mouthLowerDown: 0.12, mouthUpperUp: 0.3 }, 1.8, 2.6, 0.6], AH: [{ jawOpen: 0.36, mouthLowerDown: 0.1, mouthUpperUp: 0.24 }, 1.3, 1.7, 0.6], AE: [{ jawOpen: 0.46, mouthStretch: 0.3, mouthLowerDown: 0.16, mouthUpperUp: 0.36, mouthSmile: 0.08 }, 1.4, 1.6, 0.6], EH: [{ jawOpen: 0.4, mouthStretch: 0.28, mouthLowerDown: 0.14, mouthUpperUp: 0.3, mouthSmile: 0.08 }, 1.6, 2.2, 0.6], IH: [{ jawOpen: 0.2, mouthStretch: 0.26, mouthLowerDown: 0.14, mouthUpperUp: 0.28, mouthSmile: 0.1 }, 1.5, 1.7, 0.6],
    IY: [{ jawOpen: 0.12, mouthStretch: 0.42, mouthLowerDown: 0.2, mouthUpperUp: 0.34, mouthSmile: 0.26 }, 1.7, 1.5, 0.6], AO: [{ jawOpen: 0.42, mouthFunnel: 0.52, mouthPucker: 0.1 }, 2, 1.6, 0.6], OO: [{ jawOpen: 0.22, mouthFunnel: 0.42, mouthPucker: 0.5 }, 2.6, 1.4, 0.6], UW: [{ jawOpen: 0.08, mouthPucker: 0.9, mouthFunnel: 0.22 }, 3.4, 1.6, 0.6], UH: [{ jawOpen: 0.18, mouthFunnel: 0.4, mouthPucker: 0.18 }, 1.5, 1.2, 0.6], rest: [{ jawOpen: 0.02 }, 0.8, 0.8, 0.5] };
  Object.assign(SHAPES, { ZH: SHAPES.SH, CH: SHAPES.SH, JH: SHAPES.SH, G: SHAPES.K, NG: SHAPES.K }); const GLIDES = { AY: ['AA', 'IY'], EY: ['EH', 'IY'], AW: ['AA', 'OO'], OW: ['AO', 'OO'], OY: ['AO', 'IY'] }, group = n => n === 'jawOpen' || n === 'bite' ? 1 : n === 'tip' || n === 'out' ? 2 : 0;
  const plans = new Map(); function plan(line) {
    if (plans.has(line)) return plans.get(line); const L = [], P = []; let last = null; const rest = (a, b) => { if (b - a > 0.09) L.push({ a, b, n: 'rest' }); };
    for (const [a, b, n] of line.sounds) { rest(last ?? a - 1, a); if (GLIDES[n]) { const m = a + 0.52 * (b - a); L.push({ a, b: m, n: GLIDES[n][0] }, { a: m, b, n: GLIDES[n][1], w: 0.8 }); } else L.push({ a, b, n }); last = b; } rest(last, last + 1);
    // the lips are there before the sound is, and round ones set out early
    for (const q of L) { const [u, lips, jaw, tongue] = SHAPES[q.n] || SHAPES.K, early = q.n === 'rest' ? 0 : 0.025; P.push({ c: (q.a + q.b) / 2 - early, h: (q.b - q.a) / 2, u: spread(u), by: [lips, jaw, tongue].map(v => v * (q.w || 1)), round: (u.mouthPucker || 0) + (u.mouthFunnel || 0) > 0.5, n: q.n, a: q.a, b: q.b }); }
    plans.set(line, P); return P;
  }
  const saying = (line, t) => ({ sound: (line.sounds.find(q => t >= q[0] && t < q[1]) || [])[2] || null, word: (line.words.find(q => t >= q[0] && t < q[1]) || [])[2] || null });
  function sayAt(line, t) {
    const P = plan(line), sum = [{}, {}, {}], tot = [1e-3, 1e-3, 1e-3]; let shut = 0;
    for (const q of P) { const d = Math.abs(t - q.c) - 0.7 * q.h; if (d > 0.45) continue; const reach = [q.round && t < q.c ? 0.07 : 0.04, 0.045, 0.035]; for (let g = 0; g < 3; g++) { const w = q.by[g] * Math.exp(-Math.max(0, d) / reach[g]); tot[g] += w; for (const n in q.u) if (group(n) === g && n !== 'shut') sum[g][n] = (sum[g][n] || 0) + w * q.u[n]; } if (q.u.shut) shut = Math.max(shut, 1 - io((Math.abs(t - (q.a + q.b) / 2 + 0.01) - Math.max(0.018, q.h * 0.75)) / 0.06)); else if (q.n === 'rest') shut = Math.max(shut, io((t - q.a - 0.06) / 0.16) * (1 - io((t - q.b + 0.16) / 0.12))); }
    const u = {}; for (let g = 0; g < 3; g++) for (const n in sum[g]) u[n] = sum[g][n] / tot[g]; const { tip = 0, out = 0, bite = 0, ...units } = u; // round lips aren't drawn back as well
    const loose = 1 - 0.85 * clamp((units.mouthPucker || 0) + (units.mouthFunnel || 0)); for (const n in units) if (/^mouth(LowerDown|UpperUp|Stretch|Smile)/.test(n)) units[n] *= loose; // a pucker on an open jaw folds the lower lip, so there it opens into an oh
    { const p = units.mouthPucker || 0, k = 0.92 * clamp(((units.jawOpen || 0) - 0.09) / 0.2); units.mouthPucker = p * (1 - k); units.mouthFunnel = (units.mouthFunnel || 0) + 0.45 * p * k; }
    return { units, shut, bite, tongue: { tip, out: out * (1 - clamp(((units.jawOpen || 0) - 0.16) / 0.16)) } };
  }
  // the phrases: two or three seconds of talk, then a breath. A syllable is a consonant and a vowel
  function talk(t, { from, to, track = null, sounds = null, fps = 30, k = 1, seed = 1 } = {}) {
    const on = span(t, from, to, 0.15, 0.25) * k, r = none(), t0 = t - (from || 0);
    if (sounds) {
      const q = sayAt(sounds, t0); r.units = { ...q.units }; r.shut = 1 - (1 - q.shut) * on; r.bite = q.bite * on; r.tongue = { tip: q.tongue.tip * on, out: q.tongue.out * on };
      // the brows and the head go with the words the voice leans on, a little ahead of them
      let beat = 0; for (const [a, b, , w] of sounds.words) if (w > 0.45) beat = Math.max(beat, w * Math.exp(-(((t0 - (a + 0.4 * (b - a)) + 0.04) / Math.max(0.12, 0.45 * (b - a))) ** 2)));
      r.units.browInnerUp = 0.08 + 0.22 * beat; for (const s of ['Left', 'Right']) { r.units[`browOuterUp${s}`] = 0.06 + 0.24 * beat; r.units[`mouthSmile${s}`] = (r.units[`mouthSmile${s}`] || 0) + 0.08; r.units[`cheekSquint${s}`] = 0.12 * beat; } r.head = 0.08 * beat + 0.02 * noise(t0 * 1.1, seed); r.side = 0.05 * noise(t0 * 0.7, seed + 9);
    } else if (track) { const x = clamp((t0 + 1 / 30) * fps, 0, track.open.length - 1.001), i = Math.floor(x), u = x - i, at = n => lerp(track[n][i], track[n][i + 1], u) / (Math.max(...track[n]) > 2 ? 99 : 1), o = at('open'), rd = at('round'), w = at('wide'); r.units = weigh([[S[0], o * (1 - 0.6 * rd)], [S[3], o * rd + 0.3 * rd * io(o * 4)], [S[1], 0.6 * w * io(o * 4)], [C[0], 0.6 * (1 - io(o * 8))]]); r.head = 0.05 * o; }
    else {
      const each = 2.7, p = Math.floor(t0 / each), u = t0 / each - p, talks = 0.72 + 0.16 * hash(p + seed), say = u < talks ? io(u * each / 0.1) * io((talks - u) * each / 0.14) : 0, s = t0 * 4.9 + 0.22 * noise(t0 * 2.2, seed + 3), i = Math.floor(s), v = s - i, a = S[Math.floor(hash(i + 31 * seed) * S.length)], m = v < 0.5 ? i : i + 1, c = C[Math.floor(hash(m * 3 + 7 * seed) ** 0.8 * C.length)], loud = 0.7 + 0.45 * hash(i + 11 * seed), hit = hash(Math.floor(s / 3) + 5 * seed) > 0.45 ? 1 : 0.3;
      const open = io(v / 0.42) * (1 - io((v - 0.62) / 0.38)); r.units = weigh([[c, (1 - open) * say], [a, open * say * loud]]); const beat = Math.sin(Math.PI * clamp((s / 3) % 1)) * hit * say;
      Object.assign(r.units, { browInnerUp: (0.12 + 0.3 * beat) * (0.4 + 0.6 * say), ...both('browOuterUp', 0.1 + 0.28 * beat * (0.6 + 0.4 * noise(t0, seed)), 0.1 + 0.28 * beat) }); for (const q of ['Left', 'Right']) r.units[`mouthSmile${q}`] = (r.units[`mouthSmile${q}`] || 0) + 0.14; r.head = 0.075 * beat + 0.02 * noise(t0 * 1.3, seed); r.side = 0.05 * noise(t0 * 0.8, seed + 9); r.chest = -0.02 * Math.sin(Math.PI * clamp((u - talks) / (1 - talks)));
    }
    for (const n in r.units) r.units[n] = clamp(r.units[n] * on); for (const n of ['chest', 'head', 'side']) r[n] *= on; return r;
  }
  function listen(t, { from, to, sounds = null, k = 1, seed = 1 } = {}) {
    const on = span(t, from, to, 0.3, 0.3) * k, t0 = t - (from || 0), r = none(); let nod = 0; if (sounds) for (const [, b, , w] of sounds.words) if (w > 0.5) { const d = t0 - b - 0.22; if (d > -0.2 && d < 0.5) nod = Math.max(nod, w * Math.sin(Math.PI * clamp((d + 0.2) / 0.7)) ** 2); }
    r.units = { ...both('mouthSmile', (0.2 + 0.08 * noise(t0 * 0.7, seed)) * on, (0.2 + 0.08 * noise(t0 * 0.7, seed + 2)) * on), browInnerUp: (0.1 + 0.15 * nod) * on, ...both('browOuterUp', 0.14 * nod * on), ...both('cheekSquint', 0.12 * on) }; r.shut = on; r.head = (0.11 * nod + 0.015 * noise(t0, seed)) * on; r.side = (0.05 + 0.04 * noise(t0 * 0.5, seed + 5)) * on; return r;
  }
  function laugh(t, { from, to, k = 1, seed = 1 } = {}) {
    const on = span(t, from, to, 0.35, 0.8) * k, t0 = t - (from || 0), each = 2.15, p = Math.floor(t0 / each), u = (t0 / each - p) * each, out = 1.35 + 0.25 * hash(p + seed), fade = Math.exp(-u / 1.1), ha = u < out ? Math.max(0, Math.sin(2 * Math.PI * (4.6 - 0.5 * u) * u)) ** 0.8 * fade * io(u / 0.2) : 0, gasp = Math.sin(Math.PI * seg(u, out, each)) ** 1.5, full = 0.55 + 0.45 * fade, swell = u < out ? lerp(0.5, full, io(u / 0.12)) : lerp(full, 0.5, io((u - out) / 0.25)), r = none();
    r.units = { jawOpen: (0.34 * swell + 0.3 * ha + 0.2 * gasp) * on, ...both('mouthSmile', (0.74 + 0.26 * swell) * on), ...both('mouthStretch', 0.16 * swell * on), ...both('mouthUpperUp', 0.34 * swell * on), ...both('mouthLowerDown', (0.22 * swell + 0.18 * ha) * on), ...both('cheekSquint', (0.45 + 0.4 * swell) * on), ...both('eyeSquint', (0.35 + 0.4 * swell) * on), ...both('eyeBlink', 0.3 * io(swell * 1.6 - 0.7) * on), ...both('mouthDimple', 0.25 * on), ...both('browOuterUp', 0.2 * swell * on), browInnerUp: 0.18 * swell * on, ...both('noseSneer', 0.14 * swell * on) };
    r.shoulders = (0.42 * ha + 0.35 * gasp) * on; r.chest = (0.1 * (1 - fade) * (1 - io((u - out) / (each - out))) + 0.035 * ha - 0.05 * gasp) * on; r.head = (-0.16 * swell + 0.07 * ha + 0.05) * on; r.side = 0.06 * noise(t0 * 0.6, seed) * on; return r;
  }
  function cry(t, { from, to, k = 1, seed = 1 } = {}) {
    const on = span(t, from, to, 1.2, 1.0) * k, t0 = t - (from || 0), each = 2.6, p = Math.floor(t0 / each), u = (t0 / each - p) * each, big = 0.75 + 0.35 * hash(p + seed), out = u < 1.5 ? io(u / 0.25) * (1 - io((u - 1.0) / 0.5)) : 0, shake = out * Math.max(0, Math.sin(2 * Math.PI * 3.6 * u)), jerk = [1.6, 1.88, 2.16].reduce((v, a) => v + Math.exp(-(((u - a) / 0.07) ** 2)), 0) * big, lip = 0.5 + 0.5 * Math.sin(2 * Math.PI * 7.3 * t0) * (0.6 + 0.4 * noise(t0 * 3, seed)), sob = out * big, r = none();
    r.units = { browInnerUp: 0.85 * on, ...both('browDown', 0.3 * sob * on), ...both('eyeSquint', (0.3 + 0.5 * sob) * on), ...both('eyeBlink', (0.28 + 0.62 * io(sob * 1.3)) * on), ...both('cheekSquint', (0.15 + 0.45 * sob) * on), ...both('mouthFrown', (0.45 + 0.25 * sob) * on), mouthShrugLower: (0.3 + 0.22 * lip) * (1 - 0.6 * sob) * on, mouthRollLower: 0.1 * lip * on, ...both('mouthStretch', 0.5 * sob * on), ...both('mouthLowerDown', (0.18 * sob + 0.05 * lip) * on), ...both('mouthUpperUp', 0.16 * sob * on), ...both('noseSneer', 0.3 * sob * on), jawOpen: (0.2 * sob + 0.06 * jerk) * on };
    r.shoulders = (0.45 * jerk + 0.18 * shake + 0.2 * sob) * on; r.chest = (0.12 + 0.07 * sob + 0.025 * shake - 0.05 * jerk) * on; r.head = (0.2 + 0.08 * sob - 0.045 * jerk + 0.02 * shake) * on; r.side = 0.08 * on; return r;
  }
  const blink = (t, seed = 0) => { let v = 0; const i = Math.floor(t / 3.4); for (let j = i - 1; j <= i + 1; j++) { const a = (j + 0.15 + 0.7 * hash(j + 17 * seed)) * 3.4, d = t - a; if (d > 0 && d < 0.26) v = Math.max(v, d < 0.08 ? io(d / 0.08) : 1 - io((d - 0.1) / 0.16)); } return v; };

  function create(THREE, rig) {
    const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), B = rig.bones, wp = n => B[n].getWorldPosition(V()), wq = n => B[n].getWorldQuaternion(Q()); rig.reset(); const rest = Object.fromEntries(['head', 'spine_03'].map(n => [n, wq(n).invert().multiply(rig.root.getWorldQuaternion(Q()))])), side = V(1, 0, 0), fore = V(0, 0, 1), lashes = Object.keys(rig.meshes).filter(k => /lash/.test(k)).map(k => rig.meshes[k]);
    const own = n => wq(n).multiply(rest[n]), turn = (n, ax, a) => { const b = B[n]; b.quaternion.copy(b.parent.getWorldQuaternion(Q()).invert().multiply(Q().setFromAxisAngle(ax, a)).multiply(b.getWorldQuaternion(Q()))); b.updateMatrixWorld(true); }; const units = {}, mouth = typeof Mouth !== 'undefined' ? Mouth.create(THREE, rig) : null;
    function wear(f, { body = 1, lids = null, t = null, seed = 0 } = {}) {
      const u = { ...f.units }; if (t !== null) for (const s of ['Left', 'Right']) u[`eyeBlink${s}`] = Math.max(u[`eyeBlink${s}`] || 0, blink(t, seed)); if (lids) for (const s of ['Left', 'Right']) u[`eyeBlink${s}`] = Math.max(u[`eyeBlink${s}`] || 0, lids);
      for (const n in units) if (!(n in u)) u[n] = 0; Object.assign(units, u); if (mouth && f.bite) { const { mouthUpperUpLeft, mouthUpperUpRight, ...low } = u; u.mouthClose = Math.max(u.mouthClose || 0, mouth.seal(low) * f.bite); } if (mouth && f.shut) u.mouthClose = Math.max(u.mouthClose || 0, mouth.seal(u) * f.shut);
      // both squints at once press the lower lid into the eye
      for (const s of ['Left', 'Right']) { const a = `cheekSquint${s}`, b = `eyeSquint${s}`, w = 0.85 / Math.max(0.85, (u[a] || 0) + (u[b] || 0)); if (w < 1) { u[a] *= w; u[b] *= w; } }
      rig.face(u); if (mouth) mouth.inner(u, f.tongue); for (const m of lashes) m.visible = (u.eyeBlinkLeft || 0) < 0.45;
      if (!body) return; const q = own('spine_03'), x = side.clone().applyQuaternion(q);
      for (const n of ['spine_01', 'spine_02', 'spine_03']) if (B[n]) turn(n, x, f.chest * body / 3); const z = fore.clone().applyQuaternion(own('spine_03')); for (const [s, k] of [['l', 1], ['r', -1]]) turn(`clavicle_${s}`, z, 0.16 * k * f.shoulders * body);
      const h = own('head'), hx = side.clone().applyQuaternion(h), hz = fore.clone().applyQuaternion(h); for (const [n, k] of [['neck_01', 0.45], ['head', 0.55]]) { turn(n, hx, k * f.head * body); turn(n, hz, k * f.side * body); }
    }
    // where the eyes are at t: they hold still until the target has moved off, jump to it, and hold again. Slow things they follow
    function watch(t, target, { late = 0.16, share = 0.7, max = 0.5, k = 1 } = {}) {
      const w = [0, 0.05, 0.1, 0.15, 0.2, 0.25], slow = V(); let sum = 0; for (const d of w) { const g = Math.exp(-(((d - 0.1) / 0.09) ** 2)); slow.addScaledVector(target(t - late - d), g); sum += g; } slow.multiplyScalar(1 / sum); const now = target(t - 0.07);
      rig.look(slow, k * share); const e = wp('head').addScaledVector(V(0, 1, 0).applyQuaternion(own('head')), 0.09), q = own('head').invert(), v = now.clone().sub(e).applyQuaternion(q).normalize(), was = target(t - 0.2).sub(e).applyQuaternion(q).normalize(), up = Math.asin(clamp(v.y, -1, 1)), jump = v.angleTo(was);
      rig.gazeAt(now); const down = clamp(-up / 0.6), high = clamp(up / 0.6), L = { ...both('eyeLookDown', 0.75 * down), ...both('eyeLookUp', 0.7 * high), ...both('eyeWide', 0.18 * high) }; Object.assign(units, L); rig.face(L); void max; return { yaw: Math.atan2(v.x, v.z), up, jump };
    }
    function tears(scene, { side: s = 'l', size = 0.0024 } = {}) {
      const mesh = Object.values(rig.meshes).find(m => m.morphTargetDictionary && m.geometry.attributes.position.count > 3000), n = mesh.geometry.attributes.position.count, at = i => mesh.getVertexPosition(i, V()).applyMatrix4(mesh.matrixWorld); rig.reset(); rig.root.updateMatrixWorld(true); mesh.skeleton.update();
      const eye = (rig.eyes && rig.eyes[s] ? rig.eyes[s].getWorldPosition(V()) : wp('head').add(V(s === 'l' ? 0.031 : -0.031, 0.08, 0.09))), all = []; for (let i = 0; i < n; i++) { const p = at(i); if (p.z > eye.z - 0.03 && p.y < eye.y + 0.01 && p.y > eye.y - 0.12 && Math.abs(p.x - eye.x) < 0.03) all.push([i, p]); }
      const path = []; for (let y = 0.012; y <= 0.1; y += 0.007) { const g = V(eye.x * (1 + 0.12 * Math.sin(y * 40)), eye.y - y, eye.z + 0.02), L = all.map(([i, p]) => [i, Math.hypot(p.x - g.x, p.y - g.y) - 0.35 * (p.z - eye.z)]).sort((a, b) => a[1] - b[1]); if (L.length && !path.includes(L[0][0])) path.push(L[0][0]); }
      const mat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.02, transparent: true, opacity: 0.34, clearcoat: 1, specularIntensity: 1 }), g = new THREE.Group(), drop = new THREE.Mesh(new THREE.SphereGeometry(size, 14, 10), mat), trail = new THREE.Mesh(new THREE.BufferGeometry(), mat.clone()); trail.material.opacity = 0.16; g.add(drop, trail); g.traverse(q => { q.frustumCulled = false; }); scene.add(g);
      const set = k => { g.visible = k > 0.01 && rig.root.visible; if (!g.visible) return g; mesh.updateMatrixWorld(true); mesh.skeleton.update(); const P = path.map(at), out = fore.clone().applyQuaternion(own('head')), C = new THREE.CatmullRomCurve3(P.map(p => p.addScaledVector(out, 0.0004))), u = clamp(k), head = C.getPoint(u); drop.position.copy(head); drop.scale.set(1, 1.5, 0.7); drop.quaternion.copy(own('head')); const cut = []; for (let i = 0; i <= 18; i++) cut.push(C.getPoint(u * i / 18)); trail.geometry.dispose(); trail.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cut), 24, size * 0.36, 6); return g; };
      return { group: g, set, path };
    }
    return { talk, listen, laugh, cry, mix, blend, blink, wear, watch, tears, none, saying, mouth };
  }
  return { create, talk, listen, laugh, cry, mix, blend, blink, none, saying };
})();
if (typeof module !== 'undefined') module.exports = Face;
