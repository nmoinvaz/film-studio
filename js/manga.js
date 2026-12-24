// Manga: a page of comic panels that moves. Draw the page on a 2D canvas in a simple code, then print it: black is ink,
// code(0.3) comes out as screentone dots covering three tenths of the paper, and any real colour passes straight through,
// so black-and-white panels and a figure in colour can sit on one page. The dots belong to the page and stay put as the
// drawing under them moves, as they do when a real page is animated. js/animefx.js draws bursts and lettering that give off
// light, for a film with a camera stage. These are flat, for print.
//
//   const M = Manga.create(env, { width: 1920, height: 1080 });
//   M.panel(g, [[26, 26], [900, 26], [840, 500], [26, 500]], () => g.drawImage(picture, 0, 0));
//   M.focus(g, 480, 260, 300); M.sfx(g, 'ドン', 200, 140, 120, { u: beat });
//   ctx.drawImage(M.print(page), 0, 0);
//
//   code(t)               the paint for a tone of t, 0 white paper to 1 solid black. Gradients between codes work, and so do
//                         three.js palettes, as the paint's shade in the shadows. Keep real colours clear of it: red and
//                         green apart by 0.06 or more, so a yellow leans to orange
//   print(page, o)        the page as ink, dots and colour. o.dot is the dots' spacing in px (6.4), o.angle theirs (45)
//   panel(g, pts, draw, o)  a ruled frame with draw() clipped inside it. o.line is the border (7), o.draw 0 to 1 rules it
//                         on, o.wobble shakes the corners by px, and o.fill is what lies under the drawing (paper)
//   move(pts, o)          a panel shifted by dx, dy, turned by rot and scaled by size about its middle, or o.about
//   middle(pts)           a panel's middle
//   focus(g, x, y, r, o)  lines racing in from the edges, stopping r from the middle
//   rush(g, box, o)       straight speed lines across a box, along o.angle, moving by o.at
//   burst(g, x, y, r, o)  a spiked explosion in rings of colour (o.cols, the outermost first)
//   drops(g, x, y, r, o)  blobs of ink or paint thrown out from a point, o.u seconds ago
//   sfx(g, text, x, y, size, o)  sound lettering cut by hand. o.u is how long it has been up, in drawings, for its pop
//   crack(x, y, o)        a page's broken pieces round a point; shatter() throws them and cracks() draws where they'll part,
//                         with o.under the colour that shows through beside the ink
//   tones(picture, m, n)  the picture's colours averaged over a grid m wide and n high, row by row, for a picture made of
//                         panels. Reads the canvas back, so keep what it returns
//   curl(o)               a street o.long px from end to end that rolls up into a little planet as o.k goes 0 to 1. Its middle
//                         is at o.x, o.y, o.zoom shrinks it and o.turn spins it. at(s, up) gives [x, y, angle, scale] for a
//                         place s along it and up above it, stand(g, s, up) moves the pen there so whatever is drawn at 0, 0
//                         stands straight up from the ground, and band(g, a, b, top, bottom) traces the ground itself
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Manga = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, k) => a + (b - a) * k;
  const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const wave = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hash(i), hash(i + 1), u) * 2 - 1; };
  const code = t => `#ffff${Math.round((1 - clamp(t)) * 255).toString(16).padStart(2, '0')}`;
  const PRINT = `
uniform sampler2D page; uniform float dot0, turn; uniform vec3 paper, ink;
void main() {
  vec4 c = texture(page, gl_FragCoord.xy / res);
  float hi = max(c.r, c.g), mono = 1. - smoothstep(.03, .055, abs(c.r - c.g)), line = smoothstep(.22, .78, 1. - hi), tone = clamp(1. - c.b / max(hi, .02), 0., 1.) * step(.05, hi);
  vec2 q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * gl_FragCoord.xy / dot0;
  float dark = tone > .5 ? 1. : 0., cover = dark > .5 ? 1. - tone : tone, r = sqrt(cover / 3.14159265);
  vec2 cell = fract(q + dark * .5) - .5; float d = clamp((r - length(cell)) * dot0 + .5, 0., 1.) * step(.012, cover); d = dark > .5 ? 1. - d : d; if (tone > .96) d = 1.;
  vec3 bw = mix(paper, ink, max(line, d)); o = vec4(mix(c.rgb, bw, mono) * c.a, c.a);
}`;
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

  function create(env, { width: W = 1920, height: H = 1080, paper = '#fbfaf6', ink = '#0a0a0c' } = {}) {
    let GL = null, prog = null;
    function print(page, { dot = 6.4, angle = 45 } = {}) {
      if (!GL) { GL = Gl.create(env, W, H); prog = GL.program(Gl.LIB + PRINT); }
      return GL.draw(prog, { page, dot0: dot, turn: angle * Math.PI / 180, paper: rgb(paper), ink: rgb(ink) });
    }
    const trace = (g, pts) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); };
    const middle = pts => [0, 1].map(k => pts.reduce((a, p) => a + p[k], 0) / pts.length);
    function move(pts, { dx = 0, dy = 0, rot = 0, size = 1, about = null } = {}) { const [cx, cy] = about || middle(pts), c = Math.cos(rot) * size, s = Math.sin(rot) * size; return pts.map(([x, y]) => [cx + dx + (x - cx) * c - (y - cy) * s, cy + dy + (x - cx) * s + (y - cy) * c]); }

    function panel(g, pts, draw, { line = 7, draw: k = 1, wobble = 0, seed = 1, fill = '#ffffff', color = ink } = {}) {
      const p = wobble ? pts.map(([x, y], i) => [x + wobble * (hash(i * 3 + seed) * 2 - 1), y + wobble * (hash(i * 5 + seed + 9) * 2 - 1)]) : pts;
      if (draw) { g.save(); trace(g, p); g.clip(); if (fill) { g.fillStyle = fill; g.fill(); } draw(p); g.restore(); }
      if (k <= 0 || !line) return p;
      g.strokeStyle = color; g.lineWidth = line; g.lineJoin = 'miter'; g.lineCap = 'butt';
      if (k >= 1) { trace(g, p); g.stroke(); return p; }
      // each side is ruled in its turn, two at a time
      const n = p.length; for (let i = 0; i < n; i++) { const u = clamp(k * n * 0.6 - i * 0.5); if (u <= 0) continue; const a = p[i], b = p[(i + 1) % n]; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(lerp(a[0], b[0], u), lerp(a[1], b[1], u)); g.stroke(); }
      return p;
    }

    function focus(g, x, y, r, { n = 130, seed = 1, color = ink, squash = 0.8, heavy = 1, far = 2600 } = {}) {
      g.fillStyle = color; g.beginPath();
      for (let i = 0; i < n; i++) { const a = (i + hash(i + seed) * 0.9) / n * TAU, w = (0.002 + 0.011 * hash(i * 3 + seed) ** 2) * heavy, R = r * (0.86 + 0.5 * hash(i * 7 + seed)); g.moveTo(x + Math.cos(a) * R, y + Math.sin(a) * R * squash); g.lineTo(x + Math.cos(a - w) * far, y + Math.sin(a - w) * far); g.lineTo(x + Math.cos(a + w) * far, y + Math.sin(a + w) * far); g.closePath(); }
      g.fill();
    }
    function rush(g, [x, y, w, h], { n = 40, seed = 1, at = 0, angle = 0, color = ink, heavy = 1, long = 0.6 } = {}) {
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x + w / 2, y + h / 2); g.rotate(angle); const L = Math.hypot(w, h); g.fillStyle = color;
      for (let i = 0; i < n; i++) { const len = L * long * (0.4 + hash(i + seed)), s = (0.6 + 0.8 * hash(i * 3 + seed)), px = (((hash(i * 7 + seed) + at * s) % 1) + 1) % 1 * (L + len) - L / 2 - len, py = (hash(i * 11 + seed) - 0.5) * L, t = (0.6 + 3.4 * hash(i * 13 + seed) ** 3) * heavy; g.beginPath(); g.moveTo(px, py); g.lineTo(px + len * 0.7, py - t); g.lineTo(px + len, py); g.lineTo(px + len * 0.7, py + t); g.closePath(); g.fill(); }
      g.restore();
    }

    function burst(g, x, y, r, { cols = ['#0a0a0c', '#ff2f6a', '#ffb52e', '#ffffff'], seed = 1, squash = 0.76, spikes = 0.62, sizes = null, points = 150 } = {}) {
      cols.forEach((col, c) => {
        const k = sizes ? sizes[c] : [1.035, 1, 0.84, 0.64, 0.44, 0.3][c] ?? 0.2, s = seed + (c < 2 ? 0 : c * 5.3); g.beginPath();
        for (let i = 0; i <= points; i++) { const a = i / points * TAU, up = Math.pow(Math.max(0, wave(i * spikes + s)), 1.6), R = r * k * (0.62 + 0.62 * up + 0.07 * wave(i * 0.23 + s * 3)); const px = x + Math.cos(a) * R, py = y + Math.sin(a) * R * squash; i ? g.lineTo(px, py) : g.moveTo(px, py); }
        g.closePath(); g.fillStyle = col; g.fill();
      });
    }
    function drops(g, x, y, r, { n = 40, seed = 1, u = 1, cols = ['#ff2f6a', '#ffb52e', '#28c8e8'], squash = 0.8, size = 1, fall = 0, line = 4 } = {}) {
      for (let i = 0; i < n; i++) { const a = hash(i + seed) * TAU, far = r * (0.55 + 0.75 * hash(i + 30 + seed)) * (1 - Math.exp(-3 * u)), q = (4 + 20 * hash(i + 60 + seed) ** 2) * size * clamp(u * 6); if (q < 1) continue; const px = x + Math.cos(a) * far, py = y + Math.sin(a) * far * squash + fall * u * u * (0.6 + 0.8 * hash(i + 90)); if (py > H + 60) continue; g.beginPath(); g.ellipse(px, py, q * 1.35 + line, q + line, a, 0, TAU); g.fillStyle = ink; g.fill(); g.beginPath(); g.ellipse(px, py, q * 1.35, q, a, 0, TAU); g.fillStyle = cols[i % cols.length]; g.fill(); }
    }

    // each letter a little off its line, white round black, landing big and settling
    function sfx(g, text, x, y, size, { rot = 0, color = ink, edge = '#ffffff', gap = 0.86, down = false, lean = -0.18, u = 99, stagger = 0, shake = 0, seed = 1, font = '900 PXpx "Hiragino Sans", "Hiragino Kaku Gothic StdN", sans-serif', fat = 0.055, halo = 0.2, grow = 0 } = {}) {
      g.save(); g.translate(x, y); g.rotate(rot); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      const list = [...text]; for (const pass of [0, 1]) list.forEach((ch, i) => {
        const v = u - i * stagger; if (v < 0) return; const pop = v < 1 ? 1.55 : v < 2 ? 0.92 : v < 3 ? 1.05 : 1, s = size * (1 + grow * i), step = size * gap * (i + grow * i * (i - 1) / 2);
        g.save(); g.translate((down ? wave(i * 3 + seed) * s * 0.08 : step) + shake * (hash(i + seed * 7) - 0.5), (down ? step : wave(i * 3 + seed) * s * 0.1) + shake * (hash(i + seed * 13) - 0.5)); g.transform(1, 0, lean, 1, 0, 0); g.scale((1 + 0.12 * wave(i * 5 + seed)) * pop, (1.12 + 0.12 * wave(i * 7 + seed)) * pop); g.font = font.replace('PX', s.toFixed(1));
        if (!pass) { g.strokeStyle = edge; g.lineWidth = s * halo; g.strokeText(ch, 0, 0); } else { g.strokeStyle = color; g.lineWidth = s * fat; g.strokeText(ch, 0, 0); g.fillStyle = color; g.fillText(ch, 0, 0); }
        g.restore();
      });
      g.restore();
    }

    // the pieces a page breaks into round (x, y): rings of jagged tiles, finer near the middle
    function crack(x, y, { rings = 5, seed = 1, spokes = 9 } = {}) {
      const far = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)) * 1.02, at = (i, j) => { if (!i) return [x, y]; const n = spokes * (i > 1 ? 2 : 1), a = (((j % n) + n) % n + (i < rings ? 0.7 * (hash(j % n + i * 17 + seed) - 0.5) : 0)) / n * TAU, r = far * Math.pow(i / rings, 1.5) * (i < rings ? 1 + 0.3 * (hash((j % n) * 3 + i * 7 + seed) - 0.5) : 1.15); return [x + Math.cos(a) * r, y + Math.sin(a) * r]; }, list = [];
      for (let j = 0; j < spokes; j++) list.push([at(0, 0), at(1, j), at(1, j + 1)]);
      for (let i = 1; i < rings; i++) { const n = spokes * 2; for (let j = 0; j < n; j++) { if (i === 1) { if (j % 2 === 0) list.push([at(1, j / 2), at(2, j), at(2, j + 1)]); else list.push([at(1, (j - 1) / 2), at(2, j), at(2, j + 1), at(1, (j + 1) / 2)]); } else list.push([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]); } }
      return { x, y, far, list };
    }
    // the lines the page will part along, spread to a share u of its width
    function cracks(g, C, u, { line = 5, under = '#ffffff' } = {}) {
      const R = C.far * u; if (R <= 0) return; g.save(); g.lineJoin = 'bevel'; g.lineCap = 'round';
      for (const [w, c] of [[line * 2.6, under], [line, ink]]) { g.strokeStyle = c; for (const p of C.list) for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], da = Math.hypot(a[0] - C.x, a[1] - C.y), db = Math.hypot(b[0] - C.x, b[1] - C.y); if (Math.min(da, db) > R) continue; const k = Math.max(da, db) <= R ? 1 : (R - Math.min(da, db)) / Math.abs(db - da), [s, e] = da < db ? [a, b] : [b, a]; g.lineWidth = w * clamp(1.4 - Math.min(da, db) / C.far, 0.3, 1.2); g.beginPath(); g.moveTo(s[0], s[1]); g.lineTo(lerp(s[0], e[0], k), lerp(s[1], e[1], k)); g.stroke(); } }
      g.restore();
    }
    // the pieces u seconds after it broke, each carrying its part of the picture out, over and down
    function shatter(g, picture, C, u, { speed = 1500, fall = 2600, spin = 5 } = {}) {
      C.list.forEach((p, i) => {
        const [mx, my] = middle(p), dx = mx - C.x, dy = my - C.y, d = Math.hypot(dx, dy) || 1, near = 1 - Math.min(1, d / C.far), v = speed * (0.5 + near + 0.5 * hash(i)), late = 0.1 * d / C.far, w = Math.max(0, u - late), px = mx + dx / d * v * w, py = my + dy / d * v * w * 0.8 + fall * w * w * 0.5, s = 1 + (0.6 + hash(i + 3)) * w * 1.2, flip = Math.cos(w * spin * (0.6 + hash(i + 5))), turn = (hash(i + 8) - 0.5) * spin * w;
        if (py - 700 * s > H || px < -900 || px > W + 900) return;
        // a piece that goes out over the top is gone, and doesn't fall back across the page
        const rise = -dy / d * v * 0.8, peak = rise / fall; if (rise > 0 && w > peak && my - rise * peak * 0.5 < 0) return;
        g.save(); g.translate(px, py); g.rotate(turn); g.scale(s, s * (Math.abs(flip) < 0.06 ? 0.06 : flip)); g.translate(-mx, -my); trace(g, p); g.save(); g.clip(); if (flip > 0) g.drawImage(picture, 0, 0); else { g.fillStyle = '#ffffff'; g.fill(); } g.restore(); if (w > 0) { g.strokeStyle = '#ffffff'; g.lineWidth = 9; g.stroke(); g.strokeStyle = ink; g.lineWidth = 3.5; g.stroke(); } g.restore();
      });
    }
    function tones(picture, m, n) {
      const sheet = (w, h, from) => { const c = env.makeCanvas(w, h), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, w, h); return c; };
      let by = 2 ** Math.max(0, Math.round(Math.log2(picture.height / n))), c = sheet(m * by, n * by, picture); while (by > 1) { by /= 2; c = sheet(m * by, n * by, c); }
      const d = c.getContext('2d').getImageData(0, 0, m, n).data; return Array.from({ length: m * n }, (_, i) => `rgb(${d[i * 4]},${d[i * 4 + 1]},${d[i * 4 + 2]})`);
    }
    function curl({ long = W * 2, k = 0, x = W / 2, y = H * 0.9, zoom = 1, turn = 0 } = {}) {
      const bend = Math.max(1e-4, k) * TAU / long, R = zoom / bend, cy = y + R;
      const at = (s, up = 0) => { const a = s * bend + turn, r = Math.max(0, R + up * zoom); return [x + r * Math.sin(a), cy - r * Math.cos(a), a, zoom]; };
      const stand = (g, s, up = 0) => { const [px, py, a, z] = at(s, up); g.translate(px, py); g.rotate(a); g.scale(z, z); };
      const band = (g, a, b, top, bottom, n = 96) => trace(g, [...Array.from({ length: n + 1 }, (_, i) => at(lerp(a, b, i / n), top)), ...Array.from({ length: n + 1 }, (_, i) => at(lerp(b, a, i / n), bottom))]);
      return { at, stand, band, radius: R, middle: [x, cy] };
    }
    return { print, code, panel, move, middle, trace, focus, rush, burst, drops, sfx, crack, cracks, shatter, tones, curl, paper, ink };
  }
  return { create, code };
});
