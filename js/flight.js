// Flight: a figure taking off into a portal, riding a tunnel, and coming out of a portal somewhere else, and the
// camera diving after it. Geometry only, like js/seat.js and js/ground.js: it says where the figure is, how big, how
// far through its change of pose, where the portal is and how big, and how far in the camera is. The film draws them.
//
// A figure flying into a portal must end up in one held flying pose at one held spot, so every way in arrives at the
// same place and every ride starts from it. Shrinking it toward the portal's centre instead makes it vanish there and
// reappear at the tunnel's edge on the next shot. The camera then dives into the portal's heart until it fills the
// frame, and the next shot starts pulling back out of the heart of the portal it comes out of.
//
//   // leaving: the thing (a mirror, an eye) opens into a portal that swells to fill the frame; he flies to the spot
//   const P = Flight.swell({ x: 1250, y: 470, r: 280 }, WC, Flight.phase(b, a + 1.5, a + 2.5), { W, H });
//   const M = Flight.takeoff({ x: 330, y: 1450, k: 6 }, { x: 640, y: 560, k: 2.8 }, Flight.phase(b, a + 1.15, a + 2.45));
//   draw(portal, P); draw(figure, Flight.blend(standing, diving, M.pose), M.x, M.y, M.k);
//   // riding: flying on into the heart, then the camera diving after him
//   const A = Flight.away({ x: 640, y: 560, k: 2.8 }, WC, Flight.phase(b, z - 1.25, z - 0.55));
//   const zoom = Flight.dive(Flight.phase(b, z - 1, z, 'linear'), 40);
//   // arriving: the camera pulls back out, the portal shrinks onto a thing, and he pops out and lands
//   const zoom2 = Flight.emerge(Flight.phase(b, a, a + 1, 'linear'), 40);
//   const R = Flight.shrink({ x: 1265, y: 700, r: 40 }, Flight.phase(b, a + 0.45, a + 1.05), { W, H });
//   const L = Flight.land({ x: 1265, y: 700 }, { x: 860, y: 906, k: 3.1 }, Flight.phase(b, a + 0.9, a + 1.5, 'linear'));
//
// Positions and radii are in pixels, k is the figure's scale, and u runs 0..1 (pass it eased or not, as each
// function says). Arms in poses here are [shoulder angle, elbow bend] pairs, from straight down, + forward, as in
// seat.js; Flight.armAngles turns a solved arm into one, so a pose with hand targets blends without popping.
//
// The flying pose, for a side-view figure turned head first (its body rolled about pi/2): Flight.REACH has the arms
// straight out at shoulder height with the head lifted above them, looking ahead, so the arms run under the chin and
// the face shows. Arms raised overhead instead cross the head in profile and hide the face, whatever the head does.
// Flight.RIDE has the arms swept back along the body, the head still angled up to see ahead. Flight.stroke says how
// far through the sweep back and forward again a ride is. Tilt is the head's nod: + down, - up (lifted).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Flight = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, u) => a + (b - a) * u;
  const ease = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };

  // how far t is through a..z, eased (smoothstep) unless 'linear'
  function phase(t, a, z, kind) {
    const u = clamp((t - a) / (z - a), 0, 1);
    return kind === 'linear' ? u : ease(u);
  }
  // the radius that covers the whole frame from anywhere near its middle
  const cover = f => Math.hypot(f.W, f.H) * 1.1;

  // ---------- portals ----------
  // leaving: a portal opened on a thing ({ x, y, r }) swells and slides to the tunnel's centre until it fills the
  // frame; u linear 0..1, eased here (the slide eases, the growth accelerates so the frame fills at the end)
  function swell(thing, centre, u, frame) {
    const e = ease(u), g = clamp(u, 0, 1) ** 2;
    return { x: lerp(thing.x, centre.x ?? centre[0], e), y: lerp(thing.y, centre.y ?? centre[1], e), r: lerp(thing.r, cover(frame), g) };
  }
  // arriving: a portal that fills the frame shrinks onto a thing ({ x, y, r }) in the new place; u eased 0..1
  function shrink(thing, u, frame) {
    return { x: thing.x, y: thing.y, r: lerp(cover(frame), thing.r, clamp(u, 0, 1)) };
  }

  // ---------- the figure ----------
  // taking off from where he is ({ x, y, k }) to the spot he holds in the tunnel ({ x, y, k }), in an arc; u linear
  // 0..1. He takes most of the change of size in the first part of the flight, so a figure starting big in a
  // close-up is soon all in frame. Returns { x, y, k, pose }, pose being how far to blend into the flying pose.
  function takeoff(from, to, u, o = {}) {
    const e = ease(u), size = 1 - (1 - clamp(u / (o.sizeBy ?? 0.45), 0, 1)) ** 2, arc = o.arc ?? 140;
    return { x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e) - Math.sin(e * Math.PI) * arc, k: lerp(from.k, to.k, size), pose: e };
  }
  // flying on from the held spot ({ x, y, k }) into the tunnel's heart, smaller and smaller; u eased 0..1
  function away(spot, centre, u) {
    const e = clamp(u, 0, 1);
    return { x: lerp(spot.x, centre.x ?? centre[0], e), y: lerp(spot.y, centre.y ?? centre[1], e), k: spot.k * (1 - e) ** 1.6, gone: e >= 1 };
  }
  // popping out of a portal ({ x, y }) and landing at { x, y, k }: he flies toward us (growing from small of his
  // size), drops on a falling curve with a hop, and lands; u linear 0..1. Returns { x, y, k, landed }.
  function land(portal, to, u, o = {}) {
    const v = clamp(u, 0, 1), e = ease(v), hop = o.hop ?? 120, small = o.small ?? 0.2;
    return { x: lerp(portal.x, to.x, e), y: lerp(portal.y, to.y, v * v) - Math.sin(v * Math.PI) * hop, k: lerp(to.k * small, to.k, e), landed: v >= 1 };
  }

  // ---------- the camera ----------
  // diving into a point: the zoom grows by the same factor every moment, so it never rushes at the end; u linear
  const dive = (u, deep = 40) => Math.exp(Math.log(deep) * clamp(u, 0, 1));
  // pulling back out of a point, the dive in reverse
  const emerge = (u, deep = 40) => dive(1 - clamp(u, 0, 1), deep);
  // the transform for a zoom about a point (cx, cy): screen = c + (p - c) * zoom
  const zoomAt = (p, c, zoom) => [c[0] + (p[0] - c[0]) * zoom, c[1] + (p[1] - c[1]) * zoom];

  // ---------- poses ----------
  // an arm's joints (shoulder, elbow, wrist) as [shoulder angle, elbow bend], angles from straight down, + forward
  function armAngles(sh, el, wr) {
    const a = Math.atan2(el[0] - sh[0], el[1] - sh[1]), w = Math.atan2(wr[0] - el[0], wr[1] - el[1]);
    let bend = w - a;
    while (bend > Math.PI) bend -= Math.PI * 2;
    while (bend < -Math.PI) bend += Math.PI * 2;
    return [a, bend];
  }
  // a pose between A and B: numbers blend, arrays of numbers (and arrays of those) blend element by element, and
  // anything else (hand shapes, faces, flags) switches at the halfway point
  function blend(A, B, u) {
    const v = clamp(u, 0, 1);
    const mix = (a, b) => {
      if (typeof a === 'number' && typeof b === 'number') return lerp(a, b, v);
      if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) { const m = a.map((x, i) => mix(x, b[i])); for (const k in a) if (isNaN(k)) m[k] = v < 0.5 ? a[k] : b[k]; return m; }
      return v < 0.5 ? a : b;
    };
    const out = {};
    for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) out[k] = k in A && k in B ? mix(A[k], B[k]) : (v < 0.5 ? A[k] : B[k]);
    return out;
  }

  // ---------- the flying pose ----------
  // reaching ahead like Superman: the far arm a little below the near one so the two read as two arms (0.08 rad apart
  // looked like one arm, 0.48 too far apart), the head lifted well up; riding: arms back, the head partway down
  const REACH = { arms: [[2.74, 0], [2.92, 0]], tilt: -1.3 };
  const RIDE = { arms: [[-0.32, 0.08], [-0.2, 0.05]], tilt: -0.75 };
  // how far a ride from a to z (in bars or seconds) is swept back: sweeping back just after it starts, holding, and
  // reaching ahead again before the figure flies on into the heart (o.out, how long before z that flight starts)
  function stroke(t, a, z, o = {}) {
    const out = o.out ?? 1.25;
    return phase(t, a + 0.05, a + 0.35) * (1 - phase(t, z - out - 0.1, z - out + 0.15));
  }
  // the flying pose's arms and tilt, swept back by `back` 0..1; merge them into the figure's own dive pose
  function flying(back) {
    const e = ease(back);
    return { arms: REACH.arms.map((r, i) => [lerp(r[0], RIDE.arms[i][0], e), lerp(r[1], RIDE.arms[i][1], e)]), tilt: lerp(REACH.tilt, RIDE.tilt, e) };
  }

  return { phase, cover, swell, shrink, takeoff, away, land, dive, emerge, zoomAt, armAngles, blend, ease, REACH, RIDE, stroke, flying };
});
