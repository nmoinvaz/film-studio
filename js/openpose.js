// OpenPose skeletons of the drawn figures, for steering an AI video or picture model with a film's own movement. The
// models that take a pose (ControlNet's OpenPose, Wan's Fun Control, VACE and others) read a picture of coloured sticks
// on black: 18 body points, each limb and joint in its own set colour. This draws that picture from the figures the
// movement modules pose, so a walk or a wave planned here can be handed to a model that paints the person.
//
//   const ch = Charcoal.create(env), P = People.create(ch), B3 = Body3D.create(ch, P), OP = OpenPose.create(B3);
//   const man = OP.points(ctx, { body: 'man' }, pose, x, y, s, yaw);   // the arguments Body3D.draw takes
//   OP.draw(ctx, [man, woman], { width: 832, height: 480 });            // black, then everyone, the last in front
//
// points gives [x, y] for each point, in the order the models expect, or null for one that is out of sight: the eyes and
// nose of someone facing away, the far ear in profile. "Right" is the person's own right. draw takes them in any order
// of depth. A film whose draw does this and nothing else is a pose video once `pix video` has written it.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.OpenPose = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const NAMES = ['nose', 'neck', 'rightShoulder', 'rightElbow', 'rightWrist', 'leftShoulder', 'leftElbow', 'leftWrist',
    'rightHip', 'rightKnee', 'rightAnkle', 'leftHip', 'leftKnee', 'leftAnkle', 'rightEye', 'leftEye', 'rightEar', 'leftEar'];
  // the limbs in the order they are painted, as pairs of points, the nth in the nth colour
  const LIMBS = [[1, 2], [1, 5], [2, 3], [3, 4], [5, 6], [6, 7], [1, 8], [8, 9], [9, 10], [1, 11], [11, 12], [12, 13],
    [1, 0], [0, 14], [14, 16], [0, 15], [15, 17]];
  const COLOURS = [[255, 0, 0], [255, 85, 0], [255, 170, 0], [255, 255, 0], [170, 255, 0], [85, 255, 0], [0, 255, 0], [0, 255, 85], [0, 255, 170],
    [0, 255, 255], [0, 170, 255], [0, 85, 255], [0, 0, 255], [85, 0, 255], [170, 0, 255], [255, 0, 255], [255, 0, 170], [255, 0, 85]];
  // the face on Body3D's head, whose ball is 10.5 across the middle: [forward, down, to the near side], and how far
  // it may turn from us, as the depth of the way it faces, before it is out of sight
  const FACE = { nose: [11.5, 1.5, 0, -0.1], eye: [8.9, -2, 4.2, -0.05], ear: [0, 0, 10, -0.35] };

  function create(B3) {
    // Body3D works out the joints as it draws, so it is asked to draw nothing: neither its solids nor its guides
    function points(g, look, pose, x, y, s, yaw = 0) {
      const J = B3.draw(g, look, pose, x, y, s, yaw, { firm: 0, guides: 0 }), S = J.S3, k = S.B.head, nod = S.lean + S.tilt * 0.8;
      const c = Math.cos(nod), n = Math.sin(nod), ce = Math.cos(B3.elev), se = Math.sin(B3.elev);
      const turned = ([a, b, z]) => [a * c - b * n, a * n + b * c, z];
      const depth = v => (v[0] * Math.sin(yaw) + v[2] * Math.cos(yaw)) * ce - v[1] * se;
      // Body3D's near side, when it faces right, is the figure's own right
      const face = (f, side) => {
        const v = turned([f[0], f[1], f[2] * side]), l = Math.hypot(v[0], v[1], v[2]);
        return depth(v) / l < f[3] ? null : J.at([S.head[0] + v[0] * k, S.head[1] + v[1] * k, v[2] * k]);
      };
      const arm = i => [S.arms[i].sh, S.arms[i].el, S.arms[i].wr].map(J.at), leg = i => [S.legs[i].hip, S.legs[i].knee, S.legs[i].ankle].map(J.at);
      const R = arm(1), L = arm(0), neck = [(R[0][0] + L[0][0]) / 2, (R[0][1] + L[0][1]) / 2];
      return [face(FACE.nose, 0), neck, ...R, ...L, ...leg(1), ...leg(0), face(FACE.eye, 1), face(FACE.eye, -1), face(FACE.ear, 1), face(FACE.ear, -1)];
    }
    return { points, draw };
  }

  // Paints people, each a list of 18 points, the last in front. With a width and a height it paints the black first.
  // size is half a limb's thickness in pixels: the models learned it as 4 on pictures 512 pixels across.
  function draw(g, people, o = {}) {
    const size = o.size || 4, rgb = (c, k) => `rgb(${c.map(v => Math.floor(v * k)).join(',')})`;
    g.save();
    if (o.width) { g.fillStyle = '#000'; g.fillRect(0, 0, o.width, o.height); }
    for (const pts of people) {
      LIMBS.forEach(([a, b], i) => {
        const p = pts[a], q = pts[b];
        if (!p || !q) return;
        g.fillStyle = rgb(COLOURS[i], 0.6);
        g.beginPath();
        g.ellipse((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, Math.hypot(q[0] - p[0], q[1] - p[1]) / 2, size, Math.atan2(q[1] - p[1], q[0] - p[0]), 0, Math.PI * 2);
        g.fill();
      });
      pts.forEach((p, i) => { if (p) { g.fillStyle = rgb(COLOURS[i], 1); g.beginPath(); g.arc(p[0], p[1], size, 0, Math.PI * 2); g.fill(); } });
    }
    g.restore();
  }
  return { create, draw, NAMES, LIMBS, COLOURS };
});
