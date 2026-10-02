// Restyle craft: styles made by hand in clay, paper, paint on water, and glazed ceramics.
//   claymation  stop-motion plasticine: lumpy pieces with thumbprints, soft studio light and a shallow focus
//   toyrender   a stylized 3D render: smooth toy forms in pastel, soft studio light and contact shadows
//   papercut    stacked layers of cut paper, each casting a soft shadow on the layer behind it
//   cutout      construction paper cut with scissors: rough edges, flat colour and small drop shadows
//   jianzhi     Chinese paper cutting: red paper cut into the scene in sawtooth and crescent cuts, on a window
//   marbling    paper marbling: the scene's colours floated on water, combed and swirled into veins
//   delft       Delft tiles: cobalt brushwork on white glaze, with grout lines and corner motifs
//   azulejo     an azulejo panel: cobalt on tin glaze inside a border of pattern tiles that join across edges
//   porcelain   blue-and-white porcelain: the scene in cobalt under glaze on a plate with banded rims
//   celadon     Goryeo celadon: the scene inlaid in white and black slip under a crackled jade glaze
//   kintsugi    the scene on glazed ceramic, broken and mended with gold
//   lacquer     Khokhloma lacquer: the scene in gold leaf and cinnabar on black, under a deep gloss
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('../restyle.js'));
  else factory(root.Restyle);
})(typeof self !== 'undefined' ? self : this, function (Restyle) {
  'use strict';

  // the last pass's output, for the styles drawn in more than one
  const PREV = `
vec3 P(vec2 p) { return texture(prev, uvOf(p)).rgb; }
float Ph(vec2 p) { return texture(prev, uvOf(p)).r; }
`;

  // ---------- modelled: claymation and toyrender ----------
  // Pass 1 swells every patch of flat colour into a rounded lump, lowest at its edges, so pieces meet in creases.
  // Small parts take their height from the small radius and big ones from the large.
  const SWELL = `
uniform float rs, rl, lumps, boil, horizon;
float swell(vec2 p, vec3 c, float R, int n) {
  // the spiral turns a different way at every pixel, so its steps blur into fine grain, not rings
  float h = 0., w = 0., spin = h21(p) * 6.2832;
  for (int i = 0; i < 32; i++) {
    if (i >= n) break;
    float a = float(i) * 2.39996 + spin, q = sqrt((float(i) + .5) / float(n)), wt = 1.2 - q;
    h += wt * (1. - smoothstep(.05, .15, length(S(p + vec2(cos(a), sin(a)) * q * R) - c)));
    w += wt;
  }
  return sqrt(clamp((h / w - .5) * 2., 0., 1.));
}
void main() {
  vec2 p = px();
  vec3 c = S(p);
  float s = subject(p);
  float h = .45 * swell(p, c, rs * k, 8) + .55 * swell(p, c, rl * k, 18);
  // blue sky and far blue hills above the horizon are a painted card at the back of the set
  float card = step(p.y, horizon) * smoothstep(.02, .08, c.b - max(c.r, c.g)) * (1. - s);
  h *= 1. - card;
  if (lumps > 0.) {
    vec2 q = p / k;
    // knocks and dents from handling, which shift on twos on the figure, since the animator touches it every frame
    float f = floor(boil) * s, on = lumps * (1. - card);
    h += on * ((fbm(q * .013 + f * 3.1) - .5) * .1 + (noise(q * .06 + f * 7.7) - .5) * .03);
    // thumbprints pressed in here and there, each a whorl of fine ridges
    vec2 tq = (p + f * 37. * k) / (120. * k), ti = floor(tq), best = vec2(0.);
    float d = 9.;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(x, y), o2 = g + .5 + .9 * (vec2(h21(ti + g), h21(ti + g + 31.7)) - .5);
      float dd = length(o2 - fract(tq));
      if (dd < d) { d = dd; best = (ti + o2) * 120. * k - f * 37. * k; }
    }
    d *= 120.;
    float print = step(.5, h21(floor(best / k) + f));
    vec2 v = (p - best) / k;
    float ridges = sin(length(v * vec2(1., 1.25)) * 1.6 + atan(v.y, v.x) * .5);
    h += on * print * smoothstep(30., 14., d) * ridges * .012 * step(.15, h);
  }
  o = vec4(vec3(clamp(h * .82 + .05, 0., 1.)), 1.);
}`;
  // Pass 2 lights the heights from the upper left, with creases darkened, a waxy or glossy sheen, and the
  // figure's shadow cast down and right on the set behind it. The set softens away from the figure's distance, as
  // in a macro shot of a miniature, by blurring its colour and smoothing its heights.
  const MODEL = PREV + `
uniform float relief, gloss, shine, pastel, crease, shade, warmth, dof, focusY, soft;
// the height softened over radius e, so the light falls smoothly over it
float Hs(vec2 p, float e) {
  float h = Ph(p) * 2.;
  for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472; h += Ph(p + vec2(cos(a), sin(a)) * e); }
  return h / 8.;
}
void main() {
  vec2 p = px();
  float s = subject(p), r = dof * k * smoothstep(.04, .5, abs(p.y - focusY) / res.y) * (1. - s);
  float sm = max(soft * k, r), e = max(soft * .7 * k, r * .5);
  vec2 g = vec2(Hs(p + vec2(e, 0.), sm) - Hs(p - vec2(e, 0.), sm), Hs(p + vec2(0., e), sm) - Hs(p - vec2(0., e), sm)) / (2. * e);
  // screen y runs down, so the normal's y is the slope's
  vec3 n = normalize(vec3(-g.x * relief * k, g.y * relief * k, 1.));
  vec3 L = normalize(vec3(-.55, .62, .62)), V = vec3(0., 0., 1.);
  float dif = max(0., dot(n, L)), back = max(0., dot(n, normalize(vec3(.7, -.3, .4))));
  float rs = max(0., dot(reflect(-L, n), V));
  float spec = gloss * pow(rs, shine) + gloss * .25 * pow(rs, shine * .2);
  // creases are low ground among higher neighbours
  float around = 0.;
  for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472 + .5; around += Ph(p + vec2(cos(a), sin(a)) * 7. * k); }
  float occ = clamp((around / 6. - Ph(p)) * crease, 0., .6) * (1. - smoothstep(2. * k, 8. * k, r));
  vec3 c = S(p);
  vec3 dx = S(p + vec2(r, 0.)) - S(p - vec2(r, 0.)), dy = S(p + vec2(0., r)) - S(p - vec2(0., r));
  if (r > .5 && dot(dx, dx) + dot(dy, dy) > .0004) {
    // out of focus, the set's colour blurs where it has detail, without the figure bleeding into it
    vec3 acc = c;
    float nn = 1.;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 2.39996, q = sqrt((float(i) + .5) / 8.) * r;
      vec2 o2 = p + vec2(cos(a), sin(a)) * q;
      float wt = 1. - step(.5, subject(o2));
      acc += S(o2) * wt; nn += wt;
    }
    c = acc / nn;
  }
  c = mix(c, vec3(1.), pastel);
  c = saturation(c, 1.12 + pastel * 1.4);
  vec3 col = c * (.42 + pastel * .3 + (.72 - pastel * .3) * dif + .12 * back) * (1. - occ);
  col += spec * vec3(1., .97, .92);
  // a glossy toy catches a pale rim of light round its edges
  col += pastel * .5 * pow(1. - n.z, 2.) * vec3(.9, .95, 1.);
  // the figure's shadow on the set behind it
  float sh = 0.;
  if (s < .5) for (int i = 0; i < 8; i++) {
    float a = float(i) * 2.39996, q = sqrt((float(i) + .5) / 8.) * 14. * k;
    sh += subject(p - vec2(16., 12.) * k + vec2(cos(a), sin(a)) * q) / 8.;
  }
  col *= 1. - shade * sh;
  // a warm key and a cool fill, like studio lamps
  col *= mix(vec3(.9, .94, 1.04), vec3(1.06, 1., .92), warmth * dif);
  col *= vignette(p, .35);
  // a photographed frame carries a little sensor noise
  o = vec4(col + grain(p) * .02 * (1. - pastel * 3.), 1.);
}`;
  const modelUniforms = (q) => (o, t, ctx) => ({ ...q, boil: t * 12, focusY: o.floor || ctx.H * 0.84, horizon: o.horizon || ctx.H * 0.67 });

  Restyle.add({
    name: 'claymation', title: 'Stop-motion clay', family: 'craft',
    post: [SWELL, MODEL],
    uniforms: modelUniforms({ rs: 9, rl: 34, lumps: 1, relief: 34, gloss: 0.14, shine: 14, pastel: 0, crease: 2.4, shade: 0.38,
      warmth: 0.6, dof: 7, soft: 3 }),
    paint: { line: 0 },
  });
  Restyle.add({
    name: 'toyrender', title: 'Stylized 3D render', family: 'craft',
    post: [SWELL, MODEL],
    uniforms: modelUniforms({ rs: 12, rl: 60, lumps: 0, relief: 46, gloss: 0.42, shine: 40, pastel: 0.26, crease: 1.6, shade: 0.26,
      warmth: 0.35, dof: 0, soft: 7 }),
    paint: { line: 0 },
  });

  // ---------- paper layers, papercut and cutout ----------
  // Which layer is nearer comes from the shapes. A shape lying on another is enclosed by it, so at their shared
  // edge the nearer one has less of its own colour around it. Pass 1 measures that, and pass 2 casts a soft
  // shadow from each nearer layer onto the one behind, along dir. A tie goes to the lower layer.
  const SHEET = `
uniform float steps, quant;
// the sheet of paper at p, its colour stepped in brightness so a gradient sky becomes bands of paper, or snapped
// to the pack of construction paper
vec3 sheet(vec2 p) {
  vec3 c = S(p);
  if (quant > 0.) return nearest(c);
  if (steps <= 0.) return c;
  float l = luma(c);
  return clamp(c * (floor(l * steps + .5) / steps) / max(l, .02), 0., 1.);
}
`;
  const ENCLOSED = SHEET + `
void main() {
  vec2 p = px();
  vec3 c = sheet(p);
  float h = 0., w = 0., R = 70. * k, spin = h21(p) * 6.2832;
  for (int i = 0; i < 24; i++) {
    float a = float(i) * 2.39996 + spin, q = sqrt((float(i) + .5) / 24.), wt = 1.2 - q;
    h += wt * (1. - smoothstep(.05, .15, length(sheet(p + vec2(cos(a), sin(a)) * q * R) - c)));
    w += wt;
  }
  o = vec4(vec3(h / w), 1.);
}`;
  const LAYERS = PREV + SHEET + `
uniform vec2 dir;
uniform float reach, depth, wander, chop, vig, fibre, taps;
// whether q's layer lies over p's, with the figure over the set and the more enclosed shape under the less
float over(vec2 p, vec3 c, float sp, float ep, vec2 q) {
  if (length(sheet(q) - c) < .05) return 0.;
  float sq = subject(q);
  if (sp > .5) return sq > .5 ? smoothstep(.05, -.05, Ph(q) - ep) : 0.;
  if (sq > .5) return 1.;
  return smoothstep(.05, -.05, Ph(q) - ep - .06 * sign(q.y - p.y));
}
void main() {
  vec2 p = px(), q = p / k;
  // the cut edges wander as a blade or scissors do, in long runs with small nicks
  vec2 w = (vec2(noise(q * .03), noise(q * .03 + 9.)) - .5) * wander + (vec2(noise(q * chop), noise(q * chop + 4.)) - .5) * wander * .35;
  vec2 pw = p + w * k;
  vec3 c = sheet(pw);
  float sp = subject(pw), ep = Ph(pw), sh = 0., tot = 0.;
  for (int i = 1; i <= 8; i++) {
    if (float(i) > taps) break;
    float d = float(i) / taps;
    for (int j = -1; j <= 1; j++) {
      vec2 qq = pw + rot2(normalize(dir), float(j) * .3) * d * reach * k;
      float wt = (1. - d) * (1. - d) + .05;
      sh += wt * over(pw, c, sp, ep, qq);
      tot += wt;
    }
  }
  sh = smoothstep(0., .55, sh / tot);
  // each sheet is its own paper, so the fibres change from layer to layer
  float id = dot(floor(c * 15.), vec3(1., 7., 31.));
  float f = paper(pw + id * 97.3, 1.6);
  vec3 col = mix(c, vec3(.96, .94, .89), .08) * (1. - fibre * .5 + fibre * f);
  // coarse paper is flecked with fibres of other colours
  float fl = step(.985, hash(floor(pw / (2. * k)) + id)) * fibre;
  col = mix(col, col * 1.25 + .05, fl);
  col *= 1. - depth * sh;
  col *= vignette(p, vig);
  o = vec4(col, 1.);
}`;
  // construction paper, as it comes in a pack
  const CONSTRUCTION = ['#d6372b', '#ef7d24', '#f4c531', '#f6e7b0', '#7cc04b', '#2f8a43', '#1e5d3a', '#5fb6e4', '#2d5fae', '#1d2f6b',
    '#7e4aa3', '#e48fb6', '#8a5634', '#c9a273', '#f7f3ea', '#1d1b1c'];
  Restyle.add({
    name: 'papercut', title: 'Layered papercut', family: 'craft',
    post: [ENCLOSED, LAYERS],
    uniforms: () => ({ dir: [0.3, 1], reach: 46, depth: 0.55, wander: 2.2, chop: 0.12, vig: 0.25, fibre: 0.16, quant: 0, steps: 9, taps: 8 }),
    paint: { line: 0 },
  });
  Restyle.add({
    name: 'cutout', title: 'Construction-paper cutout', family: 'craft',
    palette: CONSTRUCTION,
    post: [ENCLOSED, LAYERS],
    uniforms: () => ({ dir: [-0.55, -1], reach: 13, depth: 0.6, wander: 6, chop: 0.09, vig: 0.12, fibre: 0.34, quant: 1, steps: 0, taps: 4 }),
    paint: { line: 0 },
  });

  // ---------- jianzhi ----------
  // Red paper where the scene is dark, red lines round every shape and crescent and sawtooth cuts through the
  // middle tones. The blue of a sky reads as open window. Inside solid red, the scene's edges are cut out as fine
  // slits, so the shapes stay legible. The paper sits on a lit rice-paper window and shades it a little.
  const JIANZHI = `
float cut(vec2 p) {
  vec3 c = S(p);
  float v = 1. - luma(c), cold = clamp((c.b - max(c.r, c.g)) * 2.5, 0., 1.);
  float tone = clamp(v - .55 * cold + .25 * glowing(p) + .25 * subject(p), 0., 1.);
  float ed = smoothstep(.12, .3, edges(p, 2. * k));
  vec2 q = p / k;
  // crescent moons cut in rows
  vec2 cc = (fract(q / vec2(16., 13.) + vec2(.5 * mod(floor(q.y / 13.), 2.), 0.)) - .5) * vec2(16., 13.);
  float moon = step(length(cc), 4.6) * step(4.2, length(cc - vec2(0., 2.2)));
  // sawtooth bands
  float tooth = abs(fract(q.x / 7.) - .5) * 2.;
  float band = step(fract(q.y / 9.), .28 + .5 * tooth);
  float red = 0.;
  if (tone > .58) red = 1. - moon * step(tone, .82);
  else if (tone > .4) red = band;
  else if (tone > .3) red = step(abs(fract(q.y / 9.) - .5), .1);
  // edges are paper bridges in open ground and slits in solid red
  red = tone > .58 ? red * (1. - step(.5, ed) * step(.3, edges(p, 1. * k))) : max(red, ed);
  // a gap cut round the figure parts it from any red behind it
  float rim = subjectEdge(p, 3. * k) * (1. - subject(p) * .5);
  red *= 1. - step(.25, rim) * step(.5, max(red, subject(p + vec2(3. * k, 0.)) + subject(p - vec2(3. * k, 0.))));
  // a frame of red paper round the cut
  vec2 m = min(p, res - p) / k;
  float edge = min(m.x, m.y);
  if (edge < 54.) red = edge < 14. || edge > 44. ? 1. : 1. - step(.5, fract((p.x + p.y) / k / 20.)) * step(18., edge) * step(edge, 40.);
  return red;
}
void main() {
  vec2 p = px();
  float r = cut(p), s = cut(p - vec2(6., 8.) * k);
  // the window is rice paper lit from behind, brightest in the middle
  vec2 u = p / res - .5;
  vec3 win = mix(vec3(.97, .94, .86), vec3(.86, .82, .72), dot(u, u) * 1.8) * (.95 + .07 * paper(p, 2.5));
  win *= 1. - .22 * s;
  vec3 red = vec3(.76, .07, .1) * (.9 + .16 * paper(p * 1.7, 1.)) + .04 * (noise(p * .02) - .5);
  o = vec4(mix(win, red, r), 1.);
}`;
  Restyle.add({
    name: 'jianzhi', title: 'Chinese paper cutting', family: 'craft',
    post: JIANZHI,
    paint: { line: 0 },
  });

  // ---------- marbling ----------
  // The scene's colours lie on the size like floated paint. A comb drags them into ripples, then a stylus swirls
  // them. Where two colours meet, the paint pushes apart into fine veins of the paper beneath, and every colour
  // drop keeps a paler heart.
  const MARBLE = `
uniform float comb, swirl;
vec2 drag(vec2 p) {
  // a figure is drawn into the size after the combing, as marblers draw flowers, so it keeps its shape
  float calm = 1. - .8 * blurSubject(p, 40. * k);
  vec2 q = p / k;
  float y = q.y + 10. * sin(q.x * .011);
  vec2 d = vec2(sin(y * .052 + 2.4 * fbm(q * .004)) * comb, 0.);
  d.y += sin((q.x + d.x) * .021) * comb * .4;
  d += (vec2(fbm(q * .0045), fbm(q * .0045 + 5.3)) - .5) * swirl;
  return p + d * k * calm;
}
void main() {
  vec2 p = px(), pp = drag(p);
  vec3 c = S(pp);
  // each drop of paint is pale at its heart and darker where it pushed against its neighbours
  vec2 dq = pp / (46. * k), di = floor(dq), df = fract(dq);
  float f1 = 9., f2 = 9.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), o2 = g + .5 + .85 * (vec2(h21(di + g), h21(di + g + 31.7)) - .5);
    float d = length(o2 - df);
    if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
  }
  float rim = smoothstep(.35, 1., f1 / f2);
  c *= .9 + .12 * (1. - rim);
  // fine combed streaks within each colour
  vec2 q = p / k;
  float ph = (pp.y / k) * .45 + fbm(q * .02) * 4.;
  c *= .95 + .06 * sin(ph * 6.2832);
  // where colours meet, the paper shows through in veins edged with a darker line of pigment
  float e1 = edges(pp, 1.2 * k), e2 = edges(pp, 3.5 * k);
  vec3 sheet = vec3(.95, .92, .85);
  c = mix(c, c * .62, smoothstep(.1, .35, e2) * .55);
  c = mix(c, sheet, smoothstep(.12, .3, e1) * .85);
  // the paper takes the colour a little unevenly
  c = mix(sheet, c, .9 + .1 * paper(p, 1.2));
  o = vec4(c * vignette(p, .15), 1.);
}`;
  Restyle.add({
    name: 'marbling', title: 'Paper marbling', family: 'craft',
    post: MARBLE,
    uniforms: () => ({ comb: 22, swirl: 70 }),
    paint: { ink: '#2a2420', line: 1.5 },
  });

  // ---------- ceramics ----------
  // shared GLSL for cobalt brushwork on white glaze, a glaze sheen and tile grids
  const GLAZE = `
// cobalt on tin glaze, 0 bare glaze to 1 the deepest blue
vec3 cobalt(float v) {
  vec3 white = vec3(.95, .945, .91), mid = vec3(.36, .48, .78), deep = vec3(.05, .12, .44);
  return mix(white, mix(mid, deep, smoothstep(.35, 1., v)), smoothstep(0., .4, v));
}
// how much cobalt the painter laid at p, in washes of a few strengths, heavier where a wash pooled at its edge,
// with a darker outline round each shape
float brush(vec2 p, float levels, float line) {
  vec3 c = S(p);
  float cold = clamp((c.b - max(c.r, c.g)) * 3., 0., 1.);
  float v = smoothstep(.18, .9, 1. - luma(c));
  vec2 q = p / k;
  // washes laid in long sideways strokes, so they vary along the stroke rather than in specks
  float stroke = noise(vec2(q.x * .012, q.y * .07)) - .5;
  float w = floor(v * levels + .5 + stroke * .45) / levels;
  // a sky is left as glaze and hatched in fine lines, stronger toward the top
  float hatch = lineScreen(p, .22 + .25 * v, 7. * k, .04) * smoothstep(.15, .5, v) * .55;
  w = mix(w, hatch, cold);
  // the wash pools darker at its edges
  w += .16 * smoothstep(.05, .3, edges(p, 4. * k)) * step(.01, w);
  float ol = smoothstep(.12, .35, edges(p, 1.4 * k)) * line;
  float b = max(w * .72, ol);
  // the brush's hairs leave streaks in the wash
  b *= .88 + .2 * noise(vec2(q.x * .09, q.y * .5));
  return clamp(b, 0., 1.);
}
// a window's light caught in the glaze
float sheen(vec2 p) {
  vec2 u = p / res;
  float soft = smoothstep(.55, 0., length((u - vec2(.28, .2)) * vec2(1., 1.7)));
  float bar = smoothstep(.012, 0., abs(u.x - .2 - u.y * .25)) * smoothstep(.45, .1, u.y);
  return .07 * soft + .08 * bar;
}
`;
  // tiles, each a little off square with a bevelled glaze, and grout between
  const TILES = `
uniform float tile;
// x, y within the tile, 0..1, and the tile's index in zw
vec4 tileAt(vec2 p) { vec2 i = floor(p / (tile * k)); return vec4(p / (tile * k) - i, i); }
vec3 grouted(vec3 col, vec2 p) {
  vec4 tl = tileAt(p);
  vec2 d = min(tl.xy, 1. - tl.xy) * tile;
  float m = min(d.x, d.y);
  // the glaze rolls down at each tile's edge, catching light on the upper left and shade on the lower right
  float bev = smoothstep(6., 0., m);
  vec2 side = step(.5, tl.xy);
  col *= 1. - bev * (.05 + .1 * (side.x + side.y) * .5);
  col += bev * .05 * (1. - side.x) * (1. - side.y);
  // each tile fired a touch differently
  col *= .97 + .05 * hash(tl.zw + 3.1);
  float gr = smoothstep(2.4, 1.2, m);
  return mix(col, vec3(.74, .72, .67) * (.9 + .1 * noise(p * .3)), gr);
}
`;
  // ox-head motifs where four Delft tiles meet
  const DELFT = GLAZE + TILES + `
void main() {
  vec2 p = px();
  vec4 tl = tileAt(p);
  // each tile set a hair off, so the painting jumps a little at the joints
  vec2 sp = p + (vec2(hash(tl.zw), hash(tl.zw + 7.)) - .5) * 3. * k;
  float b = brush(sp, 3., 1.);
  vec2 cn = (tl.xy - step(.5, tl.xy)) * tile;
  float r = length(cn), an = atan(cn.y, cn.x);
  float motif = smoothstep(1.6, .6, abs(r - 11.)) * step(.5, fract(an / 1.5708 * 2. + .25))
    + smoothstep(2.2, 1., abs(r - 18. + 4. * cos(an * 4.)) ) * step(r, 22.);
  b = max(b, clamp(motif, 0., 1.) * .8 * (1. - step(.25, b)));
  vec3 col = cobalt(b);
  col = grouted(col, p);
  col += sheen(p);
  o = vec4(col * vignette(p, .2), 1.);
}`;
  Restyle.add({
    name: 'delft', title: 'Delft blue tiles', family: 'craft',
    post: DELFT,
    uniforms: () => ({ tile: 135 }),
    paint: { ink: '#16243f', line: 2 },
  });

  // An azulejo panel. The scene shrinks into a panel of tiles, framed by a border of pattern tiles in cobalt and
  // ochre whose quarter circles join across the joints.
  const AZULEJO = GLAZE + TILES + `
uniform vec4 panel;
float ring(float r, float a, float w) { return smoothstep(w, w * .5, abs(r - a)); }
void main() {
  vec2 p = px();
  vec4 tl = tileAt(p);
  vec2 sp = p + (vec2(hash(tl.zw), hash(tl.zw + 7.)) - .5) * 2.5 * k;
  vec3 ochre = vec3(.86, .62, .2), blue = vec3(.1, .2, .55), white = vec3(.95, .945, .91);
  vec3 col;
  bool inPanel = all(greaterThan(sp, panel.xy)) && all(lessThan(sp, panel.xy + panel.zw));
  if (inPanel) {
    // the scene, shrunk to fit the panel
    vec2 s = (sp - panel.xy) / panel.zw * res;
    col = cobalt(brush(s, 4., 1.));
  } else {
    // a pattern tile, whose corner quarter rings join into circles, with a flower at the middle and a lattice between
    vec2 u = tl.xy;
    vec2 cn = (u - step(.5, u)) * 2.;
    float rc = length(cn), rm = length(u - .5) * 2., am = atan(u.y - .5, u.x - .5);
    col = white;
    col = mix(col, ochre, smoothstep(.62, .58, rc) * step(.36, rc));
    col = mix(col, blue, ring(rc, .62, .05) + ring(rc, .36, .04));
    float petal = smoothstep(.06, 0., rm - .42 * abs(cos(am * 2.)));
    col = mix(col, blue, petal);
    col = mix(col, ochre, smoothstep(.12, .08, rm));
    col = mix(col, blue, ring(rm, .12, .03));
    float lat = smoothstep(.03, .01, abs(abs(u.x - .5) - abs(u.y - .5)) ) * step(.5, rm) * step(rc, .999) * step(.7, rc);
    col = mix(col, blue, lat * .8);
    col *= .93 + .1 * noise(sp * .2 / k);
  }
  // a blue frame line round the panel
  vec2 dq = abs(sp - (panel.xy + panel.zw * .5)) - panel.zw * .5;
  float fr = max(dq.x, dq.y);
  col = mix(col, blue, smoothstep(4., 2., abs(fr + 6. * k)) );
  col = grouted(col, p);
  col += sheen(p);
  o = vec4(col * vignette(p, .2), 1.);
}`;
  Restyle.add({
    name: 'azulejo', title: 'Azulejo panel', family: 'craft',
    post: AZULEJO,
    uniforms: (o, t, ctx) => { const T = 108 * ctx.S; return { tile: 108, panel: [T, T, ctx.W - 2 * T, ctx.H - 2 * T] }; },
    paint: { ink: '#16243f', line: 2 },
  });

  // Blue-and-white porcelain. A plate lies on dark cloth with the scene in its well and bands round the rim. The well
  // shows the frame round o.look (the set's focus, or the middle), zoomed by o.zoom.
  const PORCELAIN = GLAZE + `
uniform float zoom;
uniform vec2 look;
void main() {
  vec2 p = px(), cen = res * .5;
  float R = .47 * res.y;
  vec2 d = p - cen;
  float r = length(d) / R, a = atan(d.y, d.x);
  vec3 blue = vec3(.08, .16, .5);
  if (r > 1.) {
    // dark linen under the plate, and the plate's soft shadow
    vec3 cloth = vec3(.12, .11, .12) * (.85 + .25 * noise(vec2(p.x * .9, p.y * .05) / k)) * (.9 + .15 * noise(vec2(p.x * .05, p.y * .9) / k));
    float sh = smoothstep(1.16, 1., length(d - vec2(14., 22.) * k) / R);
    o = vec4(cloth * (1. - .6 * sh) * vignette(p, .6), 1.);
    return;
  }
  vec3 col;
  float well = .62;
  if (r < well) {
    vec2 s = look + d * (res.y * .5 / (well * R)) / zoom;
    col = cobalt(brush(s, 2., 1.));
    // heaped cobalt leaves darker specks where the pigment pooled
    float sp = step(.82, noise(s * .5 / k)) * step(.3, brush(s, 2., 0.));
    col = mix(col, blue * .6, sp * .5);
    col = mix(col, blue, smoothstep(.004, 0., abs(r - well + .012)) );
  } else if (r < .74) {
    col = vec3(.95, .945, .91);
    col = mix(col, blue, smoothstep(.006, 0., abs(r - .735)));
  } else {
    float u = (r - .74) / .26, n = 16., cell = fract(a / 6.2832 * n), m = (cell - .5) * 2.;
    col = vec3(.95, .945, .91);
    float lines = smoothstep(.012, 0., abs(u - .03)) + smoothstep(.012, 0., abs(u - .2)) + smoothstep(.012, 0., abs(u - .88));
    // a lattice band, then panels each holding a lotus, then a band of waves
    float lat = step(u, .2) * step(.03, u) * smoothstep(.12, .05, abs(abs(fract(cell * 3.) - .5) - abs(u - .115) * 4.));
    float panelEdge = smoothstep(.04, 0., abs(m) - .92) * step(.2, u) * step(u, .88);
    float pu = (u - .2) / .68;
    float petals = .45 - .25 * abs(cos(atan(pu - .45, m) * 3.));
    float lotus = step(.2, u) * step(u, .88) * smoothstep(.06, 0., length(vec2(m * 1.2, (pu - .45) * 1.6)) - petals);
    float leaf = step(.2, u) * step(u, .88) * step(abs(m), .9) * smoothstep(.05, 0., abs(abs(m) - .9 * (1. - pu)) - .02);
    float wav = step(.88, u) * smoothstep(.05, 0., abs(u - .94 - .025 * sin(cell * 6.2832 * 3.)) - .01);
    float ink = clamp(lines + lat + panelEdge + lotus * .75 + leaf + wav, 0., 1.);
    col = mix(col, cobalt(.85), ink);
    // an iron-brown lip
    col = mix(col, vec3(.45, .3, .2), smoothstep(.975, 1., r));
  }
  // the plate's curve dips in the well and rises through the cavetto to the rim, all under a glossy glaze
  float curve = smoothstep(.6, .78, r) * (1. - smoothstep(.78, .98, r));
  col *= .93 + .08 * curve + .03 * (1. - r);
  vec2 hl = (p - cen + vec2(.3, .38) * R) / R;
  col += .22 * smoothstep(.2, 0., length(hl * vec2(1., 1.8))) + sheen(p) * .6;
  col += .06 * smoothstep(.025, 0., abs(r - .97)) * (.5 + .5 * cos(a + 2.2));
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'porcelain', title: 'Blue-and-white porcelain', family: 'craft',
    defaults: { zoom: 1.25 },
    post: PORCELAIN,
    uniforms: (o, t, ctx) => ({ zoom: o.zoom, look: o.look || o.focus || [ctx.W / 2, ctx.H / 2] }),
    paint: { ink: '#16243f', line: 2.5 },
  });

  // Goryeo celadon. Jade glaze pools darker where the scene is deep, over the scene's lines inlaid in black slip
  // and its pale shapes and the figure in white. The scene sits in a roundel ringed in white and black, and white
  // cranes and clouds fly round it. A fine crackle runs through the glaze.
  const CELADON = GLAZE + `
float bird(vec2 v) {
  // a crane flying, a wide shallow V of wings and a long neck
  float wing = abs(v.y + abs(v.x) * .45 - 2.) - 2.2 + abs(v.x) * .12;
  float body = length(v * vec2(.35, 1.)) - 3.;
  return min(max(wing, abs(v.x) - 26.), body);
}
void main() {
  vec2 p = px(), cen = res * .5;
  float R = .42 * res.y, r = length(p - cen) / R;
  vec3 jade = vec3(.56, .68, .58), deep = vec3(.28, .43, .36), white = vec3(.93, .92, .86), black = vec3(.1, .11, .1);
  float pool = .3 + .2 * fbm(p / k * .006);
  vec3 col;
  float wslip = 0., bslip = 0.;
  if (r < 1.) {
    vec2 s = cen + (p - cen) * (res.y * .5 / R);
    vec3 c = S(s);
    float v = 1. - luma(c);
    // the glaze pools deep where the scene is dark, as it does over carving
    pool = mix(pool, .05 + 1.05 * pow(v, 1.2), .8);
    bslip = smoothstep(.12, .3, edges(s, 1.6 * k));
    wslip = max(step(.82, luma(c)) * (1. - subject(s)), subject(s) * (1. - bslip));
    // a sun or a lamp is inlaid as a white disc
    wslip = max(wslip, step(.5, glowing(s)) * (1. - bslip) * .85);
  } else {
    vec2 q = (p - cen) / k;
    vec4 cc = cells(p, 250. * k, .6);
    vec2 v = (p - cc.xy) / k * .45;
    float kind = h21(cc.xy);
    if (kind < .45) wslip = smoothstep(1., -1., bird(v));
    else if (kind < .75) {
      // a cloud scroll in white with a black curl
      float cr = length(v - vec2(0., 2.));
      wslip = smoothstep(1., 0., abs(length(v * vec2(.6, 1.)) - 9.) - 2.) * step(0., v.y);
      bslip = smoothstep(1., 0., abs(cr - 4.) - .8) * step(v.x, 0.);
    }
  }
  // the roundel's rings
  wslip = max(wslip, smoothstep(.012, .008, abs(r - 1.02)));
  bslip = max(bslip, smoothstep(.006, .003, abs(r - 1.045)) + smoothstep(.006, .003, abs(r - .993)));
  col = mix(jade, deep, clamp(pool, 0., 1.));
  // the glaze runs bluer where it is thin and greyer where it is thick, with tiny bubbles caught in it
  col = mix(col, col * vec3(.92, 1., 1.08), fbm(p / k * .003 + 7.));
  col += .06 * step(.992, hash(floor(p / (3. * k)))) * noise(p / k * .5);
  // the slip shows through the glaze, softened by it
  col = mix(col, white * .92 + jade * .08, wslip * .9);
  col = mix(col, black + jade * .12, clamp(bslip, 0., 1.) * .9);
  // crackle
  vec4 cr = cells(p + (vec2(noise(p * .02 / k), noise(p * .02 / k + 3.)) - .5) * 18. * k, 64. * k, 1.);
  col *= 1. - .22 * smoothstep(1.3 * k, .3 * k, cr.w);
  col += sheen(p) * 1.4 + .05 * smoothstep(.9, .2, r) * (1. - step(1., r));
  o = vec4(col * vignette(p, .3), 1.);
}`;
  Restyle.add({
    name: 'celadon', title: 'Goryeo celadon', family: 'craft',
    post: CELADON,
    paint: { ink: '#151515', line: 2 },
  });

  // Kintsugi. The scene is glazed on a slab of ceramic that has broken into a few shards, each set back a hair out
  // of line, and mended with raised gold seams that swell and thin along each crack.
  const KINTSUGI = GLAZE + `
// the shards, as the nearest of a few points and the distance to the crack between it and the next, with some
// cracks left unbroken so the breaks run in long lines
vec4 shard(vec2 p, float cell) {
  vec2 q = p / cell, i = floor(q), f = fract(q), best = vec2(0.), bi = vec2(0.);
  float d1 = 1e9;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), o2 = g + .5 + .8 * (vec2(h21(i + g), h21(i + g + 31.7)) - .5);
    float d = dot(o2 - f, o2 - f);
    if (d < d1) { d1 = d; best = o2; bi = i + g; }
  }
  float e = 1e9;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 g = floor(best) + vec2(x, y), o2 = g + .5 + .8 * (vec2(h21(i + g), h21(i + g + 31.7)) - .5);
    vec2 gi = i + g;
    if (dot(o2 - best, o2 - best) < 1e-5) continue;
    // a crack between two shards only if their pair is broken
    if (h21(bi + gi + bi * gi * .37) < .35) continue;
    e = min(e, dot(.5 * (best + o2) - f, normalize(o2 - best)));
  }
  return vec4(bi, e * cell, d1);
}
void main() {
  vec2 p = px();
  vec2 pn = p + (vec2(fbm(p / k * .006), fbm(p / k * .006 + 4.)) - .5) * 110. * k + (vec2(noise(p / k * .05), noise(p / k * .05 + 2.)) - .5) * 9. * k;
  vec4 sh = shard(pn, 430. * k);
  vec2 off = (vec2(h21(sh.xy), h21(sh.xy + 5.)) - .5) * 5. * k;
  vec3 c = S(p + off);
  // overglaze enamels are a touch soft and pale, under a clear glossy glaze with a fine craze
  c = mix(saturation(c, .9), vec3(.96, .94, .88), .1);
  vec4 cz = cells(p, 52. * k, 1.);
  c *= 1. - .08 * smoothstep(1. * k, .2 * k, cz.w);
  c *= .95 + .1 * h21(sh.xy);
  // hairline cracks off the main breaks, filled with gold too
  float hair = smoothstep(.012, .0, abs(fbm(pn / k * .004 + 3.) - .5)) * step(.5, fbm(pn / k * .003 + 9.));
  float w = (3.2 + 4.6 * noise(pn / k * .008)) * k;
  float seam = max(smoothstep(w, w * .6, sh.z), hair * .8);
  // the urushi under the gold shows as a thin dark line at each seam's edge
  c *= 1. - .45 * smoothstep(w * 1.5, w * 1.05, sh.z) * (1. - seam);
  // the gold is brightest along the seam's ridge and darker at its shoulders, and catches the light unevenly
  float across = clamp(sh.z / w, 0., 1.);
  vec3 gold = mix(vec3(.62, .43, .12), vec3(1., .86, .48), (1. - across * across) * (.65 + .45 * noise(pn / k * .08)));
  gold += .35 * pow(1. - across, 8.) * step(.6, noise(pn / k * .03));
  vec3 col = mix(c, gold, seam);
  // a shadow along the seam's lower side, where the gold stands proud
  float drop = smoothstep(w * 1.9, w, shard(pn - vec2(1.5, 2.5) * k, 430. * k).z) * (1. - seam);
  col *= 1. - .18 * drop;
  // each shard sits at its own slight tilt, so the window's reflection breaks at the seams
  vec2 u = p / res, tilt = (vec2(h21(sh.xy + 2.), h21(sh.xy + 9.)) - .5) * .16;
  float win = smoothstep(.42, .05, length((u + tilt - vec2(.3, .24)) * vec2(1., 1.5)));
  col += (1. - seam) * (.16 * win + .05 * smoothstep(.02, 0., abs(u.x + tilt.x - .62 + u.y * .35)) * smoothstep(.7, .2, u.y));
  col += sheen(p) * .5;
  o = vec4(col * vignette(p, .25), 1.);
}`;
  Restyle.add({
    name: 'kintsugi', title: 'Kintsugi', family: 'craft',
    post: KINTSUGI,
    paint: { ink: '#2a2420', line: 1.5 },
  });

  // Khokhloma lacquer. The sky and the darks are black lacquer, warm reds are cinnabar and the rest is gold leaf
  // drawn over in black. Gold and red grass curls with berry clusters grow over the black. A deep gloss lies
  // over it all.
  const LACQUER = GLAZE + `
