// Beads: a medium for films strung in seed beads, like Maasai beadwork. Draw each frame flat in bead colours (the
// palette, the beaded fills edges and rows, and the figure paint below), and frame() strings it as beads. Each bead
// takes the colour of the frame under its centre, snapped to the palette. Beads run in rows, or in collar rings
// round up to four circles (zones), like the rings of a beaded collar round a sun or a portal. They are glass,
// strung by hand, lit by a scene light. Figures drawn on the relief mask stand up off the panel and cast feathered
// shadows. A sheen can sweep across on the beat, and the camera can push right into the beads (zoom).
//
//   const BD = Beads.create(env, { width: 1920, height: 1080, bead: 6, detail: 1 });
//   BD.frame(g, t, (f, mask) => { drawScene(f); drawFigure(f, BD.paint); drawFigure(mask, BD.maskPaint); },
//     { zones: [[sunX, sunY, 440]], luxe: 1, relief: 1, plight: [sunX, sunY, 300, 0.7], pcol: [1, 0.75, 0.4], amb: 0.78, vig: 0.45 });
//
// Needs js/gl.js, and renders with js/shoot.js, since pix has no WebGL. Push in by setting zoom and zc, never by
// scaling the strung frame up, which smears the beads. Draw labels and text that must stay sharp after frame().
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Beads = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TAU = Math.PI * 2;
  const hex = c => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const glsl3 = c => { const [r, g, b] = hex(c); return `vec3(${(r / 255).toFixed(3)}, ${(g / 255).toFixed(3)}, ${(b / 255).toFixed(3)})`; };
  const LIGHT = [0.55, -0.83];

  // ---------- the palette ----------
  // the bead colours; every pixel of a strung frame is one of these
  const C = {
    red: '#c1272d', orange: '#ef7d1a', yellow: '#f7c928', green: '#1c8c4e', dgreen: '#0f5b3a', blue: '#1d4fa0', lblue: '#4fb3e6',
    white: '#f3efe6', black: '#151313', brown: '#6b3a22', dbrown: '#3a1f14', tan: '#b8773f', pink: '#e86a92', purple: '#5b2a86', navy: '#16255c',
    cocoa: '#8a4f2c', sand: '#d9a877', gold: '#c9a227', silver: '#b9bcc4', grey: '#6d6f78',
  };
  const LIST = Object.values(C);
  // the nearest bead colour to a hex colour, by weighted RGB distance
  function nearest(c) {
    const a = hex(c);
    let best = LIST[0], bd = 1e9;
    for (const b of LIST) { const q = hex(b), d = 0.3 * (a[0] - q[0]) ** 2 + 0.59 * (a[1] - q[1]) ** 2 + 0.11 * (a[2] - q[2]) ** 2; if (d < bd) { bd = d; best = b; } }
    return best;
  }
  // each bead colour's shade, for the shadowed side of a form
  const DARK = { [C.brown]: C.dbrown, [C.white]: C.tan, [C.blue]: C.navy, [C.red]: C.dbrown, [C.green]: C.dgreen, [C.orange]: C.red,
    [C.yellow]: C.orange, [C.lblue]: C.blue, [C.purple]: C.navy, [C.tan]: C.cocoa, [C.pink]: C.red, [C.cocoa]: C.brown,
    [C.sand]: C.tan, [C.gold]: C.tan, [C.silver]: C.grey, [C.grey]: C.black, [C.black]: C.black, [C.navy]: C.black, [C.dgreen]: C.black,
    [C.dbrown]: C.black };
  // skin is strung in one of four browns, shaded with the next darker
  const SKIN = [C.sand, C.tan, C.cocoa, C.brown], SKIN_DARK = { [C.sand]: C.tan, [C.tan]: C.cocoa, [C.cocoa]: C.brown, [C.brown]: C.dbrown };
  function nearestSkin(c) {
    const a = hex(c);
    let best = SKIN[0], bd = 1e9;
    for (const b of SKIN) { const q = hex(b), d = (a[0] - q[0]) ** 2 + (a[1] - q[1]) ** 2 + (a[2] - q[2]) ** 2; if (d < bd) { bd = d; best = b; } }
    return best;
  }
  const B = Object.fromEntries(Object.entries(C).map(([k, v]) => [k, glsl3(v)]));
  // GLSL for shaders drawing in bead colours: the palette as constants, and two orders of colours for rings of
  // beads, beadRing (white through yellow, orange, red, pink and purple to blue and navy, like a sunset) and collar
  // (red, white, blue, orange, green, yellow and light blue, like a Maasai collar)
  const GLSL = `
const vec3 WHITE = ${B.white}, YELLOW = ${B.yellow}, ORANGE = ${B.orange}, RED = ${B.red}, PINK = ${B.pink}, PURPLE = ${B.purple}, NAVY = ${B.navy},
  BLUE = ${B.blue}, LBLUE = ${B.lblue}, GREEN = ${B.green}, BLACK = ${B.black};
vec3 beadRing(float i) {
  int k = int(mod(i, 8.));
  return k == 0 ? WHITE : k == 1 ? YELLOW : k == 2 ? ORANGE : k == 3 ? RED : k == 4 ? PINK : k == 5 ? PURPLE : k == 6 ? BLUE : NAVY;
}
vec3 collar(float i) {
  int k = int(mod(i, 7.));
  return k == 0 ? RED : k == 1 ? WHITE : k == 2 ? BLUE : k == 3 ? ORANGE : k == 4 ? GREEN : k == 5 ? YELLOW : LBLUE;
}`;

  // ---------- helpers ----------
  // a part filled dark, then a copy shifted toward the light filled in the base colour, clipped to the part
  function crescent(g, path, base, dark, d) {
    g.fillStyle = dark;
    g.fill(path);
    g.save();
    g.clip(path);
    g.translate(LIGHT[0] * d, LIGHT[1] * d);
    g.fillStyle = base;
    g.fill(path);
    g.restore();
  }
  function bbox(pts) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return [x0, y0, x1, y1];
  }
  function eyeShape(env, pts) {
    const p = new env.Path2D();
    p.moveTo(...pts[0]); p.quadraticCurveTo(...pts[1], ...pts[2]); p.quadraticCurveTo(...pts[3], ...pts[0]); p.closePath();
    return p;
  }

  // ---------- the strung frame ----------
  // The post shader: a frame (src) strung as beads. It reads the uniforms of uniforms() below, and the res, t and
  // o of Gl.LIB, which it must follow.
  const POST = `
uniform sampler2D src, mask;
uniform float bead, fine;
// luxe 0 plain beads, 1 glass: strung by hand, glowing cores, crisp highlights, metal beads, thread, glow
// relief 0..1: beads where the mask is drawn stand up off the panel and cast a shadow
// sweep 0..1: a band of sheen crossing the frame, at sweepPos along the diagonal; lightAng: where the light is
uniform float luxe, relief, sweep, sweepPos, lightAng, glow;
// a light in the scene (the sun, a fire, a spotlight, a portal): x, y, its height over the panel, and strength
uniform vec4 plight;
uniform vec3 pcol;
// amb: how much of the ordinary light is left (1 all of it); vig: how much the corners darken
uniform float amb, vig;
// a push into the beadwork: zoom times bigger about the point zc
uniform float zoom;
uniform vec2 zc;
// up to four collars: beads strung in rings round (x, y) out to radius z, above the line y = w
uniform vec4 zones[4];
uniform vec3 bpal[${LIST.length}];
const vec3 GOLDB = ${B.gold}, SILVERB = ${B.silver};
vec3 nearest(vec3 c) {
  float bd = 1e9; vec3 b = c;
  for (int i = 0; i < ${LIST.length}; i++) { vec3 d = c - bpal[i]; float e = dot(d * d, vec3(.3, .59, .11)); if (e < bd) { bd = e; b = bpal[i]; } }
  return b;
}
vec2 uvOf(vec2 p) { return vec2(p.x / res.x, 1. - p.y / res.y); }
vec3 samp(vec2 p) { return texture(src, uvOf(p)).rgb; }
float raised(vec2 p) { return relief > 0. ? step(.5, texture(mask, uvOf(p)).a) : 0.; }
void main() {
  vec2 fc0 = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y), fc = zc + (fc0 - zc) / zoom;
  float D = bead, h = bead * .86;
  vec2 cen, l, tx = vec2(1., 0.), ty = vec2(0., 1.);
  vec4 Z = vec4(0.);
  for (int i = 0; i < 4; i++) if (zones[i].z > 0. && length(fc - zones[i].xy) < zones[i].z && fc.y < zones[i].w) { Z = zones[i]; break; }
  vec2 d = fc - Z.xy;
  float r = length(d);
  if (Z.z > 0.) {
    // strung in rings round the zone's centre, like a collar
    float k = floor(r / h), rk = (k + .5) * h;
    float N = max(6., floor(TAU * rk / D));
    float th = atan(d.y, d.x);
    if (th < 0.) th += TAU;
    float m = floor(th / TAU * N), tm = (m + .5) / N * TAU;
    ty = vec2(cos(tm), sin(tm)); tx = vec2(-sin(tm), cos(tm));
    cen = Z.xy + rk * ty;
    l = vec2((th - tm) * rk / (TAU * rk / N * .5), (r - rk) / (h * .5));
    if (k < 1.) { cen = Z.xy; l = d / (h * .5); tx = vec2(1., 0.); ty = vec2(0., 1.); }
  } else {
    float j = floor(fc.y / h), off = mod(j, 2.) * .5 * D, i = floor((fc.x + off) / D);
    cen = vec2((i + .5) * D - off, (j + .5) * h);
    l = vec2((fc.x - cen.x) / (D * .5), (fc.y - cen.y) / (h * .5));
  }
  vec3 col = nearest(samp(cen));
  float up = raised(cen);
  // strung by hand: each bead a little off its place and a little bigger or smaller, and raised beads a touch bigger
  float r1 = hash(cen * .173), r2 = hash(cen * .311 + 7.), r3 = hash(cen * .519 + 3.);
  vec2 lq = (l - luxe * .14 * (vec2(r1, r2) - .5)) / (1. + luxe * .1 * (r3 - .5) + .06 * up * relief);
  float e = pow(abs(lq.x), 2.4) + pow(abs(lq.y), 2.2);
  // a crisp edge however big the beads are on screen
  float aw = clamp(fwidth(e) * 1.2, .015, .1);
  float inside = 1. - smoothstep(.84 - aw, .84 + aw, e);
  vec3 n = normalize(vec3(lq.x * .9, lq.y, 1.2 * sqrt(max(0., 1. - min(e, 1.)))));
  vec3 ns = normalize(vec3(tx * n.x + ty * n.y, n.z));
  // the light drifts slowly round the upper left, so the highlights move across the beads
  float la = mix(-2.2, lightAng, luxe);
  vec3 L = normalize(vec3(cos(la) * .72, sin(la) * .72, .7));
  float metal = luxe * (step(distance(col, GOLDB), .02) + step(distance(col, SILVERB), .02));
  // dye lots vary a little from bead to bead
  vec3 base = lin(col) * (1. + (fine * .12 + luxe * .06) * (hash(cen * .37) - .5));
  float dif = .5 + .55 * max(0., dot(ns, L));
  // glass carries light through to a glowing core on the side away from the light
  vec2 cq = lq + L.xy * .45;
  float core = luxe * (1. - metal) * exp(-dot(cq, cq) * 2.6);
  // a crisp highlight, a soft sheen, and light caught round the rim
  float rs = max(0., dot(reflect(-L, ns), vec3(0., 0., 1.)));
  float spec = mix(pow(rs, 16.) * .5, pow(rs, 70.) * 1.1 + pow(rs, 6.) * .12, luxe);
  float rim = luxe * pow(1. - ns.z, 3.) * .3 * max(0., dot(normalize(ns.xy + 1e-4), -L.xy));
  // the sheen band crossing the frame
  float along = dot(fc / res.y, normalize(vec2(1., .55)));
  float band = sweep * exp(-pow((along - sweepPos) * 5., 2.));
  spec *= 1. + 2.2 * band;
  vec3 bc = base * (dif + .5 * core) * (1. + .25 * band) + mix(vec3(spec), base * spec * 2.2 + spec * .15, metal) + base * rim;
  bc *= 1. + .12 * up * relief;
  bc *= amb;
  if (plight.w > 0.) {
    // light from the scene's light falls off with distance, warms the beads near it and puts a glint on each
    vec3 toL = vec3(plight.xy - cen, plight.z);
    vec3 Lp = normalize(toL);
    float fall = plight.w / (1. + dot(toL.xy, toL.xy) / (plight.z * plight.z * 3.));
    float dp = max(0., dot(ns, Lp));
    float sp = pow(max(0., dot(reflect(-Lp, ns), vec3(0., 0., 1.))), 36.);
    bc += (base * dp * 1.1 + sp * (.8 + .8 * metal)) * pcol * fall;
  }
  // the backing between beads: dark hide, the thread running along each row, and shadow round each bead
  float thread = luxe * smoothstep(.16, .02, abs(dot(fc - cen, ty)) / (h * .5)) * (1. - inside);
  vec3 gap = mix(vec3(.02, .012, .01), vec3(.05, .035, .025), luxe);
  gap = mix(gap, vec3(.32, .26, .18) * .6, thread);
  gap *= 1. - luxe * .6 * smoothstep(1.4, .9, e);
  vec3 outc = mix(gap, srgb(bc), inside);
  // the shadow cast onto the panel by raised beads, falling away from the light
  if (relief > 0.) {
    // a point is in shadow when something raised lies between it and the light
    // feathered: the occluder is looked for over a spread of points, so the shadow's edge fades softly
    vec2 sd = L.xy / length(L.xy), sp = vec2(-sd.y, sd.x);
    float sh = 0.;
    for (int k = 0; k < 16; k++) {
      float a = float(k) * 2.39996, rr = sqrt((float(k) + .5) / 16.);
      vec2 o = sd * D * (1.4 + 1.1 * rr * cos(a)) + sp * D * 1.3 * rr * sin(a);
      sh += raised(fc + o);
    }
    sh = smoothstep(0., 1., sh / 16.) * (1. - raised(fc));
    outc *= 1. - relief * .55 * sh;
  }
  // glow round the brightest beads (the sun, portals, fire, lit windows)
  if (luxe > 0.) {
    vec3 gl = vec3(0.);
    for (int k = 0; k < 12; k++) {
      float a = float(k) * 2.39996, rr = (8. + 4. * float(k)) * res.y / 1080.;
      vec3 c = samp(fc + vec2(cos(a), sin(a)) * rr);
      gl += c * smoothstep(.86, .97, min(c.r, min(c.g, c.b)));
    }
    outc += luxe * .05 * gl * glow;
  }
  vec2 v = fc0 / res - .5;
  outc *= 1. - vig * dot(v, v) * 1.6;
  o = vec4(outc, 1.);
}`;

  // o: { width, height (the canvas), bead (a bead's width in px at 1920 wide), detail (0 flat shapes, 1 edged and
  //      patterned like real beadwork), patterns (bd => ({ role: (g, path, pts) => ... }), how set pieces of each role
  //      are filled, given this object) }
  function create(env, o = {}) {
    const W = o.width || 1920, H = o.height || Math.round(W * 9 / 16), D = (o.bead || 9) * W / 1920, RH = D * 0.86, detail = o.detail ?? 0;
    // rows of beads along each shape's edge, outermost first, as beadworkers outline every shape
    function edges(g, path, cols) {
      g.save();
      g.clip(path);
      g.lineJoin = 'round';
      for (let i = cols.length - 1; i >= 0; i--) { g.strokeStyle = cols[i]; g.lineWidth = 2 * (i + 1) * D * 1.02; g.stroke(path); }
      g.restore();
    }
    // a fill pattern laid on the bead grid: every `every` rows, one row in colour c, beads `on` of each `of`
    function rows(g, path, pts, c, every, on = 1, of = 1, shift = 0) {
      const [x0, y0, x1, y1] = bbox(pts);
      g.save();
      g.clip(path);
      g.fillStyle = c;
      for (let j = Math.floor(y0 / RH); j * RH < y1; j++) {
        if (((j + shift) % every + every) % every) continue;
        const off = (((j % 2) + 2) % 2) * 0.5 * D;
        if (of === 1) { g.fillRect(x0 - D, j * RH, x1 - x0 + 2 * D, RH); continue; }
        for (let i = Math.floor(x0 / D) - 1; i * D < x1 + D; i++) if (((i + Math.floor(j / every)) % of + of) % of < on) g.fillRect(i * D - off, j * RH, D, RH);
      }
      g.restore();
    }
    const bd = { bead: D, fine: detail, C, edges, rows };
    const PATTERN = o.patterns ? o.patterns(bd) : {};

    // The figure paint, for a figure module that hands each part to a paint: part(g, path, colour, info) fills a
    // part, info.kind being skin, cloth, hair, shoe or stone, info.far true for the limbs on the far side, info.k
    // the figure's scale, and info.role naming a set piece (filled flat, in its pattern) rather than a figure part;
    // mark(g, path, width, colour, k, { stone }) draws a facial line, and eye(g, pts, pupil, lid, k) an eye.
    const paint = {
      name: 'beads', ink: C.black,
      part(g, path, colour, i) {
        // skin is strung in browns, stone is white marble shaded silver, and everything else in the nearest bead
        const base = i.kind === 'stone' ? C.white : i.kind === 'skin' ? nearestSkin(colour) : nearest(colour);
        const dark = i.kind === 'stone' ? C.silver : i.kind === 'skin' ? SKIN_DARK[base] : DARK[base] || C.black;
        // set pieces are flat, like a beaded panel; figures get a crescent of shadow and a bead-wide outline
        if (i.role) {
          g.fillStyle = base; g.fill(path);
          if (detail && PATTERN[i.role]) PATTERN[i.role](g, path, i.pts);
        } else crescent(g, path, i.far ? dark : base, i.far ? C.black : dark, (detail ? 2.2 : 4) * D / 9 / Math.sqrt(i.k));
        if (!i.role || (!detail && i.role === 'trunk')) {
          g.strokeStyle = C.black;
          g.lineWidth = D / i.k;
          g.lineJoin = 'round';
          g.stroke(path);
        }
      },
      mark(g, path, w, colour, k, m = {}) {
        g.strokeStyle = m.stone ? C.grey : C.black;
        g.lineWidth = Math.max(w * 2.2 / k, D * 0.95 / k);
        g.lineCap = 'round';
        g.stroke(path);
      },
      eye(g, pts, pupil, lid, k) {
        if (detail) {
          const p = eyeShape(env, pts);
          g.fillStyle = C.white; g.fill(p);
          g.save(); g.clip(p);
          g.fillStyle = C.black; g.beginPath(); g.arc(pupil[0], pupil[1], 1.7, 0, TAU); g.fill();
          if (lid > 0) { g.fillStyle = C.brown; g.fillRect(pts[0][0] - 3, pts[1][1] - 4, 12, 4 + lid * 4.6); }
          g.restore();
          g.strokeStyle = C.black; g.lineWidth = D * 0.9 / k; g.stroke(p);
          return;
        }
        g.fillStyle = C.white;
        g.beginPath(); g.ellipse(pupil[0] - 1, pupil[1], 3, 2.2, 0, 0, TAU); g.fill();
        g.fillStyle = C.black;
        g.beginPath(); g.ellipse(pupil[0] + 0.3, pupil[1], lid > 0.5 ? 3 : 1.6, lid > 0.5 ? 0.9 : 1.6, 0, 0, TAU); g.fill();
      },
    };
    // the paint for the relief mask: every part filled solid, so the figure's whole shape stands up off the panel
    const maskPaint = { name: 'mask', part(g, path) { g.fill(path); }, mark(g, path, w, c, k) { g.lineWidth = w * 2 / k; g.stroke(path); }, eye() {} };

    // the post shader's uniforms. f: { zones (up to four [x, y, radius, clip below y]; or ringc, ringr and horizon
    //   for one), luxe (0 plain beads, 1 glass), relief (0..1), mask (the relief mask's canvas), sweep and sweepPos
    //   (a band of sheen at sweepPos along the diagonal), lightAng (the light's angle, upper left by default), glow,
    //   plight ([x, y, height, strength] of a light in the scene) and pcol (its colour), amb (how much ordinary
    //   light remains), vig (how much the corners darken), zoom and zc (a push into the beads about a point) }
    function uniforms(f) {
      const zs = (f.zones || (f.ringc ? [[...f.ringc, f.ringr ?? 440 * W / 1920, f.horizon ?? 1e5]] : [])).filter(Boolean);
      const zones = new Float32Array(16);
      zs.slice(0, 4).forEach((z, i) => zones.set([z[0], z[1], z[2], z[3] ?? 1e5], i * 4));
      return { bead: D, fine: detail, zones, bpal: LIST.flatMap(c => hex(c).map(v => v / 255)), luxe: f.luxe ?? 0, relief: f.relief ?? 0, sweep: f.sweep ?? 0,
        sweepPos: f.sweepPos ?? -9, lightAng: f.lightAng ?? -2.2, glow: f.glow ?? 0, mask: f.mask,
        plight: f.plight || [0, 0, 1, 0], pcol: f.pcol || [1, 1, 1], amb: f.amb ?? 1, vig: f.vig ?? 0, zoom: f.zoom ?? 1, zc: f.zc || [0, 0] };
    }

    // draws one strung frame: scene(f, mask) draws the flat frame into f, and anything that should stand up off the
    // panel into mask (with maskPaint); f is the uniforms() options, less the mask
    let GL = null, P = null, FRAME = null, MASK = null;
    function frame(g, t, scene, f = {}) {
      if (!GL) {
        GL = Gl.create(env, W, H);
        P = GL.program(Gl.LIB + POST);
        const layer = () => { const c = env.makeCanvas(W, H); return { c, g: c.getContext('2d') }; };
        FRAME = layer(); MASK = layer();
      }
      for (const L of [FRAME, MASK]) { L.g.setTransform(1, 0, 0, 1, 0, 0); L.g.clearRect(0, 0, W, H); }
      scene(FRAME.g, MASK.g);
      g.drawImage(GL.draw(P, { t, src: FRAME.c, ...uniforms({ ...f, mask: MASK.c }) }), 0, 0);
    }

    return { ...bd, nearest, paint, maskPaint, post: POST, uniforms, frame };
  }
  return { create, C, LIST, DARK, SKIN, nearest, nearestSkin, hex, GLSL };
});
