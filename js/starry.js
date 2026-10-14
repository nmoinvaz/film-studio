// Starry: painting in the manner of Van Gogh's The Starry Night on a plain 2D canvas. Everything is laid in thick
// dashes of a few colours side by side, and each run of them follows a current that is drawn first: rings round a
// light, a whorl turning in on itself, a long wave across a sky, a wall brushed up and down. Forms are rimmed in
// dark blue. What stands still is painted once, as a texture that tiles, a halo or a sprite, and set down each
// frame, so it is quick enough for a game. A pixel sprite can be painted over in dashes of its own colours.
//
//   const tex = Starry.texture(makeCanvas, 384, { ground: '#b0342a', cols: ['#a32a2a', '#b83a2c'], ang: Math.PI / 2 });
//   g.fillStyle = g.createPattern(tex, 'repeat');              a red wall brushed up and down
//   const star = Starry.halo(makeCanvas, 40, [[0.5, ['#fff6c0']], [1, ['#f2c53d', '#9ec0e8']]]);
//   const him = Starry.sprite(makeCanvas, layer, { scale: 1.6 });   a PixelKit layer in dashes
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Starry = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TAU = Math.PI * 2;
  const INK = '#0f1d4a';
  // the painting's colours, by name
  const C = {
    night: '#0f1a2e', deep: '#1b2f7a', blue: '#1d3a8c', ultra: '#2a4ea6', cobalt: '#3d68bf', sky: '#5b86d6', pale: '#9ec0e8',
    mist: '#e8eecf', cream: '#fff6c0', lemon: '#f7e27a', chrome: '#f2c53d', ochre: '#e8a32a', orange: '#c8622a', vermilion: '#e8622a',
    red: '#b0342a', green: '#2f6a3a', leaf: '#6aa04a', sage: '#c9d98a', ink: INK,
  };
  // a seeded random number from 0 to 1, the same run for the same seed
  const rng = seed => { let s = (Math.abs(Math.floor(seed * 7919)) % 2147483646) + 1; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; };
  const pick = (a, r) => a[Math.floor(r() * a.length)];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rgb = c => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const css = (r, g, b) => `rgb(${clamp(r, 0, 255) | 0},${clamp(g, 0, 255) | 0},${clamp(b, 0, 255) | 0})`;
  // a colour toward the cream of the lights (u > 0) or toward the ink (u < 0)
  function tint(c, u) {
    const [r, g, b] = typeof c === 'string' ? rgb(c) : c, to = u > 0 ? [255, 250, 225] : [12, 20, 60], k = Math.abs(u);
    return css(r + (to[0] - r) * k, g + (to[1] - g) * k, b + (to[2] - b) * k);
  }

  // A dash of thick paint from (x, y) along `ang`, `len` long and `w` wide. ang is an angle, or a current
  // (x, y) => angle that the dash follows as it goes. A paler ridge runs along one side where the paint stands up.
  function dash(g, x, y, ang, len, w, col, ridge = 0.28) {
    const pts = [x, y];
    if (typeof ang === 'function') for (let i = 0; i < 4; i++) { const a = ang(x, y); x += Math.cos(a) * len / 4; y += Math.sin(a) * len / 4; pts.push(x, y); }
    else pts.push(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    g.strokeStyle = col; g.lineWidth = w;
    g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke();
    if (!ridge) return;
    const o = w * 0.25;
    g.strokeStyle = `rgba(255,250,230,${ridge})`; g.lineWidth = w * 0.3;
    g.beginPath(); g.moveTo(pts[0] - o, pts[1] - o); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i] - o, pts[i + 1] - o); g.stroke();
  }
  // Rows of dashes over a box, seeded on a jittered grid. o: step between them, len, width, ang (an angle or a
  // current), colour(x, y, r) or cols (colours picked at random), r or seed, ridge. Where colour gives nothing the
  // dash is left out. With wrap, a size, a dash near an edge is laid again across it, so a texture tiles.
  function lay(g, x0, y0, w, h, o) {
    const r = o.r || rng(o.seed || 1), step = o.step || 4, len = o.len || 9, wd = o.width || 2.6, ridge = o.ridge ?? 0.28, wrap = o.wrap;
    const colour = o.colour || ((x, y, q) => pick(o.cols, q)), m = len + wd;
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (let y = y0; y < y0 + h; y += step) for (let x = x0 - step * r(); x < x0 + w; x += step) {
      const px = x + (r() - 0.5) * step, py = y + (r() - 0.5) * step, col = colour(px, py, r);
      if (!col) continue;
      const L = len * (0.75 + 0.5 * r()), W = wd * (0.8 + 0.4 * r());
      dash(g, px, py, o.ang, L, W, col, ridge);
      if (wrap && (px < m || py < m || px > wrap - m || py > wrap - m)) for (const dx of [-wrap, 0, wrap]) for (const dy of [-wrap, 0, wrap]) if (dx || dy) dash(g, px + dx, py + dy, o.ang, L, W, col, ridge);
    }
  }
  // A texture `size` square that tiles: a ground colour and dashes laid over it, across its edges. Its current
  // should repeat over the size too, such as Math.sin(x / size * TAU * 2).
  function texture(make, size, o) {
    const cv = make(size, size), g = cv.getContext('2d');
    g.fillStyle = o.ground || o.cols[0]; g.fillRect(0, 0, size, size);
    lay(g, 0, 0, size, size, { ...o, wrap: size });
    return cv;
  }
  // Rings round a point: dashes that go round it, their colour by how far out they are. cols is a list of
  // [out to, colours] from the middle out, as fractions of r; past the last there is nothing. spin turns them the
  // other way, and draw has them lean in a little, as a whorl does.
  function rings(g, x, y, r, o) {
    const cols = o.cols, turn = (o.spin || 1) * (Math.PI / 2 + (o.draw ?? 0.08));
    lay(g, x - r, y - r, 2 * r, 2 * r, {
      ...o, ang: (px, py) => Math.atan2(py - y, px - x) + turn,
      colour: (px, py, q) => { const d = Math.hypot(px - x, py - y) / r; for (const [u, c] of cols) if (d < u) return pick(c, q); return null; },
    });
  }
  // rings on a canvas of their own, centred, for a star or a lamp's halo that is set down and turned each frame
  function halo(make, r, cols, o = {}) {
    const m = Math.ceil((o.len || 9) + (o.width || 2.6)), s = Math.ceil(2 * (r + m)), cv = make(s, s), g = cv.getContext('2d');
    rings(g, s / 2, s / 2, r, { cols, ...o });
    return cv;
  }
  // a line in the ink through points [[x, y], ...]
  function line(g, pts, w = 2, o = {}) {
    g.strokeStyle = o.ink || INK; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (o.close) g.closePath(); g.stroke();
  }

  // A pixel sprite painted over in dashes of its own colours. src is { w, h, d } with each pixel packed as
  // 0xAABBGGRR, as PixelKit packs them, and 0 for nothing. It is drawn `scale` times as large with `pad` round it.
  // Each dash takes the colour of the pixel under it, a little lighter or darker, and runs along the edges between
  // the colours round it, or along `ang` where there are none. A pixel darker than `dark` is the sprite's outline
  // and is set back over the dashes in the ink. tone(r, g, b) may give any colour another, as [r, g, b].
  // Returns { canvas, pad, scale }: a pixel (x, y) of the sprite is at (pad + x * scale, pad + y * scale).
  function sprite(make, src, o = {}) {
    const k = o.scale || 2, pad = o.pad ?? Math.ceil(k * 2), W = Math.ceil(src.w * k) + 2 * pad, H = Math.ceil(src.h * k) + 2 * pad;
    const ink = rgb(o.ink || INK), dark = o.dark ?? 0.1, n = src.w * src.h;
    const col = new Uint32Array(n), edge = new Uint32Array(n), lum = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const c = src.d[i];
      if (!c || !(c >>> 24)) continue;
      let r = c & 255, g = (c >>> 8) & 255, b = (c >>> 16) & 255;
      if ((0.299 * r + 0.587 * g + 0.114 * b) / 255 < dark) { [r, g, b] = ink; edge[i] = (0xff000000 | (b << 16) | (g << 8) | r) >>> 0; }
      else if (o.tone) [r, g, b] = o.tone(r, g, b);
      col[i] = (0xff000000 | (clamp(b, 0, 255) << 16) | (clamp(g, 0, 255) << 8) | clamp(r, 0, 255)) >>> 0;
      lum[i] = edge[i] ? 0 : (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    }
    const cut = data => { const t = make(src.w, src.h), tg = t.getContext('2d'), id = tg.createImageData(src.w, src.h); new Uint32Array(id.data.buffer).set(data); tg.putImageData(id, 0, 0); return t; };
    const cv = make(W, H), g = cv.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.drawImage(cut(col), pad, pad, src.w * k, src.h * k);
    // the dashes, only where the sprite is
    g.globalCompositeOperation = 'source-atop';
    const r = rng(o.seed || 7), step = o.step || k * 0.9, len = o.len || k * 2.2, wd = o.width || k * 0.9, base = o.ang ?? Math.PI / 2;
    const at = (x, y) => (x < 0 || y < 0 || x >= src.w || y >= src.h ? -1 : y * src.w + x), L = i => (i < 0 ? 0 : lum[i]);
    g.lineCap = 'round';
    for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) {
      const px = x + (r() - 0.5) * step, py = y + (r() - 0.5) * step, sx = Math.floor((px - pad) / k), sy = Math.floor((py - pad) / k), i = at(sx, sy);
      if (i < 0 || !col[i] || edge[i]) continue;
      // along the edge between the colours here, from how the brightness changes round this pixel
      const gx = L(at(sx + 1, sy)) - L(at(sx - 1, sy)), gy = L(at(sx, sy + 1)) - L(at(sx, sy - 1));
      const a = Math.hypot(gx, gy) > 0.05 ? Math.atan2(gy, gx) + Math.PI / 2 : base, l = len * (0.7 + 0.6 * r());
      const c = col[i], u = (r() - 0.5) * 0.32;
      dash(g, px - Math.cos(a) * l / 2, py - Math.sin(a) * l / 2, a, l, wd * (0.8 + 0.4 * r()), tint([c & 255, (c >>> 8) & 255, (c >>> 16) & 255], u), o.ridge ?? 0.2);
    }
    // the outline over them again
    g.globalCompositeOperation = 'source-over';
    g.drawImage(cut(edge), pad, pad, src.w * k, src.h * k);
    return { canvas: cv, pad, scale: k };
  }

  return { INK, C, TAU, rng, pick, tint, rgb, css, dash, lay, texture, rings, halo, line, sprite };
});
