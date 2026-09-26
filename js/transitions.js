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

  // ---------- cracked glass ----------
  // A radial crack pattern around an impact point: rays out from the centre crossed by jagged rings.
  // cells are the glass pieces between them (polygons in pixel coordinates), which
  // js/three-pixel.js can turn into shards that break apart along exactly these lines.
  function cracks(w, h, o = {}) {
    const P = [o.x ?? w / 2, o.y ?? h / 2], N = o.rays || 13, seed = o.seed || 1;
    const far = Math.hypot(w, h);
    const R = o.rings || [0, 0.03, 0.07, 0.13, 0.22, 0.34, 0.52, 0.78, 1.3].map(f => f * far);
    const hsh = n => { const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return v - Math.floor(v); };
    const ang = [];
    for (let i = 0; i < N; i++) ang.push((i + 0.5 + (hsh(i * 3.7 + 1) - 0.5) * 0.55) / N * Math.PI * 2);
    const V = R.map((r, j) => ang.map((a, i) => {
      const edge = j === 0 || j === R.length - 1;
      const rr = r * (1 + (edge ? 0 : (hsh(i * 13.1 + j * 7.7) - 0.5) * 0.36)), aa = a + (edge ? 0 : (hsh(i * 5.3 + j * 11.9) - 0.5) * 0.16);
      return [P[0] + rr * Math.cos(aa), P[1] + rr * Math.sin(aa)];
    }));
    const cells = [];
    for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < N; i++) {
      const i2 = (i + 1) % N;
      cells.push({ ring: j, ray: i, pts: j === 0 ? [P, V[1][i], V[1][i2]] : [V[j][i], V[j][i2], V[j + 1][i2], V[j + 1][i]] });
    }
    return { P, N, R, V, cells, seed };
  }
  // draw the cracks spread out to `level` rings (fractional levels grow the rays in). cols: { line,
  // shadow, frost }; only some cross-cracks show, so it reads as shattered glass rather than a web.
  function drawCracks(L, geo, level, cols) {
    if (level <= 0) return;
    const { V, N, P, seed } = geo;
    const hsh = n => { const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return v - Math.floor(v); };
    const jag = (a, b, u, k, thick) => {
      const bx = a[0] + (b[0] - a[0]) * u, by = a[1] + (b[1] - a[1]) * u, dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
      const pts = [a];
      for (let m = 1; m < 3 && m / 3 <= u; m++) { const o = (hsh(k * 7.3 + m) - 0.5) * Math.min(6, len * 0.12); pts.push([a[0] + dx * m / 3 - dy / len * o, a[1] + dy * m / 3 + dx / len * o]); }
      pts.push([bx, by]);
      for (let m = 0; m + 1 < pts.length; m++) PK.line(L, pts[m][0] + 1, pts[m][1] + 1, pts[m + 1][0] + 1, pts[m + 1][1] + 1, cols.shadow);
      for (let m = 0; m + 1 < pts.length; m++) {
        PK.line(L, pts[m][0], pts[m][1], pts[m + 1][0], pts[m + 1][1], cols.line);
        if (thick && cols.frost) PK.line(L, pts[m][0] + 1, pts[m][1], pts[m + 1][0] + 1, pts[m + 1][1], cols.frost);
      }
    };
    if (level > 0.5 && cols.frost) for (let i = 0; i < N; i++) PK.poly(L, [P, V[1][i], V[1][(i + 1) % N]], (x, y) => ((x * 3 + y * 5) % 7 < 2 ? cols.frost : 0));
    for (let j = 1; j < V.length; j++) for (let i = 0; i < N; i++) {
      const u = Math.min(1, Math.max(0, level - (j - 1)));
      if (u > 0) jag(V[j - 1][i], V[j][i], u, i * 31 + j, j < 3);
      if (j < V.length - 1 && level > j + 0.15 && hsh(i * 17.7 + j * 3.1) < (j < 3 ? 0.8 : 0.45))
        jag(V[j][i], V[j][(i + 1) % N], Math.min(1, (level - j - 0.15) * 3), i * 13 + j * 71, false);
    }
  }

  return { iris, pixelate, flash, dissolve, wipe, shake, cracks, drawCracks };
});
