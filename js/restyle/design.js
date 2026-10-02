// Restyle design: styles from posters and graphic design movements, built from flat colour, geometry and type.
//   constructivist  a Soviet poster: the subject cut out as a halftone photograph over red rays and black bars
//   bauhaus         circles, squares and triangles in red, yellow, blue and black on cream, set in lowercase type
//   destijl         De Stijl: a few large rectangles of white and primary colour between black bars, the figure in blocks
//   swiss           a Swiss poster: a duotone photograph on a strict grid, a red block and flush-left type
//   deco            Art Deco: gold on black, a sunburst, an engraved line and a stepped frame
//   nouveau         Art Nouveau after Mucha: muted flat colour in brown outlines, a halo, an arched and ornamented frame
//   psychedelic     a 60s concert poster: vibrating complementary bands that echo the subject, a swirl, melting letters
//   memphis         Memphis: clashing pastels in heavy black outlines, patterned fills, squiggles and confetti
//   op              Op art: black and white stripes that bend with the scene and turn to show the figure
//   kids90s         90s kids' TV: slime green, hot pink and purple, zigzag patterns, splats and a hard drop shadow
//   mcm             mid-century illustration: mustard, teal and orange laid off-register from loose ink lines
//   corporate       Corporate Memphis: flat pastel shapes, no outlines, and skin in colours no skin has
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('../restyle.js'));
  else factory(root.Restyle);
})(typeof self !== 'undefined' ? self : this, function (Restyle) {
  'use strict';
  const TAU = Math.PI * 2;
  const vec3 = c => { const [r, g, b] = Restyle.hex(c); return `vec3(${(r / 255).toFixed(3)}, ${(g / 255).toFixed(3)}, ${(b / 255).toFixed(3)})`; };
  const consts = o => 'const vec3 ' + Object.entries(o).map(([k, v]) => `${k} = ${vec3(v)}`).join(', ') + ';\n';

  // shared GLSL for the family: hue, saturation and value, and the sun and horizon of the set
  const HSV = `
uniform vec3 sun;
uniform float horizon;
vec3 hsv(vec3 c) {
  vec4 K = vec4(0., -1. / 3., 2. / 3., -1.);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y), e = 1e-10;
  return vec3(abs(q.z + (q.w - q.y) / (6. * d + e)), d / (q.x + e), q.x);
}
`;
  // the sun and horizon as uniforms, with the sun far off screen when the set has none
  const setU = (o, t, ctx) => ({ sun: o.sun ? [o.sun[0], o.sun[1], o.sun[2]] : [-1e5, -1e5, 0], horizon: o.horizon ?? ctx.H * 0.66 });

  // ---------- 2D helpers for dress ----------
  // text squeezed to a condensed cut, since few faces come condensed in every script
  function condensed(g, text, x, y, size, colour, o = {}) {
    g.save();
    g.translate(x, y);
    if (o.rot) g.rotate(o.rot);
    g.scale(o.squeeze ?? 0.64, 1);
    g.font = `${o.weight || 'bold'} ${Math.round(size)}px ${o.family || '"Helvetica Neue", Helvetica, Arial, sans-serif'}`;
    g.textAlign = o.align || 'left';
    g.textBaseline = o.baseline || 'alphabetic';
    g.fillStyle = colour;
    g.fillText(text, 0, 0);
    g.restore();
  }
  // a blob with a noisy rim and drips running down from it, as a splat of slime or paint
  function splat(g, x, y, r, colour, seed) {
    const rnd = Restyle.rng(seed);
    g.fillStyle = colour;
    g.beginPath();
    const n = 18;
    for (let i = 0; i <= n; i++) {
      const a = i / n * TAU, rr = r * (0.7 + 0.45 * rnd()) * (i % 3 ? 1 : 1.25);
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath();
    g.fill();
    for (let i = 0; i < 7; i++) {
      const a = rnd() * TAU, d = r * (1.2 + rnd() * 0.6), s = r * (0.08 + rnd() * 0.12);
      g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, s, 0, TAU); g.fill();
    }
    for (let i = 0; i < 3; i++) {
      const dx = (rnd() - 0.5) * r * 1.1, len = r * (0.5 + rnd() * 0.9), w = r * (0.1 + rnd() * 0.08);
      g.fillRect(x + dx - w / 2, y, w, r * 0.6 + len);
      g.beginPath(); g.arc(x + dx, y + r * 0.6 + len, w * 0.75, 0, TAU); g.fill();
    }
  }
  function squiggle(g, x, y, len, amp, waves, width, colour, rot = 0) {
    g.save();
    g.translate(x, y); g.rotate(rot);
    g.strokeStyle = colour; g.lineWidth = width; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i <= 60; i++) { const u = i / 60; g[i ? 'lineTo' : 'moveTo'](u * len, Math.sin(u * waves * TAU) * amp); }
    g.stroke();
    g.restore();
  }
  function zigzag(g, x, y, len, amp, n, width, colour, rot = 0) {
    g.save();
    g.translate(x, y); g.rotate(rot);
    g.strokeStyle = colour; g.lineWidth = width; g.lineJoin = 'miter';
    g.beginPath();
    for (let i = 0; i <= n; i++) g[i ? 'lineTo' : 'moveTo'](i / n * len, i % 2 ? amp : -amp);
    g.stroke();
    g.restore();
  }

  // ---------- constructivist ----------
  // Red, black and cream inks. The subject is a halftone photograph cut out with a paper margin. Reds and ochres print solid red, darks solid black, mid tones in a coarse screen, and the light ground
  // carries red rays from the sun.
  const CON = { RED: '#c8191f', BLK: '#171413', CREAM: '#ece1c6', PHOTO: '#f3eee0' };
  const CON_POST = HSV + consts(CON) + `
void main() {
  vec2 p = px();
  vec3 c = S(p), h = hsv(c);
  float l = luma(c), sub = subject(p);
  vec3 sheet = CREAM * (.93 + .08 * paper(p, 1.6));
  vec3 col = sheet;
  float warmRed = step(.4, h.y) * step(.2, h.z) * (step(h.x, .12) + step(.93, h.x));
  if (warmRed > .5 || glowing(p) > .5) col = RED;
  else if (l < .3) col = BLK;
  else {
    float cell = 13. * k;
    vec2 cc = cellCentre(p, cell, .785398);
    float v = clamp((.7 - luma(blur(cc, cell * .45))) * 2.4, 0., 1.);
    col = mix(sheet, BLK, halftone(p, v, cell, .785398));
    // the light ground above the horizon takes red rays fanning from the sun
    vec2 d = p - sun.xy;
    float ray = step(.62, fract(atan(d.y, d.x) / TAU * 16. + .02));
    if (v < .12 && p.y < horizon && length(d) > sun.z * 1.05) col = mix(col, RED, ray);
  }
  // the photograph's paper margin, then the photograph itself in a fine hard screen
  if (sub < .5 && blurSubject(p, 7. * k) > .03) col = PHOTO * (.96 + .04 * paper(p, 1.));
  if (sub > .5) {
    float cell = 6.5 * k;
    vec2 cc = cellCentre(p, cell, .26);
    float v = clamp((.66 - luma(S(cc))) * 1.5 + .12, 0., 1.);
    col = mix(PHOTO, BLK, halftone(p, v, cell, .26));
  }
  // ink lies unevenly on rough stock
  col = mix(col, sheet, .07 * smoothstep(.55, .9, noise(p * .08)));
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'constructivist', title: 'Constructivist poster', family: 'design',
    defaults: { slogan: 'ТИХИЙ ЧАС', side: 'ВСЕ НА ОТДЫХ', number: '№ 3 · 1927' },
    post: CON_POST,
    uniforms: setU,
    paint: { ink: CON.BLK, line: 2, shade: 0.35, dark: CON.BLK },
    dress(g, t, o, ctx) {
      const { W, H, S } = ctx;
      // a black band rising across the lower left, the slogan reversed out of it in cream
      g.save();
      g.translate(-60 * S, H - 44 * S);
      g.rotate(-0.21);
      g.fillStyle = CON.BLK;
      g.fillRect(0, -150 * S, 900 * S, 150 * S);
      g.fillStyle = CON.RED;
      g.fillRect(0, 0, 900 * S, 22 * S);
      condensed(g, o.slogan, 70 * S, -26 * S, 138 * S, CON.CREAM);
      g.restore();
      // the side line runs up the left edge, and the issue number sits on a red block at the top right
      condensed(g, o.side, 66 * S, H * 0.62, 64 * S, CON.BLK, { rot: -Math.PI / 2, squeeze: 0.7 });
      g.fillStyle = CON.RED;
      g.fillRect(W - 330 * S, 40 * S, 290 * S, 70 * S);
      condensed(g, o.number, W - 312 * S, 96 * S, 56 * S, CON.CREAM, { squeeze: 0.75 });
      g.fillStyle = CON.BLK;
      g.fillRect(W - 330 * S, 124 * S, 290 * S, 12 * S);
    },
  });

  // ---------- bauhaus ----------
  // The backdrop builds the world from primitives: the sun is a disc half yellow and half red, the peak a black
  // triangle, the hills blue half-discs, the house a red square under a black triangle. The post snaps every colour
  // to the five inks and prints them on cream with a little tooth.
  const BAU = { CREAM: '#ece4d0', RED: '#d42a1e', YELLOW: '#f2b70f', BLUE: '#1e4fa3', BLACK: '#181716' };
  const BAU_POST = consts(BAU) + `
void main() {
  vec2 p = px();
  vec3 c = nearest(S(p));
  vec3 col = c * (.95 + .05 * paper(p, 1.4));
  // the inks print flat but not quite solid
  if (c != CREAM) col = mix(col, CREAM, .06 * smoothstep(.6, .95, noise(p * .12)));
  o = vec4(col, 1.);
}`;
  function bauFill(c, i) {
    if (i.kind === 'skin') return BAU.BLACK;
    if (i.kind === 'hair' || i.kind === 'shoe') return BAU.BLACK;
    const [r, g, b] = Restyle.hex(c.startsWith('#') ? c : '#808080');
    if (r > g * 1.4 && r > b * 1.4) return BAU.RED;
    if (r > 150 && g > 120 && b < 100) return BAU.YELLOW;
    if (g > r && g >= b) return BAU.BLUE;
    if (b > r) return BAU.BLUE;
    return r + g + b > 450 ? BAU.YELLOW : BAU.BLACK;
  }
  Restyle.add({
    name: 'bauhaus', title: 'Bauhaus', family: 'design',
    defaults: { heading: 'stille stunde', small: ['haus der form', 'ausstellung', 'sommer 1926'] },
    palette: Object.values(BAU),
    post: BAU_POST,
    paint: { ink: BAU.BLACK, line: 1.4, fill: bauFill },
    backdrop(f, t, o, ctx, m) {
      const { W, H, S } = ctx, hor = o.horizon ?? H * 0.66, fl = o.floor ?? H * 0.84;
      const [sx, sy, sr] = o.sun || [W * 0.5, H * 0.42, 200 * S];
      const disc = (x, y, r, a0 = 0, a1 = TAU) => { f.beginPath(); f.moveTo(x, y); f.arc(x, y, r, a0, a1); f.closePath(); f.fill(); };
      f.fillStyle = BAU.CREAM; f.fillRect(0, 0, W, H);
      // a big blue quarter-disc in the top left and a black bar across the top right
      f.fillStyle = BAU.BLUE; disc(0, 0, 330 * S, 0, Math.PI / 2);
      f.fillStyle = BAU.BLACK; f.fillRect(W * 0.62, 150 * S, W * 0.34, 18 * S);
      f.fillRect(W * 0.62, 186 * S, W * 0.2, 8 * S);
      // the peak, a black triangle, and the sun, half yellow and half red
      f.fillStyle = BAU.BLACK; f.fill(ctx.path([[W * 0.6, hor], [W * 0.76, hor - 330 * S], [W * 0.92, hor]]));
      f.fillStyle = BAU.YELLOW; disc(sx, sy, sr);
      f.fillStyle = BAU.RED; disc(sx, sy, sr, Math.PI / 2, Math.PI * 1.5);
      if (m) for (const q of [m.heat, m.light]) { q.beginPath(); q.arc(sx, sy, sr, 0, TAU); q.fill(); }
      // blue half-discs for hills, then the ground in black with a yellow strip
      f.fillStyle = BAU.BLUE; disc(W * 0.16, hor, 260 * S, Math.PI, TAU);
      f.fillStyle = BAU.RED; disc(W * 0.36, hor, 140 * S, Math.PI, TAU);
      f.fillStyle = BAU.BLACK; f.fillRect(0, hor, W, H - hor);
      f.fillStyle = BAU.YELLOW; f.fillRect(0, fl - 8 * S, W, 16 * S);
      // a house of a red square under a black triangle, with a yellow window, and a tree of a blue disc on a stick
      const hx = W * 0.75, hw = 200 * S;
      f.fillStyle = BAU.RED; f.fillRect(hx, fl - hw, hw, hw);
      f.fillStyle = BAU.CREAM; f.fill(ctx.path([[hx - 10 * S, fl - hw], [hx + hw / 2, fl - hw - 110 * S], [hx + hw + 10 * S, fl - hw]]));
      f.fillStyle = BAU.YELLOW; f.fillRect(hx + hw * 0.55, fl - hw * 0.7, hw * 0.3, hw * 0.3);
      if (m) m.light.fillRect(hx + hw * 0.55, fl - hw * 0.7, hw * 0.3, hw * 0.3);
      f.fillStyle = BAU.CREAM; f.fillRect(W * 0.18 - 9 * S, fl - 300 * S, 18 * S, 300 * S);
      f.fillStyle = BAU.YELLOW; disc(W * 0.18, fl - 330 * S, 110 * S);
      f.fillStyle = BAU.BLUE; disc(W * 0.18, fl - 330 * S, 110 * S, -Math.PI / 2, Math.PI / 2);
    },
    dress(g, t, o, ctx) {
      const { W, S } = ctx, x = W * 0.62;
      g.save();
      g.fillStyle = BAU.BLACK;
      g.font = `bold ${Math.round(92 * S)}px Futura, "Helvetica Neue", Helvetica, sans-serif`;
      g.letterSpacing = `${-2 * S}px`;
      g.fillText(o.heading, x, 120 * S);
      g.letterSpacing = '0px';
      g.font = `${Math.round(24 * S)}px Futura, "Helvetica Neue", Helvetica, sans-serif`;
      o.small.forEach((s, i) => g.fillText(s, x, (232 + i * 30) * S));
      g.fillStyle = BAU.RED; g.fillRect(x - 40 * S, 214 * S, 24 * S, 24 * S);
      g.restore();
    },
  });

  // ---------- destijl ----------
  // A few large rectangles between thick black bars. The frame is split like a k-d tree, first along the horizon and
  // then at most four levels deeper at places chosen by the seed, so the layout holds still while the scene moves. A rectangle under a sixth of the
  // frame takes the colour most of it snaps to, if that is red, yellow or blue and covers most of it,
  // and the rest are white.
  // Where the figure is, a finer grid of blocks with thinner bars draws it in blue, red and black.
  const DS = { WHITE: '#f2efe6', RED: '#c8201c', YELLOW: '#f1c40f', BLUE: '#1f3e95', BLACK: '#141414' };
  const DS_POST = HSV + consts(DS) + `
// inks by index: 0 white, 1 red, 2 yellow, 3 blue, 4 black
vec3 inkOf(int i) { return i == 1 ? RED : i == 2 ? YELLOW : i == 3 ? BLUE : i == 4 ? BLACK : WHITE; }
// the first pass snaps every pixel once, so the counts below read an index rather than snap every sample
int at(vec2 p) {
  ivec2 q = ivec2(clamp(p, vec2(1.), res - 1.));
  return int(texelFetch(prev, ivec2(q.x, int(res.y) - 1 - q.y), 0).r * 4. + .5);
}
void main() {
  vec2 p = px(), lo = vec2(0.), hi = res;
  float id = 1.;
  // the first bar runs along the horizon; the rest of the layout comes from the seed, so it holds still while
  // the scene moves under it
  float hz = clamp(horizon, res.y * .25, res.y * .8);
  if (p.y < hz) hi.y = hz; else lo.y = hz;
  id = 2. + step(hz, p.y);
  for (int lev = 1; lev < 5; lev++) {
    vec2 sz = hi - lo;
    float r = hash(vec2(id * 1.37, seed * 3.7));
    if ((lev > 2 && r < .35) || min(sz.x, sz.y) < 140. * k) break;
    float f = .3 + .1 * floor(hash(vec2(id * 2.11, seed + 5.3)) * 5.);
    if (sz.x > sz.y * 1.2 || (sz.x > sz.y * .8 && r > .5)) { float m = lo.x + sz.x * f; if (p.x < m) hi.x = m; else lo.x = m; id = id * 2. + step(m, p.x); }
    else { float m = lo.y + sz.y * f; if (p.y < m) hi.y = m; else lo.y = m; id = id * 2. + step(m, p.y); }
  }
  // the colour most of the rectangle snaps to, away from the figure
  vec2 sz = hi - lo;
  float n[5] = float[5](0., 0., 0., 0., 0.);
  float tot = 0.;
  for (int j = 0; j < 5; j++) for (int i = 0; i < 5; i++) {
    vec2 q = lo + sz * (vec2(float(i), float(j)) + .5) / 5.;
    if (subject(q) > .5) continue;
    int c = at(q);
    if (c == 1) n[1] += 1.; else if (c == 2) n[2] += 1.; else if (c == 3) n[3] += 1.;
    tot += 1.;
  }
  // only rectangles under a sixth of the frame take colour, so most of the canvas stays white
  int win = 0;
  bool small = sz.x * sz.y < res.x * res.y / 6.;
  for (int i = 1; i < 4; i++) if (small && n[i] > n[win] && n[i] > tot * .6) win = i;
  // red is rare in a landscape, so a rectangle holding a fair patch of it turns red
  if (small && win == 0 && n[1] > tot * .15) win = 1;
  vec3 fill = inkOf(win);
  vec2 f = p - lo;
  float bw = 15. * k;
  float bar = step(min(min(f.x, sz.x - f.x), min(f.y, sz.y - f.y)), bw * .5);
  // the figure as blocks on a finer grid, each taking its centre's colour, the dark ones black
  float cell = 26. * k;
  vec2 cc = (floor(p / cell) + .5) * cell;
  if (blurSubject(cc, cell * .35) > .45) {
    int c = at(cc);
    fill = c == 4 ? BLACK : c == 1 ? RED : c == 2 ? YELLOW : BLUE;
    vec2 g = abs(p - cc);
    bar = max(bar, step(cell * .5 - 3. * k, max(g.x, g.y)));
  }
  vec3 col = mix(fill, BLACK, bar);
  // oil on canvas: a faint weave and the brush
  col *= .96 + .04 * paper(p, .8);
  o = vec4(col, 1.);
}`;
  const DS_SNAP = HSV + `
int snap(vec3 c) {
  vec3 h = hsv(c);
  if (h.z < .3) return 4;
  if (h.y < .3) return 0;
  if (h.x < .055 || h.x > .9) return 1;
  if (h.x < .17) return h.y > .45 && h.z > .55 ? 2 : 0;
  if (h.x > .5 && h.x < .78) return h.z < .8 && h.y > .5 ? 3 : 0;
  return 0;
}
void main() { o = vec4(float(snap(S(px()))) / 4., 0., 0., 1.); }`;
  Restyle.add({
    name: 'destijl', title: 'De Stijl', family: 'design',
    post: [DS_SNAP, DS_POST],
    uniforms: setU,
    paint: { line: 0 },
  });

  // ---------- swiss ----------
  // The frame is printed as a duotone in black and red, set on a white sheet at the right of a strict grid, beside a
  // red block and a flush-left title in Helvetica.
  const SW = { PAPER: '#f1efea', INK: '#151515', RED: '#e2231a' };
  const SW_POST = consts(SW) + `
void main() {
  vec2 p = px();
  float l = smoothstep(.04, .96, luma(S(p)));
  float black = pow(1. - l, 1.6) * .95, red = smoothstep(.15, .75, 1. - l) * .85;
  vec3 col = PAPER * mix(vec3(1.), RED, red) * mix(vec3(1.), INK / PAPER, black);
  col *= .985 + .015 * paper(p, 1.);
  o = vec4(col, 1.);
}`;
  function swissBox(ctx) { const { W, H } = ctx, w = 0.56 * W; return [0.39 * W, 0.09 * H, w, w * H / W]; }
  Restyle.add({
    name: 'swiss', title: 'Swiss poster', family: 'design',
    defaults: { kicker: 'Ausstellung der Stille', lines: ['Täglich 10–18 Uhr', 'Eintritt frei', 'Halle 3'], place: ['Kunsthaus am See', 'Seestrasse 12'] },
    post: SW_POST,
    paint: { line: 0 },
    box: swissBox,
    under(g, t, o, ctx) { g.fillStyle = SW.PAPER; g.fillRect(0, 0, ctx.W, ctx.H); },
    dress(g, t, o, ctx) {
      const { W, H, S } = ctx, [bx, by, bw, bh] = swissBox(ctx), L = 0.05 * W;
      const [y, m, d] = o.date || [1988, 10, 1];
      g.save();
      g.fillStyle = SW.RED;
      g.fillRect(L, by, 0.29 * W, 0.4 * H);
      g.fillStyle = '#fff';
      g.font = `bold ${Math.round(34 * S)}px "Helvetica Neue", Helvetica, sans-serif`;
      g.fillText(`${d}.${m}.–${d}.${(m % 12) + 1}.${y}`, L + 22 * S, by + 0.4 * H - 26 * S);
      // the title, flush left, set tight
      g.fillStyle = SW.INK;
      g.font = `bold ${Math.round(168 * S)}px "Helvetica Neue", Helvetica, sans-serif`;
      g.letterSpacing = `${-7 * S}px`;
      const words = String(o.title || '').split(' ');
      words.forEach((w, i) => g.fillText(w, L - 8 * S, by + 0.4 * H + (180 + i * 150) * S));
      g.letterSpacing = '0px';
      // a rule and two columns of small type under the photograph
      g.fillRect(bx, by + bh + 26 * S, bw, 3 * S);
      g.font = `bold ${Math.round(26 * S)}px "Helvetica Neue", Helvetica, sans-serif`;
      g.fillText(o.kicker, bx, by + bh + 70 * S);
      g.font = `${Math.round(24 * S)}px "Helvetica Neue", Helvetica, sans-serif`;
      o.lines.forEach((s, i) => g.fillText(s, bx, by + bh + (104 + i * 30) * S));
      o.place.forEach((s, i) => g.fillText(s, bx + bw * 0.52, by + bh + (70 + i * 30) * S));
      g.restore();
    },
  });

  // ---------- deco ----------
  // Gold on black. Darks go black, mid tones to bronze shaded in fine vertical lines, and lights to gold leaf laid
  // in squares. Every edge is engraved in gold, and a sunburst fans from the sun across the dark sky.
  const DECO = { BLACK: '#0c0b0a', BRONZE: '#5a4220', GOLD: '#c9a24a', PALE: '#f0d891' };
  const DECO_POST = HSV + consts(DECO) + `
vec3 leaf(vec2 p, vec3 c) {
  // gold leaf laid in squares, each a touch different, with a brushed sheen
  vec2 q = floor(p / (54. * k));
  float sq = hash(q + 3.1), sheen = noise(vec2(p.x * .004, p.y * .06) + q);
  vec3 g = c * (.86 + .2 * sq) * (.9 + .2 * sheen);
  float seam = step(min(fract(p.x / (54. * k)), fract(p.y / (54. * k))), .025);
  return g * (1. - .12 * seam);
}
void main() {
  vec2 p = px();
  vec3 c = S(p);
  float l = luma(c);
  vec3 col = BLACK;
  if (l > .7 || glowing(p) > .5) col = leaf(p, GOLD);
  else if (l > .5) col = mix(BLACK, BRONZE, step(.45, fract(p.x / (7. * k))));
  // the sunburst: rays alternately broad and fine across the dark sky
  vec2 d = p - sun.xy;
  float a = atan(d.y, d.x) / TAU * 48., ri = length(d);
  float fan = step(abs(fract(a) - .5), mix(.06, .16, step(.5, fract(a * .5))));
  if (col == BLACK && p.y < horizon && ri > sun.z * 1.12) col = mix(col, GOLD * .85, fan * smoothstep(1400. * k, 300. * k, ri));
  // a gold ring round the sun, and every edge engraved
  col = mix(col, PALE, smoothstep(5. * k, 2. * k, abs(ri - sun.z * 1.06)));
  float e = max(edges(p, 1.5 * k), subjectEdge(p, 2. * k));
  col = mix(col, PALE, smoothstep(.25, .6, e));
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'deco', title: 'Art Deco', family: 'design',
    post: DECO_POST,
    uniforms: setU,
    paint: { line: 0 },
    dress(g, t, o, ctx) {
      const { W, H, S } = ctx;
      // a double gold frame with stepped corners
      g.save();
      g.strokeStyle = DECO.GOLD;
      const stepped = (m, s) => {
        g.beginPath();
        g.moveTo(m + s, m); g.lineTo(W - m - s, m); g.lineTo(W - m - s, m + s / 2); g.lineTo(W - m - s / 2, m + s / 2); g.lineTo(W - m - s / 2, m + s);
        g.lineTo(W - m, m + s); g.lineTo(W - m, H - m - s); g.lineTo(W - m - s / 2, H - m - s); g.lineTo(W - m - s / 2, H - m - s / 2);
        g.lineTo(W - m - s, H - m - s / 2); g.lineTo(W - m - s, H - m); g.lineTo(m + s, H - m); g.lineTo(m + s, H - m - s / 2);
        g.lineTo(m + s / 2, H - m - s / 2); g.lineTo(m + s / 2, H - m - s); g.lineTo(m, H - m - s); g.lineTo(m, m + s);
        g.lineTo(m + s / 2, m + s); g.lineTo(m + s / 2, m + s / 2); g.lineTo(m + s, m + s / 2); g.closePath();
        g.stroke();
      };
      g.lineWidth = 5 * S; stepped(26 * S, 70 * S);
      g.lineWidth = 2 * S; stepped(42 * S, 70 * S);
      // the title in wide geometric capitals on a black plate, with chevrons either side
      const title = String(o.title || '').toUpperCase();
      g.font = `500 ${Math.round(54 * S)}px Futura, "Avenir Next", sans-serif`;
      g.letterSpacing = `${22 * S}px`;
      const tw = g.measureText(title).width;
      g.fillStyle = DECO.BLACK;
      g.fillRect(W / 2 - tw / 2 - 40 * S, 70 * S, tw + 80 * S, 92 * S);
      g.strokeRect(W / 2 - tw / 2 - 40 * S, 70 * S, tw + 80 * S, 92 * S);
      g.fillStyle = DECO.PALE;
      g.textAlign = 'center';
      g.fillText(title, W / 2 + 11 * S, 136 * S);
      g.letterSpacing = '0px';
      g.lineWidth = 3 * S;
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
        const x = W / 2 + s * (tw / 2 + 70 * S + i * 26 * S);
        g.beginPath(); g.moveTo(x - s * 10 * S, 96 * S); g.lineTo(x + s * 4 * S, 116 * S); g.lineTo(x - s * 10 * S, 136 * S); g.stroke();
      }
      g.restore();
    },
  });

  // ---------- nouveau ----------
  // Muted lithograph colour in flat areas, brown outlines heavier round the figure, the sun turned into an
  // ornamented halo behind it, and an arched frame of sage and gold with whiplash curves and a lettered panel.
  const NV = { CREAM: '#efe3c8', SAGE: '#9caf88', OLIVE: '#6b7444', GOLD: '#c9a24a', ROSE: '#d7a59a', TERRA: '#b5653f', TEAL: '#6f8d8a',
    SKY: '#b4c9c3', OCHRE: '#d9b86c', BROWN: '#3b2a20', PLUM: '#7a5260' };
  const NV_POST = HSV + consts(NV) + `
void main() {
  vec2 p = px();
  vec3 c = S(p);
  vec3 even = nearest(mix(c, vec3(luma(c)), .25));
  vec3 col = even * (.95 + .06 * paper(p, 1.3));
  // the halo: rings, a band of beads and a ring of petals in place of the sun
  vec2 d = p - sun.xy;
  float r = length(d) / max(sun.z, 1.), a = atan(d.y, d.x);
  if (r < 1. && subject(p) < .5) {
    col = mix(OCHRE, CREAM, smoothstep(.0, .7, r) * .5);
    float petal = abs(fract(a / TAU * 24.) - .5) * 2.;
    if (r > .52 && r < .8 && (r - .52) / .28 < 1. - petal * .9) col = GOLD;
    float bead = length(vec2(fract(a / TAU * 48.) - .5, (r - .88) * 7.6));
    if (bead < .32) col = TERRA;
    float ring = min(min(abs(r - .97), abs(r - .82)), abs(r - .5));
    col = mix(col, BROWN, smoothstep(.012, .004, ring));
  }
  float e = max(smoothstep(.18, .5, edges(p, 1.4 * k)) * .85, subjectEdge(p, 2.6 * k));
  col = mix(col, BROWN, clamp(e, 0., 1.));
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'nouveau', title: 'Art Nouveau', family: 'design',
    palette: Object.values(NV),
    post: NV_POST,
    uniforms: setU,
    paint: { ink: NV.BROWN, line: 2.6, shade: 0.12, dark: NV.BROWN },
    dress(g, t, o, ctx) {
      const { W, H, S, env } = ctx;
      const L = 0.15 * W, R = 0.85 * W, A = 0.38 * H, B = 0.82 * H, ry = 0.31 * H;
      const opening = (inset) => {
        const p = new env.Path2D();
        p.moveTo(L + inset, B - inset);
        p.lineTo(L + inset, A);
        p.ellipse((L + R) / 2, A, (R - L) / 2 - inset, ry - inset, 0, Math.PI, TAU);
        p.lineTo(R - inset, B - inset);
        p.closePath();
        return p;
      };
      g.save();
      const fr = new env.Path2D();
      fr.rect(0, 0, W, H);
      fr.addPath(opening(0));
      g.fillStyle = NV.SAGE;
      g.fill(fr, 'evenodd');
      // a stipple of darker sage over the frame, as the lithograph's tint
      const rnd = Restyle.rng(11);
      g.save(); g.clip(fr, 'evenodd');
      g.fillStyle = 'rgba(80,96,60,0.25)';
      for (let i = 0; i < 2200; i++) { const x = rnd() * W, y = rnd() * H; g.fillRect(x, y, 2 * S, 2 * S); }
      // whiplash stems climbing each side, gold in a brown line, with leaves and flowers along them
      const bez = (a, b, c, d, u) => a * (1 - u) ** 3 + 3 * b * u * (1 - u) ** 2 + 3 * c * u * u * (1 - u) + d * u ** 3;
      for (const s of [1, -1]) {
        const X = x => (s > 0 ? x : W - x);
        for (let j = 0; j < 3; j++) {
          const x0 = (34 + j * 58) * S;
          const segs = [[[x0, H], [x0 + 220 * S, H * 0.78], [x0 - 120 * S, H * 0.55], [x0 + 120 * S + j * 20 * S, H * 0.36]],
            [[x0 + 120 * S + j * 20 * S, H * 0.36], [x0 + 260 * S, H * 0.22], [x0 + 40 * S, H * 0.1], [x0 + 200 * S, 0]]];
          for (const [w, col] of [[11, NV.BROWN], [6, j === 1 ? NV.OCHRE : NV.GOLD]]) {
            g.strokeStyle = col; g.lineWidth = w * S * (j === 1 ? 1 : 0.8); g.lineCap = 'round';
            g.beginPath();
            g.moveTo(X(segs[0][0][0]), segs[0][0][1]);
            for (const q of segs) g.bezierCurveTo(X(q[1][0]), q[1][1], X(q[2][0]), q[2][1], X(q[3][0]), q[3][1]);
            g.stroke();
          }
          if (j === 2) continue;
          // leaves and a flower at points along the stem
          for (let i = 1; i < 8; i++) {
            const q = segs[i < 4 ? 0 : 1], u = (i % 4) / 4 + 0.12;
            const x = X(bez(q[0][0], q[1][0], q[2][0], q[3][0], u)), y = bez(q[0][1], q[1][1], q[2][1], q[3][1], u);
            const side = (i + j) % 2 ? 1 : -1;
            if ((i + j) % 3 === 0) {
              for (let k = 0; k < 5; k++) {
                const a = k / 5 * TAU + i;
                g.fillStyle = NV.ROSE; g.strokeStyle = NV.BROWN; g.lineWidth = 2.5 * S;
                g.beginPath(); g.ellipse(x + Math.cos(a) * 17 * S, y + Math.sin(a) * 17 * S, 15 * S, 10 * S, a, 0, TAU); g.fill(); g.stroke();
              }
              g.fillStyle = NV.GOLD; g.beginPath(); g.arc(x, y, 9 * S, 0, TAU); g.fill(); g.stroke();
            } else {
              g.fillStyle = NV.OLIVE; g.strokeStyle = NV.BROWN; g.lineWidth = 2.5 * S;
              g.beginPath(); g.ellipse(x + side * s * 22 * S, y - 6 * S, 26 * S, 10 * S, side * s * 0.7, 0, TAU); g.fill(); g.stroke();
            }
          }
        }
      }
      g.restore();
      // the opening's moulding: a gold band between brown lines
      g.strokeStyle = NV.BROWN; g.lineWidth = 4 * S; g.stroke(opening(0));
      g.strokeStyle = NV.GOLD; g.lineWidth = 9 * S; g.stroke(opening(-10 * S));
      g.strokeStyle = NV.BROWN; g.lineWidth = 2.5 * S; g.stroke(opening(-18 * S));
      // the lettered panel under the opening
      const py = B + 26 * S, ph = H - py - 34 * S;
      g.fillStyle = NV.CREAM; g.fillRect(L, py, R - L, ph);
      g.strokeStyle = NV.BROWN; g.lineWidth = 3 * S; g.strokeRect(L, py, R - L, ph);
      g.strokeStyle = NV.GOLD; g.lineWidth = 2 * S; g.strokeRect(L + 8 * S, py + 8 * S, R - L - 16 * S, ph - 16 * S);
      g.fillStyle = NV.BROWN; g.textAlign = 'center';
      g.font = `${Math.round(70 * S)}px Optima, "Avenir Next", serif`;
      g.letterSpacing = `${14 * S}px`;
      g.fillText(String(o.title || '').toUpperCase(), W / 2 + 7 * S, py + ph / 2 + 25 * S);
      g.letterSpacing = '0px';
      // roundels at the panel's ends
      for (const x of [L + 70 * S, R - 70 * S]) {
        g.fillStyle = NV.GOLD; g.beginPath(); g.arc(x, py + ph / 2, 30 * S, 0, TAU); g.fill();
        g.strokeStyle = NV.BROWN; g.lineWidth = 3 * S; g.stroke();
        g.fillStyle = NV.TERRA; g.beginPath(); g.arc(x, py + ph / 2, 12 * S, 0, TAU); g.fill(); g.stroke();
      }
      g.restore();
    },
  });

  // ---------- psychedelic ----------
  // The frame swirls round the sun, and its tones break into bands that alternate between complementary colours
  // of the same lightness, so their edges vibrate. Bands also ripple out from the figure in echoes. The figure
  // itself stays flat and bright in a black line, and the title melts across the top.
  const PSY_POST = HSV + `
