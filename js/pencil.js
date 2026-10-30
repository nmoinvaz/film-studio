// Pencil: graphite on toothy paper, drawn from a model in the round. A subject is built as surfaces,
// grids of points in 3D, then seen from a view and lit by a rig of lamps. That gives the tone each
// part of the sheet should reach and the way the form runs there. Strokes follow the form, each
// pressed into the paper's tooth, until the sheet has come to that tone, and the edges are drawn
// round with a line that swells and thins. Sizes are in logical units (960 wide), scaled to the
// canvas, so a drawing keeps its look at any resolution. A sheet takes seconds and is drawn once, for
// a still or a backdrop.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Pencil = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // a film runs in a vm under pix, where each lookup of the global Math is slow
  const { abs, ceil, cos, floor, hypot, imul, max, min, pow, round, sin, sqrt } = Math, TAU = Math.PI * 2;
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, u) => a + (b - a) * u;
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const smooth = u => { u = clamp(u); return u * u * (3 - 2 * u); };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  function rng(seed = 1) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = imul(s ^ (s >>> 15), 1 | s);
      t = (t + imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // three box passes in each direction, close to a Gaussian of about r px
  function blur(f, w, h, r) {
    const k = max(0, round(r / 1.7));
    if (!k) return f;
    const t = new Float32Array(max(w, h)), n = 2 * k + 1;
    const line = (at, step, m) => {
      let sum = 0;
      for (let i = -k; i <= k; i++) sum += f[at + step * clamp(i, 0, m - 1)];
      for (let i = 0; i < m; i++) {
        t[i] = sum / n;
        sum += f[at + step * min(m - 1, i + k + 1)] - f[at + step * max(0, i - k)];
      }
      for (let i = 0; i < m; i++) f[at + step * i] = t[i];
    };
    for (let p = 0; p < 3; p++) {
      for (let y = 0; y < h; y++) line(y * w, 1, w);
      for (let x = 0; x < w; x++) line(x, w, h);
    }
    return f;
  }

  // ---------- the model ----------
  // a view looks at the scene from the direction dir, s logical units to a model unit, the origin at
  // (cx, cy)
  function view(dir, up, s, cx, cy) {
    const z = norm(dir), x = norm(cross(up, z)), y = cross(z, x);
    return { x, y, z, s, cx, cy, up, dir };
  }
  // a grid of points from at(u, v), u and v in 0..1. Strokes run along v, the first way of the form,
  // and cross along u. o.albedo is how pale the stuff is, o.tint(u, v) a multiple of it for veins and
  // the like, o.tau how much light a thin sheet lets through, o.flow [du, dv] turns the strokes away
  // from v, and o.part names the surface for the film.
  function surface(nu, nv, at, o = {}) {
    const m = nu + 1, n = nv + 1, p = new Float32Array(m * n * 3);
    for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < m; i++) {
      const q = at(i / nu, j / nv);
      p[k++] = q[0]; p[k++] = q[1]; p[k++] = q[2];
    }
    const a = new Float32Array(m * n * 3), b = new Float32Array(m * n * 3), N = new Float32Array(m * n * 3), fl = o.flow;
    const P = (i, j, c) => p[(clamp(j, 0, n - 1) * m + clamp(i, 0, m - 1)) * 3 + c];
    for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < m; i++, k += 3) {
      const tu = [P(i + 1, j, 0) - P(i - 1, j, 0), P(i + 1, j, 1) - P(i - 1, j, 1), P(i + 1, j, 2) - P(i - 1, j, 2)];
      const tv = [P(i, j + 1, 0) - P(i, j - 1, 0), P(i, j + 1, 1) - P(i, j - 1, 1), P(i, j + 1, 2) - P(i, j - 1, 2)];
      const c = norm(cross(tu, tv));
      N[k] = c[0]; N[k + 1] = c[1]; N[k + 2] = c[2];
      for (let c2 = 0; c2 < 3; c2++) a[k + c2] = fl ? tu[c2] * fl[0] + tv[c2] * fl[1] : tv[c2];
      b[k] = tu[0]; b[k + 1] = tu[1]; b[k + 2] = tu[2];
    }
    return { nu, nv, m, n, p, a, b, N, albedo: o.albedo ?? 0.8, tint: o.tint, tau: o.tau ?? 0, part: o.part };
  }

  // depth, and which surface and where on it, for every pixel the surfaces cover. k scales the view
  // to the canvas.
  function raster(list, V, w, h, k = 1, depthOnly = false) {
    const z = new Float32Array(w * h).fill(-1e9);
    const id = depthOnly ? null : new Int32Array(w * h).fill(-1);
    const U = depthOnly ? null : new Float32Array(w * h), T = depthOnly ? null : new Float32Array(w * h);
    const S = V.s * k, X = V.x, Y = V.y, Z = V.z, cx = V.cx * k, cy = V.cy * k;
    list.forEach((s, q) => {
      const c = s.m * s.n, sx = new Float32Array(c), sy = new Float32Array(c), sz = new Float32Array(c), p = s.p;
      for (let i = 0; i < c; i++) {
        const a = p[i * 3], b = p[i * 3 + 1], d = p[i * 3 + 2];
        sx[i] = cx + S * (a * X[0] + b * X[1] + d * X[2]);
        sy[i] = cy - S * (a * Y[0] + b * Y[1] + d * Y[2]);
        sz[i] = S * (a * Z[0] + b * Z[1] + d * Z[2]);
      }
      const tri = (i0, i1, i2, u0, v0, u1, v1, u2, v2) => {
        const x0 = sx[i0], y0 = sy[i0], x1 = sx[i1], y1 = sy[i1], x2 = sx[i2], y2 = sy[i2];
        const A = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
        if (A === 0) return;
        const xa = max(0, floor(min(x0, x1, x2))), xb = min(w - 1, ceil(max(x0, x1, x2)));
        const ya = max(0, floor(min(y0, y1, y2))), yb = min(h - 1, ceil(max(y0, y1, y2)));
        const z0 = sz[i0], z1 = sz[i1], z2 = sz[i2], iA = 1 / A;
        for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
          const px = x + 0.5, py = y + 0.5;
          const l1 = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) * iA;
          const l2 = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) * iA;
          const l0 = 1 - l1 - l2;
          if (l0 < 0 || l1 < 0 || l2 < 0) continue;
          const d = l0 * z0 + l1 * z1 + l2 * z2, i = y * w + x;
          if (d <= z[i]) continue;
          z[i] = d;
          if (depthOnly) continue;
          id[i] = q; U[i] = l0 * u0 + l1 * u1 + l2 * u2; T[i] = l0 * v0 + l1 * v1 + l2 * v2;
        }
      };
      // a lamp's depth map needs no fine detail, so it takes every other point of the grid
      const nu = s.nu, nv = s.nv, m = s.m, st = depthOnly ? 2 : 1;
      for (let j = 0; j < nv; j += st) for (let i = 0; i < nu; i += st) {
        const si = min(st, nu - i), sj = min(st, nv - j);
        const a = j * m + i, b = a + si, c2 = a + m * sj, d = c2 + si;
        const u0 = i / nu, u1 = (i + si) / nu, v0 = j / nv, v1 = (j + sj) / nv;
        tri(a, b, c2, u0, v0, u1, v0, u0, v1);
        tri(b, d, c2, u1, v0, u1, v1, u0, v1);
      }
    });
    return { z, id, U, V: T, w, h };
  }

  // a key lamp softened into a cluster, and a dome of sky round the model
  function rig(o = {}) {
    const lamps = [], key = norm(o.key || [-0.5, 0.7, 0.55]), n = o.keys ?? 8, soft = o.soft ?? 0.14, r = rng(7);
    for (let i = 0; i < n; i++) {
      const a = (i + r() * 0.5) * 2.4, q = soft * sqrt((i + 0.5) / n);
      const e1 = norm(cross(key, [0.3, 0.2, 0.9])), e2 = cross(key, e1);
      lamps.push({ dir: norm([0, 1, 2].map(c => key[c] + (e1[c] * cos(a) + e2[c] * sin(a)) * q)), w: (o.keyWeight ?? 0.7) / n });
    }
    const m = o.dome ?? 28, up = norm(o.up || [0, 1, 0.25]);
    const e1 = norm(cross(up, [0.9, 0.1, 0.3])), e2 = cross(up, e1);
    let sum = 0;
    const dome = [];
    for (let i = 0; i < m; i++) {
      // a Fibonacci sphere, the sky above weighing more than the floor's bounce below
      const c = 1 - 2 * (i + 0.5) / m, s = sqrt(1 - c * c), a = i * 2.39996;
      const w = c > 0 ? 0.5 + 0.5 * c : (o.bounce ?? 0.22);
      sum += w;
      dome.push({ dir: norm([0, 1, 2].map(k => up[k] * c + (e1[k] * cos(a) + e2[k] * sin(a)) * s)), w });
    }
    dome.forEach(l => { l.w *= (o.domeWeight ?? 0.5) / sum; lamps.push(l); });
    return lamps;
  }

  function create(env, o = {}) {
    const LW = o.width || 960, PW = env.width, PH = env.height, S = PW / LW, LH = PH / S, N = PW * PH;
    const PAPER = o.paper || [245, 239, 226], LEAD = o.graphite || [58, 58, 62], DARK = o.dark ?? 0.94;
    const seed = o.seed ?? 3;
    const self = { W: LW, H: LH, S };

    // ---------- the paper: a tooth of fine peaks, equalised so a pressure q catches q of it ----------
    const tooth = new Float32Array(N), base = new Float32Array(N), D = new Float32Array(N);
    (function () {
      const r = rng(seed * 101), fine = new Float32Array(N), broad = new Float32Array(N), m = new Float32Array(N);
      for (let i = 0; i < N; i++) { fine[i] = r(); broad[i] = r(); m[i] = r(); }
      // one light pass, the size of a paper's grain, with a little of a broader drift
      const soft = (f, r) => { for (let p = 0; p < 2; p++) { const t = Float32Array.from(f); for (let y = 1; y < PH - 1; y++) for (let x = 1; x < PW - 1; x++) { const i = y * PW + x; f[i] = t[i] * (1 - 4 * r) + r * (t[i - 1] + t[i + 1] + t[i - PW] + t[i + PW]); } } };
      soft(fine, clamp((o.grain ?? 0.09) * S, 0, 0.24));
      blur(broad, PW, PH, 1.1 * S);
      blur(m, PW, PH, 60 * S);
      const sd = f => { let a = 0, b = 0; for (let i = 0; i < N; i += 7) { a += f[i]; b += f[i] * f[i]; } const c = a / (N / 7); return [c, sqrt(max(1e-12, b / (N / 7) - c * c))]; };
      const [fa, fb] = sd(fine), [ba, bb] = sd(broad), [ma, mb] = sd(m);
      for (let i = 0; i < N; i++) { tooth[i] = (fine[i] - fa) / fb + 0.3 * (broad[i] - ba) / bb; base[i] = (m[i] - ma) / mb; }
      const order = Float32Array.from(tooth).sort(), L = order.length - 1;
      // the rank of each height among all heights, by bisection
      for (let i = 0; i < N; i++) {
        let lo = 0, hi = L;
        const v = tooth[i];
        while (lo < hi) { const c = (lo + hi) >> 1; if (order[c] < v) lo = c + 1; else hi = c; }
        tooth[i] = lo / L;
      }
    })();

    // ---------- seeing the model ----------
    let G = null;                                 // what each pixel of the sheet sees
    // sees the surfaces from a view and lights them, giving G with the value (0 dark .. 1 lit) at
    // every pixel
    function model(list, V, lamps, op = {}) {
      const R = raster(list, V, PW, PH, S), id = R.id, tau = op.tau;
      const Px = new Float32Array(N * 3), Nx = new Float32Array(N * 3), fa = new Float32Array(N * 2), fb = new Float32Array(N * 2);
      const value = new Float32Array(N);
      const put = (s, u, v, f, out, k3) => {
        const x = u * s.nu, y = v * s.nv, i = min(s.nu - 1, floor(x)), j = min(s.nv - 1, floor(y)), a = x - i, b = y - j;
        const m = s.m, c0 = (j * m + i) * 3, c1 = c0 + 3, c2 = c0 + m * 3, c3 = c2 + 3;
        for (let c = 0; c < 3; c++) out[k3 + c] = (f[c0 + c] * (1 - a) + f[c1 + c] * a) * (1 - b) + (f[c2 + c] * (1 - a) + f[c3 + c] * a) * b;
      };
      const tv = new Float32Array(3), Xv = V.x, Yv = V.y, Zv = V.z;
      for (let i = 0; i < N; i++) {
        const q = id[i];
        if (q < 0) continue;
        const s = list[q], u = R.U[i], v = R.V[i];
        put(s, u, v, s.p, Px, i * 3);
        put(s, u, v, s.N, Nx, i * 3);
        if (Nx[i * 3] * Zv[0] + Nx[i * 3 + 1] * Zv[1] + Nx[i * 3 + 2] * Zv[2] < 0) { Nx[i * 3] *= -1; Nx[i * 3 + 1] *= -1; Nx[i * 3 + 2] *= -1; }
        put(s, u, v, s.a, tv, 0);
        let a = dot(tv, Xv), b = -dot(tv, Yv), l = hypot(a, b) || 1;
        fa[i * 2] = a / l; fa[i * 2 + 1] = b / l;
        put(s, u, v, s.b, tv, 0);
        a = dot(tv, Xv); b = -dot(tv, Yv); l = hypot(a, b) || 1;
        fb[i * 2] = a / l; fb[i * 2 + 1] = b / l;
      }
      // every lamp is a depth map of the model, seen from the lamp
      let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      list.forEach(s => { for (let i = 0; i < s.p.length; i += 3) for (let c = 0; c < 3; c++) { lo[c] = min(lo[c], s.p[i + c]); hi[c] = max(hi[c], s.p[i + c]); } });
      const C = [0, 1, 2].map(c => (lo[c] + hi[c]) / 2), rad = hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2;
      const res = op.res || 1400, k = res * 0.49 / rad;
      for (const l of lamps) {
        const up = abs(l.dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], Lv = view(l.dir, up, k, 0, 0);
        Lv.cx = res / 2 - k * dot(C, Lv.x); Lv.cy = res / 2 + k * dot(C, Lv.y);
        const M = raster(list, Lv, res, res, 1, true).z, X = Lv.x, Y = Lv.y, Z = Lv.z, cx = Lv.cx, cy = Lv.cy, L = l.dir, bias = op.bias ?? 3;
        for (let i = 0; i < N; i++) {
          const q = id[i];
          if (q < 0) continue;
          const a = Px[i * 3], b = Px[i * 3 + 1], c = Px[i * 3 + 2];
          const x = cx + k * (a * X[0] + b * X[1] + c * X[2]) - 0.5, y = cy - k * (a * Y[0] + b * Y[1] + c * Y[2]) - 0.5, d = k * (a * Z[0] + b * Z[1] + c * Z[2]);
          const nl = Nx[i * 3] * L[0] + Nx[i * 3 + 1] * L[1] + Nx[i * 3 + 2] * L[2];
          const e = nl > 0 ? nl : -nl * (tau ?? list[q].tau);
          if (e <= 0) continue;
          const xi = floor(x), yi = floor(y);
          if (xi < 1 || yi < 1 || xi >= res - 2 || yi >= res - 2) { value[i] += l.w * e; continue; }
          const fx = x - xi, fy = y - yi, t = yi * res + xi, b2 = d + bias * (1 + 1.5 * (1 - abs(nl)));
          const v0 = M[t] > b2 ? 0 : 1, v1 = M[t + 1] > b2 ? 0 : 1, v2 = M[t + res] > b2 ? 0 : 1, v3 = M[t + res + 1] > b2 ? 0 : 1;
          value[i] += l.w * e * ((v0 * (1 - fx) + v1 * fx) * (1 - fy) + (v2 * (1 - fx) + v3 * fx) * fy);
        }
      }
      G = { list, V, id, z: R.z, U: R.U, Vv: R.V, P: Px, Nm: Nx, fa, fb, value, tone: new Float32Array(N) };
      self.G = G;
      return G;
    }
    // what the eye fills in where one thing lies on another: a surface sinks in the dark near an edge
    // standing over it
    function creases(op = {}) {
      const z = Float32Array.from(G.z), far = new Float32Array(N), out = new Float32Array(N);
      let deep = 1e9;
      for (let i = 0; i < N; i++) if (G.id[i] >= 0 && z[i] < deep) deep = z[i];
      for (let i = 0; i < N; i++) if (G.id[i] < 0) z[i] = deep;
      for (const r of op.radii || [3, 9, 24]) {
        far.set(z);
        blur(far, PW, PH, r * S);
        for (let i = 0; i < N; i++) if (G.id[i] >= 0) out[i] += clamp((far[i] - z[i]) / (r * S * (op.depth ?? 2.2)));
      }
      const n = (op.radii || [3, 9, 24]).length;
      for (let i = 0; i < N; i++) out[i] /= n;
      return out;
    }

    // the tone each pixel should reach, 0 bare paper to 1 the darkest. Light at or above hi stays
    // paper, gamma under 1 holds the darks back, and crease adds what creases() finds, by that
    // weight.
    function shade(op = {}) {
      const hi = op.hi ?? 0.8, g = op.gamma ?? 0.85, c = op.crease ? creases(op) : null, w = op.crease || 0, cap = op.ceil ?? 0.97;
      for (let i = 0; i < N; i++) {
        const q = G.id[i];
        if (q < 0) continue;
        const s = G.list[q], L = G.value[i] * s.albedo * (s.tint ? s.tint(G.U[i], G.Vv[i]) : 1);
        let t = 1 - pow(clamp(L / hi), g);
        if (c) t += (1 - t) * clamp(c[i]) * w;
        G.tone[i] = min(cap, t);
      }
    }

    // ---------- marks ----------
    // the touched pixels of the stroke being laid, each kept at the hardest pressure it had
    const cov = new Float32Array(N);
    let touched = new Int32Array(1 << 16), nt = 0;
    function dab(x, y, r, q) {
      const R = ceil(r + 1), xi = round(x), yi = round(y);
      for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) {
        const px = xi + a, py = yi + b;
        if (px < 0 || py < 0 || px >= PW || py >= PH) continue;
        const ex = px + 0.5 - x, ey = py + 0.5 - y, d = sqrt(ex * ex + ey * ey), c = clamp((r + 0.7 - d) / (r * 0.8 + 0.7)) * q;
        if (c <= 0) continue;
        const i = py * PW + px;
        if (cov[i] === 0) { if (nt === touched.length) { const t = new Int32Array(nt * 2); t.set(touched); touched = t; } touched[nt++] = i; }
        if (c > cov[i]) cov[i] = c;
      }
    }
    // how much a touch of pressure q leaves on tooth of height t. The peaks take graphite first, so a
    // light touch is grey and grainy, and hard pressure fills the valleys.
    const take = (q, t) => q * (0.34 + 0.66 * smooth((t - 0.8 + q * 1.5) / 0.9));
    // a stroke goes on, a soft lead laying more of it. Graphite builds up layer on layer and never
    // reaches black.
    function lift(lead, into = D) {
      for (let k = 0; k < nt; k++) {
        const i = touched[k];
        into[i] = 1 - (1 - into[i]) * (1 - take(cov[i], tooth[i]) * lead);
        cov[i] = 0;
      }
      nt = 0;
    }
    // a coloured pencil keeps a layer of its own over the graphite, out of the stump's reach
    const tints = new Map();
    function tint(rgb) {
      const key = rgb.join();
      if (!tints.has(key)) tints.set(key, { rgb, d: new Float32Array(N) });
      return tints.get(key).d;
    }
    // a line through [[x, y, q], ...] in logical units; w its width, q its pressure, lead how soft
    // the pencil is, colour [r, g, b] for a coloured pencil
    function line(pts, w = 1.1, lead = 0.8, colour) {
      const r = w * S / 2;
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i], b = pts[i + 1], n = max(1, ceil(hypot(b[0] - a[0], b[1] - a[1]) * S));
        for (let k = 0; k < n; k++) { const u = k / n; dab(lerp(a[0], b[0], u) * S, lerp(a[1], b[1], u) * S, r, lerp(a[2], b[2], u)); }
      }
      lift(lead, colour ? tint(colour) : D);
    }
    // a soft even tone from the side of the lead, up to amount of the tone
    function ground(amount = 0.3, soft = 2) {
      const f = Float32Array.from(G.tone);
      blur(f, PW, PH, soft * S);
      for (let i = 0; i < N; i++) {
        D[i] = 1 - (1 - D[i]) * (1 - take(clamp(f[i] * 1.1), tooth[i]) * amount);
      }
    }
    // the last rubbing in, with the side of the lead: whatever the sheet still lacks of its tone, by
    // amount
    function settle(amount = 0.6, see = 3) {
      const B = Float32Array.from(D);
      blur(B, PW, PH, see * S);
      for (let i = 0; i < N; i++) {
        const d = G.tone[i] - B[i] * DARK;
        if (d > 0) D[i] = 1 - (1 - D[i]) * (1 - take(clamp(G.tone[i] * 1.15), tooth[i]) * clamp(d * 2.2) * amount);
      }
    }
    // Hatches along the form. Each pass lays strokes gap units apart, up to len either way from a
    // seed and w wide, turned by twist from the form's way (across runs across it), wherever the
    // sheet seen from arm's length is still too pale.
    function hatch(passes) {
      const r = rng(seed * 57 + 1), X = new Float32Array(1001), Y = new Float32Array(1001);
      passes.forEach((q, pass) => {
        const B = Float32Array.from(D);
        blur(B, PW, PH, (q.see ?? 3) * S);
        // gap is how far apart strokes lie, so the seeds are spaced by the area a stroke takes up
        const F = q.across ? G.fb : G.fa, gap = sqrt(q.gap * q.len * 1.4) * S, n = min(1000, round(q.len * S)), rad = q.w * S / 2;
        const ca = cos(q.twist || 0), sa = sin(q.twist || 0), need = (i) => G.tone[i] - B[i] * DARK;
        // a stroke that meets an edge stops there at full pressure, as a hand shades up to a line
        let met = false;
        const walk = (x0, y0, sign, id0, wob) => {
          let x = x0, y = y0, dx = 0, dy = 0, c = 0;
          met = false;
          for (let k = 0; k < n; k++) {
            const xi = x | 0, yi = y | 0;
            if (xi < 0 || yi < 0 || xi >= PW || yi >= PH) break;
            const i = yi * PW + xi;
            if (G.id[i] !== id0) { met = true; break; }
            const fx = F[i * 2], fy = F[i * 2 + 1];
            let ax = fx * (ca + wob) - fy * sa, ay = fx * sa + fy * (ca + wob);
            const l = hypot(ax, ay) || 1;
            ax /= l; ay /= l;
            if (k === 0) { ax *= sign; ay *= sign; } else if (ax * dx + ay * dy < 0) { ax = -ax; ay = -ay; }
            dx = ax; dy = ay;
            X[c] = x; Y[c] = y; c++;
            x += ax; y += ay;
          }
          return c;
        };
        for (let gy = gap / 2; gy < PH; gy += gap) for (let gx = gap / 2; gx < PW; gx += gap) {
          const x = gx + (r() - 0.5) * gap, y = gy + (r() - 0.5) * gap, xi = x | 0, yi = y | 0;
          if (xi < 0 || yi < 0 || xi >= PW || yi >= PH) continue;
          const i = yi * PW + xi, id0 = G.id[i];
          if (id0 < 0 || G.tone[i] < (q.from ?? 0.05) || need(i) < (q.eps ?? 0.015)) continue;
          // no two strokes are pressed alike, so single lines stand out of the tone
          const wob = (r() - 0.5) * (q.wobble ?? 0.1), L = 0.6 + 0.4 * r(), hand = 1 + (r() - 0.5) * (q.hand ?? 0.7);
          let a = walk(x, y, 1, id0, wob);
          const endA = met;
          a = endA ? a : a * L | 0;
          const ax = X.slice(0, a), ay = Y.slice(0, a);
          let b = walk(x, y, -1, id0, wob);
          const endB = met;
          b = endB ? b : b * L | 0;
          const m = a + b;
          if (m < 4) continue;
          const tap = max(2, m * 0.28);
          for (let k = 0; k < m; k++) {
            const px = k < b ? X[b - 1 - k] : ax[k - b], py = k < b ? Y[b - 1 - k] : ay[k - b];
            const j = (py | 0) * PW + (px | 0), t = pow(clamp(min(endB ? tap : k + 1, endA ? tap : m - k) / tap), 0.7);
            const p = clamp(G.tone[j] * (q.press ?? 1.1) * hand + 0.04) * t * smooth(need(j) / 0.05 + 0.25);
            if (p > 0.01) dab(px, py, rad, p);
          }
          lift(q.lead ?? 0.7);
        }
      });
    }
    // ---------- edges ----------
    // Follows every edge where one surface stands over another, or a sheet folds over itself.
    // weight(i, gap) gives the pressure of a pixel of edge, i its index and gap how far it stands off
    // in logical units.
    function edges(op = {}) {
      const z = G.z, id = G.id, e = new Float32Array(N), gapAt = op.gap ?? 1.4, r = rng(seed * 31 + 5);
      const mark = (a, b) => {
        const ia = id[a], ib = id[b];
        if (ia < 0 && ib < 0) return;
        const d = ia < 0 || ib < 0 ? 1e6 : abs(z[a] - z[b]) / S;
        if (ia === ib && d < gapAt) return;
        const near = ia < 0 ? b : ib < 0 ? a : z[a] > z[b] ? a : b;
        e[near] = max(e[near], min(d, 40) + 0.001);
      };
      for (let y = 0; y + 1 < PH; y++) for (let x = 0; x + 1 < PW; x++) { const i = y * PW + x; mark(i, i + 1); mark(i, i + PW); }
      const seen = new Uint8Array(N), NB = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], chains = [];
      for (let start = 0; start < N; start++) {
        if (!e[start] || seen[start]) continue;
        const out = [];
        for (const sign of [1, -1]) {
          let x = start % PW, y = (start / PW) | 0, dx = 0, dy = 0;
          const run = [];
          for (;;) {
            let best = -1, bs = -1e9;
            for (let n = 0; n < 8; n++) {
              const nx = x + NB[n][0], ny = y + NB[n][1];
              if (nx < 0 || ny < 0 || nx >= PW || ny >= PH) continue;
              const j = ny * PW + nx;
              if (!e[j] || seen[j]) continue;
              const s = dx || dy ? dx * NB[n][0] + dy * NB[n][1] - (n % 2 ? 0.3 : 0) : sign * (n < 4 ? 1 : -1);
              if (s > bs) { bs = s; best = n; }
            }
            if (best < 0) break;
            dx = NB[best][0]; dy = NB[best][1]; x += dx; y += dy;
            seen[y * PW + x] = 1;
            run.push(y * PW + x);
          }
          if (sign === 1) { seen[start] = 1; out.push(...run.reverse(), start); } else out.push(...run);
        }
        if (out.length >= (op.min ?? 8) * S) chains.push(out);
      }
      // with space, the longest lines go first, and a line gives way where it would run within that
      // many units of one already drawn
      const taken = op.space ? new Uint8Array(N) : null, sp = round((op.space || 0) * S);
      if (taken) chains.sort((a, b) => b.length - a.length);
      // each chain is smoothed, cut into runs of a hand's reach, and each run drawn with its own
      // pressure wave
      for (const c of chains) {
        const n = c.length, xs = new Float32Array(n), ys = new Float32Array(n), k = max(2, round(1.8 * S));
        for (let i = 0; i < n; i++) { xs[i] = (c[i] % PW) + 0.5; ys[i] = ((c[i] / PW) | 0) + 0.5; }
        const sm = f => { const t = new Float32Array(n); for (let p = 0; p < 2; p++) { for (let i = 0; i < n; i++) { let a = 0, m = 0; for (let j = max(0, i - k); j <= min(n - 1, i + k); j++) { a += f[j]; m++; } t[i] = a / m; } f.set(t); } };
        sm(xs); sm(ys);
        const free = new Float32Array(n).fill(1);
        if (taken) { for (let i = 0; i < n; i++) free[i] = taken[c[i]] ? 0 : 1; sm(free); }
        const reach = round((op.reach ?? 70) * S);
        for (let a = 0; a < n;) {
          const m = round(reach * (0.6 + 0.8 * r())), b = min(n, a + m), ph = r() * TAU, off = (r() - 0.5) * 0.5 * S, pts = [];
          for (let i = a; i < b; i += 2) {
            const u = (i - a) / max(1, b - a), t = pow(clamp(min(u, 1 - u) * 6), 0.6), wave = 0.82 + 0.18 * sin(u * 7 + ph);
            const q = op.weight(c[i], e[c[i]]) * t * wave * free[i];
            pts.push([(xs[i] + off) / S, (ys[i] + off) / S, q]);
          }
          if (pts.length > 1) line(pts, op.w ?? 1.1, op.lead ?? 0.85, op.colour);
          a = b - round(reach * 0.12) > a ? b - round(reach * 0.12) : b;
        }
        if (taken) for (let i = 0; i < n; i += 2) {
          const cx = xs[i] | 0, cy = ys[i] | 0;
          for (let y = max(0, cy - sp); y <= min(PH - 1, cy + sp); y++) for (let x = max(0, cx - sp); x <= min(PW - 1, cx + sp); x++) taken[y * PW + x] = 1;
        }
      }
    }
    // rubbed with a stump: density drawn toward its own blur, by amount, more where mask(i) says
    function smudge(radius, amount, mask) {
      const f = Float32Array.from(D);
      blur(f, PW, PH, radius * S);
      for (let i = 0; i < N; i++) { const a = amount * (mask ? mask(i) : 1); D[i] += (f[i] - D[i]) * a; }
    }
    // ---------- the sheet ----------
    function press(ctx, op = {}) {
      const img = ctx.createImageData(PW, PH), q = img.data, tilt = op.mottle ?? 0.5;
      const [pr, pg, pb] = PAPER, [lr, lg, lb] = LEAD, layers = [...tints.values()];
      for (let i = 0, p = 0; i < N; i++, p += 4) {
        const m = base[i] * tilt + (tooth[i] - 0.5) * 3, a = clamp(D[i]) * DARK;
        let r = (pr + m) * (1 - a) + lr * a, g = (pg + m) * (1 - a) + lg * a, b = (pb + m - 1) * (1 - a) + lb * a;
        for (const L of layers) {
          const c = clamp(L.d[i]);
          r += (L.rgb[0] - r) * c; g += (L.rgb[1] - g) * c; b += (L.rgb[2] - b) * c;
        }
        q[p] = r; q[p + 1] = g; q[p + 2] = b;
        q[p + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    }
    // the model's value in plain grey, for checking its form before any pencil goes on
    function plate(ctx, field) {
      const img = ctx.createImageData(PW, PH), q = img.data, f = field || G.value;
      for (let i = 0, p = 0; i < N; i++, p += 4) {
        const v = G.id[i] < 0 ? 250 : 255 * clamp(f[i]);
        q[p] = q[p + 1] = q[p + 2] = v; q[p + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    }
    return Object.assign(self, { model, shade, line, ground, settle, hatch, edges, smudge, press, plate });
  }
  return { create, view, surface, rig, rng, clamp, lerp, seg, smooth, cross, norm };
});
