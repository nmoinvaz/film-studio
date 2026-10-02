// Restyle painting: styles of paint and brush on paper, silk and canvas.
//   watercolor     transparent washes that pool at their edges, bloom and granulate, on a sheet taped to a board
//   gouache        opaque, matte flat colour with soft edges and a chalky surface, as in a storybook
//   sumi           sumi-e ink wash, wet black to dry brush on empty paper, with a red seal, among misty peaks
//   impasto        thick oil paint laid in strokes that follow the forms, standing off the canvas in the light
//   vangogh        swirling dashes of ultramarine and chrome yellow outlined in blue, under a turning starry sky
//   pastel         powdery chalk strokes on toned paper, the paper's tooth breaking every stroke
//   pointillism    dots of pure, unmixed colour that mix in the eye, inside a painted border of dots
//   impressionism  quick broken brushstrokes of light, coloured shadows and no hard outlines
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('../restyle.js'));
  else factory(root.Restyle);
})(typeof self !== 'undefined' ? self : this, function (Restyle) {
  'use strict';
  const TAU = Math.PI * 2;

  // ---------- strokes ----------
  // The brush styles run in two passes. The first finds the way strokes run at each point, along the edges of the
  // forms, and where the frame is flat along a slow swirl. It stores the direction as a doubled angle, so strokes
  // pointing opposite ways agree. The second lays the strokes.
  const FLOW = `
uniform float flowR, swirl, swirlScale, baseAng, follow;
void main() {
  vec2 p = px();
  vec2 J = vec2(0.);
  float m = 0.;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * .785398;
    vec2 g = grad(p + vec2(cos(a), sin(a)) * flowR * .6, flowR * .5);
    J += vec2(g.x * g.x - g.y * g.y, 2. * g.x * g.y);
    m += dot(g, g);
  }
  // a stroke runs across the gradient, which turns the doubled angle half a turn
  J = -J;
  float sure = follow * smoothstep(.0004, .006, m / 8.) * (m > 0. ? length(J) / m : 0.);
  float na = baseAng + swirl * (fbm(p / (k * swirlScale) + seed) - .5) * TAU * 1.4;
  vec2 D = mix(vec2(cos(2. * na), sin(2. * na)), J / max(length(J), 1e-6), sure);
  D /= max(length(D), 1e-6);
  o = vec4(D * .5 + .5, sure, 1.);
}`;
  // Lays strokes over the flow in prev. stroke() finds the topmost stroke over p in one layer of strokes laid on a
  // jittered grid c px across. It gives the stroke's centre (xy) and where p lies across it (z, -1..1) and along it
  // (w, -1..1), or z = -9 when no stroke covers p, and in dw its direction (xy) and its half-width and half-length
  // in px (zw). len and wid are the half-length and half-width in cells, and jit turns each stroke off the flow.
  const STROKES = `
vec2 dirAt(vec2 q) {
  vec2 D = texture(prev, uvOf(q)).rg * 2. - 1.;
  float a = atan(D.y, D.x) * .5;
  return vec2(cos(a), sin(a));
}
vec4 stroke(vec2 p, float c, float len, float wid, float jit, float layer, out float id, out vec4 dw) {
  vec2 off = vec2(.37, .71) * layer, i0 = floor(p / c + off);
  float best = -1.;
  vec4 hit = vec4(0., 0., -9., 0.);
  dw = vec4(1., 0., 1., 1.);
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 ci = i0 + vec2(x, y), key = ci + layer * 101.;
    float h = h21(key);
    vec2 cc = (ci + .5 + (vec2(h21(key + 3.7), h21(key + 9.1)) - .5) * .9 - off) * c;
    vec2 r = p - cc;
    float L = len * c * (.7 + .6 * h21(key + 7.7)), W = wid * c * (.75 + .5 * h21(key + 2.2));
    if (dot(r, r) > (L + W) * (L + W) * 1.3) continue;
    vec2 d = rot2(dirAt(cc), (h21(key + 5.3) - .5) * jit);
    float u = dot(r, d), v = dot(r, vec2(-d.y, d.x));
    // the edge is ragged where the bristles splay
    float Wr = W * (1. + .22 * (noise(vec2(u / c * 4., h * 50.)) - .5));
    float e = length(vec2(max(abs(u) - L, 0.), v)) / Wr;
    if (e < 1. && h > best) { best = h; hit = vec4(cc, v / Wr, u / (L + W)); dw = vec4(d, Wr, L + W); }
  }
  id = best;
  return hit;
}
// how the light falls on a stroke of paint thick px deep, lit from the upper left, where 1 is flat paint. Across
// the stroke the paint is flat on top and drops at its sides, with a ridge pushed up along each edge and fine
// grooves left by the bristles. Along it, there is a heavier lip where the brush lifted off.
float relief(vec4 hit, vec4 dw, float id, float thick) {
  float x = clamp(hit.z, -1., 1.), ax = abs(x), y = hit.w;
  float ridge = .3 * exp(-pow((ax - .8) / .12, 2.));
  float dx = -4. * x * x * x + sign(x) * ridge * -2. * (ax - .8) / .0144 + .45 * cos(x * 19. + id * 40.) + .3 * cos(x * 41. + id * 17.);
  float lip = .6 * exp(-pow((y - .72) / .16, 2.)), dy = lip * -2. * (y - .72) / .0256;
  vec2 d = dw.xy, nrm = vec2(-d.y, d.x);
  vec2 n2 = -dx * thick / dw.z * nrm - dy * thick / dw.w * d;
  vec3 n = normalize(vec3(n2, 1.)), L = normalize(vec3(-.55, -.65, .9));
  return dot(n, L) / L.z;
}
// keeps a figure's small features, its eyes, mouth and the line of a sleeve, where a broad stroke would paint over
// them: inside the subject, the frame's own colour shows wherever the stroke's colour is wrong for it
vec3 keep(vec2 p, vec3 c, float amt) {
  vec3 sc = blur(p, 1. * k);
  return mix(c, sc, smoothstep(.1, .3, length(sc - c)) * amt * subject(p));
}
float weave(vec2 p) {
  vec2 q = p / (3.2 * k);
  return .5 + .25 * sin(q.x * 3.1416) * sin(q.y * 3.1416 + 1.5708 * step(.5, fract(q.x * .5))) + .25 * (noise(q * .7) - .5);
}`;
  function flow(o, ctx) { return { flowR: o.flowR * ctx.S, swirl: o.swirl, swirlScale: o.swirlScale, baseAng: o.baseAng, follow: o.follow ?? 1 }; }

  // ---------- watercolor ----------
  // The sheet lies on a drawing board and the painting fades out irregularly before the sheet's edge, so the
  // scene is fitted into the painted area. Each colour is a transparent wash over warm paper, diluted, pooled
  // darker where it meets another wash, bloomed where wetter paint pushed it outward, and settled into the
  // paper's valleys. A pencil underdrawing shows faintly through the washes.
  const WATERCOLOR = `
uniform vec4 sheet, art;
vec3 wash(vec3 c, float dens) { return pow(max(c, vec3(.015)), vec3(dens)); }
void main() {
  vec2 p = px();
  vec3 paperC = vec3(.965, .952, .915) * (.955 + .06 * paper(p, 2.6));
  // the board round the sheet, with the sheet's shadow on it
  vec2 sd = max(sheet.xy - p, p - sheet.xy - sheet.zw);
  float outS = max(sd.x, sd.y);
  if (outS > 0.) {
    vec2 sh = max(sheet.xy + vec2(6., 8.) * k - p, p - sheet.xy - sheet.zw - vec2(6., 8.) * k);
    float shadow = smoothstep(14. * k, -4. * k, max(sh.x, sh.y));
    vec3 board = vec3(.52, .47, .41) * (.9 + .12 * fbm(p * vec2(.002, .03) / k)) * (1. - .35 * shadow);
    o = vec4(board, 1.);
    return;
  }
  // where the painting stops: a wet, wandering edge some way inside the sheet
  vec2 uv = (p - art.xy) / art.zw, q = uv * res;
  float inEdge = min(min(uv.x, 1. - uv.x) * art.z, min(uv.y, 1. - uv.y) * art.w);
  float wander = (fbm(p * .006 / k + 3.) - .5) * 60. * k - 24. * k + (noise(p * .05 / k) - .5) * 10. * k;
  float painted = smoothstep(-2. * k, 2. * k, inEdge + wander);
  // the brush's wobble, so washes never quite follow the drawing
  vec2 wob = (vec2(fbm(q * .007 / k), fbm(q * .007 / k + 7.)) - .5) * 16. * k;
  vec3 c = blur(q + wob, 2.5 * k);
  // pigment pools where a wash meets another or the paper
  float pool = (1. - inside(q + wob, 10. * k)) * .55;
  // blooms: in a few places, backruns with a hard, darker rim and a paler middle
  float bm = smoothstep(.56, .7, fbm(q * .0011 / k + 2.));
  float b = fbm(q * .0065 / k + 11.);
  float inB = smoothstep(.6, .62, b) * bm, rimB = (smoothstep(.575, .6, b) - smoothstep(.6, .62, b)) * bm;
  // granulation: pigment settling into the paper's valleys, most in the deeper washes
  float pap = paper(p, 2.6);
  float gran = (noise(p * .3 / k) - .5) * .7 + (.5 - pap) * .9;
  float deep = smoothstep(.05, .5, 1. - luma(c));
  float dens = .78 * (1. + pool + .35 * rimB - .2 * inB) * (1. + gran * .4 * deep);
  // a second glaze laid over the darks, a little offset from the first
  vec3 c2 = blur(q - wob * .6 + vec2(3., -2.) * k, 4. * k);
  float glaze = smoothstep(.45, .8, 1. - luma(c2)) * .35;
  vec3 col = paperC * wash(c, dens) * mix(vec3(1.), wash(c2, .5), glaze);
  // the wash fades into the paper toward the painting's edge
  float fade = smoothstep(0., 60. * k, inEdge + wander);
  col = mix(paperC, col, painted * mix(.55, 1., fade));
  // the pencil underdrawing, faint and broken
  float pen = smoothstep(.25, .7, edges(q, 1.3 * k)) * smoothstep(.3, .6, noise(p * .08 / k));
  col = mix(col, vec3(.42, .41, .43), pen * .28 * (.4 + .6 * painted));
  o = vec4(col, 1.);
}`;
  function wcRects(ctx) {
    const { W, H, S } = ctx;
    const sm = 40 * S, am = 92 * S;
    return { sheet: [sm, sm, W - 2 * sm, H - 2 * sm], art: [am, am * 0.9, W - 2 * am, H - 1.8 * am] };
  }
  // a strip of masking tape across a corner of the sheet, its ends torn
  function tape(g, ctx, x, y, a, len, seed) {
    const { S } = ctx, R = Restyle.rng(seed), w = 46 * S, h = len * S;
    g.save();
    g.translate(x, y);
    g.rotate(a);
    const pts = [];
    for (let i = 0; i <= 8; i++) pts.push([-w / 2 + (w * i) / 8, -h / 2 + (R() - 0.5) * 7 * S]);
    for (let i = 8; i >= 0; i--) pts.push([-w / 2 + (w * i) / 8, h / 2 + (R() - 0.5) * 7 * S]);
    const p = ctx.path(pts);
    g.shadowColor = 'rgba(40,30,20,0.25)'; g.shadowBlur = 5 * S; g.shadowOffsetY = 2 * S;
    g.fillStyle = 'rgba(232,219,184,0.92)';
    g.fill(p);
    g.shadowColor = 'transparent';
    g.globalAlpha = 0.12;
    g.fillStyle = '#6b5a3a';
    for (let i = 0; i < 40; i++) g.fillRect(-w / 2 + R() * w, -h / 2 + R() * h, 1.2 * S, 6 * S * R());
    g.restore();
  }
  Restyle.add({
    name: 'watercolor', title: 'Watercolour', family: 'painting',
    post: WATERCOLOR,
    paint: { line: 0, shade: 0.22, dark: '#3a3550' },
    uniforms(o, t, ctx) { const r = wcRects(ctx); return { sheet: r.sheet, art: r.art }; },
    dress(g, t, o, ctx) {
      const [x, y, w, h] = wcRects(ctx).sheet;
      tape(g, ctx, x + 10 * ctx.S, y + 10 * ctx.S, -Math.PI / 4, 150, 1);
      tape(g, ctx, x + w - 10 * ctx.S, y + 10 * ctx.S, Math.PI / 4, 150, 2);
      tape(g, ctx, x + 10 * ctx.S, y + h - 10 * ctx.S, Math.PI / 4, 150, 3);
      tape(g, ctx, x + w - 10 * ctx.S, y + h - 10 * ctx.S, -Math.PI / 4, 150, 4);
    },
  });

  // ---------- gouache ----------
  // Opaque paint laid flat. Shapes keep their colour, but their edges soften and wander and break into dry brush
  // over the paper's tooth. Each patch of brushwork is a touch lighter or darker than the next and streaked along
  // its length, and the colour dries matte and a little chalky.
  const GOUACHE = STROKES + `
void main() {
  vec2 p = px();
  vec2 wob = (vec2(noise(p * .04 / k), noise(p * .04 / k + 4.)) - .5) * 5. * k;
  vec3 c = S(p + wob);
  float e = edges(p + wob, 3. * k);
  c = mix(c, blur(p + wob, 4. * k), .45 * e);
  // dry brush: at an edge, each side's colour reaches over the other in broken drags
  float tooth = paper(p, 1.3);
  vec2 g = grad(p, 3. * k), gd = g / max(length(g), 1e-4);
  vec3 c2 = S(p + wob + gd * 5. * k * (noise(p * .2 / k) - .3));
  c = mix(c, c2, step(.5, tooth + (noise(vec2(dot(p, gd), dot(p, vec2(-gd.y, gd.x)) * .1) * .3 / k) - .5) * .6) * smoothstep(.1, .5, e) * .8);
  float id; vec4 dw;
  for (int L = 0; L < 2; L++) {
    vec4 hit = stroke(p, (L == 0 ? 36. : 22.) * k, .85, .5, .6, float(L), id, dw);
    if (hit.z < -1.) continue;
    float v = (id - .5) * .07 + (noise(vec2(hit.z * 4., hit.w * 1.1) + id * 30.) - .5) * .07;
    c *= 1. + v * (1. - .7 * subject(p));
  }
  // dried matte: a little paler and less saturated, warm in the shadows
  float l = luma(c);
  c = saturation(c, .9);
  c = mix(c, vec3(.94, .91, .85), .07);
  c = mix(c, c * vec3(1.05, .98, .9), smoothstep(.5, .1, l) * .5);
  // the chalky surface
  c *= .955 + .07 * tooth;
  c += (h21(floor(p / (1.5 * k))) - .5) * .02;
  o = vec4(c * vignette(p, .25), 1.);
}`;
  Restyle.add({
    name: 'gouache', title: 'Gouache storybook', family: 'painting',
    defaults: { flowR: 14, swirl: 0.5, swirlScale: 400, baseAng: 0.3, follow: 0.7 },
    post: [FLOW, GOUACHE],
    paint: { line: 0, shade: 0.28, dark: '#2b2340' },
    uniforms(o, t, ctx) { return flow(o, ctx); },
  });

  // ---------- sumi ----------
  // Ink on xuan paper: light tones vanish into empty paper, the rest lies in a few washes of grey that spread a
  // little through the fibres and pool darker at their edges. The forms are drawn in brush lines that swell, thin
  // and break into dry brush along their length.
  const SUMI = `
void main() {
  vec2 p = px();
  vec3 paperC = vec3(.945, .925, .87) * (.95 + .07 * paper(p, 2.2));
  vec2 wob = (vec2(fbm(p * .01 / k), fbm(p * .01 / k + 3.)) - .5) * 9. * k;
  float v = 1. - luma(blur(p + wob, 3.5 * k));
  // the washes: a few tones with wandering borders, the lightest left as paper
  float tone = pow(smoothstep(.06, .85, v), .85);
  float steps = floor(tone * 5. + (fbm(p * .02 / k) - .5) * .9) / 5.;
  float wash = clamp(mix(tone, steps, .6), 0., 1.);
  wash *= 1. + .3 * (1. - inside(p + wob, 7. * k)) * step(.05, wash);
  // ink feathers into the fibres, and dries unevenly
  wash *= .88 + .24 * (fbm(p * .025 / k) - .5) + .1 * (paper(p, 1.2) - .5);
  // brush lines round the figure and the bolder shapes, on the inner side of each, so a thin stroke stays one
  // stroke and soft creases stay washes
  float e = max(smoothstep(.3, .65, edges(p + wob * .25, 2.5 * k)), smoothstep(.1, .4, subjectEdge(p, 3. * k)));
  float line = e * smoothstep(.12, .4, v) * (.4 + .6 * smoothstep(.25, .55, v + subject(p)));
  vec2 g = grad(p, 3. * k), al = normalize(vec2(-g.y, g.x) + 1e-5);
  float dry = noise(vec2(dot(p, al) * .015, dot(p, vec2(-al.y, al.x)) * .55) / k);
  line *= smoothstep(.22, .5, dry + .25 * line);
  float ink = clamp(max(wash * .8, line * .95), 0., 1.);
  vec3 inkC = mix(vec3(.3, .31, .32), vec3(.06, .06, .07), smoothstep(.35, .95, ink));
  o = vec4(mix(paperC, inkC, ink), 1.);
}`;
  // tall peaks of a shan shui landscape, bulging as they rise and rounded at the top
  function peak(ctx, x, base, h, w, R) {
    const pts = [], n = 14;
    for (let i = 0; i <= n; i++) {
      const u = i / n, y = base - h * u, bulge = Math.sin(u * Math.PI * (1.6 + R())) * 0.18 + (R() - 0.5) * 0.12;
      pts.push([x - w * (0.5 - 0.42 * u * u) * (1 + bulge), y]);
    }
    for (let i = n; i >= 0; i--) {
      const u = i / n, y = base - h * u, bulge = Math.sin(u * Math.PI * (1.4 + R())) * 0.16 + (R() - 0.5) * 0.12;
      pts.push([x + w * (0.5 - 0.42 * u * u) * (1 + bulge), y]);
    }
    return ctx.curve(pts.map(([a, b]) => [a * ctx.S, b * ctx.S]));
  }
  function mist(f, ctx, y0, y1, col = '242,239,230') {
    const gr = f.createLinearGradient(0, y0 * ctx.S, 0, y1 * ctx.S);
    gr.addColorStop(0, `rgba(${col},0)`); gr.addColorStop(0.6, `rgba(${col},0.92)`); gr.addColorStop(1, `rgba(${col},1)`);
    f.fillStyle = gr; f.fillRect(0, y0 * ctx.S, ctx.W, (y1 - y0) * ctx.S);
  }
  // a pine leaning out from a rock, its needles in dark clumps
  function pine(f, ctx, x, y, h, lean, R) {
    const S = ctx.S;
    f.strokeStyle = '#2d2b28'; f.lineCap = 'round';
    f.lineWidth = 9 * S;
    f.beginPath(); f.moveTo(x * S, y * S); f.quadraticCurveTo((x + lean * 0.3) * S, (y - h * 0.5) * S, (x + lean) * S, (y - h) * S); f.stroke();
    f.strokeStyle = '#26241f'; f.lineWidth = 3 * S;
    for (let i = 0; i < 6; i++) {
      const u = 0.35 + i * 0.12, cx = x + lean * u * u + (i % 2 ? 1 : -1) * (24 + R() * 30), cy = y - h * u;
      for (let j = 0; j < 11; j++) {
        const a = Math.PI * (1.08 + 0.84 * j / 10) + (R() - 0.5) * 0.1, r = 26 + R() * 12;
        f.beginPath(); f.moveTo(cx * S, (cy + 6) * S); f.lineTo((cx + Math.cos(a) * r) * S, (cy + 6 + Math.sin(a) * r * 0.55) * S); f.stroke();
      }
    }
  }
  Restyle.add({
    name: 'sumi', title: 'Sumi-e ink wash', family: 'painting',
    defaults: { inscription: '靜坐觀山', seal: '閒' },
    post: SUMI,
    paint: { ink: '#141414', line: 3.2, shade: 0, fill: c => c },
    backdrop(f, t, o, ctx) {
      const { W, H, S } = ctx, R = Restyle.rng(o.seed || 7);
      f.fillStyle = '#f2efe6'; f.fillRect(0, 0, W, H);
      // each peak is darkest at its crown and fades into the mist at its foot, creased with dry strokes and dotted
      // with moss along its ridges
      const range = (list, base, top, ink) => {
        for (const [x, h, w] of list) {
          const gr = f.createLinearGradient(0, (base - h) * S, 0, base * S);
          gr.addColorStop(0, top); gr.addColorStop(0.55, top); gr.addColorStop(1, '#f2efe6');
          f.fillStyle = gr; f.fill(peak(ctx, x, base, h, w, R));
          f.strokeStyle = ink; f.lineCap = 'round';
          for (let i = 0; i < 14; i++) {
            const u = R(), yy = base - h * (0.35 + 0.6 * u), xx = x + (R() - 0.5) * w * (0.9 - 0.6 * u);
            f.lineWidth = (3 + R() * 4) * S;
            f.beginPath(); f.moveTo(xx * S, yy * S); f.quadraticCurveTo((xx + 14) * S, (yy + 30) * S, (xx + (R() - 0.5) * 40) * S, (yy + 60 + R() * 50) * S); f.stroke();
          }
          f.fillStyle = ink;
          for (let i = 0; i < 18; i++) { const u = 0.55 + R() * 0.45, xx = x + (R() - 0.5) * w * (1 - u) * 0.9, yy = base - h * u; f.beginPath(); f.arc(xx * S, yy * S, (2.5 + R() * 3) * S, 0, TAU); f.fill(); }
        }
      };
      range([[150, 470, 240], [390, 380, 220], [1250, 520, 260], [1490, 440, 230], [1690, 400, 220]], 760, '#a29f96', '#7f7c75');
      range([[300, 300, 300], [1560, 340, 320]], 820, '#5f5c56', '#3c3a36');
      // a hut on a spur above the water
      f.fillStyle = '#55534d';
      f.fill(ctx.path([[1330, 812], [1395, 772], [1460, 812]].map(([a, b]) => [a * S, b * S])));
      f.fillRect(1345 * S, 812 * S, 100 * S, 26 * S);
      // still water, a few strokes of ripple
      f.strokeStyle = '#b3b0a7';
      for (let i = 0; i < 8; i++) { const yy = 830 + i * 9, xx = 520 + R() * 860; f.lineWidth = (2 + R() * 2) * S; f.beginPath(); f.moveTo(xx * S, yy * S); f.lineTo((xx + 50 + R() * 140) * S, yy * S); f.stroke(); }
      // the near rocks, darkest, with pines leaning out over the water
      f.fillStyle = '#45433e';
      f.fill(ctx.curve([[-40, 1100], [-40, 760], [80, 690], [200, 720], [270, 820], [340, 890], [430, 912], [470, 1100]].map(([a, b]) => [a * S, b * S])));
      f.fill(ctx.curve([[1610, 1100], [1650, 890], [1760, 830], [1880, 800], [1990, 840], [1990, 1100]].map(([a, b]) => [a * S, b * S])));
      pine(f, ctx, 150, 712, 260, 120, R);
      pine(f, ctx, 1780, 830, 200, -110, R);
      // the bank under the figure, a pale dry wash
      const gb = f.createLinearGradient(0, 880 * S, 0, H);
      gb.addColorStop(0, '#f2efe6'); gb.addColorStop(0.25, '#d7d4ca'); gb.addColorStop(1, '#cbc8be');
      f.fillStyle = gb; f.fillRect(0, 880 * S, W, H - 880 * S);
      f.strokeStyle = '#9d9a91';
      for (let i = 0; i < 10; i++) { const yy = 910 + R() * 150, xx = 380 + R() * 1200; f.lineWidth = (2 + R() * 3) * S; f.beginPath(); f.moveTo(xx * S, yy * S); f.lineTo((xx + 80 + R() * 200) * S, (yy + (R() - 0.5) * 8) * S); f.stroke(); }
    },
    dress(g, t, o, ctx) {
      const { W, S } = ctx;
      g.save();
      // the inscription, a column of brush characters, and the red seal under it
      g.fillStyle = 'rgba(25,24,22,0.86)';
      g.font = ctx.font(52, '"Kaiti SC", "STKaiti", "Kaiti TC", "Hiragino Mincho ProN", serif');
      g.textAlign = 'center';
      const x = W - 150 * S;
      [...o.inscription].forEach((ch, i) => g.fillText(ch, x, (150 + i * 62) * S));
      const sy = (150 + o.inscription.length * 62 - 10) * S, s = 64 * S;
      g.fillStyle = '#b3352b';
      g.fillRect(x - s / 2, sy, s, s);
      g.fillStyle = '#f2ede2';
      g.font = ctx.font(44, '"Kaiti SC", "STKaiti", "Hiragino Mincho ProN", serif');
      g.fillText(o.seal, x, sy + s * 0.74);
      // the seal paste never takes evenly
      const R = Restyle.rng(11);
      g.fillStyle = 'rgba(242,237,226,0.85)';
      for (let i = 0; i < 26; i++) g.fillRect(x - s / 2 + R() * s, sy + R() * s, 2.5 * S * R(), 2.5 * S * R());
      g.strokeStyle = '#f2ede2'; g.lineWidth = 3 * S; g.strokeRect(x - s / 2 + 5 * S, sy + 5 * S, s - 10 * S, s - 10 * S);
      g.restore();
    },
  });

  // ---------- impasto ----------
  // Thick oil paint over a thin, blurred underpainting on canvas. Two layers of strokes follow the forms, a finer
  // brush paints the subject over them, and every stroke stands off the canvas, so the light catches its ridge,
  // its bristle grooves and its lifted end.
  const IMPASTO = STROKES + `
void main() {
  vec2 p = px();
  vec3 base = blur(p, 9. * k) * (.86 + .14 * weave(p));
  vec3 col = base;
  float id; vec4 dw;
  float fine = subject(p);
  float cs[3] = float[3](28. * k, 20. * k, 10. * k);
  for (int L = 0; L < 3; L++) {
    if (L == 2 && blurSubject(p, 6. * k) < .02) break;
    vec4 hit = stroke(p, cs[L], L == 2 ? .6 : .75, L == 2 ? .42 : .45, .4, float(L), id, dw);
    if (hit.z < -1.) continue;
    if (L == 2 && subject(hit.xy) < .5) continue;
    vec3 c = blur(hit.xy, 2. * k) * (1. + (h21(hit.xy) - .5) * .12);
    c = hue(c, (h21(hit.xy + 4.) - .5) * .12);
    // the brush drags a little of the colour it crosses
    c = mix(c, S(p), .18 * smoothstep(-.2, 1., hit.w));
    c = keep(p, c, .85);
    float lit = relief(hit, dw, id, (L == 2 ? 1.6 : 2.4) * k);
    c *= mix(1., clamp(lit, .55, 1.35), .7);
    // a gloss on the crests
    c += vec3(1., .97, .9) * pow(clamp(lit - 1., 0., 1.), 2.) * .6;
    col = c;
  }
  col = mix(col, col * vec3(.98, .96, 1.02), .3);
  o = vec4(col * vignette(p, .3), 1.);
}`;
  Restyle.add({
    name: 'impasto', title: 'Oil impasto', family: 'painting',
    defaults: { flowR: 10, swirl: 0.35, swirlScale: 420, baseAng: 0.6 },
    post: [FLOW, IMPASTO],
    paint: { line: 0, shade: 0.3, dark: '#24203a' },
    uniforms(o, t, ctx) { return flow(o, ctx); },
  });

  // ---------- van Gogh ----------
  // Short thick dashes that turn with the forms and, where the frame is flat, swirl. Each dash takes the nearest of
  // a few strong paints, mixed with what lies under it, over a dark blue ground that shows in the gaps, and strong
  // edges are drawn in Prussian blue.
  const VANGOGH = STROKES + `
void main() {
  vec2 p = px();
  vec3 base = blur(p, 7. * k);
  vec3 col = mix(base * .55, vec3(.08, .12, .3), .35) * (.9 + .2 * weave(p));
  float id; vec4 dw;
  float cs[3] = float[3](13. * k, 11. * k, 7. * k);
  for (int L = 0; L < 3; L++) {
    if (L == 2 && blurSubject(p, 6. * k) < .02) break;
    vec4 hit = stroke(p, cs[L], .95, .25, .3, float(L), id, dw);
    if (hit.z < -1.) continue;
    if (L == 2 && subject(hit.xy) < .5) continue;
    vec3 c = blur(hit.xy, 2. * k);
    vec3 j = (vec3(h21(hit.xy), h21(hit.xy + 1.3), h21(hit.xy + 2.7)) - .5) * .22;
    c = mix(c, nearest(saturation(c, 1.35) + j), .7);
    c = keep(p, c, .7);
    float lit = relief(hit, dw, id, 1.8 * k);
    c *= mix(1., clamp(lit, .6, 1.3), .6);
    c += vec3(1., .96, .8) * pow(clamp(lit - .95, 0., 1.), 2.) * .4;
    col = c;
  }
  // forms outlined in dark blue brush lines
  float e = max(edges(p, 2.5 * k), subjectEdge(p, 2.5 * k));
  col = mix(col, vec3(.07, .12, .3), smoothstep(.35, .75, e) * .8);
  o = vec4(col * vignette(p, .3), 1.);
}`;
  // a ring of halos round a light in the night sky
  function halo(f, ctx, x, y, r, cols) {
    const S = ctx.S;
    cols.forEach((c, i) => { f.fillStyle = c; f.beginPath(); f.arc(x * S, y * S, r * S * (1 - i / cols.length), 0, TAU); f.fill(); });
  }
  Restyle.add({
    name: 'vangogh', title: 'Van Gogh', family: 'painting',
    defaults: { flowR: 9, swirl: 0.9, swirlScale: 260, baseAng: 0 },
    palette: ['#1b2f7a', '#2f55b0', '#5b86d6', '#9ec0e8', '#f2c53d', '#f7e27a', '#e8a32a', '#c8622a', '#2f6a3a', '#6aa04a', '#f4efdc', '#0f1a2e', '#7a4a2a', '#d9c690'],
    post: [FLOW, VANGOGH],
    paint: { ink: '#0f1d4a', line: 2.4, shade: 0.3, dark: '#1b2f7a' },
    uniforms(o, t, ctx) { return flow(o, ctx); },
    backdrop(f, t, o, ctx, m) {
      const { W, H, S } = ctx;
      f.fillStyle = '#1d3a8c'; f.fillRect(0, 0, W, 760 * S);
      // great whorls in the sky, ring inside ring
      f.lineCap = 'round';
      for (const [x, y, r] of [[560, 250, 170], [1270, 210, 120]]) {
        for (let i = 0; i < 7 && r - i * 22 > 10; i++) {
          f.strokeStyle = ['#3d68bf', '#6e98da', '#2a4ea6', '#9cc0e6', '#3d68bf', '#5c86cf', '#2a4ea6'][i];
          f.lineWidth = 18 * S;
          f.beginPath(); f.arc(x * S, y * S, (r - i * 22) * S, i * 0.7, i * 0.7 + TAU * 0.85); f.stroke();
        }
      }
      // a long wave rolling across the middle of the sky
      for (let i = 0; i < 4; i++) {
        f.strokeStyle = ['#8fb6e3', '#c9dcae', '#5c86cf', '#e8eecf'][i]; f.lineWidth = 16 * S;
        f.beginPath(); f.moveTo(-40 * S, (420 + i * 20) * S);
        f.bezierCurveTo(420 * S, (300 + i * 20) * S, 760 * S, (520 + i * 18) * S, 1100 * S, (380 + i * 18) * S);
        f.bezierCurveTo(1350 * S, (300 + i * 18) * S, 1600 * S, (420 + i * 16) * S, 1980 * S, (330 + i * 16) * S); f.stroke();
      }
      // stars in halos, the moon in the corner, and a great star behind the figure
      for (const [x, y, r] of [[300, 120, 46], [860, 90, 40], [1050, 300, 34], [1560, 260, 44], [1450, 90, 30], [120, 340, 32], [760, 420, 30]]) halo(f, ctx, x, y, r, ['#7fa7c9', '#c9d98a', '#f3dc6a', '#fbf3c2']);
      halo(f, ctx, 1760, 130, 90, ['#c99a2a', '#f0c23a', '#f6dc6e', '#fbefb0']);
      f.fillStyle = '#1d3a8c'; f.beginPath(); f.arc(1790 * S, 115 * S, 52 * S, 0, TAU); f.fill();
      const [sx, sy, sr] = o.sun || [W / 2, 470 * S, 200 * S];
      halo(f, ctx, sx / S, sy / S, sr / S, ['#6f9ccf', '#bcd39a', '#f0cf4a', '#f7e27a', '#fbf2c0']);
      if (m) { m.light.beginPath(); m.light.arc(sx, sy, sr * 0.6, 0, TAU); m.light.fill(); }
      // blue hills along the horizon and a village with lit windows
      f.fillStyle = '#2a3f80';
      f.fill(ctx.curve([[-40, 900], [-40, 700], [300, 640], [700, 690], [1100, 650], [1500, 700], [1960, 660], [1960, 900]].map(([a, b]) => [a * S, b * S])));
      f.fillStyle = '#3f5c9a';
      f.fill(ctx.curve([[-40, 900], [-40, 760], [400, 720], [900, 750], [1400, 720], [1960, 750], [1960, 900]].map(([a, b]) => [a * S, b * S])));
      for (let i = 0; i < 9; i++) {
        const x = 1080 + i * 82, y = 760 + (i % 3) * 8, w = 60, h = 40 + (i % 2) * 14;
        f.fillStyle = '#26314f'; f.fillRect(x * S, (y - h) * S, w * S, h * S);
        f.fillStyle = '#1b2240'; f.fill(ctx.path([[x - 6, y - h], [x + w / 2, y - h - 26], [x + w + 6, y - h]].map(([a, b]) => [a * S, b * S])));
        f.fillStyle = '#f2c94c'; f.fillRect((x + 14) * S, (y - h + 12) * S, 12 * S, 12 * S);
        if (m) m.light.fillRect((x + 14) * S, (y - h + 12) * S, 12 * S, 12 * S);
      }
      f.fillStyle = '#26314f'; f.fill(ctx.path([[1380, 760], [1380, 640], [1395, 560], [1410, 640], [1410, 760]].map(([a, b]) => [a * S, b * S])));
      // the field in front, wheat and green
      f.fillStyle = '#5d7a32'; f.fillRect(0, 790 * S, W, H);
      f.fillStyle = '#c8a03a';
      f.fill(ctx.curve([[-40, 1100], [-40, 860], [500, 820], [1000, 850], [1500, 830], [1960, 860], [1960, 1100]].map(([a, b]) => [a * S, b * S])));
      // the cypress, a dark green flame rising into the sky
      f.fillStyle = '#16261a';
      f.fill(ctx.curve([[150, 1000], [120, 760], [160, 520], [210, 300], [250, 140], [275, 300], [330, 520], [350, 760], [330, 1000]].map(([a, b]) => [a * S, b * S])));
      f.strokeStyle = '#3c6b34'; f.lineWidth = 12 * S;
      for (let i = 0; i < 6; i++) { f.beginPath(); f.moveTo((190 + i * 18) * S, 950 * S); f.quadraticCurveTo((170 + i * 22) * S, 600 * S, (255 + i * 4) * S, (200 + i * 40) * S); f.stroke(); }
    },
  });

  // ---------- pastel ----------
  // Toned paper first, then a smudged layer rubbed in with a finger, then two layers of chalk strokes. Chalk only
  // catches on the peaks of the paper's tooth, so every stroke breaks up and the paper's colour shows through.
  const PASTEL = STROKES + `
uniform vec3 ground;
float tooth(vec2 p) { return .5 * paper(p, .8) + .5 * noise(p * .75 / k); }
void main() {
  vec2 p = px();
  float th = tooth(p);
  vec3 col = ground * (.94 + .08 * paper(p, 3.));
  // a thin layer rubbed in with a finger, caught mostly on the tooth
  col = mix(col, blur(p, 12. * k), .3 + .25 * smoothstep(.35, .65, th));
  float id; vec4 dw;
  float cs[3] = float[3](20. * k, 11. * k, 6. * k);
  for (int L = 0; L < 3; L++) {
    if (L == 2 && blurSubject(p, 5. * k) < .02) break;
    vec4 hit = stroke(p, cs[L], .95, L == 0 ? .3 : .22, L == 1 ? .35 : .25, float(L), id, dw);
    if (hit.z < -1.) continue;
    if (L == 2 && subject(hit.xy) < .5) continue;
    vec3 c = blur(hit.xy, 2.5 * k);
    // chalk is a little paler and greyer than paint
    c = mix(saturation(c, .92), vec3(.97, .95, .91), .05) * (1. + (h21(hit.xy) - .5) * .2);
    c = keep(p, c, .85);
    // pressure is heaviest in the middle of the stroke and lightest at its edges and ends, and the chalk only
    // catches where the tooth stands above it
    float pr = (1. - .5 * hit.z * hit.z) * (1. - .45 * smoothstep(.4, 1., abs(hit.w))) * (.6 + .3 * h21(hit.xy + 2.));
    float cover = smoothstep(0., .1, th - (1. - pr) + .2 + .15 * subject(p));
    col = mix(col, c, cover);
  }
  o = vec4(col * vignette(p, .2), 1.);
}`;
  Restyle.add({
    name: 'pastel', title: 'Soft pastel', family: 'painting',
    defaults: { flowR: 10, swirl: 0.2, swirlScale: 500, baseAng: -0.7, follow: 0.45, ground: '#8f8576' },
    post: [FLOW, PASTEL],
    paint: { line: 0, shade: 0.3, dark: '#2c2a44' },
    uniforms(o, t, ctx) { return { ...flow(o, ctx), ground: Restyle.hex(o.ground).map(v => v / 255) }; },
  });

  // ---------- pointillism ----------
  // Dots of a few pure paints on a cream ground. Each dot takes the paint nearest its colour after a random nudge,
  // so neighbouring dots differ and only mix in the eye. Round the picture runs a painted border of darker dots.
  const POINTILLISM = `
uniform float dot0, border;
vec4 dotAt(vec2 p, float c, float layer) {
  vec2 off = vec2(.31, .67) * layer, i0 = floor(p / c + off);
  float best = -1.;
  vec4 hit = vec4(-1.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 ci = i0 + vec2(x, y), key = ci + layer * 57.;
    vec2 cc = (ci + .5 + (vec2(h21(key + 1.3), h21(key + 8.9)) - .5) * .8 - off) * c;
    float r = c * .38 * (.8 + .4 * h21(key + 4.4));
    // dabs are a little oval and lean with the hand
    vec2 d = rot2(p - cc, .5 + (h21(key) - .5) * .6);
    float e = length(d * vec2(1., 1.25)) / r;
    float h = h21(key + 2.2);
    if (e < 1. && h > best) { best = h; hit = vec4(cc, e, h); }
  }
  return hit;
}
void main() {
  vec2 p = px();
  vec3 col = vec3(.93, .9, .82) * (.95 + .06 * paper(p, 2.));
  float bw = border * k;
  bool edge = p.x < bw || p.y < bw || p.x > res.x - bw || p.y > res.y - bw;
  for (int L = 0; L < 5; L++) {
    if (L >= 3 && blurSubject(p, 4. * k) < .02) break;
    vec4 hit = dotAt(p, dot0 * k * (L >= 3 ? .5 : L == 2 ? .8 : 1.), float(L));
    if (hit.x < 0.) continue;
    if (L >= 3 && subject(hit.xy) < .5) continue;
    vec3 c = blur(hit.xy, 3. * k);
    if (edge) c = vec3(1.) - c * .8;
    vec3 j = (vec3(h21(hit.xy), h21(hit.xy + 1.7), h21(hit.xy + 3.1)) - .5) * .32;
    vec3 pc = nearest(c + j);
    // each dab is thicker at its middle
    pc *= 1. - .08 * hit.z * hit.z;
    col = pc;
  }
  if (edge) col *= .82;
  float bl = min(min(p.x, p.y), min(res.x - p.x, res.y - p.y));
  col = mix(col, vec3(.18, .2, .32), smoothstep(1.5 * k, 0., abs(bl - bw)) * .6);
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'pointillism', title: 'Pointillism', family: 'painting',
    defaults: { dot: 14, border: 34 },
    palette: ['#d8382a', '#ee8a2a', '#f4d03f', '#7ab648', '#2e8b57', '#3a6fc4', '#283e8c', '#7b4fa8', '#f6f1e2', '#e8a0a0', '#9ecbe8', '#1c2340', '#9a5530', '#c8923a'],
    post: POINTILLISM,
    paint: { line: 0, shade: 0.35, dark: '#283e8c' },
    uniforms(o) { return { dot0: o.dot, border: o.border }; },
  });

  // ---------- impressionism ----------
  // Short, broad strokes laid quickly, half along the forms and half every which way, in a high key. Each stroke's
  // colour is broken: nudged in hue and value from its neighbours, its shadows pushed toward violet and blue and its
  // lights toward warm yellow. Nothing is outlined.
  const IMPRESSIONISM = STROKES + `
void main() {
  vec2 p = px();
  vec3 base = blur(p, 10. * k);
  vec3 col = mix(base, vec3(.92, .9, .84), .25) * (.92 + .1 * weave(p));
  float id; vec4 dw;
  float cs[3] = float[3](20. * k, 15. * k, 8. * k);
  for (int L = 0; L < 3; L++) {
    if (L == 2 && blurSubject(p, 5. * k) < .02) break;
    vec4 hit = stroke(p, cs[L], .45, .48, 1.2, float(L), id, dw);
    if (hit.z < -1.) continue;
    if (L == 2 && subject(hit.xy) < .5) continue;
    vec3 c = blur(hit.xy, 4. * k);
    float l = luma(c);
    c = mix(c, c * vec3(.75, .72, 1.25) + vec3(.03, .02, .1), smoothstep(.45, .15, l) * .7);
    c = mix(c, c * vec3(1.1, 1.04, .82) + vec3(.06, .05, 0.), smoothstep(.55, .85, l) * .6);
    c = hue(saturation(c, 1.25), (h21(hit.xy) - .5) * .5);
    c *= 1. + (h21(hit.xy + 3.3) - .5) * .14;
    c = mix(c, vec3(.95, .93, .88), .1);
    c = keep(p, c, .6);
    float lit = relief(hit, dw, id, .9 * k);
    c *= mix(1., clamp(lit, .75, 1.2), .45);
    col = c;
  }
  o = vec4(col * vignette(p, .2), 1.);
}`;
  Restyle.add({
    name: 'impressionism', title: 'Impressionism', family: 'painting',
    defaults: { flowR: 12, swirl: 0.6, swirlScale: 300, baseAng: 0 },
    post: [FLOW, IMPRESSIONISM],
    paint: { line: 0, shade: 0.3, dark: '#5a4a8a' },
    uniforms(o, t, ctx) { return flow(o, ctx); },
  });
});
