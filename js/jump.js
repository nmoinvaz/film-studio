// Jump: a figure jumping from one place to another as an animator draws it. It sinks into its knees with the arms
// swinging back (the anticipation), pops off with the legs straight and the arms thrown up, tucks in the air, reaches
// its feet down and takes the landing in its knees before it straightens. Geometry and poses only, in People's terms:
// legs as [thigh angle from straight down, + forward; knee bend] pairs and hands as { rel: [dx, dy] } from the
// shoulder, far then near. The film draws the figure.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Jump = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, u) => a + (b - a) * u;
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  const ease = (t, a, b) => smooth(seg(t, a, b));

  // plan({ from: [x, y], to: [x, y], start, pop, land, end, height, scale: [s0, s1], yaw: [crouch, pop, land] })
  // Times are in any one unit (bars, beats or seconds): the crouch runs start to pop, the flight pop to land, and
  // the landing and recovery land to end. height is how far the arc rises above the straight line between from and
  // to; scale grows or shrinks the figure along the way, as when it jumps toward us out of a picture; yaw turns it,
  // from facing one way as it crouches to another as it lands.
  function plan(o) {
    const from = o.from, to = o.to, start = o.start, pop = o.pop, land = o.land, end = o.end;
    const height = o.height ?? 60, sc = o.scale || [1, 1], yaw = o.yaw || [0, 0, 0];
    const base = { lean: 0.02, tilt: -0.05, face: 'glad' };
    // the flight path at u (0 at the pop, 1 at the landing)
    function arc(u) {
      return { x: lerp(from[0], to[0], u), y: lerp(from[1], to[1], u) - Math.sin(u * Math.PI) * height, s: lerp(sc[0], sc[1], smooth(u)), yaw: lerp(yaw[1], yaw[2], smooth(u)) };
    }
    // where the figure is, how big, which way it faces and its pose at time t; phase is 'crouch', 'air' or 'land'
    function at(t) {
      if (t < pop) {
        // down into the knees, leaning in, arms swinging back
        const d = ease(t, start, start + (pop - start) * 0.9);
        const pose = Object.assign({}, base, {
          lean: 0.3 * d, tilt: 0.1 * d, legs: [[0.55 * d, 1.15 * d], [0.5 * d, 1.1 * d]],
          arms: [{ rel: [lerp(6, -18, d), lerp(36, 28, d)] }, { rel: [lerp(14, -14, d), lerp(34, 26, d)] }],
        });
        return { phase: 'crouch', u: d, pose, x: from[0], y: from[1], s: sc[0], yaw: lerp(yaw[0], yaw[1], d), flare: 0 };
      }
      if (t < land) {
        // legs straight off the ground, then tucked, then reaching down; arms high, out wide, then forward to meet it
        const u = seg(t, pop, land), A = arc(u), up = ease(u, 0, 0.18), tuck = Math.sin(Math.PI * seg(u, 0.12, 0.85)), reach = ease(u, 0.75, 1);
        const pose = Object.assign({}, base, {
          lean: 0.12 - 0.15 * up + 0.1 * tuck,
          legs: [[lerp(-0.05, 0.75, tuck) - 0.2 * reach, lerp(0.05, 1.35, tuck) * (1 - reach) + 0.15], [lerp(0.1, 0.4, tuck) + 0.1 * reach, lerp(0, 0.95, tuck) * (1 - reach) + 0.1]],
          arms: u < 0.5 ? [{ rel: [lerp(4, -20, tuck), lerp(-44, 4, tuck)] }, { rel: [lerp(10, 24, tuck), lerp(-46, 2, tuck)] }]
            : [{ rel: [lerp(-20, 18, reach), lerp(4, 22, reach)] }, { rel: [lerp(24, 26, reach), lerp(2, 20, reach)] }],
        });
        return { phase: 'air', u, pose, x: A.x, y: A.y, s: A.s, yaw: A.yaw, flare: 0.5 * tuck };
      }
      // the landing, taken in the knees, then up
      const d = Math.sin(Math.PI * seg(t, land, end));
      const pose = Object.assign({}, base, {
        lean: 0.22 * d, legs: [[0.5 * d, 1.05 * d], [0.45 * d, d]],
        arms: [{ rel: [lerp(6, 20, d), lerp(36, 14, d)] }, { rel: [lerp(14, 26, d), lerp(34, 12, d)] }],
      });
      return { phase: 'land', u: seg(t, land, end), pose, x: to[0], y: to[1], s: sc[1], yaw: yaw[2], flare: 0 };
    }
    // the key poses for an onion skin: the deepest crouch, the top of the flight and the landing, with when each falls
    function keys() {
      const top = pop + (land - pop) * 0.5;
      return [pop - (pop - start) * 0.08, top, land + (end - land) * 0.3].map(t => Object.assign({ t }, at(t)));
    }
    return { at, arc, keys, from, to, start, pop, land, end };
  }
  return { plan };
});
