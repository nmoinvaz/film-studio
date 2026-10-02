// Restyle modern: styles from the movements of modern art, from Fauvism to Minimalism.
//   fauvism        pure, arbitrary colour in broad unblended dabs on bare canvas, pink skies and blue trunks
//   expressionism  German Expressionism, a tilted and jagged world in acid colour with harsh black contours
//   cubism         the scene broken into faceted planes seen from several sides at once, in ochres and greys
//   futurism       interpenetrating prismatic planes, the subject echoed along its line of motion, lines of force
//   klimt          a gilded sky, a mosaic of flowers, and robes of black, white and gold rectangles and ringed circles
//   surrealism     a dream plain to a low horizon, an arcade and a floating rock, everything casting long shadows
//   abex           a poured painting, skeins, splatters and runs of black, white, aluminium and the scene's colours
//   colorfield     the scene reduced to great soft-edged stacked fields of saturated colour on a darker ground
//   minimal        pale washes on gesso under a graphite grid ruled by hand
//   precisionism   crisp flat planes and hard-edged beams of light, in a world of silos, stacks and sheds
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('../restyle.js'));
  else factory(root.Restyle);
})(typeof self !== 'undefined' ? self : this, function (Restyle) {
  'use strict';
  const v3 = c => { const [r, g, b] = Restyle.hex(c); return `vec3(${(r / 255).toFixed(3)}, ${(g / 255).toFixed(3)}, ${(b / 255).toFixed(3)})`; };

  // ---------- shared GLSL ----------
  // hue, saturation and value, and a primed canvas's weave
  const COMMON = `
vec3 rgb2hsv(vec3 c) {
  vec4 K = vec4(0., -1. / 3., 2. / 3., -1.);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  return vec3(abs(q.z + (q.w - q.y) / (6. * d + 1e-10)), d / (q.x + 1e-10), q.x);
}
vec3 hsv2rgb(vec3 c) { vec3 p = abs(fract(c.xxx + vec3(1., 2. / 3., 1. / 3.)) * 6. - 3.); return c.z * mix(vec3(1.), clamp(p - 1., 0., 1.), c.y); }
float weave(vec2 p) {
  vec2 q = p / (2.6 * k);
  float a = sin(q.x * 3.1416) * .5 + .5, b = sin(q.y * 3.1416) * .5 + .5;
  return mix(a, b, step(.5, fract((floor(q.x) + floor(q.y)) * .5))) * .6 + .4 * noise(p * .3 / k);
}
uniform float hor, flr;
uniform vec2 focus;
`;
  // A layer of brush dabs. For p it finds the topmost of the strokes laid on a jittered grid `cell` px across that
  // covers it, each len by wid cells and turned to the angle a that the GLSL in angle sets from its centre c. It
  // returns the dab's centre, how far into it p lies (0 its middle, 1 its edge, above 1 uncovered) and its hash.
  const dabs = (fn, angle) => `
vec4 ${fn}(vec2 p, float cell, float len, float wid) {
  vec2 i = floor(p / cell);
  float best = -1.;
  vec4 r = vec4(p, 9., 0.);
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 g = i + vec2(x, y);
    float h = h21(g), top = h21(g + 9.9);
    vec2 c = (g + .5 + .9 * (vec2(h, h21(g + 2.7)) - .5)) * cell;
    // a dab whose reach can't touch p, or that lies under the best so far, is skipped before its angle is found
    if (top < best || length(p - c) > len * 1.35 * cell) continue;
    float a = 0.;
    ${angle}
    vec2 d = rot2(p - c, -a) / cell;
    float l = len * (.75 + .5 * h21(g + 3.1)), w = wid * (.75 + .5 * h21(g + 5.7));
    // a stroke with a squarish end and a bristled edge
    float e = pow(abs(d.x) / l, 3.) + pow(abs(d.y) / w, 2.);
    e += .35 * (noise(vec2(d.x * 2.5, d.y * 14.) + h * 50.) - .5);
    if (e < 1.) { best = top; r = vec4(c, e, h); }
  }
  return r;
}`;
  const sceneUniforms = (o, ctx) => ({
    hor: o.horizon ?? ctx.H * 0.67, flr: o.floor ?? ctx.H * 0.84, focus: o.focus || [ctx.W / 2, ctx.H / 2],
  });

  // ---------- fauvism ----------
  // Every colour is swapped for a pure one by its hue and value, two choices each, picked dab by dab with a bias
  // that drifts across the canvas, so one hill is half orange and half rose. Shapes get a loose ultramarine
  // contour, the figure keeps its drawing, and the ground between dabs is bare primed canvas.
  const FAUVE = { yellow: '#f6c93b', orange: '#f08a24', vermilion: '#e0402a', rose: '#ef80a8', magenta: '#c23b8a', violet: '#6b4bb3',
    ultra: '#2b3ca6', cobalt: '#3f8fd8', emerald: '#1f9d6a', viridian: '#2b6e5c', lime: '#a9cf3c', cream: '#f0e5cc' };
  const F = Object.fromEntries(Object.entries(FAUVE).map(([k, c]) => [k, v3(c)]));
  const FAUVISM_POST = COMMON + dabs('dab', 'vec2 gs = grad(c, 6. * k); a = length(gs) > .03 ? atan(gs.y, gs.x) + 1.5708 : (noise(c * .004 / k) - .5) * 2.6;') + `
vec3 fauve(vec3 c, float n, float lit) {
  vec3 q = rgb2hsv(c);
  float h = q.x, s = q.y, v = q.z;
  if (lit > .5) return v > .85 ? mix(${F.yellow}, ${F.orange}, n * .5) : mix(${F.orange}, ${F.vermilion}, n);
  if (s < .16) return v > .72 ? mix(${F.yellow}, ${F.cream}, n) : v > .35 ? mix(${F.lime}, ${F.rose}, n) : mix(${F.ultra}, ${F.violet}, n);
  // browns and dark reds, like tree trunks and doors, go cobalt and ultramarine
  if ((h < .045 || h > .93 || h < .12) && v < .5) return mix(${F.cobalt}, ${F.ultra}, n);
  if (h < .045 || h > .93) return mix(${F.vermilion}, ${F.magenta}, n);
  if (h < .16) return v > .6 ? mix(${F.lime}, ${F.emerald}, n) : mix(${F.vermilion}, ${F.orange}, n);
  if (h < .47) return v > .5 ? mix(${F.orange}, ${F.rose}, n) : v > .38 ? mix(${F.vermilion}, ${F.orange}, n) : mix(${F.violet}, ${F.emerald}, n);
  // light skies go rose with patches of cerulean, and distant blue hills violet
  if (h < .75) return v > .72 ? mix(${F.rose}, ${F.cobalt}, n * .7) : v > .5 ? mix(${F.violet}, ${F.magenta}, n) : mix(${F.ultra}, ${F.violet}, n);
  return mix(${F.magenta}, ${F.rose}, n);
}
void main() {
  vec2 p = px();
  vec3 canvas = ${F.cream} * (.92 + .08 * weave(p));
  float sub = subject(p);
  vec3 col;
  if (sub > .5) {
    // the figure keeps its paint, pushed purer, with a little dragged texture
    vec3 q = rgb2hsv(S(p));
    col = hsv2rgb(vec3(q.x, min(1., q.y * 1.25), min(1., q.z * 1.08)));
    col *= .92 + .08 * noise(vec2(p.x * .02, p.y * .4) / k);
  } else {
    col = canvas;
    // two layers of dabs, the second filling between the first
    for (int L = 0; L < 2; L++) {
      vec4 d = dab(p + float(L) * vec2(13.7, 29.1) * k, 24. * k, .95, .42);
      if (d.z > 1.) continue;
      vec2 cen = d.xy - float(L) * vec2(13.7, 29.1) * k;
      vec3 c = S(cen);
      // the choice drifts in broad patches, with a few dabs of the other colour at their borders
      float bias = noise(cen * .0022 / k + seed * 3.1), n = step(.5, bias + (d.w - .5) * .4);
      vec3 dc = fauve(c, n, glowing(cen));
      dc *= .93 + .1 * noise(vec2(rot2(p - cen, .4).x * .5, 0.) / k + d.w * 9.);
      // a dab is laid thin at its edge, where the canvas shows through
      col = mix(col, dc, 1. - smoothstep(.6, 1., d.z) * .6);
    }
    // a loose ultramarine contour round each shape, broken where the brush lifted
    float e = smoothstep(.2, .45, edges(p + 3. * k * (vec2(noise(p * .01 / k), noise(p * .01 / k + 5.)) - .5), 2.5 * k));
    col = mix(col, ${F.ultra}, e * .85 * step(.3, noise(p * .03 / k + 1.)));
  }
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'fauvism', title: 'Fauvism', family: 'modern',
    post: FAUVISM_POST,
    uniforms: sceneUniforms,
    // skin turns orange-pink with green shadows, under a loose ultramarine contour
    paint: { ink: FAUVE.ultra, line: 3.5, shade: 1, dark: FAUVE.emerald,
      fill: (c, i) => i.kind === 'skin' ? (i.far ? '#e2885c' : '#f2a477') : c },
  });

  // ---------- expressionism ----------
  // The world is sheared and folded along jagged lines before it is sampled, so verticals lean and the horizon
  // tilts. Colour is pushed to acid hues and snapped to a woodcut-bright palette, every edge gets a thick black
  // contour, and the darks are slashed with diagonal hatching.
  const ACID = ['#e8e23a', '#f39a1e', '#e8432b', '#d8317a', '#7a3fa0', '#2a3f9c', '#1f8a8a', '#7fcf3a', '#2b5a2a', '#f4e9c8', '#f2a9b8', '#171310'];
  const EXPRESSIONISM_POST = COMMON + `
// the world leans and folds along a few straight creases
vec2 warp(vec2 p) {
  vec2 q = p / res.y;
  vec2 d = vec2((q.y - .55) * .16, (q.x - .5) * -.09) * res.y;
  // triangle waves give folds with straight sides
  float tri = abs(fract(q.x * 1.7 + q.y * .9 + .2) - .5) * 2., tri2 = abs(fract(q.y * 2.3 - q.x * 1.3) - .5) * 2.;
  d += vec2(tri - .5, tri2 - .5) * vec2(.05, .035) * res.y;
  // figures and trees are drawn long, stretched up from the ground
  d.y += (q.y - flr / res.y) * .12 * res.y;
  return p + d;
}
// short slashes of a loaded brush at angle a, in rows gap px apart, each stroke up to len px long and wid px wide,
// laid where a hash falls under density
float slashes(vec2 p, float a, float len, float gap, float density, float wid) {
  vec2 q = rot2(p, -a);
  float row = floor(q.y / gap);
  vec2 r = vec2(q.x + h21(vec2(row, 3.)) * len, q.y);
  float cx = floor(r.x / len), h = h21(vec2(cx, row));
  if (h > density) return 0.;
  float u = fract(r.x / len), l0 = .04 + .2 * h21(vec2(cx, row + 9.)), l1 = .72 + .25 * h;
  float along = smoothstep(l0, l0 + .04, u) * smoothstep(l1, l1 - .08, u);
  // the stroke runs out a little toward its tail, wavers across the row and has a dry, ragged edge
  float y = abs(fract(r.y / gap) - .5 - (h - .5) * .4) * gap;
  float w = wid * (1. - .3 * smoothstep(l0, l1, u)) * (.8 + .4 * noise(vec2(r.x * .08 / k, row)));
  return along * smoothstep(w + k, w - k, y);
}
vec3 acid(vec3 c, float n, float lit) {
  vec3 q = rgb2hsv(c);
  float h = q.x, s = q.y, v = q.z;
  if (lit > .5) return ${v3('#e8432b')};
  if (s < .15) return v > .7 ? mix(${v3('#f2a9b8')}, ${v3('#e9e23a')}, n) : v > .3 ? ${v3('#1f8a8a')} : ${v3('#171310')};
  if (h < .05 || h > .92) return v < .5 ? ${v3('#2a3f9c')} : ${v3('#e8432b')};
  if (h < .16) return v > .6 ? mix(${v3('#f39a1e')}, ${v3('#d8317a')}, n) : ${v3('#7fcf3a')};
  if (h < .47) return v > .5 ? mix(${v3('#d8317a')}, ${v3('#1f8a8a')}, n) : ${v3('#2b5a2a')};
  if (h < .75) return v > .7 ? mix(${v3('#7fcf3a')}, ${v3('#e9e23a')}, smoothstep(.25, .75, px().y / hor)) : mix(${v3('#7a3fa0')}, ${v3('#2a3f9c')}, n);
  return ${v3('#d8317a')};
}
void main() {
  vec2 p = px(), w = warp(p);
  vec3 c = S(w);
  float n = step(.5, noise(w * .003 / k + 2.));
  vec3 col = subject(w) > .5 ? nearest(hsv2rgb(rgb2hsv(c) * vec3(1., 1.3, 1.1))) : acid(c, n, glowing(w));
  // a raw, scrubbed surface
  col *= .88 + .16 * noise(vec2(rot2(p, .9).x * .06, rot2(p, .9).y * .01) / k);
  // the fields are laid in with broad parallel strokes of the brush, in the field's colour, a darker shade and a
  // second acid hue, and the darks are slashed with black
  float l = luma(c);
  vec3 q2 = rgb2hsv(col);
  vec3 dark = col * .62, other = nearest(hsv2rgb(vec3(fract(q2.x + .13), .9, min(1., q2.z * 1.1))));
  float s1 = slashes(p, -1.0, 120. * k, 15. * k, .6, 5. * k);
  float s2 = slashes(p + vec2(31., 5.) * k, -1.1, 100. * k, 15. * k, .3, 4.5 * k);
  float s3 = slashes(p + 11. * k, .45, 80. * k, 16. * k, .55 * smoothstep(.55, .2, l), 3.5 * k);
  col = mix(col, dark, s1 * .7);
  col = mix(col, other, s2 * .75);
  col = mix(col, vec3(.08, .06, .05), s3 * .8);
  // harsh black contours, thick and broken
  float e = max(edges(w, 3.5 * k), subjectEdge(w, 3. * k));
  float ink = smoothstep(.18, .4, e) * step(.12, noise(p * .04 / k));
  col = mix(col, vec3(.06, .05, .04), ink);
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'expressionism', title: 'German Expressionism', family: 'modern',
    palette: ACID,
    post: EXPRESSIONISM_POST,
    uniforms: sceneUniforms,
    // skin goes acid green and pink, under a heavy black line
    paint: { ink: '#120e0c', line: 5, shade: 1, dark: '#5d8f2a', fill: (c, i) => i.kind === 'skin' ? '#e7a77d' : c },
  });

  // ---------- cubism ----------
  // Analytic Cubism, as in Braque and Picasso about 1910. A few long straight creases cut the background into large
  // planes, each seeing the scene from a slightly different place and shaded from light to dark across itself, and
  // more creases cut the subject into small facets. Colour is drained to ochres, umbers, olive and grey with the
  // tonal contrast kept, and the contours and darks of the subject and the main shapes are carried through the
  // planes in dark paint, so they still read, as the Cubists' bottles and guitars do.
  const CUBISM_POST = COMMON + `
vec3 muted(vec3 c) {
  float l = luma(c);
  vec3 q = rgb2hsv(c);
  // warm hues go ochre and cool ones a green-grey, at the colour's own value
  vec3 warmc = mix(vec3(.18, .13, .08), vec3(.9, .78, .54), smoothstep(.05, .9, l));
  vec3 coolc = mix(vec3(.13, .14, .12), vec3(.76, .77, .7), smoothstep(.05, .9, l));
  float warmth = smoothstep(.35, .15, abs(q.x - .1)) * q.y + .3 * (1. - q.y);
  return mix(coolc, warmc, clamp(warmth, 0., 1.));
}
// the crease lines, xy a line's normal and z its offset, and for each which side darkens and how much; the first
// twelve cut the background, the rest only the subject
uniform vec3 creases[24];
uniform vec2 cshade[24];
// the plane p lies in among creases a..b: its id, the distance to its nearest edge and the shade across it
vec3 plane(vec2 p, int a, int b) {
  float id = 0., edge = 1e9, shade = 0.;
  for (int i = 0; i < 24; i++) {
    if (i < a || i >= b) continue;
    vec3 L = creases[i];
    float d = dot(p, L.xy) - L.z, side = step(0., d);
    id += side * exp2(float(i - a));
    edge = min(edge, abs(d));
    // passage, where each plane darkens toward one of its edges and fades out away from it
    shade = max(shade, step(.5, abs(cshade[i].x - side)) * exp(-abs(d) / (70. * k)) * cshade[i].y);
  }
  return vec3(id, edge, shade);
}
void main() {
  vec2 p = px();
  float sub = subject(p), near = blurSubject(p, 14. * k);
  vec3 P = sub > .5 ? plane(p, 0, 24) : plane(p, 0, 12);
  float h = fract(sin(P.x * .0123 + seed) * 43758.5), h2 = fract(sin(P.x * .0371 + 2.) * 24634.6);
  vec3 c;
  if (sub > .5) {
    // the subject: each facet samples it on a coarse grid turned to the facet's own angle, so its curves go flat
    vec2 g = cellCentre(p, 9. * k, (h - .5) * 1.4);
    c = muted(mix(S(p), S(g), .6));
    // lifted a little and cut into facets that alternate light and dark, so its form turns plane by plane
    c = mix(c, c * 1.35 + .1, .55);
    c *= 1. - P.z * .5;
    c *= .78 + .44 * h;
  } else {
    // the background: each large plane sees the scene from its own place, shifted a little, and some are
    // transparent, showing it from two places at once
    vec2 q = p + (vec2(h, h2) - .5) * 44. * k;
    vec2 q2 = p + (vec2(h2, fract(h * 7.)) - .5) * 110. * k;
    c = muted(mix(S(q), S(q2), step(.6, fract(h * 13.)) * .4));
    c *= 1. - P.z;
    c *= .88 + .24 * h;
  }
  // tonal contrast, kept strong
  c = clamp((c - .45) * 1.3 + .45, 0., 1.);
  // plane edges drawn in lengths, with a lit edge beside some of them
  float run = step(.38, noise(p * .006 / k + 3.));
  c = mix(c, vec3(.12, .09, .07), smoothstep(2.4 * k, .6 * k, P.y) * .8 * run);
  c = mix(c, vec3(.92, .86, .72), smoothstep(9. * k, 4. * k, P.y) * smoothstep(2.4 * k, 4. * k, P.y) * .35 * step(.6, h2));
  // the main shapes' contours, carried through the planes in broken dark paint
  float e = smoothstep(.12, .35, edges(p, 2. * k));
  c = mix(c, vec3(.14, .1, .08), e * step(.35, noise(p * .02 / k + 7.)) * .7);
  // short brushy hatching marks in the darker planes
  float mark = lineScreen(p, .25, 6. * k, .8) * step(.6, noise(p * .02 / k)) * smoothstep(.5, .25, luma(c));
  c = mix(c, c * .58, mark);
  // the subject's contour, firm and nearly whole
  c = mix(c, vec3(.1, .07, .05), smoothstep(.15, .5, subjectEdge(p, 2.5 * k)) * step(.12, noise(p * .03 / k)) * .95);
  c *= .94 + .08 * weave(p);
  o = vec4(c, 1.);
}`;
  // twelve large creases through the background, steep or diagonal near the subject, and twelve small ones through
  // the subject alone, made once per seed
  function creases(o, ctx) {
    const rnd = Restyle.rng((o.seed ?? 1) * 7 + 3), [fx, fy] = o.focus || [ctx.W / 2, ctx.H / 2], L = [], sh = [];
    for (let i = 0; i < 24; i++) {
      const bg = i < 12;
      const a = bg && i >= 6 ? rnd() * Math.PI : 1.1 + rnd() * 0.9 + (rnd() < 0.5 ? 1.3 : 0);
      const spread = bg ? (i < 6 ? 800 : 1800) : 200;
      const tx = fx + (rnd() - 0.5) * spread * ctx.S, ty = fy + (rnd() - 0.5) * spread * 0.6 * ctx.S;
      const nx = Math.cos(a), ny = Math.sin(a);
      L.push(nx, ny, tx * nx + ty * ny);
      sh.push(rnd() < 0.5 ? 1 : 0, bg ? 0.3 + 0.35 * rnd() : 0.4 + 0.4 * rnd());
    }
    return { creases: L, cshade: sh };
  }
  Restyle.add({
    name: 'cubism', title: 'Cubism', family: 'modern',
    post: CUBISM_POST,
    uniforms: (o, t, ctx) => ({ ...sceneUniforms(o, ctx), ...creases(o, ctx) }),
    paint: { ink: '#2a2118', line: 2.5, shade: 0.5, dark: '#3a3024' },
    // a few stencilled letters on one plane, as the Cubists put into their still lifes
    dress(g, t, o, ctx) {
      const { W, H, S } = ctx;
      g.save();
      g.translate(W * 0.18, H * 0.2);
      g.rotate(-0.12);
      g.font = ctx.font(64, 'Futura, "Gill Sans", Helvetica', 'bold');
      g.fillStyle = 'rgba(30,24,18,0.72)';
      g.fillText(o.cubism?.letters || 'CAFÉ', 0, 0);
      g.restore();
    },
  });
  // ---------- futurism ----------
  // The frame is split into wedges fanning out from the subject and rings round it, and each wedge shifts the
  // scene's colour toward a prismatic neighbour, so the world reads as interpenetrating planes. The subject is
  // repeated behind itself along its line of motion, each echo fainter, with lines of force streaming past.
  const FUTURISM_POST = COMMON + `
uniform float spread;
const vec2 DIR = vec2(-.99, -.12);
void main() {
  vec2 p = px(), d = p - focus;
  float r = length(d) / res.y, a = atan(d.y, d.x);
  // wedges of uneven width fanning from the subject, cut again by rings
  float wa = a / 6.2832 * 13. + .6 * sin(a * 3. + 1.);
  float wid = floor(wa), ring = floor(r * 4.5 + .3 * sin(a * 5.));
  float h = h21(vec2(wid, ring)), h2 = h21(vec2(wid, ring + 5.));
  vec3 c = S(p);
  vec3 q = rgb2hsv(c);
  q.x = fract(q.x + (h - .5) * .16);
  q.y = min(1., q.y * 1.35 + .1);
  q.z = clamp(q.z * (.82 + .32 * h2), 0., 1.);
  vec3 col = hsv2rgb(q);
  // each plane is lit across itself, so its edges stand sharp against the next
  col *= .86 + .28 * fract(wa);
  // the subject itself keeps its own colours, a little purer
  float sub = subject(p);
  vec3 own = rgb2hsv(c);
  col = mix(col, hsv2rgb(vec3(own.x, min(1., own.y * 1.2), own.z)), sub);
  // echoes of the subject are copies behind it along its line of motion, each fainter in turn
  for (int i = 6; i >= 1; i--) {
    float fi = float(i);
    vec2 sp = p - DIR * fi * 64. * k * spread;
    float e = subject(sp) * (1. - sub);
    vec3 ec = mix(S(sp), col, .15 + fi * .1);
    col = mix(col, ec, e * (.9 - fi * .1));
    // each echo keeps a thin dark outline, as in a chronophotograph
    col = mix(col, col * .5, subjectEdge(sp, 2. * k) * (1. - sub) * (.7 - fi * .08));
  }
  // lines of force are sharp tapering rays streaming back from the subject
  vec2 rd = rot2(d, -atan(DIR.y, DIR.x));
  float lane = rd.y / (110. * k), ln = floor(lane), lf = fract(lane);
  float len = (400. + 700. * h21(vec2(ln, 2.))) * k, taper = 1. - clamp(rd.x / len, 0., 1.);
  // each line of force is a sharp wedge, full width where it leaves the subject and closing to a point
  float hw = taper * .32;
  float ray = step(0., rd.x) * smoothstep(hw + .01, hw - .01, abs(lf - .5)) * step(.5, h21(vec2(ln, 7.)));
  vec3 rc = hsv2rgb(vec3(fract(q.x + .5), .55, min(1., q.z * 1.25)));
  col = mix(col, mix(col, rc, .6), ray * (1. - sub) * smoothstep(1.15, .3, r));
  // the planes' edges, drawn as crisp lines
  float ew = min(fract(wa), 1. - fract(wa)) * r * res.y * 6.2832 / 13.;
  col = mix(col, col * .55, smoothstep(2. * k, .5 * k, ew) * (1. - sub) * .7);
  col *= .95 + .07 * weave(p);
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'futurism', title: 'Futurism', family: 'modern',
    defaults: { spread: 1 },
    post: FUTURISM_POST,
    uniforms: (o, t, ctx) => ({ ...sceneUniforms(o, ctx), spread: o.spread * (1 + 0.12 * Math.sin(t * 2.4)) }),
    paint: { ink: '#1a1410', line: 2.5, shade: 0.5, dark: '#3a2a40' },
  });

  // ---------- klimt ----------
  // Klimt's golden manner, read off the scene's colours. The sky becomes burnished gold leaf, laid in sheets with
  // seams and flecks and engraved with spirals. The sun is a disc of gold rings, the land a dense mosaic of
  // flowers, and the figure's clothes an ornament of black, white and gold rectangles and ringed circles, while
  // its skin stays pale and smooth.
  const KLIMT_SKIN = '#ecc8ab';
  const KLIMT_POST = COMMON + `
uniform vec2 sunc;
vec3 gold(vec2 p) {
  float sz = 58. * k;
  vec2 q = p / sz;
  float row = floor(q.y);
  q.x += h21(vec2(row, 1.));
  vec2 id = floor(q), f = fract(q);
  float tone = h21(id);
  vec3 c = mix(vec3(.66, .5, .19), vec3(.9, .74, .36), clamp(tone * .55 + .55 * fbm(p * .006 / k), 0., 1.));
  float seam = min(min(f.x, 1. - f.x), min(f.y, 1. - f.y)) * sz;
  c *= 1. - .16 * smoothstep(1.6 * k, 0., seam);
  // crinkled leaf catches the light unevenly
  c *= .88 + .24 * noise(p * .07 / k);
  // dark flecks and dust
  c = mix(c, vec3(.32, .22, .09), step(.982, h21(floor(p / (5. * k)))) * .75);
  return c;
}
// an engraved spiral in cells "cell" px across, as a line mask
float spiral(vec2 p, float cell, float turns) {
  vec2 id = floor(p / cell), d = p - (id + .5) * cell;
  if (h21(id + 3.) < .45) return 0.;
  float r = length(d) / cell, a = atan(d.y, d.x) / 6.2832;
  float line = abs(fract(r * turns * 2. - a) - .5);
  return smoothstep(.12, .05, line) * step(r, .42);
}
vec3 flower(vec2 p, vec3 c) {
  vec4 f = cells(p, 13. * k, .9);
  vec3 q = rgb2hsv(S(f.xy));
  float h = h21(f.xy), lit = luma(S(f.xy));
  // greens become a meadow of greens with flowers of every colour, and ochres a field of golds and oranges
  vec3 base = q.x > .16 && q.x < .5 ? mix(${v3('#3c5d2a')}, ${v3('#7aa04a')}, h * .8 + lit * .4) : mix(${v3('#c9a13b')}, ${v3('#e08a3a')}, h);
  vec3 bloom = h > .82 ? ${v3('#e8c33a')} : h > .7 ? ${v3('#d8674d')} : h > .62 ? ${v3('#f3eee2')} : h > .56 ? ${v3('#7a5a93')} : base;
  float r = f.z / (6.5 * k);
  vec3 col = mix(bloom, bloom * .55, smoothstep(.6, 1.1, r));
  col = mix(col, vec3(.95, .85, .45), smoothstep(.3, .15, r) * step(.56, h));
  return mix(vec3(.12, .1, .06), col, smoothstep(.0, 1.3 * k, f.w));
}
vec3 robe(vec2 p, vec3 cloth) {
  // rectangles packed in two sizes, black, white, gold and in the cloth's own colour, some with ringed circles
  vec2 g = p / (26. * k);
  float row = floor(g.y);
  g.x += h21(vec2(row, 4.)) * 3.;
  vec2 id = floor(g), f = fract(g);
  float h = h21(id), h2 = h21(id + 8.);
  vec3 a = h < .3 ? vec3(.08, .07, .06) : h < .5 ? vec3(.93, .9, .82) : h < .75 ? vec3(.86, .68, .3) : cloth;
  vec3 b = h2 < .5 ? vec3(.93, .9, .82) : vec3(.08, .07, .06);
  // an inner rectangle, or rings of a circle
  vec2 c = abs(f - .5);
  float inner = step(max(c.x, c.y), .28);
  float ring = h2 > .6 ? step(.5, fract(length(f - .5) * 7.)) * step(length(f - .5), .42) : inner;
  vec3 col = mix(a, b, ring * step(.35, h2));
  // gold grout between tiles
  col = mix(vec3(.82, .64, .27), col, step(.06, min(min(f.x, 1. - f.x), min(f.y, 1. - f.y))));
  return col;
}
void main() {
  vec2 p = px();
  vec3 c = S(p), q = rgb2hsv(c);
  float sub = subject(p), lit = glowing(p);
  vec3 col;
  if (sub > .5) {
    // pale skin stays smooth, and everything else the figure wears becomes ornament
    vec3 skin = ${v3(KLIMT_SKIN)};
    if (length(c - skin) < .12 || length(c - skin * .82) < .1) col = c * (.97 + .05 * noise(p * .05 / k));
    else if (q.z < .16) col = vec3(.07, .06, .05);
    else col = robe(p, hsv2rgb(vec3(q.x, min(1., q.y * 1.1), max(.45, q.z))));
  } else if (lit > .5) {
    // the sun is a disc of gold rings set with dots
    vec3 gc = gold(p) * 1.12;
    float rr = length(p - sunc) / k;
    float band = step(.5, fract(rr / 18.));
    col = mix(gc, gc * .72, band);
    col = mix(col, vec3(.95, .9, .75), step(.5, fract(rr / 18. + .25)) * step(.7, fract(atan(p.y - sunc.y, p.x - sunc.x) / 6.2832 * 48.)) * .6);
  } else if (p.y < hor - 10. * k && q.y < .14 && q.z > .8) {
    // clouds are patches of silver leaf flecked with gold
    col = mix(vec3(.78, .76, .7), vec3(.9, .88, .82), noise(p * .05 / k));
    col = mix(col, gold(p), step(.93, h21(floor(p / (9. * k)))));
  } else if (q.x > .5 && q.x < .75 && q.z > .7 && q.y > .1) {
    // the sky is gold leaf engraved with spirals
    col = gold(p);
    col = mix(col, col * .62, spiral(p, 120. * k, 3.) * .8);
  } else {
    // the land, trees and hills become a dense mosaic of flowers, and the house tesserae of its own colours
    bool built = q.y < .25 && q.z > .8 || (q.x < .05 || q.x > .95) && q.z > .45;
    col = built ? mix(c, vec3(.9), .1) * (.85 + .2 * h21(floor(p / (11. * k)))) : flower(p, c);
    if (q.z < .45 && q.x > .2 && q.x < .5) col = mix(col, gold(p) * .6, spiral(p, 48. * k, 2.5) * .9);
  }
  // a thin dark line round the figure
  col = mix(col, vec3(.1, .07, .04), subjectEdge(p, 1.5 * k) * .8);
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'klimt', title: 'Klimt', family: 'modern',
    post: KLIMT_POST,
    uniforms: (o, t, ctx) => ({ ...sceneUniforms(o, ctx), sunc: (o.sun || [ctx.W / 2, ctx.H / 3]).slice(0, 2) }),
    // pale, smooth skin under a fine line, and black hair
    paint: { ink: '#2a1d10', line: 1.5, shade: 0.4, dark: '#c9967a',
      fill: (c, i) => i.kind === 'skin' ? KLIMT_SKIN : i.kind === 'hair' ? '#1a120c' : c },
  });

  // ---------- surrealism ----------
  // A dream plain, in its own world. A vast flat ground runs to a low horizon under a deep sky glowing at its rim,
  // an arcade throwing deep shade, a far tower, a stone egg and a floating rock. The post pass glazes it smooth
  // and lays one long raking shadow from everything that stands on the floor, as from a low sun.
  const SURREAL_POST = COMMON + `
void main() {
  vec2 p = px();
  vec3 c = mix(S(p), blur(p, 2.5 * k), .45);
  // the subject's long shadow, where a floor point is shaded when the subject stands between it and a low sun behind
  // on the right, so the shadow runs far out to the left and a little toward us
  float sh = 0.;
  if (p.y > flr - 4. * k) {
    float hgt = (p.y - flr) / .2;
    for (int i = -2; i <= 2; i++) {
      float hh = hgt + float(i) * 5. * k;
      vec2 q = vec2(p.x + hh * 1.7, flr - hh);
      sh += subject(q) * step(0., hh);
    }
    sh = clamp(sh / 3., 0., 1.);
  }
  c *= 1. - .48 * sh;
  // smooth academic glazing, a little cooler in the shadows and warmer in the lights, with fine craquelure
  float l = luma(c);
  c = mix(c * vec3(.86, .92, 1.04), c * vec3(1.05, 1.0, .92), smoothstep(.2, .8, l));
  vec4 cr = cells(p, 34. * k, .9);
  c *= 1. - .05 * smoothstep(1. * k, .2 * k, cr.w);
  c *= vignette(p, .35);
  o = vec4(c, 1.);
}`;
  Restyle.add({
    name: 'surrealism', title: 'Surrealism', family: 'modern',
    post: SURREAL_POST,
    uniforms: sceneUniforms,
    paint: { line: 0, shade: 0.45, dark: '#2c2430' },
    backdrop(f, t, o, ctx, m) {
      const { W, H, S, path } = ctx, hor = Math.min(o.horizon ?? H * 0.67, H * 0.6), flr = o.floor ?? H * 0.84;
      const sky = f.createLinearGradient(0, 0, 0, hor);
      sky.addColorStop(0, '#11304a'); sky.addColorStop(0.55, '#3f7d94'); sky.addColorStop(0.85, '#c9d3b8'); sky.addColorStop(1, '#f2d7a0');
      f.fillStyle = sky; f.fillRect(0, 0, W, hor + 1);
      // a low line of far cliffs
      f.fillStyle = '#7b8a92';
      f.fill(path([[W * 0.55, hor], [W * 0.6, hor - 26 * S], [W * 0.68, hor - 34 * S], [W * 0.72, hor - 18 * S], [W * 0.8, hor - 40 * S], [W * 0.9, hor - 22 * S], [W, hor - 30 * S], [W, hor]]));
      // the plain, darker toward us
      const gr = f.createLinearGradient(0, hor, 0, H);
      gr.addColorStop(0, '#e2c58c'); gr.addColorStop(0.4, '#c99c5c'); gr.addColorStop(1, '#8a5e33');
      f.fillStyle = gr; f.fillRect(0, hor, W, H - hor);
      // a floating rock with a rounded lit top and a rough dark underside tapering to a point
      const rx = W * 0.78, ry = H * 0.2, pts = a => a.map(([x, y]) => [rx + x * S, ry + y * S]);
      f.fillStyle = '#6e6458';
      f.fill(path(pts([[-120, 6], [-104, -26], [-60, -50], [0, -60], [62, -48], [108, -22], [124, 8], [96, 36], [84, 62], [52, 82], [40, 118], [14, 150], [-4, 120], [-30, 96], [-62, 70], [-96, 40]])));
      f.fillStyle = '#a99c88';
      f.fill(ctx.curve(pts([[-116, 4], [-100, -26], [-58, -48], [0, -58], [60, -46], [104, -20], [120, 6], [60, 14], [-40, 16]])));
      f.fillStyle = '#4e463e';
      f.fill(path(pts([[84, 62], [52, 82], [40, 118], [14, 150], [26, 96], [56, 56]])));
      f.fill(path(pts([[-62, 70], [-30, 96], [-14, 70], [-40, 52]])));
      // an arcade on the left, receding, with deep shade in its arches and a long shadow across the plain
      const ax = 0, ay = flr - 40 * S, aw = W * 0.3, ah = 330 * S;
      f.fillStyle = 'rgba(40,30,30,0.45)';
      f.fill(path([[ax, ay], [ax + aw, ay - 20 * S], [ax + aw - ah * 1.6, ay + 70 * S], [ax, ay + 80 * S]]));
      f.fillStyle = '#d7b98b';
      f.fill(path([[ax, ay - ah], [ax + aw, ay - ah * 0.72], [ax + aw, ay - 20 * S], [ax, ay]]));
      f.fillStyle = '#2a2026';
      for (let i = 0; i < 4; i++) {
        const u0 = 0.06 + i * 0.235, u1 = u0 + 0.15, x0 = ax + aw * u0, x1 = ax + aw * u1;
        const top0 = ay - ah * (0.6 - u0 * 0.2), top1 = ay - ah * (0.6 - u1 * 0.2), b0 = ay - 20 * S * u0, b1 = ay - 20 * S * u1;
        const p2 = new ctx.env.Path2D();
        p2.moveTo(x0, b0); p2.lineTo(x0, top0); p2.quadraticCurveTo((x0 + x1) / 2, top0 - 70 * S * (1 - u0 * 0.3), x1, top1); p2.lineTo(x1, b1); p2.closePath();
        f.fill(p2);
      }
      f.fillStyle = '#b8946a';
      f.fill(path([[ax, ay - ah], [ax + aw, ay - ah * 0.72], [ax + aw, ay - ah * 0.66], [ax, ay - ah * 0.9]]));
      // a far tower and its shadow
      const tx = W * 0.64;
      f.fillStyle = 'rgba(40,30,30,0.35)'; f.fill(path([[tx, hor + 8 * S], [tx + 14 * S, hor + 8 * S], [tx - 300 * S, hor + 30 * S], [tx - 310 * S, hor + 26 * S]]));
      f.fillStyle = '#b06a4a'; f.fillRect(tx, hor - 210 * S, 14 * S, 218 * S);
      f.fillStyle = '#7d4632'; f.fillRect(tx + 9 * S, hor - 210 * S, 5 * S, 218 * S);
      f.fillStyle = '#c98f63'; f.fillRect(tx - 3 * S, hor - 214 * S, 20 * S, 8 * S);
      // a stone egg on the plain, lit from the right, with its own long shadow
      const ex = W * 0.86, ey = flr + 30 * S;
      f.fillStyle = 'rgba(40,30,30,0.45)'; f.beginPath(); f.ellipse(ex - 200 * S, ey + 6 * S, 230 * S, 16 * S, 0, 0, Math.PI * 2); f.fill();
      const eg = f.createRadialGradient(ex + 20 * S, ey - 110 * S, 5 * S, ex, ey - 70 * S, 110 * S);
      eg.addColorStop(0, '#fbf3e4'); eg.addColorStop(0.6, '#d9cbb3'); eg.addColorStop(1, '#8f8170');
      f.fillStyle = eg; f.beginPath(); f.ellipse(ex, ey - 72 * S, 56 * S, 76 * S, 0, 0, Math.PI * 2); f.fill();
    },
  });

  // ---------- abex ----------
  // Abstract Expressionism, as a poured painting. The scene is stained thinly into raw canvas, then skeins of
  // black, white, aluminium and the scene's own colours are poured over it in looping lines that thicken and
  // thin, with splatters and runs. Over the figure the pours are denser and take its colours, so it still shows.
  const ABEX_POST = COMMON + `
float fbm3(vec2 p) { return .5 * noise(p) + .3 * noise(p * 2.03 + 17.1) + .2 * noise(p * 4.1 + 31.7); }
void main() {
  vec2 p = px();
  vec3 duck = vec3(.89, .85, .76) * (.93 + .07 * weave(p));
  float sub = blurSubject(p, 10. * k);
  vec3 col = mix(duck, blur(p, 24. * k), .3 + .3 * sub);
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    vec2 q = p / k * (.0026 + .0009 * fi) + fi * 7.3 + seed;
    float f = fbm3(q) * 7. + noise(q * 2.7) * 1.4;
    float line = abs(fract(f) - .5);
    float thick = (.012 + .06 * pow(noise(q * 3.1 + 11.), 2.)) * mix(.8, 1.5, sub);
    float pour = smoothstep(thick + .012, thick, line) * step(.38 - .2 * sub, noise(q * 1.3 + 20. + fi));
    vec3 lc = i == 0 ? vec3(.07, .06, .06) : i == 1 ? vec3(.95, .94, .9) : i == 2 ? vec3(.68, .69, .7) : saturation(S(p), 1.4) * (.75 + .06 * fi);
    col = mix(col, lc, pour * (i < 3 ? mix(.85, .6, sub) : 1.));
  }
  // splatters are irregular drops of every size, most of them small, and a fine spray
  vec4 sp = cells(p, 46. * k, 1.);
  float h = h21(sp.xy), rad = (2.5 + 13. * h * h * h) * k;
  float rough = (noise((p - sp.xy) * .25 / k + h * 30.) - .5) * rad * .7;
  float drop = smoothstep(rad + k, rad - k, sp.z + rough) * step(.68, h);
  vec3 spc = h > .86 ? vec3(.95, .94, .9) : h > .8 ? vec3(.68, .69, .7) : saturation(S(sp.xy), 1.4);
  col = mix(col, spc, drop);
  vec4 sp2 = cells(p + 17. * k, 11. * k, 1.);
  float h3 = h21(sp2.xy);
  col = mix(col, h3 > .95 ? vec3(.07, .06, .06) : saturation(S(sp2.xy), 1.3), smoothstep(1.2 * k, .4 * k, sp2.z) * step(.86, h3));
  // thin runs drip from some pours
  float dx = floor(p.x / (23. * k)), hd = h21(vec2(dx, 3.)), top = hd * res.y, len = (40. + 160. * h21(vec2(dx, 5.))) * k;
  float run = step(.8, hd) * smoothstep(1.4 * k, .4 * k, abs(fract(p.x / (23. * k)) - .5) * 23. * k) * step(top, p.y) * step(p.y, top + len);
  col = mix(col, vec3(.08, .07, .07), run);
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'abex', title: 'Abstract Expressionism', family: 'modern',
    post: ABEX_POST,
    uniforms: sceneUniforms,
    paint: { line: 0, shade: 0.3, dark: '#151313' },
  });

  // ---------- colorfield ----------
  // Color Field painting. The scene is reduced to two or three great stacked fields, one for the sky, one for the
  // land and one for the ground under the subject, each the average of its band's colour made deeper and more
  // saturated. Their edges are soft and scrubbed, they glow a little from inside, and a darker ground shows round
  // them, as in Rothko.
  const COLORFIELD_POST = COMMON + `
