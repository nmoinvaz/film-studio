// Restyle digital: styles native to computer graphics and the cinema grade.
//   synthwave    a striped sun setting over a neon grid, magenta on deep purple, under a katakana title
//   vaporwave    pink-to-cyan pastels, a checkered floor, a marble column and wide-spaced full-width type
//   y2k          liquid chrome in lilac and silver, puffed up and iridescent, with sparkles and a chrome title
//   frutiger     glossy and bright, an azure sky over green grass, with glass bubbles, lens flares and aurora swooshes
//   lowpoly      the scene faceted into flat-shaded triangles, finer on the subject
//   flowfield    thousands of particle trails following a noise field, coloured by the frame, densest where it's bright
//   bokeh        the subject sharp before a background thrown out of focus, its lights opened into hexagonal discs
//   graven       letters set in rows that bend along the scene's contours, tone carried by how densely they're set
//   tealorange   a blockbuster grade, shadows teal and skin and lights orange, letterboxed, with grain and halation
//   docu         a nature documentary, ridges in planes fading into haze, shafts of light and a serif caption
//   noir         film noir, deep blacks, light falling through venetian blinds in bars, drifting smoke and grain
//   painterly3d  painted animation, brushstrokes over modelled forms, an inked outline and flat 2D light and sparks
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('../restyle.js'));
  else factory(root.Restyle);
})(typeof self !== 'undefined' ? self : this, function (Restyle) {
  'use strict';
  const TAU = Math.PI * 2;
  // the sun the set gives, [x, y, r] in px, or one low in the middle of the sky
  const sunOf = (o, ctx) => o.sun || [ctx.W / 2, ctx.H * 0.45, ctx.H * 0.18];
  const horOf = (o, ctx) => o.horizon ?? ctx.H * 0.66;
  function disc(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  // marks something on the light and heat masks, when the film passed them
  function lit(m, draw, heat = true) {
    if (!m) return;
    draw(m.light);
    if (heat) draw(m.heat);
  }
  // ASCII as full-width forms, with a wide space between letters
  const fullwidth = s => [...s].map(ch => ch === ' ' ? '　' : ch.charCodeAt(0) > 32 && ch.charCodeAt(0) < 127 ? String.fromCharCode(ch.charCodeAt(0) + 0xfee0) : ch).join(' ');
  // a palm's silhouette, rooted at (x, y), h tall, its trunk leaning by lean
  function palm(g, x, y, h, lean, col) {
    g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round';
    const tx = x + lean * h, ty = y - h;
    g.lineWidth = h * 0.045;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + lean * h * 0.2, y - h * 0.6, tx, ty); g.stroke();
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + (i - 4) * 0.42 + lean * 0.4, L = h * (0.42 + 0.12 * Math.cos(i * 1.7)), droop = 0.55 + 0.25 * Math.abs(i - 4) / 4;
      const ex = tx + Math.cos(a) * L, ey = ty + Math.sin(a) * L * 0.6 + L * droop * 0.55;
      const cx = tx + Math.cos(a) * L * 0.55, cy = ty + Math.sin(a) * L * 0.75 - L * 0.1;
      g.beginPath(); g.moveTo(tx, ty);
      g.quadraticCurveTo(cx + Math.sin(a) * L * 0.08, cy - L * 0.06, ex, ey);
      g.quadraticCurveTo(cx - Math.sin(a) * L * 0.06, cy + L * 0.08, tx, ty);
      g.fill();
    }
  }

  // ---------- synthwave ----------
  // the grade pulls every colour toward a sunset ramp from night purple to magenta, orange and yellow, keeps a
  // little of the saturated colours, edges glow cyan and magenta, the bright parts bloom, and scanlines run across
  const SYNTH_POST = `
uniform vec3 sun;
uniform float hor, plain;
vec3 ramp(float l) {
  vec3 a = vec3(.04, .01, .12), b = vec3(.25, .04, .4), c = vec3(1., .16, .5), d = vec3(1., .55, .12), e = vec3(1., .92, .45);
  l = clamp(l, 0., 1.);
  return l < .3 ? mix(a, b, l / .3) : l < .6 ? mix(b, c, (l - .3) / .3) : l < .85 ? mix(c, d, (l - .6) / .25) : mix(d, e, (l - .85) / .15);
}
void main() {
  vec2 p = px();
  vec3 c = vec3(S(p + vec2(1.5 * k, 0.)).r, S(p).g, S(p - vec2(1.5 * k, 0.)).b);
  float l = luma(c), sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  vec3 g = mix(ramp(l * 1.05), c, .2 + .45 * sat);
  float sub = subject(p);
  if (plain > .5) {
    // a world that isn't the style's own gets the bands cut from its sun and the grid on its ground
    vec2 ds = p - sun.xy;
    float sv = (ds.y / sun.z - .08) / .14;
    if (length(ds) < sun.z && ds.y > sun.z * .08 && fract(sv) < .13 + .09 * sv && sub < .5) g = ramp(.45 + .1 * p.y / res.y);
    if (p.y > hor) {
      float z = (res.y - hor) * 1.25 / (p.y - hor) + t * .9, x = (p.x - res.x * .5) / (p.y - hor) * (res.y - hor) / (180. * k);
      float dz = abs(fract(z + .5) - .5), dx = abs(fract(x + .5) - .5), wz = fwidth(z), wx = fwidth(x);
      float line = max(1. - smoothstep(wz * .6, wz * 1.6, dz), 1. - smoothstep(wx * .6, wx * 1.6, dx));
      // pale walls stay clear of it, as they stand up off the ground
      line *= 1. - smoothstep(.72, .86, luma(c));
      g = mix(g * .55, vec3(1., .2, .85), line * (1. - sub));
    }
  }
  float e = edges(p, 1.5 * k);
  g += e * mix(vec3(.15, .9, 1.), vec3(1., .25, .85), sub) * .45;
  // a cyan rim on the subject's edge toward the sun
  g += vec3(.2, .95, 1.) * subjectEdge(p + normalize(sun.xy - p) * 2. * k, 2.5 * k) * sub * .7;
  vec3 b1 = blur(p, 9. * k), b2 = blur(p, 28. * k);
  g += max(b1 - .5, 0.) * .7 * vec3(1., .6, .9) + max(b2 - .45, 0.) * .6 * vec3(1., .45, .85);
  g *= .92 + .08 * sin(p.y / k * 1.5708);
  g *= vignette(p, .45);
  o = vec4(g, 1.);
}`;
  // the night sky, a sun striped as it sets, wireframe mountains and the grid rolling toward us
  function synthBackdrop(f, t, o, ctx, m) {
    const { W, H, S } = ctx, hor = horOf(o, ctx), [sx, sy, sr] = sunOf(o, ctx);
    const sky = f.createLinearGradient(0, 0, 0, hor);
    sky.addColorStop(0, '#0a0120'); sky.addColorStop(0.5, '#29073f'); sky.addColorStop(0.82, '#6a1263'); sky.addColorStop(1, '#ff2a7a');
    f.fillStyle = sky; f.fillRect(0, 0, W, hor + 1);
    const rnd = Restyle.rng(11);
    f.fillStyle = '#ffe8ff';
    for (let i = 0; i < 160; i++) { const x = rnd() * W, y = rnd() * hor * 0.72, r = (0.8 + rnd() * 1.8) * S; f.globalAlpha = 0.4 + 0.6 * rnd(); f.fillRect(x, y, r, r); }
    f.globalAlpha = 1;
    // the sun, yellow at the top to hot pink, with bands cut from its lower half, wider toward the bottom
    const sg = f.createLinearGradient(0, sy - sr, 0, sy + sr);
    sg.addColorStop(0, '#fff26b'); sg.addColorStop(0.45, '#ff9a2e'); sg.addColorStop(1, '#ff2a7a');
    f.save();
    f.beginPath(); f.arc(sx, sy, sr, 0, TAU); f.clip();
    f.fillStyle = sg; f.fillRect(sx - sr, sy - sr, 2 * sr, 2 * sr);
    f.fillStyle = sky;
    for (let i = 0; i < 7; i++) { const y = sy + sr * (0.08 + i * 0.14), h = sr * (0.018 + i * 0.013); f.fillRect(sx - sr, y, 2 * sr, h); }
    f.restore();
    lit(m, g => disc(g, sx, sy, sr));
    // wireframe mountains along the horizon
    const peaks = (x0, x1, h, seed, fill, line) => {
      const r = Restyle.rng(seed), pts = [[x0, hor]];
      for (let x = x0; x <= x1; x += (40 + r() * 60) * S) pts.push([x, hor - (0.2 + r() * 0.8) * h * Math.sin(Math.PI * (x - x0) / (x1 - x0))]);
      pts.push([x1, hor]);
      f.fillStyle = fill; f.fill(ctx.path(pts));
      f.strokeStyle = line; f.lineWidth = 2 * S; f.lineJoin = 'round';
      f.stroke(ctx.path(pts, false));
      f.globalAlpha = 0.45; f.lineWidth = 1 * S;
      for (let i = 1; i < pts.length - 1; i++) { f.beginPath(); f.moveTo(pts[i][0], pts[i][1]); f.lineTo(pts[i][0] + (i % 2 ? 30 : -30) * S, hor); f.stroke(); }
      f.globalAlpha = 1;
    };
    peaks(-40 * S, W * 0.42, 210 * S, 3, '#1d0633', '#ff3fd0');
    peaks(W * 0.6, W + 40 * S, 260 * S, 8, '#1d0633', '#3fe8ff');
    // the floor, its grid rolling toward us
    const fg = f.createLinearGradient(0, hor, 0, H);
    fg.addColorStop(0, '#2a0640'); fg.addColorStop(1, '#07010f');
    f.fillStyle = fg; f.fillRect(0, hor, W, H - hor);
    const grid = (alpha, width) => {
      f.strokeStyle = `rgba(255, 50, 220, ${alpha})`; f.lineWidth = width * S;
      const ph = (t * 0.9) % 1;
      for (let i = 0; i < 40; i++) {
        const z = 1 + i - ph;
        if (z <= 0.05) continue;
        const y = hor + (H - hor) * 1.25 / z;
        if (y > H + 10) continue;
        f.beginPath(); f.moveTo(0, y); f.lineTo(W, y); f.stroke();
      }
      for (let i = -24; i <= 24; i++) { f.beginPath(); f.moveTo(W / 2 + i * 10 * S, hor); f.lineTo(W / 2 + i * 260 * S, H + 400 * S); f.stroke(); }
    };
    grid(0.25, 7); grid(1, 2.2);
    f.fillStyle = '#ff7ce8'; f.fillRect(0, hor - 1.5 * S, W, 3 * S);
    palm(f, 120 * S, H + 20 * S, 520 * S, 0.12, '#0a0118');
    palm(f, W - 160 * S, H + 20 * S, 600 * S, -0.1, '#0a0118');
  }
  Restyle.add({
    name: 'synthwave', title: 'Synthwave', family: 'digital',
    defaults: { kana: 'ネオン・ユウヒ' },
    post: SYNTH_POST,
    uniforms(o, t, ctx) { return { sun: sunOf(o, ctx), hor: horOf(o, ctx), plain: o.own ? 0 : 1 }; },
    paint: { ink: '#14031f', line: 2.5, shade: 0.4, dark: '#3d0a5c' },
    backdrop: synthBackdrop,
    dress(g, t, o, ctx) {
      const { S } = ctx;
      g.save();
      g.textBaseline = 'alphabetic';
      g.font = `bold ${Math.round(70 * S)}px "Hiragino Sans", "Hiragino Kaku Gothic ProN", sans-serif`;
      g.shadowColor = '#ff2bd6'; g.shadowBlur = 24 * S;
      g.fillStyle = '#fff4ff'; g.fillText(o.kana, 70 * S, 130 * S);
      g.shadowBlur = 0;
      g.font = `italic bold ${Math.round(46 * S)}px Futura, "Avenir Next", sans-serif`;
      const gr = g.createLinearGradient(0, 150 * S, 0, 200 * S);
      gr.addColorStop(0, '#d8fbff'); gr.addColorStop(0.48, '#3fd4ff'); gr.addColorStop(0.52, '#1a1060'); gr.addColorStop(1, '#ff7ce8');
      g.fillStyle = gr; g.strokeStyle = '#fff'; g.lineWidth = 1.2 * S;
      const s = (o.title || '').toUpperCase();
      g.fillText(s, 74 * S, 196 * S); g.strokeText(s, 74 * S, 196 * S);
      g.restore();
    },
  });

  // ---------- vaporwave ----------
  // a pastel duotone, purple shadows through pink to cyan-white, low in contrast, with the channels a little apart
  // and faint scanlines, like a dubbed tape of a screensaver
  const VAPOR_POST = `
vec3 duo(float l) {
  vec3 a = vec3(.32, .14, .52), b = vec3(1., .44, .81), c = vec3(.72, .98, 1.);
  return l < .55 ? mix(a, b, l / .55) : mix(b, c, (l - .55) / .45);
}
void main() {
  vec2 p = px();
  vec3 c = vec3(S(p + vec2(2. * k, 0.)).r, S(p).g, S(p - vec2(2. * k, .5 * k)).b);
  float l = luma(c), sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  vec3 g = mix(duo(clamp(l * .9 + .08, 0., 1.)), c, .25 + .3 * sat);
  g = mix(vec3(.5, .45, .6), g, .88);
  g += max(blur(p, 14. * k) - .6, 0.) * vec3(.5, .3, .6);
  g *= .95 + .05 * sin(p.y / k * 2.);
  g += (bayer(p) - .5) / 40.;
  o = vec4(g, 1.);
}`;
  // a marble column, its base on the floor at (x, y), h tall and w across
  function column(f, x, y, h, w, S) {
    const shaft = f.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
    shaft.addColorStop(0, '#cfcad6'); shaft.addColorStop(0.35, '#ffffff'); shaft.addColorStop(0.75, '#e6e1ec'); shaft.addColorStop(1, '#b6afc2');
    f.fillStyle = '#d9d4e2'; f.fillRect(x - w * 0.75, y - h * 0.06, w * 1.5, h * 0.06); f.fillRect(x - w * 0.65, y - h * 0.1, w * 1.3, h * 0.045);
    f.fillStyle = shaft; f.fillRect(x - w / 2, y - h * 0.9, w, h * 0.8);
    f.strokeStyle = 'rgba(150, 140, 170, 0.6)'; f.lineWidth = 2 * S;
    for (let i = 1; i < 7; i++) { const fx = x - w / 2 + (w * i) / 7; f.beginPath(); f.moveTo(fx, y - h * 0.1); f.lineTo(fx, y - h * 0.9); f.stroke(); }
    // the capital, a slab over two scrolled volutes
    f.fillStyle = '#efeaf4'; f.fillRect(x - w * 0.8, y - h * 0.96, w * 1.6, h * 0.06);
    f.fillRect(x - w * 0.62, y - h * 1.0, w * 1.24, h * 0.04);
    for (const s of [-1, 1]) {
      const vx = x + s * w * 0.7, vy = y - h * 0.92, r = w * 0.2;
      f.fillStyle = '#f6f3fa'; disc(f, vx, vy, r);
      f.strokeStyle = '#a79fb8'; f.lineWidth = 2.5 * S; f.beginPath();
      for (let a = 0; a < 3 * TAU; a += 0.2) { const rr = r * (1 - a / (3.4 * TAU)); f.lineTo(vx + Math.cos(s * a) * rr, vy + Math.sin(a) * rr); }
      f.stroke();
    }
  }
  function vaporBackdrop(f, t, o, ctx, m) {
    const { W, H, S } = ctx, hor = horOf(o, ctx), [sx, sy, sr] = sunOf(o, ctx);
    const sky = f.createLinearGradient(0, 0, 0, hor);
    sky.addColorStop(0, '#ff71ce'); sky.addColorStop(0.55, '#b967ff'); sky.addColorStop(1, '#05d9fe');
    f.fillStyle = sky; f.fillRect(0, 0, W, hor + 1);
    const sg = f.createLinearGradient(0, sy - sr, 0, sy + sr);
    sg.addColorStop(0, '#fffb96'); sg.addColorStop(1, '#ff71ce');
    f.fillStyle = sg; disc(f, sx, sy, sr);
    lit(m, g => disc(g, sx, sy, sr));
    // a wireframe sea of hills on the horizon, in cyan
    f.strokeStyle = 'rgba(200, 255, 255, 0.8)'; f.lineWidth = 1.5 * S;
    for (let r = 0; r < 4; r++) {
      f.beginPath();
      for (let x = 0; x <= W; x += 20 * S) f.lineTo(x, hor - (14 + r * 10) * S * (1 + Math.sin(x / (170 * S) + r * 1.3)) * (0.6 - r * 0.12));
      f.stroke();
    }
    // the checkered floor in perspective
    const vx = W / 2, rows = 26, near = H - hor;
    for (let j = 0; j < rows; j++) {
      const z0 = 1 + j * 0.55, z1 = z0 + 0.55, y0 = hor + near * 1.1 / z1, y1 = Math.min(H, hor + near * 1.1 / z0);
      for (let i = -18; i < 18; i++) {
        const xa = (i * 150 * S), xb = ((i + 1) * 150 * S);
        f.fillStyle = (i + j) % 2 ? '#141026' : '#f2eefa';
        f.fill(ctx.path([[vx + xa / z1, y0], [vx + xb / z1, y0], [vx + xb / z0, y1], [vx + xa / z0, y1]]));
      }
    }
    column(f, 300 * S, H - 120 * S, 620 * S, 96 * S, S);
    column(f, W - 330 * S, H - 160 * S, 430 * S, 70 * S, S);
    palm(f, W - 120 * S, H - 140 * S, 470 * S, -0.12, '#1d8f9a');
    // a dialog box from an old desktop, floating in the sky
    const bx = W * 0.6, by = 120 * S, bw = 430 * S, bh = 170 * S;
    f.fillStyle = '#c3c3cf'; f.fillRect(bx, by, bw, bh);
    f.fillStyle = '#ffffff'; f.fillRect(bx, by, bw, 3 * S); f.fillRect(bx, by, 3 * S, bh);
    f.fillStyle = '#55556a'; f.fillRect(bx, by + bh - 3 * S, bw, 3 * S); f.fillRect(bx + bw - 3 * S, by, 3 * S, bh);
    const tb = f.createLinearGradient(bx, 0, bx + bw, 0); tb.addColorStop(0, '#1a1a8a'); tb.addColorStop(1, '#6d8fe0');
    f.fillStyle = tb; f.fillRect(bx + 6 * S, by + 6 * S, bw - 12 * S, 30 * S);
    f.fillStyle = '#fff'; f.font = ctx.font(19, 'Helvetica', 'bold'); f.fillText((o.title || 'untitled').toLowerCase() + '.exe', bx + 16 * S, by + 28 * S);
    f.fillStyle = '#c3c3cf'; f.fillRect(bx + bw - 34 * S, by + 10 * S, 22 * S, 22 * S);
    f.fillStyle = '#111'; f.font = ctx.font(18, 'Helvetica'); f.fillText(o.message, bx + 24 * S, by + 82 * S);
    f.fillStyle = '#d6d6e0'; f.fillRect(bx + bw / 2 - 50 * S, by + bh - 52 * S, 100 * S, 34 * S);
    f.strokeStyle = '#33334a'; f.lineWidth = 2 * S; f.strokeRect(bx + bw / 2 - 50 * S, by + bh - 52 * S, 100 * S, 34 * S);
    f.fillStyle = '#111'; f.textAlign = 'center'; f.fillText('OK', bx + bw / 2, by + bh - 29 * S); f.textAlign = 'left';
  }
  Restyle.add({
    name: 'vaporwave', title: 'Vaporwave', family: 'digital',
    defaults: { kanji: '夕暮れの海', message: 'The evening has been saved.' },
    post: VAPOR_POST,
    paint: { ink: '#3b2459', line: 1.5, shade: 0.3, dark: '#7a4fb0' },
    backdrop: vaporBackdrop,
    dress(g, t, o, ctx) {
      const { W, S } = ctx;
      g.save();
      g.textAlign = 'center';
      g.font = `${Math.round(54 * S)}px "Hiragino Sans", "Hiragino Kaku Gothic ProN", sans-serif`;
      g.fillStyle = '#05d9fe'; g.fillText(fullwidth((o.title || '').toUpperCase()), W * 0.3 + 4 * S, 120 * S);
      g.fillStyle = '#ffffff'; g.fillText(fullwidth((o.title || '').toUpperCase()), W * 0.3, 116 * S);
      g.font = `${Math.round(34 * S)}px "Hiragino Mincho ProN", "Hiragino Sans", serif`;
      g.fillStyle = '#fffb96'; g.fillText(o.kanji, W * 0.3, 172 * S);
      g.restore();
    },
  });

  // ---------- y2k ----------
  // Each patch of flat colour is puffed up like a blob of liquid metal: its height rises from its edge, the
  // height's slope gives a normal, and the normal reflects a chrome studio, a lilac sky over a dark horizon band
  // over silver ground. The patch's own colour tints the metal, and thin-film colours ripple over the curves.
  const Y2K_POST = `
float puff(vec2 p) {
  vec3 c = S(p);
  float n = 0.;
  for (int j = 1; j <= 3; j++) for (int i = 0; i < 8; i++) {
    float a = float(i) * .785398 + float(j) * .5, q = 16. * k * float(j) / 3.;
    n += step(length(S(p + vec2(cos(a), sin(a)) * q) - c), .14);
  }
  float h = n / 24.;
  return sqrt(1. - (1. - h) * (1. - h));
}
vec3 studio(float y) {
  vec3 sky = mix(vec3(1., .98, 1.), vec3(.6, .5, .95), clamp(y * 1.4, 0., 1.));
  vec3 gnd = mix(vec3(.2, .18, .36), vec3(.9, .92, 1.), clamp(-y * 1.8, 0., 1.));
  vec3 c = y > 0. ? sky : gnd;
  return mix(c, vec3(.06, .05, .16), exp(-y * y * 420.) * .9);
}
void main() {
  vec2 p = px();
  float d = 3. * k, h = puff(p);
  vec3 n = normalize(vec3(-(puff(p + vec2(d, 0.)) - puff(p - vec2(d, 0.))), -(puff(p + vec2(0., d)) - puff(p - vec2(0., d))), .3));
  // the reflected direction's height, up positive; flat surfaces show the studio sliding from sky to ground
  float up = 2. * n.z * -n.y + (.42 - p.y / res.y) * .9;
  vec3 env = studio(up + .25 * n.x * n.z);
  vec3 c = S(p);
  vec3 irid = .5 + .5 * cos(TAU * (vec3(0., .33, .67) + dot(n.xy, vec2(.9, .5)) * 1.4 + h * .6));
  vec3 g = env * mix(vec3(1.), saturation(c, 1.3) * .9 + .3, .5);
  g = mix(g, g * (.55 + .9 * irid), .45 * (1. - n.z));
  vec3 L = normalize(vec3(-.5, -.7, .6));
  g += pow(max(0., dot(reflect(-L, n), vec3(0., 0., 1.))), 30.) * 1.2;
  g *= 1. - .5 * edges(p, 1.5 * k);
  g = mix(g, vec3(.86, .82, .98), .06);
  o = vec4(g, 1.);
}`;
  // a four-pointed sparkle
  function sparkle(g, x, y, r) {
    g.beginPath();
    g.moveTo(x, y - r); g.quadraticCurveTo(x, y, x + r * 0.3, y); g.quadraticCurveTo(x, y, x, y + r);
    g.quadraticCurveTo(x, y, x - r * 0.3, y); g.quadraticCurveTo(x, y, x, y - r);
    g.moveTo(x - r * 0.7, y); g.quadraticCurveTo(x, y, x, y - r * 0.22); g.quadraticCurveTo(x, y, x + r * 0.7, y);
    g.quadraticCurveTo(x, y, x, y + r * 0.22); g.quadraticCurveTo(x, y, x - r * 0.7, y);
    g.fill();
  }
  // a glass bubble with a rim of thin-film colour and a window of light in it
  function bubble(g, x, y, r, hue) {
    const b = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.05, x, y, r);
    b.addColorStop(0, 'rgba(255,255,255,0.9)'); b.addColorStop(0.25, 'rgba(255,255,255,0.18)');
    b.addColorStop(0.8, `hsla(${hue}, 90%, 75%, 0.22)`); b.addColorStop(1, `hsla(${hue + 60}, 95%, 70%, 0.55)`);
    g.fillStyle = b; disc(g, x, y, r);
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = Math.max(1, r * 0.04);
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.beginPath(); g.ellipse(x - r * 0.38, y - r * 0.45, r * 0.22, r * 0.11, -0.7, 0, TAU); g.fill();
  }
  Restyle.add({
    name: 'y2k', title: 'Y2K chrome', family: 'digital',
    post: Y2K_POST,
    paint: { ink: '#3a3466', line: 1.5, shade: 0.35, dark: '#6d64a8' },
    dress(g, t, o, ctx) {
      const { W, H, S } = ctx, rnd = Restyle.rng(21);
      g.save();
      for (let i = 0; i < 7; i++) {
        const x = rnd() * W, y = rnd() * H * 0.9, r = (24 + rnd() * 50) * S;
        bubble(g, x, y - ((t * 14 * S) % 40) * 0, r, 260 + rnd() * 80);
      }
      for (let i = 0; i < 14; i++) {
        const x = rnd() * W, y = rnd() * H * 0.85, r = (14 + rnd() * 34) * S, tw = 0.55 + 0.45 * Math.sin(t * 3 + i * 1.9);
        g.shadowColor = '#c9a8ff'; g.shadowBlur = 16 * S; g.fillStyle = '#ffffff';
        sparkle(g, x, y, r * tw);
      }
      g.shadowBlur = 0;
      // the title in chrome, italic and heavy
      g.textAlign = 'center';
      g.font = `italic ${Math.round(120 * S)}px "Arial Black", "Helvetica Neue", sans-serif`;
      const ty = 170 * S, gr = g.createLinearGradient(0, ty - 100 * S, 0, ty);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, '#a9b6e6'); gr.addColorStop(0.5, '#25305e'); gr.addColorStop(0.72, '#b9c6f2'); gr.addColorStop(1, '#ffffff');
      const s = (o.title || '').toLowerCase();
      g.lineWidth = 10 * S; g.strokeStyle = '#3d3a7a'; g.lineJoin = 'round'; g.strokeText(s, W / 2, ty);
      g.fillStyle = gr; g.fillText(s, W / 2, ty);
      g.lineWidth = 2 * S; g.strokeStyle = '#ffffff'; g.strokeText(s, W / 2, ty);
      g.restore();
    },
  });

  // ---------- frutiger ----------
  // the grade is glossy stock imagery: brighter, saturated, blues pushed to azure and greens to fresh grass,
  // a deeper azure at the top of the sky, bloom, and a lens flare from the sun with ghosts across the frame
  const FRUTIGER_POST = `
uniform vec3 sun;
void main() {
  vec2 p = px();
  vec3 c = S(p);
  c = pow(saturation(c, 1.3), vec3(.85));
  float blue = smoothstep(0., .25, c.b - c.r), green = smoothstep(0., .12, c.g - max(c.r, c.b));
  c = mix(c, vec3(.12, .55, 1.) * (.65 + .55 * luma(c)), blue * .4);
  c = mix(c, vec3(.32, .86, .14) * (.55 + .6 * luma(c)), green * .45);
  c = mix(c, vec3(.02, .38, .92), blue * (1. - smoothstep(0., res.y * .5, p.y)) * .35);
  c += max(blur(p, 16. * k) - .55, 0.) * .6;
  // the flare: a halo and a starburst round the sun, and ghosts strung along the line through the middle
  vec2 sv = sun.xy, dv = p - sv;
  float r = length(dv) / res.y, a = atan(dv.y, dv.x);
  c += vec3(1., .95, .8) * (exp(-r * 9.) * .45 + pow(abs(cos(a * 3.)), 60.) * exp(-r * 4.) * .35);
  vec2 axis = res * .5 - sv;
  for (int i = 0; i < 5; i++) {
    float f = .45 + float(i) * .38, gr = (.02 + .025 * float(i % 3)) * res.y;
    float gd = length(p - (sv + axis * f * 2.)) / gr;
    vec3 gc = .5 + .5 * cos(TAU * (vec3(0., .33, .67) + float(i) * .21));
    c += gc * .1 * smoothstep(1., .75, gd) * (.5 + .5 * smoothstep(.5, 1., gd)) * (1. - .85 * subject(p));
  }
  o = vec4(c, 1.);
}`;
  // a bright azure sky with big soft clouds over rolling grass, a little lake below
  function frutigerBackdrop(f, t, o, ctx, m) {
    const { W, H, S } = ctx, hor = horOf(o, ctx), [sx, sy, sr] = sunOf(o, ctx);
    const sky = f.createLinearGradient(0, 0, 0, hor);
    sky.addColorStop(0, '#0d5fd6'); sky.addColorStop(0.6, '#3fa3f4'); sky.addColorStop(1, '#bfe7ff');
    f.fillStyle = sky; f.fillRect(0, 0, W, hor + 1);
    const sun = f.createRadialGradient(sx, sy, 0, sx, sy, sr * 1.6);
    sun.addColorStop(0, '#ffffff'); sun.addColorStop(0.45, '#fffbe0'); sun.addColorStop(1, 'rgba(255,255,255,0)');
    f.fillStyle = sun; disc(f, sx, sy, sr * 1.6);
    lit(m, g => disc(g, sx, sy, sr * 0.6));
    const rnd = Restyle.rng(5);
    for (let i = 0; i < 5; i++) {
      const cx = rnd() * W, cy = (80 + rnd() * 260) * S, s = (0.8 + rnd() * 0.8) * S;
      for (const [dx, dy, r] of [[0, 0, 70], [70, -30, 80], [150, 0, 66], [80, 20, 70], [-60, 18, 50]]) {
        const cg = f.createRadialGradient(cx + dx * s, cy + (dy - r * 0.4) * s, 0, cx + dx * s, cy + dy * s, r * s);
        cg.addColorStop(0, '#ffffff'); cg.addColorStop(0.75, '#f4fbff'); cg.addColorStop(1, '#d8eefc');
        f.fillStyle = cg; disc(f, cx + dx * s, cy + dy * s, r * s);
      }
    }
    const hill = (y0, amp, ph, c0, c1) => {
      const pts = [[0, H]];
      for (let x = 0; x <= W; x += 40 * S) pts.push([x, y0 - amp * Math.sin(x / (W * 0.9) * Math.PI + ph)]);
      pts.push([W, H]);
      const gr = f.createLinearGradient(0, y0 - amp, 0, H);
      gr.addColorStop(0, c0); gr.addColorStop(1, c1);
      f.fillStyle = gr; f.fill(ctx.curve(pts, false));
    };
    hill(hor + 10 * S, 90 * S, 0.3, '#8fe04a', '#2f9a22');
    hill(hor + 90 * S, 60 * S, 1.6, '#6fd33a', '#1f7a18');
    // blades of grass along the near hill
    f.strokeStyle = 'rgba(30, 110, 20, 0.5)'; f.lineWidth = 2 * S;
    for (let i = 0; i < 420; i++) { const x = rnd() * W, y = hor + (130 + rnd() * 330) * S; f.beginPath(); f.moveTo(x, y); f.quadraticCurveTo(x + 3 * S, y - 10 * S, x + (rnd() - 0.3) * 10 * S, y - (14 + rnd() * 14) * S); f.stroke(); }
  }
  Restyle.add({
    name: 'frutiger', title: 'Frutiger Aero', family: 'digital',
    post: FRUTIGER_POST,
    uniforms: (o, t, ctx) => ({ sun: sunOf(o, ctx) }),
    paint: { ink: '#1f4f7a', line: 1.2, shade: 0.25, dark: '#2a6fb0' },
    backdrop: frutigerBackdrop,
    dress(g, t, o, ctx) {
      const { W, H, S } = ctx, rnd = Restyle.rng(9);
      g.save();
      // aurora swooshes, translucent ribbons laid on light
      g.globalCompositeOperation = 'screen';
      for (let i = 0; i < 3; i++) {
        const y0 = (180 + i * 90) * S, gr = g.createLinearGradient(0, 0, W, 0);
        gr.addColorStop(0, 'rgba(120,255,200,0)'); gr.addColorStop(0.4, `rgba(${i ? 150 : 90},255,${i ? 255 : 170},0.38)`); gr.addColorStop(1, 'rgba(150,200,255,0)');
        g.fillStyle = gr; g.beginPath();
        g.moveTo(-50 * S, y0 + 120 * S);
        g.bezierCurveTo(W * 0.3, y0 - 160 * S, W * 0.6, y0 + 160 * S, W + 50 * S, y0 - 60 * S);
        g.bezierCurveTo(W * 0.62, y0 + 120 * S + 40 * S, W * 0.32, y0 - 120 * S + 50 * S, -50 * S, y0 + 170 * S);
        g.fill();
      }
      g.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 9; i++) {
        const r = (16 + rnd() * 60) * S, x = rnd() * W, rise = (t * (18 + rnd() * 20) * S) % (H + 200 * S), y = H + 100 * S - ((rnd() * H + rise) % (H + 200 * S));
        bubble(g, x + Math.sin(t * 0.7 + i) * 12 * S, y, r, 170 + rnd() * 60);
      }
      g.restore();
    },
  });

  // ---------- lowpoly ----------
  // The screen is cut into triangles over a jittered grid, finer on the subject. Each triangle is filled with
  // the scene's colour sampled inside it, and lit as a facet: its tilt comes from the scene's brightness at its
  // corners, as if brightness were height.
  const LOWPOLY_POST = `
vec2 vtx(vec2 c, float cell) { return (c + .5 + .72 * (vec2(h21(c + cell), h21(c + cell + 19.1)) - .5)) * cell; }
float side(vec2 p, vec2 a, vec2 b) { return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x); }
bool inTri(vec2 p, vec2 a, vec2 b, vec2 c) {
  float d1 = side(p, a, b), d2 = side(p, b, c), d3 = side(p, c, a);
  return !((d1 < 0. || d2 < 0. || d3 < 0.) && (d1 > 0. || d2 > 0. || d3 > 0.));
}
void main() {
  vec2 p = px();
  float sub = step(.5, subject(p)), cell = mix(48., 15., sub) * k;
  vec2 q = floor(p / cell), A = p, B = p, C = p;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = q + vec2(x, y);
    vec2 v00 = vtx(c, cell), v10 = vtx(c + vec2(1., 0.), cell), v01 = vtx(c + vec2(0., 1.), cell), v11 = vtx(c + vec2(1., 1.), cell);
    if (h21(c + 5.3) > .5) {
      if (inTri(p, v00, v10, v11)) { A = v00; B = v10; C = v11; }
      else if (inTri(p, v00, v11, v01)) { A = v00; B = v11; C = v01; }
    } else {
      if (inTri(p, v00, v10, v01)) { A = v00; B = v10; C = v01; }
      else if (inTri(p, v10, v11, v01)) { A = v10; B = v11; C = v01; }
    }
  }
  vec2 m = (A + B + C) / 3.;
  // the facet's colour, from points inside it on the same side of the subject's edge as this pixel
  vec3 col = vec3(0.); float w = 0.;
  for (int i = 0; i < 4; i++) {
    vec2 s = i == 0 ? m : mix(m, i == 1 ? A : i == 2 ? B : C, .55);
    float ws = 1. - abs(subject(s) - sub) + 1e-3;
    col += S(s) * ws; w += ws;
  }
  col /= w;
  float z = cell * 1.4;
  vec3 n = normalize(cross(vec3(B - A, (luma(S(B)) - luma(S(A))) * z), vec3(C - A, (luma(S(C)) - luma(S(A))) * z)));
  if (n.z < 0.) n = -n;
  vec3 L = normalize(vec3(-.55, -.65, .6));
  float sh = .66 + .48 * max(0., dot(n, L)) + .08 * (h21(m) - .5);
  o = vec4(col * sh, 1.);
}`;
  Restyle.add({
    name: 'lowpoly', title: 'Low poly', family: 'digital',
    post: LOWPOLY_POST,
    paint: { line: 0, shade: 0.3, dark: '#1c1830' },
  });

  // ---------- flowfield ----------
  // Every pixel walks its streamline both ways through a slowly turning noise field, bending to run along the
  // scene's edges. Seeds are scattered on a fine grid, and a seed met along the walk lights the pixel in the
  // scene's colour at the seed, so each seed draws one trail. Brighter parts get more seeds.
  const FLOW_POST = `
vec2 field(vec2 q) {
  vec2 s = q / (520. * k);
  float a = (noise(s + vec2(t * .015, 0.)) * .7 + noise(s * 2.3 + 5.1) * .3) * TAU * 1.4;
  vec2 f = vec2(cos(a), sin(a));
  vec2 g = grad(q, 3. * k);
  float m = length(g);
  if (m > 1e-4) {
    vec2 tg = vec2(-g.y, g.x) / m;
    if (dot(tg, f) < 0.) tg = -tg;
    f = normalize(mix(f, tg, smoothstep(.03, .2, m)));
  }
  return f;
}
void main() {
  vec2 p = px();
  float sub = subject(p), cs = mix(3.2, 2.4, sub) * k, step_ = 2.6 * k;
  vec3 acc = vec3(0.); float w = 0.;
  for (int d = 0; d < 2; d++) {
    vec2 q = p;
    float sg = d == 0 ? 1. : -1.;
    for (int i = 0; i < 26; i++) {
      vec2 sc = floor(q / cs);
      vec2 sp = (sc + .5) * cs;
      vec3 c = S(sp);
      float dens = mix(.004, .05, smoothstep(.1, .9, luma(c) + .25 * (max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))))) * (1. + 1.2 * subject(sp));
      if (h21(sc) < dens) { float f = 1. - float(i) / 26.; acc += c * f; w += f; }
      q += sg * field(q) * step_;
    }
  }
  vec3 ground = vec3(.045, .05, .07);
  vec3 trail = w > 0. ? acc / w : ground;
  trail = saturation(trail, 1.25) * 1.15;
  vec3 col = mix(ground + S(p) * .06, trail, clamp(w * 1.4, 0., 1.));
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'flowfield', title: 'Generative flow field', family: 'digital',
    post: FLOW_POST,
    paint: { line: 2.5, ink: '#151313', shade: 0.3 },
  });

  // ---------- bokeh ----------
  // The background is gathered over a hexagon, the bright parts weighted up so they spread. Lights sit on a
  // jittered grid wherever the scene is bright or glowing, and each opens into a hexagonal disc with a brighter
  // rim, as a lens draws them. The subject stays sharp in front.
  const BOKEH_POST = `
