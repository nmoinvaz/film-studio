// Construction figures in the round. People's skeleton (posed in profile) is lifted into 3D: the near limbs and the
// far ones are set apart by the width of the shoulders and hips, and the body is built from the shapes an artist
// roughs in, a ball for the head with its centre line and eye line, an egg for the ribcage, a box for the pelvis,
// spheres at the joints and cylinders between them. The figure turns about its own upright (yaw) and is seen from a
// little above, so every frame of a turn is drawn as the body really looks from there: profile, three-quarter, front,
// back. Over the guides the clothes are drawn firm, as solids in the round too: a coat round the chest and shoulders,
// trousers round the legs, a skirt as a cone from the waist that flares as she spins, hair, a bowler hat and glasses.
// Figure units: about 175 tall, feet on y 0, y down, x forward, z toward the viewer when facing right.
// Limbs can turn out to the side (pose.legOut, armOut, armRoll) and feet point (pose.feet, + toes down), for the
// toolkit's js/dance.js.
// Body3D.create(ch, P) takes a Charcoal and a People made from it, so load charcoal.js and people.js first.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Body3D = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function create(ch, P) {
    const { hash, clamp, lerp, TAU } = ch;
    let K = 1, FADE = 1, ELEV = 0.1, LIGHT = [0.5, -0.85], SIL = false;
    // STYLE 'schiele' paints each part as it is drawn: KIND and BONE say what the part is and where it hangs, LK whose
    let STYLE = '', KIND = '', BONE = null, LK = null;
    const px = w => w / K;
    const line = (g, pts, w, a, o = {}) => SIL ? null : ch.stroke(g, pts, px(w * 1.35), { a: Math.min(1, a * 1.15) * FADE, halo: 0, taper: o.taper ?? 0.5, jitter: o.jitter ?? 0.4, seed: o.seed || 0, closed: o.closed, step: o.step || 2 });
    const v3 = { add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
      dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      len: a => Math.hypot(a[0], a[1], a[2]), unit: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; } };
    const rotZ = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a), p[2]];

    // ---------- the view ----------
    // turn by yaw about the upright, then tip toward the viewer by ELEV: screen x, screen y, and depth toward us
    let CY = 1, SY = 0, CE = 1, SE = 0;
    function view(yaw) { CY = Math.cos(yaw); SY = Math.sin(yaw); CE = Math.cos(ELEV); SE = Math.sin(ELEV); }
    function proj(p) {
      const x = p[0] * CY - p[2] * SY, z = p[0] * SY + p[2] * CY;
      return [x, p[1] * CE + z * SE, z * CE - p[1] * SE];
    }
    // a direction's screen part, and its depth part
    const projDir = d => { const x = d[0] * CY - d[2] * SY, z = d[0] * SY + d[2] * CY; return [x, d[1] * CE + z * SE, z * CE - d[1] * SE]; };
    // the outline of a shape seen through the view: an ellipse from a 2x2 spread, as points
    function ellipseFrom(c, M, n = 24) {
      const a = M[0], b = M[1], d = M[3], tr = (a + d) / 2, det = a * d - b * b, disc = Math.sqrt(Math.max(0, tr * tr - det));
      const l1 = tr + disc, l2 = Math.max(0, tr - disc), ang = Math.abs(b) < 1e-9 ? (a >= d ? 0 : Math.PI / 2) : Math.atan2(l1 - a, b);
      const r1 = Math.sqrt(l1), r2 = Math.sqrt(l2), out = [];
      for (let i = 0; i < n; i++) { const t = i / n * TAU, ex = Math.cos(t) * r1, ey = Math.sin(t) * r2; out.push([c[0] + ex * Math.cos(ang) - ey * Math.sin(ang), c[1] + ex * Math.sin(ang) + ey * Math.cos(ang)]); }
      return out;
    }
    // an ellipsoid with axis vectors (each already scaled by its radius)
    function ellipsoid(c, axes, n) {
      const pc = proj(c), M = [0, 0, 0, 0];
      for (const a of axes) { const q = projDir(a); M[0] += q[0] * q[0]; M[1] += q[0] * q[1]; M[3] += q[1] * q[1]; }
      M[2] = M[1];
      return ellipseFrom(pc, M, n);
    }
    // a flat disc of radius r round centre c with normal nrm
    function disc(c, nrm, r, n) {
      const nn = v3.unit(nrm), t = Math.abs(nn[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      const u = v3.unit(v3.cross(nn, t)), w = v3.cross(nn, u);
      return ellipsoid(c, [v3.mul(u, r), v3.mul(w, r)], n);
    }
    // a capsule from A to B, radii r0 and r1: its outline seen through the view
    function capsule(A, B, r0, r1, n = 8) {
      const a = proj(A), b = proj(B), dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
      const d = l > 1e-6 ? [dx / l, dy / l] : [0, 1], nx = -d[1], ny = d[0], base = Math.atan2(ny, nx), out = [];
      for (let i = 0; i <= n; i++) { const t = base - Math.PI * i / n; out.push([b[0] + Math.cos(t) * r1, b[1] + Math.sin(t) * r1]); }
      for (let i = 0; i <= n; i++) { const t = base + Math.PI - Math.PI * i / n; out.push([a[0] + Math.cos(t) * r0, a[1] + Math.sin(t) * r0]); }
      return out;
    }
    function hull(points) {
      const Pt = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const lo = [], hi = [];
      for (const q of Pt) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
      for (let i = Pt.length - 1; i >= 0; i--) { const q = Pt[i]; while (hi.length > 1 && cr(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
      return lo.slice(0, -1).concat(hi.slice(0, -1));
    }
    const circle2 = (c, r, n = 16) => { const o = []; for (let i = 0; i < n; i++) { const t = i / n * TAU; o.push([c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r]); } return o; };
    function bounds(pts) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return [x0, y0, x1, y1]; }

    // ---------- marks ----------
    // a firm contour, heavier where its edge turns from the light, with a faint searching pass beside it
    function contour(g, pts, sd, w = 1.3) {
      const n = pts.length;
      let area = 0; for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1]; }
      const flip = area < 0 ? -1 : 1;
      line(g, pts, w * 0.5, 0.26, { closed: true, jitter: 2, seed: sd + 50, taper: 0 });
      let run = [], rw = 0;
      const flush = () => { if (run.length > 1) line(g, run, rw, 0.9, { seed: sd + run.length, jitter: 0.5, taper: 0.6 }); run = []; };
      for (let i = 0; i <= n; i++) {
        const p = pts[i % n], q = pts[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1;
        const nx = dy / l * flip, ny = -dx / l * flip, dark = clamp(0.5 - 0.5 * (nx * LIGHT[0] + ny * LIGHT[1]), 0, 1);
        const ww = w * (0.45 + 1.1 * dark);
        // edges lost to the light are chosen by where they are on the body, so they hold still as the outline changes
        if (dark < 0.22 && hash(sd + Math.round(p[0] / 4) * 7.3 + Math.round(p[1] / 4) * 3.1) < 0.5) { flush(); continue; }
        if (run.length && Math.abs(ww - rw) > w * 0.35) { run.push(p); flush(); }
        if (!run.length) rw = ww;
        run.push(p);
      }
      flush();
    }
    // ---------- in Schiele's manner ----------
    // watercolour washes in a few flat colours, the skin ochre with its joints and cheeks reddened, a white gouache halo
    // setting the figure off from the paper, and over it all an angular, nervous contour cut into a few straight runs
    const OCHRE = [214, 148, 82], BLUSH = [198, 66, 42], STOCKING = [48, 44, 52], SHOE = [40, 32, 30], HAT = [34, 30, 34];
    const DRESSES = [[226, 108, 40], [196, 72, 60], [120, 140, 96], [220, 170, 70], [90, 110, 150]];
    const SUITS = [[62, 58, 74], [110, 104, 70], [70, 76, 96], [120, 86, 60], [84, 92, 80]];
    const HAIRS = [[168, 70, 34], [60, 48, 40], [120, 80, 40], [40, 36, 36]];
    const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${clamp(a, 0, 1).toFixed(3)})`;
    const pick = (list, k) => list[Math.floor(hash(k) * list.length) % list.length];
    // the colour of a part, for whoever is being drawn: [rgb, strength, is it skin]
    function paint(kind) {
      const L = LK, woman = L.body === 'woman', age = L.age || 0;
      if (kind === 'calf') return woman ? [STOCKING, 0.55] : [OCHRE, 0.5, true];
      if (kind === 'head' || kind === 'neck' || kind === 'hand' || (woman && (kind === 'upper' || kind === 'fore')) || (L.rolled && kind === 'fore')) return [OCHRE, 0.5, true];
      if (kind === 'hat' || kind === 'brim') return [HAT, 0.7];
      if (kind === 'foot') return [SHOE, 0.7];
      if (kind === 'hair' || kind === 'longhair') { const h = L.hair === 'long' && L.hairT === 0.7 ? HAIRS[0] : pick(HAIRS.slice(1), (L.hairT || 0) * 13 + (woman ? 3 : 0)); return [h.map(v => lerp(v, 200, age * 0.85)), 0.62]; }
      if (kind === 'skirt' || kind === 'bodice' || (kind === 'sleeve' && woman)) return [L.dress === 0.22 && L.hair === 'long' ? DRESSES[0] : pick(DRESSES.slice(1), (L.dress || 0) * 31 + (L.hairT || 0) * 7), 0.62];
      return [L.glasses && L.hat === 'bowler' ? SUITS[0] : pick(SUITS.slice(1), (L.suit || 0) * 17 + (L.hat === 'cap' ? 3 : 0) + (L.body === 'big' ? 5 : 0)), 0.62];
    }
    function perimeter(pts) { let l = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; l += Math.hypot(q[0] - p[0], q[1] - p[1]); } return l; }
    // n points evenly round a closed outline, from its point furthest down and right, so the start holds still
    function around(pts, n) {
      let s0 = 0; pts.forEach((p, i) => { if (p[0] + p[1] > pts[s0][0] + pts[s0][1]) s0 = i; });
      const P0 = pts.slice(s0).concat(pts.slice(0, s0)), L = perimeter(P0), out = [];
      let i = 0, acc = 0;
      for (let k = 0; k < n; k++) {
        const want = k / n * L;
        while (true) {
          const p = P0[i % P0.length], q = P0[(i + 1) % P0.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
          if (acc + l >= want || i > P0.length * 2) { const u = l > 1e-9 ? (want - acc) / l : 0; out.push([lerp(p[0], q[0], u), lerp(p[1], q[1], u)]); break; }
          acc += l; i++;
        }
      }
      return out;
    }
    function schiele(g, pts, sd) {
      const [col, str, skin] = paint(KIND), b = bounds(pts), c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], r = Math.min(b[2] - b[0], b[3] - b[1]) / 2;
      const cg = ch.colour(); cg.save(); cg.setTransform(g.getTransform());
      const poly = q => ch.path(q, { closed: true, sharp: true, jitter: 0, still: true });
      // the white halo, laid under whatever is painted already
      if (!skin || KIND === 'head') { cg.globalCompositeOperation = 'destination-over'; cg.strokeStyle = `rgba(252,250,244,${(0.75 * FADE).toFixed(3)})`; cg.lineWidth = px(5); cg.lineJoin = 'round'; cg.stroke(poly(pts)); }
      // the wash, a little off the line, its pigment pooled at the edge; a second, darker wash on the shadow side
      cg.globalCompositeOperation = 'multiply';
      const q = pts.map((p, i) => [p[0] + (hash(sd + i * 3.1) - 0.5) * px(3.2), p[1] + (hash(sd + i * 1.7) - 0.5) * px(3.2)]), path = poly(q);
      cg.fillStyle = rgba(col, str * FADE); cg.fill(path);
      cg.strokeStyle = rgba(col.map(v => v * 0.7), 0.55 * str * FADE); cg.lineWidth = px(1.3); cg.stroke(path);
      const sh = pts.filter(p => (p[0] - c[0]) * LIGHT[0] + (p[1] - c[1]) * LIGHT[1] < 0);
      if (sh.length > 2) { const ang = p => Math.atan2(p[1] - c[1], p[0] - c[0]); cg.fillStyle = rgba(col.map(v => v * 0.85), 0.18 * FADE); cg.fill(poly([c].concat(sh.sort((a, b2) => ang(a) - ang(b2))))); }
      // reddened knuckles, cheeks and knees
      const end = BONE && (KIND === 'head' ? BONE[1] : KIND === 'leg' && BONE.length > 2 ? BONE[1] : skin ? BONE[BONE.length - 1] : null);
      const kr = KIND === 'leg' ? [4.5, 3.4] : [Math.min(7, Math.max(3, r * 0.7)), Math.min(5.5, Math.max(2.4, r * 0.55))];
      if (end) { cg.fillStyle = rgba(BLUSH, (KIND === 'leg' ? 0.3 : 0.4) * FADE); cg.beginPath(); cg.ellipse(end[0], end[1], kr[0], kr[1], 0.4, 0, TAU); cg.fill(); }
      cg.restore();
      // the paper under it cleared, and his line: a few straight runs, the corners pushed in and out
      ch.cover(g, ch.path(pts, { closed: true, jitter: 0.2, seed: sd }));
      const n = clamp(Math.round(perimeter(pts) * K / 15), 5, 13), a = around(pts, n);
      const ang = a.map((p, i) => { const k = (hash(sd * 1.7 + i * 4.1) - 0.5) * px(3.4), dx = p[0] - c[0], dy = p[1] - c[1], l = Math.hypot(dx, dy) || 1; return [p[0] + dx / l * k, p[1] + dy / l * k]; });
      ch.outline(g, ang, px(skin ? 1.1 : 1.45), { sharp: true, la: 0.92 * FADE, over: px(4), jitter: px(0.5), seed: sd, search: 0 });
    }

    // tone in a shape: the shape covers what is behind it, a light ground, a rub on its shadow side, a little hatching
    function solid(g, pts, v, sd, o = {}) {
      // a silhouette, for motion trails: a flat fill and one outline
      if (SIL) { const p = ch.path(pts, { closed: true, seed: sd, jitter: 0.3 }); ch.tone(g, p, (0.25 + 0.4 * v) * FADE, { cover: false }); ch.stroke(g, pts, px(1.2), { closed: true, a: 0.7 * FADE, halo: 0, taper: 0, jitter: 0.3, seed: sd, step: 4 }); return; }
      if (STYLE === 'schiele') return schiele(g, pts, sd);
      // the figure stands in front of any colour already washed into the scene behind it
      { const cg = ch.colour(); cg.save(); cg.setTransform(g.getTransform()); cg.globalCompositeOperation = 'destination-out'; cg.globalAlpha = FADE; cg.fill(ch.path(pts, { closed: true, sharp: true, jitter: 0, still: true })); cg.restore(); }
      const p = ch.path(pts, { closed: true, seed: sd, jitter: 0.3 }), b = bounds(pts), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, r = Math.max(b[2] - b[0], b[3] - b[1]);
      ch.tone(g, p, v * 0.29 * FADE, { cover: o.cover !== false });
      g.save(); g.clip(p);
      ch.smudge(g, cx - LIGHT[0] * r * 0.45, cy - LIGHT[1] * r * 0.45, r * 0.6, r * 0.55, v * 0.55 * FADE);
      if (o.hatch !== 0 && v > 0.1) {
        const a = o.angle ?? 0.9, ca = Math.cos(a), sa = Math.sin(a), gap = 2.6, R = r * 0.75;
        for (let k = -R, i = 0; k < R; k += gap, i++) {
          const ox = cx - LIGHT[0] * r * 0.3 - sa * k, oy = cy - LIGHT[1] * r * 0.3 + ca * k, l = r * (0.18 + 0.2 * hash(sd + i)), bow = (hash(sd + i * 2) - 0.5) * l * 0.25;
          line(g, [[ox - ca * l, oy - sa * l], [ox - sa * bow, oy + ca * bow], [ox + ca * l, oy + sa * l]], 0.6, v * (0.4 + 0.4 * hash(sd + i * 3)), { seed: sd + i, jitter: 0.3, taper: 0.7 });
        }
      }
      g.restore();
      if (o.line !== 0) contour(g, pts, sd, o.w ?? 1.3);
    }

    // ---------- the body ----------
    const WIDTH = { man: { hip: 8.5, sh: 17, chest: [11, 15, 14], pelvis: [10, 8, 11] }, woman: { hip: 9, sh: 14.5, chest: [10, 14, 12], pelvis: [10.5, 8, 12.5] },
      big: { hip: 10, sh: 20, chest: [13, 17, 17], pelvis: [12, 9, 13] }, child: { hip: 5.5, sh: 10.5, chest: [7.5, 10, 9], pelvis: [7, 6, 8] } };
    // a two-bone reach in 3D from shoulder S toward T, upper arm a and forearm b, the elbow bowed toward pole
    function reach(S, T, a, b, pole) {
      const d = v3.sub(T, S), full = v3.len(d) || 1e-6, L = clamp(full, Math.abs(a - b) + 0.5, (a + b) * 0.999), u = v3.mul(d, 1 / full);
      const cosA = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
      let n = v3.sub(pole, v3.mul(u, v3.dot(pole, u)));
      if (v3.len(n) < 1e-4) n = v3.cross(u, [0, 0, 1]);
      n = v3.unit(n);
      return { sh: S, el: v3.add(S, v3.add(v3.mul(u, a * cosA), v3.mul(n, a * sinA))), wr: v3.add(S, v3.mul(u, L)) };
    }
    // the skeleton in 3D, from People's profile pose. Limbs can also turn out of the profile plane, each about the
    // forward axis through its hip or shoulder: pose.legOut and pose.armOut swing them out to their own side
    // (radians, + away from the body), pose.armRoll turns the forearm about the upper arm (+ inward, as when the
    // hands come to the hips), and the figure drops so its lower foot stays on the ground
    function skeleton(body, pose) {
      const J = P.solve(body, pose), Wd = WIDTH[body] || WIDTH.man, T = J.B.torso, lean = J.lean;
      const LO = pose.legOut || [0, 0], AO = pose.armOut || [0, 0], AR = pose.armRoll || [0, 0];
      // p turned by a about the forward axis through r
      const turn = (p, r, a) => { const dy = p[1] - r[1], dz = p[2] - r[2], c = Math.cos(a), s = Math.sin(a); return [p[0], r[1] + dy * c - dz * s, r[2] + dy * s + dz * c]; };
      const legs0 = J.legs.map((L, i) => {
        const sg = i ? 1 : -1, z = sg * Wd.hip, h = [L.hip[0], L.hip[1], z], a = sg * (LO[i] || 0);
        return { hip: h, knee: turn([L.knee[0], L.knee[1], z], h, a), ankle: turn([L.ankle[0], L.ankle[1], z], h, a), a: L.a, b: L.b };
      });
      const drop = Math.max(J.legs[0].ankle[1], J.legs[1].ankle[1]) - Math.max(legs0[0].ankle[1], legs0[1].ankle[1]);
      const at = (p, z = 0) => [p[0], p[1] + drop, z], down = p => [p[0], p[1] + drop, p[2]];
      const legs = legs0.map(L => ({ hip: down(L.hip), knee: down(L.knee), ankle: down(L.ankle), a: L.a, b: L.b }));
      // a hand given a depth (arm.z) is reached for in the round, so the elbow swings out to the side instead of
      // folding up or down in the picture plane
      const arms = J.arms.map((A, i) => {
        const z = (i ? 1 : -1) * Wd.sh, q = pose.arms[i];
        if (!q || q.z == null || !q.to) {
          const sg = i ? 1 : -1, sh = at(A.sh, z), a = sg * (AO[i] || 0), el = turn(at(A.el, z), sh, a);
          let wr = turn(at(A.wr, z), sh, a);
          if (AR[i]) {
            const k = v3.unit(v3.sub(el, sh)), v = v3.sub(wr, el), c = Math.cos(sg * AR[i]), s = Math.sin(sg * AR[i]);
            wr = v3.add(el, v3.add(v3.add(v3.mul(v, c), v3.mul(v3.cross(k, v), s)), v3.mul(k, v3.dot(k, v) * (1 - c))));
          }
          return { sh, el, wr };
        }
        const R = reach(at(A.sh, z), [q.to[0], q.to[1] + drop, q.z], J.B.up, J.B.fore, q.pole || [-0.25, 1, Math.sign(z)]);
        A.el = [R.el[0], R.el[1]]; A.wr = [R.wr[0], R.wr[1]];
        return R;
      });
      const along = (u, dx = 0) => { const q = rotZ([dx, -T * u, 0], lean); return [J.hip[0] + q[0], J.hip[1] + q[1] + drop, q[2]]; };
      return { J, T, lean, legs, arms, Wd, hip: at(J.hip), neck: at(J.sh), head: at(J.head), chest: along(0.7), waist: along(0.32), along, tilt: J.tilt || 0, B: J.B };
    }

    // ---------- the figure ----------
    // look: { body, suit, trousers, dress, skin, hair: 'bob' | 'short', hairT, hat: 'bowler' | 'cap', glasses, shorts, rolled, age }
    // o: seed, fade, z (camera zoom), guides, firm, spin (0..1 how fast she is turning, flaring the skirt), noHands
    function draw(g, look, pose, x, y, s, yaw, o = {}) {
      K = s * (o.z || 1); FADE = o.fade == null ? 1 : 1 - o.fade; SIL = !!o.silhouette; LK = look; KIND = ''; BONE = null;
      // what is drawn next, and the bone it hangs on, for Schiele's colours and blushes
      const tag = (kind, bone) => { KIND = kind; BONE = bone ? bone.map(p => { const q = proj(p); return [q[0], q[1]]; }) : null; };
      if (pose.arms && pose.arms.some(q => q && q.rel)) {
        const J0 = P.solve(look.body || 'man', Object.assign({}, pose, { arms: [[0, 0], [0, 0]] }));
        pose = Object.assign({}, pose, { arms: pose.arms.map(q => (q && q.rel ? Object.assign({}, q, { rel: null, to: [J0.sh[0] + q.rel[0], J0.sh[1] + q.rel[1]], bend: q.bend ?? 1 }) : q)) });
      }
      const F0 = FADE, G = SIL || STYLE === 'schiele' ? 0 : o.guides ?? 1, FI = o.firm ?? 1, sd0 = (o.seed || 0) * 131 + 7;
      // keep the light where it is in the world as the figure turns
      LIGHT = [0.5 * Math.sign(Math.cos(yaw) || 1), -0.85];
      view(yaw);
      const body = look.body || 'man', woman = body === 'woman', S3 = skeleton(body, pose), { J, T, legs, arms, Wd } = S3;
      const age = look.age || 0, suit = look.suit ?? 0.5, dress = look.dress ?? 0.25, skin = look.skin ?? 0.18;
      g.save(); g.translate(x, y); g.scale(s, s);
      const P2 = p => { const q = proj(p); return [q[0], q[1]]; };
      const depthOf = p => proj(p)[2];
      // the head's own frame: forward, down and to the near side, turned by the lean and the nod
      const hr = 10.5 * J.B.head, hc = S3.head, nod = S3.lean + S3.tilt * 0.8;
      const HL = p => { const q = rotZ([p[0] * J.B.head, p[1] * J.B.head, p[2] * J.B.head], nod); return [hc[0] + q[0], hc[1] + q[1], q[2]]; };
      const faceDir = v3.unit(projDir(rotZ([1, 0, 0], nod)));

      FADE = F0 * FI;
      const JP = { arms: arms.map(A => ({ sh: P2(A.sh), el: P2(A.el), wr: P2(A.wr) })), legs: legs.map(L => ({ hip: P2(L.hip), knee: P2(L.knee), ankle: P2(L.ankle) })), head: P2(hc) };
      if (FI > 0.01) {
        // ---- the solids, back to front ----
        const parts = [];
        const add = (depth, fn, arm) => parts.push({ depth, fn, arm });
        // legs and feet
        const hemY = (() => { const k = legs.map(L => lerp(L.knee[1], L.ankle[1], 0.42)); return Math.max(k[0], k[1]); })();
        // her skirt's outline: a cone from a ring at the waist to a wider ring at the hem, flaring as she spins. A knee
        // lifted well above the other, or out past the hem, carries the skirt over it, so a kick lifts the hem with
        // the leg.
        const skirt = woman && (() => {
          const flare = 1 + 0.55 * (o.spin || 0), waistC = S3.along(0.1), hemC = [lerp(legs[0].knee[0], legs[1].knee[0], 0.5) + 2, hemY - 2 * (o.spin || 0) * 4, 0];
          const low = Math.max(legs[0].knee[1], legs[1].knee[1]), w0 = P2(waistC);
          const knees = legs.map(L => {
            const out = Math.hypot(L.knee[0] - hemC[0], L.knee[2]) - 15;
            const u = clamp(Math.max((low - L.knee[1] - 6) / 10, out / 8), 0, 1), w = u * u * (3 - 2 * u), k = P2(L.knee);
            return w > 0 ? circle2([lerp(w0[0], k[0], w), lerp(w0[1], k[1], w)], 6, 12) : [];
          });
          return { flare, waistC, hemC, pts: hull(disc(waistC, [0, 1, 0], 11.5, 20).concat(disc(hemC, [0, 1, 0], 19 * flare, 28), ...knees)) };
        })();
        // whether a screen point is inside a convex outline
        const inside = (pts, q) => {
          let s = 0;
          for (let i = 0; i < pts.length; i++) {
            const a = pts[i], b = pts[(i + 1) % pts.length], c = Math.sign((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]));
            if (c) { if (s && c !== s) return false; s = c; }
          }
          return true;
        };
        legs.forEach((L, i) => {
          const dz = depthOf(L.knee), sdl = sd0 + 200 + i * 20;
          add(dz - 0.5, () => {
            const ft = (() => { const a = (L.a - L.b) * 0.45 - ((pose.feet || [])[i] || 0), f = [Math.cos(-a), Math.sin(-a), 0], heel = v3.add(L.ankle, [-3.5, 4, 0]), toe = v3.add(L.ankle, v3.add(v3.mul(f, 18), [0, 4.5, 0])); return hull(capsule(heel, toe, 3.4, 2.6)); })();
            if (woman && STYLE === 'schiele') {
              // her calf from where the shin comes out from under the skirt
              const k = P2(L.knee), an = P2(L.ankle), d = [an[0] - k[0], an[1] - k[1]], len = Math.hypot(d[0], d[1]) || 1;
              const at = t => [k[0] + d[0] * t, k[1] + d[1] * t];
              let lo = 0, hi = 0;
              while (hi < 1 && inside(skirt.pts, at(hi))) { lo = hi; hi = Math.min(1, hi + 1 / 16); }
              for (let n = 0; n < 6 && hi > lo; n++) { const m = (lo + hi) / 2; if (inside(skirt.pts, at(m))) lo = m; else hi = m; }
              const t0 = clamp(hi - 4 / len, 0, 0.95), K0 = v3.add(L.knee, v3.mul(v3.sub(L.ankle, L.knee), t0));
              tag('calf', [K0, L.ankle]);
              solid(g, hull(capsule(K0, L.ankle, lerp(3.6, 2.4, t0), 2.4)), skin + 0.1, sdl, { hatch: 0 });
            } else if (woman) {
              // her calf from just under the edge of the skirt, where the shin comes out, cut square to the shin
              const k = P2(L.knee), an = P2(L.ankle), d = [an[0] - k[0], an[1] - k[1]], len = Math.hypot(d[0], d[1]) || 1, u = [d[0] / len, d[1] / len];
              const at = t => [k[0] + d[0] * t, k[1] + d[1] * t];
              let lo = 0, hi = 0;
              while (hi < 1 && inside(skirt.pts, at(hi))) { lo = hi; hi = Math.min(1, hi + 1 / 16); }
              for (let n = 0; n < 6 && hi > lo; n++) { const m = (lo + hi) / 2; if (inside(skirt.pts, at(m))) lo = m; else hi = m; }
              const e = at(hi), c = [e[0] - u[0] * 4, e[1] - u[1] * 4], nx = -u[1] * 300, ny = u[0] * 300;
              g.save(); g.beginPath();
              g.moveTo(c[0] + nx, c[1] + ny); g.lineTo(c[0] - nx, c[1] - ny); g.lineTo(c[0] - nx + u[0] * 400, c[1] - ny + u[1] * 400); g.lineTo(c[0] + nx + u[0] * 400, c[1] + ny + u[1] * 400);
              g.closePath(); g.clip();
              solid(g, hull(capsule(L.knee, L.ankle, 3.6, 2.4)), skin + 0.1, sdl, { hatch: 0 });
              g.restore();
            } else if (look.shorts) {
              tag('leg', [L.hip, L.knee]);
              solid(g, hull(capsule(L.hip, v3.add(L.hip, v3.mul(v3.sub(L.knee, L.hip), 0.8)), 7, 6.2)), look.trousers ?? suit, sdl);
              tag('calf', [L.knee, L.ankle]);
              solid(g, hull(capsule(L.knee, L.ankle, 3.6, 2.6)), skin + 0.1, sdl + 3, { hatch: 0 });
            } else {
              const tr = hull(capsule(L.hip, L.knee, 7.4, 5.6).concat(capsule(L.knee, L.ankle, 5.6, 5)));
              tag('leg', [L.hip, L.knee, L.ankle]);
              solid(g, tr, look.trousers ?? suit, sdl);
              tag('crease');
              line(g, [P2(L.knee), P2(v3.add(L.knee, [-2, 6, 0]))], 0.6, 0.5, { seed: sdl + 5 });
            }
            tag('foot');
            solid(g, ft, 0.75, sdl + 7, { hatch: 0, w: 1.1 });
          });
        });
        // the torso: a coat round the chest, shoulders and seat, or her bodice and skirt
        const shoulderPts = arms.map(A => A.sh);
        add(depthOf(S3.chest), () => {
          const sdt = sd0 + 300;
          if (woman) {
            // the skirt
            const { flare, waistC, hemC } = skirt;
            tag('skirt', [waistC, hemC]);
            solid(g, skirt.pts, dress, sdt, { angle: 1.2 });
            tag('fold');
            // folds falling from the waist round the front of the cone
            for (let i = 0; i < 5; i++) {
              const a = -0.9 + i * 0.45, w0 = v3.add(waistC, [Math.cos(a) * 11, 0, Math.sin(a) * 11]), h0 = v3.add(hemC, [Math.cos(a) * 19 * flare, 0, Math.sin(a) * 19 * flare]);
              if (depthOf(h0) > depthOf(hemC) - 2) line(g, [P2(w0), P2(h0)], 0.6, 0.45, { seed: sdt + 10 + i, taper: 0.8 });
            }
            const bod = hull(ellipsoid(S3.chest, [rotZ([Wd.chest[0] + 0.6, 0, 0], S3.lean), rotZ([0, Wd.chest[1], 0], S3.lean), [0, 0, Wd.chest[2]]], 20)
              .concat(disc(S3.along(0.1), [0, 1, 0], 10.5, 16), ...shoulderPts.map(p => circle2(P2(p), 4.6, 10))));
            tag('bodice', [S3.neck, S3.along(0.1)]);
            solid(g, bod, dress, sdt + 20);
          } else {
            const bk = look.body === 'big' ? 2 : 0;
            const coat = hull(ellipsoid(S3.chest, [rotZ([Wd.chest[0] + 1.5 + bk, 0, 0], S3.lean), rotZ([0, Wd.chest[1] + 1, 0], S3.lean), [0, 0, Wd.chest[2] + 1.5]], 22)
              .concat(...shoulderPts.map(p => circle2(P2(p), 6.5 + bk, 12)), disc(S3.along(-0.04), [0, 1, 0], Wd.pelvis[2] + 1.5, 18).map(q => q)));
            tag('coat', [S3.neck, S3.along(-0.04)]);
            solid(g, coat, suit, sdt);
            tag('lapel');
            // lapels down the front, when the front is in view
            if (faceDir[2] > -0.3) {
              const t0 = S3.along(1, 5), t1 = S3.along(0.5, Wd.chest[0] + 1), t2 = S3.along(0.06, Wd.chest[0] - 1);
              line(g, [P2(t0), P2(t1), P2(t2)], 0.7, 0.55, { seed: sdt + 5 });
            }
          }
        });
        // neck and head, hair and hat
        add(depthOf(hc) + 0.5, () => {
          const sdh = sd0 + 400;
          tag('neck', [S3.neck, HL([-1, 9, 0])]);
          solid(g, hull(capsule(S3.neck, HL([-1, 9, 0]), 5.2, 4.6)), skin + 0.08, sdh, { hatch: 0, w: 1 });
          // the face: the front of the skull, the jaw and chin, the nose standing out from it
          const facePts = [];
          for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; facePts.push(P2(HL([Math.cos(a) * 10.5, Math.sin(a) * 10.5 - 1, 0])), P2(HL([Math.cos(a) * 9.6, -1, Math.sin(a) * 9.6]))); }
          facePts.push(P2(HL([12.4, 3, 0])), P2(HL([9.6, 11.8, 0])), P2(HL([6, 13.2, 0])), P2(HL([1, 11.6, 0])), P2(HL([7, 11, 4.5])), P2(HL([7, 11, -4.5])));
          const head = hull(facePts);
          const hairBack = look.hair === 'bob' || look.hair === 'short' || look.hair === 'long';
          const drawHair = () => {
            if (!hairBack) return;
            const hp = [], r = look.hair === 'short' ? 11.2 : 12.2;
            for (let i = 0; i <= 10; i++) for (let j = 0; j < 14; j++) {
              const th = Math.PI * i / 10, ph = j / 14 * TAU, q = [Math.sin(th) * Math.cos(ph) * r - 1.5, -Math.cos(th) * r - 1.4, Math.sin(th) * Math.sin(ph) * r];
              // the hair covers the crown and the back; a bob falls to the jaw, short hair stops at the ears
              if (q[0] < 2.6 - (q[1] < -6 ? -8 : 0) && q[1] < (look.hair === 'short' ? 3 : 9)) hp.push(P2(HL(q)));
            }
            const ht = lerp(look.hairT ?? 0.6, 0.04, age);
            tag('hair', [HL([0, -12, 0]), HL([-4, 6, 0])]);
            solid(g, hull(hp), ht, sdh + 30, { angle: 0.4, w: 1.2 });
            tag('curl');
            if (look.hair === 'bob') for (let i = 0; i < 7; i++) {
              const a = -2.4 + i * 0.45, c = HL([Math.cos(a) * 11 - 1.5, -9 + Math.sin(i * 1.4) * 2.4, Math.sin(a) * 11]);
              if (depthOf(c) > depthOf(hc) - 4) line(g, circle2(P2(c), 2.1, 7), 0.7, 0.75, { closed: true, seed: sdh + 40 + i, taper: 0.3 });
            }
          };
          // the hair goes behind the face when we see the face, over the head when we see the back of it
          const frontOn = faceDir[2] > -0.15;
          if (frontOn) drawHair();
          tag('head', [HL([0, -10.5, 0]), HL([6, 13, 0])]);
          solid(g, head, skin, sdh + 10, { hatch: 0 });
          tag('feature');
          // features, where they face us
          const vis = p => { const n = v3.unit(v3.sub(p, hc)); return projDir(n)[2]; };
          const feat = (pts3, w, a, k, closed = false) => { const v = Math.min(...pts3.map(vis)); if (v > -0.05) line(g, pts3.map(q => P2(q)), w, a * clamp(v * 3 + 0.3, 0, 1), { seed: sdh + k, closed, taper: closed ? 0 : 0.5 }); };
          for (const side of [-1, 1]) {
            const ez = 4.2 * side;
            feat([HL([7.6, -5.6, ez - 2]), HL([8.6, -6.2, ez]), HL([8, -5.6, ez + 2])], 0.9, 0.85, 50 + side);
            const e = HL([8.9, -2, ez]);
            if (vis(e) > 0.05) {
              if (pose.face === 'closed' || pose.face === 'down') feat([HL([8.6, -2.2, ez - 1.6]), HL([9.2, -1.4, ez]), HL([8.6, -2.2, ez + 1.6])], 0.7, 0.85, 52 + side);
              else { feat([HL([8.6, -2.4, ez - 1.6]), HL([9.4, -3, ez]), HL([8.6, -2.4, ez + 1.6]), HL([9.2, -1.8, ez])], 0.6, 0.85, 54 + side, true); ch.smudge(g, ...P2(e), 0.9, 0.9, 0.9 * FADE * clamp(vis(e) * 3, 0, 1)); }
              if (look.glasses) { const gp = disc(HL([10.2, -2.4, ez]), rotZ([1, 0, 0], nod), 3.4, 12); line(g, gp, 0.7, 0.85 * clamp(vis(e) * 2 + 0.4, 0, 1), { closed: true, seed: sdh + 56 + side, taper: 0 }); feat([HL([10, -2.6, ez - 3.4 * side]), HL([3, -2.6, ez + 5.5 * side])], 0.6, 0.6, 58 + side); }
            }
            feat([HL([-0.6, -3, 10 * side]), HL([-3.4, -2, 10.2 * side]), HL([-3.8, 1.6, 10 * side]), HL([-1, 3.6, 9.8 * side])], 0.8, 0.7, 60 + side);
          }
          feat([HL([9.8, -1.2, 0]), HL([12.4, 3, 0]), HL([10, 4.2, 0])], 0.9, 0.8, 70);
          // the mouth: a slight smile, turned down when sad, wide when laughing
          const mouth = pose.face === 'sad' || pose.face === 'down' ? [[8.6, 7.9, -2.8], [9.8, 6.8, 0], [8.6, 7.9, 2.8]] : pose.face === 'laugh' ? [[8.8, 6, -3.4], [10.2, 8.6, 0], [8.8, 6, 3.4]] : [[8.6, 7, -2.8], [9.8, 7.4, 0], [8.6, 7, 2.8]];
          feat(mouth.map(q => HL(q)), 0.8, 0.8, 72);
          if (!frontOn) drawHair();
          if (look.hat === 'bowler') {
            const brim = disc(HL([0.5, -9.4, 0]), rotZ([0, 1, 0], nod), 13.6, 24), domePts = [];
            for (let i = 0; i <= 8; i++) for (let j = 0; j < 12; j++) { const th = Math.PI / 2 * i / 8, ph = j / 12 * TAU; domePts.push(P2(HL([Math.sin(th) * Math.cos(ph) * 9.6 - 0.5, -10 - Math.cos(th) * 11, Math.sin(th) * Math.sin(ph) * 9.6]))); }
            tag('hat', [HL([0, -21, 0]), HL([0, -9.4, 0])]);
            solid(g, hull(domePts), 0.75, sdh + 80, { w: 1.3 });
            tag('brim');
            solid(g, brim, 0.8, sdh + 82, { hatch: 0, w: 1.2 });
            tag('band');
            line(g, disc(HL([0.5, -11.6, 0]), rotZ([0, 1, 0], nod), 9.9, 20).concat([]), 1.4, 0.55, { closed: true, seed: sdh + 84 });
          } else if (look.hat === 'cap') {
            const cp = [];
            for (let i = 0; i <= 6; i++) for (let j = 0; j < 12; j++) { const th = Math.PI / 2 * i / 6, ph = j / 12 * TAU; cp.push(P2(HL([Math.sin(th) * Math.cos(ph) * 11.4, -6 - Math.cos(th) * 7, Math.sin(th) * Math.sin(ph) * 11.4]))); }
            const peak = disc(HL([10, -6.6, 0]), rotZ([0, 1, 0], nod), 7, 14).filter((q, i) => i < 8 || i > 11);
            tag('hat'); solid(g, hull(cp), 0.7, sdh + 86, { w: 1.2 }); tag('brim'); solid(g, hull(peak.concat([P2(HL([4, -7, -6])), P2(HL([4, -7, 6]))])), 0.85, sdh + 88, { hatch: 0, w: 1.1 });
          }
        });
        // long hair falls down her back past her shoulders, its own part so it sits behind her or over her back as she
        // turns, and swings out as she spins
        if (look.hair === 'long') {
          const sw = (o.spin || 0) * 14, hairT = lerp(look.hairT ?? 0.6, 0.04, age);
          add(depthOf(HL([-9 - sw, 18, 0])), () => {
            const fp = [];
            for (let i = 0; i <= 8; i++) for (let j = 0; j <= 6; j++) {
              const u = i / 8, v = j / 6 - 0.5, w = lerp(11.5, 9, u) + sw * u * 0.5, xb = lerp(-4, -10, u) - sw * u;
              fp.push(P2(HL([xb - (Math.abs(v) < 0.25 ? 2 : 0), lerp(-4, 36 + 4 * (o.spin || 0), u), v * 2 * w])));
            }
            tag('longhair', [HL([-4, -4, 0]), HL([-10 - sw, 36, 0])]);
            solid(g, hull(fp), hairT, sd0 + 470, { angle: 1.45, w: 1.2 });
            tag('strand');
            for (let k = 0; k < 6; k++) { const z = (k / 5 - 0.5) * 16; line(g, [P2(HL([-3, -8, z * 0.7])), P2(HL([-7 - sw * 0.5, 14, z * 0.9])), P2(HL([-9 - sw, 34 + (k % 2) * 3, z]))], 0.45, 0.5, { seed: sd0 + 480 + k, taper: 0.8 }); }
          });
        }
        // arms: sleeves or bare, and hands
        arms.forEach((A, i) => {
          const sda = sd0 + 500 + i * 20;
          add(depthOf(A.el) + 0.2, () => {
            const bare = woman || look.rolled;
            const up = hull(capsule(A.sh, A.el, bare ? 3.8 : 5, bare ? 3 : 4.2)), fo = hull(capsule(A.el, A.wr, bare ? 3 : 4.2, bare ? 2.2 : 3.4));
            if (bare) {
              tag('upper', [A.sh, A.el]); solid(g, up, skin + 0.06, sda, { hatch: 0, w: 1.1 });
              tag('fore', [A.el, A.wr]); solid(g, fo, skin + 0.06, sda + 2, { hatch: 0, w: 1.1 });
              const sl = hull(capsule(A.sh, v3.add(A.sh, v3.mul(v3.sub(A.el, A.sh), 0.4)), 5.4, 4.8));
              tag('sleeve'); solid(g, sl, woman ? dress : suit, sda + 4);
            } else { tag('upper', [A.sh, A.el]); solid(g, up, suit, sda); tag('fore', [A.el, A.wr]); solid(g, fo, suit, sda + 2); }
            if (!(o.noHands && o.noHands[i])) {
              const d = v3.unit(v3.sub(A.wr, A.el)), tip = v3.add(A.wr, v3.mul(d, 10));
              tag('hand', [A.wr, tip]);
              solid(g, hull(capsule(v3.add(A.wr, v3.mul(d, 1)), tip, 3, 2.4)), skin, sda + 6, { hatch: 0, w: 1 });
            }
          }, i);
        });
        // o.pass: 'body' draws all but the near arm, 'front' only the near arm, so two people can hold each other;
        // 'far' only the far arm and 'trunk' no arms, for an embrace. o.near is which arm is near (1, or 0 for one
        // turned to face left)
        const near = o.near ?? 1, isArm = p => p.arm === 0 || p.arm === 1;
        const keep = p => (o.pass === 'body' ? p.arm !== near : o.pass === 'front' ? p.arm === near : o.pass === 'far' ? isArm(p) && p.arm !== near : o.pass === 'trunk' ? !isArm(p) : true);
        parts.sort((a, b) => a.depth - b.depth).forEach(p => { if (keep(p)) p.fn(); });
        // things held, drawn in the figure's own units at the hands as they are seen
        if (o.hold && (!o.pass || o.pass === 'front')) o.hold(g, JP);
        if (look.cane) { const A = arms[1]; line(g, [P2(A.wr), P2([A.wr[0] + 8, 0, A.wr[2]])], 1.6, 0.9, { seed: sd0 + 600, taper: 0.1 }); }
      }
      // ---- the rough-in, light, drawn over the solids as it shows through a drawing ----
      FADE = F0 * G;
      if (G > 0.01 && o.pass !== 'front' && o.pass !== 'far') {
        const gl = (pts, closed, k) => line(g, pts, 0.7, 0.36, { closed, seed: sd0 + k, jitter: 0.6, taper: closed ? 0 : 0.3 });
        gl([P2(HL([0, 0, 0])), P2(S3.neck), P2(S3.along(0.5, -2)), P2(S3.hip)], false, 1);
        const lean = S3.lean;
        gl(ellipsoid(S3.chest, [rotZ([Wd.chest[0], 0, 0], lean), rotZ([0, Wd.chest[1], 0], lean), [0, 0, Wd.chest[2]]], 22), true, 2);
        // the pelvis box: its eight corners and the edges between them
        const pv = Wd.pelvis, c8 = [];
        for (const dx of [-1, 1]) for (const dy of [-1, 1]) for (const dz of [-1, 1]) { const q = rotZ([dx * pv[0], dy * pv[1], 0], lean); c8.push(P2([S3.hip[0] + q[0], S3.hip[1] + q[1] - 1, dz * pv[2]])); }
        for (const [i, j] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) gl([c8[i], c8[j]], false, 3 + i + j);
        const cyl = (A, B, r0, r1, k) => {
          const c = capsule(A, B, r0, r1, 6), dir = v3.sub(B, A);
          gl([c[0], c[6]], false, k); gl([c[7], c[13]], false, k + 1);
          gl(disc(A, dir, r0, 14), true, k + 2); gl(disc(B, dir, r1, 14), true, k + 3);
        };
        const jt = (c, r, k) => gl(circle2(P2(c), r, 12), true, k);
        arms.forEach((A, i) => { jt(A.sh, 4, 20 + i); cyl(A.sh, A.el, 3.8, 3, 22 + i * 8); jt(A.el, 2.8, 40 + i); cyl(A.el, A.wr, 2.8, 2, 42 + i * 8); });
        legs.forEach((L, i) => { jt(L.hip, 5, 60 + i); cyl(L.hip, L.knee, 6, 4.2, 62 + i * 8); jt(L.knee, 4, 80 + i); cyl(L.knee, L.ankle, 4.2, 2.8, 82 + i * 8); });
        // the head ball, its centre line from crown to chin round the front, and its eye line across
        gl(circle2(P2(hc), hr, 18), true, 100);
        const mer = [], eye = [];
        for (let i = 0; i <= 12; i++) { const a = -Math.PI / 2 + Math.PI * i / 12, p = HL([Math.cos(a) * 10.5, Math.sin(a) * 10.5, 0]); if (depthOf(p) - depthOf(hc) > -1) mer.push(P2(p)); }
        for (let i = 0; i <= 12; i++) { const a = -Math.PI / 2 + Math.PI * i / 12, p = HL([Math.cos(a) * 10.2, -1.5, Math.sin(a) * 10.2]); if (depthOf(p) - depthOf(hc) > -1) eye.push(P2(p)); }
        if (mer.length > 1) gl(mer, false, 101);
        if (eye.length > 1) gl(eye, false, 102);
      }

      g.restore();
      FADE = 1; SIL = false;
      // the eyes where they are on the page, the nearer one first
      const eyes = [-1, 1].map(side => { const e = HL([8.9, -2, 4.2 * side]), q = P2(e); return { p: [x + q[0] * s, y + q[1] * s], d: depthOf(e) }; }).sort((a, b2) => b2.d - a.d).map(e => e.p);
      const at = q => { view(yaw); const p = proj([q[0], q[1], q[2] || 0]); return [x + p[0] * s, y + p[1] * s]; };
      return Object.assign(J, { at, S3, JP, eyes, wrist: i => [x + JP.arms[i].wr[0] * s, y + JP.arms[i].wr[1] * s] });
    }
    return { draw, set elev(v) { ELEV = v; }, get elev() { return ELEV; }, set style(v) { STYLE = v || ''; }, get style() { return STYLE; } };
  }
  return { create };
});
