// Restyle screens: styles from lit screens and signs, in neon, phosphor, pixels and tape.
//   neonsign   roadside neon: the scene's outlines bent from glowing tubes on a dark brick wall, over a wet floor
//   cyberpunk  a rain-soaked night city lit by pink and cyan signs, every light doubled in the wet street
//   terminal   a green-phosphor terminal: the frame typed in characters by brightness, with glow and scanlines
//   ascii      plain ASCII art: denser characters for darker tones, and edges drawn in slashes and bars
//   macpaint   a 1-bit paint program: dither patterns and pixel outlines in a window with tools and patterns
//   pixel      an 8-bit platformer: one coarse grid and a small fixed palette, the subject a sprite, with a score line
//   voxel      the scene built from little cubes lit from above, the subject standing out from the wall
//   vhs        a VHS camcorder tape: smeared colour, tracking noise, scanlines, PLAY and a blocky date stamp
//   crt50s     a 1950s television: a glowing grey picture on a rounded tube, in a wooden cabinet with knobs
//   glitch     digital errors in bursts: displaced slices, split colour channels and corrupted blocks
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('../restyle.js'));
  else factory(root.Restyle);
})(typeof self !== 'undefined' ? self : this, function (Restyle) {
  'use strict';
  const PI = Math.PI, TAU = PI * 2;

  // ---------- shared ----------
  // a 5x7 bitmap font for on-screen type, row-major, 1 is ink
  const FONT5 = {
    A: '01110100011000111111100011000110001', B: '11110100011000111110100011000111110', C: '01110100011000010000100001000101110',
    D: '11110100011000110001100011000111110', E: '11111100001000011110100001000011111', F: '11111100001000011110100001000010000',
    G: '01110100011000010111100011000101111', H: '10001100011000111111100011000110001', I: '01110001000010000100001000010001110',
    J: '00111000100001000010000101001001100', K: '10001100101010011000101001001010001', L: '10000100001000010000100001000011111',
    M: '10001110111010110101100011000110001', N: '10001100011100110101100111000110001', O: '01110100011000110001100011000101110',
    P: '11110100011000111110100001000010000', Q: '01110100011000110001101011001001101', R: '11110100011000111110101001001010001',
    S: '01111100001000001110000010000111110', T: '11111001000010000100001000010000100', U: '10001100011000110001100011000101110',
    V: '10001100011000110001100010101000100', W: '10001100011000110101101011010101010', X: '10001100010101000100010101000110001',
    Y: '10001100010101000100001000010000100', Z: '11111000010001000100010001000011111',
    '0': '01110100011001110101110011000101110', '1': '00100011000010000100001000010001110', '2': '01110100010000100010001000100011111',
    '3': '11111000100010000010000011000101110', '4': '00010001100101010010111110001000010', '5': '11111100001111000001000011000101110',
    '6': '00110010001000011110100011000101110', '7': '11111000010001000100010000100001000', '8': '01110100011000101110100011000101110',
    '9': '01110100011000101111000010001001100', '.': '00000000000000000000000000110001100', '-': '00000000000000011111000000000000000',
    ':': '00000011000110000000011000110000000', '/': '00001000010001000100010001000010000', ' ': '0'.repeat(35),
    '▶': '10000110001110011110111001100010000', '×': '00000100010101000100010101000100000',
  };
  // draws type in the 5x7 font with its top left at x, y, each font pixel px square, over an outline in `edge`
  function pixText(g, s, x, y, px, colour, edge) {
    const draw = (dx, dy) => {
      let cx = x + dx;
      for (const ch of String(s).toUpperCase()) {
        const b = FONT5[ch] || FONT5[' '];
        for (let i = 0; i < 35; i++) if (b[i] === '1') g.fillRect(cx + (i % 5) * px, y + dy + Math.floor(i / 5) * px, px, px);
        cx += 6 * px;
      }
    };
    if (edge) { g.fillStyle = edge; for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) draw(dx * px, dy * px); }
    g.fillStyle = colour;
    draw(0, 0);
  }
  const pixWidth = (s, px) => String(s).length * 6 * px - px;
  const two = n => String(n).padStart(2, '0');

  // a gaussian blur of the last pass along the step d (px), over 25 taps
  const BLUR_PREV = `
vec3 blurPrev(vec2 p, vec2 d, float sigma) {
  vec3 c = vec3(0.); float w = 0.;
  for (int i = -12; i <= 12; i++) { float x = float(i), wi = exp(-x * x / (2. * sigma * sigma)); c += texture(prev, uvOf(p + d * x)).rgb * wi; w += wi; }
  return c / w;
}`;

  // ---------- characters ----------
  // The glyphs for ASCII art at a size in px at 1080p, made once: sixteen tones from sparse to dense, by how much of
  // the cell each inks, then the edge glyphs - / | \, then the printable characters from space to underscore for
  // lines of type, the character with code c at 20 + c - 32. Returns the atlas (white on black) and the cell's size.
  const GLYPHS = {};
  function glyphs(ctx, size) {
    const key = `${ctx.W}x${ctx.H}@${size}`;
    if (GLYPHS[key]) return GLYPHS[key];
    const fs = Math.max(6, Math.round(size * ctx.S)), font = `${fs}px Menlo, Monaco, "Courier New", monospace`;
    const probe = ctx.env.makeCanvas(8, 8).getContext('2d');
    probe.font = font;
    const cw = Math.max(4, Math.round(probe.measureText('M').width)), ch = Math.round(fs * 1.22);
    const cell = ctx.env.makeCanvas(cw, ch), cg = cell.getContext('2d');
    const inked = s => {
      cg.fillStyle = '#000'; cg.fillRect(0, 0, cw, ch);
      cg.fillStyle = '#fff'; cg.font = font; cg.textAlign = 'center'; cg.textBaseline = 'middle'; cg.fillText(s, cw / 2, ch / 2);
      const d = cg.getImageData(0, 0, cw, ch).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) n += d[i];
      return n / (255 * cw * ch);
    };
    // tones leave out strokes that read as lines, which belong to edges, and the heaviest letters, which clot
    const cov = [...' .\'`,:;"^!()<>+*ircvxzjtfsnuoeaJCYZLOQ0#%&@'].map(s => [s, inked(s)]).sort((a, b) => a[1] - b[1]);
    const top = cov[cov.length - 1][1], list = [];
    for (let i = 0; i < 16; i++) {
      const want = top * i / 15;
      let best = cov[0];
      for (const c of cov) if (Math.abs(c[1] - want) < Math.abs(best[1] - want)) best = c;
      list.push(best[0]);
    }
    list.push('-', '/', '|', '\\');
    for (let code = 32; code < 96; code++) list.push(String.fromCharCode(code));
    const c = ctx.env.makeCanvas(cw * list.length, ch), g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#fff'; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    list.forEach((s, i) => g.fillText(s, i * cw + cw / 2, ch / 2));
    return (GLYPHS[key] = { c, cw, ch, font, list });
  }
  // GLSL for ASCII art: the glyph a cell gets, and how much ink that glyph puts at a point in its cell
  const ASCII_GLSL = `
uniform sampler2D glyph;
uniform vec2 gsz;
uniform float gcount, toneLo, toneHi, toneGamma, edgeT;
float glyphInk(float i, vec2 l) {
  vec2 a = vec2(i * gsz.x + clamp(l.x, .5, gsz.x - .5), clamp(l.y, .5, gsz.y - .5));
  return texture(glyph, vec2(a.x / (gcount * gsz.x), 1. - a.y / gsz.y)).r;
}
// the glyph for the cell centred at c: its tone (dense for dark when dark is 1, for bright when 0), or a bar or slash
// where an edge crosses the cell, turned along the edge
float cellGlyph(vec2 c, float dark) {
  float l = luma(blur(c, gsz.y * .45));
  float v = smoothstep(toneLo, toneHi, pow(mix(l, 1. - l, dark), toneGamma));
  float r = gsz.x * .55;
  float tl = luma(S(c + vec2(-r, -r))), tm = luma(S(c + vec2(0., -r))), tr = luma(S(c + vec2(r, -r)));
  float ml = luma(S(c + vec2(-r, 0.))), mr = luma(S(c + vec2(r, 0.)));
  float bl = luma(S(c + vec2(-r, r))), bm = luma(S(c + vec2(0., r))), br = luma(S(c + vec2(r, r)));
  vec2 g = vec2(tr + 2. * mr + br - tl - 2. * ml - bl, bl + 2. * bm + br - tl - 2. * tm - tr);
  float m = length(g);
  // the subject's outline is always drawn, whatever its colours
  vec2 gs = vec2(subject(c + vec2(r, 0.)) - subject(c - vec2(r, 0.)), subject(c + vec2(0., r)) - subject(c - vec2(0., r)));
  if (length(gs) > .5) { g = gs; m = 9.; }
  if (m > edgeT) {
    vec2 e = vec2(-g.y, g.x);
    float a = atan(e.y, e.x);
    if (a < 0.) a += 3.14159265;
    // y runs down, so an edge falling to the right is a backslash
    float q = mod(floor(a / .785398 + .5), 4.);
    return q < .5 ? 16. : q < 1.5 ? 19. : q < 2.5 ? 18. : 17.;
  }
  return floor(clamp(v, 0., 1.) * 15.99);
}`;

  // ---------- neonsign ----------
  // the colours a tube can be bent in
  const NEON = ['#ff2a9d', '#ff3b30', '#ff9a1f', '#ffe14a', '#6dff4a', '#2ef2ff', '#3d7bff', '#b04bff', '#fff3e0'];
  // Each pass finds the tubes again from the flat frame: lamps on the light mask are tubes where they are thin and
  // ringed with a tube where they are broad, and everything else is outlined where its colour changes. Below the
  // floor line the wall gives way to a wet pavement that mirrors it.
  const NEON_TUBES = `
uniform float floorY;
vec3 neonOf(vec3 c) {
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
  if (mx - mn < .14) return mx > .45 ? vec3(1., .95, .88) : vec3(.55, .7, 1.);
  return nearest(clamp((c - mn) / max(mx - mn, .05), 0., 1.));
}
float vivid(vec3 c) { float mx = max(c.r, max(c.g, c.b)); return mx - min(c.r, min(c.g, c.b)) + .3 * mx; }
// a tube's flicker: now and then one stretch of tubing buzzes and dims
float buzz(vec2 p) {
  vec2 id = floor(p / (260. * k));
  float h = h21(id + floor(t * 9.) * .37);
  return (h > .988 ? .2 + .3 * h21(id + floor(t * 30.)) : 1.) * (1. + .03 * sin(t * 377.));
}
vec4 tubeAt(vec2 p) {
  if (p.y > floorY) return vec4(0.);
  float r = 2.8 * k, R = 3. * r;
  float L = glowing(p);
  float far = min(min(glowing(p + vec2(R, 0.)), glowing(p - vec2(R, 0.))), min(glowing(p + vec2(0., R)), glowing(p - vec2(0., R))));
  vec2 gl = vec2(glowing(p + vec2(r, 0.)) - glowing(p - vec2(r, 0.)), glowing(p + vec2(0., r)) - glowing(p - vec2(0., r)));
  float lamp = max(L * (1. - far), clamp(length(gl) * 1.5, 0., 1.) * .9);
  vec3 lampC = neonOf(S(p + normalize(gl + 1e-5) * r * 1.5 * (1. - L)));
  // outlines where the colour changes, kept off the lamps so a tube isn't doubled
  float near = max(max(glowing(p + vec2(R, 0.)), glowing(p - vec2(R, 0.))), max(glowing(p + vec2(0., R)), glowing(p - vec2(0., R))));
  float E = smoothstep(.2, .45, edges(p, r)) * (1. - max(L, near));
  E = max(E, smoothstep(.3, .7, subjectEdge(p, r)));
  vec2 n = normalize(grad(p, r) + vec2(1e-5, 0.));
  vec3 a = S(p + n * 2.5 * r), b = S(p - n * 2.5 * r);
  vec3 ec = neonOf(vivid(a) > vivid(b) ? a : b);
  return lamp > E ? vec4(lampC, lamp) : vec4(ec, E);
}`;
  const NEON_A = NEON_TUBES + `
void main() { vec2 p = px(); vec4 tb = tubeAt(p); o = vec4(tb.rgb * tb.a * buzz(p), 1.); }`;
  const NEON_B = BLUR_PREV + `
void main() { o = vec4(blurPrev(px(), vec2(3.5 * k, 0.), 6.), 1.); }`;
  const NEON_C = NEON_TUBES + BLUR_PREV + `
// a dark brick wall, faintly lit
vec3 bricks(vec2 p) {
  vec2 q = p / k;
  float row = floor(q.y / 34.), x = q.x + mod(row, 2.) * 46.;
  vec2 f = vec2(mod(x, 92.), mod(q.y, 34.));
  float mortar = max(step(f.x, 3.5), step(f.y, 3.5));
  vec3 c = vec3(.3, .14, .11) * (.6 + .6 * hash(vec2(floor(x / 92.), row) + 13.)) * (.8 + .4 * noise(q * .12));
  return mix(c, vec3(.07, .065, .065), mortar);
}
vec3 glowAt(vec2 p) { return blurPrev(p, vec2(0., 3.5 * k), 6.) * 5.; }
vec3 tubeColour(vec4 tb, float fl) {
  // a hot, nearly white core in a sheath of the tube's colour
  float T = tb.a * fl;
  return tb.rgb * T * 1.15 + vec3(1.) * pow(T, 4.) * .45;
}
void main() {
  vec2 p = px();
  vec3 col;
  if (p.y <= floorY) {
    vec3 glow = glowAt(p);
    vec4 tb = tubeAt(p);
    col = bricks(p) * (.16 + 2.4 * glow) + glow * .45;
    col = mix(col, tubeColour(tb, buzz(p)), smoothstep(0., .6, tb.a));
  } else {
    // the wet pavement mirrors the wall, broken up by ripples and puddles
    float d = p.y - floorY;
    vec2 q = vec2(p.x + sin(p.y * .09 / k + t * 1.7) * 3. * k * (1. + d / (80. * k)), floorY - d * 1.15);
    vec4 rt = tubeAt(q);
    float fade = exp(-d / (240. * k)), wet = .45 + .55 * smoothstep(.35, .65, noise(p * vec2(.006, .02) / k));
    col = vec3(.018, .016, .024) + (tubeColour(rt, buzz(q)) * .5 + glowAt(q) * .8) * fade * wet;
    col *= .85 + .3 * noise(p * .3 / k);
  }
  col *= vignette(p, .4);
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'neonsign', title: 'Roadside neon', family: 'screens',
    defaults: { sign: 'Night Owl', vacancy: 'VACANCY' },
    palette: NEON,
    post: [NEON_A, NEON_B, NEON_C],
    uniforms: (o, t, ctx) => ({ floorY: o.floor ?? ctx.H * 0.84 }),
    paint: { line: 0 },
    // the wall's signs, bent in tubing: a double ring behind the subject, an arrow ringed with chaser bulbs, a
    // script sign and a NO VACANCY whose NO buzzes on and off
    backdrop(f, t, o, ctx, m) {
      const { W, H, S } = ctx, fl = o.floor ?? H * 0.84, [sx, sy, sr] = o.sun || [W / 2, H * 0.42, 200 * S];
      f.fillStyle = '#16101a'; f.fillRect(0, 0, W, H);
      const both = (fn, colour) => { for (const g of m ? [f, m.light] : [f]) { g.save(); g.strokeStyle = g.fillStyle = colour; g.lineCap = g.lineJoin = 'round'; fn(g); g.restore(); } };
      both(g => { g.lineWidth = 9 * S; g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.stroke(); }, '#ff2a9d');
      both(g => { g.lineWidth = 6 * S; g.beginPath(); g.arc(sx, sy, sr * 0.86, 0, TAU); g.stroke(); }, '#2ef2ff');
      const arrow = [[140, 380], [250, 300], [250, 345], [560, 345], [560, 415], [250, 415], [250, 460]].map(([x, y]) => [x * S, y * S]);
      both(g => { g.lineWidth = 8 * S; g.stroke(ctx.path(arrow)); }, '#ff9a1f');
      for (let i = 0; i < 9; i++) {
        const x = (290 + i * 32) * S, lit = (i + Math.floor(t * 8)) % 3 === 0;
        if (lit) both(g => { g.beginPath(); g.arc(x, 380 * S, 7 * S, 0, TAU); g.fill(); }, '#ffe14a');
        else { f.fillStyle = '#5a4a1c'; f.beginPath(); f.arc(x, 380 * S, 6 * S, 0, TAU); f.fill(); }
      }
      both(g => { g.font = `${Math.round(110 * S)}px "Snell Roundhand", "Brush Script MT", cursive`; g.textAlign = 'center'; g.fillText(o.sign, 1520 * S, 330 * S); }, '#2ef2ff');
      both(g => { g.lineWidth = 4 * S; g.font = `${Math.round(70 * S)}px "DIN Condensed", "Arial Narrow", sans-serif`; g.textAlign = 'left'; g.strokeText(o.vacancy, 1490 * S, 470 * S); }, '#ff3b30');
      if (Math.sin(t * 2.1) + Math.sin(t * 7.3) > -0.6 || Math.floor(t * 12) % 2) {
        both(g => { g.lineWidth = 4 * S; g.font = `${Math.round(70 * S)}px "DIN Condensed", "Arial Narrow", sans-serif`; g.textAlign = 'right'; g.strokeText('NO', 1470 * S, 470 * S); }, '#ff3b30');
      }
      const star = [];
      for (let i = 0; i < 10; i++) { const a = -PI / 2 + i * PI / 5, r = (i % 2 ? 26 : 62) * S; star.push([1720 * S + Math.cos(a) * r, 140 * S + Math.sin(a) * r]); }
      both(g => { g.lineWidth = 7 * S; g.stroke(ctx.path(star)); }, '#ffe14a');
      f.fillStyle = '#0d0b10'; f.fillRect(0, fl, W, H - fl);
    },
  });

  // ---------- cyberpunk ----------
  // The frame turned to night: shadows sink to violet, lamps keep their colour and bloom, signs rim the subject in
  // cyan from one side and pink from the other, rain falls through the glow, and the street below the floor line
  // doubles everything in its puddles.
  const CYBER_NIGHT = `
