// Together: two rigged people who touch. Recorded together and put on other bodies, two people's hands pass 20 cm apart or through each
// other. This brings the hands that should meet palm to palm and closes the fingers of each round the other, lays a hand on the other's
// back or shoulder, on the skin and not in it, keeps their arms and bodies out of each other, and has them look at each other.
//
//   const two = Together.create(THREE, { rig: him, solid: hisSolid, body: hisBody }, { rig: her, solid: herSolid, body: herBody });
//   const touch = two.plan(pose, [{ a: 'r', b: 'r', how: 'shake', from: 0.7, to: 1.9 }], { from: 0, to: 2.5 });
//   pose(t); touch(t);
//
//   Together.create(THREE, a, b)   each has rig (bones, reach, hand, fingers), solid from js/solid.js and body from js/body.js
//   plan(pose, touches, { from, to, fps: 60, lead: 0.35, leap: 6 })   pose(t) poses both people at t, all but their touching. It goes through that once
//     for where the hands are, smooths it, and returns a function of time to call after pose. A touch comes on over lead seconds
//     before its from and goes over as long after its to. leap is how sharply an arm may change its turning from one frame to the next, in
//     degrees, before it is eased. The touches are:
//       { a: 'r', b: 'l', how }   a hand of each. how is 'shake', thumbs up and the fingers under the other's hand, 'clap', flat and
//         upright, 'hold', the way the recording has them, or 'lead', hers lying over his fingers. at(t), if given, is where they meet
//       { who: 'b', hand: 'l', on: /spine/ }   that person's hand on the other's skin, over the bones on matches. It keeps to its place
//         there as the other moves. at, a function of the other's rig giving a point, says where, and along, giving a direction, which way
//         the fingers lie, or else the recording does. live asks for both again at every moment, for a spot on an arm that is itself
//         being moved, or one picked by the way the other faces. by, a function giving a point, is what the hand goes round on its
//         way there and back, such as the other's side for a hand on their back, and along then also has how far past it it is, 0 to 1.
//         most is how far each joint of the fingers may bend round it, [0.6, 0.6, 0.45].
//         elbow, a function of the toucher's own rig giving a point, is where that elbow goes toward. round is how
//         far off the skin, in metres, the hand swings on its way there and back, 0.09, and gap how far off it rests, 0.004, more over loose cloth
//       apart, for two hands, is how far each palm stays back along its own fingers from where they meet, 0 or 0.04 for 'lead', whose fingers
//         lie on fingers
//       face(t), for two hands, gives the way out of the first one's palm and the way each one's fingers point, for a pose with no recording
//   space(pose, { from, to })   how far the second one has to stand off, and which way, for the two bodies not to be in each other at
//     the worst moment: a vector to add to where the second stands, the same all the way, so no foot slides
//   look(who, k)   that one's head and eyes to the other's eyes
//   check()     { inside, sunk }: the deepest any part of one is in the other, in centimetres, and where
//   Together.hands(THREE, { rig, solid, body })   one person's: hand(side), with h the wrist, f along the fingers, t toward the thumb, n out of
//     the palm and C the middle of its skin, put(side, C, n, f, k) and close(side, dist, k), round whatever dist measures.
//     calm(run, 'lr', { from, to }) goes through a hold once, run(t) posing it, and returns a function of time to call after it, which
//     keeps the fingers from twitching and the arm from leaping on its way there and back
//   gap(a, b, how)   how far apart the two palms are, in centimetres, below 0 for one in the other, or with how 'lead' their fingers or palms,
//     whichever are nearer
const Together = (function () {
  'use strict';
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), io = k => { k = clamp(k); return k * k * (3 - 2 * k); }, FINGERS = ['index', 'middle', 'ring', 'pinky', 'thumb'], ARM = ['clavicle', 'upperarm', 'lowerarm', 'hand', ...FINGERS.flatMap(f => [1, 2, 3].map(j => `${f}_0${j}`))];
  const bell = (a, s, get, set) => { if (s < 0.3) return a.map(get); const r = Math.ceil(2.5 * s), W = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-(((i - r) / s) ** 2) / 2)), sum = W.reduce((x, y) => x + y, 0); return a.map((_, i) => set(W.map((w, j) => [get(a[clamp(i + j - r, 0, a.length - 1)]), w / sum]))); };
  // one person's hands: where they are, put somewhere, and closed
  function hands(THREE, m) {
    const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
    const { rig, solid } = m, B = rig.bones; m.wp = n => B[n].getWorldPosition(V()); m.wq = n => B[n].getWorldQuaternion(Q()); m.palm = {}; m.collar = {}; rig.reset(); solid.now();
    for (const s of 'lr') { const f = m.wp(`middle_01_${s}`).sub(m.wp(`hand_${s}`)), long = f.length(), h = m.wp(`hand_${s}`); m.palm[s] = { long, thick: 0.014 }; const { n } = hand(m, s), C = h.addScaledVector(f, 0.62), T = solid.points.filter(q => q.bone.endsWith(`_${s}`) && /^(hand|index_01|middle_01|ring_01|pinky_01)/.test(q.bone)).map(q => q.at.clone().sub(C)).filter(v => v.clone().addScaledVector(n, -v.dot(n)).length() < 0.022).map(v => v.dot(n)); if (T.length) m.palm[s].thick = clamp(Math.max(...T), 0.008, 0.024); m.long = m.long || {}; m.long[s] = m.wp(`upperarm_${s}`).distanceTo(m.wp(`lowerarm_${s}`)) + m.wp(`lowerarm_${s}`).distanceTo(m.wp(`hand_${s}`)); }
    // a hand: along its fingers, toward its thumb, out of its palm, and the middle of its palm
    function hand(m, s) { const h = m.wp(`hand_${s}`), f = m.wp(`middle_01_${s}`).sub(h).normalize(), t = m.wp(`index_01_${s}`).sub(m.wp(`pinky_01_${s}`)); t.addScaledVector(f, -t.dot(f)).normalize(); const n = f.clone().cross(t).multiplyScalar(s === 'r' ? -1 : 1), P = m.palm[s]; return { h, f, t, n, C: h.clone().addScaledVector(f, 0.62 * P.long).addScaledVector(n, P.thick) }; }
    const flat = (v, n) => v.clone().addScaledVector(n, -v.dot(n)).normalize();
    // a hand on its forearm, as a roll about the forearm from how it rests and the bend that is left
    m.rest = Object.fromEntries([...'lr'].map(s => [s, B[`hand_${s}`].quaternion.clone()]));
    function rolled(q, s) { const axis = B[`hand_${s}`].position.clone().normalize(), r = q.clone().multiply(m.rest[s].clone().invert()), mid = s === 'l' ? -0.26 : 0.26; let roll = 2 * Math.atan2(r.x * axis.x + r.y * axis.y + r.z * axis.z, r.w) - mid; roll -= 2 * Math.PI * Math.round(roll / (2 * Math.PI)); roll += mid; return { axis, roll, swing: r.multiply(Q().setFromAxisAngle(axis, -roll)) }; }
    // as far as a forearm rolls, let go of as it comes to half a turn, which is no nearer one way than the other
    const able = (roll, s) => { const mid = s === 'l' ? -0.26 : 0.26, x = roll - mid, a = Math.abs(x); return mid + Math.sign(x) * (a < 1.3 ? a : 1.3 + 0.25 * (1 - Math.exp(-(a - 1.3) / 0.25))) * (1 - io((a - 1.9) / 1.2)); };
    // the hand put with the middle of its palm at C, out along n, its fingers along f, k of the way from how it is
    function put(m, s, C, n, f, k, elbow, some = 1) {
      if (k <= 0) return; const B = m.rig.bones, bs = ARM.slice(0, 4).map(x => B[`${x}_${s}`]), last = (m.last = m.last || {})[s];
      // called again on the same pose, it starts from the arm as that was posed
      if (last && bs.every((b, i) => b.quaternion.equals(last.post[i]))) { bs.forEach((b, i) => b.quaternion.copy(last.own[i])); bs[0].updateMatrixWorld(true); }
      const own = bs.map(b => b.quaternion.clone()), was = hand(m, s), basis = (f, n) => new THREE.Matrix4().makeBasis(f, n, f.clone().cross(n)), turn = Q().setFromRotationMatrix(basis(flat(f, n), n)).multiply(Q().setFromRotationMatrix(basis(was.f, was.n)).invert()), P = m.palm[s], q = turn.multiply(m.wq(`hand_${s}`)), nat = q => q.clone().multiply(q0i), q0i = m.wq(`hand_${s}`).invert(), E0 = m.wp(`lowerarm_${s}`); let miss = 0;
      // the collarbone starts from where the pose had it, however often the arm has been put somewhere since
      const c = m.collar[s], base = c && c.post.equals(own[0]) ? c.base : own[0]; own[0] = base.clone();
      // a palm no arm could turn that way comes as near it as one can, the middle of it still at C
      for (let r = 0; r < 3; r++) {
        const now = nat(q), W = C.clone().addScaledVector(was.f.clone().applyQuaternion(now), -0.62 * P.long).addScaledVector(was.n.clone().applyQuaternion(now), -P.thick); for (let i = 0; i < 3; i++) bs[i].quaternion.copy(own[i]); bs[0].updateMatrixWorld(true);
        m.rig.reach(s, W, elbow || E0.clone().addScaledVector(W.clone().sub(was.h), 0.5), some); const fore = bs[3].parent.getWorldQuaternion(Q()), y = rolled(fore.clone().invert().multiply(q), s), roll = able(y.roll, s), a = 2 * Math.acos(clamp(Math.abs(y.swing.w))), most = 1.2 + 0.25 * (1 - Math.exp(-Math.max(0, a - 1.2) / 0.25)); if (a > 1.2) y.swing.slerp(Q(), 1 - most / a);
        bs[3].quaternion.copy(y.swing.multiply(Q().setFromAxisAngle(y.axis, roll)).multiply(m.rest[s])); bs[3].updateMatrixWorld(true); q.copy(fore.multiply(bs[3].quaternion)); miss = m.wp(`hand_${s}`).distanceTo(W);
      }
      // part of the way there, every joint is part of the way, and the hand turns by the roll of its forearm, never the way an arm can't go
      if (k < 1) { const x = rolled(own[3], s), y = rolled(bs[3].quaternion, s); bs.forEach((b, i) => b.quaternion.copy(i < 3 ? own[i].clone().slerp(b.quaternion, k) : x.swing.slerp(y.swing, k).multiply(Q().setFromAxisAngle(x.axis, x.roll + (y.roll - x.roll) * k)).multiply(m.rest[s]))); bs[0].updateMatrixWorld(true); }
      m.last[s] = { own, post: bs.map(b => b.quaternion.clone()) }; m.collar[s] = { base, post: bs[0].quaternion.clone(), some: some * k };
      // how far the arm fell short, for the other to make up
      return miss;
    }
    // how far a point is outside the other's palm and the root of its thumb
    function round(m, s) { const L = [['hand', 'index_01', 0.0135], ['hand', 'middle_01', 0.0135], ['hand', 'ring_01', 0.013], ['hand', 'pinky_01', 0.0125], ['thumb_01', 'thumb_02', 0.013], ['index_01', 'pinky_01', 0.0125]].map(([a, b, r]) => { const p = m.wp(`${a}_${s}`), u = m.wp(`${b}_${s}`).sub(p); return [p, u, u.lengthSq(), r]; }), v = V(); return x => { let d = Infinity; for (const [p, u, l, r] of L) { v.copy(x).sub(p); d = Math.min(d, v.addScaledVector(u, -clamp(v.dot(u) / l)).length() - r); } return d; }; }
    const own = (m, s) => { const c = m.wp(`hand_${s}`).lerp(m.wp(`middle_01_${s}`), 0.5); return p => p.distanceTo(c) - 0.024; };
    const close = (m, s, dist1, k, o) => { const o1 = own(m, s), dist = p => Math.min(dist1(p), o1(p)), bs = ARM.slice(4).map(x => m.rig.bones[`${x}_${s}`]), was = bs.map(q => q.quaternion.clone()); Grip.wrap(THREE, m.rig, s, dist, { flesh: 0.0085, spread: 0.12, ...o }); if (k < 1) { bs.forEach((q, i) => q.quaternion.copy(was[i].slerp(q.quaternion, k))); m.rig.bones[`hand_${s}`].updateMatrixWorld(true); } };
    // a hold over its whole time: a frame whose fingers closed another way than those round it is dropped and the rest eased together, and the
    // arm is eased only where it leaps, so a palm that rests on something stays there
    function calm(run, sides, { from = 0, to, fps = 60, over = 0.05, leap = 6 }) {
      const N = Math.max(3, Math.ceil((to - from) * fps) + 1), L = [...sides].flatMap(s => ARM.map((n, i) => ({ b: B[`${n}_${s}`], s, arm: i < 4, g: [] }))), w = Math.round(0.1 * fps), W = Math.round(0.13 * fps);
      for (let i = 0; i < N; i++) { run(Math.min(to, from + i / fps)); for (const q of L) q.g.push(q.b.quaternion.clone().normalize()); }
      const near = (g, i) => { const W = g.slice(Math.max(0, i - w), i + w + 1); let best = g[i], least = Infinity; for (const q of W) { const d = W.reduce((x, p) => x + q.angleTo(p), 0); if (d < least - 1e-9) { least = d; best = q; } } return best; }, mean = W => { const v = [0, 0, 0, 0], q0 = W[0][0]; for (const [q, k] of W) { const o = q.dot(q0) < 0 ? -k : k; q.toArray().forEach((x, i) => { v[i] += x * o; }); } return new THREE.Quaternion(...v).normalize(); };
      const wild = {}; for (const s of sides) { const A = L.filter(q => q.arm && q.s === s), jerk = Array(N).fill(0); for (let i = 1; i < N - 1; i++) jerk[i] = Math.max(...A.map(({ g }) => { const d = g[i].clone().multiply(g[i - 1].clone().invert()), e = g[i + 1].clone().multiply(g[i].clone().invert()); return 57.3 * d.angleTo(e); })); wild[s] = jerk.map((_, i) => { let k = 0; for (let j = Math.max(0, i - W); j <= Math.min(N - 1, i + W); j++) k = Math.max(k, clamp(jerk[j] / leap - 1) * io((W - Math.abs(i - j)) / (0.6 * W))); return k; }); }
      for (const q of L) q.e = q.arm ? (wild[q.s].some(k => k > 0) ? bell(q.g, over * fps, v => v, mean) : null) : bell(q.g.map((_, i) => near(q.g, i)), over * fps, v => v, mean);
      return t => { const x = clamp((t - from) * fps, 0, N - 1.0001), i = Math.floor(x), u = x - i; for (const { b, s, arm, e } of L) { const k = arm ? wild[s][i] + (wild[s][i + 1] - wild[s][i]) * u : 1; if (e && k > 0) { const q = e[i].clone().slerp(e[i + 1], u); if (k < 1) b.quaternion.slerp(q, k); else b.quaternion.copy(q); } } for (const s of sides) B[`clavicle_${s}`].updateMatrixWorld(true); };
    }
    rig.reset(); return Object.assign(m, { calm, hand: s => hand(m, s), put: (s, C, n, f, k = 1, elbow) => put(m, s, C, n, f, k, elbow), close: (s, dist, k = 1, o) => close(m, s, dist, k, o), round: s => round(m, s), flat });
  }
  function create(THREE, a, b) {
    const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), Y = V(0, 1, 0), who = { a, b }, other = { a: 'b', b: 'a' }, mean = L => L.reduce((v, [p, w]) => v.addScaledVector(p, w), V());
    hands(THREE, a); hands(THREE, b); const hand = (m, s) => m.hand(s), put = (m, s, ...o) => m.put(s, ...o), close = (m, s, ...o) => m.close(s, ...o), round = (m, s) => m.round(s), flat = a.flat;

    // how far an elbow has to swing about the line from its shoulder to its hand to be out of the other one
    const BODY = /^(chest|belly|head|upperarm|lowerarm)/, limb = (L, s) => [`lowerarm_${s}`, `upperarm_${s}`].map(n => L.find(q => q.name === n));
    function swing(m, o, s, L0, L1) {
      const S = m.wp(`upperarm_${s}`), H = m.wp(`hand_${s}`), ax = H.clone().sub(S).normalize(); let turn = 0;
      for (const me of limb(L0, s)) for (const q of L1) { if (!BODY.test(q.name)) continue; const v = Solid.between(me.p, me.q, q.p, q.q), deep = me.r + q.r * (/chest|belly/.test(q.name) ? 0.85 : 1) - 0.01 - v.length(); if (deep <= 0) continue; const u = me.q.clone().sub(me.p), at = me.p.clone().addScaledVector(u, clamp(q.p.clone().sub(me.p).add(v).dot(u) / u.dot(u))), go = ax.clone().cross(at.sub(S)), g = go.dot(v.normalize()); if (go.length() < 0.03) continue; const a = clamp(Math.sign(g || 1) * deep * (/arm/.test(q.name) ? 0.6 : 1) / Math.max(0.05, Math.abs(g)), -0.9, 0.9); if (Math.abs(a) > Math.abs(turn)) turn = a; }
      return turn;
    }
    function swung(m, s, a) { if (Math.abs(a) < 1e-3) return; const b = m.rig.bones[`upperarm_${s}`], h = m.rig.bones[`hand_${s}`], ax = m.wp(`hand_${s}`).sub(m.wp(`upperarm_${s}`)).normalize(), q = m.wq(`hand_${s}`); b.quaternion.copy(b.parent.getWorldQuaternion(Q()).invert().multiply(Q().setFromAxisAngle(ax, a).multiply(b.getWorldQuaternion(Q())))); b.updateMatrixWorld(true); h.quaternion.copy(h.parent.getWorldQuaternion(Q()).invert().multiply(q)); h.updateMatrixWorld(true); }
    // and which way a free hand has to go
    function shove(m, s, L0, L1) { const go = V(); for (const n of [`hand_${s}`, `finger_${s}`, `lowerarm_${s}`]) { const me = L0.find(q => q.name === n); for (const q of L1) { const v = Solid.between(me.p, me.q, q.p, q.q), deep = me.r + q.r * (/chest|belly/.test(q.name) ? 0.85 : 1) - 0.005 - v.length(); if (deep > go.length()) go.copy(v.normalize().multiplyScalar(deep)); } } return go; }

    function plan(pose, touches, { from = 0, to, fps = 60, lead = 0.35, leap = 6 }) {
      const N = Math.max(2, Math.round((to - from) * fps) + 1), T = touches.map(q => ({ lead, how: 'hold', ...q })), S = T.map(() => []);
      for (let i = 0; i < N; i++) {
        pose(from + i / fps); const fresh = new Set();
        T.forEach((q, j) => {
          if (q.who) {
            // where the hand is on the other's skin, kept in the space of the bone under it
            const m = who[q.who], o = who[other[q.who]]; if (!fresh.has(o)) { o.solid.now(); fresh.add(o); } const h = hand(m, q.hand), C = q.at ? q.at(o.rig, from + i / fps) : h.C, s = o.solid.skin(C, { on: q.on }), bone = o.rig.bones[q.bone || 'spine_03']; S[j].push({ at: bone.worldToLocal(s.p.clone()), n: s.n.clone().applyQuaternion(bone.getWorldQuaternion(Q()).invert()), f: (q.along ? q.along(o.rig, from + i / fps) : h.f.clone()).applyQuaternion(bone.getWorldQuaternion(Q()).invert()) }); return;
          }
          const x = hand(a, q.a), y = hand(b, q.b), u = b.wp('spine_03').sub(a.wp('spine_03')).setY(0).normalize(), C = q.at ? q.at(from + i / fps) : x.C.clone().lerp(y.C, 0.5); let n, fa, fb;
          if (q.how === 'shake') { n = Y.clone().cross(u).multiplyScalar(q.a === 'r' ? 1 : -1); fa = u.clone().multiplyScalar(0.92).addScaledVector(Y, -0.4); fb = u.clone().multiplyScalar(-0.92).addScaledVector(Y, -0.4); }
          else if (q.how === 'clap') { n = u.clone(); fa = x.f.clone().addScaledVector(Y, 1.4); fb = y.f.clone().addScaledVector(Y, 1.4); }
          else if (q.how === 'lead') { n = Y.clone().addScaledVector(u, 0.25).normalize(); fa = u.clone(); fb = u.clone().negate(); }
          else { n = x.n.clone().sub(y.n); if (n.length() < 0.5) n.add(x.C.clone().sub(y.C).multiplyScalar(-4)); n.normalize(); fa = x.f.clone(); fb = y.f.clone(); }
          if (q.face) { [n, fa, fb] = q.face(from + i / fps); n.normalize(); }
          S[j].push({ C, n, fa: flat(fa, n), fb: flat(fb, n) });
        });
      }
      const vec = (j, k, s) => bell(S[j], s * fps, q => q[k], mean);
      const G = T.map((q, j) => q.who ? { at: vec(j, 'at', q.slide ?? 0.3), n: vec(j, 'n', 0.15), f: vec(j, 'f', 0.15) } : { C: vec(j, 'C', 0.035), n: vec(j, 'n', 0.09), fa: vec(j, 'fa', 0.09), fb: vec(j, 'fb', 0.09) });
      let clear = null, still = null; const busy = (w, s, t) => T.some(q => (q.who ? q.who === w && q.hand === s : q[w] === s) && t > q.from - q.lead && t < q.to + (q.off ?? q.lead));
      const touch = (t, { k: all = 1 } = {}) => {
        const x = clamp((t - from) * fps, 0, N - 1.0001), i = Math.floor(x), u = x - i, get = (j, k) => G[j][k][i].clone().lerp(G[j][k][i + 1], u), used = { a: new Set(), b: new Set() }, miss = [], laid = [];
        T.forEach((q, j) => {
          const k = io((t - q.from + q.lead) / q.lead) * io((q.to + (q.off ?? q.lead) - t) / (q.off ?? q.lead)) * all; if (k <= 0) return;
          if (q.who) {
            const m = who[q.who], o = who[other[q.who]], on = q.by ? clamp(2 * k - 1) : k, w = q.by ? io(2 * k) : k;
            const spot = () => { const bone = o.rig.bones[q.bone || 'spine_03'], bq = bone.getWorldQuaternion(Q()), n = get(j, 'n').applyQuaternion(bq).normalize(), C = q.live ? q.at(o.rig, t) : bone.localToWorld(get(j, 'at')).addScaledVector(n, 0.02); if (q.by) C.lerpVectors(q.by(o.rig, t), C, on); o.solid.now(); let s = o.solid.skin(C, { on: q.on }); if (q.live) for (let r = 0; r < 3; r++) s = o.solid.skin(s.p.addScaledVector(s.n, 0.01), { on: q.on }); return { C: s.p.clone().addScaledVector(s.n, (q.gap ?? 0.004) + (q.round ?? 0.09) * (1 - on)), n: s.n.clone().negate(), f: q.live && q.along ? q.along(o.rig, t, on) : get(j, 'f').applyQuaternion(bq) }; };
            const s = spot(); put(m, q.hand, s.C, s.n, s.f, w, q.elbow && q.elbow(m.rig)); used[q.who].add(q.hand); q.k = k; laid.push({ q, m, o, w, spot, was: s.C, want: hand(m, q.hand).C }); return;
          }
          const n = get(j, 'n').normalize(), C = get(j, 'C'), press = q.how === 'clap' ? 0 : 0.002;
          // the hands meet where both arms can reach
          for (let r = 0; r < 4; r++) for (const [m, s] of [[a, q.a], [b, q.b]]) { const S1 = m.wp(`upperarm_${s}`), v = C.clone().sub(S1), most = m.long[s] * 0.95 + 0.62 * m.palm[s].long; if (v.length() > most) C.copy(S1).addScaledVector(v.normalize(), most); }
          for (let r = 0; r < 2; r++) { const fa = get(j, 'fa'), fb = get(j, 'fb'), d = -(q.apart ?? (q.how === 'lead' ? 0.04 : 0)); put(a, q.a, C.clone().addScaledVector(n, press).addScaledVector(fa, d), n, fa, k); put(b, q.b, C.clone().addScaledVector(n, -press).addScaledVector(fb, d), n.clone().negate(), fb, k); }
          used.a.add(q.a); used.b.add(q.b); q.k = k; miss.push(j);
        });
        // wrists and elbows as a person's go, then elbows out of the other one, then the hands put back where they met
        // a wrist that couldn't turn that far has taken its palm away, and the other's skin has moved with their own arms, so it goes back,
        // turned as it is now, and two palms to their middle
        const settle = () => { for (const [w, m] of [['a', a], ['b', b]]) if (used[w].size) m.body.settle({ keep: ['fingers_l', 'fingers_r'] }); }, meet = aim => {
          for (const x of laid) { const { q, m, w } = x; for (let r = 0; r < 3; r++) { const s = x.spot(), h = hand(m, q.hand); x.want.addScaledVector(s.C.clone().sub(x.was), w); x.was = s.C; if (h.C.distanceTo(x.want) < 0.004) break; put(m, q.hand, x.want, h.n, h.f, 1, aim && q.elbow && q.elbow(m.rig), w); m.body.settle({ keep: ['fingers_l', 'fingers_r'] }); } }
          for (const j of miss) { const q = T[j]; for (let r = 0; r < 3; r++) { const d = q.apart ?? (q.how === 'lead' ? 0.04 : 0), L = [[a, q.a], [b, q.b]].map(([m, s]) => { const h = hand(m, s); return [m, s, h, h.C.clone().addScaledVector(h.f, d)]; }), mid = L[0][3].clone().lerp(L[1][3], 0.5); if (L[0][3].distanceTo(mid) < 0.004) break; for (const [m, s, h, p] of L) put(m, s, h.C.clone().addScaledVector(mid.clone().sub(p), q.k), h.n, h.f, 1, null, q.k); for (const m of [a, b]) m.body.settle({ keep: ['fingers_l', 'fingers_r'] }); } }
        };
        settle(); meet(true);
        if (clear) for (const [w, m] of [['a', a], ['b', b]]) for (const s of 'lr') { const c = clear[w][s], g = c.go[i].clone().lerp(c.go[i + 1], u); if (g.length() > 1e-3) { const q = m.wq(`hand_${s}`), bs = ARM.slice(0, 4).map(n => m.rig.bones[`${n}_${s}`]), h = bs[3], was = bs.map(b => b.quaternion.clone()), on1 = io(g.length() / 0.03), W = m.wp(`hand_${s}`).add(g), E = m.wp(`lowerarm_${s}`).add(g), r = m.collar[s], up = r && r.post.equals(was[0]) && r; if (up) { bs[0].quaternion.copy(up.base); bs[0].updateMatrixWorld(true); } m.rig.reach(s, W, E, up ? up.some : 1); h.quaternion.copy(h.parent.getWorldQuaternion(Q()).invert().multiply(q)); if (on1 < 1) bs.forEach((b, i) => b.quaternion.copy(was[i].slerp(b.quaternion, on1))); bs[0].updateMatrixWorld(true); if (up) up.post = bs[0].quaternion.clone(); } swung(m, s, c.turn[i] + (c.turn[i + 1] - c.turn[i]) * u); }
        if (clear) { settle(); meet(false); }
        for (const j of miss) { const q = T[j]; if (q.how === 'clap') { for (const [m, s] of [[a, q.a], [b, q.b]]) { const bs = ARM.slice(4).map(x => m.rig.bones[`${x}_${s}`]), was = bs.map(z => z.quaternion.clone()); m.rig.fingers(s, { index: 0.03, middle: 0.03, ring: 0.05, pinky: 0.07, thumb: 0.1, close: 0.3 }); bs.forEach((z, i) => z.quaternion.copy(was[i].slerp(z.quaternion, q.k))); m.rig.bones[`hand_${s}`].updateMatrixWorld(true); } continue; } const da = round(a, q.a), db = round(b, q.b); close(a, q.a, db, io((q.k - 0.5) / 0.5)); close(b, q.b, da, io((q.k - 0.5) / 0.5)); }
        for (const { q, m, o } of laid) { o.solid.now(); const L = o.solid.about(hand(m, q.hand).C, 0.2, { on: q.on }); if (L.length) close(m, q.hand, p => o.solid.skin(p, { among: L }).d, q.k, { most: q.most || [0.6, 0.6, 0.45] }); }
        for (const [w, m] of [['a', a], ['b', b]]) if (used[w].size) m.body.settle({ keep: [...used[w]].map(s => `wrist_${s}`) }); if (still && all === 1) for (const w in still) still[w](t); return used;
      };
      // the arms taken out of the other one, worked out over the whole time and smoothed, so nothing twitches
      const smooth = (L, s) => bell(L, s * fps, v => v, L[0].isVector3 ? mean : W => W.reduce((x, [v, w]) => x + v * w, 0)), C = { a: { l: 0, r: 0 }, b: { l: 0, r: 0 } }; for (const w of 'ab') for (const s of 'lr') C[w][s] = { turn: Array(N).fill(0), go: Array.from({ length: N }, () => V()) };
      const TRUNK = /^(chest|belly)/, off = T.map(() => Array.from({ length: N }, () => V()));
      // where two hands meet, moved away from anyone's trunk that a hand or a forearm would be in
      for (let round1 = 0; round1 < 3 && T.some(q => !q.who); round1++) { const need = T.map(() => Array.from({ length: N }, () => V())); let any = false; for (let i = 0; i < N; i++) { const t = from + i / fps; if (!T.some(q => !q.who && t > q.from - q.lead && t < q.to + (q.off ?? q.lead))) continue; pose(t); touch(t); const L = [...a.solid.lines(), ...b.solid.lines()].filter(q => TRUNK.test(q.name)), A = a.solid.lines(), D = b.solid.lines(); T.forEach((q, j) => { if (q.who || q.how === 'clap' || t <= q.from - q.lead || t >= q.to + (q.off ?? q.lead)) return; const v = [shove(a, q.a, A, L), shove(b, q.b, D, L)].reduce((x, y) => x.length() > y.length() ? x : y); if (v.length() > 0.004) { need[j][i].copy(v); any = true; } }); }
        if (!any) break; T.forEach((q, j) => { if (!q.who) smooth(need[j], 0.08).forEach((v, i) => { off[j][i].add(v).clampLength(0, 0.12); }); }); T.forEach((q, j) => { if (!q.who) { G[j].C0 ||= G[j].C.map(v => v.clone()); G[j].C = G[j].C0.map((v, i) => v.clone().add(off[j][i])); } }); }
      for (let round1 = 0; round1 < 2; round1++) { const add = { a: { l: [], r: [] }, b: { l: [], r: [] } }; for (let i = 0; i < N; i++) { const t = from + i / fps; pose(t); touch(t); const L = { a: a.solid.lines(), b: b.solid.lines() }; for (const [w, m] of [['a', a], ['b', b]]) for (const s of 'lr') add[w][s].push(busy(w, s, t) ? { turn: swing(m, who[other[w]], s, L[w], L[other[w]]), go: V() } : { turn: 0, go: shove(m, s, L[w], L[other[w]]) }); }
        const reach = Math.round(0.08 * fps), hold = (L, i) => { let best = L[i]; for (let j = Math.max(0, i - reach); j <= Math.min(N - 1, i + reach); j++) if (L[j].go.length() > best.go.length()) best = L[j]; return best.go; }, most = (L, i) => { let v = 0; for (let j = Math.max(0, i - reach); j <= Math.min(N - 1, i + reach); j++) if (Math.abs(L[j].turn) > Math.abs(v)) v = L[j].turn; return v; };
        for (const w of 'ab') for (const s of 'lr') { const L = add[w][s], g = smooth(L.map((_, i) => hold(L, i).clone()), 0.07), r = smooth(L.map((_, i) => most(L, i)), 0.07); C[w][s].go.forEach((v, i) => v.add(g[i])); C[w][s].turn = C[w][s].turn.map((v, i) => clamp(v + r[i], -1.1, 1.1)); } clear = C; }
      const S1 = {}; for (const w of 'ab') { const sides = [...'lr'].filter(s => T.some(q => (q.who ? q.who === w && q.hand === s : q[w] === s))); if (sides.length) S1[w] = who[w].calm(t => { pose(t); touch(t); }, sides, { from, to, leap }); } still = S1;
      return touch;
    }
    function space(pose, { from = 0, to, fps = 20, give = 0.03, off = /hand|finger|lowerarm/ } = {}) {
      const need = V(); for (let t = from; t <= to + 1e-6; t += 1 / fps) { pose(t); const L = b.solid.lines().filter(q => !off.test(q.name)); for (const p of a.solid.lines()) { if (off.test(p.name)) continue; for (const q of L) { const v = Solid.between(q.p, q.q, p.p, p.q), deep = p.r + q.r - give - v.length(); if (deep <= 0) continue; const w = v.setY(0); if (w.length() < 1e-4) continue; w.normalize(); const short = deep - need.dot(w); if (short > 0) need.addScaledVector(w, short); } } } return need;
    }
    function look(w, k = 1) { const m = who[w], o = who[other[w]], e = o.wp('head').addScaledVector(Y, 0.07); m.rig.look(e, k); if (m.rig.gazeAt) m.rig.gazeAt(e); }
    const gap = (s, t, how) => { if (how === 'lead') { const L = m => FINGERS.slice(0, 4).flatMap(f => [2, 3].map(j => `${f}_0${j}`)), A = L().map(n => a.wp(`${n}_${s}`)), D = L().map(n => b.wp(`${n}_${t}`)); let d = Infinity; for (const p of A) for (const q of D) d = Math.min(d, p.distanceTo(q)); return 100 * Math.max(0, Math.min(d - 0.022, hand(a, s).C.distanceTo(hand(b, t).C) - 0.01)); } const x = hand(a, s), y = hand(b, t); return 100 * Math.max(y.C.clone().sub(x.C).dot(x.n), y.C.distanceTo(x.C) * Math.sign(y.C.clone().sub(x.C).dot(x.n) + 0.004)); };
    const check = () => { const L = a.solid.inside(b.solid, { least: 0 }); return { inside: L.length ? +(100 * L[0].deep).toFixed(1) : 0, where: L.length ? `${L[0].a} in ${L[0].b}` : '', all: L }; };
    a.rig.reset(); b.rig.reset(); return { plan, space, look, gap, check, hand: (w, s) => hand(who[w], s) };
  }
  return { create, hands };
})();
if (typeof module !== 'undefined') module.exports = Together;