vec3 bandColour(float y0, float y1) {
  vec3 c = vec3(0.);
  for (int j = 0; j < 5; j++) for (int i = 0; i < 9; i++) c += S(vec2((float(i) + .5) / 9. * res.x, mix(y0, y1, (float(j) + .5) / 5.)));
  c /= 45.;
  vec3 q = rgb2hsv(c);
  return hsv2rgb(vec3(q.x, min(1., q.y * 1.6 + .15), clamp(q.z * .92, .2, .9)));
}
float field(vec2 p, vec4 r) {
  // a soft rectangle with a scrubbed, wandering edge
  float wob = (fbm(p * .01 / k + r.xy * .01) - .5) * 26. * k;
  vec2 d = max(r.xy - p, p - r.zw) + wob;
  return 1. - smoothstep(-14. * k, 10. * k, max(d.x, d.y));
}
void main() {
  vec2 p = px();
  float mx = .075 * res.x, my = .065 * res.y, gap = .035 * res.y;
  float b1 = hor - gap * .5, b2 = min(flr, res.y - my - 3. * gap) + gap * .5;
  vec3 c1 = bandColour(0., hor), c2 = bandColour(hor, flr), c3 = bandColour(flr, res.y);
  vec3 ground = mix(c1, c2, .5) * .45;
  vec3 col = ground;
  col = mix(col, c1, field(p, vec4(mx, my, res.x - mx, b1 - gap * .5)));
  col = mix(col, c2, field(p, vec4(mx, b1 + gap * .5, res.x - mx, b2 - gap * .5)));
  col = mix(col, c3, field(p, vec4(mx, b2 + gap * .5, res.x - mx, res.y - my)));
  // thin washes laid over each other make the value breathe across each field and glow toward its middle
  col *= .86 + .2 * fbm(p * .004 / k + 3.) + .08 * (1. - length((p / res - .5) * vec2(1.4, 1.8)));
  col *= .95 + .06 * weave(p);
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'colorfield', title: 'Color Field', family: 'modern',
    post: COLORFIELD_POST,
    uniforms: sceneUniforms,
    paint: { line: 0 },
  });

  // ---------- minimal ----------
  // Minimalism, after Agnes Martin. The scene is pale washes on gesso, its colours thinned almost to nothing, under a
  // grid ruled by hand in graphite. The lines waver a little, press harder and softer, and break here and there,
  // and the grid stops short of the canvas edge.
  const MINIMAL_POST = COMMON + `
float ruled(float x, float along, float gap, float id) {
  float line = floor(x / gap + .5), wob = (noise(vec2(along * .004 / k, line + id)) - .5) * 1.6 * k;
  float d = abs(x - line * gap - wob);
  float press = .45 + .55 * noise(vec2(along * .02 / k, line * 3. + id));
  float broken = step(.12, noise(vec2(along * .05 / k, line * 7. + id)));
  return smoothstep(1.1 * k, .2 * k, d) * press * broken;
}
void main() {
  vec2 p = px();
  vec3 gesso = vec3(.95, .93, .88) * (.97 + .03 * weave(p));
  vec3 c = blur(p, 7. * k);
  float sub = blurSubject(p, 6. * k);
  vec3 wash = mix(vec3(1.), saturation(c, .8), .22 + .25 * sub);
  // washes dry a shade darker at their edges
  wash *= 1. - .05 * smoothstep(.05, .3, edges(p, 4. * k));
  vec3 col = gesso * wash;
  float m = .06 * res.x;
  if (p.x > m && p.x < res.x - m && p.y > m && p.y < res.y - m) {
    float g = max(ruled(p.y - m, p.x, 22. * k, 0.), ruled(p.x - m, p.y, 66. * k, 9.) * .8);
    col = mix(col, vec3(.42, .42, .44), g * .5);
  }
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'minimal', title: 'Minimalism', family: 'modern',
    post: MINIMAL_POST,
    uniforms: sceneUniforms,
    paint: { line: 0 },
  });

  // ---------- precisionism ----------
  // Precisionism, in its own industrial world of silos, stacks, sheds with sawtooth roofs and a water tank under a
  // clear sky. The post pass flattens every form into crisp planes of even colour, a few steps from light to shade,
  // and lays transparent beams of light across the picture as hard-edged wedges.
  const PRECISION_POST = COMMON + `
