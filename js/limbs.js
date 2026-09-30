// Limbs for drawn (not pixel) figures seen from the front: a two-bone arm solved in three dimensions, the arm's
// outline as an upper arm and forearm joined by a rounded elbow, and where its hand is and which way it points.
// Everything is in the figure's own units. A shoulder is a point s0, an arm is lengths [upper, fore], and a pose
// is { el, wr }: the elbow and the wrist.
//
//   const LB = Limbs.create({ Path2D });
//   const A = LB.reach([62, 120], [98, 86], 1, [30, 228]);    // her right hand into her lap
//   g.fill(LB.limbPath([62, 120], A));                        // then draw a hand at LB.handAt([62, 120], A)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Limbs = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TAU = Math.PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, u) => a + (b - a) * u;

  // o: { grip } how far past the wrist, along the hand, its grip sits
  function create(env, o = {}) {
    const GRIP = o.grip ?? 28;
    // A hand that's near the shoulder in the picture comes forward, toward us, instead of folding the elbow out
    // to the side, so hands in a lap or holding a cup keep the elbow down by the waist with the forearm pointing
    // at us. The elbow hangs down, a little out and back. The wrist lands on the target in the picture unless
    // it's beyond reach. side is -1 for the arm on the viewer's left.
    function reach(s0, [a, b], side, T) {
      const L = a + b, dx = T[0] - s0[0], dy = T[1] - s0[1];
      const d2 = Math.hypot(dx, dy) || 1, k = Math.min(1, 0.97 * L / d2), p2 = d2 * k;
      const r = clamp(p2, 0.62 * L, 0.97 * L), dz = Math.sqrt(Math.max(0, r * r - p2 * p2));
      const W = [dx * k, dy * k, dz], d = Math.hypot(W[0], W[1], W[2]), u = W.map(v => v / d);
      let p = [side * 0.4, 1, -0.35];
      const pu = p[0] * u[0] + p[1] * u[1] + p[2] * u[2];
      p = [p[0] - pu * u[0], p[1] - pu * u[1], p[2] - pu * u[2]];
      const pl = Math.hypot(p[0], p[1], p[2]) || 1, ca = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
      return { el: [s0[0] + a * (ca * u[0] + sa * p[0] / pl), s0[1] + a * (ca * u[1] + sa * p[1] / pl)], wr: [s0[0] + W[0], s0[1] + W[1]] };
    }
    const mixArm = (A, B, u) => ({ el: [lerp(A.el[0], B.el[0], u), lerp(A.el[1], B.el[1], u)], wr: [lerp(A.wr[0], B.wr[0], u), lerp(A.wr[1], B.wr[1], u)] });

    // the way the hand points: along the forearm, or along the whole arm when the forearm points at us
    function forearmDir(sh, A) {
      const f = [A.wr[0] - A.el[0], A.wr[1] - A.el[1]], lf = Math.hypot(f[0], f[1]), w = [A.wr[0] - sh[0], A.wr[1] - sh[1]], lw = Math.hypot(w[0], w[1]) || 1;
      const k = Math.min(1, lf / 20), d = [f[0] / (lf || 1) * k + w[0] / lw * (1 - k), f[1] / (lf || 1) * k + w[1] / lw * (1 - k)], l = Math.hypot(d[0], d[1]) || 1;
      return [d[0] / l, d[1] / l];
    }
    // where the hand's grip is, and the angle the hand points
    function handAt(sh, A, grip = GRIP) {
      const [dx, dy] = forearmDir(sh, A);
      return [A.wr[0] + dx * grip, A.wr[1] + dy * grip, Math.atan2(dy, dx)];
    }
    // an arm that brings what its hand holds, `tip` units past the wrist, to the point P (both in figure units)
    function bring(s0, len, side, P, tip) {
      let A = reach(s0, len, side, P);
      for (let i = 0; i < 3; i++) { const an = handAt(s0, A)[2]; A = reach(s0, len, side, [P[0] - Math.cos(an) * tip, P[1] - Math.sin(an) * tip]); }
      return A;
    }
    // a hand moved from p to q along an arc round its shoulder on the outer side, never across the face; on a big
    // sweep the elbow bends partway through, so the hand passes close by the shoulder rather than wide
    function arcLerp(s0, len, side, p, q, e) {
      const pol = v => { const x = (v[0] - s0[0]) * side, y = v[1] - s0[1]; return [Math.atan2(y, x), Math.hypot(x, y)]; };
      const L = (len[0] + len[1]) * 0.97, [a0, r0] = pol(p), [a1, r1] = pol(q), a = lerp(a0, a1, e);
      const r = lerp(Math.min(r0, L), Math.min(r1, L), e) * (1 - 0.5 * Math.sin(e * Math.PI) * clamp(Math.abs(a1 - a0) / Math.PI - 0.3, 0, 1));
      return [s0[0] + Math.cos(a) * r * side, s0[1] + Math.sin(a) * r];
    }

    // the arm's outline: an upper arm and a forearm, each nearly straight and tapering from w0 to w1, joined by a
    // rounded elbow, with a rounded shoulder. The pieces are all wound the same way so they fill as one shape.
    function ring(c, r, n = 20) { return Array.from({ length: n }, (_, i) => [c[0] + Math.cos(i / n * TAU) * r, c[1] + Math.sin(i / n * TAU) * r]); }
    function bone(p, q, w0, w1, bulge = 0) {
      const d = [q[0] - p[0], q[1] - p[1]], l = Math.hypot(d[0], d[1]) || 1, n = [-d[1] / l, d[0] / l], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], wm = (w0 + w1) / 2 + bulge;
      return [[p[0] + n[0] * w0, p[1] + n[1] * w0], [m[0] + n[0] * wm, m[1] + n[1] * wm], [q[0] + n[0] * w1, q[1] + n[1] * w1],
        [q[0] - n[0] * w1, q[1] - n[1] * w1], [m[0] - n[0] * wm, m[1] - n[1] * wm], [p[0] - n[0] * w0, p[1] - n[1] * w0]];
    }
    function limbPath(sh, A, w0 = 15, w1 = 10) {
      const we = (w0 + w1) / 2 + 0.5, path = new env.Path2D();
      for (let pts of [ring(sh, w0), bone(sh, A.el, w0, we, 0.8), ring(A.el, we), bone(A.el, A.wr, we, w1, 1.2)]) {
        let area = 0;
        for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; }
        if (area < 0) pts = pts.slice().reverse();
        path.moveTo(pts[0][0], pts[0][1]); for (const q of pts.slice(1)) path.lineTo(q[0], q[1]); path.closePath();
      }
      return path;
    }
    // where a mouth is in the picture, for a head drawn at (x, y) with scale s and tilted about its neck: my is
    // the mouth's height in face units and nk the neck's
    const mouthOf = (x, y, s, tilt, my, nk) => { const r = (my - nk) * s; return [x - Math.sin(tilt) * r, y + nk * s + Math.cos(tilt) * r]; };

    return { reach, mixArm, forearmDir, handAt, bring, arcLerp, limbPath, mouthOf };
  }
  return { create };
});
