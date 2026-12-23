// AnimeFX: the bright, graphic effects of a pop anime, to go with js/anime.js: sound written large, splinters, comic
// bursts, glints, printed dots, speed lines in colour, rings of force, trails of light, fireworks, puffs of dust and
// rice cake that sticks to the lens. All are drawn flat on a plain 2D canvas, so they work with js/pix.js too.
//
//   const A = Anime.create(env), X = AnimeFX.create(env, A, { ink: '#1c0a4a' });
//   X.sfx(g, 'ドン!', 960, 300, 220, { u, t, glow });
//   X.shards(g, glow, 960, 540, 700, u, { n: 40 });
//
// glow is the canvas of what gives light, for A.finish's camera stage, or null. x, y and r are pixels of the film. u
// is how far an effect has come, 0 to 1, and nothing is drawn at either end of it, so a film can call it at any time.
// create takes ink, the line round lettering, dust and rice cake, and font, the lettering's typeface.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./anime.js'));
  else root.AnimeFX = factory(root.Anime);
})(typeof self !== 'undefined' ? self : this, function (Anime) {
  'use strict';
  const TAU = Math.PI * 2, { hash, clamp, lerp, ease, frameNo } = Anime, FONT = '"Hiragino Sans", "Hiragino Kaku Gothic ProN", sans-serif';
  const POP = ['#ffe45a', '#ff4fb4', '#3cf0ff', '#ffffff'], SMALL = 'ッっォぉャゃュゅョょィぃァぁー';

  function create(env, A, { ink: INK = '#1c0a4a', font = FONT } = {}) {
    const W = env.width, H = env.height, K = A.K, { shape } = A;
    const both = (g, glow, f) => { f(g); if (glow) f(glow); };

    // sound written large, each letter set down after the last and shaken a little with every drawing. u is 0 to 1 on
    // the way in and up to 2 on the way out, and t the film's time, for the shake. size is in pixels at 1080. fill,
    // edge and drop are its colours, down writes it in a column, and with glow it shuts off the light behind it
    function sfx(g, s, x, y, size, { u = 1, rot = -0.12, skew = -0.16, fill = '#ffe45a', edge = '#ffffff', drop = '#ff2f8c', t = 0, shake = 1, gap = 1.02, down = false, glow = null } = {}) {
      if (u <= 0 || u >= 2) return;
      size *= K;
      const l = [...s], n = l.length, k = frameNo(t, 3), out = clamp(u - 1), run = l.map(c => (c === '!' ? 0.46 : SMALL.includes(c) ? 0.86 : 1));
      const all = run.reduce((a, v) => a + v, 0), mid = i => run.slice(0, i).reduce((a, v) => a + v, 0) + run[i] / 2 - all / 2;
      const type = h => { h.lineJoin = 'round'; h.textAlign = 'center'; h.textBaseline = 'middle'; h.globalAlpha = 1 - out; };
      g.save(); g.translate(x, y); g.rotate(rot); g.transform(1, 0, skew, 1, 0, 0); type(g);
      const at = l.map((c, i) => {
        const v = clamp(u * (1 + 0.24 * n) - i * 0.24), z = v <= 0 ? 0 : lerp(1.9, 1, 1 - (1 - v) ** 3) * (1 + 0.14 * (hash(i * 3.3) - 0.3)) + out * 0.25;
        const o = (down ? i - (n - 1) / 2 : mid(i)) * size * gap, a = (hash(i * 7.7 + 1) - 0.5) * 0.18 + shake * (hash(k * 3.1 + i) - 0.5) * 0.05;
        return { c, z, x: down ? 0 : o, y: (down ? o : 0) + (hash(i * 5.1) - 0.5) * size * 0.16 + shake * (hash(k * 1.7 + i * 2) - 0.5) * 5 * K, a };
      }).filter(q => q.z);
      const letter = (h, q, off, f) => { h.save(); h.translate(q.x + off, q.y + off); h.rotate(q.a); h.scale(q.z, q.z); h.font = `900 ${size}px ${font}`; f(h, q.c); h.restore(); };
      if (glow) {
        glow.save(); glow.setTransform(g.getTransform()); glow.globalCompositeOperation = 'destination-out'; type(glow);
        for (const q of at) letter(glow, q, 0, (h, c) => { h.lineWidth = size * 0.3; h.strokeText(c, 0, 0); h.fillText(c, 0, 0); });
        glow.restore();
      }
      const line = (color, w) => (h, c) => { h.strokeStyle = color; h.lineWidth = size * w; h.strokeText(c, 0, 0); }, flat = color => (h, c) => { h.fillStyle = color; h.fillText(c, 0, 0); };
      for (const q of at) letter(g, q, size * 0.075, (h, c) => { line(drop, 0.3)(h, c); flat(drop)(h, c); });
      for (const f of [line(INK, 0.3), line(edge, 0.17), flat(fill)]) for (const q of at) letter(g, q, 0, f);
      g.restore();
    }

    // splinters thrown out from a point, spinning and shrinking. arc is the part of the round they fly into
    function shards(g, glow, x, y, r, u, { n = 22, seed = 1, colors = POP, size = 1, arc = [0, TAU] } = {}) {
      if (u <= 0 || u >= 1) return;
      const e = 1 - (1 - u) ** 3;
      for (let i = 0; i < n; i++) {
        const a = lerp(arc[0], arc[1], (i + hash(i * 3.7 + seed)) / n), d = r * e * (0.35 + 0.75 * hash(i * 5.3 + seed)), s = r * 0.16 * size * (0.4 + hash(i * 9.1 + seed)) * (1 - u) ** 0.6;
        const q = a + (hash(i * 2.3 + seed) - 0.5) * 6 * u, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d, at = (b, k) => [px + Math.cos(q + b) * s * k, py + Math.sin(q + b) * s * k, 1], p = shape([at(0, 1), at(2.5, 0.7), at(3.6, 0.42)]);
        both(g, glow, h => { h.fillStyle = colors[i % colors.length]; h.fill(p); });
      }
    }

    // a ring of n rough points as a path, and a comic burst of them one inside the other
    const star = (x, y, r, n, inner = 0.55, seed = 1, rough = 0.3) => shape(Array.from({ length: n * 2 }, (_, i) => { const a = i / (n * 2) * TAU, k = (i % 2 ? inner : 1) * (1 - rough * hash(i * 3.1 + seed)); return [x + Math.cos(a) * r * k, y + Math.sin(a) * r * k, 1]; }));
    function burst(g, glow, x, y, r, { n = 14, seed = 1, colors = ['#ff2f8c', '#ffe45a', '#ffffff'] } = {}) {
      colors.forEach((c, i) => { const p = star(x, y, r * (1 - i * 0.26), n, 0.58, seed + i * 0.01); both(g, i ? glow : null, h => { h.fillStyle = c; h.fill(p); }); });
    }
    // a four pointed glint, turned by turn
    function glint(g, glow, x, y, r, turn = 0, color = '#ffffff') {
      const p = shape(Array.from({ length: 8 }, (_, i) => { const a = i / 8 * TAU + turn, k = i % 2 ? 0.13 : i % 4 ? 0.62 : 1; return [x + Math.cos(a) * r * k, y + Math.sin(a) * r * k, 1]; }));
      both(g, glow, h => { h.fillStyle = color; h.fill(p); });
    }

    // printed dots over a box, or inside path, growing from size from to size to along angle
    function dots(g, { x = 0, y = 0, w = W, h = H, step = 22, angle = Math.PI / 2, from = 0, to = 1, color = '#ff2f8c', path = null, alpha = 1 } = {}) {
      const s = step * K, c = Math.cos(angle), d = Math.sin(angle), half = (Math.abs(c) * w + Math.abs(d) * h) / 2, cx = x + w / 2, cy = y + h / 2;
      g.save(); if (path) g.clip(path); g.globalAlpha = alpha; g.fillStyle = color; g.beginPath();
      for (let j = 0; j * s * 0.5 < h + s; j++) for (let i = 0; i * s < w + s; i++) {
        const px = x + (i + (j % 2) / 2) * s, py = y + j * s * 0.5, u = ((px - cx) * c + (py - cy) * d) / (2 * half) + 0.5, r = lerp(from, to, clamp(u)) * s * 0.5;
        if (r > 0.6) { g.moveTo(px + r, py); g.arc(px, py, r, 0, TAU); }
      }
      g.fill(); g.restore();
    }

    // a stretchy white blot, like rice cake thrown at the lens: it lands, spreads and runs down, and stays at u 1
    function mochi(g, x, y, r, u, { seed = 1, drips = 5, line = 3, colors = ['#fffaff', '#c4b0f6', '#ffffff'] } = {}) {
      if (u <= 0) return;
      const e = 1 - (1 - clamp(u * 3)) ** 3, n = 15, slide = Math.max(0, u - 0.3) * r * 0.8;
      const pts = Array.from({ length: n }, (_, i) => { const a = i / n * TAU, k = 0.72 + 0.4 * hash(i * 4.7 + seed) + (i % 3 === 0 ? 0.24 : 0); return [x + Math.cos(a) * r * k * e, y + slide * 0.4 + Math.sin(a) * r * k * e * 0.92]; });
      const p = shape(pts), all = [p];
      for (let i = 0; i < drips; i++) {
        const dx = x + (i / (drips - 1) - 0.5) * r * 1.3, w = r * (0.07 + 0.07 * hash(i * 3.3 + seed)), l = r * 0.5 * e + slide * (0.6 + hash(i * 7.1 + seed));
        all.push(shape([[dx - w, y + r * 0.2], [dx - w * 0.7, y + l * 0.9 + r * 0.3], [dx, y + l + r * 0.42], [dx + w * 0.7, y + l * 0.9 + r * 0.3], [dx + w, y + r * 0.2]]));
      }
      g.strokeStyle = INK; g.lineWidth = line * 2 * K; g.lineJoin = 'round';
      for (const q of all) g.stroke(q);
      g.fillStyle = colors[0];
      for (const q of all) g.fill(q);
      g.save(); g.clip(p); g.fillStyle = colors[1]; g.fill(shape(pts.map(([a, b]) => [a + r * 0.16, b + r * 0.2]))); g.fillStyle = colors[0]; g.fill(shape(pts.map(([a, b]) => [lerp(x, a, 0.86) - r * 0.06, lerp(y, b, 0.86) - r * 0.08]))); g.restore();
      g.fillStyle = colors[2]; g.beginPath(); g.ellipse(x - r * 0.3 * e, y - r * 0.34 * e, r * 0.16 * e, r * 0.09 * e, -0.5, 0, TAU); g.fill();
    }

    // a firework of rings one inside the other: it opens by u 0.67, hangs, droops and dies out
    function firework(g, glow, x, y, r, u, { colors = ['#ff4fb4', '#ffe45a', '#ffffff'], n = 26, seed = 1, rings = 3 } = {}) {
      if (u <= 0 || u >= 1) return;
      const e = 1 - (1 - Math.min(1, u * 1.5)) ** 3, fade = 1 - ease(0.55, 1, u), s = lerp(0.55, 0.9, ease(0.2, 0.9, u)), sag = r * 0.22 * u * u;
      for (let k = 0; k < rings; k++) {
        const R = r * e * (1 - k * 0.27), m = Math.round(n * (1 - k * 0.2));
        both(g, glow, h => {
          h.save(); h.globalAlpha = fade; h.strokeStyle = h.fillStyle = colors[k % colors.length]; h.lineCap = 'round'; h.lineWidth = Math.max(1.2, r * 0.02 * (1 - 0.5 * u));
          for (let i = 0; i < m; i++) {
            const a = (i + 0.5 * (k % 2)) / m * TAU + seed, q = R * (0.93 + 0.14 * hash(i * 3.1 + k + seed));
            h.beginPath(); h.moveTo(x + Math.cos(a) * q * s, y + Math.sin(a) * q * s + sag * 0.7); h.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q + sag); h.stroke();
            h.beginPath(); h.arc(x + Math.cos(a) * q, y + Math.sin(a) * q + sag, r * 0.026, 0, TAU); h.fill();
          }
          h.restore();
        });
      }
    }

    // a band of light through points [x, y, width], the newest first, narrowing to the last
    function trail(g, glow, pts, color, core = '#ffffff') {
      if (pts.length < 3) return;
      const side = (k, s) => pts.map((p, i) => { const q = pts[Math.min(pts.length - 1, i + 1)], r = pts[Math.max(0, i - 1)], dx = q[0] - r[0], dy = q[1] - r[1], l = Math.hypot(dx, dy) || 1, w = p[2] * k * (1 - i / pts.length) ** 0.7; return [p[0] - dy / l * w * s, p[1] + dx / l * w * s]; });
      const path = k => { const p = new env.Path2D(); side(k, 1).concat(side(k, -1).reverse()).forEach((q, i) => (i ? p.lineTo(...q) : p.moveTo(...q))); p.closePath(); return p; };
      both(g, glow, h => { h.fillStyle = color; h.fill(path(1)); });
      g.fillStyle = core; g.fill(path(0.36));
    }

    // a puff of dust, wide times as wide as it is high, in tones from dark to light
    function puff(g, x, y, r, u, { seed = 1, tones = ['#7a4ac8', '#c08af0', '#ffd0f0'], n = 7, wide = 1.5, light = [0.4, -0.8], line = INK } = {}) {
      if (u <= 0 || u >= 1) return;
      const e = 1 - (1 - u) ** 2.4;
      const lobes = Array.from({ length: n }, (_, i) => {
        const a = i / n * TAU + seed, d = r * e * (0.35 + 0.5 * hash(i * 3.3 + seed));
        return { x: x + Math.cos(a) * d * wide, y: y + Math.sin(a) * d * 0.6 - r * 0.35 * e, r: r * (0.24 + 0.34 * hash(i * 5.1 + seed)) * Math.sin(Math.min(1, u * 1.25) * Math.PI * 0.86) ** 0.7, z: hash(i * 1.9), seed: i + seed * 9 };
      }).filter(l => l.r > 1);
      if (lobes.length) A.billow(g, lobes, tones, { light, line, w: 2 * K });
    }

    // lines of speed in colour that run to a point, redrawn every second frame. r0 is the clear middle, a share of H
    function rush(g, glow, x, y, t, { n = 60, colors = ['#ffffff', '#3cf0ff', '#ff4fb4', '#ffe45a'], r0 = 0.32, w = 9, alpha = 0.9, seed = 1 } = {}) {
      const k = frameNo(t, 2), R = Math.hypot(W, H);
      both(g, glow, h => {
        h.save(); h.globalAlpha = alpha;
        for (let i = 0; i < n; i++) {
          const a = (i + hash(i * 3.1 + k * 7.7 + seed)) / n * TAU, q = hash(i * 5.7 + k * 3.3 + seed), a0 = H * r0 * (1 + 1.6 * q), a1 = a0 + R * (0.12 + 0.4 * hash(i * 9.3 + k)), z = w * K * (0.3 + q), c = Math.cos(a), s = Math.sin(a);
          h.fillStyle = colors[i % colors.length]; h.beginPath(); h.moveTo(x + c * a0, y + s * a0); h.lineTo(x + c * a1 - s * z, y + s * a1 + c * z); h.lineTo(x + c * a1 + s * z, y + s * a1 - c * z); h.fill();
        }
        h.restore();
      });
    }

    // a ring that runs out from a point. squash below 1 lays it on the ground
    function wave(g, glow, x, y, r, u, { color = '#ffffff', squash = 1, wide = 0.12 } = {}) {
      if (u <= 0 || u >= 1) return;
      const e = 1 - (1 - u) ** 2.2;
      both(g, glow, h => { h.save(); h.globalAlpha = 1 - u; h.strokeStyle = color; h.lineWidth = r * wide * (1 - u) + 1; h.beginPath(); h.ellipse(x, y, r * e, r * e * squash, 0, 0, TAU); h.stroke(); h.restore(); });
    }

    return { sfx, shards, star, burst, glint, dots, mochi, firework, trail, puff, rush, wave, both, ink: INK, font };
  }

  return { create, FONT, POP };
});