void main() {
  vec2 p = px();
  vec3 c = S(p), q = rgb2hsv(c);
  // a few flat steps of value per colour, crisp at their edges
  q.z = (floor(q.z * 5. + .5) / 5.) * .96 + .04;
  q.y = min(1., q.y * .9);
  vec3 col = hsv2rgb(q);
  // beams are wedges from a point high on the left, each a slightly lighter or darker transparent plane
  vec2 d = p - vec2(-.1, -.15) * res;
  float a = atan(d.y, d.x), w = a * 9.;
  float id = floor(w), hb = h21(vec2(id, 4.));
  col *= hb > .7 ? 1.09 : hb < .25 ? .92 : 1.;
  // and a few straight lines where the beams' edges catch the eye
  float ew = min(fract(w), 1. - fract(w)) / 9. * length(d);
  col = mix(col, col * 1.12, smoothstep(1.5 * k, .3 * k, ew) * step(.5, hb) * .6);
  // a smooth, hard-sanded board
  col *= .985 + .02 * noise(p * .4 / k);
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'precisionism', title: 'Precisionism', family: 'modern',
    post: PRECISION_POST,
    uniforms: sceneUniforms,
    paint: { line: 0, shade: 0.5, dark: '#2f3440' },
    backdrop(f, t, o, ctx, m) {
      const { W, H, S, path } = ctx, hor = o.horizon ?? H * 0.67, flr = o.floor ?? H * 0.84;
      const sky = f.createLinearGradient(0, 0, 0, hor);
      sky.addColorStop(0, '#5f8fc4'); sky.addColorStop(1, '#e6eef2');
      f.fillStyle = sky; f.fillRect(0, 0, W, hor + 1);
      f.fillStyle = '#c9c1ad'; f.fillRect(0, hor, W, H - hor);
      f.fillStyle = '#b3aa94'; f.fillRect(0, flr - 10 * S, W, H);
      // a cylinder lit from the left, with a light face, a shaded face and a dark edge
      const silo = (x, w, h, base, col, lit, dark) => {
        f.fillStyle = col; f.fillRect(x, base - h, w, h);
        f.fillStyle = lit; f.fillRect(x + w * 0.12, base - h, w * 0.3, h);
        f.fillStyle = dark; f.fillRect(x + w * 0.72, base - h, w * 0.28, h);
        f.fillStyle = dark; f.beginPath(); f.ellipse(x + w / 2, base - h, w / 2, w * 0.12, 0, Math.PI, 0); f.fill();
      };
      // sheds with sawtooth roofs, behind the silos
      for (let i = 0; i < 4; i++) {
        const x = W * 0.52 + i * 120 * S, y = hor + 40 * S;
        f.fillStyle = '#a65a43'; f.fillRect(x, y - 110 * S, 120 * S, 110 * S);
        f.fillStyle = '#7a3c2c'; f.fill(path([[x, y - 110 * S], [x + 120 * S, y - 110 * S], [x + 120 * S, y - 160 * S]]));
        f.fillStyle = '#e8e2d2'; f.fill(path([[x + 120 * S, y - 160 * S], [x + 120 * S, y - 110 * S], [x + 104 * S, y - 112 * S]]));
        f.fillStyle = '#3a3a44';
        for (let j = 0; j < 3; j++) f.fillRect(x + (16 + j * 34) * S, y - 80 * S, 20 * S, 46 * S);
      }
      // a row of silos
      for (let i = 0; i < 3; i++) silo(W * 0.62 + i * 96 * S, 90 * S, 380 * S, hor + 60 * S, '#d9d3c4', '#f4f0e6', '#9e978a');
      // tall stacks
      for (const [x, h] of [[0.12, 520], [0.18, 460], [0.9, 500]]) {
        f.fillStyle = '#8e8a84'; f.fillRect(W * x, hor + 30 * S - h * S, 34 * S, h * S);
        f.fillStyle = '#5b5852'; f.fillRect(W * x + 22 * S, hor + 30 * S - h * S, 12 * S, h * S);
        f.fillStyle = '#c4473a'; f.fillRect(W * x, hor + 30 * S - h * S, 34 * S, 26 * S);
      }
      // a water tank on legs
      const wx = W * 0.25, wy = hor - 140 * S;
      f.strokeStyle = '#4b4a4e'; f.lineWidth = 6 * S;
      for (const dx of [-60, -20, 20, 60]) { f.beginPath(); f.moveTo(wx + dx * S, wy); f.lineTo(wx + dx * 1.3 * S, hor + 40 * S); f.stroke(); }
      silo(wx - 80 * S, 160 * S, 120 * S, wy, '#c6c2b8', '#e9e5da', '#8f8b84');
      f.fillStyle = '#6f6b66'; f.fill(path([[wx - 90 * S, wy - 120 * S], [wx, wy - 175 * S], [wx + 90 * S, wy - 120 * S]]));
      // a long low shed across the left
      f.fillStyle = '#e1dccd'; f.fillRect(0, hor - 60 * S, W * 0.4, 100 * S);
      f.fillStyle = '#9d988b'; f.fillRect(0, hor - 60 * S, W * 0.4, 14 * S);
      f.fillStyle = '#3a3a44';
      for (let i = 0; i < 12; i++) f.fillRect((20 + i * 62) * S, hor - 30 * S, 34 * S, 40 * S);
    },
  });
});
