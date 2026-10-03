// Figure2D: people drawn flat and lit as solids, for films painted by Paint.flat (the worked example is the Focus
// film, ~/Source/pixel-films/focus/launch2d.js). Each part paints its colour or texture into an albedo
// layer and its number into a data layer, and lists the solids it is made of (capsules and spheres), so Paint.flat's
// lit pass can build its surface and light it from the scene's lamps. Figures stand in profile facing +x, feet at
// (0, 0), in centimetres with y down; z points toward the viewer, the figure's middle at z 0. The near arm and leg
// are the figure's right, the far ones its left.
//
//   const F = Figure2D.create(env, textures);
//   const J = F.draw(layers, F.LOOKS.he, pose, { idBase: 20, z: 0, hair: 'fringe' });
//   // layers: { alb, dat } contexts in world centimetres, and prims, an array the solids go into
//   const J = F.placed(layers, look, pose, o, { x, flip, sx });   // placed in the world; sx squeezes it across
//   pose.arms.r = F.reach(point, at, angle, 'grip');               // a hand with its grip on a point in the world
//   pose = F.settle(look, pose, at);         // every hand placed by eye turned back within 0.6 rad of its forearm
//   F.wristBends(look, pose, at);            // { l, r } in degrees, for scanning a whole film for crooked hands
//
// Skin is painted in planes, as in the oil reference: the head and neck are built from flat facets like a painter's
// planar head, and every skin solid asks Paint.flat for its planes treatment. A look's `planes` (0 to 1, 1 unless it
// says) sets how strongly; 0 draws the round head and skin as before.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./hand2d.js'));
  else root.Figure2D = factory(root.Hand2D);
})(typeof self !== 'undefined' ? self : this, function (Hand2D) {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, u) => a + (b - a) * u;
  const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
  const sub = (p, q) => [p[0] - q[0], p[1] - q[1]];
  const mul = (p, k) => [p[0] * k, p[1] * k];
  const len = p => Math.hypot(p[0], p[1]);
  const unit = p => { const l = len(p) || 1; return [p[0] / l, p[1] / l]; };
  const rot = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];
  const perp = p => [-p[1], p[0]];
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1];

  const LOOKS = {
    he: { skin: '#c99272', lip: '#b05a50', hair: '#4b3324', brow: '#3a281c', iris: '#5a3a22', shirt: '#e9dfc8', pants: 'denim', shoe: '#2a2420', stubble: 0.1 },
    she: { skin: '#e0b090', lip: '#b8706a', hair: '#1f1a19', brow: '#251c18', iris: '#3a2418', shirt: '#a7b6a3', pants: '#8c8a88', shoe: null, shorts: true, stubble: 0 },
  };
  // ids within a figure, added to its idBase
  const ID = { farArm: 0, farHand: 1, farLeg: 2, nearLeg: 3, shirt: 4, neck: 5, head: 6, hair: 7, nearArm: 8, sleeve: 9, nearHand: 10, shoes: 11 };

  // a context whose fills and strokes all land in black at full strength, for drawing masks with the same code.
  // Fills are skipped unless keepFills is set, so only lines (and the eye) stay crisp and shapes like the ear and the
  // lips are painted with the rest of the skin.
  const maskOf = ctx => new Proxy(ctx, {
    set(t, k, v) { t[k] = k === 'fillStyle' || k === 'strokeStyle' ? '#000' : k === 'globalAlpha' ? 1 : v; return true; },
    get(t, k) {
      if (k === 'fill') return (...a) => { if (t.keepFills) t.fill(...a); };
      const v = t[k]; return typeof v === 'function' ? v.bind(t) : v;
    },
  });

  function create(env, tex = {}) {
    const HN = Hand2D.create(env);

    // ---------- painting into the layers ----------
    const data = (id, spec = 0.1, skin = false) => `rgb(${id},${Math.round(spec * 255)},${skin ? 255 : 0})`;
    // fill a path in the albedo with a colour or a texture, oriented by `ang` and tiled every `tile` centimetres
    function fill(Ly, path, mat, id, o = {}) {
      const g = Ly.alb;
      if (typeof mat === 'string') { g.fillStyle = mat; g.fill(path); }
      else if (mat && mat.tex && tex[mat.tex]) {
        const pat = g.createPattern(tex[mat.tex], 'repeat');
        const s = (mat.tile || 20) / tex[mat.tex].width;
        pat.setTransform(new DOMMatrix().translate(...(mat.at || [0, 0])).rotate((mat.ang || 0) * 180 / Math.PI).scale(s));
        if (mat.tint) { g.fillStyle = mat.tint; g.fill(path); g.save(); g.globalCompositeOperation = 'soft-light'; g.globalAlpha = mat.amount ?? 1; g.fillStyle = pat; g.fill(path); g.restore(); }
        else { g.fillStyle = pat; g.fill(path); }
      } else { g.fillStyle = (mat && mat.tint) || '#888'; g.fill(path); }
      Ly.dat.fillStyle = data(id, o.spec ?? 0.08, o.skin); Ly.dat.fill(path);
      // skin is painted in visible strokes that follow the form, as the rest is, unless told otherwise
      if (Ly.loose) { Ly.loose.fillStyle = `rgb(${Math.round((o.loose ?? (o.skin ? 0.48 : 0.5)) * 255)},0,0)`; Ly.loose.fill(path); }
    }
    const cap = (Ly, a, b, r0, r1, z, id, k) => Ly.prims.push({ a, b, r0, r1: r1 ?? r0, z, id, k });
    // a solid of skin, which Paint.flat paints in planes as strongly as the look's `planes` asks (1 unless it says)
    const skinCap = (Ly, look, a, b, r0, r1, z, id, k) => Ly.prims.push({ a, b, r0, r1: r1 ?? r0, z, id, k, planes: look.planes ?? 1 });
    // A facet: one flat plane of a form blocked in as a sculptor's planar head is, through the point `at` at height zAt,
    // facing f ([x, y, toward the viewer]), over the footprint [p, q, r], a capsule. Points are in a frame that `map`
    // places and `sc` scales. Facets of one group meet as one solid, the lowest winning, their creases softened over
    // k; groups join each other as round solids do.
    const facetOf = (Ly, look, map, sc, id, group) => (at, zAt, f, [p, q, r], k = 1.4) => {
      const gx = -f[0] / f[2], gy = -f[1] / f[2];
      const pt = (dx, dy) => [...map([at[0] + dx, at[1] + dy]), zAt + sc * (gx * dx + gy * dy)];
      Ly.prims.push({ a: map(p), b: map(q), r0: r * sc, r1: r * sc, z: zAt, id, k: k * sc, group, planes: look.planes ?? 1, plane: [pt(0, 0), pt(1, 0), pt(0, 1)] });
    };
    // the layers with every solid drawn into them marked as skin, for parts another module draws, like the hands
    const skinLayers = (Ly, look) => ({ ...Ly, prims: { push: (...ps) => Ly.prims.push(...ps.map(p => ({ ...p, planes: look.planes ?? 1 }))) } });
    const sphere = (Ly, c, r, z, id, k) => Ly.prims.push({ a: c, b: c, r0: r, r1: r, z, id, k });
    const flatAt = (Ly, z, id) => Ly.prims.push({ a: [0, 0], b: [0, 0], r0: 0, r1: 0, z, id });

    // a path through points, smoothed with quadratic curves through the midpoints
    function smooth(pts, closed = true) {
      const path = new env.Path2D(), n = pts.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const start = closed ? mid(pts[n - 1], pts[0]) : pts[0];
      path.moveTo(start[0], start[1]);
      for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) { const m = mid(pts[i], pts[(i + 1) % n]); path.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]); }
      if (!closed) path.lineTo(pts[n - 1][0], pts[n - 1][1]); else path.closePath();
      return path;
    }
    // A limb's outline from a bone p to q: the width on each side at points along it, so muscles swell where they
    // should. sideA and sideB are lists of [t, width]; sideA is the side the bone's left normal points to.
    function limbPath(p, q, sideA, sideB) {
      const d = unit(sub(q, p)), n = perp(d), L = len(sub(q, p));
      const at = (t, w, s) => add(add(p, mul(d, t * L)), mul(n, w * s));
      const pts = sideA.map(([t, w]) => at(t, w, 1)).concat(sideB.slice().reverse().map(([t, w]) => at(t, w, -1)));
      return smooth(pts);
    }
    function twoBone(s, w, a, b, prefer) {
      const d = sub(w, s), dl = Math.min(len(d), (a + b) * 0.999), u = unit(d);
      const along = (a * a - b * b + dl * dl) / (2 * dl), up = Math.sqrt(Math.max(0, a * a - along * along));
      const n = perp(u), side = dot(n, prefer) >= 0 ? 1 : -1;
      return { j: add(add(s, mul(u, along)), mul(n, up * side)), w: add(s, mul(u, dl)) };
    }

    // ---------- the head in profile, facing +x: ear at (0, 0), centimetres before the 0.9 scale ----------
    const SKULL = [[-1, -13], [-6, -11.6], [-8.6, -6.5], [-9.1, -0.5], [-7.4, 4.6], [-5.8, 8.0], [-2.6, 9.4], [-0.6, 10.2], [3.6, 11.9], [6.8, 12.7],
      [9.2, 12.3], [10.4, 11.0], [10.2, 9.5], [9.8, 9.15], [10.55, 8.15], [10.15, 7.3], [10.9, 6.45], [10.45, 5.1], [11.25, 4.7], [13.0, 3.55],
      [10.2, -1.7], [10.7, -3.2], [9.95, -6], [7.6, -10.6]];
    const JOINT = [-1.2, 10];
    // the veins a tired eye shows, running in from the back corner (and one from the front) toward the iris, in the
    // order they appear as it tires
    const VEINS = [
      [[7.15, -1.45], [7.5, -1.56], [7.8, -1.49], [8.1, -1.62], [8.4, -1.56]],
      [[7.2, -1.1], [7.5, -1.02], [7.78, -1.1], [8.05, -0.98], [8.3, -1.04]],
      [[7.8, -1.5], [7.98, -1.36], [8.22, -1.33]],
      [[7.3, -1.76], [7.6, -1.73], [7.92, -1.84], [8.15, -1.8]],
      [[9.62, -1.3], [9.45, -1.42], [9.3, -1.36]],
      [[7.35, -0.86], [7.68, -0.82], [7.98, -0.9]],
      [[7.5, -1.04], [7.66, -1.22], [7.9, -1.26]],
    ];
    function head(Ly, look, f, id, z, s = 0.9) {
      const P = p => mul(p, s);
      const path = smooth(SKULL.map(P));
      fill(Ly, path, look.skin, id, { spec: 0.03, skin: true });
      const g = Ly.alb;
      g.save(); g.clip(path);
      // warmth in the cheek, ear and nose; a cooler, darker jaw where he shaves
      const blob = (c, r, col, a) => { const gr = g.createRadialGradient(...P(c), 0, ...P(c), r * s); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(-14 * s, -16 * s, 32 * s, 36 * s); };
      // painted in planes the warmth is laid on more strongly, as broken colour the painter's key keeps
      const wk = (look.planes ?? 1) > 0 ? 1.6 : 1;
      blob([6.2, 3.6], 4.2, '205,105,95', 0.22 * wk); blob([12, 3.4], 1.8, '205,100,95', 0.18 * wk); blob([0, 0], 3.4, '205,110,100', 0.18 * wk);
      if (look.stubble) {
        g.fillStyle = `rgba(60,55,65,${look.stubble})`;
        g.fill(smooth([[0.8, 5.2], [4.5, 8], [8.6, 9.6], [10.1, 9.4], [10.3, 11.0], [9.1, 12.4], [3.6, 11.9], [-0.6, 10.2]].map(P)));
        g.fillStyle = `rgba(60,55,65,${look.stubble * 0.6})`;
        g.fill(smooth([[9.2, 5.6], [10.6, 5.3], [10.8, 6.3], [9.4, 6.4]].map(P)));
      }
      // tired (f.tired, 0 to 1): the skin round the eye reddened, and a shadowed bag under it
      const tired = clamp(f.tired || 0);
      if (tired > 0) {
        blob([8.4, -1.2], 2.2, '200,70,75', 0.22 * tired);
        const bag = smooth([[7.0, -0.72], [8.3, -0.48], [9.55, -0.82], [9.3, -0.15], [8.3, 0.6], [7.3, 0.0]].map(P));
        const bg = g.createLinearGradient(...P([8.3, -0.6]), ...P([8.3, 0.65]));
        bg.addColorStop(0, `rgba(95,48,62,${0.5 * tired})`); bg.addColorStop(1, 'rgba(95,48,62,0)');
        g.fillStyle = bg; g.fill(bag);
      }
      g.restore();
      const H = p => Ly.headTo(P(p)), PL = look.planes ?? 1;
      if (PL > 0) {
        // Painted in planes, the head is built as a painter blocks one in, from flat facets meeting in creases: the
        // side of the skull; the cheekbone's top, the hollow under it and the jaw's side; the forehead turning to its
        // front; the temple; the cheek turning to the front beside the nose; the mouth's front; the chin; the jaw's
        // underside and its angle; the back and top turning away under the hair; and the eye socket set in under the
        // brow. Each plane passes through a point on the head at a height over its middle. The nose stands off the face
        // as its own block, and the ear's rim stands out from the side.
        const head0 = facetOf(Ly, look, H, s, id, 0), nose = facetOf(Ly, look, H, s, id, 1), Zs = v => z + s * v;
        const ALL = [[-4, -3], [8, 4], 13], NOSE = [[10.2, -1], [12, 3.6], 1.3];
        for (const [at, h, f, foot, k] of [
          [[-1, -5], 7.0, [0.05, -0.1, 1]], [[5, 0.2], 6.75, [0.22, -0.3, 1]], [[5.5, 4.5], 6.1, [0.12, 0.28, 1]],
          [[1, 6], 6.5, [-0.12, 0.12, 1]], [[7.5, -7], 5.5, [0.5, -0.35, 0.8]], [[9.5, -6], 2.5, [0.9, -0.3, 0.4]],
          [[7, -4], 5.8, [0.55, -0.2, 0.8]], [[8.2, 2], 5.0, [0.6, 0.15, 0.8]], [[9.8, 4], 2.5, [0.9, 0.1, 0.45]],
          [[10.2, 8], 1.5, [0.9, 0.05, 0.4]], [[9, 11], 3.5, [0.6, 0.45, 0.65]], [[4, 11.5], 4.0, [0, 0.85, 0.5]],
          [[-3, 8], 5.0, [-0.45, 0.45, 0.75]], [[-8, 0], 3.5, [-0.8, 0, 0.6]], [[0, -12], 3.5, [0, -0.8, 0.6]],
          [[-6, -9], 4.0, [-0.55, -0.55, 0.6]], [[8.4, -1.4], 4.6, [0.45, 0.45, 0.8], [[7.2, -1.6], [9.4, -1.3], 1.3], 1.2],
        ]) head0(at, Zs(h), f, foot || ALL, k);
        nose([11, 2], Zs(2.6), [0.1, 0, 1], NOSE, 0.6);
        nose([11.5, 0.5], Zs(1.5), [0.75, -0.35, 0.55], NOSE, 0.6);
        nose([11.5, 4.2], Zs(1.6), [0.1, 0.9, 0.4], NOSE, 0.6);
      } else {
        // solids: the head is lit as one rounded form, with small rises for the brow, the nose and the ear; the
        // cheek, the eye socket and the lips are painted into the colour above
        cap(Ly, H([-2.0, -3.0]), H([7.0, 4.5]), 11.0 * s, 9.5 * s, z - 3.0, id, 6);
        cap(Ly, H([7.2, -3.5]), H([9.4, -3.0]), 1.6 * s, 1.4 * s, z + 3.0, id, 5);
        cap(Ly, H([10.0, -1.0]), H([12.2, 3.2]), 1.4 * s, 1.6 * s, z + 3.2, id, 4);
      }
      // the ear's rim stands out from the head, the ridge inside it lower; the bowl stays at the head's level
      const EARW = ([x, y]) => { const a = -0.26, c = Math.cos(a), n = Math.sin(a); return Ly.headTo(P([x * c - y * n - 0.2, x * n + y * c + 0.6])); };
      for (const [a0, b0, r] of [[[-0.3, -3.8], [-2.6, -3.5], 0.55], [[-2.6, -3.5], [-3.2, -0.4], 0.6], [[-3.2, -0.4], [-1.4, 3.2], 0.7], [[-1.9, 1.8], [-1.0, -2.3], 0.45]])
        cap(Ly, EARW(a0), EARW(b0), r * s, r * s, z + (PL > 0 ? 7.4 * s : 6.4), id, 0.8);
      // the features, drawn in colour, then again as a mask of where the painter keeps them crisp
      const features = (g, first) => {
        // The ear, seen from the side as a C leaning back about fifteen degrees: the rolled rim (helix) round the top and
        // the back down to the soft lobe, the ridge inside it (antihelix), the bowl (concha) running into the opening,
        // and the small flap in front of the opening (tragus). Thin flesh, so warmer and redder than the face. Its
        // points are given upright about the ear's opening and leaned back as they are placed.
        const EAR = ([x, y]) => { const a = -0.26, c = Math.cos(a), n = Math.sin(a); return P([x * c - y * n - 0.2, x * n + y * c + 0.6]); };
        const earPath = pts => smooth(pts.map(EAR));
        const outer = [[0.7, -3.0], [-0.2, -4.0], [-1.5, -4.3], [-2.7, -3.7], [-3.4, -2.3], [-3.5, -0.4], [-3.1, 1.3], [-2.4, 2.5],
          [-1.6, 3.4], [-0.7, 3.7], [0.0, 3.2], [0.3, 2.3], [0.5, 1.6], [1.05, 0.9], [0.95, 0.0], [0.5, -0.7], [0.7, -1.8]];
        const ear = earPath(outer);
        // the ear's own colour over the skin, and a soft shadow it throws on the head behind its rim
        g.save(); g.globalAlpha = 0.5;
        g.fillStyle = 'rgba(60,25,25,0.6)'; g.fill(smooth(outer.slice(1, 10).map(([x, y]) => [x - 0.5, y + 0.2]).concat([[-0.6, 2.6], [-1.4, -2.8]]).map(EAR)));
        g.restore();
        g.fillStyle = 'rgba(214,118,98,0.75)'; g.fill(ear);
        // the bowl, deepest at the opening, and the shadow under the rim's fold
        const bowl = earPath([[-0.3, -1.0], [-1.2, -0.9], [-1.7, 0.3], [-1.3, 1.6], [-0.3, 1.7], [0.45, 0.9], [0.4, -0.2]]);
        const bg2 = g.createRadialGradient(...EAR([0.25, 0.3]), 0, ...EAR([0.25, 0.3]), 1.9 * s);
        bg2.addColorStop(0, 'rgba(70,24,22,0.85)'); bg2.addColorStop(1, 'rgba(120,50,42,0.25)');
        g.fillStyle = bg2; g.fill(bowl);
        g.fillStyle = 'rgba(120,48,40,0.35)'; g.fill(earPath([[-0.4, -3.4], [-1.5, -3.7], [-2.6, -3.1], [-3.0, -1.6], [-2.9, 0.4], [-2.5, 0.2], [-2.5, -1.5], [-2.1, -2.6], [-1.3, -3.0]]));
        // light catching the rim's roll and the top of the lobe
        g.strokeStyle = 'rgba(245,170,140,0.55)'; g.lineWidth = 0.32 * s; g.lineCap = 'round';
        g.beginPath(); [[-0.6, -3.8], [-1.7, -4.0], [-2.8, -3.3], [-3.25, -1.8]].map(EAR).forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.stroke();
        // the lines a painter keeps sharp: the outer edge, the rim's inner fold and the ridge inside it
        g.strokeStyle = 'rgba(95,42,36,0.7)'; g.lineWidth = 0.22 * s; g.stroke(ear);
        g.strokeStyle = 'rgba(95,42,36,0.6)'; g.lineWidth = 0.2 * s;
        g.beginPath(); [[0.1, -1.3], [-0.3, -3.1], [-1.5, -3.5], [-2.6, -2.9], [-2.95, -1.4], [-2.7, 0.6], [-2.1, 1.9]].map(EAR).forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.stroke();
        g.beginPath(); [[-2.0, 2.1], [-2.1, 0.3], [-1.6, -1.5], [-0.8, -2.5]].map(EAR).forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.stroke();
        // the nostril's wing and its shadow
        g.strokeStyle = 'rgba(110,50,45,0.7)'; g.lineWidth = 0.3 * s;
        g.beginPath(); g.moveTo(...P([11.7, 3.8])); g.bezierCurveTo(...P([10.9, 2.6]), ...P([10.0, 3.3]), ...P([10.6, 4.55])); g.stroke();
        g.fillStyle = 'rgba(70,30,30,0.55)'; g.beginPath(); g.ellipse(...P([11.0, 4.3]), 0.55 * s, 0.25 * s, 0.3, 0, TAU); g.fill();
        // the lips: upper and lower, the line between, corners lifted by a smile or pulled down by a frown
        const sm = (f.smile || 0) - (f.frown || 0), open = f.open || 0;
        const corner = P([8.9, 7.2 - 0.55 * sm]);
        g.fillStyle = look.lip;
        const upper = new env.Path2D(); upper.moveTo(...P([10.9, 6.45])); upper.quadraticCurveTo(...P([10.2, 6.3]), ...corner); upper.quadraticCurveTo(...P([9.9, 7.35]), ...P([10.5, 7.3])); upper.closePath(); g.fill(upper);
        const lower = new env.Path2D(); lower.moveTo(...P([10.45, 7.35 + open])); lower.quadraticCurveTo(...P([9.8, 7.5 + open]), ...corner); lower.quadraticCurveTo(...P([9.9, 8.35 + open]), ...P([10.55, 8.15 + open])); lower.closePath(); g.fill(lower);
        g.strokeStyle = 'rgba(70,25,25,0.9)'; g.lineWidth = 0.32 * s;
        g.beginPath(); g.moveTo(...P([10.45, 7.32])); g.quadraticCurveTo(...P([9.8, 7.4 - 0.25 * sm]), ...corner); g.stroke();
        // the eye: an almond between the lids, the iris toward the front, a catchlight, closing in a blink
        const lidOpen = clamp(1 - (f.blink || 0)), lookDown = f.lookDown || 0, wide = f.wide || 0;
        // a tired upper lid hangs lower, most over the middle of the eye
        const upLid = k => P([lerp(7.1, 9.55, k), -1.95 - 0.25 * wide + 0.45 * lookDown + (1 - lidOpen) * 1.15 - Math.sin(k * Math.PI) * 0.28 * lidOpen
          + tired * lidOpen * (0.05 + 0.1 * Math.sin(k * Math.PI))]);
        const loLid = k => P([lerp(7.2, 9.45, k), -0.68 + Math.sin(k * Math.PI) * 0.12]);
        g.keepFills = true;
        if (lidOpen > 0.08) {
          const eye = new env.Path2D(); eye.moveTo(...upLid(0));
          for (let k = 0.1; k <= 1.001; k += 0.1) eye.lineTo(...upLid(k));
          for (let k = 1; k >= -0.001; k -= 0.1) eye.lineTo(...loLid(k));
          eye.closePath();
          g.fillStyle = '#d9cfc6'; g.fill(eye);
          g.save(); g.clip(eye);
          if (tired > 0) {
            // tired: the white flushed pink, red toward its corners, and fine veins running in from them
            g.fillStyle = `rgba(215,125,115,${0.38 * tired})`; g.fill(eye);
            for (const [c, r, a] of [[[7.1, -1.3], 1.4, 0.85], [[9.6, -1.25], 0.7, 0.6]]) {
              const rg = g.createRadialGradient(...P(c), 0, ...P(c), r * s);
              rg.addColorStop(0, `rgba(190,35,40,${a * tired})`); rg.addColorStop(1, 'rgba(190,35,40,0)');
              g.fillStyle = rg; g.fill(eye);
            }
            // more veins show as the eye tires, each a little thicker and redder
            g.strokeStyle = `rgba(160,15,25,${0.55 + 0.4 * tired})`; g.lineWidth = (0.05 + 0.045 * tired) * s; g.lineJoin = 'round';
            VEINS.forEach((v, i) => {
              if (tired <= i * 0.12) return;
              g.beginPath(); v.forEach((q, j) => j ? g.lineTo(...P(q)) : g.moveTo(...P(q))); g.stroke();
            });
          }
          const ic = P([8.95 + 0.18 * (f.lookAhead ?? 0.5), -1.25 + 0.38 * lookDown]);
          const irisG = g.createRadialGradient(...ic, 0, ...ic, 0.6 * s); irisG.addColorStop(0, look.iris); irisG.addColorStop(0.7, look.iris); irisG.addColorStop(1, '#1a0f0a');
          g.fillStyle = irisG; g.beginPath(); g.ellipse(ic[0], ic[1], 0.45 * s, 0.64 * s, 0, 0, TAU); g.fill();
          g.fillStyle = '#0d0807'; g.beginPath(); g.ellipse(ic[0] + 0.12 * s, ic[1], 0.18 * s, 0.3 * s, 0, 0, TAU); g.fill();
          g.fillStyle = 'rgba(60,35,35,0.45)'; g.beginPath(); g.moveTo(...upLid(0)); for (let k = 0.1; k <= 1.001; k += 0.1) g.lineTo(...upLid(k)); g.lineTo(...add(upLid(1), [0, (0.5 + 0.2 * tired) * s])); g.lineTo(...add(upLid(0), [0, (0.5 + 0.2 * tired) * s])); g.fill();
          g.restore();
          // the catchlight is drawn bright and lit by nothing, so the lamp's glint always shows
          if (lidOpen > 0.5) {
            const cl = new env.Path2D(); cl.arc(ic[0] + 0.16 * s, ic[1] - 0.3 * s, 0.13 * s, 0, TAU);
            g.fillStyle = 'rgba(255,252,245,1)'; g.fill(cl); if (first) { Ly.dat.fillStyle = data(255); Ly.dat.fill(cl); }
          }
        }
        g.keepFills = false;
        // the lid: a thick lash line along its edge, lashes, the crease above, the lower lid's rim
        g.strokeStyle = 'rgba(22,12,10,0.95)'; g.lineWidth = 0.58 * s; g.lineCap = 'round';
        g.beginPath(); g.moveTo(...upLid(0)); for (let k = 0.1; k <= 1.001; k += 0.1) g.lineTo(...upLid(k)); g.stroke();
        g.strokeStyle = 'rgba(28,16,12,0.8)'; g.lineWidth = 0.18 * s;
        for (let i = 0; i < 4; i++) { const p = upLid(0.55 + i * 0.12); g.beginPath(); g.moveTo(...p); g.lineTo(p[0] + 0.5 * s, p[1] - 0.25 * s); g.stroke(); }
        g.strokeStyle = `rgba(120,65,55,${0.45 + 0.2 * tired})`; g.lineWidth = 0.24 * s;
        g.beginPath(); g.moveTo(...P([7.4, -2.65 + 0.3 * (1 - lidOpen) + 0.12 * tired])); g.quadraticCurveTo(...P([8.6, -3.05 + 0.3 * (1 - lidOpen) + 0.12 * tired]), ...P([9.65, -2.35])); g.stroke();
        g.strokeStyle = 'rgba(150,80,70,0.4)'; g.lineWidth = 0.16 * s;
        g.beginPath(); g.moveTo(...loLid(0)); for (let k = 0.1; k <= 1.001; k += 0.1) g.lineTo(...loLid(k)); g.stroke();
        if (tired > 0) {
          // tired: the lower lid's rim heavier and red, and the crease of the bag beneath it
          g.strokeStyle = `rgba(170,55,60,${0.6 * tired})`; g.lineWidth = (0.12 + 0.08 * tired) * s;
          g.beginPath(); g.moveTo(...loLid(0)); for (let k = 0.1; k <= 1.001; k += 0.1) g.lineTo(...loLid(k)); g.stroke();
          g.strokeStyle = `rgba(100,50,60,${0.35 * tired})`; g.lineWidth = 0.16 * s;
          g.beginPath(); g.moveTo(...P([7.5, 0.0])); g.quadraticCurveTo(...P([8.3, 0.62]), ...P([9.15, 0.12])); g.stroke();
        }
        // the brow, hair by hair: raised at its inner (front) end in sorrow, drawn down in concentration
        const bu = f.browUp || 0, bd = f.browDown || 0, sad = f.sad || 0;
        const brow = k => P([lerp(6.2, 10.1, k), -3.35 - 0.5 * bu + 0.4 * bd - Math.sin(k * Math.PI) * (0.7 + 0.2 * bu) - k * (0.2 * bu - 0.5 * bd + 0.9 * sad) + k * 0.15]);
        g.strokeStyle = look.brow; g.lineCap = 'round';
        for (let i = 0; i < 26; i++) {
          const k = i / 25, p = brow(k), w = Math.sin(clamp(k * 1.15) * Math.PI) * 0.55 + 0.25;
          g.globalAlpha = 0.85; g.lineWidth = 0.16 * s;
          g.beginPath(); g.moveTo(p[0] - 0.15 * s, p[1] + w * 0.5 * s); g.lineTo(p[0] + 0.35 * s, p[1] - w * 0.5 * s); g.stroke();
        }
        g.globalAlpha = 1;
        // the mask keeps the whole brow crisp, so no broad stroke starts between its hairs and smears them
        if (!first && (look.planes ?? 1) > 0) {
          g.lineWidth = 1.1 * s; g.beginPath();
          for (let i = 0; i <= 12; i++) { const p = brow(i / 12); if (i) g.lineTo(...p); else g.moveTo(...p); }
          g.stroke();
        }
      };
      features(g, true);
      if (Ly.loose) features(maskOf(Ly.loose), false);
      return { eye: P([8.95, -1.25]), mouth: P([10.4, 7.3]), nose: P([13, 3.55]) };
    }
    // hair: a mass over the skull in clumps, lit by its solids; for him a fringe swept forward, for her a ponytail
    function hair(Ly, look, style, id, z, s = 0.9) {
      const P = p => mul(p, s);
      const pts = style === 'pony'
        ? [[7.9, -9.6], [6, -12.6], [0, -14.1], [-6.5, -12], [-9.6, -6], [-9.8, -0.5], [-8, 2.5], [-5.5, 1], [-3, -3.5], [1.5, -6.3], [5, -8.2]]
        : [[10.0, -5.4], [9.4, -9], [7.4, -12.4], [0, -14.4], [-6.8, -12.4], [-9.8, -6.2], [-9.9, -0.4], [-8.4, 4.4], [-6.6, 7.6],
           [-5.2, 7.4], [-3.4, 4.6], [-2.6, 1.0], [-1.4, -3.0], [0.8, -4.0], [2.2, -3.0], [2.6, -6.4], [6.6, -7.2], [8.6, -6]];
      const path = smooth(pts.map(P));
      fill(Ly, path, look.hair, id, { spec: 0.12, loose: 0.62 });
      const g = Ly.alb;
      g.save(); g.clip(path); g.lineCap = 'round';
      for (let i = 0; i < 22; i++) {
        const k = i / 21, y0 = lerp(-14, -1, k) + Math.sin(i * 2.3) * 0.8;
        g.strokeStyle = i % 2 ? 'rgba(20,12,8,0.16)' : 'rgba(160,120,90,0.1)'; g.lineWidth = (i % 2 ? 0.35 : 0.55) * s;
        g.beginPath(); g.moveTo(...P([10 - k * 3.5, y0 * 0.55 - 4.5])); g.bezierCurveTo(...P([4, y0 - 2.4]), ...P([-3, y0 - 1]), ...P([-9.6, y0 + 4.5])); g.stroke();
      }
      g.restore();
      const H = p => Ly.headTo(P(p));
      sphere(Ly, H([-1.6, -3.4]), 10.0 * s, z + 0.3, id, 4);
      cap(Ly, H([4, -9]), H([9, -6]), 3.2 * s, 2.0 * s, z + 6.5, id, 4);
      if (style === 'pony') {
        const tail = smooth([[-8.6, -6.5], [-11.5, -4], [-13, 4], [-12, 13], [-10.2, 14.5], [-10.4, 6], [-8.8, -1]].map(P));
        fill(Ly, tail, look.hair, id, { spec: 0.12, loose: 0.62 });
        cap(Ly, H([-10, -4]), H([-11.2, 12]), 2.2 * s, 1.4 * s, z - 2, id);
      }
    }
    // Long loose hair, parted on the near side: a crown with volume over the skull, the side falling over the ear to
    // frame the face, and locks hanging from the back of the head past the shoulders and down the back, lying on it
    // and ending in separate points. The crown turns with the head while the locks hang under gravity, so they trail
    // a turn or shake of the head. G: hd places a head point in the figure, down is the way gravity pulls there, body
    // the back's outline from the skull down, sway (radians, + toward the face) swings the locks' ends, and stride, a
    // walk's phase, trails them and bounces them on each footfall.
    const LONG = {
      crown: [[7.9, -8.9], [8.7, -10.1], [8.4, -12.5], [6.2, -14.3], [2.0, -15.4], [-3.2, -15.3], [-7.6, -13.6], [-10.8, -9.6],
        [-12.0, -4.2], [-12.3, 1.2], [-11.6, 5.6], [-6.0, 8.2], [-1.0, 9.0], [2.2, 8.4], [2.6, 4.5], [3.0, 1.2], [3.7, -2.0], [5.0, -5.0], [6.5, -7.4]],
      // the strands' way from the part over the head: the front one past the temple and over the ear, the back one
      // down the back of the skull, the rest between
      front: [[7.0, -13.6], [6.8, -9.4], [3.4, -3.5], [2.2, 8.0]],
      back: [[-4.0, -14.9], [-9.2, -13.6], [-12.0, -6.5], [-11.4, 2.5]],
      // each lock: its root on the head, the way it leaves it, its length below the base of the neck, the curl at its
      // tip (centimetres, + forward), and its place across the hair from the back (0) to the front (1)
      locks: [
        { root: [-9.8, -1.0], dir: [-0.1, 1], len: 22.0, curl: -1.1, at: 0 },
        { root: [-9.0, 2.5], dir: [-0.05, 1], len: 24.5, curl: 0.5, at: 0.2 },
        { root: [-7.0, 5.0], dir: [0, 1], len: 21.0, curl: -0.7, at: 0.4 },
        { root: [-4.5, 6.6], dir: [0.05, 1], len: 23.5, curl: 0.8, at: 0.6 },
        { root: [-1.2, 7.4], dir: [0.1, 1], len: 19.0, curl: -0.4, at: 0.8 },
        { root: [1.4, 7.0], dir: [0.12, 1], len: 16.0, curl: 1.0, at: 1 },
      ],
    };
    const mix2 = (p, q, k) => [lerp(p[0], q[0], k), lerp(p[1], q[1], k)];
    const bez = ([a, b, c, d], t) => { const u = 1 - t; return [0, 1].map(i => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i]); };
    // a polygon turned to wind the same way as every other, so overlapping ones fill and clip as one
    const wound = pts => { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a < 0 ? pts : pts.slice().reverse(); };
    // points along a line moved across it by f of a half-width hw(i)
    const across = (line, f, hw) => line.map((p, i) => { const t = unit(sub(line[Math.min(line.length - 1, i + 1)], line[Math.max(0, i - 1)])); return add(p, mul(perp(t), f * hw(i))); });
    function longHair(Ly, look, id, z, G) {
      const { hd, s } = G, down = G.down || [0, 1];
      // a frame with v down the way gravity pulls and u across it, forward
      const A = [down[1], -down[0]], U = p => dot(p, A), V = p => dot(p, down), at = (u, v) => add(mul(A, u), mul(down, v));
      const body = G.body.map(p => [U(p), V(p)]);
      // how far back the body reaches at a height, for the hair to lie on it
      const backU = v => {
        let best = null;
        for (let i = 0; i + 1 < body.length; i++) {
          const p = body[i], q = body[i + 1], lo = Math.min(p[1], q[1]), hi = Math.max(p[1], q[1]);
          if (v < lo || v > hi || hi - lo < 1e-6) continue;
          const u = lerp(p[0], q[0], (v - p[1]) / (q[1] - p[1])); best = best === null ? u : Math.min(best, u);
        }
        if (best !== null) return best;
        const top = body.reduce((m, p) => p[1] < m[1] ? p : m), bot = body.reduce((m, p) => p[1] > m[1] ? p : m);
        return v < top[1] ? top[0] : bot[0];
      };
      const vSh = V(G.neckBase);
      // a swing forward is checked by the back, so it moves the ends half as far as one back
      const sw = (G.sway || 0) + (G.stride === undefined ? 0 : -0.07 - 0.05 * Math.sin(G.stride * TAU * 2));
      const locks = LONG.locks.map(L => {
        const q0 = hd(L.root), q1 = hd(add(L.root, mul(unit(L.dir), 3.5)));
        const u1 = U(q1), v1 = V(q1), Lh = vSh + L.len - v1, M = 6;
        const slope = clamp((u1 - U(q0)) / Math.max(0.5, v1 - V(q0)), -1.5, 1.5);
        const line = [q0, q1];
        const ks = Array.from({ length: M - 1 }, (_, i) => (i + 1) / M).concat([1 - 3.5 / Lh, 1]);
        for (const k of ks) {
          // it falls from the head, bending to hang straight, unless the back is in the way; then it lies on it, the
          // front locks over the shoulder and across the back
          const v = v1 + Lh * k, d = v - v1;
          const ug = u1 + slope * 3 * (1 - Math.exp(-d / 3));
          const kb = clamp((v - vSh) / 22), band = lerp(8, 4.6, kb), th = lerp(0.7, 0.2, kb);
          const u = Math.min(ug, backU(v) - th + L.at * band) + sw * d * k * (sw > 0 ? 0.5 : 1) + L.curl * k * k * k;
          line.push(at(u, v));
        }
        // narrow where it leaves the crown, full below, thinning down its length to an end that tapers to a point
        const hw = i => i >= line.length - 1 ? 0.05 : i === 0 ? 1.2 : lerp(2.2, 1.0, (i - 1) / (line.length - 3));
        const outline = across(line, 1, hw).concat(across(line, -1, hw).reverse().slice(1));
        // a thinner wisp parting from its end, shorter and curling the other way
        const n = line.length, side = L.at * 6 % 2 < 1 ? 1 : -1, wisp = [line[n - 4], add(line[n - 3], at(0.5 * side, 0)), add(line[n - 2], at(1.1 * side, -0.5)), add(line[n - 1], at(1.6 * side - 0.5 * L.curl, -2.2))];
        const whw = i => [0.7, 0.6, 0.4, 0.04][i];
        return { line, hw, wisp, path: smooth(wound(outline)), wispPath: smooth(wound(across(wisp, 1, whw).concat(across(wisp, -1, whw).reverse().slice(1)))) };
      });
      const mass = new env.Path2D(); mass.addPath(smooth(wound(LONG.crown.map(hd))));
      for (const L of locks) { mass.addPath(L.path); mass.addPath(L.wispPath); }
      fill(Ly, mass, look.hair, id, { spec: 0.12, loose: 0.6 });
      const g = Ly.alb, strk = (c, pts, style, w) => { c.strokeStyle = style; c.lineWidth = w; c.stroke(smooth(pts, false)); };
      g.save(); g.clip(mass); g.lineCap = 'round'; g.lineJoin = 'round';
      // the hair under the back of the skull, and where it meets the neck, lies in its own shadow
      for (const [c, r, a] of [[[-5.5, 9], 8, 0.55], [[1.5, 9.5], 4.5, 0.45]]) {
        const gr = g.createRadialGradient(...hd(c), 0, ...hd(c), r * s); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fill(mass);
      }
      // strands from the part over the crown and down the side, dark and light by turns
      const N = 18, strands = [];
      for (let i = 0; i < N; i++) {
        const k = i / (N - 1), curve = LONG.front.map((p, n) => mix2(p, LONG.back[n], k));
        const pts = []; for (let t = 0; t <= 1.001; t += 1 / 12) pts.push(hd(add(bez(curve, t), [Math.sin(i * 2.3 + t * 5) * 0.25, 0])));
        strands.push(pts);
        strk(g, pts, i % 2 ? 'rgba(0,0,0,0.3)' : 'rgba(150,115,90,0.16)', (i % 2 ? 0.22 : 0.4) * s);
      }
      // down each lock, and a dark parting down its front edge from halfway to the tip
      for (const L of locks) {
        for (const [f, style, w] of [[0.55, 'rgba(0,0,0,0.35)', 0.2], [-0.1, 'rgba(150,115,90,0.16)', 0.35], [-0.6, 'rgba(0,0,0,0.3)', 0.18]]) strk(g, across(L.line, f, L.hw), style, w);
        strk(g, across(L.line, -0.92, L.hw).slice(3), 'rgba(0,0,0,0.5)', 0.3);
      }
      // a band of sheen across the crown, fading at its ends and broken by a few strands catching more of it, shining
      // in the data layer too
      const band = strands.map(pts => mix2(pts[3], pts[4], 0.5));
      const fade = a => { const gr = g.createLinearGradient(...band[0], ...band[band.length - 1]); for (const [o, k] of [[0, 0], [0.3, 1], [0.7, 1], [1, 0]]) gr.addColorStop(o, `rgba(190,150,118,${a * k})`); return gr; };
      strk(g, band, fade(0.16), 2.4 * s); strk(g, band, fade(0.2), 1.1 * s);
      strands.forEach((pts, i) => { if (i % 2 === 0 && i > 1 && i < N - 2) strk(g, pts.slice(3, 5 + (i % 4 ? 0 : 1)), 'rgba(205,165,130,0.28)', 0.28 * s); });
      Ly.dat.save(); Ly.dat.clip(mass); Ly.dat.lineCap = 'round'; strk(Ly.dat, band.slice(3, -3), data(id, 0.4), 1.4 * s); Ly.dat.restore();
      g.restore();
      // a few stray strands: one off the crown, one by the cheek, and some past the locks' ends, kept crisp
      const strays = [[hd([2, -15.0]), hd([-0.5, -16.5]), hd([-3.6, -16.0])], [hd([6.0, -6.6]), hd([4.6, -2.2]), hd([4.2, 3.2])]];
      for (const j of [0, 3, 4]) {
        const L = locks[j].line, n = L.length, out = j ? 1.6 : -1.6;
        strays.push([L[n - 3], add(L[n - 2], at(out * 0.5, 0)), add(L[n - 1], at(out, -0.8))]);
      }
      for (const c of [g, Ly.dat].concat(Ly.loose ? [Ly.loose] : [])) {
        c.save(); c.lineCap = 'round';
        if (c === g) c.globalAlpha = 0.75;
        for (const st of strays) strk(c, st, c === g ? look.hair : c === Ly.dat ? data(id, 0.12) : '#000', 0.12 * s);
        c.restore();
      }
      // solids: the crown's dome, the swell off the forehead, the side over the ear, and each lock
      sphere(Ly, hd([-1.6, -3.6]), 10.8 * s, z + 0.3, id, 4);
      cap(Ly, hd([4, -10.5]), hd([8.2, -10.2]), 3.0 * s, 2.2 * s, z + 6.3, id, 4);
      cap(Ly, hd([3, -5]), hd([0.5, 7]), 3.4 * s, 3.0 * s, z + 5.5, id, 4);
      const n = locks[0].line.length, mid = i => mul(locks.reduce((m, L) => add(m, L.line[i]), [0, 0]), 1 / locks.length);
      cap(Ly, hd([-7, -2]), mid(3), 4.6, 4.0, z + 3, id, 5); cap(Ly, mid(3), mid(5), 4.0, 3.0, z + 1.5, id, 5);
      locks.forEach((L, j) => cap(Ly, L.line[4], L.line[n - 2], 1.7, 1.0, z + 2 + j * 0.4, id, 2.5));
    }

    // ---------- the body ----------
    // Draw a figure into the layers. pose:
    //   lean: the torso's forward lean (radians); neck and head: further tilt forward
    //   hip: the hip joint, standing [0, -92]
    //   legs: { r: { knee, ankle, toe }, l: {...} }, or omitted for standing
    //   arms: { r: { wr, hand: angle, roll, grip: Hand2D pose or name, gripKind, elbow: [x, y] the elbow's way }, l: {...} }
    //   face: { blink, lookDown, lookAhead, wide, browUp, browDown, sad, smile, frown, open, tired (0 to 1: bloodshot
    //     eyes, heavy lids and bags) }
    // o: { idBase, z (the figure's middle toward the viewer), hair ('fringe', 'pony' or 'long'), sway (radians, + toward
    // the face: long hair's ends swung, for a turn or shake of the head), down (gravity in the figure, [0, 1] unless
    // placed turns it) }. Long hair also trails and bounces with a walk from walkLegs. Returns the joints and where the
    // hands grip.
    function draw(Ly, look, pose, o = {}) {
      const id0 = o.idBase || 20, Z = o.z || 0, I = k => id0 + ID[k];
      const lean = pose.lean || 0, hip = pose.hip || [0, -92];
      const up = rot([0, -1], lean), fw = rot([1, 0], lean);
      const neckBase = add(hip, mul(up, 52));
      const sh = { r: add(add(hip, mul(up, 45)), mul(fw, -1.5)), l: add(add(hip, mul(up, 46.5)), mul(fw, 1.5)) };
      const J = { hip, neckBase, sh, grip: {} };
      const legs = pose.legs || {
        l: { knee: [hip[0] - 3, -48], ankle: [hip[0] - 7, -7], toe: [hip[0] + 9, 0] },
        r: { knee: [hip[0] + 2, -48], ankle: [hip[0] + 1, -7], toe: [hip[0] + 17, 0] },
      };
      const arms = pose.arms || {};
      const solve = side => {
        const A = arms[side]; if (!A) return null;
        // an arm can be given by its elbow and wrist outright, or by its wrist alone, the elbow then solved
        if (A.el) return { s: sh[side], e: A.el, w: A.wr, A };
        const r = twoBone(sh[side], A.wr, 29, 26.5, A.elbow || [-0.35, 1]);
        return { s: sh[side], e: r.j, w: r.w, A };
      };
      const AR = { l: solve('l'), r: solve('r') };
      J.arm = AR;
      if (AR.l) arm(Ly, look, AR.l, I('farArm'), I('farHand'), Z - 16, true, J);
      for (const [side, k] of [['l', -1], ['r', 1]]) {
        const Lg = legs[side], h0 = add(hip, [side === 'l' ? -1 : 1, 0]), id = I(side === 'l' ? 'farLeg' : 'nearLeg'), z = Z + k * 9;
        // the foot's outline is given for a foot flat on the floor; turned to lie along the ankle-to-toe line, it can
        // point back as a kneeling foot does
        const fa = Math.atan2(Lg.toe[1] - Lg.ankle[1], Lg.toe[0] - Lg.ankle[0]) - Math.atan2(7, 16);
        const atA = d => add(Lg.ankle, rot(d, fa)), atT = d => add(Lg.toe, rot(d, fa));
        const pants = look.pants === 'denim' ? { tex: 'denim', tile: 26, ang: Math.atan2(Lg.knee[1] - h0[1], Lg.knee[0] - h0[0]) } : look.pants;
        const thigh = limbPath(h0, Lg.knee, [[-0.05, 8.6], [0.4, 8.2], [0.85, 6.6], [1.05, 6.2]], [[-0.05, 8.2], [0.45, 7.4], [0.9, 6.0], [1.05, 5.8]]);
        const shin = limbPath(Lg.knee, Lg.ankle, [[-0.06, 6.4], [0.3, 6.0], [0.95, 4.8], [1.04, 4.6]], [[-0.06, 6.0], [0.3, 6.6], [0.75, 5.0], [1.04, 4.6]]);
        if (look.shorts) {
          // bare legs, and shorts over the top of the thigh to a hem a third of the way to the knee
          fill(Ly, thigh, look.skin, id, { spec: 0.03, skin: true }); fill(Ly, shin, look.skin, id, { spec: 0.03, skin: true });
          const hem = add(h0, mul(sub(Lg.knee, h0), 0.38));
          fill(Ly, limbPath(add(h0, mul(unit(sub(Lg.knee, h0)), -3)), hem, [[0, 9.6], [1, 9.0]], [[0, 9.2], [1, 8.4]]), look.pants, id, { loose: 0.85 });
          const foot = smooth([atA([-4, -2]), atA([2.5, -2.5]), atT([-2, -2.2]), atT([0.8, -0.8]), atT([0, 0]), atA([-5, 0])]);
          fill(Ly, foot, look.skin, id, { spec: 0.03, skin: true });
          skinCap(Ly, look, atA([-2, -1.5]), atT([-1.5, -1]), 2.6, 1.6, z, id);
        } else { fill(Ly, thigh, pants, id, { loose: 0.85 }); fill(Ly, shin, pants, id, { loose: 0.85 }); }
        cap(Ly, h0, Lg.knee, 8.2, 6.2, z, id); cap(Ly, Lg.knee, Lg.ankle, 6.2, 4.6, z, id);
        if (look.shoe) {
          const shoe = smooth([atA([-5, -2]), atA([3, -3]), atT([-2, -3.6]), atT([1.2, -1.2]), atT([0, 0]), atA([-6, 0])]);
          fill(Ly, shoe, look.shoe, I('shoes'), { spec: 0.25 });
          cap(Ly, atA([-3, -2]), atT([-2, -1.6]), 3.6, 2.4, z, I('shoes'));
        }
      }
      // the head's place, needed first so the neck can reach up into it
      const tilt = lean + (pose.neck || 0) + (pose.head || 0);
      // the neck rises about six centimetres from the top of the back to the jaw's angle, leaning forward of the
      // torso as a neck does, and further as the head bows
      const neckTop = add(neckBase, mul(rot(up, (pose.neck || 0) * 0.8 + 0.3), 6.2));
      const s = 0.9, jt = mul(JOINT, s);
      const toWorld = p => add(neckTop, rot(sub(p, jt), tilt));
      const hd = p => toWorld(mul(p, s));
      const tp = (x, y) => add(add(hip, mul(fw, x)), mul(up, y));
      // The neck, one form with the head: a thick column nearly as deep as the back of the head. Its back runs straight
      // on from the back of the skull, the hair ending at the nape with no step, down into the shirt's back neckline,
      // the slope into the shoulders hidden under the shirt; its front runs from under the chin down the throat into the
      // collar. It is drawn before the
      // shirt, whose collar covers its base, and lit with the head so the two blend without a seam.
      const nape = hd([-7.6, 6.4]), backIn = tp(-7.2, 50.0), throat = hd([4.4, 12.0]), notch = tp(5.0, 51.6);
      const backMid = add(mul(add(nape, backIn), 0.5), mul(unit(perp(sub(backIn, nape))), -0.6));
      const apple = add(mul(add(throat, notch), 0.5), mul(unit(perp(sub(throat, notch))), -0.5));
      const neckPath = smooth([hd([-8.6, 3.2]), nape, backMid, backIn, tp(-6.5, 47.0), tp(-2, 47.0), tp(2, 49.0), notch, apple, throat,
        hd([0.6, 10.2]), hd([-3.0, 8.8]), hd([-6.0, 5.0])]);
      fill(Ly, neckPath, look.skin, I('head'), { spec: 0.03, skin: true });
      if ((look.planes ?? 1) > 0) {
        // painted in planes, the neck is blocked in as its side, the throat turning forward and the back turning away
        const ax = unit(sub(hd([-2.0, 8.0]), neckBase)), fn0 = perp(ax), fn = dot(fn0, fw) < 0 ? mul(fn0, -1) : fn0;
        const nk = facetOf(Ly, look, p => p, 1, I('head'), 2), NECK = [add(neckBase, mul(ax, -4)), hd([-2.0, 6.0]), 9];
        nk(mul(add(neckBase, hd([-2.0, 8.0])), 0.5), Z + 5.4, [fn[0] * 0.05, fn[1] * 0.05, 1], NECK, 1.5);
        nk(mul(add(notch, throat), 0.5), Z + 2.6, [fn[0] * 0.85 - ax[0] * 0.15, fn[1] * 0.85 - ax[1] * 0.15, 0.55], NECK, 1.5);
        nk(mul(add(nape, backIn), 0.5), Z + 3.2, [-fn[0] * 0.8, -fn[1] * 0.8, 0.6], NECK, 1.5);
      } else cap(Ly, neckBase, hd([-2.0, 8.0]), 7.2, 6.6, Z, I('head'), 6);
      // the cord of the neck's muscle from behind the ear to the collarbone, faint
      const g = Ly.alb;
      g.save(); g.clip(neckPath); g.lineCap = 'round';
      g.strokeStyle = 'rgba(120,60,50,0.16)'; g.lineWidth = 0.5;
      g.beginPath(); g.moveTo(...hd([0.4, 9.8])); g.quadraticCurveTo(...tp(1.5, 54), ...tp(3.6, 51.5)); g.stroke();
      const bow = Math.max(0, (pose.neck || 0) + (pose.head || 0));
      g.strokeStyle = `rgba(110,55,45,${0.06 + 0.12 * Math.min(1, bow / 0.3)})`; g.lineWidth = 0.3;
      for (let i = 0; i < 3; i++) {
        const k = 0.25 + i * 0.15, a0 = add(mul(nape, 1 - k), mul(backIn, k)), across = unit(sub(throat, nape));
        g.beginPath(); g.moveTo(...a0); g.quadraticCurveTo(...add(a0, add(mul(across, 1.6), [0, 0.3])), ...add(a0, mul(across, 2.2 - i * 0.3))); g.stroke();
      }
      g.restore();
      // the T-shirt: the chest's swell and the back's line, the hem across the hips, a few folds where he leans
      const shirtPath = smooth([tp(6.4, 51.6), tp(10.5, 46), tp(12.6, 36), tp(12.2, 22), tp(11, 10), tp(10.6, 3), tp(10.2, -3.4), tp(0, -4), tp(-10.6, -3.2), tp(-11.4, 6), tp(-12.6, 22), tp(-12.2, 40), tp(-8.4, 48.6), tp(-4.6, 51.6), tp(0, 50.2), tp(4.6, 51.8)]);
      fill(Ly, shirtPath, { tex: 'cotton', tile: 16, ang: lean, tint: look.shirt }, I('shirt'), { loose: 0.92 });
      g.save(); g.clip(shirtPath); g.lineCap = 'round';
      g.strokeStyle = 'rgba(70,70,90,0.16)'; g.lineWidth = 0.9;
      for (const [a, b, c] of [[[10, 14], [2, 10], [-7, 14]], [[9.5, 5], [1, 2.5], [-9, 6]], [[11, 30], [5, 27], [-2, 30]]]) { g.beginPath(); g.moveTo(...tp(...a)); g.quadraticCurveTo(...tp(...b), ...tp(...c)); g.stroke(); }
      g.strokeStyle = 'rgba(90,90,100,0.28)'; g.lineWidth = 0.5;
      g.beginPath(); g.moveTo(...tp(-10.6, -1.6)); g.lineTo(...tp(10.4, -1.8)); g.stroke();
      g.restore();
      J.shirtBack = [tp(-10.6, -3.2), tp(-11.4, 6), tp(-12.6, 22), tp(-12.2, 40), tp(-8.6, 49.5)];
      cap(Ly, tp(0, 2), tp(0, 44), 14.5, 15.5, Z, I('shirt'), 5);
      cap(Ly, tp(2, 30), tp(4, 44), 9, 10, Z + 4, I('shirt'), 5);
      // the collar's rib, lying round the base of the neck
      g.save(); g.strokeStyle = 'rgba(200,190,170,0.9)'; g.lineWidth = 1.1; g.lineCap = 'round';
      g.beginPath(); g.moveTo(...tp(6.0, 51.6)); g.quadraticCurveTo(...tp(0.5, 49.6), ...tp(-6.0, 50.2)); g.stroke(); g.restore();
      // the head, in its own frame, and the hair on it
      Ly.headTo = toWorld;
      const heads = [Ly.alb, Ly.dat].concat(Ly.loose ? [Ly.loose] : []);
      for (const c of heads) { c.save(); c.translate(...neckTop); c.rotate(tilt); c.translate(-jt[0], -jt[1]); }
      const face = head(Ly, look, pose.face || {}, I('head'), Z, s);
      if (o.hair !== 'long') hair(Ly, look, o.hair || 'fringe', I('hair'), Z, s);
      for (const c of heads) c.restore();
      if (o.hair === 'long') longHair(Ly, look, I('hair'), Z, { hd, s, down: o.down, neckBase, sway: o.sway, stride: legs.phase,
        body: [hd([-9.1, -0.5]), hd([-8.6, 3.2]), nape, backMid, backIn, ...J.shirtBack.slice().reverse()] });
      J.eye = toWorld(face.eye); J.mouth = toWorld(face.mouth); J.head = toWorld([0, -2]); J.tilt = tilt;
      if (AR.r) arm(Ly, look, AR.r, I('nearArm'), I('nearHand'), Z + 16, false, J, I('sleeve'));
      return J;
    }
    // an arm: the shoulder's round, the biceps and triceps, the forearm swelling below the elbow and narrowing to the
    // wrist, the sleeve over the top, and the hand
    function arm(Ly, look, R, id, handId, z, far, J, sleeveId = id) {
      const { s: S, e: E, w: Wr, A } = R;
      const upper = limbPath(S, E, [[-0.12, 5.4], [0.2, 5.6], [0.55, 5.0], [0.95, 4.0], [1.08, 3.6]], [[-0.12, 5.2], [0.3, 4.6], [0.6, 4.6], [0.92, 3.8], [1.1, 3.4]]);
      const fore = limbPath(E, Wr, [[-0.08, 3.8], [0.22, 4.3], [0.6, 3.4], [0.95, 2.6], [1.08, 2.7]], [[-0.1, 3.9], [0.25, 4.1], [0.65, 3.1], [0.95, 2.5], [1.08, 2.6]]);
      fill(Ly, upper, look.skin, id, { spec: 0.03, skin: true });
      fill(Ly, fore, look.skin, id, { spec: 0.03, skin: true });
      skinCap(Ly, look, S, E, 4.8, 3.8, z, id, 3); cap(Ly, E, Wr, 3.8, 2.6, z, id, 3);
      sphere(Ly, add(S, mul(unit(sub(E, S)), 8)), 4.8, z + 0.6, id, 3);
      cap(Ly, add(E, mul(unit(sub(Wr, E)), 2)), add(E, mul(unit(sub(Wr, E)), 9)), 3.9, 3.4, z + 0.5, id, 3);
      const sl = add(S, mul(sub(E, S), 0.5));
      const sleeve = limbPath(add(S, mul(unit(sub(E, S)), -4)), sl, [[-0.1, 6.6], [0.5, 6.8], [1.0, 6.2]], [[-0.1, 6.4], [0.5, 6.2], [1.0, 5.9]]);
      fill(Ly, sleeve, { tex: 'cotton', tile: 16, tint: look.shirt }, sleeveId, { loose: 0.92 });
      cap(Ly, add(S, mul(unit(sub(E, S)), -3)), sl, 6.4, 6.0, z + 1, sleeveId);
      // the hand: a 3D hand drawn at the wrist, turned by the arm's roll, gripping as asked
      const grip = typeof A.grip === 'string' ? HN.pose(A.grip) : (A.grip || HN.pose('rest'));
      const ang = A.hand ?? Math.atan2(Wr[1] - E[1], Wr[0] - E[0]);
      const ho = { wrist: Wr, angle: ang, roll: A.roll || 0, left: far, skin: look.skin, z: z - 0.5, id: handId };
      HN.draw(skinLayers(Ly, look), grip, ho);
      J.grip[far ? 'l' : 'r'] = HN.gripPoint(grip, ho, A.gripKind || A.grip);
    }
    // Draw a figure placed in the world: moved to (x, y) where its feet's origin goes, turned by rot (radians), and
    // mirrored with flip to face -x. Everything the figure draws and every solid it lists is placed the same way.
    // Returns its joints in the world.
    // at.sx, when given, squeezes the figure across, from 1 (facing +x) through 0 to -1 (facing -x), as it turns round
    function placed(Ly, look, pose, o = {}, at = {}) {
      const x = at.x || 0, y = at.y || 0, r = at.rot || 0, f = at.sx ?? (at.flip ? -1 : 1);
      const T = p => { const q = [p[0] * f, p[1]]; return [x + q[0] * Math.cos(r) - q[1] * Math.sin(r), y + q[0] * Math.sin(r) + q[1] * Math.cos(r)]; };
      const ctxs = [Ly.alb, Ly.dat].concat(Ly.loose ? [Ly.loose] : []);
      for (const c of ctxs) { c.save(); c.translate(x, y); c.rotate(r); c.scale(f, 1); }
      const prims = { push: (...ps) => { for (const p of ps) Ly.prims.push({ ...p, a: T(p.a), b: T(p.b), ...(p.plane ? { plane: p.plane.map(q => [...T(q), q[2]]) } : {}) }); } };
      const L2 = { ...Ly, prims };
      let J;
      try { J = draw(L2, look, pose, r ? { down: [f * Math.sin(r), Math.cos(r)], ...o } : o); } finally { for (const c of ctxs) c.restore(); }
      const W = {};
      for (const k of ['hip', 'neckBase', 'eye', 'mouth', 'head']) if (J[k]) W[k] = T(J[k]);
      W.grip = {}; for (const k in J.grip) W.grip[k] = T(J.grip[k]);
      W.arm = {}; for (const k of ['l', 'r']) if (J.arm[k]) W.arm[k] = { s: T(J.arm[k].s), e: T(J.arm[k].e), w: T(J.arm[k].w), A: J.arm[k].A };
      W.shirtBack = (J.shirtBack || []).map(T); W.local = J; W.T = T;
      return W;
    }
    // A walk's legs at phase (0 to 1 a full stride of both feet), the hip at hipY, striding `len` centimetres. A foot
    // plants at phase 0 (near) and 0.5 (far), so walking on the beat plants a foot on every beat.
    function walkLegs(phase, len = 62, hipY = -92) {
      const leg = (p) => {
        const u = ((p % 1) + 1) % 1, stance = u < 0.6;
        const k = stance ? u / 0.6 : (u - 0.6) / 0.4;
        const fx = stance ? lerp(len * 0.35, -len * 0.35, k) : lerp(-len * 0.35, len * 0.35, (1 - Math.cos(k * Math.PI)) / 2);
        const lift = stance ? 0 : Math.sin(k * Math.PI) * 9;
        const ankle = [fx - 1, -7 - lift], toe = [fx + 15, -lift * 0.6];
        // the knee bends forward: of the two places it could be, take the one further toward +x
        const r = twoBone([0, hipY], ankle, 43, 42, [1, 0]);
        const knee = r.j;
        return { knee, ankle, toe };
      };
      return { r: leg(phase), l: leg(phase + 0.5), phase };
    }
    // where a hand's wrist must be for its grip to land on a point
    function wristFor(target, ang, grip, kind, roll = 0, left = false) {
      const p = typeof grip === 'string' ? HN.pose(grip) : grip;
      return HN.wristFor(p, { angle: ang, roll, left }, kind || grip, target);
    }
    // where a figure's shoulder is for a lean, as draw works it out, for solving an arm from its joint angles
    const shoulder = (side, lean = 0, hip = [0, -92]) => add(add(hip, mul(rot([0, -1], lean), side === 'r' ? 45 : 46.5)), mul(rot([1, 0], lean), side === 'r' ? -1.5 : 1.5));
    // A hand put with its grip on the world point w, at angle ang in the figure's own frame, for a figure placed at at.
    // It keeps the point (to) and its side (left), so settle can place it again.
    function reach(w, at, ang, grip, left = false) {
      const p = [(w[0] - (at.x || 0)) * (at.flip ? -1 : 1), w[1] - (at.y || 0)];
      return { wr: wristFor(p, ang, grip, grip, 0, !!left), hand: ang, grip, elbow: [-0.2, 1], to: w, left: !!left };
    }
    // where a pose puts the figure's joints, from a dry run into scratch layers, unsqueezed
    let scratch = null;
    function joints(look, pose, at = {}, o = {}) {
      if (!scratch) { const c = () => env.makeCanvas(4, 4).getContext('2d'); scratch = { alb: c(), dat: c(), loose: c() }; }
      return placed({ ...scratch, prims: [] }, look, pose, { idBase: 0, ...o }, { ...at, sx: undefined });
    }
    // each forearm's angle in the figure's own frame, from a dry run's joints
    const foreOf = (J, sd, at) => { const A = J.arm[sd]; if (!A || !A.e || !A.w) return null; const a = Math.atan2(A.w[1] - A.e[1], A.w[0] - A.e[0]); return at.flip ? Math.PI - a : a; };
    const wrapA = a => a - TAU * Math.floor((a + Math.PI) / TAU);
    // A hand placed by a point and an angle chosen by eye bends at the wrist like a hinge, and the user notices every
    // one. settle turns each such hand back to within lim radians of its forearm's line in the picture and keeps its
    // grip on its point. An arm takes part when it has a hand angle and no elbow (el), so arms posed by Grasp and Typing
    // are left alone. One made by reach is placed again from its point; any other turns about its wrist.
    function settle(look, pose, at = {}, lim = 0.6, o = {}) {
      if (!pose || !pose.arms) return pose;
      const sides = ['l', 'r'].filter(sd => { const a = pose.arms[sd]; return a && a.hand !== undefined && !a.el; });
      let p = pose;
      for (let i = 0; i < 5 && sides.length; i++) {
        const J = joints(look, p, at, o), arms = { ...p.arms }; let moved = false;
        for (const sd of sides) {
          const a = arms[sd], fore = foreOf(J, sd, at); if (fore === null) continue;
          const want = a.want ?? a.hand, ang = fore + clamp(wrapA(want - fore), -lim, lim);
          if (Math.abs(wrapA(ang - a.hand)) < 0.01) continue;
          moved = true;
          arms[sd] = a.to ? { ...a, ...reach(a.to, at, ang, a.grip, a.left), elbow: a.elbow, want } : { ...a, hand: ang, want };
        }
        p = { ...p, arms };
        if (!moved) break;
      }
      return p;
    }
    // How far each wrist bends in the picture, the hand's line against its forearm's, in degrees. A film's probe can
    // return it for every frame, so a whole film is scanned for crooked hands before it is rendered.
    function wristBends(look, pose, at = {}, o = {}) {
      const J = joints(look, pose, at, o), out = {};
      for (const sd of ['l', 'r']) { const fore = foreOf(J, sd, at); if (fore === null) continue; out[sd] = Math.round(wrapA((J.arm[sd].A.hand ?? fore) - fore) * 180 / Math.PI); }
      return out;
    }
    return { draw, placed, walkLegs, fill, cap, sphere, flatAt, smooth, limbPath, wristFor, shoulder, reach, joints, settle, wristBends, HN, LOOKS, ID, UPPER: 29, FORE: 26.5 };
  }

  return { create, LOOKS };
});
