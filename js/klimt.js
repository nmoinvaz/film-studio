// Klimt: gold leaf, ornament and flowers on a 2D canvas, in the manner of Gustav Klimt's golden period and
// his garden paintings. Everything is drawn in logical units (960 x 540) and scaled to the canvas.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Klimt = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TAU = Math.PI * 2;
  const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, u) => a + (b - a) * u;
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  const C = {
    gold: '#c9a13b', goldLight: '#e3c46a', goldPale: '#f1dc93', goldDeep: '#9a7426', bronze: '#6a4b1d', umber: '#4a3620',
    ink: '#1e1712', black: '#15110e', white: '#f3eee2', silver: '#bdb8ac', grey: '#7d776c',
    red: '#a8322d', coral: '#d8674d', rose: '#e6a3a0', pink: '#f0c4bd', blue: '#3a5a92', lapis: '#23386a', sky: '#8fb0cf',
    teal: '#3e7a70', green: '#5f8740', leaf: '#3c5d2a', moss: '#2a4220', violet: '#7a5a93', lilac: '#b59ac9',
    yellow: '#e8c33a', orange: '#d9892e', cream: '#efe2c2', skin: '#f1d3b8', skinShade: '#d9a98a',
  };

  function create(env, o = {}) {
    const W = o.width || 960, H = o.height || 540, S = env.width / W;
    const mk = (w, h) => env.makeCanvas(Math.max(1, Math.round(w * S)), Math.max(1, Math.round(h * S)));
    const self = { W, H, S, C, TAU, hash, clamp, lerp, seg, smooth };

    // an offscreen drawing in logical units
    function layer(w, h, draw) { const c = mk(w, h), g = c.getContext('2d'); g.scale(S, S); draw(g, w, h); return { canvas: c, w, h }; }
    function sprite(g, L, x, y, w = L.w, h = L.h) { g.drawImage(L.canvas, x, y, w, h); }
    const P = pts => { const p = new env.Path2D(); pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; };
    // a smooth closed curve through points
    function blob(pts) {
      const p = new env.Path2D(), n = pts.length, q = i => pts[((i % n) + n) % n];
      p.moveTo(pts[0][0], pts[0][1]);
      for (let i = 0; i < n; i++) {
        const p0 = q(i - 1), p1 = q(i), p2 = q(i + 1), p3 = q(i + 2);
        p.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
      }
      p.closePath();
      return p;
    }
    const ring = (x, y, rx, ry = rx, n = 28) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * TAU) * rx, y + Math.sin(i / n * TAU) * ry]);

    // ---------- gold leaf: sheets laid in rows with visible seams, mottled, flecked with dust ----------
    // kind 'leaf' is bright burnished gold; 'dust' is the dark olive-brown speckled ground of The Kiss
    function goldGround(w, h, kind = 'leaf', seed = 1) {
      return layer(w, h, g => {
        const dust = kind === 'dust';
        const base = g.createLinearGradient(0, 0, w * 0.3, h);
        if (dust) { base.addColorStop(0, '#6e5a2c'); base.addColorStop(0.5, '#7d6630'); base.addColorStop(1, '#5c4a24'); }
        else { base.addColorStop(0, '#d2ab45'); base.addColorStop(0.5, '#c49a36'); base.addColorStop(1, '#b28a2e'); }
        g.fillStyle = base;
        g.fillRect(0, 0, w, h);
        // sheets of leaf, each a slightly different tone
        // sheets of leaf laid slightly askew, each a little different in tone, with faint seams
        const sz = dust ? 70 : 42;
        for (let y = -sz; y < h + sz; y += sz * 0.92) for (let x = -sz; x < w + sz; x += sz * 0.9) {
          const k = hash(x * 0.37 + y * 1.13 + seed), ox = (hash(Math.floor(y) * 0.1 + seed) - 0.5) * sz;
          const l = dust ? 24 + k * 8 : 46 + k * 12;
          g.save();
          g.translate(x + ox, y);
          g.rotate((k - 0.5) * 0.06);
          g.fillStyle = `hsla(${dust ? 44 : 43 + k * 4}, ${dust ? 38 : 60}%, ${l}%, 0.28)`;
          g.fillRect(0, 0, sz, sz);
          if (k > 0.55) { g.strokeStyle = dust ? 'rgba(40,28,10,0.12)' : 'rgba(110,76,24,0.14)'; g.lineWidth = 0.5; g.strokeRect(0, 0, sz, sz); }
          g.restore();
        }
        // mottling: broad soft blotches
        for (let i = 0; i < 90; i++) {
          const x = hash(i * 3.1 + seed) * w, y = hash(i * 5.7 + seed) * h, r = 20 + hash(i * 7.3) * 70;
          const gr = g.createRadialGradient(x, y, 0, x, y, r), light = hash(i * 1.7) > 0.5;
          gr.addColorStop(0, dust ? (light ? 'rgba(160,130,60,0.18)' : 'rgba(30,20,8,0.2)') : (light ? 'rgba(255,236,160,0.2)' : 'rgba(120,80,20,0.16)'));
          gr.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = gr;
          g.fillRect(x - r, y - r, 2 * r, 2 * r);
        }
        // dust: flecks of bright gold and dark specks
        const n = dust ? 5200 : 2600;
        for (let i = 0; i < n; i++) {
          const x = hash(i * 1.91 + seed * 3) * w, y = hash(i * 2.37 + seed * 7) * h, v = hash(i * 4.13), r = dust ? 0.4 + v * 1.4 : 0.3 + v * 0.7;
          g.fillStyle = dust ? (v > 0.35 ? `rgba(${230 + v * 25},${190 + v * 40},${80 + v * 60},${0.5 + v * 0.5})` : 'rgba(20,14,6,0.5)')
            : (v > 0.6 ? 'rgba(255,240,180,0.7)' : 'rgba(90,60,18,0.45)');
          g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
        }
      });
    }

    // ---------- ornament ----------
    // a flat spiral stroke: turns, radius, and which way it winds
    function spiral(g, x, y, r, turns = 3, color = C.goldDeep, w = 1.4, dir = 1, a0 = 0) {
      g.strokeStyle = color;
      g.lineWidth = w;
      g.lineCap = 'round';
      g.beginPath();
      const n = Math.ceil(turns * 28);
      for (let i = 0; i <= n; i++) { const u = i / n, a = a0 + dir * u * turns * TAU, rr = r * u; const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr; i ? g.lineTo(px, py) : g.moveTo(px, py); }
      g.stroke();
    }
    // the man's robe in The Kiss: black, white and silver rectangles, mostly upright, on gold
    function rectangles(g, path, box, seed = 1, o = {}) {
      g.save();
      g.clip(path);
      const [x0, y0, x1, y1] = box;
      g.fillStyle = o.ground || C.gold;
      g.fillRect(x0, y0, x1 - x0, y1 - y0);
      for (let i = 0; i < 70; i++) { const x = x0 + hash(i * 3.3 + seed) * (x1 - x0), y = y0 + hash(i * 1.7 + seed) * (y1 - y0), r = 3 + hash(i * 9.1) * 7; spiral(g, x, y, r, 2.5, C.goldDeep, 0.7, i % 2 ? 1 : -1, i); }
      const dark = o.ground === C.black, cols = dark ? [C.gold, C.goldLight, C.silver, C.white, C.gold] : [C.black, C.black, C.white, C.silver, C.grey, C.black, C.white];
      let k = 0;
      for (let y = y0; y < y1; y += 22) for (let x = x0 + ((y / 22) % 2) * 9; x < x1; x += 20 + hash(k * 1.3) * 10, k++) {
        if (hash(k * 5.9 + seed) < 0.3) continue;
        const up = hash(k * 2.1) > 0.25, w = up ? 7 + hash(k * 3.7) * 7 : 14 + hash(k * 3.7) * 8, h = up ? 16 + hash(k * 4.1) * 12 : 7 + hash(k * 4.1) * 6;
        const cx = x + (hash(k * 6.1) - 0.5) * 6, cy = y + (hash(k * 7.9) - 0.5) * 6, col = cols[Math.floor(hash(k * 8.3 + seed) * cols.length)];
        g.fillStyle = col;
        g.fillRect(cx - w / 2, cy - h / 2, w, h);
        // some rectangles carry a smaller one inside, or a row of dots
        if (hash(k * 11.7) > 0.55) { g.fillStyle = col === C.black ? C.silver : C.black; g.fillRect(cx - w / 4, cy - h / 4, w / 2, h / 2); }
        g.strokeStyle = C.ink;
        g.lineWidth = 0.4;
        g.strokeRect(cx - w / 2, cy - h / 2, w, h);
      }
      g.restore();
    }
    // the woman's robe: rosettes of concentric colour, ovals and little flowers on gold
    function rosettes(g, path, box, seed = 1, o = {}) {
      g.save();
      g.clip(path);
      const [x0, y0, x1, y1] = box;
      g.fillStyle = o.ground || C.goldLight;
      g.fillRect(x0, y0, x1 - x0, y1 - y0);
      const sets = [[C.red, C.goldPale, C.lapis], [C.lapis, C.white, C.red], [C.teal, C.goldPale, C.violet], [C.violet, C.pink, C.gold], [C.coral, C.cream, C.leaf]];
      for (let i = 0; i < 90; i++) {
        const x = x0 + hash(i * 3.3 + seed) * (x1 - x0), y = y0 + hash(i * 1.7 + seed) * (y1 - y0), r = 4 + hash(i * 9.1) * 9, cs = sets[i % sets.length];
        cs.forEach((c, j) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r * (1 - j * 0.3), 0, TAU); g.fill(); });
        g.strokeStyle = C.ink; g.lineWidth = 0.4; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
      }
      for (let i = 0; i < 60; i++) { const x = x0 + hash(i * 4.9 + seed) * (x1 - x0), y = y0 + hash(i * 6.1 + seed) * (y1 - y0); flower(g, x, y, 3.2, [C.white, C.pink, C.coral][i % 3], C.yellow); }
      g.restore();
    }
    // a five-petal flower seen from the front
    function flower(g, x, y, r, petal, center, n = 5, a0 = 0) {
      g.fillStyle = petal;
      for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.55, r * 0.38, a, 0, TAU); g.fill(); }
      g.fillStyle = center;
      g.beginPath(); g.arc(x, y, r * 0.32, 0, TAU); g.fill();
    }
    // Klimt's garden meadow: a dense ground of green dabs strewn with small bright flowers
    function meadow(w, h, seed = 3, o = {}) {
      return layer(w, h, g => {
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#34512a'); gr.addColorStop(1, '#223a1c');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < w * h / 18; i++) {
          const x = hash(i * 1.37 + seed) * w, y = hash(i * 2.91 + seed) * h, v = hash(i * 3.3);
          g.fillStyle = [C.leaf, C.green, C.moss, '#6f9a4a', '#48703a'][Math.floor(v * 5)];
          g.beginPath(); g.ellipse(x, y, 1.2 + v * 1.8, 2 + v * 3, (hash(i) - 0.5) * 0.8, 0, TAU); g.fill();
        }
        const petals = o.petals || [C.white, C.red, C.lapis, C.yellow, C.pink, C.violet, C.coral, C.sky, C.white, C.orange];
        const count = o.count || w * h / 60;
        for (let i = 0; i < count; i++) {
          const x = hash(i * 5.13 + seed) * w, y = hash(i * 7.71 + seed) * h, depth = y / h, r = (1.6 + hash(i * 9.3) * 2.4) * (0.6 + 0.8 * depth);
          flower(g, x, y, r, petals[Math.floor(hash(i * 11.1) * petals.length)], hash(i * 2.2) > 0.5 ? C.yellow : C.orange, 5, hash(i) * TAU);
        }
      });
    }
    // a sunflower with a patterned face, on a stem with heart-shaped leaves
    function sunflower(g, x, y, r, stemLen, turn = 0, open = 1) {
      g.strokeStyle = C.leaf; g.lineWidth = r * 0.14; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + turn * r, y + stemLen * 0.5, x + turn * r * 0.4, y + stemLen); g.stroke();
      for (const [u, s] of [[0.35, -1], [0.62, 1]]) {
        const lx = x + turn * r * u, ly = y + stemLen * u;
        g.fillStyle = C.green;
        g.beginPath(); g.moveTo(lx, ly); g.bezierCurveTo(lx + s * r * 1.2, ly - r * 0.9, lx + s * r * 1.9, ly + r * 0.3, lx + s * r * 1.1, ly + r * 0.9); g.bezierCurveTo(lx + s * r * 0.6, ly + r * 0.6, lx + s * r * 0.2, ly + r * 0.3, lx, ly); g.fill();
        g.strokeStyle = C.moss; g.lineWidth = 0.6; g.stroke();
      }
      const n = 22, R = r * open;
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU + turn * 0.2;
        g.fillStyle = i % 2 ? C.yellow : C.orange;
        g.beginPath(); g.ellipse(x + Math.cos(a) * R * 0.78, y + Math.sin(a) * R * 0.78, R * 0.42, R * 0.13, a, 0, TAU); g.fill();
      }
      g.fillStyle = C.umber; g.beginPath(); g.arc(x, y, R * 0.5, 0, TAU); g.fill();
      for (let i = 0; i < 40; i++) { const a = i * 2.4, d = Math.sqrt(i / 40) * R * 0.45; g.fillStyle = i % 3 ? C.goldDeep : C.gold; g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, R * 0.045, 0, TAU); g.fill(); }
    }

    // ---------- the gardener's straw hat, as a woven gold halo ----------
    // (x, y) is the middle of the hatband; the brim is a wide ellipse behind the head
    function hatBrim(g, x, y, rx, ry) {
      g.save();
      g.fillStyle = C.goldDeep;
      g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill();
      // concentric rings of plaited straw, alternately light and dark
      for (let k = 0; k < 9; k++) {
        const u = 1 - k / 9;
        g.strokeStyle = k % 2 ? C.goldLight : C.gold;
        g.lineWidth = ry / 9 * 0.9;
        g.beginPath(); g.ellipse(x, y, rx * u, ry * u, 0, 0, TAU); g.stroke();
        // the weave: short diagonal ticks round each ring
        const n = Math.round(60 * u + 12);
        g.strokeStyle = C.bronze; g.lineWidth = 0.6;
        g.beginPath();
        for (let i = 0; i < n; i++) {
          const a = i / n * TAU + k * 0.2, px = x + Math.cos(a) * rx * u, py = y + Math.sin(a) * ry * u, t = k % 2 ? 1 : -1;
          g.moveTo(px - Math.sin(a) * 2 * t, py - 1.5); g.lineTo(px + Math.sin(a) * 2 * t, py + 1.5);
        }
        g.stroke();
      }
      // a ring of small spiral rosettes near the rim, and the rim itself
      for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, px = x + Math.cos(a) * rx * 0.93, py = y + Math.sin(a) * ry * 0.93; g.fillStyle = C.goldPale; g.beginPath(); g.arc(px, py, 4, 0, TAU); g.fill(); spiral(g, px, py, 3.6, 2, C.bronze, 0.7, 1, i); }
      g.strokeStyle = C.umber; g.lineWidth = 2;
      g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.stroke();
      g.restore();
    }
    // the crown: a rounded woven dome, plaited in chevrons, with an open lattice near the top
    function hatCrown(g, x, y, w, h) {
      const path = new env.Path2D();
      path.moveTo(x - w / 2, y);
      path.bezierCurveTo(x - w * 0.52, y - h * 0.7, x - w * 0.36, y - h, x, y - h);
      path.bezierCurveTo(x + w * 0.36, y - h, x + w * 0.52, y - h * 0.7, x + w / 2, y);
      path.closePath();
      g.save();
      const cg = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
      cg.addColorStop(0, C.goldDeep); cg.addColorStop(0.35, C.goldLight); cg.addColorStop(1, C.gold);
      g.fillStyle = cg; g.fill(path);
      g.clip(path);
      // rows of plaited chevrons
      const rows = 7, rh = h / rows;
      g.strokeStyle = C.bronze; g.lineWidth = 0.8;
      for (let r = 0; r < rows; r++) {
        const yy = y - h + (r + 0.5) * rh, open = r === 1 || r === 2;
        for (let c = -8; c <= 8; c++) {
          const cx = x + c * w / 11 + (r % 2) * w / 22;
          if (open && (c + r) % 2 === 0) { g.fillStyle = C.umber; g.beginPath(); g.moveTo(cx, yy - rh * 0.42); g.lineTo(cx + w / 30, yy); g.lineTo(cx, yy + rh * 0.42); g.lineTo(cx - w / 30, yy); g.closePath(); g.fill(); continue; }
          g.beginPath(); g.moveTo(cx - w / 26, yy - rh * 0.3); g.lineTo(cx, yy + rh * 0.3); g.lineTo(cx + w / 26, yy - rh * 0.3); g.stroke();
        }
      }
      g.restore();
      g.strokeStyle = C.umber; g.lineWidth = 1.4; g.stroke(path);
      // hatband
      const band = new env.Path2D();
      band.moveTo(x - w / 2 - 1, y); band.quadraticCurveTo(x, y + 3, x + w / 2 + 1, y); band.lineTo(x + w / 2, y - 6); band.quadraticCurveTo(x, y - 3, x - w / 2, y - 6); band.closePath();
      g.fillStyle = C.umber; g.fill(band);
    }

    // ---------- a painted face (RGBA image) with its anchors, drawn so its eyes land on (x, y) ----------
    function face(g, img, meta, x, y, faceH, o = {}) {
      const a = meta.anchors, k = faceH / (a.chin[1] - a.brow[1]);
      g.save();
      g.translate(x, y);
      if (o.tilt) g.rotate(o.tilt);
      g.drawImage(img, -a.eyes[0] * k, -a.eyes[1] * k, meta.w * k, meta.h * k);
      // a fine painted contour round the jaw and neck
      if (meta.outline && o.contour !== false) {
        g.strokeStyle = 'rgba(92,58,36,0.75)';
        g.lineWidth = 1.1;
        g.lineJoin = 'round';
        g.beginPath();
        meta.outline.forEach(([px, py], i) => { const qx = (px - a.eyes[0]) * k, qy = (py - a.eyes[1]) * k; i ? g.lineTo(qx, qy) : g.moveTo(qx, qy); });
        g.closePath();
        g.stroke();
      }
      g.restore();
      return { k, brow: [x, y - (a.eyes[1] - a.brow[1]) * k], chin: [x, y + (a.chin[1] - a.eyes[1]) * k], neck: [x, y + (a.neck[1] - a.eyes[1]) * k] };
    }

    // ---------- a watering can with a rose on the spout, patterned with circles ----------
    function wateringCan(g, x, y, s, tilt = 0) {
      g.save();
      g.translate(x, y);
      g.rotate(tilt);
      g.scale(s, s);
      const body = P([[-26, -24], [26, -24], [30, 26], [-30, 26]]);
      g.fillStyle = C.goldLight; g.fill(body);
      g.save(); g.clip(body);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) { const cx = -24 + c * 12 + (r % 2) * 6, cy = -16 + r * 12; g.fillStyle = [C.lapis, C.red, C.teal][(r + c) % 3]; g.beginPath(); g.arc(cx, cy, 3.6, 0, TAU); g.fill(); g.fillStyle = C.goldPale; g.beginPath(); g.arc(cx, cy, 1.4, 0, TAU); g.fill(); }
      g.restore();
      g.strokeStyle = C.umber; g.lineWidth = 1.2; g.stroke(body);
      // the spout, rising forward, and its rose
      const spout = P([[24, 8], [70, -30], [74, -25], [30, 18]]);
      g.fillStyle = C.gold; g.fill(spout); g.stroke(spout);
      g.save(); g.translate(76, -32); g.rotate(-0.7);
      g.fillStyle = C.goldPale; g.beginPath(); g.ellipse(0, 0, 5, 10, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = C.umber; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(0, -6 + i * 2, 0.7, 0, TAU); g.fill(); }
      g.restore();
      // handle over the top
      g.strokeStyle = C.goldDeep; g.lineWidth = 5;
      g.beginPath(); g.moveTo(-22, -24); g.bezierCurveTo(-22, -58, 18, -58, 18, -24); g.stroke();
      g.strokeStyle = C.umber; g.lineWidth = 1; g.stroke();
      g.restore();
      // where the water leaves the rose, in the caller's coordinates
      const c = Math.cos(tilt), sn = Math.sin(tilt);
      return [x + (78 * c + 32 * sn) * s, y + (78 * sn - 32 * c) * s];
    }
    // drops of water as gold beads with a bright glint
    function drops(g, x, y, t, o = {}) {
      const n = o.n || 16, len = o.len || 90;
      for (let i = 0; i < n; i++) {
        const u = ((t * (o.speed || 1.2) + i / n) % 1), dx = (hash(i) - 0.5) * 22 * u + u * (o.drift || 16), px = x + dx, py = y + u * len;
        g.fillStyle = C.goldPale; g.beginPath(); g.ellipse(px, py, 1.6, 2.6, 0, 0, TAU); g.fill();
        g.fillStyle = C.white; g.beginPath(); g.arc(px - 0.5, py - 0.8, 0.6, 0, TAU); g.fill();
      }
    }
    // a slender hand seen from the back, its fingers wrapped round a handle at (0, 0); the wrist trails back
    // along -x. flip mirrors it top to bottom (for the other hand).
    function hand(g, x, y, s, a = 0, flip = false) {
      g.save(); g.translate(x, y); g.rotate(a); g.scale(s, flip ? -s : s);
      const line = '#a8735a';
      const back = blob([[-26, -5.5], [-14, -6.5], [-4, -7], [3, -6], [5, -1], [3, 5], [-6, 6.5], [-16, 6], [-26, 5]]);
      g.fillStyle = C.skin; g.fill(back);
      g.strokeStyle = line; g.lineWidth = 0.7; g.stroke(back);
      // fingers: long, tapered, lying over the handle and curling down behind it
      for (let f = 0; f < 4; f++) {
        const fy = -5.2 + f * 3.1, len = [12, 13.5, 12.5, 10][f], fp = new env.Path2D();
        fp.moveTo(2, fy - 1.3);
        fp.bezierCurveTo(2 + len * 0.6, fy - 1.8, 2 + len, fy - 0.2, 2 + len * 0.95, fy + 1.6);
        fp.bezierCurveTo(2 + len * 0.8, fy + 2.3, 2 + len * 0.5, fy + 1.6, 2, fy + 1.4);
        fp.closePath();
        g.fillStyle = f % 2 ? C.skin : '#efcdb0'; g.fill(fp); g.stroke(fp);
        g.fillStyle = '#e8b9a6'; g.beginPath(); g.ellipse(2 + len * 0.88, fy + 0.6, 1.1, 0.8, 0.4, 0, TAU); g.fill();
      }
      const th = blob([[-10, -6], [-2, -9.5], [6, -10.5], [8.5, -9], [2, -6.5], [-6, -4]]);
      g.fillStyle = C.skin; g.fill(th); g.stroke(th);
      g.restore();
    }
    // a sleeve of the robe, from shoulder to wrist, filled like the robe; returns the wrist point
    function sleeve(g, sh, wr, width, fill) {
      const dx = wr[0] - sh[0], dy = wr[1] - sh[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
      const el = [sh[0] + dx * 0.5 + nx * width * 0.35, sh[1] + dy * 0.5 + ny * width * 0.35];
      const p = blob([[sh[0] + nx * width * 0.55, sh[1] + ny * width * 0.55], [el[0] + nx * width * 0.5, el[1] + ny * width * 0.5],
        [wr[0] + nx * width * 0.42, wr[1] + ny * width * 0.42], [wr[0] + dx / l * 3, wr[1] + dy / l * 3], [wr[0] - nx * width * 0.42, wr[1] - ny * width * 0.42],
        [el[0] - nx * width * 0.5, el[1] - ny * width * 0.5], [sh[0] - nx * width * 0.55, sh[1] - ny * width * 0.55]]);
      fill(p);
      g.strokeStyle = C.ink; g.lineWidth = 1.3; g.stroke(p);
      return wr;
    }

    // a fabric: draw(g, w, h) paints one w x h tile once; fill(g, path) repeats it inside path in the caller's units
    function fabric(w, h, draw) {
      const tile = layer(w, h, draw), cache = new WeakMap();
      return (g, path) => {
        let pat = cache.get(g);
        if (!pat) { pat = g.createPattern(tile.canvas, 'repeat'); cache.set(g, pat); }
        pat.setTransform({ a: 1 / S, b: 0, c: 0, d: 1 / S, e: 0, f: 0 });
        g.fillStyle = pat;
        g.fill(path);
      };
    }
    return Object.assign(self, { fabric, mk, layer, sprite, P, blob, ring, goldGround, spiral, rectangles, rosettes, flower, meadow, sunflower, hatBrim, hatCrown, face, wateringCan, drops, hand, sleeve });
  }
  return { create, hash, C };
});