const vec3 A0 = vec3(1., .18, .55), B0 = vec3(.1, .78, .3), A1 = vec3(1., .5, .05), B1 = vec3(.15, .35, 1.), A2 = vec3(.55, .1, .85), B2 = vec3(.95, .9, .1);
vec3 band(float i) {
  int n = int(mod(i, 6.));
  return n == 0 ? A0 : n == 1 ? B0 : n == 2 ? A1 : n == 3 ? B1 : n == 4 ? A2 : B2;
}
void main() {
  vec2 p = px();
  vec2 c0 = sun.z > 0. ? sun.xy : res * .5;
  vec2 d = p - c0;
  float r = length(d);
  vec2 q = c0 + rot2(d, 1.1 * exp(-r / (520. * k)));
  q += (vec2(fbm(p * .0025), fbm(p * .0025 + 7.3)) - .5) * 120. * k;
  float lum = mix(luma(blur(q, 8. * k)), .5, blurSubject(q, 10. * k));
  float sub = subject(p);
  float field = lum * 3.2 + 4.5 * blurSubject(p, 60. * k) + 1.5 * fbm(q * .0018) + r / (260. * k);
  vec3 col = band(floor(field * 1.6));
  if (sub > .5) {
    col = hsv(S(p)).z < .2 ? vec3(.08, .02, .12) : hue(saturation(S(p), 2.2), 2.6) * 1.15;
  }
  col = mix(col, vec3(.08, .02, .12), subjectEdge(p, 3. * k));
  o = vec4(clamp(col, 0., 1.), 1.);
}`;
  // the title drawn big, then redrawn in narrow slices, each stretched and dropped a little, so it melts
  const MELT = {};
  function melted(ctx, text, w, h) {
    const key = `${text}|${w}|${h}`;
    if (MELT[key]) return MELT[key];
    const src = ctx.env.makeCanvas(w, h), g = src.getContext('2d');
    let size = h * 0.8;
    g.font = `${Math.round(size)}px "Arial Rounded MT Bold", "Arial Rounded", "Arial Black", sans-serif`;
    while (g.measureText(text).width > w * 0.94 && size > 20) { size -= 4; g.font = `${Math.round(size)}px "Arial Rounded MT Bold", "Arial Black", sans-serif`; }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = size * 0.16; g.strokeStyle = '#1aa84a'; g.strokeText(text, w / 2, h * 0.42);
    const gr = g.createLinearGradient(0, h * 0.1, 0, h * 0.8);
    gr.addColorStop(0, '#ffe23d'); gr.addColorStop(0.5, '#ff7a1a'); gr.addColorStop(1, '#ff2e93');
    g.fillStyle = gr; g.fillText(text, w / 2, h * 0.42);
    const out = ctx.env.makeCanvas(w, Math.round(h * 1.5)), o = out.getContext('2d');
    const sl = 3;
    for (let x = 0; x < w; x += sl) {
      const u = x / w, stretch = 1 + 0.5 * Math.max(0, Math.sin(u * TAU * 3.3 + 0.7)) ** 3, drop = h * 0.06 * Math.sin(u * TAU * 1.5);
      o.drawImage(src, x, 0, sl, h, x, drop + h * 0.05, sl, h * stretch);
    }
    return (MELT[key] = out);
  }
  Restyle.add({
    name: 'psychedelic', title: 'Psychedelic poster', family: 'design',
    post: PSY_POST,
    uniforms: setU,
    paint: { line: 0 },
    dress(g, t, o, ctx) {
      const { W, S } = ctx, w = Math.round(W * 0.8), h = Math.round(190 * S);
      g.drawImage(melted(ctx, String(o.title || '').toUpperCase(), w, h), (W - w) / 2, 10 * S);
    },
  });

  // ---------- memphis ----------
  // Each colour turns to the nearest clashing pastel. Wide flat areas take a pattern chosen by their colour: dots,
  // stripes, squiggles, a grid or confetti. Every shape gets a heavy black line, and the figure stays plain.
  const MEM = { PINK: '#f7a1c4', MINT: '#7fdcc4', YELLOW: '#ffd23f', LILAC: '#b7a2f2', AQUA: '#47b9f0', CORAL: '#ff7059', CREAM: '#fbf3e4', BLACK: '#121212' };
  const MEM_POST = HSV + consts(MEM) + `