uniform float floorY;
vec3 night(vec2 p) {
  vec3 c = S(p), n = pow(c, vec3(1.5)) * .6;
  n = mix(n, n * vec3(.55, .45, 1.25) + vec3(.01, .005, .025), .7);
  return mix(n, saturation(c, 1.2), glowing(p));
}`;
  const CYBER_A = CYBER_NIGHT + `
void main() { vec2 p = px(); o = vec4(saturation(S(p), 1.25) * glowing(p) * step(p.y, floorY), 1.); }`;
  const CYBER_C = CYBER_NIGHT + BLUR_PREV + `
vec3 bloomAt(vec2 p) { return blurPrev(p, vec2(0., 4. * k), 7.) * 2.1; }
float rain(vec2 p) {
  float s = 0.;
  for (int j = 0; j < 2; j++) {
    float fj = float(j), sc = 1. + fj * .9;
    vec2 q = rot2(p / k, .14) / sc;
    float col = floor(q.x / 6.), h = hash(vec2(col, fj * 7.1));
    if (h < .62) continue;
    float y = fract((q.y - t * (1100. + 500. * hash(vec2(col, 3. + fj))) + h * 997.) / 240.);
    float lx = abs(fract(q.x / 6.) - .5) * 6.;
    s += smoothstep(.16, 0., y) * smoothstep(1.3, .2, lx) * (.5 + .5 * fj);
  }
  return s;
}
void main() {
  vec2 p = px();
  vec3 col, bloom = bloomAt(p);
  if (p.y <= floorY) {
    col = night(p);
    float sL = subject(p) * (1. - blurSubject(p + vec2(-8. * k, 0.), 3. * k));
    float sR = subject(p) * (1. - blurSubject(p + vec2(8. * k, 0.), 3. * k));
    col += vec3(.1, .85, 1.) * sL * .9 + vec3(1., .2, .6) * sR * .9;
  } else {
    float d = p.y - floorY;
    float puddle = smoothstep(.42, .62, noise(p * vec2(.004, .014) / k + 3.));
    vec3 refl = vec3(0.);
    for (int i = 0; i < 4; i++) {
      vec2 q = vec2(p.x + sin(p.y * .08 / k + t * 2.) * 2. * k, floorY - d - float(i) * 6. * k);
      refl += night(q) + bloomAt(q);
    }
    col = vec3(.014, .012, .03) + refl * .25 * mix(.3, 1., puddle) * exp(-d / (320. * k));
    col *= .8 + .4 * noise(p * .25 / k);
  }
  col += bloom;
  col += vec3(.75, .8, 1.) * rain(p) * (.1 + bloom * 1.2);
  col *= vignette(p, .45);
  // light past white keeps its hue and only whitens a little at the core
  float mx = max(col.r, max(col.g, col.b));
  if (mx > 1.) col = mix(col / mx, vec3(1.), min(.35, (mx - 1.) * .3));
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'cyberpunk', title: 'Neon cyberpunk', family: 'screens',
    post: [CYBER_A, NEON_B, CYBER_C],
    uniforms: (o, t, ctx) => ({ floorY: o.floor ?? ctx.H * 0.84 }),
    paint: { ink: '#0a0612', line: 1.2, shade: 0.45, dark: '#140a24' },
    // the city: a haze of far towers with lit windows, near towers hung with signs, a holographic ring behind the
    // subject, and a street at the floor line
    backdrop(f, t, o, ctx, m) {
      const { W, H, S } = ctx, hz = o.horizon ?? H * 0.66, fl = o.floor ?? H * 0.84, rnd = ctx.rng(7), [sx, sy, sr] = o.sun || [W / 2, H * 0.42, 200 * S];
      const sky = f.createLinearGradient(0, 0, 0, fl);
      sky.addColorStop(0, '#06031a'); sky.addColorStop(0.75, '#2a0f4a'); sky.addColorStop(1, '#4a1660');
      f.fillStyle = sky; f.fillRect(0, 0, W, fl);
      const lights = ['#2ef2ff', '#ff4fa8', '#ffd36b', '#b04bff'];
      // a tower lit floor by floor: some floors dark, some with a run of windows on, all in the tower's one colour
      const tower = (x, w, top, body, busy) => {
        f.fillStyle = body; f.fillRect(x, top, w, fl - top);
        f.fillStyle = 'rgba(120,140,255,0.12)'; f.fillRect(x, top, 2 * S, fl - top);
        const c = lights[Math.floor(rnd() * 4)], n = Math.floor((w - 16 * S) / (14 * S));
        for (let y = top + 16 * S; y < fl - 12 * S; y += 18 * S) {
          if (rnd() > busy) continue;
          const a = Math.floor(rnd() * n), b = Math.min(n, a + 1 + Math.floor(rnd() * n * 0.6));
          for (let i = a; i < b; i++) {
            const wx = x + 8 * S + i * 14 * S;
            f.fillStyle = c; f.fillRect(wx, y, 7 * S, 9 * S);
            if (m) { m.light.globalAlpha = 0.4; m.light.fillRect(wx, y, 7 * S, 9 * S); m.light.globalAlpha = 1; }
          }
        }
        // a red light on the roof, blinking
        if (Math.sin(t * 3 + x) > 0) { f.fillStyle = '#ff3b30'; f.fillRect(x + w / 2 - 3 * S, top - 6 * S, 6 * S, 6 * S); if (m) m.light.fillRect(x + w / 2 - 3 * S, top - 6 * S, 6 * S, 6 * S); }
      };
      for (let x = -20 * S; x < W; x += (70 + rnd() * 90) * S) tower(x, (60 + rnd() * 80) * S, hz - (140 + rnd() * 320) * S, '#2a1d52', 0.22);
      for (let x = -40 * S; x < W; x += (180 + rnd() * 160) * S) if (Math.abs(x - sx) > 260 * S) tower(x, (120 + rnd() * 90) * S, hz - (300 + rnd() * 420) * S, '#160d30', 0.3);
      const both = (fn, colour) => { for (const g of m ? [f, m.light] : [f]) { g.save(); g.strokeStyle = g.fillStyle = colour; g.lineCap = g.lineJoin = 'round'; fn(g); g.restore(); } };
      // signs: a vertical one in katakana, a holographic ring, and an all-night board
      both(g => { g.lineWidth = 5 * S; g.strokeRect(210 * S, 150 * S, 96 * S, 360 * S); g.font = `bold ${Math.round(70 * S)}px "Hiragino Sans", sans-serif`; g.textAlign = 'center'; [...'ホテル'].forEach((ch, i) => g.fillText(ch, 258 * S, (240 + i * 105) * S)); }, '#ff2a9d');
      both(g => { g.lineWidth = 8 * S; g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.stroke(); }, '#2ef2ff');
      both(g => { g.lineWidth = 3 * S; g.beginPath(); g.arc(sx, sy, sr * 0.9, 0.4, 2.6); g.stroke(); }, '#ff4fa8');
      both(g => { g.lineWidth = 5 * S; g.strokeRect(1480 * S, 250 * S, 300 * S, 110 * S); g.font = `bold ${Math.round(72 * S)}px "DIN Condensed", "Arial Narrow", sans-serif`; g.textAlign = 'center'; g.fillText('OPEN 24H', 1630 * S, 332 * S); }, '#ffd36b');
      both(g => { g.font = `bold ${Math.round(120 * S)}px "Hiragino Mincho ProN", serif`; g.textAlign = 'center'; g.fillText('夜', 1660 * S, 560 * S); }, '#b04bff');
      f.fillStyle = '#0b0a12'; f.fillRect(0, fl, W, H - fl);
      f.fillStyle = '#2b2442'; f.fillRect(0, fl, W, 4 * S);
    },
  });

  // ---------- terminal ----------
  // The frame typed in characters on a green-phosphor screen, one pass to set the type, and two to spread the
  // phosphor's glow, with scanlines, a curved tube and its rounded corners. The screen keeps a title line and a
  // status line with a blinking cursor.
  const TERM_A = ASCII_GLSL + `
uniform sampler2D scr;
uniform vec2 cursor, grid;
void main() {
  vec2 p = px(), cell = floor(p / gsz), l = p - cell * gsz, c = (cell + .5) * gsz;
  vec4 u = texture(scr, vec2((cell.x + .5) / grid.x, 1. - (cell.y + .5) / grid.y));
  float ink;
  if (u.r > .5) ink = glyphInk(floor(u.g * 255. + .5), l);
  else {
    float i = cellGlyph(c, 0.);
    ink = glyphInk(i, l) * (i > 15.5 ? 1. : .75 + .25 * i / 15.);
  }
  if (cell == cursor && fract(t * 1.6) < .55) ink = 1.;
  o = vec4(ink, 0., 0., 1.);
}`;
  const TERM_B = BLUR_PREV + `
void main() { vec2 p = px(); o = vec4(texture(prev, uvOf(p)).r, blurPrev(p, vec2(2.5 * k, 0.), 5.).r, 0., 1.); }`;
  const TERM_C = BLUR_PREV + `
void main() {
  vec2 p = px(), uv = p / res - .5;
  // the tube bulges a little, so the picture curves toward its corners
  vec2 w = uv * (1. + .045 * dot(uv * vec2(res.x / res.y, 1.), uv * vec2(res.x / res.y, 1.)));
  vec2 q = (w + .5) * res;
  float crisp = texture(prev, uvOf(q)).r, glow = 0., wsum = 0.;
  for (int i = -12; i <= 12; i++) { float x = float(i), wi = exp(-x * x / 50.); glow += texture(prev, uvOf(q + vec2(0., 2.5 * k * x))).g * wi; wsum += wi; }
  glow /= wsum;
  float scan = .72 + .28 * pow(sin(q.y / (2.4 * k) * 1.5708), 2.);
  float lvl = (crisp * .95 + glow * 1.5) * scan * (.97 + .03 * sin(t * 47.)) + .02;
  // a faint band of brighter refresh rolls down the screen
  lvl *= 1. + .05 * exp(-pow(fract(q.y / res.y - t * .11) * 8. - 4., 2.));
  vec3 col = vec3(.2, 1., .35) * lvl + vec3(.8, 1., .8) * pow(crisp, 3.) * .25 + vec3(.004, .02, .008);
  col += grain(p) * .02;
  // the tube's rounded corners and the darkening toward them
  vec2 e = abs(w) * 2. - (1. - .06);
  float corner = length(max(e, 0.)) - .04;
  col *= smoothstep(.012, -.004, corner) * vignette(p, .55);
  o = vec4(col, 1.);
}`;
  const SCREENS = {};
  // The screen's own lines, made once, one pixel to a character cell: red marks the cells the lines own, and green
  // holds the glyph each shows. The rest are left to the picture.
  function terminalScreen(ctx, o) {
    const G = glyphs(ctx, 17), key = `${ctx.W}x${ctx.H}|${o.title}|${o.status}`;
    if (SCREENS[key]) return SCREENS[key];
    const rows = Math.ceil(ctx.H / G.ch), cols = Math.ceil(ctx.W / G.cw);
    const c = ctx.env.makeCanvas(cols, rows), g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, cols, rows);
    // the margin, kept dark clear of the tube's curve
    g.fillStyle = 'rgb(255,0,0)';
    g.fillRect(0, 0, cols, 2); g.fillRect(0, rows - 3, cols, 3); g.fillRect(0, 0, 3, rows); g.fillRect(cols - 4, 0, 4, rows);
    // a line owns its whole row, blank past its last character
    const line = (row, text) => {
      g.fillStyle = 'rgb(255,20,0)'; g.fillRect(0, row, cols, 1);
      [...text.slice(0, cols - 7).toUpperCase()].forEach((ch, i) => {
        const code = ch.charCodeAt(0);
        g.fillStyle = `rgb(255,${code >= 32 && code < 96 ? 20 + code - 32 : 20},0)`;
        g.fillRect(i + 3, row, 1, 1);
      });
    };
    const inner = cols - 7, pad = (l, r) => l + ' '.repeat(Math.max(1, inner - l.length - r.length)) + r;
    line(2, pad(`${(o.title || 'SCENE').toUpperCase().replace(/ /g, '_')}.TXT`, 'COLS ' + inner + '  ROWS ' + (rows - 10)));
    line(3, '='.repeat(inner));
    line(rows - 5, '='.repeat(inner));
    line(rows - 4, o.status);
    return (SCREENS[key] = { c, grid: [cols, rows], cursor: [3 + o.status.length + 1, rows - 4] });
  }
  Restyle.add({
    name: 'terminal', title: 'Green-phosphor terminal', family: 'screens',
    defaults: { status: 'READY.  LINE 9600 BAUD  MEM 64K OK  >' },
    post: [TERM_A, TERM_B, TERM_C],
    uniforms(o, t, ctx) {
      const G = glyphs(ctx, 17), T = terminalScreen(ctx, o);
      return { glyph: G.c, gsz: [G.cw, G.ch], gcount: G.list.length, toneLo: 0.04, toneHi: 1.1, toneGamma: 1.7, edgeT: 0.55, scr: T.c, grid: T.grid, cursor: T.cursor };
    },
    paint: { line: 2.5, ink: '#111' },
  });

  // ---------- ascii ----------
  // ASCII art as typed into a text file: black on paper white, or set dark for light on black
  const ASCII_POST = ASCII_GLSL + `
uniform float dark;
void main() {
  vec2 p = px(), cell = floor(p / gsz), l = p - cell * gsz, c = (cell + .5) * gsz;
  float ink = glyphInk(cellGlyph(c, 1. - dark), l);
  vec3 paperC = mix(vec3(.955, .945, .92), vec3(.03), dark), inkC = mix(vec3(.08, .08, .09), vec3(.92, .93, .9), dark);
  o = vec4(mix(paperC, inkC, ink), 1.);
}`;
  Restyle.add({
    name: 'ascii', title: 'ASCII art', family: 'screens',
    defaults: { dark: false },
    post: ASCII_POST,
    uniforms(o, t, ctx) {
      const G = glyphs(ctx, 18);
      return { glyph: G.c, gsz: [G.cw, G.ch], gcount: G.list.length, toneLo: 0.15, toneHi: 0.85, toneGamma: 1.1, edgeT: 0.5, dark: o.dark ? 1 : 0 };
    },
    paint: { line: 2.5, ink: '#111' },
  });

  // ---------- macpaint ----------
  // The frame as a 1-bit bitmap: each tone filled with one of the program's dither patterns, the darkest solid
  // black, and every edge inked one pixel wide. A blue sky is left as white paper, as people drew it.
  const MAC_POST = `
uniform float dot;
float patternOf(float lvl, float alt, vec2 i) {
  float x = mod(i.x, 8.), y = mod(i.y, 8.);
  if (lvl < .5) return 0.;
  if (lvl < 1.5) return step(mod(x, 4.), 0.) * step(mod(y, 4.), 0.) + step(abs(mod(x, 4.) - 2.), 0.) * step(abs(mod(y, 4.) - 2.), 0.);
  if (lvl < 2.5) return alt < .5 ? step(mod(x + y, 4.), 0.) : step(mod(y, 3.), 0.);
  if (lvl < 3.5) return alt < .5 ? step(mod(x + y, 2.), 0.) : step(mod(y, 2.), 0.) * step(mod(x, 2.), 0.) + step(mod(y + 1., 2.), 0.) * step(mod(x + 1., 4.), 0.);
  if (lvl < 4.5) return alt < .5 ? max(step(mod(y, 4.), 0.), step(abs(mod(x + floor(y / 4.) * 4., 8.)), 0.)) : 1. - step(mod(x + y, 4.), 0.) * step(mod(x, 2.), 0.);
  if (lvl < 5.5) return 1. - step(mod(x, 2.), 0.) * step(mod(y, 2.), 0.);
  return 1.;
}
void main() {
  vec2 p = px(), ip = floor(p / dot), c = (ip + .5) * dot;
  vec3 col = S(c);
  float l = luma(col), sky = smoothstep(.04, .14, col.b - max(col.r, col.g * .95)) * smoothstep(.35, .5, l);
  l = mix(l, 1., sky * .85);
  float lvl = l > .86 ? 0. : l > .7 ? 1. : l > .56 ? 2. : l > .42 ? 3. : l > .3 ? 4. : l > .17 ? 5. : 6.;
  float alt = step(.5, fract((col.g - col.r) * 3.));
  float ink = patternOf(lvl, alt, ip);
  // outlines a pixel wide, and the subject's always
  float e = max(step(.28, edges(c, dot)), step(.35, subjectEdge(c, dot)));
  ink = max(ink, e);
  o = vec4(vec3(1. - ink), 1.);
}`;
  // bitmap type: drawn small with a system font, every pixel snapped to ink or paper, then blown up without smoothing
  function bitText(ctx, g, s, x, y, size, scale, colour = '#000', o = {}) {
    const f = `${o.weight || 'bold'} ${Math.max(6, Math.round(size / scale))}px ${o.family || 'Geneva, Helvetica, sans-serif'}`;
    const c = ctx.env.makeCanvas(8, 8), cg = c.getContext('2d');
    cg.font = f;
    const w = Math.ceil(cg.measureText(s).width) + 2, h = Math.ceil(size / scale * 1.5);
    c.width = w; c.height = h;
    cg.font = f; cg.textBaseline = 'middle'; cg.fillStyle = colour; cg.fillText(s, 1, h / 2);
    const img = cg.getImageData(0, 0, w, h), d = img.data;
    for (let i = 3; i < d.length; i += 4) d[i] = d[i] > 100 ? 255 : 0;
    cg.putImageData(img, 0, 0);
    const a = o.align === 'center' ? w * scale / 2 : 0;
    g.imageSmoothingEnabled = false;
    g.drawImage(c, Math.round(x - a), Math.round(y - h * scale / 2), w * scale, h * scale);
    g.imageSmoothingEnabled = true;
    return w * scale;
  }
  // a 1-bit drawing made at low resolution, w by h pixels, and blown up u times
  function bitmap(ctx, w, h, u, draw) {
    const c = ctx.env.makeCanvas(w, h), g = c.getContext('2d');
    g.fillStyle = '#000'; g.strokeStyle = '#000'; g.lineWidth = 1;
    draw(g);
    const img = g.getImageData(0, 0, w, h), d = img.data;
    for (let i = 3; i < d.length; i += 4) d[i] = d[i] > 90 ? 255 : 0;
    g.putImageData(img, 0, 0);
    return { c, w: w * u, h: h * u };
  }
  // the program's fill patterns, as 8x8 functions of the pixel, for the palette along the bottom
  const PATTERNS = [
    () => 0, () => 1, (x, y) => (x + y) % 2 === 0, (x, y) => x % 2 === 0 && y % 2 === 0, (x, y) => !(x % 2 === 0 && y % 2 === 0),
    (x, y) => (x + y) % 4 === 0, (x, y) => (x - y + 8) % 4 === 0, (x, y) => y % 2 === 0, (x, y) => x % 2 === 0, (x, y) => y % 4 === 0 || x % 4 === 0,
    (x, y) => y % 4 === 0 || (x + Math.floor(y / 4) * 4) % 8 === 0, (x, y) => x % 4 === 0 && y % 4 === 0, (x, y) => (x + y) % 8 < 2, (x, y) => (x + y) % 4 !== 0,
    (x, y) => Math.abs((x % 8) - 4) + Math.abs((y % 8) - 4) === 3, (x, y) => (x % 8 < 4) !== (y % 8 < 4), (x, y) => y % 3 === 0, (x, y) => (x * 3 + y * 5) % 7 === 0,
    (x, y) => x % 4 === y % 4 || (x + y) % 4 === 0,
  ];
  const MAC_CHROME = {};
  function macChrome(ctx, o) {
    const { W, H, S } = ctx, key = `${W}x${H}|${o.title}`;
    if (MAC_CHROME[key]) return MAC_CHROME[key];
    const c = ctx.env.makeCanvas(W, H), g = c.getContext('2d'), u = Math.max(1, Math.round(3 * S));
    const box = macBox(ctx);
    // the desktop's grey dither
    for (let y = 0; y < H; y += u) for (let x = 0; x < W; x += u) { g.fillStyle = ((x + y) / u) % 2 ? '#000' : '#fff'; g.fillRect(x, y, u, u); }
    // the menu bar
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, 30 * S); g.fillStyle = '#000'; g.fillRect(0, 30 * S, W, u);
    let mx = 60 * S;
    for (const s of ['File', 'Edit', 'Tools', 'Font', 'Size', 'Style']) mx += bitText(ctx, g, s, mx, 16 * S, 22 * S, 2 * S) + 34 * S;
    // the window, its striped title bar and close box
    const wx = 150 * S, wy = 46 * S, ww = 1610 * S, wh = 1010 * S;
    g.fillStyle = '#000'; g.fillRect(wx + 2 * u, wy + 2 * u, ww, wh);
    g.fillStyle = '#fff'; g.fillRect(wx, wy, ww, wh);
    g.strokeStyle = '#000'; g.lineWidth = u; g.strokeRect(wx + u / 2, wy + u / 2, ww - u, wh - u);
    g.fillStyle = '#000';
    for (let i = 0; i < 6; i++) g.fillRect(wx + 4 * u, wy + (8 + i * 6) * S, ww - 8 * u, u);
    g.fillRect(wx, wy + 44 * S, ww, u);
    const title = (o.title || 'untitled').toLowerCase();
    g.font = `bold ${Math.round(22 * S)}px Geneva, sans-serif`;
    const tw = g.measureText(title).width + 36 * S;
    g.fillStyle = '#fff'; g.fillRect(wx + ww / 2 - tw / 2, wy + 4 * S, tw, 38 * S);
    bitText(ctx, g, title, wx + ww / 2, wy + 23 * S, 22 * S, 2 * S, '#000', { align: 'center' });
    g.fillStyle = '#fff'; g.fillRect(wx + 18 * S, wy + 10 * S, 30 * S, 26 * S);
    g.strokeRect(wx + 22 * S, wy + 13 * S, 20 * S, 20 * S);
    // the tool palette: two columns of 1-bit tools, the pencil chosen
    const cell = 18, tx = box[0] - 132 * S, ty = box[1] + 6 * S, cu = 3 * S;
    const tools = [
      t => { t.setLineDash([2, 2]); t.strokeRect(3.5, 4.5, 11, 9); },
      t => { t.beginPath(); t.ellipse(9, 7, 6, 4, -0.3, 0, TAU); t.stroke(); t.beginPath(); t.moveTo(5, 10); t.lineTo(4, 15); t.stroke(); },
      t => { t.fillRect(5, 7, 8, 7); for (let i = 0; i < 4; i++) t.fillRect(5 + i * 2, 3 + (i % 2), 1, 5); t.fillRect(3, 8, 2, 3); },
      t => { t.font = 'bold 13px Times, serif'; t.fillText('A', 4, 14); },
      t => { t.beginPath(); t.moveTo(3, 8); t.lineTo(9, 3); t.lineTo(15, 9); t.lineTo(9, 15); t.closePath(); t.stroke(); t.fillRect(14, 11, 2, 4); },
      t => { t.strokeRect(9.5, 6.5, 5, 9); t.fillRect(10, 4, 4, 2); for (const [x, y] of [[3, 3], [5, 6], [2, 8], [6, 2], [4, 10]]) t.fillRect(x, y, 1, 1); },
      t => { t.beginPath(); t.moveTo(13, 3); t.lineTo(7, 10); t.stroke(); t.beginPath(); t.ellipse(6, 12, 3, 2.4, -0.7, 0, TAU); t.fill(); },
      t => { t.beginPath(); t.moveTo(4, 14); t.lineTo(14, 4); t.lineWidth = 2; t.stroke(); t.fillRect(3, 14, 2, 2); },
      t => { t.beginPath(); t.moveTo(3.5, 14.5); t.lineTo(14.5, 3.5); t.stroke(); },
      t => { t.beginPath(); t.moveTo(4, 12); t.lineTo(10, 5); t.lineTo(15, 8); t.lineTo(9, 15); t.closePath(); t.stroke(); },
      t => t.strokeRect(3.5, 5.5, 11, 8), t => t.fillRect(3, 5, 12, 9),
      t => { t.beginPath(); t.roundRect(3.5, 5.5, 11, 8, 3); t.stroke(); }, t => { t.beginPath(); t.roundRect(3, 5, 12, 9, 3); t.fill(); },
      t => { t.beginPath(); t.ellipse(9, 9.5, 6, 4.5, 0, 0, TAU); t.stroke(); }, t => { t.beginPath(); t.ellipse(9, 9.5, 6, 4.5, 0, 0, TAU); t.fill(); },
    ];
    tools.forEach((draw, i) => {
      const x = tx + (i % 2) * cell * cu, y = ty + Math.floor(i / 2) * cell * cu, on = i === 7;
      g.fillStyle = on ? '#000' : '#fff'; g.fillRect(x, y, cell * cu, cell * cu);
      g.strokeStyle = '#000'; g.lineWidth = u; g.strokeRect(x + u / 2, y + u / 2, cell * cu - u, cell * cu - u);
      const b = bitmap(ctx, cell, cell, cu, draw);
      if (on) { const bg = b.c.getContext('2d'); bg.globalCompositeOperation = 'source-in'; bg.fillStyle = '#fff'; bg.fillRect(0, 0, cell, cell); }
      g.imageSmoothingEnabled = false; g.drawImage(b.c, x, y, b.w, b.h); g.imageSmoothingEnabled = true;
    });
    // the line widths
    const ly = ty + 8 * cell * cu + 24 * S;
    g.strokeStyle = '#000'; g.lineWidth = u; g.strokeRect(tx + u / 2, ly, 2 * cell * cu - u, 190 * S);
    [1, 2, 3, 5, 8].forEach((wd, i) => { g.fillRect(tx + 18 * S, ly + (26 + i * 34) * S, 2 * cell * cu - 36 * S, wd * u); });
    g.fillStyle = '#000'; g.fillRect(tx - 4 * S, ly + (22 + 2 * 34) * S, 8 * S, 3 * u);
    // the pattern palette along the bottom: the pattern in use, then two rows of the rest
    const py = box[1] + box[3] + 14 * S, ph = 58 * S, sw = (box[2] - 18 * 6 * S) / 19;
    const swatch = (x, y, w, h, fn) => {
      for (let yy = 0; yy < h; yy += u) for (let xx = 0; xx < w; xx += u) if (fn(Math.round(xx / u), Math.round(yy / u))) { g.fillStyle = '#000'; g.fillRect(x + xx, y + yy, u, u); }
      g.strokeStyle = '#000'; g.lineWidth = u; g.strokeRect(x + u / 2, y + u / 2, w - u, h - u);
    };
    swatch(tx, py, 2 * cell * cu, 2 * ph + 8 * S, PATTERNS[15]);
    for (let r = 0; r < 2; r++) for (let i = 0; i < 19; i++) swatch(box[0] + i * (sw + 6 * S), py + r * (ph + 8 * S), sw, ph, PATTERNS[(i + r * 19) % PATTERNS.length]);
    // the canvas's border
    g.fillStyle = '#000'; g.fillRect(box[0] - u, box[1] - u, box[2] + 2 * u, u); g.fillRect(box[0] - u, box[1] + box[3], box[2] + 2 * u, u);
    g.fillRect(box[0] - u, box[1], u, box[3]); g.fillRect(box[0] + box[2], box[1], u, box[3]);
    return (MAC_CHROME[key] = c);
  }
  // the canvas inside the window, three quarters of the frame so the bitmap's pixels land whole
  const macBox = ctx => [Math.round(300 * ctx.S), Math.round(100 * ctx.S), Math.round(ctx.W * 0.75), Math.round(ctx.H * 0.75)];
  Restyle.add({
    name: 'macpaint', title: '1-bit paint program', family: 'screens',
    post: MAC_POST,
    uniforms: (o, t, ctx) => ({ dot: Math.max(1, Math.round(4 * ctx.S)) }),
    // skin has no tone in 1-bit, so it is drawn light and dotted and the features carry the face
    paint: { line: 3, ink: '#000', shade: 0, fill: (c, i) => i.kind === 'skin' ? '#cbcbcb' : c },
    box: macBox,
    under(g, t, o, ctx) {
      g.drawImage(macChrome(ctx, o), 0, 0);
      g.imageSmoothingEnabled = false;
    },
    // a selection round the subject, its marching ants crawling
    dress(g, t, o, ctx) {
      g.imageSmoothingEnabled = true;
      const { W, H, S } = ctx, [bx, by, bw, bh] = macBox(ctx), s = bw / W, [fx, fy] = o.focus || [W / 2, H / 2];
      const x0 = bx + Math.max(0, fx - 210 * S) * s, y0 = by + Math.max(0, fy - 300 * S) * s, x1 = bx + Math.min(W, fx + 210 * S) * s, y1 = by + Math.min(H, fy + 280 * S) * s;
      g.lineWidth = Math.max(1, Math.round(3 * S));
      g.strokeStyle = '#fff'; g.setLineDash([]); g.strokeRect(x0, y0, x1 - x0, y1 - y0);
      g.strokeStyle = '#000'; g.setLineDash([9 * S, 9 * S]); g.lineDashOffset = -t * 40 * S; g.strokeRect(x0, y0, x1 - x0, y1 - y0);
      g.setLineDash([]);
    },
  });

  // ---------- pixel ----------
  // a small fixed palette in the manner of the 8-bit consoles, with a muted green, navy and lavender for scenes
  const PIXEL_PAL = ['#000000', '#fcfcfc', '#7c7c7c', '#bcbcbc', '#5c94fc', '#a4e4fc', '#1d2b53', '#00a800', '#58d854', '#b8f818',
    '#005800', '#c84c0c', '#fc9838', '#f8d878', '#7c3c00', '#83769c'];
  // the size of a screen pixel, in px at 1080p; the world, the sprite and the score line all sit on this one grid
  const PIX = 8;
  // Each cell of the coarse grid takes the palette colour most of five points in it snap to, by brightness and hue
  // together, so a green stays green and soft edges never leave odd colours behind. The subject is a sprite: a
  // black line a pixel wide wherever two of its colours meet, and a black outline round it.
  const PIXEL_POST = `
uniform float cell;
vec3 yiqOf(vec3 c) { return vec3(dot(c, vec3(.299, .587, .114)), dot(c, vec3(.596, -.274, -.322)), dot(c, vec3(.211, -.523, .312))); }
vec3 snap(vec3 c) {
  c = saturation(c, 1.4);
  vec3 a = yiqOf(c), b = c;
  float bd = 1e9;
  for (int i = 0; i < 16; i++) {
    if (float(i) >= ninks) break;
    vec3 d = (a - yiqOf(inks[i])) * vec3(1., 2.6, 2.6);
    float e = dot(d, d);
    if (e < bd) { bd = e; b = inks[i]; }
  }
  return b;
}
// in a cell of the subject only the points on the subject vote, so the world behind never shows through its edge
vec3 cellColour(vec2 c) {
  vec3 v[5];
  float w[5];
  bool sub = subject(c) > .5;
  for (int i = 0; i < 5; i++) {
    vec2 q = c + (i == 0 ? vec2(0.) : vec2(i == 1 || i == 3 ? -.3 : .3, i < 3 ? -.3 : .3)) * cell;
    v[i] = snap(S(q));
    w[i] = sub ? step(.5, subject(q)) : 1.;
  }
  vec3 col = v[0];
  float best = 0.;
  for (int i = 0; i < 5; i++) {
    float n = 0.;
    for (int j = 0; j < 5; j++) n += w[j] * step(distance(v[i], v[j]), .01);
    if (w[i] > .5 && n > best + .5) { best = n; col = v[i]; }
  }
  return col;
}
void main() {
  vec2 p = px(), c = (floor(p / cell) + .5) * cell;
  vec3 col = cellColour(c);
  if (subject(c) > .5) {
    // the line between two colours goes on the darker side, so a stripe a pixel wide keeps its colour
    float l = luma(col);
    for (int i = 0; i < 4; i++) {
      vec2 d = i == 0 ? vec2(0., -1.) : i == 1 ? vec2(-1., 0.) : i == 2 ? vec2(0., 1.) : vec2(1., 0.);
      vec2 q = c + d * cell;
      if (subject(q) < .5) continue;
      vec3 n = cellColour(q);
      float ln = luma(n);
      if (distance(n, col) > .01 && (l < ln - .005 || (abs(l - ln) <= .005 && i < 2))) { col = vec3(0.); break; }
    }
  } else {
    float s = max(max(subject(c + vec2(cell, 0.)), subject(c - vec2(cell, 0.))), max(subject(c + vec2(0., cell)), subject(c - vec2(0., cell))));
    if (s > .5) col = vec3(0.);
  }
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'pixel', title: '8-bit platformer', family: 'screens',
    defaults: { score: 4200, gems: 7, level: 3, lives: 3 },
    palette: PIXEL_PAL,
    post: PIXEL_POST,
    uniforms: (o, t, ctx) => ({ cell: PIX * ctx.S }),
    // a sprite: flat colours, the far limbs and the torso a shade darker so a line falls between them and the near
    // arm, and the eye a single black pixel
    paint: {
      ink: '#000000', line: 0, shade: 0, mark: '#000000',
      fill: (c, i) => i.far ? Restyle.mix(c, '#000000', 0.45) : i.name === 'torso' ? Restyle.mix(c, '#000000', 0.3) : c,
      eye(g, pts, pupil) {
        const m = g.getTransform(), s = 1.9 * PIX * g.canvas.height / 1080 / Math.hypot(m.a, m.b);
        g.fillStyle = '#000000';
        g.fillRect(pupil[0] - s / 2, pupil[1] - s / 2, s, s);
      },
    },
    // the level, in screen pixels: far peaks, a green ridge with stepped pines, drifting clouds, a stone ledge with
    // a chest and bobbing gems, a pipe, flowers, and grass-topped earth blocks for ground
    backdrop(f, t, o, ctx) {
      const { W, H, S } = ctx, c = PIX * S, VW = Math.ceil(W / c), VH = Math.ceil(H / c), gy = Math.round((o.floor ?? H * 0.84) / c);
      const R = (x, y, w, h, col) => { f.fillStyle = col; f.fillRect(Math.round(x) * c, Math.round(y) * c, Math.round(w) * c, Math.round(h) * c); };
      R(0, 0, VW, VH, '#5c94fc');
      // far peaks in stepped rows, lavender with pale caps
      for (const [cx, h, w] of [[30, 34, 70], [92, 26, 60], [165, 40, 80], [222, 28, 56]]) {
        for (let y = 0; y < h; y++) {
          const hw = Math.round(w / 2 * (y + 1) / h);
          R(cx - hw, gy - 22 - h + y, hw * 2, 1, y < h * 0.22 ? '#bcbcbc' : '#83769c');
        }
      }
      // a green ridge with stepped pines along it
      for (let x = 0; x < VW; x++) { const top = gy - 18 - Math.round(4 * Math.sin(x / 13) + 3 * Math.sin(x / 5.3)); R(x, top, 1, gy - top, '#005800'); }
      for (const px0 of [8, 26, 51, 140, 176, 205, 232]) {
        const base = gy - 18 - Math.round(4 * Math.sin(px0 / 13) + 3 * Math.sin(px0 / 5.3));
        for (let i = 0; i < 5; i++) R(px0 - i - 1, base - 16 + i * 3, 2 * i + 3, 3, i % 2 ? '#00a800' : '#005800');
        R(px0, base - 1, 1, 2, '#7c3c00');
      }
      // clouds drift a pixel at a time
      for (const [x0, y, w] of [[20, 20, 22], [118, 12, 30], [190, 30, 18]]) {
        const x = ((x0 + Math.floor(t * 1.5)) % (VW + 40)) - 20;
        R(x, y + 4, w, 4, '#fcfcfc'); R(x + 3, y + 1, Math.round(w * 0.4), 3, '#fcfcfc'); R(x + Math.round(w * 0.45), y - 1, Math.round(w * 0.35), 5, '#fcfcfc');
        R(x + 1, y + 8, w - 2, 1, '#a4e4fc');
      }
      // a stone ledge with a chest on it, and gems bobbing above
      const lx = 26, ly = gy - 40;
      for (let i = 0; i < 5; i++) { R(lx + i * 8, ly, 8, 8, '#7c7c7c'); R(lx + i * 8, ly, 8, 1, '#bcbcbc'); R(lx + i * 8, ly, 1, 8, '#bcbcbc'); R(lx + i * 8 + 7, ly, 1, 8, '#000'); R(lx + i * 8, ly + 7, 8, 1, '#000'); }
      R(lx + 14, ly - 7, 11, 7, '#7c3c00'); R(lx + 14, ly - 7, 11, 1, '#000'); R(lx + 14, ly - 4, 11, 1, '#f8d878'); R(lx + 19, ly - 5, 2, 3, '#f8d878');
      R(lx + 13, ly - 7, 1, 7, '#000'); R(lx + 25, ly - 7, 1, 7, '#000');
      for (const [gx, ph] of [[lx + 4, 0], [lx + 34, 2]]) {
        const gy2 = ly - 14 + Math.round(Math.sin(t * 3 + ph));
        R(gx + 1, gy2, 1, 1, '#a4e4fc'); R(gx, gy2 + 1, 3, 1, '#a4e4fc'); R(gx - 1, gy2 + 2, 5, 1, '#5c94fc'); R(gx, gy2 + 3, 3, 1, '#1d2b53'); R(gx + 1, gy2 + 4, 1, 1, '#1d2b53');
        R(gx - 1, gy2 + 2, 1, 1, '#fcfcfc');
      }
      // a pipe on the right
      const px0 = 196, ph = 22;
      R(px0 + 1, gy - ph + 6, 18, ph - 6, '#00a800'); R(px0, gy - ph, 20, 6, '#00a800');
      R(px0 + 4, gy - ph + 6, 2, ph - 6, '#b8f818'); R(px0 + 2, gy - ph + 1, 2, 4, '#b8f818');
      R(px0 + 15, gy - ph + 6, 3, ph - 6, '#005800'); R(px0 + 17, gy - ph + 1, 2, 4, '#005800');
      R(px0, gy - ph, 20, 1, '#000'); R(px0, gy - ph + 5, 20, 1, '#000'); R(px0, gy - ph, 1, 6, '#000'); R(px0 + 19, gy - ph, 1, 6, '#000');
      R(px0 + 1, gy - ph + 6, 1, ph - 6, '#000'); R(px0 + 18, gy - ph + 6, 1, ph - 6, '#000');
      // flowers in the grass
      for (const fx of [70, 86, 150, 168, 228]) { R(fx, gy - 3, 1, 3, '#00a800'); R(fx - 1, gy - 5, 3, 1, '#fcfcfc'); R(fx, gy - 6, 1, 3, '#fcfcfc'); R(fx, gy - 5, 1, 1, '#f8d878'); }
      // the ground: a grass top over earth blocks
      R(0, gy, VW, 3, '#58d854'); R(0, gy + 3, VW, 1, '#00a800');
      for (let x = 0; x < VW; x += 3) R(x, gy - 1, 1, 1, '#58d854');
      for (let y = gy + 4; y < VH; y += 8) for (let x = -((y - gy) / 8 % 2) * 4; x < VW; x += 8) {
        R(x, y, 8, 8, '#c84c0c'); R(x, y, 8, 1, '#fc9838'); R(x + 7, y, 1, 8, '#7c3c00'); R(x, y + 7, 8, 1, '#7c3c00'); R(x + 2, y + 3, 1, 1, '#7c3c00'); R(x + 5, y + 5, 1, 1, '#fc9838');
      }
    },
    // the score line, on the same grid: score, gems, level and hearts for lives
    dress(g, t, o, ctx) {
      const { S } = ctx, px = PIX * S, y = 3 * px;
      pixText(g, 'SCORE ' + String(o.score + 100 * Math.floor(t / 3)).padStart(6, '0'), 6 * px, y, px, '#fcfcfc');
      const gx = 100 * px;
      g.fillStyle = '#a4e4fc'; g.fillRect(gx + px, y + px, px, px); g.fillRect(gx, y + 2 * px, 3 * px, px);
      g.fillStyle = '#5c94fc'; g.fillRect(gx - px, y + 3 * px, 5 * px, px);
      g.fillStyle = '#1d2b53'; g.fillRect(gx, y + 4 * px, 3 * px, px); g.fillRect(gx + px, y + 5 * px, px, px);
      pixText(g, '×' + two(o.gems), gx + 5 * px, y, px, '#fcfcfc');
      pixText(g, 'LEVEL ' + o.level, 145 * px, y, px, '#fcfcfc');
      const heart = ['01100110', '11111111', '11111111', '01111110', '00111100', '00011000'];
      for (let l = 0; l < o.lives; l++) heart.forEach((row, ry) => [...row].forEach((b, rx) => {
        if (b === '1') { g.fillStyle = '#d82800'; g.fillRect((200 + l * 10 + rx) * px, y + (ry + 0.5) * px, px, px); }
      }));
    },
  });

  // ---------- voxel ----------
  // The frame built from cubes seen a little from above. Each cell is a column whose height says how far it stands
  // out (the sky at the back, the world in front of it, the subject in front of all), and each pixel marches down
  // from above the tallest column until it meets one: on its front face, or through its top or left side.
  const VOXEL_POST = `
