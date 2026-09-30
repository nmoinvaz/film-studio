// Hands for drawn figures: slender, long-fingered, softly shaped, in a few poses, for canvas-drawn (not pixel)
// films. The hand points along +x from the wrist (x -14) to the fingertips, the back of the hand toward us, and the
// thumb on the -y side; flip mirrors it for the other side of the body. Poses: relaxed, open, point, fist, hold
// (curled round a cup or an apple) and pinch (a grape, a flower stem).
//
//   const HD = Hands.create({ Path2D }, { skin: '#f1d3b8' });
//   HD.hand(g, x, y, scale, angle, flip, 'point');
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Hands = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TAU = Math.PI * 2;
  // env: { Path2D }; o: { skin, line } colours
  function create(env, o = {}) {
    const LINE = o.line || '#a8735a', SKIN = o.skin || '#f1d3b8', SHADE = 'rgba(168,115,90,0.35)';
    // a finger from its knuckle along angle a: two joints, each bending by `curl`, tapering to a round tip
    function finger(g, x, y, a, len, w, curl) {
      const segs = [0.5, 0.3, 0.2], pts = [[x, y]];
      let ang = a, px = x, py = y;
      for (const f of segs) { px += Math.cos(ang) * len * f; py += Math.sin(ang) * len * f; pts.push([px, py]); ang += curl; }
      const L = [], R = [];
      pts.forEach((p, i) => {
        const q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)], d = [q[0] - o[0], q[1] - o[1]], l = Math.hypot(d[0], d[1]) || 1;
        const ww = w * (1 - 0.3 * i / (pts.length - 1)), n = [-d[1] / l * ww, d[0] / l * ww];
        L.push([p[0] + n[0], p[1] + n[1]]); R.push([p[0] - n[0], p[1] - n[1]]);
      });
      const tip = pts[pts.length - 1], dl = [tip[0] - pts[pts.length - 2][0], tip[1] - pts[pts.length - 2][1]], ll = Math.hypot(dl[0], dl[1]) || 1;
      const p = new env.Path2D();
      p.moveTo(L[0][0], L[0][1]);
      for (let i = 1; i < L.length; i++) p.lineTo(L[i][0], L[i][1]);
      p.quadraticCurveTo(tip[0] + dl[0] / ll * w * 1.3, tip[1] + dl[1] / ll * w * 1.3, R[R.length - 1][0], R[R.length - 1][1]);
      for (let i = R.length - 2; i >= 0; i--) p.lineTo(R[i][0], R[i][1]);
      p.closePath();
      g.fillStyle = SKIN; g.fill(p); g.strokeStyle = LINE; g.lineWidth = 0.6; g.stroke(p);
      // a pale nail near the tip, only on a finger that points away from us
      if (curl < 0.5) { g.fillStyle = 'rgba(250,228,214,0.9)'; g.beginPath(); g.ellipse(tip[0] - dl[0] / ll * w * 0.5, tip[1] - dl[1] / ll * w * 0.5, w * 0.7, w * 0.5, Math.atan2(dl[1], dl[0]), 0, TAU); g.fill(); }
    }
    // the back of the hand, shorter than it is long by a little, rounding out over the knuckles; only its sides are
    // outlined, so the fingers grow out of it without a seam
    function back(g, fill = SKIN) {
      const p = new env.Path2D();
      p.moveTo(-14, -4.8); p.bezierCurveTo(-9, -6.2, -4, -7.8, -0.5, -7.4); p.bezierCurveTo(1.6, -5, 2.4, 2, -0.8, 6.9);
      p.bezierCurveTo(-5, 7, -10, 5.8, -14, 4.6); p.closePath();
      g.fillStyle = fill; g.fill(p);
      g.strokeStyle = LINE; g.lineWidth = 0.7;
      g.beginPath(); g.moveTo(-0.5, -7.4); g.bezierCurveTo(-4, -7.8, -9, -6.2, -14, -4.8); g.moveTo(-0.8, 6.9); g.bezierCurveTo(-5, 7, -10, 5.8, -14, 4.6); g.stroke();
      g.fillStyle = 'rgba(255,240,228,0.4)'; g.beginPath(); g.ellipse(-6.5, -0.8, 5.5, 3.4, 0, 0, TAU); g.fill();
    }
    // the fingers folded into the palm, seen from the back: a rounded roll past the knuckles with creases between
    function roll(g, y0, y1) {
      const p = new env.Path2D();
      p.moveTo(-3, y0); p.lineTo(2.5, y0); p.bezierCurveTo(7.2, y0, 7.6, y1, 2.5, y1); p.lineTo(-3, y1); p.closePath();
      g.fillStyle = SKIN; g.fill(p); g.strokeStyle = LINE; g.lineWidth = 0.7; g.stroke(p);
      g.strokeStyle = SHADE; g.lineWidth = 0.6;
      for (let y = y0 + 3.5; y < y1 - 1; y += 3.5) { g.beginPath(); g.moveTo(2, y); g.lineTo(6.6, y + 0.2); g.stroke(); }
      g.fillStyle = 'rgba(255,240,228,0.5)';
      for (let y = y0 + 1.7; y < y1; y += 3.5) { g.beginPath(); g.ellipse(1.5, y, 1.3, 1, 0, 0, TAU); g.fill(); }
    }
    // knuckle bases of index, middle, ring and little finger; their widths and lengths
    const BASE = [[0, -5.3], [1.1, -1.8], [0.7, 1.8], [-0.7, 5.2]], FW = [1.9, 2, 1.85, 1.55], FL = [13, 14.5, 13.5, 10.5];
    function hand(g, x, y, s, a = 0, flip = false, pose = 'relaxed') {
      g.save(); g.translate(x, y); g.rotate(a); g.scale(s, flip ? -s : s);
      g.lineJoin = 'round'; g.lineCap = 'round';
      const thumb = (ang, len, curl) => finger(g, -9, -5.2, ang, len, 2.2, curl);
      if (pose === 'fist' || pose === 'point') {
        // the folded fingers go under the back of the hand, knuckles showing, and the thumb lies along the side
        if (pose === 'point') finger(g, ...BASE[0], -0.03, FL[0], FW[0], 0.02);
        roll(g, pose === 'point' ? -3.6 : -7.2, 6.9);
        back(g);
        g.fillStyle = 'rgba(255,240,228,0.55)';
        for (const [bx, by] of pose === 'point' ? BASE.slice(1) : BASE) { g.beginPath(); g.ellipse(bx - 0.6, by, 1.4, 1.1, 0, 0, TAU); g.fill(); }
        finger(g, -8.5, -6, 0.12, 11, 2.2, 0.22);
      } else {
        // relaxed fingers curve gently and draw together; open ones straighten and fan; a hold curls them round
        // into a C; a pinch brings the index down to meet the thumb
        const k = { relaxed: [0.03, 0.16, -0.45, 0.2], open: [0.12, 0.03, -0.85, 0.06], hold: [0.02, 0.5, 0.05, 0.35], pinch: [0.03, 0.62, 0.02, 0.15] }[pose] || [0.03, 0.16, -0.45, 0.2];
        const [spread, curl, tAng, tCurl] = k;
        thumb(tAng, pose === 'open' ? 11 : 10.5, tCurl);
        BASE.forEach(([bx, by], i) => finger(g, bx, by, (i - 1.3) * spread, FL[i], FW[i], (pose === 'pinch' && i === 0 ? 0.38 : curl) * (1 + i * 0.1)));
        back(g);
      }
      g.restore();
    }
    return { hand, POSES: ['relaxed', 'open', 'point', 'fist', 'hold', 'pinch'] };
  }
  return { create };
});
