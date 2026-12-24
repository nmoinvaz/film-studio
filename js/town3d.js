// Town3D: a Japanese town built in js/anime3d.js and inked as the figures are, for skylines, streets seen from a train and
// buildings that dance. Each building is a solid seen from one corner, with real windows, balconies, signs, tanks and
// billboards. It is drawn once at the size it's wanted and set down as a picture, so a street costs next to nothing a frame.
//
//   const town = Town3D.create(THREE, A3, env, { words: ['踊', '駅前'] });
//   town.row(g, { base: 800, at: scroll, high: 300, wide: 130, seed: 4, depth: 1 });
//   town.put(g, 'office', 960, 700, { high: 300, seed: 2 });           // one of them, stood on (960, 700)
//
//   row(g, o)     a street along the page. base is the ground's y, at how far along it is in px, from and to its ends (0 and
//                 the page's width), high the tallest in px, wide the px from one to the next, seed, and depth. many is how many different buildings it draws on. dance(g, i, w, h)
//                 moves the pen before a building is drawn at 0, 0, and place(g, x) puts the pen at a place along it, for a
//                 street that isn't straight. kinds is the ones to build it of (all but the landmark)
//   put(g, kind, x, y, o)   one building, o.high px tall as built, with o.seed and o.depth. Gives back its size and where its
//                 roof is: { w, h, roof: [x, y] }, roof being the middle of its top.
//                 With o.roof true, (x, y) is where its roof goes and it stands wherever that puts it
//   size(kind, o)           that size, without drawing it
//   kinds         office, flats, pencil (a thin one hung with signs), glass, house, board (a billboard on its roof), drum,
//                 block (three floors under a bare roof, to stand people on) and mast, a lattice tower painted in accent
//
//   depth is 0 near, 1 further and 2 far off: the further, the paler and the finer its lines.
//   create's o has words for the signs, accent (the mast's paint), ink, tone(t), what paints a tone of t from 0 white to 1 black
//   (Manga.code in a manga film), and yaw and pitch, where they're seen from in radians (0.5, 0.17)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Town3D = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const mod = (a, n) => ((a % n) + n) % n, KINDS = ['office', 'flats', 'pencil', 'glass', 'house', 'board', 'drum'], MIX = ['office', 'flats', 'pencil', 'house', 'office', 'drum', 'pencil', 'flats', 'glass', 'board'], TALLEST = 36;
  const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }, pick = (a, b, u) => a + (b - a) * u;
  const grey = t => { const v = Math.round(255 * (1 - t)).toString(16).padStart(2, '0'); return `#${v}${v}${v}`; };

  function create(THREE, A3, env, { words = ['駅前', '薬', '本', '喫茶', '時計', '電気', '花', '写真'], accent = '#e8313a', ink = '#000000', tone = grey, yaw = 0.5, pitch = 0.17, font = '900 PXpx "Hiragino Sans", sans-serif' } = {}) {
    const T = (a, b, c = b) => ({ base: tone(a), shade: tone(b), dark: tone(c), rim: null }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 1, 1, 2000), built = new Map(), drawn = new Map();
    const PAL = [
      { 'tw-wall': T(0, 0.34, 0.6), 'tw-glass': T(0.62, 0.86), 'tw-mid': T(0.24, 0.6, 1), 'tw-roof': T(0.42, 0.78, 1), 'tw-accent': { base: accent, shade: accent, dark: accent, rim: null } },
      { 'tw-wall': T(0, 0.22, 0.4), 'tw-glass': T(0.46, 0.7), 'tw-mid': T(0.14, 0.36), 'tw-roof': T(0.26, 0.5), 'tw-accent': { base: accent, shade: accent, dark: accent, rim: null } },
      { 'tw-wall': T(0, 0.12, 0.2), 'tw-glass': T(0.2, 0.32), 'tw-mid': T(0.06, 0.18), 'tw-roof': T(0.12, 0.26), 'tw-accent': { base: accent, shade: accent, dark: accent, rim: null } },
    ];
    // a building in metres, its front along +z and the ground at y 0. signs are quads to letter once it's drawn
    function lot(kind, seed) {
      const key = `${kind}${seed}`; if (built.has(key)) return built.get(key);
      const m = A3.model(), signs = [], r = i => hash(seed * 17 + i * 5 + kind.length), box = (w, h, d, paint, x = 0, y = 0, z = 0) => m.add(A3.box(w, h, d), paint, { at: [x, y, z] }), word = i => words[Math.floor(hash(seed * 31 + i * 7) * words.length)];
      const front = (w, h, x, y, D, paint = 'tw-glass', out = 0.12) => box(w, h, out * 2, paint, x, y, D / 2), side = (d, h, z, y, W2, paint = 'tw-glass', out = 0.12) => box(out * 2, h, d, paint, W2 / 2, y, z);
      const tank = (x, y, z, s = 1) => { for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(0.22 * s, 1.2 * s, 0.22 * s, 'tw-mid', x + a * 0.9 * s, y, z + b * 0.9 * s); m.add(A3.bar([x, y + 1.2 * s, z], [x, y + 3.4 * s, z], 1.5 * s, 1.5 * s, 14), 'tw-wall'); m.add(A3.bar([x, y + 3.4 * s, z], [x, y + 4 * s, z], 1.6 * s, 0.2 * s, 14), 'tw-mid'); };
      const units = (y, n, x, z) => { for (let i = 0; i < n; i++) box(1.5, 1.2, 1.2, 'tw-mid', x + i * 2.1, y, z); }, aerial = (x, y, z, h) => { m.add(A3.bar([x, y, z], [x, y + h, z], 0.12, 0.08, 5), 'tw-mid'); for (const [k, w] of [[0.95, 1.1], [0.78, 1.6], [0.62, 2]]) box(w, 0.13, 0.13, 'tw-mid', x, y + h * k, z); };
      const shop = (W, D) => { front(W * 0.84, 2.3, 0, 0.3, D); box(W * 0.92, 0.35, 1.5, 'tw-mid', 0, 2.9, D / 2 + 0.7); };
      let W = 12, H = 24, D = 11;
      if (kind === 'office' || kind === 'board' || kind === 'block') {
        const n = kind === 'block' ? 3 : kind === 'board' ? 4 + Math.floor(r(1) * 2) : 6 + Math.floor(r(1) * 3), f = 3.5; W = pick(11, 15, r(2)); D = pick(9, 12, r(3)); H = n * f + 0.9; box(W, H, D, 'tw-wall'); shop(W, D); side(D * 0.7, 2.2, 0, 0.4, W);
        for (let i = 1; i < n; i++) { const y = i * f + 1; front(W * 0.88, 1.75, 0, y, D); side(D * 0.84, 1.75, 0, y, W); for (let k = 1; k < 5; k++) front(0.26, 1.75, W * 0.88 * (k / 5 - 0.5), y, D, 'tw-wall', 0.2); for (let k = 1; k < 3; k++) side(0.26, 1.75, D * 0.84 * (k / 3 - 0.5), y, W, 'tw-wall', 0.2); }
        box(W + 0.5, 0.6, D + 0.5, 'tw-wall', 0, H, 0); const top = H + 0.6;
        if (kind === 'block') H = top;
        else if (kind === 'office') { box(4, 2.8, 4, 'tw-wall', -W * 0.22, top, -D * 0.1); units(top, 2, W * 0.08, D * 0.18); if (r(5) > 0.5) aerial(-W * 0.22, top + 2.8, -D * 0.1, 4.5); H = top + 2.8; }
        else { const w = W * 0.94, h = 6.2, z = D * 0.28; for (const x of [-0.4, 0, 0.4]) box(0.35, 1.5, 0.35, 'tw-mid', x * w, top, z); box(w, h, 0.5, 'tw-wall', 0, top + 1.4, z); signs.push({ at: [-w / 2, top + 1.4 + h, z + 0.26], u: [w, 0, 0], v: [0, -h, 0], text: word(1), face: 'front' }); H = top + 1.4 + h; }
      } else if (kind === 'flats') {
        const n = 6 + Math.floor(r(1) * 3), f = 3; W = pick(14, 18, r(2)); D = 7.5; H = n * f + 1; box(W, H, D, 'tw-wall'); box(3.2, H + 2.6, 3.4, 'tw-wall', -W / 2 - 0.4, 0, 0.6); for (let i = 1; i < n + 1; i++) front(0.9, 1.2, -W / 2 - 0.4, i * f - 0.6, 4.6, 'tw-glass');
        for (let i = 0; i < n; i++) { const y = i * f + 0.9; front(W * 0.8, 1.9, W * 0.05, y + 0.25, D); box(W * 0.86, 1.05, 1.3, 'tw-wall', W * 0.05, y - 0.3, D / 2 + 0.7); for (let k = 0; k < 4; k++) box(0.22, 2.5, 1.2, 'tw-wall', W * (0.05 + 0.86 * (k / 3 - 0.5)), y - 0.1, D / 2 + 0.6); side(1.6, 1.4, -0.4, y + 0.4, W); if (hash(seed + i * 3) > 0.55) box(2, 1.1, 0.1, hash(i + seed) > 0.5 ? 'tw-mid' : 'tw-wall', W * (0.05 + 0.86 * ([0.17, 0.5, 0.83][i % 3] - 0.5)), y + 0.55, D / 2 + 1.5); }
        box(W + 0.4, 0.45, D + 0.4, 'tw-wall', 0, H, 0); tank(W * 0.22, H + 0.45, 0); aerial(W * 0.42, H + 0.45, -1, 4); H += 4.4; W += 2.4;
      } else if (kind === 'pencil') {
        const n = 7 + Math.floor(r(1) * 3), f = 3.3; W = pick(6, 7.4, r(2)); D = 11; H = n * f + 0.6; box(W, H, D, 'tw-wall'); shop(W, D); for (let i = 1; i < n; i++) { front(W * 0.56, 1.9, -W * 0.15, i * f + 0.8, D); front(0.2, 1.9, -W * 0.15, i * f + 0.8, D, 'tw-wall', 0.2); if (i % 2) side(1.3, 1.5, -D * 0.2, i * f + 0.9, W); }
        // its signs hang one above another down the corner
        const h = 6.6, w = 1.9; for (let i = 0; i < Math.floor((H - 5) / (h + 0.6)); i++) { const y = 4.2 + i * (h + 0.6), dark = (i + seed) % 3 === 0; box(w, h, 0.9, dark ? 'tw-accent' : 'tw-wall', W / 2 - w / 2 + 0.4, y, D / 2 + 0.6); signs.push({ at: [W / 2 - w + 0.4, y + h, D / 2 + 1.06], u: [w, 0, 0], v: [0, -h, 0], text: word(i), down: true, dark }); }
        box(W + 0.3, 0.5, D + 0.3, 'tw-wall', 0, H, 0); box(3, 2.5, 3.4, 'tw-wall', -0.8, H + 0.5, -1.5); tank(0.6, H + 0.5, 2.4, 0.75); H += 3.4;
      } else if (kind === 'glass') {
        W = pick(11, 14, r(2)); D = W * 0.92; H = pick(29, 33, r(1)); box(W, H, D, 'tw-glass'); const n = 9; for (let i = 0; i <= n; i++) box(W + 0.36, 0.36, D + 0.36, 'tw-wall', 0, i * (H - 0.4) / n, 0); for (let k = 0; k <= 4; k++) { front(0.34, H, W * (k / 4 - 0.5) * 0.99, 0, D, 'tw-wall', 0.24); side(0.34, H, D * (k / 4 - 0.5) * 0.99, 0, W, 'tw-wall', 0.24); }
        box(W * 0.7, 2.6, D * 0.7, 'tw-wall', 0, H, 0); aerial(0, H + 2.6, 0, 3.2); H += 2.6;
      } else if (kind === 'house') {
        W = pick(8, 10, r(2)); D = 7.5; const h = 5.6; box(W, h, D, 'tw-wall'); front(1.5, 2.3, -W * 0.28, 0.1, D, 'tw-mid'); front(2.8, 1.5, W * 0.16, 0.9, D); front(2.2, 1.4, -W * 0.22, 3.4, D); front(2.2, 1.4, W * 0.22, 3.4, D); side(2.4, 1.5, 0.4, 3.3, W); side(2.6, 1.6, 0.4, 0.8, W);
        const e = 0.8, a = W / 2 + e, b = D / 2 + e, up = 2.7; m.add(A3.faces([[[-a, h, b], [a, h, b], [a, h + up, 0]], [[-a, h, b], [a, h + up, 0], [-a, h + up, 0]], [[a, h, -b], [-a, h, -b], [-a, h + up, 0]], [[a, h, -b], [-a, h + up, 0], [a, h + up, 0]]]), 'tw-roof'); m.add(A3.faces([[[a - e, h, D / 2], [a - e, h, -D / 2], [a - e, h + up * 0.84, 0]]]), 'tw-wall'); m.add(A3.bar([-a, h + up, 0], [a, h + up, 0], 0.26, 0.26, 6), 'tw-roof'); box(1, 1.8, 1, 'tw-wall', -W * 0.25, h + 1.3, 0.8); H = h + up + 0.6; W += 1.6;
      } else if (kind === 'drum') {
        const R = pick(5.4, 6.4, r(2)), n = 5 + Math.floor(r(1) * 2), f = 3.6, post = (y0, y1, q, paint) => m.add(A3.bar([0, y0, 0], [0, y1, 0], q, q, 30), paint); H = n * f + 3.4; post(0, H, R, 'tw-wall'); for (let i = 0; i < n; i++) post(i * f + 1, i * f + 2.8, R + 0.12, 'tw-glass'); post(H - 2.8, H - 0.4, R + 0.55, 'tw-wall'); const Q = R + 0.6, c = 0.56, s = 2.1; [...word(2)].slice(0, 2).forEach((ch, i, A) => { const a = c + (i - (A.length - 1) / 2) * 0.46; signs.push({ at: [Math.sin(a) * Q - Math.cos(a) * s / 2, H - 0.5, Math.cos(a) * Q + Math.sin(a) * s / 2], u: [Math.cos(a) * s, 0, -Math.sin(a) * s], v: [0, -s, 0], text: ch }); }); box(4, 2, 4, 'tw-wall', 0, H, 0); tank(-1.4, H + 2, 0, 0.7); W = D = 2 * R; H += 4.6;
      } else {
        // four legs that lean together, braced, with two decks
        const at = y => { const u = Math.min(1, y / 62); return 11 * (1 - u) ** 1.7 + 0.7; }, ys = [0, 8, 15, 21.5, 27.5, 33, 39, 45, 51, 57, 62], C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], P = (y, i) => [C[i][0] * at(y), y, C[i][1] * at(y)];
        for (let k = 0; k < ys.length - 1; k++) for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, t = 0.62 - 0.036 * k; m.add(A3.bar(P(ys[k], i), P(ys[k + 1], i), t, t * 0.94, 5), 'tw-accent'); if (k) m.add(A3.bar(P(ys[k], i), P(ys[k], j), t * 0.6, t * 0.6, 4), 'tw-accent'); if (k) { m.add(A3.bar(P(ys[k], i), P(ys[k + 1], j), t * 0.42, t * 0.42, 4), 'tw-accent'); m.add(A3.bar(P(ys[k], j), P(ys[k + 1], i), t * 0.42, t * 0.42, 4), 'tw-accent'); } }
        box(10.4, 3.2, 10.4, 'tw-wall', 0, 27.4, 0); box(10.8, 1.2, 10.8, 'tw-glass', 0, 28.5, 0); box(3.8, 2, 3.8, 'tw-wall', 0, 50.6, 0); m.add(A3.bar([0, 62, 0], [0, 76, 0], 0.5, 0.16, 6), 'tw-accent'); W = D = 23; H = 76;
      }
      const L = { mesh: m.mesh(), W, H, D, signs }; built.set(key, L); return L;
    }
    // letters laid on a sign as it's seen: three corners give the slant
    function letter(g, s, P) {
      const add = (a, b, k) => a.map((v, i) => v + b[i] * k), a = P(s.at), b = P(add(s.at, s.u, 1)), c = P(add(s.at, s.v, 1)), w = Math.hypot(b[0] - a[0], b[1] - a[1]), h = Math.hypot(c[0] - a[0], c[1] - a[1]); if (w < 3 || h < 6) return;
      g.save(); g.transform((b[0] - a[0]) / 100, (b[1] - a[1]) / 100, (c[0] - a[0]) / 100, (c[1] - a[1]) / 100, a[0], a[1]); const t = [...s.text], n = t.length; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = s.dark ? tone(0) : ink;
      // sizes are worked in the sign's own shape, so the letters come out square
      const long = s.down ? h : w, across = s.down ? w : h, size = Math.min(across * 0.8, long * 0.92 / n); t.forEach((ch, i) => { const at = ((i + 0.5) / n - 0.5) * Math.min(long * 0.94, size * n * 1.12); g.save(); g.translate(50 + (s.down ? 0 : at / w * 100), 52 + (s.down ? at / h * 100 : 0)); g.scale(100 / w, 100 / h); g.font = font.replace('PX', size.toFixed(1)); g.fillText(ch, 0, 0); g.restore(); }); g.restore();
    }
    // a building drawn k px to the metre, on a canvas of its own, its foot at (x, y)
    function picture(kind, seed, k, depth) {
      const q = Math.max(0.5, Math.round(k * 8) / 8), key = `${kind}${seed}|${q}|${depth}`; if (drawn.has(key)) return drawn.get(key); const L = lot(kind, seed), c0 = A3.canvas, W = c0.width, H = c0.height;
      const far = 900, dir = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], mid = [0, L.H / 2, 0]; scene.add(L.mesh); cam.aspect = W / H; cam.position.set(...mid.map((v, i) => v + dir[i] * far)); cam.up.set(0, 1, 0); cam.lookAt(...mid); cam.near = 400; cam.far = 1500;
      const draw = u => { cam.fov = 2 * Math.atan(H / 2 / (far * q * u)) * 180 / Math.PI; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); return A3.render(scene, cam, { palette: PAL[depth], key: [-0.55, 0.62, 0.7], ink, center: mid, radius: Math.max(L.W, L.H) * 0.8, refDist: far, bias: 0.02, crease: 0.5, inner: 0.8, tones: 3, width: [2.5, 1.9, 1.4][depth] * (kind === 'mast' ? 0.5 : 1) * u }); };
      // A3 may work at a finer grain than its page, so the picture is measured by what it projects to
      const pic = draw(1), P = p => A3.project(p, cam), s = 1, foot = P([0, 0, 0]), top = P([0, L.H, 0]), w = Math.ceil((L.W + L.D) * q * s + 24), h = Math.ceil(L.H * q * s * 1.12 + (L.D + L.W) * q * s * Math.sin(pitch) + 24), out = env.makeCanvas(w, h), g = out.getContext('2d'), ox = w / 2 - foot[0], oy = h - 12 - (L.D + L.W) * q * s * Math.sin(pitch) * 0.5 - foot[1];
      g.save(); g.translate(ox, oy); g.drawImage(pic, 0, 0); for (const z of L.signs) letter(g, z, P); g.restore(); scene.remove(L.mesh); const R = { canvas: out, x: foot[0] + ox, y: foot[1] + oy, k: q, W: L.W, H: L.H, top: [top[0] - foot[0], top[1] - foot[1]] }; drawn.set(key, R); return R;
    }
    const size = (kind, { high = 300, seed = 1, depth = 0 } = {}) => { const L = lot(kind, seed), k = high / L.H; return { w: L.W * k, h: high }; };
    // how far the pen is scaled, in steps, so a street that's pushed in on keeps fine lines without a new picture every frame
    const grain = g => { const m = g.getTransform(), z = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1; return 2 ** (Math.round(Math.log2(z) * 2) / 2); }, fits = (L, k) => Math.min(k, 0.86 * A3.canvas.height / (L.H * 1.12), 0.86 * A3.canvas.width / (L.W + L.D));
    function set(g, R, k) { const s = k / R.k; g.drawImage(R.canvas, -R.x * s, -R.y * s, R.canvas.width * s, R.canvas.height * s); }
    function put(g, kind, x, y, { high = 300, seed = 1, depth = 0, roof = false } = {}) { const L = lot(kind, seed), k = high / L.H, R = picture(kind, seed, fits(L, k * grain(g)), depth), s = k / R.k; if (roof) { x -= R.top[0] * s; y -= R.top[1] * s; } g.save(); g.translate(x, y); set(g, R, k); g.restore(); return { w: L.W * k, h: high, roof: [x + R.top[0] * s, y + R.top[1] * s] }; }
    function row(g, { base = 800, at = 0, from = 0, to = A3.canvas.width, high = 300, wide = 130, seed = 1, depth = 0, kinds = MIX, many = 40, dance = null, place = null } = {}) {
      const k = high / TALLEST; for (let i = Math.floor((from + at) / wide) - 1; i * wide - at < to + wide; i++) {
        const v = Math.floor(hash(i * 7 + seed * 13) * many), kind = kinds[v % kinds.length], s = 1 + Math.floor(v / kinds.length), L = lot(kind, s), x = i * wide - at + wide * (0.5 + 0.24 * (hash(i * 5 + seed) - 0.5)); g.save(); if (place) place(g, x); else g.translate(x, base); const R = picture(kind, s, fits(L, k * grain(g)), depth); if (dance) dance(g, i, R.W * k, R.H * k); set(g, R, k); g.restore();
      }
    }
    return { row, put, size, lot, kinds: [...KINDS, 'block', 'mast'] };
  }
  return { create, KINDS };
});