vec3 pastel(vec3 c) {
  vec3 h = hsv(c);
  if (h.z < .2) return BLACK;
  if (h.y < .18 && h.z > .75) return CREAM;
  int i = int(mod(floor(h.x * 6. + .5), 6.));
  return i == 0 ? CORAL : i == 1 ? YELLOW : i == 2 ? MINT : i == 3 ? AQUA : i == 4 ? LILAC : PINK;
}
float pattern(vec3 c, vec2 p) {
  float s = 26. * k;
  if (c == CORAL) return step(length(fract(p / s) - .5), .16);
  if (c == YELLOW) return step(abs(fract((p.x + p.y) / (s * 1.4)) - .5), .1);
  if (c == MINT) return step(abs(fract((p.y + sin(p.x / (9. * k)) * 6. * k) / s) - .5), .09);
  if (c == AQUA) return step(min(abs(fract(p.x / s) - .5), abs(fract(p.y / s) - .5)), .05);
  if (c == LILAC) { vec4 q = cells(p, s * 1.8, .9); return step(q.z, 4. * k) * step(.5, h21(floor(q.xy))); }
  return 0.;
}
void main() {
  vec2 p = px();
  vec3 c = pastel(S(p));
  float sub = subject(p);
  vec3 col = c;
  if (sub < .5 && inside(p, 22. * k) > .9) col = mix(col, BLACK, pattern(c, p));
  // confetti over the widest flat areas: small black and coloured shapes on a loose scatter
  vec4 q = cells(p, 90. * k, .9);
  float pick = h21(floor(q.xy / 7.));
  if (sub < .5 && inside(q.xy, 40. * k) > .97 && pick > .55) {
    vec2 l = rot2(p - q.xy, pick * 9.);
    float tri = max(abs(l.x) * .87 + l.y * .5, -l.y) - 9. * k;
    float bar = max(abs(l.x) - 14. * k, abs(l.y) - 3.5 * k);
    float sh = pick > .8 ? tri : bar;
    col = mix(col, pick > .7 ? BLACK : (pick > .62 ? CORAL : AQUA), step(sh, 0.));
  }
  float e = max(smoothstep(.15, .4, edges(p, 2.2 * k)), subjectEdge(p, 3.5 * k));
  col = mix(col, BLACK, clamp(e, 0., 1.));
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'memphis', title: 'Memphis', family: 'design',
    post: MEM_POST,
    paint: { line: 0 },
    dress(g, t, o, ctx) {
      const { W, H, S } = ctx;
      squiggle(g, 60 * S, 70 * S, 260 * S, 16 * S, 4, 9 * S, MEM.BLACK, 0.2);
      squiggle(g, W - 330 * S, H - 90 * S, 280 * S, 16 * S, 4, 9 * S, MEM.CORAL, -0.15);
      zigzag(g, W - 300 * S, 80 * S, 240 * S, 14 * S, 10, 8 * S, MEM.BLACK, 0.1);
      g.fillStyle = MEM.YELLOW; g.strokeStyle = MEM.BLACK; g.lineWidth = 6 * S;
      g.beginPath(); g.moveTo(80 * S, H - 60 * S); g.lineTo(180 * S, H - 220 * S); g.lineTo(260 * S, H - 70 * S); g.closePath(); g.fill(); g.stroke();
    },
  });

  // ---------- op ----------
  // Black and white stripes only. The ground's stripes run across and bend with how light the scene is, so every
  // shape shows as a kink in them; the figure's stripes run upright; the sun is concentric rings.
  const OP_POST = `
uniform vec3 sun;
void main() {
  vec2 p = px();
  float per = 24. * k;
  float lb = luma(blur(p, 14. * k)), ls = luma(S(p));
  float sub = subject(p);
  float s1 = sin((p.y + lb * 90. * k + ls * 16. * k + 22. * k * sin(p.x / (340. * k))) / per * TAU);
  float s2 = sin((p.x + 30. * k * sin(p.y / (90. * k))) / (per * .62) * TAU);
  float s3 = sin(length(p - sun.xy) / (per * .8) * TAU);
  float ring = step(length(p - sun.xy), sun.z) * (1. - sub);
  float s = mix(mix(s1, s3, ring), s2, step(.5, sub));
  float w = fwidth(s);
  float v = smoothstep(-w, w, s);
  o = vec4(mix(vec3(.04), vec3(.96), v), 1.);
}`;
  Restyle.add({
    name: 'op', title: 'Op art', family: 'design',
    post: OP_POST,
    uniforms: (o, t, ctx) => ({ sun: o.sun ? [o.sun[0], o.sun[1], o.sun[2]] : [-1e5, -1e5, 0] }),
    paint: { line: 0 },
  });

  // ---------- kids90s ----------
  // Loud flat colour. Wide areas fill with clashing zigzags, checks and stripes, the figure is outlined thick and
  // throws a hard purple shadow, and splats, squiggles and a tilted title crowd the edges.
  const K90 = { SLIME: '#9be22d', PINK: '#ff2e93', PURPLE: '#7b2ff7', TEAL: '#00c9c8', YELLOW: '#ffe23d', ORANGE: '#ff8a00', BLACK: '#111111', WHITE: '#ffffff' };
  const K90_POST = HSV + consts(K90) + `
vec3 loud(vec3 c) {
  vec3 h = hsv(c);
  if (h.z < .2) return BLACK;
  if (h.y < .15 && h.z > .8) return WHITE;
  int i = int(mod(floor(h.x * 6. + .5), 6.));
  return i == 0 ? PINK : i == 1 ? YELLOW : i == 2 ? SLIME : i == 3 ? TEAL : i == 4 ? PURPLE : ORANGE;
}
void main() {
  vec2 p = px();
  vec3 c = loud(S(p));
  float sub = subject(p);
  vec3 col = c;
  if (sub < .5 && inside(p, 20. * k) > .9) {
    float s = 46. * k;
    if (c == TEAL || c == PURPLE) {
      float zz = abs(fract((p.x + abs(fract(p.y / s) - .5) * s) / s) - .5);
      col = mix(PURPLE, TEAL, step(zz, .25));
    } else if (c == YELLOW || c == ORANGE) {
      col = mix(YELLOW, PINK, step(.5, mod(floor(p.x / s) + floor(p.y / s), 2.)) * .85);
    } else if (c == SLIME) col = mix(SLIME, YELLOW, step(.5, fract((p.x - p.y) / s)));
  }
  // the figure's hard shadow, down and to the right
  if (sub < .5 && subject(p - vec2(16., 14.) * k) > .5) col = PURPLE * .6;
  col = mix(col, BLACK, max(smoothstep(.2, .5, edges(p, 2. * k)) * (1. - sub), subjectEdge(p, 4. * k)));
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'kids90s', title: "90s kids' TV", family: 'design',
    post: K90_POST,
    paint: { line: 0, fill: (c, i) => (i.kind === 'skin' ? c : Restyle.mix(c, '#ffffff', 0.15)) },
    dress(g, t, o, ctx) {
      const { W, H, S } = ctx;
      splat(g, 90 * S, 90 * S, 110 * S, K90.SLIME, 4);
      splat(g, W - 120 * S, H - 120 * S, 120 * S, K90.PINK, 9);
      zigzag(g, 40 * S, H - 80 * S, 300 * S, 22 * S, 9, 12 * S, K90.YELLOW, -0.1);
      squiggle(g, W - 360 * S, 80 * S, 300 * S, 20 * S, 3, 12 * S, K90.TEAL, 0.15);
      const rnd = Restyle.rng(21);
      for (let i = 0; i < 26; i++) {
        const edge = i % 4, u = rnd();
        const x = edge === 0 ? u * W : edge === 1 ? W - rnd() * 140 * S : edge === 2 ? u * W : rnd() * 140 * S;
        const y = edge === 0 ? rnd() * 120 * S : edge === 2 ? H - rnd() * 110 * S : u * H;
        g.save(); g.translate(x, y); g.rotate(rnd() * TAU);
        g.fillStyle = [K90.PINK, K90.YELLOW, K90.PURPLE, K90.TEAL, K90.SLIME][i % 5];
        if (i % 3) g.fillRect(-14 * S, -5 * S, 28 * S, 10 * S);
        else { g.beginPath(); g.moveTo(0, -14 * S); g.lineTo(12 * S, 9 * S); g.lineTo(-12 * S, 9 * S); g.fill(); }
        g.restore();
      }
      // the title, tilted, in black-edged capitals with a hard shadow
      g.save();
      g.translate(W * 0.5, 120 * S); g.rotate(-0.06);
      g.font = `${Math.round(96 * S)}px "Arial Black", Impact, sans-serif`;
      g.textAlign = 'center'; g.lineJoin = 'round';
      const title = String(o.title || '').toUpperCase();
      g.fillStyle = K90.PURPLE; g.fillText(title, 10 * S, 10 * S);
      g.lineWidth = 14 * S; g.strokeStyle = K90.BLACK; g.strokeText(title, 0, 0);
      g.fillStyle = K90.YELLOW; g.fillText(title, 0, 0);
      g.restore();
    },
  });

  // ---------- mcm ----------
  // Fills printed in a small palette and laid off-register from the ink line, which is drawn from the frame's own
  // edges and breaks where the brush ran dry. Dry speckle shows the paper through the colour, and small starbursts
  // sit in the open sky.
  const MCM = { CREAM: '#efe6cf', MUSTARD: '#d9a62e', TEAL: '#2a8c8c', ORANGE: '#d4642c', OLIVE: '#7d8a3a', BROWN: '#5a3b22', INK: '#1f1a17', PALE: '#a9c6c2' };
  const MCM_POST = HSV + consts(MCM) + `
