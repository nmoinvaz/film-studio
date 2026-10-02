// Restyle textile: styles stitched, pieced, woven and dyed in cloth.
//   crossstitch  cross-stitch: X stitches on an aida grid in floss colours, backstitched round the figure, in a hoop
//   otomi        Otomi embroidery: flat shapes in dense satin stitch, in bold threads on white cotton
//   sashiko      sashiko: white running stitches on indigo, outlining the scene and filling its tones with patterns
//   quilt        a log-cabin quilt: the scene pieced from printed fabric strips, puffed between hand quilting
//   mola         mola reverse appliqué: channels cut through layers of cloth in echoes of every outline
//   bojagi       bojagi: translucent ramie pieced in panels, small where the scene has detail, dark-seamed like leading
//   kente        kente: woven strips sewn edge to edge, warp bands and weft blocks of checks over the scene's colours
//   huipil       huipil brocade: the scene in weft floats on a cream ground, filled with diamonds, stars and birds
//   batik        batik: wax-resist dyes in soga brown and indigo, canting lines, isen-isen fills and crackle
//   adire        adire: indigo resist-dyed in three depths, with tied circles, stitched dashes and starch-paste crosses
//   bogolan      bogolan mud cloth: cream, ochre and mud on handwoven strips, painted with dots and crosshatching
//   ankara       Ankara wax print: saturated colours, big repeating motifs, an off-register key line and wax crackle
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('../restyle.js'));
  else factory(root.Restyle);
})(typeof self !== 'undefined' ? self : this, function (Restyle) {
  'use strict';
  const TAU = Math.PI * 2;
  const vec3 = c => { const [r, g, b] = Restyle.hex(c); return `vec3(${(r / 255).toFixed(3)}, ${(g / 255).toFixed(3)}, ${(b / 255).toFixed(3)})`; };

  // ---------- shared GLSL ----------
  // hue, saturation and value; a hash per colour, to pick things per patch; plain-woven cloth; and a length of thread
  const TEX = `
#define PI 3.14159265
vec3 hsv(vec3 c) {
  vec4 K = vec4(0., -1. / 3., 2. / 3., -1.);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  return vec3(abs(q.z + (q.w - q.y) / (6. * d + 1e-10)), d / (q.x + 1e-10), q.x);
}
float cid(vec3 c) { return hash(floor(c.rg * 15. + .5) + floor(c.b * 15. + .5) * vec2(17.3, 31.7)); }
// plain weave with threads s px apart: about .82 in the dips to 1.08 on the crown of each thread
float weave(vec2 p, float s) {
  vec2 q = p / s, i = floor(q), f = fract(q) - .5;
  float warp = step(mod(i.x + i.y, 2.), .5);
  float across = mix(f.y, f.x, warp), along = mix(f.x, f.y, warp);
  float sh = (.5 + .5 * cos(across * TAU)) * (.85 + .15 * cos(along * PI));
  return .82 + .26 * sh + .05 * (h21(i) - .5);
}
// a length of thread across a stroke: x is the distance across it (0 at the middle, 1 at its edge), al how far
// along it; returns the shade of a round, plied thread lit from the upper left
float ply(float x, float al, float twist) {
  float round = sqrt(max(0., 1. - x * x));
  return (.55 + .5 * round) * (.88 + .12 * sin((al * twist + x * 1.3) * TAU));
}
`;

  // ---------- crossstitch ----------
  // the floss colours a picture is stitched in
  const FLOSS = ['#f4efe4', '#e8c547', '#f08a24', '#c8102e', '#7a1f2b', '#e88aa0', '#2e7d32', '#7cb342', '#1b4f8a', '#6fa8dc', '#2b2d42',
    '#5d4037', '#a1887f', '#d7b98e', '#212121', '#9fb3c8'];
  // Each cell of the aida takes the floss nearest the frame's colour and is stitched as an X, the second leg over the
  // first. Near-white cells are left bare, as stitchers leave the cloth for clouds and highlights. The figure is
  // outlined in dark backstitch. Outside the hoop the cloth is bare and gathered.
  const CROSS_POST = TEX + `
uniform vec3 hoop;
uniform float cs;
// a leg of an X: d its distance from the stitch's line and al how far along it, in cells; returns its coverage
float leg(float d, float al, float w, out float shade) {
  float len = .7071;
  float wq = w * (.55 + .45 * smoothstep(len, len - .22, abs(al)));
  float x = d / wq;
  shade = ply(min(x, 1.), al, 3.2);
  return (1. - smoothstep(.82, 1., x)) * step(abs(al), len);
}
void main() {
  vec2 p = px();
  float c = cs * k;
  vec2 cell = floor(p / c), f = p / c - cell - .5, cen = (cell + .5) * c;
  // the aida: little blocks of woven thread, holes at every corner of the grid
  float hole = smoothstep(.16, .07, length(abs(f) - .5));
  vec3 col = vec3(.92, .9, .84) * (.92 + .08 * cos(f.x * TAU * 2.) * cos(f.y * TAU * 2.)) * (.97 + .04 * noise(p * .05));
  float rh = length(cen - hoop.xy);
  if (rh < hoop.z - c * .6) {
    vec3 fl = nearest(S(cen) * .65 + blur(cen, c * .4) * .35);
    vec3 hv = hsv(fl);
    if (!(hv.z > .9 && hv.y < .12)) {
      fl *= 1. + (h21(cell) - .5) * .07;
      // the cloth between the legs sits in their shadow
      col *= .78;
      float w = .29, sb, st;
      // the first leg runs from the upper left, the second, on top, from the lower left
      float cb = leg(abs(f.x - f.y) * .7071, (f.x + f.y) * .7071, w, sb);
      float dt = abs(f.x + f.y) * .7071;
      float ct = leg(dt, (f.x - f.y) * .7071, w, st);
      col = mix(col, fl * sb, cb);
      col *= 1. - .3 * smoothstep(w * 1.7, w * .9, dt) * (1. - ct) * cb;
      col = mix(col, fl * (st + .08), ct);
    } else col = mix(col, vec3(.52, .5, .45), hole);
    // backstitch round the figure in dark brown floss
    float e = subjectEdge(p, 1.6 * k);
    float bs = smoothstep(.2, .55, e);
    col = mix(col, vec3(.17, .12, .1) * ply(1. - bs, dot(p, vec2(.7071)) / (c * .5), 2.), bs * .95);
  } else {
    // the cloth gathers in soft folds outside the hoop
    vec2 d = p - hoop.xy;
    col = mix(col, vec3(.52, .5, .45), hole);
    float fold = .5 + .5 * sin(atan(d.y, d.x) * 17. + noise(vec2(atan(d.y, d.x) * 3., 0.)) * 3.);
    col *= 1. - .06 * fold * smoothstep(hoop.z, hoop.z + 200. * k, length(d));
  }
  col *= vignette(p, .25);
  o = vec4(col, 1.);
}`;
  function hoopOf(ctx, o) { return o.hoop || [ctx.W / 2, ctx.H * 0.53, 0.43 * ctx.H]; }

  // ---------- otomi ----------
  const OTOMI = { red: '#d7263d', orange: '#f28c28', yellow: '#f2c230', green: '#2f9e44', teal: '#0f9aa8', blue: '#2b59c3', purple: '#7b3fa0',
    magenta: '#c2185b', indigo: '#1d2257', cloth: '#f6f3ec' };
  // Each patch of colour is stitched in the bold thread nearest its hue, in satin stitch: long parallel stitches
  // laid side by side, each patch at its own angle, so the floss catches the light differently from one shape to the
  // next. Light colours and blue sky are left as white cloth, and a hair of cloth shows between shapes. mono stitches
  // everything in one colour.
  const OTOMI_POST = TEX + `
uniform vec4 mono;
const vec3 CLOTH = ${vec3(OTOMI.cloth)};
vec3 otomiThread(vec3 c) {
  vec3 h = hsv(c);
  if (h.z < .32 && h.y < .6) return ${vec3(OTOMI.indigo)};
  vec3 th[8] = vec3[8](${['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'magenta'].map(n => vec3(OTOMI[n])).join(', ')});
  float hs[8] = float[8](.0, .07, .14, .33, .5, .62, .76, .9);
  float bd = 9.; vec3 b = th[0];
  for (int i = 0; i < 8; i++) { float d = abs(h.x - hs[i]); d = min(d, 1. - d); if (d < bd) { bd = d; b = th[i]; } }
  return mono.w > .5 ? mono.rgb : b;
}
void main() {
  vec2 p = px();
  vec3 c = S(p), h = hsv(c);
  float cloth = step(.8, luma(c)) + step(h.y, .3) * step(.62, luma(c));
  cloth += (1. - step(.5, subject(p))) * step(c.r + .12, c.b) * step(c.g + .12, c.b) * step(.4, luma(c));
  // white cotton
  vec3 col = CLOTH * weave(p, 2.6 * k) * (.97 + .04 * noise(p * .01));
  if (cloth < .5 && edges(p, 1.3 * k) < .3) {
    vec3 th = otomiThread(c);
    float id = cid(th);
    float ang = floor(id * 4.) * .785 + (fract(id * 7.) - .5) * .35 + .25 * (noise(p * .003) - .5);
    // the figure's stitches lie across those of whatever is behind it in the same thread
    ang += step(.5, subject(p)) * 1.1;
    vec2 q = rot2(p, -ang);
    float sw = 3.4 * k, L = 24. * k;
    float row = floor(q.y / sw), fy = fract(q.y / sw) - .5;
    float off = h21(vec2(row, 7.)) * L, fx = fract((q.x + off) / L), seg = floor((q.x + off) / L);
    float across = cos(fy * PI);
    // floss sheen depends on the stitches' angle to the light
    float sheen = .5 + .5 * cos(2. * ang - 1.1);
    vec3 s = th * (.6 + .42 * across) * (1. + (h21(vec2(row, seg)) - .5) * .08);
    s += pow(across, 8.) * (.12 + .22 * sheen) * mix(th, vec3(1.), .5);
    s *= 1. - .35 * smoothstep(.04, 0., min(fx, 1. - fx));
    col = s;
  }
  col *= vignette(p, .2);
  o = vec4(col, 1.);
}`;
  // a white cloth with the flowers, birds and sun of a Tenango embroidery
  function otomiBackdrop(f, t, o, ctx) {
    const { W, H, S, path, curve } = ctx, C = OTOMI;
    f.fillStyle = C.cloth; f.fillRect(0, 0, W, H);
    const [sx, sy, sr] = o.sun || [W / 2, H * 0.4, 200 * S];
    // the sun, with a ring of pointed rays
    const at = (a, r) => [sx + Math.cos(a) * sr * r, sy + Math.sin(a) * sr * r];
    f.fillStyle = C.yellow;
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; f.fill(path([at(a - 0.11, 0.98), at(a, 1.32), at(a + 0.11, 0.98)])); }
    f.fillStyle = C.orange; f.beginPath(); f.arc(sx, sy, sr * 0.92, 0, TAU); f.fill();
    f.fillStyle = C.red; f.beginPath(); f.arc(sx, sy, sr * 0.58, 0, TAU); f.fill();
    f.fillStyle = C.yellow; f.beginPath(); f.arc(sx, sy, sr * 0.3, 0, TAU); f.fill();
    // n petals round (x, y), each an ellipse rx by ry centred d out
    const petals = (x, y, n, d, rx, ry, a0 = 0) => {
      for (let i = 0; i < n; i++) {
        f.save(); f.translate(x, y); f.rotate(a0 + i / n * TAU);
        f.beginPath(); f.ellipse(d, 0, rx, ry, 0, 0, TAU); f.fill(); f.restore();
      }
    };
    // flowers on curling stems, with leaves
    const flower = (x, y, r, petal, heart, stemTo) => {
      f.strokeStyle = C.green; f.lineWidth = 14 * S; f.lineCap = 'round';
      f.stroke(curve([[x, y], [x + (stemTo[0] - x) * 0.3 + 60 * S, (y + stemTo[1]) / 2], stemTo], false));
      f.fillStyle = C.green;
      for (const s of [-1, 1]) {
        const lx = x + (stemTo[0] - x) * 0.55 + s * 10 * S, ly = y + (stemTo[1] - y) * 0.55;
        f.save(); f.translate(lx, ly); f.rotate(s * 0.9); f.beginPath(); f.ellipse(s * 45 * S, 0, 50 * S, 18 * S, 0, 0, TAU); f.fill(); f.restore();
      }
      f.fillStyle = petal;
      petals(x, y, 8, r * 0.62, r * 0.48, r * 0.22);
      f.fillStyle = heart; f.beginPath(); f.arc(x, y, r * 0.3, 0, TAU); f.fill();
    };
    flower(250 * S, 330 * S, 120 * S, C.magenta, C.yellow, [300 * S, 1000 * S]);
    flower(1640 * S, 380 * S, 130 * S, C.blue, C.orange, [1590 * S, 1000 * S]);
    flower(520 * S, 700 * S, 80 * S, C.orange, C.magenta, [480 * S, 1000 * S]);
    flower(1380 * S, 760 * S, 85 * S, C.purple, C.yellow, [1420 * S, 1000 * S]);
    // birds, each a teardrop body with a fanned tail, a wing, a crest and a beak
    const bird = (x, y, s, dir, body, wing) => {
      f.save(); f.translate(x, y); f.scale(s * dir * S, s * S);
      f.fillStyle = body;
      for (let i = -1; i <= 1; i++) { f.save(); f.rotate(Math.PI + i * 0.35); f.beginPath(); f.ellipse(70, 0, 45, 14, 0, 0, TAU); f.fill(); f.restore(); }
      f.beginPath(); f.ellipse(0, 0, 62, 38, -0.15, 0, TAU); f.fill();
      f.beginPath(); f.arc(52, -30, 24, 0, TAU); f.fill();
      f.fillStyle = OTOMI.orange; f.fill(path([[72, -36], [100, -28], [72, -22]]));
      f.fillStyle = wing; f.beginPath(); f.ellipse(-8, -6, 36, 18, -0.4, 0, TAU); f.fill();
      f.fillStyle = OTOMI.red; f.fill(path([[40, -50], [48, -76], [58, -52]]));
      f.fillStyle = OTOMI.cloth; f.beginPath(); f.arc(58, -34, 5, 0, TAU); f.fill();
      f.strokeStyle = body; f.lineWidth = 6; f.beginPath(); f.moveTo(-6, 34); f.lineTo(-10, 62); f.moveTo(12, 34); f.lineTo(14, 62); f.stroke();
      f.restore();
    };
    bird(470 * S, 230 * S, 1.3, 1, C.teal, C.magenta);
    bird(1380 * S, 200 * S, 1.2, -1, C.purple, C.yellow);
    bird(1780 * S, 760 * S, 1, -1, C.red, C.blue);
    bird(130 * S, 760 * S, 1, 1, C.blue, C.orange);
    // small blossoms scattered between
    const blossoms = [[700, 160, C.red], [1180, 120, C.green], [130, 560, C.orange], [1800, 560, C.magenta], [700, 930, C.blue], [1220, 960, C.red],
      [880, 960, C.green]];
    for (const [x, y, c] of blossoms) { f.fillStyle = c; petals(x * S, y * S, 4, 16 * S, 15 * S, 8 * S, 0.4); }
  }

  // ---------- sashiko ----------
  // White cotton running stitches on indigo. The scene's edges are outlined in stitches, and each patch is filled
  // with a pattern by how light it is: the darkest stay plain indigo, then rows of running stitch, a diamond lattice,
  // linked circles (shippo), and fish-scale waves (seigaiha) for the lightest.
  const SASHIKO_POST = TEX + `
const vec3 INDIGO = vec3(.1, .15, .3), THREAD = vec3(.94, .92, .87);
// a running stitch along a line: d px from the line and al px along it; returns coverage and the thread's shade
float stitch(float d, float al, float L, float gap, float w, inout float shade) {
  float x = (fract(al / L) - .5) * L, hl = L * (1. - gap) * .5;
  float r = length(vec2(max(abs(x) - hl, 0.), d)) / w;
  float cov = 1. - smoothstep(.75, 1., r);
  if (cov > 0.) shade = ply(min(r, 1.), x / (L * .5), 2.5);
  return cov;
}
float lineDist(float v, float s) { return abs(fract(v / s) - .5) * s; }
// seigaiha: overlapping scallops of concentric arcs, s px across; returns the distance to the nearest arc and the
// angle along it
vec2 seigaiha(vec2 p, float s) {
  vec2 q = p / s;
  float j0 = floor(q.y * 2.), best = -1.;
  vec2 bc = vec2(0.);
  for (int dj = 0; dj < 4; dj++) {
    float j = j0 + float(dj);
    float ox = mod(j, 2.);
    vec2 c = vec2(round((q.x - ox) / 2.) * 2. + ox, j * .5);
    if (length(q - c) < 1. && q.y <= c.y + .02) { best = j; bc = c; }
  }
  vec2 d = q - bc;
  float r = length(d), ring = abs(r * 4. - round(r * 4.)) * s * .25;
  if (r < .2) ring = 1e3;
  return vec2(ring, atan(d.y, d.x) * r * s);
}
void main() {
  vec2 p = px();
  // the indigo, a little faded and rubbed in patches
  vec3 col = INDIGO * weave(p, 3. * k) * (.85 + .3 * fbm(p * .0025));
  col = mix(col, col * vec3(1.15, 1.2, 1.3), smoothstep(.55, .8, fbm(p * .006 + 3.)) * .5);
  vec3 c = S(p);
  float L = luma(c), lvl = floor(clamp(L * 5.2 - .2, 0., 4.));
  float w = 1.9 * k, cov = 0., sh = 1.;
  // patterns fill each patch by its lightness
  if (lvl == 1.) cov = max(cov, stitch(lineDist(p.y, 16. * k), p.x + h21(vec2(floor(p.y / (16. * k)), 3.)) * 20. * k, 15. * k, .42, w, sh));
  else if (lvl == 2.) {
    float s = 22. * k;
    cov = max(cov, stitch(lineDist(p.x + p.y, s * 1.414) * .7071, (p.x - p.y) * .7071, 13. * k, .4, w, sh));
    cov = max(cov, stitch(lineDist(p.x - p.y, s * 1.414) * .7071, (p.x + p.y) * .7071 + 6. * k, 13. * k, .4, w, sh));
  } else if (lvl == 3.) {
    float s = 44. * k;
    for (int g = 0; g < 2; g++) {
      vec2 q = p + float(g) * s * .5, f = (fract(q / s) - .5) * s;
      float r = length(f);
      cov = max(cov, stitch(abs(r - s * .5), atan(f.y, f.x) * s * .5, 12. * k, .42, w, sh));
    }
  } else if (lvl == 4.) {
    vec2 sg = seigaiha(p, 46. * k);
    cov = max(cov, stitch(sg.x, sg.y, 11. * k, .42, w, sh));
  }
  // every edge in the scene is outlined in running stitch, the stitches laid along the edge
  vec3 a = S(p + vec2(2. * k, 0.)) - S(p - vec2(2. * k, 0.)), b = S(p + vec2(0., 2. * k)) - S(p - vec2(0., 2. * k));
  float jxx = dot(a, a), jyy = dot(b, b), jxy = dot(a, b);
  float ang = .5 * atan(2. * jxy, jxx - jyy) + PI * .5;
  float e = edges(p, 1.5 * k), sh2 = 1.;
  vec2 tng = vec2(cos(ang), sin(ang));
  float oc = stitch((1. - smoothstep(.15, .6, e)) * 3.5 * k, dot(p, tng), 12. * k, .36, w * 1.15, sh2);
  oc *= smoothstep(.12, .3, e);
  // the figure is outlined twice as boldly
  float se = subjectEdge(p, 1.5 * k);
  oc = max(oc, smoothstep(.2, .5, se) * step(.5, fract(dot(p, tng) / (10. * k) + .2)));
  if (oc > cov) { cov = oc; sh = sh2; }
  col = mix(col, THREAD * sh * (.95 + .08 * noise(p * .2)), cov);
  col *= vignette(p, .3);
  o = vec4(col, 1.);
}`;

  // ---------- quilt ----------
  const FABRIC = ['#b23a3a', '#e07b39', '#e8c15a', '#f3ead6', '#6b8e4e', '#2f5d50', '#3c6e9f', '#9cc0d8', '#26324f', '#7a4b8c', '#d98fa5',
    '#7a5236', '#c9a27a', '#4a4a4a', '#e6d3b0', '#8aa86b'];
  // Each block is a log cabin: a centre square, then strips laid round it clockwise, each running the full length of
  // the side it goes on, three rounds out. Blocks over the figure are half size, for detail. Each piece takes the
  // fabric nearest the scene's colour at its middle, printed with a small calico, gingham or stripe, and the two
  // halves of a block across its diagonal are a shade apart, as log cabins are. Hand quilting runs in diagonal lines
  // and puffs the cloth between them, and a binding runs round the edge.
  const QUILT_POST = TEX + `
uniform float block;
// the piece of a log-cabin block that p is in, from its centre: returns the piece's rect (x0, y0, x1, y1) and in
// side which side of the block it is on (0 the centre, 1 right, 2 bottom, 3 left, 4 top)
vec4 cabin(vec2 d, float B, out float side, out float ring) {
  float a0 = B * .15, w = (B * .5 - a0) / 3.;
  float m = max(abs(d.x), abs(d.y));
  side = 0.; ring = 0.;
  if (m <= a0) return vec4(-a0, -a0, a0, a0);
  ring = min(floor((m - a0) / w), 2.);
  float e = a0 + ring * w;
  if (d.x > e && d.y >= -e && d.y <= e) { side = 1.; return vec4(e, -e, e + w, e); }
  if (d.y > e && d.x >= -e) { side = 2.; return vec4(-e, e, e + w, e + w); }
  if (d.x < -e && d.y >= -e) { side = 3.; return vec4(-e - w, -e, -e, e + w); }
  side = 4.; return vec4(-e - w, -e - w, e + w, -e);
}
void main() {
  vec2 p = px();
  float B = block * k, bind = 22. * k;
  vec2 bi = floor(p / B), bc = (bi + .5) * B;
  // a block with the figure in it is pieced as four half-size blocks
  float sub = 0.;
  for (int i = 0; i < 9; i++) sub = max(sub, subject(bc + (vec2(mod(float(i), 3.), floor(float(i) / 3.)) - 1.) * B * .4));
  if (sub > .5) { B *= .5; bi = floor(p / B); bc = (bi + .5) * B; }
  float side, ring;
  vec4 r = cabin(p - bc, B, side, ring);
  // long strips are pieced from shorter lengths
  vec2 rs = r.zw - r.xy;
  float segs = max(1., floor(max(rs.x, rs.y) / (rs.x > rs.y ? rs.y * 2.6 : rs.x * 2.6)));
  vec2 d = p - bc;
  if (rs.x > rs.y) { float sl = rs.x / segs, i = clamp(floor((d.x - r.x) / sl), 0., segs - 1.); r.x += i * sl; r.z = r.x + sl; }
  else { float sl = rs.y / segs, i = clamp(floor((d.y - r.y) / sl), 0., segs - 1.); r.y += i * sl; r.w = r.y + sl; }
  vec2 pc = bc + (r.xy + r.zw) * .5;
  vec3 fab = mix(S(pc), nearest(blur(pc, min(r.z - r.x, r.w - r.y) * .4)), .6);
  // neighbouring strips of one colour are cut from different fabrics a shade apart
  fab *= .9 + .2 * h21(pc * .71 + 3.);
  // light and dark halves across the block's diagonal
  fab *= side == 1. || side == 2. ? .9 : (side == 0. ? 1. : 1.08);
  float id = h21(pc * .37);
  // the print on each piece
  vec2 q = p / k;
  float kind = floor(id * 5.), prt = 0.;
  if (kind == 1.) prt = step(length(fract(q / 7. + id) - .5), .17);
  else if (kind == 2.) prt = .5 * (step(.5, fract(q.x / 10.)) + step(.5, fract(q.y / 10.)));
  else if (kind == 3.) prt = step(.62, fract((rs.x > rs.y ? q.y : q.x) / 6.));
  else if (kind == 4.) {
    // a sprig of three tiny flowers
    vec2 g = fract(q / 13. + id * 3.) - .5;
    prt = step(length(g - vec2(.13, 0.)), .1) + step(length(g + vec2(.1, .1)), .08) + step(length(g + vec2(-.05, .14)), .07);
  }
  vec3 inkc = luma(fab) > .5 ? fab * .72 : mix(fab, vec3(1.), .35);
  vec3 col = mix(fab, inkc, clamp(prt, 0., 1.) * .55) * weave(p, 1.6 * k);
  // seams sink a little, the cloth puffs up between the quilting lines
  float ds = min(min(d.x - r.x, r.z - d.x), min(d.y - r.y, r.w - d.y));
  col *= .62 + .38 * smoothstep(0., 3. * k, ds);
  col *= .97 + .06 * smoothstep(3. * k, 9. * k, ds);
  float qs = B * 1.4142, u1 = (p.x + p.y) / qs, u2 = (p.x - p.y) / qs;
  float qd = min(abs(fract(u1) - .5), abs(fract(u2) - .5)) * qs * .7071;
  col *= .93 + .09 * smoothstep(0., qs * .3, qd);
  // the hand-quilting stitches, short and a little uneven, in a thread a shade lighter than the cloth
  float al = abs(fract(u1) - .5) < abs(fract(u2) - .5) ? (p.x - p.y) : (p.x + p.y);
  float sx = fract(al * .7071 / (8. * k));
  float st = (1. - smoothstep(.7 * k, 1.3 * k, qd)) * step(.55, sx);
  col = mix(col, mix(fab, vec3(.95, .92, .85), .5) * (.85 + .15 * cos((sx - .77) * TAU * 2.)), st * .8);
  // the binding round the edge
  float be = min(min(p.x, res.x - p.x), min(p.y, res.y - p.y));
  if (be < bind) {
    vec3 bcol = vec3(.18, .22, .38) * weave(p, 1.6 * k);
    bcol = mix(bcol, bcol * 1.6, step(length(fract(q / 6.) - .5), .14) * .6);
    col = bcol * (.75 + .3 * sin(be / bind * PI));
  }
  col *= 1. - .25 * smoothstep(bind + 4. * k, bind, be) * step(bind, be);
  col *= vignette(p, .25);
  o = vec4(col, 1.);
}`;

  // ---------- mola ----------
  const MOLA = ['#c8102e', '#ef7d1a', '#f6c31b', '#2e8b57', '#2a52be', '#161414', '#f1ece0', '#6b2d8c', '#e8558e', '#38a7c9', '#a0461f'];
  // Reverse appliqué: each patch is the top layer of cloth in the mola colour nearest its own, and channels are cut
  // through it to the black below in echoes of its outline, the bands between them alternating with a second layer
  // in a neighbouring colour. Deep inside big patches the cloth is cut in rows of short slits, as molas fill their
  // grounds. The cut edges are turned under, so each band is a little rounded.
  const MOLA_POST = TEX + `
const vec3 MBLACK = vec3(.07, .06, .06);
// how far p is from the edge of its patch, looking out to rmax px on rings that space out with distance
float patchDist(vec2 p, vec3 c0, float rmax) {
  float d = 1.5 * k;
  for (int j = 0; j < 22; j++) {
    for (int i = 0; i < 10; i++) {
      float a = float(i) * .6283 + d * .13;
      if (length(S(p + vec2(cos(a), sin(a)) * d) - c0) > .14) return d;
    }
    d += 1.5 * k + d * .07;
    if (d > rmax) break;
  }
  return rmax;
}
vec3 layer2(vec3 top) {
  if (luma(top) < .15) return ${vec3('#c8102e')};
  vec3 n = nearest(hue(top, 1.2));
  return length(n - top) < .05 ? nearest(hue(top, -1.4)) : n;
}
void main() {
  vec2 p = px();
  vec3 c0 = S(p);
  float cw = 4.2 * k, bw = 10. * k, per = cw + bw, rmax = per * 3.4;
  float d = patchDist(p, c0, rmax) + (noise(p * .045) - .5) * 2.4 * k;
  vec3 top = nearest(saturation(c0, 1.6)), sec = layer2(top);
  float n = floor(d / per), f = mod(d, per);
  vec3 col;
  float cut = 0.;
  if (d < per * 3.) {
    cut = 1. - smoothstep(cw * (n == 0. ? 1. : .8) - .8 * k, cw * (n == 0. ? 1. : .8), f);
    col = mod(n, 2.) < .5 ? top : sec;
    // the turned-under edge of each band is rounded, catching light on one side
    col *= .86 + .2 * smoothstep(cw, cw + 3. * k, f) - .12 * smoothstep(per - 3. * k, per, f);
  } else {
    // slits in rows through the middle of a big patch
    float rh = 10. * k, row = floor(p.y / rh), fy = abs(fract(p.y / rh) - .5) * rh;
    float sl = 30. * k, off = h21(vec2(row, 1.)) * sl, fx = fract((p.x + off) / sl);
    cut = (1. - smoothstep(1.5 * k, 2.3 * k, fy)) * step(.28, fx) * (1. - smoothstep(.9, .96, fx));
    col = top * (.9 + .1 * smoothstep(0., 3. * k, abs(fy - 2. * k)));
  }
  col = mix(col, MBLACK, cut);
  col *= weave(p, 2.2 * k);
  col *= vignette(p, .25);
  o = vec4(col, 1.);
}`;

  // ---------- bojagi ----------
  // A wrapping cloth pieced from scraps of translucent ramie. The frame is cut into panels, each split again where
  // the scene changes inside it, so the pieces are big where the scene is plain and small where it has detail. Each
  // panel is the dyed ramie nearest the scene's colour there, lit from behind. The seams are folded and stitched
  // twice, three layers thick, so they stand dark like the leading in a window.
  const BOJAGI_POST = TEX + `
vec3 panelAvg(vec4 r) {
  vec3 m = vec3(0.);
  for (int i = 0; i < 9; i++) m += S(r.xy + r.zw * (vec2(mod(float(i), 3.), floor(float(i) / 3.)) * .3 + .2));
  return m / 9.;
}
void main() {
  vec2 p = px();
  float G = 270. * k;
  float row = floor(p.y / G);
  vec2 o0 = vec2(mod(row, 2.) * G * .5, 0.);
  vec4 r = vec4(floor((p - o0) / G) * G + o0, G, G);
  for (int l = 0; l < 8; l++) {
    vec3 m = panelAvg(r);
    float v = 0., sv = 0., s0 = subject(r.xy + r.zw * .5);
    for (int i = 0; i < 9; i++) {
      vec2 q = r.xy + r.zw * (vec2(mod(float(i), 3.), floor(float(i) / 3.)) * .38 + .12);
      v = max(v, length(S(q) - m));
      sv = max(sv, abs(subject(q) - s0));
    }
    // pieces over the figure are cut finer, so it reads
    bool fig = s0 > .5 || sv > .5;
    if ((v < (fig ? .05 : .09) && sv < .5) || min(r.z, r.w) < (fig ? 6. : 16.) * k) break;
    float fr = .34 + .32 * h21(r.xy * .011 + float(l) * 3.1);
    if (r.z > r.w * 1.15 || (r.z > r.w * .87 && h21(r.xy + 5.) > .5)) {
      float sx = r.x + r.z * fr;
      if (p.x < sx) r.z = sx - r.x; else { r.z = r.x + r.z - sx; r.x = sx; }
    } else {
      float sy = r.y + r.w * fr;
      if (p.y < sy) r.w = sy - r.y; else { r.w = r.y + r.w - sy; r.y = sy; }
    }
  }
  vec3 c = min(r.z, r.w) < 24. * k ? S(r.xy + r.zw * .5) : panelAvg(r);
  // natural ramie dyes, pale and airy with the light behind them
  c = mix(c, vec3(.86, .82, .72), .18);
  c = 1. - (1. - c) * (.8 + .12 * h21(r.xy * .07));
  float slub = noise(vec2(p.x * .015, p.y * .7)) * noise(vec2(p.x * .8, p.y * .02));
  vec3 col = c * (.94 + .1 * weave(p, 1.5 * k) - .12 * slub);
  // the folded seams, three layers deep, with the stitching lines at both folds
  float ds = min(min(p.x - r.x, r.x + r.z - p.x), min(p.y - r.y, r.y + r.w - p.y));
  // small pieces have narrow seams
  float sw = clamp(min(r.z, r.w) * .12, 1.6 * k, 6. * k), lw = sw / 6.;
  col *= mix(1., .66, 1. - smoothstep(sw - .6 * k, sw, ds));
  col *= 1. - .45 * (1. - smoothstep(.6 * lw * k, 1.5 * lw * k, ds)) - .4 * (1. - smoothstep(.5 * lw * k, 1.3 * lw * k, abs(ds - sw + 1.2 * lw * k))) * step(3. * k, sw);
  // the light comes through from behind, brightest high in the middle
  vec2 v = (p / res - vec2(.5, .38)) * vec2(1., 1.3);
  col *= 1.02 + .14 * (1. - length(v) * 1.6);
  o = vec4(col, 1.);
}`;

  // ---------- kente ----------
  const KENTE = ['#e8b923', '#1b7a3e', '#c1272d', '#151515', '#1d4fa0', '#6b1f2a', '#efe4c8', '#e0702a'];
  // The frame is woven in narrow strips sewn edge to edge, each a little higher or lower than its neighbour as
  // hand-sewn strips are. Every thread takes the kente colour nearest the scene's. Along each strip, warp-faced bands
  // with pinstripes alternate with weft-faced blocks of checks, bars and steps, picked out in gold on dark colours
  // and black on light ones, and every strip has selvedge stripes down both edges.
  const KENTE_POST = TEX + `
vec3 accent(vec3 c) {
  float l = luma(c);
  if (length(c - ${vec3('#e8b923')}) < .1) return ${vec3('#151515')};
  return l < .5 ? ${vec3('#e8b923')} : ${vec3('#151515')};
}
void main() {
  vec2 p = px();
  float SW = 92. * k, tc = 4.6 * k;
  float si = floor(p.x / SW), lx = p.x - si * SW;
  float oy = (h21(vec2(si, 3.)) - .5) * 12. * k;
  vec2 q = vec2(p.x, p.y + oy), cell = floor(q / tc);
  vec3 base = nearest(saturation(S((cell + .5) * tc), 1.3));
  float BL = SW * 1.15, blk = floor(q.y / BL), by = q.y - blk * BL;
  float type = mod(blk + si, 2.), kind = floor(h21(vec2(blk, si)) * 3.);
  float ix = floor(lx / tc), iy = floor(by / tc), nx = floor(SW / tc), ny = floor(BL / tc);
  float acc = 0.;
  if (type < .5) acc = step(mod(ix + 1., 6.), .5);
  else if (ix > 1. && ix < nx - 2. && iy > 1. && iy < ny - 2.) {
    if (kind == 0.) acc = step(mod(ix, 3.), .5) * step(mod(iy, 3.), .5);
    else if (kind == 1.) acc = step(mod(iy, 5.), .5);
    else acc = step(abs(mod(iy + abs(ix - nx * .5), 9.) - 1.), .5);
  }
  // the figure is woven plain, so it reads through the patterning
  acc *= 1. - step(.5, subject((cell + .5) * tc));
  vec3 col = mix(base, accent(base), clamp(acc, 0., 1.));
  // a selvedge stripe down each edge of the strip
  if (ix < 1. || ix > nx - 2.) col = mod(si, 2.) < .5 ? ${vec3('#e8b923')} : ${vec3('#151515')};
  // warp threads show in the bands, weft threads in the blocks
  vec2 f = fract(vec2(lx, by) / tc) - .5;
  float across = type < .5 || ix < 1. || ix > nx - 2. ? f.x : f.y, along = type < .5 ? f.y : f.x;
  col *= (.7 + .36 * cos(across * PI)) * (.94 + .06 * cos(along * TAU)) * (1. + (h21(cell) - .5) * .06);
  // the seams between strips, whipped over with thread
  float sd = min(lx, SW - lx);
  col *= .4 + .6 * smoothstep(.4 * k, 1.6 * k, sd);
  col = mix(col, vec3(.15), (1. - smoothstep(1.4 * k, 2.2 * k, sd)) * step(.6, fract(q.y / (7. * k) + lx / (4. * k))) * .7);
  col *= vignette(p, .2);
  o = vec4(col, 1.);
}`;

  // ---------- huipil ----------
  const HUIPIL = ['#c0262d', '#b8246e', '#5e2a7e', '#25409a', '#23804a', '#f0b429', '#e66b25', '#1c1b22', '#f0e8d6', '#4a8fc9', '#7b4a2a'];
  // Brocade on a backstrap loom: the scene is woven in supplementary-weft floats on a cream ground, one float per
  // cell. The figure is woven solid. Every other patch is filled with a motif in its own colour, diamonds, zigzags,
  // eight-point stars or birds, chosen per colour, so dark patches are woven solid with the motif picked out in a
  // bright thread. Zigzag bands run across the top and bottom of the panel.
  const HUIPIL_POST = TEX + `
const vec3 GROUND = ${vec3('#efe7d4')};
float motif(float kind, vec2 ij) {
  vec2 c = ij - 4.5;
  if (kind == 0.) { float v = abs(c.x) + abs(c.y); return step(abs(mod(v, 4.) - 1.), .1); }
  if (kind == 1.) return step(mod(ij.y + abs(mod(ij.x, 8.) - 4.), 5.), 1.);
  if (kind == 2.) return step(max(abs(c.x), abs(c.y)), 3.6) * max(max(step(abs(c.x), .6), step(abs(c.y), .6)), step(abs(abs(c.x) - abs(c.y)), .1));
  int rows[10] = int[10](0, 96, 240, 121, 127, 62, 40, 40, 0, 0);
  int x = int(ij.x), y = int(ij.y);
  return float((rows[y] >> x) & 1);
}
vec3 bright(vec3 c) { return luma(c) < .3 && c.r > c.b ? ${vec3('#f0b429')} : ${vec3('#e66b25')}; }
void main() {
  vec2 p = px();
  float cw = 6. * k, band = 60. * k;
  vec2 cell = floor(p / cw), cc = (cell + .5) * cw, f = fract(p / cw) - .5;
  vec3 g = GROUND * weave(p, 1.5 * k);
  vec3 q = nearest(saturation(S(cc), 1.3));
  float on = 0.;
  vec3 fc = q;
  float edgeY = min(p.y, res.y - p.y);
  if (edgeY < band) {
    // the border bands: a red zigzag on black between stripes of yellow
    float iy = floor(edgeY / cw), zz = step(abs(mod(iy + abs(mod(cell.x, 10.) - 5.), 10.) - 2.), 1.);
    on = 1.;
    fc = iy < 1. || iy > 8. ? ${vec3('#f0b429')} : (zz > .5 ? ${vec3('#c0262d')} : ${vec3('#1c1b22')});
  } else if (luma(q) < .85) {
    if (subject(cc) > .5) on = 1.;
    else {
      float kind = floor(cid(q) * 4.);
      vec2 ij = mod(cell + vec2(mod(floor(cell.y / 10.), 2.) * 5., 0.), 10.);
      float bit = motif(kind, ij);
      if (luma(q) < .32) { on = 1.; fc = bit > .5 ? bright(q) : q; }
      else on = bit;
    }
  }
  // each float lies over the cell in a horizontal run of thread
  float sh = (.66 + .38 * cos(f.y * PI)) * (.95 + .05 * cos(f.x * TAU));
  vec3 col = on > .5 ? fc * sh * (1. + (h21(cell) - .5) * .07) : g;
  col *= vignette(p, .2);
  o = vec4(col, 1.);
}`;

  // ---------- batik ----------
  const BATIK = ['#efe2c4', '#c99a4a', '#8a5a2b', '#3b2414', '#1f2e5c', '#4d6b99', '#7c2a1c', '#5d7a4a'];
  // Each patch is dyed in the batik colour nearest its own, a little unevenly. Every edge was drawn in wax with the
  // canting, so it stays the pale cloth in a fine, slightly wavering line, and patches are filled with the small
  // wax dots, strokes and rings of isen-isen. The wax cracked in the dye bath, so indigo veins run through the pale
  // ground.
  const BATIK_POST = TEX + `
const vec3 BCREAM = ${vec3('#efe2c4')}, BINDIGO = ${vec3('#1f2e5c')};
void main() {
  vec2 p = px();
  vec3 c = nearest(S(p) * .7 + blur(p, 2.5 * k) * .3);
  float id = cid(c), kind = floor(id * 4.);
  vec3 col = c * (.92 + .14 * fbm(p * .004 + id * 9.));
  float wax = 0.;
  if (luma(c) < .75) {
    vec2 q = p + 3. * k * (vec2(noise(p * .02), noise(p * .02 + 5.)) - .5);
    if (kind == 0.) {
      float s = 12. * k, row = floor(q.y / s);
      wax = 1. - smoothstep(1.3 * k, 2.1 * k, length((fract(vec2(q.x / s + mod(row, 2.) * .5, q.y / s)) - .5) * s));
    } else if (kind == 1.) {
      vec2 r = rot2(q, .785), f = (fract(r / vec2(5. * k, 14. * k)) - .5) * vec2(5. * k, 14. * k);
      wax = (1. - smoothstep(.7 * k, 1.3 * k, abs(f.x))) * step(abs(f.y), 4. * k);
    } else if (kind == 2.) {
      float s = 20. * k, row = floor(q.y / s);
      float r = length((fract(vec2(q.x / s + mod(row, 2.) * .5, q.y / s)) - .5) * s);
      wax = 1. - smoothstep(.8 * k, 1.5 * k, abs(r - 4.5 * k));
    }
  }
  // the canting lines along every edge
  float e = edges(p, 1.8 * k * (.75 + .5 * noise(p * .03)));
  wax = max(wax, smoothstep(.22, .42, e));
  col = mix(col, mix(BCREAM, c, .12) * (.95 + .05 * noise(p * .3)), wax);
  // crackle where the wax broke in the dye bath
  vec2 wq = p + 22. * k * (vec2(fbm(p * .006), fbm(p * .006 + 7.)) - .5);
  vec4 cl = cells(vec2(wq.x, wq.y * 1.6), 26. * k, 1.);
  float vein = (1. - smoothstep(.15 * k, .7 * k, cl.w)) * smoothstep(.45, .7, noise(p * .006 + 3.));
  col = mix(col, BINDIGO, vein * (.08 + .45 * smoothstep(.35, .85, luma(col))));
  col *= .95 + .05 * weave(p, 1.4 * k);
  col *= vignette(p, .2);
  o = vec4(col, 1.);
}`;

  // ---------- adire ----------
  // Indigo resist-dyed cloth. The scene's tones become three depths of indigo, dipped more often where it's dark.
  // Each patch is resisted in its own way: tied circles with spokes where the cloth was bound (oniko), rows of
  // stitched dashes (alabere), or crosses and dots painted in starch paste (eleko). The edges are paste lines too.
  // Every resist is soft-edged where the dye crept in, and the deepest indigo has a coppery sheen.
  const ADIRE_POST = TEX + `
const vec3 I0 = vec3(.05, .07, .19), I1 = vec3(.11, .17, .37), I2 = vec3(.3, .43, .66), PALE = vec3(.8, .85, .9);
void main() {
  vec2 p = px();
  vec3 c = S(p);
  float L = luma(blur(p, 2. * k) * .4 + c * .6), lv = floor(clamp(L * 3.3 - .15, 0., 2.));
  vec3 dye = lv < .5 ? I0 : (lv < 1.5 ? I1 : I2);
  float id = cid(floor(c * 4.) / 4.), kind = floor(id * 3.);
  vec2 q = p + 2.5 * k * (vec2(noise(p * .03), noise(p * .03 + 4.)) - .5);
  float rs = 0.;
  if (kind == 0.) {
    float s = 46. * k, row = floor(q.y / s);
    vec2 f = (fract(vec2(q.x / s + mod(row, 2.) * .5, q.y / s)) - .5) * s;
    float r = length(f), a = atan(f.y, f.x);
    rs = 1. - smoothstep(1.5 * k, 3.5 * k, abs(r - 14. * k));
    rs = max(rs, 1. - smoothstep(2.5 * k, 4.5 * k, r));
    rs = max(rs, (1. - smoothstep(.06, .16, abs(fract(a / TAU * 8.) - .5) * 2. * .5)) * step(5. * k, r) * step(r, 12. * k) * .7);
  } else if (kind == 1.) {
    float s = 10. * k, fy = abs(fract(q.y / s) - .5) * s, fx = fract((q.x + h21(vec2(floor(q.y / s), 2.)) * 9. * k) / (8. * k));
    rs = (1. - smoothstep(.9 * k, 1.9 * k, fy)) * smoothstep(.15, .3, fx) * (1. - smoothstep(.75, .9, fx));
  } else {
    float s = 28. * k;
    vec2 f = (fract(q / s) - .5) * s;
    float cross = min(abs(f.x), abs(f.y));
    rs = (1. - smoothstep(1.2 * k, 2.2 * k, cross)) * step(max(abs(f.x), abs(f.y)), 8. * k);
    // a dot in each corner between the arms of the cross
    for (int i = 0; i < 4; i++) {
      vec2 dd = vec2(i < 2 ? 1. : -1., mod(float(i), 2.) < .5 ? 1. : -1.);
      rs = max(rs, 1. - smoothstep(1.4 * k, 2.4 * k, length(f - dd * 9. * k)));
    }
  }
  // starch-paste lines along the edges
  float e = edges(p, 2. * k * (.8 + .4 * noise(p * .02)));
  rs = max(rs * (.55 + .2 * lv), smoothstep(.22, .45, e));
  rs *= .75 + .25 * noise(p * .15);
  vec3 col = mix(dye, mix(PALE, I2, .25 * (2. - lv)), rs);
  col += vec3(.07, .035, 0.) * smoothstep(.12, .0, luma(col)) * smoothstep(.4, .8, noise(p * .006));
  col *= (.9 + .2 * fbm(p * .003)) * (.94 + .07 * weave(p, 1.6 * k));
  col *= vignette(p, .25);
  o = vec4(col, 1.);
}`;

  // ---------- bogolan ----------
  // Mud cloth: strips of handwoven cotton sewn side by side, dyed yellow with leaves and painted with fermented mud,
  // which darkens the cloth around the motifs. The scene's light patches are left cream, painted over with rows of
  // mud dots; its middle tones are ochre with mud crosshatching; its darks are mud with sparse cream dots. Every
  // edge is a cream line. The painting is by hand, so the rows waver, and the patterns jump at each seam.
  const BOGOLAN_POST = TEX + `
const vec3 MUD = vec3(.065, .05, .04), OCHRE = vec3(.66, .48, .25), CREAM = vec3(.91, .86, .74);
// dots of radius r in rows s px apart, every other row shifted half a step
float dots(vec2 q, float s, float r) {
  float row = floor(q.y / s);
  return 1. - smoothstep(r - .7 * k, r + .5 * k, length((fract(vec2(q.x / s + mod(row, 2.) * .5, q.y / s)) - .5) * s));
}
void main() {
  vec2 p = px();
  float SW = 150. * k, si = floor(p.x / SW), lx = p.x - si * SW;
  vec2 q = p + vec2(0., (h21(vec2(si, 9.)) - .5) * 30. * k);
  q += 2.5 * k * (vec2(noise(q * .025), noise(q * .025 + 3.)) - .5);
  float L = luma(S(p) * .6 + blur(p, 2. * k) * .4);
  vec3 col;
  if (L > .62) col = mix(CREAM, MUD, dots(q, 17. * k, 3.6 * k));
  else if (L > .36) {
    float hx = min(abs(fract((q.x + q.y) / (16. * k)) - .5), abs(fract((q.x - q.y) / (16. * k)) - .5)) * 16. * k;
    col = mix(OCHRE, MUD, 1. - smoothstep(1.4 * k, 2.4 * k, hx));
  } else col = mix(MUD, CREAM, dots(q, 22. * k, 2.8 * k));
  // every edge is a bold cream line with a row of mud dots inside it
  float e = edges(p, 3.2 * k * (.8 + .4 * noise(p * .02)));
  col = mix(col, CREAM, smoothstep(.18, .4, e));
  col *= (.86 + .24 * fbm(p * .005)) * (.88 + .14 * weave(p, 3.2 * k));
  // the seams between strips
  float sd = min(lx, SW - lx);
  col *= .55 + .45 * smoothstep(.5 * k, 2. * k, sd);
  col *= vignette(p, .25);
  o = vec4(col, 1.);
}`;

  // ---------- ankara ----------
  const ANKARA = ['#1b2a5c', '#1aa39a', '#f2711c', '#f2b51c', '#c2185b', '#f6ead2', '#3b2314', '#2e8b3a', '#3b7dd8', '#e23d28'];
  // A wax print: the scene in saturated print colours, big patches printed with large repeating motifs (records
  // of rings, leaves with veins, fans of rays) and the key line in dark brown printed a little off register. The
  // wax crackled before dyeing, so faint indigo veins run through the lighter colours.
  const ANKARA_POST = TEX + `
const vec3 INDIGO = ${vec3('#1b2a5c')}, CHOC = ${vec3('#3b2314')};
vec3 ank(float i) {
  int k = int(mod(i, 6.));
  return k == 0 ? ${vec3('#f6ead2')} : k == 1 ? ${vec3('#f2b51c')} : k == 2 ? ${vec3('#f2711c')} : k == 3 ? ${vec3('#c2185b')} : k == 4 ? ${vec3('#1aa39a')} : INDIGO;
}
// one motif in a cell, f in -0.5..0.5: 0 a record of rings, 1 a leaf with a vein, 2 a fan of rays
vec3 motif(vec2 f, float kind, vec3 bg, float sd) {
  float rr = length(f), a = atan(f.y, f.x);
  // an ink the same as the ground is swapped for another, so every motif shows
  #define INK(i) (length(ank(i) - bg) < .05 ? ank((i) + 3.) : ank(i))
  vec3 c = bg;
  if (kind < .5) {
    if (rr < .44) { float ri = floor(rr * 11.); c = mod(ri, 2.) == 1. ? bg : INK(ri + sd); }
  } else if (kind < 1.5) {
    vec2 g = rot2(f, .7);
    float leaf = abs(g.y) - .2 * (1. - (g.x / .45) * (g.x / .45));
    if (leaf < 0. && abs(g.x) < .45) c = INK(sd + 1.);
    if ((abs(g.y) < .018 && abs(g.x) < .4) || (leaf < 0. && leaf > -.03 && abs(g.x) < .45)) c = CHOC;
  } else {
    if (f.y < .12 && rr < .42) c = step(.5, fract(a / TAU * 16.)) > .5 ? INK(sd + 2.) : INK(sd + 3.);
    if (rr < .1 && f.y < .12) c = CHOC;
  }
  return c;
}
void main() {
  vec2 p = px();
  vec3 c = nearest(saturation(S(p), 1.5));
  vec3 col = c;
  // big patches carry the print's motifs, small parts stay flat
  if (subject(p) < .5 && inside(p, 26. * k) > .97) {
    float s = 150. * k;
    vec2 g = p / s;
    g.x += mod(floor(g.y), 2.) * .5;
    vec2 id = floor(g), f = fract(g) - .5;
    col = motif(f, mod(id.x + id.y * 2., 3.), c, floor(cid(c) * 6.) + id.x);
  }
  // the key line, printed a little off register
  float e = edges(p + vec2(4., 3.) * k, 1.8 * k);
  col = mix(col, CHOC, smoothstep(.2, .45, e));
  vec2 cq = p / (80. * k) + .7 * vec2(noise(p / (130. * k)), noise(p / (130. * k) + 7.));
  vec4 cl = cells(cq * 80. * k, 80. * k, 1.);
  float vein = (1. - smoothstep(.3 * k, 1.2 * k, cl.w)) * smoothstep(.35, .6, noise(p / (50. * k)));
  col = mix(col, INDIGO * .8, vein * (.15 + .4 * smoothstep(.25, .75, luma(col))));
  col *= .97 + .05 * weave(p, 1.3 * k);
  col *= vignette(p, .2);
  o = vec4(col, 1.);
}`;

  Restyle.add({
    name: 'crossstitch', title: 'Cross-stitch', family: 'textile',
    palette: FLOSS,
    post: CROSS_POST,
    paint: { line: 0 },
    uniforms: (o, t, ctx) => ({ hoop: hoopOf(ctx, o), cs: o.stitch || 12 }),
    dress(g, t, o, ctx) {
      const [x, y, r] = hoopOf(ctx, o), S = ctx.S, w = 26 * S;
      g.save();
      // the hoop's shadow on the cloth, then the outer ring in pale wood, lit from the upper left
      g.strokeStyle = 'rgba(40,25,10,0.28)'; g.lineWidth = w * 1.4;
      g.beginPath(); g.arc(x + 6 * S, y + 10 * S, r + w * 0.5, 0, TAU); g.stroke();
      const wood = g.createLinearGradient(x - r, y - r, x + r, y + r);
      wood.addColorStop(0, '#e3c28e'); wood.addColorStop(0.5, '#c99a5e'); wood.addColorStop(1, '#a87a44');
      g.strokeStyle = wood; g.lineWidth = w;
      g.beginPath(); g.arc(x, y, r + w * 0.5, 0, TAU); g.stroke();
      // grain along the ring, and its rounded edges
      const rnd = Restyle.rng(5);
      g.lineWidth = 1.2 * S;
      for (let i = 0; i < 9; i++) {
        const rr = r + w * (0.15 + 0.7 * rnd()), a0 = rnd() * TAU;
        g.strokeStyle = `rgba(120,80,40,${0.25 + 0.2 * rnd()})`;
        g.beginPath(); g.arc(x, y, rr, a0, a0 + 1 + rnd() * 2.5); g.stroke();
      }
      g.lineWidth = 2 * S;
      g.strokeStyle = 'rgba(255,240,210,0.6)'; g.beginPath(); g.arc(x, y, r + w * 0.9, Math.PI * 0.9, Math.PI * 1.7); g.stroke();
      g.strokeStyle = 'rgba(70,40,15,0.6)'; g.beginPath(); g.arc(x, y, r + 1 * S, 0, TAU); g.stroke();
      // the brass screw that tightens the outer ring, at the top
      const ty = y - r - w;
      g.fillStyle = '#b48a46'; g.fillRect(x - 34 * S, ty - 30 * S, 22 * S, 38 * S); g.fillRect(x + 12 * S, ty - 30 * S, 22 * S, 38 * S);
      const brass = g.createLinearGradient(0, ty - 18 * S, 0, ty - 4 * S);
      brass.addColorStop(0, '#f3dc8a'); brass.addColorStop(0.5, '#c9a43a'); brass.addColorStop(1, '#8a6a1c');
      g.fillStyle = brass; g.fillRect(x - 52 * S, ty - 18 * S, 104 * S, 14 * S);
      g.beginPath(); g.ellipse(x + 58 * S, ty - 11 * S, 10 * S, 16 * S, 0, 0, TAU); g.fill();
      g.restore();
    },
  });
  Restyle.add({
    name: 'otomi', title: 'Otomi embroidery', family: 'textile',
    post: OTOMI_POST,
    paint: { line: 0 },
    uniforms: o => { const m = o.mono ? Restyle.hex(o.mono).map(v => v / 255) : [0, 0, 0]; return { mono: [...m, o.mono ? 1 : 0] }; },
    backdrop: otomiBackdrop,
  });
  Restyle.add({
    name: 'sashiko', title: 'Sashiko', family: 'textile',
    post: SASHIKO_POST,
    paint: { line: 0 },
  });
  Restyle.add({
    name: 'quilt', title: 'Log-cabin quilt', family: 'textile',
    palette: FABRIC,
    post: QUILT_POST,
    paint: { line: 0 },
    uniforms: o => ({ block: o.block || 84 }),
  });
  Restyle.add({
    name: 'mola', title: 'Mola', family: 'textile',
    palette: MOLA,
    post: MOLA_POST,
    paint: { line: 0 },
  });
  Restyle.add({
    name: 'bojagi', title: 'Bojagi', family: 'textile',
    post: BOJAGI_POST,
    paint: { line: 0 },
  });
  Restyle.add({
    name: 'kente', title: 'Kente cloth', family: 'textile',
    palette: KENTE,
    post: KENTE_POST,
    paint: { line: 0 },
  });
  Restyle.add({
    name: 'huipil', title: 'Huipil brocade', family: 'textile',
    palette: HUIPIL,
    post: HUIPIL_POST,
    paint: { line: 0 },
  });
  Restyle.add({
    name: 'batik', title: 'Batik', family: 'textile',
    palette: BATIK,
    post: BATIK_POST,
    paint: { line: 0 },
  });
  Restyle.add({
    name: 'adire', title: 'Adire indigo', family: 'textile',
    post: ADIRE_POST,
    paint: { line: 0 },
  });
  Restyle.add({
    name: 'bogolan', title: 'Bogolan mud cloth', family: 'textile',
    post: BOGOLAN_POST,
    paint: { line: 0 },
  });
  Restyle.add({
    name: 'ankara', title: 'Ankara wax print', family: 'textile',
    palette: ANKARA,
    post: ANKARA_POST,
    paint: { line: 0 },
  });
});
