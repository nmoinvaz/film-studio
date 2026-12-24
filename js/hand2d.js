// Hand2D: a hand modelled in 3D and drawn flat, so any grip reads from any side. The palm is a slab, each finger three
// phalanges and the thumb a metacarpal and two phalanges; they are posed by joint angles, projected straight onto the
// picture, sorted back to front and drawn as tapered, shaded pieces with knuckles, creases and nails.
//
// The hand's own frame, in centimetres, for a right hand: x from the wrist toward the fingertips, y toward the thumb
// side, z out of the back of the hand. A left hand mirrors y. The picture's frame (x right, y down, z toward us) is
// left-handed, so a right hand mirrors y on the way into it.
//
//   const HN = Hand2D.create(env);
//   const h = HN.pose('fist');                                   // or { fingers: [[mcp, pip, dip, spread] x4], thumb }
//   HN.draw(layers, h, { wrist, angle, roll, left, skin, z, id });     // layers: { alb, dat, prims }
//   HN.flat(g, h, { wrist: HN.wristFor(h, o, 'tip', point), ...o });   // on a plain canvas, its forefinger on a point
//
// roll turns the hand about its own length: 0 shows the back of the hand, PI/2 the thumb side, PI the palm.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Hand2D = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const D = Math.PI / 180, TAU = Math.PI * 2;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, u) => a + (b - a) * u;
  const v3 = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: a => Math.hypot(a[0], a[1], a[2]), unit: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  };
  // rotate v about a unit axis by angle a
  const turn = (v, ax, a) => {
    const c = Math.cos(a), s = Math.sin(a), d = v3.dot(ax, v), cr = v3.cross(ax, v);
    return [v[0] * c + cr[0] * s + ax[0] * d * (1 - c), v[1] * c + cr[1] * s + ax[1] * d * (1 - c), v[2] * c + cr[2] * s + ax[2] * d * (1 - c)];
  };

  // the bones: where each finger's knuckle sits on the palm, its three lengths, and its thickness at the knuckle
  const FINGERS = [
    { base: [8.4, 2.35, 0.2], len: [4.4, 2.6, 2.15], r: 0.98, splay: 4 },
    { base: [8.75, 0.55, 0.3], len: [4.9, 3.0, 2.3], r: 1.0, splay: 0 },
    { base: [8.35, -1.25, 0.2], len: [4.55, 2.85, 2.2], r: 0.95, splay: -4 },
    { base: [7.45, -2.85, 0.0], len: [3.6, 2.15, 1.95], r: 0.84, splay: -9 },
  ];
  const THUMB = { base: [1.5, 2.6, -0.7], len: [4.3, 3.1, 2.6], r: 1.15 };
  // grips: each finger's knuckle, middle and end joint bend in degrees, and its spread; the thumb's swing across the
  // palm (oppose), its bend at the base and its two joints
  const POSES = {
    flat: { fingers: [[4, 4, 2, 2], [4, 4, 2, 0], [4, 5, 2, -2], [5, 6, 3, -3]], thumb: { oppose: 8, flex: [4, 5, 4], abd: 25 } },
    rest: { fingers: [[16, 26, 12, 3], [20, 32, 14, 0], [24, 38, 16, -3], [28, 42, 18, -5]], thumb: { oppose: 25, flex: [10, 14, 12], abd: 22 } },
    open: { fingers: [[0, 2, 0, 12], [0, 2, 0, 2], [0, 3, 0, -9], [2, 4, 2, -18]], thumb: { oppose: 5, flex: [0, 0, 0], abd: 45 } },
    fist: { fingers: [[78, 98, 40, 0], [82, 100, 42, 0], [84, 100, 42, 0], [86, 98, 40, 0]], thumb: { oppose: 62, flex: [12, 30, 22], abd: 12 } },
    grip: { fingers: [[62, 84, 34, 0], [66, 86, 36, 0], [68, 86, 36, 0], [70, 84, 34, 0]], thumb: { oppose: 58, flex: [10, 26, 18], abd: 14 } },
    pinch: { fingers: [[38, 46, 18, 4], [52, 78, 34, 0], [60, 86, 38, -2], [64, 86, 38, -4]], thumb: { oppose: 52, flex: [16, 22, 14], abd: 18 } },
    point: { fingers: [[2, 4, 2, 2], [80, 96, 40, 0], [84, 98, 40, 0], [86, 96, 38, 0]], thumb: { oppose: 50, flex: [12, 26, 20], abd: 12 } },
    pencil: { fingers: [[30, 40, 14, 3], [42, 56, 22, 0], [64, 88, 38, -2], [70, 88, 38, -4]], thumb: { oppose: 50, flex: [16, 20, 10], abd: 20 } },
  };
  const mix = (a, b, u) => ({
    fingers: a.fingers.map((f, i) => f.map((v, j) => lerp(v, b.fingers[i][j], u))),
    thumb: { oppose: lerp(a.thumb.oppose, b.thumb.oppose, u), abd: lerp(a.thumb.abd, b.thumb.abd, u), flex: a.thumb.flex.map((v, j) => lerp(v, b.thumb.flex[j], u)) },
  });

  // The posed joints in the hand's frame: for each finger its knuckle, two middle joints and tip, with the direction
  // its back faces at each phalange; the same for the thumb.
  function joints(p) {
    const chains = FINGERS.map((F, i) => {
      const [mcp, pip, dip, spread] = p.fingers[i];
      let dir = turn([1, 0, 0], [0, 0, 1], (F.splay + spread) * D), up = [0, 0, 1];
      const side = v3.unit(v3.cross(up, dir));
      let pos = F.base; const pts = [pos], ups = [], dirs = [];
      [mcp, pip, dip].forEach((a, j) => {
        dir = turn(dir, side, a * D); up = turn(up, side, a * D);
        dirs.push(dir); ups.push(up);
        pos = v3.add(pos, v3.mul(dir, F.len[j])); pts.push(pos);
      });
      return { pts, ups, r: F.r, nail: true };
    });
    // the thumb leaves the wrist end of the palm angled out toward the fingers, swings across the palm, and bends
    const T = p.thumb;
    let dir = v3.unit([0.62, 0.72, -0.3]);
    dir = turn(dir, [0, 0, 1], -T.abd * D + 25 * D);
    dir = turn(dir, [1, 0, 0], -T.oppose * D);
    let up = v3.unit(v3.cross(dir, [1, 0, 0])); if (up[2] < 0) up = v3.mul(up, -1);
    up = turn(up, dir, -T.oppose * 0.8 * D);
    const side = v3.unit(v3.cross(up, dir));
    let pos = THUMB.base; const pts = [pos], ups = [];
    T.flex.forEach((a, j) => {
      if (j > 0) { dir = turn(dir, side, a * D); up = turn(up, side, a * D); }
      else { dir = turn(dir, side, a * D * 0.5); up = turn(up, side, a * D * 0.5); }
      ups.push(up); pos = v3.add(pos, v3.mul(dir, THUMB.len[j])); pts.push(pos);
    });
    return { fingers: chains, thumb: { pts, ups, r: THUMB.r, nail: true } };
  }

  function create(env) {
    const css = (c, a = 1) => `rgba(${c.map(v => Math.round(clamp(v, 0, 255))).join(',')},${a})`;
    const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

    // Draw a posed hand into lit layers { alb, dat, prims }: flat skin with its creases and nails in the albedo, its
    // number in the data, and its palm and bones as solids. o: { wrist: [x, y], angle: the hand's direction in the
    // picture, roll, left, scale (picture units per centimetre), skin, z: its depth, id }
    function draw(Ly, p, o) {
      const J = joints(p), s = o.scale || 1, my = o.left ? 1 : -1, Z = o.z || 0, id = o.id || 1;
      const a = o.angle, r = o.roll || 0;
      const X = [Math.cos(a), Math.sin(a), 0];
      const Y0 = [-Math.sin(a), Math.cos(a), 0], Z0 = [0, 0, 1];
      const Y = v3.add(v3.mul(Y0, Math.cos(r)), v3.mul(Z0, Math.sin(r)));
      const Zx = v3.cross(X, Y);
      const P = q => { const w = v3.add(v3.add(v3.mul(X, q[0]), v3.mul(Y, q[1] * my)), v3.mul(Zx, q[2])); return [o.wrist[0] + w[0] * s, o.wrist[1] + w[1] * s, Z + w[2] * s]; };
      const N = q => v3.add(v3.add(v3.mul(X, q[0]), v3.mul(Y, q[1] * my)), v3.mul(Zx, q[2]));
      const skin = hex(o.skin || '#d9a17c');
      const g = Ly.alb, dat = Ly.dat, datCol = `rgb(${id},8,255)`;
      const pieces = [];
      // the palm: a slab, its outline on the back and the palm side, the thumb's fleshy root under it
      const outline = [[0, -2.75], [3.4, -3.5], [7.2, -3.55], [8.6, -2.2], [9.0, 0.5], [8.6, 2.9], [5.2, 3.55], [2.6, 3.9], [0.6, 3.1]];
      const back = outline.map(([x, y]) => [x, y, 1.05 - 0.05 * x]), front = outline.map(([x, y]) => [x, y, -1.25 + (y > 2 && x < 5 ? -0.6 : 0)]);
      const pts = back.concat(front).map(P);
      pieces.push({ z: pts.reduce((m, q) => m + q[2], 0) / pts.length - 0.3, kind: 'palm', pts, facing: N([0, 0, 1])[2] });
      const chain = (c, name) => {
        for (let j = 0; j < 3; j++) {
          const A = P(c.pts[j]), B = P(c.pts[j + 1]);
          const r0 = c.r * [1, 0.9, 0.82][j], r1 = c.r * [0.9, 0.82, 0.68][j];
          pieces.push({ z: (A[2] + B[2]) / 2 + (j === 0 && name !== 'thumb' ? -0.1 : 0), kind: 'seg', A, B, r0: r0 * s, r1: r1 * s, up: N(c.ups[j]), nail: c.nail && j === 2, j });
          Ly.prims.push({ a: [A[0], A[1]], b: [B[0], B[1]], r0: r0 * s, r1: r1 * s, z: (A[2] + B[2]) / 2, id, k: 0.5 });
        }
      };
      J.fingers.forEach((c, i) => chain(c, 'f' + i));
      chain(J.thumb, 'thumb');
      const tm = [[1.2, 2.6, -1.4], [4.6, 3.0, -1.6], [3.0, 3.8, -0.4]].map(P);
      pieces.push({ z: tm.reduce((m, q) => m + q[2], 0) / 3, kind: 'mound', pts: tm });
      // the palm's solids: across the knuckles, down to the wrist, and the thumb's root
      const k1 = P([7.6, -2.6, 0]), k2 = P([7.9, 2.0, 0]), w1 = P([0.8, -2.2, 0]), w2 = P([0.8, 2.4, 0]);
      Ly.prims.push({ a: [k1[0], k1[1]], b: [k2[0], k2[1]], r0: 1.6 * s, r1: 1.6 * s, z: k1[2] / 2 + k2[2] / 2, id });
      Ly.prims.push({ a: [(k1[0] + k2[0]) / 2, (k1[1] + k2[1]) / 2], b: [(w1[0] + w2[0]) / 2, (w1[1] + w2[1]) / 2], r0: 3.4 * s, r1: 2.8 * s, z: Z - 1.2 * s, id });
      Ly.prims.push({ a: [tm[0][0], tm[0][1]], b: [tm[1][0], tm[1][1]], r0: 1.5 * s, r1: 1.2 * s, z: (tm[0][2] + tm[1][2]) / 2, id });
      pieces.sort((a, b) => a.z - b.z);
      const skinCss = css(skin);
      for (const pc of pieces) {
        if (pc.kind === 'palm' || pc.kind === 'mound') {
          const path = smoothClosed(hull2(pc.pts.map(q => [q[0], q[1]])));
          g.fillStyle = skinCss; g.fill(path); dat.fillStyle = datCol; dat.fill(path); if (Ly.loose) { Ly.loose.fillStyle = 'rgb(115,0,0)'; Ly.loose.fill(path); }
          if (pc.kind === 'palm' && pc.facing > 0.2) {
            // tendons fanning to the knuckles, faint, on the back of the hand
            g.strokeStyle = css(skin.map(v => v * 1.12), 0.35); g.lineWidth = 0.3 * s; g.lineCap = 'round';
            for (const F of FINGERS) { const q0 = P([1.5, F.base[1] * 0.5, 1.0]), q1 = P([F.base[0] - 0.6, F.base[1], 1.0]); g.beginPath(); g.moveTo(q0[0], q0[1]); g.lineTo(q1[0], q1[1]); g.stroke(); }
          }
          continue;
        }
        const { A, B, r0, r1 } = pc, d = [B[0] - A[0], B[1] - A[1]], l = Math.hypot(d[0], d[1]) || 1e-3, u = [d[0] / l, d[1] / l], n = [-u[1], u[0]];
        const path = new env.Path2D(), ang = Math.atan2(n[1], n[0]);
        path.moveTo(A[0] + n[0] * r0, A[1] + n[1] * r0);
        path.quadraticCurveTo((A[0] + B[0]) / 2 + n[0] * (r0 + r1) * 0.55, (A[1] + B[1]) / 2 + n[1] * (r0 + r1) * 0.55, B[0] + n[0] * r1, B[1] + n[1] * r1);
        path.arc(B[0], B[1], r1, ang, ang + Math.PI, true);
        path.quadraticCurveTo((A[0] + B[0]) / 2 - n[0] * (r0 + r1) * 0.55, (A[1] + B[1]) / 2 - n[1] * (r0 + r1) * 0.55, A[0] - n[0] * r0, A[1] - n[1] * r0);
        path.arc(A[0], A[1], r0, ang + Math.PI, ang, true);
        path.closePath();
        // a hair darker at the ends of each bone, so overlapping fingers stay apart
        const gr = g.createLinearGradient(A[0], A[1], B[0], B[1]);
        gr.addColorStop(0, css(skin.map(v => v * 0.9))); gr.addColorStop(0.3, skinCss); gr.addColorStop(0.75, skinCss); gr.addColorStop(1, css(skin.map(v => v * 0.92)));
        g.fillStyle = gr; g.fill(path); dat.fillStyle = datCol; dat.fill(path); if (Ly.loose) { Ly.loose.fillStyle = 'rgb(115,0,0)'; Ly.loose.fill(path); }
        g.strokeStyle = css(skin.map(v => v * 0.62), 0.35); g.lineWidth = 0.1 * s; g.stroke(path);
        if (pc.j > 0 && l > r0 * 0.8) {
          g.strokeStyle = css(skin.map(v => v * 0.6), 0.55); g.lineWidth = 0.18 * s;
          const c0 = [A[0] + u[0] * r0 * 0.5, A[1] + u[1] * r0 * 0.5];
          g.beginPath(); g.moveTo(c0[0] + n[0] * r0 * 0.6, c0[1] + n[1] * r0 * 0.6); g.quadraticCurveTo(c0[0] + u[0] * 0.2 * s, c0[1] + u[1] * 0.2 * s, c0[0] - n[0] * r0 * 0.6, c0[1] - n[1] * r0 * 0.6); g.stroke();
        }
        if (pc.nail && pc.up[2] > 0.15 && l > r1) {
          const nc = [A[0] + d[0] * 0.62, A[1] + d[1] * 0.62], vis = clamp(pc.up[2]), off = [pc.up[0] * r1 * 0.45, pc.up[1] * r1 * 0.45];
          g.fillStyle = css(skin.map((v, i) => lerp(v, [250, 225, 215][i], 0.55)), 0.85 * vis);
          g.beginPath(); g.ellipse(nc[0] + off[0], nc[1] + off[1], l * 0.3, r1 * 0.62 * vis, Math.atan2(d[1], d[0]), 0, TAU); g.fill();
          g.strokeStyle = css(skin.map(v => v * 0.6), 0.5 * vis); g.lineWidth = 0.12 * s; g.stroke();
        }
      }
      return J;
    }
    // the hand's frame laid on the picture, and its directions turned the same way
    function frame(o) {
      const s = o.scale || 1, my = o.left ? 1 : -1, a = o.angle, r = o.roll || 0;
      const X = [Math.cos(a), Math.sin(a), 0], Y0 = [-Math.sin(a), Math.cos(a), 0], Z0 = [0, 0, 1];
      const Y = v3.add(v3.mul(Y0, Math.cos(r)), v3.mul(Z0, Math.sin(r))), Z = v3.cross(X, Y);
      const N = q => v3.add(v3.add(v3.mul(X, q[0]), v3.mul(Y, q[1] * my)), v3.mul(Z, q[2]));
      return { s, N, P: q => { const w = N(q); return [o.wrist[0] + w[0] * s, o.wrist[1] + w[1] * s, w[2] * s]; } };
    }

    // The same hand drawn on a plain canvas, for a film that isn't lit and a close-up: one outline round the palm and the
    // fingers that go with it, a shaded side, creases at the joints and nails. o adds line and shade, their colours.
    function flat(g, p, o) {
      const J = joints(p), { s, N, P } = frame(o), skin = hex(o.skin || '#d9a17c'), tint = k => css(skin.map((v, i) => v * lerp(1, [0.93, 0.8, 0.76][i], k)));
      const line = o.line || css(skin.map((v, i) => v * [0.5, 0.36, 0.32][i])), shade = o.shade || tint(1), LIGHT = [-0.6, -0.8];
      const palm = smoothClosed(hull2([[0, -2.6], [3.4, -3.3], [7.2, -3.4], [8.7, -2.2], [9.1, 0.5], [8.7, 2.9], [5.2, 3.4], [2.6, 3.7], [0, 2.6], [-1.6, 2.5], [-1.6, -2.5]].flatMap(([x, y]) => [P([x, y, 0.9]), P([x, y, -1.1])]).map(q => [q[0], q[1]])));
      // a bone's outline, drawn in toward the light when k is under 1
      const bone = (c, j, k = 1) => {
        const r0 = c.r * [1, 0.92, 0.86][j] * s, r1 = c.r * [0.92, 0.86, 0.74][j] * s, m = [0, 1].map(i => LIGHT[i] * (1 - k) * r0), A = P(c.pts[j]), B = P(c.pts[j + 1]);
        const n = Math.atan2(B[1] - A[1], B[0] - A[0]), l = Math.hypot(B[0] - A[0], B[1] - A[1]), d = Math.abs(r0 - r1) < l ? Math.acos((r0 - r1) / l) : Math.PI / 2, path = new env.Path2D();
        path.arc(A[0] + m[0], A[1] + m[1], r0 * k, n + d, n - d); path.arc(B[0] + m[0], B[1] + m[1], r1 * k, n - d, n + d); path.closePath(); return path;
      };
      // a finger whose first bone runs on from the palm shares its outline; one folded away goes behind it, or before
      const chains = [...J.fingers, J.thumb].map((c, i) => { const [a, b] = [P(c.pts[0]), P(c.pts[1])], rise = (b[2] - a[2]) / (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1); return { c, i, z: (a[2] + b[2]) / 2, rise }; }).sort((a, b) => a.z - b.z);
      const behind = chains.filter(q => q.rise < -0.6), before = chains.filter(q => q.rise > 0.6), beside = chains.filter(q => Math.abs(q.rise) <= 0.6);
      g.save(); g.lineJoin = g.lineCap = 'round';
      const paint = (set, hand) => {
        const bones = k => set.flatMap(({ c }) => [0, 1, 2].map(j => bone(c, j, k))), all = [...bones(1), ...(hand ? [palm] : [])];
        g.strokeStyle = line; g.lineWidth = 0.26 * s; for (const b of all) g.stroke(b);
        g.fillStyle = shade; for (const b of all) g.fill(b);
        g.save();
        if (hand) { g.save(); g.clip(palm); g.translate(LIGHT[0] * 0.5 * s, LIGHT[1] * 0.5 * s); g.fillStyle = tint(0); g.fill(palm); g.restore(); }
        g.fillStyle = tint(0); for (const b of bones(0.8)) g.fill(b);
        g.restore();
        if (hand && N([0, 0, 1])[2] > 0.4) {
          // the back of the hand: a knuckle over each folded finger, and the tendons running to them
          g.strokeStyle = line;
          for (const { i } of behind) if (i < 4) {
            const [x, y] = FINGERS[i].base, at = (dx, dy) => P([x + dx, y + dy, 1]), a = at(-1.5, 0.75), b = at(-0.5, 0), c = at(-1.5, -0.75), t0 = at(-2.6, -0.12 * y), t1 = at(-5.2, -0.42 * y);
            g.globalAlpha = 0.42; g.lineWidth = 0.13 * s; g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo(b[0], b[1], c[0], c[1]); g.stroke();
            g.globalAlpha = 0.16; g.lineWidth = 0.16 * s; g.beginPath(); g.moveTo(t0[0], t0[1]); g.lineTo(t1[0], t1[1]); g.stroke();
          }
          g.globalAlpha = 1;
        }
        for (const { c } of set) {
          const up = c.ups.map(N);
          for (const j of [1, 2]) {
            if (up[j][2] < 0.2) continue;
            const A = P(c.pts[j]), B = P(c.pts[j + 1]), l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, u = [(B[0] - A[0]) / l, (B[1] - A[1]) / l], r = c.r * 0.86 * s;
            g.strokeStyle = line; g.globalAlpha = 0.45; g.lineWidth = 0.09 * s;
            for (const [at, w, bow] of [[-0.2, 0.42, -0.1], [0.05, 0.55, 0], [0.3, 0.42, 0.1]]) { const m = [0, 1].map(i => A[i] + u[i] * at * r); g.beginPath(); g.moveTo(m[0] - u[1] * w * r, m[1] + u[0] * w * r); g.quadraticCurveTo(m[0] + u[0] * bow * r * 2, m[1] + u[1] * bow * r * 2, m[0] + u[1] * w * r, m[1] - u[0] * w * r); g.stroke(); }
            g.globalAlpha = 1;
          }
          if (up[2][2] < 0.2) continue;
          // the nail runs to the very end of the finger, its root rounded and its tip pale
          const A = P(c.pts[2]), B = P(c.pts[3]), a = Math.atan2(B[1] - A[1], B[0] - A[0]), l = Math.hypot(B[0] - A[0], B[1] - A[1]), r = c.r * 0.74 * s, x1 = l + r * 0.72, x0 = x1 - 1.35 * s * Math.max(0.35, l / (2.15 * s)), w = r * 0.72;
          const nail = new env.Path2D(); nail.moveTo(x0 + w * 0.5, -w * 0.86); nail.quadraticCurveTo(x1 - w * 0.4, -w * 1.02, x1 - w * 0.2, -w * 0.72); nail.quadraticCurveTo(x1 + w * 0.34, 0, x1 - w * 0.2, w * 0.72); nail.quadraticCurveTo(x1 - w * 0.4, w * 1.02, x0 + w * 0.5, w * 0.86); nail.bezierCurveTo(x0 - w * 0.22, w * 0.7, x0 - w * 0.22, -w * 0.7, x0 + w * 0.5, -w * 0.86); nail.closePath();
          g.save(); g.translate(A[0], A[1]); g.rotate(a); g.fillStyle = css(skin.map((v, i) => lerp(v, [252, 218, 208][i], 0.6))); g.fill(nail);
          g.save(); g.clip(nail); g.fillStyle = 'rgba(255,246,238,0.85)'; g.beginPath(); g.moveTo(x1 - w * 0.36, -w * 1.2); g.quadraticCurveTo(x1 + w * 0.02, 0, x1 - w * 0.36, w * 1.2); g.lineTo(x1 + w, w * 1.2); g.lineTo(x1 + w, -w * 1.2); g.fill(); g.restore();
          g.strokeStyle = line; g.globalAlpha = 0.55; g.lineWidth = 0.1 * s; g.stroke(nail); g.restore();
        }
      };
      paint(behind); paint(beside, true); for (const q of before) paint([q]);
      g.restore();
      return J;
    }
    // where a grip holds things, in the picture: between the thumb tip and the index finger for a pinch or a pencil,
    // the handle's line through the curled fingers for a fist, the pad of the forefinger's end for a tip
    function gripPoint(p, o, kind) {
      const J = joints(p), { P } = frame(o);
      if (kind === 'fist' || kind === 'grip') return P([6.2, 0.4, -2.3]);
      if (kind === 'tip') { const f = J.fingers[0]; return P(v3.sub(v3.add(v3.mul(f.pts[3], 0.85), v3.mul(f.pts[2], 0.15)), v3.mul(f.ups[2], f.r * 0.7))); }
      if (kind === 'pinch' || kind === 'pencil') { const t = J.thumb.pts[3], i = J.fingers[0].pts[3]; return P(v3.mul(v3.add(t, i), 0.5)); }
      return P([9.5, 0, -1.4]);
    }
    // a wrist that puts the grip on a point
    function wristFor(p, o, kind, target) {
      const q = gripPoint(p, { ...o, wrist: [0, 0] }, kind);
      return [target[0] - q[0], target[1] - q[1]];
    }
    // the convex hull of points, and a smooth closed path round it
    function hull2(pts) {
      const P2 = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const lo = [], hi = [];
      for (const p of P2) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
      for (const p of P2.reverse()) { while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
      return lo.slice(0, -1).concat(hi.slice(0, -1));
    }
    function smoothClosed(pts) {
      const path = new env.Path2D(), n = pts.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const s0 = mid(pts[n - 1], pts[0]); path.moveTo(s0[0], s0[1]);
      for (let i = 0; i < n; i++) { const m = mid(pts[i], pts[(i + 1) % n]); path.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]); }
      path.closePath(); return path;
    }
    return { draw, flat, gripPoint, wristFor, pose: name => POSES[name], mix, POSES };
  }

  return { create, POSES };
});