void main() {
  vec2 p = px();
  vec3 c = nearest(mix(S(p - vec2(14., -9.) * k), vec3(1.), .2));
  vec3 col = c;
  // dry colour: the paper shows through in streaks where the brush ran out
  if (c != CREAM) col = mix(col, CREAM, .8 * step(.8, noise(vec2(p.x * .015, p.y * .45)) * .7 + noise(p * .04) * .4));
  col *= .96 + .05 * paper(p, 1.4);
  // the ink line, broken where the brush skipped
  float e = max(smoothstep(.2, .5, edges(p, 1.6 * k)), subjectEdge(p, 2.4 * k));
  col = mix(col, INK, e * step(.2, noise(p * .05 + 3.)));
  // starbursts in the open, light sky
  vec4 q = cells(p, 120. * k, .8);
  vec2 l = p - q.xy;
  float pick = h21(floor(q.xy));
  if (pick > .5 && subject(q.xy) < .5 && luma(S(q.xy)) > .62 && q.xy.y < horizon && inside(q.xy, 30. * k) > .95) {
    float a = atan(l.y, l.x), r = length(l) / k;
    float spike = 14. * pow(abs(cos(a * 4. + pick * 5.)), 18.) + 3.5;
    col = mix(col, INK, step(r, spike) * step(.5, mod(pick * 10., 2.)));
    col = mix(col, ORANGE, step(r, spike) * step(mod(pick * 10., 2.), .5));
  }
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'mcm', title: 'Mid-century illustration', family: 'design',
    palette: Object.values(MCM),
    post: MCM_POST,
    uniforms: setU,
    paint: { line: 0 },
  });

  // ---------- corporate ----------
  // Smooth flat vector shapes in pastels, no outlines and no texture, and skin in violet. The backdrop is the house
  // style's world: a lavender ground, a soft sun, rounded blobs for hills and a potted plant.
  const CORP = { LAV: '#efe7ff', CORAL: '#ff7a59', VIOLET: '#6c4cf5', INDIGO: '#3b2f8f', MINT: '#27b27a', YELLOW: '#ffc93c', PINK: '#ff9ec4', SKY: '#a6c8ff', WHITE: '#ffffff' };
  const CORP_POST = consts(CORP) + `
void main() {
  vec2 p = px();
  vec3 c = S(p);
  o = vec4(nearest(mix(c, vec3(1.), .18)), 1.);
}`;
  function corpFill(c, i) {
    if (i.kind === 'skin') return CORP.VIOLET;
    if (i.kind === 'hair') return CORP.INDIGO;
    if (i.kind === 'shoe') return CORP.INDIGO;
    const [r, g, b] = Restyle.hex(c.startsWith('#') ? c : '#808080');
    if (g > r && g > b) return CORP.CORAL;
    if (b > r && b > g) return CORP.INDIGO;
    if (r > 180 && g < 90) return CORP.YELLOW;
    return r + g + b > 600 ? CORP.WHITE : CORP.PINK;
  }
  Restyle.add({
    name: 'corporate', title: 'Corporate Memphis', family: 'design',
    palette: Object.values(CORP),
    post: CORP_POST,
    paint: { line: 0, fill: corpFill },
    backdrop(f, t, o, ctx, m) {
      const { W, H, S } = ctx, hor = o.horizon ?? H * 0.66, fl = o.floor ?? H * 0.84;
      const [sx, sy, sr] = o.sun || [W * 0.5, H * 0.42, 200 * S];
      f.fillStyle = CORP.LAV; f.fillRect(0, 0, W, H);
      f.fillStyle = CORP.YELLOW; f.beginPath(); f.arc(sx, sy, sr, 0, TAU); f.fill();
      if (m) for (const q of [m.heat, m.light]) { q.beginPath(); q.arc(sx, sy, sr, 0, TAU); q.fill(); }
      // rounded blobs for hills and a pink cloud
      f.fillStyle = CORP.SKY; f.beginPath(); f.ellipse(W * 0.78, hor + 40 * S, 520 * S, 260 * S, 0, Math.PI, TAU); f.fill();
      f.fillStyle = CORP.MINT; f.beginPath(); f.ellipse(W * 0.2, hor + 60 * S, 600 * S, 230 * S, 0, Math.PI, TAU); f.fill();
      f.fillStyle = CORP.PINK; f.beginPath(); f.ellipse(W * 0.22, 220 * S, 150 * S, 60 * S, 0, 0, TAU); f.ellipse(W * 0.27, 190 * S, 90 * S, 70 * S, 0, 0, TAU); f.fill();
      f.fillStyle = CORP.WHITE; f.fillRect(0, hor + 40 * S, W, H);
      f.fillStyle = CORP.PINK; f.beginPath(); f.ellipse(W * 0.48, fl + 4 * S, 320 * S, 40 * S, 0, 0, TAU); f.fill();
      // a potted plant of long leaves at the right
      const px = W * 0.8, py = fl;
      f.fillStyle = CORP.MINT;
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i - 2.5) * 0.32;
        f.save(); f.translate(px, py - 140 * S); f.rotate(a + Math.PI / 2);
        f.beginPath(); f.ellipse(0, -120 * S, 30 * S, 120 * S, 0, 0, TAU); f.fill(); f.restore();
      }
      f.fillStyle = CORP.CORAL; f.fill(ctx.path([[px - 90 * S, py - 150 * S], [px + 90 * S, py - 150 * S], [px + 66 * S, py], [px - 66 * S, py]]));
    },
  });
});
