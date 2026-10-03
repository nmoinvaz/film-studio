// Charcoal: vine and compressed charcoal on toothy paper, drawn on a 2D canvas. Every mark goes into a
// density layer as black with alpha. Erasing is destination-out on that layer, so highlights are bare
// paper as with a real eraser. At the end of a frame the layer is pressed into the paper pixel by pixel.
// The tooth breaks up light and middle tones and leaves the darks rich. Drawing is in logical units
// (960 x 540 for a 16:9 film) scaled to the canvas, so the same film renders at any resolution.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Charcoal = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TAU = Math.PI * 2;
  const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, u) => a + (b - a) * u;
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };

  function create(env, o = {}) {
    const W = o.width || 960, H = o.height || 540, PW = env.width, PH = env.height, S = PW / W;
    const INK = o.ink || [20, 17, 15], PAPER = o.paper || [238, 233, 222];
    const TOOTH = o.tooth ?? 0.45;
    const mk = (w, h) => env.makeCanvas(Math.max(1, Math.round(w * S)), Math.max(1, Math.round(h * S)));
    const self = { W, H, S, boil: 0, still: false, hash, clamp, lerp, seg, smooth, TAU };

    // ---------- the paper: tooth, mottling, fibres and a soft vignette, made once ----------
    // value noise on an integer lattice, smoothly interpolated
    const vn = (x, y, s) => {
      const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      const h = (a, b) => hash(a * 157.31 + b * 311.7 + s * 71.9);
      const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      return lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v);
    };
    const tooth = new Float32Array(PW * PH), valley = new Float32Array(PW * PH), base = new Uint8ClampedArray(PW * PH * 3);
    (function () {
      let s = 11;
      const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      const k = S / 2;                                        // noise scales are set for a 1920-wide frame
      for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
        const i = y * PW + x;
        // a fine honeycomb-ish grain, a little stretched on the diagonal, and a coarser drift
        const f = vn((x + y * 0.35) / (1.9 * k), (y - x * 0.2) / (2.2 * k), 1), f2 = vn(x / (1.2 * k), y / (1.3 * k), 4);
        const m = vn(x / (7 * k), y / (7 * k), 2), r = rnd();
        tooth[i] = clamp(0.5 * f + 0.25 * f2 + 0.1 * m + 0.15 * r, 0, 1);
        const dx = x / PW - 0.5, dy = y / PH - 0.5, vig = Math.max(0, Math.hypot(dx * 1.05, dy) - 0.42) * 38;
        const mot = (vn(x / (140 * k), y / (140 * k), 3) - 0.5) * 7 + (r - 0.5) * 5 - vig;
        base[i * 3] = PAPER[0] + mot; base[i * 3 + 1] = PAPER[1] + mot; base[i * 3 + 2] = PAPER[2] + mot - 1;
      }
      // equalise the tooth, so each tone of charcoal catches on its own share of the grain
      const hist = new Float64Array(1025);
      for (let i = 0; i < tooth.length; i++) hist[Math.floor(tooth[i] * 1024)]++;
      for (let i = 1; i < 1025; i++) hist[i] += hist[i - 1];
      for (let i = 0; i < tooth.length; i++) {
        tooth[i] = hist[Math.floor(tooth[i] * 1024)] / tooth.length;
        valley[i] = smooth(seg(tooth[i], 0.8, 1));
      }
    })();

    // ---------- layers: density, scratch, colour ----------
    const D = env.makeCanvas(PW, PH), dg = D.getContext('2d');
    const X = env.makeCanvas(PW, PH), xg = X.getContext('2d');
    const C = env.makeCanvas(PW, PH), cg = C.getContext('2d');
    let colourUsed = false;
    self.g = dg;
    self.colour = () => { colourUsed = true; cg.setTransform(S, 0, 0, S, 0, 0); return cg; };

    const zoomOf = g => { const m = g.getTransform(); return Math.hypot(m.a, m.b); };
    const rgba = v => `rgba(0,0,0,${clamp(v, 0, 1).toFixed(3)})`;

    // ---------- curves ----------
    // a smooth curve through points (Catmull-Rom), jittered per boil unless the drawing holds still
    function path(pts, o = {}) {
      const p = new env.Path2D(), n = pts.length, j = o.jitter ?? 0.6, sd = (o.seed || 0) * 13.7 + (self.still || o.still ? 0 : self.boil * 91.3);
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
    // points along the same curve, for strokes whose width changes along their length
    function resample(pts, step = 3, closed = false) {
      const n = pts.length, out = [];
      if (n < 2) return pts.slice();
      const get = i => (closed ? pts[((i % n) + n) % n] : pts[clamp(i, 0, n - 1)]);
      for (let i = 0; i < (closed ? n : n - 1); i++) {
        const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
        const l = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), m = Math.max(1, Math.ceil(l / step));
        for (let k = 0; k < m; k++) {
          const u = k / m, u2 = u * u, u3 = u2 * u;
          const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (-a + 3 * b - 3 * c + d) * u3);
          out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
        }
      }
      if (!closed) out.push(pts[n - 1]);
      return out;
    }

    // ---------- marks ----------
    // cover a shape with bare paper, so it hides what was drawn behind it
    function cover(g, p) {
      g.save();
      g.globalCompositeOperation = 'destination-out';
      g.fillStyle = '#000';
      g.fill(p);
      g.restore();
    }
    // a soft edge round a filled shape: a few widening strokes, each fainter, like smudged charcoal
    // (a blur filter costs tens of milliseconds a shape, so live drawing feathers instead)
    function feather(g, p, v, soft, erasing) {
      g.save();
      if (erasing) g.globalCompositeOperation = 'destination-out';
      g.lineJoin = 'round';
      for (let i = 3; i >= 1; i--) {
        g.lineWidth = soft * 2 * i / 3;
        g.strokeStyle = rgba(v * 0.28);
        g.stroke(p);
      }
      g.restore();
    }
    // a flat tone of v (0 paper .. 1 black), soft-edged by o.soft units of smudge
    function tone(g, p, v, o = {}) {
      if (o.cover !== false) cover(g, p);
      if (v <= 0) return p;
      g.save();
      if (o.soft && self.still) g.filter = `blur(${(o.soft * zoomOf(g)).toFixed(2)}px)`;
      g.fillStyle = rgba(v);
      g.fill(p);
      g.restore();
      if (o.soft && !self.still) feather(g, p, v, o.soft);
      return p;
    }
    // a tone falling off from v0 at (x0, y0) to v1 at (x1, y1), for modelled forms and skies
    function grad(g, p, x0, y0, v0, x1, y1, v1, o = {}) {
      if (o.cover !== false) cover(g, p);
      const gr = g.createLinearGradient(x0, y0, x1, y1);
      gr.addColorStop(0, rgba(v0));
      gr.addColorStop(1, rgba(v1));
      g.save();
      if (o.soft && self.still) g.filter = `blur(${(o.soft * zoomOf(g)).toFixed(2)}px)`;
      g.fillStyle = gr;
      g.fill(p);
      g.restore();
    }
    // a soft round smudge of charcoal
    function smudge(g, x, y, rx, ry, v, o = {}) {
      if (!(rx > 0.01) || !(ry > 0.001) || !(v > 0)) return;
      g.save();
      g.translate(x, y);
      g.rotate(o.a || 0);
      g.scale(1, ry / rx);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
      gr.addColorStop(0, rgba(v));
      gr.addColorStop(o.core ?? 0.4, rgba(v * 0.8));
      gr.addColorStop(1, rgba(0));
      g.fillStyle = gr;
      g.beginPath();
      g.arc(0, 0, rx, 0, TAU);
      g.fill();
      g.restore();
    }
    // a charcoal stroke whose width swells and thins with pressure; w in units, o.a its darkness,
    // o.taper how much the ends thin, o.dry breaks the edge up like a stick dragged on its side
    function stroke(g, pts, w = 1.4, o = {}) {
      const sd = (o.seed || 0) * 7.3 + (self.still || o.still ? 0 : self.boil * 37.1), j = o.jitter ?? 0.5;
      const P0 = pts.map((q, i) => [q[0] + (hash(sd + i * 5.1) - 0.5) * j, q[1] + (hash(sd + i * 2.9 + 4) - 0.5) * j]);
      const P = resample(P0, o.step || 2.5, o.closed);
      const n = P.length;
      if (n < 2) return;
      const taper = o.taper ?? 0.7, L = [], R = [];
      for (let i = 0; i < n; i++) {
        const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)];
        const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
        const u = i / (n - 1), press = o.closed ? 1 : 1 - taper * Math.pow(Math.abs(2 * u - 1), 2.2);
        const ww = w * 0.5 * press * (0.8 + 0.4 * hash(sd + Math.floor(i / 3) * 1.7));
        L.push([P[i][0] + nx * ww, P[i][1] + ny * ww]);
        R.push([P[i][0] - nx * ww, P[i][1] - ny * ww]);
      }
      const poly = new env.Path2D();
      poly.moveTo(L[0][0], L[0][1]);
      for (let i = 1; i < n; i++) poly.lineTo(L[i][0], L[i][1]);
      for (let i = n - 1; i >= 0; i--) poly.lineTo(R[i][0], R[i][1]);
      poly.closePath();
      g.save();
      g.fillStyle = rgba(o.a ?? 0.88);
      g.fill(poly);
      // a faint dust halo either side, as charcoal powders off the stick
      if (o.halo !== 0) {
        g.lineJoin = 'round';
        g.lineCap = 'round';
        g.strokeStyle = rgba((o.a ?? 0.88) * (o.halo ?? 0.12));
        g.lineWidth = w * 1.9;
        const q = new env.Path2D();
        q.moveTo(P[0][0], P[0][1]);
        for (let i = 1; i < n; i++) q.lineTo(P[i][0], P[i][1]);
        g.stroke(q);
      }
      g.restore();
    }
    // several strokes at once: [[x0, y0, x1, y1, ...], ...]
    function strokes(g, list, w = 1, o = {}) {
      list.forEach((s, i) => {
        const pts = [];
        for (let k = 0; k + 1 < s.length; k += 2) pts.push([s[k], s[k + 1]]);
        stroke(g, pts, w, { ...o, seed: (o.seed || 0) + i * 3.1, halo: o.halo ?? 0 });
      });
    }
    // a broad stroke with the side of the stick: a band of fine streaks along the path, each with its
    // own darkness, so the band is fibrous and uneven like real charcoal dragged across paper
    function sweep(g, pts, w, v, o = {}) {
      const sd = (o.seed || 0) * 5.3 + (self.still || o.still ? 0 : self.boil * 17.9);
      const P = resample(pts, o.step || 4), n = P.length;
      if (n < 2) return;
      const N = [];
      for (let i = 0; i < n; i++) {
        const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
        N.push([-dy / l, dx / l]);
      }
      const k = o.streaks || Math.max(3, Math.round(w / 1.6));
      g.save();
      g.lineCap = 'round';
      g.lineJoin = 'round';
      for (let s = 0; s < k; s++) {
        const off = (s / (k - 1 || 1) - 0.5) * w, dv = v * (0.45 + 0.9 * hash(sd + s * 3.7)), lw = (w / k) * (1 + 1.2 * hash(sd + s * 6.1));
        // each streak starts and ends a little differently, as the stick lands and lifts
        const i0 = Math.floor(hash(sd + s * 1.9) * n * 0.15), i1 = n - Math.floor(hash(sd + s * 2.3) * n * 0.15);
        g.strokeStyle = rgba(dv);
        g.lineWidth = lw;
        g.beginPath();
        for (let i = i0; i < i1; i++) {
          const wob = (hash(sd + s * 9.1 + i * 0.37) - 0.5) * 0.35 * (w / k);
          const x = P[i][0] + N[i][0] * (off + wob), y = P[i][1] + N[i][1] * (off + wob);
          if (i === i0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      }
      g.restore();
    }
    // shading a large area with side strokes inside a shape; v the darkness, a the stroke angle in
    // radians, gap the spacing of the strokes in units, o.w their width
    function hatch(g, p, v, a = -0.35, gap = 9, o = {}) {
      const b = o.box || [0, 0, W, H];
      g.save();
      g.clip(p);
      const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, R = Math.hypot(b[2] - b[0], b[3] - b[1]) / 2 + 10;
      const sd = (o.seed || 0) * 3.7 + (self.still || o.still ? 0 : self.boil * 11.3);
      for (let k = -R, i = 0; k < R; k += gap * (0.7 + 0.6 * hash(sd + i * 8.3)), i++) {
        const aa = a + (hash(sd + i * 5.9) - 0.5) * 0.12, ca = Math.cos(aa), sa = Math.sin(aa);
        const len = R * (0.35 + 0.5 * hash(sd + i * 1.3)), off = (hash(sd + i * 2.7) - 0.5) * R * 1.2;
        const x = cx - sa * k + ca * off, y = cy + ca * k + sa * off, bow = (hash(sd + i * 4.4) - 0.5) * len * 0.08;
        sweep(g, [[x - ca * len, y - sa * len], [x - sa * bow, y + ca * bow], [x + ca * len, y + sa * len]],
          (o.w || gap * 0.9) * (0.7 + 0.6 * hash(sd + i * 4.1)), v * 0.45, { seed: sd + i, still: true, streaks: o.streaks });
      }
      g.restore();
    }
    // the eraser: lift charcoal off inside a shape, fully (amount 1) or leaving a grey ghost
    function erase(g, p, amount = 1, o = {}) {
      g.save();
      g.globalCompositeOperation = 'destination-out';
      if (o.soft && self.still) g.filter = `blur(${(o.soft * zoomOf(g)).toFixed(2)}px)`;
      g.fillStyle = rgba(amount);
      g.fill(p);
      g.restore();
      if (o.soft && !self.still) feather(g, p, amount, o.soft, true);
    }
    // an eraser drag, as a putty rubber lifts a streaky band through a drawing
    function rub(g, pts, w = 6, amount = 0.9, o = {}) {
      g.save();
      g.globalCompositeOperation = 'destination-out';
      // a broad soft pass, then streaks where the rubber bites harder
      g.globalAlpha = 0.55;
      sweep(g, pts, w * 1.15, amount, { ...o, streaks: 4, seed: (o.seed || 0) + 11 });
      g.globalAlpha = 1;
      sweep(g, pts, w * 0.85, amount * 0.8, { ...o, streaks: o.streaks || Math.max(5, Math.round(w / 2)) });
      g.restore();
      // the charcoal it picked up, smeared at the end of the stroke
      if (o.smear !== 0 && pts.length > 1) {
        const e = pts[pts.length - 1];
        smudge(g, e[0], e[1], w * 0.9, w * 0.45, 0.12 * amount);
      }
    }
    // light: charcoal lifted in a soft round glow
    function glow(g, x, y, r, amount = 1, o = {}) {
      if (!(r > 0.01) || !(amount > 0)) return;
      g.save();
      g.globalCompositeOperation = 'destination-out';
      g.translate(x, y);
      g.scale(1, o.squash || 1);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
      gr.addColorStop(0, rgba(amount));
      gr.addColorStop(o.core ?? 0.25, rgba(amount * 0.9));
      gr.addColorStop(1, rgba(0));
      g.fillStyle = gr;
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.fill();
      g.restore();
    }
    // a closed shape filled with a tone and drawn round with a charcoal line
    // a sketched outline: sharp shapes get one stroke per edge, overshooting the corners a little as a
    // quick hand does; curved ones a closed stroke; both with a fainter searching pass beside the line
    function outline(g, pts, w, o = {}) {
      const a = o.la ?? 0.85, sd = o.seed || 0, n = pts.length;
      if (o.sharp) {
        for (let i = 0; i < (o.open ? n - 1 : n); i++) {
          const p0 = pts[i], p1 = pts[(i + 1) % n], dx = p1[0] - p0[0], dy = p1[1] - p0[1], l = Math.hypot(dx, dy) || 1;
          const ov = Math.min(o.over ?? 3, l * 0.15), ux = dx / l * ov, uy = dy / l * ov;
          stroke(g, [[p0[0] - ux * hash(sd + i), p0[1] - uy * hash(sd + i)], [p1[0] + ux * hash(sd + i * 2.3), p1[1] + uy * hash(sd + i * 2.3)]], w, { a, seed: sd + i, taper: 0.35, halo: 0, still: o.still, jitter: o.jitter ?? 0.6 });
          if (o.search !== 0 && l > 12) stroke(g, [p0, p1], w * 0.7, { a: a * 0.3, seed: sd + i + 50, taper: 0.5, halo: 0, still: o.still, jitter: (o.jitter ?? 0.6) * 3 });
        }
      } else {
        stroke(g, pts, w, { closed: !o.open, a, seed: sd, jitter: o.jitter ?? 0.6, halo: o.halo ?? 0.08, still: o.still });
        if (o.search !== 0) stroke(g, pts, w * 0.7, { closed: !o.open, a: a * 0.28, seed: sd + 50, jitter: (o.jitter ?? 0.6) * 3.5, halo: 0, still: o.still });
      }
    }
    function shape(g, pts, v, o = {}) {
      const p = path(pts, { closed: true, ...o });
      tone(g, p, v, o);
      if (o.line !== 0) outline(g, pts, o.line || 1.2, o);
      return p;
    }
    function rectPts(x, y, w, h) { return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]; }
    function box(g, x, y, w, h, v, o = {}) {
      const p = path(rectPts(x, y, w, h), { closed: true, sharp: true, jitter: 0.5, ...o });
      tone(g, p, v, o);
      if (o.line !== 0) outline(g, rectPts(x, y, w, h), o.line || 1.1, { la: 0.8, ...o, sharp: true });
      return p;
    }
    // the worked-over look of a sheet that has been drawn on and rubbed out many times: faint smears of
    // charcoal and paler streaks where an eraser has passed, drawn once per seed
    const residues = new Map();
    function residue(g, seed = 1, amount = 1) {
      let L = residues.get(seed);
      if (!L) {
        L = layer(W, H, rg => {
          for (let i = 0; i < 10; i++) smudge(rg, hash(seed + i * 9.1) * W, hash(seed + i * 4.4) * H, 60 + hash(seed + i) * 140, 30 + hash(seed + i * 2) * 60, 0.06, { a: (hash(seed + i * 5) - 0.5) * 0.6 });
          for (let i = 0; i < 5; i++) {
            const x = hash(seed + i * 3.1) * W, y = hash(seed + i * 5.7) * H, a = (hash(seed + i * 7.3) - 0.5) * 0.5, l = 60 + hash(seed + i) * 160;
            sweep(rg, [[x - Math.cos(a) * l, y - Math.sin(a) * l], [x, y + 4], [x + Math.cos(a) * l, y + Math.sin(a) * l]], 18 + hash(seed + i * 2) * 30, 0.045, { seed: seed + i, still: true });
          }
          for (let i = 0; i < 4; i++) {
            const x = hash(seed + i * 8.1) * W, y = hash(seed + i * 2.7) * H, a = hash(seed + i * 1.3) * TAU, l = 30 + hash(seed + i * 6) * 90;
            stroke(rg, [[x, y], [x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5 + 6], [x + Math.cos(a) * l, y + Math.sin(a) * l]], 1.2, { a: 0.07, still: true, halo: 0 });
          }
        });
        residues.set(seed, L);
      }
      sprite(g, L, 0, 0, W, H, { cover: false, alpha: amount });
    }
    function circle(x, y, r, n = 16, wob = 0, seed = 0) {
      const pts = [];
      for (let i = 0; i < n; i++) { const a = i / n * TAU, rr = r * (1 + wob * (hash(seed + x * 3 + y * 7 + i) - 0.5)); pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]); }
      return pts;
    }
    function line(g, pts, w = 1.2, o = {}) { stroke(g, pts, w, o); }

    // ---------- offscreen drawings ----------
    // a drawing on its own sheet, in logical units; with cover it also keeps a silhouette, so the
    // drawing hides what is behind it when placed
    function layer(w, h, draw, o = {}) {
      const r = o.res || 1, c = env.makeCanvas(Math.max(1, Math.round(w * S * r)), Math.max(1, Math.round(h * S * r))), g = c.getContext('2d');
      g.setTransform(S * r, 0, 0, S * r, 0, 0);
      const was = self.still;
      self.still = true;
      draw(g);
      self.still = was;
      let cov = null;
      if (o.cover) {
        // anything with charcoal on it, grown a little and filled solid, is the silhouette
        cov = env.makeCanvas(c.width, c.height);
        const kg = cov.getContext('2d');
        kg.filter = `blur(${(1.2 * S * r).toFixed(1)}px)`;
        kg.drawImage(c, 0, 0);
        kg.filter = 'none';
        const im = kg.getImageData(0, 0, c.width, c.height), d = im.data;
        for (let i = 3; i < d.length; i += 4) d[i] = d[i] > 70 ? 255 : 0;
        kg.putImageData(im, 0, 0);
        if (o.fill) { kg.setTransform(S * r, 0, 0, S * r, 0, 0); kg.fillStyle = '#000'; o.fill(kg); }
      }
      return { canvas: c, cover: cov, w, h };
    }
    function sprite(g, L, x, y, w = L.w, h = L.h, o = {}) {
      g.save();
      if (L.cover && o.cover !== false) {
        g.globalCompositeOperation = 'destination-out';
        g.drawImage(L.cover, x, y, w, h);
        g.globalCompositeOperation = 'source-over';
      }
      if (o.alpha != null) g.globalAlpha = o.alpha;
      g.drawImage(L.canvas, x, y, w, h);
      g.restore();
    }
    // Press a sheet made by layer into the paper's tooth once, so that a film which composes its own frame can
    // set it down as a finished picture instead of pressing every frame. Where the sheet covers, o.paper is laid
    // under the charcoal, and the rest stays see-through. from and to (0..1) press only that share of its
    // height, for work spread over several frames. Gives the pressed canvas, kept as L.baked.
    function bake(L, from = 0, to = 1, o = {}) {
      const c = L.canvas, w = c.width, h = c.height, y0 = Math.round(from * h), n = Math.round(to * h) - y0;
      if (!L.baked) L.baked = env.makeCanvas(w, h);
      if (n <= 0) return L.baked;
      const d = c.getContext('2d').getImageData(0, y0, w, n).data, k = L.cover ? L.cover.getContext('2d').getImageData(0, y0, w, n).data : null;
      const bg = L.baked.getContext('2d'), im = bg.createImageData(w, n), q = im.data, pap = o.paper || PAPER;
      for (let y = 0, p = 0; y < n; y++) {
        const row = ((y + y0) % PH) * PW;
        for (let x = 0; x < w; x++, p += 4) {
          const a = d[p + 3] / 255, cov = k ? k[p + 3] : 0;
          if (!a && !cov) continue;
          const a2 = a * (1 - valley[row + x % PW] * TOOTH * (1 - a * a * a));
          if (cov) { q[p] = pap[0] * (1 - a2) + INK[0] * a2; q[p + 1] = pap[1] * (1 - a2) + INK[1] * a2; q[p + 2] = pap[2] * (1 - a2) + INK[2] * a2; q[p + 3] = Math.max(cov, a2 * 255); }
          else { q[p] = INK[0]; q[p + 1] = INK[1]; q[p + 2] = INK[2]; q[p + 3] = a2 * 255; }
        }
      }
      bg.putImageData(im, 0, y0);
      return L.baked;
    }
    // draw something faintly: into a scratch sheet first, then onto the drawing at a given strength,
    // softened, as the trace an eraser leaves of what was there before
    function ghost(g, amount, draw, o = {}) {
      if (amount <= 0.003) return;
      xg.setTransform(1, 0, 0, 1, 0, 0);
      xg.clearRect(0, 0, PW, PH);
      xg.setTransform(g.getTransform());
      draw(xg);
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = amount;
      if (o.soft) g.filter = `blur(${(o.soft * S).toFixed(2)}px)`;
      if (o.dx || o.dy) g.translate((o.dx || 0) * S, (o.dy || 0) * S);
      g.drawImage(X, 0, 0);
      g.restore();
    }
    function text(g, s, x, y, size, o = {}) {
      g.save();
      g.font = `${o.italic ? 'italic ' : ''}${o.weight || ''} ${size}px ${o.family || '"Bradley Hand", "Segoe Print", "Comic Neue", cursive'}`;
      g.textAlign = o.align || 'left';
      g.textBaseline = o.baseline || 'alphabetic';
      g.fillStyle = rgba(o.a ?? 0.9);
      if (o.soft && self.still) g.filter = `blur(${(o.soft * zoomOf(g)).toFixed(2)}px)`;
      g.fillText(s, x, y);
      g.restore();
    }

    // ---------- the frame ----------
    function begin(t, boilFps = 6) {
      self.boil = Math.floor(t * boilFps);
      dg.setTransform(1, 0, 0, 1, 0, 0);
      dg.globalCompositeOperation = 'source-over';
      dg.globalAlpha = 1;
      dg.filter = 'none';
      dg.clearRect(0, 0, PW, PH);
      dg.setTransform(S, 0, 0, S, 0, 0);
      if (colourUsed) { cg.setTransform(1, 0, 0, 1, 0, 0); cg.clearRect(0, 0, PW, PH); colourUsed = false; }
      return dg;
    }
    // press the charcoal into the paper and write the frame; o.dust adds a soft halo of loose powder,
    // o.fade (0..1) lightens the whole drawing towards bare paper, and o.paper is a canvas the size of the
    // frame to draw on instead of the plain sheet, like a printed ledger page, with the sheet's mottling kept.
    // o.over writes only the charcoal, laid over what the film has drawn on out already and see-through where the
    // paper is bare. o.region ([x, y, w, h] in units) limits that to the part of the frame that moved, and o.solid
    // lays o.paper under any charcoal darker than it (0..1), so a toned figure hides what is behind it.
    let img = null, lay = null, layImg = null;
    function finish(out, o = {}) {
      if (o.over) {
        const R = o.region || [0, 0, W, H], x0 = clamp(Math.floor(R[0] * S), 0, PW), y0 = clamp(Math.floor(R[1] * S), 0, PH);
        const w = clamp(Math.ceil((R[0] + R[2]) * S), 0, PW) - x0, h = clamp(Math.ceil((R[1] + R[3]) * S), 0, PH) - y0;
        if (w <= 0 || h <= 0) return;
        if (!lay || lay.width !== w || lay.height !== h) { lay = env.makeCanvas(w, h); layImg = lay.getContext('2d').createImageData(w, h); }
        const d = dg.getImageData(x0, y0, w, h).data, q = layImg.data, fade = 1 - (o.fade || 0), solid = o.solid ?? 2, pap = o.paper || PAPER;
        for (let y = 0, p = 0; y < h; y++) {
          const row = (y + y0) * PW + x0;
          for (let x = 0; x < w; x++, p += 4) {
            const a = d[p + 3] / 255 * fade;
            if (!a) { q[p + 3] = 0; continue; }
            const a2 = a * (1 - valley[row + x] * TOOTH * (1 - a * a * a));
            if (a > solid) { q[p] = pap[0] * (1 - a2) + INK[0] * a2; q[p + 1] = pap[1] * (1 - a2) + INK[1] * a2; q[p + 2] = pap[2] * (1 - a2) + INK[2] * a2; q[p + 3] = 255; }
            else { q[p] = INK[0]; q[p + 1] = INK[1]; q[p + 2] = INK[2]; q[p + 3] = a2 * 255; }
          }
        }
        lay.getContext('2d').putImageData(layImg, 0, 0);
        out.save();
        out.setTransform(1, 0, 0, 1, 0, 0);
        out.drawImage(lay, x0, y0);
        out.restore();
        return;
      }
      if (o.dust !== 0) {
        xg.setTransform(1, 0, 0, 1, 0, 0);
        xg.clearRect(0, 0, PW, PH);
        xg.filter = `blur(${(1.6 * S).toFixed(1)}px)`;
        xg.globalAlpha = o.dust ?? 0.5;
        xg.drawImage(D, 0, 0);
        xg.filter = 'none';
        xg.globalAlpha = 1;
        dg.setTransform(1, 0, 0, 1, 0, 0);
        dg.globalCompositeOperation = 'destination-over';
        dg.drawImage(X, 0, 0);
        dg.globalCompositeOperation = 'source-over';
      }
      const d = dg.getImageData(0, 0, PW, PH).data;
      const col = colourUsed ? cg.getImageData(0, 0, PW, PH).data : null;
      const pp = o.paper ? o.paper.getContext('2d').getImageData(0, 0, PW, PH).data : null;
      if (!img) img = out.createImageData(PW, PH);
      const q = img.data, fade = 1 - (o.fade || 0), IR = INK[0], IG = INK[1], IB = INK[2];
      for (let i = 0, p = 0, b = 0; i < tooth.length; i++, p += 4, b += 3) {
        let r = base[b], gg = base[b + 1], bb = base[b + 2];
        if (pp) { const m = gg - PAPER[1]; r = pp[p] + m; gg = pp[p + 1] + m; bb = pp[p + 2] + m; }
        if (col && col[p + 3]) {
          const ca = col[p + 3] / 255 * (1 - 0.35 * tooth[i]) * fade;
          r = r * (1 - ca) + col[p] * ca; gg = gg * (1 - ca) + col[p + 1] * ca; bb = bb * (1 - ca) + col[p + 2] * ca;
        }
        const a = d[p + 3] / 255 * fade;
        if (a > 0) {
          // charcoal skips the valleys of the tooth, less so the harder it is pressed in
          const a2 = a * (1 - valley[i] * TOOTH * (1 - a * a * a));
          r = r * (1 - a2) + IR * a2; gg = gg * (1 - a2) + IG * a2; bb = bb * (1 - a2) + IB * a2;
        }
        q[p] = r; q[p + 1] = gg; q[p + 2] = bb; q[p + 3] = 255;
      }
      out.putImageData(img, 0, 0);
    }

    return Object.assign(self, { mk, path, resample, cover, feather, outline, residue, tone, grad, smudge, stroke, strokes, sweep, hatch, erase, rub, glow, shape, box, rectPts, circle, line, layer, sprite, bake, ghost, text, begin, finish, zoomOf });
  }
  return { create, hash };
});
