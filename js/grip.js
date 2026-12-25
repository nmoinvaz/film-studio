// Grip: a phone, or a thing about its size, held in one hand of a rigged three.js figure. The hand is fitted
// to the thing once: it lies back in the palm, the fingers run behind it and close round its far edge, and the thumb
// comes over the near one. After that the thing is fixed to the hand, so it can't slide or float, and holding it
// somewhere is a matter of bringing the hand there with the arm least strained.
//
//   const G = Grip.create(THREE, rig, { side: 'l', size: [0.076, 0.158, 0.0085] });
//   const p = G.hold({ at, normal, up, pole });
//   phone.position.copy(p.C); phone.quaternion.copy(p.q);
//
//   Grip.create(THREE, rig, o)   fits the hand. rig needs bones (by the game-engine rig's names, upperarm_l to pinky_03_l),
//     meshes, reset(), fingers(side, { index, thumb, close }) and reach(side, wrist, pole). o takes side ('l' or 'r'),
//     size (across, up and through, in metres), lean (from straight across to the fingers behind it, 0.6 rad), low (how
//     far its middle sits above the knuckles, 0.03), flesh (half a fingertip's thickness) and skin (the mesh to lay it on,
//     found by the name body if left out).
//   hold(o)   puts it with its middle at `at`, its face along normal and its top along up, the elbow toward pole. roll is how
//     far it may turn about its normal to ease the wrist (0.35) and give how far that normal may lean (0.12, more when
//     nobody is reading it). most, { flex, back, aside } in radians, holds the wrist inside those bends toward the palm, the
//     other way and sideways, and turns the thing instead. { flex: 0.45, back: 0.6, aside: 0.3 } looks easy. It returns where
//     the thing is now, C, q, N, U and R, with strain, the wrist's bend in
//     degrees, over, how far the forearm has turned, and miss, how far short of `at` it fell. Pose the body first.
//   check(p)   the fit and the hold p in centimetres and degrees: fingertip (the worst tip off the thing), sunk (the deepest
//     a finger goes into it), wrist and miss. Over about 50 degrees of wrist looks broken. On things 64 to
//     84 mm wide the worst tip stands 1.4 cm off and none goes in past 2.5 mm.
//
//   Grip.wrap(THREE, rig, side, dist, o)   closes a hand already in place round anything: the back of a couch, a ledge, a rail,
//     a knee. dist(p) is how far a point in the world is outside it, below 0 within. Each joint in turn, from the knuckle
//     out, bends toward the palm until the finger touches, and bends back first if it starts inside. o takes flesh (half a
//     finger's thickness, 0.009), most (the most each joint may bend, [1.3, 1.6, 1.0]) and spread (0 together to 1).
//
//   const T = Grip.pliers(THREE, rig, { side: 'r', length: 0.13 });   anything squeezed between two handles: pliers, a ticket
//   const { palm, fingers } = T.at(open);                             punch, shears. Turn the hand first, then call this
//     One handle lies along the palm and stays there. The other swings out from it as the tool opens, 0 to 1, and the
//     fingers stay hooked round it. palm and fingers are matrices for the two levers: x runs from the palm's handle to
//     the fingers', y up to the jaws, and the pivot is at the origin. The hand is seen best from the side its fingers
//     point to. o takes length (of a handle, in metres), bow (how far it bows out), thick (its radius), turn (radians the
//     tool opens by), lean (how far the handles' plane tips toward the fingertips), palm (how deep the palm's flesh is) and
//     low (how far the hand slides down the handles). Grip.lever(o) is the middle line of the palm's handle, [[x, y], ...],
//     to build it from; the other is the same with x turned round. check() gives gap, the most a finger stands off or sinks
//     in, in centimetres.
//
//   const C = Grip.card(THREE, rig, { side: 'l' });   a ticket, a card or a photo held up to be read: flat on the front of the
//   card.matrix.copy(C.at());                         fingers, with the thumb over its lower edge
//     The matrix has x across, y up the fingers, z toward whoever reads it, and its origin under the thumb. o takes bend
//     (of the fingers, 0.12), thick (the card's) and down (how far below the first joint the thumb presses, 0.3 of the
//     bone). check() gives off, how far the thumb stands off the card or sinks in, in centimetres.
//
//   const H = Grip.thing(THREE, rig, { side: 'r', ...mug.grip });   anything at all, by its shape: a mug, a ball, a bat
//   H.bring(matrix, { pole }); mug.mesh.matrix.copy(H.at());
//     The fingers are bent until each touches it and none goes in, or into the palm. js/held.js has things ready made. o takes
//     dist(p), how far a point in the thing's own space is outside it, below 0 within, lay(info), its matrix in an open hand,
//     and if wanted from (the bends to start at), spread and fan (the fingers apart), thumb(info), where its tip goes, and
//     flesh. wear(k) puts the grip on the hand, k of the way. at() is where the thing is. bring(m, { pole, free, by }) reaches
//     for it to be at m, and gives how far short the arm fell: free 'y' lets it turn about its own length and 'all' any way, by
//     is the reach to use. check() has sunk and off, in centimetres.
//   Grip.pair(THREE, top, low, gap)   a bat, a club or a rake in two hands, from a thing for each. at() is where it is, and
//     bring(m, { pole: { l, r } }) brings both hands to it.
//   Grip.scissors(THREE, rig, { side, tool: Held.scissors(THREE) })   two fingers and a thumb through the loops. at(open), 0 to 1,
//     moves the thumb and gives a matrix for each lever, and bring(m) puts the pivot at m, the blades along y.
//   Grip.fit(THREE, rig, side, dist, { fingers })   for a hand as it is, how far each finger is sunk in a thing and off it, in
//     metres. dist(p) is for a point in the world.
//   Every card, thing and scissors has bring. Give body.settle keep: ['fingers_r'] so it leaves the grip alone.
const Grip = (function () {
  'use strict';
  const FINGERS = ['index', 'middle', 'ring', 'pinky'], clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  function create(THREE, rig, { side = 'l', size = [0.076, 0.158, 0.0085], lean = 0.6, low = 0.03, flesh = 0.0085, skin = null } = {}) {
    const B = rig.bones, V = (x, y, z) => new THREE.Vector3(x, y, z), wp = n => B[`${n}_${side}`].getWorldPosition(V()), wq = b => b.getWorldQuaternion(new THREE.Quaternion());
    const turn = (bone, axis, a) => { const q = new THREE.Quaternion().setFromAxisAngle(axis, a), pq = wq(bone.parent), w = wq(bone); bone.quaternion.copy(pq.invert().multiply(q.multiply(w))); bone.updateMatrixWorld(true); };
    const hands = side === 'l' ? 1 : -1, half = size.map(v => v / 2), hand = B[`hand_${side}`], names = [...FINGERS, 'thumb'].flatMap(f => [1, 2, 3].map(j => `${f}_0${j}_${side}`));

    // the hand's own axes: f along the fingers, t toward the thumb, n out of the palm
    rig.reset(); rig.fingers(side, { index: 0, thumb: 0, close: 1 });
    const h = wp('hand'), f = wp('middle_01').sub(h).normalize(), t = wp('index_01').sub(wp('pinky_01')); t.addScaledVector(f, -t.dot(f)).normalize(); const n = f.clone().cross(t).normalize(); n.multiplyScalar(hands);
    // the thing's axes in the hand: r across from the thumb's side to the fingertips', u its top
    const c = Math.cos(lean), s = Math.sin(lean); let r = f.clone().multiplyScalar(c).addScaledVector(t, -s), u = f.clone().multiplyScalar(s).addScaledVector(t, c);
    const web = wp('thumb_02').lerp(wp('index_01'), 0.55), knuckle = wp('middle_01'), C = knuckle.clone(), report = {};
    // The thumb is drawn aside, which flattens the ball of it, and the thing is laid on the palm's own skin: across a little
    // and tipped up on the thumb's side, whichever way brings it closest to the knuckles with none of the palm inside it.
    { const b1 = B[`thumb_01_${side}`]; turn(b1, n, 0.25 * hands); const palm = []; const mesh = skin || Object.values(rig.meshes).find(m => m.isSkinnedMesh && /body/.test(m.name));
      { const J = mesh.geometry.attributes.skinIndex, W = mesh.geometry.attributes.skinWeight, nm = mesh.skeleton.bones.map(b => b.name), p = V(); mesh.skeleton.update(); mesh.updateMatrixWorld(true); for (let i = 0; i < J.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (nm[J.getComponent(i, k)] === `hand_${side}` || nm[J.getComponent(i, k)] === `thumb_01_${side}` || /_01_/.test(nm[J.getComponent(i, k)] || '') && nm[J.getComponent(i, k)].endsWith('_' + side)) w += W.getComponent(i, k); if (w > 0.5) { mesh.getVertexPosition(i, p); palm.push(mesh.localToWorld(p.clone())); } } }
      let best = null; for (let shift = 0; shift <= 0.016; shift += 0.002) for (let tip = 0; tip <= 0.5; tip += 0.05) { const r1 = r.clone().applyAxisAngle(u, tip * hands), n1 = r1.clone().cross(u).multiplyScalar(hands), at = knuckle.clone().addScaledVector(r, web.clone().sub(knuckle).dot(r) + half[0] - 0.004 + shift).addScaledVector(u, low); let d = -1;
        for (const v of palm) { const q = v.clone().sub(at); if (Math.abs(q.dot(r1)) < half[0] && Math.abs(q.dot(u)) < half[1]) d = Math.max(d, q.dot(n1)); }
        // how far the back stands off where the fingers leave the palm, and at the far edge
        const line = v => d - v.clone().sub(at).dot(n1), e = line(wp('index_01')) + line(wp('ring_01')) + 0.9 * line(knuckle.clone().addScaledVector(f, 0.05)) + 0.35 * shift + 0.03 * tip * tip; if (!best || e < best.e) best = { e, d, tip, at, r1, n1, shift, stand: line(knuckle) }; }
      r = best.r1; n.copy(best.n1); C.copy(best.at).addScaledVector(n, best.d - 0.0008 + half[2]); report.palm = { points: palm.length, tip: Math.round(best.tip * 57.3), shift: best.shift, stand: +(1000 * best.stand).toFixed(1) }; }
    const local = p => { const v = p.clone().sub(C); return [v.dot(r), v.dot(u), v.dot(n)]; };
    const out = p => { const q = local(p).map((v, i) => Math.abs(v) - half[i]); return Math.hypot(...q.map(v => Math.max(0, v))) + Math.min(0, Math.max(...q)); };
    const tipOf = k => { const a = wp(`${k}_02`), b = wp(`${k}_03`); return b.clone().add(b.clone().sub(a).multiplyScalar(k === 'thumb' ? 0.95 : 0.9)); };
    const sunk = (ps, thick) => { let e = 0; for (let i = 0; i + 1 < ps.length; i++) for (let k = 0; k <= 5; k++) e += Math.max(0, thick - out(ps[i].clone().lerp(ps[i + 1], k / 5))) ** 2; return e; };
    const deep = (ps, thick) => { let e = 0; for (let i = 0; i + 1 < ps.length; i++) for (let k = 0; k <= 5; k++) e = Math.max(e, thick - out(ps[i].clone().lerp(ps[i + 1], k / 5))); return +(100 * e).toFixed(2); };
    // the least of a cost over a few angles, by steps that halve
    const settle = (a, cost, step, rounds = 9) => { let best = cost(a); for (let k = 0; k < rounds; k++, step /= 1.7) for (let go = true, m = 0; go && m < 30; m++) { go = false; for (let i = 0; i < a.length; i++) for (const d of [-step, step]) { const b = a.slice(); b[i] += d; const e = cost(b); if (e < best - 1e-12) { best = e; a = b; go = true; } } } return [a, best]; };
    for (const k of FINGERS) {
      const bs = [1, 2, 3].map(j => B[`${k}_0${j}_${side}`]), rest = bs.map(b => b.quaternion.clone()), d = wp(`${k}_02`).sub(wp(`${k}_01`)).normalize(), axis = d.clone().cross(n).normalize();
      const set = a => { bs.forEach((b, i) => b.quaternion.copy(rest[i])); bs[0].updateMatrixWorld(true); bs.forEach((b, i) => turn(b, axis, a[i])); };
      const cost = a => { set(a); const tip = tipOf(k), q = local(tip), lim = [[-0.35, 1.0], [0, 1.75], [0, 1.25]].reduce((e, [lo, hi], i) => e + Math.max(0, lo - a[i], a[i] - hi) ** 2, 0);
        // the tip's pad on the front edge, the finger itself outside the thing
        return (Math.max(0, out(tip) - flesh)) ** 2 + (q[0] - half[0] - 0.001) ** 2 + 0.7 * (q[2] - half[2] - 0.004) ** 2 + 6 * sunk([wp(`${k}_01`), wp(`${k}_02`), wp(`${k}_03`), tip], flesh) + 0.02 * lim + 2e-5 * (a[2] - 0.6 * a[1]) ** 2; };
      const [a, e] = [[0.1, 0.7, 0.5], [0.3, 1.1, 0.7], [0, 0.4, 0.9]].map(a0 => settle(a0, cost, 0.25)).sort((x, y) => x[1] - y[1])[0]; set(a); report[k] = { bend: a.map(v => Math.round(v * 57.3)), off: +(1000 * (out(tipOf(k)) - flesh)).toFixed(1), sunk: deep([wp(`${k}_01`), wp(`${k}_02`), wp(`${k}_03`), tipOf(k)], flesh) };
    }
    { const k = 'thumb', bs = [1, 2, 3].map(j => B[`${k}_0${j}_${side}`]), rest = bs.map(b => b.quaternion.clone()), thick = 0.0095, goal = C.clone().addScaledVector(r, -half[0] + 0.011).addScaledVector(n, half[2] + thick);
      const set = a => { bs.forEach((b, i) => b.quaternion.copy(rest[i])); bs[0].updateMatrixWorld(true); turn(bs[0], n, a[0]); turn(bs[0], u, a[1]); const d = wp('thumb_03').sub(wp('thumb_02')).normalize(), ax = d.cross(n).normalize(); turn(bs[1], ax, a[2]); turn(bs[2], ax, a[3]); };
      const cost = a => { set(a); const tip = tipOf(k), v = tip.clone().sub(goal), lim = [[-0.9, 0.9], [-0.9, 0.9], [-0.2, 0.8], [-0.25, 0.9]].reduce((e, [lo, hi], i) => e + Math.max(0, lo - a[i], a[i] - hi) ** 2, 0);
        return v.dot(r) ** 2 + v.dot(n) ** 2 + 0.05 * (v.dot(u) - 0.02) ** 2 + 6 * sunk([wp('thumb_02'), wp('thumb_03'), tip], thick) + 0.02 * lim + 4e-6 * a.reduce((e, x) => e + x * x, 0); };
      const [a] = [[0, 0, 0.1, 0.1], [0.4, 0.3, 0.2, 0.2], [-0.4, -0.3, 0.2, 0.2], [0.4, -0.3, 0.2, 0.2], [-0.4, 0.3, 0.2, 0.2]].map(a0 => settle(a0, cost, 0.25)).sort((x, y) => x[1] - y[1])[0]; set(a); report.thumb = { bend: a.map(v => Math.round(v * 57.3)), off: +(1000 * (out(tipOf(k)) - thick)).toFixed(1), sunk: deep([wp('thumb_02'), wp('thumb_03'), tipOf(k)], thick) }; }

    const shape = names.map(k => B[k].quaternion.clone()), basis = new THREE.Matrix4().makeBasis(r.clone().multiplyScalar(hands), u, n).setPosition(C), rel = hand.matrixWorld.clone(); { const p = V(), q = new THREE.Quaternion(), k = V(); rel.decompose(p, q, k); rel.compose(p, q, V(1, 1, 1)); }
    const inHand = rel.clone().invert().multiply(basis), toHand = inHand.clone().invert(), fIn = f.clone().applyQuaternion(wq(hand).invert()), tIn = t.clone().applyQuaternion(wq(hand).invert()), nIn = n.clone().applyQuaternion(wq(hand).invert());
    const fore = B[`lowerarm_${side}`], L1 = wp('upperarm').distanceTo(wp('lowerarm')), L2 = wp('lowerarm').distanceTo(h);
    const M = new THREE.Matrix4(), one = V(1, 1, 1);
    // the hand's place and turn when the thing is at a place, rolled by a about its normal
    const place = (at, N, U, a) => { const U1 = U.clone().applyAxisAngle(N, a), R1 = U1.clone().cross(N), p = V(), q = new THREE.Quaternion(); M.makeBasis(R1, U1, N).setPosition(at).multiply(toHand).decompose(p, q, V()); return { p, q }; };
    const elbowAt = (S, w, pole, a) => { const v = w.clone().sub(S), d = Math.min(v.length(), (L1 + L2) * 0.999), x = v.normalize(), along = (L1 * L1 - L2 * L2 + d * d) / (2 * d), up = Math.sqrt(Math.max(0, L1 * L1 - along * along)), y = pole.clone().sub(S); y.addScaledVector(x, -y.dot(x)).normalize().applyAxisAngle(x, a); return { E: S.clone().addScaledVector(x, along).addScaledVector(y, up), W: S.clone().addScaledVector(x, d), y }; };
    function hold({ at, normal, up, pole, roll = 0.35, swing = 0.9, give = 0.12, most = null }) {
      const N = normal.clone().normalize(), U = up.clone().addScaledVector(N, -up.dot(N)).normalize(), S = wp('upperarm');
      const Rt = U.clone().cross(N), lean2 = (v, g, k) => v.clone().applyAxisAngle(Rt, g).applyAxisAngle(U, k);
      const look = ([a, b, g, k]) => { const { p, q } = place(at, lean2(N, g, k), lean2(U, g, k), a), { E, W, y } = elbowAt(S, p, pole, b), d = W.clone().sub(E).normalize(), F = fIn.clone().applyQuaternion(q), flex = Math.asin(clamp(d.dot(nIn.clone().applyQuaternion(q)), -1, 1)), dev = Math.asin(clamp(d.dot(tIn.clone().applyQuaternion(q)), -1, 1));
        return { p, q, E, y, W, bend: d.angleTo(F), cost: (flex / 0.8) ** 2 + (dev / 0.38) ** 2 + 2 * Math.max(0, 0.2 - d.dot(F)) + (a / (roll + 1e-6)) ** 2 * 0.35 + ((g * g + k * k) / (give * give)) * 0.35 + (Math.max(0, Math.abs(a) - roll) * 40) ** 2 + (most ? ((Math.max(0, -flex - most.flex) + Math.max(0, flex - most.back) + Math.max(0, Math.abs(dev) - most.aside)) * 9) ** 2 : 0) + (b / swing) ** 2 * 0.5 + (Math.max(0, Math.abs(b) - swing * 1.4) * 40) ** 2 }; };
      const [x] = settle([0, 0, 0, 0], v => look(v).cost, 0.3, 10), g = look(x);
      rig.reach(side, g.p, S.clone().add(g.y)); names.forEach((k, i) => B[k].quaternion.copy(shape[i]));
      // the forearm turns over with the hand, as a real one does, so the wrist isn't wrung
      const ax = wp('hand').sub(wp('lowerarm')).normalize(), flat = v => v.addScaledVector(ax, -v.dot(ax)).normalize(), t0 = flat(tIn.clone().applyQuaternion(wq(hand))), t1 = flat(tIn.clone().applyQuaternion(g.q)), over = Math.atan2(t0.clone().cross(t1).dot(ax), t0.dot(t1)); turn(fore, ax, over * 0.6);
      hand.quaternion.copy(wq(fore).invert().multiply(g.q)); hand.updateMatrixWorld(true);
      const p = V(), q = new THREE.Quaternion(); hand.matrixWorld.decompose(p, q, V()); M.compose(p, q, one).multiply(inHand).decompose(p, q, V());
      return { C: p, q, N: V(0, 0, 1).applyQuaternion(q), U: V(0, 1, 0).applyQuaternion(q), R: V(1, 0, 0).applyQuaternion(q), strain: Math.round(g.bend * 57.3), over: Math.round(over * 57.3), miss: p.distanceTo(at) };
    }
    const check = p => { const f = [...FINGERS, 'thumb'].map(k => report[k]); return { fingertip: Math.max(...f.map(x => Math.abs(x.off))) / 10, sunk: Math.max(...f.map(x => x.sunk)), ...(p ? { wrist: p.strain, miss: +(100 * p.miss).toFixed(2) } : {}) }; };
    rig.reset(); return { hold, check, report };
  }
  function wrap(THREE, rig, side, dist, { flesh = 0.009, most = [1.3, 1.6, 1.0], spread = 0.3 } = {}) {
    const B = rig.bones, V = () => new THREE.Vector3(), wp = n => B[`${n}_${side}`].getWorldPosition(V()), wq = b => b.getWorldQuaternion(new THREE.Quaternion());
    const turn = (bone, axis, a) => { const w = wq(bone); bone.quaternion.copy(wq(bone.parent).invert().multiply(new THREE.Quaternion().setFromAxisAngle(axis, a).multiply(w))); bone.updateMatrixWorld(true); };
    rig.fingers(side, { index: 0, thumb: 0, close: 1 - spread });
    const palm = wp('middle_01').sub(wp('hand')).normalize().cross(wp('index_01').sub(wp('pinky_01'))).normalize(); if (side === 'r') palm.negate();
    for (const k of [...FINGERS, 'thumb']) {
      const thumb = k === 'thumb', bs = [1, 2, 3].map(j => B[`${k}_0${j}_${side}`]), d = wp(`${k}_02`).sub(wp(`${k}_01`)).normalize(), axis = d.cross(palm).normalize(), lim = thumb ? [0.3, 0.5, 0.7] : most;
      const clear = j => { const b = wp(`${k}_02`), c = wp(`${k}_03`), ps = [wp(`${k}_01`), b, c, c.clone().add(c.clone().sub(b).multiplyScalar(0.9))]; let m = Infinity; for (let i = j; i < 3; i++) for (let q = 1; q <= 4; q++) m = Math.min(m, dist(ps[i].clone().lerp(ps[i + 1], q / 4))); return m - flesh; };
      for (let j = 0; j < 3; j++) {
        let a = 0; if (clear(j) < 0) while (a > -0.5 && clear(j) < 0) { turn(bs[j], axis, -0.06); a -= 0.06; }
        for (let step = 0.16; step > 0.01; step /= 2) while (a + step <= lim[j]) { turn(bs[j], axis, step); if (clear(j) < 0) { turn(bs[j], axis, -step); break; } a += step; }
      }
    }
  }
  // a hand of a rig, with the ways its fingers, thumb and palm point once the fingers are straightened
  function handOf(THREE, rig, side) {
    const B = rig.bones, V = (x, y, z) => new THREE.Vector3(x, y, z), wp = n => B[`${n}_${side}`].getWorldPosition(V()), wq = b => b.getWorldQuaternion(new THREE.Quaternion()), bone = B[`hand_${side}`], names = [...FINGERS, 'thumb'].flatMap(f => [1, 2, 3].map(j => `${f}_0${j}_${side}`));
    const turn = (b, axis, a) => { const w = wq(b); b.quaternion.copy(wq(b.parent).invert().multiply(new THREE.Quaternion().setFromAxisAngle(axis, a).multiply(w))); b.updateMatrixWorld(true); };
    const axes = () => { const f = wp('middle_01').sub(wp('hand')).normalize(), t = wp('index_01').sub(wp('pinky_01')); t.addScaledVector(f, -t.dot(f)).normalize(); const n = f.clone().cross(t); return { f, t, n: side === 'r' ? n.negate() : n }; };
    // where the hand is, without its scale, and a frame fixed to it that comes back wherever the hand goes
    const now = () => { const p = V(), q = new THREE.Quaternion(); bone.updateWorldMatrix(true, false); bone.matrixWorld.decompose(p, q, V()); return new THREE.Matrix4().compose(p, q, V(1, 1, 1)); }, fix = m => { const own = now().invert().multiply(m); return () => now().multiply(own); };
    const shape = () => names.map(k => B[k].quaternion.clone()), wear = q => { names.forEach((k, i) => B[k].quaternion.copy(q[i])); bone.updateMatrixWorld(true); };
    const tip = k => { const a = wp(`${k}_02`), b = wp(`${k}_03`); return b.clone().add(b.clone().sub(a).multiplyScalar(0.9)); };
    return { V, wp, wq, turn, axes, fix, shape, wear, tip, bone, B };
  }
  // The middle line of one handle of a tool that is squeezed, down from its pivot, bowed out to one side. The other is its mirror
  const TOOL = { length: 0.13, bow: 0.012, thick: 0.0075, turn: 0.3 };
  const lever = (o = {}) => { const { length: L, bow: b } = { ...TOOL, ...o }; return [[0, 0], [-0.9, -0.2], [-1.2, -0.5], [-1.1, -0.8], [-0.8, -1]].map(([x, y]) => [x * b, y * L]); };
  function pliers(THREE, rig, { side = 'r', lean = 0.45, palm = 0.016, low = 0, flesh = 0.009, ...o } = {}) {
    const T = { ...TOOL, ...o }, H = handOf(THREE, rig, side), { V, wp } = H, path = lever(T), fits = {}, basis = (x, y, z, at) => new THREE.Matrix4().makeBasis(x, y, z).setPosition(at);
    function fit(open) {
      rig.fingers(side, { index: 0, thumb: 0, close: 0.9 }); const { f, n } = H.axes(), i = wp('index_01'), p = wp('pinky_01'), a = i.clone().addScaledVector(f, -0.012).sub(p.clone().addScaledVector(f, -0.03)).normalize(), x = n.clone().multiplyScalar(Math.cos(lean)).addScaledVector(f, Math.sin(lean)); x.addScaledVector(a, -x.dot(a)).normalize(); const z = x.clone().cross(a);
      const O = i.clone().lerp(p, 0.5).addScaledVector(f, -0.021).addScaledVector(n, palm + T.thick).addScaledVector(x, 1.2 * T.bow).addScaledVector(a, 0.5 * T.length - low), c = Math.cos(T.turn * open), s = Math.sin(T.turn * open), x2 = x.clone().multiplyScalar(c).addScaledVector(a, s), a2 = a.clone().multiplyScalar(c).addScaledVector(x, -s);
      const rods = [[x, a, 1], [x2, a2, -1]].map(([u, v, m]) => path.map(q => O.clone().addScaledVector(u, q[0] * m).addScaledVector(v, q[1])));
      const dist = q => { let d = Infinity; for (const r of rods) for (let k = 0; k + 1 < r.length; k++) { const e = r[k + 1].clone().sub(r[k]), v = q.clone().sub(r[k]); d = Math.min(d, v.addScaledVector(e, -clamp(v.dot(e) / e.lengthSq(), 0, 1)).length()); } return d - T.thick; };
      wrap(THREE, rig, side, dist, { flesh, spread: 0.1 });
      const gap = Math.max(...FINGERS.map(k => { const ps = [wp(`${k}_01`), wp(`${k}_02`), wp(`${k}_03`), H.tip(k)]; let d = Infinity; for (let j = 0; j < 3; j++) for (let q = 0; q <= 6; q++) d = Math.min(d, dist(ps[j].clone().lerp(ps[j + 1], q / 6)) - flesh); return Math.abs(d); }));
      return { q: H.shape(), palm: H.fix(basis(x, a, z, O)), fingers: H.fix(basis(x2, a2, z, O)), gap };
    }
    const at = open => { const k = clamp(open, 0, 1).toFixed(2), F = fits[k] = fits[k] || fit(+k); H.wear(F.q); return { palm: F.palm(), fingers: F.fingers(), gap: F.gap }; };
    return { at, check: () => ({ gap: +(100 * Math.max(...[0, 0.5, 1].map(u => at(u).gap))).toFixed(2) }) };
  }
  function card(THREE, rig, { side = 'l', bend = 0.12, thick = 0.002, flesh = 0.0085, down = 0.3 } = {}) {
    const H = handOf(THREE, rig, side), { V, wp, B } = H; let F = null;
    function fit() {
      rig.fingers(side, { index: bend, middle: bend, ring: bend * 1.1, pinky: bend * 1.3, thumb: 0, close: 0.8 }); const { f, t, n } = H.axes(), up = H.tip('middle').sub(wp('middle_01')).normalize(), N = n.clone().addScaledVector(up, -n.dot(up)).normalize(), X = up.clone().cross(N);
      const ref = wp('middle_01'), pads = [2.2, 1.45, 1.25, 1.05], d = Math.max(...['index', 'middle', 'ring', 'pinky'].flatMap(k => [wp(`${k}_01`), wp(`${k}_02`), wp(`${k}_03`), H.tip(k)].map((p, j) => p.sub(ref).dot(N) + flesh * pads[j]))) + thick / 2;
      const C = wp('index_01').lerp(wp('index_02'), 1 - down).lerp(wp('middle_02'), 0.25); C.addScaledVector(N, d - C.clone().sub(ref).dot(N)); const goal = C.clone().addScaledVector(N, thick / 2 + flesh), bs = [1, 2, 3].map(j => B[`thumb_0${j}_${side}`]), rest = bs.map(b => b.quaternion.clone()), hand = side === 'l' ? 1 : -1;
      const set = a => { bs.forEach((b, i) => b.quaternion.copy(rest[i])); bs[0].updateMatrixWorld(true); H.turn(bs[0], n, a[0] * hand); H.turn(bs[0], f, a[1] * hand); const ax = wp('thumb_03').sub(wp('thumb_02')).normalize().cross(t).normalize(); H.turn(bs[1], ax, -a[2]); H.turn(bs[2], ax, -a[3]); }, over = p => p.clone().sub(C).dot(N) - thick / 2 - flesh;
      const cost = a => { set(a); const e = H.tip('thumb'), lim = [[-0.9, 0.9], [-1.2, 1.2], [-0.3, 0.9], [-0.3, 1.0]].reduce((s, [lo, hi], i) => s + Math.max(0, lo - a[i], a[i] - hi) ** 2, 0); let sunk = 0; for (let k = 0; k <= 4; k++) { const p = wp('thumb_03').lerp(e, k / 4); sunk += Math.min(0, over(p)) ** 2; } return e.distanceToSquared(goal) + 3 * sunk + 0.02 * lim + 4e-6 * a.reduce((s, v) => s + v * v, 0); };
      const [a] = [[0, 0, 0.1, 0.1], [0.4, 0.4, 0.2, 0.2], [-0.4, 0.4, 0.2, 0.2], [0.4, -0.4, 0.2, 0.2], [-0.4, -0.4, 0.2, 0.2]].map(a0 => { let best = cost(a0), a = a0; for (let k = 0, step = 0.25; k < 9; k++, step /= 1.7) for (let go = true, m = 0; go && m < 30; m++) { go = false; for (let i = 0; i < 4; i++) for (const s of [-step, step]) { const b = a.slice(); b[i] += s; const e = cost(b); if (e < best - 1e-12) { best = e; a = b; go = true; } } } return [a, best]; }).sort((p, q) => p[1] - q[1])[0];
      set(a); const e = H.tip('thumb'), off = over(e), m = new THREE.Matrix4().makeBasis(X, up, N).setPosition(e.addScaledVector(N, -off - thick / 2 - flesh)), q = H.shape(); return { q, m: H.fix(m), bring: carrier(THREE, rig, H, side, m, () => H.wear(q)), off: Math.abs(off) };
    }
    const at = () => { F = F || fit(); H.wear(F.q); return F.m(); };
    const bring = (to, o) => { if (!F) { rig.reset(); F = fit(); } return F.bring(to, o); }; return { at, bring, check: () => { at(); return { off: +(100 * F.off).toFixed(2) }; } };
  }
  // the least of a cost over a few angles, by steps that halve
  const least = (a, cost, step = 0.3, rounds = 9) => { let best = cost(a); for (let k = 0; k < rounds; k++, step /= 1.7) for (let go = true, m = 0; go && m < 30; m++) { go = false; for (let i = 0; i < a.length; i++) for (const d of [-step, step]) { const b = a.slice(); b[i] += d; const e = cost(b); if (e < best - 1e-9) { best = e; a = b; go = true; } } } return [a, best]; };
  const past = (a, lim) => a.reduce((e, v, i) => e + Math.max(0, lim[i][0] - v, v - lim[i][1]) ** 2, 0), BEND = [[-0.3, 1.6], [-0.05, 1.85], [-0.1, 1.3], [-0.3, 0.3]], THUMB = [[-0.9, 0.9], [-1.3, 1.3], [-0.3, 0.9], [-0.4, 1.3]];
  // points along a finger from its knuckle to its tip, each with which of its three bones it is on
  const along = (H, k, n = 5) => { const ps = [H.wp(`${k}_01`), H.wp(`${k}_02`), H.wp(`${k}_03`), H.tip(k)], out = []; for (let i = 0; i < 3; i++) for (let q = 1; q <= n; q++) out.push([i, ps[i].clone().lerp(ps[i + 1], q / n)]); return out; };
  const seg = (p, a, b) => { const e = b.clone().sub(a), v = p.clone().sub(a); return v.addScaledVector(e, -clamp(v.dot(e) / (e.lengthSq() || 1), 0, 1)).length(); };
  // the turns of one finger, or of the thumb, as a few angles: set(a) bends it from how it is now
  function joints(H, k, side) {
    const { f, n, t } = H.axes(), hand = side === 'l' ? 1 : -1, bs = [1, 2, 3].map(j => H.B[`${k}_0${j}_${side}`]), rest = bs.map(b => b.quaternion.clone()), back = () => { bs.forEach((b, i) => b.quaternion.copy(rest[i])); bs[0].updateMatrixWorld(true); };
    if (k === 'thumb') { const w = n.clone().multiplyScalar(0.5).addScaledVector(t, -0.85); return a => { back(); H.turn(bs[0], n, a[0] * hand); H.turn(bs[0], f, a[1] * hand); const ax = H.wp('thumb_03').sub(H.wp('thumb_02')).normalize().cross(w).normalize(); H.turn(bs[1], ax, a[2]); H.turn(bs[2], ax, a[3]); }; }
    const axis = H.wp(`${k}_02`).sub(H.wp(`${k}_01`)).normalize().cross(n).normalize(); return a => { back(); if (a[3]) H.turn(bs[0], n, a[3] * hand); const x = axis.clone().applyAxisAngle(n, (a[3] || 0) * hand); bs.forEach((b, i) => H.turn(b, x, a[i])); };
  }
  // the arm that brings a thing fixed to its hand, whose frame is m now, to a place. free is what may turn: 'y' about its own length, 'all' any way
  function carrier(THREE, rig, H, side, m, wear) {
    const { V, wp, wq, bone } = H, Q = () => new THREE.Quaternion(), now = () => { const p = V(), q = Q(); bone.updateWorldMatrix(true, false); bone.matrixWorld.decompose(p, q, V()); return { p, q }; }, was = now(), own = new THREE.Matrix4().compose(was.p, was.q, V(1, 1, 1)).invert().multiply(m), toHand = own.clone().invert(), ownQ = Q().setFromRotationMatrix(own), ownP = V().setFromMatrixPosition(own);
    return (to, { pole = wp('lowerarm'), free = null, by = rig.reach } = {}) => {
      const M = to.clone(), p = V(), q = Q(), h = now();
      if (free === 'all') { const c = V().setFromMatrixPosition(to), o = ownP.clone().applyQuaternion(h.q); q.setFromUnitVectors(o.clone().normalize(), c.clone().sub(h.p).normalize()).multiply(h.q); p.copy(c).sub(ownP.clone().applyQuaternion(q)); }
      else { if (free === 'y') { const a = Q().setFromRotationMatrix(M).invert().multiply(h.q).multiply(ownQ); M.multiply(new THREE.Matrix4().makeRotationY(2 * Math.atan2(a.y, a.w))); } M.multiply(toHand).decompose(p, q, V()); }
      by(side, p, pole); bone.quaternion.copy(wq(bone.parent).invert().multiply(q)); bone.updateMatrixWorld(true); wear(); return wp('hand').distanceTo(p);
    };
  }
  // how high a point is over the palm's skin, from the skin itself, or for a rig without one from an ordinary palm
  function palmOf(THREE, rig, H, side) {
    const { f, n, t } = H.axes(), o = H.wp('hand'), long = H.wp('middle_01').distanceTo(o), N = 14, map = new Float32Array(N * N).fill(-1), place = p => { const v = p.clone().sub(o); return [v.dot(f) / long, v.dot(t) / long + 0.5, v.dot(n)]; }, mesh = rig.meshes && Object.values(rig.meshes).find(m => m.isSkinnedMesh && /body/.test(m.name)), own = new RegExp(`^(hand|(index|middle|ring|pinky)_01)_${side}$`), pts = [];
    if (mesh) { const J = mesh.geometry.attributes.skinIndex, W = mesh.geometry.attributes.skinWeight, nm = mesh.skeleton.bones.map(b => b.name), p = H.V(); mesh.skeleton.update(); mesh.updateMatrixWorld(true); for (let i = 0; i < J.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (own.test(nm[J.getComponent(i, k)])) w += W.getComponent(i, k); if (w < 0.55) continue; mesh.getVertexPosition(i, p); const q = mesh.localToWorld(p.clone()), [a, b, h] = place(q); if (h > 0) { pts.push(q); if (a > 0 && a < 1.25 && b >= 0 && b < 1) for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) { const u = Math.floor(a / 1.25 * N) + x, v = Math.floor(b * N) + y; if (u >= 0 && v >= 0 && u < N && v < N) map[u * N + v] = Math.max(map[u * N + v], h); } } } }
    const over = p => { const [a, b, h] = place(p); if (a > 1.02 || a < 0 || b < 0 || b >= 1) return Infinity; if (!pts.length) return h - long * (0.19 - 1.4 * Math.max(0, a - 0.92)); const v = map[Math.floor(a / 1.25 * N) * N + Math.floor(b * N)]; return v < 0 ? Infinity : h - v; };
    return { over, pts, n };
  }
  function fit(THREE, rig, side, dist, { flesh = 0, fingers = [...FINGERS, 'thumb'] } = {}) {
    const H = handOf(THREE, rig, side), skin = flesh || H.wp('middle_01').distanceTo(H.wp('hand')) * FLESH, out = {};
    for (const k of fingers) { let d = Infinity; for (const [, p] of along(H, k)) d = Math.min(d, dist(p) - skin); out[k] = { sunk: Math.max(0, -d), off: Math.max(0, d) }; }
    return out;
  }
  const FLESH = 0.075;
  function thing(THREE, rig, { side = 'r', dist, lay, from = [0.6, 0.8, 0.5], spread = 0.1, fan = 0, thumb = null, flesh = 0 } = {}) {
    const H = handOf(THREE, rig, side), { V, wp } = H; rig.reset(); rig.fingers(side, { index: 0, thumb: 0, close: 1 - spread });
    const axes = H.axes(), long = wp('middle_01').distanceTo(wp('hand')), skin = flesh || long * FLESH, info = { THREE, ...axes, wp, long, flesh: skin, side }, palm = palmOf(THREE, rig, H, side), m = lay(info); { const b = m.clone().invert(); let d = 0; for (let go = 0; go < 6; go++) { const deep = palm.pts.reduce((e, p) => Math.max(e, -dist(p.clone().addScaledVector(axes.n, -d).applyMatrix4(b))), 0); if (deep < 0.0015) break; d += deep; } m.setPosition(V().setFromMatrixPosition(m).addScaledVector(axes.n, d)); info.up = d; }
    const inv = m.clone().invert(), far = p => dist(p.clone().applyMatrix4(inv)) - skin, mm = 1000;
    const rods = [], others = p => { let d = Infinity; for (const [a, b] of rods) d = Math.min(d, seg(p, a, b) - 1.9 * skin); return d; };
    for (const k of FINGERS) {
      const set = joints(H, k, side), start = Array.isArray(from) ? from : from[k] || from.all, cost = a => {
        set(a); const near = [Infinity, Infinity, Infinity]; let e = 0; for (const [i, p] of along(H, k)) { const d = far(p) * mm; near[i] = Math.min(near[i], d); if (d < 0) e += 0.6 * d * d; if (i) { const h = (palm.over(p) - 0.8 * skin) * mm; if (h < 0) e += 0.3 * h * h; } }
        return e + [0.02, 0.05, 0.08].reduce((s, w, i) => s + w * Math.min(40, Math.max(0, near[i])) ** 2, 0) + 4000 * past(a, BEND) + 6 * (a[2] - 0.65 * a[1]) ** 2 + 25 * (a[3] || 0) ** 2 + 1.5 * start.reduce((s, v, i) => s + (a[i] - v) ** 2, 0); };
      const [a] = [[...start, 0], [start[0] * 0.6, start[1] * 0.7, start[2] * 0.6, 0], [start[0], start[1] * 1.3, start[2] * 1.2, 0]].map(a0 => least(fan ? a0 : a0.slice(0, 3), cost)).sort((x, y) => x[1] - y[1])[0]; set(a); const ps = [wp(`${k}_01`), wp(`${k}_02`), wp(`${k}_03`), H.tip(k)]; rods.push([ps[1], ps[2]], [ps[2], ps[3]]);
    }
    { const set = joints(H, 'thumb', side), goal = thumb && thumb({ ...info, m, tip: H.tip }), cost = a => {
        set(a); let e = 0, near = Infinity; for (const [i, p] of along(H, 'thumb')) { if (!i) continue; const d = far(p) * mm, o = others(p) * mm; near = Math.min(near, d); if (d < 0) e += 0.6 * d * d; if (o < 0) e += 0.3 * o * o; }
        const tip = H.tip('thumb'); return e + 0.08 * Math.min(40, Math.max(0, far(tip) * mm, near)) ** 2 + (goal ? 0.08 * (tip.distanceTo(goal) * mm) ** 2 : 0) + 4000 * past(a, THUMB) + 4 * a.reduce((s, v) => s + v * v, 0); };
      const [a] = [[0, 0, 0.1, 0.1], [0.4, 0.5, 0.2, 0.2], [-0.4, 0.5, 0.2, 0.2], [0.4, -0.5, 0.2, 0.2], [-0.4, -0.5, 0.2, 0.2]].map(a0 => least(a0, cost)).sort((x, y) => x[1] - y[1])[0]; set(a); }
    const shape = H.shape(), at = H.fix(m), wear = (k = 1) => { H.wear(k >= 1 ? shape : H.shape().map((q, i) => q.slerp(shape[i], k))); return self; }, within = p => dist(p.clone().applyMatrix4(at().invert())), bring = carrier(THREE, rig, H, side, m, () => wear());
    const check = () => { const F = fit(THREE, rig, side, within, { flesh: skin }), c = v => +(100 * v).toFixed(2); return { sunk: c(Math.max(...Object.values(F).map(v => v.sunk))), off: c(Math.max(...Object.values(F).map(v => v.off))), each: Object.fromEntries(Object.entries(F).map(([k, v]) => [k, c(v.sunk ? -v.sunk : v.off)])) }; };
    const self = { side, wear, at, bring, dist: within, check }; rig.reset(); return self;
  }
  // scissors: two fingers through one loop, the first finger ahead of it and the thumb through the other, which opens them
  function scissors(THREE, rig, { side = 'r', tool, most = 0.42, flesh = 0 } = {}) {
    const H = handOf(THREE, rig, side), { V, wp } = H; rig.reset(); rig.fingers(side, { index: 0, thumb: 0, close: 0.95 });
    const { f, n, t } = H.axes(), skin = flesh || wp('middle_01').distanceTo(wp('hand')) * FLESH, mm = 1000, bend = {}; for (const [k, a] of [['middle', [0.85, 1.0, 0.4]], ['ring', [0.95, 1.05, 0.45]]]) { bend[k] = joints(H, k, side); bend[k](a); }
    const mid = k => wp(`${k}_02`).lerp(wp(`${k}_03`), 0.55), a = mid('middle'), b = mid('ring'), F = tool.fingers, T = tool.thumb;
    let z = wp('middle_03').sub(wp('middle_02')).normalize().add(wp('ring_03').sub(wp('ring_02')).normalize()).normalize(); const row = a.clone().sub(b); row.addScaledVector(z, -row.dot(z)).normalize(); if (row.clone().cross(z).dot(t.clone().sub(f)) < 0) z.negate();
    const y = row.clone().applyAxisAngle(z, F.lean), x = y.clone().cross(z), O = a.clone().lerp(b, 0.5).addScaledVector(x, -F.loop[0]).addScaledVector(y, -F.loop[1]), m = new THREE.Matrix4().makeBasis(x, y, z).setPosition(O), inv = m.clone().invert(), far = p => F.dist(p.clone().applyMatrix4(inv)) - skin, rods = [];
    for (const [k, from] of [['index', [0.5, 0.7, 0.4]], ['middle', [0.85, 1.0, 0.4]], ['ring', [0.95, 1.05, 0.45]], ['pinky', [1.05, 1.1, 0.6]]]) {
      const through = k === 'middle' ? a : k === 'ring' ? b : null, set = bend[k] || joints(H, k, side), cost = v => { set(v); let e = 0, near = Infinity; for (const [, p] of along(H, k)) { const d = far(p) * mm; near = Math.min(near, d); if (d < 0) e += 0.6 * d * d; } return e + (through ? 0.4 * (mid(k).distanceTo(through) * mm) ** 2 : 0.05 * Math.min(40, Math.max(0, near)) ** 2) + 4000 * past(v, BEND) + 30 * from.reduce((s, q, i) => s + (v[i] - q) ** 2, 0); };
      set(least(from, cost)[0]); const ps = [wp(`${k}_01`), wp(`${k}_02`), wp(`${k}_03`), H.tip(k)]; rods.push([ps[0], ps[1]], [ps[1], ps[2]], [ps[2], ps[3]]);
    }
    const hold = H.fix(m), bring = carrier(THREE, rig, H, side, m, () => {}), set = joints(H, 'thumb', side), N = 6, fits = []; let last = null;
    for (let i = 0; i <= N; i++) {
      const M = m.clone().multiply(new THREE.Matrix4().makeRotationZ(most * i / N)), back = M.clone().invert(), hole = V(T.loop[0], T.loop[1], 0).applyMatrix4(M), cost = v => {
        set(v); let e = 0; for (const [j, p] of along(H, 'thumb')) { if (!j) continue; const d = (T.dist(p.clone().applyMatrix4(back)) - skin) * mm; if (d < 0) e += 1.5 * d * d; for (const [p0, p1] of rods) { const o = (seg(p, p0, p1) - 1.6 * skin) * mm; if (o < 0) e += 0.3 * o * o; } }
        const p = wp('thumb_03'), q = H.tip('thumb'), d = q.clone().sub(p), k = clamp(-p.clone().sub(hole).dot(z) / (d.dot(z) || 1e-9), 0.1, 0.8); return e + 1.2 * (p.addScaledVector(d, k).distanceTo(hole) * mm) ** 2 + 40 * (1 - Math.abs(d.normalize().dot(z))) + 4000 * past(v, THUMB) + 4 * v.reduce((s, w) => s + w * w, 0); };
      const [v, e] = [...(last ? [last] : []), [0, 0, 0.1, 0.1], [0.4, 0.5, 0.2, 0.2], [-0.4, 0.5, 0.2, 0.2], [0.4, -0.5, 0.2, 0.2], [-0.4, -0.5, 0.2, 0.2], [0.2, 1.1, 0.5, 0.5], [-0.6, 1.1, 0.5, 0.8], [0.6, -1.1, 0.5, 0.5]].map(q => least(q, cost)).sort((p, q) => p[1] - q[1])[0]; last = v; set(v); fits.push({ q: H.shape(), e });
    }
    const at = open => { const u = clamp(open, 0, 1) * N, i = Math.min(N - 1, Math.floor(u)); H.wear(fits[i].q.map((q, j) => q.clone().slerp(fits[i + 1].q[j], u - i))); const M = hold(); return { fingers: M, thumb: M.clone().multiply(new THREE.Matrix4().makeRotationZ(most * u / N)) }; };
    const check = () => { let sunk = 0; for (let i = 0; i <= 2 * N; i++) { const M = at(i / N / 2); for (const [k, fs] of [['fingers', FINGERS], ['thumb', ['thumb']]]) { const back = M[k].clone().invert(); sunk = Math.max(sunk, ...Object.values(fit(THREE, rig, side, p => tool[k].dist(p.clone().applyMatrix4(back)), { flesh: skin, fingers: fs })).map(v => v.sunk)); } } return { sunk: +(100 * sunk).toFixed(2), miss: +Math.sqrt(Math.max(...fits.map(q => q.e))).toFixed(1) }; };
    rig.reset(); return { side, at, bring, check };
  }
  function pair(THREE, top, low, gap = 0.085) {
    const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), parts = m => { const x = V(), y = V(), z = V(); m.extractBasis(x, y, z); return { x, y, p: V().setFromMatrixPosition(m) }; }, make = (y, x, p) => { const X = x.clone().addScaledVector(y, -x.dot(y)).normalize(); return new THREE.Matrix4().makeBasis(X, y, X.clone().cross(y)).setPosition(p); };
    return {
      at() { const a = parts(top.at()), b = parts(low.at()), y = a.y.clone().add(b.y).normalize(); return make(y, b.x, a.p.addScaledVector(y, -gap / 2).add(b.p.addScaledVector(y, gap / 2)).multiplyScalar(0.5)); },
      bring(m, o = {}) { const { y, x, p } = parts(m); return Math.max(...[[top, 0.5], [low, -0.5]].map(([h, k]) => h.bring(make(y, x, p.clone().addScaledVector(y, k * gap)), { free: 'y', ...o, pole: o.pole && o.pole[h.side] }))); },
    };
  }
  return { create, wrap, pliers, lever, card, fit, thing, pair, scissors };
})();
if (typeof module !== 'undefined') module.exports = Grip;
