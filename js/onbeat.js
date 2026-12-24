// OnBeat: recorded dances locked to a song, on a rigged three.js figure. js/dance.js poses drawn figures from keys; this takes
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
//     wear(frame, { at, yaw, pin })   poses the rig. A foot that is down is held where it came down, by pin, 0 to 1 (1)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.OnBeat = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const mod = (a, n) => ((a % n) + n) % n, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), io = u => { u = clamp(u); return u * u * (3 - 2 * u); };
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
        const f = M.mix(a, b, k), part = (g, n) => g.q[from(n)].clone().invert().multiply(g.q[n]), order = Object.keys(f.q).filter(n => n !== 'pelvis').sort((x, y) => ARM.test(x) - ARM.test(y)); for (const n of order) f.q[n].copy(f.q[from(n)]).multiply(part(a, n).slerp(part(b, n), k)).normalize();
        f.pins = [0, 1].map(i => { const p = k < 0.5 ? a.pins?.[i] : b.pins?.[i]; return p ? { ...p, w: p.w * Math.abs(1 - 2 * k) } : null; }); return f; }
      function frame(name, beat, o = {}) {
        const x = round(beat, o), f = still(name, second(name, x, o), o), join = o.back || !o.beats || beat < 0 ? 0 : o.join ?? 0.75; if (!join || x < o.beats - join) return f;
        return mix(f, still(name, second(name, x - o.beats, o), o), io((x - o.beats + join) / join));
      }
      function wear(f, { at: p = [0, 0, 0], yaw = 0, pin = 1 } = {}) {
        const P = V(...p), up = V(0, 1, 0); rig.reset(); rig.place(M.under(f, P, yaw), yaw); M.apply(f);
        'lr'.split('').forEach((s, k) => {
          const q = f.pins && f.pins[k]; if (!q || !pin) return; const w = q.w * pin, foot = rig.bones[`foot_${s}`], a = wp(`foot_${s}`), to = V(q.x, 0, q.z).applyAxisAngle(up, yaw).add(P), aim = V(a.x + (to.x - a.x) * w, a.y, a.z + (to.z - a.z) * w), hipAt = wp(`thigh_${s}`), knee = wp(`calf_${s}`), turn = foot.getWorldQuaternion(new THREE.Quaternion());
          const out = knee.clone().sub(hipAt.clone().add(a).multiplyScalar(0.5)); if (out.length() < 0.03) out.copy(V(0, 0, 1).applyAxisAngle(up, yaw)); rig.step(s, aim, knee.clone().add(out.normalize())); foot.quaternion.copy(foot.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(turn)); foot.updateMatrixWorld(true);
        });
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
      return { frame, still, mix, wear, study, check };
    }
    return { at, info, check, dancer, clips: Object.keys(CL) };
  }
  return { create };
});
