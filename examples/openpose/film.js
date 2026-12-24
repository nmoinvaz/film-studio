// Example film: a pose video for an AI video model. A man walks in, stops, turns to us and waves, as OpenPose sticks
// on black, 832x480 at 16 frames a second and 81 frames, which is what Wan's pose control takes.
//   node js/pix.js video examples/openpose/film.json --fps 16 --scale 1 --out pose.mp4
const Film = (function () {
  'use strict';
  const HE = { body: 'man' }, STOP = 1.6, TURN = 1.9;
  const route = Walk.route({ body: 'man', start: 0, plan: [{ gait: 'walk', for: STOP }, { stop: true }] });
  const wave = Gesture.plan('wave', { start: 2.5, reps: 2, look: HE });
  const ease = u => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
  function create(env) {
    const ch = Charcoal.create(env), P = People.create(ch), B3 = Body3D.create(ch, P), OP = OpenPose.create(B3);
    const end = Walk.place(route.at(5), 0, 0, 1, 0, B3.elev).x;
    function draw(ctx, t) {
      const s = 2.2, pose = wave.at(t, route.at(t)), at = Walk.place(pose, env.width * 0.6 - end * s, env.height - 40, s, 0, B3.elev);
      const man = OP.points(ctx, HE, pose, at.x, at.y, s, at.yaw + ease((t - TURN) / 0.6) * (Math.PI / 2 - 0.3));
      OP.draw(ctx, [man], { width: env.width, height: env.height });
    }
    return { draw };
  }
  return { create };
})();
