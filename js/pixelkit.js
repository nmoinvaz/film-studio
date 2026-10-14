// PixelKit: a small software rasteriser for pixel-art films. Everything draws into layers of packed
// RGBA pixels (Uint32Array, 0 = transparent), so a frame is exact, fast and identical in the browser
// and in Node. Works as a browser global (PixelKit) or a CommonJS module.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PixelKit = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------- maths ----------
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, u) => a + (b - a) * u;
  const fract = v => v - Math.floor(v);
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  const easeIn = u => { u = clamp(u, 0, 1); return u * u; };
  const easeOut = u => { u = clamp(u, 0, 1); return 1 - (1 - u) * (1 - u); };
  const easeInOut = u => { u = clamp(u, 0, 1); return u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u); };
  const easeOutBack = u => { u = clamp(u, 0, 1); const c = 1.7; return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2; };
  const hash = n => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453);
  const hash2 = (x, y) => hash(x * 12.9898 + y * 78.233);
  const vnoise = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hash(i), hash(i + 1), u); };
  // the same in two directions, for fire, smoke and stains
  const vnoise2 = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
    return lerp(lerp(hash2(i, j), hash2(i + 1, j), u), lerp(hash2(i, j + 1), hash2(i + 1, j + 1), u), v);
  };
  // mulberry32: a seeded random stream for building static layers
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let x = a;
      x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- colour ----------
  // '#rrggbb' -> packed little-endian ABGR, the layout an ImageData's Uint32 view expects
  function pack(hex) {
    const h = hex.replace('#', '');
    return (0xff000000 | (parseInt(h.slice(4, 6), 16) << 16) | (parseInt(h.slice(2, 4), 16) << 8) | parseInt(h.slice(0, 2), 16)) >>> 0;
  }
  const unpack = c => [c & 255, (c >>> 8) & 255, (c >>> 16) & 255];
  // { name: '#hex' } -> { name: packed }, keeping the hex map on .hex and the order on .names
  function palette(hexMap) {
    const out = {};
    for (const k in hexMap) out[k] = pack(hexMap[k]);
    Object.defineProperty(out, 'hex', { value: { ...hexMap } });
    Object.defineProperty(out, 'names', { value: Object.keys(hexMap) });
    return out;
  }

  // ---------- ordered dithering ----------
  const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
  const bayer = (x, y) => BAYER4[((y & 3) << 2) | (x & 3)];
  // Pick an index from a fractional position between palette steps. sharpen > 0 keeps solid bands with
  // a dithered seam between them; 0 dithers the whole way.
  function ditherIndex(f, x, y, n, sharpen = 0) {
    const i = Math.floor(f);
    let fr = f - i;
    if (sharpen) fr = clamp((fr - 0.5) * (1 + sharpen) + 0.5, 0, 1);
    return clamp(i + (fr > bayer(x, y) ? 1 : 0), 0, n - 1);
  }

  // ---------- layers ----------
  const layer = (w, h) => ({ w, h, d: new Uint32Array(w * h) });
  const colorAt = (c, x, y) => (typeof c === 'function' ? c(x, y) : c);
  function put(L, x, y, c) {
    x = Math.floor(x); y = Math.floor(y);
    if (x >= 0 && y >= 0 && x < L.w && y < L.h && c) L.d[y * L.w + x] = c;
  }
  const get = (L, x, y) => (x >= 0 && y >= 0 && x < L.w && y < L.h ? L.d[y * L.w + x] : 0);
  function fill(L, c) { L.d.fill(c); }
  function rect(L, x, y, w, h, c) {
    const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(L.w, Math.floor(x + w)), y1 = Math.min(L.h, Math.floor(y + h));
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
      const v = colorAt(c, xx, yy);
      if (v) L.d[yy * L.w + xx] = v;
    }
  }
  // even-odd scanline fill, sampling pixel centres, so shapes tile without gaps or overlaps
  function poly(L, pts, c) {
    let y0 = Infinity, y1 = -Infinity;
    for (const p of pts) { if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
    const ya = Math.max(0, Math.ceil(y0 - 0.5)), yb = Math.min(L.h - 1, Math.floor(y1 - 0.5));
    const xs = [];
    for (let y = ya; y <= yb; y++) {
      const sy = y + 0.5;
      xs.length = 0;
      for (let i = 0, n = pts.length; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % n];
        if ((a[1] <= sy && b[1] > sy) || (b[1] <= sy && a[1] > sy)) xs.push(a[0] + (sy - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const xa = Math.max(0, Math.ceil(xs[k] - 0.5)), xb = Math.min(L.w - 1, Math.floor(xs[k + 1] - 0.5));
        for (let x = xa; x <= xb; x++) { const v = colorAt(c, x, y); if (v) L.d[y * L.w + x] = v; }
      }
    }
  }
  function disc(L, cx, cy, r, c) {
    const ya = Math.max(0, Math.floor(cy - r)), yb = Math.min(L.h - 1, Math.ceil(cy + r));
    for (let y = ya; y <= yb; y++) {
      const dy = y + 0.5 - cy;
      if (Math.abs(dy) > r) continue;
      const hw = Math.sqrt(r * r - dy * dy);
      const xa = Math.max(0, Math.ceil(cx - hw - 0.5)), xb = Math.min(L.w - 1, Math.floor(cx + hw - 0.5));
      for (let x = xa; x <= xb; x++) { const v = colorAt(c, x, y); if (v) L.d[y * L.w + x] = v; }
    }
  }
  function line(L, x0, y0, x1, y1, c) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (let guard = 0; guard < 8192; guard++) {
      put(L, x0, y0, colorAt(c, x0, y0));
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  function ring(L, cx, cy, rx, ry, c, steps) {
    const n = steps || Math.max(12, Math.ceil((rx + ry) * 3));
    for (let i = 0; i < n; i++) { const a = i / n * TAU; put(L, cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, c); }
  }
  function blit(D, S, dx, dy) {
    dx = Math.round(dx); dy = Math.round(dy);
    const x0 = Math.max(0, dx), x1 = Math.min(D.w, dx + S.w), y0 = Math.max(0, dy), y1 = Math.min(D.h, dy + S.h);
    for (let y = y0; y < y1; y++) {
      let si = (y - dy) * S.w + (x0 - dx), di = y * D.w + x0;
      for (let x = x0; x < x1; x++, si++, di++) { const c = S.d[si]; if (c) D.d[di] = c; }
    }
  }
  // S repeats sideways: screen column x shows source column (x + ox) mod S.w. Use it for parallax strips.
  function blitWrap(D, S, ox, dy) {
    ox = Math.round(ox); dy = Math.round(dy);
    const y0 = Math.max(0, dy), y1 = Math.min(D.h, dy + S.h), start = ((ox % S.w) + S.w) % S.w;
    for (let y = y0; y < y1; y++) {
      const row = (y - dy) * S.w;
      let sx = start, di = y * D.w;
      for (let x = 0; x < D.w; x++, di++) {
        const c = S.d[row + sx];
        if (c) D.d[di] = c;
        if (++sx === S.w) sx = 0;
      }
    }
  }
  // nearest-neighbour scale, so a sprite blown up still reads as chunky pixels
  function blitScaled(D, S, left, top, s, flip) {
    const xa = Math.max(0, Math.floor(left)), xb = Math.min(D.w, Math.ceil(left + S.w * s));
    const ya = Math.max(0, Math.floor(top)), yb = Math.min(D.h, Math.ceil(top + S.h * s));
    for (let y = ya; y < yb; y++) {
      const sy = Math.floor((y + 0.5 - top) / s);
      if (sy < 0 || sy >= S.h) continue;
      for (let x = xa; x < xb; x++) {
        let sx = Math.floor((x + 0.5 - left) / s);
        if (sx < 0 || sx >= S.w) continue;
        if (flip) sx = S.w - 1 - sx;
        const c = S.d[sy * S.w + sx];
        if (c) D.d[y * D.w + x] = c;
      }
    }
  }
  // a layer's mirror image, for a sprite that faces the other way
  function flip(S) {
    const o = layer(S.w, S.h);
    for (let y = 0; y < S.h; y++) for (let x = 0; x < S.w; x++) o.d[y * S.w + x] = S.d[y * S.w + S.w - 1 - x];
    return o;
  }
  // A layer twice the size, by Scale2x (EPX): each pixel becomes four, and a corner takes its neighbours' colour where
  // two of them that meet there agree, so diagonals come out smooth rather than as stairs of doubled pixels.
  function scale2x(S) {
    const o = layer(S.w * 2, S.h * 2), at = (x, y) => (x >= 0 && y >= 0 && x < S.w && y < S.h ? S.d[y * S.w + x] : 0);
    for (let y = 0; y < S.h; y++) for (let x = 0; x < S.w; x++) {
      const P = at(x, y), A = at(x, y - 1), B = at(x + 1, y), C = at(x - 1, y), D = at(x, y + 1), i = 2 * y * o.w + 2 * x;
      o.d[i] = C === A && C !== D && A !== B ? A : P;
      o.d[i + 1] = A === B && A !== C && B !== D ? B : P;
      o.d[i + o.w] = D === C && D !== B && C !== A ? C : P;
      o.d[i + o.w + 1] = B === D && B !== A && D !== C ? D : P;
    }
    return o;
  }
  // a 1px outline around every opaque pixel (drawn only where the layer is empty)
  function outline(L, c, diagonal = false) {
    const out = layer(L.w + 2, L.h + 2);
    blit(out, L, 1, 1);
    const src = out.d.slice();
    const N = diagonal ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] : [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) {
      if (src[y * out.w + x]) continue;
      for (const [dx, dy] of N) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < out.w && yy < out.h && src[yy * out.w + xx]) { out.d[y * out.w + x] = c; break; }
      }
    }
    return out;
  }
  // 16x16 (or any size) tile from a function of (x, y) returning a packed colour or 0
  function tile(w, h, fn) {
    const L = layer(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y); if (c) L.d[y * w + x] = c; }
    return L;
  }

  // ---------- dithered vertical gradient, with an optional radial glow ----------
  // stops: [[y, packed], ...] from top to bottom. glow: { x, y, r, amount, xscale } pushes toward later stops.
  function gradient(w, h, stops, opts = {}) {
    const L = layer(w, h), cols = stops.map(s => s[1]), n = cols.length, g = opts.glow;
    for (let y = 0; y < h; y++) {
      let f = n - 1;
      for (let i = 0; i + 1 < n; i++) if (y < stops[i + 1][0]) { f = i + clamp((y - stops[i][0]) / (stops[i + 1][0] - stops[i][0]), 0, 1); break; }
      for (let x = 0; x < w; x++) {
        let fi = f;
        if (g) {
          const dx = (x - g.x) * (g.xscale || 1), dy = y - g.y, k = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / g.r);
          fi += k * k * g.amount;
        }
        L.d[y * w + x] = cols[ditherIndex(fi, x, y, n, opts.sharpen ?? 1.2)];
      }
    }
    return L;
  }

  // ---------- sprites from text ----------
  // Format (also read by py/spritekit.py):
  //   palette
  //     K #140d0b
  //     W #f8f7f6
  //   sprite idle
  //     ..KK..
  //     .KWWK.
  // '.' is always transparent. Blank lines and lines starting with # are ignored.
  function parseSprites(text) {
    const pal = {}, sprites = {};
    let mode = null, name = null;
    for (const raw of text.split('\n')) {
      const s = raw.trim();
      if (!s || s.startsWith('#')) continue;
      if (s === 'palette') { mode = 'palette'; continue; }
      const m = s.match(/^sprite\s+(\S+)$/);
      if (m) { mode = 'sprite'; name = m[1]; sprites[name] = []; continue; }
      if (mode === 'palette') { const [k, hex] = s.split(/\s+/); pal[k] = hex; }
      else if (mode === 'sprite') sprites[name].push(s);
    }
    return { palette: pal, sprites };
  }
  // rows of key characters -> a layer. keys maps a character to a packed colour.
  function fromRows(rows, keys) {
    const L = layer(Math.max(...rows.map(r => r.length)), rows.length);
    rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const ch = r[x]; if (ch !== '.' && keys[ch]) L.d[y * L.w + x] = keys[ch]; } });
    return L;
  }
  // the whole sprite file at once: { name: layer }
  function spriteSet(text) {
    const { palette: pal, sprites } = parseSprites(text), keys = {};
    for (const k in pal) keys[k] = pack(pal[k]);
    const out = {};
    for (const n in sprites) out[n] = fromRows(sprites[n], keys);
    return out;
  }

  // ---------- vector shapes to pixels ----------
  // Rasterise SVG path data (logos, wordmarks, icons) into a crisp layer. paths: [{ d, fill }] in SVG
  // units; opts: { scale, x0, y0, width, height, color (overrides every fill), threshold (0-255),
  // outline (packed colour) }. env needs makeCanvas and Path2D (browser, or @napi-rs/canvas in Node).
  function fromPaths(env, paths, opts = {}) {
    const s = opts.scale || 1, w = Math.ceil((opts.width || 100) * s), h = Math.ceil((opts.height || 100) * s);
    const c = env.makeCanvas(w, h), g = c.getContext('2d');
    g.setTransform(s, 0, 0, s, -(opts.x0 || 0) * s, -(opts.y0 || 0) * s);
    const fills = [];
    for (const p of paths) {
      const f = opts.color ? '#' + unpack(opts.color).map(v => v.toString(16).padStart(2, '0')).join('') : (p.fill || '#000000');
      g.fillStyle = f;
      g.fill(new env.Path2D(p.d));
      fills.push(pack(f.length === 4 ? '#' + [...f.slice(1)].map(ch => ch + ch).join('') : f));
    }
    const img = g.getImageData(0, 0, w, h).data, L = layer(w, h), th = opts.threshold ?? 110;
    for (let i = 0; i < w * h; i++) {
      if (img[i * 4 + 3] <= th) continue;
      // snap the antialiased colour back to the nearest fill, so edges stay one flat colour
      let best = fills[0], bd = Infinity;
      for (const f of fills) {
        const [r, gg, b] = unpack(f), d = (r - img[i * 4]) ** 2 + (gg - img[i * 4 + 1]) ** 2 + (b - img[i * 4 + 2]) ** 2;
        if (d < bd) { bd = d; best = f; }
      }
      L.d[i] = best;
    }
    return opts.outline ? outline(L, opts.outline) : L;
  }
  // [{ d, fill }] from SVG markup (path elements only; transforms are not applied)
  function svgPaths(markup) {
    const out = [];
    for (const m of markup.matchAll(/<path\b[^>]*>/g)) {
      const d = m[0].match(/\sd="([^"]+)"/), f = m[0].match(/\sfill="(#[0-9a-fA-F]{3,6})"/);
      if (d) out.push({ d: d[1], fill: f ? f[1] : null });
    }
    return out;
  }

  // ---------- pixel fonts ----------
  // 3x5 and 5x7 bitmaps, row-major, '1' = ink
  const FONT3 = {
    '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001111001111', '4': '101101111001001',
    '5': '111100111001111', '6': '111100111101111', '7': '111001001010010', '8': '111101111101111', '9': '111101111001111',
    A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
    F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
    K: '101101110101101', L: '100100100100111', M: '101111101101101', N: '110101101101101', O: '010101101101010',
    P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
    U: '101101101101111', V: '101101101101010', W: '101101101111101', X: '101101010101101', Y: '101101010010010',
    Z: '111001010100111', '.': '000000000000010', ',': '000000000010100', '!': '010010010000010', '?': '110001010000010',
    ':': '000010000010000', '-': '000000111000000', '%': '101001010100101', '/': '001001010100100', ' ': '000000000000000', "'": '010010100000000',
  };
  const FONT5 = {
    A: '01110100011000111111100011000110001', B: '11110100011000111110100011000111110', C: '01110100011000010000100001000101110',
    D: '11110100011000110001100011000111110', E: '11111100001000011110100001000011111', F: '11111100001000011110100001000010000',
    G: '01110100011000010111100011000101111', H: '10001100011000111111100011000110001', I: '01110001000010000100001000010001110',
    J: '00111000100001000010000101001001100', K: '10001100101010011000101001001010001', L: '10000100001000010000100001000011111',
    M: '10001110111010110101100011000110001', N: '10001100011100110101100111000110001', O: '01110100011000110001100011000101110',
    P: '11110100011000111110100001000010000', Q: '01110100011000110001101011001001101', R: '11110100011000111110101001001010001',
    S: '01111100001000001110000010000111110', T: '11111001000010000100001000010000100', U: '10001100011000110001100011000101110',
    V: '10001100011000110001100010101000100', W: '10001100011000110101101011010101010', X: '10001100010101000100010101000110001',
    Y: '10001100010101000100001000010000100', Z: '11111000010001000100010001000011111',
    '0': '01110100011001110101110011000101110', '1': '00100011000010000100001000010001110', '2': '01110100010000100010001000100011111',
    '3': '11111000100010000010000011000101110', '4': '00010001100101010010111110001000010', '5': '11111100001111000001000011000101110',
    '6': '00110010001000011110100011000101110', '7': '11111000010001000100010000100001000', '8': '01110100011000101110100011000101110',
    '9': '01110100011000101111000010001001100', '.': '00000000000000000000000000110001100', ',': '00000000000000000000011000010001000',
    '-': '00000000000000011111000000000000000', '*': '00000100010101000100010101000100000', '!': '00100001000010000100001000000000100',
    '?': '01110100010000100010001000000000100', ':': '00000011000110000000011000110000000', '/': '00001000010001000100010001000010000',
    ' ': '0'.repeat(35), "'": '00100001000100000000000000000000000',
  };
  const FONTS = { '3x5': { g: FONT3, w: 3, h: 5 }, '5x7': { g: FONT5, w: 5, h: 7 } };
  const textWidth = (s, font = '5x7', scale = 1) => { const f = FONTS[font]; return s.length ? (s.length * (f.w + 1) - 1) * scale : 0; };
  // opts: font ('3x5' | '5x7'), scale, shadow (packed colour for a 1px drop shadow), max (letters to show)
  function text(L, s, x, y, color, opts = {}) {
    const f = FONTS[opts.font || '5x7'], scale = opts.scale || 1, n = opts.max ?? Infinity;
    let i = 0;
    for (const ch of s.toUpperCase()) {
      if (i++ >= n) break;
      const g = f.g[ch];
      if (g) for (let k = 0; k < f.w * f.h; k++) if (g[k] === '1') {
        const px = x + (k % f.w) * scale, py = y + Math.floor(k / f.w) * scale;
        if (opts.shadow) rect(L, px + scale, py + scale, scale, scale, opts.shadow);
        rect(L, px, py, scale, scale, color);
      }
      x += (f.w + 1) * scale;
    }
  }

  // ---------- the screen ----------
  // A frame buffer plus a present() that copies it to a 2D context, with an optional whole-pixel shake.
  function screen(w, h, background = 0xff000000) {
    const fb = layer(w, h);
    let img = null, u32 = null;
    return {
      fb, w, h,
      clear(c = background) { fb.d.fill(c); },
      present(ctx, dx = 0, dy = 0) {
        if (!img) { img = ctx.createImageData(w, h); u32 = new Uint32Array(img.data.buffer); }
        if (!dx && !dy) u32.set(fb.d);
        else {
          u32.fill(background);
          for (let y = 0; y < h; y++) {
            const yy = y - dy;
            if (yy < 0 || yy >= h) continue;
            for (let x = 0; x < w; x++) { const xx = x - dx; if (xx >= 0 && xx < w) u32[y * w + x] = fb.d[yy * w + xx]; }
          }
        }
        ctx.putImageData(img, 0, 0);
      },
    };
  }

  return {
    TAU, clamp, lerp, fract, seg, smooth, easeIn, easeOut, easeInOut, easeOutBack, hash, hash2, vnoise, vnoise2, rng,
    pack, unpack, palette, BAYER4, bayer, ditherIndex,
    layer, put, get, fill, rect, poly, disc, line, ring, blit, blitWrap, blitScaled, flip, scale2x, outline, tile, gradient,
    parseSprites, fromRows, spriteSet, fromPaths, svgPaths, FONTS, text, textWidth, screen,
  };
});
