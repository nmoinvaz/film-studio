// Restyle ancient: styles from before print, on rock, pots, floors, stone, vellum and glass.
//   cave          a Paleolithic cave wall: ochre and charcoal soaked into torchlit rock, with bison and hand stencils
//   egypt         an Egyptian tomb painting: flat mineral colours outlined in black on plaster, between columns of signs
//   blackfigure   Greek black-figure pottery: the scene in black glaze on terracotta, incised in the clay, under a meander
//   greekgeo      a Greek geometric vase: angular silhouettes in a panel among bands of meanders, zigzags and birds
//   mosaic        a Roman mosaic: stone tesserae set in rows, cut along the outlines, inside a running-wave border
//   mayacodex     a Maya codex page: fine black line and flat colour on stucco, ruled in red, with glyph blocks and numbers
//   stela         a low-relief limestone carving, raised and lit from the side, weathered, in a carved frame of glyphs
//   illuminated   an illuminated manuscript: a miniature in a gold frame on vellum, with a great initial, vines and text
//   stainedglass  stained glass: jewel-coloured panes in lead, backlit, in three lancet windows in a dark stone wall
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('../restyle.js'));
  else factory(root.Restyle);
})(typeof self !== 'undefined' ? self : this, function (Restyle) {
  'use strict';
  const TAU = Math.PI * 2;
  const vec3 = c => { const [r, g, b] = Restyle.hex(c); return `vec3(${(r / 255).toFixed(3)}, ${(g / 255).toFixed(3)}, ${(b / 255).toFixed(3)})`; };
  // the nearest of a list of hex colours to a hex colour, by weighted RGB distance; other colours are kept
  function nearest(c, list) {
    if (!/^#[0-9a-f]{6}$/i.test(c)) return c;
    const a = Restyle.hex(c);
    let best = list[0], bd = 1e9;
    for (const b of list) { const q = Restyle.hex(b), d = 0.3 * (a[0] - q[0]) ** 2 + 0.59 * (a[1] - q[1]) ** 2 + 0.11 * (a[2] - q[2]) ** 2; if (d < bd) { bd = d; best = b; } }
    return best;
  }
  // a sheet the size of the frame, for ornament drawn once
  function sheet(ctx) { const c = ctx.env.makeCanvas(ctx.W, ctx.H); return { c, g: c.getContext('2d') }; }
  // a cache of one sheet per style, redrawn only when the key changes
  function cached(draw) {
    let key = null, out = null;
    return (ctx, o, k) => { if (k !== key) { key = k; out = draw(ctx, o); } return out; };
  }
  // words that read as text at a glance, from syllables, never real sentences
  function prose(rnd, n, syl) {
    const out = [];
    for (let i = 0; i < n; i++) {
      let w = '';
      for (let j = 0, m = rnd() < 0.3 ? 1 : 2 + Math.floor(rnd() * 2); j < m; j++) w += syl[Math.floor(rnd() * syl.length)];
      out.push(w);
    }
    return out;
  }

  // ---------- shared GLSL ----------
  // A picture shown in a box: pic is the box in px, and view the part of the flat frame it shows. orn is a sheet of
  // ornament drawn once in 2D, which the shader lays on the same surface as the picture.
  const BOXED = `
uniform vec4 pic, view;
uniform sampler2D orn;
vec2 toSrc(vec2 p) { return view.xy + (p - pic.xy) / pic.zw * view.zw; }
float inPic(vec2 p) { vec2 q = (p - pic.xy) / pic.zw; return step(0., q.x) * step(q.x, 1.) * step(0., q.y) * step(q.y, 1.); }
vec4 ornAt(vec2 p) { return texture(orn, uvOf(p)); }
// how much a colour reads as sky: blue over red and green, and not dark
float sky(vec3 c) { return smoothstep(.02, .06, c.b - max(c.r, c.g)) * smoothstep(.25, .4, luma(c)); }
`;

  // ---------- cave ----------
  // Pigment soaks into the rock: blues and pale colours are bare rock, reds take red ochre, the other colours yellow
  // ochre or brown, and darks charcoal. Big patches are painted near their edges and fade toward the middle, as the
  // animals on cave walls do, while the subject is filled solid. Paint sits in the hollows and has flaked off the
  // bumps, and a charcoal line runs round every shape, skipping over the grain. A torch low on the left lights it.
  const CAVE_POST = `
const vec3 RED = vec3(.6, .2, .1), YEL = vec3(.8, .52, .2), BRN = vec3(.4, .22, .12), CHAR = vec3(.11, .09, .08);
// own is 1 over the cave's own wall, whose animals carry their own outlines, so only the subject is outlined
uniform float own;
float rock(vec2 p) { vec2 q = p / k; return fbm(q * .003) * .62 + fbm(q * .011 + 3.) * .28 + noise(q * .045) * .1; }
void main() {
  vec2 p = px();
  vec3 c = S(p);
  float sub = subject(p), l = luma(c), sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  float h0 = rock(p), hx = rock(p + vec2(3. * k, 0.)), hy = rock(p + vec2(0., 3. * k));
  vec3 n = normalize(vec3((h0 - hx) * 16., (h0 - hy) * 16., 1.));
  vec2 torch = vec2(.06, 1.08) * res;
  vec3 L = normalize(vec3(torch - p, 420. * k));
  float dif = .42 + .7 * max(0., dot(n, L));
  vec2 dt = (p - torch) / res.y;
  float fall = .5 + .75 * exp(-dot(dt, dt) * .3);
  // the torch flickers a little
  float flick = 1. + .04 * sin(t * 9.3) + .03 * sin(t * 15.7 + 1.3);
  vec3 alb = mix(vec3(.64, .52, .39), vec3(.86, .75, .6), smoothstep(.3, .72, h0));
  alb = mix(alb, vec3(.88, .84, .76), smoothstep(.7, .78, fbm(p / k * .005 + 11.)) * .55);
  alb *= 1. - .4 * smoothstep(.02, .0, abs(fbm(p / k * .004 + 5.) - .5));
  float blue = smoothstep(.03, .1, c.b - max(c.r, c.g));
  vec3 pig = (c.r > c.g * 1.3 && sat > .22) ? RED : mix(YEL, BRN, smoothstep(.5, .28, l));
  float amt = smoothstep(.08, .22, sat) * (1. - blue) * smoothstep(.95, .8, l);
  if (l < .2) { pig = CHAR; amt = 1.; }
  amt *= mix(1., .28, smoothstep(.55, 1., inside(p, 75. * k)));
  if (sub > .5) { amt = 1.; if (blue > .5 || l < .24) pig = CHAR; }
  amt *= smoothstep(.12, .42, fbm(p / k * .02 + 9.)) * mix(1., .55, smoothstep(.55, .85, h0));
  float e = max(edges(p, 2.2 * k) * max(1. - own, sub), subjectEdge(p, 2.2 * k));
  float line = smoothstep(.12, .35, e) * smoothstep(.15, .5, noise(p / k * .12) * .55 + h0 * .7);
  vec3 col = mix(alb, pig * (.8 + .35 * h0), amt * .9);
  col = mix(col, CHAR, line * .92);
  col *= dif * fall * flick;
  // soot from old fires darkens the ceiling
  col *= mix(.68, 1., smoothstep(0., .45, p.y / res.y));
  col *= vignette(p, .55);
  o = vec4(col, 1.);
}`;
  // the cave's own wall: a bison, a horse and a deer, hand stencils, rows of dots and a sun sign, drawn flat in the
  // colours the post turns into pigment; the wall itself is pale, so it stays bare rock
  const CAVE = { wall: '#ece6da', red: '#a8402a', black: '#1a1714', brown: '#6a3a22', yellow: '#c99045' };
  function caveBackdrop(f, t, o, ctx) {
    const { W, H, S, curve } = ctx, P = pts => pts.map(([x, y]) => [x * S, y * S]);
    f.fillStyle = CAVE.wall; f.fillRect(0, 0, W, H);
    const stroke = (pts, w, c, closed = false) => { f.strokeStyle = c; f.lineWidth = w * S; f.lineCap = 'round'; f.lineJoin = 'round'; f.stroke(curve(P(pts), closed)); };
    // a bison facing left, with a black mane, head and legs over a red body
    const bx = 170, by = 330, B = pts => pts.map(([x, y]) => [bx + x * 1.9, by + y * 1.9]);
    const body = curve(P(B([[0, 70], [8, 50], [22, 30], [40, 12], [62, -6], [96, -14], [134, -6], [168, 6], [196, 24], [208, 52], [200, 82], [176, 98], [120, 102], [70, 100], [34, 96], [12, 88]])));
    f.fillStyle = CAVE.red; f.fill(body);
    f.save(); f.clip(body);
    f.fillStyle = CAVE.black; f.fill(curve(P(B([[-10, 40], [30, 0], [70, -20], [100, -16], [92, 30], [70, 70], [40, 110], [-10, 110]]))));
    f.restore();
    stroke(B([[34, 96], [30, 128], [24, 160]]), 9, CAVE.black); stroke(B([[62, 100], [66, 132], [62, 162]]), 9, CAVE.black);
    stroke(B([[150, 100], [154, 134], [148, 164]]), 10, CAVE.black); stroke(B([[182, 94], [190, 128], [194, 158]]), 10, CAVE.black);
    stroke(B([[22, 30], [10, 12], [16, -4]]), 5, CAVE.black); stroke(B([[206, 40], [222, 60], [218, 96]]), 4, CAVE.black);
    f.strokeStyle = CAVE.black; f.lineWidth = 5 * S; f.stroke(body);
    // a horse facing right
    const hx = 1300, hy = 250, Hp = pts => pts.map(([x, y]) => [hx + x * 1.6, hy + y * 1.6]);
    const horse = curve(P(Hp([[0, 40], [20, 18], [70, 10], [130, 12], [170, 0], [196, -26], [214, -30], [232, -12], [226, 6], [204, 14], [190, 40], [176, 70], [120, 84], [50, 82], [12, 66]])));
    f.fillStyle = CAVE.brown; f.fill(horse);
    f.save(); f.clip(horse); f.fillStyle = CAVE.black; f.fill(curve(P(Hp([[150, -10], [200, -40], [240, -20], [230, 30], [190, 60], [160, 20]])))); f.restore();
    stroke(Hp([[160, 4], [180, -20], [198, -34]]), 7, CAVE.black);
    stroke(Hp([[30, 76], [26, 110], [22, 136]]), 7, CAVE.black); stroke(Hp([[56, 80], [60, 112], [56, 138]]), 7, CAVE.black);
    stroke(Hp([[140, 78], [146, 110], [142, 136]]), 7, CAVE.black); stroke(Hp([[166, 70], [176, 104], [178, 132]]), 7, CAVE.black);
    stroke(Hp([[2, 42], [-14, 60], [-22, 96]]), 6, CAVE.black);
    f.strokeStyle = CAVE.black; f.lineWidth = 4 * S; f.stroke(horse);
    // a deer in outline only, with branching antlers
    const dx = 1430, dy = 640, D = pts => pts.map(([x, y]) => [dx + x * 1.3, dy + y * 1.3]);
    stroke(D([[0, 30], [30, 16], [90, 14], [140, 6], [160, -14], [178, -16], [186, -4], [170, 8], [158, 30], [120, 46], [50, 48], [10, 40]]), 7, CAVE.black, true);
    for (const leg of [[[20, 44], [16, 92]], [[44, 48], [46, 96]], [[118, 46], [122, 94]], [[138, 40], [146, 90]]]) stroke(D(leg), 7, CAVE.black);
    stroke(D([[162, -14], [150, -50], [132, -76]]), 5, CAVE.black); stroke(D([[150, -50], [170, -70]]), 5, CAVE.black);
    stroke(D([[154, -34], [128, -44]]), 5, CAVE.black); stroke(D([[172, -16], [176, -56], [196, -82]]), 5, CAVE.black); stroke(D([[176, -56], [160, -76]]), 5, CAVE.black);
    // hand stencils: ochre blown round a hand held to the wall
    const hand = (x, y, s, a, c) => {
      f.save(); f.translate(x * S, y * S); f.rotate(a); f.scale(s * S, s * S);
      // the spray is uneven: puffs blown from a few directions, and a scatter of droplets beyond them
      const rnd = Restyle.rng(Math.round(x + y));
      for (let i = 0; i < 7; i++) {
        const ox = (rnd() - 0.5) * 50, oy = -10 + (rnd() - 0.5) * 50, r = 70 + rnd() * 45;
        const gr = f.createRadialGradient(ox, oy, 8, ox, oy, r);
        gr.addColorStop(0, c); gr.addColorStop(0.45, c); gr.addColorStop(1, 'rgba(236,230,218,0)');
        f.fillStyle = gr; f.globalAlpha = 0.24; f.beginPath(); f.arc(ox, oy, r, 0, TAU); f.fill();
      }
      f.globalAlpha = 0.8; f.fillStyle = c;
      for (let i = 0; i < 40; i++) { const a = rnd() * TAU, r = 80 + rnd() * 50; f.beginPath(); f.arc(Math.cos(a) * r, -10 + Math.sin(a) * r, 2.5 + rnd() * 3.5, 0, TAU); f.fill(); }
      f.globalAlpha = 1; f.fillStyle = CAVE.wall;
      f.beginPath(); f.ellipse(0, 10, 26, 32, 0, 0, TAU); f.fill();
      for (const [fx, fy, l, r] of [[-26, 4, 34, -0.9], [-14, -18, 46, -0.25], [0, -22, 52, 0], [14, -18, 48, 0.2], [26, -8, 38, 0.45]]) {
        f.save(); f.translate(fx, fy); f.rotate(r); f.beginPath(); f.ellipse(0, -l / 2, 7, l / 2 + 4, 0, 0, TAU); f.fill(); f.restore();
      }
      f.fillRect(-18, 30, 36, 40);
      f.restore();
    };
    hand(130, 130, 0.9, -0.2, CAVE.red); hand(265, 175, 0.8, 0.15, CAVE.red); hand(1780, 610, 0.85, 0.3, CAVE.black); hand(1650, 180, 0.7, -0.35, CAVE.red);
    // rows of red dots and a ladder sign
    f.fillStyle = CAVE.red;
    for (let i = 0; i < 9; i++) { f.beginPath(); f.arc((1130 + i * 34) * S, (860 + Math.sin(i) * 6) * S, 9 * S, 0, TAU); f.fill(); }
    for (let i = 0; i < 6; i++) { f.beginPath(); f.arc((560 + i * 30) * S, (820 + i * 4) * S, 8 * S, 0, TAU); f.fill(); }
    stroke([[620, 620], [620, 760]], 6, CAVE.red); stroke([[680, 616], [684, 756]], 6, CAVE.red);
    for (let i = 0; i < 5; i++) stroke([[620, 640 + i * 28], [682, 636 + i * 28]], 5, CAVE.red);
    // a sun sign: a ring of ochre with dots round it
    const [sx, sy, sr] = o.sun || [W / 2, H * 0.4, 200 * S];
    f.strokeStyle = CAVE.red; f.lineWidth = 18 * S; f.beginPath(); f.arc(sx, sy, sr * 0.95, 0, TAU); f.stroke();
    f.fillStyle = CAVE.red;
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; f.beginPath(); f.arc(sx + Math.cos(a) * sr * 1.18, sy + Math.sin(a) * sr * 1.18, 9 * S, 0, TAU); f.fill(); }
  }
  Restyle.add({
    name: 'cave', title: 'Cave painting', family: 'ancient',
    post: CAVE_POST,
    paint: { ink: '#1a1612', line: 4.5 },
    backdrop: caveBackdrop,
    // the backdrop runs inside the scene, before the uniforms are read, so this tells the shader whether it drew
  });

  // ---------- egypt ----------
  const EG = { plaster: '#e6d5ad', blue: '#2a6aa8', green: '#3e8a63', red: '#b5432b', yellow: '#dca83e', black: '#1c1915', white: '#f2ebda', skin: '#a5512f' };
  const EG_LIST = Object.values(EG);
  // Flat mineral colours, snapped to the palette, with a black outline round every shape. The sky is left as bare
  // plaster, the sun is a red disc, and the plaster has faded, pitted and lost paint in places.
  const EGYPT_POST = BOXED + `
void main() {
  vec2 p = px();
  float sc = view.z / pic.z;
  vec3 plaster = mix(vec3(.84, .76, .6), vec3(.92, .85, .7), fbm(p / k * .008));
  plaster *= .96 + .06 * noise(p / k * .3);
  vec3 col = plaster;
  float paint = 0.;
  vec3 pc = vec3(0.);
  if (inPic(p) > .5) {
    vec2 q = toSrc(p);
    vec3 c = S(q);
    float sub = subject(q);
    pc = nearest(c);
    if (sky(c) * (1. - sub) > .5) pc = ${vec3(EG.plaster)};
    if (glowing(q) > .5) pc = ${vec3(EG.red)};
    paint = 1. - step(length(pc - ${vec3(EG.plaster)}), .01);
    float line = smoothstep(.12, .3, edges(q, 1.6 * sc * k)) + smoothstep(.2, .5, subjectEdge(q, 1.6 * sc * k));
    if (line > .05) { pc = mix(pc, ${vec3(EG.black)}, clamp(line, 0., 1.)); paint = max(paint, clamp(line, 0., 1.)); }
  }
  vec4 oc = ornAt(p);
  if (oc.a > .02) { pc = mix(pc, oc.rgb, oc.a); paint = max(paint, oc.a); }
  // the paint, a little chalky and faded, lost where the plaster has flaked
  float loss = smoothstep(.73, .75, fbm(p / k * .006 + 4.)) * .8 + smoothstep(.86, .88, noise(p / k * .06)) * .45;
  float fade = .12 + .1 * fbm(p / k * .01 + 2.);
  vec3 painted = mix(pc, plaster, fade) * (.94 + .08 * noise(p / k * .5));
  if (inPic(p) > .5) loss *= 1. - blurSubject(toSrc(p), 20. * k);
  col = mix(col, painted, paint * (1. - clamp(loss, 0., 1.)));
  // pits, hairline cracks and grime toward the floor
  col *= 1. - .35 * step(.985, hash(floor(p / (2. * k))));
  col *= 1. - .35 * smoothstep(.004, .0, abs(fbm(p / k * .003 + 8.) - .5)) * smoothstep(.45, .6, noise(p / k * .0025));
  col *= mix(1., .82, smoothstep(.75, 1., p.y / res.y));
  col *= vignette(p, .35);
  o = vec4(col, 1.);
}`;
  // hieroglyph-like signs, each drawn in a cell of size s at (x, y); flat signs fill half a cell
  const SIGNS = {
    bird(g, x, y, s, c) {
      g.fillStyle = c;
      g.beginPath(); g.ellipse(x + s * 0.48, y + s * 0.58, s * 0.3, s * 0.16, -0.35, 0, TAU); g.fill();
      g.beginPath(); g.arc(x + s * 0.72, y + s * 0.3, s * 0.1, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(x + s * 0.62, y + s * 0.36); g.lineTo(x + s * 0.7, y + s * 0.42); g.lineTo(x + s * 0.6, y + s * 0.52); g.fill();
      g.beginPath(); g.moveTo(x + s * 0.8, y + s * 0.28); g.lineTo(x + s * 0.92, y + s * 0.33); g.lineTo(x + s * 0.8, y + s * 0.35); g.fill();
      g.beginPath(); g.moveTo(x + s * 0.22, y + s * 0.62); g.lineTo(x + s * 0.04, y + s * 0.8); g.lineTo(x + s * 0.28, y + s * 0.72); g.fill();
      g.strokeStyle = c; g.lineWidth = s * 0.05;
      g.beginPath(); g.moveTo(x + s * 0.45, y + s * 0.72); g.lineTo(x + s * 0.42, y + s * 0.96); g.moveTo(x + s * 0.55, y + s * 0.7); g.lineTo(x + s * 0.58, y + s * 0.96); g.stroke();
    },
    reed(g, x, y, s, c) {
      g.fillStyle = c;
      g.beginPath(); g.moveTo(x + s * 0.42, y + s); g.quadraticCurveTo(x + s * 0.3, y + s * 0.45, x + s * 0.5, y + s * 0.04);
      g.quadraticCurveTo(x + s * 0.68, y + s * 0.2, x + s * 0.56, y + s * 0.3); g.quadraticCurveTo(x + s * 0.5, y + s * 0.6, x + s * 0.56, y + s); g.fill();
    },
    water(g, x, y, s, c) {
      g.strokeStyle = c; g.lineWidth = s * 0.07; g.lineJoin = 'miter';
      g.beginPath();
      for (let i = 0; i <= 8; i++) g.lineTo(x + s * (0.05 + i * 0.1125), y + s * (i % 2 ? 0.18 : 0.32));
      g.stroke();
    },
    mouth(g, x, y, s, c) { g.fillStyle = c; g.beginPath(); g.ellipse(x + s / 2, y + s * 0.25, s * 0.42, s * 0.13, 0, 0, TAU); g.fill(); },
    loaf(g, x, y, s, c) { g.fillStyle = c; g.beginPath(); g.arc(x + s / 2, y + s * 0.4, s * 0.24, Math.PI, 0); g.closePath(); g.fill(); },
    eye(g, x, y, s, c) {
      g.fillStyle = EG.white; g.strokeStyle = c; g.lineWidth = s * 0.05;
      g.beginPath(); g.moveTo(x + s * 0.08, y + s * 0.26); g.quadraticCurveTo(x + s * 0.5, y + s * 0.02, x + s * 0.88, y + s * 0.24); g.quadraticCurveTo(x + s * 0.5, y + s * 0.46, x + s * 0.08, y + s * 0.26); g.fill(); g.stroke();
      g.fillStyle = c; g.beginPath(); g.arc(x + s * 0.5, y + s * 0.25, s * 0.09, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(x + s * 0.88, y + s * 0.24); g.lineTo(x + s * 0.98, y + s * 0.3); g.stroke();
    },
    snake(g, x, y, s, c) {
      g.strokeStyle = c; g.lineWidth = s * 0.09; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x + s * 0.06, y + s * 0.4); g.bezierCurveTo(x + s * 0.3, y + s * 0.1, x + s * 0.5, y + s * 0.5, x + s * 0.92, y + s * 0.3); g.stroke();
      g.fillStyle = c; g.beginPath(); g.ellipse(x + s * 0.9, y + s * 0.26, s * 0.08, s * 0.05, -0.3, 0, TAU); g.fill();
    },
    arm(g, x, y, s, c) {
      g.fillStyle = c;
      g.beginPath(); g.moveTo(x + s * 0.04, y + s * 0.18); g.lineTo(x + s * 0.7, y + s * 0.2); g.quadraticCurveTo(x + s * 0.96, y + s * 0.12, x + s * 0.94, y + s * 0.3);
      g.lineTo(x + s * 0.7, y + s * 0.34); g.lineTo(x + s * 0.04, y + s * 0.34); g.fill();
    },
    basket(g, x, y, s, c) {
      g.fillStyle = c; g.beginPath(); g.arc(x + s / 2, y + s * 0.08, s * 0.36, 0.15 * Math.PI, 0.85 * Math.PI); g.closePath(); g.fill();
      g.strokeStyle = c; g.lineWidth = s * 0.05; g.beginPath(); g.arc(x + s * 0.86, y + s * 0.3, s * 0.08, -Math.PI / 2, Math.PI / 2); g.stroke();
    },
    sun(g, x, y, s, c) {
      g.strokeStyle = c; g.lineWidth = s * 0.07; g.beginPath(); g.arc(x + s / 2, y + s * 0.25, s * 0.2, 0, TAU); g.stroke();
      g.fillStyle = c; g.beginPath(); g.arc(x + s / 2, y + s * 0.25, s * 0.05, 0, TAU); g.fill();
    },
    legs(g, x, y, s, c) {
      g.strokeStyle = c; g.lineWidth = s * 0.08; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x + s * 0.5, y + s * 0.1); g.lineTo(x + s * 0.28, y + s * 0.86); g.lineTo(x + s * 0.12, y + s * 0.9);
      g.moveTo(x + s * 0.5, y + s * 0.1); g.lineTo(x + s * 0.68, y + s * 0.86); g.lineTo(x + s * 0.86, y + s * 0.9); g.stroke();
    },
    cloth(g, x, y, s, c) {
      g.fillStyle = c; g.beginPath(); g.moveTo(x + s * 0.38, y + s * 0.06); g.lineTo(x + s * 0.62, y + s * 0.06); g.lineTo(x + s * 0.6, y + s * 0.94);
      g.quadraticCurveTo(x + s * 0.5, y + s * 0.8, x + s * 0.4, y + s * 0.94); g.fill();
      g.strokeStyle = EG.white; g.lineWidth = s * 0.03; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(x + s * 0.4, y + s * (0.06 + i * 0.2)); g.lineTo(x + s * 0.6, y + s * (0.06 + i * 0.2)); g.stroke(); }
    },
    house(g, x, y, s, c) { g.strokeStyle = c; g.lineWidth = s * 0.08; g.beginPath(); g.moveTo(x + s * 0.4, y + s * 0.42); g.lineTo(x + s * 0.1, y + s * 0.42); g.lineTo(x + s * 0.1, y + s * 0.08); g.lineTo(x + s * 0.9, y + s * 0.08); g.lineTo(x + s * 0.9, y + s * 0.42); g.lineTo(x + s * 0.6, y + s * 0.42); g.stroke(); },
  };
  const TALL = ['bird', 'reed', 'legs', 'cloth'], FLAT = ['water', 'mouth', 'eye', 'snake', 'arm', 'basket', 'house'], SMALL = ['loaf', 'sun'];
  // a column of signs from y0 to y1, cw wide, read as words but never real ones
  function signColumn(g, rnd, x, y0, y1, cw, cols) {
    const pick = (list) => list[Math.floor(rnd() * list.length)], col = () => cols[Math.floor(rnd() * cols.length)];
    for (let y = y0; y + cw * 0.5 <= y1;) {
      const r = rnd();
      if (r < 0.4 && y + cw <= y1) { SIGNS[pick(TALL)](g, x, y, cw, col()); y += cw * 1.05; }
      else if (r < 0.75) { SIGNS[pick(FLAT)](g, x, y, cw, col()); y += cw * 0.5; }
      else { SIGNS[pick(SMALL)](g, x - cw * 0.22, y, cw * 0.95, col()); SIGNS[pick(SMALL)](g, x + cw * 0.27, y, cw * 0.95, col()); y += cw * 0.55; }
    }
  }
  const egyptBox = ({ W, H }) => [0.19 * W, 0.13 * H, 0.62 * W, 0.62 * H];
  // the wall round the picture: a frieze of reed bundles, a border of coloured bands, and columns of signs
  const egyptWall = cached((ctx) => {
    const { W, H, S } = ctx, { c, g } = sheet(ctx), [bx, by, bw, bh] = egyptBox(ctx), rnd = Restyle.rng(7);
    // the khekher frieze along the top
    const fw = 34 * S, fh = 0.085 * H;
    for (let x = 0; x < W; x += fw) {
      const i = Math.round(x / fw), cs = [EG.green, EG.red, EG.blue][i % 3];
      g.fillStyle = cs; g.beginPath(); g.moveTo(x + 5 * S, fh); g.lineTo(x + 5 * S, fh * 0.35); g.arc(x + fw / 2, fh * 0.35, fw / 2 - 5 * S, Math.PI, 0); g.lineTo(x + fw - 5 * S, fh); g.fill();
      g.fillStyle = EG.yellow; g.fillRect(x + 5 * S, fh * 0.55, fw - 10 * S, 6 * S);
      g.fillStyle = EG.black; g.fillRect(x + 5 * S, fh * 0.72, fw - 10 * S, 3 * S);
      g.fillStyle = EG.black; g.beginPath(); g.arc(x + fw / 2, fh * 0.3, 4 * S, 0, TAU); g.fill();
    }
    const band = (y, cols, w) => cols.forEach((cc, i) => { g.fillStyle = cc; g.fillRect(0, y + i * w * S, W, w * S); });
    band(fh, [EG.black, EG.blue, EG.black], 4);
    // the picture's border: bands of colour with black edges, as round a painted register
    const ring = (pad, w, cc) => { g.strokeStyle = cc; g.lineWidth = w * S; g.strokeRect(bx - pad * S, by - pad * S, bw + 2 * pad * S, bh + 2 * pad * S); };
    ring(14, 4, EG.black); ring(9, 6, EG.yellow); ring(4, 6, EG.red); ring(1, 2.5, EG.black);
    // columns of signs either side, between blue rules
    const cw = 0.042 * W, gap = 0.012 * W;
    for (const side of [0, 1]) {
      for (let i = 0; i < 3; i++) {
        const x = side ? bx + bw + 0.02 * W + i * (cw + gap) : 0.02 * W + i * (cw + gap);
        signColumn(g, rnd, x + 0.12 * cw, by + 4 * S, by + bh, cw * 0.76, [EG.blue, EG.green, EG.red, EG.black, EG.blue, EG.green]);
        g.fillStyle = EG.blue; g.fillRect(x + cw + gap / 2 - 2 * S, by - 14 * S, 4 * S, bh + 28 * S);
      }
      g.fillStyle = EG.blue; g.fillRect((side ? bx + bw + 0.02 * W : 0.02 * W) - gap / 2 - 2 * S, by - 14 * S, 4 * S, bh + 28 * S);
    }
    // a line of signs under the picture, and the dado at the foot of the wall
    const ly = by + bh + 34 * S;
    band(ly - 10 * S, [EG.black], 3);
    for (let x = 0.04 * W; x < 0.96 * W - 50 * S;) {
      const s = 52 * S, r = rnd(), cc = [EG.blue, EG.green, EG.red, EG.black][Math.floor(rnd() * 4)];
      if (r < 0.45) { SIGNS[TALL[Math.floor(rnd() * TALL.length)]](g, x, ly, s * 1.2, cc); x += s * 1.15; }
      else { SIGNS[FLAT[Math.floor(rnd() * FLAT.length)]](g, x, ly + s * 0.15, s * 1.2, cc); SIGNS[SMALL[Math.floor(rnd() * SMALL.length)]](g, x, ly + s * 0.65, s * 1.1, cc); x += s * 1.3; }
    }
    const dy = 0.93 * H;
    band(dy, [EG.black, EG.yellow, EG.black, EG.red, EG.black], 5);
    g.fillStyle = EG.red; g.fillRect(0, dy + 25 * S, W, H);
    return c;
  });
  // the Nile in the marsh: a register line, zigzag water with fish and lotus, papyrus with ducks, a palm, the sun
  function egyptBackdrop(f, t, o, ctx, m) {
    const { W, H, S } = ctx, fl = o.floor || 0.84 * H;
    f.fillStyle = EG.plaster; f.fillRect(0, 0, W, H);
    // the water under the ground line
    f.fillStyle = EG.blue; f.fillRect(0, fl + 10 * S, W, H);
    f.fillStyle = EG.black; f.fillRect(0, fl, W, 10 * S);
    f.strokeStyle = EG.black; f.lineWidth = 3 * S;
    for (let y = fl + 34 * S; y < H; y += 30 * S) { f.beginPath(); for (let x = 0; x <= W + 30 * S; x += 30 * S) f.lineTo(x, y + ((x / (30 * S)) % 2 ? -9 : 9) * S); f.stroke(); }
    // fish in the water and lotus at its edge
    const fish = (x, y, s, c) => { f.fillStyle = c; f.beginPath(); f.ellipse(x, y, 44 * s, 18 * s, 0, 0, TAU); f.fill(); f.beginPath(); f.moveTo(x + 36 * s, y); f.lineTo(x + 64 * s, y - 16 * s); f.lineTo(x + 64 * s, y + 16 * s); f.fill(); f.strokeStyle = EG.black; f.lineWidth = 2.5 * S; f.stroke(); f.fillStyle = EG.black; f.beginPath(); f.arc(x - 28 * s, y - 4 * s, 3 * s, 0, TAU); f.fill(); };
    fish(300 * S, fl + 100 * S, S, EG.white); fish(1250 * S, fl + 120 * S, S * 1.1, EG.red); fish(1620 * S, fl + 80 * S, S * 0.9, EG.green);
    // papyrus thicket on the left, umbels fanned at the top
    for (let i = 0; i < 16; i++) {
      const x = (40 + i * 34 + (i % 3) * 8) * S, top = fl - (330 + 70 * Math.sin(i * 1.7)) * S;
      f.strokeStyle = EG.green; f.lineWidth = 6 * S; f.beginPath(); f.moveTo(x, fl); f.lineTo(x + (i % 2 ? 6 : -6) * S, top); f.stroke();
      f.fillStyle = EG.green; f.beginPath(); f.moveTo(x, top); f.lineTo(x - 34 * S, top - 46 * S); f.quadraticCurveTo(x, top - 66 * S, x + 34 * S, top - 46 * S); f.closePath(); f.fill();
      f.strokeStyle = EG.black; f.lineWidth = 2.5 * S; f.stroke();
      f.fillStyle = EG.yellow; f.beginPath(); f.arc(x, top - 58 * S, 5 * S, 0, TAU); f.fill();
    }
    // ducks rising from the papyrus
    const duck = (x, y, s, up) => {
      f.fillStyle = EG.white; f.beginPath(); f.ellipse(x, y, 34 * s, 14 * s, -0.2, 0, TAU); f.fill(); f.strokeStyle = EG.black; f.lineWidth = 2.5 * S; f.stroke();
      f.fillStyle = EG.green; f.beginPath(); f.arc(x + 34 * s, y - 14 * s, 10 * s, 0, TAU); f.fill(); f.stroke();
      f.fillStyle = EG.red; f.beginPath(); f.moveTo(x - 6 * s, y - 4 * s); f.lineTo(x - 20 * s, y - (up ? 54 : 30) * s); f.lineTo(x + 18 * s, y - 8 * s); f.closePath(); f.fill(); f.stroke();
      f.fillStyle = EG.yellow; f.beginPath(); f.moveTo(x + 42 * s, y - 14 * s); f.lineTo(x + 56 * s, y - 10 * s); f.lineTo(x + 42 * s, y - 8 * s); f.fill();
    };
    const flap = Math.sin(t * 6) > 0;
    duck(210 * S, fl - 470 * S, S, flap); duck(420 * S, fl - 540 * S, S * 0.9, !flap); duck(560 * S, fl - 450 * S, S * 0.8, flap);
    // a date palm on the right
    const px0 = 1640 * S;
    for (let y = fl; y > fl - 420 * S; y -= 22 * S) { f.fillStyle = (Math.round((fl - y) / (22 * S)) % 2) ? EG.red : EG.yellow; f.fillRect(px0 - 14 * S, y - 22 * S, 28 * S, 22 * S); }
    f.strokeStyle = EG.black; f.lineWidth = 2.5 * S; f.strokeRect(px0 - 14 * S, fl - 420 * S, 28 * S, 420 * S);
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i / 8) * Math.PI, ex = px0 + Math.cos(a) * 170 * S, ey = fl - 420 * S + Math.sin(a) * 90 * S + 60 * S;
      f.fillStyle = EG.green; f.beginPath(); f.moveTo(px0, fl - 420 * S); f.quadraticCurveTo((px0 + ex) / 2, ey - 70 * S, ex, ey); f.quadraticCurveTo((px0 + ex) / 2, ey - 30 * S, px0, fl - 410 * S); f.fill(); f.stroke();
    }
    f.fillStyle = EG.red; for (let i = 0; i < 5; i++) { f.beginPath(); f.arc(px0 + (i - 2) * 14 * S, fl - 396 * S, 9 * S, 0, TAU); f.fill(); }
    // the sun disc, red, outlined
    const [sx, sy, sr] = o.sun || [W / 2, 0.4 * H, 200 * S];
    f.fillStyle = EG.red; f.beginPath(); f.arc(sx, sy, sr * 0.8, 0, TAU); f.fill(); f.strokeStyle = EG.black; f.lineWidth = 4 * S; f.stroke();
    if (m) m.light.beginPath(), m.light.arc(sx, sy, sr * 0.8, 0, TAU), m.light.fill();
  }
  Restyle.add({
    name: 'egypt', title: 'Egyptian tomb painting', family: 'ancient',
    palette: EG_LIST,
    post: EGYPT_POST,
    paint: { ink: EG.black, line: 2.6, fill: (c, i) => i.kind === 'skin' ? EG.skin : i.kind === 'hair' ? EG.black : nearest(c, EG_LIST) },
    backdrop: egyptBackdrop,
    uniforms(o, t, ctx) {
      const { W, H } = ctx;
      return { pic: egyptBox(ctx), view: [0, 0, W, H], orn: egyptWall(ctx, o, W) };
    },
  });

  // ---------- greek vases ----------
  const GR = { clay: '#c8692f', glaze: '#17110e', red: '#6e2418', white: '#e9dcc4' };
  // the meander, a running key of hooks on a baseline, between y and y + h, in colour c
  function meander(g, x0, x1, y, h, c) {
    const u = h / 5.6, lw = u * 0.85, base = v => y + h - u * (v + 0.8);
    g.strokeStyle = c; g.lineWidth = lw; g.lineJoin = 'miter'; g.lineCap = 'square';
    for (let x = x0; x < x1; x += 5 * u) {
      const X = a => x + a * u;
      g.beginPath(); g.moveTo(X(0), base(0)); g.lineTo(X(5), base(0)); g.stroke();
      g.beginPath(); g.moveTo(X(0), base(0)); g.lineTo(X(0), base(4)); g.lineTo(X(4), base(4)); g.lineTo(X(4), base(1)); g.lineTo(X(2), base(1)); g.lineTo(X(2), base(2)); g.stroke();
    }
  }
  // Clay and glaze on a turning pot: the wheel leaves fine rings in the clay, the glaze is glossy and uneven, and
  // the curve of the body darkens both toward the sides, with a soft highlight down the left.
  const VASE = `
vec3 clayAt(vec2 p, vec3 base) {
  float ring = noise(vec2(p.x * .002, p.y * .9 / k)) - .5;
  return base * (.95 + .08 * fbm(p / k * .01) + .05 * ring);
}
vec3 glazeAt(vec2 p, vec3 base) {
  vec3 g = base + vec3(.06, .03, .01) * smoothstep(.55, .8, fbm(p / k * .012 + 3.));
  return g;
}
vec3 curved(vec2 p, vec3 c, float gloss) {
  float x = p.x / res.x;
  float body = mix(.7, 1.04, pow(sin(3.14159 * clamp(x * .9 + .05, 0., 1.)), .6));
  float hl = exp(-pow((x - .28) * 6., 2.)) * mix(.04, .14, gloss) + exp(-pow((x - .3) * 36., 2.)) * .1 * gloss;
  return c * body + vec3(1., .96, .9) * hl;
}
`;
  // Black-figure: everything that stands in the scene is a silhouette in black glaze, and the ground, the sky and
  // the bands of landscape that run right across the frame stay bare clay, drawn in a few fine relief lines, as are
  // pale things in the sky (clouds, snow) and the sun. Inside the glaze, the details are incised through to the
  // clay in hairlines: the paint's own seams on a figure, and elsewhere the edges between colours. Where a silhouette
  // overlaps another, a hairline is cut round the one in front. Strong reds are added purple-red and the
  // palest parts of a figure added white, painted over the glaze.
  const BF_POST = BOXED + VASE + `
const vec3 CLAY = ${vec3(GR.clay)}, GLAZE = ${vec3(GR.glaze)}, ADDED = ${vec3(GR.red)}, WHITE = ${vec3(GR.white)};
float same(vec3 a, vec2 q) { return step(length(S(q) - a), .06); }
// how far a colour lies from glaze toward clay, 0 glaze .. 1 clay, so an antialiased incision still counts
float toClay(vec3 c) { vec3 d = CLAY - GLAZE; return clamp(dot(c - GLAZE, d) / dot(d, d), 0., 1.) * step(length(c - mix(GLAZE, CLAY, clamp(dot(c - GLAZE, d) / dot(d, d), 0., 1.))), .12); }
// whether the scene at q is a silhouette in glaze (1) or bare clay (0)
float glaze(vec2 q) {
  vec3 c = S(q);
  if (subject(q) > .02) return 1.;
  if (sky(c) > .5 || glowing(q) > .5) return 0.;
  // a band of landscape: its colour covers a fifth of the row or more
  float n = 0.;
  for (int i = 0; i < 16; i++) n += same(c, vec2((float(i) + .5) / 16. * res.x, q.y));
  if (n > 2.5) return 0.;
  // a pale thing in the sky
  if (luma(c) > .6) {
    float sk = 0.;
    for (int i = 0; i < 8; i++) { float a = float(i) * .785; sk += sky(S(q + vec2(cos(a), sin(a)) * 90. * k)); }
    if (sk > 2.5) return 0.;
  }
  return 1.;
}
void main() {
  vec2 p = px();
  vec3 col; float gl = 0.;
  if (inPic(p) > .5) {
    vec2 q = toSrc(p);
    vec3 c = S(q);
    // the subject's antialiased rim counts as the subject, so its silhouette stays clean
    float sub = step(.02, subject(q)), r = 1.2 * k;
    float here = glaze(q);
    float nb = glaze(q + vec2(r, 0.)) + glaze(q - vec2(r, 0.)) + glaze(q + vec2(0., r)) + glaze(q - vec2(0., r));
    float red = step(.4, c.r) * step(c.g * 2., c.r) * step(c.b * 2., c.r);
    if (here > .5) {
      col = GLAZE; gl = 1.;
      if (red > .5) { col = ADDED; gl = .4; }
      if (sub > .5 && luma(c) > .8 && toClay(c) < .5) { col = WHITE; gl = .4; }
      // hairlines: the paint's seams on the subject, the edges between colours deep in a silhouette, and a cut
      // round the subject where it overlaps glaze behind it
      // an incision is a hairline, so a filled patch near the clay's colour stays glaze
      float inc = sub > .5 ? smoothstep(.2, .55, toClay(c)) * step(toClay(blur(q, 6. * k)), .5) : step(3.5, nb) * smoothstep(.15, .3, edges(q, .8 * k));
      if (sub < .5) inc = max(inc, step(.02, blurSubject(q, 1.8 * k)));
      col = mix(col, CLAY * .9, inc);
      gl *= 1. - inc;
    } else {
      // bare clay, with a relief line between clay areas but never round a silhouette
      col = CLAY;
      if (glowing(q) > .5) col = CLAY * .9;
      col = mix(col, GLAZE, smoothstep(.22, .45, edges(q, r)) * step(nb, .5) * .95);
    }
  } else {
    vec4 oc = ornAt(p);
    col = mix(CLAY, oc.rgb, oc.a);
    gl = oc.a * step(luma(oc.rgb), .2);
  }
  col = gl > .5 ? glazeAt(p, col) : clayAt(p, col);
  col = curved(p, col, gl);
  o = vec4(col, 1.);
}`;
  const bfBox = ({ W, H }) => [0, 0.17 * H, W, 0.66 * H];
  const bfBands = cached((ctx) => {
    const { W, H, S } = ctx, { c, g } = sheet(ctx);
    const line = (y, w) => { g.fillStyle = GR.glaze; g.fillRect(0, y, W, w * S); };
    // the lip in glaze, the meander between rules, and the picture's ground line
    g.fillStyle = GR.glaze; g.fillRect(0, 0, W, 0.065 * H);
    line(0.075 * H, 3); line(0.085 * H, 6);
    meander(g, -10 * S, W + 60 * S, 0.095 * H, 0.06 * H, GR.glaze);
    line(0.16 * H, 6);
    line(0.835 * H, 6); line(0.848 * H, 3);
    // a band of rays rising from the foot, and the foot in glaze
    const ry = 0.86 * H, rh = 0.1 * H, rw = 46 * S;
    g.fillStyle = GR.glaze;
    for (let x = 0; x < W + rw; x += rw) { g.beginPath(); g.moveTo(x, ry + rh); g.lineTo(x + rw / 2, ry + 4 * S); g.lineTo(x + rw, ry + rh); g.fill(); }
    g.fillRect(0, ry + rh, W, H);
    return c;
  });
  Restyle.add({
    name: 'blackfigure', title: 'Greek black-figure pottery', family: 'ancient',
    post: BF_POST,
    paint: {
      ink: GR.clay, line: 1.6, mark: GR.clay,
      fill: (c) => { const [r, g, b] = Restyle.hex(/^#/.test(c) ? c : '#000000'); return r > 100 && r > g * 2 && r > b * 2 ? GR.red : r + g + b > 650 ? GR.white : GR.glaze; },
    },
    uniforms(o, t, ctx) {
      const { W, H, S } = ctx;
      return { pic: bfBox(ctx), view: [0, 225 * S, W, 0.66 * H], orn: bfBands(ctx, o, W) };
    },
  });

  // Geometric: lighter clay, a browner glaze, and every silhouette cut into straight facets on a coarse grid. Empty
  // ground in the panel fills with small motifs, rosettes of dots, lozenges and zigzags, as no space is left bare.
  const GEO_POST = BOXED + VASE + `
const vec3 CLAY = vec3(.85, .62, .41), GLAZE = vec3(.17, .1, .06);
float cls(vec2 q) {
  vec3 c = S(q);
  return subject(q) > .5 ? 1. : (1. - sky(c)) * step(luma(c), .36) * (1. - step(.5, glowing(q)));
}
// a silhouette in facets: the class on the corners of a grid cell, blended and cut at one half
float facet(vec2 q, float cell) {
  vec2 i = floor(q / cell), f = fract(q / cell);
  float a = cls(i * cell), b = cls((i + vec2(1., 0.)) * cell), c = cls((i + vec2(0., 1.)) * cell), d = cls((i + 1.) * cell);
  return step(.5, mix(mix(a, b, f.x), mix(c, d, f.x), f.y));
}
// the filler motifs on a staggered grid of cells s across: dotted rosettes, and lozenges with a dot, by row
vec2 fillCell(vec2 p, float s) { float j = floor(p.y / s); return vec2(floor(p.x / s + mod(j, 2.) * .5), j); }
float filler(vec2 p, float s) {
  vec2 id = fillCell(p, s);
  vec2 f = vec2(fract(p.x / s + mod(id.y, 2.) * .5), fract(p.y / s)) - .5;
  if (mod(id.y, 2.) < .5) {
    float r = step(length(f), .07);
    for (int j = 0; j < 8; j++) { float a = float(j) * .785; r = max(r, step(length(f - .27 * vec2(cos(a), sin(a))), .055)); }
    return r;
  }
  float dm = abs(f.x) * 1.3 + abs(f.y);
  return max(step(abs(dm - .3), .045), step(length(f), .06));
}
void main() {
  vec2 p = px();
  vec3 col = CLAY; float gl = 0.;
  if (inPic(p) > .5) {
    vec2 q = toSrc(p);
    float sc = view.z / pic.z;
    float b = facet(q, 6. * sc * k);
    float ring = abs(glowing(q + vec2(2. * sc, 0.)) - glowing(q - vec2(2. * sc, 0.))) + abs(glowing(q + vec2(0., 2. * sc)) - glowing(q - vec2(0., 2. * sc)));
    b = max(b, step(.5, ring));
    if (b > .5) { col = GLAZE; gl = 1.; }
    else {
      // motifs only where no silhouette is near
      float s = 44. * k, near = 0.;
      vec2 fid = fillCell(p - pic.xy, s);
      vec2 cc = toSrc(vec2((fid.x + .5 - mod(fid.y, 2.) * .5) * s, (fid.y + .5) * s) + pic.xy);
      for (int j = 0; j < 8; j++) { float a = float(j) * .785; near = max(near, max(cls(cc + vec2(cos(a), sin(a)) * s * 1.3 * sc), glowing(cc + vec2(cos(a), sin(a)) * s * 1.3 * sc))); }
      near = max(near, max(cls(cc), glowing(cc)));
      if (near < .5 && filler(p - pic.xy, s) > .5) { col = GLAZE; gl = .8; }
    }
  } else {
    vec4 oc = ornAt(p);
    col = mix(CLAY, oc.rgb, oc.a);
    gl = oc.a;
  }
  col = gl > .5 ? glazeAt(p, col) * (1. + .5 * smoothstep(.6, .9, fbm(p / k * .02))) : clayAt(p, col);
  col = curved(p, col, gl * .6);
  o = vec4(col, 1.);
}`;
  const geoBox = ({ W, H }) => [0.22 * W, 0.215 * H, 0.56 * W, 0.56 * H];
  const geoBands = cached((ctx) => {
    const { W, H, S } = ctx, { c, g } = sheet(ctx), [bx, by, bw, bh] = geoBox(ctx), ink = '#2b1a10';
    g.fillStyle = ink; g.strokeStyle = ink;
    const line = (y, w) => g.fillRect(0, y, W, w * S);
    const lines = (y, n) => { for (let i = 0; i < n; i++) line(y + i * 7 * S, 2.5); };
    g.fillRect(0, 0, W, 0.035 * H);
    lines(0.045 * H, 3);
    // a checker band
    const cs = 0.03 * H;
    for (let x = 0, i = 0; x < W; x += cs, i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) g.fillRect(x, 0.07 * H + j * cs, cs, cs);
    lines(0.135 * H, 3);
    meander(g, 0, W + 40 * S, 0.155 * H, 0.05 * H, ink);
    lines(0.2 * H, 2);
    // panels either side of the picture: hatched lozenges in a chain, and a column of zigzags
    const panel = (x0, x1) => {
      g.lineWidth = 3 * S;
      g.strokeRect(x0, by, x1 - x0, bh);
      const cx = (x0 + x1) / 2, w = (x1 - x0) * 0.42;
      for (let y = by + 10 * S; y + 2 * w <= by + bh; y += 2 * w) {
        g.beginPath(); g.moveTo(cx, y); g.lineTo(cx + w, y + w); g.lineTo(cx, y + 2 * w); g.lineTo(cx - w, y + w); g.closePath(); g.stroke();
        g.save(); g.clip(); g.lineWidth = 2 * S; for (let d = -2 * w; d < 2 * w; d += 9 * S) { g.beginPath(); g.moveTo(cx - w + d, y); g.lineTo(cx - w + d + 2 * w, y + 2 * w); g.stroke(); } g.restore();
      }
    };
    panel(0.03 * W, 0.12 * W); panel(0.88 * W, 0.97 * W);
    const zig = (x0, x1) => {
      g.lineWidth = 4 * S;
      for (const xx of [x0 + (x1 - x0) * 0.3, x0 + (x1 - x0) * 0.7]) {
        g.beginPath(); for (let y = by, i = 0; y <= by + bh; y += 18 * S, i++) g.lineTo(xx + (i % 2 ? 12 : -12) * S, y); g.stroke();
      }
      g.lineWidth = 3 * S; g.strokeRect(x0, by, x1 - x0, bh);
    };
    zig(0.135 * W, 0.205 * W); zig(0.795 * W, 0.865 * W);
    g.lineWidth = 3 * S; g.strokeRect(bx, by, bw, bh);
    lines(by + bh + 12 * S, 3);
    // a zigzag band and a row of walking birds
    const zy = by + bh + 0.045 * H;
    g.lineWidth = 4 * S; g.beginPath(); for (let x = 0, i = 0; x <= W + 20 * S; x += 20 * S, i++) g.lineTo(x, zy + (i % 2 ? 0 : 22) * S); g.stroke();
    lines(zy + 34 * S, 2);
    const birdY = zy + 0.1 * H, bs = 0.055 * H;
    for (let x = 40 * S; x < W; x += bs * 2) {
      g.beginPath(); g.moveTo(x - bs * 0.55, birdY - bs * 0.15); g.lineTo(x + bs * 0.25, birdY - bs * 0.45); g.lineTo(x + bs * 0.3, birdY); g.closePath(); g.fill();
      g.lineWidth = 3 * S; g.beginPath(); g.moveTo(x + bs * 0.2, birdY - bs * 0.4); g.lineTo(x + bs * 0.45, birdY - bs * 0.8); g.stroke();
      g.beginPath(); g.arc(x + bs * 0.5, birdY - bs * 0.86, bs * 0.09, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(x - bs * 0.05, birdY - bs * 0.05); g.lineTo(x - bs * 0.1, birdY + bs * 0.3); g.moveTo(x + bs * 0.15, birdY - bs * 0.05); g.lineTo(x + bs * 0.2, birdY + bs * 0.3); g.stroke();
      // a dotted rosette between birds
      for (let j = 0; j < 6; j++) { const a = j / 6 * TAU; g.beginPath(); g.arc(x + bs + Math.cos(a) * bs * 0.18, birdY - bs * 0.4 + Math.sin(a) * bs * 0.18, 3 * S, 0, TAU); g.fill(); }
    }
    lines(birdY + bs * 0.45, 3);
    g.fillRect(0, birdY + bs * 0.45 + 26 * S, W, H);
    return c;
  });
  Restyle.add({
    name: 'greekgeo', title: 'Greek geometric vase', family: 'ancient',
    post: GEO_POST,
    paint: { ink: '#2b1a10', line: 0, fill: () => '#2b1a10' },
    uniforms(o, t, ctx) {
      const { W, H } = ctx;
      return { pic: geoBox(ctx), view: [0, 0, W, H], orn: geoBands(ctx, o, W) };
    },
  });

  // ---------- mosaic ----------
  const MO = ['#ece4d4', '#d9c49a', '#c08a45', '#a5452e', '#7a2a22', '#262220', '#8b8678', '#4f6b4a', '#2e4733', '#3d5f8a', '#8fb0c8', '#d9a13a', '#c98b78', '#6b4a33', '#b8b2a2', '#5e7fa6'];
  // Tesserae in brick-laid rows, smaller in the subject, each the colour of the design at its centre snapped to the
  // stones, and cut along the design's outlines, which run in a row of small dark stones. Each stone is a little
  // domed, tilted and off its neighbour's colour, and sits in grey grout.
  const MOSAIC_POST = BOXED + `
vec3 design(vec2 p) {
  if (inPic(p) > .5) return nearest(S(toSrc(p)));
  vec4 oc = ornAt(p);
  return oc.rgb;
}
float isSub(vec2 p) { return inPic(p) > .5 ? subject(toSrc(p)) : 0.; }
float subOutline(vec2 p, float r) { return inPic(p) > .5 ? subjectEdge(toSrc(p), r) : 0.; }
float designEdge(vec2 p, float r) {
  vec3 a = design(p + vec2(r, 0.)), b = design(p - vec2(r, 0.)), c = design(p + vec2(0., r)), d = design(p - vec2(0., r));
  return clamp((length(a - b) + length(c - d)) * 1.2, 0., 1.);
}
void main() {
  vec2 p = px();
  float sub = isSub(p);
  float T = mix(15., 10.5, sub) * k;
  float edge = designEdge(p, 3. * k);
  // a row of small dark stones runs round the subject and along the strongest outlines elsewhere
  float outline = max(smoothstep(.3, .6, subOutline(p, 3. * k * view.z / pic.z)), smoothstep(.5, .8, edge) * (1. - sub));
  if (edge > .2 || outline > .1) T = 7. * k;
  vec2 q = p / T;
  float j = floor(q.y), off = mod(j, 2.) * .5, i = floor(q.x + off);
  vec2 id = vec2(i, j);
  vec2 cen = vec2((i + .5 - off) * T, (j + .5) * T) + (vec2(h21(id), h21(id + 7.)) - .5) * .18 * T;
  float ang = (h21(id + 3.) - .5) * .22;
  vec2 lc = rot2(p - cen, ang);
  float hs = T * (.4 + .05 * (h21(id + 9.) - .5));
  vec2 dq = abs(lc) - hs + .12 * T;
  float d = length(max(dq, 0.)) + min(max(dq.x, dq.y), 0.) - .12 * T;
  vec3 tc = design(cen);
  vec3 pcol = design(p);
  // a stone that straddles an outline is cut along it, with grout in the cut
  if (length(pcol - tc) > .12) tc = pcol;
  tc = mix(tc, vec3(.15, .13, .12), outline * (1. - step(.9, luma(pcol))));
  float stone = 1. - smoothstep(-1.2 * k, .3 * k, d);
  vec2 ln = lc / hs;
  vec3 n = normalize(vec3(ln * .35, 1.));
  float lit = .82 + .3 * dot(n, normalize(vec3(-.5, -.6, .7)));
  vec3 sc = tc * (.9 + .16 * (h21(id + 11.) - .5)) * lit;
  sc *= .93 + .1 * fbm(p / k * .15 + id);
  vec3 grout = vec3(.5, .47, .42) * (.8 + .25 * noise(p / k * .4));
  vec3 col = mix(grout * .7, sc, stone);
  col *= vignette(p, .3);
  o = vec4(col, 1.);
}`;
  const mosaicBox = ({ W, H }) => { const m = 0.075 * H; return [m * 1.1, m, W - 2.2 * m, H - 2 * m]; };
  // the border: dark bands round a running wave in black on white, and a red fillet inside it
  const mosaicBorder = cached((ctx) => {
    const { W, H, S } = ctx, { c, g } = sheet(ctx), [bx, by, bw, bh] = mosaicBox(ctx);
    g.fillStyle = '#ece4d4'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#262220';
    g.fillRect(0, 0, W, 12 * S); g.fillRect(0, H - 12 * S, W, 12 * S); g.fillRect(0, 0, 12 * S, H); g.fillRect(W - 12 * S, 0, 12 * S, H);
    // the running wave along each side, curling clockwise round the frame
    const wave = (len, h) => {
      const P = 64 * S, A = h * 0.62;
      g.beginPath(); g.moveTo(0, 0);
      for (let x = 0; x < len; x += P) {
        g.lineTo(x, 0);
        g.bezierCurveTo(x + 0.35 * P, 0, x + 0.45 * P, -A, x + 0.68 * P, -A);
        g.arc(x + 0.68 * P, -A * 0.55, A * 0.45, -Math.PI / 2, Math.PI * 0.75, false);
        g.arc(x + 0.62 * P, -A * 0.6, A * 0.2, Math.PI * 0.75, -Math.PI * 0.4, true);
        g.bezierCurveTo(x + 0.8 * P, -A * 0.2, x + 0.9 * P, 0, x + P, 0);
      }
      g.lineTo(len, 0); g.closePath(); g.fill();
    };
    const wh = by - 30 * S;
    for (const [x, y, a, len] of [[0, by - 14 * S, 0, W], [W, H - by + 14 * S, Math.PI, W], [bx - 14 * S, H, -Math.PI / 2, H], [W - bx + 14 * S, 0, Math.PI / 2, H]]) {
      g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#262220'; wave(len, wh); g.restore();
    }
    g.strokeStyle = '#a5452e'; g.lineWidth = 9 * S; g.strokeRect(bx - 9 * S, by - 9 * S, bw + 18 * S, bh + 18 * S);
    g.strokeStyle = '#262220'; g.lineWidth = 5 * S; g.strokeRect(bx - 2 * S, by - 2 * S, bw + 4 * S, bh + 4 * S);
    return c;
  });
  Restyle.add({
    name: 'mosaic', title: 'Roman mosaic', family: 'ancient',
    palette: MO,
    post: MOSAIC_POST,
    paint: { ink: '#262220', line: 3 },
    uniforms(o, t, ctx) { const { W, H } = ctx; return { pic: mosaicBox(ctx), view: [0, 0, W, H], orn: mosaicBorder(ctx, o, W) }; },
  });

  // ---------- mayacodex ----------
  const MY = { paper: '#e9dcbf', black: '#1d1a17', red: '#b03a26', blue: '#4fa0ad', yellow: '#d9a640', green: '#5d8a55', brown: '#7a4a2c', skin: '#b8653a' };
  const MY_LIST = Object.values(MY);
  // Fine black line and flat colour on the stucco, the sky left bare. The stucco is chalky and has flaked off in
  // a few places, showing the bark paper under it.
  const MAYA_POST = BOXED + `
void main() {
  vec2 p = px();
  float sc = view.z / pic.z;
  vec3 paper = mix(vec3(.86, .79, .64), vec3(.93, .87, .74), fbm(p / k * .01)) * (.96 + .06 * noise(p / k * .4));
  vec3 pc = paper; float paint = 0.;
  if (inPic(p) > .5) {
    vec2 q = toSrc(p);
    vec3 c = S(q);
    float sub = subject(q);
    pc = nearest(c);
    if (sky(c) * (1. - sub) > .5) pc = ${vec3(MY.paper)};
    if (glowing(q) > .5) pc = ${vec3(MY.yellow)};
    paint = 1. - step(length(pc - ${vec3(MY.paper)}), .01);
    float line = smoothstep(.1, .28, edges(q, 1.1 * sc * k)) + smoothstep(.2, .5, subjectEdge(q, 1.1 * sc * k));
    line = clamp(line, 0., 1.);
    pc = mix(pc, ${vec3(MY.black)}, line); paint = max(paint, line);
  }
  vec4 oc = ornAt(p);
  if (oc.a > .02) { pc = mix(pc, oc.rgb, oc.a); paint = max(paint, oc.a); }
  vec3 col = mix(paper, mix(pc, paper, .1) * (.95 + .08 * noise(p / k * .6)), paint);
  // flaked stucco: bark brown with fibres, with a dark rim
  float fl = fbm(p / k * .007 + 13.);
  float keep = inPic(p) > .5 ? 1. - blurSubject(toSrc(p), 30. * k) : 1.;
  float lost = smoothstep(.745, .755, fl) * keep;
  vec3 bark = vec3(.45, .32, .2) * (.8 + .3 * noise(vec2(p.x * .4, p.y * .02) / k));
  col = mix(col, bark, lost);
  col *= 1. - .35 * smoothstep(.72, .745, fl) * (1. - lost) * keep;
  col *= vignette(p, .3);
  o = vec4(col, 1.);
}`;
  const mayaBox = ({ W, H }) => [0.3 * W, 0.09 * H, 0.66 * W, 0.66 * H];
  // bar-and-dot numbers: dots for ones in a row over bars for fives, centred at (x, y)
  function barDot(g, n, x, y, s, c) {
    g.fillStyle = c; g.strokeStyle = MY.black; g.lineWidth = s * 0.06;
    const bars = Math.floor(n / 5), dots = n % 5;
    for (let i = 0; i < bars; i++) { const yy = y + i * s * 0.32; g.beginPath(); g.roundRect(x - s * 0.5, yy, s, s * 0.22, s * 0.1); g.fill(); g.stroke(); }
    for (let i = 0; i < dots; i++) { g.beginPath(); g.arc(x + (i - (dots - 1) / 2) * s * 0.26, y - s * 0.2, s * 0.1, 0, TAU); g.fill(); g.stroke(); }
  }
  // a glyph block: a main sign with an affix above and one before, all made up from a few elements
  function glyphBlock(g, rnd, x, y, s, colour) {
    g.lineWidth = 2.2 * s / 90; g.strokeStyle = MY.black;
    const rr = (x0, y0, w, h, r, fill) => { g.beginPath(); g.roundRect(x0, y0, w, h, r); if (fill) { g.fillStyle = fill; g.fill(); } g.stroke(); };
    const fill = rnd() < 0.5 ? colour : null;
    rr(x + s * 0.24, y + s * 0.26, s * 0.72, s * 0.7, s * 0.2, fill);
    rr(x + s * 0.24, y + s * 0.04, s * 0.72, s * 0.18, s * 0.08, rnd() < 0.4 ? MY.red : null);
    rr(x + s * 0.04, y + s * 0.26, s * 0.17, s * 0.7, s * 0.08, rnd() < 0.3 ? MY.blue : null);
    // the affixes carry rows of dots or bars
    g.fillStyle = MY.black;
    for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(x + s * (0.36 + i * 0.24), y + s * 0.13, s * 0.035, 0, TAU); g.fill(); }
    for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(x + s * 0.08, y + s * (0.42 + i * 0.18)); g.lineTo(x + s * 0.17, y + s * (0.42 + i * 0.18)); g.stroke(); }
    // the main sign's inner element
    const kind = Math.floor(rnd() * 5), cx = x + s * 0.6, cy = y + s * 0.61;
    g.beginPath();
    if (kind === 0) { for (let a = 0; a < 3 * TAU; a += 0.2) { const r = s * 0.025 * a; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } g.stroke(); }
    else if (kind === 1) { g.arc(cx, cy, s * 0.17, 0, TAU); g.stroke(); g.beginPath(); g.arc(cx, cy, s * 0.05, 0, TAU); g.fill(); }
    else if (kind === 2) { for (let i = -2; i <= 2; i++) { g.moveTo(cx + i * s * 0.07, cy - s * 0.2); g.lineTo(cx + i * s * 0.07, cy + s * 0.2); } g.stroke(); }
    else if (kind === 3) { g.moveTo(cx - s * 0.2, cy + s * 0.12); g.quadraticCurveTo(cx, cy - s * 0.3, cx + s * 0.2, cy + s * 0.12); g.stroke(); for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(cx + (i - 1) * s * 0.1, cy + s * 0.16, s * 0.03, 0, TAU); g.fill(); } }
    else { g.ellipse(cx - s * 0.08, cy, s * 0.07, s * 0.1, 0, 0, TAU); g.stroke(); g.beginPath(); g.ellipse(cx + s * 0.12, cy, s * 0.07, s * 0.1, 0, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(cx - s * 0.2, cy + s * 0.2); g.lineTo(cx + s * 0.22, cy + s * 0.2); g.stroke(); }
  }
  // the page: red rules, a column of glyph blocks, a column of numbers, and a band of day counts under the picture
  const mayaPage = cached((ctx) => {
    const { W, H, S } = ctx, { c, g } = sheet(ctx), [bx, by, bw, bh] = mayaBox(ctx), rnd = Restyle.rng(11);
    g.strokeStyle = MY.red; g.lineWidth = 5 * S;
    g.strokeRect(0.025 * W, 0.04 * H, 0.95 * W, 0.92 * H);
    g.lineWidth = 4 * S; g.strokeRect(bx - 6 * S, by - 6 * S, bw + 12 * S, bh + 12 * S);
    const s = 0.105 * H;
    for (let j = 0; j < 5; j++) for (let i = 0; i < 2; i++) glyphBlock(g, rnd, 0.045 * W + i * s * 1.12, by + j * s * 1.1, s, [MY.yellow, MY.blue, MY.red, MY.green][Math.floor(rnd() * 4)]);
    g.lineWidth = 4 * S; g.beginPath(); g.moveTo(0.045 * W + 2.3 * s, 0.04 * H); g.lineTo(0.045 * W + 2.3 * s, 0.96 * H); g.stroke();
    for (let j = 0; j < 6; j++) barDot(g, 1 + Math.floor(rnd() * 19), 0.045 * W + 2.3 * s + (bx - 0.045 * W - 2.3 * s) / 2, by + 36 * S + j * s * 0.92, s * 0.48, j % 2 ? MY.red : MY.black);
    const ry = by + bh + 26 * S;
    g.strokeStyle = MY.red; g.lineWidth = 4 * S; g.beginPath(); g.moveTo(0.025 * W, ry); g.lineTo(0.975 * W, ry); g.stroke();
    for (let i = 0; i < 9; i++) {
      const x = bx + 40 * S + i * (bw - 60 * S) / 9;
      barDot(g, 1 + Math.floor(rnd() * 19), x, ry + 70 * S, 0.06 * H, i % 2 ? MY.red : MY.black);
      if (i % 3 === 1) glyphBlock(g, rnd, x + 40 * S, ry + 18 * S, 0.12 * H, MY.blue);
    }
    for (let j = 0; j < 2; j++) glyphBlock(g, rnd, 0.045 * W + j * s * 1.12, ry + 18 * S, s * 1.0, MY.red);
    return c;
  });
  Restyle.add({
    name: 'mayacodex', title: 'Maya codex', family: 'ancient',
    palette: MY_LIST,
    post: MAYA_POST,
    paint: { ink: MY.black, line: 1.6, fill: (c, i) => i.kind === 'skin' ? MY.skin : nearest(c, MY_LIST) },
    uniforms(o, t, ctx) { const { W, H } = ctx; return { pic: mayaBox(ctx), view: [0, 0, W, H], orn: mayaPage(ctx, o, W) }; },
  });

  // ---------- stela ----------
  // The first pass carves the height: the sky is the cut-back ground, everything else stands up from it, the subject
  // highest, with grooves cut along the outlines inside. The frame and its glyph blocks come from the ornament
  // sheet's red. The second pass bevels the edges, rakes a low light across from the left with cast shadows, and
  // weathers the limestone with pits, stains and lichen.
  const STELA_HEIGHT = BOXED + `
void main() {
  vec2 p = px();
  float h = 0.;
  if (inPic(p) > .5) {
    vec2 q = toSrc(p);
    float sc = view.z / pic.z;
    vec3 c = S(q);
    float sub = subject(q);
    h = (1. - sky(c) * (1. - sub)) * .5 + sub * .32;
    h -= .22 * smoothstep(.12, .35, edges(q, 1.3 * sc * k)) * (1. - sky(c));
    h = max(max(h, .04), step(.5, glowing(q)) * .36);
  } else h = ornAt(p).r * .82;
  o = vec4(vec3(clamp(h, 0., 1.)), 1.);
}`;
  const STELA_LIGHT = `
float H0(vec2 p) { return texture(prev, uvOf(p)).r; }
float Hb(vec2 p) {
  float c = 0.;
  for (int i = 0; i < 12; i++) { float a = float(i) * 2.39996, q = sqrt((float(i) + .5) / 12.) * 3.2 * k; c += H0(p + vec2(cos(a), sin(a)) * q); }
  return c / 12.;
}
void main() {
  vec2 p = px();
  float h = Hb(p), hx = Hb(p + vec2(1.5 * k, 0.)), hy = Hb(p + vec2(0., 1.5 * k));
  // weathering roughens the surface
  float rough = fbm(p / k * .05) * .03 + noise(p / k * .5) * .008;
  vec3 n = normalize(vec3((h - hx) * 30. + rough * 2. - .03, (h - hy) * 30., 1.));
  vec3 L = normalize(vec3(-.85, -.35, .42));
  float dif = max(0., dot(n, L));
  // cast shadow: something higher between here and the light
  float sh = 0.;
  for (int i = 1; i <= 8; i++) {
    float s = float(i) * 3.5 * k;
    sh = max(sh, smoothstep(.01, .06, H0(p - vec2(L.x, L.y) / length(L.xy) * s) - H0(p) - s / k * .012));
  }
  vec3 stone = mix(vec3(.74, .68, .58), vec3(.89, .84, .73), fbm(p / k * .006));
  stone *= .92 + .1 * noise(p / k * .35);
  // lichen and grime gather in the low parts and toward the foot
  float low = smoothstep(.2, .02, h);
  stone = mix(stone, vec3(.5, .51, .43), smoothstep(.64, .8, fbm(p / k * .008 + 6.)) * (.25 + .4 * low));
  stone *= 1. - .25 * low * smoothstep(.4, 1., p.y / res.y);
  vec3 col = stone * (.45 + .85 * dif) * (1. - .45 * sh);
  col *= 1. - .5 * step(.992, hash(floor(p / (2.5 * k))));
  col *= vignette(p, .35);
  o = vec4(col, 1.);
}`;
  const stelaBox = ({ W, H }) => [0.2 * W, 0.08 * H, 0.75 * W, 0.84 * H];
  // the carved frame: a raised border, and a column of raised glyph blocks with their signs cut in
  const stelaFrame = cached((ctx) => {
    const { W, H, S } = ctx, { c, g } = sheet(ctx), [bx, by, bw, bh] = stelaBox(ctx), rnd = Restyle.rng(5);
    g.fillStyle = 'rgb(200,0,0)'; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgb(40,0,0)'; g.fillRect(0.035 * W, 0.08 * H, bx - 0.055 * W, 0.84 * H);
    g.fillStyle = 'rgb(140,0,0)'; g.fillRect(bx - 12 * S, by - 12 * S, bw + 24 * S, bh + 24 * S);
    const s = 0.125 * H, x0 = 0.045 * W;
    for (let j = 0; j < 6; j++) for (let i = 0; i < 2; i++) {
      const x = x0 + i * s * 1.08, y = 0.1 * H + j * s * 1.07;
      g.fillStyle = 'rgb(210,0,0)'; g.beginPath(); g.roundRect(x, y, s, s, s * 0.18); g.fill();
      g.strokeStyle = 'rgb(90,0,0)'; g.lineWidth = 5 * S;
      g.beginPath(); g.roundRect(x + s * 0.24, y + s * 0.26, s * 0.66, s * 0.62, s * 0.18); g.stroke();
      g.beginPath(); g.roundRect(x + s * 0.24, y + s * 0.07, s * 0.66, s * 0.14, s * 0.06); g.stroke();
      g.beginPath(); g.roundRect(x + s * 0.06, y + s * 0.26, s * 0.13, s * 0.62, s * 0.06); g.stroke();
      const cx = x + s * 0.57, cy = y + s * 0.57, kind = Math.floor(rnd() * 3);
      g.beginPath();
      if (kind === 0) { g.arc(cx, cy, s * 0.14, 0, TAU); g.moveTo(cx + s * 0.05, cy); g.arc(cx, cy, s * 0.05, 0, TAU); }
      else if (kind === 1) { for (let a = 0; a < 2.6 * TAU; a += 0.25) { const r = s * 0.022 * a; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } }
      else { for (let i2 = -1; i2 <= 1; i2++) { g.moveTo(cx - s * 0.16, cy + i2 * s * 0.1); g.lineTo(cx + s * 0.16, cy + i2 * s * 0.1); } }
      g.stroke();
    }
    return c;
  });
  Restyle.add({
    name: 'stela', title: 'Limestone stela', family: 'ancient',
    post: [STELA_HEIGHT, STELA_LIGHT],
    paint: { ink: '#3a3a3a', line: 2.2 },
    uniforms(o, t, ctx) { const { W, H } = ctx; return { pic: stelaBox(ctx), view: [0, 0, W, H], orn: stelaFrame(ctx, o, W) }; },
  });

  // ---------- illuminated ----------
  const IL = { ultra: '#2c4a9a', verm: '#c8402a', green: '#3f7a4a', ochre: '#c89a3a', white: '#f1ead8', black: '#1c1a18', rose: '#c9787a', brown: '#7a4a2a', sky: '#7fa0cc', flesh: '#e2b08e' };
  const IL_LIST = Object.values(IL), GOLD = '#ffd700', INK = '#2a1d14';
  // The miniature: flat colours snapped to the illuminator's pigments with a dark outline, the sky a diaper of blue
  // and vermilion lozenges with gold dots, and the sun in gold leaf. The page is vellum, browned toward its edges,
  // and the gold of the frame, initial and leaves is burnished, uneven and tooled.
  const ILLUM_POST = BOXED + `
const vec3 GOLDKEY = vec3(1., .843, 0.);
vec3 goldLeaf(vec2 p) {
  float s = fbm(p / k * .004 + 2.), b = smoothstep(.32, .72, s);
  vec3 g = mix(vec3(.5, .36, .1), vec3(1., .86, .45), b);
  g += vec3(1., .95, .8) * pow(max(0., noise(p / k * .025) - .5) * 2., 3.) * .9;
  g *= 1. - .25 * smoothstep(.04, .0, abs(noise(p / k * .07) - .5));
  return g;
}
void main() {
  vec2 p = px();
  float sc = view.z / pic.z;
  vec3 vel = mix(vec3(.88, .81, .66), vec3(.95, .9, .78), fbm(p / k * .007)) * (.97 + .05 * noise(p / k * .5));
  float m = min(min(p.x, res.x - p.x), min(p.y, res.y - p.y)) / res.y;
  vel *= mix(.78, 1., smoothstep(0., .07, m));
  vel = mix(vel, vel * vec3(.9, .82, .7), smoothstep(.6, .75, fbm(p / k * .003 + 9.)) * .5);
  vec3 col = vel;
  if (inPic(p) > .5) {
    vec2 q = toSrc(p);
    vec3 c = S(q);
    float sub = subject(q);
    vec3 pc = nearest(c);
    if (sky(c) * (1. - sub) > .5) {
      vec2 d = rot2(p - pic.xy, .785398) / (30. * k), f = fract(d) - .5;
      pc = mod(floor(d.x) + floor(d.y), 2.) < .5 ? ${vec3(IL.ultra)} : ${vec3(IL.verm)};
      if (length(f) < .12) pc = goldLeaf(p);
      if (min(abs(f.x), abs(f.y)) > .46) pc = vec3(.95, .9, .8);
    }
    if (glowing(q) > .5) pc = goldLeaf(p);
    float line = clamp(smoothstep(.12, .3, edges(q, 1.3 * sc * k)) + smoothstep(.2, .5, subjectEdge(q, 1.3 * sc * k)), 0., 1.);
    col = mix(pc * (.95 + .07 * noise(p / k * .8)), ${vec3(INK)}, line);
  }
  vec4 oc = ornAt(p);
  if (oc.a > .02) {
    vec3 oco = length(oc.rgb - GOLDKEY) < .12 ? goldLeaf(p) : oc.rgb * (.94 + .08 * noise(p / k * .7));
    col = mix(col, mix(oco, vel, .06), oc.a);
  }
  o = vec4(col, 1.);
}`;
  const illumBox = ({ W, H }) => [0.215 * W, 0.1 * H, 0.57 * W, 0.57 * H];
  // an ivy leaf of three lobes at (x, y), pointing along a, filled with c and outlined in ink
  function ivy(g, x, y, s, a, c) {
    g.save(); g.translate(x, y); g.rotate(a);
    g.beginPath(); g.moveTo(0, 0);
    g.bezierCurveTo(-s * 0.5, -s * 0.1, -s * 0.6, -s * 0.7, -s * 0.15, -s * 0.6);
    g.bezierCurveTo(-s * 0.3, -s * 1.1, s * 0.3, -s * 1.1, s * 0.15, -s * 0.6);
    g.bezierCurveTo(s * 0.6, -s * 0.7, s * 0.5, -s * 0.1, 0, 0);
    g.fillStyle = c; g.fill(); g.strokeStyle = INK; g.lineWidth = s * 0.07; g.stroke();
    g.restore();
  }
  // the page: the gold frame and its bands, the great initial, columns of text with rubrics, and the vine
  const illumPage = cached((ctx, o) => {
    const { W, H, S } = ctx, { c, g } = sheet(ctx), [bx, by, bw, bh] = illumBox(ctx), rnd = Restyle.rng(3);
    // the frame: blue and red bands outside a gold fillet
    g.strokeStyle = IL.ultra; g.lineWidth = 12 * S; g.strokeRect(bx - 22 * S, by - 22 * S, bw + 44 * S, bh + 44 * S);
    g.strokeStyle = IL.verm; g.lineWidth = 6 * S; g.strokeRect(bx - 31 * S, by - 31 * S, bw + 62 * S, bh + 62 * S);
    g.fillStyle = '#ffffff';
    for (let x = bx - 22 * S; x < bx + bw + 22 * S; x += 22 * S) for (const y of [by - 22 * S, by + bh + 22 * S]) { g.beginPath(); g.arc(x, y, 2 * S, 0, TAU); g.fill(); }
    g.strokeStyle = GOLD; g.lineWidth = 12 * S; g.strokeRect(bx - 8 * S, by - 8 * S, bw + 16 * S, bh + 16 * S);
    g.strokeStyle = INK; g.lineWidth = 1.5 * S;
    for (const pad of [-2, 14, 28, 34]) g.strokeRect(bx - pad * S, by - pad * S, bw + 2 * pad * S, bh + 2 * pad * S);
    // the great initial: a gold letter on a quartered ground of blue and rose, with white filigree
    const iw = 0.14 * W, ix = 0.04 * W, iy = by;
    g.fillStyle = IL.ultra; g.fillRect(ix, iy, iw / 2, iw / 2); g.fillRect(ix + iw / 2, iy + iw / 2, iw / 2, iw / 2);
    g.fillStyle = IL.rose; g.fillRect(ix + iw / 2, iy, iw / 2, iw / 2); g.fillRect(ix, iy + iw / 2, iw / 2, iw / 2);
    g.strokeStyle = '#f5efe0'; g.lineWidth = 1.6 * S;
    for (let i = 0; i < 26; i++) { const x = ix + rnd() * iw, y = iy + rnd() * iw; g.beginPath(); g.arc(x, y, 6 * S, rnd() * TAU, rnd() * TAU + 3); g.stroke(); g.beginPath(); g.arc(x + 9 * S, y, 1.6 * S, 0, TAU); g.stroke(); }
    g.strokeStyle = GOLD; g.lineWidth = 7 * S; g.strokeRect(ix, iy, iw, iw);
    g.strokeStyle = INK; g.lineWidth = 1.5 * S; g.strokeRect(ix - 4 * S, iy - 4 * S, iw + 8 * S, iw + 8 * S);
    const letter = String(o.initial || (o.title || 'A')[0]).toUpperCase();
    g.font = `bold ${Math.round(iw * 0.92)}px "Iowan Old Style", Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = GOLD; g.fillText(letter, ix + iw / 2, iy + iw * 0.54);
    g.lineWidth = 3 * S; g.strokeStyle = INK; g.strokeText(letter, ix + iw / 2, iy + iw * 0.54);
    // columns of text in a book hand, ruled in dry point, with red rubrics now and then
    const syl = ['in', 'pri', 'nci', 'pi', 'o', 'er', 'at', 'ver', 'bum', 'et', 'lu', 'x', 'tum', 'ae', 'que', 'do', 'mi', 'nus', 'sanc', 'tis', 'cae', 'li', 'um', 'ter', 'ra'];
    const text = (x0, y0, w, y1, size) => {
      g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = `${Math.round(size)}px Luminari, "Apple Chancery", serif`;
      let words = prose(rnd, 300, syl), wi = 0, line = 0;
      for (let y = y0; y < y1; y += size * 1.45, line++) {
        g.strokeStyle = 'rgba(120,90,60,0.25)'; g.lineWidth = 0.8 * S; g.beginPath(); g.moveTo(x0, y + 2 * S); g.lineTo(x0 + w, y + 2 * S); g.stroke();
        g.fillStyle = line % 7 === 3 ? IL.verm : INK;
        let x = x0;
        while (wi < words.length) { const ww = g.measureText(words[wi]).width; if (x + ww > x0 + w) break; g.fillText(words[wi++], x, y); x += ww + size * 0.35; }
        if (line % 9 === 5) { g.fillStyle = IL.ultra; g.fillRect(x0, y - size * 0.8, size * 0.9, size * 0.9); g.fillStyle = GOLD; g.fillRect(x0 + size * 0.2, y - size * 0.6, size * 0.5, size * 0.5); }
      }
    };
    text(ix, iy + iw + 40 * S, iw, by + bh + 40 * S, 19 * S);
    text(bx + bw + 0.045 * W, by + 12 * S, 0.14 * W, by + bh + 40 * S, 19 * S);
    text(bx - 30 * S, by + bh + 80 * S, bw / 2 - 10 * S, 0.93 * H, 20 * S);
    text(bx + bw / 2 + 40 * S, by + bh + 80 * S, bw / 2 - 10 * S, 0.93 * H, 20 * S);
    // the vine: a stem down the left margin and along the foot, in leaves of gold, blue and red, with gold bezants
    g.strokeStyle = INK; g.lineWidth = 3 * S; g.lineCap = 'round';
    const stem = [];
    for (let y = 0.05 * H; y < 0.95 * H; y += 8 * S) stem.push([0.018 * W + Math.sin(y / (60 * S)) * 8 * S, y]);
    for (let x = 0.02 * W; x < 0.97 * W; x += 8 * S) stem.push([x, 0.968 * H + Math.sin(x / (60 * S)) * 6 * S]);
    g.beginPath(); stem.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
    stem.forEach(([x, y], i) => {
      if (i % 9) return;
      const n = i / 9, side = n % 2 ? 1 : -1, vertical = y < 0.95 * H;
      const ex = x + (vertical ? side * 20 * S : 6 * S), ey = y + (vertical ? 6 * S : -side * 20 * S);
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + ex) / 2, (y + ey) / 2 - 8 * S, ex, ey); g.stroke();
      if (n % 3 === 2) { g.fillStyle = GOLD; g.beginPath(); g.arc(ex, ey, 9 * S, 0, TAU); g.fill(); g.stroke(); }
      else ivy(g, ex, ey, 32 * S, vertical ? (side > 0 ? -Math.PI / 2 : Math.PI / 2) : (side > 0 ? 0 : Math.PI), [GOLD, IL.ultra, IL.verm][n % 3]);
    });
    return c;
  });
  Restyle.add({
    name: 'illuminated', title: 'Illuminated manuscript', family: 'ancient',
    palette: IL_LIST,
    post: ILLUM_POST,
    paint: { ink: INK, line: 2, shade: 0.22, dark: '#3a2a1a', fill: (c, i) => i.kind === 'skin' ? IL.flesh : nearest(c, IL_LIST) },
    uniforms(o, t, ctx) { const { W, H } = ctx; return { pic: illumBox(ctx), view: [0, 0, W, H], orn: illumPage(ctx, o, o.title || '') }; },
  });

  // ---------- stainedglass ----------
  const GL = ['#a3122a', '#1c3f9e', '#1f7a46', '#e0a020', '#6a2a7a', '#d8e0d0', '#e8b8a0', '#7a4a20', '#3a8ab0', '#f0d860', '#b84a20', '#2a2a6a', '#88b048', '#c03060', '#f4f0e0', '#205a30'];
  // Three lancets in a dark wall. Inside, panes cut along the design's edges and split into pieces, each a jewel
  // colour from the glazier's set, streaked and seeded, thicker and darker at its edges, lit from behind. Lead runs
  // along every cut with a soft shine, the subject in smaller pieces with its features painted on in grisaille, and
  // a border of small squares runs round each window. The wall takes some of the coloured light.
  const GLASS_POST = `
float lancet(vec2 p, float a, float b, float top, float bot) {
  float w = b - a, ys = top + .866 * w;
  float d = min(min(p.x - a, b - p.x), bot - p.y);
  if (p.y < ys) d = min(d, min(w - length(p - vec2(b, ys)), w - length(p - vec2(a, ys))));
  return d;
}
float windows(vec2 p) {
  float W = res.x, H = res.y;
  return max(lancet(p, .355 * W, .645 * W, .05 * H, .95 * H), max(lancet(p, .06 * W, .3 * W, .14 * H, .95 * H), lancet(p, .7 * W, .94 * W, .14 * H, .95 * H)));
}
vec3 glassColour(vec2 p) {
  vec3 c = S(p);
  c = saturation(c, 1.35);
  return nearest(c);
}
void main() {
  vec2 p = px();
  float d = windows(p);
  vec3 col;
  if (d > 0.) {
    float sub = subject(p);
    vec4 ce = cells(p, mix(64., 36., sub) * k, .9);
    vec3 pcol = glassColour(p), ccol = glassColour(ce.xy);
    vec3 gc = length(pcol - ccol) > .1 ? pcol : ccol;
    vec2 id = floor(ce.xy);
    float lead = max(smoothstep(.15, .4, edges(p, 2.5 * k)), smoothstep(3.2 * k, 2. * k, ce.w));
    lead = max(lead, smoothstep(.3, .6, subjectEdge(p, 2.5 * k)));
    // the border of small squares inside each window's edge
    float bw = 26. * k;
    if (d < bw) {
      vec2 bq = floor(p / bw);
      gc = mod(bq.x + bq.y, 2.) < .5 ? vec3(.64, .07, .16) : vec3(.11, .25, .62);
      if (mod(bq.x + bq.y, 4.) < .5) gc = vec3(.88, .62, .13);
      lead = max(lead, smoothstep(2.6 * k, 1.4 * k, abs(d - bw)) );
      vec2 f = fract(p / bw);
      lead = max(lead, smoothstep(.08, .04, min(min(f.x, 1. - f.x), min(f.y, 1. - f.y))) * step(d, bw));
    }
    // streaks, seeds and thickness in the glass
    float a = h21(id) * 3.14159;
    float streak = noise(rot2(p, a) / k * vec2(.012, .25) + id);
    float seed = step(.995, hash(floor(p / (3. * k)) + id));
    vec3 g = gc * (.75 + .5 * streak) * (.85 + .3 * h21(id + 4.));
    g *= mix(.7, 1., smoothstep(0., 12. * k, ce.w));
    g += seed * .25;
    // light behind the sun and the lamps comes through brighter
    g *= 1.15 + .9 * glowing(p);
    // grisaille: the subject's features painted on in dark brown
    float gris = smoothstep(.08, .25, edges(p, 1.2 * k)) * sub;
    g = mix(g, vec3(.12, .07, .04), gris * .85);
    vec3 leadc = vec3(.11, .1, .11) + vec3(.12) * smoothstep(.9, 1., noise(p / k * .3)) ;
    col = mix(g, leadc, lead);
    // a glow spreads from the glass
    col += blur(p, 14. * k) * .12;
  } else {
    // the wall: courses of dressed stone in the dark, lit by what comes through the glass
    vec2 bq = p / (vec2(120., 60.) * k);
    bq.x += mod(floor(bq.y), 2.) * .5;
    vec2 f = fract(bq);
    float mortar = smoothstep(.04, .015, min(min(f.x, 1. - f.x) * 2., min(f.y, 1. - f.y)));
    vec3 stone = vec3(.2, .18, .17) * (.8 + .4 * fbm(p / k * .02 + floor(bq)));
    stone *= 1. - .5 * mortar;
    // the chamfered reveal round each window
    float rev = smoothstep(-30. * k, 0., d);
    stone *= 1. + .8 * rev;
    vec3 spill = blur(p, 60. * k) * .35 * smoothstep(-160. * k, 0., d);
    col = stone + spill * vec3(1., .9, .8);
  }
  col *= vignette(p, .5);
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'stainedglass', title: 'Stained glass', family: 'ancient',
    palette: GL,
    post: GLASS_POST,
    paint: { ink: '#1b1a1c', line: 3 },
  });
});
