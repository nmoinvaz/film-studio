// Transitions for pixel films: iris, mosaic, dithered flash and dissolve, wipes and screen shake.
// They work on a PixelKit layer (usually the screen's frame buffer) after the scene is drawn.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./pixelkit.js'));
  else root.Transitions = factory(root.PixelKit);
})(typeof self !== 'undefined' ? self : this, function (PK) {
  'use strict';
  const { bayer } = PK;

  // everything outside the circle becomes `color` (r <= 0 covers the whole frame)
  function iris(L, cx, cy, r, color) {
    const r2 = r * r;
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      if (r <= 0 || dx * dx + dy * dy > r2) L.d[y * L.w + x] = color;
    }
  }

  // blocky mosaic: every cell takes the colour at its centre
  function pixelate(L, cell) {
    cell = Math.max(1, Math.round(cell));
    if (cell === 1) return;
    const src = L.d.slice();
    for (let y = 0; y < L.h; y++) {
      const cy = Math.min(L.h - 1, Math.floor(y / cell) * cell + (cell >> 1));
      for (let x = 0; x < L.w; x++) {
        const cx = Math.min(L.w - 1, Math.floor(x / cell) * cell + (cell >> 1));
        L.d[y * L.w + x] = src[cy * L.w + cx];
      }
    }
  }

  // ordered-dither toward a flat colour: amount 0..1
  function flash(L, amount, color) {
    if (amount <= 0) return;
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (bayer(x, y) < amount) L.d[y * L.w + x] = color;
  }

  // ordered-dither crossfade from L to another layer of the same size: u 0..1
  function dissolve(L, other, u) {
    if (u <= 0) return;
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (bayer(x, y) < u) L.d[y * L.w + x] = other.d[y * L.w + x];
  }

  // solid wipe across the frame: u 0..1, dir 'left' | 'right' | 'up' | 'down'
  function wipe(L, u, color, dir = 'right') {
    const w = L.w, h = L.h;
    if (dir === 'right') PK.rect(L, 0, 0, Math.round(w * u), h, color);
    if (dir === 'left') PK.rect(L, Math.round(w * (1 - u)), 0, w, h, color);
    if (dir === 'down') PK.rect(L, 0, 0, w, Math.round(h * u), color);
    if (dir === 'up') PK.rect(L, 0, Math.round(h * (1 - u)), w, h, color);
  }

  // whole-pixel shake after each hit time, decaying over `dur` seconds: returns [dx, dy] for screen.present
  function shake(t, hits, amp = 4, dur = 0.35) {
    for (const t0 of hits) {
      const dt = t - t0;
      if (dt >= 0 && dt < dur) {
        const a = amp * (1 - dt / dur);
        return [Math.round(Math.sin(dt * 90) * a), Math.round(Math.cos(dt * 70) * a * 0.6)];
      }
    }
    return [0, 0];
  }

  return { iris, pixelate, flash, dissolve, wipe, shake };
});
