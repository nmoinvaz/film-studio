// Restyle drawing: styles drawn with pencil, pen, chalk, crayon and the drafting pen.
//   pencil      a graphite sketch on paper, hatched and smudged, with construction lines over it if asked for
//   hatch       pen and ink, its tone built only from hatching that crosses in layers as it darkens
//   stipple     pen dots, closer together for darker tone, as on a natural-history plate
//   lineart     monoline line art, every edge one even stroke on cream paper and nothing filled
//   chalkboard  chalk on a green slate in a wooden frame, smudged, with sums doodled in the corners
//   crayon      a child's crayon drawing, waxy scribbles past wobbly outlines, in a child's world of sun and grass
//   leonardo    a Renaissance notebook page, brown ink hatched left-handed among mirror-written notes
//   ledger      Plains ledger art, figures in coloured pencil and ink over a ruled account book's page
//   blueprint   white linework on blue drafting paper, with a grid, dimensions and a title block
//
// Every style takes o.boil: redraw the lines with fresh wobble that many times a second, as hand-drawn animation
// does. It is 0 by default, so the drawing holds still.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('../restyle.js'));
  else factory(root.Restyle);
})(typeof self !== 'undefined' ? self : this, function (Restyle) {
  'use strict';

  // ---------- shared GLSL ----------
  // Sizes given to these are in px at 1080p.
  const DRAW = `
uniform float jit;
// a hand's wobble at p, up to a px: slow, so lines bend rather than fray, and fresh for each boil
vec2 wobble(vec2 p, float a) {
  vec2 q = p / k * .011 + jit * 7.31;
  return a * k * (vec2(noise(q), noise(q + 13.7)) - .5) * 2.;
}
// a line where the frame's colour changes, measured r px out, firm above hi
float contour(vec2 p, float r, float lo, float hi) { return smoothstep(lo, hi, edges(p, r * k)); }
// a colour's value for drawing: blue reads lighter than in plain luma, so skies stay light, as artists draw them
float value(vec3 c) { return clamp(dot(c, vec3(.3, .52, .3)), 0., 1.); }
// a drawing's tone, 0 bare paper to 1 the darkest; g above 1 keeps the light areas clean
float tone(vec3 c, float g) { return clamp(pow(1. - value(c), g), 0., 1.); }
// parallel strokes s px apart at angle a, w px wide, each wavering a little and broken where noise is under brk
float strokes(vec2 p, float s, float a, float w, float brk) {
  vec2 q = rot2(p, -a) / k;
  float n = floor(q.y / s);
  q.y += (noise(vec2(q.x * .015 + jit * 3.1, n * 3.7)) - .5) * s * .3;
  float d = abs(fract(q.y / s) - .5) * s, aa = .6 / k;
  return (1. - smoothstep(w * .5 - aa, w * .5 + aa, d)) * step(brk, noise(vec2(q.x * .02 + n * 11.3, n * 1.7)));
}
`;
  const boil = (o, t) => ({ jit: o.boil ? Math.floor(t * o.boil) : 0 });
  const two = n => String(n).padStart(2, '0');
  // words that read as text at a glance, made from syllables
  function prose(rnd, n, syl) {
    const out = [];
    for (let i = 0; i < n; i++) {
      let w = '';
      for (let j = 0, m = 1 + Math.floor(rnd() * 3); j < m; j++) w += syl[Math.floor(rnd() * syl.length)];
      out.push(w);
    }
    return out.join(' ');
  }
  // a stroke laid several times with a little jitter and partial alpha, so it reads as chalk or soft pencil
  function rough(g, pts, ctx, o = {}) {
    const { S } = ctx, rnd = Restyle.rng(o.seed || 1), n = o.passes || 3;
    g.save();
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = o.colour || 'rgba(240,240,232,0.5)';
    g.lineWidth = (o.width || 3) * S;
    for (let i = 0; i < n; i++) {
      g.beginPath();
      pts.forEach(([x, y], j) => {
        const jx = (rnd() - 0.5) * 2.2 * S, jy = (rnd() - 0.5) * 2.2 * S;
        if (j) g.lineTo(x + jx, y + jy); else g.moveTo(x + jx, y + jy);
      });
      g.setLineDash([(6 + rnd() * 30) * S, (1 + rnd() * 4) * S]);
      g.stroke();
    }
    g.restore();
  }

  // ---------- pencil ----------
  const PENCIL = DRAW + `
void main() {
  vec2 p = px(), w = wobble(p, 2.);
  float v = tone(blur(p, 1.5 * k), 1.35), tooth = paper(p, .7);
  // a smudged layer of tone, and hatching laid over it the way a right hand draws, crossing in the darks
  float sm = v * (.26 + .2 * fbm(p / k * .003));
  float h = strokes(p + w, 6.5, -.75, 1.5, .12) * smoothstep(.16, .32, v) * .6
    + strokes(p + w, 6.5, .55, 1.3, .2) * smoothstep(.42, .62, v) * .45
    + strokes(p + w, 4.4, -.55, 1.2, .2) * smoothstep(.7, .9, v) * .4;
  float gr = max(sm, min(1., h) * (.55 + .4 * v));
  // graphite sits on the tooth of the paper, so the tone breaks up into its grain
  gr *= .5 + .7 * smoothstep(.2, .7, tooth);
  // outlines, firmer round the subject
  float ln = contour(p + w, 1.3, .1, .4) * (.6 + .25 * noise(p / k * .03));
  ln = max(ln, subjectEdge(p + w, 1.6 * k) * .85);
  float g = clamp(max(gr, ln), 0., 1.);
  vec3 sheet = mix(vec3(.88, .875, .85), vec3(.965, .96, .945), tooth);
  vec3 col = mix(sheet, vec3(.2, .205, .23), g * .92);
  // graphite laid thick has a sheen
  col += vec3(.05) * smoothstep(.7, 1., g) * noise(p / k * .2);
  o = vec4(col * vignette(p, .15), 1.);
}`;
  // construction lines: an axis through the subject, the horizon, an ellipse on the floor under it, the sun's circle
  // and its axis, and guide lines to a vanishing point
  function construction(g, o, ctx) {
    const { W, H, S } = ctx, [fx, fy] = o.focus || [W / 2, H * 0.6], hz = o.horizon ?? H * 0.66, fl = o.floor ?? H * 0.84;
    const c = 'rgba(70,72,80,0.42)';
    rough(g, [[fx, fy - 380 * S], [fx, fl + 40 * S]], ctx, { colour: c, width: 1.1, passes: 2, seed: 2 });
    rough(g, [[0, hz], [W, hz]], ctx, { colour: c, width: 1, passes: 2, seed: 3 });
    const vp = [W * 0.5, hz];
    for (const x of [-0.2 * W, 0.15 * W, 0.85 * W, 1.2 * W]) rough(g, [vp, [x, H]], ctx, { colour: 'rgba(70,72,80,0.25)', width: 1, passes: 1, seed: x });
    g.save();
    g.strokeStyle = c; g.lineWidth = 1.1 * S;
    for (let i = 0; i < 2; i++) {
      g.beginPath(); g.ellipse(fx + i * 2 * S, fl + i * S, 120 * S, 24 * S, 0.02 * i, 0, Math.PI * 2); g.stroke();
    }
    if (o.sun) {
      const [sx, sy, sr] = o.sun;
      g.beginPath(); g.arc(sx + 2 * S, sy - 1 * S, sr * 1.02, 0, Math.PI * 2); g.stroke();
      rough(g, [[sx - sr * 1.15, sy], [sx + sr * 1.15, sy]], ctx, { colour: c, width: 1, passes: 1, seed: 7 });
    }
    g.restore();
  }
  Restyle.add({
    name: 'pencil', title: 'Graphite sketch', family: 'drawing',
    defaults: { construct: false, boil: 0 },
    post: PENCIL,
    uniforms: boil,
    paint: { ink: '#3a3b40', line: 1.3 },
    dress(g, t, o, ctx) { if (o.construct) construction(g, o, ctx); },
  });

  // ---------- pen and ink ----------
  const HATCH = DRAW + `
// a layer of hatching that comes in as the tone climbs from lo to hi. Each stroke has its own threshold, so the
// strokes join one by one at staggered ends, and they thicken as the tone deepens, so a smooth gradient deepens
// smoothly with no seam where a layer begins.
float layer(vec2 p, float s, float a, float w, float v, float lo, float hi) {
  float u = smoothstep(lo, hi, v);
  vec2 q = rot2(p, -a) / k;
  float n = floor(q.y / s);
  q.y += (noise(vec2(q.x * .015 + jit * 3.1, n * 3.7)) - .5) * s * .3;
  float d = abs(fract(q.y / s) - .5) * s, aa = .6 / k, ww = w * mix(.5, 1., u);
  float line = 1. - smoothstep(ww * .5 - aa, ww * .5 + aa, d);
  float th = .8 * h21(vec2(n, a * 7.)) + .2 * noise(vec2(q.x * .03 + n * 11.3, n * 1.7));
  return line * smoothstep(th - .03, th + .03, u * 1.1 - .05);
}
void main() {
  vec2 p = px(), w = wobble(p, 1.5);
  float v = tone(blur(p, k), 1.6);
  // each step darker brings in another layer of strokes across the last
  float h = layer(p + w, 5.5, .785, 1.15, v, .05, .32);
  h = max(h, layer(p + w, 5.5, -.785, 1.1, v, .28, .54));
  h = max(h, layer(p + w, 4.2, 0., 1.05, v, .5, .74));
  h = max(h, layer(p + w, 3.6, 1.571, 1., v, .7, .92));
  float ink = max(h, smoothstep(.9, 1., v));
  ink = max(ink, contour(p + w, 1.2, .1, .3));
  ink = max(ink, subjectEdge(p + w, 1.7 * k));
  vec3 sheet = mix(vec3(.93, .91, .86), vec3(.975, .96, .925), paper(p, 1.));
  o = vec4(mix(sheet, vec3(.08, .07, .065), ink * (.88 + .12 * noise(p / k * .5))), 1.);
}`;
  Restyle.add({
    name: 'hatch', title: 'Pen and ink', family: 'drawing',
    defaults: { boil: 0 },
    post: HATCH,
    uniforms: boil,
    paint: { ink: '#151311', line: 1.6 },
  });

  // ---------- stipple ----------
  // Dots sit on jittered points, one in each cell, and a point gets its dot when the tone there is darker than
  // its own random threshold. A second, offset set of points fills the darkest areas. Edges get dense dots too,
  // so the outlines are dotted rather than drawn.
  const STIPPLE = DRAW + `
float dotsAt(vec2 p, float cell, float v, float r, float off) {
  vec4 c = cells(p + off, cell * k, 1.);
  float on = step(h21(floor(c.xy) * .37 + off), v);
  return on * (1. - smoothstep(r * k - .6, r * k + .6, c.z));
}
void main() {
  vec2 p = px();
  float v = tone(blur(p, 2. * k), 1.9);
  v *= smoothstep(.1, .22, v);
  float e = smoothstep(.08, .3, edges(p, 1.2 * k));
  float d = max(dotsAt(p, 5., v * 1.15, 1.2, 0.), dotsAt(p, 5., v * 1.15 - .5, 1.2, 37.));
  d = max(d, dotsAt(p, 2.6, e * .9, 1.05, 71.));
  d = max(d, smoothstep(.3, .7, subjectEdge(p, 1.2 * k)) * .9);
  vec3 sheet = mix(vec3(.94, .93, .9), vec3(.985, .98, .965), paper(p, 1.2));
  o = vec4(mix(sheet, vec3(.07, .07, .08), d), 1.);
}`;
  Restyle.add({
    name: 'stipple', title: 'Stippling', family: 'drawing',
    post: STIPPLE,
    paint: { ink: '#1a1a1a', line: 1 },
  });

  // ---------- line art ----------
  // One weight of line wherever the colour changes, and nothing else. Of two edges a few px apart, as on a thin
  // stripe, only one is drawn, so a stripe reads as one line rather than two. Where lines still crowd, as in a
  // ploughed field, they lighten and break, so the ground reads as a few light strokes.
  const LINEART = DRAW + `
float edgeAt(vec2 q) { return smoothstep(.06, .13, edges(q, 1.5 * k)); }
void main() {
  vec2 p = px(), q = p + wobble(p, 1.);
  float ln = edgeAt(q);
  if (ln > 0.) {
    // the normal across the edge, toward its darker side; the edge facing down the page is the one kept
    vec2 gr = grad(q, 2. * k);
    vec2 n = dot(gr, gr) > 1e-8 ? -normalize(gr) : vec2(0., 1.);
    float pair = 0., crowd = 0.;
    for (int i = 0; i < 4; i++) {
      float d = (4.5 + 2. * float(i)) * k, e = max(edgeAt(q + n * d), edgeAt(q - n * d));
      pair = max(pair, e);
      crowd += e;
    }
    if (dot(n, normalize(vec2(.37, 1.))) < 0.) ln *= 1. - pair;
    crowd = smoothstep(1.5, 3., crowd + max(edgeAt(q + n * 13. * k), edgeAt(q - n * 13. * k)));
    ln *= mix(1., .45 * step(.4, noise(q / k * vec2(.05, .5))), crowd);
  }
  ln = max(ln, smoothstep(.3, .6, subjectEdge(q, 1.5 * k)));
  vec3 sheet = mix(vec3(.935, .92, .885), vec3(.97, .96, .935), paper(p, 1.3));
  o = vec4(mix(sheet, vec3(.17, .16, .15), ln), 1.);
}`;
  Restyle.add({
    name: 'lineart', title: 'Line art', family: 'drawing',
    defaults: { boil: 0 },
    post: LINEART,
    uniforms: boil,
    paint: { ink: '#2b2724', line: 1.1 },
  });

  // ---------- chalkboard ----------
  const CHALK = DRAW + `
void main() {
  vec2 p = px(), w = wobble(p, 1.5), q = p / k;
  float grit = noise(q * .55) * .6 + noise(q * 1.7) * .4;
  // the slate, dark green and clouded where it has been wiped, with old chalk dragged across by the eraser
  float wipe = fbm(q * .0025 + 3.);
  vec3 slate = mix(vec3(.12, .21, .16), vec3(.19, .29, .23), smoothstep(.35, .8, wipe));
  slate += vec3(.045) * smoothstep(.55, .95, fbm(vec2(q.x * .006, q.y * .02)));
  // fills: the side of the chalk dragged in long streaks, more of it for the brighter colours
  vec3 c = S(p);
  float l = luma(c), sat = length(c - vec3(l));
  float amt = smoothstep(.2, .95, l) * .36 + sat * .22;
  vec2 r = rot2(q, -.45);
  float streak = noise(vec2(r.x * .025, r.y * .7));
  float fill = amt * smoothstep(.35, .75, streak * .7 + grit * .5);
  vec3 chalk = mix(vec3(.95, .95, .92), saturation(c, 1.3) * .8 + .25, .55);
  // lines from the chalk's point, broken by the grit of the slate
  float ln = contour(p + w, 1.7, .1, .35) * smoothstep(.2, .55, grit + .25);
  ln = max(ln, subjectEdge(p + w, 1.9 * k) * smoothstep(.15, .5, grit + .3));
  vec3 col = mix(slate, chalk, clamp(fill, 0., .75));
  col = mix(col, vec3(.95, .95, .92), ln * .9);
  o = vec4(col * vignette(p, .3), 1.);
}`;
  Restyle.add({
    name: 'chalkboard', title: 'Chalkboard', family: 'drawing',
    defaults: { boil: 0 },
    post: CHALK,
    uniforms: boil,
    paint: { ink: '#101010', line: 1.5 },
    dress(g, t, o, ctx) {
      const { W, H, S } = ctx, B = 34 * S, TR = 22 * S;
      g.save();
      // doodles in the corners, in chalk
      const ch = 'rgba(238,238,228,0.55)';
      const ax = 110 * S, ay = 210 * S;
      rough(g, [[ax, ay - 110 * S], [ax, ay + 20 * S]], ctx, { colour: ch, seed: 1 });
      rough(g, [[ax - 10 * S, ay - 40 * S], [ax + 300 * S, ay - 40 * S]], ctx, { colour: ch, seed: 2 });
      const wave = [];
      for (let i = 0; i <= 40; i++) wave.push([ax + i * 7 * S, ay - 40 * S - Math.sin(i / 40 * Math.PI * 2) * 52 * S]);
      rough(g, wave, ctx, { colour: 'rgba(250,236,170,0.6)', seed: 3 });
      const tx = W - 400 * S, ty = 230 * S;
      rough(g, [[tx, ty], [tx + 190 * S, ty], [tx, ty - 120 * S], [tx, ty]], ctx, { colour: ch, seed: 4 });
      rough(g, [[tx, ty - 18 * S], [tx + 18 * S, ty - 18 * S], [tx + 18 * S, ty]], ctx, { colour: ch, width: 2, seed: 5 });
      g.font = ctx.font(30, '"Chalkduster", "Chalkboard SE", "Comic Sans MS", cursive');
      g.fillStyle = 'rgba(240,240,230,0.78)';
      g.fillText('y = sin x', ax + 160 * S, ay + 30 * S);
      g.fillText('a² + b² = c²', tx + 20 * S, ty + 50 * S);
      g.font = ctx.font(24, '"Chalkduster", "Chalkboard SE", "Comic Sans MS", cursive');
      g.fillText('a', tx - 30 * S, ty - 50 * S); g.fillText('b', tx + 80 * S, ty + 26 * S); g.fillText('c', tx + 100 * S, ty - 70 * S);
      // the wooden frame, with grain along its length
      const wood = (x, y, w, h, vert) => {
        const gr = vert ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + h);
        gr.addColorStop(0, '#8a5a32'); gr.addColorStop(0.45, '#a87443'); gr.addColorStop(1, '#6e4524');
        g.fillStyle = gr; g.fillRect(x, y, w, h);
        const rnd = Restyle.rng(Math.round(x + y * 3 + w));
        g.strokeStyle = 'rgba(60,32,14,0.35)'; g.lineWidth = 1.2 * S;
        for (let i = 0; i < 9; i++) {
          const u = rnd();
          g.beginPath();
          if (vert) { g.moveTo(x + u * w, y); g.bezierCurveTo(x + (u + 0.1) * w, y + h * 0.3, x + (u - 0.1) * w, y + h * 0.7, x + u * w, y + h); }
          else { g.moveTo(x, y + u * h); g.bezierCurveTo(x + w * 0.3, y + (u + 0.15) * h, x + w * 0.7, y + (u - 0.15) * h, x + w, y + u * h); }
          g.stroke();
        }
      };
      wood(0, 0, W, B); wood(0, H - B - TR, W, B + TR); wood(0, 0, B, H, true); wood(W - B, 0, B, H, true);
      // a shadow inside the frame, and the chalk tray's lip
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(B, B, W - 2 * B, 6 * S); g.fillRect(B, B, 6 * S, H - 2 * B - TR);
      g.fillStyle = '#5a3a1e'; g.fillRect(B, H - B - TR, W - 2 * B, 5 * S);
      // two sticks of chalk and a felt eraser on the tray
      const ty2 = H - B - TR + 6 * S;
      g.fillStyle = '#f3f1e8'; g.fillRect(W * 0.3, ty2, 70 * S, 11 * S);
      g.fillStyle = '#f2e6a4'; g.fillRect(W * 0.3 + 90 * S, ty2 + 1 * S, 46 * S, 10 * S);
      g.fillStyle = '#4b3a2a'; g.fillRect(W * 0.62, ty2 - 12 * S, 150 * S, 14 * S);
      g.fillStyle = '#9a9a96'; g.fillRect(W * 0.62, ty2 + 2 * S, 150 * S, 12 * S);
      g.restore();
    },
  });

  // ---------- crayon ----------
  // The colours snap to a box of crayons. Each colour is scribbled back and forth at its own angle, in two passes,
  // and spills a little past the shapes, since the colour comes from a wobbled place. Wax catches the tooth of the
  // paper and skips its pits. White areas are left as bare paper, as children leave them.
  const CRAYONS = ['#fbf9f3', '#e0312b', '#f58a1f', '#f9d71c', '#3aa845', '#1f7a3a', '#2a6fdb', '#67b7f0', '#7b4bc2', '#f27db2', '#8b5a2b', '#222222', '#9a9a9a', '#f5c28f', '#c98a4b'];
  const CRAYON = DRAW + `
float scribble(vec2 p, float a, float s) {
  vec2 q = rot2(p / k, -a);
  float z = q.y / s + .35 * sin(q.x * .015 + floor(q.y / s) * 1.7);
  return 1. - smoothstep(.18, .38, abs(fract(z) - .5));
}
void main() {
  vec2 p = px();
  vec3 c = S(p + wobble(p, 7.));
  vec3 cr = nearest(c);
  float blank = step(length(cr - inks[0]), .01);
  float tooth = paper(p, .55);
  float a = hash(cr.rg * 7.1 + cr.b * 3.3) * 3.1416;
  float sc = max(scribble(p, a, 7.), scribble(p + 3.1, a + .35, 9.) * .75);
  float wax = sc * smoothstep(.2, .52, tooth + .22 * sc) * (1. - blank);
  // outlines in dark crayon, wobbling and skipping like the fill
  float ln = max(contour(p + wobble(p, 4.), 2.4, .12, .3), subjectEdge(p + wobble(p, 3.), 2.4 * k));
  ln *= smoothstep(.15, .45, tooth + .2);
  vec3 sheet = mix(vec3(.925, .915, .885), vec3(.99, .985, .97), tooth);
  vec3 col = mix(sheet, cr * (.92 + .1 * noise(p / k * .3)), wax * .92);
  col = mix(col, vec3(.15, .13, .13), ln * .85);
  o = vec4(col, 1.);
}`;
  // a child's world: a strip of sky at the top, a sun in the corner with rays, a rainbow, a house, a tree with
  // apples, birds, and a band of grass with flowers along the bottom
  function childWorld(f, t, o, ctx, m) {
    const { W, H, S, path, curve } = ctx, fl = o.floor ?? H * 0.84, TAU = Math.PI * 2;
    const disc = (x, y, r, c) => { f.fillStyle = c; f.beginPath(); f.arc(x, y, r, 0, TAU); f.fill(); };
    f.fillStyle = CRAYONS[0]; f.fillRect(0, 0, W, H);
    // the sky is a band across the top
    const sky = [[0, 0], [W, 0]];
    for (let x = W; x >= 0; x -= 80 * S) sky.push([x, (95 + 14 * Math.sin(x / S / 90)) * S]);
    f.fillStyle = '#2a6fdb'; f.fill(curve(sky));
    // the sun in the corner, with rays
    const sx = 170 * S, sy = 175 * S, sr = 78 * S;
    f.strokeStyle = '#f9d71c'; f.lineWidth = 12 * S; f.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU + 0.2;
      f.beginPath(); f.moveTo(sx + Math.cos(a) * (sr + 18 * S), sy + Math.sin(a) * (sr + 18 * S)); f.lineTo(sx + Math.cos(a) * (sr + 70 * S), sy + Math.sin(a) * (sr + 70 * S)); f.stroke();
    }
    disc(sx, sy, sr, '#f9d71c');
    if (m) for (const g of [m.heat, m.light]) { g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.fill(); }
    // clouds drawn as blue outlines
    f.strokeStyle = '#67b7f0'; f.lineWidth = 7 * S;
    for (const [cx, cy] of [[700, 200], [1500, 240]]) {
      // one scalloped line over the top, and a flat bottom
      f.beginPath();
      f.moveTo((cx - 40) * S, (cy + 20) * S);
      f.arc((cx - 5) * S, (cy + 5) * S, 38 * S, Math.PI * 0.9, Math.PI * 1.75);
      f.arc((cx + 50) * S, (cy - 12) * S, 46 * S, Math.PI * 1.15, Math.PI * 1.9);
      f.arc((cx + 105) * S, (cy + 5) * S, 38 * S, Math.PI * 1.3, Math.PI * 2.1);
      f.closePath();
      f.stroke();
    }
    // birds
    f.strokeStyle = '#222222'; f.lineWidth = 6 * S;
    for (const [bx, by] of [[1000, 170], [1080, 210], [1180, 160]]) {
      f.beginPath(); f.moveTo((bx - 24) * S, by * S); f.quadraticCurveTo((bx - 12) * S, (by - 18) * S, bx * S, by * S); f.quadraticCurveTo((bx + 12) * S, (by - 18) * S, (bx + 24) * S, by * S); f.stroke();
    }
    // a rainbow standing on the grass at the left
    ['#e0312b', '#f58a1f', '#f9d71c', '#3aa845', '#2a6fdb', '#7b4bc2'].forEach((c, i) => {
      f.strokeStyle = c; f.lineWidth = 22 * S; f.lineCap = 'butt';
      f.beginPath(); f.arc(420 * S, fl, (330 - i * 22) * S, Math.PI, TAU); f.stroke();
    });
    // a tree with apples
    f.fillStyle = '#8b5a2b'; f.fillRect(1205 * S, fl - 250 * S, 42 * S, 250 * S);
    f.fillStyle = '#3aa845';
    f.fill(curve([[1110, 620], [1130, 520], [1220, 470], [1320, 500], [1350, 590], [1300, 660], [1180, 670]].map(([x, y]) => [x * S, y * S])));
    for (const [x, y] of [[1170, 560], [1250, 530], [1300, 610], [1210, 630]]) disc(x * S, y * S, 13 * S, '#e0312b');
    // a house with a red roof, a door and two windows
    const hx = 1500 * S, hb = fl - 10 * S;
    f.fillStyle = '#f9d71c'; f.fillRect(hx, hb - 200 * S, 260 * S, 200 * S);
    f.fillStyle = '#e0312b'; f.fill(path([[hx - 30 * S, hb - 200 * S], [hx + 130 * S, hb - 330 * S], [hx + 290 * S, hb - 200 * S]]));
    f.fillStyle = '#8b5a2b'; f.fillRect(hx + 100 * S, hb - 110 * S, 60 * S, 110 * S);
    f.fillStyle = '#67b7f0'; f.fillRect(hx + 25 * S, hb - 165 * S, 55 * S, 55 * S); f.fillRect(hx + 180 * S, hb - 165 * S, 55 * S, 55 * S);
    f.fillStyle = '#7b4bc2'; f.fillRect(hx + 205 * S, hb - 300 * S, 30 * S, 70 * S);
    // grass with a jagged top, and flowers
    const gr = [[0, H]];
    for (let x = 0; x <= W / S; x += 26) gr.push([x * S, fl - ((x / 26) % 2 ? 6 : 34) * S]);
    gr.push([W, H]);
    f.fillStyle = '#3aa845'; f.fill(path(gr));
    for (const [x, c] of [[120, '#f27db2'], [640, '#e0312b'], [760, '#7b4bc2'], [1120, '#f27db2'], [1400, '#e0312b'], [1830, '#7b4bc2']]) {
      const y = fl + 40 * S;
      f.strokeStyle = '#1f7a3a'; f.lineWidth = 6 * S; f.beginPath(); f.moveTo(x * S, y + 60 * S); f.lineTo(x * S, y); f.stroke();
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; disc(x * S + Math.cos(a) * 16 * S, y + Math.sin(a) * 16 * S, 12 * S, c); }
      disc(x * S, y, 10 * S, '#f9d71c');
    }
  }
  Restyle.add({
    name: 'crayon', title: "Child's crayon drawing", family: 'drawing',
    defaults: { boil: 0 },
    palette: CRAYONS,
    post: CRAYON,
    uniforms: boil,
    paint: { ink: '#222222', line: 2.5 },
    backdrop: childWorld,
  });

  // ---------- Leonardo's notebook ----------
  // Brown iron-gall ink on an aged page. The hatching runs from upper left to lower right, as a left hand draws
  // it, and only crosses in the deepest shadow. The study fades out into the page, and notes in mirror writing
  // fill the margins round it.
  const LEONARDO = DRAW + `
void main() {
  vec2 p = px(), w = wobble(p, 1.8), q = p / k;
  float v = tone(blur(p, 1.5 * k), 1.4);
  vec2 u = (p - res * vec2(.5, .53)) / res.y;
  float fade = 1. - smoothstep(.4, .6, length(u * vec2(.8, 1.05)) + .1 * (fbm(q * .004) - .5));
  float h = strokes(p + w, 5.4, .785, 1.1, .15) * smoothstep(.2, .32, v);
  h = max(h, strokes(p + w, 2.7, .785, .95, .25) * smoothstep(.46, .62, v));
  h = max(h, strokes(p + w, 4.4, -.6, .9, .3) * smoothstep(.8, .92, v));
  float ln = contour(p + w, 1.3, .1, .35) * (.7 + .3 * noise(q * .04));
  ln = max(ln, subjectEdge(p + w, 1.5 * k) * .9);
  float ink = max(h * .78, ln) * fade;
  // the page: yellowed, stained, foxed with brown spots, and darker toward its edges
  vec3 pg = mix(vec3(.8, .7, .52), vec3(.88, .8, .63), paper(p, 1.3));
  pg *= .92 + .1 * fbm(q * .0018 + 5.);
  vec4 fx = cells(p, 70. * k, 1.);
  pg = mix(pg, vec3(.62, .45, .28), (1. - smoothstep(0., 4. * k, fx.z)) * step(.8, h21(floor(fx.xy))) * .35);
  pg *= vignette(p, .55);
  vec3 inkc = mix(vec3(.27, .15, .07), vec3(.45, .29, .15), noise(q * .01));
  o = vec4(mix(pg, inkc, ink * .88), 1.);
}`;
  const NOTES = ['del', 'la', 'cor', 'po', 'mo', 'to', 'ne', 'ac', 'qua', 'son', 'ri', 'ta', 'ma', 'per', 'chè', 'ven', 'to', 'ale', 'gra', 'vi'];
  function notebook(g, t, o, ctx) {
    const { W, H, S } = ctx, rnd = Restyle.rng(o.seed || 5);
    g.save();
    g.fillStyle = 'rgba(70,40,18,0.78)';
    g.font = ctx.font(23, '"Snell Roundhand", "Apple Chancery", "Zapfino", "Times New Roman", serif', 'italic');
    // mirror writing: each line drawn flipped, right to left
    const block = (x, y, w, lines, lead) => {
      for (let i = 0; i < lines; i++) {
        let s = prose(rnd, 12, NOTES);
        while (g.measureText(s).width > w) s = s.slice(0, s.lastIndexOf(' '));
        g.save(); g.translate(x + w, y + i * lead); g.scale(-1, 1); g.fillText(s, 0, 0); g.restore();
      }
    };
    block(60 * S, 90 * S, 330 * S, 10, 32 * S);
    block(W - 400 * S, 120 * S, 340 * S, 9, 32 * S);
    block(W - 470 * S, H - 300 * S, 410 * S, 7, 32 * S);
    block(80 * S, H - 230 * S, 520 * S, 5, 32 * S);
    // marginal studies: a gear wheel and a wing
    g.strokeStyle = 'rgba(70,40,18,0.7)'; g.lineWidth = 1.4 * S;
    const gx = W - 220 * S, gy = H * 0.52, gr = 70 * S;
    g.beginPath();
    for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2, r = gr + ((i % 4) < 2 ? 9 * S : 0); g.lineTo(gx + Math.cos(a) * r, gy + Math.sin(a) * r); }
    g.stroke();
    g.beginPath(); g.arc(gx, gy, gr * 0.3, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.beginPath(); g.moveTo(gx + Math.cos(a) * gr * 0.3, gy + Math.sin(a) * gr * 0.3); g.lineTo(gx + Math.cos(a) * gr * 0.9, gy + Math.sin(a) * gr * 0.9); g.stroke(); }
    const wx = 60 * S, wy = 520 * S;
    for (let i = 0; i < 7; i++) {
      g.beginPath(); g.moveTo(wx, wy); g.quadraticCurveTo(wx + (60 + i * 18) * S, wy - (90 - i * 6) * S, wx + (120 + i * 24) * S, wy - (20 - i * 12) * S); g.stroke();
    }
    g.restore();
  }
  Restyle.add({
    name: 'leonardo', title: 'Renaissance notebook', family: 'drawing',
    defaults: { boil: 0 },
    post: LEONARDO,
    uniforms: boil,
    paint: { ink: '#4a2a14', line: 1.4 },
    dress: notebook,
  });

  // ---------- ledger art ----------
  // The figures are filled in firm coloured pencil and outlined in ink, while the land gets only a light touch, so
  // they stand out on the bare page. The page, ruled and written in by a bookkeeper, shows through everything.
  const LEDGER_INKS = ['#f4ecd8', '#b8322c', '#2f4f9c', '#e3b33a', '#3f7d46', '#2a2a2e', '#7a4a2a', '#d9772e', '#6a4a8c', '#6f9ccf', '#c79a64'];
  const LEDGER = DRAW + `
uniform sampler2D page;
void main() {
  vec2 p = px(), w = wobble(p, 1.2);
  vec3 pg = texture(page, uvOf(p)).rgb;
  vec3 c = S(p), pc = nearest(c);
  float sub = subject(p), blank = step(length(pc - inks[0]), .01);
  float tooth = paper(p, .6);
  // close steep strokes, pressed hard on the figures
  float st = max(strokes(p + w, 3.2, 1.25, 2.2, .04), .5);
  float amt = mix(.26, .9, sub) * (1. - blank * (1. - sub));
  float pencil = amt * st * smoothstep(.12, .5, tooth + .25);
  vec3 col = pg * mix(vec3(1.), pc, pencil);
  float ln = contour(p + w, 1.2, .1, .35) * mix(.6, 1., sub);
  ln = max(ln, subjectEdge(p + w, 1.6 * k));
  o = vec4(mix(col, vec3(.13, .12, .17), ln * .9), 1.);
}`;
  // the account book's page: aged paper, blue rows, red money columns and headings, and entries in an italic hand
  function ledgerPage(ctx) {
    const { W, H, S, env } = ctx, c = env.makeCanvas(W, H), p = c.getContext('2d'), rnd = Restyle.rng(9);
    const gr = p.createRadialGradient(W * 0.5, H * 0.45, 40 * S, W * 0.5, H * 0.5, W * 0.7);
    gr.addColorStop(0, '#f3ead6'); gr.addColorStop(0.7, '#ebdfc3'); gr.addColorStop(1, '#d4c099');
    p.fillStyle = gr; p.fillRect(0, 0, W, H);
    for (let i = 0; i < 30; i++) {
      const x = rnd() * W, y = rnd() * H, r = (60 + rnd() * 260) * S, b = p.createRadialGradient(x, y, 0, x, y, r);
      b.addColorStop(0, `rgba(170,132,80,${0.03 + rnd() * 0.05})`); b.addColorStop(1, 'rgba(170,132,80,0)');
      p.fillStyle = b; p.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    const step = 36 * S, top = 150 * S, head = 120 * S, left = 0.07 * W;
    const money = [[0.7 * W, 0.705 * W], [0.79 * W, 0.795 * W], [0.875 * W, 0.88 * W]];
    for (let y = top; y < H; y += step) {
      p.strokeStyle = 'rgba(120,140,182,0.55)'; p.lineWidth = 1.2 * S;
      p.beginPath(); p.moveTo(0, y); p.lineTo(W, y); p.stroke();
    }
    p.strokeStyle = 'rgba(196,70,78,0.75)'; p.lineWidth = 1.5 * S;
    for (const y of [head, head + 6 * S]) { p.beginPath(); p.moveTo(0, y); p.lineTo(W, y); p.stroke(); }
    for (const x of [left, left + 6 * S, ...money.flat()]) { p.lineWidth = 1.3 * S; p.beginPath(); p.moveTo(x, 0); p.lineTo(x, H); p.stroke(); }
    p.fillStyle = 'rgba(50,48,62,0.85)';
    p.font = `italic ${Math.round(30 * S)}px Baskerville, "Times New Roman", serif`;
    p.fillText('Date', 20 * S, 105 * S);
    p.fillText('Particulars', 0.2 * W, 105 * S);
    p.fillText('Dollars', 0.72 * W, 105 * S);
    p.fillText('Cts.', 0.81 * W, 105 * S);
    p.fillText('Balance', 0.89 * W, 105 * S);
    const items = ['To cash', 'By goods', 'To freight', 'By sundries', 'To flour', 'By balance', 'To nails', 'By mdse.', 'To oats'];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'June', 'July', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];
    p.font = `italic ${Math.round(25 * S)}px Baskerville, "Times New Roman", serif`;
    p.fillStyle = 'rgba(50,48,62,0.7)';
    for (let i = 0, y = top + step - 8 * S; y < H; i++, y += step) {
      if (rnd() < 0.35) continue;
      p.fillText(`${months[Math.floor(rnd() * 12)]} ${1 + Math.floor(rnd() * 28)}`, 14 * S, y);
      p.fillText(items[Math.floor(rnd() * items.length)], 0.12 * W, y);
      p.textAlign = 'right';
      p.fillText(String(1 + Math.floor(rnd() * 240)), 0.785 * W, y);
      p.fillText(two(Math.floor(rnd() * 100)), 0.865 * W, y);
      p.textAlign = 'left';
    }
    return { page: c };
  }
  Restyle.add({
    name: 'ledger', title: 'Ledger art', family: 'drawing',
    defaults: { boil: 0 },
    palette: LEDGER_INKS,
    post: LEDGER,
    uniforms: boil,
    textures: ledgerPage,
    paint: { ink: '#22202c', line: 1.8 },
  });

  // ---------- blueprint ----------
  const BLUEPRINT = DRAW + `
float grid(vec2 p, float s) { vec2 d = abs(fract(p / s + .5) - .5) * s; return 1. - smoothstep(.4 * k, 1.2 * k, min(d.x, d.y)); }
void main() {
  vec2 p = px(), q = p / k;
  // cyanotype paper, deep blue and uneven where the coating was brushed on
  float m = fbm(q * .002), m2 = noise(q * .08);
  vec3 bg = mix(vec3(.07, .24, .49), vec3(.12, .32, .6), m) * (.97 + .06 * m2);
  bg = mix(bg, vec3(.75, .85, 1.), grid(p, 20. * k) * .07 + grid(p, 100. * k) * .13);
  // white linework, section hatching across the subject, and a faint bleed round the lines
  float ln = contour(p, 1.1, .08, .25);
  float sec = strokes(p, 9., .785, 1., -1.) * subject(p) * .45;
  float bleed = contour(p, 3., .05, .4) * .14;
  float ink = clamp(max(ln, sec) + bleed, 0., 1.);
  vec3 col = mix(bg, vec3(.9, .95, 1.), ink * (.85 + .15 * m2));
  o = vec4(col * vignette(p, .25), 1.);
}`;
  function drafting(g, t, o, ctx) {
    const { W, H, S } = ctx, ink = 'rgba(232,242,255,0.88)', dim = 'rgba(232,242,255,0.75)';
    const lettering = (size, w = 'bold') => ctx.font(size, '"Helvetica Neue", Helvetica, Arial, sans-serif', w);
    g.save();
    g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = 1.3 * S;
    // the sheet's border, with zone letters and numbers
    const m = 24 * S;
    g.strokeRect(m, m, W - 2 * m, H - 2 * m);
    g.lineWidth = 2.6 * S; g.strokeRect(m + 10 * S, m + 10 * S, W - 2 * m - 20 * S, H - 2 * m - 20 * S);
    g.lineWidth = 1.2 * S; g.font = lettering(13); g.textAlign = 'center';
    for (let i = 0; i < 8; i++) {
      const x = m + (i + 0.5) * (W - 2 * m) / 8;
      g.fillText('ABCDEFGH'[i], x, m - 6 * S);
      if (i) { const xx = m + i * (W - 2 * m) / 8; g.beginPath(); g.moveTo(xx, m); g.lineTo(xx, m + 10 * S); g.stroke(); }
    }
    for (let i = 0; i < 4; i++) g.fillText(String(i + 1), m - 12 * S, m + (i + 0.5) * (H - 2 * m) / 4 + 4 * S);
    // an arrowhead tick at each end of a dimension line
    const tick = (x, y, a) => { g.beginPath(); g.moveTo(x, y); g.lineTo(x - Math.cos(a - 0.3) * 14 * S, y - Math.sin(a - 0.3) * 14 * S); g.moveTo(x, y); g.lineTo(x - Math.cos(a + 0.3) * 14 * S, y - Math.sin(a + 0.3) * 14 * S); g.stroke(); };
    g.strokeStyle = dim; g.fillStyle = dim; g.font = lettering(16);
    if (o.sun) {
      const [sx, sy, sr] = o.sun, y = sy - sr - 36 * S;
      g.beginPath(); g.moveTo(sx - sr, sy - 20 * S); g.lineTo(sx - sr, y - 10 * S); g.moveTo(sx + sr, sy - 20 * S); g.lineTo(sx + sr, y - 10 * S);
      g.moveTo(sx - sr, y); g.lineTo(sx + sr, y); g.stroke();
      tick(sx - sr, y, Math.PI); tick(sx + sr, y, 0);
      g.textAlign = 'center'; g.fillText(`Ø ${Math.round(2 * sr / S)}`, sx, y - 8 * S);
    }
    const hz = o.horizon ?? H * 0.66, fl = o.floor ?? H * 0.84, dx = (o.focus ? o.focus[0] : W / 2) - 330 * S;
    g.beginPath(); g.moveTo(dx, hz); g.lineTo(dx, fl); g.stroke();
    tick(dx, hz, -Math.PI / 2); tick(dx, fl, Math.PI / 2);
    g.save(); g.translate(dx - 10 * S, (hz + fl) / 2); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.fillText(`${Math.round((fl - hz) / S * 10)}`, 0, 0); g.restore();
    // a callout to a detail
    if (o.focus) {
      const [fx, fy] = o.focus, bx = fx + 330 * S, by = fy - 290 * S;
      g.beginPath(); g.arc(bx, by, 28 * S, 0, Math.PI * 2); g.moveTo(bx - 28 * S, by); g.lineTo(bx + 28 * S, by); g.stroke();
      g.beginPath(); g.moveTo(bx - 20 * S, by + 20 * S); g.lineTo(fx + 50 * S, fy - 80 * S); g.stroke();
      g.textAlign = 'center'; g.font = lettering(17);
      g.fillText('B', bx, by - 7 * S); g.fillText('2', bx, by + 21 * S);
      g.textAlign = 'left'; g.fillText('DETAIL B', bx + 40 * S, by + 6 * S);
    }
    // the title block
    const tw = 560 * S, th = 150 * S, tx = W - m - 10 * S - tw, ty = H - m - 10 * S - th;
    g.fillStyle = 'rgba(14,52,104,0.85)'; g.fillRect(tx, ty, tw, th);
    g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = 1.6 * S; g.strokeRect(tx, ty, tw, th);
    g.lineWidth = 1 * S;
    for (const y of [ty + 62 * S, ty + 106 * S]) { g.beginPath(); g.moveTo(tx, y); g.lineTo(tx + tw, y); g.stroke(); }
    for (const x of [tx + 190 * S, tx + 380 * S]) { g.beginPath(); g.moveTo(x, ty + 62 * S); g.lineTo(x, ty + th); g.stroke(); }
    g.textAlign = 'left';
    g.font = lettering(12, ''); g.fillText('TITLE', tx + 10 * S, ty + 16 * S);
    g.font = lettering(28); g.fillText((o.title || 'Elevation').toUpperCase(), tx + 10 * S, ty + 50 * S, tw - 20 * S);
    const [y0, mo, d] = o.date || [1958, 4, 2];
    const cells = [['SCALE', '1 : 20'], ['DRAWN', 'R. H.'], ['DWG NO.', 'A-104'], ['DATE', `${y0}-${two(mo)}-${two(d)}`], ['SHEET', '1 OF 4'], ['REV', 'C']];
    cells.forEach(([k, v], i) => {
      const x = tx + (i % 3) * 190 * S + 10 * S, y = ty + (i < 3 ? 62 : 106) * S;
      g.font = lettering(11, ''); g.fillText(k, x, y + 14 * S);
      g.font = lettering(18); g.fillText(v, x, y + 37 * S);
    });
    g.restore();
  }
  Restyle.add({
    name: 'blueprint', title: 'Blueprint', family: 'drawing',
    post: BLUEPRINT,
    paint: { ink: '#000000', line: 1.2 },
    dress: drafting,
  });
});