uniform float vcell, horizon;
float depthAt(vec2 c) {
  if (subject(c) > .5) return 2.4;
  vec3 col = S(c);
  if (c.y < horizon && col.b > col.r + .06 && col.b > col.g - .02 && luma(col) > .35) return 0.;
  // every patch of one colour is its own slab, so the cubes step wherever the colour changes
  vec3 qc = floor(col * 5.);
  return .6 + .9 * hash(qc.xy + qc.z * 7.31);
}
vec3 cellColour(vec2 cell) { return floor(blur((cell + .5) * vcell, vcell * .42) * 8. + .5) / 8.; }
void main() {
  vec2 p = px(), s = vec2(-.3, -.6) * vcell;
  vec2 cell = vec2(0.), last = vec2(-1e4);
  float face = 0., d = 0., hmax = 2.6, h = hmax;
  for (int i = 0; i <= 30; i++) {
    h = hmax - float(i) * hmax / 30.;
    vec2 q = p + h * s;
    cell = floor(q / vcell);
    d = depthAt((cell + .5) * vcell);
    if (d >= h - 1e-3) {
      if (i > 0 && cell != last) face = cell.y != last.y ? 1. : 2.;
      break;
    }
    last = cell;
  }
  vec3 base = cellColour(cell) * (.94 + .12 * h21(cell));
  vec2 l = fract((p + d * s) / vcell);
  vec3 col;
  if (face < .5) {
    // the front face, bevelled light at its top left and dark at its bottom right, and shaded under taller cubes
    col = base * .9;
    col *= 1. + .24 * (step(l.x, .12) + step(l.y, .12)) - .3 * (step(.88, l.x) + step(.88, l.y));
    float above = max(depthAt((cell + vec2(.5, -.5)) * vcell), depthAt((cell + vec2(-.5, -.5)) * vcell));
    if (above > d + .3) col *= .6 + .3 * l.y;
  } else if (face < 1.5) col = base * 1.3 + .05;
  else col = base * .6;
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'voxel', title: 'Voxel art', family: 'screens',
    post: VOXEL_POST,
    uniforms: (o, t, ctx) => ({ vcell: 18 * ctx.S, horizon: o.horizon ?? ctx.H * 0.66 }),
    paint: { line: 0, shade: 0.25 },
  });

  // ---------- vhs ----------
  // The picture as a home tape plays it back: luma soft and ringing, chroma smeared wide and late, lifted blacks,
  // lines that wander, a band of tracking noise drifting at the bottom, head-switching tear on the last lines,
  // snow and interlaced scanlines.
  const VHS_POST = `
vec3 yiq(vec3 c) { return vec3(dot(c, vec3(.299, .587, .114)), dot(c, vec3(.596, -.274, -.322)), dot(c, vec3(.211, -.523, .312))); }
vec3 rgbOf(vec3 y) { return vec3(y.x + .956 * y.y + .621 * y.z, y.x - .272 * y.y - .647 * y.z, y.x - 1.106 * y.y + 1.703 * y.z); }
void main() {
  vec2 p = px();
  float line = floor(p.y / (2. * k)), fr = floor(t * 30.);
  float jit = (h21(vec2(line, fr)) - .5) * 1.4 * k;
  float bandY = res.y * (.8 + .08 * sin(t * .6) + .04 * sin(t * 2.3));
  float band = exp(-pow((p.y - bandY) / (16. * k), 2.));
  jit += band * (h21(vec2(line * .7, fr + 3.)) - .5) * 40. * k;
  float tear = smoothstep(res.y - 16. * k, res.y - 2. * k, p.y);
  jit += tear * (30. + 20. * noise(vec2(p.y * .3, t * 20.))) * k;
  vec2 q = p + vec2(jit, 0.);
  float Y = 0., Yb = 0.;
  for (int i = -2; i <= 2; i++) { float w = 1. - abs(float(i)) * .3; Y += luma(S(q + vec2(float(i) * 1.6 * k, 0.))) * w; }
  Y /= 3.8;
  for (int i = -4; i <= 4; i++) Yb += luma(S(q + vec2(float(i) * 4. * k, 0.)));
  Yb /= 9.;
  Y += (Y - Yb) * .55;
  vec2 C = vec2(0.);
  for (int i = 0; i < 10; i++) C += yiq(S(q + vec2((float(i) - 2.) * 4.5 * k, 0.))).yz;
  C /= 10.;
  vec3 col = rgbOf(vec3(Y, C * 1.3));
  col = col * .88 + .05;
  col *= vec3(1.03, 1., .93);
  col += grain(p * vec2(.5, 1.)) * (.06 + .5 * band);
  float streak = band * step(.55, h21(vec2(floor(p.x / (5. * k)), line + fr)));
  col = mix(col, vec3(.92), streak * .65);
  col = mix(col, vec3(.1 + .5 * h21(vec2(floor(p.x / (3. * k)), fr))), tear * .5);
  col *= .9 + .1 * step(.5, fract(p.y / (2. * k) + fr * .5));
  col *= vignette(p, .3);
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'vhs', title: 'VHS camcorder', family: 'screens',
    defaults: { clock: [9, 41] },
    post: VHS_POST,
    paint: { line: 0, shade: 0.3 },
    // the camera's on-screen display in blocky white type
    dress(g, t, o, ctx) {
      const { W, H, S } = ctx, px = Math.round(6 * S), edge = '#101010';
      if (Math.floor(t * 1.2) % 4 !== 3) pixText(g, 'PLAY ▶', 96 * S, 80 * S, px, '#f4f4f4', edge);
      pixText(g, 'SP', W - 96 * S - pixWidth('SP', px), 80 * S, px, '#f4f4f4', edge);
      const s = Math.floor(t), [hh, mm] = o.clock, m2 = mm + Math.floor(s / 60);
      pixText(g, `0:${two(Math.floor(s / 60))}:${two(s % 60)}`, 96 * S, H - 150 * S, px, '#f4f4f4', edge);
      const [y, mo, d] = o.date || [1989, 10, 1], months = ['JAN.', 'FEB.', 'MAR.', 'APR.', 'MAY', 'JUN.', 'JUL.', 'AUG.', 'SEP.', 'OCT.', 'NOV.', 'DEC.'];
      const date = `${months[(mo - 1) % 12]} ${d} ${y}`, time = `${hh < 12 ? 'AM' : 'PM'} ${((hh + 11) % 12) + 1}:${two(m2 % 60)}`;
      pixText(g, time, W - 96 * S - pixWidth(time, px), H - 230 * S, px, '#f4f4f4', edge);
      pixText(g, date, W - 96 * S - pixWidth(date, px), H - 150 * S, px, '#f4f4f4', edge);
    },
  });

  // ---------- crt50s ----------
  // A black-and-white picture on a curved tube: soft and glowing, with a faint ghost, scanlines, a little snow and
  // flicker, bluish-white phosphor, and dark corners where the glass bends away.
  const CRT_POST = `
