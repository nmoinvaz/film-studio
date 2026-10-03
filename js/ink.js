// Ink: pen-and-ink drawing on a 2D canvas. Tone comes from hatching and crosshatching patterns, outlines
// wobble like a hand-held pen and "boil" (redraw with fresh jitter a few times a second), and a paper
// grain is multiplied over the finished frame. Everything is drawn in logical units (960 x 540 for a
// 16:9 film) and scaled to the canvas, so the same film renders at any resolution.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Ink = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TAU = Math.PI * 2;
  const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, u) => a + (b - a) * u;
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };

  // hatch layers per tone: [angle in degrees, spacing along x (or y) that divides the tile, line width]
  const TILE = 48;
  const TONES = {
    1: [[45, 9.6, 0.5]],
    2: [[45, 6, 0.55]],
    3: [[45, 6, 0.55], [135, 9.6, 0.5]],
    4: [[45, 4.8, 0.6], [135, 6, 0.55]],
    5: [[45, 4, 0.65], [135, 4.8, 0.6], [0, 4, 0.5]],
    6: [[45, 3.43, 0.8], [135, 3.43, 0.75], [0, 3, 0.7], [90, 4, 0.6]],
  };

  function create(env, o = {}) {
    const W = o.width || 960, H = o.height || 540, S = env.width / W;
    const INK = o.ink || '#1f1a16', PAPER = o.paper || '#f2e8d2';
    const mk = (w, h) => env.makeCanvas(Math.max(1, Math.round(w * S)), Math.max(1, Math.round(h * S)));
    const self = { W, H, S, INK, PAPER, Path2D: env.Path2D, boil: 0, still: false, hash, clamp, lerp, seg, smooth, TAU };

    // ---------- hatching tiles: seamless, a little uneven, three hand-drawn variants per tone ----------
    function hatchTile(tone, v) {
      const c = mk(TILE, TILE), g = c.getContext('2d');
      g.scale(S, S);
      g.strokeStyle = INK;
      g.lineCap = 'round';
      TONES[tone].forEach(([ang, d, w], li) => {
        const n = Math.round(TILE / d), seed = tone * 101 + li * 17 + v * 7;
        for (let k = -n; k < 2 * n; k++) {
          const kk = ((k % n) + n) % n, ph = hash(seed + kk * 3.1) * TAU, amp = 0.28 + 0.2 * hash(seed + kk * 5.7);
          g.lineWidth = w * (0.8 + 0.4 * hash(seed + kk * 9.9));
          // along the line, s runs over one tile period; pieces of 6 units can be skipped as small gaps
          const at = s => {
            const wob = amp * Math.sin(s / TILE * TAU * 2 + ph) + 0.18 * Math.sin(s / TILE * TAU * 5 + ph * 2);
            if (ang === 45) return [s + k * d + wob * 0.7, s - wob * 0.7];
            if (ang === 135) return [k * d - s + wob * 0.7, s + wob * 0.7];
            if (ang === 0) return [s, k * d + wob];
            return [k * d + wob, s];
          };
          // each line has its own gap phase, so gaps never line up into a lattice
          const off = Math.floor(hash(seed + kk * 2.3) * 6);
          for (let s0 = -TILE - off; s0 < 2 * TILE; s0 += 6) {
            const piece = ((Math.round((s0 + off) / 6) % 8) + 8) % 8;
            if (hash(seed + kk * 13.3 + piece * 1.7) < (tone < 3 ? 0.1 : tone < 5 ? 0.04 : 0.02)) continue;
            g.beginPath();
            for (let s = s0; s <= s0 + 6.01; s += 2) { const [x, y] = at(s); if (s === s0) g.moveTo(x, y); else g.lineTo(x, y); }
            g.stroke();
          }
        }
      });
      return c;
    }
    const tiles = {};
    for (let tone = 1; tone <= 6; tone++) tiles[tone] = [0, 1, 2].map(v => hatchTile(tone, v));
    // brick courses in running bond and big dressed stone blocks, as tile patterns
    function textureTile(kind) {
      const T = 48, c = mk(T, T), g = c.getContext('2d');
      g.scale(S, S);
      g.strokeStyle = INK;
      g.lineCap = 'round';
      const rows = kind === 'brick' ? 8 : 3, h = T / rows, bw = kind === 'brick' ? 16 : 24;
      for (let r = 0; r < rows; r++) {
        const y = r * h + h - 0.5;
        g.lineWidth = kind === 'brick' ? 0.5 : 0.6;
        g.beginPath();
        for (let x = 0; x < T; x += 3) { const skip = hash(r * 31 + x * 0.7) < 0.12; if (!skip) { g.moveTo(x, y + (hash(r + x) - 0.5) * 0.5); g.lineTo(x + 2.6, y + (hash(r * 2 + x) - 0.5) * 0.5); } }
        g.stroke();
        for (let x = (r % 2) * bw / 2; x < T; x += bw) { g.beginPath(); g.moveTo(x, y - h + 1); g.lineTo(x + (hash(r * 5 + x) - 0.5) * 0.4, y - 0.4); g.stroke(); }
      }
      return c;
    }
    const textures = { brick: textureTile('brick'), stone: textureTile('stone') };
    function texture(g, p, kind, k = 1) {
      const pat = g.createPattern(textures[kind], 'repeat');
      pat.setTransform({ a: 1 / (S * k), b: 0, c: 0, d: 1 / (S * k), e: 0, f: 0 });
      g.fillStyle = pat;
      g.fill(p);
    }
    const patterns = new Map();
    function pattern(g, tone, k) {
      // backgrounds hold still; characters and effects boil through three hand-drawn variants
      const v = self.still ? 0 : self.boil % 3, key = tone * 10 + v;
      let p = patterns.get(key);
      if (!p) { p = g.createPattern(tiles[tone][v], 'repeat'); patterns.set(key, p); }
      p.setTransform({ a: 1 / (S * k), b: 0, c: 0, d: 1 / (S * k), e: 0, f: 0 });
      return p;
    }

    // ---------- shapes: smooth curves through points, jittered per boil ----------
    // pts [[x, y], ...]; jitter in units; closed shapes get a Catmull-Rom curve all the way round
    function path(pts, o = {}) {
      const p = new env.Path2D(), n = pts.length, j = o.jitter ?? 0.5, sd = (o.seed || 0) * 13.7 + (self.still ? 0 : self.boil * 91.3);
      const P = pts.map((q, i) => [q[0] + (hash(sd + i * 7.1) - 0.5) * j, q[1] + (hash(sd + i * 3.3 + 1) - 0.5) * j]);
      if (o.sharp || n < 3) {
        p.moveTo(P[0][0], P[0][1]);
        for (let i = 1; i < n; i++) p.lineTo(P[i][0], P[i][1]);
        if (o.closed) p.closePath();
        return p;
      }
      const get = i => (o.closed ? P[((i % n) + n) % n] : P[clamp(i, 0, n - 1)]);
      p.moveTo(P[0][0], P[0][1]);
      for (let i = 0; i < (o.closed ? n : n - 1); i++) {
        const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
        p.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
      }
      if (o.closed) p.closePath();
      return p;
    }
    // fill a shape with paper (so it hides what is behind) and then its tone; k is the drawing's scale,
    // so hatching keeps the same density on screen however big the shape is drawn
    function fill(g, p, tone, k = 1, paper = true) {
      if (paper) { g.fillStyle = PAPER; g.fill(p); }
      if (tone >= 7) { g.fillStyle = INK; g.fill(p); }
      else if (tone > 0) { g.fillStyle = pattern(g, tone, k); g.fill(p); }
    }
    function stroke(g, p, w = 1.2, color = INK) {
      g.strokeStyle = color;
      g.lineWidth = w;
      g.lineJoin = 'round';
      g.lineCap = 'round';
      g.stroke(p);
    }
    // a closed shape, filled and outlined in one go
    function shape(g, pts, tone, o = {}) {
      const p = path(pts, { closed: true, ...o });
      fill(g, p, tone, o.k || 1, o.paper ?? true);
      if (o.line !== 0) stroke(g, p, o.line || 1.2);
      return p;
    }
    function box(g, x, y, w, h, tone, o = {}) { return shape(g, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], tone, { sharp: true, jitter: 0.6, ...o }); }
    function line(g, pts, w = 1, o = {}) { stroke(g, path(pts, o), w, o.color || INK); }
    function circle(x, y, r, n = 14, wob = 0) {
      const pts = [];
      for (let i = 0; i < n; i++) { const a = i / n * TAU, rr = r * (1 + wob * (hash(x * 3 + y * 7 + i) - 0.5)); pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]); }
      return pts;
    }
    function rectPts(x, y, w, h) { return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]; }
    // dots of ink, as a pen would stipple
    function stipple(g, pts, r = 0.55) {
      g.fillStyle = INK;
      g.beginPath();
      for (const [x, y] of pts) { g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); }
      g.fill();
    }
    // many short strokes in one path: [[x0, y0, x1, y1], ...]
    function strokes(g, list, w = 0.8, color = INK) {
      g.strokeStyle = color;
      g.lineWidth = w;
      g.lineCap = 'round';
      g.beginPath();
      for (const s of list) { g.moveTo(s[0], s[1]); for (let i = 2; i < s.length; i += 2) g.lineTo(s[i], s[i + 1]); }
      g.stroke();
    }
    // light as bare paper: a ragged white disc with short rays of ink at its edge
    function light(g, x, y, r, rays = 16, o = {}) {
      const p = path(circle(x, y, r, 18, 0.18), { closed: true, jitter: 1, seed: x + y });
      g.fillStyle = PAPER;
      g.fill(p);
      const list = [];
      for (let i = 0; i < rays; i++) {
        const a = i / rays * TAU + hash(i + x) * 0.2, r0 = r * (0.95 + 0.1 * hash(i * 3 + y)), r1 = r0 + (o.len || r * 0.35) * (0.6 + 0.8 * hash(i * 7 + x + self.boil));
        list.push([x + Math.cos(a) * r0, y + Math.sin(a) * r0, x + Math.cos(a) * r1, y + Math.sin(a) * r1]);
      }
      strokes(g, list, o.w || 0.7);
    }
    // an offscreen drawing in logical units, drawn back at full resolution with sprite()
    function layer(w, h, draw) {
      const c = mk(w, h), g = c.getContext('2d');
      g.scale(S, S);
      draw(g);
      return { canvas: c, w, h };
    }
    function sprite(g, L, x, y, w = L.w, h = L.h) { g.drawImage(L.canvas, x, y, w, h); }
    function text(g, s, x, y, size, o = {}) {
      g.font = `${o.italic ? 'italic ' : ''}${o.weight || ''} ${size}px ${o.family || 'Baskerville, "Baskerville Old Face", Georgia, "Times New Roman", serif'}`;
      g.textAlign = o.align || 'left';
      g.textBaseline = o.baseline || 'alphabetic';
      g.fillStyle = o.color || INK;
      g.fillText(s, x, y);
    }

    // ---------- paper grain, multiplied over the finished frame ----------
    const grain = (function () {
      const c = env.makeCanvas(Math.round(W * S), Math.round(H * S)), g = c.getContext('2d'), w = c.width, h = c.height;
      const img = g.createImageData(w, h), d = img.data;
      let s = 7;
      const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, dx = x / w - 0.5, dy = y / h - 0.5, vig = Math.max(0, Math.hypot(dx * 1.1, dy) - 0.35) * 70;
        const v = 255 - rnd() * 14 - vig - (rnd() < 0.004 ? 30 : 0);
        d[i] = v; d[i + 1] = v - 2; d[i + 2] = v - 6; d[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      // a few paper fibres
      g.strokeStyle = 'rgba(150, 130, 100, 0.12)';
      g.lineWidth = S * 0.6;
      for (let i = 0; i < 260; i++) {
        const x = rnd() * w, y = rnd() * h, a = rnd() * TAU, l = (6 + rnd() * 18) * S;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.5) * l * 0.5, y + Math.sin(a + 0.5) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      }
      return c;
    })();
    function finish(g) {
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'multiply';
      g.drawImage(grain, 0, 0);
      g.restore();
    }
    function begin(g) {
      g.setTransform(S, 0, 0, S, 0, 0);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      g.fillStyle = PAPER;
      g.fillRect(0, 0, W, H);
    }

    return Object.assign(self, { mk, pattern, texture, path, fill, stroke, shape, box, line, circle, rectPts, stipple, strokes, light, layer, sprite, text, begin, finish });
  }
  return { create, hash, TONES };
});