float hexd(vec2 d) { d = abs(rot2(d, .2618)); return max(d.x * .866025 + d.y * .5, d.y); }
void main() {
  vec2 p = px();
  float R = 34. * k;
  vec3 bg = vec3(0.); float ws = 0.;
  for (int i = 0; i < 40; i++) {
    float a = float(i) * 2.39996, r = sqrt((float(i) + .5) / 40.) * R;
    vec3 c = S(p + vec2(cos(a), sin(a)) * r);
    float w = 1. + 5. * pow(luma(c), 4.);
    bg += c * w; ws += w;
  }
  bg /= ws;
  vec3 dsc = vec3(0.);
  float cell = 44. * k;
  vec2 g = floor(p / cell);
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 c = g + vec2(x, y);
    vec2 lp = (c + .5 + .8 * (vec2(h21(c), h21(c + 7.7)) - .5)) * cell;
    vec3 lc = S(lp);
    float on = step(.4, h21(c + 3.3)) * smoothstep(.6, .85, luma(lc) + glowing(lp) * .5) * (1. - subject(lp));
    if (on <= 0.) continue;
    float rr = R * (.75 + .7 * h21(c + 11.1)), d = hexd(p - lp) / rr;
    float body = 1. - smoothstep(.9, 1., d), rim = smoothstep(.7, .95, d) * body;
    dsc += on * body * (.5 + .35 * rim + .1 * h21(c + 2.)) * mix(lc, vec3(1., .97, .9), .45);
  }
  vec3 col = bg * .9;
  col = 1. - (1. - col) * (1. - clamp(dsc * .55, 0., 1.));
  float m = smoothstep(.25, .75, blurSubject(p, 1.5 * k));
  col = mix(col, S(p), m);
  col *= vignette(p, .3);
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'bokeh', title: 'Bokeh', family: 'digital',
    post: BOKEH_POST,
    paint: { ink: '#1a1612', line: 1.2, shade: 0.35, dark: '#2a2018' },
  });

  // ---------- graven ----------
  // Rows of letters bend along the scene's contours: each pixel's rows run along its local contour, taken from
  // the slope of the scene softened heavily, and lie flat where the scene is flat. Darker tones set the letters
  // more densely and in bold, and the letters run thick along hard edges, so the forms are drawn in text.
  const GRAVEN_CHARS = 'etaoinshrdlcumwfgypbvkjxqzeatsno';
  const GRAVEN_POST = `
uniform sampler2D glyphs;
float soft(vec2 p) { return luma(blur(p, 22. * k)); }
void main() {
  vec2 p = px();
  float d = 9. * k;
  vec2 g = vec2(soft(p + vec2(d, 0.)) - soft(p - vec2(d, 0.)), soft(p + vec2(0., d)) - soft(p - vec2(0., d)));
  float m = length(g);
  vec2 tg = m > 1e-5 ? vec2(-g.y, g.x) / m : vec2(1., 0.);
  if (tg.x < 0.) tg = -tg;
  tg = normalize(mix(vec2(1., 0.), tg, smoothstep(.004, .05, m)));
  float ta = round(atan(tg.y, tg.x) / .19635) * .19635;
  tg = vec2(cos(ta), sin(ta));
  vec2 nv = vec2(-tg.y, tg.x);
  float lh = 18. * k, cw = 11. * k;
  float u = dot(p, tg), v = dot(p, nv);
  float row = floor(v / lh), col = floor(u / cw);
  vec2 cellId = vec2(row, col);
  vec3 c = S(p);
  float tone = smoothstep(.05, .7, 1. - luma(c)), e = edges(p, 2. * k);
  float dens = max(mix(.2, 1., tone), smoothstep(.12, .4, e));
  // words: a space now and then, and letters only as densely as the tone asks
  float show = step(.17, h21(cellId * .91 + 3.)) * step(h21(cellId + 1.7), dens);
  float bold = step(.55, max(tone, e * 1.5));
  float idx = floor(h21(cellId + 9.2) * 32.);
  vec2 l = vec2(fract(u / cw), fract(v / lh));
  vec2 uv = vec2((idx + .1 + l.x * .8) / 32., 1. - (bold + .08 + l.y * .84) / 2.);
  float ink = texture(glyphs, uv).r * show;
  vec3 sheet = mix(vec3(.9, .87, .8), vec3(.96, .94, .89), paper(p, 1.));
  sheet = mix(sheet, c, .1);
  vec3 inkc = mix(saturation(c, 1.4) * .68, vec3(.06, .05, .05), .3);
  o = vec4(mix(sheet, inkc, ink), 1.);
}`;
  Restyle.add({
    name: 'graven', title: 'Graven glyphs', family: 'digital',
    post: GRAVEN_POST,
    paint: { ink: '#151313', line: 3, shade: 0.35 },
    // the alphabet in two weights, one glyph a cell, white on black
    textures(ctx) {
      const c = ctx.env.makeCanvas(64 * 32, 128), g = c.getContext('2d');
      g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let r = 0; r < 2; r++) {
        g.font = `${r ? 'bold ' : ''}54px Georgia, serif`;
        for (let i = 0; i < 32; i++) g.fillText(GRAVEN_CHARS[i], i * 64 + 32, r * 64 + 30);
      }
      return { glyphs: c };
    },
  });

  // ---------- tealorange ----------
  // each hue is pulled toward teal or orange, whichever is nearer, the shadows go teal and the highlights warm,
  // a filmic curve deepens the blacks, the lights halate, and the frame is letterboxed to 2.39:1
  const TEAL_POST = `
vec3 hsv(vec3 c) {
  vec4 K = vec4(0., -1. / 3., 2. / 3., -1.);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  return vec3(abs(q.z + (q.w - q.y) / (6. * d + 1e-10)), d / (q.x + 1e-10), q.x);
}
vec3 rgb(vec3 c) { vec3 p = abs(fract(c.xxx + vec3(1., 2. / 3., 1. / 3.)) * 6. - 3.); return c.z * mix(vec3(1.), clamp(p - 1., 0., 1.), c.y); }
void main() {
  vec2 p = px();
  vec3 c = mix(S(p), blur(p, 1.5 * k), .45);
  vec3 h = hsv(c);
  float dO = abs(fract(h.x - .075 + .5) - .5), dT = abs(fract(h.x - .52 + .5) - .5);
  float target = dO < dT ? .075 : .52;
  h.x = fract(h.x + (fract(target - h.x + .5) - .5) * .65);
  h.y = min(1., h.y * 1.1);
  c = rgb(h);
  float l = luma(c);
  c = mix(c, c * vec3(.62, .98, 1.1) + vec3(0., .02, .04), (1. - smoothstep(.08, .55, l)) * .7);
  c += vec3(.1, .045, -.04) * smoothstep(.45, 1., l);
  c = mix(c, c * c * (3. - 2. * c), .55);
  c += max(blur(p, 14. * k) - .72, 0.) * vec3(1., .42, .18) * 1.1;
  c += grain(p) * .055;
  c *= vignette(p, .55);
  float bar = (res.y - res.x / 2.39) * .5;
  if (p.y < bar || p.y > res.y - bar) c = vec3(0.);
  o = vec4(c, 1.);
}`;
  Restyle.add({
    name: 'tealorange', title: 'Teal and orange grade', family: 'digital',
    post: TEAL_POST,
    paint: { line: 0, shade: 0.4, dark: '#1d2a33' },
  });

  // ---------- docu ----------
  // Depth is guessed from height on the screen, the subject being near. Far planes soften and fade into haze,
  // the ground at the foot of the frame blurs as if close to the lens, and light shafts fan from the sun through
  // the gaps, broken into separate beams.
  const DOCU_POST = `
uniform vec3 sun;
uniform float hor, floorY;
float sky(vec2 q) { vec3 c = S(q); return (glowing(q) + smoothstep(.62, .95, luma(c)) * .6) * (1. - subject(q)); }
void main() {
  vec2 p = px();
  float sub = blurSubject(p, 3. * k);
  float far = (1. - sub) * smoothstep(floorY + 60. * k, hor - 220. * k, p.y);
  float near = (1. - sub) * smoothstep(floorY + 20. * k, res.y, p.y);
  vec3 c = mix(S(p), blur(p, 2.5 * k + 7. * k * near), max(far * .7, near));
  vec3 haze = vec3(.74, .8, .86);
  c = mix(c, haze, far * .3);
  vec2 toS = sun.xy - p;
  float acc = 0.;
  for (int i = 0; i < 28; i++) { float f = float(i) / 28.; acc += sky(p + toS * f) * (1. - f * .5); }
  acc /= 28.;
  float ang = atan(-toS.y, -toS.x);
  float beams = .35 + .65 * smoothstep(.35, .75, noise(vec2(ang * 9., 1.7)));
  float fall = exp(-length(toS) / (res.y * .7));
  c += vec3(1., .86, .62) * acc * beams * fall * .7 * (1. - sub * .6);
  c = mix(c, c * vec3(.94, 1., 1.06), (1. - smoothstep(.2, .7, luma(c))) * .5);
  c += grain(p) * .025;
  c *= vignette(p, .35);
  o = vec4(c, 1.);
}`;
  // ridge after ridge to the horizon, each paler with distance, mist between them, and dark grass in front
  function docuBackdrop(f, t, o, ctx, m) {
    const { W, H, S } = ctx, hor = horOf(o, ctx), [sx, sy, sr] = sunOf(o, ctx), fl = o.floor ?? H * 0.84;
    const sky = f.createLinearGradient(0, 0, 0, hor);
    sky.addColorStop(0, '#24507f'); sky.addColorStop(0.6, '#8fa9bf'); sky.addColorStop(1, '#f1cf9c');
    f.fillStyle = sky; f.fillRect(0, 0, W, H);
    const sg = f.createRadialGradient(sx, sy, 0, sx, sy, sr * 1.8);
    sg.addColorStop(0, '#fff6dc'); sg.addColorStop(0.35, '#ffe9b8'); sg.addColorStop(1, 'rgba(255,230,180,0)');
    f.fillStyle = sg; disc(f, sx, sy, sr * 1.8);
    f.fillStyle = '#fff8e6'; disc(f, sx, sy, sr * 0.55);
    lit(m, g => disc(g, sx, sy, sr * 0.6));
    const cols = ['#a9b8c6', '#8399ad', '#5f7a90', '#3f5a6c', '#26394a', '#152431'];
    cols.forEach((col, i) => {
      const r = Restyle.rng(31 + i), y0 = hor - 230 * S + i * (fl - hor + 230 * S) / (cols.length - 0.3), amp = (90 - i * 8) * S, pts = [[0, H]];
      let y = y0 - amp * r();
      for (let x = -20 * S; x <= W + 20 * S; x += (30 + 30 * r()) * S) { y += (r() - 0.5) * amp * 0.5; y = Math.min(y0 + amp * 0.3, Math.max(y0 - amp, y)); pts.push([x, y]); }
      pts.push([W, H]);
      f.fillStyle = col; f.fill(ctx.curve(pts, false));
      // mist lying in the valley in front of each ridge
      const mg = f.createLinearGradient(0, y0 - 10 * S, 0, y0 + 70 * S);
      mg.addColorStop(0, 'rgba(225,232,238,0)'); mg.addColorStop(0.6, `rgba(225,232,238,${0.4 - i * 0.05})`); mg.addColorStop(1, 'rgba(225,232,238,0)');
      f.fillStyle = mg; f.fillRect(0, y0 - 10 * S, W, 80 * S);
    });
    f.fillStyle = '#0d1820'; f.fillRect(0, fl - 10 * S, W, H);
    f.strokeStyle = '#0d1820'; f.lineWidth = 3 * S; f.lineCap = 'round';
    const r = Restyle.rng(77);
    for (let i = 0; i < 260; i++) { const x = r() * W, h = (20 + r() * 60) * S; f.beginPath(); f.moveTo(x, fl); f.quadraticCurveTo(x + (r() - 0.5) * 10 * S, fl - h * 0.6, x + (r() - 0.5) * 30 * S, fl - h); f.stroke(); }
  }
  Restyle.add({
    name: 'docu', title: 'Parallax documentary', family: 'digital',
    defaults: { place: 'EPISODE ONE  ·  THE HIGH COUNTRY' },
    post: DOCU_POST,
    uniforms: (o, t, ctx) => ({ sun: sunOf(o, ctx), hor: horOf(o, ctx), floorY: o.floor ?? ctx.H * 0.84 }),
    paint: { line: 0, shade: 0.45, dark: '#0d1820' },
    backdrop: docuBackdrop,
    dress(g, t, o, ctx) {
      const { W, S } = ctx;
      g.save();
      g.fillStyle = '#f6f2ea'; g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 12 * S;
      g.font = `italic ${Math.round(92 * S)}px Baskerville, Georgia, serif`;
      g.fillText(o.title || '', W * 0.06, 150 * S);
      g.shadowBlur = 0;
      g.font = ctx.font(17, 'Helvetica', '500');
      if ('letterSpacing' in g) g.letterSpacing = `${Math.round(5 * S)}px`;
      g.fillStyle = '#e4ecf3'; g.fillText(o.place, W * 0.06 + 4 * S, 196 * S);
      g.fillRect(W * 0.06 + 4 * S, 214 * S, 60 * S, 2 * S);
      g.restore();
    },
  });

  // ---------- noir ----------
  // Everything goes to grey, and most of it into the dark. The light falls from the window in a broad band of
  // bars, as through the slats of a blind. Smoke drifts and shows only where the light catches it, the lit edges
  // of the subject glint, and the grain crawls.
  const NOIR_POST = `
uniform vec2 window, focus;
void main() {
  vec2 p = px();
  vec3 c = S(p);
  float l = luma(c);
  // the band of light runs from the window through the subject, so the slats always fall across him
  vec2 dir = normalize(focus - window), nrm = vec2(-dir.y, dir.x);
  vec2 q = p - window;
  float across = dot(q, nrm);
  float beam = smoothstep(.62, .2, abs(across) / (res.y * .42)) * smoothstep(-80. * k, 120. * k, dot(q, dir));
  float sub = subject(p);
  // he stands nearer the window than the wall, so the slats' shadows fall on him half a slat off the wall's,
  // and his shape breaks the pattern
  float slat = smoothstep(.18, .3, abs(fract((across + dot(q, dir) * .08) / (38. * k) + sub * .5) - .5));
  float light = .1 + beam * slat * mix(1.15, .95, sub) + glowing(p) * .9 + sub * .12;
  float smoke = smoothstep(.45, .8, fbm(p * .0035 / k + vec2(t * .04, -t * .025)));
  float v = l * light * 1.7 + smoke * beam * slat * .22 * (1. - sub) + smoke * .03;
  // a hard rim on his side toward the window and a dark line on the far side, so he reads against the bars
  vec2 tw = normalize(window - p), d = vec2(2.5 * k, 0.);
  vec2 gs = vec2(subject(p + d) - subject(p - d), subject(p + d.yx) - subject(p - d.yx));
  float face = dot(gs, tw);
  v += clamp(-face, 0., 1.) * (.55 + .4 * beam);
  v *= 1. - clamp(face, 0., 1.) * .8;
  v += max(blur(p, 10. * k).r - .8, 0.) * glowing(p) * .6;
  v = smoothstep(.04, .85, v);
  v += grain(p) * .09;
  v *= vignette(p, 1.);
  o = vec4(vec3(v) * vec3(.97, .98, 1.02), 1.);
}`;
  // an office at night: a door with a frosted pane, a framed print, and a tall window onto the city
  function noirBackdrop(f, t, o, ctx, m) {
    const { W, H, S } = ctx, fl = o.floor ?? H * 0.84;
    const wall = f.createLinearGradient(0, 0, 0, fl);
    wall.addColorStop(0, '#8a8580'); wall.addColorStop(1, '#a8a29a');
    f.fillStyle = wall; f.fillRect(0, 0, W, fl);
    f.fillStyle = '#6a645d'; f.fillRect(0, fl - 150 * S, W, 150 * S);
    f.fillStyle = '#4c4741'; f.fillRect(0, fl - 154 * S, W, 8 * S);
    f.fillStyle = '#5d5047'; f.fillRect(0, fl, W, H - fl);
    f.strokeStyle = '#3e342d'; f.lineWidth = 2 * S;
    for (let y = fl + 18 * S; y < H; y += 26 * S) { f.beginPath(); f.moveTo(0, y); f.lineTo(W, y); f.stroke(); }
    // the door, with a frosted pane and a name on it, seen from inside
    const dx = 120 * S, dw = 300 * S, dt = fl - 640 * S;
    f.fillStyle = '#4a3d33'; f.fillRect(dx, dt, dw, 640 * S);
    f.fillStyle = '#d9d6cf'; f.fillRect(dx + 40 * S, dt + 50 * S, dw - 80 * S, 260 * S);
    f.save(); f.translate(dx + dw / 2, dt + 190 * S); f.scale(-1, 1);
    f.fillStyle = '#2a241f'; f.textAlign = 'center'; f.font = ctx.font(34, 'Georgia', 'bold'); f.fillText(o.door, 0, 0);
    f.font = ctx.font(18, 'Georgia'); f.fillText('INQUIRIES', 0, 40 * S); f.restore();
    f.fillStyle = '#b8a678'; disc(f, dx + dw - 40 * S, dt + 380 * S, 9 * S);
    lit(m, g => g.fillRect(dx + 40 * S, dt + 50 * S, dw - 80 * S, 260 * S), false);
    // a framed print
    f.fillStyle = '#2b2622'; f.fillRect(560 * S, 230 * S, 190 * S, 140 * S);
    f.fillStyle = '#8f8a82'; f.fillRect(574 * S, 244 * S, 162 * S, 112 * S);
    // the window: night sky, the city's towers and their lit windows, and the slats of the blind
    const wx = W - 640 * S, wy = 110 * S, ww = 460 * S, wh = 600 * S;
    f.fillStyle = '#1d1f26'; f.fillRect(wx, wy, ww, wh);
    const r = Restyle.rng(13);
    for (let x = wx; x < wx + ww; ) {
      const bw = (40 + r() * 70) * S, bh = (180 + r() * 300) * S;
      f.fillStyle = '#0c0d10'; f.fillRect(x, wy + wh - bh, bw, bh);
      f.fillStyle = '#e8dcb0';
      for (let yy = wy + wh - bh + 14 * S; yy < wy + wh - 10 * S; yy += 22 * S) for (let xx = x + 8 * S; xx < x + bw - 10 * S; xx += 16 * S) if (r() < 0.22) f.fillRect(xx, yy, 6 * S, 9 * S);
      x += bw + 6 * S;
    }
    lit(m, g => g.fillRect(wx, wy, ww, wh * 0.35), false);
    f.fillStyle = 'rgba(200,196,188,0.92)';
    for (let y = wy + 6 * S; y < wy + wh; y += 26 * S) f.fillRect(wx, y, ww, 13 * S);
    f.strokeStyle = '#2b2622'; f.lineWidth = 16 * S; f.strokeRect(wx, wy, ww, wh);
    f.lineWidth = 8 * S; f.beginPath(); f.moveTo(wx + ww / 2, wy); f.lineTo(wx + ww / 2, wy + wh); f.stroke();
    // a hat stand by the door
    f.strokeStyle = '#2a221c'; f.lineWidth = 9 * S;
    f.beginPath(); f.moveTo(480 * S, fl); f.lineTo(480 * S, fl - 470 * S); f.stroke();
    f.beginPath(); f.moveTo(440 * S, fl); f.lineTo(480 * S, fl - 40 * S); f.lineTo(520 * S, fl); f.stroke();
    f.fillStyle = '#1f1a16'; f.beginPath(); f.ellipse(480 * S, fl - 470 * S, 52 * S, 12 * S, 0, 0, TAU); f.fill();
    f.fillRect(452 * S, fl - 520 * S, 56 * S, 50 * S);
  }
  Restyle.add({
    name: 'noir', title: 'Film noir', family: 'digital',
    defaults: { door: 'M. VALE' },
    post: NOIR_POST,
    uniforms: (o, t, ctx) => ({ window: o.noirLight || [ctx.W * 0.92, ctx.H * 0.12], focus: o.focus || [ctx.W / 2, ctx.H * 0.6] }),
    paint: { line: 0, shade: 0.45, dark: '#111111' },
    backdrop: noirBackdrop,
  });

  // ---------- painterly3d ----------
  // Colour is dragged along each form's contours in strokes with bristle streaks and patches of varied paint,
  // the forms are rounded with light from the upper left, and the values settle into a few painted steps. Over
  // that, as if drawn by hand on twos, the subject gets an inked line that swells and thins and a warm rim on the
  // side toward the sun, flat shafts of light fan from the sun, and sparks drift up through them.
  const P3D_POST = `
uniform vec3 sun;
void main() {
  vec2 p = px();
  vec2 g = grad(p, 5. * k);
  float m = length(g);
  vec2 tg = m > .01 ? vec2(-g.y, g.x) / m : normalize(vec2(1., -.55));
  vec3 c = vec3(0.);
  for (int i = -6; i <= 6; i++) c += S(p + tg * float(i) * 2.2 * k);
  c /= 13.;
  vec2 sq = vec2(dot(p, tg), dot(p, vec2(-tg.y, tg.x))) / k;
  float bristle = noise(vec2(sq.x * .025, sq.y * .45));
  float patch_ = noise(vec2(sq.x / 70., sq.y / 16.) + 3.7);
  c *= .9 + .18 * bristle;
  c = mix(c, saturation(c * (.9 + .2 * patch_), 1.1 + .2 * patch_), .8);
  float h = inside(p, 22. * k);
  vec2 hl = vec2(inside(p + vec2(6. * k, 0.), 22. * k) - inside(p - vec2(6. * k, 0.), 22. * k), inside(p + vec2(0., 6. * k), 22. * k) - inside(p - vec2(0., 6. * k), 22. * k));
  c *= .82 + .22 * h + .35 * dot(hl, vec2(-.6, -.8));
  c = mix(c, floor(c * 6. + .5) / 6., .35);
  float tw = floor(t * 12.) / 12.;
  float sub = subject(p);
  vec2 ts = sun.xy - p;
  float rim = subjectEdge(p - normalize(ts) * 3. * k, 3. * k) * sub;
  c += vec3(1., .72, .35) * rim * .8;
  float e = subjectEdge(p, (1.2 + 1.8 * noise(p * .015 / k + tw * 3.)) * k);
  c = mix(c, vec3(.07, .05, .09), smoothstep(.25, .7, e));
  float ang = atan(-ts.y, -ts.x), dist = length(ts);
  float shaft = step(.62, h21(vec2(floor(ang * 14.), 4.))) * smoothstep(res.y * .9, sun.z, dist) * (1. - sub * .7);
  c = mix(c, vec3(1., .93, .7), shaft * .16);
  vec2 sp = p + vec2(0., tw * 60. * k);
  vec2 cell = floor(sp / (70. * k));
  vec2 sc = (cell + .5 + .6 * (vec2(h21(cell), h21(cell + 4.1)) - .5)) * 70. * k;
  vec2 dd = abs(sp - sc) / k;
  float star = step(.8, h21(cell + 8.8)) * smoothstep(1.4, .4, dd.x * dd.y * .15 + max(dd.x, dd.y) * .12);
  float near = smoothstep(res.y * .8, 0., length(sc - vec2(0., tw * 60. * k) - sun.xy));
  c = mix(c, vec3(1., .85, .45), star * near);
  o = vec4(c, 1.);
}`;
  Restyle.add({
    name: 'painterly3d', title: 'Painterly 3D', family: 'digital',
    post: P3D_POST,
    uniforms: (o, t, ctx) => ({ sun: sunOf(o, ctx) }),
    paint: { line: 0, shade: 0.4, dark: '#2b2340' },
  });
});
