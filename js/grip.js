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
  return { create, wrap };
})();
