// Reach: a rigged three.js figure's arm that moves from the shoulder blade. Solving the elbow alone leaves the shoulder where
// it rests, so a raised arm looks pinned on, and swings the upper arm round without turning it, so the elbow bends
// sideways. Here the collarbone lifts and comes forward with the hand, and the upper arm turns until the elbow bends the way
// an elbow does.
//
//   const arm = Reach.create(THREE, rig); rig.reach = arm.reach;       // everything that reaches now does it this way
//
//   Reach.create(THREE, rig, { lift: 0.42, fore: 0.3, back: 0.25, turn: 1 })   rig needs bones (by the game-engine rig's names,
//     clavicle_l to hand_r), reset() and its own reach(side, wrist, pole). lift, fore and back are the most the collarbone
//     moves up, forward and back, in radians, and turn how much of the upper arm's turning is done, 0 to 1.
//   reach(side, wrist, pole)   calling it again starts from the collarbone as it was posed, so it never adds up
//   wring(side, k)   shares k of the hand's turning over with the forearm, 0.5 unless given, for a hand set after the reach.
//     The hand itself stays as it is.
//   bent(side)       the elbow's bend, the wrist's, and how far the elbow is from bending its own way, in degrees
const Reach = (function () {
  'use strict';
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), io = k => k * k * (3 - 2 * k);
  function create(THREE, rig, { lift = 0.42, fore = 0.3, back = 0.25, turn: share = 1 } = {}) {
    const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), B = rig.bones, wp = n => B[n].getWorldPosition(V()), wq = b => b.getWorldQuaternion(Q()), solve = rig.reach, was = {};
    const turn = (b, axis, a) => { b.quaternion.copy(wq(b.parent).invert().multiply(Q().setFromAxisAngle(axis, a).multiply(wq(b)))); b.updateMatrixWorld(true); };
    rig.reset(); const r0 = rig.root.getWorldQuaternion(Q()).invert(), chest = r0.clone().multiply(wq(B.spine_03)), F = {};
    // which way each upper arm's front faces, and each hand's thumb side, kept in the bone's own space
    for (const s of 'lr') { const ahead = V(0, 0, 1).applyQuaternion(rig.root.getWorldQuaternion(Q())), ua = wp(`lowerarm_${s}`).sub(wp(`upperarm_${s}`)).normalize(), across = wp(`index_01_${s}`).sub(wp(`pinky_01_${s}`)); F[s] = { front: ahead.addScaledVector(ua, -ahead.dot(ua)).normalize().applyQuaternion(wq(B[`upperarm_${s}`]).invert()), thumb: across.clone().applyQuaternion(wq(B[`hand_${s}`]).invert()), thumbF: across.applyQuaternion(wq(B[`lowerarm_${s}`]).invert()), len: wp(`upperarm_${s}`).distanceTo(wp(`lowerarm_${s}`)) + wp(`lowerarm_${s}`).distanceTo(wp(`hand_${s}`)) }; }
    const flat = (v, ax) => v.addScaledVector(ax, -v.dot(ax)).normalize(), angle = (a, b, ax) => Math.atan2(a.clone().cross(b).dot(ax), a.dot(b));
    // the axis system of the chest: right to left, up, forward
    const axes = () => { const q = wq(B.spine_03).multiply(chest.clone().invert()); return [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)].map(v => v.applyQuaternion(q)); };
    function hinge(side) {
      const u = B[`upperarm_${side}`], S = wp(`upperarm_${side}`), E = wp(`lowerarm_${side}`), H = wp(`hand_${side}`), ax = E.clone().sub(S).normalize(), d = H.clone().sub(E).normalize(), flex = d.clone().addScaledVector(ax, -d.dot(ax)), n = flex.length(); if (n < 1e-3) return 0;
      return angle(flat(F[side].front.clone().applyQuaternion(wq(u)), ax), flex.normalize(), ax);
    }
    function reach(side, target, pole) {
      const c = B[`clavicle_${side}`], w = was[side]; if (w && Math.abs(c.quaternion.dot(w.post)) > 1 - 1e-9) { c.quaternion.copy(w.pre); c.updateMatrixWorld(true); } const pre = c.quaternion.clone(), out = side === 'l' ? 1 : -1;
      const [X, Y, Z] = axes(), S = wp(`upperarm_${side}`), L = F[side].len, d = target.clone().sub(S), far = clamp((d.length() / L - 0.85) / 0.3), up = d.dot(Y) / L, on = d.dot(Z) / L, a = lift * io(clamp((up + 0.55) / 1.5)) + 0.12 * far * clamp(up * 2, -1, 1), b = on > 0 ? fore * clamp(on) + 0.12 * far * clamp(on * 2) : -back * clamp(-on * 1.6);
      turn(c, Z, a * out); turn(c, Y, -b * out); was[side] = { pre, post: c.quaternion.clone() }; solve(side, target, pole);
      const E = wp(`lowerarm_${side}`), ax = E.clone().sub(wp(`upperarm_${side}`)).normalize(), f = wp(`hand_${side}`).sub(E).normalize(), n = f.addScaledVector(ax, -f.dot(ax)).length(), k = share * io(clamp((n - 0.05) / 0.3)); void X;
      if (k > 0) { const g = clamp(hinge(side), -2.4, 2.4) * k, fq = wq(B[`lowerarm_${side}`]); void fq; const h = wp(`hand_${side}`), e = wp(`lowerarm_${side}`); turn(B[`upperarm_${side}`], ax, g); const la = B[`lowerarm_${side}`], from = wp(`hand_${side}`).sub(e).normalize(), to = h.sub(e).normalize(); la.quaternion.copy(wq(la.parent).invert().multiply(Q().setFromUnitVectors(from, to).multiply(wq(la)))); la.updateMatrixWorld(true); }
      return rig;
    }
    function wring(side, k = 0.5) {
      const h = B[`hand_${side}`], la = B[`lowerarm_${side}`], q = wq(h), ax = wp(`hand_${side}`).sub(wp(`lowerarm_${side}`)).normalize(), a = angle(flat(F[side].thumbF.clone().applyQuaternion(wq(la)), ax), flat(F[side].thumb.clone().applyQuaternion(q), ax), ax);
      turn(la, ax, a * k); h.quaternion.copy(wq(la).invert().multiply(q)); h.updateMatrixWorld(true); return a;
    }
    const bent = side => { const S = wp(`upperarm_${side}`), E = wp(`lowerarm_${side}`), H = wp(`hand_${side}`), a = E.clone().sub(S), b = H.clone().sub(E), m = wp(`middle_01_${side}`).sub(H); return { elbow: Math.round(57.3 * a.angleTo(b)), wrist: Math.round(57.3 * b.angleTo(m)), off: Math.round(57.3 * hinge(side)) }; };
    rig.reset(); return { reach, wring, bent };
  }
  return { create };
})();
if (typeof module !== 'undefined') module.exports = Reach;
