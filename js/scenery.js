// Scenery: procedural backdrops built on PixelKit. Static strips (clouds, ridges, skylines, dunes) are
// made once from a seed and scrolled with blitWrap for parallax; stars, blinking lights, fire and the retro
// sun are drawn live each frame. All colours are packed PixelKit colours.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./pixelkit.js'));
  else root.Scenery = factory(root.PixelKit);
})(typeof self !== 'undefined' ? self : this, function (PK) {
  'use strict';
  const { layer, put, rect, poly, disc, bayer, hash, hash2, vnoise, vnoise2, rng, lerp, clamp, fract } = PK;

  // ---------- stars ----------
  // keep(x, y) can reject spots, e.g. where the sky is already bright
  function stars(w, maxY, count, seed = 1, keep = () => true) {
    const R = rng(seed), out = [];
    for (let i = 0; i < count * 3 && out.length < count; i++) {
      const x = Math.floor(R() * w), y = Math.floor(R() * maxY);
      if (keep(x, y)) out.push([x, y, R()]);
    }
    return out;
  }
  // cols: [dim, mid, bright]; each star re-rolls its brightness `rate` times a second
  function drawStars(L, list, t, cols, rate = 4) {
    const k = Math.floor(t * rate);
    for (const [x, y, p] of list) {
      const v = hash(p * 100 + k);
      if (v < 0.15) continue;
      put(L, x, y, v > 0.85 ? cols[2] : v > 0.5 ? cols[1] : cols[0]);
    }
  }

  // ---------- streak clouds ----------
  // A wrapping strip of long flat clouds, lit from below. bands: [{ until, body, lit, soft, top }] picks
  // colours by height, so clouds near the horizon can glow while high ones stay dark.
  function clouds(width, height, opts) {
    const R = rng(opts.seed || 3), count = opts.count || 10, bands = opts.bands;
    const L = layer(width, height), inside = new Uint8Array(width * height), blobs = [];
    for (let s = 0; s < count; s++) {
      const cx = R() * width, cy = 8 + R() * (height - 16), len = 80 + R() * 200, th = 3 + R() * 4;
      const n = 4 + Math.floor(len / 45);
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n;
        blobs.push({ x: cx - len / 2 + len * u + (R() - 0.5) * 18, y: cy + (R() - 0.5) * th * 0.7,
          rx: len / n * (0.8 + 0.7 * R()), ry: th * (0.45 + 0.75 * Math.sin(Math.PI * u)) });
      }
    }
    for (const b of blobs) for (let y = Math.floor(b.y - b.ry); y <= Math.ceil(b.y + b.ry); y++) {
      if (y < 0 || y >= height) continue;
      const dy = (y + 0.5 - b.y) / b.ry;
      if (Math.abs(dy) > 1) continue;
      const hw = b.rx * Math.sqrt(1 - dy * dy);
      for (let x = Math.ceil(b.x - hw); x <= Math.floor(b.x + hw); x++) inside[y * width + ((x % width) + width) % width] = 1;
    }
    const at = (x, y) => y >= 0 && y < height && inside[y * width + ((x % width) + width) % width];
    for (let y = 0; y < height; y++) {
      const band = bands.find(b => y < b.until) || bands[bands.length - 1];
      for (let x = 0; x < width; x++) {
        if (!at(x, y)) continue;
        let c = band.body;
        if (!at(x, y + 1)) c = band.lit;
        else if (!at(x, y + 2)) c = bayer(x, y) > 0.35 ? band.soft : band.body;
        else if (!at(x, y - 1)) c = band.top;
        L.d[y * width + x] = c;
      }
    }
    return L;
  }

  // ---------- ridges and mesas ----------
  // opts: base (y of the lowest skyline), amp, scale (px per noise step), humps [[cx, halfWidth, height]],
  // mesas [[x0, x1, topY]], body, rim, strata (colour or null), haze (colour), hazeFrom (y)
  function ridge(width, h, opts) {
    const L = layer(width, h), seed = opts.seed || 5;
    const bump = (x, c, w) => (Math.abs(x - c) >= w ? 0 : Math.pow(Math.cos((x - c) / w * Math.PI / 2), 1.3));
    for (let x = 0; x < width; x++) {
      let top = opts.base - opts.amp * vnoise(x / (opts.scale || 45) + seed) - opts.amp * 0.4 * vnoise(x / 11 + seed * 3);
      for (const [c, w, hh] of opts.humps || []) top = Math.min(top, opts.base - hh * bump(x, c, w));
      for (const [a, b, t] of opts.mesas || []) top = Math.min(top, t + Math.max(0, a - x, x - b) * 1.7 + (hash(x * 0.7 + a) > 0.8 ? 1 : 0));
      const ty = Math.floor(top);
      for (let y = Math.max(0, ty); y < h; y++) {
        const d = y - ty;
        let c = opts.body;
        if (d === 0 && opts.rim) c = opts.rim;
        else if (opts.strata && (y + Math.floor(4 * vnoise(x / 26))) % 8 === 0 && bayer(x, y) > 0.4) c = opts.strata;
        if (d > 0 && opts.haze && (y - opts.hazeFrom) / 16 > bayer(x, y)) c = opts.haze;
        L.d[y * width + x] = c;
      }
    }
    return L;
  }

  // ---------- city skyline ----------
  // Returns { layer, lights } where lights are antenna tips for drawBlinkers.
  // opts: base, from, to (x range), minH, maxH, body, edge, rim, windows (colours), windowRate, neon, seed.
  // For nearer, larger towers: minW and maxW (10 and 26), grid (px between windows, 3), pane (a window's size
  // in px, 1) and dark (a colour for the windows that are not lit).
  function skyline(width, h, opts) {
    const R = rng(opts.seed || 7), L = layer(width, h), lights = [];
    const minW = opts.minW ?? 10, maxW = opts.maxW ?? 26, grid = opts.grid ?? 3, pane = opts.pane ?? 1;
    let x = opts.from ?? 0;
    const to = opts.to ?? width;
    while (x < to) {
      const w = minW + Math.floor(R() * (maxW - minW)), height = opts.minH + R() * (opts.maxH - opts.minH);
      const top = Math.floor(opts.base - height), style = Math.floor(R() * 4);
      rect(L, x, top, w, h - top, opts.body);
      let roof = top;
      if (style === 1) { rect(L, x + 2, top - 8, w - 4, 8, opts.body); roof = top - 8; }
      if (style === 2) { poly(L, [[x, top], [x + w, top], [x + w / 2, top - w * 1.1]], opts.body); roof = top - w * 1.1; }
      if (style === 3) { disc(L, x + w / 2, top, w / 2, opts.body); roof = top - w / 2; }
      if (opts.rim) for (let xx = x; xx < x + w; xx++) put(L, xx, top, opts.rim);
      if (opts.edge) for (let y = top; y < opts.base; y++) put(L, x, y, opts.edge);
      if (R() < 0.6) {
        const ax = Math.floor(x + w / 2), ah = 4 + Math.floor(R() * 8);
        for (let y = 1; y <= ah; y++) put(L, ax, roof - y, opts.edge || opts.body);
        lights.push([ax, Math.floor(roof - ah - 1), R()]);
      }
      if (opts.windows) for (let y = top + 4; y < opts.base - 2; y += grid) for (let xx = x + 2; xx < x + w - pane; xx += grid) {
        const on = hash2(xx * 1.3, y * 0.7) < (opts.windowRate ?? 0.26), c = on ? opts.windows[Math.floor(hash2(y, xx) * opts.windows.length)] : opts.dark;
        if (c) { if (pane > 1) rect(L, xx, y, pane, pane, c); else put(L, xx, y, c); }
      }
      if (opts.neon && R() < 0.22) rect(L, x - 1, Math.floor(top + 6 + R() * (opts.base - top - 16)), w + 2, 1, opts.neon);
      x += w + 2 + Math.floor(R() * 7);
    }
    return { layer: L, lights };
  }
  // blink the antenna lights of a skyline strip scrolled by ox (and wrapping every wrapW px)
  function drawBlinkers(L, lights, ox, wrapW, t, on, glow, rate = 2) {
    const k = Math.floor(t * rate);
    for (const [x, y, p] of lights) {
      if (hash(p * 50 + k) < 0.45) continue;
      const sx = ((x - ox) % wrapW + wrapW) % wrapW;
      if (sx < L.w) { put(L, sx, y, on); if (glow) put(L, sx, y - 1, glow); }
    }
  }

  // ---------- ruins ----------
  // ruin(layer, { seed, bites, width: [min, max], depth: [min, max], rim }) breaks the top of a strip's
  // silhouette, a skyline's or a ridge's: each bite takes a slope off the top, stepped as floors give way and
  // ragged along its edge, and the strip still wraps. rim is a colour for the new top edge.
  function ruin(L, opts = {}) {
    const R = rng(opts.seed || 11), n = opts.bites || 6, wd = opts.width || [8, 28], dp = opts.depth || [6, 30];
    const top = x => { for (let y = 0; y < L.h; y++) if (L.d[y * L.w + x]) return y; return L.h; };
    for (let k = 0; k < n; k++) {
      const cx = Math.floor(R() * L.w), bw = wd[0] + R() * (wd[1] - wd[0]), bd = dp[0] + R() * (dp[1] - dp[0]), lean = R() < 0.5, s = R() * 100;
      for (let i = Math.floor(-bw / 2); i <= bw / 2; i++) {
        const x = ((cx + i) % L.w + L.w) % L.w, u = i / bw + 0.5;
        const cut = Math.round(bd * (lean ? u : 1 - u) * (0.6 + 0.4 * vnoise(i / 3 + s)) / 3) * 3 + Math.floor(hash(i + s) * 2);
        const ty = top(x);
        for (let y = ty; y < Math.min(L.h, ty + cut); y++) L.d[y * L.w + x] = 0;
        if (opts.rim && cut > 0 && ty + cut < L.h) L.d[(ty + cut) * L.w + x] = opts.rim;
      }
    }
    return L;
  }

  // ---------- fire ----------
  // flame(layer, x, y, w, h, t, cols, seed) draws a fire live: x is its middle and y its foot, and cols run from
  // its cool edge to its hot heart. Tongues of noise climb it, so it never repeats, and it leans as it flickers.
  function flame(L, x, y, w, h, t, cols, seed = 1) {
    const n = cols.length, x0 = Math.round(x - w / 2), y1 = Math.round(y);
    for (let j = 0; j < h; j++) {
      const v = j / h, yy = y1 - 1 - j;
      if (yy < 0 || yy >= L.h) continue;
      const lean = (vnoise(t * 2.3 + seed * 7.1 + v * 1.5) - 0.5) * w * 0.7 * v;
      for (let i = 0; i < w; i++) {
        const xx = x0 + i;
        if (xx < 0 || xx >= L.w) continue;
        const u = (i + 0.5 - lean) / w * 2 - 1;
        const nz = vnoise2(i * 0.42 + seed * 13.7, j * 0.3 - t * 6.5 + seed * 3.1);
        const heat = (1 - u * u) * (1.25 - v) - nz * (0.3 + 1.1 * v);
        if (heat <= 0.08) continue;
        L.d[yy * L.w + xx] = cols[Math.min(n - 1, Math.floor(heat * n * 1.15))];
      }
    }
  }

  // ---------- dunes ----------
  // colors: { crest, lit, body, shade, deep }; slopes facing right catch the light
  function dunes(width, h, opts) {
    const L = layer(width, h), top = new Float32Array(width + 1), c = opts.colors, seed = opts.seed || 9;
    for (let x = 0; x <= width; x++) top[x] = opts.top + opts.amp * 0.8 * Math.sin(x / 41 + seed) + opts.amp * vnoise(x / 27 + seed) - opts.amp * 0.4 * vnoise(x / 9 + seed * 2);
    for (let x = 0; x < width; x++) {
      const lit = top[(x + 1) % width] - top[x] > 0, ty = Math.floor(top[x]);
      for (let y = Math.max(0, ty); y < h; y++) {
        const d = y - ty;
        let col;
        if (d === 0) col = lit ? c.crest : c.lit;
        else if (d < 3) col = lit ? c.lit : c.body;
        else col = (y - (opts.deepFrom ?? opts.top + 10)) / 10 > bayer(x, y) ? c.deep : c.body;
        L.d[y * width + x] = col;
      }
    }
    return { layer: L, top };
  }

  // ---------- retro sun ----------
  // cols: colours from the top of the disc to the bottom. Gaps scroll down through the lower half.
  function retroSun(L, x, y, r, t, cols, opts = {}) {
    const period = opts.period || 5, speed = opts.speed ?? 1, phase = fract(t * speed / period) * period;
    disc(L, x, y, r, (px, py) => {
      if (py > y + 1) {
        const th = 1 + (py - y) / (r / 3);
        if ((((py - y - phase) % period) + period) % period < th) return 0;
      }
      const v = (py + 0.5 - (y - r)) / (2 * r);
      return cols[Math.min(cols.length - 1, Math.floor(v * (cols.length - 1) + bayer(px, py) * 0.9))];
    });
  }

  // ---------- tiles ----------
  // a brick or ground tile: cols { top, face, mortar, light }
  function brickTile(size, cols) {
    return PK.tile(size, size, (x, y) => {
      if (y === 0) return cols.top;
      const row = Math.floor(y / (size / 4)), off = row % 2 ? size / 2 : 0;
      if (y % (size / 4) === size / 4 - 1) return cols.mortar;
      if ((x + off) % size === size - 1) return cols.mortar;
      if (y % (size / 4) === 0) return cols.light;
      return cols.face;
    });
  }

  return { stars, drawStars, clouds, ridge, skyline, drawBlinkers, ruin, flame, dunes, retroSun, brickTile };
});