// a grass curl, a stroke that sweeps up from its stem and winds in on itself, thinning toward the tip
float curl(vec2 v, float side) {
  float d = 1e9;
  vec2 a = vec2(-22. * side, 18.);
  for (int i = 1; i <= 14; i++) {
    float u = float(i) / 14., th = 3.6 - u * 7.5, r = 16. * (1. - u * .78);
    vec2 b = vec2(side * cos(th) * r, -sin(th) * r - 4.);
    vec2 ab = b - a, ap = v - a;
    float h = clamp(dot(ap, ab) / dot(ab, ab), 0., 1.);
    d = min(d, length(ap - ab * h) - mix(2.6, .5, u));
    a = b;
  }
  return smoothstep(.8, -.4, d);
}
// a leaf, a pointed oval
float leaf(vec2 v) { return smoothstep(.8, -.4, length(v * vec2(1., 2.4)) - 9. + abs(v.x) * .35); }
void main() {
  vec2 p = px();
  vec3 c = S(p);
  float l = luma(c), red = c.r - max(c.g, c.b), cold = c.b - max(c.r, c.g);
  vec3 black = vec3(.03, .025, .025), cin = vec3(.72, .1, .07), gold = vec3(.86, .64, .24);
  // gold leaf under amber varnish has a warm grain and a metallic shimmer
  vec3 g = gold * (.8 + .3 * noise(p / k * .25) + .15 * noise(p / k * .03));
  vec3 col;
  float isBlack = max(step(.12, cold), step(l, .22));
  float isRed = (1. - isBlack) * step(.16, red);
  col = mix(g, cin * (.9 + .15 * noise(p / k * .2)), isRed);
  col = mix(col, black, isBlack);
  // drawn over the gold and red in black, and the black edged in gold
  float ed = smoothstep(.15, .4, edges(p, 1.4 * k));
  col = mix(col, isBlack > .5 ? g : black, ed * .9);
  if (isBlack > .5 && ed < .1) {
    // grass curls and berries in the black ground
    vec4 cc = cells(p, 74. * k, .7);
    vec2 v = (p - cc.xy) / k;
    float kind = h21(cc.xy);
    float ink = 0.;
    vec3 inkc = g;
    if (kind < .5) ink = curl(rot2(v, (kind - .25) * 2.), kind < .25 ? 1. : -1.);
    else if (kind < .68) ink = leaf(rot2(v, kind * 20.));
    else if (kind < .85) {
      // a cluster of berries, each with a glint of gold
      for (int i = 0; i < 3; i++) {
        vec2 bp = vec2(cos(float(i) * 2.1 + kind * 9.), sin(float(i) * 2.1 + kind * 9.)) * 6.;
        ink = max(ink, smoothstep(5.6, 4.6, length(v - bp)));
        ink = max(ink, 2. * smoothstep(1.6, .8, length(v - bp + vec2(1.6, 1.8))));
      }
      inkc = ink > 1.5 ? g : cin;
      ink = min(ink, 1.);
    }
    // the curls stay clear of the scene's shapes
    ink *= step(.5, 1. - smoothstep(.05, .2, edges(p, 14. * k)));
    col = mix(col, inkc, ink);
  }
  // the gloss is a broad window reflection and a bright streak, deepest in the black
  vec2 u = p / res;
  float gl = .12 * smoothstep(.5, 0., length((u - vec2(.32, .25)) * vec2(1., 1.6)))
    + .1 * smoothstep(.02, 0., abs(u.x - .7 + u.y * .3)) * smoothstep(.6, .2, u.y);
  col += gl * mix(vec3(1.), vec3(.6), isBlack);
  o = vec4(col * vignette(p, .35), 1.);
}`;
  Restyle.add({
    name: 'lacquer', title: 'Khokhloma lacquer', family: 'craft',
    post: LACQUER,
    paint: { ink: '#0a0808', line: 2 },
  });
});
