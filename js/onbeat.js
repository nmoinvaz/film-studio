// OnBeat: recorded dances locked to a song, and moves made by hand, on a rigged three.js figure. js/dance.js poses drawn figures from keys; this takes
// a real dancer's recording (py/mocap.py) and the moments its movement lands (py/onbeat.py), and dances it to the count.
//
//   const O = OnBeat.create(JSON.parse(CLIPS), { bpm: 130 });
//   const dancer = O.dancer(THREE, rig, Mocap.create(THREE, rig, JSON.parse(CLIPS)));
//   const f = dancer.frame('kick', beat - 64, { from: 3.2, beats: 16 });      // the passage from 3.2 s, 16 beats long, going round
//   dancer.wear(f, { at: [0, 0, 0], yaw: 0.4 });                              // resets, places and poses the rig, feet on the floor
//
//   at(name, beat, o)    the second of the recording for a beat of the song, so each landing falls on a beat however fast the
//                        dancer really was
//                        from    the second the passage starts at, moved to its nearest landing
//                        beats   how many beats of the song before it goes round. Without it, it runs on and holds its end.
//                        every   beats of the song to one landing: 1, 2 or 0.5. The one nearest its real speed unless given.
//                        hit     0 to 1, how hard each landing is hit: the movement rushes to it and hangs there (0.35)
//                        back    true runs there and back again in place of jumping to the start
//   check(name, o)       how well a passage keeps the count: late, the furthest a landing falls from its beat in ms, back, how
//                        far it ever runs backwards in ms, and fastest, its top speed against the recording's own
//   info(name, o)        what at() would do: { every, rate, landings }, rate being its speed against the recording's own
//   clips                the clips' names
//   dancer(THREE, rig, mocap)   rig as js/mocap.js takes it, with step(side, ankle, pole) for the feet. It has
//     frame(name, beat, o)      a pose of the dance. o takes all of at()'s, and mirror, and
//                        stay    0 to 1, how much of the dancer's wandering is taken out, to dance on one spot (1)
//                        big     how far each move is pushed past the recording's, 0 as it was, 0.3 broad, 1 wild
//                        join    beats over which the end of the passage melts into its start as it goes round (0.75)
//     mix(a, b, k)              between two of them, to pass from one dance to the next, best where both face much the same way
//     check(name, o)            the furthest a planted foot slides, in cm, and the most any wrist or foot moves in a 24th
//                               of a beat, over the whole passage and over the join where it goes round
//     wear(frame, { at, yaw, pin, tilt, floor })   poses the rig. A foot that is down is held where it came down, by pin, 0
//                               to 1 (1). tilt is a quaternion that turns the whole body about its hips, to swim or to fly.
//                               floor is for hands, heads and backs on the floor, as in a breakdance: it stands the figure on
//                               whatever is lowest and holds the hips over at, by floor, 0 to 1 (true is 0.85). Give pin 0
//     move(m, beat, o)          a frame of a move made by hand, for a dance nobody has recorded. It mixes with frame()'s. o is
//                        snap    beats a pose takes to reach the next, arriving on the beat (0.5)
//                        over    how far it runs past and settles (0.35)
//                        big, mirror, bounce    broader, from the other side, and the dip of the knees between beats (0.035)
//                        stay    true to dance a move that travels on the spot
//     phrase(moves, beat, o)    made moves one after another and round again, each for its own beats, and each coming in over the
//                               last `melt` beats of the one before (0.5). o is move's too, and a move may say `ahead`, the
//                               beat of it that falls on the first of the phrase
//   OnBeat.pinned(pairs, beat, hang)   the second of a recording for a beat, from [beat, second] pairs, for a recording with no
//                        count of its own, such as a breakdancer's. It hangs on each pair by hang, 0 to 1 (0.35)
//   OnBeat.whirl(u, o)   how far round a spin has gone, in radians, at u from 0 to 1: a wind-up the other way, once round, and a
//                        little past before it settles. Add it to wear's yaw, with the foot stood on under the body. o is
//                        turns (1), negative to go the other way, wind and past, as shares of a turn (0.06, 0.03)
//   OnBeat.flip(u, o)    a somersault in the air at u from 0, leaving the floor, to 1, landing: { turn, up }. turn is radians about the
//                        axis across the body, to give wear as tilt, and up how high to lift at. It turns fastest in the
//                        middle, while he's tucked. o is turns (-1, backward; 1 forward) and high, in metres (0.5)
//   OnBeat.fits(m)       what is wrong with a made move's keys: reach, how far a hand is asked past its arm's length, leg, how
//                        far a foot is past its leg's in hip heights, and order, how many keys are out of order or both grab
//
//   A made move is { beats, keys: [{ at, ... }], all, both, travel }. all holds for every key. both goes on to do it all again
//   from the other side, and travel is how far it walks each time round, in hip heights. A key holds, from `at` on:
//     hip            [side, up, forward] in hip heights from standing. Positive side is the dancer's left
//     turn, chest, head   [yaw, pitch, roll] in degrees. The head stays level against the body, then turns as asked
//     l, r           each hand from its own shoulder in arm lengths, [out, up, forward], or 'grab' to hold the other wrist
//     le, re, ln, rn, lh, rh   which way its elbow and its palm face, and its shape: loose, open, flat, fist, grab or point
//     lf, rf         each foot, [out, up, forward] in hip heights from between the feet. It lifts by itself to step
//     lt, rt, lp, rp   [toes out, heel up] in degrees, and which way its knee goes
//     snap           this key's own snap
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.OnBeat = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const mod = (a, n) => ((a % n) + n) % n, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), io = u => { u = clamp(u); return u * u * (3 - 2 * u); };
  // how a made move's dancer stands wherever a key says nothing
  const REST = { hip: [0, -0.03, 0], turn: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], l: [0.2, -0.92, 0.12], r: [0.2, -0.92, 0.12], le: [0.5, -0.3, -0.8], re: [0.5, -0.3, -0.8], lf: [0.13, 0, 0], rf: [0.13, 0, 0], lt: [12, 0], rt: [12, 0], lp: null, rp: null, lh: 'loose', rh: 'loose' };
  function fits(m) {
    const out = { reach: 0, leg: 0, order: 0 }; let last = -1;
    for (const key of m.keys) {
      const k = { ...REST, ...m.all, ...key }; if (!(key.at > last) || key.at >= m.beats || (k.l === 'grab' && k.r === 'grab')) out.order++; last = key.at;
      for (const x of 'lr') {
        if (k[x] !== 'grab') out.reach = Math.max(out.reach, Math.hypot(...k[x]) - 1);
        const side = x === 'l' ? 1 : -1, f = k[`${x}f`], lift = 0.13 * Math.sin(Math.max(0, k[`${x}t`][1]) * Math.PI / 180);
        out.leg = Math.max(out.leg, Math.hypot(side * (f[0] - 0.1) - k.hip[0], 0.98 + k.hip[1] - 0.08 - f[1] - lift, k.hip[2] - f[2]) - 0.92);
      }
    }
    return out;
  }
  function whirl(u, { turns = 1, wind = 0.06, past = 0.03 } = {}) {
    if (u <= 0 || u >= 1) return 0; const s = Math.sign(turns), e = io((u - 0.16) / 0.7), a = -wind * Math.sin(Math.PI * clamp(u / 0.3)) * (1 - e), b = past * Math.sin(Math.PI * clamp((u - 0.8) / 0.2)) * e; return Math.PI * 2 * (turns * e + s * (a + b));
  }
  function flip(u, { turns = -1, high = 0.5 } = {}) {
    const v = clamp(u); return { turn: Math.PI * 2 * turns * (v - 0.55 * Math.sin(2 * Math.PI * v) / (2 * Math.PI)), up: 4 * high * v * (1 - v) };
  }
  function pinned(pairs, beat, hang = 0.35) {
    let i = 0; while (i < pairs.length - 2 && beat >= pairs[i + 1][0]) i++; const [b0, s0] = pairs[i], [b1, s1] = pairs[i + 1], u = clamp((beat - b0) / (b1 - b0)); return s0 + (s1 - s0) * (u - hang * Math.sin(2 * Math.PI * u) / (2 * Math.PI));
  }
  // how far each joint is from the skin beneath it, in metres on a grown man, whichever way up he is
  const SKIN = { hand_l: 0.05, hand_r: 0.05, middle_01_l: 0.03, middle_01_r: 0.03, foot_l: 0.09, foot_r: 0.09, ball_l: 0.03, ball_r: 0.03, head: -0.12, pelvis: 0.13, spine_02: 0.13, calf_l: 0.06, calf_r: 0.06 };
  function create(data, { bpm = 120 } = {}) {
    const CL = data.clips, spb = 60 / bpm;
    function plan(name, { from = 0, every = 0 } = {}) {
      const c = CL[name]; if (!c) throw new Error(`OnBeat: no clip "${name}"`); const b = c.beats || [], gap = c.period || spb; let i = 0; for (let k = 1; k < b.length; k++) if (Math.abs(b[k] - from) < Math.abs(b[i] - from)) i = k;
      const e = every || [0.5, 1, 2, 4].reduce((a, v) => Math.abs(Math.log(gap / (v * spb))) < Math.abs(Math.log(gap / (a * spb))) ? v : a, 1); return { b, i, gap, every: e, rate: gap / (e * spb) };
    }
    function round(beat, o) { if (!o.beats) return beat; if (!o.back) return mod(beat, o.beats); const x = mod(beat, 2 * o.beats); return x > o.beats ? 2 * o.beats - x : x; }
    // the recording's second for a beat of the passage, before any going round
    function second(name, x, o) {
      const { b, i, gap, every } = plan(name, o), hit = o.hit ?? 0.35, u = x / every, k = Math.floor(u); let f = u - k; f -= hit * Math.sin(2 * Math.PI * f) / (2 * Math.PI); if (!b.length) return (o.from || 0) + (k + f) * gap;
      const t = n => n < 0 ? b[0] + n * gap : n < b.length ? b[n] : b[b.length - 1] + (n - b.length + 1) * gap; return t(i + k) + (t(i + k + 1) - t(i + k)) * f;
    }
    const at = (name, beat, o = {}) => second(name, round(beat, o), o);
    function check(name, o = {}) {
      const { b, i, every, gap } = plan(name, o), n = o.beats || (b.length - 1 - i) * every, out = { late: 0, back: 0, fastest: 0 }, step = 1 / 48;
      for (let k = 0; k * every <= n && i + k < b.length; k++) out.late = Math.max(out.late, Math.abs(second(name, k * every, o) - b[i + k]) * 1000);
      for (let x = step; x <= n; x += step) { const d = second(name, x, o) - second(name, x - step, o); out.back = Math.max(out.back, -d * 1000); out.fastest = Math.max(out.fastest, d / (step * spb)); }
      return out;
    }
    function info(name, o = {}) { const p = plan(name, o); return { every: p.every, rate: +p.rate.toFixed(2), landings: p.b.length }; }

    function dancer(THREE, rig, M) {
      const UPPER = /spine|neck|head|clavicle|arm|hand/, ARM = /clavicle|arm|hand/, from = b => ARM.test(b) ? 'spine_03' : 'pelvis', ready = {}, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wp = n => rig.bones[n].getWorldPosition(V());
      // Reads a recording through once: where the hips wander, the average pose, and where each foot stands while it is down,
      // all with the figure at the origin facing +z
      function study(name) {
        if (ready[name]) return ready[name];
        const c = CL[name], n = c.n, w = Math.round(c.fps * 1.1), hip = i => [0, 2].map(k => c.hip[i * 3 + k] / 1e4), slow = [], keep = [rig.root.position.clone(), rig.root.quaternion.clone()], bones = Object.entries(rig.bones).map(([, b]) => [b, b.quaternion.clone(), b.position.clone()]);
        const sum = [[0, 0]]; for (let i = 0; i < n; i++) { const h = hip(i); sum.push([sum[i][0] + h[0], sum[i][1] + h[1]]); }
        for (let i = 0; i < n; i++) { const r = Math.min(w, i, n - 1 - i), a = i - r, b = i + r + 1; slow.push([0, 1].map(k => (sum[b][k] - sum[a][k]) / (b - a))); }
        const feet = [[], []], mean = {};
        for (let i = 0; i < n; i++) { const f = M.frame(name, i / c.fps); f.hip.x -= slow[i][0]; f.hip.z -= slow[i][1]; rig.reset(); rig.place(M.under(f, V(), 0), 0); M.apply(f); 'lr'.split('').forEach((s, k) => { const p = wp(`foot_${s}`); feet[k].push({ x: p.x, z: p.z, down: f.down[k] }); }); if (i % 3 === 0) for (const [b, q0] of Object.entries(f.q)) { if (!UPPER.test(b)) continue; const q = f.q[from(b)].clone().invert().multiply(q0), m = mean[b] || (mean[b] = new THREE.Quaternion(0, 0, 0, 0)), s = m.dot(q) < 0 ? -1 : 1; m.set(m.x + q.x * s, m.y + q.y * s, m.z + q.z * s, m.w + q.w * s); } }
        for (const q of Object.values(mean)) q.normalize();
        // a foot is held at the middle of where it stood, from each time it comes down to when it lifts
        const pins = feet.map(F => { const out = new Array(n).fill(null); for (let i = 0; i < n;) { if (F[i].down < 0.5) { i++; continue; } let j = i; while (j < n && F[j].down >= 0.5) j++; let a = i; while (a < j) { let e = a + 1; while (e < j && Math.hypot(F[e].x - F[a].x, F[e].z - F[a].z) < 0.16) e++; const x = F.slice(a, e).reduce((v, p) => v + p.x, 0) / (e - a), z = F.slice(a, e).reduce((v, p) => v + p.z, 0) / (e - a); for (let k = a; k < e; k++) out[k] = { x, z, w: Math.min(1, (k - a + 1) / 3, (e - k) / 3) }; a = e; } i = j; } return out; });
        rig.root.position.copy(keep[0]); rig.root.quaternion.copy(keep[1]); for (const [b, q, p] of bones) { b.quaternion.copy(q); b.position.copy(p); } rig.root.updateMatrixWorld(true);
        return (ready[name] = { slow, pins, mean, first: hip(0) });
      }
      function still(name, s, { mirror = false, stay = 1, big = 0 } = {}) {
        const c = CL[name], S = study(name), i = clamp(Math.round(s * c.fps), 0, c.n - 1), f = M.frame(name, s, { mirror }), m = mirror ? -1 : 1; f.hip.x -= m * (S.slow[i][0] * stay + S.first[0] * (1 - stay)); f.hip.z -= S.slow[i][1] * stay + S.first[1] * (1 - stay);
        // each part is pushed on from its average against the part that carries it, so a dancer who has turned round is
        // pushed the same way. The push fades as a part nears half a turn from its average, where the way on is unclear
        if (big && !mirror) {
          const was = {}; for (const [b, q] of Object.entries(f.q)) was[b] = q.clone();
          for (const b of Object.keys(f.q).filter(b => UPPER.test(b)).sort((a, b) => ARM.test(a) - ARM.test(b))) { const q = was[from(b)].clone().invert().multiply(was[b]), a = S.mean[b].clone(); if (a.dot(q) < 0) a.set(-a.x, -a.y, -a.z, -a.w); const far = 2 * Math.acos(clamp(a.dot(q))), k = big * (1 - io((far - 1.2) / 1.2)); f.q[b].copy(f.q[from(b)]).multiply(a.slerp(q, 1 + k)).normalize(); }
        }
        f.pins = (mirror ? [1, 0] : [0, 1]).map(k => { const p = S.pins[k][i]; return p && stay > 0.99 ? { x: p.x * m, z: p.z, w: p.w } : null; }); return f;
      }
      function mix(a, b, k) { if (k <= 0) return a; if (k >= 1) return b;
        // the hips turn the short way from one to the other and carry the rest, so no limb cuts through the body
        const f = M.mix(a, b, k), part = (g, n) => g.q[from(n)].clone().invert().multiply(g.q[n]), order = Object.keys(f.q).filter(n => n !== 'pelvis').sort((x, y) => ARM.test(x) - ARM.test(y)); if (a.hands || b.hands) f.hands = k < 0.5 ? a.hands : b.hands; for (const n of order) f.q[n].copy(f.q[from(n)]).multiply(part(a, n).slerp(part(b, n), k)).normalize();
        f.pins = [0, 1].map(i => { const p = k < 0.5 ? a.pins?.[i] : b.pins?.[i]; return p ? { ...p, w: p.w * Math.abs(1 - 2 * k) } : null; }); return f; }
      function frame(name, beat, o = {}) {
        const x = round(beat, o), f = still(name, second(name, x, o), o), join = o.back || !o.beats || beat < 0 ? 0 : o.join ?? 0.75; if (!join || x < o.beats - join) return f;
        return mix(f, still(name, second(name, x - o.beats, o), o), io((x - o.beats + join) / join));
      }
      function wear(f, { at: p = [0, 0, 0], yaw = 0, pin = 1, tilt = null, floor = 0 } = {}) {
        const P = V(...p), up = V(0, 1, 0); rig.reset(); rig.place(M.under(f, P, yaw), yaw); M.apply(f); if (tilt) { const mid = wp('pelvis'); rig.place(rig.root.position.toArray(), yaw, tilt); rig.root.position.add(mid.sub(wp('pelvis'))); rig.root.updateMatrixWorld(true); }
        'lr'.split('').forEach((s, k) => {
          const q = f.pins && f.pins[k]; if (!q || !pin) return; const w = q.w * pin, foot = rig.bones[`foot_${s}`], a = wp(`foot_${s}`), to = V(q.x, 0, q.z).applyAxisAngle(up, yaw).add(P), aim = V(a.x + (to.x - a.x) * w, a.y, a.z + (to.z - a.z) * w), hipAt = wp(`thigh_${s}`), knee = wp(`calf_${s}`), turn = foot.getWorldQuaternion(new THREE.Quaternion());
          const out = knee.clone().sub(hipAt.clone().add(a).multiplyScalar(0.5)); if (out.length() < 0.03) out.copy(V(0, 0, 1).applyAxisAngle(up, yaw)); rig.step(s, aim, knee.clone().add(out.normalize())); foot.quaternion.copy(foot.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(turn)); foot.updateMatrixWorld(true);
        });
        if (f.hands) for (const s of 'lr') rig.fingers(s, f.hands[s]);
        if (floor) { const by = floor === true ? 0.85 : floor, mid = wp('pelvis'); let low = Infinity; for (const [b, r] of Object.entries(SKIN)) if (rig.bones[b]) low = Math.min(low, wp(b).y - r); rig.root.position.add(V((P.x - mid.x) * by, P.y - low, (P.z - mid.z) * by)); rig.root.updateMatrixWorld(true); }
        return f;
      }
      function check(name, o = {}) {
        const beats = o.beats || 16, step = 1 / 24, parts = ['hand_l', 'hand_r', 'foot_l', 'foot_r'], out = { slide: 0, move: 0, joinMove: 0 }; let last = null, stood = [null, null];
        for (let x = 0; x < beats * 2; x += step) {
          const f = wear(frame(name, x, { ...o, beats })), now = parts.map(wp), k = (x % beats) > beats - (o.join ?? 0.75) || (x % beats) < step ? 'joinMove' : 'move';
          [0, 1].forEach(i => { const q = f.pins[i], held = q && q.w >= 1, p = now[2 + i]; if (held && stood[i] && stood[i].x === q.x && stood[i].z === q.z) out.slide = Math.max(out.slide, Math.hypot(p.x - stood[i].p.x, p.z - stood[i].p.z) * 100); stood[i] = held ? (stood[i] && stood[i].x === q.x && stood[i].z === q.z ? stood[i] : { x: q.x, z: q.z, p }) : null; });
          if (last) now.forEach((p, i) => { const d = p.distanceTo(last[i]) * 100; if (d > out[k]) { out[k] = d; out[`${k}At`] = `${parts[i]} at beat ${x.toFixed(2)}`; } }); last = now;
        }
        return out;
      }

      // ---------- moves made by hand ----------
      const D2R = Math.PI / 180;
      const FISTS = { loose: { index: 0.2, middle: 0.26, ring: 0.32, pinky: 0.36, thumb: 0.2, close: 0.7 }, open: { index: 0, middle: 0, ring: 0, pinky: 0, thumb: 0, close: 0 }, flat: { index: 0.04, middle: 0.04, ring: 0.05, pinky: 0.06, thumb: 0.1, close: 1 }, fist: { index: 1, middle: 1, ring: 1, pinky: 1, thumb: 0.8, close: 1, fold: 1, oppose: 0.7 }, grab: { index: 0.75, middle: 0.8, ring: 0.85, pinky: 0.9, thumb: 0.5, close: 1 }, point: { index: 0, middle: 1, ring: 1, pinky: 1, thumb: 0.8, close: 1, fold: 1, oppose: 0.7 } };
      const flip = k => { const o = {}, x = v => Array.isArray(v) ? [-v[0], v[1], -v[2]] : v; for (const [n, v] of Object.entries(k)) { if (n === 'hip') o.hip = [-v[0], v[1], v[2]]; else if (/^(turn|chest|head)$/.test(n)) o[n] = x(v); else if (/^[lr]/.test(n)) o[(n[0] === 'l' ? 'r' : 'l') + n.slice(1)] = v; else o[n] = v; } return o; };
      let build = null;
      function measure() { if (build) return build; rig.reset(); rig.root.position.set(0, 0, 0); rig.root.quaternion.identity(); rig.root.updateMatrixWorld(true); const hipRest = wp('pelvis'), ball = Math.min(wp('ball_l').y, wp('ball_r').y), ankle = wp('foot_l').y, feet = {}, T = {}, names = data.bones; for (const x of 'lr') feet[x] = rig.bones[`foot_${x}`].getWorldQuaternion(new THREE.Quaternion()); M.apply({ q: Object.fromEntries(names.map(n => [n, new THREE.Quaternion()])) }); for (const n of names) T[n] = rig.bones[n].getWorldQuaternion(new THREE.Quaternion()).invert(); rig.reset(); return (build = { hipRest, ball, high: hipRest.y - ball, ankle, feet, T, names, arm: wp('upperarm_l').distanceTo(wp('lowerarm_l')) + wp('lowerarm_l').distanceTo(wp('hand_l')) }); }
      const ways = new Map();
      function score(move) { if (ways.has(move)) return ways.get(move); let ks = move.keys.map(k => ({ ...REST, ...move.all, ...k })), n = move.beats; let go = move.travel || 0; if (move.both) { const on = v => [v[0], v[1], v[2] + go]; ks = ks.concat(ks.map(k => { const f = flip(k); return { ...f, at: k.at + n, hip: on(f.hip), lf: on(f.lf), rf: on(f.rf) }; })); n *= 2; go *= 2; } const S = { ks, n, go }; ways.set(move, S); return S; }
      // a channel of the move at beat b: it rests on each key, sets off late, arrives on the beat and runs a little past
      function along(S, ch, b, snap, over, blend) {
        const { ks, n } = S, x = mod(b, n); let i = ks.length - 1; for (let k = 0; k < ks.length; k++) if (ks[k].at <= x + 1e-6) i = k; if (ks[0].at > x) i = ks.length - 1;
        const A = ks[i], Z = ks[(i + 1) % ks.length], Y = ks[(i + ks.length - 1) % ks.length], len = mod(Z.at - A.at, n) || n, u = mod(x - A.at, n), go = Math.min(len, Z.snap ?? snap), k = clamp((u - len + go) / go), e = k * k * (1.6 - 0.6 * k), kick = over * Math.exp(-5 * u) * Math.sin(11 * u) * (1 - k), far = (v, by) => S.go && by && /^(hip|lf|rf)$/.test(ch) ? [v[0], v[1], v[2] + by] : v; return blend(far(Y[ch], i === 0 ? -S.go : 0), A[ch], far(Z[ch], i === ks.length - 1 ? S.go : 0), e, kick);
      }
      const line = (y, a, z, e, kick) => a.map((v, i) => v + (z[i] - v) * e + (v - y[i]) * kick);
      function arc(y, a, z, e, kick) { const go = (p, q, k) => { const P = V(...p), Q0 = V(...q), lp = P.length(), lq = Q0.length(), t = new THREE.Quaternion().setFromUnitVectors(P.clone().normalize(), Q0.clone().normalize()), full = new THREE.Quaternion(), ang = 2 * Math.acos(clamp(t.w, -1, 1)); if (ang > 1e-4) full.setFromAxisAngle(V(t.x, t.y, t.z).normalize(), ang * k); return P.normalize().applyQuaternion(full).multiplyScalar(lp + (lq - lp) * k); }; const now = go(a, z, e); return Math.abs(kick) > 1e-3 ? now.add(go(y, a, 1 + kick).sub(V(...a)).multiplyScalar(1 - e)) : now; }
      function move(m, beat, { snap = 0.5, over = 0.35, mirror = false, big = 0, bounce = 0.035, stay = false } = {}) {
        const B = measure(), S = score(m), H = B.high, ch = (c, lag = 0, how = line, o = over) => along(S, c, beat - lag, snap, o, how), hand = (y, a, z, e, kick) => { const f = v => v === 'grab' ? 1 : 0, num = v => v === 'grab' ? null : v; return { g: f(a) + (f(z) - f(a)) * e, v: arc(num(y) || num(a) || num(z) || REST.l, num(a) || num(z) || num(y) || REST.l, num(z) || num(a) || num(y) || REST.l, e, kick) }; };
        const keep = [rig.root.position.clone(), rig.root.quaternion.clone()]; rig.reset(); const hip = ch('hip', -0.03), wide = 1 + big; hip[1] -= bounce * Math.sin(Math.PI * beat) ** 2; rig.root.position.set(hip[0] * H * wide, hip[1] * H * (hip[1] < 0 ? wide : 1), hip[2] * H); rig.root.quaternion.identity(); rig.root.updateMatrixWorld(true);
        const spin = (bone, [yaw, pitch, roll], k = 1) => { rig.bend(bone, [0, 0, 1], roll * D2R * k); rig.bend(bone, [1, 0, 0], pitch * D2R * k); rig.bend(bone, [0, 1, 0], yaw * D2R * k); };
        spin('pelvis', ch('turn', -0.03)); const chest = ch('chest', 0.02); for (const b of ['spine_01', 'spine_02', 'spine_03']) spin(b, chest, wide / 3);
        // the head is held level against the body's lean, and then turned as asked
        const head = ch('head', 0.07), turnP = ch('turn', -0.03), cancel = [0, 1, 2].map(i => head[i] - (turnP[i] + chest[i]) * 0.65); spin('neck_01', cancel, 0.4); spin('head', cancel, 0.6);
        const arms = {}; for (const x of 'lr') { const out = x === 'l' ? 1 : -1, h = ch(x, 0.03, hand), up = clamp(h.v.y); arms[x] = h; h.up = up; } for (const x of 'lr') { const h = arms[x], other = arms[x === 'l' ? 'r' : 'l'], up = h.up * (1 - h.g) + other.up * h.g; rig.bend(`clavicle_${x}`, [0, 0, 1], (x === 'l' ? 1 : -1) * up * 0.42); }
        const body = rig.bones.spine_03.getWorldQuaternion(new THREE.Quaternion()).multiply(B.T.spine_03), space = v => V(v.x, v.y, v.z).applyQuaternion(new THREE.Quaternion().slerp(body, 0.5));
        const order = arms.l.g > arms.r.g ? ['r', 'l'] : ['l', 'r'];
        for (const x of order) {
          const out = x === 'l' ? 1 : -1, o = x === 'l' ? 'r' : 'l', h = arms[x], sh = wp(`upperarm_${x}`), e = ch(`${x}e`, 0), pole = sh.clone().add(space(V(e[0] * out, e[1], e[2])).multiplyScalar(0.6)); let to = sh.clone().add(space(V(h.v.x * out, h.v.y, h.v.z)).multiplyScalar(B.arm)), hold = null;
          if (h.g > 0) { const w = wp(`hand_${o}`), a = w.clone().sub(wp(`lowerarm_${o}`)).normalize(), c = w.clone().addScaledVector(a, -0.045), p = c.clone().sub(sh); p.addScaledVector(a, -p.dot(a)).normalize(); const f = V(0, 0, 0).crossVectors(a, p).normalize(); if (f.z < 0) f.negate(); hold = { f, p }; to.lerp(c.clone().addScaledVector(p, -0.035).addScaledVector(f, -0.05), io(h.g)); }
          rig.reach(x, to, pole); const fore = wp(`hand_${x}`).sub(wp(`lowerarm_${x}`)).normalize(), pn = V(...ch(`${x}n`, 0, (y, a, z, k) => { const d = [0, 0, 0].map((_, i) => ((a || [-1, 0, 0.3])[i]) * (1 - k) + ((z || [-1, 0, 0.3])[i]) * k); return d; })); pn.x *= out; const palm = space(pn), fd = fore.clone(); if (hold) { const g = io(h.g); fd.lerp(hold.f, g).normalize(); palm.lerp(hold.p, g).normalize(); } if (Math.abs(fd.dot(palm.clone().normalize())) > 0.96) palm.add(V(0, 0, 0.5)); rig.hand(x, fd, palm);
        }
        for (const x of 'lr') {
          const out = x === 'l' ? 1 : -1, f = ch(`${x}f`, 0, (y, a, z, k, kick) => { const v = line(y, a, z, k, kick); v[1] += 0.28 * Math.hypot(z[0] - a[0], z[2] - a[2]) * Math.sin(Math.PI * clamp(k)); return v; }, 0.12), t = ch(`${x}t`, 0, line, 0), foot = rig.bones[`foot_${x}`], to = V(f[0] * out * H, B.ankle + Math.max(0, f[1]) * H, f[2] * H), hipAt = wp(`thigh_${x}`), yaw = t[0] * D2R * out, kn = ch(`${x}p`, 0, (y, a, z, k) => { const d = v => v || [0.35, 0, 1]; return d(a).map((v, i) => v + (d(z)[i] - v) * k); });
          // a heel that lifts takes the ankle up over the ball of the foot
          const lift = Math.max(0, t[1]) * D2R; to.y += Math.sin(lift) * 0.13; to.x += Math.sin(yaw) * (1 - Math.cos(lift)) * 0.13; to.z += Math.cos(yaw) * (1 - Math.cos(lift)) * 0.13;
          rig.step(x, to, hipAt.clone().lerp(to, 0.5).add(V(kn[0] * out + Math.sin(yaw), kn[1], kn[2])));
          foot.quaternion.copy(foot.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(t[1] * D2R, yaw, 0, 'YXZ')).multiply(B.feet[x]))); foot.updateMatrixWorld(true);
        }
        const f = { q: {}, hip: V(), down: [0, 0], pins: [null, null], hands: {} }, at = wp('pelvis'); f.hip.set(at.x / H, (at.y - B.ball) / H, at.z / H + (stay ? 0 : S.go * Math.floor(beat / S.n + 1e-6))); for (const n of B.names) f.q[n] = rig.bones[n].getWorldQuaternion(new THREE.Quaternion()).multiply(B.T[n]);
        for (const x of 'lr') f.hands[x] = ch(`${x}h`, 0, (y, a, z, k) => { const A = FISTS[a], Z = FISTS[z], o = {}; for (const n of new Set([...Object.keys(A), ...Object.keys(Z)])) o[n] = (A[n] || 0) * (1 - k) + (Z[n] || 0) * k; if (o.oppose) o.to = 'middle_02'; return o; });
        rig.reset(); rig.root.position.copy(keep[0]); rig.root.quaternion.copy(keep[1]); rig.root.updateMatrixWorld(true);
        return mirror ? turned(f) : f;
      }
      function phrase(moves, beat, { melt = 0.5, ...o } = {}) {
        const all = moves.reduce((s, m) => s + m.beats, 0); let x = mod(beat, all), i = 0; while (x >= moves[i].beats) x -= moves[i++].beats; const m = moves[i], next = moves[(i + 1) % moves.length], left = m.beats - x, f = move(m, beat + (m.ahead || 0), o);
        return next === m || left >= melt ? f : mix(f, move(next, beat + left + (next.ahead || 0), o), io(1 - left / melt));
      }
      // a frame seen in a mirror
      function turned(f) { const swap = n => /_l$/.test(n) ? n.slice(0, -1) + 'r' : /_r$/.test(n) ? n.slice(0, -1) + 'l' : n, q = {}; for (const n of Object.keys(f.q)) { const o = f.q[swap(n)]; q[n] = new THREE.Quaternion(o.x, -o.y, -o.z, o.w); } return { ...f, q, hip: V(-f.hip.x, f.hip.y, f.hip.z), hands: f.hands && { l: f.hands.r, r: f.hands.l } }; }
      return { frame, still, mix, wear, study, check, move, phrase };
    }
    return { at, info, check, dancer, clips: Object.keys(CL) };
  }
  return { create, fits, whirl, flip, pinned };
});
