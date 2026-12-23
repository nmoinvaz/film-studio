// Restyle: one scene in many styles, for films that cut a subject through media, like a ukiyo-e print, a risograph,
// stained glass or a VHS tape. The film draws each frame flat, in plain colours, and a style renders it in its
// medium. A style has up to four parts, and a film uses as many as it likes:
//   post      a shader over the flat frame, the medium's surface (ink on washi, tesserae, phosphor, Ben-Day dots)
//   paint     how figures are filled and outlined, for figure modules that hand each part to a paint, as Folk does
//   backdrop  the style's own world, drawn flat under the subject (a great wave, a brick floor, a cave wall)
//   dress     what goes round or over the finished frame (a newspaper's columns, a Mac window, an embroidery hoop)
//
//   const RS = Restyle.create(env);
//   const set = { horizon: 760, sun: [960, 430, 190], title: 'Still water' };
//   RS.frame(g, t, 'ukiyoe', (f, m) => {
//     RS.backdrop('ukiyoe', f, t, set, m);
//     F.draw(f, look, pose, RS.paint('ukiyoe'), { k: 3 });
//     F.draw(m.subject, look, pose, RS.mask, { k: 3 });
//   }, set);
//
// The masks tell the post shader what is what. m.subject is the figure and anything that should stay crisp and
// stand forward, m.heat is what is warm (for thermal), and m.light is what gives light (lamps, the sun, neon). Draw
// them in any colour, since only their alpha counts.
//
// The styles live in js/restyle/ by family and register with Restyle.add. Load this file, then the families a film
// uses. Needs js/gl.js, and renders with js/shoot.js, since pix has no WebGL.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Restyle = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TAU = Math.PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, u) => a + (b - a) * u;
  const hex = c => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const isHex = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
  const css = ([r, g, b], a = 1) => `rgba(${Math.round(clamp(r, 0, 255))},${Math.round(clamp(g, 0, 255))},${Math.round(clamp(b, 0, 255))},${a})`;
  // a colour between two hex colours, as CSS. A colour that isn't hex is kept as it is.
  const mix = (c1, c2, u) => isHex(c1) && isHex(c2) ? css(hex(c1).map((v, i) => v + (hex(c2)[i] - v) * u)) : c1;
  const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  function rng(seed) {
    let s = (seed * 2654435761) >>> 0 || 1;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }

  // ---------- shared GLSL ----------
  // Every post shader starts with Gl.LIB and then this. Positions are in pixels with y down, as on the 2D canvas.
  // k is the frame's height over 1080, so sizes given in pixels at 1080p scale with the frame.
  const LIB = `
uniform sampler2D src, subj, heat, lite;
uniform float seed, k;
uniform vec3 inks[16];
uniform float ninks;
vec2 px() { return vec2(gl_FragCoord.x, res.y - gl_FragCoord.y); }
vec2 uvOf(vec2 p) { return vec2(p.x / res.x, 1. - p.y / res.y); }
// the flat frame's colour, and the subject, heat and light masks, at p
vec3 S(vec2 p) { return texture(src, uvOf(p)).rgb; }
float subject(vec2 p) { return texture(subj, uvOf(p)).a; }
float warm(vec2 p) { return texture(heat, uvOf(p)).a; }
float glowing(vec2 p) { return texture(lite, uvOf(p)).a; }
float luma(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
vec3 saturation(vec3 c, float s) { return mix(vec3(luma(c)), c, s); }
vec2 rot2(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
float h21(vec2 p) { return hash(p + seed * 17.13); }
// how sharply the frame's colour changes at p, as a Sobel over radius r px: 0 flat, 1 a hard edge
float edges(vec2 p, float r) {
  vec3 a = S(p + vec2(-r, -r)), b = S(p + vec2(0., -r)), c = S(p + vec2(r, -r)), d = S(p + vec2(-r, 0.)),
    f = S(p + vec2(r, 0.)), g = S(p + vec2(-r, r)), h = S(p + vec2(0., r)), i = S(p + vec2(r, r));
  vec3 gx = c + 2. * f + i - a - 2. * d - g, gy = g + 2. * h + i - a - 2. * b - c;
  return clamp(sqrt(dot(gx, gx) + dot(gy, gy)) * .5, 0., 1.);
}
// the same for the subject mask, which outlines the figure whatever its colours
float subjectEdge(vec2 p, float r) {
  float a = subject(p + vec2(-r, 0.)), b = subject(p + vec2(r, 0.)), c = subject(p + vec2(0., -r)), d = subject(p + vec2(0., r));
  return clamp(length(vec2(b - a, d - c)), 0., 1.);
}
// the brightness gradient at p over radius r px, pointing toward the light side
vec2 grad(vec2 p, float r) {
  return vec2(luma(S(p + vec2(r, 0.))) - luma(S(p - vec2(r, 0.))), luma(S(p + vec2(0., r))) - luma(S(p - vec2(0., r))));
}
// the frame softened over a disc of radius r px, from 16 taps on a golden spiral
vec3 blur(vec2 p, float r) {
  vec3 c = vec3(0.);
  for (int i = 0; i < 16; i++) { float a = float(i) * 2.39996, q = sqrt((float(i) + .5) / 16.) * r; c += S(p + vec2(cos(a), sin(a)) * q); }
  return c / 16.;
}
float blurSubject(vec2 p, float r) {
  float c = 0.;
  for (int i = 0; i < 16; i++) { float a = float(i) * 2.39996, q = sqrt((float(i) + .5) / 16.) * r; c += subject(p + vec2(cos(a), sin(a)) * q); }
  return c / 16.;
}
// how deep p sits inside its patch of flat colour: 0 at the patch's edge, 1 at r px in or more
float inside(vec2 p, float r) {
  vec3 c = S(p);
  float n = 0.;
  for (int j = 1; j <= 4; j++) for (int i = 0; i < 8; i++) {
    float a = float(i) * .785398 + float(j) * .41, q = r * float(j) / 4.;
    n += step(length(S(p + vec2(cos(a), sin(a)) * q) - c), .1);
  }
  return n / 32.;
}
// a sheet of paper's height at p, about 0..1: s 1 is a fine tooth, larger is coarser
float paper(vec2 p, float s) {
  vec2 q = p / (k * s);
  float fib = noise(vec2(q.x * .08, q.y * .9) + 3.1) * noise(vec2(q.x * .9, q.y * .07) + 7.7);
  return clamp(.55 * fbm(q * .045) + .3 * noise(q * .6) + .35 * fib - .1, 0., 1.);
}
// the centre, in px, of the cell of a screen "cell" px across at angle a that p lies in
vec2 cellCentre(vec2 p, float cell, float a) { return rot2((floor(rot2(p, -a) / cell) + .5) * cell, a); }
// a halftone screen: how much ink covers p for tone v (0 none, 1 solid), dots "cell" px apart at angle a
float halftone(vec2 p, float v, float cell, float a) {
  vec2 f = fract(rot2(p, -a) / cell) - .5;
  float r = sqrt(clamp(v, 0., 1.)) * .74, d = length(f), aa = 1. / cell;
  return 1. - smoothstep(r - aa, r + aa, d);
}
// a line screen: ink in lines "cell" px apart at angle a, thick enough for tone v
float lineScreen(vec2 p, float v, float cell, float a) {
  float f = abs(fract(rot2(p, -a).y / cell) - .5) * 2., aa = 2. / cell;
  return 1. - smoothstep(v - aa, v + aa, f);
}
// cells round jittered points on a grid "cell" px across: xy the nearest point (px), z the distance to it, w the
// distance to the nearest wall between cells (both px)
vec4 cells(vec2 p, float cell, float jit) {
  vec2 q = p / cell, i = floor(q), f = fract(q), best = vec2(0.), bg = vec2(0.);
  float d1 = 1e9;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), o = g + .5 + jit * (vec2(h21(i + g), h21(i + g + 31.7)) - .5);
    float d = dot(o - f, o - f);
    if (d < d1) { d1 = d; best = o; bg = g; }
  }
  float e = 1e9;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 g = bg + vec2(x, y), o = g + .5 + jit * (vec2(h21(i + g), h21(i + g + 31.7)) - .5);
    if (dot(o - best, o - best) > 1e-5) e = min(e, dot(.5 * (best + o) - f, normalize(o - best)));
  }
  return vec4((i + best) * cell, sqrt(d1) * cell, e * cell);
}
// the style's palette entry nearest c, by weighted RGB distance
vec3 nearest(vec3 c) {
  float bd = 1e9; vec3 b = c;
  for (int i = 0; i < 16; i++) {
    if (float(i) >= ninks) break;
    vec3 d = c - inks[i];
    float e = dot(d * d, vec3(.3, .59, .11));
    if (e < bd) { bd = e; b = inks[i]; }
  }
  return b;
}
// a 4x4 ordered dither threshold, 0..1
float bayer(vec2 p) {
  ivec2 q = ivec2(mod(floor(p), 4.));
  const float m[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
  return (m[q.x + q.y * 4] + .5) / 16.;
}
// film grain that changes every frame, -0.5..0.5
float grain(vec2 p) { return hash(floor(p) + fract(t * 7.13) * 91.7) - .5; }
// light falling off toward the corners, by a
float vignette(vec2 p, float a) { vec2 v = p / res - .5; return 1. - a * dot(v, v) * 1.6; }
`;

  // ---------- the styles ----------
  // A style is { name, title, family, defaults, palette, post, uniforms, textures, paint, backdrop, box, under, finish,
  // dress, places }:
  //   defaults  its own options, overridden by the set and then by set[name]
  //   palette   up to sixteen hex colours, for nearest() in the shader
  //   post      the shader body after Gl.LIB and Restyle.LIB, or a list of them run in turn, each reading the last
  //             through the sampler prev
  //   uniforms(o, t, ctx) more uniforms for the shader, with o.own true when the scene drew this style's backdrop
  //   textures(ctx) canvases made once and bound by name
  //   paint     { ink, line (outline px at 1080p), shade (0..1, a crescent of shadow), dark (the shadow's colour),
  //             fill(colour, info) to remap each part's colour, mark (the colour of facial lines), eye(g, pts, pupil,
  //             lid, k) to draw the eyes }
  //   backdrop(f, t, o, ctx, m) draws the style's world flat, and its lights and heat into the masks m when given
  //   box(ctx, o) gives [x, y, w, h] in px where the finished frame goes, under(g, t, o, ctx) draws behind it and
  //   dress(g, t, o, ctx) over it
  //   finish(g, t, o, ctx, light) works on the finished picture, whatever frame is set to, with the light mask's canvas
  //   places(o, ctx) gives where things are in its backdrop, in px, for a film to set its figures there
  const STYLES = {};
  function add(def) {
    if (!def.name) throw new Error('a style needs a name');
    STYLES[def.name] = def;
    return def;
  }
  function get(name) {
    const d = STYLES[name];
    if (!d) throw new Error(`no style ${name}: load its family from js/restyle/ (have ${Object.keys(STYLES).join(', ') || 'none'})`);
    return d;
  }
  const names = family => Object.values(STYLES).filter(d => !family || d.family === family).map(d => d.name);

  // ---------- montage ----------
  // Cut times for a montage that speeds up, from start to end seconds. The first style holds `first` seconds and
  // each after it a little less, by the same factor, down to `last`. snap rounds every cut to a grid, like a beat
  // or an eighth from offset, so the cuts land in time with the music. Returns [{ t, name }], cycling through names.
  function cuts(list, { start = 0, end, first = 1, last = 1 / 30, snap = 0, offset = 0 }) {
    const span = end - start, r = clamp((span - first) / (span - last), 0, 0.999);
    const out = [];
    let t = start, d = first, i = 0;
    while (t < end - 1e-6) {
      let tc = snap ? offset + Math.round((t - offset) / snap) * snap : t;
      if (out.length && tc <= out[out.length - 1].t + 1e-6) tc = out[out.length - 1].t + Math.max(snap, last);
      if (tc >= end - 1e-6) break;
      out.push({ t: tc, name: list[i++ % list.length] });
      t += Math.max(d, last);
      d *= r;
    }
    return out;
  }
  // the style showing at t, from cuts()
  function at(list, t) {
    let lo = 0, hi = list.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].t <= t) lo = m + 1; else hi = m; }
    return list[Math.max(0, lo - 1)];
  }

  // ---------- the renderer ----------
  // o: { width, height } of the finished frame, by default the film's
  function create(env, o = {}) {
    const W = o.width || env.width, H = o.height || env.height, S = H / 1080;
    const layer = () => { const c = env.makeCanvas(W, H); return { c, g: c.getContext('2d') }; };
    // smooth closed or open paths through points, and straight ones
    function path(pts, closed = true) {
      const p = new env.Path2D();
      p.moveTo(...pts[0]);
      for (let i = 1; i < pts.length; i++) p.lineTo(...pts[i]);
      if (closed) p.closePath();
      return p;
    }
    function curve(pts, closed = true) {
      const p = new env.Path2D(), n = pts.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (!closed) {
        p.moveTo(...pts[0]);
        for (let i = 1; i < n - 1; i++) p.quadraticCurveTo(...pts[i], ...mid(pts[i], pts[i + 1]));
        p.lineTo(...pts[n - 1]);
        return p;
      }
      p.moveTo(...mid(pts[n - 1], pts[0]));
      for (let i = 0; i < n; i++) p.quadraticCurveTo(...pts[i], ...mid(pts[i], pts[(i + 1) % n]));
      p.closePath();
      return p;
    }
    const font = (size, family = 'Helvetica', weight = '') => `${weight} ${Math.round(size * S)}px ${family}`.trim();
    // what every style's functions get besides their options
    const ctx = { env, W, H, S, TAU, clamp, lerp, mix, hash, rng, path, curve, font, layer };

    let GL = null, FRAME, SUBJ, HEAT, LITE, PREV;
    const programs = {}, textures = {};
    function init() {
      if (GL) return;
      GL = Gl.create(env, W, H);
      [FRAME, SUBJ, HEAT, LITE, PREV] = [layer(), layer(), layer(), layer(), layer()];
    }
    function program(name) {
      init();
      if (!programs[name]) {
        const d = get(name), src = d.post ? [].concat(d.post) : ['void main() { o = vec4(S(px()), 1.); }'];
        programs[name] = src.map(s => GL.program(Gl.LIB + LIB + 'uniform sampler2D prev;\n' + s));
        if (d.textures) textures[name] = d.textures(ctx);
      }
      return programs[name];
    }
    const opts = (d, set) => ({ ...(d.defaults || {}), ...set, ...(set[d.name] || {}) });

    // the paint for figures in a style, compatible with Folk and the beads paint: part(g, path, colour, info) fills
    // a part, info.kind being skin, cloth, hair, shoe or stone, info.far true for the far limbs and info.k the
    // figure's scale; mark(g, path, width, colour, k) draws a facial line, and eye(g, pts, pupil, lid, k) an eye
    const paints = {};
    function paint(name) {
      if (paints[name]) return paints[name];
      const P = get(name).paint || {}, ink = P.ink || '#151313', line = P.line ?? 2, LIGHT = [0.55, -0.83];
      return (paints[name] = {
        name, ink,
        part(g, p, colour, i = {}) {
          let base = P.fill ? P.fill(colour, i) : colour;
          if (i.far && !P.fill) base = mix(base, P.dark || ink, 0.18);
          if (P.shade) {
            g.fillStyle = mix(base, P.dark || ink, P.shade);
            g.fill(p);
            g.save();
            g.clip(p);
            const d = 3.5 * S / (i.k || 1);
            g.translate(LIGHT[0] * d, LIGHT[1] * d);
            g.fillStyle = base;
            g.fill(p);
            g.restore();
          } else { g.fillStyle = base; g.fill(p); }
          if (line > 0) {
            g.strokeStyle = ink;
            g.lineWidth = line * S / (i.k || 1);
            g.lineJoin = 'round';
            g.stroke(p);
          }
        },
        mark(g, p, w, colour, k = 1) {
          g.strokeStyle = P.mark || ink;
          g.lineWidth = Math.max(w * 1.6, line * S * 0.8 / k);
          g.lineCap = 'round';
          g.stroke(p);
        },
        eye(g, pts, pupil, lid, k = 1) {
          if (P.eye) return P.eye(g, pts, pupil, lid, k);
          g.fillStyle = P.mark || ink;
          g.beginPath();
          if (lid > 0.5) g.ellipse(pupil[0], pupil[1], 2.2, 0.8, 0, 0, TAU);
          else g.arc(pupil[0], pupil[1], 1.5, 0, TAU);
          g.fill();
        },
      });
    }
    // the paint for the masks: every part filled solid
    const mask = { name: 'mask', part(g, p) { g.fill(p); }, mark(g, p, w, c, k = 1) { g.lineWidth = w * 2 / k; g.stroke(p); }, eye() {} };

    // draws the style's own world flat into f, for the subject to be drawn over; pass the masks m too, so its lamps
    // and fires light up and its suns are warm
    let drew = null;
    function backdrop(name, f, t, set = {}, m = null) {
      const d = get(name);
      if (d.backdrop) { d.backdrop(f, t, opts(d, set), ctx, m); drew = name; }
    }
    // where things are in a style's own world, in px, for a film to set its figures there, like the path a figure can
    // walk in the pastoral scene. Each style says what it gives, and a style with none gives nothing.
    function places(name, set = {}) {
      const d = get(name);
      return d.places ? d.places(opts(d, set), ctx) : {};
    }
    // where the finished frame goes, [x, y, w, h] in px: the whole screen when the style is given frame false
    function boxOf(name, set = {}) {
      const d = get(name), o = opts(d, set);
      return d.box && o.frame !== false ? d.box(ctx, o) : [0, 0, W, H];
    }

    // draws one frame in a style: scene(f, m) draws the flat frame into f, and the masks into m.subject, m.heat and
    // m.light; set is the scene's description and options, which every part of the style reads
    function frame(g, t, name, scene, set = {}) {
      const d = get(name), P = program(name), o = opts(d, set);
      for (const L of [FRAME, SUBJ, HEAT, LITE]) { L.g.setTransform(1, 0, 0, 1, 0, 0); L.g.clearRect(0, 0, W, H); }
      drew = null;
      scene(FRAME.g, { subject: SUBJ.g, heat: HEAT.g, light: LITE.g });
      // own tells the style whether the scene stood in its own world, so its post can leave that world as drawn
      o.own = drew === name;
      const u = { t, src: FRAME.c, subj: SUBJ.c, heat: HEAT.c, lite: LITE.c, seed: o.seed ?? 1, k: S, own: o.own ? 1 : 0, ninks: 0, ...(textures[name] || {}) };
      if (d.palette) { u.inks = d.palette.flatMap(c => hex(c).map(v => v / 255)); u.ninks = d.palette.length; }
      Object.assign(u, d.uniforms ? d.uniforms(o, t, ctx) : {});
      let out = null;
      P.forEach((pr, i) => {
        if (i) { PREV.g.clearRect(0, 0, W, H); PREV.g.drawImage(out, 0, 0); }
        out = GL.draw(pr, { ...u, prev: i ? PREV.c : FRAME.c });
      });
      // frame false leaves off what a style puts round and over the picture, and fills the screen with it
      const dressed = o.frame !== false;
      g.save();
      if (dressed && d.under) d.under(g, t, o, ctx);
      const [bx, by, bw, bh] = boxOf(name, set);
      g.drawImage(out, 0, 0, W, H, bx, by, bw, bh);
      if (d.finish) d.finish(g, t, o, ctx, LITE.c);
      if (dressed && d.dress) d.dress(g, t, o, ctx);
      g.restore();
    }

    return { W, H, S, ctx, frame, backdrop, paint, mask, box: boxOf, places, program, get, names };
  }

  return { create, add, get, names, cuts, at, LIB, STYLES, hex, mix, css, rng, hash };
});
