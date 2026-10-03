// Face2D: faces for figures drawn flat, built on a small model of the head in the round and drawn as painted
// shapes, so the ears, eyes, brows, nose and mouth keep their anatomy as the head turns. The head is a stack of
// level slices, each a rounded section, with the brow ridge, the nose, the cheekbones, the lips and the chin raised
// on its front. The features are curves laid on that surface, turned with the head and projected straight onto the
// picture, so the far eye narrows, the nose crosses the far cheek and the mouth foreshortens of its own accord.
//
// The head's frame is in centimetres before the head's scale (0.9 in Focus), as Figure2D draws its profile. The
// ear sits about the origin, x points toward the face, y down and z out of the head's right side. yaw, in degrees,
// turns the head about the upright through its ears. At 90 the head shows its right side and faces +x in the
// picture, at 45 it is in three-quarter view and at 0 it faces the viewer. The layers' canvases come already placed
// in the head's frame, in world centimetres, and headTo maps a point of that frame to the world for the solids.
//
//   const FC = Face2D.create(env);
//   const at = FC.head(layers, look, face, { yaw: 45, s: 0.9, id: 26, z: 0, prop: FC.PROPS.she });
//   FC.hair(layers, look, 'bun', { yaw: 45, s: 0.9, id: 27, z: 0, prop: FC.PROPS.she });
//   FC.hat(layers, look, 'beanie', { yaw: 45, s: 0.9, id: 28, z: 0 });
//   FC.beard(layers, look, face, { yaw: 45, s: 0.9, id: 29, z: 0 });
//
// layers holds { alb, dat, loose, prims, headTo } and look the colours { skin, lip, hair, brow, iris, stubble }. A
// face takes blink, wide, browUp, browDown, sad, smile, frown and open from 0 to 1, and lookDown and lookSide from
// -1 to 1, down and toward the head's right side.
// The hat goes on after the hair. look.beard gives him a full beard, true or { color, length,
// moustache }, drawn after his shirt, since it hangs over the collar.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Face2D = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TAU = Math.PI * 2, DEG = Math.PI / 180;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, u) => a + (b - a) * u;
  const ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const bell = (v, c, w) => Math.exp(-(((v - c) / w) ** 2));
  const add = (a, b) => a.map((v, i) => v + b[i]), sub = (a, b) => a.map((v, i) => v - b[i]), mul = (a, k) => a.map(v => v * k);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + (a.length > 2 ? a[2] * b[2] : 0);
  const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };

  // Each person's proportions, 1 for an average man. eye, mouth, noseLen, noseW, ear, jaw and neck are sizes.
  // forehead is how upright and full the forehead rises before it rounds over, lips the lips' fullness and noseProj
  // how far the nose stands out. chin, brow, cheek and hollow are how strongly those forms show, tilt how much higher
  // the eye's outer corner sits, browArch and browHigh the brow's arch and lift, and lashes and liner the lashes'
  // length and the lash line's weight.
  const PROPS = {
    he: { eye: 1.05, neck: 1, forehead: 1, tilt: 0.08, crease: 1, lashes: 0.8, liner: 0.36, lips: 1, mouth: 1, noseLen: 1, noseProj: 1, noseW: 1, ear: 1, jaw: 1, chin: 1, brow: 1, browArch: 0.32, browThick: 1.15, browHigh: 0, cheek: 1, hollow: 1 },
    she: { eye: 1.12, neck: 0.88, forehead: 1.2, tilt: 0.16, crease: 0.85, lashes: 1.3, liner: 0.44, lips: 1.3, mouth: 0.96, noseLen: 0.9, noseProj: 0.86, noseW: 0.86, ear: 0.92, jaw: 0.88, chin: 0.6, brow: 0.3, browArch: 0.55, browThick: 0.8, browHigh: 0.25, cheek: 1.25, hollow: 0.4 },
  };

  // Landmarks of the average head, after the proportions an artist checks. The eyes sit halfway between the crown
  // and the chin. The brow line, the nose's base and the chin split the face into thirds, the lips part a third of
  // the way from the nose's base to the chin, and the ear runs from the brow line to the nose's base.
  const TOP = -13, CHIN = 11.7, NASION = -1.6, NOSE_BASE = 4.6, STOMION = 6.95;
  const EYE = { x: 7.75, y: (TOP + CHIN) / 2, z: 3.45, r: 1.33 };
  const BROW_Y = EYE.y - 2.0;
  // The face from the brow down, a row every few centimetres. Each row is [y, front, back, half width, x of the
  // widest point, squareness of the front, squareness of the back]. The front is the face without its nose, lips
  // and chin, and below the jaw the rows follow the neck.
  const ROWS = [
    [-2.5, 10.15, -10.0, 8.25, -0.6, 2.6, 2.1],
    [-1.0, 9.55, -9.95, 8.05, -0.4, 2.1, 2.1],
    [0.5, 9.45, -9.6, 7.95, -0.2, 2.0, 2.1],
    [2.0, 9.6, -9.0, 7.8, 0.0, 2.0, 2.1],
    [3.5, 9.85, -8.3, 7.4, 0.1, 2.0, 2.1],
    [4.6, 10.15, -7.6, 7.0, 0.2, 1.95, 2.1],
    [5.6, 10.2, -7.1, 6.7, 0.2, 1.9, 2.0],
    [6.3, 9.9, -6.9, 6.55, 0.15, 1.9, 2.0],
    [7.0, 9.8, -6.75, 6.4, 0.1, 1.9, 2.0],
    [7.65, 9.55, -6.6, 6.25, 0.0, 1.9, 2.0],
    [8.9, 9.55, -6.45, 6.1, -0.3, 1.9, 2.0],
    [10.3, 9.85, -6.35, 6.0, -0.6, 1.9, 2.0],
    [11.2, 9.25, -6.35, 6.0, -0.85, 1.8, 2.0],
    [11.8, 7.8, -6.35, 6.05, -1.0, 1.9, 2.0],
    [12.3, 4.7, -6.4, 6.1, -1.1, 2.0, 2.0],
    [13.5, 4.0, -6.6, 6.15, -1.3, 2.0, 2.0],
    [16.0, 3.0, -7.3, 6.2, -2.0, 2.0, 2.0],
    [21.0, 1.3, -8.8, 6.35, -3.6, 2.0, 2.0],
  ];
  // The nose's bridge in profile, [y, x, half width at its base], from above the root to where it meets the lip.
  const NOSE = [[-2.2, 10.2, 1.0], [-1.6, 10.12, 1.0], [-0.5, 10.6, 1.05], [1.0, 11.4, 1.2], [2.4, 12.25, 1.45], [3.2, 12.8, 1.65],
    [3.6, 12.95, 1.75], [4.0, 12.7, 1.7], [4.3, 12.0, 1.4], [4.55, 11.0, 1.0], [4.8, 10.6, 0.6]];

  // a smooth curve through a table's rows, each [key, ...values], read anywhere between its first and last keys
  function table(rows) {
    const n = rows.length, m = rows[0].length - 1;
    return t => {
      if (t <= rows[0][0]) return rows[0].slice(1);
      if (t >= rows[n - 1][0]) return rows[n - 1].slice(1);
      let i = 0; while (rows[i + 1][0] < t) i++;
      const a = rows[i], b = rows[i + 1], h = b[0] - a[0], u = (t - a[0]) / h, u2 = u * u, u3 = u2 * u;
      const p = rows[Math.max(0, i - 1)], q = rows[Math.min(n - 1, i + 2)], out = [];
      for (let j = 1; j <= m; j++) {
        const m0 = i > 0 ? (b[j] - p[j]) / (b[0] - p[0]) * h : b[j] - a[j];
        const m1 = i + 2 < n ? (q[j] - a[j]) / (q[0] - a[0]) * h : b[j] - a[j];
        out.push((2 * u3 - 3 * u2 + 1) * a[j] + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * b[j] + (u3 - u2) * m1);
      }
      return out;
    };
  }
  // The top of the shaved area across the face as [half width, y]. It runs over the lip, dips beside the mouth's
  // corners and rises along the cheek to the sideburn.
  const BEARD = table([[0, 4.95], [2.6, 5.0], [3.6, 5.3], [5.0, 3.8], [6.5, 1.9], [7.6, 0.3], [8.5, -0.6]]);
  // a superellipse's reach at a fraction u of its width, for squareness p
  const sup = (u, p) => Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, u), p)), 1 / p);

  // ---------- the head in the round ----------
  const models = new Map();
  function model(prop) {
    if (models.has(prop)) return models.get(prop);
    const rows = table(ROWS), crown = rows(-2.5), nose = table(NOSE);
    const zC = 3.35 * prop.mouth;
    const jawK = y => lerp(1, prop.jaw, ease(4.5, 8, y) * (1 - ease(11.5, 13, y))) * lerp(1, prop.neck, ease(11.5, 14, y));
    // A level's section gives its front and back on the midline, its half width and where it is widest, and how
    // square its front and back are. Above the brow the skull closes over the crown as a rounded dome.
    function row(y) {
      if (y >= -2.5) { const r = rows(y); return { xF: r[0], xB: r[1], W: r[2] * jawK(y), xW: r[3], pF: r[4], pB: r[5] }; }
      const t = clamp((-2.5 - y) / (-2.5 - TOP)), xc = -0.4, [xF, xB, W, xW, pF, pB] = crown;
      return { xF: xc + (xF - xc) * sup(t, 2.4 * prop.forehead), xB: xc + (xB - xc) * sup(t, 2.1), W: W * sup(t, 2.2) * (1 + 0.035 * Math.sin(Math.PI * t)), xW: lerp(xW, xc, t), pF, pB };
    }
    // The forms raised on the face, all but the nose. They are the brow ridge, the eye sockets, the cheekbones and
    // the hollows under them, the cheeks beside the mouth, the muzzle over the teeth, the lips and the chin.
    function forms(y, z) {
      const az = Math.abs(z), L = prop.lips;
      const lw = Math.pow(Math.max(0, 1 - (z / zC) ** 2), 0.7);
      return prop.brow * 0.45 * bell(y, BROW_Y + 0.1, 0.8) * (1 - ease(4.4, 5.9, az))
        - 0.3 * bell(y, EYE.y - 0.8, 0.55) * bell(az, 2.4, 0.95)
        + prop.cheek * 0.35 * bell(y, 0.9, 1.1) * bell(az, 5.3, 1.2)
        - prop.hollow * 0.3 * bell(y, 4.6, 1.3) * bell(az, 5.2, 1.0)
        + 0.55 * bell(y, 6.2, 1.6) * bell(az, 4.7, 0.9)
        + 0.65 * ease(3.6, 4.6, y) * (1 - ease(8.4, 9.6, y)) * Math.pow(Math.max(0, 1 - (z / 3.7) ** 2), 1.2)
        + lw * (0.4 * L * bell(y, 6.3 - 0.15 * (L - 1), 0.42 * Math.sqrt(L)) - 0.15 * bell(y, STOMION, 0.14) + 0.45 * L * bell(y, 7.65 + 0.25 * (L - 1), 0.45 * Math.sqrt(L)))
        + prop.chin * 0.7 * bell(y, 10.2, 1.0) * bell(z, 0, 2.3) - 0.25 * bell(y, 8.85, 0.5) * bell(z, 0, 2.2);
    }
    const base = (y, z) => { const r = row(y); return r.xW + (r.xF - r.xW) * sup(Math.abs(z) / r.W, r.pF) + forms(y, z); };
    // how far the nose stands out from the face below its bridge, tabled once, its length scaled from the root
    const NH = [];
    for (let i = 0; i <= 140; i++) { const yy = -2.2 + i * 0.05, [x, w] = nose(yy); NH.push([Math.max(0, x - base(yy, 0)), w]); }
    const noseAt = y => {
      const yy = NASION + (y - NASION) / prop.noseLen, f = (yy + 2.2) / 0.05;
      if (f < 0 || f >= 140) return null;
      const i = Math.floor(f), u = f - i;
      return { h: lerp(NH[i][0], NH[i + 1][0], u) * prop.noseProj, w: lerp(NH[i][1], NH[i + 1][1], u) * prop.noseW };
    };
    const ALA = { y: NASION + (4.0 - NASION) * prop.noseLen, z: 1.55 * prop.noseW };
    function noseForm(y, z) {
      const n = noseAt(y), az = Math.abs(z);
      let b = 0;
      if (n) { const u = az / n.w; if (u < 1) b = n.h * Math.pow(1 - u * u, 1.5); }
      return b + 0.85 * prop.noseW * bell(y, ALA.y, 0.42) * bell(az, ALA.z, 0.5);
    }
    // the face's surface, how far forward it is at height y and z across
    const front = (y, z) => base(y, z) + noseForm(y, z);
    const back = (y, z) => { const r = row(y); return r.xW - (r.xW - r.xB) * sup(Math.abs(z) / r.W, r.pB); };
    const on = (y, z) => [front(y, z), y, z];
    function normal(y, z) {
      const e = 0.04, fy = (front(y + e, z) - front(y - e, z)) / (2 * e), fz = (front(y, z + e) - front(y, z - e)) / (2 * e);
      return unit([1, -fy, -fz]);
    }
    // a level's section as points [x, z], the face's front densest across the nose and then the back of the head
    function slice(y, out) {
      const r = row(y); out.length = 0;
      if (r.W < 1e-3) { out.push([r.xF, 0]); return out; }
      for (let i = -48; i <= 48; i++) { const u = i / 48, z = r.W * Math.sign(u) * Math.pow(Math.abs(u), 1.7); out.push([front(y, z), z]); }
      for (let i = 1; i < 24; i++) {
        const t = Math.PI / 2 * (1 + i / 24), c = -Math.cos(t), sn = Math.sin(t);
        const z = r.W * Math.pow(sn, 2 / r.pB), x = r.xW - (r.xW - r.xB) * Math.pow(c, 2 / r.pB);
        out.push([x, z], [x, -z]);
      }
      out.push([r.xB, 0]);
      return out;
    }
    // The head's outline for a view, from the crown down to y1. Every slice projects to a span of the picture's
    // row at its height, so the outline is the spans' ends, down the front and back up the back.
    function outline(V, y1) {
      const R = [], Lf = [], buf = [], ys = [];
      for (let i = 1; i <= 14; i++) ys.push(TOP + 0.7 * (i / 14) ** 2);
      for (let y = TOP + 0.8; y < y1; y += 0.1) ys.push(y);
      ys.push(y1);
      for (const y of ys) {
        slice(y, buf);
        let mx = -1e9, mn = 1e9;
        for (const [x, z] of buf) { const u = x * V.sn - z * V.cs; if (u > mx) mx = u; if (u < mn) mn = u; }
        R.push([mx, y]); Lf.push([mn, y]);
      }
      return R.concat(Lf.reverse());
    }
    const M = { prop, row, front, back, base, on, normal, slice, outline, noseAt, ALA, zC };
    models.set(prop, M);
    return M;
  }

  // A view of the head turned by yaw degrees. p projects a point of the head onto the picture, d is its depth
  // toward the viewer, and v is the direction to the viewer in the head's frame.
  function view(yaw) {
    const a = yaw * DEG, sn = Math.sin(a), cs = Math.cos(a);
    return {
      yaw, sn, cs, v: [cs, 0, sn], near: sn >= 0 ? 1 : -1,
      p: q => [q[0] * sn - q[2] * cs, q[1]], d: q => q[0] * cs + q[2] * sn,
      // a direction given in the picture (x right, y down, z toward the viewer), in the head's frame
      fromPicture: w => [w[0] * sn + w[2] * cs, w[1], -w[0] * cs + w[2] * sn],
    };
  }

  // A context whose fills and strokes all land in black at full strength, for drawing where the painter keeps the
  // features crisp with the same code. Fills are skipped unless keepFills is set, so only lines and the eyes stay
  // crisp and the lips and the ears are painted with the rest of the skin.
  const maskOf = ctx => new Proxy(ctx, {
    set(t, k, v) { t[k] = k === 'fillStyle' || k === 'strokeStyle' ? '#000' : k === 'globalAlpha' ? 1 : v; return true; },
    get(t, k) {
      if (k === 'fill') return (...a) => { if (t.keepFills) t.fill(...a); };
      const v = t[k]; return typeof v === 'function' ? v.bind(t) : v;
    },
  });
  const data = (id, spec = 0.1, skin = false) => `rgb(${id},${Math.round(spec * 255)},${skin ? 255 : 0})`;

  function create(env) {
    // a path through points, or the points added to a path as one more piece of it
    const poly = (pts, closed = true, p = new env.Path2D()) => {
      pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])));
      if (closed) p.closePath();
      return p;
    };
    // a path through points, smoothed with quadratic curves through their midpoints
    const curve = (pts, closed = false, path = new env.Path2D()) => {
      const n = pts.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (n < 2) return path;
      const start = closed ? mid(pts[n - 1], pts[0]) : pts[0];
      path.moveTo(start[0], start[1]);
      for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) { const m = mid(pts[i], pts[(i + 1) % n]); path.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]); }
      if (!closed) path.lineTo(pts[n - 1][0], pts[n - 1][1]); else path.closePath();
      return path;
    };
    // a colour into the albedo, the object's number and shine into the data, and how loosely to paint it
    function fillLayers(Ly, path, colour, id, o = {}) {
      Ly.alb.fillStyle = colour; Ly.alb.fill(path);
      Ly.dat.fillStyle = data(id, o.spec ?? 0.08, o.skin); Ly.dat.fill(path);
      if (Ly.loose) { Ly.loose.fillStyle = `rgb(${Math.round((o.loose ?? (o.skin ? 0.48 : 0.5)) * 255)},0,0)`; Ly.loose.fill(path); }
    }
    const glow = (g, c, r, col, a) => {
      const gr = g.createRadialGradient(c[0], c[1], 0, c[0], c[1], r);
      gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr; g.fillRect(c[0] - r, c[1] - r, 2 * r, 2 * r);
    };

    // the context shared by one head's drawing, with its model, view and projection onto the canvas
    function setup(o) {
      const prop = o.prop || PROPS.he, s = o.s ?? 0.9, V = view(o.yaw ?? 90), M = model(prop);
      const P = q => { const r = V.p(q); return [r[0] * s, r[1] * s]; };
      const seen = (y, z, m = 0) => dot(M.normal(y, z), V.v) > m;
      return { prop, s, V, M, P, seen, near: V.near, id: o.id ?? 26, Z: o.z || 0, light: o.light || [0.5, -0.6, 0.6] };
    }
    const stroke3 = (g, C, pts) => { g.beginPath(); pts.forEach((q, i) => { const p = C.P(q); i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }); g.stroke(); };

    // ---------- the ear ----------
    // The ear as Figure2D draws it in profile, fitted between the brow line and the nose's base. It has the rolled
    // rim (helix) round the top and back down to the lobe, the ridge inside it (antihelix), the bowl (concha) and
    // the flap before its opening (tragus). In the round its front lies on the side of the head and its rim stands
    // out behind, so it faces outward and a little forward.
    const EAR_Z = 7.65;
    function earPt(C, side, [x, y]) {
      const a = -0.26, c = Math.cos(a), n = Math.sin(a), k = 0.967 * C.prop.ear;
      const xl = (x * c - y * n - 0.2) * k, yl = (BROW_Y + NOSE_BASE) / 2 + (x * n + y * c + 0.6 - 0.565) * k;
      return [xl, yl, side * (EAR_Z - (xl - 1.0) * 0.32)];
    }
    const earFacing = (C, side) => dot(unit([0.32, 0, side]), C.V.v);
    const EAR_OUTER = [[0.7, -3.0], [-0.2, -4.0], [-1.5, -4.3], [-2.7, -3.7], [-3.4, -2.3], [-3.5, -0.4], [-3.1, 1.3], [-2.4, 2.5],
      [-1.6, 3.4], [-0.7, 3.7], [0.0, 3.2], [0.3, 2.3], [0.5, 1.6], [1.05, 0.9], [0.95, 0.0], [0.5, -0.7], [0.7, -1.8]];
    const earPath = (C, side) => curve(EAR_OUTER.map(q => C.P(earPt(C, side, q))), true);
    function ear(g, first, C, side) {
      const fa = earFacing(C, side);
      if (fa < 0.08) return;
      const E = q => C.P(earPt(C, side, q)), path = pts => curve(pts.map(E), true), s = C.s;
      const open = pts => { g.beginPath(); pts.map(E).forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.stroke(); };
      const wide = Math.max(0.3, Math.abs(C.V.sn + side * 0.32 * C.V.cs));
      const outer = path(EAR_OUTER);
      if (first) {
        // a soft shadow the rim throws on the head behind it, then the ear's own warmer colour
        g.save(); g.globalAlpha = 0.3;
        g.fillStyle = 'rgba(60,25,25,0.6)'; g.fill(curve(EAR_OUTER.slice(1, 10).map(([x, y]) => [x - 0.5, y + 0.2]).concat([[-0.6, 2.6], [-1.4, -2.8]]).map(E), true));
        g.restore();
      }
      g.fillStyle = 'rgba(214,118,98,0.75)'; g.fill(outer);
      // the bowl, deepest at the opening, and the shadow under the rim's fold
      const bowl = path([[-0.3, -1.0], [-1.2, -0.9], [-1.7, 0.3], [-1.3, 1.6], [-0.3, 1.7], [0.45, 0.9], [0.4, -0.2]]);
      const bc = E([0.25, 0.3]), bg = g.createRadialGradient(bc[0], bc[1], 0, bc[0], bc[1], 1.9 * s * wide);
      bg.addColorStop(0, 'rgba(70,24,22,0.85)'); bg.addColorStop(1, 'rgba(120,50,42,0.25)');
      g.fillStyle = bg; g.fill(bowl);
      g.fillStyle = 'rgba(120,48,40,0.35)'; g.fill(path([[-0.4, -3.4], [-1.5, -3.7], [-2.6, -3.1], [-3.0, -1.6], [-2.9, 0.4], [-2.5, 0.2], [-2.5, -1.5], [-2.1, -2.6], [-1.3, -3.0]]));
      // light catching the rim's roll
      g.strokeStyle = 'rgba(245,170,140,0.55)'; g.lineWidth = 0.32 * s; g.lineCap = 'round';
      open([[-0.6, -3.8], [-1.7, -4.0], [-2.8, -3.3], [-3.25, -1.8]]);
      // the lines a painter keeps sharp, the outer edge, the rim's inner fold and the ridge inside it
      g.strokeStyle = 'rgba(95,42,36,0.7)'; g.lineWidth = 0.22 * s; g.stroke(outer);
      g.strokeStyle = 'rgba(95,42,36,0.6)'; g.lineWidth = 0.2 * s;
      open([[0.1, -1.3], [-0.3, -3.1], [-1.5, -3.5], [-2.6, -2.9], [-2.95, -1.4], [-2.7, 0.6], [-2.1, 1.9]]);
      open([[-2.0, 2.1], [-2.1, 0.3], [-1.6, -1.5], [-0.8, -2.5]]);
    }

    // ---------- the eye ----------
    // The eye is a ball in its socket with the lids wrapped over it. The lids' edges run between the corners over
    // the ball, the upper lid highest a little toward the nose and the lower lid lowest a little toward the ear, the
    // outer corner set back and a touch higher than the inner one. Seen turned, a lid's edge that doubles back in
    // the picture has gone round the ball, and is cut there and closed along the ball's edge.
    function eyeGeom(C, f, side) {
      const { prop } = C, e = prop.eye, R = EYE.r * e, Rl = R + 0.12;
      const c = [EYE.x, EYE.y, side * EYE.z];
      const Mc = [c[0] + 0.62 * e, c[1] + 0.1, c[2] - side * 1.55 * e];
      const Lc = [c[0] - 0.32 * e, c[1] - 0.12 - prop.tilt, c[2] + side * 1.75 * e];
      const blink = clamp(f.blink || 0), down = clamp(f.lookDown || 0, -1, 1), sm = f.smile || 0, sad = f.sad || 0;
      const openU = 0.56 * e * (1 + 0.3 * (f.wide || 0) - 0.55 * Math.max(0, down) + 0.3 * Math.max(0, -down) - 0.1 * sm + 0.06 * (f.browUp || 0) - 0.12 * (f.browDown || 0));
      const openL = 0.47 * e * (1 - 0.3 * sm + 0.12 * Math.max(0, down));
      const sU = k => Math.sin(Math.PI * Math.pow(k, 0.85)), sL = k => Math.sin(Math.PI * Math.pow(k, 1.2));
      const onBall = (y, z, k, r) => { const dy = y - c[1], dz = z - c[2], q = r * r - dy * dy - dz * dz; return Math.max(lerp(Mc[0], Lc[0], k), q > 0 ? c[0] + Math.sqrt(q) : -1e9); };
      // a point along a lid's edge from the inner corner (k 0) to the outer (k 1), on the upper lid, the lower lid
      // or the crease above the upper lid
      const at = (k, which) => {
        const z = lerp(Mc[2], Lc[2], k), yb = lerp(Mc[1], Lc[1], k), shut = yb + 0.55 * openL * sL(k);
        const up = yb - openU * sU(k) * (1 + 0.25 * sad * (0.5 - k));
        let y;
        if (which === 'up') y = lerp(up, shut, blink);
        else if (which === 'lo') y = lerp(yb + openL * sL(k), shut, blink);
        else y = yb - (0.56 * e * (1 + 0.3 * (f.wide || 0)) * (1 - 0.55 * blink) + 0.55 * e * prop.crease) * sU(k) - 0.12 * (1 - k);
        return [onBall(y, z, k, which === 'crease' ? Rl + 0.06 : Rl), y, z];
      };
      // where the eye looks, down and to the side, both eyes together
      const gp = down * 0.42, gs = clamp(f.lookSide || 0, -1, 1) * 0.6;
      const gaze = [Math.cos(gp) * Math.cos(gs), Math.sin(gp), Math.cos(gp) * Math.sin(gs)];
      return { c, R, Rl, Mc, Lc, at, gaze, blink, e };
    }
    // The range of a curve's points that show. Where its picture turns back on itself it has gone round the ball,
    // and the end nearer the viewer is kept.
    function showing(V, pts) {
      const xs = pts.map(q => V.p(q)[0]), n = pts.length - 1;
      let iMax = 0, iMin = 0;
      xs.forEach((x, i) => { if (x > xs[iMax]) iMax = i; if (x < xs[iMin]) iMin = i; });
      let cut = -1;
      if (iMax > 0 && iMax < n && xs[iMax] - Math.max(xs[0], xs[n]) > 0.015) cut = iMax;
      else if (iMin > 0 && iMin < n && Math.min(xs[0], xs[n]) - xs[iMin] > 0.015) cut = iMin;
      if (cut < 0) return [0, n];
      return V.d(pts[0]) > V.d(pts[n]) ? [0, cut] : [cut, n];
    }
    function eye(g, first, C, f, side, look) {
      const { V, P, s } = C, G = eyeGeom(C, f, side), N = 24;
      // the eye turns away entirely once the head is past profile
      if (dot(unit([1, 0, side * 0.35]), V.v) < -0.05) return;
      const up = [], lo = [];
      for (let i = 0; i <= N; i++) { up.push(G.at(i / N, 'up')); lo.push(G.at(i / N, 'lo')); }
      const [ua, ub] = showing(V, up), [la, lb] = showing(V, lo);
      const cp = P(G.c), Rp = (G.R + 0.1) * s;
      // close a cut opening along the ball's edge from one lid's end to the other's
      const arc = (p0, p1, out) => {
        const a0 = Math.atan2(p0[1] - cp[1], p0[0] - cp[0]), r0 = Math.hypot(p0[0] - cp[0], p0[1] - cp[1]);
        let d = Math.atan2(p1[1] - cp[1], p1[0] - cp[0]) - a0;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        const r1 = Math.hypot(p1[0] - cp[0], p1[1] - cp[1]);
        for (let i = 1; i < 8; i++) { const t = i / 8, r = lerp(r0, r1, t); const rr = Math.max(r, r + (Rp - r) * Math.sin(Math.PI * t)); out.push([cp[0] + Math.cos(a0 + d * t) * rr, cp[1] + Math.sin(a0 + d * t) * rr]); }
      };
      const U = up.map(P), L = lo.map(P), shape = [];
      for (let i = ua; i <= ub; i++) shape.push(U[i]);
      if (!(ub === N && lb === N)) arc(U[ub], L[lb], shape);
      for (let i = lb; i >= la; i--) shape.push(L[i]);
      if (!(ua === 0 && la === 0)) arc(L[la], U[ua], shape);
      const open = G.blink < 0.92;
      g.lineCap = 'round'; g.lineJoin = 'round';
      // the painter works closer round the eye
      if (first && C.Ly.loose) {
        const around = new env.Path2D(), ec = P(add(G.c, [0.9, -0.3, 0]));
        around.ellipse(ec[0], ec[1], 2.0 * G.e * s * Math.max(0.45, Math.abs(V.sn * 0.6 + V.cs * 0.8)), 1.5 * G.e * s, 0, 0, TAU);
        C.Ly.loose.fillStyle = 'rgb(85,0,0)'; C.Ly.loose.fill(around);
      }
      if (open) {
        const eyePath = poly(shape);
        g.keepFills = true;
        g.fillStyle = '#ddd3ca'; g.fill(eyePath);
        g.save(); g.clip(eyePath);
        // the white shades toward the corners as the ball turns away
        if (first) {
          const fc = P(add(G.c, mul(G.gaze, G.R))), sg = g.createRadialGradient(fc[0], fc[1], 0.3 * Rp, fc[0], fc[1], 1.9 * Rp);
          sg.addColorStop(0, 'rgba(140,105,95,0)'); sg.addColorStop(1, 'rgba(140,105,95,0.45)');
          g.fillStyle = sg; g.fill(eyePath);
        }
        // The iris is a disc on the ball facing where the eye looks. The cornea magnifies it toward the viewer, so
        // it never narrows past about half its height.
        const ri = 0.62 * G.e, dI = Math.sqrt(G.R * G.R - ri * ri), ci = add(G.c, mul(G.gaze, dI));
        const a1 = unit([-G.gaze[2], 0, G.gaze[0]]), a2 = [G.gaze[1] * a1[2] - G.gaze[2] * a1[1], G.gaze[2] * a1[0] - G.gaze[0] * a1[2], G.gaze[0] * a1[1] - G.gaze[1] * a1[0]];
        if (dot(G.gaze, V.v) > -0.35) {
          const icp = P(ci), sx = Math.sign(V.p(a1)[0]) || 1, ring = r => {
            const pts = [];
            for (let i = 0; i < 28; i++) { const t = i / 28 * TAU; pts.push([t, P(add(ci, add(mul(a1, Math.cos(t) * r), mul(a2, Math.sin(t) * r))))]); }
            let h = 0;
            for (const [, q] of pts) h = Math.max(h, Math.abs(q[1] - icp[1]));
            return pts.map(([t, q]) => { const dx = q[0] - icp[0], m = 0.5 * h * Math.cos(t) * sx; return [icp[0] + (Math.abs(dx) < Math.abs(m) ? m : dx), q[1]]; });
          };
          const irisPts = ring(ri), irisPath = poly(irisPts);
          const ig = g.createRadialGradient(icp[0], icp[1], 0, icp[0], icp[1], ri * s);
          ig.addColorStop(0, look.iris); ig.addColorStop(0.72, look.iris); ig.addColorStop(1, '#170d09');
          g.fillStyle = ig; g.fill(irisPath);
          g.fillStyle = '#0b0706'; g.fill(poly(ring(0.27 * G.e)));
          // the catchlight, the lamp mirrored in the cornea, bright and lit by nothing so its glint always shows
          const l = unit(V.fromPicture(C.light)), hv = unit(add(l, V.v));
          if (dot(hv, G.gaze) > 0.15 && first) {
            const rc = 0.78 * G.e, cc = add(G.c, mul(G.gaze, G.R + 0.12 - rc)), cl = P(add(cc, mul(hv, rc)));
            const spot = new env.Path2D(); spot.arc(cl[0], cl[1], 0.12 * G.e * s, 0, TAU);
            g.fillStyle = 'rgba(255,252,245,1)'; g.fill(spot);
            C.Ly.dat.fillStyle = data(255); C.Ly.dat.fill(spot);
          }
        }
        // the shadow of the upper lid and its lashes across the top of the ball
        g.strokeStyle = 'rgba(55,30,30,0.5)'; g.lineWidth = 0.6 * s;
        g.beginPath(); for (let i = ua; i <= ub; i++) (i === ua ? g.moveTo(...U[i]) : g.lineTo(...U[i])); g.stroke();
        g.restore();
        g.keepFills = false;
      }
      // the lid's thick lash line along its edge, the lashes, the crease above and the lower lid's rim
      const liner = C.prop.liner * (0.55 + 0.45 * Math.min(1, C.s / 0.9));
      g.strokeStyle = 'rgba(22,12,10,0.95)'; g.lineWidth = liner * (open ? 1 : 0.7) * s;
      g.beginPath(); for (let i = ua; i <= ub; i++) (i === ua ? g.moveTo(...U[i]) : g.lineTo(...U[i])); g.stroke();
      const nl = Math.round(5 + 5 * C.prop.lashes);
      g.strokeStyle = 'rgba(28,16,12,0.7)'; g.lineWidth = 0.08 * s;
      for (let i = 0; i < nl; i++) {
        const k = 0.22 + 0.76 * Math.pow(i / (nl - 1), 0.8), idx = k * N;
        if (idx < ua - 0.5 || idx > ub + 0.5) continue;
        const q = G.at(k, 'up'), out = unit(sub(q, G.c));
        const dir = unit(add(out, [0, open ? -0.8 : 0.9, side * 0.25 * k]));
        const len = (0.22 + 0.14 * Math.sin(Math.PI * k)) * C.prop.lashes;
        const tip = P(add(q, mul(dir, len))), mid = P(add(add(q, mul(dir, len * 0.55)), [0, open ? -0.1 : 0.1, 0]));
        const r0 = P(q);
        g.beginPath(); g.moveTo(...r0); g.quadraticCurveTo(...mid, ...tip); g.stroke();
      }
      // the crease where the upper lid folds under the brow
      const cr = [];
      for (let i = Math.max(2, ua); i <= Math.min(N - 2, ub); i++) cr.push(G.at(i / N, 'crease'));
      if (cr.length > 1) { g.strokeStyle = `rgba(115,60,52,${0.42 * (1 - 0.65 * G.blink)})`; g.lineWidth = 0.2 * s; stroke3(g, C, cr); }
      if (open) {
        g.strokeStyle = 'rgba(150,80,70,0.45)'; g.lineWidth = 0.15 * s;
        g.beginPath(); for (let i = la; i <= lb; i++) (i === la ? g.moveTo(...L[i]) : g.lineTo(...L[i])); g.stroke();
      }
    }

    // ---------- the brow ----------
    // The brow, hair by hair along the brow ridge from its head above the inner corner of the eye to its tail past
    // the outer. The hairs at its head stand up, the rest lie along it toward the tail. It rises when the brows
    // lift, drops and draws in toward the nose in concentration, and in sorrow its head rises while its tail falls.
    function browLine(C, f, side) {
      const { prop, M } = C, bu = f.browUp || 0, bd = f.browDown || 0, sad = f.sad || 0;
      const zH = 1.15 - 0.35 * bd - 0.12 * sad, zT = 5.75, pts = [];
      for (let i = 0; i <= 30; i++) {
        const k = i / 30, z = lerp(zH, zT, k);
        const arch = prop.browArch * Math.sin(Math.PI * Math.pow(k, 0.8)) * (1 + 0.5 * bu - 0.3 * bd);
        const y = EYE.y - 1.75 - prop.browHigh - arch + 0.1 * k
          - bu * (0.4 + 0.25 * Math.sin(Math.PI * k)) + bd * 0.45 * (1 - 0.6 * k) - sad * 0.75 * Math.pow(1 - k, 1.5) + sad * 0.2 * k;
        pts.push([M.front(y, side * z) + 0.12, y, side * z]);
      }
      return pts;
    }
    function brow(g, first, C, f, side, look) {
      const { M, P, prop, s } = C, pts = browLine(C, f, side), n = pts.length - 1;
      const at = k => { const fi = k * n, i = Math.min(n - 1, Math.floor(fi)), u = fi - i; return pts[i].map((v, j) => lerp(v, pts[i + 1][j], u)); };
      const thick = k => prop.browThick * (0.5 - 0.34 * Math.pow(k, 1.4));
      const onFace = (y, z) => P([M.front(y, z) + 0.12, y, z]);
      let seed = side > 0 ? 11 : 23;
      const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
      // the brow's mass, thick at its head and tapering to the tail, its lower edge firmer than its upper
      const top = [], bot = [];
      for (let i = 0; i <= 24; i++) {
        const k = i / 24, q = at(k);
        if (!C.seen(q[1], q[2], 0.02)) continue;
        top.push(onFace(q[1] - thick(k) * 0.5, q[2])); bot.push(onFace(q[1] + thick(k) * 0.5, q[2]));
      }
      if (top.length > 2) {
        const mass = curve(top.concat(bot.slice().reverse()), true);
        if (first) { g.fillStyle = look.brow; g.globalAlpha = 0.55; g.fill(mass); g.globalAlpha = 1; }
        g.strokeStyle = look.brow; g.globalAlpha = 0.35; g.lineWidth = 0.07 * s; g.stroke(curve(bot)); g.globalAlpha = 1;
      }
      // the hairs, rooted across the band, standing up at the head and lying along the brow toward the tail
      g.strokeStyle = look.brow; g.lineCap = 'round';
      const nh = 70;
      for (let i = 0; i < nh; i++) {
        const k = clamp((i + rnd()) / nh), v = rnd() - 0.5, q = at(k), q2 = at(Math.min(1, k + 0.02));
        if (!C.seen(q[1], q[2], 0.04)) continue;
        const y0 = q[1] + v * thick(k) * 0.85, z0 = q[2];
        const tz = (q2[2] - q[2]) * side, ty = q2[1] - q[1], tl = Math.hypot(tz, ty) || 1;
        const ang = lerp(-1.2 + 0.3 * v, -0.15 + 0.5 * v, ease(0.04, 0.3, k)) + (rnd() - 0.5) * 0.25;
        const dz = (tz / tl) * Math.cos(ang) - (ty / tl) * Math.sin(ang), dy = (tz / tl) * Math.sin(ang) + (ty / tl) * Math.cos(ang);
        const len = (0.38 - 0.12 * k) * (0.8 + 0.4 * rnd());
        const a = onFace(y0, z0), b = onFace(y0 + dy * len, z0 + side * dz * len);
        g.globalAlpha = 0.5 + 0.3 * rnd(); g.lineWidth = (0.06 + 0.035 * (1 - k)) * s;
        g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
      }
      g.globalAlpha = 1;
    }

    // ---------- the nose ----------
    // Where the head turns from profile, the nose's bridge stands out across the far cheek. Scanning a level from
    // the bridge toward the far side, the picture's x climbs over the bridge, falls back behind it and climbs again
    // over the cheek. The first peak is the nose's outline, and the cheek behind it is hidden.
    function noseOutline(C) {
      const { M, V } = C, far = -C.near, out = [];
      if (Math.abs(V.cs) < 0.06) return out;
      for (let y = NASION + 0.25; y <= NOSE_BASE + 0.1; y += 0.08) {
        let prev = -1e9, peak = null;
        for (let z = 0.3; z <= 3.5; z += 0.04) {
          const zz = far * z, q = M.on(y, zz), x = V.p(q)[0] * -far * Math.sign(V.cs);
          if (x < prev - 0.004) { peak = { y, z: far * (z - 0.04) }; break; }
          prev = x;
        }
        if (peak) out.push(peak);
      }
      return out;
    }
    function noseHole(C) {
      const { M, P, near } = C, rim = noseOutline(C);
      if (rim.length < 3) return null;
      const nearSide = rim.map(r => { const n = M.noseAt(r.y); return P(M.on(r.y, near * ((n ? n.w : 1) + 0.2))); });
      return poly(rim.map(r => P(M.on(r.y, r.z))).concat(nearSide.reverse()));
    }
    function nose(g, first, C, f) {
      const { M, V, P, s, near, prop } = C, far = -near, A = M.ALA;
      const soft = (r) => { const T = g.getTransform(); g.filter = `blur(${(r * s * Math.hypot(T.a, T.b)).toFixed(1)}px)`; };
      const rim = noseOutline(C);
      // the bridge's edge against the far cheek, with the cheek's shadow beside it
      if (rim.length > 3) {
        const pts = rim.map(r => P(M.on(r.y, r.z)));
        if (first) { g.save(); soft(0.25); g.strokeStyle = 'rgba(105,50,42,0.22)'; g.lineWidth = 0.55 * s; g.stroke(curve(pts)); g.restore(); }
        const low = rim.filter(r => r.y > NASION + 1.6).map(r => P(M.on(r.y, r.z)));
        if (low.length > 2) { g.strokeStyle = 'rgba(110,52,44,0.3)'; g.lineWidth = 0.12 * s; g.stroke(curve(low)); }
      }
      // the nose's underside faces down, away from a lamp above, from the wing round under the tip to the far wing
      if (first) {
        const yB = A.y + 0.45, tipY = NASION + (3.95 - NASION) * prop.noseLen;
        const under = [[yB - 0.1, near * A.z * 1.05], [tipY + 0.05, near * 0.55], [tipY, 0], [tipY + 0.05, far * 0.55], [yB - 0.1, far * A.z * 1.05],
          [yB + 0.2, far * A.z * 0.8], [NOSE_BASE + 0.05, 0], [yB + 0.2, near * A.z * 0.8]];
        const pts = under.filter(([y, z]) => C.seen(y - 0.3, z, -0.3)).map(([y, z]) => P(M.on(y, z)));
        if (pts.length > 3) { g.save(); soft(0.22); g.fillStyle = 'rgba(85,35,30,0.32)'; g.fill(curve(pts, true)); g.restore(); }
      }
      // the wing's crease round its back, curling under into the nostril's sill
      g.lineCap = 'round';
      for (const side of [far, near]) {
        const w = [];
        for (let i = 0; i <= 28; i++) {
          const a = lerp(-1.9, 2.6, i / 28), y = A.y + 0.5 * Math.sin(a) * (a > 0 ? 0.9 : 1), z = side * (A.z + 0.42 * Math.cos(a) - 0.08);
          if (C.seen(y, z, 0.03)) w.push(M.on(y, z));
        }
        if (w.length < 4) continue;
        g.strokeStyle = 'rgba(110,50,45,0.55)'; g.lineWidth = 0.2 * s;
        g.stroke(curve(w.map(P)));
      }
      // the nostrils, on the underside between the wing and the column under the tip, tipped up toward the tip so
      // they show from the side as dark commas
      for (const side of [far, near]) {
        const y = NASION + (4.32 - NASION) * prop.noseLen, z = side * 0.72 * prop.noseW;
        const c = [M.front(y - 0.15, z) - 0.5, y, z];
        const ax = unit([0.94, -0.34, -side * 0.12]), wd = unit([0, 0.3, side]);
        const pts = [];
        for (let i = 0; i < 18; i++) {
          const t = i / 18 * TAU, r = 0.52 * (0.72 + 0.28 * Math.cos(t)) * prop.noseW;
          pts.push(add(c, add(mul(ax, Math.cos(t) * r), mul(wd, Math.sin(t) * 0.27 * prop.noseW))));
        }
        let q = pts.map(P);
        const cc = P(c), h = Math.max(...q.map(p => Math.abs(p[1] - cc[1])));
        if (h < 0.13 * s) q = q.map(p => [p[0], cc[1] + (p[1] - cc[1]) * 0.13 * s / Math.max(h, 1e-4)]);
        const facing = dot(unit([0.3, 0.95, side * 0.15]), V.v) + 0.35;
        if (facing <= 0) continue;
        g.fillStyle = `rgba(55,22,20,${(side === far ? 0.55 : 0.8) * clamp(facing * 2)})`;
        g.fill(curve(q, true));
      }
      if (first) {
        // the tip catches the light
        const tip = P(M.on(NASION + (3.4 - NASION) * prop.noseLen, 0));
        glow(g, tip, 0.8 * s, '245,195,170', 0.25);
        const sp = new env.Path2D(); sp.ellipse(tip[0], tip[1], 0.5 * s, 0.38 * s, 0, 0, TAU);
        C.Ly.dat.fillStyle = data(C.id, 0.16, true); C.Ly.dat.fill(sp);
      }
    }

    // ---------- the mouth ----------
    // The lips lie on the curve of the teeth. The line where they meet runs between the corners, the upper lip's
    // edge rises to the two peaks of its bow either side of a dip, and the fuller lower lip rounds under. A smile
    // draws the corners up and out, a frown pulls them down, and an open mouth drops the lower lip off the upper.
    function mouthGeom(C, f) {
      const { M, prop } = C, sm = f.smile || 0, fr = f.frown || 0, sad = f.sad || 0, op = clamp(f.open || 0);
      const zC = M.zC * (1 + 0.1 * sm - 0.04 * fr), yC = STOMION + 0.1 - 0.5 * sm + 0.4 * fr + 0.12 * sad;
      const hU = 0.82 * prop.lips * (1 - 0.15 * sm), hL = 1.0 * prop.lips * (1 - 0.12 * sm), drop = 0.75 * op;
      const mid = (k, d = 0) => lerp(STOMION + 0.06 * bell(k, 0, 0.25), yC, Math.pow(Math.abs(k), 1.7)) + d * Math.pow(Math.max(0, 1 - k * k), 0.6);
      const U = k => { const a = Math.abs(k); return Math.pow(Math.max(0, 1 - Math.pow(a, 1.5)), 0.9) * (0.9 + 0.18 * bell(a, 0.22, 0.12)) - 0.1 * bell(k, 0, 0.08); };
      const Lw = k => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(k), 2.2)), 0.95);
      const pt = (k, y, out = 0) => { const z = zC * k; return [M.front(y, z) + out - 0.25 * sm * Math.abs(k) ** 3, y, z]; };
      return {
        zC, yC,
        upper: k => pt(k, mid(k) - hU * U(k), 0.02),
        line: k => pt(k, mid(k), -0.05),
        lowTop: k => pt(k, mid(k, drop), -0.05),
        lower: k => pt(k, mid(k, drop) + hL * Lw(k) + drop * 0.2 * Lw(k), 0.02),
      };
    }
    function mouth(g, first, C, f, look) {
      const { M, V, P, s, near } = C, G = mouthGeom(C, f), N = 40;
      // the lips go only as far round as the face shows to the viewer
      const ks = [];
      for (let i = 0; i <= N; i++) { const k = -1 + 2 * i / N, q = G.line(k); if (C.seen(q[1], q[2], 0.0)) ks.push(k); }
      if (ks.length < 3) return;
      const k0 = ks[0], k1 = ks[ks.length - 1], K = [];
      for (let i = 0; i <= N; i++) K.push(lerp(k0, k1, i / N));
      const up = K.map(k => P(G.upper(k))), line = K.map(k => P(G.line(k))), lowTop = K.map(k => P(G.lowTop(k))), low = K.map(k => P(G.lower(k)));
      const upperPath = curve(up.concat(line.slice().reverse()), true), lowerPath = curve(lowTop.concat(low.slice().reverse()), true);
      const op = clamp(f.open || 0);
      if (op > 0.02) {
        // the mouth's dark inside, and the upper teeth just under the lip
        const inside = curve(line.concat(lowTop.slice().reverse()), true);
        g.fillStyle = '#3a1712'; g.fill(inside);
        if (first) { g.save(); g.clip(inside); g.fillStyle = 'rgba(225,212,195,0.85)'; g.fill(curve(line.concat(line.slice().reverse().map(p => [p[0], p[1] + 0.32 * s])), true)); g.restore(); }
      }
      g.fillStyle = look.lip; g.fill(upperPath);
      g.fillStyle = look.lip; g.fill(lowerPath);
      if (first) {
        // the upper lip faces down and darker, the lower faces up into the light with a sheen
        g.save(); g.clip(upperPath); g.fillStyle = 'rgba(80,25,25,0.22)'; g.fill(upperPath); g.restore();
        g.save(); g.clip(lowerPath);
        const lc = P(G.lower(0.15 * near)), lt = P(G.lowTop(0.1 * near));
        glow(g, [lerp(lc[0], lt[0], 0.55), lerp(lc[1], lt[1], 0.55)], 1.2 * s, '255,215,200', 0.3);
        g.restore();
        C.Ly.dat.fillStyle = data(C.id, 0.22, true); C.Ly.dat.fill(lowerPath); C.Ly.dat.fill(upperPath);
        if (C.Ly.loose) { C.Ly.loose.fillStyle = 'rgb(70,0,0)'; C.Ly.loose.fill(lowerPath); C.Ly.loose.fill(upperPath); }
        // the shadow under the lower lip, in the fold above the chin
        const fold = P(M.on(8.9, 0));
        glow(g, fold, 1.2 * s, '90,40,35', 0.22);
      }
      // the line between the lips, darkest at the corners
      g.lineCap = 'round';
      g.strokeStyle = 'rgba(70,25,25,0.9)'; g.lineWidth = 0.28 * s; g.stroke(curve(line));
      if (op > 0.02) { g.lineWidth = 0.18 * s; g.stroke(curve(lowTop)); }
      // the lip's edge, faint, so the shapes read without a hard outline
      g.strokeStyle = 'rgba(120,55,50,0.3)'; g.lineWidth = 0.12 * s; g.stroke(curve(up));
      // the corners tuck into the cheek as a small dark hook, lifted by a smile and pulled down by a frown
      const sm = (f.smile || 0) - (f.frown || 0);
      for (const k of [-1, 1]) {
        if (k < k0 - 1e-6 || k > k1 + 1e-6) continue;
        const q = G.line(k), z = q[2], y = q[1];
        const a = M.on(y - 0.05, z), b = M.on(y - 0.25 - 0.25 * sm, z + Math.sign(z) * 0.35), c = M.on(y + 0.15 - 0.3 * sm, z + Math.sign(z) * 0.15);
        g.strokeStyle = 'rgba(80,30,28,0.55)'; g.lineWidth = 0.2 * s;
        g.beginPath(); g.moveTo(...P(c)); g.quadraticCurveTo(...P(b), ...P(a)); g.stroke();
      }
    }

    // ---------- the lines of the face ----------
    // The jaw's lower edge with the shadow it throws on the neck, the fold from the nose's wing toward the mouth's
    // corner, the crease above the chin, and the lines a lifted, knitted or grieving brow draws on the forehead.
    function lines(g, first, C, f) {
      const { M, V, P, s, near, prop } = C, sm = f.smile || 0;
      g.lineCap = 'round';
      // the jaw, from its angle under the ear forward to the chin, seen on the near side
      const jaw = [[1.0, 7.3, 5.9 * prop.jaw], [3.0, 8.7, 5.3 * prop.jaw], [5.0, 10.0, 4.4 * prop.jaw], [7.0, 11.15, 3.0], [8.4, 11.65, 1.6], [9.1, 11.75, 0]];
      if (first && V.sn * near > 0.2) {
        const pts = jaw.map(([x, y, z]) => P([x, y, near * z])), T = g.getTransform();
        g.save(); g.filter = `blur(${(0.45 * s * Math.hypot(T.a, T.b)).toFixed(1)}px)`;
        g.fillStyle = 'rgba(80,35,32,0.16)';
        g.fill(curve(pts.concat(pts.slice().reverse().map(p => [p[0] - 0.3 * s, p[1] + 1.3 * s])), true));
        // the jaw's back edge rising toward the ear lobe, faint
        g.strokeStyle = 'rgba(80,35,32,0.12)'; g.lineWidth = 0.7 * s;
        g.stroke(curve([P([0.9, 5.0, near * 6.4]), P([0.75, 6.2, near * 6.2]), P([1.0, 7.3, near * 5.9 * prop.jaw])]));
        g.restore();
      }
      // the fold from the nose's wing to beside the mouth's corner, deeper in a smile
      for (const side of [-1, 1]) {
        const pts = [];
        for (let i = 0; i <= 10; i++) {
          const t = i / 10, y = lerp(M.ALA.y - 0.45, STOMION + 0.2 - 0.5 * sm, t), z = side * lerp(M.ALA.z + 0.75, M.zC + 0.55 + 0.3 * sm, Math.pow(t, 0.8));
          if (C.seen(y, z, 0.05)) pts.push(M.on(y, z));
        }
        if (pts.length < 3 || !first) continue;
        const T = g.getTransform();
        g.save(); g.filter = `blur(${(0.12 * s * Math.hypot(T.a, T.b)).toFixed(1)}px)`;
        g.strokeStyle = `rgba(110,50,42,${0.07 + 0.3 * sm})`; g.lineWidth = (0.28 + 0.15 * sm) * s; g.stroke(curve(pts.map(P)));
        g.restore();
      }
      // the brows' lines on the forehead, across it when they lift and upright between them when they knit
      const bu = Math.max(f.browUp || 0, (f.sad || 0) * 0.7), bd = f.browDown || 0;
      if (bu > 0.05) {
        g.strokeStyle = `rgba(110,55,45,${0.18 * bu})`; g.lineWidth = 0.18 * s;
        for (let j = 0; j < 3; j++) {
          const y = BROW_Y - 2.1 - j * 0.9, w = (f.sad || 0) > (f.browUp || 0) ? 1.6 : 3.4 - j * 0.3, pts = [];
          for (let i = 0; i <= 12; i++) { const z = lerp(-w, w, i / 12), yy = y + 0.25 * Math.cos(z / w * 1.5); if (C.seen(yy, z, 0.05)) pts.push(M.on(yy, z)); }
          if (pts.length > 2) g.stroke(curve(pts.map(P)));
        }
      }
      if (bd > 0.05) {
        g.strokeStyle = `rgba(105,50,42,${0.3 * bd})`; g.lineWidth = 0.16 * s;
        for (const z of [-0.55, 0.55]) {
          const pts = [];
          for (let i = 0; i <= 5; i++) { const y = lerp(BROW_Y - 0.5, BROW_Y + 0.6, i / 5), zz = z * (1 - 0.15 * i / 5); if (C.seen(y, zz, 0.05)) pts.push(M.on(y, zz)); }
          if (pts.length > 2) g.stroke(curve(pts.map(P)));
        }
      }
    }

    // ---------- the skin ----------
    // A surface region painted as one shape, every cell of the face's surface inside it that faces the viewer.
    function region(C, inside, y0, y1, z0, z1, step = 0.3) {
      const { M, P } = C, path = new env.Path2D();
      for (let y = y0; y < y1; y += step) for (let z = z0; z < z1; z += step) {
        const yc = y + step / 2, zc = z + step / 2;
        if (!inside(yc, zc) || !C.seen(yc, zc, 0.02)) continue;
        const q = [[y, z], [y, z + step], [y + step, z + step], [y + step, z]].map(([a, b]) => P(M.on(a, b)));
        path.moveTo(...q[0]); q.slice(1).forEach(p => path.lineTo(...p)); path.closePath();
      }
      return path;
    }
    function paintSkin(g, C, look, f, outlinePath) {
      const { M, P, s, near } = C;
      g.save(); g.clip(outlinePath);
      const warm = (q, r, col, a, side) => { if (C.seen(q[1], q[2], -0.1)) glow(g, P(q), r * s, col, a); };
      // warmth in the cheeks, the nose and the ears' roots, cooler and darker in the eye sockets under the brow
      for (const side of [-1, 1]) {
        warm(M.on(2.4, side * 4.6), 3.6, '205,105,95', 0.2);
        warm(M.on(EYE.y - 1.0, side * 3.2), 1.9, '95,60,70', 0.24);
        warm(M.on(EYE.y + 0.9, side * 3.0), 1.4, '120,70,80', 0.1);
      }
      warm(M.on(3.0, 0), 1.8, '205,100,95', 0.16);
      warm([0, 1.2, near * 7.6], 3.0, '205,110,100', 0.16);
      // where he shaves, the jaw, the chin and over the lip, cooler and darker
      if (look.stubble) {
        const beard = (y, z) => {
          const az = Math.abs(z), top = BEARD(az)[0];
          const lips = az < M.zC + 0.1 && y > 5.85 && y < 8.15;
          return y > top && !lips && y < 12.4 && az < M.row(y).W * 0.97;
        };
        const T = g.getTransform();
        g.filter = `blur(${(0.3 * s * Math.hypot(T.a, T.b)).toFixed(1)}px)`;
        g.fillStyle = `rgba(60,55,65,${look.stubble})`;
        g.fill(region(C, beard, -1.0, 12.4, -7.8, 7.8, 0.2));
        g.filter = 'none';
      }
      g.restore();
    }

    // ---------- the solids the lamp lights ----------
    // The head as rounded solids turned with it. The big forms come first, the skull, the face, the sides of the
    // face and the neck, blended broadly. Each feature is then a small solid standing a set height above the
    // surface the big forms make where it sits. They are the brow ridge, the eyeballs, the cheekbones, the nose, the
    // muzzle and lips, the chin and the ear's rim.
    function solids(Ly, C) {
      const { V, M, s, id, Z, prop, near } = C, to = Ly.headTo || (p => p), mine = [];
      const prim = (pa, pb, r0, r1, z, k) => ({ a: [pa[0] * s, pa[1] * s], b: [pb[0] * s, pb[1] * s], r0: r0 * s, r1: r1 * s, z, k: k * s });
      const big = (a, b, r0, r1, k = 6) => mine.push(prim(V.p(a), V.p(b), r0, r1, (V.d(a) + V.d(b)) / 2 * s, k));
      // the height the big forms reach at a point of the picture, as the lit pass works it out
      const field = q => {
        let h = -1e5;
        for (const p of mine) {
          const ab = sub(p.b, p.a), L2 = Math.max(dot(ab, ab), 1e-9), t = clamp(dot(sub(q, p.a), ab) / L2);
          const r = lerp(p.r0, p.r1, t), d = Math.hypot(q[0] - p.a[0] - ab[0] * t, q[1] - p.a[1] - ab[1] * t);
          const hi = r < 1e-6 ? p.z : d < r ? p.z + r * (1 - (d / r) ** 2) : p.z - 2 * (d - r);
          const w = Math.max(p.k - Math.abs(h - hi), 0) / p.k;
          h = Math.max(h, hi) + w * w * p.k * 0.25;
        }
        return h;
      };
      big([-0.6, -4.2, 0], [-0.6, -4.2, 0], 8.6, 8.6, 8);
      big([-4.0, -0.5, 0], [-4.0, -0.5, 0], 6.8, 6.8, 8);
      big([5.2, -5.0, 0], [5.8, 8.6, 0], 5.6, 4.8, 8);
      // the flat sides of the face over the jaw's upright, from the cheekbone's root down to the jaw's angle
      for (const side of [-1, 1]) big([1.6, 0.0, side * 4.9], [3.4, 7.6, side * 4.3 * prop.jaw], 3.2, 2.7, 8);
      big([-2.0, 4.0, 0], [-2.8, 22.0, 0], 6.0 * prop.neck, 6.3 * prop.neck, 8);
      // a feature from a to b standing `up` above the big forms, if it faces the viewer
      const bump = (a, b, r0, r1, up, k = 1.5) => {
        const pa = V.p(a), pb = V.p(b), m = [(pa[0] + pb[0]) / 2 * s, (pa[1] + pb[1]) / 2 * s];
        mine.push(prim(pa, pb, r0, r1, field(m) + (up - r0) * s, k));
      };
      const at = (y, z) => M.on(y, z), seen = (y, z) => C.seen(y, z, 0.05);
      const tipY = NASION + (3.55 - NASION) * prop.noseLen;
      for (const z of [-3.6, 0, 3.6]) if (seen(BROW_Y + 0.1, z)) bump(at(BROW_Y + 0.1, z), at(BROW_Y + 0.1, z), 1.4, 1.4, 0.35 + 0.25 * prop.brow);
      for (const side of [-1, 1]) {
        if (seen(EYE.y, side * EYE.z)) bump([EYE.x + 1.2, EYE.y, side * EYE.z], [EYE.x + 1.2, EYE.y, side * EYE.z], 1.3 * prop.eye, 1.3 * prop.eye, 0.3, 2.5);
        if (seen(0.9, side * 5.2)) bump(at(0.9, side * 5.2), at(1.4, side * 4.4), 2.2, 2.0, 0.25 * prop.cheek, 4);
        if (seen(M.ALA.y, side * M.ALA.z)) bump(at(M.ALA.y, side * M.ALA.z), at(M.ALA.y, side * M.ALA.z), 0.7 * prop.noseW, 0.7 * prop.noseW, 0.75);
      }
      bump(at(NASION + 0.5, 0), at(tipY - 0.6, 0), 0.75 * prop.noseW, 0.95 * prop.noseW, 1.0);
      bump(at(tipY, 0), at(tipY, 0), 1.0 * prop.noseW, 1.0 * prop.noseW, 1.15);
      bump(at(5.2, 0), at(8.4, 0), 2.6, 2.6, 0.7, 2);
      for (const [y, r, up] of [[6.3, 0.45 * prop.lips, 0.45], [7.7, 0.55 * prop.lips, 0.5]]) {
        const ks = [-2.2, 0, 2.2].filter(z => seen(y, z));
        for (let i = 0; i + 1 < ks.length; i++) bump(at(y, ks[i]), at(y, ks[i + 1]), r, r, up, 0.8);
      }
      bump(at(10.2, 0), at(10.2, 0), 1.5, 1.5, 0.35 + 0.25 * prop.chin);
      for (const side of [-1, 1]) {
        if (earFacing(C, side) < 0.08) continue;
        for (const [a0, b0, r] of [[[-0.3, -3.8], [-2.6, -3.5], 0.5], [[-2.6, -3.5], [-3.2, -0.4], 0.55], [[-3.2, -0.4], [-1.4, 3.2], 0.6], [[-1.9, 1.8], [-1.0, -2.3], 0.4]])
          bump(earPt(C, side, a0), earPt(C, side, b0), r, r, 0.9, 0.8);
      }
      for (const p of mine) Ly.prims.push({ a: to(p.a), b: to(p.b), r0: p.r0, r1: p.r1, z: Z + p.z, id, k: p.k });
    }

    // ---------- the head ----------
    // Draw a head into the layers. It lays its skin, the warmth and shadow painted into it, its solids, and its
    // features drawn once in colour and once into the loose layer, where they stay crisp. o takes yaw, s, id, z,
    // prop, neck and light. neck is how far down the neck to draw in head units, 12.6 stopping under the chin.
    // light is the lamp's direction in the picture, for the catchlights. It returns the head's outline and where
    // its eyes, mouth, nose and chin are.
    function head(Ly, look, f = {}, o = {}) {
      const C = { ...setup(o), Ly }, { M, V, P, s, near, id } = C, far = -near;
      const outlinePath = poly(M.outline(V, o.neck ?? 12.6).map(q => [q[0] * s, q[1] * s]));
      fillLayers(Ly, outlinePath, look.skin, id, { spec: 0.03, skin: true });
      paintSkin(Ly.alb, C, look, f, outlinePath);
      solids(Ly, C);
      const hole = noseHole(C);
      const features = (g, first) => {
        // the far ear shows only past the head's edge
        if (earFacing(C, far) >= 0.08) {
          g.save(); const outside = new env.Path2D(); outside.rect(-40 * s, -40 * s, 80 * s, 80 * s); outside.addPath(outlinePath); g.clip(outside, 'evenodd');
          ear(g, first, C, far); g.restore();
        }
        g.save(); g.clip(outlinePath);
        if (first) { Ly.dat.save(); Ly.dat.clip(outlinePath); }
        // the far eye and brow, hidden where the nose stands in front of them
        g.save();
        if (hole) { const cut = new env.Path2D(); cut.rect(-40 * s, -40 * s, 80 * s, 80 * s); cut.addPath(hole); g.clip(cut, 'evenodd'); }
        brow(g, first, C, f, far, look); eye(g, first, C, f, far, look);
        g.restore();
        nose(g, first, C, f);
        mouth(g, first, C, f, look);
        lines(g, first, C, f);
        eye(g, first, C, f, near, look); brow(g, first, C, f, near, look);
        if (first) Ly.dat.restore();
        g.restore();
        ear(g, first, C, near);
      };
      features(Ly.alb, true);
      if (Ly.loose) features(maskOf(Ly.loose), false);
      const nl = NASION + (3.6 - NASION) * C.prop.noseLen;
      return { outline: outlinePath, eye: P([EYE.x + 1.4, EYE.y, near * EYE.z]), farEye: P([EYE.x + 1.4, EYE.y, far * EYE.z]), mouth: P(M.on(STOMION, 0)), nose: P(M.on(nl, 0)), chin: P(M.on(10.3, 0)), V };
    }

    // ---------- hair ----------
    // Hair as a shell a little larger than the skull, over everything above its hairline. The hairline crosses the
    // forehead, runs down the temples to the sideburns, round over the ears and down to the nape. The outline comes
    // level by level like the head's, from the parts of the shell that face the viewer, and it is drawn with
    // strands that follow the way it is combed. The style 'short' is swept up and forward for him, and 'bun' is
    // drawn back to a knot for her.
    const HAIRLINE = {
      short: table([[0, -9.7], [30, -9.45], [48, -8.5], [62, -7.0], [72, -5.0], [76, -2.6], [79.5, -0.7], [82.5, -0.7], [85, -3.0], [92, -3.6], [104, -3.6], [112, -2.7], [118, -0.4], [130, 2.6], [150, 4.8], [180, 5.6]]),
      bun: table([[0, -9.5], [30, -9.2], [50, -8.0], [64, -6.4], [74, -4.2], [79, -2.0], [82.5, -1.6], [85, -3.0], [92, -3.5], [104, -3.5], [112, -2.6], [118, -0.6], [130, 2.0], [150, 4.0], [180, 4.6]]),
    };
    function hair(Ly, look, style = 'short', o = {}) {
      const C = { ...setup(o), Ly }, { M, V, P, s } = C, line = HAIRLINE[style] || HAIRLINE.short;
      const id = o.id ?? 27, Z = o.z || 0, k = style === 'bun' ? 1.045 : 1.075, cx = -0.4, cy = -3.5;
      // the shell's point at slice parameter t (0 the face, 90 the side, 180 the back), on the head's level y0
      const shell = (y0, t, side) => {
        const r = M.row(y0), a = t * DEG;
        let x, z;
        if (t <= 90) { const c = Math.cos(a), sn = Math.sin(a); z = r.W * Math.pow(sn, 2 / r.pF); x = r.xW + (r.xF - r.xW) * Math.pow(Math.max(0, c), 2 / r.pF); }
        else { const c = -Math.cos(a), sn = Math.sin(a); z = r.W * Math.pow(sn, 2 / r.pB); x = r.xW - (r.xW - r.xB) * Math.pow(Math.max(0, c), 2 / r.pB); }
        const lift = style === 'short' ? 0.35 * bell(t, 0, 45) * ease(-8, -11.5, y0) + 0.3 * ease(-8, -12.5, y0) : 0;
        return [cx + (x - cx) * k + lift, cy + (y0 - cy) * k, side * z * k];
      };
      // On each level of the picture, the runs of shell that are hair and face the viewer, each a span across it.
      const ts = []; for (let i = 0; i <= 240; i++) ts.push(i * 0.75);
      const loop = ts.map(t => [t, 1]).concat(ts.slice(1, -1).reverse().map(t => [t, -1]));
      const levels = [];
      for (let i = 0; i <= 210; i++) {
        const y0 = TOP + 0.02 + (i / 210) ** 1.3 * 19.5;
        const pts = loop.map(([t, sd]) => ({ q: shell(y0, t, sd), hair: y0 < line(t)[0] }));
        const spans = [];
        let cur = null;
        for (let j = 0; j < pts.length; j++) {
          const a = pts[j], b = pts[(j + 1) % pts.length];
          const tan = sub(b.q, a.q), nrm = unit([tan[2], 0, -tan[0]]);
          const u = V.p(a.q)[0];
          if (a.hair && dot(nrm, V.v) > -0.02) { if (!cur) cur = { lo: u, hi: u, y: V.p(a.q)[1] }; cur.lo = Math.min(cur.lo, u); cur.hi = Math.max(cur.hi, u); }
          else if (cur) { spans.push(cur); cur = null; }
        }
        if (cur) spans.push(cur);
        if (spans.length) levels.push({ y: spans[0].y, spans });
      }
      // join the spans of neighbouring levels into one shape
      const path = new env.Path2D();
      for (let i = 0; i + 1 < levels.length; i++) {
        const A = levels[i], B = levels[i + 1];
        for (const a of A.spans) for (const b of B.spans) {
          if (b.hi < a.lo - 0.4 || b.lo > a.hi + 0.4) continue;
          path.moveTo(a.lo * s, A.y * s); path.lineTo(a.hi * s, A.y * s); path.lineTo(b.hi * s, B.y * s); path.lineTo(b.lo * s, B.y * s); path.closePath();
        }
      }
      // the near ear stays in front of the hair behind it
      const g = Ly.alb;
      const near = C.near;
      const drawHair = (target, p) => {
        target.save();
        if (earFacing(C, near) > 0.08) { const cut = new env.Path2D(); cut.rect(-40 * s, -40 * s, 80 * s, 80 * s); cut.addPath(earPath(C, near)); target.clip(cut, 'evenodd'); }
        fillLayers({ alb: target, dat: Ly.dat, loose: Ly.loose }, p, look.hair, id, { spec: 0.12, loose: 0.62 });
        target.restore();
      };
      drawHair(g, path);
      let bunC = null;
      if (style === 'bun') {
        bunC = [-5.2, -10.6, 0];
        const bp = P(bunC), bun = new env.Path2D(); bun.arc(bp[0], bp[1], 3.0 * s, 0, TAU);
        fillLayers(Ly, bun, look.hair, id, { spec: 0.12, loose: 0.62 });
      }
      // strands, lighter and darker, short strokes the way the hair is combed, forward and down from the crown for
      // the short cut and back from the hairline to the knot for the bun
      g.save(); g.clip(path); g.lineCap = 'round';
      let sd = 5; const rnd = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
      for (let i = 0, made = 0; i < 900 && made < 170; i++) {
        const t = rnd() * 178, side = rnd() < 0.5 ? 1 : -1, y0 = TOP + 0.3 + rnd() * 17;
        if (y0 > line(t)[0] - 0.15) continue;
        const flow = style === 'bun' ? [lerp(2.2, 0.6, t / 180), -0.9] : (y0 < -10 ? [-2.2, 0.5] : [1.4, 0.9]);
        const pts = [];
        for (let j = 0; j <= 4; j++) {
          const u = j / 4 * (0.8 + 0.6 * rnd() * 0), tt = clamp(t + flow[0] * 2.4 * u, 0, 180), yy = y0 + flow[1] * 1.3 * u;
          if (yy > line(tt)[0]) break;
          const q = shell(yy, tt, side), nrm = unit([q[0] - cx, 0, q[2]]);
          if (dot(nrm, V.v) < 0.08) break;
          pts.push(P(q));
        }
        if (pts.length < 3) continue;
        made++;
        const light = rnd() < 0.4;
        g.strokeStyle = light ? 'rgba(175,135,100,0.16)' : 'rgba(18,12,9,0.22)'; g.lineWidth = (light ? 0.16 : 0.2) * s;
        g.stroke(curve(pts));
      }
      g.restore();
      // the solids, the hair a little proud of the skull's own solid so it throws no deep shadow, and the knot
      const to = Ly.headTo || (p => p), put = (c, r) => { const p = V.p(c); Ly.prims.push({ a: to([p[0] * s, p[1] * s]), b: to([p[0] * s, p[1] * s]), r0: r * s, r1: r * s, z: Z + V.d(c) * s, id, k: 4 * s }); };
      put([-0.6, -4.2, 0], 8.6 + (k - 1) * 9.5);
      if (bunC) put(bunC, 3.0);
      return { path };
    }

    // ---------- shells ----------
    // The shape of a shell drawn in the round, as the hair's is. Each level is a row of points round
    // it in order. Every run of them that is part of the shell and faces the viewer is a span across
    // the picture's row at its height, and the spans of neighbouring levels join into one shape.
    function shellPath(C, levels) {
      const { V, s } = C, rows = [], path = new env.Path2D();
      levels.forEach(({ pts, closed }, i) => {
        const n = pts.length, spans = [];
        // a point faces the viewer by the way the row runs on from it, or up to it at the row's end
        const shows = pts.map((a, j) => {
          if (!a.in) return false;
          const next = pts[closed ? (j + 1) % n : j + 1], prev = pts[closed ? (j + n - 1) % n : j - 1];
          const tan = next && next.q ? sub(next.q, a.q) : prev && prev.q ? sub(a.q, prev.q) : [0, 0, 0];
          return dot(unit([tan[2], 0, -tan[0]]), V.v) > -0.02;
        });
        // a closed level starts from a point that does not show, so no run is split at its join
        const start = closed ? Math.max(0, shows.indexOf(false)) : 0;
        let cur = null;
        for (let j = 0; j < n; j++) {
          const a = pts[(start + j) % n];
          if (!shows[(start + j) % n]) { if (cur) spans.push(cur); cur = null; continue; }
          const u = V.p(a.q)[0] * s;
          if (!cur) cur = { lo: u, hi: u, y: a.q[1] * s, up: [], down: [] };
          cur.lo = Math.min(cur.lo, u); cur.hi = Math.max(cur.hi, u);
        }
        if (cur) spans.push(cur);
        // runs that lie over one another in the picture are one span
        spans.sort((a, b) => a.lo - b.lo);
        for (let j = spans.length - 1; j > 0; j--) if (spans[j].lo <= spans[j - 1].hi) { spans[j - 1].hi = Math.max(spans[j - 1].hi, spans[j].hi); spans.splice(j, 1); }
        if (spans.length) rows.push({ i, spans });
      });
      // each span meets the spans of the next level that lie under it
      for (let i = 0; i + 1 < rows.length; i++) {
        const A = rows[i], B = rows[i + 1];
        if (B.i !== A.i + 1) continue;
        for (const a of A.spans) for (const b of B.spans) if (b.hi >= a.lo - 0.4 * s && b.lo <= a.hi + 0.4 * s) { a.down.push(b); b.up.push(a); }
      }
      // A span that meets one span below, which meets only it above, carries on down as one strip.
      // A strip is one outline, down its right ends and back up its left, so the shape is a few
      // outlines and is quick to clip to. Spans that fork or join meet across a quad.
      const runsOn = (a, b) => a.down.length === 1 && b.up.length === 1;
      for (const R of rows) for (const a of R.spans) {
        for (const b of a.down) if (!runsOn(a, b)) { path.moveTo(a.lo, a.y); path.lineTo(a.hi, a.y); path.lineTo(b.hi, b.y); path.lineTo(b.lo, b.y); path.closePath(); }
        if (a.up.length === 1 && runsOn(a.up[0], a)) continue;
        const strip = [a];
        for (let c = a; c.down.length === 1 && runsOn(c, c.down[0]);) strip.push(c = c.down[0]);
        if (strip.length < 2) continue;
        path.moveTo(a.lo, a.y);
        for (const c of strip) path.lineTo(c.hi, c.y);
        for (let j = strip.length - 1; j > 0; j--) path.lineTo(strip[j].lo, strip[j].y);
        path.closePath();
      }
      return path;
    }
    // the runs of a line's points that show, each a list of picture points, a closed line's run
    // passing its join
    function runs(pts, closed) {
      const n = pts.length, out = [];
      let start = 0, cur = [];
      if (closed) { start = pts.findIndex(q => !q.see); if (start < 0) return [pts.map(q => q.p)]; }
      for (let j = 0; j < n; j++) {
        const q = pts[(start + j) % n];
        if (q.see) cur.push(q.p); else { if (cur.length > 1) out.push(cur); cur = []; }
      }
      if (cur.length > 1) out.push(cur);
      return out;
    }
    // a line stroked into the layers as fillLayers fills a shape
    function strokeLayers(Ly, path, colour, id, w, o = {}) {
      const tones = [[Ly.alb, colour], [Ly.dat, data(id, o.spec ?? 0.08)]];
      if (Ly.loose) tones.push([Ly.loose, `rgb(${Math.round((o.loose ?? 0.5) * 255)},0,0)`]);
      for (const [c, tone] of tones) { c.lineCap = 'round'; c.lineWidth = w; c.strokeStyle = tone; c.stroke(path); }
    }

    // ---------- hats ----------
    // A knit cap as a shell over the skull and the hair under it. Its rim lies in a plane tipped
    // back, just above the brows in front, over the tops of the ears and low on the back of the
    // head, so the sideburns and the hair at the nape show below it. A cuff folded up from the rim
    // stands proud of the dome, and the knit's ribs run up both, evenly round the head and turning
    // with it. The hat is 'beanie' or { kind, color, cuff, cuffColor, pom }. cuff is the fold's
    // height in centimetres, or false for none, and pom is true or a colour for a bobble on the
    // crown. Draw it after the hair.
    function hat(Ly, look, kind = 'beanie', o = {}) {
      const h = kind && typeof kind === 'object' ? kind : {}, C = { ...setup(o), Ly }, { M, V, P, s } = C, g = Ly.alb;
      const id = o.id ?? 28, Z = o.z || 0, k = 1.1, kc = k + 0.045, cx = -0.4, cy = -3.5, knit = { spec: 0.04, loose: 0.7 };
      const colour = h.color || '#8c3b30', cuffCol = h.cuffColor || colour, pomCol = h.pom === true ? cuffCol : h.pom;
      const cuffH = h.cuff === false ? 0 : clamp(typeof h.cuff === 'number' ? h.cuff : 3.6, 0, 6);
      // a level's section of the skull at slice parameter t, as [x, z]
      const sect = (r, t) => {
        const a = t * DEG, p = t <= 90 ? r.pF : r.pB, x1 = t <= 90 ? r.xF : r.xB;
        return [r.xW + (x1 - r.xW) * Math.pow(Math.abs(Math.cos(a)), 2 / p), r.W * Math.pow(Math.sin(a), 2 / p)];
      };
      // the rim's height where the skull is x forward, and a level's height on the cap, which is
      // slack over the crown
      const rimAt = x => -1.45 - 0.29 * x, up = y0 => cy + (y0 - cy) * k - ease(-5, TOP, y0);
      const shell = (r, y0, t, side, kk) => { const [x, z] = sect(r, t); return [cx + (x - cx) * kk, up(y0), side * z * kk]; };
      const facing = q => dot(unit([q[0] - cx, 0, q[2]]), V.v);
      // the dome and the cuff level by level, the cuff a thicker shell from the rim up to its fold
      const ts = []; for (let i = 0; i <= 240; i++) ts.push(i * 0.75);
      const loop = ts.map(t => [t, 1]).concat(ts.slice(1, -1).reverse().map(t => [t, -1]));
      const rows = [], dome = [], band = [];
      for (let i = 0; i <= 190; i++) {
        const y0 = TOP + 0.02 + (i / 190) ** 1.3 * 14.8, r = M.row(y0), py = up(y0), a = [], b = [], folded = y0 > rimAt(r.xF) - cuffH;
        for (const [t, sd] of loop) {
          const [x, z] = sect(r, t), yr = rimAt(x);
          a.push({ q: [cx + (x - cx) * k, py, sd * z * k], in: y0 < yr });
          if (folded) b.push({ q: [cx + (x - cx) * kc, py, sd * z * kc], in: y0 < yr && y0 > yr - cuffH });
        }
        rows.push([y0, r]); dome.push({ pts: a, closed: true }); band.push({ pts: b, closed: true });
      }
      // the line round the cap a height above its rim, as the runs of it that face the viewer by
      // more than m
      const lineAt = (t, sd, off, kk) => {
        let y0 = -2, r = M.row(y0);
        for (let i = 0; i < 4; i++) { y0 = Math.max(TOP + 1.5, rimAt(sect(r, t)[0]) - off); r = M.row(y0); }
        return shell(r, y0, t, sd, kk);
      };
      const round = (off, kk, m) => runs(loop.filter((_, i) => i % 4 === 0).map(([t, sd]) => { const q = lineAt(t, sd, off, kk); return { p: P(q), see: facing(q) > m }; }), true);
      const strokeRuns = list => { const all = new env.Path2D(); for (const run of list) curve(run, false, all); g.stroke(all); };
      // The knit's ribs, n lines up the cap evenly round it, over the levels that are part of it.
      // Every other one starts lower, so they do not crowd at the crown.
      const ribs = (n, phase, kk, part, tone, w) => {
        const all = [];
        for (let j = 0; j < n; j++) {
          const phi = (j + phase) * 360 / n, sd = phi <= 180 ? 1 : -1, ph = phi <= 180 ? phi : 360 - phi, sn = Math.sin(ph * DEG);
          const pts = [];
          for (let i = 8 + (j % 2) * 26; i < rows.length; i += 3) {
            const [y0, r] = rows[i], t = ph <= 90 ? Math.asin(Math.pow(sn, r.pF / 2)) / DEG : 180 - Math.asin(Math.pow(sn, r.pB / 2)) / DEG;
            const x = sect(r, t)[0], q = shell(r, y0, t, sd, kk);
            pts.push({ p: P(q), see: part(y0, rimAt(x)) && facing(q) > 0.05 });
          }
          all.push(...runs(pts));
        }
        g.strokeStyle = tone; g.lineWidth = w * s; strokeRuns(all);
      };
      const to = Ly.headTo || (p => p);
      const put = (a, b, r, kk) => { const pa = V.p(a), pb = V.p(b); Ly.prims.push({ a: to([pa[0] * s, pa[1] * s]), b: to([pb[0] * s, pb[1] * s]), r0: r * s, r1: r * s, z: Z + (V.d(a) + V.d(b)) / 2 * s, id, k: kk * s }); };
      // the shadow the rim throws on the brow, the ears and the hair under it, soft at its edge
      const shade = round(-0.3, 1.03, 0.3);
      g.lineCap = 'round'; g.strokeStyle = 'rgba(45,20,18,0.1)';
      for (const w of [0.6, 1.1, 1.6]) { g.lineWidth = w * s; strokeRuns(shade); }
      // the bobble, behind the crown it sits on, with tufts round its edge
      if (pomCol) {
        const c = [cx - 0.4, up(TOP) - 1.3, 0], pc = P(c), R = 2.4, ball = new env.Path2D();
        ball.arc(pc[0], pc[1], R * s, 0, TAU);
        fillLayers(Ly, ball, pomCol, id, { spec: 0.04, loose: 0.85 });
        let sd = 3; const rnd = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
        const tufts = new env.Path2D(), flecks = [new env.Path2D(), new env.Path2D()];
        for (let i = 0; i < 46; i++) {
          const a = rnd() * TAU, r0 = R * (0.75 + 0.2 * rnd()), r1 = R * (1.02 + 0.14 * rnd()), a1 = a + 0.2 * (rnd() - 0.5);
          tufts.moveTo(pc[0] + Math.cos(a) * r0 * s, pc[1] + Math.sin(a) * r0 * s); tufts.lineTo(pc[0] + Math.cos(a1) * r1 * s, pc[1] + Math.sin(a1) * r1 * s);
        }
        strokeLayers(Ly, tufts, pomCol, id, 0.3 * s, { spec: 0.04, loose: 0.85 });
        for (let i = 0; i < 60; i++) {
          const a = rnd() * TAU, r0 = R * Math.sqrt(rnd()) * 0.9, len = 0.5 + 0.5 * rnd(), q = [pc[0] + Math.cos(a) * r0 * s, pc[1] + Math.sin(a) * r0 * s], fl = flecks[i % 2];
          fl.moveTo(...q); fl.lineTo(q[0] + Math.cos(a) * len * s, q[1] + Math.sin(a) * len * s);
        }
        g.save(); g.clip(ball); g.lineCap = 'round'; g.lineWidth = 0.22 * s;
        g.strokeStyle = 'rgba(255,255,255,0.12)'; g.stroke(flecks[0]); g.strokeStyle = 'rgba(0,0,0,0.16)'; g.stroke(flecks[1]);
        g.restore();
        put(c, c, R, 1.5);
      }
      // the dome, its ribs faint grooves with the light on the knit between them, and dark in the
      // fold above the cuff or where a plain rim turns under
      const domePath = shellPath(C, dome);
      fillLayers(Ly, domePath, colour, id, knit);
      g.save(); g.clip(domePath); g.lineCap = 'round';
      ribs(40, 0.5, k, (y0, yr) => y0 < yr - cuffH + 0.5, 'rgba(0,0,0,0.15)', 0.24);
      ribs(40, 0, k, (y0, yr) => y0 < yr - cuffH + 0.5, 'rgba(255,255,255,0.07)', 0.3);
      g.strokeStyle = cuffH ? 'rgba(0,0,0,0.3)' : 'rgba(0,0,0,0.25)'; g.lineWidth = (cuffH ? 0.55 : 0.45) * s;
      strokeRuns(cuffH ? round(cuffH, kc, 0.02) : round(0.15, k, 0.02));
      g.restore();
      if (cuffH) {
        // the cuff over it, with closer ribs, the light along the fold's roll and the rim turning
        // under
        const bandPath = shellPath(C, band), inBand = (y0, yr) => y0 < yr + 0.5 && y0 > yr - cuffH - 0.5;
        fillLayers(Ly, bandPath, cuffCol, id, knit);
        g.save(); g.clip(bandPath); g.lineCap = 'round';
        ribs(56, 0.5, kc, inBand, 'rgba(0,0,0,0.2)', 0.26);
        ribs(56, 0, kc, inBand, 'rgba(255,255,255,0.09)', 0.3);
        g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 0.3 * s; strokeRuns(round(cuffH - 0.25, kc, 0.02));
        g.strokeStyle = 'rgba(0,0,0,0.24)'; g.lineWidth = 0.45 * s; strokeRuns(round(0.12, kc, 0.02));
        g.restore();
      }
      // the solids, the dome from the back of the skull to the brow and the cuff a roll all the way
      // round it
      put([-2.4, -5.2, 0], [1.4, -5.4, 0], 9.3, 4);
      if (cuffH) {
        const rr = Math.max(0.8, cuffH / 2), ring = [];
        for (let j = 0; j < 12; j++) {
          const q = lineAt(j <= 6 ? j * 30 : 360 - j * 30, j <= 6 ? 1 : -1, cuffH / 2, kc);
          ring.push(sub(q, mul(unit([q[0] - cx, 0, q[2]]), rr)));
        }
        ring.forEach((c, j) => put(c, ring[(j + 1) % 12], rr, 1.5));
      }
      return { path: domePath };
    }

    // ---------- the beard ----------
    // The top of a full beard round the face as [slice parameter, y], as the hairlines are. It runs
    // under the nose, dips beside the mouth's corners and climbs the cheek to the sideburn.
    const BEARDLINE = table([[0, 4.95], [22, 5.0], [30, 5.35], [45, 4.2], [58, 2.6], [70, 0.9], [78, -0.7], [84, -1.0]]);
    // A full beard as a shell standing off the skin. It is thin at its edges, on the cheek, before
    // the ear and round the mouth, and thickest along the jaw and on the chin, so their outline
    // grows. Below the chin it hangs free, drawing in to a rounded tip, and under the jaw its back
    // edge runs down the neck to that tip. The moustache is a roll over the upper lip, and the mouth
    // shows through an opening that follows the lips, so a smile lifts it and an open mouth parts
    // it. As the mouth opens the jaw swings down from its hinge by the ear, and the beard below the
    // mouth goes with it. look.beard is true or { color, length, moustache }. length is in
    // centimetres below the chin, and moustache is how full it is, or false for a bare lip. It hangs
    // over the collar, so draw it after the shirt.
    function beard(Ly, look, f = {}, o = {}) {
      const bd = look.beard && typeof look.beard === 'object' ? look.beard : {}, C = { ...setup(o), Ly }, { M, V, P, s } = C, g = Ly.alb;
      const id = o.id ?? 29, Z = o.z || 0, colour = bd.color || look.hair || '#4b3324', len = Math.max(0.5, bd.length ?? 4), hairy = { spec: 0.1, loose: 0.62 };
      const mo = bd.moustache === false ? 0 : typeof bd.moustache === 'number' ? bd.moustache : 1;
      const full = clamp(0.3 + 0.175 * len, 0.35, 1.5), yBot = CHIN + len, TB = 84, YJ = 10.4, ax = 2, tipX = 7.8;
      const G = mouthGeom(C, f), drop = 0.9 * clamp(f.open || 0), zm = G.zC * 1.04;
      // The opening's edges from the mouth's middle to its corner. The moustache overhangs the upper
      // lip, and the beard starts under the lower one.
      const lipT = [], lipB = [];
      for (let i = 0; i <= 24; i++) {
        const k = i / 24, u = G.upper(k)[1];
        lipT.push(mo ? lerp(u, G.line(k)[1], 0.25) : u - 0.6); lipB.push(G.lower(k)[1] + 0.1);
      }
      const lip = (T, k) => { const fi = Math.min(1, k) * 24, i = Math.min(23, Math.floor(fi)); return lerp(T[i], T[i + 1], fi - i); };
      // how far a point at height Y and z across is outside the opening
      const gap = (Y, z) => { const k = z / zm; return k >= 1 ? Math.hypot(z - zm, Y - G.yC) : Math.max(lip(lipT, k) - Y, Y - lip(lipB, k)); };
      // the beard's top, a little uneven up the cheek, which without a moustache comes down past the
      // mouth's corners
      const top = t => { const y = BEARDLINE(t)[0] + ease(30, 40, t) * (0.12 * Math.sin(t * 0.9) + 0.07 * Math.sin(t * 2.3 + 1)); return mo || t > 36 ? y : lerp(G.yC, y, ease(28, 36, t)); };
      // its back edge, before the ear and then forward under the jaw
      const back = y => lerp(TB, 62, ease(7, YJ, y));
      // how far the jaw's swing lowers a point, and the height it came from
      const sag = (y, t) => drop * ease(G.yC, G.yC + 1.4, y) * (1 - 0.8 * ease(20, TB, t));
      const rest = (Y, t) => {
        if (!drop) return Y;
        let a = Y - drop, b = Y;
        for (let i = 0; i < 8; i++) { const m = (a + b) / 2; if (m + sag(m, t) < Y) a = m; else b = m; }
        return (a + b) / 2;
      };
      // how far the head and neck reach across the picture at a level, to hide the beard on their
      // far side
      const reach = new Map();
      const headSpan = Y => {
        const key = Math.round(Y * 10);
        if (!reach.has(key)) {
          const r = M.row(Y), span = [1e9, -1e9];
          for (let t = 0; t <= 180; t += 10) {
            const a = t * DEG, p = t <= 90 ? r.pF : r.pB, x = r.xW + ((t <= 90 ? r.xF : r.xB) - r.xW) * Math.pow(Math.abs(Math.cos(a)), 2 / p), z = r.W * Math.pow(Math.sin(a), 2 / p);
            for (const u of [x * V.sn - z * V.cs, x * V.sn + z * V.cs]) { span[0] = Math.min(span[0], u); span[1] = Math.max(span[1], u); }
          }
          reach.set(key, span);
        }
        return reach.get(key);
      };
      // the skin's section at a level as [x, z], the chin's kept, since every level below it draws
      // that one in
      const skin = (y, t) => { const r = M.row(y), z = r.W * Math.pow(Math.sin(t * DEG), 2 / r.pF); return [M.base(y, z), z]; };
      const chin = [], root = (y, t) => (y < YJ || t % 1 ? skin(Math.min(y, YJ), t) : chin[t] || (chin[t] = skin(YJ, t)));
      // The beard's surface at picture height Y and slice parameter t, and whether the beard covers
      // it and shows. Its root is the skin, and below the chin the chin's own section drawn in toward
      // the tip. Where the root faces away, the beard shows only past the head's edge. A point
      // outside the beard is not worked out unless it is asked for.
      const OUT = { in: false };
      const at = (Y, t, side, outside) => {
        const y = rest(Y, t), tb = back(y), line = top(t), on = y > line && t < tb && y < yBot;
        if (!on && !outside) return OUT;
        const v = clamp((y - YJ) / (yBot - YJ));
        let [x, z] = root(y, t);
        if (v > 0) { const sh = sup(v, 2.7); x = tipX + (x - tipX) * sh; z *= sh * (1 - 0.15 * v); }
        const k = z / zm, open = gap(Y, z);
        const th = full * lerp(0.5, 1.5, ease(0, 10, y)) * ease(-0.3, 2.2, y - line) * ease(0, 14, tb - t) * lerp(0.15, 1, ease(0, 1.4, open)) * (1 - v ** 3)
          + 0.7 * mo * bell(Y, (k < 1 ? lip(lipT, k) : G.yC + 0.9 * (k - 1)) - 0.35, 0.55) * (1 - ease(1.05, 1.6, k));
        const nx = x - ax, nl = Math.hypot(nx, z) || 1, q = [x + nx / nl * th, Y, side * (z + z / nl * th)];
        let shows = on && (mo || k >= 1 || Y > lip(lipB, k));
        if (shows && nx * V.v[0] + side * z * V.v[2] < -0.12 * nl) { const u = V.p(q)[0], span = headSpan(Y); shows = u < span[0] + 0.15 || u > span[1] - 0.15; }
        return { q, in: shows, open };
      };
      const facing = q => dot(unit([q[0] - ax, 0, q[2]]), V.v);
      const levels = [], nY = Math.ceil((yBot + drop + 1.2) / 0.08);
      for (let i = 0; i <= nY; i++) {
        const Y = -1.2 + i * 0.08, pts = [];
        for (let t = -TB; t <= TB; t++) pts.push(at(Y, Math.abs(t), t < 0 ? -1 : 1));
        levels.push({ pts });
      }
      const path = shellPath(C, levels);
      // The mouth's opening, as far round as the face shows to the viewer. It is one more outline of
      // the shape, wound against the rest, so the beard is neither filled nor clipped to inside it.
      // Without a moustache the beard already stops under the lower lip. The beard lies over the
      // front of both ears alike, so nothing changes sides as the head turns through the front.
      const ks = [];
      for (let i = 0; i <= 40; i++) { const k = -1 + i / 20, q = G.line(k); if (C.seen(q[1], q[2], 0)) ks.push(k); }
      if (mo && ks.length > 2) {
        const edge = (T, k) => { const z = Math.abs(k) * zm, Y = lip(T, Math.abs(k)), r = M.row(Y); return P(at(Y, Math.asin(Math.pow(Math.min(1, z / r.W), r.pF / 2)) / DEG, k < 0 ? -1 : 1, true).q); };
        const upper = [], lower = [];
        for (let i = 0; i <= 24; i++) { const k = lerp(ks[0], ks[ks.length - 1], i / 24); upper.push(edge(lipT, k)); lower.push(edge(lipB, k)); }
        const hole = upper.concat(lower.reverse()), area = hole.reduce((sum, p, i) => { const q = hole[(i + 1) % hole.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0);
        curve(area > 0 ? hole.reverse() : hole, true, path);
      }
      fillLayers(Ly, path, colour, id, hairy);
      // stray hairs that leave the surface and break its outline, and short ones that feather the
      // cheek's line
      let sd = 9; const rnd = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
      const strays = new env.Path2D(), feathers = new env.Path2D();
      for (let i = 0; i < 150; i++) {
        const t0 = rnd() * TB, side = rnd() < 0.5 ? 1 : -1, Y0 = 2 + rnd() * (yBot + drop - 2.2), out = 0.25 + 0.3 * rnd(), a = at(Y0, t0, side);
        if (!a.in || a.open < 0.1 || facing(a.q) < -0.15) continue;
        const n = unit([a.q[0] - ax, 0, a.q[2]]), tip = [a.q[0] + n[0] * out, Y0 + 0.5 + 0.5 * out, a.q[2] + n[2] * out];
        poly([P(sub(a.q, mul(n, 0.3))), P(a.q), P(tip)], false, strays);
      }
      strokeLayers(Ly, strays, colour, id, 0.15 * s, hairy);
      for (const side of [-1, 1]) for (let t = 31; t < 83; t += 1.3) {
        const t0 = t + rnd(), Y0 = top(t0) - 0.3 * rnd(), a = at(Y0, t0, side, true), b = at(Y0 + 0.4 + 0.5 * rnd(), Math.max(0, t0 - 2), side, true);
        if (facing(a.q) > 0.08) { feathers.moveTo(...P(a.q)); feathers.lineTo(...P(b.q)); }
      }
      g.save(); g.lineCap = 'round'; g.strokeStyle = colour; g.lineWidth = 0.15 * s; g.globalAlpha = 0.75; g.stroke(feathers);
      g.restore();
      g.save(); g.clip(path); g.lineCap = 'round';
      // darker where it turns under the jaw to the neck and in the hollow under the lower lip, and
      // lighter on the chin
      const under = new env.Path2D();
      for (const side of [-1, 1]) {
        const pts = [];
        for (let Y = 5.5; Y < yBot + drop; Y += 0.5) { const a = at(Y, Math.max(0, back(rest(Y, 70)) - 3), side); if (a.in && facing(a.q) > 0) pts.push(P(a.q)); }
        if (pts.length > 2) curve(pts, false, under);
      }
      g.strokeStyle = 'rgba(12,7,5,0.09)';
      for (const w of [1.2, 2.2, 3.4]) { g.lineWidth = w * s; g.stroke(under); }
      if (V.cs > -0.3) {
        glow(g, P(at(lip(lipB, 0) + 0.7, 0, 1, true).q), 1.7 * s, '12,7,5', 0.26);
        glow(g, P(at(YJ + 0.3 + drop, 0, 1, true).q), 3.2 * s, '255,225,190', 0.1);
      }
      // Strands, lighter and darker, the way the beard grows. They run down the cheek and forward
      // along the jaw, straight down off the chin, and on the lip out from the middle and down round
      // the mouth's corners.
      const strands = [new env.Path2D(), new env.Path2D()];
      for (let i = 0; i < 620; i++) {
        const t0 = rnd() * TB, side = rnd() < 0.5 ? 1 : -1, Y0 = -1 + rnd() * (yBot + drop + 0.5), light = rnd() < 0.4, n = 0.7 + 0.6 * rnd();
        const onLip = mo && t0 < 34 && Y0 < G.yC, flow = onLip ? [11, 0.6] : [t0 > 30 ? -6 : 0, 2.1], pts = [];
        for (let j = 0; j <= 4; j++) {
          const a = at(Y0 + flow[1] * n * j / 4, clamp(t0 + flow[0] * n * j / 4, 0, TB), side);
          if (!a.in || facing(a.q) < 0.08) break;
          pts.push(P(a.q));
        }
        if (pts.length > 2) curve(pts, false, strands[light ? 0 : 1]);
      }
      g.strokeStyle = 'rgba(255,225,190,0.13)'; g.lineWidth = 0.16 * s; g.stroke(strands[0]);
      g.strokeStyle = 'rgba(14,9,6,0.24)'; g.lineWidth = 0.2 * s; g.stroke(strands[1]);
      g.restore();
      // the solids, the chin's mass down to the tip, the sides along the jaw and the moustache's roll
      const to = Ly.headTo || (p => p);
      const put = (a, b, r0, r1, kk) => { const pa = V.p(a), pb = V.p(b); Ly.prims.push({ a: to([pa[0] * s, pa[1] * s]), b: to([pb[0] * s, pb[1] * s]), r0: r0 * s, r1: r1 * s, z: Z + (V.d(a) + V.d(b)) / 2 * s, id, k: kk * s }); };
      const rT = Math.min(2.3, 0.6 * len);
      put([7.6, 9.6 + 0.7 * drop, 0], [tipX, Math.max(9.7, yBot - rT) + drop, 0], 2.9 + 1.5 * full, rT, 3);
      for (const side of [-1, 1]) put([2.6, 2.6, side * 5.4], [6.2, 10 + 0.5 * drop, side * 3.3], 2.3 + 0.3 * full, 2.6 + 0.5 * full, 4);
      if (mo) for (const side of [-1, 1]) put([M.base(5.8, 0) - 0.15, 5.8, 0], [M.base(6.4, 3) - 0.2, 6.5, side * 3], 0.7, 0.5, 1);
      return { path };
    }

    return { head, hair, hat, beard, model, view, PROPS };
  }

  return { create, PROPS, model, view, EYE };
});
