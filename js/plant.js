// Plant: sets the feet of a rigged three.js figure on the ground. Reaching an ankle to a height leaves the foot turned with
// the shin, so a bent knee tips the sole up on its heel and a wide stance rolls it on its edge. Here the sole is measured from
// the shoe itself, laid flat on whatever is under it, and the leg is bent to suit. A lifted heel turns about the ball of the
// foot, with the toes left flat, and lifted toes turn about the heel.
//
//   const feet = Plant.create(THREE, rig);
//   feet.set('l', { at, normal, toe, pole, pitch: 0.3 });
//
//   Plant.create(THREE, rig, { shoe })   measures the soles. rig needs bones (by the game-engine rig's names, thigh_l to
//     ball_l), meshes, reset(), place(pos, yaw) and step(side, ankle, pole). shoe is the mesh to measure, found by the name
//     shoe if left out, or else the body. It leaves the rig reset, at the origin.
//   set(side, o)   stands a foot with the sole under its ankle at `at`, on ground whose up is normal (straight up), pointing
//     along toe, the knee toward pole. pitch lifts the heel, or the toes when it is below 0, in radians. contact, 1 to 0, lets
//     the foot go as it leaves the ground: at 0 the ankle is at `free`, turned with the shin and pointed by `point`. It
//     returns short, how far the leg fell short of the ground in metres: lower the hips by about that much.
//   height   the ankle's height above the sole, in metres
//   check(side, ground)   ground(x, z) is its height there. It returns sink and hover, how far the lowest part of the sole is
//     under or over it, and tilt, the sole's angle to level, in centimetres and degrees.
const Plant = (function () {
  'use strict';
  function create(THREE, rig, { shoe = null } = {}) {
    const B = rig.bones, V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), wp = n => B[n].getWorldPosition(V()), wq = b => b.getWorldQuaternion(new THREE.Quaternion()), ms = Object.values(rig.meshes);
    rig.reset(); rig.place([0, 0, 0], 0);
    const mesh = shoe || ms.find(m => m.isSkinnedMesh && /shoe|boot|sneaker/.test(m.name)) || ms.find(m => /body/.test(m.name)), nm = mesh.skeleton.bones.map(b => b.name), J = mesh.geometry.attributes.skinIndex, W = mesh.geometry.attributes.skinWeight, F = {};
    mesh.skeleton.update(); mesh.updateMatrixWorld(true);
    for (const s of 'lr') {
      const pts = []; for (let i = 0; i < J.count; i++) { let w = 0, toes = 0; for (let k = 0; k < 4; k++) { const b = nm[J.getComponent(i, k)]; if (b === `foot_${s}`) w += W.getComponent(i, k); if (b === `ball_${s}`) toes += W.getComponent(i, k); } if (w + toes > 0.5) pts.push(Object.assign(mesh.localToWorld(mesh.getVertexPosition(i, V())), { toes: toes > w })); }
      const low = Math.min(...pts.map(p => p.y)), sole = pts.filter(p => p.y < low + 0.012), ankle = wp(`foot_${s}`), ball = wp(`ball_${s}`), ahead = ball.clone().sub(ankle).setY(0).normalize(), along = p => p.clone().sub(ankle).dot(ahead), q = wq(B[`foot_${s}`]), inv = q.clone().invert();
      const ballInv = wq(B[`ball_${s}`]).invert(), to = p => ({ toes: p.toes, at: p.toes ? p.clone().sub(ball).applyQuaternion(ballInv) : p.clone().sub(ankle).applyQuaternion(inv) });
      // the sole's points are kept in the space of the bone that moves them, the foot or its toes
      F[s] = { q, height: ankle.y - low, ahead, ball: along(ball), heel: Math.min(...sole.map(along)), sole: sole.filter((_, i) => i % Math.ceil(sole.length / 80) === 0).map(to), up: UP.clone().applyQuaternion(inv) };
    }
    const turnTo = (b, q) => { b.quaternion.copy(wq(b.parent).invert().multiply(q)); b.updateMatrixWorld(true); };
    function set(side, { at, normal = UP, toe = V(0, 0, 1), pole, pitch = 0, contact = 1, free = null, point = 0 }) {
      const f = F[side], bone = B[`foot_${side}`], ballB = B[`ball_${side}`], n = normal.clone().normalize(), a = toe.clone().addScaledVector(n, -toe.dot(n)).normalize(), across = n.clone().cross(a), lift = new THREE.Quaternion().setFromAxisAngle(across, pitch);
      const basis = (x, y, z) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)), flat = basis(across, n, a).multiply(basis(UP.clone().cross(f.ahead), UP, f.ahead).invert()).multiply(f.q);
      const hinge = at.clone().addScaledVector(a, pitch > 0 ? f.ball : f.heel), ankle = at.clone().addScaledVector(n, f.height).sub(hinge).applyQuaternion(lift).add(hinge), k = Math.min(1, Math.max(0, contact)), goal = free && k < 1 ? free.clone().lerp(ankle, k) : ankle;
      rig.step(side, goal, pole); const short = wp(`foot_${side}`).distanceTo(goal);
      if (point) turnTo(bone, new THREE.Quaternion().setFromAxisAngle(across, point).multiply(wq(bone)));
      const q = lift.clone().multiply(flat); turnTo(bone, k < 1 ? wq(bone).slerp(q, k) : q);
      if (ballB && pitch > 0 && k > 0) turnTo(ballB, new THREE.Quaternion().setFromAxisAngle(across, -pitch * k).multiply(wq(ballB)));
      return short;
    }
    function check(side, ground = () => 0) {
      const f = F[side], q = wq(B[`foot_${side}`]), p0 = wp(`foot_${side}`), qt = wq(B[`ball_${side}`]), pt = wp(`ball_${side}`), d = f.sole.map(({ toes, at }) => { const w = at.clone().applyQuaternion(toes ? qt : q).add(toes ? pt : p0); return w.y - ground(w.x, w.z); }), low = Math.min(...d);
      return { sink: +(100 * Math.max(0, -low)).toFixed(2), hover: +(100 * Math.max(0, low)).toFixed(2), tilt: +(57.3 * f.up.clone().applyQuaternion(q).angleTo(UP)).toFixed(1) };
    }
    rig.reset(); return { set, check, height: (F.l.height + F.r.height) / 2, feet: F };
  }
  return { create };
})();
