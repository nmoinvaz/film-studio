// Oil: painting in oil on a plain 2D canvas. A flat drawing is painted over in brushstrokes laid coarse to fine,
// as js/paint.js lays them in its shaders: broad strokes sweeping one way over the big masses, medium ones over
// the forms and small ones only at the edges. Each stroke takes its colour from the drawing under it, a little
// lighter or darker, warmer or cooler than its neighbours, with bristle streaks and a tail that runs dry.
// Nothing here needs WebGL, so a film drawn with it renders with pix, and it is quick enough for a game: what
// stands still is painted once on its own sheet and set down each frame, and what moves is laid in strokes that
// ride on it. Everything is drawn in logical units (960 x 540 for a 16:9 film) and scaled to the canvas.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Oil = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TAU = Math.PI * 2;
  const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  // the same for a whole number, much quicker, for the strokes of a sheet
  const ih = n => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, u) => a + (b - a) * u;
  const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
  const n1 = x => { const i = Math.floor(x), f = x - i; return lerp(hash(i), hash(i + 1), f * f * (3 - 2 * f)); };
  function vnoise(x, y) {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), n = i + j * 5741;
    return lerp(lerp(ih(n), ih(n + 1), ux), lerp(ih(n + 5741), ih(n + 5742), ux), uy);
  }
  // a colour as [r, g, b] from 0 to 1, given so, as '#rrggbb' or as 'rgb(r, g, b)'
  const rgbOf = c => (typeof c !== 'string' ? c : c[0] === '#' ? [parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255] : c.match(/[\d.]+/g).slice(0, 3).map(v => v / 255));
  const css = (r, g, b) => `rgb(${clamp(r * 255, 0, 255) | 0},${clamp(g * 255, 0, 255) | 0},${clamp(b * 255, 0, 255) | 0})`;
  const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

  // how a sheet is painted, in the numbers js/paint.js gives its oil look; sizes are in px of a 1080p frame
  const LOOK = {
    size: 0.75, ratio: 2.6, minPx: 8, jitterV: 0.07, jitterH: 0.07, fleck: 0.025, angle: 0.15, bristle: 1,
    // the way broad strokes sweep where the picture sets no direction, and how far that wanders across the sheet
    sweep: 0.95, wander: 0.9,
    // 0.5 is neutral: tighter and calmer below it, broader and more broken above
    loose: 0.5,
    // how far a stroke's colour may differ from the drawing under its ends before it is laid shorter
    respect: 0.2,
    // how much detail brings the smallest strokes, and how large every stroke and its grid are: 2 lays a
    // quarter as many strokes, each twice the size, and 0.5 four times as many, each half the size. A scale
    // given as a function is asked when the painting starts, for a game that learns how fast it can paint.
    fine: 0.7, scale: 1,
  };
  // strokes in layers from coarse to fine: the grid each sits on and its size
  const LAYERS = [{ cell: 22, size: 3.0, level: 0 }, { cell: 10, size: 1.5, level: 1 }, { cell: 6, size: 1.0, level: 2 }];
  // the flecks of broken colour a few strokes take, at the value of what they sit on
  const ACCENTS = [[0.31, 0.64, 0.65], [0.89, 0.45, 0.36], [0.85, 0.66, 0.27], [0.95, 0.89, 0.63], [0.55, 0.62, 0.85]];
  const DEEP = [0.2, 0.27, 0.42];

  function create(env, o = {}) {
    const W = o.width || 960, H = o.height || 540, S = env.width / W;
    // A unit is UNIT px of a 1080p frame, and U canvas px make one of those, so strokes are the films' size on
    // any screen.
    const UNIT = o.unit || 2, U = S / UNIT;
    const mk = (w, h) => env.makeCanvas(Math.max(1, Math.round(w * S)), Math.max(1, Math.round(h * S)));
    const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const self = { W, H, S, U, boil: 0, hash, clamp, lerp, smooth, vnoise, TAU, rgbOf, css };
    // The light on what moves: where it comes from (x right, y down, z toward us), its colour, and the dim light
    // of the place from above and from below.
    self.light = { dir: [0.5, -0.62, 0.6], key: [1.5, 1.2, 0.9], up: [0.1, 0.14, 0.24], down: [0.13, 0.09, 0.06], wrap: 0.25, ...o.light };

    // ---------- the brush: a stroke's outline and its bristles, made once ----------
    // A stroke lies along x from -1 to 1 and is 1 wide either side: a rounded head, edges that wobble and a tail
    // that thins. A dry tail splits into fingers, and a dab is as round at its tail as at its head.
    function outline(s, dry, dab) {
      const p = new env.Path2D(), top = [], bot = [], N = 7;
      for (let i = 0; i <= N; i++) {
        const u = i / N, w = (0.72 + 0.28 * n1(u * 4 + s)) * smooth(0, 0.14, u + 0.02) * (dab ? smooth(0, 0.16, 1.03 - u) : 1 - 0.55 * smooth(0.55, 1, u));
        top.push([u * 2 - 1, -w * (0.92 + 0.16 * n1(u * 6 + s + 7))]);
        bot.push([u * 2 - 1, w * (0.92 + 0.16 * n1(u * 6 + s + 19))]);
      }
      p.moveTo(-1, 0);
      for (const [x, y] of top) p.lineTo(x, y);
      if (dry) {
        const a = top[N][1], b = bot[N][1], n = 3;
        for (let k = 0; k < n; k++) {
          const y0 = lerp(a, b, k / n), y1 = lerp(a, b, (k + 1) / n), back = 0.72 + 0.16 * hash(s + k * 3.7);
          p.lineTo(1 - 0.2 * hash(s + k * 9.1), lerp(y0, y1, 0.35));
          if (k < n - 1) p.lineTo(back, y1);
        }
      }
      for (let i = N; i >= 0; i--) p.lineTo(bot[i][0], bot[i][1]);
      p.closePath();
      return p;
    }
    const DRY = [], WET = [], DAB = [];
    for (let k = 0; k < 6; k++) { DRY.push(outline(k * 17.3 + 1, true)); WET.push(outline(k * 11.9 + 5, false)); DAB.push(outline(k * 7.7 + 9, false, true)); }
    // Bristle streaks along a stroke, multiplied into its colour: each bristle carries a little more or less
    // paint, the head carries the most, and a ridge of it builds along each edge. The streaks only darken, so a
    // stroke that takes them is laid FULL times lighter first.
    const FULL = 1.2;
    const BRISTLES = [0, 1, 2, 3].map(k => {
      const bw = 48, bh = 32, c = env.makeCanvas(bw, bh), g = c.getContext('2d'), img = g.createImageData(bw, bh), d = img.data, s = k * 97.3 + 3;
      for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
        const u = i / bw, v = (j + 0.5) / bh * 2 - 1, br = 0.6 * n1(v * 7 + s) + 0.4 * n1(v * 19 + s * 1.7);
        const f = (0.8 + 0.4 * br) * (1.04 - 0.1 * u) * (1 + 0.06 * smooth(0.6, 1, Math.abs(v))), q = (j * bw + i) * 4;
        d[q] = d[q + 1] = d[q + 2] = clamp(f / FULL, 0, 1) * 255;
        d[q + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      const pat = g.createPattern(c, 'repeat');
      pat.setTransform({ a: 2 / bw, b: 0, c: 0, d: 2 / bh, e: -1, f: -1 });
      return pat;
    });
    // how strongly a stroke `wide` px of a 1080p frame across shows its bristles: not at all when it is small
    const bristly = wide => smooth(8, 22, wide) * (1 - 0.75 * smooth(30, 60, wide));
    // One brushstroke at (x, y) lying along `angle`, in a colour [r, g, b] or a CSS colour, which takes no
    // bristles. `o` takes `seed`, `dry`, `dab` (round at both ends), `bristle` and `k`, the drawing's scale.
    function stroke(g, x, y, angle, len, wid, color, o = {}) {
      const c = Math.cos(angle), s = Math.sin(angle), k = o.seed || 0, wide = wid * UNIT * (o.k || 1);
      const big = Array.isArray(color) && (o.bristle ?? 1) > 0 && bristly(wide) > 0.25, shape = (o.dab ? DAB : (o.dry ?? wide > 11) ? DRY : WET)[k % 6], m = big ? FULL : 1;
      g.save();
      g.transform(c * len / 2, s * len / 2, -s * wid / 2, c * wid / 2, x, y);
      g.fillStyle = Array.isArray(color) ? css(color[0] * m, color[1] * m, color[2] * m) : color;
      g.fill(shape);
      if (big) { g.globalCompositeOperation = 'multiply'; g.fillStyle = BRISTLES[k % 4]; g.fill(shape); }
      g.restore();
    }

    // ---------- what stands still: a flat drawing painted once ----------
    // a flat drawing w by h in units scaled by z, with a context on it; its pixels are read once, to paint it
    function sheet(w, h, z = 1) {
      const canvas = mk(w * z, h * z), g = canvas.getContext('2d', { willReadFrequently: true });
      g.setTransform(S * z, 0, 0, S * z, 0, 0);
      return { canvas, g, w, h, z };
    }
    // The picture's structure on a coarse grid: for each cell how strongly its colours change across x, across y
    // and across both, blurred, from which a stroke reads the way the edges run and how much detail is there.
    // It is found a band of rows at a time: more(ms) works for about that long and says whether it is done.
    function field(data, w, h, st) {
      const gw = Math.ceil(w / st), gh = Math.ceil(h / st), n = gw * gh, C = new Float32Array(n * 4), T = new Float32Array(n * 3), B = new Float32Array(n * 3);
      const pass = [
        j => { for (let i = 0; i < gw; i++) {
          const p = (Math.min(h - 1, j * st + (st >> 1)) * w + Math.min(w - 1, i * st + (st >> 1))) * 4, q = (j * gw + i) * 4, a = data[p + 3] / 255;
          C[q] = data[p] / 255 * a; C[q + 1] = data[p + 1] / 255 * a; C[q + 2] = data[p + 2] / 255 * a; C[q + 3] = a;
        } },
        j => { if (j > 0 && j < gh - 1) for (let i = 1; i < gw - 1; i++) {
          const q = j * gw + i, a = (q - gw - 1) * 4, b = (q - 1) * 4, c = (q + gw - 1) * 4, up = (q - gw) * 4, dn = (q + gw) * 4;
          let E = 0, G = 0, F = 0;
          for (let k = 0; k < 4; k++) {
            const gx = (-C[a + k] - 2 * C[b + k] - C[c + k] + C[a + 8 + k] + 2 * C[b + 8 + k] + C[c + 8 + k]) / 4;
            const gy = (-C[a + k] - 2 * C[up + k] - C[a + 8 + k] + C[c + k] + 2 * C[dn + k] + C[c + 8 + k]) / 4;
            E += gx * gx; G += gy * gy; F += gx * gy;
          }
          T[q * 3] = E; T[q * 3 + 1] = G; T[q * 3 + 2] = F;
        } },
        j => { if (j > 0 && j < gh - 1) for (let i = 1; i < gw - 1; i++) for (let k = 0; k < 3; k++) {
          const q = (j * gw + i) * 3 + k, r = gw * 3;
          B[q] = (4 * T[q] + 2 * (T[q - 3] + T[q + 3] + T[q - r] + T[q + r]) + T[q - r - 3] + T[q - r + 3] + T[q + r - 3] + T[q + r + 3]) / 16;
        } },
      ];
      let at = 0, row = 0;
      function more(ms) {
        const t0 = now();
        for (; at < 3; at++, row = 0) for (; row < gh; row++) { if ((row & 15) === 15 && now() - t0 > ms) return false; pass[at](row); }
        return true;
      }
      return { gw, gh, T: B, more };
    }
    // Paints a flat drawing a little at a time. It gives { canvas, step(ms), done, strokes }: step lays strokes for
    // about that many milliseconds and says whether the painting is finished, so a game can paint between frames.
    // The canvas holds the flat drawing from the start and the paint as far as it has got, so it can be shown
    // while it is painted.
    // `o` takes LOOK's numbers, a `seed`, `layers` (which of 0, 1 and 2 to lay) and `clip`, which keeps the paint
    // inside the drawing's own outline where its edge has to stay true.
    function painter(src, o = {}) {
      const c = src.canvas || src, w = c.width, h = c.height, L = { ...LOOK, ...o };
      // the drawing itself is the ground the strokes are laid on, and its pixels are read when the painting starts
      const canvas = env.makeCanvas(w, h), g = canvas.getContext('2d');
      g.drawImage(c, 0, 0);
      let data = null, F = null;
      const loose = L.loose, wide = clamp(loose * 2 - 1, 0, 1), spread = lerp(0.5, 1.4, wide), si = Math.floor((L.seed || 0) * 7919) | 0;
      // neighbouring strokes share a mix of paint, so colour varies in patches a few strokes across
      const wf = 2.5 / (1080 * U), tol = L.respect * 765;
      // the scale, the structure grid's step, the patches' size and the smallest stroke, set when the painting starts
      let sc = 1, st = 1, pf = 1, least = 1;
      const layers = LAYERS.filter(l => !L.layers || L.layers.includes(l.level));
      let li = 0, k = 0, order = null, nx = 0, cell = 0;
      const job = { canvas, done: false, strokes: 0, step };
      const differs = (p, x, y) => {
        if (x < 0 || y < 0 || x >= w || y >= h) return false;
        const q = ((y | 0) * w + (x | 0)) * 4;
        return data[q + 3] < 128 || Math.abs(data[q] - data[p]) + Math.abs(data[q + 1] - data[p + 1]) + Math.abs(data[q + 2] - data[p + 2]) > tol;
      };
      function one(Lr, idx) {
        const lv = Lr.level, hn = (idx + li * 7919) * 8 + si, x = (idx % nx + ih(hn)) * cell, y = (Math.floor(idx / nx) + ih(hn + 1)) * cell;
        if (x >= w || y >= h) return;
        const p = ((y | 0) * w + (x | 0)) * 4;
        if (data[p + 3] < 128) return;
        const q = (Math.min(F.gh - 1, (y / st) | 0) * F.gw + Math.min(F.gw - 1, (x / st) | 0)) * 3, E = F.T[q], G = F.T[q + 1], Fq = F.T[q + 2];
        const detail = Math.sqrt(E + G) * 12, r2 = ih(hn + 2);
        // coarse to fine: broad strokes only on loose masses; small ones only where there is detail
        if (lv === 0 ? !(loose > 0.3 && detail < 1.2) : lv === 1 ? !(loose > 0.15 && (detail > 0.3 || loose < 0.6 || r2 < 0.05)) : !(detail > L.fine || loose < 0.3)) return;
        const root = Math.sqrt((E - G) * (E - G) + 4 * Fq * Fq), l1 = (E + G + root) / 2, l2 = (E + G - root) / 2, A = l1 + l2 > 1e-7 ? (l1 - l2) / (l1 + l2) : 0, r3 = ih(hn + 3);
        // broad strokes sweep one way, bending slowly across the sheet, and only a clear edge turns a stroke off it
        const wob = L.sweep + (vnoise(x * wf, y * wf + 4) - 0.5) * L.wander + (r3 - 0.5) * 2 * L.angle * (lv === 0 ? 0.4 : 1);
        let tx = Math.cos(wob), ty = Math.sin(wob), fx = l1 - E, fy = -Fq;
        const fl = Math.hypot(fx, fy);
        if (fl > 1e-9) {
          if (fx * tx + fy * ty < 0) { fx = -fx; fy = -fy; }
          const m = smooth(0.25, 0.6, A) * smooth(0.2, 0.6, detail);
          tx = lerp(tx, fx / fl, m); ty = lerp(ty, fy / fl, m);
          const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
        }
        let wid = L.size * 12 * Lr.size * lerp(0.8, 1.2, loose) * (1 - spread * 0.5 + spread * r2) * U * sc;
        if (lv === 0) wid *= Math.exp((ih(hn + 4) - 0.45) * 2 * smooth(0.5, 0.8, loose));
        wid = Math.max(wid, least);
        // broad strokes on loose paint are short dabs
        let len = wid * (lv === 0 ? lerp(L.ratio, 1.5, smooth(0.6, 0.9, loose) * (1 - smooth(0.85, 1, loose))) : L.ratio) * (0.8 + 0.5 * r3);
        // a stroke that would run over something else is laid shorter, and a broad one is left to the finer layers
        for (let n = 0; n < 2 && (differs(p, x + tx * len * 0.38, y + ty * len * 0.38) || differs(p, x - tx * len * 0.38, y - ty * len * 0.38)); n++) {
          if (lv === 0 && n === 1) return;
          len *= 0.55; wid = Math.max(wid * 0.7, least);
        }
        // its colour is the drawing's under it, a little lighter or darker, a little warmer or cooler
        let r = data[p] / 255, gn = data[p + 1] / 255, b = data[p + 2] / 255;
        const l0 = lum(r, gn, b), calm = lerp(0.6, 1.3, loose) * (lv === 0 ? 0.55 : 1);
        const pv = lerp(ih(hn + 5), vnoise(x * pf + 3.7, y * pf), 0.7), ph = lerp(ih(hn + 6), vnoise(x * pf + 11.3, y * pf + 5), 0.7);
        const kv = 1 + (pv - 0.5) * 2.6 * L.jitterV * calm;
        r *= kv; gn *= kv; b *= kv;
        const yy = lum(r, gn, b), ii = 0.596 * r - 0.274 * gn - 0.322 * b, qq = 0.211 * r - 0.523 * gn + 0.312 * b;
        const hh = (ph - 0.5) * 2.6 * L.jitterH * calm, ch = Math.cos(hh), sh = Math.sin(hh), sat = 1 + 0.4 * L.jitterH;
        const i2 = (ch * ii - sh * qq) * sat, q2 = (sh * ii + ch * qq) * sat;
        r = yy + 0.956 * i2 + 0.621 * q2; gn = yy - 0.272 * i2 - 0.647 * q2; b = yy - 1.106 * i2 + 1.703 * q2;
        const r7 = ih(hn + 7);
        if (r7 < L.fleck * calm * (loose > 0.5 ? lerp(1, 3, wide) : 1)) {
          const ac = ACCENTS[Math.floor(r7 * 9973 % 5)], lit = smooth(0.05, 0.4, l0);
          const ar = lerp(DEEP[0], ac[0], lit), ag = lerp(DEEP[1], ac[1], lit), ab = lerp(DEEP[2], ac[2], lit), kk = l0 / Math.max(lum(ar, ag, ab), 0.04);
          const grey = (ar + ag + ab) * kk / 3;
          r = lerp(r, lerp(grey, ar * kk, 0.7), 0.45); gn = lerp(gn, lerp(grey, ag * kk, 0.7), 0.45); b = lerp(b, lerp(grey, ab * kk, 0.7), 0.45);
        }
        // only a stroke big enough to show them has bristles
        const big = L.bristle > 0 && bristly(wid / U) > 0.25, shape = (wid > 11 * U ? DRY : WET)[idx % 6], m = big ? FULL : 1;
        job.strokes++;
        g.setTransform(tx * len / 2, ty * len / 2, -ty * wid / 2, tx * wid / 2, x, y);
        g.fillStyle = css(r * m, gn * m, b * m);
        g.fill(shape);
        if (big) { g.globalCompositeOperation = 'multiply'; g.fillStyle = BRISTLES[idx % 4]; g.fill(shape); g.globalCompositeOperation = 'source-over'; }
      }
      function step(ms = Infinity) {
        const t0 = now();
        if (!F) {
          sc = typeof L.scale === 'function' ? L.scale() : L.scale;
          st = Math.max(1, Math.round(4 * U * sc)); pf = lerp(40, 11, wide) / (1080 * U * sc); least = L.minPx * U * sc;
          data = c.getContext('2d').getImageData(0, 0, w, h).data; F = field(data, w, h, st);
        }
        if (!F.more(ms - (now() - t0))) return false;
        while (li < layers.length) {
          const Lr = layers[li];
          if (!order) {
            // each layer's strokes sit on its own grid and are laid in a random order
            cell = Lr.cell * U * sc; nx = Math.ceil(w / cell);
            const n = nx * Math.ceil(h / cell);
            order = new Uint32Array(n);
            for (let i = 0; i < n; i++) order[i] = i;
            for (let i = n - 1; i > 0; i--) { const j = Math.floor(ih(i + si + li * 104729) * (i + 1)), v = order[i]; order[i] = order[j]; order[j] = v; }
            k = 0;
          }
          for (; k < order.length; k++) {
            if ((k & 63) === 63 && now() - t0 > ms) { g.setTransform(1, 0, 0, 1, 0, 0); return false; }
            one(Lr, order[k]);
          }
          order = null; li++;
        }
        g.setTransform(1, 0, 0, 1, 0, 0);
        if (L.clip) { g.globalCompositeOperation = 'destination-in'; g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-over'; }
        data = F = null;
        return (job.done = true);
      }
      return job;
    }
    // the same, all at once: the painted canvas
    function paint(src, o) { const job = painter(src, o); job.step(); return job.canvas; }
    // set a canvas down at its own size on whole pixels, which is much the quickest way to copy it
    const snap = v => Math.round(v * S) / S;
    function put(g, c, x, y) { g.drawImage(c, snap(x), snap(y), c.width / S, c.height / S); }

    // ---------- what moves: strokes that ride on a form, lit as it turns ----------
    // The colour of a surface of colour `c` that faces (nx, ny) across the picture and the rest of the way toward
    // us: the light wrapped round the form, the place's dim light, shadows that cool on cloth and glow red where
    // skin turns from the light. `o.linear` says `c` is already in linear light.
    const WARM = [0.95, 0.32, 0.16], COOL = [0.68, 0.88, 0.86];
    function lit(c, nx, ny, o = {}) {
      const L = self.light, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)), nl = nx * L.dir[0] + ny * L.dir[1] + nz * L.dir[2];
      const d = clamp((nl + L.wrap) / (1 + L.wrap), 0, 1), up = 0.5 - ny * 0.5, out = [0, 0, 0];
      const band = o.skin ? smooth(-0.35, 0.1, nl) * (1 - smooth(0.1, 0.55, nl)) * 0.35 : 0, core = o.skin ? 0 : (1 - smooth(0, 0.45, d)) * 0.7;
      for (let k = 0; k < 3; k++) {
        const a = o.linear ? c[k] : Math.pow(c[k], 2.2);
        const v = (a * (L.key[k] * d + lerp(L.down[k], L.up[k], up)) + a * L.key[k] * WARM[k] * band) * lerp(1, COOL[k], core);
        out[k] = Math.pow(v / (1 + 0.35 * v), 1 / 2.2);
      }
      return out;
    }
    // A dab is [x, y, angle, length, width, nx, ny]: a stroke in the form's own units and the way the surface
    // under it faces. A limb is a chain of joints with a half-width at each, laid in rows of dabs along it.
    // `o` takes `wid`, a dab's width, and `step`, how far apart dabs lie along the limb.
    function limb(pts, ws, o = {}) {
      const dabs = [], wid = o.wid || 3, step = o.step || wid * 2.2;
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, ang = Math.atan2(dy, dx), n = Math.max(1, Math.round(l / step));
        for (let s = 0; s < n; s++) {
          const u = (s + 0.5) / n, w = lerp(ws[i], ws[i + 1], u), rows = Math.max(2, Math.round(2 * w / wid));
          for (let r = 0; r < rows; r++) {
            const v = ((r + 0.5) / rows * 2 - 1) * 0.86;
            dabs.push([a[0] + dx * u - dy / l * v * w, a[1] + dy * u + dx / l * v * w, ang, l / n * 1.7, 2 * w / rows * 1.5, -dy / l * v, dx / l * v]);
          }
        }
      }
      return dabs;
    }
    // Dabs over a closed shape that keeps its form, such as a torso or a head, made once in the shape's own
    // frame. They lie along `angle` (a number, or a function of a place) and the surface swells toward the
    // viewer from the shape's edge, as a pillow does. `o` takes `wid`, `ratio` and `bulge`, how far the surface
    // turns away at the shape's edge, as one number or as [across, down].
    function patch(pts, o = {}) {
      const dabs = [], wid = o.wid || 3, ratio = o.ratio || 2.2, xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const [bx, by] = Array.isArray(o.bulge) ? o.bulge : [o.bulge ?? 0.9, o.bulge ?? 0.9];
      const inside = (x, y) => { let inn = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inn = !inn; } return inn; };
      for (let y = y0 + wid * 0.4, j = 0; y < y1; y += wid * 0.8, j++) for (let x = x0 + (j % 2) * wid * 0.6, i = 0; x < x1; x += wid * 1.2, i++) {
        const px = x + (hash(i * 7.1 + j * 3.3) - 0.5) * wid * 0.5, py = y + (hash(i * 1.9 + j * 5.7) - 0.5) * wid * 0.4;
        if (!inside(px, py)) continue;
        let nx = (px - cx) / ((x1 - x0) / 2) * bx, ny = (py - cy) / ((y1 - y0) / 2) * by;
        const nl = Math.hypot(nx, ny);
        if (nl > 0.95) { nx *= 0.95 / nl; ny *= 0.95 / nl; }
        // a dab whose end would hang over the shape's edge is laid shorter, and drawn back inside
        const a = typeof o.angle === 'function' ? o.angle(px, py) : o.angle ?? Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
        let len = wid * ratio, qx = px, qy = py;
        for (let n = 0; n < 3; n++) {
          const head = inside(qx - ca * len * 0.5, qy - sa * len * 0.5), tail = inside(qx + ca * len * 0.5, qy + sa * len * 0.5);
          if (head && tail) break;
          len *= 0.7;
          if (head !== tail) { const k = (head ? -1 : 1) * len * 0.22; qx += ca * k; qy += sa * k; }
        }
        dabs.push([qx, qy, a, len, wid, nx, ny]);
      }
      return dabs;
    }
    // Lays dabs in a colour, each lit by the way its surface faces and a little off its neighbour's tone. The
    // dabs are laid afresh, each a touch elsewhere, whenever `boil` changes. `o` takes `seed`, `turn` (how far
    // the form's frame is turned on the page, so the light stays where it is), `skin`, `jitter`, `dim` (darker, for
    // what is further off) and `flat`, which leaves the light out.
    function lay(g, dabs, color, o = {}) {
      const c = rgbOf(color), si = ((o.seed || 0) * 7919 + self.boil * 104729) | 0, turn = o.turn || 0, ct = Math.cos(turn), sn = Math.sin(turn), jv = o.jitter ?? 0.1;
      const lin = { ...o, linear: true }, a = c.map(v => Math.pow(v, 2.2)), dim = o.dim ?? 1;
      for (let i = 0; i < dabs.length; i++) {
        const d = dabs[i], r0 = ih(si + i * 3), r1 = ih(si + i * 3 + 1), r2 = ih(si + i * 3 + 2);
        const col = o.flat ? c : lit(a, d[5] * ct - d[6] * sn, d[5] * sn + d[6] * ct, lin), v = (1 + (r0 - 0.5) * 2 * jv) * dim, warm = (r1 - 0.5) * jv;
        const ang = d[2] + (r2 - 0.5) * 0.5, ca = Math.cos(ang), sa = Math.sin(ang), hl = d[3] * (0.85 + 0.3 * r1) / 2, hw = d[4] * (0.85 + 0.3 * r0) / 2;
        g.save();
        g.transform(ca * hl, sa * hl, -sa * hw, ca * hw, d[0] + (r1 - 0.5) * d[4] * 0.5, d[1] + (r2 - 0.5) * d[4] * 0.5);
        g.fillStyle = css(col[0] * v * (1 + warm), col[1] * v, col[2] * v * (1 - warm));
        g.fill(DAB[i % 6]);
        g.restore();
      }
    }
    // a closed shape filled flat, for the ground under a form's dabs
    function fill(g, pts, color) {
      g.fillStyle = Array.isArray(color) ? css(color[0], color[1], color[2]) : color;
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.closePath();
      g.fill();
    }
    // a crisp line through points, for the few touches that are drawn and not painted
    function line(g, pts, w, color) {
      g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.stroke();
    }
    function text(g, s, x, y, size, o = {}) {
      g.font = `${o.italic ? 'italic ' : ''}${o.weight || ''} ${size}px ${o.family || 'Baskerville, "Baskerville Old Face", Georgia, "Times New Roman", serif'}`;
      g.textAlign = o.align || 'left';
      g.textBaseline = o.baseline || 'alphabetic';
      g.fillStyle = o.color || '#efe6cf';
      g.fillText(s, x, y);
    }

    // ---------- the finish: a canvas weave, deep blue-brown blacks and a soft vignette ----------
    const varnish = (function () {
      const c = env.makeCanvas(Math.round(W * S), Math.round(H * S)), g = c.getContext('2d'), w = c.width, h = c.height, img = g.createImageData(w, h), d = img.data;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, weave = 0.985 + 0.03 * (Math.sin(x * 1.9 / U) * Math.sin(y * 1.9 / U) * 0.5 + 0.5);
        const vig = 1 - 0.45 * smooth(0.35, 0.95, Math.hypot((x / w - 0.5) * w / h, (y / h - 0.5) * 1.1));
        d[i] = d[i + 1] = d[i + 2] = weave * vig * 255; d[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      return c;
    })();
    function begin(g, color = '#0d0b0f') {
      g.setTransform(S, 0, 0, S, 0, 0);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      g.fillStyle = color;
      g.fillRect(0, 0, W, H);
    }
    function finish(g) {
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'screen';
      g.fillStyle = '#0d0b0f';
      g.fillRect(0, 0, varnish.width, varnish.height);
      g.globalCompositeOperation = 'multiply';
      g.drawImage(varnish, 0, 0);
      g.restore();
    }

    return Object.assign(self, { mk, sheet, painter, paint, put, stroke, lit, limb, patch, lay, fill, line, text, begin, finish });
  }
  return { create, hash, LOOK, ACCENTS };
});
