// Light: lamps and glows for pixel layers. A scene is drawn in its own colours on a layer of its own, lamps are set
// down over it, and the layer is shaded: every pixel takes the light that falls on it, in a few flat steps with a
// dithered seam between them, so a pool of light keeps the grain of the pixels. What is left clear on the layer is
// not touched, so the scene can then be set down over a sky that makes its own light.
//
//   const lit = Light.create(W, H, { steps: 6 });
//   lit.clear([0.3, 0.25, 0.45]);                     // the light everywhere: a dim violet
//   lit.lamp(x, y, 60, P.fire, 1.2);                  // a lamp, in the layer's pixels
//   lit.shade(world);                                 // the layer in that light
//   Light.glow(fb, x, y, 14, P.fire, 0.8);            // a halo laid over what is drawn, for the flame itself
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./pixelkit.js'));
  else root.Light = factory(root.PixelKit);
})(typeof self !== 'undefined' ? self : this, function (PK) {
  'use strict';
  const B = PK.BAYER4;
  // a colour as [r, g, b] from 0 to 1: a packed PixelKit colour, or the three numbers themselves
  const rgb = c => (Array.isArray(c) ? c : [(c & 255) / 255, ((c >>> 8) & 255) / 255, ((c >>> 16) & 255) / 255]);

  // create(w, h, { steps, soft, cap, cell }): a light buffer for a layer of that size. steps is how many levels of
  // light there are up to full, soft how much the seams between them are dithered (0 for hard bands) and cap how
  // far past full a pixel can be lit, which burns its colour toward white. cell works the light out once for each
  // cell of that many pixels square, which is that much quicker on a large layer; the steps are still dithered
  // pixel by pixel. Everything is given in the layer's own pixels whatever the cell.
  function create(w, h, o = {}) {
    const steps = o.steps || 6, soft = o.soft ?? 1, cap = o.cap ?? 1.5, cell = o.cell || 1;
    const bw = Math.ceil(w / cell), bh = Math.ceil(h / cell), buf = new Float32Array(bw * bh * 3);
    function clear(ambient) {
      const [r, g, b] = rgb(ambient);
      for (let i = 0; i < buf.length; i += 3) { buf[i] = r; buf[i + 1] = g; buf[i + 2] = b; }
    }
    // a lamp at (x, y) that reaches `radius` px, falling off smoothly; power above 1 burns what is near it
    function lamp(x, y, radius, color, power = 1) {
      const [r, g, b] = rgb(color);
      x /= cell; y /= cell; radius /= cell;
      const rr = radius * radius;
      const x0 = Math.max(0, Math.floor(x - radius)), x1 = Math.min(bw - 1, Math.ceil(x + radius));
      const y0 = Math.max(0, Math.floor(y - radius)), y1 = Math.min(bh - 1, Math.ceil(y + radius));
      for (let yy = y0; yy <= y1; yy++) {
        const dy = yy + 0.5 - y;
        for (let xx = x0; xx <= x1; xx++) {
          const dx = xx + 0.5 - x, d = (dx * dx + dy * dy) / rr;
          if (d >= 1) continue;
          const f = (1 - d) * (1 - d) * power, i = (yy * bw + xx) * 3;
          buf[i] += r * f; buf[i + 1] += g * f; buf[i + 2] += b * f;
        }
      }
    }
    // the same light over a whole band of rows, strongest at y and gone `reach` px above and below: a sky's glow
    function band(y, reach, color, power = 1) {
      const [r, g, b] = rgb(color);
      y /= cell; reach /= cell;
      for (let yy = Math.max(0, Math.floor(y - reach)); yy <= Math.min(bh - 1, Math.ceil(y + reach)); yy++) {
        const d = Math.abs(yy + 0.5 - y) / reach;
        if (d >= 1) continue;
        const f = (1 - d) * power;
        for (let i = yy * bw * 3, e = i + bw * 3; i < e; i += 3) { buf[i] += r * f; buf[i + 1] += g * f; buf[i + 2] += b * f; }
      }
    }
    // every drawn pixel of the layer in the light that falls on it
    function shade(L) {
      const d = L.d;
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
        const c = d[i];
        if (!c) continue;
        const j = cell === 1 ? i * 3 : ((y / cell | 0) * bw + (x / cell | 0)) * 3;
        const lr = buf[j], lg = buf[j + 1], lb = buf[j + 2], m = Math.max(lr, lg, lb, 1e-4);
        const q = Math.floor(Math.min(m, cap) * steps + 0.5 + (B[((y & 3) << 2) | (x & 3)] - 0.5) * soft) / steps, k = q / m;
        const r = Math.min(255, (c & 255) * lr * k), g = Math.min(255, ((c >>> 8) & 255) * lg * k), bl = Math.min(255, ((c >>> 16) & 255) * lb * k);
        d[i] = (0xff000000 | (bl << 16) | (g << 8) | r) >>> 0;
      }
    }
    return { w, h, buf, clear, lamp, band, shade };
  }

  // glow(layer, x, y, radius, color, power, steps): a halo of light added to what the layer shows, in flat dithered
  // rings: a flame, a bolt, a lit window. It makes pixels of the clear parts of a layer too.
  function glow(L, x, y, radius, color, power = 1, steps = 5) {
    const [r, g, b] = rgb(color), rr = radius * radius;
    const x0 = Math.max(0, Math.floor(x - radius)), x1 = Math.min(L.w - 1, Math.ceil(x + radius));
    const y0 = Math.max(0, Math.floor(y - radius)), y1 = Math.min(L.h - 1, Math.ceil(y + radius));
    for (let yy = y0; yy <= y1; yy++) {
      const dy = yy + 0.5 - y;
      for (let xx = x0; xx <= x1; xx++) {
        const dx = xx + 0.5 - x, d = (dx * dx + dy * dy) / rr;
        if (d >= 1) continue;
        const q = Math.floor((1 - d) * (1 - d) * power * steps + B[((yy & 3) << 2) | (xx & 3)]) / steps;
        if (q <= 0) continue;
        const i = yy * L.w + xx, c = L.d[i], k = q * 255;
        L.d[i] = (0xff000000 | (Math.min(255, ((c >>> 16) & 255) + b * k) << 16) | (Math.min(255, ((c >>> 8) & 255) + g * k) << 8) | Math.min(255, (c & 255) + r * k)) >>> 0;
      }
    }
  }

  // wash(layer, color, amount): every drawn pixel moved `amount` of the way to a colour, for a flash or a haze.
  // amount may be a function of (x, y), which dithers it: a pixel goes all the way or stays.
  function wash(L, color, amount) {
    const [r, g, b] = rgb(color).map(v => v * 255), d = L.d, fn = typeof amount === 'function';
    const full = (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
    for (let y = 0, i = 0; y < L.h; y++) for (let x = 0; x < L.w; x++, i++) {
      const c = d[i];
      if (!c) continue;
      if (fn) { if (amount(x, y) > B[((y & 3) << 2) | (x & 3)]) d[i] = full; continue; }
      const cr = c & 255, cg = (c >>> 8) & 255, cb = (c >>> 16) & 255;
      d[i] = (0xff000000 | ((cb + (b - cb) * amount) << 16) | ((cg + (g - cg) * amount) << 8) | (cr + (r - cr) * amount)) >>> 0;
    }
  }

  return { create, glow, wash, rgb };
});
