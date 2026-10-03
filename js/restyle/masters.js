// Restyle masters: painting traditions from the old masters to folk and court painting.
//   baroque      tenebrism, with forms pulled out of near-black by one raking light, warm highlights, sudden shadow
//   rococo       pastel skies and soft clouds in an asymmetric gilded frame hung with flower garlands
//   romantic     the sublime, with a glowing vortex sky, mist in the valleys and the figure dark against it on a crag
//   hudson       the Hudson River School, with a luminous sky, hazy blue mountains, a mirror lake and dark framing trees
//   pastoral     a river landscape in thin oil on coarse canvas, with stippled leaves and a teal sky, in a gilt frame
//   regionalism  American Regionalism, with pillowy hills stitched with crop rows, lollipop trees and sculpted forms
//   naive        naive folk painting in bright flat colour, every tree the same size and every field patterned in dots
//   persian      a Persian miniature in jewel tones, with a high tilted ground, fine outlines and a gold-ruled page
//   gongbi       meticulous brush, with fine even ink outlines and layered soft colour on old silk
//   rinpa        bold decorative painting on gold leaf, with a stream of silver spirals and tarashikomi pooling
//   ndebele      Ndebele wall painting, with flat bright colour in heavy black outlines and geometric panels
//   madhubani    Madhubani, with double outlines, every space filled with hatching, scales or dots, and a border
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('../restyle.js'));
  else factory(root.Restyle);
})(typeof self !== 'undefined' ? self : this, function (Restyle) {
  'use strict';
  const TAU = Math.PI * 2;
  const glsl3 = c => { const [r, g, b] = Restyle.hex(c); return `vec3(${(r / 255).toFixed(3)}, ${(g / 255).toFixed(3)}, ${(b / 255).toFixed(3)})`; };

  // ---------- shared GLSL ----------
  const MLIB = `
// canvas weave, about -1..1, threads s px apart at 1080p
float weave(vec2 p, float s) { vec2 q = p / (k * s); return sin(q.x * 3.14159) * sin(q.y * 3.14159); }
// a net of fine cracks in old paint and varnish: 1 on a crack
float craquelure(vec2 p, float cell) {
  vec2 w = 14. * k * vec2(fbm(p * .004 / k), fbm(p * .004 / k + 9.)) - 7. * k;
  return smoothstep(1.2 * k, .25 * k, cells(p + w, cell * k, .9).w);
}
// within d px of a boundary between colours: 1 in the band, 0 away from it
float near(vec2 p, float d) { return smoothstep(.04, .12, edges(p, d)); }
`;
  // A first pass that measures how deep each pixel sits in its patch of flat colour over two radii (r and g), and in
  // the subject's whole silhouette (b). The second pass turns it into a normal, so flat shapes light as rounded forms.
  // The spiral of samples turns slowly across the frame, so its steps break up rather than ringing.
  const HEIGHT = `
uniform float hr1, hr2, hr3;
void main() {
  vec2 p = px();
  vec3 c = S(p);
  float a1 = 0., a2 = 0., a3 = 0., j = noise(p / (24. * k)) * 12.566;
  for (int i = 0; i < 32; i++) {
    float a = float(i) * 2.39996 + j, q = sqrt((float(i) + .5) / 32.);
    vec2 d = vec2(cos(a), sin(a)) * q;
    a1 += 1. - smoothstep(.07, .2, length(S(p + d * hr1) - c));
    a2 += 1. - smoothstep(.07, .2, length(S(p + d * hr2) - c));
    a3 += subject(p + d * hr3);
  }
  o = vec4(a1 / 32., a2 / 32., a3 / 32., 1.);
}`;
  // reading the height pass back: the normal of the rounded form at p, with the patch radii weighted s1 and s2 and
  // the subject's silhouette s3. The slope is averaged over a ring of taps, which also smooths the height's grain.
  const BUMP = `
vec3 H(vec2 p) { return texture(prev, uvOf(p)).rgb; }
vec3 bump(vec2 p, float e, float s1, float s2, float s3) {
  vec3 w = vec3(s1, s2, s3);
  vec2 g = vec2(0.);
  for (int i = 0; i < 8; i++) {
    vec2 d = vec2(cos(float(i) * .785398), sin(float(i) * .785398));
    g += d * (dot(H(p + d * e), w) - dot(H(p - d * e), w)) * .5;
  }
  g /= 4.;
  return normalize(vec3(-g, 1.));
}
`;

  // ---------- shared drawing ----------
  // backdrops draw in 1080p units: (U, 1080) is the frame, whatever its width
  function units(f, ctx) { f.save(); f.scale(ctx.S, ctx.S); return ctx.W / ctx.S; }
  const P = (ctx, pts, closed = true) => ctx.path(pts, closed);
  const C = (ctx, pts, closed = true) => ctx.curve(pts, closed);
  function disc(f, x, y, r, col) { f.fillStyle = col; f.beginPath(); f.arc(x, y, r, 0, TAU); f.fill(); }
  function fill(f, path, col) { f.fillStyle = col; f.fill(path); }
  // a rolling skyline from x0 to x1 at about y, closed down to `bottom`
  function hill(ctx, x0, x1, y, amp, freq, ph, bottom = 1080) {
    const pts = [[x0, bottom]];
    for (let x = x0; x <= x1 + 1; x += (x1 - x0) / 24) pts.push([x, y - amp * Math.sin((x - x0) / (x1 - x0) * Math.PI * freq + ph) ** 2]);
    pts.push([x1, bottom]);
    return C(ctx, pts, false);
  }

  // a pass that blurs the subject mask into a smooth falloff round the figure, read back as prev.r: a weighted disc
  // of samples whose spiral turns slowly across the frame, so no step in it lines up with the next
  const NEAR = `
void main() {
  vec2 p = px();
  float s = 0., ws = 0., j = noise(p / (30. * k)) * 12.566;
  for (int i = 0; i < 48; i++) {
    float q = sqrt((float(i) + .5) / 48.), a = float(i) * 2.39996 + j, w = exp(-q * q * 2.5);
    s += subject(p + vec2(cos(a), sin(a)) * q * 170. * k) * w;
    ws += w;
  }
  o = vec4(vec3(s / ws), 1.);
}`;

  // ---------- baroque ----------
  // One light from high on the left falls in a pool on the subject. Everything is shaded as rounded form from the
  // height pass, the shadows sink to warm black, and the old paint is varnished, glazed and cracked.
  const BAROQUE = MLIB + BUMP + `
uniform vec2 lp, aim;
uniform float pool;
void main() {
  vec2 p = px();
  vec3 c = S(p);
  float sub = subject(p);
  // the subject is rounded as one form with a little of each part's swell, and the room behind is barely modelled
  vec3 n = bump(p, 3. * k, mix(1., 1.4, sub), mix(.5, .35, sub), 5. * sub);
  vec3 L = normalize(vec3(lp - p, 800. * k));
  float lam = max(dot(n, L), 0.);
  // the pool: brightest where it falls on the subject, stretched back toward the light
  vec2 ax = normalize(aim - lp);
  vec2 d = p - aim;
  float r = length(vec2(dot(d, ax) * .7, dot(d, vec2(-ax.y, ax.x)))) / (pool * k);
  // the pool's edge falls away quickly, as the light is cut off by a shutter
  float lit = smoothstep(1., .25, r + .12 * (fbm(p * .003 / k) - .5));
  lit *= mix(.6, 1.35, sub);
  float shade = smoothstep(.05, .95, lam);
  vec3 base = pow(saturation(c, .7), vec3(1.1));
  // what lies outside the pool keeps a glimmer of its colour, so a drape still reads as deep red
  vec3 col = base * (.08 + lit * (.15 + 1.3 * shade));
  // warm highlights, a glint on the lit side of the subject, and the darks sinking into umber
  col *= mix(vec3(.78, .6, .44), vec3(1.14, 1., .82), smoothstep(.0, .7, lit * shade));
  float spec = pow(max(dot(reflect(-L, n), vec3(0., 0., 1.)), 0.), 18.) * lit * sub;
  col += vec3(1., .86, .62) * spec * .35;
  col = max(col, vec3(.028, .02, .014));
  // oil on canvas: weave, a dragged brush in the lights, varnish and cracks
  col *= 1. + .035 * weave(p, 1.6) + .06 * (noise(vec2(p.x * .05, p.y * .012) / k) - .5) * smoothstep(.05, .4, lit);
  col *= vec3(1., .94, .8);
  col *= 1. - .1 * craquelure(p, 18.) * smoothstep(.05, .5, luma(col));
  col *= vignette(p, .5);
  o = vec4(col, 1.);
}`;

  Restyle.add({
    name: 'baroque', title: 'Baroque tenebrism', family: 'masters',
    post: [HEIGHT, BAROQUE],
    uniforms(o, t, ctx) {
      const [fx, fy] = o.focus || [ctx.W / 2, ctx.H / 2];
      return { hr1: 46 * ctx.S, hr2: 14 * ctx.S, hr3: 30 * ctx.S, aim: o.light ? o.light[1] : [fx + 120 * ctx.S, fy - 40 * ctx.S], lp: o.light ? o.light[0] : [fx - 900 * ctx.S, fy - 700 * ctx.S], pool: o.pool || 620 };
    },
    paint: { line: 0, shade: 0.3, dark: '#1a120c' },
    // a dark room: a crimson drape, a table laid with fruit, bread and a jug, and a floor that falls into shadow
    backdrop(f, t, o, ctx) {
      const U = units(f, ctx), fl = (o.floor || 905 * ctx.S) / ctx.S;
      f.fillStyle = '#3a2a1c'; f.fillRect(0, 0, U, 1080);
      f.fillStyle = '#2e2117'; f.fillRect(0, fl - 300, U, 300);
      f.fillStyle = '#24190f'; f.fillRect(0, fl - 40, U, 1080);
      // the drape, gathered high on the left and falling in folds
      fill(f, C(ctx, [[0, 0], [620, 0], [560, 90], [420, 210], [300, 420], [250, 700], [180, 1080], [0, 1080]]), '#7a1c16');
      f.strokeStyle = '#4c0f0b'; f.lineWidth = 16;
      for (const [a, b] of [[[520, 30], [210, 1080]], [[400, 60], [110, 1080]], [[300, 50], [40, 1080]]]) { f.beginPath(); f.moveTo(...a); f.quadraticCurveTo(a[0] - 120, 500, ...b); f.stroke(); }
      f.strokeStyle = '#a8342a'; f.lineWidth = 6;
      for (const [a, b] of [[[470, 40], [170, 1080]], [[350, 60], [80, 1080]]]) { f.beginPath(); f.moveTo(...a); f.quadraticCurveTo(a[0] - 120, 500, ...b); f.stroke(); }
      // the table on the right, under a white cloth
      const tx = 1220, ty = fl - 250;
      f.fillStyle = '#2a1a10'; f.fillRect(tx, ty, U - tx, 1080 - ty);
      fill(f, C(ctx, [[tx - 20, ty], [U, ty - 6], [U, ty + 120], [tx + 380, ty + 150], [tx + 160, ty + 210], [tx - 10, ty + 170]]), '#d9d0bb');
      f.fillStyle = '#b8ad96'; f.fillRect(tx - 20, ty - 10, U - tx + 20, 14);
      // a pewter jug, a loaf, grapes, pears and a pomegranate
      fill(f, C(ctx, [[tx + 470, ty - 6], [tx + 440, ty - 120], [tx + 470, ty - 200], [tx + 530, ty - 210], [tx + 560, ty - 130], [tx + 540, ty - 6]]), '#8f8f86');
      fill(f, P(ctx, [[tx + 520, ty - 205], [tx + 590, ty - 225], [tx + 545, ty - 190]]), '#7b7b72');
      fill(f, C(ctx, [[tx + 80, ty - 4], [tx + 90, ty - 60], [tx + 200, ty - 80], [tx + 300, ty - 50], [tx + 310, ty - 4]]), '#b07a3a');
      for (let i = 0; i < 16; i++) disc(f, tx + 330 + (i % 4) * 18 + (i >> 2) * 6, ty - 70 + (i >> 2) * 16, 11, '#3d1f3a');
      disc(f, tx + 240, ty - 40, 34, '#c2b24a'); disc(f, tx + 620, ty - 30, 36, '#a8342a');
      disc(f, tx + 660, ty - 60, 26, '#c9b94e');
      f.restore();
    },
  });

  // ---------- regionalism ----------
  // Every patch is lit as a pillow from the upper left, so hills, crowns and clothes swell like Grant Wood's.
  const REGION = MLIB + BUMP + `
void main() {
  vec2 p = px();
  vec3 c = S(p);
  vec3 n = bump(p, 3. * k, 2.6, 1., 2. * subject(p));
  vec3 L = normalize(vec3(-.55, -.7, .55));
  float lam = dot(n, L);
  vec3 col = c * (.72 + .5 * lam);
  col = mix(col, col * vec3(.72, .66, .82), smoothstep(.1, -.4, lam) * .5);
  col += vec3(1., .95, .82) * pow(max(dot(reflect(-L, n), vec3(0., 0., 1.)), 0.), 10.) * .12;
  // smooth oil on board: no weave, just a faint drag of the brush and a warm varnish
  col *= 1. + .03 * (noise(vec2(p.x * .03, p.y * .006) / k) - .5);
  col = mix(col, col * vec3(1.04, 1., .9), .6);
  col *= vignette(p, .3);
  o = vec4(col, 1.);
}`;
  const REG = { sage: '#8fa37a', dgreen: '#3f5b3a', green: '#62804c', wheat: '#d9b45b', ochre: '#c08a3e', rust: '#a4522f', cream: '#f1e4c6',
    blue: '#7f9bb3', lav: '#8a7ea6', peach: '#f0b58a', brown: '#5b3b25', plum: '#5a4560', sky: '#a9c1cf', white: '#f4ede0', red: '#a8342a' };
  // crop rows draped over a hill: each row follows the hill's top, bunched at the crest and spreading at its foot
  function rows(f, ctx, top, x0, x1, y1, cols, n) {
    for (let k = 0; k < n; k++) {
      const u0 = Math.pow(k / n, 0.75), u1 = Math.pow((k + 0.5) / n, 0.75);
      f.beginPath();
      for (let x = x0; x <= x1; x += 10) { const tp = top(x); f.lineTo(x, tp + (y1 - tp) * u0); }
      for (let x = x1; x >= x0; x -= 10) { const tp = top(x); f.lineTo(x, tp + (y1 - tp) * u1); }
      f.closePath();
      f.fillStyle = cols[k % cols.length];
      f.fill();
    }
  }
  function lollipop(f, x, y, r, crown) {
    f.fillStyle = REG.brown; f.fillRect(x - r * 0.1, y - r * 1.1, r * 0.2, r * 1.1);
    disc(f, x, y - r * 1.6, r, crown);
  }
  Restyle.add({
    name: 'regionalism', title: 'American Regionalism', family: 'masters',
    post: [HEIGHT, REGION],
    uniforms: (o, t, ctx) => ({ hr1: 60 * ctx.S, hr2: 16 * ctx.S, hr3: 26 * ctx.S }),
    paint: { line: 0.6, ink: '#4a3022', shade: 0.15, dark: '#3a2a3a' },
    // a sculpted sky in rolls, hills stitched with crop rows, lollipop trees, a farm and a road winding off
    backdrop(f, t, o, ctx, m) {
      const U = units(f, ctx), hz = (o.horizon || 720 * ctx.S) / ctx.S, fl = (o.floor || 905 * ctx.S) / ctx.S;
      const sky = f.createLinearGradient(0, 0, 0, hz);
      sky.addColorStop(0, '#8fa8bf'); sky.addColorStop(0.7, '#cdd6cf'); sky.addColorStop(1, '#f0dcb4');
      f.fillStyle = sky; f.fillRect(0, 0, U, hz + 40);
      for (const [x, y, s] of [[260, 170, 1.1], [1000, 110, 0.9], [1560, 200, 1.2], [700, 300, 0.7]]) {
        for (const [dx, dy, r, c] of [[0, 20, 60, '#b9b2c4'], [-60, 30, 44, '#c7c0cf'], [70, 28, 50, '#c7c0cf'], [0, 0, 56, REG.cream], [-55, 12, 40, REG.cream], [60, 10, 44, REG.cream]])
          disc(f, x + dx * s, y + dy * s, r * s, c);
      }
      if (o.sun) { const [sx, sy, sr] = o.sun; disc(f, sx / ctx.S, sy / ctx.S, sr / ctx.S * 0.55, '#f6e3b0'); }
      // hills far to near, each stitched with rows that follow its back
      const H = [
        [hz - 40, 120, 2, 0.3, REG.lav, ['rgba(241,228,198,.35)', 'rgba(90,69,96,.3)'], 10],
        [hz + 10, 150, 1.5, 1.4, REG.sage, ['rgba(217,180,91,.6)', 'rgba(63,91,58,.45)'], 14],
        [hz + 80, 130, 1.2, 2.6, REG.wheat, ['rgba(192,138,62,.55)', 'rgba(241,228,198,.45)'], 16],
        [fl - 40, 90, 1, 0.9, REG.green, ['rgba(63,91,58,.5)', 'rgba(143,163,122,.5)'], 18],
      ];
      H.forEach(([y, amp, fr, ph, col, cols, n], i) => {
        const top = x => y - amp * Math.sin(x / U * Math.PI * fr + ph) ** 2;
        f.beginPath(); f.moveTo(0, 1080);
        for (let x = 0; x <= U; x += 10) f.lineTo(x, top(x));
        f.lineTo(U, 1080); f.closePath();
        f.fillStyle = col; f.fill();
        f.save(); f.clip(); rows(f, ctx, top, 0, U, i === 3 ? 1080 : top(U / 2) + 260, cols, n); f.restore();
        // lollipop trees along the crest of the middle hills
        if (i === 1 || i === 2) for (let k = 0; k < 6; k++) { const x = 120 + k * 320 + i * 90; lollipop(f, x, top(x) + 6, 22 - i * 3 + (i === 2 ? 10 : 0), k % 2 ? REG.dgreen : '#4d6b40'); }
      });
      // a white farmhouse and a red barn on the sage hill, and the road winding down to us
      const fx = 1380, fy = hz + 30;
      f.fillStyle = REG.white; f.fillRect(fx, fy - 60, 70, 60);
      fill(f, P(ctx, [[fx - 8, fy - 60], [fx + 35, fy - 100], [fx + 78, fy - 60]]), '#5a4a50');
      f.fillStyle = REG.red; f.fillRect(fx + 100, fy - 70, 90, 70);
      fill(f, P(ctx, [[fx + 92, fy - 70], [fx + 145, fy - 110], [fx + 198, fy - 70]]), '#7a2a22');
      f.strokeStyle = REG.cream; f.lineCap = 'round';
      f.lineWidth = 70; f.beginPath(); f.moveTo(1560, 1080); f.bezierCurveTo(1400, fl - 60, 1700, hz + 140, 1460, fy + 4); f.stroke();
      lollipop(f, 300, fl - 10, 70, REG.dgreen);
      lollipop(f, 1720, fl + 10, 60, '#4d6b40');
      f.restore();
    },
  });

  // ---------- naive ----------
  // Bright, careful and flat: colours snap to a small bright palette, edges are painted clean with a hairline, and
  // every broad field away from its edges is dotted in rows, as a folk painter fills it dot by dot.
  const NAIVE_PAL = ['#3d8fd6', '#9cc8ea', '#f6f2e6', '#4ca64c', '#21703a', '#f2cf1d', '#d8342c', '#f08a24', '#7a4a26', '#e88cb0', '#d6a64a', '#1d1d2a', '#b9774e', '#2a4fa0', '#8a5aa8', '#e9d3a4'];
  const NAIVE = MLIB + `
void main() {
  vec2 p = px();
  vec3 c0 = S(p);
  vec3 c = nearest(saturation(c0, 1.35) * 1.05);
  float sub = subject(p);
  // a dot in rows, offset every other row, in a lighter or darker shade of the field
  float cell = 13. * k;
  vec2 q = p / cell;
  q.x += .5 * mod(floor(q.y), 2.);
  vec2 f = fract(q) - .5;
  float dot1 = 1. - smoothstep(.17, .25, length(f));
  float sky = step(max(c0.r + .08, c0.g + .03), c0.b) * step(.35, luma(c0));
  float field = (1. - near(p, 9. * k)) * (1. - sky) * (1. - sub) * step(luma(c), .9);
  float l = luma(c);
  vec3 tint = l > .55 ? c * .78 : mix(c, vec3(1., .97, .85), .45);
  // greens take little white flowers instead of plain dots, now and then
  float flower = step(.82, hash(floor(q) + 3.1)) * step(c.r + .1, c.g);
  vec3 dc = mix(tint, vec3(.98, .96, .9), flower);
  c = mix(c, dc, dot1 * field);
  // a dark hairline round each shape, and the board's paint a little uneven
  c *= 1. - .45 * smoothstep(.15, .5, edges(p, .9 * k));
  c *= 1. + .05 * (noise(p * .04 / k) - .5) + .025 * (noise(vec2(p.x * .2, p.y * .02) / k) - .5);
  o = vec4(c, 1.);
}`;
  Restyle.add({
    name: 'naive', title: 'Naive folk painting', family: 'masters',
    palette: NAIVE_PAL,
    post: NAIVE,
    paint: { line: 1.2, ink: '#1d1d2a', shade: 0 },
    // a patchwork valley tilted up to a high horizon, rows of same-sized trees, a white church, sheep and a rayed sun
    backdrop(f, t, o, ctx, m) {
      const U = units(f, ctx), fl = (o.floor || 905 * ctx.S) / ctx.S, hz = 300;
      f.fillStyle = '#3d8fd6'; f.fillRect(0, 0, U, hz + 20);
      for (const [x, y] of [[300, 120], [900, 80], [1500, 150]]) for (const [dx, dy, r] of [[0, 0, 40], [44, -14, 46], [90, 0, 38]]) disc(f, x + dx, y + dy, r, '#f6f2e6');
      if (o.sun) {
        const [sx, sy, sr] = o.sun.map(v => v / ctx.S), y = Math.min(sy, hz - 90), r = Math.min(sr * 0.45, 80);
        f.strokeStyle = '#f2cf1d'; f.lineWidth = 8;
        for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; f.beginPath(); f.moveTo(sx + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2); f.lineTo(sx + Math.cos(a) * r * 1.6, y + Math.sin(a) * r * 1.6); f.stroke(); }
        disc(f, sx, y, r, '#f2cf1d');
        if (m) for (const g of [m.heat, m.light]) { g.beginPath(); g.arc(sx * ctx.S, y * ctx.S, r * ctx.S, 0, TAU); g.fill(); }
      }
      // fields in bands up the valley, each a different colour, divided by hedges
      const cols = ['#4ca64c', '#d6a64a', '#21703a', '#e9d3a4', '#4ca64c', '#f2cf1d', '#21703a', '#d6a64a'];
      const ys = [hz, 370, 450, 540, 640, 760, fl - 20, 1080];
      for (let i = 0; i < ys.length - 1; i++) {
        const wob = x => 14 * Math.sin(x / 260 + i * 1.7);
        for (let j = 0; j < 3; j++) {
          const x0 = j ? j * U / 3 + 40 * Math.sin(i * 2.1) : -20, x1 = j < 2 ? (j + 1) * U / 3 + 40 * Math.sin(i * 2.1 + 1) : U + 20;
          const pts = [[x0, ys[i] + wob(x0)], [x1, ys[i] + wob(x1)], [x1, ys[i + 1] + wob(x1)], [x0, ys[i + 1] + wob(x0)]];
          fill(f, P(ctx, pts), cols[(i * 3 + j * 5) % cols.length]);
        }
        if (i < ys.length - 2) { f.strokeStyle = '#21703a'; f.lineWidth = 6; f.beginPath(); for (let x = 0; x <= U; x += 20) f.lineTo(x, ys[i + 1] + wob(x)); f.stroke(); }
      }
      // rows of trees all the same size, near or far
      for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) {
        const x = 80 + i * 220 + (r % 2) * 110, y = ys[r + 1] - 4;
        if (Math.abs(x - 930) < 140 && r > 1) continue;
        f.fillStyle = '#7a4a26'; f.fillRect(x - 4, y - 30, 8, 30);
        disc(f, x, y - 48, 26, r % 2 ? '#21703a' : '#4ca64c');
      }
      // a white church with a red roof and steeple, and two houses
      const cx = 1380, cy = 520;
      f.fillStyle = '#f6f2e6'; f.fillRect(cx, cy - 70, 120, 70); f.fillRect(cx + 120, cy - 150, 40, 150);
      fill(f, P(ctx, [[cx - 8, cy - 70], [cx + 60, cy - 120], [cx + 128, cy - 70]]), '#d8342c');
      fill(f, P(ctx, [[cx + 114, cy - 150], [cx + 140, cy - 220], [cx + 166, cy - 150]]), '#d8342c');
      f.fillStyle = '#1d1d2a'; f.fillRect(cx + 50, cy - 36, 22, 36); f.fillRect(cx + 133, cy - 120, 14, 18);
      for (const [hx, hy, c] of [[420, 440, '#f08a24'], [620, 610, '#e88cb0']]) {
        f.fillStyle = '#f6f2e6'; f.fillRect(hx, hy - 50, 80, 50);
        fill(f, P(ctx, [[hx - 6, hy - 50], [hx + 40, hy - 86], [hx + 86, hy - 50]]), c);
        f.fillStyle = '#1d1d2a'; f.fillRect(hx + 30, hy - 26, 18, 26);
      }
      // sheep grazing
      for (const [x, y] of [[300, 720], [470, 760], [1580, 700], [1700, 830], [1250, 800]]) {
        f.fillStyle = '#f6f2e6'; f.beginPath(); f.ellipse(x, y, 30, 18, 0, 0, TAU); f.fill();
        disc(f, x + 30, y - 8, 9, '#1d1d2a');
        f.fillStyle = '#1d1d2a'; f.fillRect(x - 18, y + 14, 5, 14); f.fillRect(x + 12, y + 14, 5, 14);
      }
      f.restore();
    },
  });

  // ---------- ndebele ----------
  // Every boundary between colours gets a heavy black band, the colours snap to house paint, and the brush leaves
  // the whitewash a little patchy. The outlines wobble slightly, as painted by hand along a ruled edge.
  const NDEBELE_PAL = ['#f4f1e8', '#141414', '#c8202a', '#1f4aa8', '#f2c018', '#2e8b3e', '#2fa3b8', '#e889a8', '#c98a3a', '#5a3a8a', '#8fc6e8', '#7a4a2a', '#e86a1c'];
  const NDEBELE = MLIB + `
void main() {
  vec2 p = px();
  vec2 w = 1.4 * k * vec2(noise(p * .05 / k) - .5, noise(p * .05 / k + 7.) - .5);
  vec3 c = saturation(S(p + w), 1.25);
  // the darkest colours are lifted first, so navy cloth paints blue rather than black
  c = nearest(mix(c, pow(c, vec3(.7)), smoothstep(.3, .08, luma(c))));
  float line = near(p + w, 4.5 * k);
  c = mix(c, vec3(.08, .075, .07), line);
  // the wall shows through thin paint, and the brush drags in long strokes
  float drag = noise(vec2(p.x * .012, p.y * .09) / k);
  c *= .93 + .1 * drag;
  c = mix(c, vec3(.86, .82, .74), .07 * smoothstep(.55, .8, fbm(p * .015 / k)));
  c *= 1. - .05 * smoothstep(.6, .9, noise(p * .3 / k));
  o = vec4(c, 1.);
}`;
  Restyle.add({
    name: 'ndebele', title: 'Ndebele wall painting', family: 'masters',
    palette: NDEBELE_PAL,
    post: NDEBELE,
    paint: { line: 0, shade: 0 },
    // a homestead wall painted in panels of stepped gables, chevrons and diamonds round a doorway, on packed earth
    backdrop(f, t, o, ctx, m) {
      const U = units(f, ctx), fl = (o.floor || 905 * ctx.S) / ctx.S, top = 90, base = fl - 70;
      f.fillStyle = '#8fc6e8'; f.fillRect(0, 0, U, top);
      f.fillStyle = '#c98a3a'; f.fillRect(0, base, U, 1080);
      f.fillStyle = '#f4f1e8'; f.fillRect(0, top, U, base - top);
      // a band of triangles under the wall's coping, and a dado of black and ochre along its foot
      f.fillStyle = '#141414'; f.fillRect(0, top, U, 14);
      for (let x = 0; x < U; x += 60) fill(f, P(ctx, [[x, top + 14], [x + 30, top + 60], [x + 60, top + 14]]), ['#c8202a', '#1f4aa8', '#f2c018', '#2e8b3e'][(x / 60) % 4]);
      f.fillStyle = '#141414'; f.fillRect(0, base - 40, U, 40);
      for (let x = 0; x < U; x += 48) { f.fillStyle = (x / 48) % 2 ? '#f2c018' : '#c8202a'; f.fillRect(x + 6, base - 32, 36, 24); }
      // panels: each a coloured field in a black frame, holding a stepped gable, chevrons or a diamond
      const motifs = ['gable', 'chev', 'diamond', 'razor', 'gable', 'chev', 'diamond'];
      const pw = U / 7, py0 = top + 90, py1 = base - 70;
      for (let i = 0; i < 7; i++) {
        const x0 = i * pw + 18, x1 = (i + 1) * pw - 18, cx = (x0 + x1) / 2, mid = (py0 + py1) / 2;
        const bg = ['#f2c018', '#2fa3b8', '#e889a8', '#2e8b3e', '#c8202a', '#1f4aa8', '#f2c018'][i], fg = ['#1f4aa8', '#c8202a', '#2e8b3e', '#f2c018', '#2fa3b8', '#e889a8', '#c8202a'][i];
        f.fillStyle = bg; f.fillRect(x0, py0, x1 - x0, py1 - py0);
        const mo = motifs[i];
        if (mo === 'gable') {
          // a house front with a stepped roof, as the walls themselves are painted
          for (let s = 0; s < 4; s++) fill(f, P(ctx, [[x0 + 14 + s * 22, mid + 40 - s * 50], [x1 - 14 - s * 22, mid + 40 - s * 50], [x1 - 14 - s * 22, mid + 90 - s * 50], [x0 + 14 + s * 22, mid + 90 - s * 50]]), s % 2 ? '#f4f1e8' : fg);
          f.fillStyle = '#141414'; f.fillRect(cx - 16, mid + 140, 32, py1 - mid - 140);
          fill(f, P(ctx, [[x0 + 14, mid + 90], [x1 - 14, mid + 90], [x1 - 14, py1], [x0 + 14, py1]]), fg);
          f.fillStyle = '#f4f1e8'; f.fillRect(cx - 18, mid + 130, 36, py1 - mid - 130);
        } else if (mo === 'chev') {
          for (let s = 0; s < 7; s++) { const y = py0 + 30 + s * 70; fill(f, P(ctx, [[x0 + 10, y], [cx, y + 40], [x1 - 10, y], [x1 - 10, y + 26], [cx, y + 66], [x0 + 10, y + 26]]), s % 2 ? fg : '#f4f1e8'); }
        } else if (mo === 'diamond') {
          for (let s = 0; s < 3; s++) { const r = 130 - s * 42; fill(f, P(ctx, [[cx, mid - r * 1.6], [cx + r, mid], [cx, mid + r * 1.6], [cx - r, mid]]), [fg, '#f4f1e8', '#141414'][s]); }
        } else {
          // the razor blade: a long hexagon with notched ends
          for (let s = 0; s < 3; s++) { const y = py0 + 60 + s * 150; fill(f, P(ctx, [[x0 + 14, y + 40], [x0 + 50, y], [x1 - 50, y], [x1 - 14, y + 40], [x1 - 50, y + 80], [x0 + 50, y + 80]]), s === 1 ? '#f4f1e8' : fg); }
        }
      }
      f.restore();
    },
  });

  // ---------- madhubani ----------
  // A double line runs round every shape, two strokes either side of its edge with hatching in the gap, and each
  // shape's inside is filled with its own pattern: fine hatching, crosshatching, fish scales or dots.
  const MADHU_PAL = ['#efe2c4', '#e8b520', '#d6402a', '#2b3f7a', '#3f8a3a', '#e0708a', '#1a1612', '#c4862e', '#5fa8c8', '#8a3a2a', '#f08a24'];
  const MADHU = MLIB + `
float ring(vec2 p, float d, float w) { return clamp(near(p, d) - near(p, d - w), 0., 1.); }
void main() {
  vec2 p = px();
  vec2 w = 1.2 * k * vec2(noise(p * .04 / k) - .5, noise(p * .04 / k + 5.) - .5);
  vec2 q = p + w;
  vec3 c0 = S(q);
  vec3 c = nearest(saturation(c0, 1.3));
  vec3 ink = vec3(.1, .085, .07);
  // the pattern for this shape, chosen by its colour
  float id = floor(hash(floor(c.rg * 7.) + floor(c.b * 7.) * 3.1 + 1.3) * 5.);
  float s = 7. * k;
  vec2 r = rot2(p, .7854) / s;
  float pat = 0.;
  if (id < 1.) pat = smoothstep(.16, .06, abs(fract(r.y) - .5));
  else if (id < 2.) pat = max(smoothstep(.12, .04, abs(fract(r.y) - .5)), smoothstep(.12, .04, abs(fract(r.x) - .5)));
  else if (id < 3.) { vec2 g = p / (16. * k); g.x += .5 * mod(floor(g.y), 2.); vec2 f = fract(g) - vec2(.5, 0.); pat = smoothstep(.09, .03, abs(length(f) - .5)) * step(.0, f.y); }
  else if (id < 4.) { vec2 g = p / (11. * k); g.x += .5 * mod(floor(g.y), 2.); pat = 1. - smoothstep(.13, .22, length(fract(g) - .5)); }
  float inside = 1. - near(q, 10. * k);
  // skin is left plain, as the painters leave faces and hands
  float skin = subject(q) * step(c0.b + .05, c0.g) * step(c0.g + .05, c0.r) * step(.12, luma(c0)) * step(luma(c0), .75);
  inside *= 1. - skin;
  // big plain grounds stay mostly plain, with a scatter of small strokes
  float l = luma(c);
  vec3 pc = l > .6 ? mix(c, ink, .7) : mix(c, vec3(.98, .94, .84), .6);
  c = mix(c, pc, pat * inside * .85);
  // the double line, and hatching in the channel between its strokes
  float gap = near(q, 6. * k) * (1. - ring(q, 6.5 * k, 2.4 * k));
  float hat = smoothstep(.2, .05, abs(fract((p.x + p.y) / (4.5 * k)) - .5));
  c = mix(c, ink, gap * hat * .9);
  c = mix(c, ink, ring(q, 6.5 * k, 2.4 * k));
  c = mix(c, ink, smoothstep(.2, .6, edges(q, 1. * k)) * .85);
  // handmade paper under it all
  c *= .94 + .08 * paper(p, 2.);
  o = vec4(c, 1.);
}`;
  // a border of sawtooth triangles inside a double line, a vine with leaves, and a fish in each corner
  function madhuBorder(g, ctx) {
    const { W, H, S } = ctx, b = 60 * S, ink = '#1a1612';
    g.save();
    g.fillStyle = '#efe2c4';
    g.fillRect(0, 0, W, b); g.fillRect(0, H - b, W, b); g.fillRect(0, 0, b, H); g.fillRect(W - b, 0, b, H);
    g.strokeStyle = ink; g.lineWidth = 3 * S;
    for (const d of [6, 12, b / S - 12, b / S - 6]) g.strokeRect(d * S, d * S, W - 2 * d * S, H - 2 * d * S);
    // sawtooth along each side between the inner rules
    const tooth = (x0, y0, x1, y1, n, out) => {
      for (let i = 0; i < n; i++) {
        const u0 = i / n, u1 = (i + 1) / n, ax = x0 + (x1 - x0) * u0, ay = y0 + (y1 - y0) * u0, bx = x0 + (x1 - x0) * u1, by = y0 + (y1 - y0) * u1;
        g.beginPath(); g.moveTo(ax, ay); g.lineTo((ax + bx) / 2 + out[0], (ay + by) / 2 + out[1]); g.lineTo(bx, by); g.closePath();
        g.fillStyle = i % 2 ? '#d6402a' : '#e8b520'; g.fill(); g.stroke();
      }
    };
    const i0 = 12 * S, depth = (b - 24 * S);
    tooth(i0, i0, W - i0, i0, Math.round(W / (44 * S)), [0, depth]);
    tooth(i0, H - i0, W - i0, H - i0, Math.round(W / (44 * S)), [0, -depth]);
    tooth(i0, i0, i0, H - i0, Math.round(H / (44 * S)), [depth, 0]);
    tooth(W - i0, i0, W - i0, H - i0, Math.round(H / (44 * S)), [-depth, 0]);
    // a fish in each corner, double-outlined, scaled and eyed
    for (const [x, y, a] of [[b * 1.9, b * 1.9, 0.6], [W - b * 1.9, b * 1.9, Math.PI - 0.6], [b * 1.9, H - b * 1.9, -0.6], [W - b * 1.9, H - b * 1.9, Math.PI + 0.6]]) {
      g.save(); g.translate(x, y); g.rotate(a); g.scale(S, S);
      const body = new ctx.env.Path2D('M-44 0 C-20 -26 26 -26 40 0 C26 26 -20 26 -44 0 Z M40 0 L62 -18 L58 0 L62 18 Z');
      g.fillStyle = '#3f8a3a'; g.fill(body); g.lineWidth = 3; g.stroke(body);
      g.lineWidth = 1.6;
      for (let i = -2; i <= 2; i++) { g.beginPath(); g.arc(-4 + i * 10, 0, 9, -1, 1); g.stroke(); }
      g.fillStyle = '#efe2c4'; g.beginPath(); g.arc(-28, -4, 6, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = ink; g.beginPath(); g.arc(-28, -4, 2.4, 0, TAU); g.fill();
      g.restore();
    }
    g.restore();
  }
  Restyle.add({
    name: 'madhubani', title: 'Madhubani painting', family: 'masters',
    palette: MADHU_PAL,
    post: MADHU,
    paint: { line: 0, shade: 0 },
    dress(g, t, o, ctx) { madhuBorder(g, ctx); },
  });

  // ---------- rococo ----------
  // Soft pastel oil: colour is feathered along slanting strokes and softened at the edges, lifted toward white,
  // pinked in the lights and cooled in the shadows. The subject keeps its edges.
  const ROCOCO = MLIB + `
void main() {
  vec2 p = px();
  float sub = subject(p);
  float ang = .85 + .9 * (noise(p * .005 / k) - .5);
  vec2 dir = vec2(cos(ang), sin(ang));
  vec3 c = vec3(0.);
  for (int i = -3; i <= 3; i++) c += S(p + dir * float(i) * 2.6 * k * (1. - .7 * sub));
  c /= 7.;
  c = mix(c, blur(p, 6. * k), .3 * (1. - sub));
  c = mix(c, vec3(1., .98, .96), .14);
  c = saturation(c, 1.05);
  float l = luma(c);
  c += vec3(.07, .0, .035) * smoothstep(.55, .95, l);
  c += vec3(-.03, .015, .05) * smoothstep(.55, .2, l);
  // a feathery brush, the canvas, and a warm glaze
  c *= 1. + .06 * (noise(rot2(p, -ang) * vec2(.25, .02) / k) - .5) + .025 * weave(p, 1.4);
  c *= vec3(1.02, .99, .95);
  o = vec4(c, 1.);
}`;
  // gold leaf on carved wood: a gradient from a lit edge to a shadowed one, with a dark line where it turns
  function gilt(g, x0, y0, x1, y1) {
    const gr = g.createLinearGradient(x0, y0, x1, y1);
    gr.addColorStop(0, '#fff1b8'); gr.addColorStop(0.3, '#e2b850'); gr.addColorStop(0.65, '#a87a26'); gr.addColorStop(1, '#5e4012');
    return gr;
  }
  // a C-scroll: a curve that curls into a spiral at each end, stroked thick in gilt
  function cscroll(g, x, y, r, a, flip, S) {
    g.save(); g.translate(x, y); g.rotate(a); g.scale(flip ? -S : S, S);
    const pts = [];
    for (let i = 0; i <= 60; i++) { const u = i / 60, th = Math.PI * (0.15 + 1.7 * u); pts.push([Math.cos(th) * r, Math.sin(th) * r * 0.8]); }
    const curl = (cx, cy, rr, a0, dir) => { for (let i = 0; i <= 30; i++) { const u = i / 30, th = a0 + dir * u * Math.PI * 1.7, q = rr * (1 - 0.65 * u); pts.push([cx + Math.cos(th) * q, cy + Math.sin(th) * q]); } };
    g.lineCap = 'round';
    const draw = (w, style) => {
      g.strokeStyle = style; g.lineWidth = w;
      g.beginPath(); pts.forEach(([px, py], i) => i ? g.lineTo(px, py) : g.moveTo(px, py)); g.stroke();
      g.beginPath(); const e = pts[60]; for (let i = 0; i <= 30; i++) { const u = i / 30, th = Math.PI * 1.85 + u * Math.PI * 1.6, q = r * 0.32 * (1 - 0.6 * u); const px = e[0] + Math.cos(th) * q - r * 0.05, py = e[1] + Math.sin(th) * q + r * 0.3; i ? g.lineTo(px, py) : g.moveTo(e[0], e[1]); } g.stroke();
      g.beginPath(); const s0 = pts[0]; for (let i = 0; i <= 30; i++) { const u = i / 30, th = Math.PI * 0.15 - u * Math.PI * 1.6, q = r * 0.28 * (1 - 0.6 * u); const px = s0[0] + Math.cos(th) * q - r * 0.1, py = s0[1] + Math.sin(th) * q - r * 0.2; i ? g.lineTo(px, py) : g.moveTo(s0[0], s0[1]); } g.stroke();
    };
    draw(r * 0.22, '#4a3010');
    draw(r * 0.16, gilt(g, -r, -r, r, r));
    draw(r * 0.05, 'rgba(255,240,190,0.7)');
    g.restore();
  }
  // a rocaille shell: a fan of ridges with a scalloped edge
  function shell(g, x, y, r, a, S) {
    g.save(); g.translate(x, y); g.rotate(a); g.scale(S, S);
    g.beginPath(); g.moveTo(0, 0);
    for (let i = 0; i <= 9; i++) { const th = Math.PI * (1.08 + 0.84 * i / 9), q = r * (1 + 0.08 * Math.sin(i * 1.7)); g.quadraticCurveTo(Math.cos(th - 0.05) * q * 1.12, Math.sin(th - 0.05) * q * 1.12, Math.cos(th) * q, Math.sin(th) * q); }
    g.closePath();
    g.fillStyle = gilt(g, -r, -r, r, 0); g.fill();
    g.strokeStyle = '#4a3010'; g.lineWidth = r * 0.05; g.stroke();
    g.lineWidth = r * 0.035;
    for (let i = 0; i <= 9; i++) { const th = Math.PI * (1.08 + 0.84 * i / 9); g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(th) * r * 0.92, Math.sin(th) * r * 0.92); g.stroke(); }
    g.restore();
  }
  // a garland of roses and leaves sagging between two points
  function garland(g, a, b, sag, S, rnd) {
    for (let i = 0; i <= 26; i++) {
      const u = i / 26, x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u + sag * 4 * u * (1 - u);
      g.fillStyle = i % 2 ? '#6f8f52' : '#58763f';
      for (let j = 0; j < 2; j++) { g.beginPath(); g.ellipse(x + (rnd() - 0.5) * 22 * S, y + (rnd() - 0.5) * 16 * S, 12 * S, 6 * S, rnd() * 3, 0, TAU); g.fill(); }
      if (i % 2 === 0) {
        const r = (9 + 5 * rnd()) * S;
        g.fillStyle = ['#f2b8c0', '#e88ea0', '#f8d6c8'][i % 3]; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
        g.fillStyle = 'rgba(190,80,100,0.6)'; g.beginPath(); g.arc(x + r * 0.15, y + r * 0.1, r * 0.45, 0, TAU); g.fill();
      }
    }
  }
  Restyle.add({
    name: 'rococo', title: 'Rococo', family: 'masters',
    post: ROCOCO,
    paint: { line: 0, shade: 0.12, dark: '#7a6a8a' },
    box: ctx => [ctx.W * 0.075, ctx.H * 0.095, ctx.W * 0.85, ctx.H * 0.84],
    // a powder-blue sky banked with pink and gold clouds over a soft park, feathery trees, an urn of roses
    backdrop(f, t, o, ctx, m) {
      const U = units(f, ctx), hz = (o.horizon || 720 * ctx.S) / ctx.S, fl = (o.floor || 905 * ctx.S) / ctx.S;
      const sky = f.createLinearGradient(0, 0, 0, hz);
      sky.addColorStop(0, '#86b0dc'); sky.addColorStop(0.6, '#d6d8ee'); sky.addColorStop(1, '#fbd8c6');
      f.fillStyle = sky; f.fillRect(0, 0, U, hz + 30);
      if (o.sun) { const [sx, sy, sr] = o.sun.map(v => v / ctx.S); const gl = f.createRadialGradient(sx, sy, 0, sx, sy, sr * 1.6); gl.addColorStop(0, '#fff3d0'); gl.addColorStop(0.5, 'rgba(255,236,200,0.6)'); gl.addColorStop(1, 'rgba(255,236,200,0)'); f.fillStyle = gl; f.fillRect(0, 0, U, hz); }
      for (const [x, y, s] of [[240, 260, 1.4], [1500, 180, 1.6], [900, 120, 0.9], [1250, 360, 1]]) {
        for (const [dx, dy, r, c] of [[0, 30, 70, '#eaa6b4'], [-80, 40, 54, '#f0b6c0'], [80, 36, 60, '#f2bcc0'], [0, 0, 64, '#fdeee8'], [-62, 14, 48, '#fff6ee'], [66, 10, 52, '#fbe2d2'], [20, -30, 40, '#fffaf2']])
          disc(f, x + dx * s, y + dy * s, r * s, c);
      }
      fill(f, hill(ctx, 0, U, hz - 20, 70, 1.6, 0.6, hz + 60), '#a8c4d0');
      fill(f, hill(ctx, 0, U, hz + 30, 50, 2.2, 2.1), '#a6cc98');
      f.fillStyle = '#bcd894'; f.fillRect(0, fl - 50, U, 1080);
      // feathery trees, built of soft overlapping tufts
      for (const [x, y, s, c1, c2] of [[260, 560, 1.4, '#86ae84', '#c4ddaa'], [1640, 520, 1.6, '#7aa480', '#b6d4a4'], [520, 640, 0.8, '#94bb8a', '#cfe2b0']]) {
        f.fillStyle = '#7a6250'; f.fillRect(x - 10 * s, y, 20 * s, (fl - y) - 10);
        for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(i / 26) * 130 * s; disc(f, x + Math.cos(a) * r, y - 60 * s + Math.sin(a) * r * 0.75, 52 * s, i % 3 ? c1 : c2); }
      }
      // a stone urn of roses on a pedestal
      const ux = 1330, uy = fl - 30;
      f.fillStyle = '#d8d0c4'; f.fillRect(ux - 40, uy - 150, 80, 150);
      fill(f, C(ctx, [[ux - 70, uy - 150], [ux - 80, uy - 220], [ux - 40, uy - 250], [ux + 40, uy - 250], [ux + 80, uy - 220], [ux + 70, uy - 150]]), '#e6dfd2');
      for (let i = 0; i < 12; i++) disc(f, ux - 60 + (i % 6) * 24, uy - 260 - Math.floor(i / 6) * 22 - 8 * Math.sin(i), 15, ['#f2b8c0', '#e88ea0', '#f8d6c8'][i % 3]);
      // roses in the grass
      for (let i = 0; i < 18; i++) disc(f, 60 + i * 107 + 30 * Math.sin(i * 3.1), fl + 40 + 50 * Math.sin(i * 1.7), 11, ['#f2b8c0', '#e88ea0', '#fbeee6'][i % 3]);
      f.restore();
    },
    under(g, t, o, ctx) {
      // a damask wall behind the frame
      g.fillStyle = '#4f6a5a'; g.fillRect(0, 0, ctx.W, ctx.H);
      g.fillStyle = 'rgba(255,255,255,0.05)';
      for (let y = 0; y < ctx.H; y += 90 * ctx.S) for (let x = (y / (90 * ctx.S)) % 2 * 60 * ctx.S; x < ctx.W; x += 120 * ctx.S) { g.beginPath(); g.ellipse(x, y, 24 * ctx.S, 36 * ctx.S, 0, 0, TAU); g.fill(); }
    },
    // the gilded frame: a moulding with C-scrolls and a shell crest set off-centre, hung with a garland
    dress(g, t, o, ctx) {
      const { W, H, S } = ctx, [bx, by, bw, bh] = [W * 0.075, H * 0.095, W * 0.85, H * 0.84], fw = 34 * S;
      g.save();
      g.lineJoin = 'round';
      g.strokeStyle = '#4a3010'; g.lineWidth = fw + 6 * S; g.strokeRect(bx - fw / 2, by - fw / 2, bw + fw, bh + fw);
      g.strokeStyle = gilt(g, bx - fw, by - fw, bx + bw * 0.3, by + bh); g.lineWidth = fw; g.strokeRect(bx - fw / 2, by - fw / 2, bw + fw, bh + fw);
      g.strokeStyle = 'rgba(255,240,190,0.75)'; g.lineWidth = 3 * S; g.strokeRect(bx - fw * 0.75, by - fw * 0.75, bw + fw * 1.5, bh + fw * 1.5);
      g.strokeStyle = '#5e4012'; g.lineWidth = 4 * S; g.strokeRect(bx - 2 * S, by - 2 * S, bw + 4 * S, bh + 4 * S);
      // rocaille: heavier at the top left and bottom right than at the other corners
      cscroll(g, bx - 10 * S, by + 70 * S, 70, -0.4, false, S);
      cscroll(g, bx + 90 * S, by - 14 * S, 58, 1.2, false, S);
      shell(g, bx + 10 * S, by + 4 * S, 74, -0.7, S);
      cscroll(g, bx + bw + 8 * S, by + bh - 70 * S, 64, Math.PI - 0.5, false, S);
      cscroll(g, bx + bw - 90 * S, by + bh + 14 * S, 52, Math.PI + 1.1, false, S);
      shell(g, bx + bw - 6 * S, by + bh - 2 * S, 60, Math.PI - 0.7, S);
      cscroll(g, bx + bw + 4 * S, by + 40 * S, 40, 0.8, true, S);
      cscroll(g, bx - 6 * S, by + bh - 40 * S, 36, -2.2, true, S);
      const cx = bx + bw * 0.58;
      cscroll(g, cx - 70 * S, by - 6 * S, 44, 0.3, true, S);
      cscroll(g, cx + 70 * S, by - 6 * S, 44, -0.3, false, S);
      shell(g, cx, by + 6 * S, 64, 0, S);
      garland(g, [bx + 120 * S, by + 10 * S], [cx - 40 * S, by + 16 * S], 70 * S, S, Restyle.rng(5));
      garland(g, [cx + 40 * S, by + 16 * S], [bx + bw - 60 * S, by + 10 * S], 90 * S, S, Restyle.rng(9));
      g.restore();
    },
  });

  // ---------- romantic ----------
  // The world wheels round the light: everything but the subject is drawn round it in swept strokes, the light
  // blooms gold, the blues sink toward warm grey, and the paint is scumbled thin and thick.
  const ROMANTIC = MLIB + `
uniform vec2 sun;
void main() {
  vec2 p = px();
  float sub = subject(p);
  vec2 d = p - sun;
  float r = length(d) / k;
  // the swirl stills near the subject, and strokes never pick up its colour, so it leaves no ghost
  float nearby = texture(prev, uvOf(p)).r;
  float a = .9 * exp(-r / 560.) * (1. - sub) * (1. - smoothstep(.0, .45, nearby));
  vec2 q = sun + rot2(d, a);
  vec2 tg = normalize(vec2(-d.y, d.x) + 1e-4);
  vec3 c = S(p) * .3;
  float ws = .3;
  float len = 5. * k * (.5 + .5 * (1. - smoothstep(.0, .45, nearby)));
  for (int i = -3; i <= 3; i++) { vec2 s = q + tg * float(i) * len; float w = 1. - smoothstep(.0, .1, subject(s)); c += S(s) * w; ws += w; }
  c /= ws;
  c = mix(c, S(p), sub);
  c += vec3(1., .82, .5) * exp(-r / 340.) * .45 * (1. - .7 * sub);
  // Turner's palette: warm through and through, the blues pulled toward violet grey
  c = mix(c, vec3(luma(c)) * vec3(1.1, .98, .8), .35 * (1. - sub));
  c *= 1. + .05 * weave(p, 1.7) + .12 * (fbm(rot2(d, .4) * vec2(.012, .04) / k) - .5) * (1. - sub);
  c *= vignette(p, .65);
  o = vec4(c, 1.);
}`;
  Restyle.add({
    name: 'romantic', title: 'Romantic sublime', family: 'masters',
    post: [NEAR, ROMANTIC],
    uniforms: (o, t, ctx) => ({ sun: o.sun ? o.sun.slice(0, 2) : [ctx.W / 2, ctx.H * 0.4] }),
    // the lone figure stands dark against the glow
    paint: { line: 0, shade: 0.25, dark: '#1c1814', fill: c => Restyle.mix(c, '#2c2620', 0.5) },
    // a vortex of storm round a blazing light, peaks far off, mist in the valley, and a dark crag under the figure
    backdrop(f, t, o, ctx, m) {
      const U = units(f, ctx), fl = (o.floor || 905 * ctx.S) / ctx.S, [sx, sy, sr] = (o.sun || [ctx.W / 2, 0.4 * ctx.H, 200 * ctx.S]).map(v => v / ctx.S);
      const sky = f.createRadialGradient(sx, sy, 0, sx, sy, U * 0.75);
      sky.addColorStop(0, '#fffbe8'); sky.addColorStop(0.1, '#fbe6a4'); sky.addColorStop(0.28, '#e6b45e'); sky.addColorStop(0.5, '#a87a4a'); sky.addColorStop(0.75, '#5e5258'); sky.addColorStop(1, '#2e2a32');
      f.fillStyle = sky; f.fillRect(0, 0, U, 1080);
      // the arms of the storm, sweeping round the light
      for (let i = 0; i < 9; i++) {
        f.strokeStyle = i % 2 ? 'rgba(60,52,58,0.35)' : 'rgba(255,236,190,0.3)'; f.lineWidth = 40 + 30 * (i % 3);
        f.beginPath();
        for (let j = 0; j <= 40; j++) { const u = j / 40, th = i * 0.7 + u * 3.2, rr = 160 + u * 900 + i * 30; f.lineTo(sx + Math.cos(th) * rr, sy + Math.sin(th) * rr * 0.7); }
        f.stroke();
      }
      if (m) for (const g of [m.heat, m.light]) { g.beginPath(); g.arc(sx * ctx.S, sy * ctx.S, sr * 0.4 * ctx.S, 0, TAU); g.fill(); }
      // far peaks, pale with distance, and the mist that fills the valley
      fill(f, P(ctx, [[0, 760], [220, 600], [330, 650], [520, 520], [700, 640], [1200, 610], [1420, 480], [1560, 560], [1760, 500], [U, 600], [U, 820], [0, 820]]), '#9a8e92');
      for (let i = 0; i < 6; i++) { f.fillStyle = `rgba(236,222,200,${0.35 - i * 0.04})`; f.beginPath(); f.ellipse(U / 2 + Math.sin(i * 2) * 300, 720 + i * 40, 1100, 70 + i * 10, 0, 0, TAU); f.fill(); }
      // dark crags at either side, and the promontory the figure sits on
      fill(f, P(ctx, [[0, 1080], [0, 300], [90, 380], [140, 330], [220, 520], [300, 600], [340, 760], [420, 900], [470, 1080]]), '#2e2824');
      fill(f, P(ctx, [[U, 1080], [U, 420], [1830, 470], [1770, 600], [1700, 700], [1650, 880], [1560, 1080]]), '#2a2420');
      fill(f, P(ctx, [[560, 1080], [600, fl + 10], [700, fl - 6], [960, fl - 10], [1200, fl], [1300, fl + 30], [1380, 1080]]), '#3a322a');
      fill(f, P(ctx, [[620, 1080], [700, fl + 60], [900, fl + 40], [1100, fl + 80], [1200, 1080]]), '#2c2621');
      f.restore();
    },
  });

  // ---------- hudson ----------
  // Glazed oil in a golden light: things near the horizon melt into a luminous haze, the light blooms where the
  // sky glows, and the corners darken under the varnish.
  const HUDSON = MLIB + `
uniform float hz;
uniform vec3 glow;
void main() {
  vec2 p = px();
  float sub = subject(p);
  vec3 c = mix(S(p), blur(p, 1.6 * k), .5);
  float far = exp(-pow((p.y - hz) / (200. * k), 2.)) * (1. - sub) * step(p.y, hz + 120. * k);
  c = mix(c, vec3(.98, .9, .74), far * .38);
  float r = length(p - glow.xy) / (glow.z * k);
  c += vec3(1., .86, .58) * exp(-r * r) * .3 * (1. - sub);
  c = pow(c, vec3(1.06)) * vec3(1.05, 1., .88);
  c *= 1. + .02 * weave(p, 1.2) + .03 * (noise(vec2(p.x * .03, p.y * .008) / k) - .5);
  c *= 1. - .05 * craquelure(p, 14.) * smoothstep(.3, .7, luma(c));
  c *= vignette(p, .75);
  o = vec4(c, 1.);
}`;
  Restyle.add({
    name: 'hudson', title: 'Hudson River School', family: 'masters',
    post: HUDSON,
    uniforms(o, t, ctx) {
      const [sx, sy] = o.sun || [ctx.W * 0.5, ctx.H * 0.4];
      return { hz: o.horizon || 720 * ctx.S, glow: [sx, Math.min(sy, (o.horizon || 720 * ctx.S) - 160 * ctx.S), 420] };
    },
    paint: { line: 0, shade: 0.28, dark: '#2a2420' },
    // a glowing sky over hazy ranges mirrored in a still lake, a dark bank, and a blasted tree framing the view
    backdrop(f, t, o, ctx, m) {
      const U = units(f, ctx), fl = (o.floor || 905 * ctx.S) / ctx.S, hz = 600, sx = (o.sun ? o.sun[0] / ctx.S : U / 2), sy = hz - 160;
      const skyFill = (y0, y1, flip) => {
        const gr = f.createLinearGradient(0, y0, 0, y1);
        gr.addColorStop(flip ? 1 : 0, '#5f79a0'); gr.addColorStop(0.55, '#c9c3b2'); gr.addColorStop(flip ? 0 : 1, '#f6dc9e');
        return gr;
      };
      f.fillStyle = skyFill(0, hz, false); f.fillRect(0, 0, U, hz);
      const gl = f.createRadialGradient(sx, sy, 0, sx, sy, 520);
      gl.addColorStop(0, '#fffbe6'); gl.addColorStop(0.25, 'rgba(255,240,196,0.85)'); gl.addColorStop(1, 'rgba(255,230,170,0)');
      f.fillStyle = gl; f.fillRect(0, 0, U, hz);
      if (m) for (const g of [m.heat, m.light]) { g.beginPath(); g.arc(sx * ctx.S, sy * ctx.S, 60 * ctx.S, 0, TAU); g.fill(); }
      // streaks of cloud lit gold from below
      for (const [x, y, w] of [[300, 170, 520], [1200, 120, 640], [800, 300, 420], [1600, 330, 380]]) {
        f.fillStyle = 'rgba(120,110,130,0.45)'; f.beginPath(); f.ellipse(x, y, w, 26, -0.03, 0, TAU); f.fill();
        f.fillStyle = 'rgba(255,214,160,0.7)'; f.beginPath(); f.ellipse(x + 10, y + 12, w * 0.85, 10, -0.03, 0, TAU); f.fill();
      }
      // three ranges, paler as they go back, then the same again upside down in the lake
      const ranges = [[hz - 40, 150, 2.2, 0.4, '#b3abbd'], [hz - 10, 110, 1.6, 1.8, '#8f90a6'], [hz + 10, 70, 2.8, 0.9, '#6a7a74']];
      const draw = flip => ranges.forEach(([y, a, fr, ph, c]) => {
        f.beginPath(); f.moveTo(0, hz);
        for (let x = 0; x <= U; x += 12) { const h = a * (0.75 * Math.abs(Math.sin(x / U * Math.PI * fr + ph)) + 0.15 * Math.abs(Math.sin(x / 47 + ph)) + 0.1 * Math.abs(Math.sin(x / 19 + fr))); f.lineTo(x, flip ? 2 * hz - (y - h) : y - h); }
        f.lineTo(U, hz); f.closePath(); f.fillStyle = flip ? Restyle.mix(c, '#2a3438', 0.15) : c; f.fill();
      });
      draw(false);
      f.fillStyle = skyFill(hz, fl, true); f.fillRect(0, hz, U, fl - hz);
      f.fillStyle = gl; f.save(); f.translate(0, 2 * hz); f.scale(1, -1); f.fillRect(0, hz - 400, U, 400); f.restore();
      draw(true);
      f.strokeStyle = 'rgba(255,240,210,0.35)'; f.lineWidth = 2;
      for (let i = 0; i < 18; i++) { const y = hz + 20 + i * i * 0.9, x = 200 + ((i * 397) % 1500); f.beginPath(); f.moveTo(x, y); f.lineTo(x + 120 + i * 8, y); f.stroke(); }
      // the near bank, and rocks along the water
      fill(f, C(ctx, [[0, 1080], [0, fl - 70], [300, fl - 40], [700, fl - 20], [1100, fl - 26], [1500, fl - 60], [U, fl - 90], [U, 1080]]), '#4a4230');
      for (const [x, y, r] of [[520, fl - 20, 40], [1260, fl - 30, 56], [1420, fl - 50, 30]]) { f.fillStyle = '#6a604a'; f.beginPath(); f.ellipse(x, y, r * 1.5, r * 0.7, 0, Math.PI, TAU); f.fill(); }
      // a blasted tree framing the left, its dead top snapped, and dark foliage overhanging the right
      fill(f, C(ctx, [[60, 1080], [80, 700], [120, 420], [170, 160], [200, 60], [230, 170], [210, 420], [200, 700], [230, 1080]]), '#2a241c');
      f.strokeStyle = '#2a241c'; f.lineCap = 'round';
      for (const [a, b, c, w] of [[[180, 380], [330, 300], [420, 330], 22], [[190, 260], [90, 170], [40, 120], 16], [[200, 520], [360, 500], [450, 430], 18]]) { f.lineWidth = w; f.beginPath(); f.moveTo(...a); f.quadraticCurveTo(...b, ...c); f.stroke(); }
      // foliage in ragged clusters of small dabs, darkest inside
      const rnd = Restyle.rng(4);
      const clump = (cx, cy, rx, ry, n) => { for (let i = 0; i < n; i++) { const a = rnd() * TAU, q = Math.sqrt(rnd()); disc(f, cx + Math.cos(a) * rx * q, cy + Math.sin(a) * ry * q, 8 + 14 * rnd(), ['#1f281a', '#26301f', '#33402a', '#3f4e30'][Math.floor(rnd() * 4)]); } };
      for (const [cx, cy, rx, ry] of [[U - 60, 80, 240, 120], [U - 120, 260, 200, 110], [U - 40, 420, 120, 140], [U - 300, 120, 140, 70], [470, 320, 90, 40], [360, 290, 60, 30], [80, 160, 70, 40]]) clump(cx, cy, rx, ry, Math.round(rx * ry / 140));
      f.restore();
    },
  });

  // ---------- pastoral ----------
  // Thin oil on coarse linen. Greens break into leaf dabs, each taking the colour under its own centre, so a crown
  // or a bank ends in ragged leaves. Sprays of them are lit from the upper left and dark beneath. The sky is
  // scumbled, with the weave and rubbed patches showing, and colour sinks to teal, sap green and ochre under varnish.
  const PASTORAL = MLIB + BUMP + `
uniform float hz, haze, own;
const vec3 SUN = vec3(-.5, -.65, .57);
// sprays of leaves are wider than they are tall, and what lies in shade turns dark and cool
const vec2 SPRAY = vec2(1., 1.9);
const vec3 SHADE = vec3(.38, .48, .54);
// how leafy a flat colour is: a green, or the dull gold of a turning leaf
float leafy(vec3 c) {
  float g = max(c.g, .1);
  float green = smoothstep(.03, .08, (c.g - max(c.r, c.b)) / g) * smoothstep(.08, .14, (c.g - min(c.r, c.b)) / g) * smoothstep(.012, .03, c.g - max(c.r, c.b));
  float gold = smoothstep(.45, .55, (c.g - c.b) / g) * smoothstep(1.22, 1.16, c.r / g) * step(c.b, c.g);
  return max(green, gold);
}
float skyish(vec3 c) { return smoothstep(.0, .08, c.b - c.r - .04) * smoothstep(-.06, .02, c.b - c.g) * smoothstep(.3, .45, luma(c)); }
// the painting's palette: blues turn teal, strong colour is knocked back, and old varnish greys it a little
vec3 grade(vec3 c) {
  c.g = mix(c.g, c.b, .8 * smoothstep(0., .2, c.b - c.g) * smoothstep(-.05, .05, c.g - c.r));
  float ch = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  c = mix(vec3(luma(c)), c, mix(1., .3 / max(ch, .3), .85));
  c = c * vec3(.95, .97, .92) + vec3(.01, .018, .018);
  // and the darks sink
  return c * mix(.78, 1., smoothstep(.06, .4, luma(c)));
}
// the topmost leaf over p in a layer of dabs laid on a jittered grid c px across, each lying at about angle a: xy
// its centre, z how far out p is from its middle (1 at its edge, 9 where no leaf covers p), w its place in the pile
vec4 dab(vec2 p, float c, float a, float layer) {
  // each layer's grid is turned its own way, so the leaves never fall into level rows
  float turn = .6 + layer * 1.3;
  vec2 i0 = floor(rot2(p, turn) / c);
  vec4 hit = vec4(p, 9., -1.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 ci = i0 + vec2(x, y), key = ci + layer * 71.3;
    float h = h21(key);
    if (h < hit.w) continue;
    vec2 cc = rot2((ci + .5 + (vec2(h21(key + 3.7), h21(key + 9.1)) - .5) * .9) * c, -turn);
    float e = length(rot2(p - cc, -a - (h21(key + 5.3) - .5) * 1.6) / (c * vec2(.8, .42)));
    if (e < 1. && leafy(S(cc)) > .5 && subject(cc) < .5) hit = vec4(cc, e, h);
  }
  return hit;
}
// a leaf's colour under light l, from -1 in deep shade to 1 in full light: shade is cold and dark, light is yellow
vec3 leafTone(vec3 c, float l) {
  vec3 lit = mix(c * 1.35, vec3(.7, .68, .36) * (.55 + .9 * luma(c)), .55);
  return l < 0. ? mix(c, c * SHADE, min(-l, 1.)) : mix(c, lit, min(l, 1.));
}
// lays a layer of leaves c px long over col. Each is a dab of the colour under its own centre, so a crown or a bank
// ends in ragged leaves. light is the light on the mass and on its spray, bias shifts it, and thin is the share
// of leaves left out.
vec3 leaves(vec3 col, vec2 q, float c, float fan, vec2 light, float layer, float bias, float thin) {
  vec4 h = dab(q, c, fan, layer);
  if (h.z > 1.) return col;
  vec3 lc = S(h.xy);
  // foliage, which is dark or broken into small shapes, is leafier than open grass
  float dark = smoothstep(.6, .36, luma(lc)), rough = max(dark, .7 * smoothstep(.85, .5, texture(prev, uvOf(h.xy)).r));
  float l = clamp((light.x + light.y * rough) * mix(.35, 1., rough) + (.2 + .4 * rough) * (h21(h.xy + layer * 3.1) - .5) + bias * dark, -1., 1.);
  return mix(col, leafTone(lc, l), smoothstep(1., .6, h.z) * step(thin, h21(h.xy + 7.7 + layer)));
}
void main() {
  vec2 p = px();
  float sub = subject(p);
  // the brush wanders a little, so no edge runs quite true
  vec2 wob = 3. * k * (vec2(noise(p * .02 / k + seed), noise(p * .02 / k + 9.3)) - .5);
  vec2 q = p + wob * (1. - sub);
  vec3 c0 = S(q);
  // clouds are as soft as the sky they lie in
  float pale = smoothstep(.78, .9, luma(c0)) * smoothstep(.16, .06, max(c0.r, max(c0.g, c0.b)) - min(c0.r, min(c0.g, c0.b)));
  float sk = max(skyish(c0), pale * skyish(blur(q, 16. * k))) * (1. - sub);
  // everything is blended smooth, the sky softest, and rounded a little toward the light
  vec3 col = mix(c0, blur(q, mix(2.5, 8., sk) * (1. - .6 * sub) * k), mix(.6, .9, sk) * (1. - .5 * sub));
  float lam = dot(bump(p, 3. * k, 1.3, .6, 4. * sub), SUN) - SUN.z;
  col *= 1. + mix(.2 * (1. - own), .9, sub) * lam * (1. - sk);
  // foliage hangs in sprays, each lit along its top and dark beneath, with its leaves fanned out from its middle
  vec2 qs = (q + 14. * k * vec2(noise(q * .012 / k), noise(q * .012 / k + 4.)) + 70. * k * vec2(noise(q * .0025 / k + 8.), noise(q * .0025 / k + 1.))) * SPRAY;
  vec4 d2 = cells(qs, 52. * k, .9);
  vec2 sd = (qs - d2.xy) / SPRAY;
  float fan = atan(sd.y * .6, sd.x) + 2. * (noise(q * .03 / k + 6.) - .5);
  vec2 light = vec2((3. - 2.2 * own) * (dot(bump(q, 3. * k, 1.5, .7, 0.), SUN) - SUN.z), .6 * clamp(-(sd.y * SPRAY.y + .35 * sd.x) / (26. * k), -1., 1.));
  // under the leaves is shade, then the leaves go on from large to small and from dark to light
  float grassy = leafy(c0) * (1. - sub);
  col = mix(col, leafTone(col, -.9), grassy * smoothstep(.6, .36, luma(c0)));
  col = leaves(col, q, 6. * k, fan, light, 0., -.3, 0.);
  col = leaves(col, q, 4.6 * k, fan, light, 1., 0., .15);
  col = leaves(col, q, 3.6 * k, fan, light, 2., .3, .6);
  // colour is broken across every passage, warmer here and cooler there
  float soft = 1. - sub;
  col *= 1. + (.12 * (fbm(p * .012 / k + 5.) - .5) + .08 * (fbm(p * .04 / k + 9.) - .5)) * soft * (1. - .5 * sk);
  col += vec3(.05, .012, -.05) * (fbm(p * .007 / k + 13.) - .5) * soft * (1. - sk);
  // the hairs of the brush leave fine streaks, level in the sky, on water and on sand, and upright in grass
  float hairs = mix(noise(vec2(p.x * .03, p.y * .5) / k + 20.), noise(vec2(p.x * .45, p.y * .07) / k + 30.), grassy * smoothstep(.36, .6, luma(c0))) - .5;
  col *= 1. + .045 * hairs * soft * (1. - .5 * sk);
  col = mix(col, mix(S(p), blur(p, 1.6 * k), .5) * (1. + .5 * lam) * (1. + .08 * (fbm(p * .04 / k + 9.) - .5) + .04 * hairs), sub);
  col = grade(col);
  // distance pales toward the horizon
  float dy = (p.y - hz) / k;
  float far = exp(-pow(dy / (dy < 0. ? 130. : 40.), 2.)) * (1. - sub);
  col = mix(col, vec3(.8, .84, .8), far * haze);
  // thin paint dragged over coarse canvas: long streaks, rubbed patches, and the weave showing through
  float drag = fbm(vec2(p.x * .004, p.y * .03) / k + 3.) - .5;
  float rub = smoothstep(.5, .8, fbm(p * .006 / k + 2.)) * (noise(vec2(p.x * .07, p.y * .012) / k + 11.) - .4);
  col += (.035 * drag + .03 * rub) * mix(.5, 1.5, sk) * (1. - .7 * sub);
  float linen = noise(vec2(p.x * .8, p.y * .05) / k) + noise(vec2(p.x * .05, p.y * .8) / k + 5.) - 1.;
  col *= 1. + (.016 + .018 * sk + .012 * smoothstep(.3, .8, luma(col))) * linen;
  col *= 1. - .02 * craquelure(p, 16.) * smoothstep(.3, .7, luma(col));
  // the foreground corners sink into shadow, framing the view
  vec2 uv = p / res;
  float corner = smoothstep(.62, 1., uv.y) * smoothstep(.18, .5, abs(uv.x - .5)) * (1. - sub);
  col = mix(col, col * vec3(.12, .17, .17), corner * .9);
  col *= vignette(p, .25);
  o = vec4(col, 1.);
}`;
  const PAS = { skyTop: '#7aa3a8', skyMid: '#96c0c2', skyLow: '#c6dcda', glow: '#e2e3d2', far: '#c3cdc9', far2: '#8fa5a3',
    hill: '#b4bb8f', hillLit: '#cdd0a0', grass: '#90a664',
    trunk: '#262019', bark: '#6a5c46',
    green: ['#13241e', '#213a2e', '#365538', '#5c7a3d', '#93a04e'], gold: ['#262a17', '#504e24', '#7e7233', '#a8943e', '#cdb85a'], haze: '#8fa596',
    sand: '#dcc07e', sandPale: '#e8d8a4', sandDark: '#ad9158', water: '#c2d8d2', waterFar: '#d2dfd8', waterDeep: '#a6c2bc',
    rock: '#8c918c', rockLit: '#c6c8ba', rockDark: '#1c2224', wall: '#ddd7bf', roof: '#c9ad9a',
    brick: '#8c765a' };
  const PAS_HZ = 640, PAS_T = 106;
  const pasBox = (ctx, o) => o.frame === false ? [0, 0, ctx.W, ctx.H] : [ctx.W * 0.105, ctx.H * 0.105, ctx.W * 0.79, ctx.H * 0.79];
  // a soft-edged patch of colour, given as 'r,g,b', for clouds, light on grass and shade on water
  function soft(f, x, y, rx, ry, rgb, a, turn = 0) {
    const gr = f.createRadialGradient(0, 0, 0, 0, 0, 1);
    gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(0.55, `rgba(${rgb},${a * 0.6})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    f.save(); f.translate(x, y); f.rotate(turn); f.scale(rx, ry); f.fillStyle = gr; f.beginPath(); f.arc(0, 0, 1, 0, TAU); f.fill(); f.restore();
  }
  // paints what fn draws blurred by r px at 1080p, for light and shade that turn a form gradually
  function misty(f, ctx, r, fn) { f.save(); f.filter = `blur(${(r * ctx.S).toFixed(1)}px)`; fn(); f.restore(); }
  // a colour from a ramp of five, from deep shade at l 0 to full light at 1, paled toward haze by far
  const PAS_STOPS = [0, 0.3, 0.55, 0.78, 1];
  function tone(ramp, l, far = 0) {
    l = Math.min(1, Math.max(0, l));
    let i = 0;
    while (i < 3 && l > PAS_STOPS[i + 1]) i++;
    const a = Restyle.hex(ramp[i]), b = Restyle.hex(ramp[i + 1]), h = Restyle.hex(PAS.haze), u = (l - PAS_STOPS[i]) / (PAS_STOPS[i + 1] - PAS_STOPS[i]);
    return Restyle.css(a.map((v, k) => { const c = v + (b[k] - v) * u; return c + (h[k] - c) * far * 0.75; }));
  }
  // A colour in shade, and in full light. Everything in the scene is turned by the one light with these, so walls,
  // stones and sand fall as deep into shade as leaves do. far, from 0 to 1, pales the shade with distance.
  function shaded(c, far = 0) { const [r, g, b] = Restyle.hex(c), h = Restyle.hex(PAS.haze); return Restyle.css([r * 0.4, g * 0.46, b * 0.5].map((v, k) => v + (h[k] - v) * far * 0.6)); }
  function sunlit(c) { return Restyle.css(Restyle.hex(c).map((v, k) => v + ([250, 246, 226][k] - v) * 0.4)); }
  // an oval turned by the light, from l + 0.3 on its top toward the light to l - 0.2 beneath, as ground for leaves
  function turnedOval(f, x, y, rx, ry, sx, ramp, l, far = 0) {
    const gr = f.createRadialGradient(x + sx * rx * 0.4, y - ry * 0.5, 0, x, y, Math.max(rx, ry) * 1.25);
    gr.addColorStop(0, tone(ramp, l + 0.3, far)); gr.addColorStop(0.5, tone(ramp, l, far)); gr.addColorStop(1, tone(ramp, l - 0.2, far));
    f.fillStyle = gr; f.beginPath(); f.ellipse(x, y, rx, ry, 0, 0, TAU); f.fill();
  }
  // a line of points made ragged, as a shore or a rock's edge is: each span is split n times, and each new middle
  // is pushed off the line by up to amp of the span's length
  function ragged(pts, amp, rnd, n = 3) {
    let out = pts;
    for (let k = 0; k < n; k++) {
      const next = [out[0]];
      for (let i = 1; i < out.length; i++) {
        const [ax, ay] = out[i - 1], [bx, by] = out[i], d = (rnd() - 0.5) * amp;
        next.push([(ax + bx) / 2 - (by - ay) * d, (ay + by) / 2 + (bx - ax) * d], out[i]);
      }
      out = next;
    }
    return out;
  }
  // a frond: leaflets in pairs down a spine, smaller toward its tip
  function frond(f, x, y, a, len, col) {
    const n = Math.max(4, Math.round(len / 7)), c = Math.cos(a), s = Math.sin(a);
    f.fillStyle = col;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, w = len * 0.2 * (1 - 0.7 * u), px = x + c * len * u, py = y + s * len * u;
      for (const side of [-1, 1]) { const b = a + side * 0.9; f.beginPath(); f.ellipse(px + Math.cos(b) * w * 0.6, py + Math.sin(b) * w * 0.6, w, w * 0.42, b, 0, TAU); f.fill(); }
    }
  }
  // A mass of foliage, lit as one rounded form: fronds heaped in an oval, turning from yellow light on the top toward
  // the light, through green, to deep shade beneath, with fronds standing out all round its edge. ramp is its
  // colours, sx is the side the light is on, -1 for the left, and lift lightens or darkens the whole mass.
  function clump(f, rnd, x, y, rx, ry, sx, ramp, lift = 0) {
    turnedOval(f, x, y + ry * 0.1, rx * 0.7, ry * 0.66, sx, ramp, 0.32 + lift);
    const parts = [];
    for (let i = 0, n = Math.round(rx * ry / 55); i < n; i++) { const a = rnd() * TAU, q = Math.sqrt(rnd()); parts.push({ u: Math.cos(a) * q, v: Math.sin(a) * q, len: 0.34 }); }
    for (let i = 0, n = Math.round((rx + ry) / 5.5); i < n; i++) { const a = rnd() * TAU; parts.push({ u: Math.cos(a) * 0.92, v: Math.sin(a) * 0.92, len: 0.5 }); }
    for (const p of parts) p.l = 0.36 + lift - 0.46 * p.v + 0.26 * sx * p.u + 0.2 * (rnd() - 0.5);
    // shade first, so the lit fronds lie over it
    parts.sort((a, b) => a.l - b.l);
    for (const p of parts) frond(f, x + p.u * rx, y + p.v * ry, Math.atan2(p.v * ry * 0.55 + 0.12 * ry, p.u * rx) + (rnd() - 0.5) * 0.6, Math.max(14, p.len * (rx + ry) * 0.5) * (0.7 + 0.6 * rnd()), tone(ramp, p.l));
  }
  // a bush, lit as one rounded form: light on its top toward the light, shade beneath, a ragged edge, and its shadow
  // thrown on the ground away from the light. far, from 0 to 1, pales it with distance.
  function thicket(f, rnd, x, y, rx, ry, sx = -1, far = 0) {
    soft(f, x - sx * rx * 0.35, y + ry * 0.85, rx * 1.4, ry * 0.46, '16,30,26', 0.85 * (1 - far));
    turnedOval(f, x, y, rx * 0.84, ry * 0.78, sx, PAS.green, 0.3, far);
    const n = Math.max(10, Math.round(rx * ry / 20)), r = Math.min(8, 1.6 + ry * 0.13), parts = [];
    for (let i = 0; i < n; i++) { const a = rnd() * TAU, q = Math.sqrt(rnd()), u = Math.cos(a) * q, v = Math.sin(a) * q; parts.push({ u, v, l: 0.33 - 0.5 * v + 0.32 * sx * u + 0.18 * (rnd() - 0.5) }); }
    parts.sort((a, b) => a.l - b.l);
    for (const p of parts) disc(f, x + p.u * rx, y + p.v * ry, r * (0.7 + 0.8 * rnd()), tone(PAS.green, p.l, far));
  }
  // A tall tree on slender trunks, its crown heaped of clumps with boughs showing between them. The low clumps on
  // the side away from the light have turned gold.
  function tallTree(f, rnd, x, base, h, sx = -1) {
    const cy = base - h * 0.54, nt = 2 + Math.floor(rnd() * 2), clumps = [];
    for (let i = 0, n = 11 + Math.floor(rnd() * 4); i < n; i++) {
      const a = rnd() * TAU, q = 0.25 + 0.75 * Math.sqrt(rnd());
      clumps.push({ x: x + Math.cos(a) * h * 0.3 * q, y: cy + Math.sin(a) * h * 0.31 * q, rx: h * (0.12 + 0.07 * rnd()), ry: h * (0.075 + 0.04 * rnd()) });
    }
    // trunks, each lit down the side toward the light, and a bough out to every clump
    f.lineCap = 'round';
    for (let i = 0; i < nt; i++) {
      const u = i / (nt - 1) - 0.5, x0 = x + u * h * 0.09, w = h * (0.016 + 0.01 * rnd()), mx = x0 + (rnd() - 0.5) * 60, ex = x + u * h * 0.16 + (rnd() - 0.5) * 30;
      for (const [dx, lw, col] of [[0, w, PAS.trunk], [sx * w * 0.28, w * 0.3, PAS.bark]]) { f.strokeStyle = col; f.lineWidth = lw; f.beginPath(); f.moveTo(x0 + dx, base + 6); f.quadraticCurveTo(mx + dx, (base + cy) / 2, ex + dx, cy); f.stroke(); }
    }
    f.strokeStyle = PAS.trunk;
    for (const c of clumps) { f.lineWidth = h * 0.007; f.beginPath(); f.moveTo(x + (c.x - x) * 0.1, cy + h * 0.16); f.quadraticCurveTo(x + (c.x - x) * 0.4, c.y + h * 0.12, c.x, c.y + c.ry * 0.3); f.stroke(); }
    // the crown's heart is solid shade
    for (let i = 0; i < 50; i++) { const a = rnd() * TAU, q = Math.sqrt(rnd()); disc(f, x + Math.cos(a) * h * 0.15 * q, cy + Math.sin(a) * h * 0.15 * q, h * 0.045, tone(PAS.green, 0.22)); }
    // From the top down, so each clump's lit top lies over the shade under the one above. The crown is one form
    // too, its clumps lighter toward the light and the top.
    clumps.sort((a, b) => a.y - b.y);
    for (const c of clumps) clump(f, rnd, c.x, c.y, c.rx, c.ry, sx, sx * (x - c.x) > h * 0.14 && c.y > cy + h * 0.06 ? PAS.gold : PAS.green, (0.6 * sx * (c.x - x) + 0.5 * (cy - c.y)) / h);
  }
  // A braided river under a teal sky: far mountains, a sunlit ridge, a hill with a fortress, one tall tree, bushes
  // down the far bank, boulders in the shallows and a sandy spit under the figure. The seed arranges it and may
  // mirror it, with the tree on the right, unless mirror says which way round it lies. Drawn in 1080p units.
  function pasScene(f, o, ctx) {
    const U = units(f, ctx), hz = PAS_HZ, fl = (o.floor || 905 * ctx.S) / ctx.S, rnd = Restyle.rng((o.seed || 1) * 13 + 5);
    const coin = rnd() < 0.5, flip = o.mirror ?? coin, fx0 = (o.focus ? o.focus[0] : ctx.W / 2) / ctx.S, fx = flip ? U - fx0 : fx0;
    const ph = [rnd() * 6, rnd() * 6, rnd() * 6];
    // a mirrored scene is still lit from the left, so what is drawn takes the light on its other side
    const sx = flip ? 1 : -1, bush = (x, y, rx, ry, far = 0) => thicket(f, rnd, x, y, rx, ry, sx, far);
    const oval = (x, y, rx, ry, col, a = 0) => { f.fillStyle = col; f.beginPath(); f.ellipse(x, y, rx, ry, a, 0, TAU); f.fill(); };
    const pick = list => list[Math.floor(rnd() * list.length)];
    // the shadow a thing throws on the ground, away from the light
    const cast = (x, y, rx, ry, far = 0) => soft(f, x - sx * rx * 0.55, y, rx, ry, '16,30,26', 0.8 * (1 - 0.8 * far));
    // a stone: its shadow beside it, its body in shade, and the light on its top
    const stone = (x, y, rx, ry, col, far = 0) => {
      soft(f, x - sx * rx * 0.9, y + ry * 0.5, rx * 1.5, ry * 0.9, '44,38,24', 0.6 * (1 - 0.6 * far));
      oval(x, y, rx, ry, shaded(col, far));
      oval(x + sx * rx * 0.2, y - ry * 0.22, rx * 0.78, ry * 0.7, col);
      if (rx > 3.5) oval(x + sx * rx * 0.34, y - ry * 0.4, rx * 0.42, ry * 0.34, sunlit(col));
    };
    if (flip) { f.translate(U, 0); f.scale(-1, 1); }
    const sky = f.createLinearGradient(0, 0, 0, hz);
    sky.addColorStop(0, PAS.skyTop); sky.addColorStop(0.45, PAS.skyMid); sky.addColorStop(0.8, PAS.skyLow); sky.addColorStop(1, PAS.glow);
    f.fillStyle = sky; f.fillRect(0, 0, U, hz + 4);
    // long bars of haze, thickest low in the sky, and small heaped clouds riding on them, each grey beneath
    const WHITE = '246,246,238';
    for (let i = 0; i < 28; i++) soft(f, U * rnd(), hz - 20 - 430 * rnd() ** 1.4, 160 + 380 * rnd(), 5 + 10 * rnd(), WHITE, 0.14 + 0.26 * rnd(), -0.02);
    for (let i = 0, n = 5 + Math.floor(rnd() * 4); i < n; i++) {
      const x = U * (0.38 + 0.6 * rnd()), y = hz - 120 - 320 * rnd(), w = 90 + 150 * rnd();
      soft(f, x, y + 10, w * 1.4, 10 + 8 * rnd(), WHITE, 0.55);
      for (let j = 0; j < 12; j++) {
        const u = rnd() - 0.5, r = 8 + 16 * rnd(), cx = x + u * w * 1.3, cy = y - 12 * rnd() * (1 - Math.abs(u) * 1.6);
        soft(f, cx - sx * r * 0.5, cy + r * 0.55, r * 1.4, r * 0.8, '128,156,166', 0.5);
        soft(f, cx, cy, r * 1.4, r, WHITE, 0.7);
      }
    }
    // far mountains, palest at the back and climbing to one side, their faces in light and shadow
    const ridge = (x, a, fr) => 0.6 * Math.abs(Math.sin(x / U * Math.PI * fr + a)) + 0.25 * Math.abs(Math.sin(x / 83 + a * 2.1)) + 0.15 * Math.abs(Math.sin(x / 31 + a * 3.7));
    const range = (top, col) => { f.beginPath(); f.moveTo(0, hz + 6); for (let x = 0; x <= U; x += 8) f.lineTo(x, hz + 6 - top(x)); f.lineTo(U, hz + 6); f.closePath(); f.fillStyle = col; f.fill(); };
    // the light comes from one side: a face that climbs toward it is lit, and one that falls away is in shade
    const faces = (top, n, lit, dark, wide = 1) => {
      f.save(); f.clip();
      for (let i = 0; i < n; i++) {
        const x = 14 + (U - 28) * (i + rnd()) / n, s = (top(x + 14) - top(x - 14)) * -sx / 28;
        soft(f, x, hz - top(x) * (0.3 + 0.4 * rnd()), (22 + 20 * rnd()) * wide, 10 + top(x) * 0.7, s > 0 ? lit : dark, Math.min(0.85, Math.abs(s) * 2.4) / Math.sqrt(wide));
      }
      f.restore();
    };
    const peaks = x => (50 + 170 * (x / U) ** 2) * ridge(x, ph[0], 2.3), hills = x => 10 + (30 + 90 * (x / U) ** 1.5) * ridge(x, ph[1], 3.1);
    range(peaks, PAS.far);
    faces(peaks, 70, '236,236,222', '128,152,164');
    range(hills, PAS.far2);
    faces(hills, 70, '182,196,174', '84,112,118');
    // a sunlit ridge across the middle distance, gullied and scarped, with scrub in its folds and a watchtower
    const mid = x => 16 + 95 * Math.sin(Math.PI * ctx.clamp((x - U * 0.3) / (U * 0.62), 0, 1)) ** 0.8 * (0.75 + 0.25 * Math.sin(x / 140 + ph[2])) + 5 * Math.sin(x / 23 + ph[0]);
    range(mid, PAS.hill);
    f.save(); f.clip();
    f.strokeStyle = PAS.hillLit; f.lineWidth = 22; f.beginPath(); for (let x = 0; x <= U; x += 8) f.lineTo(x, hz + 6 - mid(x)); f.stroke();
    for (let i = 0; i < 14; i++) { const x = U * (0.32 + 0.6 * rnd()); soft(f, x, hz - mid(x) * (0.1 + 0.7 * rnd()), 24 + 70 * rnd(), 6 + 12 * rnd(), pick(['205,187,134', '222,214,160']), 0.45, 0.5 * (rnd() - 0.3)); }
    f.restore();
    range(mid, 'rgba(0,0,0,0)');
    faces(mid, 60, '230,226,166', '88,108,76', 2.2);
    const wx = U * (0.52 + 0.2 * rnd());
    f.fillStyle = shaded(PAS.wall, 0.8); f.fillRect(wx, hz - mid(wx) - 12, 12, 20);
    f.fillStyle = PAS.wall; f.fillRect(sx < 0 ? wx : wx + 7, hz - mid(wx) - 12, 5, 20);
    for (let i = 0; i < 26; i++) { const x = U * (0.36 + 0.56 * rnd()); bush(x, hz - 2 - 0.55 * mid(x) * rnd() ** 2, 8 + 22 * rnd(), 4 + 4 * rnd(), 0.8); }
    // the river, pale as the sky, deeper in places and bright in others
    const wat = f.createLinearGradient(0, hz, 0, 1080);
    wat.addColorStop(0, PAS.waterFar); wat.addColorStop(0.3, PAS.water); wat.addColorStop(1, PAS.waterDeep);
    f.fillStyle = wat; f.fillRect(0, hz, U, 1080 - hz);
    for (let i = 0; i < 16; i++) soft(f, U * rnd(), hz + 50 + 420 * rnd(), 120 + 280 * rnd(), 8 + 18 * rnd(), pick(['140,178,180', '228,238,232', '164,196,192']), 0.5);
    // sandbars across the shallows, each ragged at the edge, wet and dark along its foot, with stones and scrub on it
    for (let i = 0; i < 6; i++) {
      const y = hz + 12 + i * i * 7 + 8 * rnd(), h = 6 + i * 4.4, w = U * (0.22 + 0.36 * rnd()), x0 = U * (0.36 + 0.5 * rnd()) - w / 2;
      const edge = ragged([[x0, y], [x0 + w * 0.3, y - h * 0.5], [x0 + w * 0.7, y - h * 0.4], [x0 + w, y], [x0 + w * 0.6, y + h * 0.6], [x0 + w * 0.25, y + h * 0.5], [x0, y]], 0.1, rnd, 3), bar = P(ctx, edge);
      soft(f, x0 + w / 2, y + h * 1.5, w * 0.5, h * 1.2, '214,204,160', 0.5);
      f.save(); f.translate(0, h * 0.25); fill(f, bar, Restyle.mix(PAS.sand, PAS.sandDark, 0.6)); f.restore();
      const gr = f.createLinearGradient(0, y - h, 0, y + h);
      gr.addColorStop(0, PAS.sandPale); gr.addColorStop(1, PAS.sand);
      fill(f, bar, gr);
      f.save(); f.clip(bar);
      for (let j = 0; j < 5; j++) soft(f, x0 + w * rnd(), y + h * (rnd() - 0.5), 20 + w * 0.12 * rnd(), 2 + h * 0.4 * rnd(), pick(['196,170,110', '236,226,188', '170,156,104']), 0.7);
      // the end of the bar away from the light lies in shade
      soft(f, x0 + w * (sx < 0 ? 0.86 : 0.14), y + h * 0.2, w * 0.3, h * 1.3, '120,100,62', 0.6 - 0.07 * (5 - i));
      f.restore();
      for (let j = 0; j < 3 + i; j++) stone(x0 + w * (0.1 + 0.8 * rnd()), y + h * 0.3 * (rnd() - 0.5), 1.5 + 0.6 * i * rnd(), 1 + 0.3 * i * rnd(), rnd() < 0.5 ? PAS.sandDark : PAS.rock, 0.7 - 0.12 * i);
      if (rnd() < 0.7) bush(x0 + w * (0.2 + 0.6 * rnd()), y - h * 0.5, 8 + 3 * i + 10 * rnd(), 3 + i, 0.8 - 0.1 * i);
    }
    // light lying in streaks on the still water
    for (let i = 0; i < 46; i++) {
      const x = fx + 120 + (U * 0.56 - 120) * rnd(), y = hz + 150 + (1080 - hz - 160) * rnd();
      f.strokeStyle = `rgba(238,246,238,${0.2 + 0.35 * rnd()})`; f.lineWidth = 1 + 2 * rnd();
      f.beginPath(); f.moveTo(x, y); f.lineTo(x + 30 + 130 * rnd(), y + 2 * (rnd() - 0.5)); f.stroke();
    }
    // each bank throws a dark reflection far down the water under it, soft at its edge
    const reflect = path => { misty(f, ctx, 40, () => { f.translate(0, 80); f.fillStyle = 'rgba(22,42,40,0.6)'; f.fill(path); }); misty(f, ctx, 16, () => { f.translate(0, 30); f.fillStyle = 'rgba(18,36,34,0.8)'; f.fill(path); }); };
    // a bank of grass as a form: lit along its brow, turning into shade as it falls to the water at each of its feet,
    // given with how deep the shade lies there, and darkest in the near corners of the picture
    const model = (path, brow, feet) => {
      f.save(); f.clip(path);
      misty(f, ctx, 46, () => {
        f.lineJoin = 'round';
        f.strokeStyle = 'rgba(206,214,140,0.85)'; f.lineWidth = 230; f.stroke(P(ctx, brow, false));
        for (const [foot, deep] of feet) { f.strokeStyle = `rgba(26,46,38,${deep})`; f.lineWidth = 230; f.stroke(P(ctx, foot, false)); }
      });
      const dusk = f.createLinearGradient(0, fl - 60, 0, 1080);
      dusk.addColorStop(0, 'rgba(10,20,18,0)'); dusk.addColorStop(1, 'rgba(10,20,18,0.8)');
      f.fillStyle = dusk; f.fillRect(0, fl - 60, U, 1080);
      f.restore();
    };
    // bare earth and worn grass lying faintly over a bank, and tufts standing in it
    const turf = (path, x0, x1, y0, y1, n) => {
      f.save(); f.clip(path);
      for (let i = 0; i < n; i++) soft(f, x0 + (x1 - x0) * rnd(), y0 + (y1 - y0) * rnd(), 50 + 170 * rnd(), 12 + 34 * rnd(), pick(['196,204,150', '186,172,108', '120,150,100']), 0.15 + 0.2 * rnd(), 0.15 + 0.3 * rnd());
      for (let i = 0; i < n * 3; i++) { const x = x0 + (x1 - x0) * rnd(), y = y0 + (y1 - y0) * rnd(), s = 0.6 + (y - hz) / 400; soft(f, x, y, 7 * s, 10 * s, rnd() < 0.5 ? '104,134,98' : '176,190,130', 0.4, 0.3 * (rnd() - 0.5)); }
      f.restore();
    };
    // a shore worn bare: sand lying in patches along it about wide across, and a wet edge at the water
    const strand = (path, line, wide) => {
      f.save(); f.clip(path); f.lineJoin = 'round';
      for (const [x, y] of line) for (let i = 0; i < 2; i++) soft(f, x + wide * (rnd() - 0.5), y + wide * 0.3 * (rnd() - 0.5), wide * (0.5 + 0.7 * rnd()), wide * (0.18 + 0.3 * rnd()), pick(['217,194,131', '217,194,131', '230,215,166', '186,166,112']), 0.95, 0.3 * (rnd() - 0.5));
      f.strokeStyle = 'rgba(150,130,84,0.7)'; f.lineWidth = 5; f.stroke(P(ctx, line, false));
      f.restore();
    };
    // the far bank: a grassy slope climbing out of the frame, bushes thick down its crest and trees at the edge
    const crest = ragged([[U + 20, hz - 150], [U * 0.93, hz - 60], [U * 0.84, hz + 30], [U * 0.74, hz + 110], [U * 0.66, hz + 150]], 0.1, rnd, 2);
    const foot = ragged([[U * 0.66, hz + 150], [U * 0.7, hz + 200], [U * 0.84, fl - 10], [U * 0.9, 1100]], 0.14, rnd, 3);
    const rb = P(ctx, [...crest, ...foot, [U + 20, 1100]]);
    reflect(rb);
    fill(f, rb, PAS.grass);
    model(rb, crest, [[foot, 0.8]]);
    turf(rb, U * 0.66, U, hz, 1080, 10);
    strand(rb, foot, 60);
    for (let i = 0; i < 22; i++) {
      const u = i / 21, [x, y] = crest[Math.round(u * (crest.length - 1))];
      bush(x - 6 + 30 * (rnd() - 0.5), y + 4 + 10 * rnd(), (70 - 46 * u) * (0.6 + 0.6 * rnd()), (48 - 32 * u) * (0.6 + 0.6 * rnd()));
    }
    for (const [x, y, r] of [[U * 0.985, hz - 300, 120], [U * 0.955, hz - 210, 100], [U * 1.0, hz - 170, 110]]) clump(f, rnd, x, y, r, r * 0.62, sx, PAS.green);
    // boulders in the shallows, each turning from light on its top toward the light to shade on its far side, with
    // a plane or two cut in it, a dark foot and a reflection
    const boulder = (x, y, w, h) => {
      const X = u => x - sx * u * w, j = () => 1 + 0.24 * (rnd() - 0.5), rock = pts => P(ctx, ragged([...pts, pts[0]], 0.12, rnd, 2));
      const body = rock([[X(-0.5), y + 3], [X(-0.47 * j()), y - h * 0.55 * j()], [X(-0.2), y - h * j()], [X(0.22 * j()), y - h * 0.9], [X(0.46), y - h * 0.45 * j()], [X(0.5), y + 3]]);
      misty(f, ctx, 8, () => { f.fillStyle = 'rgba(16,28,28,0.85)'; f.beginPath(); f.ellipse(x, y + h * 0.26, w * 0.58, h * 0.34, 0, 0, TAU); f.fill(); });
      const gr = f.createRadialGradient(X(-0.24), y - h * 0.9, w * 0.04, X(-0.1), y - h * 0.5, w * 0.8);
      gr.addColorStop(0, PAS.rockLit); gr.addColorStop(0.3, PAS.rock); gr.addColorStop(0.85, PAS.rockDark);
      fill(f, body, gr);
      f.save(); f.clip(body);
      misty(f, ctx, Math.max(1, w * 0.012), () => {
        fill(f, rock([[X(-0.42), y - h * 0.5], [X(-0.2), y - h * 0.96], [X(0.06), y - h * 0.86], [X(0.0), y - h * 0.6 * j()], [X(-0.2), y - h * 0.46]]), 'rgba(214,216,202,0.55)');
        fill(f, rock([[X(0.1 * j()), y - h * 0.86], [X(0.3), y - h * 0.9], [X(0.6), y - h * 0.4], [X(0.6), y + 6], [X(0.0), y + 6], [X(0.16 * j()), y - h * 0.4]]), 'rgba(44,50,52,0.5)');
        f.fillStyle = 'rgba(36,44,44,0.6)'; f.fillRect(x - w, y - h * 0.12, w * 2, h * 0.3);
      });
      for (let i = 0; i < 4; i++) soft(f, X(0.5 * (rnd() - 0.5)), y - h * (0.2 + 0.5 * rnd()), w * 0.14, h * 0.12, pick(['104,112,100', '170,172,158', '70,78,76']), 0.4);
      fill(f, rock([[X(-0.36), y - h * 0.62], [X(-0.2), y - h * 0.93], [X(0.02), y - h * 0.86], [X(-0.06), y - h * 0.66]]), 'rgba(222,224,210,0.6)');
      f.strokeStyle = 'rgba(40,46,48,0.55)'; f.lineWidth = Math.max(1, w * 0.01);
      f.beginPath(); f.moveTo(X(0.03), y - h * 0.86); f.lineTo(X(0.1 * j()), y - h * 0.5); f.lineTo(X(0.02), y - h * 0.16); f.stroke();
      f.restore();
      f.strokeStyle = 'rgba(236,244,236,0.5)'; f.lineWidth = 2; f.beginPath(); f.moveTo(X(-0.52), y + 5); f.lineTo(X(0.2), y + 6); f.stroke();
    };
    const bxr = U * 0.67, byr = fl + 112;
    for (let i = 0, n = 5 + Math.floor(rnd() * 4); i < n; i++) boulder(bxr + 60 + 260 * rnd(), byr - 30 + 50 * rnd(), 24 + 60 * rnd(), 12 + 26 * rnd());
    boulder(bxr, byr + 10, 180 + 40 * rnd(), 78 + 16 * rnd());
    // the near bank: the fortress hill falling to a sandy shore, and a spit run out under the figure, or stopping
    // short of one who wades
    const sp = fx - (o.wade ? 300 : 0);
    const shore = ragged([[U * 0.455, hz + 62], [U * 0.43, hz + 120], [sp - 70, fl - 78], [sp + 150, fl - 46], [sp + 235, fl + 6], [sp + 170, fl + 74], [sp - 60, fl + 118], [sp - 330, 1100]], 0.1, rnd, 3);
    const brow = ragged([[-20, hz - 150], [U * 0.1, hz - 168], [U * 0.2, hz - 120], [U * 0.3, hz - 40], [U * 0.4, hz + 30], [U * 0.455, hz + 62]], 0.05, rnd, 2);
    const lb = P(ctx, [...brow, ...shore, [-20, 1100]]);
    reflect(lb);
    fill(f, lb, PAS.grass);
    // the turf falls into the same shade as the far bank's, and the sand of the spit into less
    model(lb, brow, [[shore.slice(0, 18), 0.8], [shore.slice(17), 0.4]]);
    turf(lb, 0, U * 0.5, hz - 150, 1080, 18);
    strand(lb, shore, 120);
    f.save(); f.clip(lb);
    oval(sp + 40, fl + 16, 250, 96, PAS.sand, 0.08);
    soft(f, sp - 20, fl - 10, 200, 46, '230,215,166', 0.9, 0.06);
    for (let i = 0; i < 12; i++) soft(f, sp + 40 + 420 * (rnd() - 0.6), fl + 16 + 150 * (rnd() - 0.5), 30 + 60 * rnd(), 5 + 12 * rnd(), pick(['196,170,110', '236,226,188', '170,156,104']), 0.6, 0.1);
    // the side of the spit away from the light in shade, and stones on the sand
    soft(f, sp + 40 - sx * 150, fl + 44, 170, 60, '120,100,62', 0.55, 0.1);
    for (let i = 0; i < 26; i++) { const a = rnd() * TAU, q = Math.sqrt(rnd()); stone(sp + 40 + Math.cos(a) * 240 * q, fl + 30 + Math.sin(a) * 80 * q, 3 + 8 * rnd() ** 2, 2 + 3 * rnd(), rnd() < 0.5 ? PAS.rock : PAS.sandDark); }
    f.restore();
    for (let i = 0; i < 7; i++) { const [x, y] = shore[Math.floor(rnd() * shore.length)]; bush(x - 90 - 60 * rnd(), y - 6 - 30 * rnd(), 14 + 24 * rnd(), 6 + 7 * rnd(), 0.35); }
    // the fortress: round towers under cone roofs, a keep between them, and a curtain wall running down the hill,
    // every wall with its side in shade and the shadow it throws
    const kx = U * (0.035 + 0.05 * rnd()), ky = hz - 150;
    const FAR = 0.35, dim = 'rgba(30,40,40,0.42)';
    cast(kx + 200 - sx * 150, ky + 26, 300, 34, FAR);
    const tower = (x, w, h) => {
      const gr = f.createLinearGradient(x, 0, x + w, 0), shade = shaded(PAS.wall, FAR);
      gr.addColorStop(sx < 0 ? 0 : 1, PAS.wall); gr.addColorStop(sx < 0 ? 0.35 : 0.65, PAS.wall); gr.addColorStop(sx < 0 ? 0.8 : 0.2, shade); gr.addColorStop(sx < 0 ? 1 : 0, shade);
      f.fillStyle = gr; f.fillRect(x, ky - h, w, h + 14);
      const top = ky - h - Math.min(w * 0.42, 26), cx = x + w / 2;
      fill(f, P(ctx, [[x - w * 0.14, ky - h], [cx, top], [x + w * 1.14, ky - h]]), PAS.roof);
      fill(f, P(ctx, [[cx, top], [cx - sx * w * 0.64, ky - h], [cx - sx * w * 0.1, ky - h]]), shaded(PAS.roof, FAR));
      // the eaves throw a line of shadow on the wall
      f.fillStyle = dim; f.fillRect(x, ky - h, w, 5);
      f.fillStyle = shaded(PAS.brick, FAR); for (let i = 0; i < Math.round(w / 30); i++) f.fillRect(x + w * 0.2 + i * 28, ky - h * 0.62, 4, 11);
    };
    tower(kx + 44, 124, 44); tower(kx, 46, 78); tower(kx + 160, 40, 66); tower(kx + 214, 52, 40);
    // a taller tower throws its shadow on the wall beside it, away from the light
    f.fillStyle = dim;
    if (sx < 0) { f.fillRect(kx + 46, ky - 39, 26, 53); f.fillRect(kx + 214, ky - 35, 14, 49); } else f.fillRect(kx + 134, ky - 39, 26, 53);
    // the curtain wall: light along its top, shade down its face and on the far side of each pier
    const wall = f.createLinearGradient(0, ky - 10, 0, ky + 20);
    wall.addColorStop(0, PAS.brick); wall.addColorStop(1, shaded(PAS.brick, FAR));
    f.fillStyle = wall; f.fillRect(kx + 90, ky - 4, 300, 24);
    for (let x = kx + 96; x < kx + 388; x += 16) { f.fillStyle = PAS.brick; f.fillRect(x, ky - 10, 9, 8); f.fillStyle = dim; f.fillRect(sx < 0 ? x + 6 : x, ky - 10, 3, 8); }
    for (const x of [kx + 200, kx + 300, kx + 384]) {
      f.fillStyle = PAS.brick; f.fillRect(x, ky - 18, 15, 38);
      f.fillStyle = sunlit(PAS.brick); f.fillRect(sx < 0 ? x : x + 11, ky - 18, 4, 38);
      f.fillStyle = dim; f.fillRect(sx < 0 ? x + 10 : x, ky - 18, 5, 38); f.fillRect(sx < 0 ? x + 15 : x - 10, ky - 4, 10, 24);
    }
    for (let i = 0; i < 10; i++) bush(kx - 30 + 440 * rnd(), ky + 30 + 22 * rnd(), 30 + 50 * rnd(), 14 + 16 * rnd());
    for (const [x, y, r] of [[kx + 300, ky - 26, 44], [U * 0.22, hz - 60, 60], [kx - 20, ky - 10, 50]]) { cast(x, y + r * 0.7, r * 1.3, r * 0.3, 0.2); clump(f, rnd, x, y, r, r * 0.7, sx, PAS.green); }
    // the tree, bushes in its shade, and dark growth in the near corner
    const tx = U * (0.3 + 0.07 * rnd()), tb = hz + 76;
    cast(tx - sx * 20, tb + 16, 340, 40);
    for (let i = 0; i < 5; i++) bush(tx - sx * (40 + 150 * rnd()), tb - 16 - 30 * rnd(), 40 + 50 * rnd(), 18 + 20 * rnd());
    tallTree(f, rnd, tx, tb, tb - 110 - 40 * rnd(), sx);
    for (const [x, y, rx, ry] of [[U * 0.045, fl + 20, 150, 100], [U * 0.15, fl + 150, 130, 60], [U * 0.02, fl - 90, 90, 50]]) { bush(x, y, rx, ry); clump(f, rnd, x, y - ry * 0.4, rx * 0.8, ry * 0.6, sx, PAS.green); }
    f.restore();
  }
  const pasScenes = new Map();
  // the gilt frame: a broad band carved with a running scroll of acanthus, a plain cove and a beaded inner edge.
  // Each side is drawn running left to right with its outer edge on top, then turned into place and mitred.
  let pasFrame = null;
  function pasGilt(ctx) {
    const { W, H, S } = ctx, key = W + 'x' + H;
    if (pasFrame && pasFrame.key === key) return pasFrame.c;
    const { c, g } = ctx.layer(), [bx, by, bw, bh] = pasBox(ctx, {}), T = PAS_T * S, rnd = Restyle.rng(17);
    const GOLD = '#bb8d3c', PALE = '#ecd083', DEEP = '#6e4a1a', PIT = '#4a3114', INK = '#1c1005';
    const tint = v => v > 0 ? Restyle.mix(GOLD, PALE, v) : Restyle.mix(GOLD, DEEP, -v);
    const sides = [[bx - T, by - T, 0, bw + 2 * T], [bx + bw + T, by - T, 1, bh + 2 * T], [bx + bw + T, by + bh + T, 2, bw + 2 * T], [bx - T, by + bh + T, 3, bh + 2 * T]];
    for (const [x, y, q, L] of sides) {
      g.save();
      g.translate(x, y); g.rotate(q * Math.PI / 2);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(L, 0); g.lineTo(L - T, T); g.lineTo(T, T); g.closePath(); g.clip();
      // the light is from the upper left: (lx, ly) points toward it in this side's own axes
      const th = q * Math.PI / 2, lx = -0.7 * (Math.cos(th) + Math.sin(th)), ly = -0.7 * (Math.cos(th) - Math.sin(th)), out = -ly / 0.7;
      g.fillStyle = tint(out * 0.9); g.fillRect(0, 0, L, T * 0.07);
      g.fillStyle = tint(-out * 0.9); g.fillRect(0, T * 0.07, L, T * 0.03);
      // the carved band: relief cut three times, as its shadow, its gold and the light along its upper left
      const y0 = T * 0.1, hb = T * 0.5, yc = y0 + hb / 2, per = L / Math.round(L / (hb * 1.9)), A = hb * 0.16;
      g.fillStyle = PIT; g.fillRect(0, y0, L, hb);
      g.lineCap = 'round'; g.lineJoin = 'round';
      const carve = (w, draw) => {
        g.save(); g.translate(-lx * 2.4 * S, -ly * 2.4 * S); g.strokeStyle = INK; g.lineWidth = w + 1.5 * S; draw(); g.restore();
        g.strokeStyle = GOLD; g.lineWidth = w; draw();
        g.save(); g.translate(lx * w * 0.2, ly * w * 0.2); g.strokeStyle = PALE; g.lineWidth = w * 0.34; draw(); g.restore();
      };
      const spiral = (cx, cy, r0, a0, dir) => {
        g.beginPath();
        for (let j = 0; j <= 32; j++) { const u = j / 32, a = a0 + dir * u * TAU * 1.5, r = r0 * (1 - 0.8 * u); g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
        g.stroke();
      };
      // an acanthus leaf: a spine that curls over at its tip
      const leaf = (x0, y0, a, l, curl) => { g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + Math.cos(a) * l * 0.7, y0 + Math.sin(a) * l * 0.7, x0 + Math.cos(a + curl) * l, y0 + Math.sin(a + curl) * l); g.stroke(); };
      for (let i = -1; i <= L / per; i++) {
        const x0 = i * per;
        // leaves thrown back from the stem into the corners of the band, above and below
        for (const [xz, up] of [[x0, -1], [x0 + per / 2, 1]]) {
          for (let j = 0; j < 4; j++) carve(hb * (0.2 - 0.025 * j), () => leaf(xz - per * 0.04, yc, up * (0.5 + 0.42 * j), hb * (0.52 - 0.05 * j), up * 0.5));
          for (let j = 0; j < 3; j++) carve(hb * 0.15, () => leaf(xz + per * 0.02, yc, Math.PI - up * (0.55 + 0.45 * j), hb * (0.46 - 0.05 * j), -up * 0.5));
        }
        // a volute curled into each bay of the stem
        carve(hb * 0.16, () => spiral(x0 + per * 0.25, yc - hb * 0.1, hb * 0.34, Math.PI / 2, 1));
        carve(hb * 0.16, () => spiral(x0 + per * 0.75, yc + hb * 0.1, hb * 0.34, -Math.PI / 2, -1));
        carve(hb * 0.17, () => { g.beginPath(); for (let j = 0; j <= 24; j++) g.lineTo(x0 + per * j / 24, yc + A * Math.sin(TAU * j / 24)); g.stroke(); });
        for (const [dx, dy] of [[0.25, 0.1], [0.75, -0.1]]) { g.fillStyle = PALE; g.beginPath(); g.arc(x0 + per * dx, yc - hb * dy, hb * 0.07, 0, TAU); g.fill(); }
      }
      g.fillStyle = tint(out * 0.8); g.fillRect(0, y0 + hb, L, T * 0.03);
      // the cove, hollowed toward the picture
      const cove = g.createLinearGradient(0, T * 0.63, 0, T * 0.86);
      cove.addColorStop(0, tint(-out * 0.9)); cove.addColorStop(0.6, tint(out * 0.2)); cove.addColorStop(1, tint(out * 0.8));
      g.fillStyle = cove; g.fillRect(0, T * 0.63, L, T * 0.23);
      // a row of beads along the inner edge
      g.fillStyle = PIT; g.fillRect(0, T * 0.86, L, T * 0.11);
      const nbead = Math.round(L / (T * 0.085)), bd = L / nbead;
      for (let i = 0; i < nbead; i++) {
        const cx = (i + 0.5) * bd, cy = T * 0.915;
        g.fillStyle = GOLD; g.beginPath(); g.ellipse(cx, cy, bd * 0.42, T * 0.045, 0, 0, TAU); g.fill();
        g.fillStyle = PALE; g.beginPath(); g.arc(cx + lx * bd * 0.16, cy + ly * bd * 0.16, bd * 0.15, 0, TAU); g.fill();
      }
      g.fillStyle = tint(-out * 0.7); g.fillRect(0, T * 0.97, L, T * 0.03);
      // the sides turned from the light are duller, and the gilding is rubbed and flecked with age
      if (out < 0) { g.fillStyle = 'rgba(40,22,4,0.22)'; g.fillRect(0, 0, L, T); }
      for (let i = 0; i < L * T / (160 * S * S); i++) { g.fillStyle = rnd() < 0.7 ? 'rgba(40,24,8,0.35)' : 'rgba(255,236,170,0.3)'; g.fillRect(rnd() * L, rnd() * T, (1 + 2 * rnd()) * S, (1 + 2 * rnd()) * S); }
      g.restore();
    }
    // the mitres
    g.strokeStyle = 'rgba(28,16,5,0.6)'; g.lineWidth = 1.5 * S;
    for (const [x, y, dx, dy] of [[bx, by, -1, -1], [bx + bw, by, 1, -1], [bx + bw, by + bh, 1, 1], [bx, by + bh, -1, 1]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx * T, y + dy * T); g.stroke(); }
    pasFrame = { key, c };
    return c;
  }
  Restyle.add({
    name: 'pastoral', title: 'Pastoral river landscape', family: 'masters',
    // frame false leaves off the gilt frame and the wall, and fills the screen with the painting
    defaults: { frame: true },
    post: [HEIGHT, PASTORAL],
    uniforms: (o, t, ctx) => ({ hr1: 46 * ctx.S, hr2: 14 * ctx.S, hr3: 26 * ctx.S, hz: o.own ? PAS_HZ * ctx.S : o.horizon || 720 * ctx.S, haze: o.own ? 0.15 : 0.22 }),
    paint: { line: 0, shade: 0.22, dark: '#26302a' },
    box: pasBox,
    // The style's own river scene, from pasScene. It is still, so it is painted once for each seed and place, and
    // kept. wade true ends the sandy spit short of the figure, who stands in the shallows, and mirror true or false
    // sets which way round the scene lies.
    backdrop(f, t, o, ctx) {
      const key = [ctx.W, ctx.H, o.seed, o.floor, o.focus, o.wade, o.mirror].join('|');
      if (!pasScenes.has(key)) {
        if (pasScenes.size > 7) pasScenes.clear();
        const L = ctx.layer();
        pasScene(L.g, o, ctx);
        pasScenes.set(key, L.c);
      }
      f.drawImage(pasScenes.get(key), 0, 0);
    },
    // a plastered wall, and the shadow the frame throws on it
    under(g, t, o, ctx) {
      if (o.frame === false) return;
      const { W, H, S } = ctx, [bx, by, bw, bh] = pasBox(ctx, o), T = PAS_T * S, wall = g.createLinearGradient(0, 0, W, H);
      wall.addColorStop(0, '#d8d3c8'); wall.addColorStop(1, '#bdb7ab');
      g.fillStyle = wall; g.fillRect(0, 0, W, H);
      g.save();
      g.shadowColor = 'rgba(30,24,16,0.45)'; g.shadowBlur = 34 * S; g.shadowOffsetX = 10 * S; g.shadowOffsetY = 16 * S;
      g.fillStyle = '#5e3b15'; g.fillRect(bx - T, by - T, bw + 2 * T, bh + 2 * T);
      g.restore();
    },
    // the frame, and its shadow on the canvas along the top and the left
    dress(g, t, o, ctx) {
      if (o.frame === false) return;
      const { S } = ctx, [bx, by, bw, bh] = pasBox(ctx, o);
      for (const [x1, y1, w, h] of [[0, 14 * S, bw, 14 * S], [14 * S, 0, 14 * S, bh]]) {
        const sh = g.createLinearGradient(bx, by, bx + x1, by + y1);
        sh.addColorStop(0, 'rgba(20,14,6,0.4)'); sh.addColorStop(1, 'rgba(20,14,6,0)');
        g.fillStyle = sh; g.fillRect(bx, by, w, h);
      }
      g.drawImage(pasGilt(ctx), 0, 0);
    },
  });

  // ---------- persian ----------
  // Colour snaps to mineral pigments, a fine dark line runs round every shape, gold glints, and the paper is
  // burnished smooth.
  const PERSIAN_PAL = ['#24409a', '#2ea2a6', '#d23a22', '#d4a640', '#2f8a50', '#d88a98', '#9b86b8', '#f2ead4', '#1a1410', '#6a3a24', '#7fb0d8', '#b9c08a', '#5a6068', '#e07a2a', '#a8642e', '#f0c8a0'];
  const PERSIAN = MLIB + `
const vec3 GOLD = ${glsl3('#d4a640')};
void main() {
  vec2 p = px();
  vec3 c = nearest(saturation(S(p), 1.3));
  float gold = 1. - smoothstep(.02, .08, length(c - GOLD));
  c += vec3(.35, .28, .1) * gold * (pow(noise(p * .9 / k), 8.) * 1.5 + .12 * sin((p.x + p.y) * .01 / k));
  c = mix(c, vec3(.12, .08, .06), smoothstep(.12, .4, edges(p, .8 * k)) * .9);
  c *= .97 + .05 * noise(p * .15 / k);
  o = vec4(c, 1.);
}`;
  // the page: cream paper flecked with gold, rulings in gold, blue, red and green round the painting, and two text
  // panels in nastaliq
  function persianPage(g, ctx, o, box) {
    const { W, H, S } = ctx, [bx, by, bw, bh] = box, rnd = Restyle.rng(11);
    g.fillStyle = '#efe4c8'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 900; i++) { const x = rnd() * W, y = rnd() * H, r = (0.6 + rnd() * 2.2) * S; g.fillStyle = rnd() < 0.8 ? 'rgba(200,160,60,0.8)' : 'rgba(150,110,40,0.7)'; g.fillRect(x, y, r * 1.6, r); }
    const rule = (d, w, c) => { g.strokeStyle = c; g.lineWidth = w * S; g.strokeRect(bx - d * S, by - d * S, bw + 2 * d * S, bh + 2 * d * S); };
    rule(4, 3, '#1a1410'); rule(10, 7, '#d4a640'); rule(16, 2, '#24409a'); rule(21, 2, '#d23a22'); rule(26, 1.5, '#2f8a50'); rule(32, 3, '#d4a640');
  }
  function persianPanels(g, ctx, o, box) {
    const { S } = ctx, [bx, by, bw, bh] = box;
    const panel = (x, y, w, h, text) => {
      g.fillStyle = '#f2ead4'; g.fillRect(x, y, w, h);
      g.strokeStyle = '#d4a640'; g.lineWidth = 4 * S; g.strokeRect(x, y, w, h);
      g.strokeStyle = '#1a1410'; g.lineWidth = 1.2 * S; g.strokeRect(x + 4 * S, y + 4 * S, w - 8 * S, h - 8 * S);
      g.fillStyle = '#1a1410'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
      g.font = `${Math.round(h * 0.42)}px "Noto Nastaliq Urdu", "Geeza Pro", serif`;
      g.fillText(text, x + w / 2, y + h * 0.42);
    };
    panel(bx + bw - 340 * S, by + 18 * S, 320 * S, 92 * S, o.verse[0]);
    panel(bx + 20 * S, by + bh - 110 * S, 320 * S, 92 * S, o.verse[1]);
  }
  const persianBox = ctx => [ctx.W * 0.12, ctx.H * 0.09, ctx.W * 0.76, ctx.H * 0.76];
  Restyle.add({
    name: 'persian', title: 'Persian miniature', family: 'masters',
    defaults: { verse: ['در باغ آرام', 'نسیم شب'] },
    palette: PERSIAN_PAL,
    post: PERSIAN,
    paint: { line: 1.4, ink: '#1a1410', shade: 0 },
    box: persianBox,
    // a gold sky over a high line of sponge rocks, a ground tilted up the page and dotted with flowers, a silver
    // stream, a cypress twined with blossom, a tiled pavilion, and a carpet laid under the stool
    backdrop(f, t, o, ctx) {
      const U = units(f, ctx), fl = (o.floor || 905 * ctx.S) / ctx.S;
      f.fillStyle = '#d4a640'; f.fillRect(0, 0, U, 260);
      // ribbon clouds curling across the gold
      f.lineCap = 'round';
      for (const [x, y] of [[300, 70], [1000, 50], [1550, 90]]) {
        for (const [w, c] of [[16, '#24409a'], [8, '#f2ead4']]) {
          f.strokeStyle = c; f.lineWidth = w; f.beginPath();
          for (let i = 0; i <= 80; i++) { const u = i / 80 * 5 * Math.PI; f.lineTo(x - 170 + 22 * u - 34 * Math.sin(u), y - 26 * Math.cos(u)); }
          f.stroke();
        }
      }
      f.fillStyle = '#b9c08a'; f.fillRect(0, 230, U, 1080);
      // sponge rocks, lumpy and pastel, along the high horizon
      const rocks = ['#9b86b8', '#d88a98', '#7fb0d8', '#9b86b8', '#d88a98'];
      for (let i = 0; i < 9; i++) {
        const x = i * 230 - 40, pts = [];
        for (let j = 0; j <= 12; j++) { const u = j / 12; pts.push([x + u * 300, 250 - 120 * Math.sin(u * Math.PI) * (0.7 + 0.3 * Math.sin(j * 2.3 + i))]); }
        pts.push([x + 300, 270], [x, 270]);
        fill(f, C(ctx, pts), rocks[i % rocks.length]);
      }
      // a silver stream winding down the page
      f.strokeStyle = '#5a6068'; f.lineWidth = 60;
      f.beginPath(); f.moveTo(1500, 250); f.bezierCurveTo(1250, 420, 1700, 560, 1350, 700); f.bezierCurveTo(1150, 790, 1400, 900, 1250, 1080); f.stroke();
      f.strokeStyle = '#b8bcc4'; f.lineWidth = 3;
      for (let i = 0; i < 14; i++) { const y = 300 + i * 55, x = 1450 - 120 * Math.sin(i * 0.8); f.beginPath(); f.arc(x, y, 12, 0.2, Math.PI - 0.2); f.stroke(); }
      // flowering tufts in even rows
      for (let r = 0; r < 12; r++) for (let i = 0; i < 16; i++) {
        const x = 40 + i * 122 + (r % 2) * 61, y = 300 + r * 66;
        if (Math.abs(x - 940) < 160 && y > 560) continue;
        f.strokeStyle = '#2f8a50'; f.lineWidth = 3; f.beginPath(); f.moveTo(x, y + 18); f.lineTo(x, y); f.moveTo(x, y + 12); f.lineTo(x - 10, y + 2); f.moveTo(x, y + 12); f.lineTo(x + 10, y + 2); f.stroke();
        disc(f, x, y - 2, 6, ['#d23a22', '#f2ead4', '#24409a', '#e07a2a'][(r + i) % 4]);
      }
      // a cypress twined with an almond in flower
      fill(f, C(ctx, [[1660, 760], [1625, 600], [1640, 420], [1675, 250], [1710, 420], [1725, 600], [1690, 760]]), '#1f5a3a');
      f.strokeStyle = '#6a3a24'; f.lineWidth = 8; f.beginPath(); f.moveTo(1760, 760); f.bezierCurveTo(1740, 600, 1800, 520, 1740, 380); f.stroke();
      for (let i = 0; i < 40; i++) disc(f, 1760 + 70 * Math.sin(i * 2.1), 380 + i * 9, 7, i % 3 ? '#f2ead4' : '#d88a98');
      // a tiled pavilion with a pointed arch
      const px0 = 140, py0 = 330, pw = 360, ph = 430;
      f.fillStyle = '#24409a'; f.fillRect(px0, py0, pw, ph);
      f.fillStyle = '#2ea2a6'; f.fillRect(px0 - 14, py0 - 30, pw + 28, 34);
      f.fillStyle = '#d4a640'; f.fillRect(px0 - 14, py0 - 40, pw + 28, 10);
      for (let y = py0 + 20; y < py0 + ph - 10; y += 40) for (let x = px0 + 20; x < px0 + pw - 10; x += 40) { f.fillStyle = (x + y) % 80 ? '#2ea2a6' : '#f2ead4'; f.beginPath(); f.moveTo(x, y - 9); f.lineTo(x + 9, y); f.lineTo(x, y + 9); f.lineTo(x - 9, y); f.fill(); }
      fill(f, P(ctx, [[px0 + 110, py0 + ph], [px0 + 110, py0 + 200], [px0 + 180, py0 + 110], [px0 + 250, py0 + 200], [px0 + 250, py0 + ph]]), '#1a1410');
      fill(f, P(ctx, [[px0 + 124, py0 + ph], [px0 + 124, py0 + 206], [px0 + 180, py0 + 134], [px0 + 236, py0 + 206], [px0 + 236, py0 + ph]]), '#d23a22');
      // the carpet, tilted up the page like the ground
      const cx = 930, cy = fl;
      fill(f, P(ctx, [[cx - 260, cy - 60], [cx + 230, cy - 60], [cx + 300, cy + 90], [cx - 330, cy + 90]]), '#24409a');
      fill(f, P(ctx, [[cx - 236, cy - 46], [cx + 210, cy - 46], [cx + 266, cy + 74], [cx - 296, cy + 74]]), '#d23a22');
      fill(f, P(ctx, [[cx - 20, cy - 34], [cx + 60, cy + 14], [cx - 20, cy + 62], [cx - 100, cy + 14]]), '#d4a640');
      f.restore();
    },
    under(g, t, o, ctx) { persianPage(g, ctx, o, persianBox(ctx)); },
    dress(g, t, o, ctx) { persianPanels(g, ctx, o, persianBox(ctx)); },
  });

  // ---------- gongbi ----------
  // The sky is left as bare silk. Every other colour is laid in thin washes that multiply into the silk, deepest
  // along the outline and paling inward, white lead sits on top, and a fine even ink line runs round every form.
  const GONGBI = MLIB + `
void main() {
  vec2 p = px();
  vec3 c0 = S(p);
  float sub = subject(p);
  float wv = .5 + .5 * sin(p.x * 2.2 / k) * sin(p.y * 2.2 / k);
  vec3 silk = vec3(.86, .78, .6) * (.95 + .05 * wv);
  silk *= 1. - .14 * smoothstep(.5, .8, fbm(p * .0025 / k + 3.));
  silk *= 1. - .05 * smoothstep(.6, .9, noise(p * .03 / k));
  float sky = step(max(c0.r + .08, c0.g + .03), c0.b) * step(.3, luma(c0)) * (1. - sub);
  float rim = .5 * near(p, 5. * k) + .5 * near(p, 13. * k);
  vec3 pig = mix(vec3(1.), saturation(c0, .7), .9);
  vec3 col = silk * mix(vec3(1.), pig, (.6 + .4 * rim) * (1. - sky));
  col = mix(col, vec3(.95, .93, .86), smoothstep(.85, .97, luma(c0)) * (1. - sky) * .8);
  col = mix(col, vec3(.15, .11, .08), smoothstep(.1, .35, edges(p, .9 * k)) * .85);
  col *= vignette(p, .4);
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'gongbi', title: 'Gongbi', family: 'masters',
    defaults: { inscription: '靜坐聽松風', seal: '閒' },
    post: GONGBI,
    paint: { line: 0.9, ink: '#2a2018', shade: 0 },
    // bare silk with a pale moon, a plum branch in flower with a bird on it, a garden rock and orchid leaves
    backdrop(f, t, o, ctx) {
      const U = units(f, ctx), fl = (o.floor || 905 * ctx.S) / ctx.S;
      f.fillStyle = '#a9c4dc'; f.fillRect(0, 0, U, 1080);
      if (o.sun) { const [sx, sy, sr] = o.sun.map(v => v / ctx.S); disc(f, sx, sy, sr * 0.9, '#f1ead6'); }
      // the plum branch, reaching in from the upper left
      f.strokeStyle = '#3a2a20'; f.lineCap = 'round';
      const twig = (a, b, c, w) => { f.lineWidth = w; f.beginPath(); f.moveTo(...a); f.quadraticCurveTo(...b, ...c); f.stroke(); };
      twig([-20, 140], [240, 120], [480, 230], 22); twig([300, 150], [380, 60], [520, 40], 10); twig([420, 200], [560, 260], [640, 340], 9);
      twig([180, 140], [200, 260], [300, 330], 8); twig([480, 230], [560, 200], [620, 190], 6);
      for (const [x, y, s] of [[520, 40, 1], [470, 70, 0.8], [640, 340, 1], [600, 300, 0.9], [300, 330, 1], [250, 280, 0.8], [620, 190, 0.9], [400, 110, 0.7], [560, 255, 0.8], [140, 160, 0.9]]) {
        for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + x; disc(f, x + Math.cos(a) * 11 * s, y + Math.sin(a) * 11 * s, 9 * s, '#f6f2ea'); }
        disc(f, x, y, 5 * s, '#e0a83a');
      }
      for (const [x, y] of [[350, 200], [430, 250], [210, 200]]) disc(f, x, y, 7, '#c8506a');
      // a small bird on the branch
      const bx = 380, by = 172;
      fill(f, C(ctx, [[bx - 40, by + 4], [bx - 20, by - 20], [bx + 14, by - 26], [bx + 34, by - 14], [bx + 30, by + 8], [bx, by + 18]]), '#8a6a4a');
      fill(f, C(ctx, [[bx - 10, by + 6], [bx + 14, by - 4], [bx + 30, by + 8], [bx, by + 18]]), '#efe6d6');
      fill(f, P(ctx, [[bx + 32, by - 16], [bx + 46, by - 12], [bx + 32, by - 8]]), '#3a2a20');
      fill(f, P(ctx, [[bx - 40, by + 2], [bx - 80, by + 16], [bx - 74, by + 6]]), '#5a4a3a');
      disc(f, bx + 20, by - 15, 3, '#1a1410');
      // a garden rock, pierced, and orchid leaves at its foot
      fill(f, P(ctx, [[1370, fl], [1350, 820], [1395, 760], [1360, 690], [1410, 600], [1390, 540], [1450, 500], [1500, 530], [1560, 505], [1600, 570], [1570, 640], [1615, 720], [1575, 800], [1600, 870], [1570, fl]]), '#7a9a86');
      for (const pts of [[[1430, 560], [1455, 545], [1470, 575], [1445, 590]], [[1500, 660], [1530, 650], [1540, 690], [1510, 700]], [[1430, 780], [1455, 770], [1460, 800]]]) fill(f, P(ctx, pts), '#4e626c');
      f.strokeStyle = '#5a6e78'; f.lineWidth = 3;
      for (const [a, b] of [[[1400, 620], [1480, 640]], [[1520, 560], [1580, 600]], [[1390, 860], [1500, 840]], [[1540, 760], [1590, 740]]]) { f.beginPath(); f.moveTo(...a); f.lineTo(...b); f.stroke(); }
      f.strokeStyle = '#3f6a3a';
      for (let i = 0; i < 9; i++) { f.lineWidth = 5; f.beginPath(); f.moveTo(1300 + i * 30, fl); f.quadraticCurveTo(1260 + i * 40, fl - 160 - 20 * (i % 3), 1180 + i * 70, fl - 120 - 40 * Math.sin(i)); f.stroke(); }
      // a ground of faint grass tufts
      f.strokeStyle = '#7a8a5a'; f.lineWidth = 3;
      for (let i = 0; i < 30; i++) { const x = 40 + i * 64, y = fl + 10 + 40 * Math.sin(i * 1.9); f.beginPath(); f.moveTo(x, y); f.lineTo(x - 8, y - 20); f.moveTo(x, y); f.lineTo(x + 6, y - 24); f.stroke(); }
      f.restore();
    },
    // an inscription in a column at the upper right, and the seal under it
    dress(g, t, o, ctx) {
      const { W, S } = ctx, x = W - 120 * S, size = 52 * S;
      g.save();
      g.fillStyle = 'rgba(30,22,16,0.85)'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `${Math.round(size)}px "Kaiti SC", "STKaiti", "Songti SC", "PingFang SC", serif`;
      [...o.inscription].forEach((ch, i) => g.fillText(ch, x, 120 * S + i * size * 1.15));
      const sy = 120 * S + o.inscription.length * size * 1.15 + 20 * S, s = 64 * S;
      g.fillStyle = 'rgba(190,40,30,0.88)'; g.fillRect(x - s / 2, sy, s, s);
      g.fillStyle = '#efe2c4'; g.font = `bold ${Math.round(s * 0.7)}px "Songti SC", "STSong", serif`;
      g.fillText(o.seal, x, sy + s / 2 + 2 * S);
      g.restore();
    },
  });

  // ---------- rinpa ----------
  // The sky, and anything painted in the gold key colour, becomes gold leaf laid in squares. Paint snaps to flat
  // mineral colours, and in the greens, browns and darks the pigment pools wet-in-wet with darker rims.
  const GOLD_KEY = '#c9a33c';
  const RINPA_PAL = ['#2f7d5a', '#1f4f3a', '#2a4aa0', '#f2eee2', '#c8402a', '#1c1a18', '#b88a40', '#5a3a22', '#a8acb0', '#e8a0a8', '#4e535c', '#6a8a4a', '#8a5a3a', '#d8c8a8'];
  const RINPA = MLIB + `
const vec3 KEY = ${glsl3(GOLD_KEY)};
void main() {
  vec2 p = px();
  vec3 c0 = S(p);
  float sub = subject(p);
  float sky = step(max(c0.r + .08, c0.g + .03), c0.b) * step(.3, luma(c0)) * (1. - sub);
  float leaf = max(sky, 1. - smoothstep(.03, .09, length(c0 - KEY)));
  float sz = 96. * k;
  vec2 g = floor(p / sz), f = fract(p / sz);
  vec3 gold = mix(vec3(.76, .58, .25), vec3(.96, .81, .44), .3 + .5 * hash(g + 3.));
  gold *= .93 + .12 * fbm(p * .008 / k) + .06 * sin((p.x - p.y) * .002 / k);
  gold *= 1. - .14 * smoothstep(.035, .0, min(f.x, f.y));
  gold += vec3(.1, .08, .03) * smoothstep(.75, 1., noise(p * .6 / k));
  vec3 pc = nearest(saturation(c0, 1.15));
  // tarashikomi: wet pigment pooled into blotches that dried with dark rims
  float pool = fbm(p * .011 / k + 4.);
  float wet = (1. - sub) * step(luma(pc), .45) * (1. - step(pc.b, pc.r) * step(.4, pc.r - pc.g));
  pc = mix(pc, pc * (.78 + .45 * smoothstep(.4, .7, pool)), wet);
  pc *= 1. - .35 * wet * smoothstep(.04, .0, abs(pool - .55));
  // gofun white and pale paint is chalky
  pc *= 1. - .06 * smoothstep(.7, .95, luma(pc)) * noise(p * .3 / k);
  vec3 col = mix(pc, gold, leaf);
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'rinpa', title: 'Rinpa on gold leaf', family: 'masters',
    palette: RINPA_PAL,
    post: RINPA,
    paint: { line: 0, shade: 0 },
    // a gold ground with a silver moon, a green mound, a plum tree in red and white flower, a dark stream swirling
    // with silver spirals, and irises at the water's edge
    backdrop(f, t, o, ctx) {
      const U = units(f, ctx), fl = (o.floor || 905 * ctx.S) / ctx.S;
      f.fillStyle = GOLD_KEY; f.fillRect(0, 0, U, 1080);
      if (o.sun) { const [sx, sy, sr] = o.sun.map(v => v / ctx.S); disc(f, sx, sy, sr * 0.85, '#a8acb0'); }
      fill(f, C(ctx, [[-60, 820], [80, 600], [300, 540], [520, 620], [640, 820]]), '#2f7d5a');
      // the stream: a broad dark band swelling and narrowing, swirled with silver spirals
      const top = x => fl + 30 + 60 * Math.sin(x / 300), bot = x => fl + 180 + 80 * Math.sin(x / 380 + 1);
      f.beginPath(); for (let x = -10; x <= U + 10; x += 20) f.lineTo(x, top(x)); for (let x = U + 10; x >= -10; x -= 20) f.lineTo(x, bot(x)); f.closePath();
      f.fillStyle = '#4e535c'; f.fill();
      f.save(); f.clip(); f.strokeStyle = '#a8acb0'; f.lineWidth = 4;
      for (let i = 0; i < 16; i++) {
        const cx = 60 + i * 125, cy = (top(cx) + bot(cx)) / 2 + 30 * Math.sin(i * 2.3);
        f.beginPath(); for (let j = 0; j <= 50; j++) { const th = j * 0.32, r = 6 + j * 1.3; f.lineTo(cx + Math.cos(th) * r, cy + Math.sin(th) * r * 0.6); } f.stroke();
        f.beginPath(); f.moveTo(cx + 70, cy); f.quadraticCurveTo(cx + 110, cy - 30, cx + 160, cy + 10); f.stroke();
      }
      f.restore();
      // the plum: a trunk that leans and twists, and branches set with blossoms
      f.strokeStyle = '#3a3426'; f.lineCap = 'round';
      f.lineWidth = 70; f.beginPath(); f.moveTo(1500, fl + 20); f.bezierCurveTo(1420, 700, 1640, 560, 1540, 380); f.stroke();
      f.lineWidth = 26; f.beginPath(); f.moveTo(1540, 400); f.quadraticCurveTo(1380, 300, 1250, 330); f.stroke();
      f.lineWidth = 18; f.beginPath(); f.moveTo(1560, 420); f.quadraticCurveTo(1700, 300, 1820, 250); f.stroke();
      f.lineWidth = 12; f.beginPath(); f.moveTo(1420, 330); f.quadraticCurveTo(1380, 200, 1440, 140); f.stroke();
      for (const [x, y, c] of [[1250, 330, '#f2eee2'], [1300, 300, '#c8402a'], [1440, 140, '#f2eee2'], [1400, 220, '#c8402a'], [1820, 250, '#f2eee2'], [1700, 290, '#c8402a'], [1760, 250, '#f2eee2'], [1350, 330, '#f2eee2'], [1620, 330, '#c8402a']]) {
        for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; disc(f, x + Math.cos(a) * 12, y + Math.sin(a) * 12, 10, c); }
        disc(f, x, y, 6, '#e0b040');
      }
      // irises: sword leaves and blue flowers along the water
      for (let i = 0; i < 8; i++) {
        const x = 120 + i * 70, y = fl + 40;
        for (let j = -1; j <= 1; j++) fill(f, C(ctx, [[x + j * 14 - 8, y], [x + j * 24, y - 80], [x + j * 40 + 6, y - 160 - 20 * (i % 3)], [x + j * 26 + 14, y - 80], [x + j * 14 + 12, y]]), j ? '#2f7d5a' : '#1f4f3a');
        if (i % 2 === 0) { const fy = y - 170 - 10 * (i % 3); for (const [dx, dy] of [[-18, 0], [18, 0], [0, -22], [0, 14]]) disc(f, x + 6 + dx, fy + dy, 16, '#2a4aa0'); disc(f, x + 6, fy, 6, '#f2eee2'); }
      }
      f.restore();
    },
    // a folding screen: panels with a seam between each and alternate panels in shade, in a black lacquer frame
    dress(g, t, o, ctx) {
      const { W, H, S } = ctx, n = 6, pw = W / n;
      g.save();
      for (let i = 0; i < n; i++) {
        if (i % 2) { g.fillStyle = 'rgba(40,24,0,0.07)'; g.fillRect(i * pw, 0, pw, H); }
        const gr = g.createLinearGradient(i * pw - 6 * S, 0, i * pw + 6 * S, 0);
        gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(40,24,0,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        if (i) { g.fillStyle = gr; g.fillRect(i * pw - 6 * S, 0, 12 * S, H); }
      }
      g.strokeStyle = '#141210'; g.lineWidth = 22 * S; g.strokeRect(0, 0, W, H);
      g.strokeStyle = '#6a5a3a'; g.lineWidth = 3 * S; g.strokeRect(11 * S, 11 * S, W - 22 * S, H - 22 * S);
      g.restore();
    },
  });
});