void main() {
  vec2 p = px(), uv = p / res - .5, a = vec2(res.x / res.y, 1.);
  vec2 w = uv * (1. + .08 * dot(uv * a, uv * a));
  vec2 q = (w + .5) * res;
  q.x += sin(q.y * .02 + t * 3.) * .6 * k;
  float l = luma(blur(q, 2.4 * k));
  l += luma(blur(q - vec2(16. * k, 0.), 3. * k)) * .14;
  l = clamp((l / 1.14 - .1) * 1.4, 0., 1.);
  float b = luma(blur(q, 22. * k));
  l += max(b - .5, 0.) * .5;
  l *= .74 + .26 * pow(sin(q.y / (4. * k) * 3.14159), 2.);
  l *= .96 + .04 * sin(t * 59.);
  l += grain(p) * .07;
  vec3 col = l * vec3(.86, .94, 1.04) + vec3(.025, .03, .035);
  col *= vignette(p, .9);
  o = vec4(col, 1.);
}`;
  const CABINET = {};
  // the screen's place in the cabinet, 16:9 so the picture isn't squeezed; the tube's opening is a little inside it
  const crtBox = ctx => { const S = ctx.S; return [140 * S, 96 * S, 1160 * S, 652.5 * S]; };
  function cabinet(ctx) {
    const { W, H, S } = ctx, key = `${W}x${H}`;
    if (CABINET[key]) return CABINET[key];
    const c = ctx.env.makeCanvas(W, H), g = c.getContext('2d'), rnd = ctx.rng(11);
    // walnut veneer, its grain running across
    const wood = g.createLinearGradient(0, 0, 0, H);
    wood.addColorStop(0, '#5e381c'); wood.addColorStop(0.5, '#4d2c15'); wood.addColorStop(1, '#3a200e');
    g.fillStyle = wood; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 420; i++) {
      const y0 = rnd() * H, a = (2 + rnd() * 6) * S, fq = 0.002 + rnd() * 0.004, ph = rnd() * TAU;
      g.strokeStyle = rnd() < 0.5 ? `rgba(25,12,4,${0.08 + rnd() * 0.14})` : `rgba(140,90,50,${0.05 + rnd() * 0.08})`;
      g.lineWidth = (0.6 + rnd() * 2.2) * S;
      g.beginPath();
      for (let x = 0; x <= W; x += 24 * S) { const y = y0 + Math.sin(x * fq / S + ph) * a + Math.sin(x * fq * 3.1 / S) * a * 0.3; x ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    }
    // a raised frame round the whole set
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 14 * S; g.strokeRect(7 * S, 7 * S, W - 14 * S, H - 14 * S);
    g.strokeStyle = 'rgba(255,210,160,0.12)'; g.lineWidth = 3 * S; g.strokeRect(20 * S, 20 * S, W - 40 * S, H - 40 * S);
    // the tube's mask: a dark rubber surround and a brass rim
    const hole = new ctx.env.Path2D();
    hole.roundRect(152 * S, 106 * S, 1136 * S, 632 * S, 120 * S);
    const rim = new ctx.env.Path2D();
    rim.roundRect(124 * S, 80 * S, 1192 * S, 684 * S, 136 * S);
    g.fillStyle = '#17110c'; g.fill(rim);
    g.strokeStyle = '#b48c48'; g.lineWidth = 7 * S; g.stroke(rim);
    g.strokeStyle = 'rgba(255,230,170,0.35)'; g.lineWidth = 2 * S; g.stroke(rim);
    // the speaker: a cloth grille behind wooden slats, under the screen and down the right
    const grille = (x, y, w, h) => {
      g.fillStyle = '#7d6748'; g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(40,28,16,0.35)';
      for (let yy = y; yy < y + h; yy += 4 * S) g.fillRect(x, yy, w, 1.4 * S);
      for (let xx = x; xx < x + w; xx += 4 * S) g.fillRect(xx, y, 1.4 * S, h);
      g.fillStyle = '#3f2410';
      for (let xx = x + 10 * S; xx < x + w; xx += 34 * S) { g.fillRect(xx, y, 14 * S, h); g.fillStyle = 'rgba(255,200,150,0.15)'; g.fillRect(xx, y, 2 * S, h); g.fillStyle = '#3f2410'; }
      g.strokeStyle = '#2a1708'; g.lineWidth = 6 * S; g.strokeRect(x, y, w, h);
    };
    grille(1390 * S, 600 * S, 380 * S, 360 * S);
    grille(160 * S, 820 * S, 1120 * S, 150 * S);
    // two knobs, channel and volume, the channel's numbers round it
    const knob = (x, y, r, turn) => {
      const k = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
      k.addColorStop(0, '#4a3627'); k.addColorStop(1, '#0d0805');
      g.fillStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.arc(x + 6 * S, y + 8 * S, r, 0, TAU); g.fill();
      g.fillStyle = k; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(255,220,180,0.18)'; g.lineWidth = 2 * S;
      for (let i = 0; i < 36; i++) { const a = i / 36 * TAU; g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.86); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.stroke(); }
      const cap = g.createRadialGradient(x - r * 0.15, y - r * 0.15, 1, x, y, r * 0.4);
      cap.addColorStop(0, '#f2e6c8'); cap.addColorStop(1, '#8a7348');
      g.fillStyle = cap; g.beginPath(); g.arc(x, y, r * 0.38, 0, TAU); g.fill();
      g.strokeStyle = '#f6efe0'; g.lineWidth = 5 * S; g.beginPath(); g.moveTo(x + Math.cos(turn) * r * 0.45, y + Math.sin(turn) * r * 0.45); g.lineTo(x + Math.cos(turn) * r * 0.85, y + Math.sin(turn) * r * 0.85); g.stroke();
    };
    g.fillStyle = '#d9c08a'; g.font = `${Math.round(22 * S)}px Didot, Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < 12; i++) { const a = -PI * 0.75 + i / 11 * PI * 1.5 - PI / 2; g.fillText(String(i + 2), 1580 * S + Math.cos(a) * 128 * S, 250 * S + Math.sin(a) * 128 * S); }
    knob(1580 * S, 250 * S, 92 * S, -PI * 0.3);
    knob(1580 * S, 470 * S, 66 * S, PI * 0.15);
    g.font = `${Math.round(18 * S)}px Didot, Georgia, serif`;
    g.fillText('CHANNEL', 1580 * S, 378 * S); g.fillText('VOLUME', 1580 * S, 560 * S);
    // the opening, then the glass: shadow at its edges and a soft reflection of the room
    g.save(); g.globalCompositeOperation = 'destination-out'; g.fill(hole); g.restore();
    g.save(); g.clip(hole);
    g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 46 * S; g.stroke(hole);
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 90 * S; g.stroke(hole);
    const glare = g.createRadialGradient(460 * S, 230 * S, 10 * S, 460 * S, 230 * S, 420 * S);
    glare.addColorStop(0, 'rgba(255,255,255,0.14)'); glare.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = glare; g.fillRect(152 * S, 106 * S, 1136 * S, 632 * S);
    g.restore();
    return (CABINET[key] = c);
  }
  Restyle.add({
    name: 'crt50s', title: '1950s television', family: 'screens',
    post: CRT_POST,
    paint: { line: 0, shade: 0.35 },
    box: crtBox,
    under(g, t, o, ctx) { g.fillStyle = '#050505'; g.fillRect(0, 0, ctx.W, ctx.H); },
    dress(g, t, o, ctx) { g.drawImage(cabinet(ctx), 0, 0); },
  });

  // ---------- glitch ----------
  // Errors that come in bursts: slices of rows thrown sideways, the colour channels pulled apart, blocks that show
  // stale or misplaced data in crushed colour, streaks smeared down from a row, and fine scanlines throughout.
  const GLITCH_POST = `
void main() {
  vec2 p = px();
  float tick = floor(t * 12.);
  float burst = .2 + .8 * smoothstep(.35, .75, noise(vec2(t * 1.4, 4.2)));
  float rA = floor(p.y / (22. * k)), rB = floor(p.y / (74. * k));
  float shift = 0.;
  if (h21(vec2(rB, tick)) > 1. - .35 * burst) shift += (h21(vec2(rB, tick + 3.)) - .5) * 320. * k * burst;
  if (h21(vec2(rA, tick + 1.)) > 1. - .22 * burst) shift += (h21(vec2(rA, tick + 5.)) - .5) * 110. * k;
  vec2 q = p + vec2(shift, 0.);
  float split = (4. + 26. * burst * step(.5, h21(vec2(rB, tick + 9.)))) * k;
  vec3 col = vec3(S(q + vec2(split, 0.)).r, S(q).g, S(q - vec2(split, 0.)).b);
  // corrupt blocks: stale data from elsewhere, in a few colours
  vec2 blk = floor(p / (32. * k));
  if (h21(blk + tick * .37) > 1. - .09 * burst) {
    vec2 off = (vec2(h21(blk + 1.7), h21(blk + 2.9)) - .5) * 260. * k;
    col = floor(S(floor((q + off) / (8. * k)) * 8. * k) * 4.) / 4.;
  }
  // streaks: a column smeared down from the top of its block
  if (h21(vec2(floor(p.x / (5. * k)), floor(t * 6.))) > 1. - .05 * burst) col = S(vec2(q.x, floor(q.y / (140. * k)) * 140. * k));
  // a bright line of noise now and then
  if (h21(vec2(floor(p.y / (2. * k)), tick + 11.)) > 1. - .006 * burst) col = vec3(h21(vec2(floor(p.x / (4. * k)), tick)));
  col = floor(col * mix(64., 10., burst * burst)) / mix(64., 10., burst * burst);
  col *= .92 + .08 * step(.5, fract(p.y / (3. * k)));
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'glitch', title: 'Glitch art', family: 'screens',
    post: GLITCH_POST,
    paint: { line: 1.5, shade: 0.3 },
  });
});
