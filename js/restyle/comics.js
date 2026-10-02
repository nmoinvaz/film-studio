// Restyle comics: styles from comic books, manga and animated cartoons.
//   popart      a pop-art panel: Ben-Day dots in the primaries, heavy black outlines, a caption box and a sound burst
//   comic3d     a comic printed off a 3D film: cyan, magenta and yellow dots off register, hatching in the shadows
//   manga       black ink on white, screentone dots for the greys, focus lines, a panel border and lettered sound
//   ligne       ligne claire: one even, fine black outline round flat colour, with no hatching or shading
//   cel         anime cel shading: hard shadow shapes on the figure, a saturated sky and towering cumulus
//   sitcom      prime-time sitcom animation: bright flat colour inside one even, bold black outline, no shading
//   lineless    no outlines at all, only flat colour and hard shadow shapes, graphic and spare
//   wobble      crooked shapes in clashing mustard, purple and teal, doubled lines that boil, fills that slip
//   rubberhose  a 1930s cartoon on film: flat greys, ink outlines, pie-cut eyes, grain, flicker, weave and scratches
//   darkdeco    painted on black paper: a blood-red sky, searchlights, towers and figures near black, little light
//   cartoonbg   a limited-animation TV background: flat colour blocks, sponge-dabbed texture, line work set off them
//   desert      the classic cartoon desert: layered mesas, top-heavy spires and a road to the horizon, in dry brush
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('../restyle.js'));
  else factory(root.Restyle);
})(typeof self !== 'undefined' ? self : this, function (Restyle) {
  'use strict';
  const TAU = Math.PI * 2;
  // the ink the paints outline figures with, dark enough that the posts take it as ink and not as a colour
  const INK = '#050404';

  // ---------- shared GLSL ----------
  const COMMON = `
// the light comes from the upper right, as in the paints
const vec2 LDIR = vec2(.55, -.83);
bool isInk(vec3 c) { return luma(c) < .07; }
// how far p is from where the flat colour changes, up to r px. Ink the paint drew is no change, and inside the
// subject only its own edge counts, so figures keep the paint's lines and their faces stay clear. The subject's edge
// counts even where its colour matches what's behind.
float edgeDist(vec2 p, float r, float thr) {
  vec3 c = S(p);
  if (isInk(c)) return r;
  float d = r, sc = subject(p), tc = sc > .5 ? 9. : thr;
  // most of the frame is flat: two rings of taps find nothing near, and the full search is skipped
  bool near = false;
  for (int i = 0; i < 12 && !near; i++) {
    float a = float(i) * .5236;
    for (int j = 1; j <= 2; j++) {
      vec2 o = p + vec2(cos(a + float(j) * .26), sin(a + float(j) * .26)) * r * float(j) * .5;
      vec3 s = S(o);
      if (!isInk(s) && (length(s - c) > tc || abs(subject(o) - sc) > .5)) near = true;
    }
  }
  if (!near) return r;
  for (int j = 1; j <= 8; j++) {
    float q = r * float(j) / 8.;
    for (int i = 0; i < 12; i++) {
      float a = float(i) * .5236 + float(j) * .9;
      vec2 o = p + vec2(cos(a), sin(a)) * q;
      vec3 s = S(o);
      if (isInk(s)) continue;
      if (length(s - c) > tc || abs(subject(o) - sc) > .5) d = min(d, q);
    }
    if (d < r) break;
  }
  return d;
}
// ink for an outline w px either side of every change of colour
float outline(vec2 p, float w, float thr) {
  float d = edgeDist(p, w + 2. * k, thr);
  return 1. - smoothstep(w - .8, w + .8, d);
}
// a hard shadow on the side of each of the subject's parts away from the light, d px deep, softened over 4 taps
float crescent(vec2 p, float d) {
  if (subject(p) < .5) return 0.;
  vec3 c = S(p);
  if (isInk(c)) return 0.;
  float s = 0.;
  for (int i = 0; i < 4; i++) {
    vec2 q = p - LDIR * (d + float(i) - 1.5) + vec2(float(i) - 1.5, 0.) * .4;
    vec3 e = S(q);
    s += (length(e - c) > .08 || subject(q) < .5) ? 1. : 0.;
  }
  return s / 4.;
}
// colour flattened into bands of brightness, keeping its hue
vec3 bands(vec3 c, float n) {
  float l = max(luma(c), .001), q = (floor(l * n) + .5) / n;
  return clamp(c * q / l, 0., 1.);
}
// dots of a fixed size, as a Ben-Day screen prints them, covering cov of a 45-degree grid of cells cell px apart
float benday(vec2 p, float cov, float cell) {
  vec2 f = fract(rot2(p, .785398) / cell) - .5;
  float r = sqrt(cov / 3.14159), aa = 1.1 / cell;
  return 1. - smoothstep(r - aa, r + aa, length(f));
}
`;

  // ---------- shared 2D ----------
  // a jagged burst of n points round (x, y), r out and r * inner in, jittered by rnd
  function burst(ctx, x, y, r, n, inner, rnd, rot = 0) {
    const pts = [];
    for (let i = 0; i < n * 2; i++) {
      const a = rot + i / (n * 2) * TAU, rr = i % 2 ? r * inner * (0.85 + 0.3 * rnd()) : r * (0.85 + 0.3 * rnd());
      pts.push([x + Math.cos(a) * rr * 1.25, y + Math.sin(a) * rr * 0.8]);
    }
    return ctx.path(pts);
  }
  // words broken into lines no wider than w
  function wrap(g, text, w) {
    const out = [];
    let line = '';
    for (const word of text.split(/\s+/)) {
      const next = line ? line + ' ' + word : word;
      if (g.measureText(next).width > w && line) { out.push(line); line = word; } else line = next;
    }
    if (line) out.push(line);
    return out;
  }
  const LETTERING = '"Chalkboard SE", "Comic Sans MS", "Marker Felt", sans-serif';
  // a puffy cumulus of discs, lit on top, with a hard flat shadow shape across its underside
  function cumulus(f, ctx, x, y, s, lit, shade, seed) {
    const rnd = Restyle.rng(seed), discs = [];
    // a tower of discs, widest at the base, smaller toward the crown
    for (let i = 0; i < 26; i++) {
      const u = rnd(), h = Math.pow(u, 0.8);
      const w = (1 - h * 0.6) * 260 * s, r = (55 + 70 * rnd()) * s * (1 - h * 0.45);
      discs.push([x + (rnd() - 0.5) * w, y - h * 380 * s, r]);
    }
    for (let i = 0; i < 9; i++) discs.push([x + (i / 8 - 0.5) * 420 * s, y + 10 * s, (50 + 20 * rnd()) * s]);
    const P = new ctx.env.Path2D();
    for (const [cx, cy, r] of discs) { P.moveTo(cx + r, cy); P.arc(cx, cy, r, 0, TAU); }
    f.fillStyle = lit; f.fill(P);
    f.save(); f.clip(P);
    // the shadow side: the same cloud shifted up and right, cut away from a shadow fill
    f.fillStyle = shade; f.fillRect(x - 600 * s, y - 520 * s, 1200 * s, 700 * s);
    f.translate(26 * s, -34 * s); f.fillStyle = lit; f.fill(P);
    f.restore();
    f.fillStyle = shade;
    f.fillRect(x - 260 * s, y + 6 * s, 520 * s, 70 * s);
  }

  // ---------- popart ----------
  // Every colour is printed as the nearest thing a pop-art press could print: a solid ink, or dots of one ink on
  // the paper or on yellow. Dots are all one size, as a Ben-Day screen prints them.
  const POP_POST = COMMON + `
void main() {
  vec2 p = px();
  vec3 c = S(p);
  const vec3 W = vec3(.97, .95, .88), Y = vec3(1., .84, .1), R = vec3(.88, .1, .13), B = vec3(.12, .36, .76), K = vec3(.04, .035, .04),
    G = vec3(.1, .6, .32);
  vec3 base[16] = vec3[16](W, Y, R, B, K, G, W, W, Y, Y, R, Y, B, W, G, W);
  vec3 dot_[16] = vec3[16](W, Y, R, B, K, G, R, B, B, R, K, K, K, G, K, B);
  float cov[16] = float[16](0., 0., 0., 0., 0., 0., .3, .3, .45, .45, .4, .35, .4, .35, .4, .55);
  int best = 0;
  float bd = 1e9;
  for (int i = 0; i < 16; i++) {
    vec3 e = c - mix(base[i], dot_[i], cov[i]);
    float d = dot(e * e, vec3(.3, .59, .11));
    if (d < bd) { bd = d; best = i; }
  }
  vec3 col = mix(base[best], dot_[best], benday(p, cov[best], 15. * k));
  float ink = isInk(c) ? 1. : outline(p, 3.6 * k, .14);
  col = mix(col, K, ink);
  col *= .96 + .06 * paper(p, 1.2);
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'popart', title: 'Pop-art panel', family: 'comics',
    defaults: { sfx: 'HUSH!' },
    post: POP_POST,
    paint: {
      ink: INK, line: 7,
      // skin prints as dots, red on the paper for light skin and black on yellow for brown, so a face never goes
      // black or melts into an orange sun behind it
      fill(c, i) {
        if (i.kind !== 'skin' || !/^#[0-9a-f]{6}$/i.test(c)) return c;
        const [r, g, b] = Restyle.hex(c);
        return (0.3 * r + 0.59 * g + 0.11 * b) / 255 > 0.6 ? '#f2b8a4' : '#a08a20';
      },
    },
    dress(g, t, o, ctx) {
      const { S, W } = ctx, text = (o.caption || o.title || '').toUpperCase();
      g.save();
      // the caption box, lettered by hand in the top left
      g.font = ctx.font(30, LETTERING, 'bold');
      const lines = wrap(g, text, 520 * S), bh = (lines.length * 38 + 34) * S;
      g.fillStyle = '#ffe23d'; g.fillRect(36 * S, 36 * S, 580 * S, bh);
      g.lineWidth = 6 * S; g.strokeStyle = '#0a0809'; g.strokeRect(36 * S, 36 * S, 580 * S, bh);
      g.fillStyle = '#0a0809'; g.textBaseline = 'top';
      lines.forEach((l, i) => g.fillText(l, 60 * S, (54 + i * 38) * S));
      // the sound burst, up and to the right of the figure
      const bx = W - 330 * S, by = 230 * S;
      const P = burst(ctx, bx, by, 170 * S, 14, 0.62, Restyle.rng(7), 0.2);
      g.fillStyle = '#fffaf0'; g.fill(P);
      g.lineWidth = 7 * S; g.lineJoin = 'miter'; g.stroke(P);
      g.translate(bx, by); g.rotate(-0.12);
      g.font = ctx.font(110, 'Impact, "Arial Black", sans-serif', 'bold');
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 12 * S; g.strokeStyle = '#0a0809'; g.strokeText(o.sfx, 0, 0);
      g.fillStyle = '#e01b22'; g.fillText(o.sfx, 0, 0);
      g.restore();
      // the panel's own border
      g.save(); g.lineWidth = 14 * S; g.strokeStyle = '#0a0809'; g.strokeRect(0, 0, ctx.W, ctx.H); g.restore();
    },
  });

  // ---------- comic3d ----------
  // Flat colour printed a little off register, each ink plate shifted its own way and more so away from the
  // subject, as a printed comic shows depth. Where a gradient or a shadow would be, there are dots of a darker ink
  // instead, and hatching in the deepest shadows, all under black outlines.
  const C3_POST = COMMON + `
// colour in bands, the gradient between the bands made up in dots of the band's darker ink
vec3 printed(vec2 p, vec3 c, float shade) {
  float l = max(luma(c), .001), n = 4., lq = ceil(l * n) / n;
  vec3 q = clamp(c * lq / l, 0., 1.);
  float v = clamp((1. - l / lq) / .45 + shade, 0., 1.);
  return mix(q, q * vec3(.5, .48, .6), halftone(p, v, 8. * k, .2618));
}
void main() {
  vec2 p = px();
  float far = 1. - blurSubject(p, 30. * k);
  float m = (1.5 + 4.5 * far) * k;
  // each plate off register its own way: cyan carries red, magenta green and yellow blue
  float sh = crescent(p, 10. * k) * .55;
  vec3 c = S(p);
  vec3 col = vec3(printed(p, S(p + vec2(m, -.6 * m)), sh).r, printed(p, S(p + vec2(-.8 * m, .5 * m)), sh).g, printed(p, S(p + vec2(.2 * m, .9 * m)), sh).b);
  float l = luma(c) * (1. - .5 * crescent(p, 10. * k));
  // the key plate: hatching across the shadows, crossed in the deepest, and the outlines
  vec2 h = rot2(p, .785398) / (6. * k);
  float hatch = (l < .2 || crescent(p, 10. * k) > .5) ? 1. - smoothstep(.1, .26, abs(fract(h.y) - .5)) : 0.;
  if (l < .11) hatch = max(hatch, 1. - smoothstep(.1, .26, abs(fract(h.x) - .5)));
  float ink = isInk(c) ? 1. : outline(p, 1.8 * k, .14);
  col = mix(col, vec3(.06, .05, .07), max(ink, hatch * .8));
  col *= .97 + .05 * paper(p, 1.);
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'comic3d', title: 'Printed 3D comic', family: 'comics',
    post: C3_POST,
    paint: { ink: INK, line: 4 },
  });

  // ---------- manga ----------
  // Greys become screentone: the light ones fine dots and the dark ones heavy, the darkest solid black. Focus lines
  // gather on the subject from the light parts of the frame, and the panel sits on a white page with its sound
  // lettered by hand.
  const MANGA_POST = COMMON + `
uniform vec2 focus;
void main() {
  vec2 p = px();
  vec3 c = S(p);
  float l = luma(c) * (1. - .5 * crescent(p, 7. * k));
  float v = 1. - l, cell = 6.5 * k, ink = 0.;
  // flat tones snap to a sheet of screentone, and gradients fall through the sizes as a gradation tone does
  if (v > .8) ink = 1.;
  else if (v > .26) ink = halftone(p, (v - .26) / .54 * .66 + .05, cell, .785398);
  float edge = isInk(c) ? 1. : outline(p, 1.7 * k, .12);
  // focus lines over the light background, tapering in from the frame's edge toward the subject
  vec2 d = p - focus;
  float r = length(d), a = atan(d.y, d.x), n = 300., id = floor(a / TAU * n + .5), fa = a / TAU * n - id;
  float h1 = h21(vec2(id, 3.)), h2 = h21(vec2(id, 9.)), on = step(.35, h21(vec2(id, 5.)));
  float r0 = (.34 + .3 * h1) * res.y;
  float wpx = (.8 + 2.6 * h2) * k * smoothstep(r0, r0 + .3 * res.y, r);
  float lineSp = on * (1. - smoothstep(wpx * .5 - .7, wpx * .5 + .7, abs(fa) * TAU / n * r));
  lineSp *= step(.6, l) * (1. - smoothstep(.0, .05, blurSubject(p, 40. * k)));
  ink = max(max(ink, edge), lineSp);
  vec3 col = mix(vec3(.975, .97, .955), vec3(.05, .045, .05), ink);
  o = vec4(col, 1.);
}`;
  function mangaBox(ctx) {
    const { W, H, S } = ctx, m = 30 * S;
    return [m, m, W - 2 * m, H - 2 * m];
  }
  Restyle.add({
    name: 'manga', title: 'Manga', family: 'comics',
    defaults: { sfx: 'シーン' },
    post: MANGA_POST,
    uniforms: (o, t, ctx) => ({ focus: o.focus || [ctx.W / 2, ctx.H / 2] }),
    paint: {
      ink: INK, line: 4.5,
      // figures are drawn on white and toned: light skin white and brown skin a light tone, clothes in three values
      fill(c, i) {
        if (!/^#[0-9a-f]{6}$/i.test(c)) return c;
        const [r, g, b] = Restyle.hex(c), l = (0.3 * r + 0.59 * g + 0.11 * b) / 255;
        if (i.kind === 'skin') return l > 0.6 ? '#f6f6f6' : '#c4c4c4';
        if (i.kind === 'hair') return '#1a1a1a';
        return l > 0.55 ? '#f6f6f6' : l > 0.3 ? '#a8a8a8' : l > 0.15 ? '#6e6e6e' : '#1a1a1a';
      },
    },
    box: mangaBox,
    under(g, t, o, ctx) { g.fillStyle = '#f9f8f4'; g.fillRect(0, 0, ctx.W, ctx.H); },
    dress(g, t, o, ctx) {
      const { S } = ctx, [x, y, w, h] = mangaBox(ctx);
      g.save();
      g.lineWidth = 7 * S; g.strokeStyle = '#0c0b0c'; g.strokeRect(x, y, w, h);
      // the sound, lettered down the right of the panel, leaning and outlined in white
      g.translate(x + w - 170 * S, y + 120 * S); g.rotate(0.12); g.transform(1, 0, -0.15, 1, 0, 0);
      g.font = ctx.font(132, '"Hiragino Sans", "Hiragino Kaku Gothic ProN", sans-serif', '900');
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      [...o.sfx].forEach((ch, i) => {
        const cy = i * 118 * S, sx = 1 + 0.08 * Math.sin(i * 2.1);
        g.save(); g.translate(Math.sin(i * 1.7) * 10 * S, cy); g.scale(sx, 1);
        g.lineWidth = 22 * S; g.strokeStyle = '#f9f8f4'; g.strokeText(ch, 0, 0);
        g.fillStyle = '#0c0b0c'; g.fillText(ch, 0, 0);
        g.restore();
      });
      g.restore();
    },
  });

  // ---------- ligne ----------
  // Flat colour in a few bands of brightness, brightened toward the clean colours of the albums, and one fine,
  // even black outline round every shape.
  const LIGNE_POST = COMMON + `
void main() {
  vec2 p = px();
  vec3 c = S(p);
  vec3 col = bands(saturation(c, 1.12), 5.);
  col = mix(col, vec3(1.), .1);
  float ink = isInk(c) ? 1. : outline(p, 1.5 * k, .1);
  col = mix(col, vec3(.04, .035, .04), ink);
  col *= .985 + .02 * paper(p, 1.);
  o = vec4(col, 1.);
}`;
  Restyle.add({ name: 'ligne', title: 'Ligne claire', family: 'comics', post: LIGNE_POST, paint: { ink: INK, line: 3 } });

  // ---------- cel ----------
  // The figure is cel-shaded: each part flat, with a hard shadow shape in a cool tone on its side away from the
  // light, and coloured line rather than black. The world is a painted background, saturated, its sky deep.
  const CEL_POST = COMMON + `
void main() {
  vec2 p = px();
  vec3 c = S(p);
  vec3 col = saturation(c, 1.25);
  float sh = crescent(p, 13. * k);
  // shadows go cool and a little purple, as a cel painter's shadow colour does
  col = mix(col, col * vec3(.62, .62, .82), sh);
  // the subject's line is the darker of its own colour, the background's is softer
  float sub = subject(p);
  float ink = isInk(c) ? 1. : outline(p, (sub > .5 ? 1.3 : .9) * k, .14);
  vec3 lc = mix(col * vec3(.3, .25, .4), vec3(.12, .08, .16), sub);
  col = mix(col, lc, ink * (sub > .5 ? 1. : .55));
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'cel', title: 'Anime cel', family: 'comics',
    post: CEL_POST,
    paint: { ink: '#1a1024', line: 2.4 },
    backdrop(f, t, o, ctx, m) {
      const { W, H, S } = ctx, hor = o.horizon ?? H * 0.67, floor = o.floor ?? H * 0.84;
      const sky = f.createLinearGradient(0, 0, 0, hor);
      sky.addColorStop(0, '#0b4fd6'); sky.addColorStop(0.55, '#2c8af0'); sky.addColorStop(1, '#a9e2ff');
      f.fillStyle = sky; f.fillRect(0, 0, W, hor + 2);
      // the sun, white hot with a halo, behind the figure
      const [sx, sy, sr] = o.sun || [W / 2, H * 0.4, 200 * S];
      const glow = f.createRadialGradient(sx, sy, sr * 0.6, sx, sy, sr * 1.9);
      glow.addColorStop(0, 'rgba(255,253,235,0.9)'); glow.addColorStop(1, 'rgba(255,253,235,0)');
      f.fillStyle = glow; f.fillRect(sx - sr * 2, sy - sr * 2, sr * 4, sr * 4);
      f.fillStyle = '#fffdf2'; f.beginPath(); f.arc(sx, sy, sr * 0.72, 0, TAU); f.fill();
      if (m) { m.light.beginPath(); m.light.arc(sx, sy, sr * 0.72, 0, TAU); m.light.fill(); m.heat.beginPath(); m.heat.arc(sx, sy, sr * 0.72, 0, TAU); m.heat.fill(); }
      // towering cumulus either side, drifting
      const dx = t * 6 * S;
      cumulus(f, ctx, 330 * S + dx, hor - 20 * S, 1.25 * S, '#ffffff', '#b9c6ea', 3);
      cumulus(f, ctx, 1600 * S + dx * 0.7, hor - 40 * S, 1.05 * S, '#ffffff', '#b9c6ea', 9);
      // blue far hills, then two greens, each with its shadow band
      const ridge = (y0, amp, col, ph, f2) => {
        const pts = [[0, H]];
        for (let x = 0; x <= 1920; x += 40) pts.push([x * S, y0 - amp * S * (0.5 + 0.5 * Math.sin(x / 300 * f2 + ph))]);
        pts.push([W, H]);
        f.fillStyle = col; f.fill(ctx.curve(pts, false));
      };
      ridge(hor, 60, '#6f9fd8', 0.3, 0.9);
      ridge(hor + 30 * S, 40, '#4fbf4a', 1.7, 1.3);
      ridge(hor + 70 * S, 24, '#35a03c', 0.6, 1.9);
      f.fillStyle = '#7fd05a'; f.fillRect(0, floor - 40 * S, W, H);
      f.fillStyle = '#5fb84a'; f.fillRect(0, floor + 40 * S, W, H);
      // a wooden utility pole with its wires, the town's edge
      const px0 = 1560 * S;
      f.fillStyle = '#2b3550'; f.fillRect(px0, 160 * S, 18 * S, floor - 120 * S);
      f.fillRect(px0 - 70 * S, 210 * S, 160 * S, 10 * S); f.fillRect(px0 - 50 * S, 260 * S, 120 * S, 9 * S);
      f.strokeStyle = '#2b3550'; f.lineWidth = 3 * S;
      for (const [y0, sag] of [[214, 60], [264, 70], [236, 50]]) {
        f.beginPath(); f.moveTo(0, (y0 + 90) * S); f.quadraticCurveTo(px0 / 2, (y0 + 90 + sag) * S, px0 - 60 * S, y0 * S); f.stroke();
        f.beginPath(); f.moveTo(px0 + 80 * S, y0 * S); f.quadraticCurveTo(px0 + 260 * S, (y0 + sag * 0.6) * S, W, (y0 + 20) * S); f.stroke();
      }
    },
  });

  // ---------- sitcom ----------
  // Bright, candy colour in two or three flat values, and one bold, even black outline round everything.
  const SITCOM_POST = COMMON + `
void main() {
  vec2 p = px();
  vec3 c = S(p);
  vec3 col = bands(saturation(c, 1.45), 3.);
  col = mix(col, vec3(1.), .06);
  float ink = isInk(c) ? 1. : outline(p, 2.6 * k, .12);
  col = mix(col, vec3(.03, .03, .03), ink);
  o = vec4(col, 1.);
}`;
  Restyle.add({ name: 'sitcom', title: 'Sitcom animation', family: 'comics', post: SITCOM_POST, paint: { ink: INK, line: 5.2 } });

  // ---------- lineless ----------
  // No lines. Every shape is one flat colour in a few values, graded toward cool shadows and warm lights, and
  // everything that stands up carries a hard shadow shape on its side away from the light. A faint painted grain
  // keeps the flat colour from going digital.
  const LINELESS_POST = COMMON + `
// a hard shadow on any shape but the sky, where the next shape away from the light starts within d px
float cast_(vec2 p, vec3 c, float d) {
  float s = 0.;
  for (int i = 0; i < 3; i++) {
    vec3 e = S(p - LDIR * (d + float(i) * 1.5 - 1.5));
    s += (length(e - c) > .2 && !isInk(e)) ? 1. : 0.;
  }
  return s / 3.;
}
void main() {
  vec2 p = px();
  vec3 c = S(p);
  // the paint's thin outlines are lost into the colour beside them
  if (isInk(c)) { vec3 s = S(p + vec2(4. * k, 0.)); c = isInk(s) ? S(p - vec2(4. * k, 0.)) : s; }
  vec3 col = bands(saturation(c, .85), 2.6);
  // a cool shadow and warm light grade, the values grouped hard
  float l = luma(col);
  col = mix(col * vec3(.72, .78, 1.05), col * vec3(1.08, 1., .86), smoothstep(.3, .6, l));
  float sky = clamp((c.b - max(c.r, c.g)) * 4., 0., 1.);
  float sh = max(crescent(p, 22. * k), cast_(p, c, 16. * k) * (1. - sky) * (1. - glowing(p)));
  col = mix(col, col * vec3(.34, .3, .46), sh);
  col *= 1. + .06 * (fbm(p * .008) - .5) + .03 * (noise(p * .45) - .5);
  o = vec4(col, 1.);
}`;
  Restyle.add({ name: 'lineless', title: 'Lineless graphic', family: 'comics', post: LINELESS_POST, paint: { ink: INK, line: 0 } });

  // ---------- wobble ----------
  // The world leans out of true. Colour is snapped to clashing mustard, purple, teal and the rest, and printed a
  // little off its lines, which are drawn twice and redrawn eight times a second, so they boil.
  const WOBBLE = ['#d9a51f', '#6a3c9e', '#1f9e96', '#e8662b', '#e86fa3', '#9cc43a', '#f4e8c6', '#7a4a22', '#3c58b8', '#2a1b3d', '#c7313a', '#8fd0c8'];
  const WOBBLE_POST = COMMON + `
vec2 crook(vec2 p) { return p + 16. * k * (vec2(fbm(p * .0014), fbm(p * .0014 + 9.3)) - .5) * 2.; }
vec2 jit(vec2 p, float s) {
  float b = floor(t * 8.);
  return p + 3.2 * k * (vec2(noise(p * .018 + s + b * 3.1), noise(p * .018 + s + 5.7 + b * 2.3)) - .5) * 2.;
}
float lineAt(vec2 q, float w) { return isInk(S(q)) ? 1. : outline(q, w, .12); }
void main() {
  vec2 p = px(), q = crook(p);
  // the fill slips off its line, and paint ink under it takes the colour beside it
  vec2 fq = q + vec2(10., 7.) * k;
  vec3 c = S(fq);
  for (int i = 0; i < 4; i++) { if (!isInk(c)) break; c = S(fq + vec2(float(i) * 3. + 3., 0.) * k); }
  vec3 col = nearest(saturation(c, 1.3));
  col *= .97 + .05 * paper(p, 1.5);
  float ink = max(lineAt(jit(q, 0.), 1.4 * k), .85 * lineAt(jit(q, 7.) + vec2(2.5, -2.) * k, 1. * k));
  col = mix(col, vec3(.14, .07, .16), ink);
  o = vec4(col, 1.);
}`;
  Restyle.add({ name: 'wobble', title: 'Wobbly line cartoon', family: 'comics', palette: WOBBLE, post: WOBBLE_POST, paint: { ink: INK, line: 2.6, shade: 0.3, dark: '#2a1b3d' } });

  // ---------- rubberhose ----------
  // The cartoon is painted in a few flat greys and inked, then shown on old film: 24 frames a second, each with its
  // own grain, flicker, dust and scratches, the picture weaving in the gate, the gate's corners rounded and dark.
  const RUBBER_POST = COMMON + `
uniform float sepia, iris;
uniform vec2 focus;
void main() {
  float fr = floor(t * 24.);
  vec2 weave = (vec2(noise(vec2(fr * .37, 1.)), noise(vec2(fr * .41, 7.))) - .5) * 5. * k;
  vec2 p = px() + weave;
  vec3 c = S(p);
  float l = luma(c);
  float v = l > .74 ? .95 : l > .52 ? .72 : l > .33 ? .46 : l > .16 ? .22 : .06;
  float ink = isInk(c) ? 1. : outline(p, 2.2 * k, .12);
  v = mix(v, .05, ink);
  // the film: grain, a flicker of the lamp, dust and hair, and a scratch or two running down the reel
  v += (hash(floor(px() * .7) * vec2(.0731, .1173) + fr * 1.37) - .5) * .13;
  v *= 1. + (hash(vec2(fr, 3.3)) - .5) * .1;
  vec4 dc = cells(px() + fr * 311., 70. * k, 1.);
  float dh = h21(floor(dc.xy) + fr * 7.7);
  if (dh > .97 && dc.z < (1.2 + 2.5 * h21(dc.xy + 3.)) * k) v = dh > .985 ? .03 : .97;
  for (int i = 0; i < 2; i++) {
    float seg = floor(fr / 9.) + float(i) * 17.;
    float sx = h21(vec2(seg, 1.)) * res.x + (h21(vec2(fr, float(i))) - .5) * 6. * k;
    float on = step(.45, h21(vec2(seg, 2.)));
    v = mix(v, .97, on * (1. - smoothstep(.4, 1.3, abs(px().x - sx) / k)) * (.4 + .6 * noise(vec2(px().y * .02, seg))));
  }
  // the gate: dark rounded corners and a heavy vignette
  vec2 q = px() / res - .5;
  vec2 b = abs(q) - vec2(.47, .45);
  float gate = length(max(b, 0.)) + min(max(b.x, b.y), 0.) - .035;
  v *= 1. - smoothstep(-.01, .005, gate);
  v *= vignette(px(), .9);
  // the iris closing on the subject, as a short opens and ends
  float ir = mix(1.25, 0., iris) * length(res) * .5;
  v *= 1. - smoothstep(ir - 1.5 * k, ir + 1.5 * k, length(px() - focus));
  vec3 tone = mix(vec3(.96, .95, .92), vec3(1., .86, .62), sepia);
  vec3 col = v * tone;
  col = mix(col, col * vec3(1.02, .98, .9), sepia * (1. - v));
  o = vec4(col, 1.);
}`;
  // a pie-cut eye: a tall white oval, outlined, round a black pupil with a wedge cut out of it
  function pieEye(g, pts, pupil, lid, k) {
    const cx = (pts[0][0] + pts[2][0]) / 2, cy = (pts[1][1] + pts[3][1]) / 2;
    const w = Math.hypot(pts[2][0] - pts[0][0], pts[2][1] - pts[0][1]), a = Math.atan2(pts[2][1] - pts[0][1], pts[2][0] - pts[0][0]);
    g.save();
    g.translate(cx, cy - w * 0.12); g.rotate(a);
    const rx = w * 0.36, ry = w * 0.62;
    g.lineWidth = Math.max(0.55, 2.4 / k);
    g.strokeStyle = INK;
    if (lid > 0.5) {
      g.beginPath(); g.ellipse(0, ry * 0.2, rx, ry * 0.45, 0, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
      g.restore();
      return;
    }
    g.fillStyle = '#f4f1ea'; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU); g.fill(); g.stroke();
    const px = rx * 0.32, py = ry * 0.14, pr = rx * 0.62, pq = ry * 0.6;
    g.fillStyle = INK; g.beginPath(); g.ellipse(px, py, pr, pq, 0, 0, TAU); g.fill();
    // the wedge, a slice of light cut from the pupil's upper right
    g.fillStyle = '#f4f1ea';
    g.beginPath(); g.moveTo(px, py); g.ellipse(px, py, pr * 1.02, pq * 1.02, 0, -0.95, -0.35); g.closePath(); g.fill();
    g.restore();
  }
  Restyle.add({
    name: 'rubberhose', title: '1930s rubber-hose cartoon', family: 'comics',
    // sepia tints the film brown, and iris closes a black circle on the focus, 0 open to 1 shut
    defaults: { sepia: 0, iris: 0 },
    post: RUBBER_POST,
    uniforms: (o, t, ctx) => ({ sepia: o.sepia ? 1 : 0, iris: o.iris, focus: o.focus || [ctx.W / 2, ctx.H / 2] }),
    paint: {
      ink: INK, line: 4.4,
      // pale faces and hands on black and grey bodies, as the cartoons of the time were inked
      fill(c, i) {
        if (i.kind === 'skin') return '#efe9dc';
        if (!/^#[0-9a-f]{6}$/i.test(c)) return c;
        const [r, g, b] = Restyle.hex(c), l = (0.3 * r + 0.59 * g + 0.11 * b) / 255;
        return l > 0.55 ? '#e2dccf' : l > 0.32 ? '#8d8880' : '#1b1819';
      },
      eye: pieEye,
    },
  });

  // ---------- darkdeco ----------
  // The page is black and everything on it is painted on, so the light is what's painted and the rest stays black.
  // Blue skies go to blood red, warm colours stay, and greens, greys and whites sink toward the black. The subject
  // is a black shape with a rim of light on its lit side, and the paint shows its brush in the lights.
  const DECO_POST = COMMON + `
void main() {
  vec2 p = px();
  // brushed: the colour dragged sideways in short strokes
  vec2 q = p + vec2((noise(vec2(p.y * .05, p.x * .002)) - .5) * 10. * k, 0.);
  vec3 c = S(q);
  float l = luma(c), sub = blurSubject(p, 1.5 * k);
  // blue sky turns to blood red, deepest at the top
  float blue = clamp((c.b - max(c.r, c.g)) * 8., 0., 1.);
  vec3 sky = mix(vec3(.42, .03, .03), vec3(.86, .2, .08), smoothstep(.35, .85, l));
  c = mix(c, sky, blue);
  // only warm colour is painted on: reds and oranges stay, and greens, greys and whites sink toward the black
  // paper, keeping a trace of their colour
  float val = max(max(c.r, c.g), c.b), warmth = clamp((c.r - max(c.g, c.b)) * 2.6, 0., 1.);
  float paint = max(smoothstep(.12, .6, val) * max(warmth, blue), glowing(p) * (1. - sub));
  vec3 dim = c * (.1 + .12 * smoothstep(.7, 1., l)) + vec3(.03, .008, .008);
  vec3 col = mix(dim, c * (.6 + .4 * paint), paint);
  // the subject is near black, and its lit edge is picked out in pale paint
  float rim = clamp(sub - blurSubject(p + LDIR * 5. * k, 1.5 * k), 0., 1.);
  col = mix(col, vec3(.03, .024, .026), smoothstep(.4, .6, sub));
  col = mix(col, vec3(.98, .7, .48), smoothstep(.25, .7, rim) * .75);
  // lights painted thick and warm, and hidden behind the subject
  col = mix(col, vec3(1., .86, .55), glowing(p) * .55 * (1. - sub));
  col *= .92 + .14 * noise(p * vec2(.008, .12)) * paint;
  col += .025 * (paper(p, 1.) - .5);
  o = vec4(max(col, 0.), 1.);
}`;
  // a stepped deco tower, x its middle and w its base width, h its height above the ground at gy
  function tower(f, ctx, m, x, gy, w, h, rnd, lit) {
    const S = ctx.S, steps = [[1, 0.62], [0.8, 0.78], [0.6, 0.9], [0.36, 1]];
    f.fillStyle = '#0c090a';
    let top = gy;
    for (const [ws, hs] of steps) { f.fillRect(x - w * ws / 2, gy - h * hs, w * ws, h * hs); top = gy - h * hs; }
    f.fillRect(x - 3 * S, top - h * 0.18, 6 * S, h * 0.18);
    // a few lit windows, warm
    for (let i = 0; i < lit; i++) {
      const u = rnd(), wy = gy - h * 0.6 * rnd() - 20 * S, wx = x + (u - 0.5) * w * 0.85;
      f.fillStyle = '#f0b44a'; f.fillRect(wx, wy, 5 * S, 8 * S);
      if (m) m.light.fillRect(wx, wy, 5 * S, 8 * S);
    }
  }
  Restyle.add({
    name: 'darkdeco', title: 'Dark deco', family: 'comics',
    post: DECO_POST,
    paint: { ink: '#000000', line: 0, fill: () => '#0d0a0b' },
    backdrop(f, t, o, ctx, m) {
      const { W, H, S } = ctx, hor = o.horizon ?? H * 0.67, floor = o.floor ?? H * 0.84;
      const sky = f.createLinearGradient(0, 0, 0, hor);
      sky.addColorStop(0, '#5a0606'); sky.addColorStop(0.45, '#9a1208'); sky.addColorStop(0.85, '#d0361a'); sky.addColorStop(1, '#ec7a3a');
      f.fillStyle = sky; f.fillRect(0, 0, W, hor + 2);
      // searchlights sweeping from behind the towers
      for (const [x0, a0, sp] of [[300, -1.9, 0.35], [1100, -1.25, -0.28], [1700, -1.6, 0.22]]) {
        const a = a0 + 0.22 * Math.sin(t * sp + x0), len = 1400 * S, sw = 0.05;
        const gx = x0 * S, gy = hor;
        const gr = f.createLinearGradient(gx, gy, gx + Math.cos(a) * len, gy + Math.sin(a) * len);
        gr.addColorStop(0, 'rgba(250,215,170,0.55)'); gr.addColorStop(1, 'rgba(250,215,170,0)');
        f.fillStyle = gr;
        f.beginPath(); f.moveTo(gx, gy); f.lineTo(gx + Math.cos(a - sw) * len, gy + Math.sin(a - sw) * len); f.lineTo(gx + Math.cos(a + sw) * len, gy + Math.sin(a + sw) * len); f.fill();
      }
      // a pale moon where the sun would be
      const [sx, sy, sr] = o.sun || [W / 2, H * 0.4, 200 * S];
      f.fillStyle = '#e8c9a0'; f.beginPath(); f.arc(sx, sy, sr * 0.8, 0, TAU); f.fill();
      if (m) { m.light.beginPath(); m.light.arc(sx, sy, sr * 0.8, 0, TAU); m.light.fill(); }
      // an airship crossing slowly
      const zx = ((t * 18) % 2600 - 300) * S, zy = 170 * S;
      f.fillStyle = '#0e0a0b';
      f.beginPath(); f.ellipse(zx, zy, 150 * S, 38 * S, 0, 0, TAU); f.fill();
      f.fill(ctx.path([[zx - 130 * S, zy], [zx - 190 * S, zy - 42 * S], [zx - 175 * S, zy], [zx - 190 * S, zy + 42 * S]]));
      f.fillRect(zx - 30 * S, zy + 34 * S, 60 * S, 14 * S);
      // the city, towers stepped back to spires, darkest nearest
      const rnd = Restyle.rng(11);
      for (const [x, w, h] of [[80, 150, 520], [260, 110, 640], [420, 170, 470], [600, 120, 700], [1280, 140, 600], [1450, 180, 760], [1660, 120, 540], [1830, 160, 660]]) tower(f, ctx, m, x * S, hor + 40 * S, w * S, h * S, rnd, 9);
      const street = f.createLinearGradient(0, hor, 0, H);
      street.addColorStop(0, '#2c0c08'); street.addColorStop(1, '#4a1a10');
      f.fillStyle = street; f.fillRect(0, hor + 30 * S, W, H);
      f.fillStyle = '#5e2414'; f.fillRect(0, floor - 4 * S, W, 8 * S);
    },
  });

  // ---------- cartoonbg ----------
  // Colour blocks flattened to a few values and dabbed with a sponge in lighter and darker paint, and line work laid
  // over them loosely, set off from the shapes it describes. The figure is a cel over it: clean colour, clean line.
  const CBG_POST = COMMON + `
void main() {
  vec2 p = px();
  vec3 c = S(p);
  float sub = subject(p);
  vec3 col = bands(saturation(c, .95), 4.);
  col = mix(col, col * vec3(1.04, .98, .9), .5);
  if (sub < .5) {
    // the sponge: blotchy dabs of a lighter and a darker shade of the block's colour
    float dab = fbm(p * .03 + 3.), dab2 = fbm(p * .05 + 17.);
    col *= 1. + .09 * smoothstep(.58, .68, dab) - .08 * smoothstep(.6, .72, dab2);
    // the line work is drawn loose, off register from the colour, and breaks now and then
    vec2 q = p + vec2(7., -5.) * k + 3. * k * (vec2(noise(p * .01), noise(p * .01 + 4.)) - .5);
    float ln = outline(q, 1.4 * k, .14) * smoothstep(.3, .45, noise(p * .012 + 9.));
    col = mix(col, vec3(.13, .09, .08), ln * .9);
  } else if (isInk(c)) col = vec3(.08, .06, .06);
  else col = mix(col, vec3(.08, .06, .06), outline(p, 1.6 * k, .14));
  o = vec4(col, 1.);
}`;
  Restyle.add({ name: 'cartoonbg', title: 'Limited-animation background', family: 'comics', post: CBG_POST, paint: { ink: INK, line: 3.2 } });

  // ---------- desert ----------
  // The world is painted with a dry brush, dragged sideways so the colour breaks up and a lighter coat shows
  // through its streaks. Its own world is the cartoon desert: pale sky, mesas in layers, spires and a long road.
  const DESERT_POST = COMMON + `
void main() {
  vec2 p = px();
  vec3 c = S(p);
  float sub = subject(p);
  vec3 col = bands(c, 6.);
  if (sub < .5) {
    // dry-brush streaks: long horizontal drags, broken where the brush ran dry
    float drag = noise(vec2(p.x * .004, p.y * .16)) * .6 + noise(vec2(p.x * .012, p.y * .45)) * .4;
    float dry = smoothstep(.55, .78, drag);
    col = mix(col * .93, mix(col, vec3(1., .96, .86), .3), dry);
    col *= 1. + .04 * (noise(p * vec2(.02, .6)) - .5);
  } else {
    col = isInk(c) ? vec3(.06, .04, .04) : mix(col, vec3(.06, .04, .04), outline(p, 1.6 * k, .14));
  }
  o = vec4(col, 1.);
}`;
  // a top-heavy rock spire: a thin neck rising to a wide cap, x its middle, gy its foot
  function spire(f, ctx, x, gy, h, w, c1, c2) {
    const S = ctx.S, P = ctx.curve([[x - w * 0.5, gy], [x - w * 0.22, gy - h * 0.35], [x - w * 0.16, gy - h * 0.62], [x - w * 0.62, gy - h * 0.82], [x - w * 0.5, gy - h],
      [x + w * 0.45, gy - h * 1.02], [x + w * 0.6, gy - h * 0.84], [x + w * 0.2, gy - h * 0.62], [x + w * 0.26, gy - h * 0.3], [x + w * 0.55, gy]], true);
    f.fillStyle = c1; f.fill(P);
    // the shadow side, a flat darker shape down its left
    f.save(); f.clip(P); f.fillStyle = c2; f.fillRect(x - w, gy - h * 1.1, w * 0.85, h * 1.2); f.restore();
  }
  Restyle.add({
    name: 'desert', title: 'Cartoon desert', family: 'comics',
    post: DESERT_POST,
    paint: { ink: INK, line: 3.4 },
    backdrop(f, t, o, ctx, m) {
      const { W, H, S } = ctx, hor = o.horizon ?? H * 0.67, floor = o.floor ?? H * 0.84;
      const sky = f.createLinearGradient(0, 0, 0, hor);
      sky.addColorStop(0, '#6cc1d6'); sky.addColorStop(0.6, '#bfe0d2'); sky.addColorStop(1, '#f6e6b4');
      f.fillStyle = sky; f.fillRect(0, 0, W, hor + 2);
      const [sx, sy, sr] = o.sun || [W / 2, H * 0.4, 200 * S];
      f.fillStyle = '#fff3c2'; f.beginPath(); f.arc(sx, sy, sr, 0, TAU); f.fill();
      if (m) for (const g of [m.light, m.heat]) { g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.fill(); }
      // mesas in layers, the far ones mauve, the near ones orange, flat-topped with a shadowed face
      const mesa = (x0, x1, top, base, c1, c2) => {
        const P = ctx.path([[x0, base], [x0 + 30 * S, top + 18 * S], [x0 + 60 * S, top], [x1 - 50 * S, top], [x1 - 20 * S, top + 24 * S], [x1, base]]);
        f.fillStyle = c1; f.fill(P);
        f.save(); f.clip(P); f.fillStyle = c2; f.fillRect(x1 - (x1 - x0) * 0.22, top - 10, W, H); f.restore();
      };
      mesa(-60 * S, 520 * S, hor - 150 * S, hor + 5, '#b98aa6', '#9a6f92');
      mesa(1240 * S, 2000 * S, hor - 190 * S, hor + 5, '#b98aa6', '#9a6f92');
      mesa(600 * S, 1050 * S, hor - 90 * S, hor + 5, '#c99a8e', '#ad7e7c');
      mesa(-100 * S, 380 * S, hor - 70 * S, hor + 20 * S, '#e0864a', '#c0653a');
      mesa(1500 * S, 2050 * S, hor - 100 * S, hor + 20 * S, '#e0864a', '#c0653a');
      // the ground, and a road running straight away to the horizon
      f.fillStyle = '#efc07a'; f.fillRect(0, hor, W, H);
      f.fillStyle = '#e2a865'; f.fillRect(0, floor + 30 * S, W, H);
      const vx = 1180 * S;
      f.fillStyle = '#c99a6a'; f.fill(ctx.path([[vx - 4 * S, hor], [vx + 4 * S, hor], [vx + 640 * S, H], [vx - 380 * S, H]]));
      f.strokeStyle = '#f7e6c4'; f.lineWidth = 5 * S; f.setLineDash([26 * S, 30 * S]);
      f.beginPath(); f.moveTo(vx, hor); f.lineTo(vx + 130 * S, H); f.stroke(); f.setLineDash([]);
      // top-heavy spires, one near and tall, one farther
      spire(f, ctx, 300 * S, floor + 10 * S, 520 * S, 170 * S, '#d8713e', '#a94f2e');
      spire(f, ctx, 1720 * S, hor + 60 * S, 330 * S, 120 * S, '#d98250', '#b25e3a');
      spire(f, ctx, 520 * S, hor + 30 * S, 190 * S, 70 * S, '#d98250', '#b25e3a');
      // a saguaro, and a few stones
      f.fillStyle = '#4f8a45';
      const cx = 1440 * S, cy = floor + 20 * S;
      f.fillRect(cx - 16 * S, cy - 230 * S, 32 * S, 230 * S);
      f.fillRect(cx - 70 * S, cy - 150 * S, 22 * S, 80 * S); f.fillRect(cx - 70 * S, cy - 92 * S, 60 * S, 20 * S);
      f.fillRect(cx + 46 * S, cy - 190 * S, 22 * S, 90 * S); f.fillRect(cx + 10 * S, cy - 118 * S, 58 * S, 20 * S);
      f.fillStyle = '#b27a4a';
      for (const [x, y, r] of [[700, 960, 18], [760, 1000, 10], [1900, 950, 14], [120, 1040, 22]]) { f.beginPath(); f.ellipse(x * S, y * S, r * 1.6 * S, r * S, 0, 0, TAU); f.fill(); }
    },
  });
});
