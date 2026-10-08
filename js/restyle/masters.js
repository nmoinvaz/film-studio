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
  // Whatever is marked in the light mask, as the style's own river is, is left clear: no leaves are laid on it, and
  // it is not softened or mottled as the sky is, so a reflection stays sharp.
  const PASTORAL = MLIB + BUMP + `
uniform float hz, haze, own, crisp, wind, rain;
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
    if (e < 1. && leafy(S(cc)) > .5 && subject(cc) < .5 && glowing(cc) < .5) hit = vec4(cc, e, h);
  }
  return hit;
}
// a leaf's colour under light l, from -1 in deep shade to 1 in full light: shade is cold and dark, light is yellow
vec3 leafTone(vec3 c, float l) {
  vec3 lit = mix(c * 1.35, vec3(.7, .68, .36) * (.55 + .9 * luma(c)), .55);
  return l < 0. ? mix(c, c * SHADE, min(-l, 1.)) : mix(c, lit, min(l, 1.));
}
// How far the wind has pushed the leaves of layer n at p: a slow gust crossing the picture, and a little flutter.
// The leaves are redrawn twelve times a second, as painted animation is, which also keeps a film of them small.
vec2 sway(vec2 p, float n) {
  if (wind <= 0.) return vec2(0.);
  float tw = floor(t * 12.) / 12.;
  vec2 gust = vec2(noise(p * .0035 / k + vec2(tw * .22, n * 3.1)), noise(p * .0035 / k + vec2(5.7 + n, tw * .17))) - .5;
  vec2 flutter = vec2(sin(tw * (4. + n) + (p.x * .045 + p.y * .03) / k), cos(tw * (3.3 + .7 * n) + p.y * .05 / k));
  return wind * k * (2.4 * gust * (1. + .4 * n) + .15 * flutter);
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
  float sub = subject(p), wet = glowing(p) * (1. - sub);
  // the brush wanders a little, so no edge runs quite true
  vec2 wob = 3. * k * (vec2(noise(p * .02 / k + seed), noise(p * .02 / k + 9.3)) - .5);
  vec2 q = p + wob * (1. - sub) * (1. - .7 * wet);
  // rain breaks the water's mirror: what it gives back is shaken, twelve times a second as the leaves are
  float tr = floor(t * 12.) / 12.;
  if (rain > 0.) q += wet * rain * 7. * k * (vec2(noise(p * .09 / k + vec2(tr * 2.3, 0.)), noise(p * .09 / k + vec2(4.1, tr * 2.7))) - .5);
  vec3 c0 = S(q);
  // clouds are as soft as the sky they lie in
  float pale = smoothstep(.78, .9, luma(c0)) * smoothstep(.16, .06, max(c0.r, max(c0.g, c0.b)) - min(c0.r, min(c0.g, c0.b)));
  float sk = max(skyish(c0), pale * skyish(blur(q, 16. * k))) * (1. - sub) * (1. - wet);
  // the sky is blended smooth and the rest only a little, and everything is rounded a little toward the light
  vec3 col = mix(c0, blur(q, mix(1.3, 8., sk) * (1. - .6 * sub) * k), mix(.45, .9, sk) * (1. - .5 * sub) * (1. - .6 * wet));
  // and blurred
  if (rain > 0.) col = mix(col, blur(q, 6. * k), wet * rain * .75);
  float lam = dot(bump(p, 3. * k, 1.3, .6, 4. * sub), SUN) - SUN.z;
  col *= 1. + mix(.2 * (1. - own), .9, sub) * lam * (1. - sk);
  // foliage hangs in sprays, each lit along its top and dark beneath, with its leaves fanned out from its middle
  vec2 qs = (q + 14. * k * vec2(noise(q * .012 / k), noise(q * .012 / k + 4.)) + 70. * k * vec2(noise(q * .0025 / k + 8.), noise(q * .0025 / k + 1.))) * SPRAY;
  vec4 d2 = cells(qs, 52. * k, .9);
  vec2 sd = (qs - d2.xy) / SPRAY;
  float fan = atan(sd.y * .6, sd.x) + 2. * (noise(q * .03 / k + 6.) - .5);
  vec2 light = vec2((3. - 2.2 * own) * (dot(bump(q, 3. * k, 1.5, .7, 0.), SUN) - SUN.z), .6 * clamp(-(sd.y * SPRAY.y + .35 * sd.x) / (26. * k), -1., 1.));
  // under the leaves is shade, then the leaves go on from large to small and from dark to light
  float grassy = leafy(c0) * (1. - sub) * (1. - wet);
  col = mix(col, leafTone(col, -.9), grassy * smoothstep(.6, .36, luma(c0)));
  // the wind stirs trees and bushes, which are dark, and leaves the open grass still
  float stir = wind > 0. ? smoothstep(.62, .4, luma(blur(q, 16. * k))) : 0.;
  col = leaves(col, q + stir * sway(p, 0.), 6. * k, fan, light, 0., -.3, 0.);
  col = leaves(col, q + stir * sway(p, 1.), 4.6 * k, fan, light, 1., 0., .15);
  col = leaves(col, q + stir * sway(p, 2.), 3.6 * k, fan, light, 2., .3, .6);
  // colour is broken across every passage, warmer here and cooler there
  float soft = (1. - sub) * (1. - .75 * wet);
  col *= 1. + (.12 * (fbm(p * .012 / k + 5.) - .5) + .08 * (fbm(p * .04 / k + 9.) - .5)) * soft * (1. - .5 * sk);
  col += vec3(.05, .012, -.05) * (fbm(p * .007 / k + 13.) - .5) * soft * (1. - sk);
  // the hairs of the brush leave fine streaks, level in the sky, on water and on sand, and upright in grass
  float hairs = mix(noise(vec2(p.x * .03, p.y * .5) / k + 20.), noise(vec2(p.x * .45, p.y * .07) / k + 30.), grassy * smoothstep(.36, .6, luma(c0))) - .5;
  col *= 1. + .045 * hairs * soft * (1. - .5 * sk);
  col = mix(col, mix(S(p), blur(p, 1.6 * k), .5 * (1. - crisp)) * (1. + .5 * lam) * (1. + .08 * (fbm(p * .04 / k + 9.) - .5) + .04 * hairs), sub);
  col = grade(col);
  // rained on, the river is grey and pocked
  if (rain > 0.) col = mix(col, vec3(.4, .46, .47) * (.75 + .5 * luma(col)), wet * rain * .34) + wet * rain * .05 * (noise(p * .8 / k + tr * 9.) - .5);
  // distance pales toward the horizon
  float dy = (p.y - hz) / k;
  float far = exp(-pow(dy / (dy < 0. ? 130. : 40.), 2.)) * (1. - sub);
  col = mix(col, vec3(.8, .84, .8), far * haze);
  // thin paint dragged over coarse canvas: long streaks, rubbed patches, and the weave showing through
  float drag = fbm(vec2(p.x * .004, p.y * .03) / k + 3.) - .5;
  float rub = smoothstep(.5, .8, fbm(p * .006 / k + 2.)) * (noise(vec2(p.x * .07, p.y * .012) / k + 11.) - .4);
  col += (.035 * drag + .03 * rub) * mix(.5, 1.5, sk) * (1. - .7 * sub) * (1. - .8 * wet);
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
    rock: '#868b85', rockLit: '#b9bbab', rockDark: '#1c2224', wall: '#d9d3bb', brick: '#96765c',
    thatch: '#b3a276', tile: '#b5866a', slate: '#cdc1a0', timber: '#3c2d22', post: '#8a7052', hole: '#2a241e' };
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
  // thrown on the ground away from the light. far, from 0 to 1, pales it with distance, and ramp is its greens.
  function thicket(f, rnd, x, y, rx, ry, sx = -1, far = 0, ramp = PAS.green) {
    soft(f, x - sx * rx * 0.35, y + ry * 0.85, rx * 1.4, ry * 0.46, '16,30,26', 0.85 * (1 - far));
    turnedOval(f, x, y, rx * 0.84, ry * 0.78, sx, ramp, 0.3, far);
    const n = Math.max(10, Math.round(rx * ry / 20)), r = Math.min(8, 1.6 + ry * 0.13), parts = [];
    for (let i = 0; i < n; i++) { const a = rnd() * TAU, q = Math.sqrt(rnd()), u = Math.cos(a) * q, v = Math.sin(a) * q; parts.push({ u, v, l: 0.33 - 0.5 * v + 0.32 * sx * u + 0.18 * (rnd() - 0.5) }); }
    parts.sort((a, b) => a.l - b.l);
    for (const p of parts) disc(f, x + p.u * rx, y + p.v * ry, r * (0.7 + 0.8 * rnd()), tone(ramp, p.l, far));
  }
  // A tall tree on slender trunks, its crown heaped of clumps with boughs showing between them. The low clumps on
  // the side away from the light have turned gold.
  function tallTree(f, rnd, x, base, h, sx = -1) {
    const cy = base - h * 0.54, nt = 2 + Math.floor(rnd() * 2), clumps = [];
    for (let i = 0, n = 11 + Math.floor(rnd() * 4); i < n; i++) {
      const a = rnd() * TAU, q = 0.25 + 0.75 * Math.sqrt(rnd());
      clumps.push({ x: x + Math.cos(a) * h * 0.3 * q, y: cy + Math.sin(a) * h * 0.31 * q, rx: h * (0.12 + 0.07 * rnd()), ry: h * (0.075 + 0.04 * rnd()) });
    }
    // trunks, each lit down the side toward the light, rooted and ridged, and a bough out to every clump
    f.lineCap = 'round';
    for (let i = 0; i < nt; i++) {
      const u = i / (nt - 1) - 0.5, x0 = x + u * h * 0.09, w = h * (0.016 + 0.01 * rnd()), mx = x0 + (rnd() - 0.5) * 60, ex = x + u * h * 0.16 + (rnd() - 0.5) * 30;
      for (const [dx, lw, col] of [[0, w, PAS.trunk], [sx * w * 0.28, w * 0.3, PAS.bark]]) { f.strokeStyle = col; f.lineWidth = lw; f.beginPath(); f.moveTo(x0 + dx, base + 6); f.quadraticCurveTo(mx + dx, (base + cy) / 2, ex + dx, cy); f.stroke(); }
      // roots spread at its foot, and the bark is ridged across
      f.fillStyle = PAS.trunk; f.beginPath(); f.moveTo(x0 - w * 1.5, base + 8); f.quadraticCurveTo(x0 - w * 0.5, base, x0 - w * 0.45, base - w * 3);
      f.lineTo(x0 + w * 0.45, base - w * 3); f.quadraticCurveTo(x0 + w * 0.5, base, x0 + w * 1.5, base + 8); f.fill();
      f.strokeStyle = 'rgba(16,12,8,0.5)'; f.lineWidth = 1;
      for (let k = 1; k < 12; k++) {
        const t = k / 12 + 0.04 * (rnd() - 0.5), bx = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * mx + t * t * ex, by = (1 - t) ** 2 * (base + 6) + (1 - t) * t * (base + cy) + t * t * cy;
        f.beginPath(); f.moveTo(bx - w * 0.45, by + 2 * (rnd() - 0.5)); f.lineTo(bx + w * 0.2, by + 3 * (rnd() - 0.5)); f.stroke();
      }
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
  // Paint laid in short strokes inside a shape, so a plane of rock, a roof or a wall is broken colour and never a
  // flat fill. n strokes about wid wide run at about angle a, each in one of cols.
  function daub(f, ctx, rnd, pts, a, n, cols, wid) {
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
    f.save(); f.clip(ctx.path(pts)); f.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const x = x0 + w * rnd(), y = y0 + h * rnd(), l = wid * (1.5 + 3 * rnd()), b = a + 0.5 * (rnd() - 0.5);
      f.strokeStyle = cols[Math.floor(rnd() * cols.length)]; f.lineWidth = wid * (0.6 + 0.8 * rnd()); f.globalAlpha = 0.3 + 0.4 * rnd();
      f.beginPath(); f.moveTo(x - Math.cos(b) * l, y - Math.sin(b) * l); f.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); f.stroke();
    }
    f.restore();
  }
  const ROCK_TOP = ['#c9c7b2', '#a9b2a9', '#bfb28e', '#9aa8ae', '#d6d3c0'], ROCK_FACE = ['#5c645f', '#7b8275', '#454e4b', '#6e6f5a', '#8a8a78'];
  // the grey stone of the river
  const PAS_ROCK = { body: PAS.rock, lit: PAS.rockLit, dark: PAS.rockDark, top: ROCK_TOP, face: ROCK_FACE, foot: '18,26,26', moss: '122,124,90', edge: '#e4e2d2' };
  // A rock painted in planes, as the brush lays them: a lumpy block whose top takes the light, with one face in
  // half shade, the face turned from the light and its foot in deep shade, and cracks across it. (x, y) is the middle
  // of its foot. lean -1 puts its higher end toward the light and 1 away from it, sx is the side the light is on, and
  // pal is the stone it is made of.
  function slab(f, ctx, rnd, x, y, w, h, sx, lean = -1, pal = PAS_ROCK) {
    const j = v => v * (1 + 0.3 * (rnd() - 0.5)), pt = ([u, v]) => [x - lean * sx * (0.5 - u) * w, y - v * h];
    const poly = uv => ragged([...uv, uv[0]].map(pt), 0.09, rnd, 2), wid = Math.max(1.4, w * 0.014), lit = lean < 0;
    // its outline from the foot at the high end, over the top and down the low end
    const a0 = [0, j(0.45)], a1 = [0.07, j(0.82)], a2 = [0.22, 1], a3 = [0.5, j(0.94)], a4 = [0.78, j(0.8)], a5 = [0.95, j(0.55)], a6 = [1, j(0.24)];
    // the edge where its top meets its faces, and the crease between the two faces
    const uc = 0.32 + 0.24 * rnd(), e0 = [0.11, j(0.56)], e1 = [uc, j(0.62)], e2 = [0.55 + 0.1 * rnd(), j(0.6)], e3 = [0.82, j(0.46)], c = [uc + 0.06 * (rnd() - 0.3), 0];
    const whole = poly([[0.03, 0], a0, a1, a2, a3, a4, a5, a6, [0.97, 0]]), top = poly([a1, a2, a3, a4, a5, e3, e2, e1, e0]);
    const near = poly([[0.03, 0], a0, a1, e0, e1, c]), away = poly([e1, e2, e3, a5, a6, [0.97, 0], c]);
    fill(f, ctx.path(whole), pal.dark);
    f.save(); f.clip(ctx.path(whole));
    fill(f, ctx.path(near), lit ? Restyle.mix(pal.body, pal.lit, 0.2) : Restyle.mix(pal.body, pal.dark, 0.35));
    daub(f, ctx, rnd, near, 1.25, Math.round(w * h / 90), lit ? pal.top.slice(1, 4).concat(pal.face[4]) : pal.face, wid);
    fill(f, ctx.path(away), lit ? Restyle.mix(pal.body, pal.dark, 0.55) : Restyle.mix(pal.body, pal.lit, 0.1));
    daub(f, ctx, rnd, away, 1.9, Math.round(w * h / 90), pal.face, wid);
    // it darkens down to its foot in the water
    const foot = f.createLinearGradient(0, y - h * 0.34, 0, y);
    foot.addColorStop(0, `rgba(${pal.foot},0)`); foot.addColorStop(1, `rgba(${pal.foot},0.9)`);
    f.fillStyle = foot; f.fillRect(x - w, y - h * 0.34, w * 2, h * 0.34 + 4);
    fill(f, ctx.path(top), pal.lit);
    const A = pt(a2), B = pt(a5);
    daub(f, ctx, rnd, top, Math.atan2(B[1] - A[1], B[0] - A[0]), Math.round(w * h / 45), pal.top, wid);
    for (let i = 0; i < 2; i++) soft(f, ...pt([rnd(), 0.2 + 0.5 * rnd()]), w * 0.1, h * 0.12, pal.moss, 0.4);
    // cracks wander down its faces, the crease between them is dark, and the edge of its top catches the light
    f.strokeStyle = pal.dark; f.lineCap = 'round'; f.lineJoin = 'round'; f.lineWidth = wid * 0.45; f.globalAlpha = 0.7;
    f.beginPath(); f.moveTo(...pt(e1)); f.lineTo(...pt([c[0] + 0.03 * (rnd() - 0.5), 0.3])); f.lineTo(...pt(c)); f.stroke();
    for (let i = 0, n = Math.round(w / 70); i < n; i++) {
      let u = 0.15 + 0.7 * rnd(), v = 0.5 + 0.4 * rnd();
      f.beginPath(); f.moveTo(...pt([u, v]));
      for (let k = 0; k < 3; k++) { u += 0.1 * (rnd() - 0.5); v -= 0.1 + 0.14 * rnd(); f.lineTo(...pt([u, v])); }
      f.stroke();
    }
    f.strokeStyle = pal.edge; f.lineWidth = wid * 0.4; f.globalAlpha = 0.55;
    f.beginPath(); f.moveTo(...pt(e0)); f.lineTo(...pt(e1)); f.lineTo(...pt(e2)); f.stroke();
    f.globalAlpha = 1;
    f.restore();
  }
  // The fortress on the hill, drawn far to near. Each part stands on ground(x) and runs on below it, so the hill
  // hides its foot. Old plaster is coursed, stained under the eaves and green at the foot. Roofs are tiled or
  // thatched in rows, the towers carry timber galleries, and every wall has a side in shade and throws a shadow on
  // the next. kx is its left end, and sx is the side the light is on.
  function pasFort(f, ctx, rnd, sx, kx, ground) {
    const FAR = 0.3, DIM = 'rgba(30,38,40,0.45)', shade = shaded(PAS.wall, FAR);
    const box = (x, y, w, h, col) => { f.fillStyle = col; f.fillRect(x, y, w, h); };
    // where the part of a box that is turned from the light begins, when it is d wide
    const far = (x, w, d) => sx < 0 ? x + w - d : x;
    // a blend across a box, from its edge toward the light to its far edge
    const across = (x, w, stops) => { const gr = f.createLinearGradient(sx < 0 ? x : x + w, 0, sx < 0 ? x + w : x, 0); for (const [u, c] of stops) gr.addColorStop(u, c); return gr; };
    // A wall w wide and h high from x, which returns its top. A round one turns from light into shade.
    const wall = (x, w, h, round) => {
      const g0 = ground(x + w / 2), y = g0 - h, H = h + 30;
      box(x, y, w, H, round ? across(x, w, [[0, PAS.wall], [0.14, sunlit(PAS.wall)], [0.42, PAS.wall], [0.84, shade], [1, shade]]) : PAS.wall);
      f.save(); f.beginPath(); f.rect(x, y, w, H); f.clip();
      // courses of stone show through the plaster
      f.strokeStyle = 'rgba(70,60,44,0.2)'; f.lineWidth = 0.8;
      for (let yy = y + 4; yy < g0 + 4; yy += 5.5) for (let i = 0; i < w / 22; i++) {
        const x0 = x + w * rnd(), l = 5 + 12 * rnd(), xj = x0 + l * rnd();
        f.beginPath(); f.moveTo(x0, yy); f.lineTo(x0 + l, yy); f.moveTo(xj, yy); f.lineTo(xj, yy + 5.5); f.stroke();
      }
      // rain has stained it under the eaves, plaster has fallen in patches, and its foot is green
      for (let i = 0; i < w / 12; i++) soft(f, x + w * rnd(), y + 6 + 14 * rnd(), 2 + 3 * rnd(), 10 + 20 * rnd(), '92,80,58', 0.2 + 0.2 * rnd());
      for (let i = 0; i < w / 40; i++) soft(f, x + w * rnd(), y + h * (0.3 + 0.6 * rnd()), 4 + 6 * rnd(), 3 + 4 * rnd(), '150,116,86', 0.55);
      for (let i = 0; i < w / 14; i++) soft(f, x + w * rnd(), g0 - 2, 8 + 8 * rnd(), 6 + 8 * rnd(), '78,92,62', 0.5);
      f.restore();
      return y;
    };
    // a window, dark and round-headed, its far reveal catching the light, on a pale sill
    const slit = (x, y, w, h) => {
      f.fillStyle = PAS.hole; f.beginPath(); f.rect(x, y, w, h); f.arc(x + w / 2, y, w / 2, Math.PI, 0); f.fill();
      box(far(x, w, 1), y, 1, h, 'rgba(240,236,216,0.45)');
      box(x - 1, y + h, w + 2, 1.2, sunlit(PAS.wall));
    };
    // A roof over the eaves at yb, from x0 to x1 and h high. A cone or a pyramid stands on a tower, and a pitched
    // one is seen from its side. Its tiles lie in rows, weather streaks it, its far side is in shade, and its eaves
    // throw a shadow on the wall.
    const roof = (kind, x0, x1, yb, h, col) => {
      const cx = (x0 + x1) / 2, w = x1 - x0, sag = kind === 'cone' ? 3 : 0, dark = shaded(col, FAR), xe = sx < 0 ? x1 : x0;
      const pts = kind === 'pitch' ? [[x0, yb], [x0 + h * 0.5, yb - h], [x1 - h * 0.5, yb - h], [x1, yb]] : [[x0, yb], [cx, yb - h], [x1, yb]];
      box(x0 + 5, yb, w - 10, 5, DIM);
      fill(f, ctx.path(pts), kind === 'cone' ? across(x0, w, [[0.1, sunlit(col)], [0.45, col], [0.9, dark]]) : col);
      f.save(); f.clip(ctx.path(pts));
      if (kind === 'pyramid') fill(f, ctx.path([[cx, yb - h], [cx - sx * w * 0.16, yb], [xe, yb]]), dark);
      if (kind === 'pitch') fill(f, ctx.path([[xe + sx * h * 0.5, yb - h], [xe, yb], [xe + sx * h * 1.1, yb]]), dark);
      f.lineWidth = 0.8; f.strokeStyle = 'rgba(60,38,26,0.34)';
      for (let y = yb - h + 3; y < yb; y += 3.2) { f.beginPath(); f.moveTo(x0, y); f.quadraticCurveTo(cx, y + 2 * sag * (1 - (yb - y) / h), x1, y); f.stroke(); }
      for (let i = 0, n = Math.round(w / 5); i <= n; i++) {
        const xb = x0 + w * i / n;
        f.strokeStyle = i % 2 ? 'rgba(60,38,26,0.18)' : 'rgba(250,236,200,0.16)';
        f.beginPath(); f.moveTo(kind === 'pitch' ? xb : cx, yb - h); f.lineTo(xb, yb); f.stroke();
      }
      for (let i = 0; i < w / 18; i++) soft(f, x0 + w * rnd(), yb - h * 0.8 * rnd(), 5 + 8 * rnd(), 3 + 5 * rnd(), rnd() < 0.5 ? '84,70,50' : '110,116,78', 0.3);
      f.restore();
      // the eaves are dark beneath, a pitched roof has a pale ridge, and a tower's roof ends in a spike
      f.strokeStyle = 'rgba(40,28,20,0.7)'; f.lineWidth = 1.6;
      f.beginPath(); f.moveTo(x0, yb + 0.8); f.quadraticCurveTo(cx, yb + 0.8 + sag, x1, yb + 0.8); f.stroke();
      if (kind === 'pitch') box(x0 + h * 0.5, yb - h - 0.6, w - h, 1.4, sunlit(col));
      else { f.strokeStyle = PAS.hole; f.lineWidth = 1.2; f.beginPath(); f.moveTo(cx, yb - h + 1); f.lineTo(cx, yb - h - 6); f.stroke(); }
    };
    // a timber gallery round a tower's head, standing out on brackets, with posts, a rail and the dark behind them
    const gallery = (x, w, y, h) => {
      box(x - 5, y, w + 10, h, PAS.timber);
      for (let px = x - 4; px < x + w + 5; px += 5.5) box(px, y, 1.4, h, PAS.post);
      box(x - 5, y + h * 0.55, w + 10, 1.2, PAS.post); box(x - 6, y + h - 1.5, w + 12, 2.2, PAS.post);
      box(far(x - 5, w + 10, (w + 10) * 0.35), y, (w + 10) * 0.35, h + 1, DIM);
      for (const d of [-1, 1]) fill(f, ctx.path([[x + (d < 0 ? 0 : w), y + h], [x + (d < 0 ? -5 : w + 5), y + h], [x + (d < 0 ? 0 : w), y + h + 6]]), PAS.timber);
      box(x, y + h + 0.5, w, 4, DIM);
    };
    // a tower: a round one under a cone, or a square one showing its side in shade under a pyramid
    const tower = (x, w, h, kind, col, gal) => {
      const y = wall(x, w, h, kind === 'cone');
      if (kind !== 'cone') { f.globalAlpha = 0.75; box(far(x, w, w * 0.32), y, w * 0.32, h + 30, shade); f.globalAlpha = 1; }
      for (let i = 0, n = Math.max(1, Math.round(h / 34)); i < n; i++) slit(x + w * (0.28 + 0.26 * (i % 2)), y + (gal ? 24 : 14) + i * 24, 3, 8);
      if (gal) gallery(x, w, y, 11);
      roof(kind, x - (gal ? 10 : 7), x + w + (gal ? 10 : 7), y, w * (kind === 'cone' ? 0.56 : 0.5), col);
    };
    // a long low building under a pitched roof, with a row of windows and a chimney
    const hall = (x, w, h, rh, col) => {
      const y = wall(x, w, h, false), cx = x + w * (0.25 + 0.5 * rnd());
      for (let i = 0, n = Math.round(w / 26); i < n; i++) slit(x + w * (i + 0.5) / n - 2, y + h * 0.4, 3.5, 8);
      box(cx, y - rh - 9, 6, 14, PAS.wall); box(far(cx, 6, 2.4), y - rh - 9, 2.4, 14, DIM); box(cx - 1, y - rh - 10, 8, 2, PAS.brick);
      roof('pitch', x - 5, x + w + 5, y, rh, col);
    };
    // a tower throws its shadow on whatever stands beside it, away from the light
    const shadow = (x, w, h) => {
      const g0 = ground(x + w / 2), xe = far(x, w, 0);
      f.globalCompositeOperation = 'source-atop';
      fill(f, ctx.path([[xe, g0 - h * 0.85], [xe - sx * 20, g0 - h * 0.5], [xe - sx * 34, g0 + 30], [xe, g0 + 30]]), DIM);
      f.globalCompositeOperation = 'source-over';
    };
    // the curtain wall and its battlements, the hall and an outbuilding, and then the towers that stand over them
    const A = kx, B = kx + 54, C = kx + 204, D = kx + 256, E = kx + 330, F = kx + 372, yc = wall(D, 78, 40, false);
    f.globalAlpha = 0.25; box(D, yc, 78, 70, shade); f.globalAlpha = 1;
    for (let mx = D + 2; mx < D + 74; mx += 11) { box(mx, yc - 6, 6, 7, PAS.wall); box(far(mx, 6, 2), yc - 6, 2, 7, DIM); }
    box(D, yc, 78, 2, DIM);
    hall(B, 156, 44, 22, PAS.slate);
    hall(F, 62, 28, 15, PAS.tile);
    shadow(A, 62, 84); shadow(C, 56, 94); shadow(E, 46, 72);
    tower(A, 62, 84, 'cone', PAS.thatch, false);
    tower(C, 56, 94, 'pyramid', PAS.tile, true);
    tower(E, 46, 72, 'pyramid', PAS.tile, true);
  }
  // The garden wall along the slope under the fortress, its top at line(x). Brick lies in courses under a pale
  // coping, piers with rounded caps stand along it, and a gate hangs between two of them. Its foot and its far side
  // are in shade, and it throws its shadow on the grass. Returns the foot of the gate.
  function pasGarden(f, ctx, rnd, sx, x0, x1, line) {
    const H = 20, DIM = 'rgba(30,38,40,0.45)', CAP = '#cdc2a4', top = [];
    for (let x = x0; x <= x1 + 1; x += 16) top.push([x, line(x)]);
    const down = d => top.map(([x, y]) => [x, y + d]), body = [...top, ...down(H).reverse()];
    const box = (x, y, w, h, col) => { f.fillStyle = col; f.fillRect(x, y, w, h); };
    misty(f, ctx, 5, () => fill(f, ctx.path(body.map(([x, y]) => [x - sx * 12, y + 12])), 'rgba(16,30,26,0.6)'));
    fill(f, ctx.path(body), PAS.brick);
    daub(f, ctx, rnd, body, Math.atan2(line(x1) - line(x0), x1 - x0), Math.round((x1 - x0) * 0.9), ['#7a6248', '#a88a6c', '#8a6a52', '#6a5a48', '#b09880'], 1.5);
    fill(f, ctx.path([...down(H * 0.55), ...down(H).reverse()]), 'rgba(30,38,40,0.32)');
    f.lineJoin = 'round';
    f.strokeStyle = DIM; f.lineWidth = 1.2; f.stroke(ctx.path(down(3), false));
    f.strokeStyle = CAP; f.lineWidth = 2.4; f.stroke(ctx.path(top, false));
    // a pier: lit down one side, in shade down the other, capped, and throwing its shadow along the wall
    const pier = x => {
      const y = line(x) - 9, h = H + 11;
      box(sx < 0 ? x + 6 : x - 16, y + 9, 10, H, DIM);
      box(x - 6, y, 12, h, PAS.brick); box(sx < 0 ? x - 6 : x + 3, y, 3, h, sunlit(PAS.brick)); box(sx < 0 ? x + 2 : x - 6, y, 4, h, DIM);
      f.fillStyle = CAP; f.beginPath(); f.ellipse(x, y, 8, 5, 0, Math.PI, TAU); f.fill(); box(x - 8, y, 16, 2, CAP);
    };
    // the gate hangs between two piers, in dark boards
    const xg = x0 + (x1 - x0) * (0.3 + 0.2 * rnd()), yg = line(xg + 17);
    box(xg + 5, yg - 5, 24, H + 6, PAS.timber);
    for (let x = xg + 8; x < xg + 28; x += 4) box(x, yg - 4, 1, H + 4, PAS.post);
    for (let x = x0 + 40; x < x1; x += 96 + 30 * rnd()) if (Math.abs(x - xg - 17) > 40) pier(x);
    pier(xg); pier(xg + 34);
    return [xg + 17, yg + H];
  }
  // The river is still and clear, and mirrors what stands over it. out holds the sky and the water, and land
  // everything solid, both at the frame's own size. A shadow lying thin on the water does not count as land. Open
  // water takes the sky and its clouds, turned over at the horizon hz. On that, under each stretch of shore, lies
  // what stands above it, upside down, sharp, darker than the thing itself and barely shaken by ripples. A rock
  // standing in the water is mirrored whole, and so are the far hills. A bank is land running back from the shore,
  // so it is mirrored at half its height, more strongly the deeper the land behind it. Flat sand and the stones on
  // it, which the water cannot see, are left out. Returns water, a mask of the water for the post to leave it clear,
  // and open, how much of the sky each part of the water gives back, for clouds that move.
  function pasMirror(out, land, ctx, hz) {
    const { W, H, S } = ctx, top = Math.round(hz * S), base = top + Math.round(6 * S), R = ctx.layer(), B = ctx.layer(), M = ctx.layer(), O = ctx.layer();
    const img = R.g.createImageData(W, H), D = img.data, bimg = B.g.createImageData(W, H), E = bimg.data, mask = M.g.createImageData(W, H), Q = mask.data;
    const oimg = O.g.createImageData(W, H), V = oimg.data;
    const L = land.getImageData(0, 0, W, H).data, K = out.getImageData(0, 0, W, H).data;
    const solid = j => j >= 0 && L[j + 3] > 235, sandy = j => L[j] > L[j + 1] && L[j + 1] > L[j + 2] && L[j] - L[j + 2] > 0.27 * L[j];
    // how tall the stretch of land that is not sand stands at each height of the column in hand, and where it ends
    const tall = new Int16Array(H), foot = new Int16Array(H), LOW = 30 * S;
    for (let x = 0; x < W; x++) {
      // shore is the last of the land above, and run is where that unbroken stretch of land began
      let shore = -1, run = -1, onLand = false, from = -1;
      for (let y = 0; y < H; y++) {
        const i = (y * W + x) * 4, up = solid(i) && !sandy(i);
        if (up && from < 0) from = y;
        if (!up && from >= 0) { tall.fill(y - from, from, y); foot.fill(y, from, y); from = -1; }
        if (!up) tall[y] = 0;
        if (solid(i)) { if (!onLand) run = y; shore = y; onLand = true; continue; }
        onLand = false;
        if (y <= top) continue;
        Q[i + 3] = 255;
        const d = y - shore, far = shore <= base + 12 * S, bank = !far && shore - run > 50 * S, ys = shore - (bank ? 2 : 1) * d, yh = 2 * base - y;
        const xs = Math.min(W - 1, Math.max(0, x + Math.round(Math.sin(y * 0.5 / S + x * 0.02 / S) * Math.min(1.6, 0.3 + d * 0.012) * S)));
        let j = shore >= 0 && ys >= run ? (ys * W + xs) * 4 : -1, a = far ? 0.6 : 0.92 - 0.24 * Math.min(1, d / (320 * S));
        // A bank shows only what stands taller than most of the ground between it and the shore, and a broad flat of
        // sand shows nothing. A thing in the water shows its leaves, and whatever rises straight from it.
        const green = solid(j) && L[j + 1] > L[j] + 4 && L[j + 1] > L[j + 2] + 4;
        const beach = bank && [3, 24, 48].every(k => { const yb = shore - Math.round(k * S); return yb >= 0 && sandy((yb * W + x) * 4); });
        const seen = far || (bank ? !beach && tall[ys] >= LOW && tall[ys] > 0.7 * (shore - foot[ys]) : green || (tall[ys] > 0 && foot[ys] > shore));
        // Where nothing near is seen, the far hills are, turned over at the horizon. They are mirrored one way wherever
        // they show, under a sandbar or beside it, or the water changes tone in a bar down from every gap between two.
        let distant = far;
        if (!solid(j) || !seen) { j = !bank && yh >= 0 ? (yh * W + xs) * 4 : -1; a = 0.6; distant = true; }
        // the sky first, and the land over it
        const k = (Math.max(0, 2 * top - y) * W + xs) * 4;
        let r = K[k] * 0.95, g = K[k + 1] * 0.96, bl = K[k + 2] * 0.96;
        // the water is dark in a line along the shore
        const edge = shore >= 0 ? 0.55 + 0.45 * Math.min(1, d / (3 * S)) : 1;
        // leaves and grass are mirrored soft, with the banks, and only stone, walls and the far hills stay sharp
        const leafy = solid(j) && !distant && L[j + 1] > L[j] + 4 && L[j + 1] > L[j + 2] + 4 && shore > base + 2 * S;
        if (solid(j) && (bank || leafy)) { E[i] = L[j] * 0.48 * edge; E[i + 1] = L[j + 1] * 0.53 * edge; E[i + 2] = L[j + 2] * 0.53 * edge; E[i + 3] = 255 * a * (bank ? Math.min(1, (shore - run - 50 * S) / (110 * S)) : 1); }
        else if (solid(j)) { r += (L[j] * 0.6 - r) * a; g += (L[j + 1] * 0.66 - g) * a; bl += (L[j + 2] * 0.66 - bl) * a; }
        V[i + 3] = 255 - (solid(j) ? (bank || leafy ? E[i + 3] : 255 * a) : 0);
        D[i] = r * edge; D[i + 1] = g * edge; D[i + 2] = bl * edge; D[i + 3] = 255;
      }
    }
    R.g.putImageData(img, 0, 0); B.g.putImageData(bimg, 0, 0); M.g.putImageData(mask, 0, 0); O.g.putImageData(oimg, 0, 0);
    // the soft mirror is drawn narrow and stretched back out, which smooths it along the water, so a ragged shore
    // leaves no comb of bars in it
    const N = ctx.env.makeCanvas(Math.ceil(W / 20), H);
    N.getContext('2d').drawImage(B.c, 0, 0, N.width, H);
    out.save(); out.setTransform(1, 0, 0, 1, 0, 0);
    out.filter = `blur(${(0.6 * S).toFixed(1)}px)`; out.drawImage(R.c, 0, 0);
    out.filter = `blur(${(2 * S).toFixed(1)}px)`; out.drawImage(N, 0, 0, W, H);
    out.restore();
    return { water: M.c, open: O.c };
  }
  // A braided river under a teal sky: far mountains, a sunlit ridge with a village, a hill with a fortress, one tall
  // tree, bushes down the far bank, a ledge of rock in the shallows and a sandy spit under the figure. The land is
  // painted on a layer of its own, so the river can mirror it. The seed arranges the scene and may mirror it, with
  // the tree on the right, unless mirror says which way round it lies. With drift the heaped clouds are kept off the
  // picture, on a layer that wraps, for the backdrop to move them, and so they are when the weather may turn. When
  // the river may rise, what stands on the ground,
  // the bushes, small trees and rocks, is painted on a layer of its own, with where each stands, so that it can be
  // cut at the waterline. Drawn in 1080p units. Returns the layers, for pasFinish to make the picture of.
  function pasPaint(o, ctx) {
    const OUT = ctx.layer(), out = OUT.g, LAND = ctx.layer(), f = LAND.g, U = units(f, ctx), hz = PAS_HZ, fl = (o.floor || 905 * ctx.S) / ctx.S, rnd = Restyle.rng((o.seed || 1) * 13 + 5);
    const coin = rnd() < 0.5, flip = o.mirror ?? coin, fx0 = (o.focus ? o.focus[0] : ctx.W / 2) / ctx.S, fx = flip ? U - fx0 : fx0;
    const ph = [rnd() * 6, rnd() * 6, rnd() * 6];
    // a mirrored scene is still lit from the left, so what is drawn takes the light on its other side
    const sx = flip ? 1 : -1, THINGS = o.rise === undefined ? null : ctx.layer(), tg = THINGS ? THINGS.g : f, list = [];
    // what stands on the ground is noted as [left, right, foot]
    const bush = (x, y, rx, ry, far = 0) => { thicket(tg, rnd, x, y, rx, ry, sx, far); list.push([x - rx * 1.7 - 12, x + rx * 1.7 + 12, y + ry]); };
    const rock = (x, y, w, h, lean) => { slab(tg, ctx, rnd, x, y, w, h, sx, lean); list.push([x - w * 0.6, x + w * 0.6, y]); };
    const oval = (x, y, rx, ry, col, a = 0) => { f.fillStyle = col; f.beginPath(); f.ellipse(x, y, rx, ry, a, 0, TAU); f.fill(); };
    const pick = list => list[Math.floor(rnd() * list.length)];
    // Sand is painted, not sprayed: its shapes have firm, lobed edges, and its tones are laid over them in short
    // strokes of the brush. These have their own run of chance, so the rest of the scene is as it was without them.
    const r2 = Restyle.rng((o.seed || 1) * 13 + 77);
    // a rounded shape with a few lobes to its edge, rx by ry, as a path
    const lobe = (x, y, rx, ry, turn) => {
      const ph = [r2() * TAU, r2() * TAU, r2() * TAU], pts = [], c = Math.cos(turn), n = Math.sin(turn);
      for (let i = 0; i < 14; i++) {
        const a = i / 14 * TAU, k = 1 + 0.22 * Math.sin(2 * a + ph[0]) + 0.14 * Math.sin(3 * a + ph[1]) + 0.08 * Math.sin(5 * a + ph[2]);
        const px = Math.cos(a) * rx * k, py = Math.sin(a) * ry * k;
        pts.push([x + px * c - py * n, y + px * n + py * c]);
      }
      return C(ctx, pts);
    };
    // a tone laid in short strokes over an oval rx by ry, thickest at its middle and breaking up toward its edge
    const brushed = (g, x, y, rx, ry, rgb, a, turn = 0) => {
      g.lineCap = 'round';
      for (let i = 0, n = Math.round(Math.min(70, Math.max(5, rx * ry / 70))); i < n; i++) {
        const th = r2() * TAU, q = Math.sqrt(r2()) * 0.9, cx = x + Math.cos(th) * rx * q, cy = y + Math.sin(th) * ry * q, l = Math.min(rx * 0.5, 8 + 26 * r2()), b = turn + 0.16 * (r2() - 0.5);
        g.strokeStyle = `rgba(${rgb},${(a * (0.35 + 0.45 * r2())).toFixed(3)})`; g.lineWidth = Math.min(ry * 0.9, 2.2 + 3.6 * r2());
        g.beginPath(); g.moveTo(cx - Math.cos(b) * l, cy - Math.sin(b) * l); g.lineTo(cx + Math.cos(b) * l, cy + Math.sin(b) * l); g.stroke();
      }
    };
    // the shadow a thing throws on the ground, away from the light
    const cast = (x, y, rx, ry, far = 0) => soft(f, x - sx * rx * 0.55, y, rx, ry, '16,30,26', 0.8 * (1 - 0.8 * far));
    // a stone: its shadow beside it, its body in shade, and the light on its top
    const stone = (x, y, rx, ry, col, far = 0) => {
      soft(f, x - sx * rx * 0.9, y + ry * 0.5, rx * 1.5, ry * 0.9, '44,38,24', 0.6 * (1 - 0.6 * far));
      oval(x, y, rx, ry, shaded(col, far));
      oval(x + sx * rx * 0.2, y - ry * 0.22, rx * 0.78, ry * 0.7, col);
      if (rx > 3.5) oval(x + sx * rx * 0.34, y - ry * 0.4, rx * 0.42, ry * 0.34, sunlit(col));
    };
    // ripples the water left in sand, as short pale and dark marks of the brush, inside the box given
    const ripples = (n, x0, y0, w, h) => {
      f.lineWidth = 2.2; f.lineCap = 'round';
      for (let i = 0; i < n; i++) {
        const x = x0 + w * rnd() * 0.8, y = y0 + h * rnd(), l = w * (0.03 + 0.07 * rnd());
        f.strokeStyle = rnd() < 0.5 ? 'rgba(150,126,80,0.35)' : 'rgba(244,236,206,0.45)';
        f.beginPath(); f.moveTo(x, y); f.quadraticCurveTo(x + l / 2, y + 3 * (rnd() - 0.5), x + l, y + 1.5 * (rnd() - 0.5)); f.stroke();
      }
    };
    const SKY = o.drift || o.storm !== undefined ? ctx.layer() : null;
    units(out, ctx);
    for (const L of [SKY, THINGS]) if (L) units(L.g, ctx);
    if (flip) for (const g of [out, f, SKY && SKY.g, THINGS && THINGS.g]) if (g) { g.translate(U, 0); g.scale(-1, 1); }
    // a puff of cloud, on the picture, or three times over on the layer that wraps
    const puff = (x, ...a) => { if (!SKY) soft(out, x, ...a); else for (const dx of [-U, 0, U]) soft(SKY.g, x + dx, ...a); };
    const sky = out.createLinearGradient(0, 0, 0, hz);
    sky.addColorStop(0, PAS.skyTop); sky.addColorStop(0.45, PAS.skyMid); sky.addColorStop(0.8, PAS.skyLow); sky.addColorStop(1, PAS.glow);
    out.fillStyle = sky; out.fillRect(0, 0, U, hz + 4);
    // long bars of haze, thickest low in the sky, and small heaped clouds riding on them, each grey beneath
    const WHITE = '246,246,238';
    for (let i = 0; i < 28; i++) soft(out, U * rnd(), hz - 20 - 430 * rnd() ** 1.4, 160 + 380 * rnd(), 5 + 10 * rnd(), WHITE, 0.14 + 0.26 * rnd(), -0.02);
    for (let i = 0, n = 5 + Math.floor(rnd() * 4); i < n; i++) {
      const x = U * (0.38 + 0.6 * rnd()), y = hz - 120 - 320 * rnd(), w = 90 + 150 * rnd();
      puff(x, y + 10, w * 1.4, 10 + 8 * rnd(), WHITE, 0.55);
      for (let j = 0; j < 12; j++) {
        const u = rnd() - 0.5, r = 8 + 16 * rnd(), cx = x + u * w * 1.3, cy = y - 12 * rnd() * (1 - Math.abs(u) * 1.6);
        puff(cx - sx * r * 0.5, cy + r * 0.55, r * 1.4, r * 0.8, '128,156,166', 0.5);
        puff(cx, cy, r * 1.4, r, WHITE, 0.7);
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
    // a sunlit ridge across the middle distance
    const mid = x => 16 + 95 * Math.sin(Math.PI * ctx.clamp((x - U * 0.3) / (U * 0.62), 0, 1)) ** 0.8 * (0.75 + 0.25 * Math.sin(x / 140 + ph[2])) + 5 * Math.sin(x / 23 + ph[0]);
    range(mid, PAS.hill);
    f.save(); f.clip();
    f.strokeStyle = PAS.hillLit; f.lineWidth = 22; f.beginPath(); for (let x = 0; x <= U; x += 8) f.lineTo(x, hz + 6 - mid(x)); f.stroke();
    for (let i = 0; i < 14; i++) { const x = U * (0.32 + 0.6 * rnd()); soft(f, x, hz - mid(x) * (0.1 + 0.7 * rnd()), 24 + 70 * rnd(), 6 + 12 * rnd(), pick(['205,187,134', '222,214,160']), 0.45, 0.5 * (rnd() - 0.3)); }
    f.restore();
    range(mid, 'rgba(0,0,0,0)');
    faces(mid, 60, '230,226,166', '88,108,76', 2.2);
    // gullies run down the ridge, a road climbs it, and hedges cross its fields
    f.save(); range(mid, 'rgba(0,0,0,0)'); f.clip(); f.lineCap = 'round';
    for (let i = 0; i < 24; i++) {
      const x = U * (0.34 + 0.6 * rnd()), t = mid(x);
      f.strokeStyle = 'rgba(86,104,74,0.32)'; f.lineWidth = 0.7 + 0.8 * rnd();
      f.beginPath(); f.moveTo(x, hz - t * (0.5 + 0.35 * rnd())); f.quadraticCurveTo(x + 14 * (rnd() - 0.5), hz - t * 0.4, x - sx * (10 + 26 * rnd()), hz - t * (0.1 + 0.15 * rnd())); f.stroke();
    }
    const road = U * (0.45 + 0.3 * rnd());
    f.strokeStyle = 'rgba(238,228,188,0.6)'; f.lineWidth = 1.4;
    f.stroke(C(ctx, [0, 1, 2, 3, 4, 5].map(k => [road + (k % 2 ? 34 : -4) + k * 9, hz + 2 - mid(road) * 0.9 * k / 5]), false));
    for (let i = 0; i < 6; i++) {
      const x = U * (0.36 + 0.5 * rnd()), y = hz - mid(x) * (0.2 + 0.5 * rnd()), dy = 3 * (rnd() - 0.5);
      for (let k = 0, n = 5 + Math.floor(6 * rnd()); k < n; k++) oval(x + k * 7, y + k * dy, 3.5 + 2 * rnd(), 2.6, tone(PAS.green, 0.3 + 0.2 * rnd(), 0.75));
    }
    f.restore();
    // a village along its crest, small and pale, with a church tower among the roofs
    const wx = U * (0.5 + 0.2 * rnd());
    for (let i = 0; i < 9; i++) {
      const x = wx + i * 8 + 4 * rnd(), y = hz + 5 - mid(x), w = 5 + 3 * rnd(), h = 4 + 2 * rnd() + (i === 4 ? 9 : 0);
      f.fillStyle = Restyle.mix(PAS.wall, PAS.haze, 0.25); f.fillRect(x, y - h, w, h + 2);
      f.fillStyle = shaded(PAS.wall, 0.8); f.fillRect(sx < 0 ? x + w * 0.6 : x, y - h, w * 0.4, h + 2);
      fill(f, P(ctx, [[x - 1, y - h], [x + w / 2, y - h - (i === 4 ? 6 : 3)], [x + w + 1, y - h]]), Restyle.mix(PAS.tile, PAS.haze, 0.3));
    }
    for (let i = 0; i < 26; i++) { const x = U * (0.36 + 0.56 * rnd()); thicket(f, rnd, x, hz - 2 - 0.55 * mid(x) * rnd() ** 2, 8 + 22 * rnd(), 4 + 4 * rnd(), sx, 0.8); }
    // the far land as it stands now, before anything nearer is painted, for the rain to lose it in
    const FARL = o.storm !== undefined ? ctx.layer() : null;
    if (FARL) FARL.g.drawImage(LAND.c, 0, 0);
    // the river, pale as the sky until the mirror is laid on it
    const wat = out.createLinearGradient(0, hz, 0, 1080);
    wat.addColorStop(0, PAS.waterFar); wat.addColorStop(0.3, PAS.water); wat.addColorStop(1, PAS.waterDeep);
    out.fillStyle = wat; out.fillRect(0, hz, U, 1080 - hz);
    // sandbars across the shallows, each ragged at the edge, wet and dark along its foot, rippled, with stones and
    // scrub on it
    for (let i = 0; i < 6; i++) {
      const y = hz + 12 + i * i * 7 + 8 * rnd(), h = 6 + i * 4.4, w = U * (0.22 + 0.36 * rnd()), x0 = U * (0.36 + 0.5 * rnd()) - w / 2;
      const edge = ragged([[x0, y], [x0 + w * 0.3, y - h * 0.5], [x0 + w * 0.7, y - h * 0.4], [x0 + w, y], [x0 + w * 0.6, y + h * 0.6], [x0 + w * 0.25, y + h * 0.5], [x0, y]], 0.1, rnd, 3), bar = P(ctx, edge);
      f.save(); f.translate(0, h * 0.25); fill(f, bar, Restyle.mix(PAS.sand, PAS.sandDark, 0.6)); f.restore();
      const gr = f.createLinearGradient(0, y - h, 0, y + h);
      gr.addColorStop(0, PAS.sandPale); gr.addColorStop(1, PAS.sand);
      fill(f, bar, gr);
      f.save(); f.clip(bar);
      for (let j = 0; j < 5; j++) brushed(f, x0 + w * rnd(), y + h * (rnd() - 0.5), 20 + w * 0.12 * rnd(), 2 + h * 0.4 * rnd(), pick(['196,170,110', '236,226,188', '170,156,104']), 0.7);
      ripples(3 + 2 * i, x0, y - h * 0.5, w, h);
      // the end of the bar away from the light lies in shade
      brushed(f, x0 + w * (sx < 0 ? 0.86 : 0.14), y + h * 0.2, w * 0.3, h * 1.3, '120,100,62', 0.6 - 0.07 * (5 - i));
      f.restore();
      for (let j = 0; j < 3 + i; j++) stone(x0 + w * (0.1 + 0.8 * rnd()), y + h * 0.3 * (rnd() - 0.5), 1.5 + 0.6 * i * rnd(), 1 + 0.3 * i * rnd(), rnd() < 0.5 ? PAS.sandDark : PAS.rock, 0.7 - 0.12 * i);
      if (rnd() < 0.7) bush(x0 + w * (0.2 + 0.6 * rnd()), y - h * 0.5, 8 + 3 * i + 10 * rnd(), 3 + i, 0.8 - 0.1 * i);
    }
    // a bank of grass as a form: lit along its brow, turning into shade as it falls to the water at each of its feet,
    // given with how deep the shade lies there, and darkest in the near corners of the picture
    const model = (path, brow, feet) => {
      f.save(); f.clip(path);
      misty(f, ctx, 46, () => {
        f.lineJoin = 'round';
        f.strokeStyle = 'rgba(206,214,140,0.85)'; f.lineWidth = 230; f.stroke(P(ctx, brow, false));
        for (const [foot, depth] of feet) { f.strokeStyle = `rgba(26,46,38,${depth})`; f.lineWidth = 230; f.stroke(P(ctx, foot, false)); }
      });
      const dusk = f.createLinearGradient(0, fl - 60, 0, 1080);
      dusk.addColorStop(0, 'rgba(10,20,18,0)'); dusk.addColorStop(1, 'rgba(10,20,18,0.8)');
      f.fillStyle = dusk; f.fillRect(0, fl - 60, U, 1080);
      f.restore();
    };
    // bare earth and worn grass lying faintly over a bank, and tufts of grass standing in it, smaller further off
    const turf = (path, x0, x1, y0, y1, n) => {
      f.save(); f.clip(path); f.lineCap = 'round';
      for (let i = 0; i < n; i++) soft(f, x0 + (x1 - x0) * rnd(), y0 + (y1 - y0) * rnd(), 50 + 170 * rnd(), 12 + 34 * rnd(), pick(['196,204,150', '186,172,108', '120,150,100']), 0.15 + 0.2 * rnd(), 0.15 + 0.3 * rnd());
      for (let i = 0; i < n * 14; i++) {
        const x = x0 + (x1 - x0) * rnd(), y = y0 + (y1 - y0) * rnd(), s = Math.max(0.35, 0.5 + (y - hz) / 320);
        f.strokeStyle = rnd() < 0.55 ? 'rgba(58,90,60,0.45)' : 'rgba(194,204,130,0.5)'; f.lineWidth = 0.8 * s;
        for (let k = -1; k <= 1; k++) { f.beginPath(); f.moveTo(x + k * 1.2 * s, y); f.lineTo(x + (k * 2.6 - sx) * s, y - (3 + 4 * rnd()) * s); f.stroke(); }
      }
      f.restore();
    };
    // a shore worn bare: sand lying along it about wide across, in firm lobes that run together, its tones laid over
    // them in strokes, and a wet edge at the water
    const strand = (path, line, wide) => {
      f.save(); f.clip(path); f.lineJoin = 'round';
      const tones = [];
      for (const [x, y] of line) for (let i = 0; i < 2; i++) {
        const px = x + wide * (rnd() - 0.5), py = y + wide * 0.3 * (rnd() - 0.5), rx = wide * (0.5 + 0.7 * rnd()), ry = wide * (0.18 + 0.3 * rnd());
        const rgb = pick(['217,194,131', '217,194,131', '230,215,166', '186,166,112']), turn = 0.3 * (rnd() - 0.5);
        fill(f, lobe(px, py, rx, ry, turn), PAS.sand);
        tones.push([px, py, rx * 0.8, ry * 0.8, rgb, 0.5, turn]);
      }
      for (const tone of tones) brushed(f, ...tone);
      f.strokeStyle = 'rgba(150,130,84,0.7)'; f.lineWidth = 5; f.stroke(P(ctx, line, false));
      f.restore();
    };
    // the far bank: a grassy slope climbing out of the frame, bushes thick down its crest, rocks at its foot and
    // trees at the edge
    const crest = ragged([[U + 20, hz - 150], [U * 0.93, hz - 60], [U * 0.84, hz + 30], [U * 0.74, hz + 110], [U * 0.66, hz + 150]], 0.1, rnd, 2);
    const foot = ragged([[U * 0.66, hz + 150], [U * 0.7, hz + 200], [U * 0.84, fl - 10], [U * 0.9, 1100]], 0.14, rnd, 3);
    const rb = P(ctx, [...crest, ...foot, [U + 20, 1100]]);
    fill(f, rb, PAS.grass);
    model(rb, crest, [[foot, 0.8]]);
    turf(rb, U * 0.66, U, hz, 1080, 10);
    strand(rb, foot, 60);
    for (let i = 0; i < 5; i++) { const [x, y] = foot[5 + Math.floor(rnd() * 14)], w = 18 + 30 * rnd(); rock(x + 24 + 50 * rnd(), y - 2 - 18 * rnd(), w, w * 0.5, rnd() < 0.6 ? -1 : 1); }
    for (let i = 0; i < 22; i++) {
      const u = i / 21, [x, y] = crest[Math.round(u * (crest.length - 1))];
      bush(x - 6 + 30 * (rnd() - 0.5), y + 4 + 10 * rnd(), (70 - 46 * u) * (0.6 + 0.6 * rnd()), (48 - 32 * u) * (0.6 + 0.6 * rnd()));
    }
    for (const [x, y, r] of [[U * 0.985, hz - 300, 120], [U * 0.955, hz - 210, 100], [U * 1.0, hz - 170, 110]]) clump(tg, rnd, x, y, r, r * 0.62, sx, PAS.green);
    // a ledge of rock broken into slabs in the shallows under the far bank, the largest nearest us, and loose stones
    const bxr = U * 0.67, byr = fl + 122;
    for (let i = 0, n = 3 + Math.floor(rnd() * 2), x = bxr + 104; i < n; i++) {
      const w = 96 - i * 14 + 36 * rnd();
      rock(x + w / 2, byr - 4 - 10 * rnd() - i * 3, w, w * (0.4 + 0.3 * rnd()), rnd() < 0.6 ? -1 : 1);
      x += w * (0.62 + 0.3 * rnd());
    }
    rock(bxr, byr + 8, 190 + 40 * rnd(), 92 + 20 * rnd(), -1);
    for (let i = 0; i < 6; i++) { const w = 14 + 22 * rnd(); rock(bxr - 60 + 420 * rnd(), byr + 16 + 22 * rnd(), w, w * (0.45 + 0.25 * rnd()), rnd() < 0.5 ? -1 : 1); }
    // the near bank: the fortress hill falling to a sandy shore, and a spit run out under the figure, or stopping
    // short of one who wades
    const sp = fx - (o.wade ? 300 : 0);
    const shore = ragged([[U * 0.455, hz + 62], [U * 0.43, hz + 120], [sp - 70, fl - 78], [sp + 150, fl - 46], [sp + 235, fl + 6], [sp + 170, fl + 74], [sp - 60, fl + 118], [sp - 330, 1100]], 0.1, rnd, 3);
    const hillTop = [[-20, hz - 150], [U * 0.1, hz - 168], [U * 0.2, hz - 120], [U * 0.3, hz - 40], [U * 0.4, hz + 30], [U * 0.455, hz + 62]];
    // how high the hill's skyline stands at x
    const ground = x => {
      let i = 0;
      while (i < hillTop.length - 2 && x > hillTop[i + 1][0]) i++;
      const [ax, ay] = hillTop[i], [bx, by] = hillTop[i + 1];
      return ay + (by - ay) * ctx.clamp((x - ax) / (bx - ax), 0, 1);
    };
    const brow = ragged(hillTop, 0.05, rnd, 2), lb = P(ctx, [...brow, ...shore, [-20, 1100]]);
    // the fortress stands behind the brow of the hill, which hides its foot
    const kx = U * (0.02 + 0.03 * rnd());
    pasFort(f, ctx, rnd, sx, kx, ground);
    fill(f, lb, PAS.grass);
    // the turf falls into the same shade as the far bank's, and the low shore below the spit into less
    model(lb, brow, [[shore.slice(0, 18), 0.8], [shore.slice(48), 0.4]]);
    turf(lb, 0, U * 0.5, hz - 150, 1080, 18);
    strand(lb, shore, 120);
    // its garden wall crosses the slope below it, and a path runs down from the gate to the shore
    const gate = pasGarden(f, ctx, rnd, sx, kx - 14, kx + 456, x => ground(x) + 46);
    const way = [gate, [gate[0] + 60, gate[1] + 64], [gate[0] + 10, gate[1] + 150], [sp - 150, fl - 120], [sp - 60, fl - 60]];
    // the path as points a few px apart, from the gate down to the shore
    const half = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], path = [];
    for (let i = 1, from = way[0]; i < way.length - 1; i++) {
      const to = half(way[i], way[i + 1]);
      for (let k = 0; k < 16; k++) { const u = k / 16; path.push([0, 1].map(c => (1 - u) ** 2 * from[c] + 2 * u * (1 - u) * way[i][c] + u * u * to[c])); }
      from = to;
    }
    path.push(way[way.length - 1]);
    f.save(); f.clip(lb);
    // it is trodden earth, laid in short strokes along its way, and narrower the further up the hill it has gone
    f.lineCap = 'round';
    path.forEach(([x, y], i) => {
      const u = i / (path.length - 1), w = 3.5 + 11 * u * u, a = Math.atan2(path[Math.min(path.length - 1, i + 1)][1] - path[Math.max(0, i - 1)][1], path[Math.min(path.length - 1, i + 1)][0] - path[Math.max(0, i - 1)][0]);
      for (let k = 0; k < 2; k++) {
        const off = (r2() - 0.5) * w * 0.7, l = w * (0.5 + 0.8 * r2()), cx = x - Math.sin(a) * off, cy = y + Math.cos(a) * off;
        f.strokeStyle = `rgba(${r2() < 0.6 ? '212,198,146' : '186,168,116'},${(0.3 + 0.3 * r2()).toFixed(3)})`; f.lineWidth = w * (0.25 + 0.3 * r2());
        f.beginPath(); f.moveTo(cx - Math.cos(a) * l, cy - Math.sin(a) * l); f.lineTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l); f.stroke();
      }
    });
    // The sand of the spit. Inland its edge wanders in and out as a beach's does, under a dark lip of turf, with
    // tongues of sand run up into the grass and tufts of grass standing out on the sand.
    const inland = [[sp - 40, fl - 104], [sp - 120, fl - 70], [sp - 172, fl - 30], [sp - 150, fl + 12], [sp - 204, fl + 50], [sp - 180, fl + 92], [sp - 250, fl + 126], [sp - 296, fl + 170], [sp - 330, 1110]].map(([x, y]) => [x + 40 * (r2() - 0.5), y + 14 * (r2() - 0.5)]);
    const sands = [C(ctx, [...inland, [sp + 340, 1140], [sp + 340, fl - 80]])];
    for (const [x, y] of inland.slice(0, -2)) if (r2() < 0.6) sands.push(lobe(x + 4 - 14 * r2(), y + 12 * (r2() - 0.5), 18 + 26 * r2(), 7 + 8 * r2(), 0.4 * (r2() - 0.5)));
    f.strokeStyle = 'rgba(46,58,38,0.3)'; f.lineWidth = 3; f.lineJoin = 'round';
    for (const p of sands) f.stroke(p);
    for (const p of sands) fill(f, p, PAS.sand);
    const BLADES = ['#2c4838', '#44663d', '#6d8843'];
    for (let i = 0; i < 46; i++) {
      const [ex, ey] = inland[Math.floor(r2() * (inland.length - 1))], x = ex + 20 - 30 * r2() + 90 * r2() ** 2, y = ey + 60 * (r2() - 0.5), z = 0.8 + (y - hz) / 380;
      for (let k = 0, n = 4 + Math.floor(3 * r2()); k < n; k++) {
        const a = -Math.PI / 2 + (k - (n - 1) / 2) * 0.32 + 0.2 * (r2() - 0.5), l = (6 + 7 * r2()) * z, x0 = x + (k - n / 2) * 1.2 * z;
        f.strokeStyle = BLADES[Math.floor(r2() * 3)]; f.lineWidth = 1.5 * z;
        f.beginPath(); f.moveTo(x0, y); f.quadraticCurveTo(x0 + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.6, x0 + Math.cos(a) * l - sx * 2 * z, y + Math.sin(a) * l); f.stroke();
      }
    }
    // its tones, paler at its middle, and the side away from the light in shade, then ripples and stones on the
    // sand, and a stick of driftwood
    brushed(f, sp - 20, fl - 10, 200, 46, '236,222,176', 0.5, 0.06);
    for (let i = 0; i < 12; i++) brushed(f, sp + 40 + 420 * (rnd() - 0.6), fl + 16 + 150 * (rnd() - 0.5), 30 + 60 * rnd(), 5 + 12 * rnd(), pick(['196,170,110', '236,226,188', '170,156,104']), 0.6, 0.1);
    brushed(f, sp + 40 - sx * 150, fl + 44, 170, 60, '120,100,62', 0.45, 0.1);
    ripples(22, sp - 200, fl - 50, 420, 140);
    for (let i = 0; i < 26; i++) { const a = rnd() * TAU, q = Math.sqrt(rnd()); stone(sp + 40 + Math.cos(a) * 240 * q, fl + 30 + Math.sin(a) * 80 * q, 3 + 8 * rnd() ** 2, 2 + 3 * rnd(), rnd() < 0.5 ? PAS.rock : PAS.sandDark); }
    const wd = [sp - 190 - 50 * rnd(), fl + 46];
    f.lineCap = 'round'; f.strokeStyle = PAS.trunk; f.lineWidth = 3.4;
    f.beginPath(); f.moveTo(...wd); f.lineTo(wd[0] + 48, wd[1] - 7); f.moveTo(wd[0] + 26, wd[1] - 4); f.lineTo(wd[0] + 38, wd[1] - 14); f.stroke();
    f.strokeStyle = PAS.bark; f.lineWidth = 1; f.beginPath(); f.moveTo(wd[0], wd[1] - 1.2); f.lineTo(wd[0] + 48, wd[1] - 8.2); f.stroke();
    f.restore();
    for (let i = 0; i < 4; i++) { const [x, y] = shore[4 + Math.floor(rnd() * 12)], w = 16 + 26 * rnd(); rock(x - 30 - 50 * rnd(), y - 8 - 18 * rnd(), w, w * 0.5, rnd() < 0.6 ? -1 : 1); }
    for (let i = 0; i < 7; i++) { const [x, y] = shore[rnd() < 0.5 ? Math.floor(rnd() * 14) : 44 + Math.floor(rnd() * 12)]; bush(x - 90 - 60 * rnd(), y - 6 - 30 * rnd(), 14 + 24 * rnd(), 6 + 7 * rnd(), 0.35); }
    // bushes along the brow before the fortress, and small trees standing in front of it
    for (let i = 0; i < 6; i++) { const x = kx - 20 + 470 * rnd(); bush(x, ground(x) + 14 + 14 * rnd(), 22 + 30 * rnd(), 10 + 12 * rnd()); }
    for (const [dx, r] of [[124, 38], [300, 30], [-26, 42], [452, 44]]) {
      const x = kx + dx, y = ground(x) - r * 0.35;
      cast(x, ground(x) + 14, r * 1.3, r * 0.3, 0.2);
      tg.strokeStyle = PAS.trunk; tg.lineWidth = 3.5; tg.beginPath(); tg.moveTo(x, ground(x) + 14); tg.lineTo(x + 2, y); tg.stroke();
      clump(tg, rnd, x, y, r, r * 0.7, sx, PAS.green);
    }
    // the tree, bushes in its shade, and dark growth in the near corner
    const tx = U * (0.3 + 0.07 * rnd()), tb = hz + 76;
    cast(tx - sx * 20, tb + 16, 340, 40);
    for (let i = 0; i < 5; i++) bush(tx - sx * (40 + 150 * rnd()), tb - 16 - 30 * rnd(), 40 + 50 * rnd(), 18 + 20 * rnd());
    // the tree is painted on a layer of its own, so the river can mirror it about its foot
    const TREE = ctx.layer();
    units(TREE.g, ctx);
    if (flip) { TREE.g.translate(U, 0); TREE.g.scale(-1, 1); }
    tallTree(TREE.g, rnd, tx, tb, tb - 110 - 40 * rnd(), sx);
    TREE.g.restore();
    for (const [x, y, rx, ry] of [[U * 0.045, fl + 20, 150, 100], [U * 0.15, fl + 150, 130, 60], [U * 0.02, fl - 90, 90, 50]]) { bush(x, y, rx, ry); clump(tg, rnd, x, y - ry * 0.4, rx * 0.8, ry * 0.6, sx, PAS.green); }
    f.restore();
    // An overcast for when the weather turns: a grey deck with darker and paler masses of cloud in it, which wraps.
    // It has its own run of chance.
    let DECK = null;
    if (o.storm !== undefined) {
      DECK = ctx.layer();
      const d = DECK.g, r3 = Restyle.rng((o.seed || 1) * 13 + 99), gr = d.createLinearGradient(0, 0, 0, hz);
      units(d, ctx);
      gr.addColorStop(0, '#55636e'); gr.addColorStop(0.7, '#8c989e'); gr.addColorStop(1, '#b2bbbd');
      d.fillStyle = gr; d.fillRect(0, 0, U, hz + 8);
      for (let i = 0; i < 80; i++) {
        const x = U * r3(), y = hz * 0.95 * r3() ** 1.3, w = 160 + 420 * r3(), h = (26 + 60 * r3()) * (1 - 0.6 * y / hz), rgb = r3() < 0.6 ? '62,72,82' : '172,182,188', a = 0.22 + 0.3 * r3();
        for (const dx of [-U, 0, U]) soft(d, x + dx, y, w, h, rgb, a);
      }
      d.restore();
    }
    // ripples that catch the light, for the finished water
    const glints = [];
    for (let i = 0; i < 30; i++) {
      const x = U * rnd(), y = hz + 60 + (1010 - hz) * rnd() ** 0.7, l = (16 + 70 * rnd()) * (0.4 + (y - hz) / 440);
      glints.push([x, y, l, 0.25 + 0.3 * rnd(), 0.8 + 0.8 * rnd(), rnd() - 0.5]);
    }
    for (const L of [SKY, THINGS]) if (L) L.g.restore();
    out.restore();
    // where the far land still shows, with no nearer ground painted over it, as a sheet of the rain's grey
    if (FARL) {
      const rows = Math.round((hz + 10) * ctx.S), A = f.getImageData(0, 0, ctx.W, rows).data, img = FARL.g.getImageData(0, 0, ctx.W, rows), B = img.data;
      for (let i = 0; i < B.length; i += 4) {
        if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) >= 6) B[i + 3] = 0;
        [B[i], B[i + 1], B[i + 2]] = PAS_MIST;
      }
      FARL.g.clearRect(0, 0, ctx.W, ctx.H); FARL.g.putImageData(img, 0, 0);
    }
    return { sky: OUT.c, land: LAND.c, things: THINGS && THINGS.c, list, tree: TREE.c, treeAt: [tx, tb], glints, clouds: SKY && SKY.c, deck: DECK && DECK.c, far: FARL && FARL.c, flip, U,
      path: path.map(([x, y]) => [(flip ? U - x : x) * ctx.S, y * ctx.S]) };
  }
  // how many px, at 1080p, a centimetre is for a thing standing on the river's plane at height y in the picture
  const pasPerCm = y => 1.18 * Math.max(0, y - PAS_HZ) / 318.6;
  // the grey that rain loses far things in
  const PAS_MIST = [148, 160, 166];
  // How far each place in the frame is from the river as it lies before any flood, in px, 0 in the river itself, by
  // two sweeps. D is the ground's pixels. It is found once for a scene and kept, with vx, where the river is lost at
  // the horizon, and head, where it comes into the picture: the end of its far water on the side away from the tree.
  function pasShore(P, ctx, D) {
    if (P.dist) return P.dist;
    const { W, H, S } = ctx, top = Math.round(PAS_HZ * S), dist = new Float32Array(W * H), tx = (P.flip ? P.U - P.treeAt[0] : P.treeAt[0]) * S;
    if (!D) D = P.land.getContext('2d').getImageData(0, 0, W, H).data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; dist[i] = y > top && D[i * 4 + 3] <= 235 ? 0 : 1e6; }
    for (let y = 1; y < H; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; dist[i] = Math.min(dist[i], dist[i - 1] + 1, dist[i - W] + 1, dist[i - W - 1] + 1.414, dist[i - W + 1] + 1.414); }
    for (let y = H - 2; y >= 0; y--) for (let x = W - 2; x > 0; x--) { const i = y * W + x; dist[i] = Math.min(dist[i], dist[i + 1] + 1, dist[i + W] + 1, dist[i + W + 1] + 1.414, dist[i + W - 1] + 1.414); }
    let sum = 0, n = 0, head = null;
    for (let y = top + Math.round(3 * S); y < top + Math.round(16 * S); y++) for (let x = 0; x < W; x++) if (dist[y * W + x] === 0) {
      sum += x; n++;
      if (!head || Math.abs(x - tx) > Math.abs(head[0] - tx)) head = [x, y];
    }
    P.vx = n ? sum / n : W / 2; P.head = head || [W / 2, top + 8 * S];
    return (P.dist = dist);
  }
  // how many px, at 1080p, a flood wave covers for each unit of the river's flow, d px below the horizon: more the
  // nearer it comes
  const pasPace = d => (Math.max(0, d) + 120) ** 0.6;
  // How far down the river each place in the frame lies, as its flood runs: 0 in its far water under the horizon,
  // and more the longer a wave takes to come there from it, through the river's channels, round its sandbars and
  // into its pools. A wave runs quickest down the middle of a channel and drags along the banks, so its front bows
  // the way the river runs. It crosses low ground more slowly, the higher the river must rise to drown it, and
  // ground no flood drowns hardly at all. Solved once for a scene on a grid of cells, as a front that marches out
  // from the far water, and kept.
  function pasFlow(P, ctx) {
    if (P.flow) return P.flow;
    const { W, H, S } = ctx, top = Math.round(PAS_HZ * S), dist = pasShore(P, ctx), C = Math.max(2, Math.round(4 * S)), gw = Math.ceil(W / C), gh = Math.ceil((H - top) / C), n = gw * gh;
    const cost = new Float32Array(n), T = new Float32Array(n).fill(Infinity), state = new Uint8Array(n), px = cx => Math.min(W - 1, cx * C + (C >> 1)), py = cy => Math.min(H - 1, top + cy * C + (C >> 1));
    // how far each cell of water is from the nearest ground, in cells, by two sweeps
    const slow = new Float32Array(n), clear = new Float32Array(n);
    for (let cy = 0; cy < gh; cy++) for (let cx = 0; cx < gw; cx++) clear[cy * gw + cx] = dist[py(cy) * W + px(cx)] <= 0 ? 1e6 : 0;
    const near = (i, cx, cy, s) => {
      if (cx - s >= 0 && cx - s < gw) clear[i] = Math.min(clear[i], clear[i - s] + 1);
      if (cy - s < 0 || cy - s >= gh) return;
      clear[i] = Math.min(clear[i], clear[i - s * gw] + 1);
      for (const dx of [-1, 1]) if (cx + dx >= 0 && cx + dx < gw) clear[i] = Math.min(clear[i], clear[i - s * gw + dx] + 1.414);
    };
    for (let cy = 0; cy < gh; cy++) for (let cx = 0; cx < gw; cx++) near(cy * gw + cx, cx, cy, 1);
    for (let cy = gh - 1; cy >= 0; cy--) for (let cx = gw - 1; cx >= 0; cx--) near(cy * gw + cx, cx, cy, -1);
    // A cell of water costs more to cross near a bank, by how far off the bank is for a thing of its size there. A
    // cell of ground costs more the more cm the river must rise to drown it.
    for (let cy = 0; cy < gh; cy++) for (let cx = 0; cx < gw; cx++) {
      const y = py(cy), d = dist[y * W + px(cx)], q = 1.5 * pasPerCm(y / S) * S, i = cy * gw + cx;
      const need = d <= 0 ? 0 : q > 0 ? d / q : 1e6;
      slow[i] = d <= 0 ? 1 + 0.4 * Math.exp(-clear[i] * C / (0.14 * (y - top) + 5 * S)) : need < 300 ? 1.15 + need / 320 : 12;
      cost[i] = slow[i] * (C / S) / pasPace((y - top) / S);
    }
    const heap = [], swap = (a, b) => { const v = heap[a]; heap[a] = heap[b]; heap[b] = v; };
    const push = e => { heap.push(e); for (let k = heap.length - 1; k > 0;) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; swap(p, k); k = p; } };
    const pop = () => {
      const first = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (let k = 0; ;) { const a = 2 * k + 1, b = a + 1; let m = k; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === k) break; swap(m, k); k = m; }
      }
      return first;
    };
    // when the front reaches a cell, from the cells beside it that it has already passed
    const arrive = (i, cx, cy) => {
      let a = Infinity, b = Infinity;
      if (cx > 0 && state[i - 1] === 2) a = T[i - 1];
      if (cx < gw - 1 && state[i + 1] === 2) a = Math.min(a, T[i + 1]);
      if (cy > 0 && state[i - gw] === 2) b = T[i - gw];
      if (cy < gh - 1 && state[i + gw] === 2) b = Math.min(b, T[i + gw]);
      const c = cost[i];
      return Math.abs(a - b) >= c ? Math.min(a, b) + c : (a + b + Math.sqrt(2 * c * c - (a - b) ** 2)) / 2;
    };
    let any = false;
    for (let cy = 0; cy < gh && py(cy) <= top + 16 * S; cy++) for (let cx = 0; cx < gw; cx++) if (dist[py(cy) * W + px(cx)] === 0) { const i = cy * gw + cx; T[i] = 0; push([0, i]); any = true; }
    if (!any) { const i = clampInt(Math.floor(P.head[0] / C), 0, gw - 1); T[i] = 0; push([0, i]); }
    let last = 0;
    while (heap.length) {
      const [t, i] = pop();
      if (state[i] === 2) continue;
      state[i] = 2;
      // the last of the river and its low ground that the front comes to
      if (slow[i] < 2.2) last = t;
      const cx = i % gw, cy = Math.floor(i / gw);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const nx = cx + dx, ny = cy + dy, j = ny * gw + nx;
        if (nx < 0 || nx >= gw || ny < 0 || ny >= gh || state[j] === 2) continue;
        const to = arrive(j, nx, ny);
        if (to < T[j]) { T[j] = to; push([to, j]); }
      }
    }
    // every place in the frame, between the cells
    const flow = new Float32Array(W * H).fill(1e9);
    for (let y = top + 1; y < H; y++) {
      const gy = Math.min(gh - 1.001, Math.max(0, (y - top - C / 2) / C)), iy = Math.floor(gy), v = gy - iy;
      for (let x = 0; x < W; x++) {
        const gx = Math.min(gw - 1.001, Math.max(0, (x - C / 2) / C)), ix = Math.floor(gx), u = gx - ix, i = iy * gw + ix;
        flow[y * W + x] = (T[i] * (1 - u) + T[i + 1] * u) * (1 - v) + (T[i + gw] * (1 - u) + T[i + gw + 1] * u) * v;
      }
    }
    P.grid = { T, gw, gh, C, px, py }; P.end = last;
    return (P.flow = flow);
  }
  const clampInt = (v, a, b) => Math.min(b, Math.max(a, v));
  // The river's level over the picture, in cm above where it lay: rise everywhere, and more under and behind each
  // wave that is coming down it. A wave is [reach, cm, seed, lift]. Its front has come that far down the river's
  // flow, its crest stands cm over the water ahead of it, and the river behind it is left lift cm higher, which is cm
  // unless given. Returns the waves, flat when there are none, max, the highest level there is, and at(x, y), the
  // level at a place.
  function pasLevel(P, rise, waves, ctx) {
    const { W, H, S } = ctx, top = Math.round(PAS_HZ * S), list = (waves || []).filter(w => w[0] > 0 && w[1] > 0).map(([reach, cm, seed = 1, lift = cm]) => ({ reach, cm, seed, lift }));
    if (!list.length) return { base: rise, flat: true, max: rise, at: () => rise, waves: list };
    // by rows: how many px a unit of flow is, and how many px long a wave's face is for each cm of its height
    const flow = pasFlow(P, ctx), pace = new Float32Array(H), face = new Float32Array(H);
    for (let y = top; y < H; y++) { pace[y] = pasPace((y - top) / S) * S; face[y] = 0.35 * pasPerCm(y / S) * S; }
    // across a wave from its foot: up its face to the crest, then down its back to the level it leaves
    const ease = v => v * v * (3 - 2 * v), prof = (v, w) => v < 1 ? w.cm * ease(v) : v < 4 ? w.cm + (w.lift - w.cm) * ease((v - 1) / 3) : w.lift;
    const at = (x, y) => {
      let cm = rise;
      const t = flow[y * W + x];
      for (const w of list) if (w.reach > t) cm += prof((w.reach - t) * pace[y] / Math.max(1.5 * S, w.cm * face[y]), w);
      return cm;
    };
    return { base: rise, flat: false, max: rise + list.reduce((sum, w) => sum + Math.max(w.cm, w.lift), 0), at, waves: list };
  }
  // The river risen to the level lv. G is the ground and T what stands on it, both as layers at the frame's size.
  // Ground goes under as far from the river as the water reaches up its banks, further for ground nearer to us, and
  // with it the sandbars, the beach and all that lies on them. Its edge is a margin of shallows over dark, wet ground.
  // What stands on flooded ground is cut off at the waterline where it stands, by the depth there. Returns tree, how
  // many px at 1080p of the tall tree's foot are under, and deep, which gives the depth of the water in cm at a place
  // in the frame.
  function pasFlood(G, T, P, lv, ctx) {
    const { W, H, S } = ctx, top = Math.round(PAS_HZ * S), img = G.g.getImageData(0, 0, W, H), D = img.data, dist = pasShore(P, ctx, D);
    const reach = (y, cm) => 1.5 * cm * pasPerCm(y / S) * S, WET = 9 * S;
    for (let y = top + 1; y < H; y++) {
      const most = reach(y, lv.max);
      for (let x = 0; x < W; x++) {
        const i = y * W + x, d = dist[i];
        if (d <= 0 || d > most + WET) continue;
        const r = lv.flat ? most : reach(y, lv.at(x, y));
        if (d > r + WET) continue;
        // the ground just above the water is wet and dark, and just under it, it shows through the shallows
        const j = i * 4, dark = d < r ? 0.5 : 0.6 + 0.4 * (d - r) / WET, band = Math.min(44 * S, Math.max(5 * S, 0.24 * r));
        D[j] *= dark; D[j + 1] *= dark * 1.04; D[j + 2] *= dark * 1.06;
        if (d < r) D[j + 3] = Math.min(D[j + 3], d > r - band ? 175 * ((d - r + band) / band) ** 1.5 : 0);
      }
    }
    G.g.putImageData(img, 0, 0);
    // how many cm of water stand over the ground at a place in the frame, in px
    const deep = (x, y) => {
      const px = Math.round(x), py = Math.min(H - 1, Math.round(y));
      if (px < 0 || px >= W || py <= top) return 0;
      const cm = lv.flat ? lv.base : lv.at(px, py), d = dist[py * W + px], r = reach(py, cm);
      return d < r ? cm * (1 - d / r) : 0;
    };
    // how many px, at 1080p, of a thing standing at a place in the scene are under water
    const sunk = (x, y) => deep((P.flip ? P.U - x : x) * S, y * S) * pasPerCm(Math.min(H - 1, y * S) / S);
    for (const [x0, x1, yb] of P.list) {
      const under = sunk((x0 + x1) / 2, yb);
      if (under > 0.5) T.g.clearRect((P.flip ? P.U - x1 : x0) * S, (yb - under) * S, (x1 - x0) * S, (under + 80) * S);
    }
    return { tree: sunk(P.treeAt[0], P.treeAt[1]), deep };
  }
  // Where a wave's front lies: the line down the river that the flow has reached, as runs of points a cell apart.
  // It bends as the river does, runs ahead down the channels and hangs back over the shallows.
  function pasFront(P, reach) {
    const { T, gw, gh, px, py } = P.grid, nodes = new Map();
    // the front crosses a side of a square of cells between the two that it lies between
    const node = (i, j, id) => {
      let n = nodes.get(id);
      if (!n) { const u = (reach - T[i]) / (T[j] - T[i]); n = { p: [px(i % gw) + (px(j % gw) - px(i % gw)) * u, py(Math.floor(i / gw)) + (py(Math.floor(j / gw)) - py(Math.floor(i / gw))) * u], to: [], used: false }; nodes.set(id, n); }
      return n;
    };
    for (let cy = 0; cy < gh - 1; cy++) for (let cx = 0; cx < gw - 1; cx++) {
      const a = cy * gw + cx, b = a + 1, c = b + gw, d = a + gw, ia = T[a] < reach, ib = T[b] < reach, ic = T[c] < reach, id = T[d] < reach;
      if (ia === ib && ib === ic && ic === id) continue;
      const cut = [];
      if (ia !== ib) cut.push(node(a, b, 2 * a)); if (ib !== ic) cut.push(node(b, c, 2 * b + 1)); if (id !== ic) cut.push(node(d, c, 2 * d)); if (ia !== id) cut.push(node(a, d, 2 * a + 1));
      // a square the front crosses twice is joined the way its middle lies
      const pairs = cut.length === 4 ? ((T[a] + T[b] + T[c] + T[d]) / 4 < reach === ia ? [[0, 1], [2, 3]] : [[0, 3], [1, 2]]) : [[0, 1]];
      for (const [m, n] of pairs) { cut[m].to.push(cut[n]); cut[n].to.push(cut[m]); }
    }
    const runs = [], walk = from => {
      const run = [from.p];
      from.used = true;
      for (let at = from; ;) { const next = at.to.find(n => !n.used); if (!next) break; next.used = true; run.push(next.p); at = next; }
      if (run.length > 3) runs.push(run);
    };
    for (const n of nodes.values()) if (!n.used && n.to.length === 1) walk(n);
    for (const n of nodes.values()) if (!n.used) walk(n);
    return runs;
  }
  // The waves coming down the river, each painted along its front. A wave is a roll of water: a dark face, a pale
  // crest, and a line of shadow at its foot. A small one is a swell, with a thin cap of foam where it is steepest.
  // A big one breaks: foam along its crest spills down the face, spray is thrown up, and streaks of foam are left on
  // the river behind it. It stands as high as the water behind it is deep, so it dies
  // away toward a shelving bank, and its height swells and falls along it. Where it runs toward us its face shows,
  // and where it runs across the picture it is seen from the side, its crest set back along the way it came. It is
  // painted from the far end to the near, and what stands nearer than a stretch of it hides that stretch. T is what
  // stands on the ground. Returns the layer.
  function pasSurf(P, lv, T, ctx) {
    const { W, H, S, clamp } = ctx, top = Math.round(PAS_HZ * S), L = ctx.layer(), g = L.g, dist = P.dist, flow = P.flow, C = P.grid.C;
    const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7 + 74.7) * 43758.5453; return v - Math.floor(v); };
    // a value that wanders smoothly from 0 to 1 along a and b
    const wander = (a, b) => {
      const ia = Math.floor(a), ib = Math.floor(b), u = a - ia, v = b - ib, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
      return (hash(ia, ib) * (1 - su) + hash(ia + 1, ib) * su) * (1 - sv) + (hash(ia, ib + 1) * (1 - su) + hash(ia + 1, ib + 1) * su) * sv;
    };
    // The face's tone from its foot, 0, to its crest, 1. It is a grey, as storm water is: the post would break a
    // green into leaves and blend a blue as it does the sky.
    const TONES = [[0, 54, 62, 66], [0.4, 68, 78, 82], [0.75, 92, 102, 106], [1, 118, 128, 132]];
    const tone = v => {
      let i = 1;
      while (i < TONES.length - 1 && v > TONES[i][0]) i++;
      const a = TONES[i - 1], b = TONES[i], u = clamp((v - a[0]) / (b[0] - a[0]), 0, 1);
      return [1, 2, 3].map(k => Math.round(a[k] + (b[k] - a[k]) * u));
    };
    const dabAt = (x, y, rx, ry, col) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); };
    const flowAt = (x, y) => flow[clamp(Math.round(y), top + 1, H - 1) * W + clamp(Math.round(x), 0, W - 1)];
    // every stretch of every wave, and what it takes to paint it
    const parts = [];
    for (const w of lv.waves) {
      // the level behind this wave, and how deep the water stands over a place once it has passed
      const behind = lv.base + lv.waves.reduce((sum, v) => sum + (v.reach > w.reach ? v.lift : 0), 0) + Math.max(w.cm, w.lift);
      const under = (x, y) => {
        const px = clamp(Math.round(x), 0, W - 1), py = clamp(Math.round(y), 0, H - 1), d = dist[py * W + px], r = 1.5 * behind * pasPerCm(py / S) * S;
        return d <= 0 ? 1e3 : d < r ? behind * (1 - d / r) : 0;
      };
      for (let run of pasFront(P, w.reach)) {
        // the corners the cells leave are rounded off
        for (let pass = 0; pass < 2; pass++) run = run.map((p, i) => (i && i < run.length - 1 ? [(run[i - 1][0] + 2 * p[0] + run[i + 1][0]) / 4, (run[i - 1][1] + 2 * p[1] + run[i + 1][1]) / 4] : p));
        const N = run.length, TP = new Float32Array(N), HP = new Float32Array(N), SP = new Float32Array(N), CR = [], big = clamp((w.cm - 10) / 26, 0.22, 1);
        for (let k = 0; k < N; k++) TP[k] = Math.min(1, under(run[k][0], run[k][1]) / (0.7 * w.cm));
        // it dies away toward each end of a stretch of water over about its own height
        let A = TP.slice(), tallest = 0;
        for (let k = 0; k < N; k++) { const R = Math.max(3, Math.round(1.2 * w.cm * pasPerCm(run[k][1] / S) * S / C)); let low = 1; for (let j = Math.max(0, k - R); j <= Math.min(N - 1, k + R); j++) low = Math.min(low, A[j]); TP[k] = low; }
        A = TP.slice();
        for (let k = 0; k < N; k++) { const R = Math.max(3, Math.round(1.2 * w.cm * pasPerCm(run[k][1] / S) * S / C)); let sum = 0, n = 0; for (let j = Math.max(0, k - R); j <= Math.min(N - 1, k + R); j++) { sum += A[j]; n++; } TP[k] = sum / n; }
        for (let k = 0; k < N; k++) {
          const [x, y] = run[k], d = Math.max(y - top, 6 * S), u = (x - P.vx) / d, q = pasPerCm(y / S) * S;
          // the way it came, which is up the flow
          let nx = flowAt(x - C, y) - flowAt(x + C, y), ny = flowAt(x, y - C) - flowAt(x, y + C);
          const nl = Math.hypot(nx, ny) || 1;
          nx /= nl; ny /= nl;
          HP[k] = TP[k] * (0.7 + 0.6 * wander(u * 2.1 + w.seed * 3.3, w.reach * 0.1)) * w.cm * q;
          SP[k] = clamp(0.14 + 0.66 * wander(u * 3.1 + w.seed * 7.3, w.reach * 0.25) ** 1.3 + 0.12 * (wander(u * 23 + w.seed, w.reach * 0.5) - 0.5), 0.08, 0.86) * big;
          // Its crest stands over the back of its face, which lies longer across the picture than into it. Where
          // the wave runs across the picture it is seen along its length, and shows less of itself.
          const side = 0.3 + 0.7 * Math.abs(ny), back = TP[k] * 0.9 * w.cm * side;
          CR.push([x + nx * back * q, y + ny * back * (d / S) ** 2 / 405000 * S - HP[k], nx, ny, u]);
          tallest = Math.max(tallest, HP[k]);
        }
        if (tallest < 0.7) continue;
        // cut into stretches a hundred px or so long, each to be painted in its turn
        for (let a = 0; a < N - 1; a += 24) {
          const b = Math.min(N - 1, a + 24);
          let key = 0, most = 0;
          for (let k = a; k <= b; k++) { key += run[k][1] / (b - a + 1); most = Math.max(most, HP[k]); }
          if (most >= 0.7) parts.push({ key, w, run, HP, SP, CR, a, b, most, under, big });
        }
      }
    }
    if (!parts.length) return L.c;
    // what stands on the ground, and the tall tree, each hide what lies further off
    const tx = (P.flip ? P.U - P.treeAt[0] : P.treeAt[0]) * S;
    parts.push({ key: P.treeAt[1] * S, hide: () => g.drawImage(P.tree, 0, 0), box: [tx - 400 * S, 0, tx + 400 * S, P.treeAt[1] * S] });
    if (T) for (const [x0, x1, yb] of P.list) {
      const x = (P.flip ? P.U - x1 : x0) * S, wide = (x1 - x0) * S;
      parts.push({ key: yb * S, box: [x, (yb - 300) * S, x + wide, (yb + 4) * S], hide: () => { g.beginPath(); g.rect(x, 0, wide, (yb + 4) * S); g.clip(); g.drawImage(T.c, 0, 0); } });
    }
    parts.sort((p, q) => p.key - q.key);
    g.lineCap = 'round'; g.lineJoin = 'round';
    const done = [1e9, 1e9, -1e9, -1e9];
    for (const part of parts) {
      if (part.hide) {
        if (part.box[0] > done[2] || part.box[2] < done[0] || part.box[1] > done[3] || part.box[3] < done[1]) continue;
        g.save(); g.globalCompositeOperation = 'destination-out'; part.hide(); g.restore();
        continue;
      }
      const { w, run, HP, SP, CR, a, b, most, under, big } = part;
      // a place v of the way up the face from its foot to its crest
      const up = (k, v) => [run[k][0] + (CR[k][0] - run[k][0]) * v, run[k][1] + (CR[k][1] - run[k][1]) * v];
      // the band between two lines along the front
      const band = (lo, hi, col) => {
        g.fillStyle = col; g.beginPath();
        for (let k = a; k <= b; k++) g.lineTo(...lo(k));
        for (let k = b; k >= a; k--) g.lineTo(...hi(k));
        g.closePath(); g.fill();
      };
      for (let k = a; k <= b; k++) { done[0] = Math.min(done[0], Math.min(run[k][0], CR[k][0]) - most); done[1] = Math.min(done[1], CR[k][1] - most); done[2] = Math.max(done[2], Math.max(run[k][0], CR[k][0]) + most); done[3] = Math.max(done[3], run[k][1] + most); }
      // the face, and the shadow it lays on the water at its foot
      const rows = clamp(Math.round(1.35 * most / (2.6 * S)), 2, 20);
      g.globalAlpha = 0.35 + 0.65 * big;
      for (let j = 0; j < rows; j++) band(k => { const p = up(k, j / rows); return [p[0], p[1] + 0.4 * Math.min(1, HP[k])]; }, k => up(k, (j + 1) / rows), `rgb(${tone((j + 0.5) / rows)})`);
      band(k => [run[k][0], run[k][1] + Math.min(0.09 * HP[k], 5 * S)], k => run[k], 'rgba(16,22,26,0.42)');
      g.globalAlpha = 0.5 + 0.5 * big;
      // the foam on the crest, spilling down the face
      band(k => up(k, 1 - SP[k]), k => [CR[k][0], CR[k][1] - 0.06 * HP[k]], `rgba(${big > 0.5 ? '234,238,238' : '206,216,218'},0.92)`);
      g.globalAlpha = 1;
      for (let k = a; k < b; k++) {
        const hp = HP[k];
        if (hp < 0.7) continue;
        const [x, f] = run[k], [cx, c, nx, ny, u] = CR[k], i = Math.round(u * 83), h1 = hash(i, w.seed + 1.1), h2 = hash(i, w.seed + 2.3), h3 = hash(i, w.seed + 5.9), [ex, ey] = up(k, 1 - SP[k]);
        // the top of the crest is brightest, and heaped
        dabAt(cx, c + hp * (0.02 + 0.05 * h1), Math.max(1.1 * S, hp * (0.07 + 0.08 * h2)), Math.max(0.8 * S, hp * (0.05 + 0.07 * h1)), big > 0.5 ? 'rgba(248,250,250,0.95)' : 'rgba(226,234,236,0.8)');
        if (hp < 4 * S || big < 0.5) continue;
        // a thin line of foam at the foot, where it runs out over the flat water
        if (k % 2 === 0) dabAt(x, f + hp * 0.02, hp * 0.09, Math.max(0.5 * S, hp * 0.02), `rgba(226,234,234,${(0.25 + 0.3 * h1).toFixed(2)})`);
        // the foam is ragged where it ends, shaded within, and runs on down the face in streaks
        dabAt(ex + (h2 - 0.5) * hp * 0.1, ey + (h1 - 0.4) * hp * 0.1, hp * (0.04 + 0.08 * h2), hp * (0.03 + 0.07 * h1), 'rgba(234,238,238,0.85)');
        if (k % 3 === 0) dabAt(cx + (ex - cx) * (0.35 + 0.5 * h3), c + (ey - c) * (0.35 + 0.5 * h3), hp * (0.05 + 0.09 * h1), hp * (0.02 + 0.03 * h2), 'rgba(150,164,168,0.4)');
        if (k % 3 === 1) {
          const v = 0.25 + 0.6 * h3;
          g.strokeStyle = `rgba(226,234,234,${(0.2 + 0.3 * h1).toFixed(2)})`; g.lineWidth = Math.max(S, hp * (0.012 + 0.02 * h2));
          g.beginPath(); g.moveTo(ex, ey + hp * 0.02); g.lineTo(ex + (x - ex) * v + (h2 - 0.5) * hp * 0.08, ey + (f - ey) * v); g.stroke();
        }
        // spray is thrown up where it breaks hardest
        if (SP[k] > 0.45 && h2 < 0.6) dabAt(cx + (h1 - 0.5) * hp * 0.3, c - hp * (0.06 + 0.5 * h3 * SP[k]), Math.max(0.7 * S, hp * 0.02), Math.max(0.7 * S, hp * 0.02), 'rgba(244,248,248,0.8)');
        // streaks of foam lie on the river behind it, along the front
        if (k % 2 === 1) {
          const far = hp * (0.5 + 2.4 * h3 * h3), sx = cx + nx * far, sy = c + ny * far * 0.5 + 0.3 * hp, len = hp * (0.3 + 0.9 * h2);
          if (under(sx, sy + 0.6 * hp) > 0) {
            g.strokeStyle = `rgba(228,236,236,${(0.5 * (1 - h3)).toFixed(2)})`; g.lineWidth = Math.max(S, hp * (0.015 + 0.02 * h2));
            g.beginPath(); g.moveTo(sx + ny * len, sy - nx * len * 0.5); g.lineTo(sx - ny * len, sy + nx * len * 0.5); g.stroke();
          }
        }
      }
    }
    return L.c;
  }
  // The way up the river from a place on it toward its far water under the horizon, as points in px. It keeps to open
  // water, as far as it can from the banks, the sandbars and what stands in the river, and ends where a bar closes
  // the river off, if one does.
  function pasUpstream(P, x, y, ctx) {
    const { W, H, S } = ctx, top = Math.round(PAS_HZ * S), dist = pasShore(P, ctx), C = Math.max(2, Math.round(6 * S)), gw = Math.floor(W / C), gh = Math.floor(H / C), n = gw * gh;
    const T = P.things ? P.things.getContext('2d').getImageData(0, 0, W, H).data : null, mid = c => c * C + (C >> 1), clear = new Float32Array(n);
    // how far each cell of open water is from the nearest that is not, in cells, by two sweeps
    for (let cy = 0; cy < gh; cy++) for (let cx = 0; cx < gw; cx++) { const i = mid(cy) * W + mid(cx); clear[cy * gw + cx] = mid(cy) > top && dist[i] === 0 && !(T && T[i * 4 + 3] > 60) ? 1e6 : 0; }
    const near = (i, cx, cy, s) => {
      if (cx - s >= 0 && cx - s < gw) clear[i] = Math.min(clear[i], clear[i - s] + 1);
      if (cy - s < 0 || cy - s >= gh) return;
      clear[i] = Math.min(clear[i], clear[i - s * gw] + 1);
      for (const dx of [-1, 1]) if (cx + dx >= 0 && cx + dx < gw) clear[i] = Math.min(clear[i], clear[i - s * gw + dx] + 1.414);
    };
    for (let cy = 0; cy < gh; cy++) for (let cx = 0; cx < gw; cx++) near(cy * gw + cx, cx, cy, 1);
    for (let cy = gh - 1; cy >= 0; cy--) for (let cx = gw - 1; cx >= 0; cx--) near(cy * gw + cx, cx, cy, -1);
    // the open cell nearest a place
    const cell = (px, py) => {
      let at = -1, best = 1e9;
      for (let i = 0; i < n; i++) if (clear[i] > 0) { const d = Math.hypot(mid(i % gw) - px, mid(Math.floor(i / gw)) - py); if (d < best) { best = d; at = i; } }
      return at;
    };
    // from there, the cheapest way to the far water, where a step costs more the nearer it passes to a shore
    const start = cell(x, y);
    if (start < 0) return [[x, y]];
    const cost = new Float32Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), heap = [[0, start]];
    const swap = (a, b) => { const v = heap[a]; heap[a] = heap[b]; heap[b] = v; };
    const push = e => { heap.push(e); for (let k = heap.length - 1; k > 0;) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; swap(p, k); k = p; } };
    const pop = () => {
      const first = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (let k = 0; ;) { const a = 2 * k + 1, b = a + 1; let m = k; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === k) break; swap(m, k); k = m; }
      }
      return first;
    };
    cost[start] = 0;
    // if the far water cannot be reached by water, it goes as far up the picture as it can
    let end = start;
    while (heap.length) {
      const [c, i] = pop(), cx = i % gw, cy = Math.floor(i / gw);
      if (c > cost[i]) continue;
      if (cy < Math.floor(end / gw)) end = i;
      if (mid(cy) <= top + 16 * S) break;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx, ny = cy + dy, j = ny * gw + nx;
        if ((!dx && !dy) || nx < 0 || nx >= gw || ny < 0 || ny >= gh || clear[j] <= 0) continue;
        const to = c + Math.hypot(dx, dy) * (1 + 24 / (1 + clear[j]) ** 2);
        if (to < cost[j]) { cost[j] = to; prev[j] = i; push([to, j]); }
      }
    }
    let pts = [];
    for (let i = end; i >= 0; i = prev[i]) pts.push([mid(i % gw), mid(Math.floor(i / gw))]);
    pts.reverse();
    // the corners are rounded off
    for (let pass = 0; pass < 8; pass++) pts = pts.map((p, i) => (i && i < pts.length - 1 ? [(pts[i - 1][0] + 2 * p[0] + pts[i + 1][0]) / 4, (pts[i - 1][1] + 2 * p[1] + pts[i + 1][1]) / 4] : p));
    return pts;
  }
  // The finished picture for one state of the river, from the layers pasPaint gives: the ground, flooded where the
  // river has risen, with what stands on it, the river mirroring the sky and the land, and the tall tree mirrored
  // upside down from the waterline at its foot, darker than it stands. A few ripples catch the light. Without clouds
  // that move, the land goes on over it all, and with them it is given apart. Waves coming down the river are given
  // apart too, as surf.
  function pasFinish(P, rise, waves, ctx) {
    const { W, H, S } = ctx, L = ctx.layer(), G = ctx.layer(), lv = pasLevel(P, rise, waves, ctx);
    L.g.drawImage(P.sky, 0, 0); G.g.drawImage(P.land, 0, 0);
    let under = 0, deep = () => 0, T = null;
    if (P.things) {
      T = ctx.layer();
      T.g.drawImage(P.things, 0, 0);
      if (lv.max > 0) ({ tree: under, deep } = pasFlood(G, T, P, lv, ctx));
      G.g.drawImage(T.c, 0, 0);
    }
    const { water, open } = pasMirror(L.g, G.g, ctx, PAS_HZ), line = (P.treeAt[1] - under) * S, og = open.getContext('2d');
    // the tree is cut at the water only when it stands in it
    const above = g => { if (under > 0) { g.beginPath(); g.rect(0, 0, W, line); g.clip(); } }, below = g => { if (under > 0) { g.beginPath(); g.rect(0, line, W, H - line); g.clip(); } };
    L.g.save(); below(L.g);
    L.g.globalAlpha = 0.8; L.g.filter = `brightness(0.58) blur(${(1.4 * S).toFixed(1)}px)`;
    L.g.translate(0, 2 * line); L.g.scale(1, -1); L.g.drawImage(P.tree, 0, 0);
    L.g.restore();
    // its mirror hides the sky's
    og.save(); below(og); og.globalCompositeOperation = 'destination-out'; og.globalAlpha = 0.8; og.translate(0, 2 * line); og.scale(1, -1); og.drawImage(P.tree, 0, 0); og.restore();
    G.g.save(); above(G.g); G.g.drawImage(P.tree, 0, 0); G.g.restore();
    L.g.save(); L.g.scale(S, S);
    if (P.flip) { L.g.translate(P.U, 0); L.g.scale(-1, 1); }
    L.g.lineCap = 'round';
    for (const [x, y, l, a, w, dy] of P.glints) { L.g.strokeStyle = `rgba(240,248,244,${a})`; L.g.lineWidth = w; L.g.beginPath(); L.g.moveTo(x, y); L.g.lineTo(x + l, y + dy); L.g.stroke(); }
    L.g.restore();
    if (!P.clouds) L.g.drawImage(G.c, 0, 0);
    // The rain's grey over the far land that is left, with what stands nearer cut out of it. The backdrop lays it
    // over the land as far as the rain has come on, so the far shore is lost and the near one is not.
    let haze = null;
    if (P.far) {
      const M = ctx.layer();
      M.g.drawImage(P.far, 0, 0);
      M.g.globalCompositeOperation = 'destination-in'; M.g.drawImage(G.c, 0, 0);
      M.g.globalCompositeOperation = 'destination-out'; if (T) M.g.drawImage(T.c, 0, 0); M.g.drawImage(P.tree, 0, 0);
      haze = M.c;
    }
    return { scene: L.c, water, open, land: P.clouds ? G.c : null, deep, haze, surf: lv.flat ? null : pasSurf(P, lv, T, ctx) };
  }
  // The scene for these options. Its layers are painted once and kept, and so are the last few states of the river
  // it was finished for.
  function pasKept(o, ctx) {
    const key = [ctx.W, ctx.H, o.seed, o.floor, o.focus, o.wade, o.mirror, !!o.drift, o.rise === undefined, o.storm === undefined].join('|');
    const waves = (o.waves || []).map(([reach, cm, seed = 1, lift = cm]) => [Math.round(reach * 50) / 50, cm, seed, lift]), full = key + '|' + (o.rise || 0) + '|' + waves.join(';');
    if (!pasPaints.has(key)) {
      if (pasPaints.size > 3) { pasPaints.clear(); pasScenes.clear(); }
      const P = pasPaint(o, ctx);
      pasPaints.set(key, { ...P, temp: P.clouds ? ctx.layer() : null });
    }
    if (!pasScenes.has(full)) {
      if (pasScenes.size > 3) pasScenes.delete(pasScenes.keys().next().value);
      const P = pasPaints.get(key), top = Math.round(PAS_HZ * ctx.S);
      // where a place lies along the river's flow, where a wave has left the frame, and the px a unit of flow covers
      const flow = (x, y) => pasFlow(P, ctx)[Math.min(ctx.H - 1, Math.max(top + 1, Math.round(y))) * ctx.W + Math.min(ctx.W - 1, Math.max(0, Math.round(x)))];
      pasScenes.set(full, {
        ...pasFinish(P, o.rise || 0, waves, ctx), clouds: P.clouds, deck: P.deck, temp: P.temp, top, path: P.path, upstream: (x, y) => pasUpstream(P, x, y, ctx),
        flow, past: () => (pasFlow(P, ctx), P.end + 4), pace: y => pasPace((y - top) / ctx.S) * ctx.S,
      });
    }
    return pasScenes.get(full);
  }
  const pasPaints = new Map();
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
  // ---------- the pastoral style's desert ----------
  // The same hand in dry country, for scene 'desert': a wide sky, a far blue range, mesas and buttes of red sandstone
  // standing off the plain, and a floor of ochre earth with sagebrush, saguaros and rock, crossed by a wagon trail.
  const DES = { skyTop: '#6d9cab', skyMid: '#98c0c2', skyLow: '#d3dccb', glow: '#efdfba', haze: '#c8c0ba', range: '#a9b7c5', range2: '#c2b4b0',
    cliff: '#cd9166', cliffLit: '#ecc08f', cliffShade: '#84564e', cap: '#f2d0a2', talus: '#c9996f', talusShade: '#93695a',
    earthFar: '#dcc4a0', earth: '#cf9f70', earthNear: '#b97f55', earthDeep: '#96603f', dust: '#e8d2ac', rut: '#a67a54',
    sage: ['#2f3128', '#555a41', '#808563', '#abac86', '#d3d0aa'], cactus: ['#1b271d', '#314332', '#506448', '#7b885c', '#b2b385'],
    dry: ['#4a3c22', '#7a6434', '#a88c48', '#c9b068', '#e2d090'] };
  // the horizon, and how high the eye is over the desert floor in cm
  const DES_HZ = 620, DES_EYE = 200;
  // how many px, at 1080p, a centimetre is for a thing standing on the desert floor at height y in the picture
  const desPerCm = y => Math.max(0, y - DES_HZ) / DES_EYE;
  // sandstone, for rocks painted in planes
  const DES_ROCK = { body: '#b98263', lit: '#e3b78c', dark: '#3a2620', top: ['#e6c197', '#d9a97c', '#efd3a8', '#c99670', '#dcb48a'], face: ['#8e5f4c', '#a8755a', '#6e463a', '#96664e', '#b8856a'], foot: '44,26,20', moss: '170,128,92', edge: '#f4dcb6' };
  // a colour paled toward the desert's haze by far, from 0 to 1
  const desFar = (c, far) => Restyle.mix(c, DES.haze, far);
  // A stem of cactus along a line of points, w wide: round in section, so lit down the side toward the light and dark
  // down the other, its greens broken by the brush, with ribs along it and its spines catching the light at its
  // edge. On the mask it is half there, which keeps the post's leaves off it and leaves it its brushwork.
  function desStem(f, m, rnd, pts, w, sx, far) {
    const line = (g, dx, wid, col) => { g.strokeStyle = col; g.lineWidth = wid; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x + dx, y) : g.moveTo(x + dx, y))); g.stroke(); };
    line(m, 0, w, 'rgba(255,255,255,0.56)');
    line(f, 0, w, desFar(DES.cactus[0], far));
    line(f, sx * w * 0.1, w * 0.78, desFar(DES.cactus[1], far));
    line(f, sx * w * 0.2, w * 0.52, desFar(DES.cactus[2], far));
    line(f, sx * w * 0.31, w * 0.2, desFar(DES.cactus[3], far));
    if (w < 5) return;
    // broken colour: short strokes along it, warm where the light is and cool where it is not
    f.lineCap = 'round';
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], len = Math.hypot(x1 - x0, y1 - y0) || 1, tx = (x1 - x0) / len, ty = (y1 - y0) / len;
      for (let k = 0, n = Math.round(len / Math.max(3, w * 0.12)); k < n; k++) {
        const u = rnd(), v = rnd() - 0.5, x = x0 + (x1 - x0) * u - ty * v * w * 0.8, y = y0 + (y1 - y0) * u + tx * v * w * 0.8, l = (0.08 + 0.2 * rnd()) * w, lit = (x - (x0 + (x1 - x0) * u)) * sx > w * 0.08;
        f.strokeStyle = lit ? pick3(rnd, ['rgba(196,190,132,0.3)', 'rgba(150,160,100,0.3)', 'rgba(120,138,92,0.3)']) : pick3(rnd, ['rgba(22,34,30,0.3)', 'rgba(60,70,70,0.26)', 'rgba(52,60,40,0.3)']);
        f.lineWidth = Math.max(0.7, w * (0.03 + 0.05 * rnd()));
        f.beginPath(); f.moveTo(x - l * tx, y - l * ty); f.lineTo(x + l * tx, y + l * ty); f.stroke();
      }
    }
    // ribs, dark between and light along their crests toward the light
    for (let i = -4; i <= 4; i++) line(f, i * w * 0.105, Math.max(0.6, w * 0.02), i * sx > 0 ? 'rgba(204,206,150,0.3)' : 'rgba(10,20,16,0.42)');
    line(f, sx * w * 0.47, Math.max(0.6, w * 0.028), 'rgba(226,222,170,0.55)');
  }
  // A saguaro h high standing at (x, base): a ribbed column, a little crooked, and arms that leave it level and turn
  // up, each shorter than the column. Its shadow lies on the ground away from the light.
  function saguaro(f, m, rnd, x, base, h, sx, far = 0) {
    const w = h * (0.07 + 0.015 * rnd()), arms = h < 50 ? 0 : 1 + Math.floor(rnd() * 2.4), lean = (rnd() - 0.5) * w * 0.5;
    soft(f, x - sx * h * 0.2, base + w * 0.1, h * 0.28, Math.max(2, w * 0.3), '60,36,30', 0.6 * (1 - 0.7 * far));
    for (let i = 0; i < arms; i++) {
      const side = i % 2 ? -1 : 1, y = base - h * (0.36 + 0.18 * rnd() + 0.1 * i), out = w * (1.25 + 0.7 * rnd()), up = Math.min(y - (base - h) - w, h * (0.14 + 0.2 * rnd())), aw = w * (0.6 + 0.14 * rnd()), pts = [[x + side * w * 0.3, y]];
      // out along a level, round the elbow, and up
      for (let k = 1; k <= 6; k++) { const a = k / 6 * Math.PI / 2; pts.push([x + side * (out - aw * 0.9 + Math.sin(a) * aw * 0.9), y - (1 - Math.cos(a)) * aw * 0.9]); }
      pts.push([x + side * (out + (rnd() - 0.5) * aw * 0.3), y - aw * 0.9 - up]);
      desStem(f, m, rnd, pts, aw, sx, far);
    }
    desStem(f, m, rnd, [[x, base], [x + lean * 0.4, base - h * 0.3], [x + lean, base - h * 0.65], [x + lean * 0.6, base - h + w * 0.5]], w, sx, far);
    // its foot is woody and dark
    soft(f, x, base - w * 0.2, w * 0.7, w * 0.7, '52,40,26', 0.7 * (1 - far));
  }
  // A prickly pear: flat pads set one on another, each lit on its face toward the light, with fruit along the top
  function pricklyPear(f, m, rnd, x, y, r, sx) {
    soft(f, x - sx * r * 0.7, y + r * 0.12, r * 1.5, r * 0.3, '60,36,30', 0.6);
    const pads = [];
    for (let i = 0, n = 9 + Math.floor(rnd() * 6); i < n; i++) pads.push([x + (rnd() - 0.5) * r * 2, y - r * (0.2 + 0.9 * rnd() * (1 - Math.abs(i / n - 0.5))), r * (0.2 + 0.1 * rnd()), (rnd() - 0.5) * 1.2]);
    pads.sort((a, b) => a[1] - b[1]);
    for (const [px, py, pr, turn] of pads) {
      m.fillStyle = 'rgba(255,255,255,0.56)'; m.beginPath(); m.ellipse(px, py, pr * 0.74, pr, turn, 0, TAU); m.fill();
      f.fillStyle = DES.cactus[0]; f.beginPath(); f.ellipse(px - sx * pr * 0.06, py + pr * 0.06, pr * 0.78, pr * 1.04, turn, 0, TAU); f.fill();
      f.fillStyle = DES.cactus[1]; f.beginPath(); f.ellipse(px, py, pr * 0.74, pr, turn, 0, TAU); f.fill();
      f.fillStyle = DES.cactus[2]; f.beginPath(); f.ellipse(px + sx * pr * 0.1, py - pr * 0.08, pr * 0.6, pr * 0.84, turn, 0, TAU); f.fill();
      f.fillStyle = DES.cactus[3]; f.beginPath(); f.ellipse(px + sx * pr * 0.22, py - pr * 0.2, pr * 0.34, pr * 0.52, turn, 0, TAU); f.fill();
      if (rnd() < 0.3) disc(f, px + Math.sin(turn) * pr, py - Math.cos(turn) * pr, Math.max(1.2, pr * 0.16), '#8e3a48');
    }
  }
  // A yucca: a rosette of stiff blades, the ones toward the light pale
  function yucca(f, ctx, rnd, x, y, r, sx) {
    soft(f, x - sx * r * 0.6, y + r * 0.08, r * 1.2, r * 0.22, '60,36,30', 0.55);
    const blades = [];
    for (let i = 0, n = 22 + Math.floor(rnd() * 10); i < n; i++) blades.push(-Math.PI * (0.04 + 0.92 * (i + rnd()) / n));
    blades.sort((a, b) => Math.abs(Math.cos(b)) - Math.abs(Math.cos(a)));
    for (const a of blades) {
      const l = r * (0.7 + 0.5 * rnd()) * (0.6 + 0.4 * Math.sin(-a)), tip = [x + Math.cos(a) * l, y + Math.sin(a) * l * 0.9], nx = -Math.sin(a) * r * 0.05, ny = Math.cos(a) * r * 0.05;
      fill(f, P(ctx, [[x - nx, y - ny], tip, [x + nx, y + ny]]), tone(DES.sage, 0.35 + 0.4 * sx * Math.cos(a) + 0.2 * rnd()));
    }
  }
  // A mesa or a butte standing off the plain, far off: a cap of sheer cliff on a skirt of fallen rock. The cliff is
  // laid in upright strokes, pale toward the light and dark away from it, split by crevices, with a few beds across
  // it and a pale rim. The skirt falls steeply from the cliff, breaks at a ledge, and runs out onto the plain.
  // (cx, by) is the middle of its foot, w its cap's width and h its height. far, from 0 to 1, pales it with distance.
  function butte(f, ctx, rnd, cx, by, w, h, sx, far) {
    const top = by - h, shelf = by - h * (0.34 + 0.1 * rnd()), drop = by - shelf, skirt = drop * (1 + 0.5 * rnd()), col = c => desFar(c, far), hc = shelf - top;
    // the cap's outline: up one side, which leans in a little, along a broken rim, and down the other
    const side = (x, s) => { const pts = []; let px = x; for (let k = 0; k <= 5; k++) { pts.push([px, shelf - hc * k / 5]); px += s * w * (0.012 + 0.03 * rnd()); } return pts; };
    const left = side(cx - w / 2, 1), right = side(cx + w / 2, -1).reverse(), roof = [];
    for (let k = 1; k < 9; k++) roof.push([left[5][0] + (right[0][0] - left[5][0]) * k / 9, top + h * 0.03 * (rnd() - 0.5) + (rnd() < 0.25 ? h * (0.03 + 0.05 * rnd()) : 0)]);
    const cap = ragged([...left, ...roof, ...right], 0.07, rnd, 2), lx = cx - w / 2, rx = cx + w / 2;
    // the skirt: steep under the cliff, a ledge half way down, and a long foot
    const fall = (x, s) => [[x, shelf - 2], [x + s * skirt * 0.3, shelf + drop * 0.46], [x + s * skirt * 0.42, shelf + drop * 0.5], [x + s * skirt * 0.72, shelf + drop * 0.84], [x + s * skirt, by]];
    const apron = P(ctx, [...ragged(fall(lx, -1).reverse(), 0.05, rnd, 2), ...ragged(fall(rx, 1), 0.05, rnd, 2)]);
    const gr = f.createLinearGradient(lx - skirt, 0, rx + skirt, 0);
    gr.addColorStop(sx < 0 ? 0 : 1, col(DES.talus)); gr.addColorStop(0.5, col(Restyle.mix(DES.talus, DES.talusShade, 0.45))); gr.addColorStop(sx < 0 ? 1 : 0, col(DES.talusShade));
    fill(f, apron, gr);
    f.save(); f.clip(apron); f.lineCap = 'round';
    // shade lies under the cliff, rubble down the slope in short marks, and the ledge catches the light
    const under = f.createLinearGradient(0, shelf, 0, shelf + drop * 0.5);
    under.addColorStop(0, 'rgba(96,56,58,0.4)'); under.addColorStop(1, 'rgba(96,56,58,0)');
    f.globalAlpha = 1 - 0.5 * far; f.fillStyle = under; f.fillRect(lx - skirt, shelf - 4, w + 2 * skirt, drop * 0.5 + 4);
    for (let i = 0, n = Math.round(w / 4); i < n; i++) {
      const u = rnd() * 2 - 1, v = rnd(), x = cx + u * (w * 0.5 + skirt * v * 0.9), y = shelf + drop * v, l = h * (0.02 + 0.05 * rnd());
      f.strokeStyle = col(rnd() < 0.5 ? DES.talusShade : rnd() < 0.5 ? DES.cliffLit : DES.cliff); f.globalAlpha = 0.2 + 0.3 * rnd(); f.lineWidth = Math.max(0.7, h * 0.011 * (0.5 + rnd()));
      f.beginPath(); f.moveTo(x, y); f.lineTo(x + u * l * 0.9, y + l); f.stroke();
    }
    f.globalAlpha = 0.5; f.strokeStyle = col(DES.cap); f.lineWidth = Math.max(0.8, h * 0.012);
    f.beginPath(); f.moveTo(lx - skirt * 0.44, shelf + drop * 0.5); f.lineTo(rx + skirt * 0.44, shelf + drop * 0.5); f.stroke();
    f.strokeStyle = col(DES.cliffShade); f.beginPath(); f.moveTo(lx - skirt * 0.46, shelf + drop * 0.5 + h * 0.016); f.lineTo(rx + skirt * 0.46, shelf + drop * 0.5 + h * 0.016); f.stroke();
    f.globalAlpha = 1; f.restore();
    // the cliff, turning from the light across its width
    const wall = P(ctx, cap), turn = f.createLinearGradient(lx, 0, rx, 0);
    turn.addColorStop(sx < 0 ? 0 : 1, col(DES.cliffLit)); turn.addColorStop(sx < 0 ? 0.3 : 0.7, col(DES.cliff)); turn.addColorStop(sx < 0 ? 1 : 0, col(Restyle.mix(DES.cliff, DES.cliffShade, 0.8)));
    fill(f, wall, turn);
    daub(f, ctx, rnd, cap, Math.PI / 2, Math.round(w * hc / 70), [col(DES.cliffLit), col(DES.cliff), col(DES.cliffShade), col(DES.cap), col(DES.cliff)], Math.max(1.2, w * 0.012));
    f.save(); f.clip(wall); f.lineCap = 'round'; f.lineJoin = 'round';
    // crevices run down it from the rim, and where a block has fallen away the face behind is in shade
    for (let i = 0, n = Math.round(w / 16); i < n; i++) {
      let x = lx + w * rnd(), y = top + hc * 0.25 * rnd() ** 2;
      const len = hc * (0.3 + 0.7 * rnd());
      f.strokeStyle = col(DES.cliffShade); f.globalAlpha = 0.3 + 0.4 * rnd(); f.lineWidth = Math.max(0.7, w * (0.004 + 0.01 * rnd()));
      f.beginPath(); f.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += w * 0.012 * (rnd() - 0.5); y += len / 4; f.lineTo(x, y); }
      f.stroke();
    }
    // a few beds lie level across it, each a dark line under a pale one
    for (let i = 0, n = 2 + Math.floor(rnd() * 2); i < n; i++) {
      const y = top + hc * (0.22 + 0.7 * (i + rnd() * 0.6) / n), bed = dy => { f.beginPath(); for (let x = lx - 4; x <= rx + 4; x += w / 12) f.lineTo(x, y + dy + hc * 0.012 * (rnd() - 0.5)); f.stroke(); };
      f.lineWidth = Math.max(0.8, hc * 0.014); f.globalAlpha = 0.4; f.strokeStyle = col(DES.cap); bed(0);
      f.globalAlpha = 0.45; f.strokeStyle = col(DES.cliffShade); bed(hc * 0.022);
    }
    // its rim is palest, with shade beneath it
    f.globalAlpha = 0.75; f.fillStyle = col(DES.cap); f.fillRect(lx - 4, top - h * 0.08, w + 8, h * 0.08 + hc * 0.07);
    f.globalAlpha = 0.4; f.fillStyle = col(DES.cliffShade); f.fillRect(lx - 4, top + hc * 0.07, w + 8, Math.max(1, hc * 0.022));
    // the end away from the light is in shade
    const sh = f.createLinearGradient(lx, 0, rx, 0);
    sh.addColorStop(sx < 0 ? 0.6 : 0, sx < 0 ? 'rgba(92,58,62,0)' : 'rgba(92,58,62,0.55)'); sh.addColorStop(sx < 0 ? 1 : 0.4, sx < 0 ? 'rgba(92,58,62,0.55)' : 'rgba(92,58,62,0)');
    f.globalAlpha = 1 - 0.5 * far; f.fillStyle = sh; f.fillRect(lx - 4, top - h * 0.1, w + 8, hc + h * 0.1);
    f.globalAlpha = 1; f.restore();
  }
  // the sky: long bars of haze, and clouds heaped over the far range, each grey beneath. With a layer for them the
  // clouds go on it three times over, so that it wraps.
  function desSky(out, clouds, U, hz, rnd, sx) {
    const puff = (x, ...a) => { if (!clouds) soft(out, x, ...a); else for (const dx of [-U, 0, U]) soft(clouds, x + dx, ...a); };
    const sky = out.createLinearGradient(0, 0, 0, hz);
    sky.addColorStop(0, DES.skyTop); sky.addColorStop(0.45, DES.skyMid); sky.addColorStop(0.8, DES.skyLow); sky.addColorStop(1, DES.glow);
    out.fillStyle = sky; out.fillRect(0, 0, U, hz + 4);
    const WHITE = '248,244,232', tall = hz / DES_HZ;
    for (let i = 0; i < 24; i++) soft(out, U * rnd(), hz - (20 + 420 * rnd() ** 1.4) * tall, 160 + 380 * rnd(), 5 + 10 * rnd(), WHITE, 0.12 + 0.24 * rnd(), -0.02);
    for (let i = 0, n = 5 + Math.floor(rnd() * 3); i < n; i++) {
      const x = U * (0.08 + 0.9 * rnd()), y = hz - (150 + 300 * rnd()) * tall, w = 140 + 240 * rnd();
      puff(x, y + 12, w * 1.4, 10 + 8 * rnd(), WHITE, 0.5);
      for (let j = 0; j < 22; j++) {
        const u = rnd() - 0.5, r = 12 + 30 * rnd(), cx = x + u * w * 1.3, cy = y - 54 * rnd() * (1 - Math.abs(u) * 1.6);
        puff(cx - sx * r * 0.5, cy + r * 0.55, r * 1.4, r * 0.8, '150,150,160', 0.5);
        puff(cx, cy, r * 1.4, r, WHITE, 0.72);
      }
    }
  }
  // the far range, blue with distance, its faces in light and shadow, and a lower one before it
  function desRanges(f, U, hz, rnd, sx) {
    const ph = [rnd() * 6, rnd() * 6, rnd() * 6];
    const ridge = (x, a, fr) => 0.6 * Math.abs(Math.sin(x / U * Math.PI * fr + a)) + 0.25 * Math.abs(Math.sin(x / 83 + a * 2.1)) + 0.15 * Math.abs(Math.sin(x / 31 + a * 3.7));
    const range = (top, col) => { f.beginPath(); f.moveTo(0, hz + 6); for (let x = 0; x <= U; x += 8) f.lineTo(x, hz + 6 - top(x)); f.lineTo(U, hz + 6); f.closePath(); f.fillStyle = col; f.fill(); };
    const faces = (top, n, lit, dark) => {
      f.save(); f.clip();
      for (let i = 0; i < n; i++) {
        const x = 14 + (U - 28) * (i + rnd()) / n, s = (top(x + 14) - top(x - 14)) * -sx / 28;
        soft(f, x, hz - top(x) * (0.3 + 0.4 * rnd()), 22 + 20 * rnd(), 10 + top(x) * 0.7, s > 0 ? lit : dark, Math.min(0.8, Math.abs(s) * 2.4));
      }
      f.restore();
    };
    const peaks = x => (36 + 80 * (1 - x / U) ** 2) * ridge(x, ph[0], 2.3), low = x => 8 + 34 * ridge(x, ph[1], 3.4);
    range(peaks, DES.range); faces(peaks, 70, '226,226,226', '124,142,166');
    range(low, DES.range2); faces(low, 60, '232,212,192', '150,130,138');
  }
  // looks closer at a scene: view is [how much larger, and the place in it, in 1080p units, that comes to the middle]
  function desView(g, o, U) { if (!o.view) return; const [z, x, y] = o.view; g.translate(U / 2, 540); g.scale(z, z); g.translate(-x, -y); }
  // a place in a scene, in its 1080p units before it is mirrored or looked at closer, as a place in the frame in px
  const desPlace = (o, ctx, flip, U) => ([x, y]) => {
    let px = flip ? U - x : x, py = y;
    if (o.view) { px = (px - o.view[1]) * o.view[0] + U / 2; py = (py - o.view[2]) * o.view[0] + 540; }
    return [px * ctx.S, py * ctx.S];
  };
  // The desert where it ends, for rim: a mesa seen from beside it and a little above its top, which runs in from the
  // side the light is on to a brink. Its whole face stands in the frame, bedded and fluted, down to the fallen rock
  // at its foot, with a ledge jutting from its top at the brink and the side that turns from the light in shade.
  // Beyond it is a canyon: its bed far below with a river and trees along it, its far wall in the haze, and buttes
  // on the plain past that. top and foot are the face's ends, hz the horizon, brink how far across the frame the
  // brink stands, and size the px to a cm, at 1080p, for a figure on the top.
  const CLIFF = { top: 392, foot: 1012, hz: 352, brink: 0.585, size: 0.27 };
  const CLIFF_BEDS = [[0, 0.05, '#efd6aa', '#a98a70', 'cap'], [0.05, 0.21, '#d79062', '#7e4c42', 'wall'], [0.21, 0.25, '#ecc89c', '#9c7662', 'band'], [0.25, 0.53, '#cd7f55', '#753f39', 'wall'],
    [0.53, 0.59, '#a65f49', '#5a3332', 'step'], [0.59, 0.82, '#bf7c5c', '#683d3b', 'wall']];
  function desCliff(o, ctx) {
    const OUT = ctx.layer(), out = OUT.g, LAND = ctx.layer(), f = LAND.g, MASK = ctx.layer(), m = MASK.g, SKY = o.drift && !o.view ? ctx.layer() : null, U = units(f, ctx), hz = CLIFF.hz;
    const rnd = Restyle.rng((o.seed || 1) * 17 + 9), coin = rnd() < 0.5, flip = o.mirror ?? coin, sx = flip ? 1 : -1, r2 = Restyle.rng((o.seed || 1) * 17 + 73), mix = Restyle.mix;
    for (const g of [out, m, SKY && SKY.g]) if (g) units(g, ctx);
    for (const g of [out, f, m, SKY && SKY.g]) if (g) { desView(g, o, U); if (flip) { g.translate(U, 0); g.scale(-1, 1); } }
    desSky(out, SKY && SKY.g, U, hz, rnd, sx);
    desRanges(f, U, hz, rnd, sx);
    const T = CLIFF.top, F = CLIFF.foot, BX = U * CLIFF.brink;
    f.lineCap = 'round'; f.lineJoin = 'round';
    // ---- the plain past the canyon, with buttes standing on it, and the canyon's far wall falling from its edge
    const rim = hz + 22, wfoot = hz + 214;
    f.fillStyle = DES.earthFar; f.fillRect(0, hz, U, rim - hz + 4);
    for (const [cx, w, h, far] of [[U * (0.7 + 0.04 * rnd()), 150 + 60 * rnd(), 150 + 40 * rnd(), 0.42], [U * (0.84 + 0.03 * rnd()), 80 + 40 * rnd(), 104 + 30 * rnd(), 0.5], [U * (0.97 + 0.03 * rnd()), 220 + 60 * rnd(), 126 + 40 * rnd(), 0.4]]) butte(f, ctx, rnd, cx, hz + 3, w, h, sx, far);
    const wall = [[BX - 60, rim]];
    for (let x = BX - 60; x <= U + 20; x += 40) wall.push([x, wfoot + 16 * (rnd() - 0.5) + (rnd() < 0.2 ? 18 : 0)]);
    wall.push([U + 20, rim]);
    // ---- the canyon's bed: pale with distance under the far wall, warmer below us, with the river down it
    const bed = f.createLinearGradient(0, wfoot - 20, 0, 1080);
    bed.addColorStop(0, '#d9c8b4'); bed.addColorStop(0.35, '#ccae90'); bed.addColorStop(1, '#b08a68');
    f.fillStyle = bed; f.fillRect(0, wfoot - 30, U, 1100 - wfoot);
    for (let i = 0; i < 520; i++) {
      const d = 520 * r2() ** 1.3, y = wfoot + d, x = BX + (U - BX + 80) * r2() - 40, l = 12 + 70 * r2() * (0.3 + d / 400);
      f.strokeStyle = `rgba(${pick3(r2, ['240,226,200', '178,140,112', '150,118,104', '214,180,146', '128,134,104'])},${(0.14 + 0.26 * r2()).toFixed(2)})`; f.lineWidth = 0.8 + 3 * r2() * (0.3 + d / 500);
      f.beginPath(); f.moveTo(x - l, y); f.lineTo(x + l, y + 3 * (r2() - 0.5)); f.stroke();
    }
    const course = [[U * 1.0, wfoot + 18], [U * 0.93, wfoot + 44], [U * 0.97, wfoot + 86], [U * 0.86, wfoot + 150], [U * 0.92, wfoot + 240], [U * 0.8, wfoot + 350], [U * 0.84, 1100]];
    for (const [w, col] of [[20, 'rgba(120,132,96,0.34)'], [9, 'rgba(92,116,84,0.5)'], [4.4, 'rgba(184,210,208,0.95)']]) { f.strokeStyle = col; f.lineWidth = w; f.stroke(C(ctx, course, false)); }
    // trees along it, small as they are from up here, each with its shadow
    for (let i = 0; i < 70; i++) {
      const k = Math.floor(rnd() * (course.length - 1)), u = rnd(), x = course[k][0] + (course[k + 1][0] - course[k][0]) * u + (rnd() - 0.5) * 120, y = course[k][1] + (course[k + 1][1] - course[k][1]) * u + (rnd() - 0.5) * 16, r = 1.6 + 5 * (y - wfoot) / 500;
      if (y > 1080) continue;
      soft(f, x - sx * r * 1.2, y + r * 0.4, r * 1.6, r * 0.6, '60,50,60', 0.5);
      disc(f, x, y, r, tone(DES.sage, 0.2 + 0.2 * rnd(), 0.3)); disc(f, x + sx * r * 0.3, y - r * 0.3, r * 0.6, tone(DES.sage, 0.6, 0.3));
    }
    // the far wall: fluted cliff under a pale rim, cut by clefts, bedded level, on a skirt of fallen rock
    const face = P(ctx, wall), turn = f.createLinearGradient(0, rim, 0, wfoot);
    turn.addColorStop(0, desFar(DES.cliffLit, 0.42)); turn.addColorStop(0.55, desFar(DES.cliff, 0.48)); turn.addColorStop(1, desFar(DES.talusShade, 0.52));
    fill(f, face, turn);
    daub(f, ctx, rnd, wall, Math.PI / 2, 800, [desFar(DES.cliffLit, 0.42), desFar(DES.cliff, 0.48), desFar(DES.cliffShade, 0.5), desFar(DES.cap, 0.42)], 2.4);
    f.save(); f.clip(face);
    for (let i = 0; i < 7; i++) { const x = BX + (U - BX) * rnd(), w = 5 + 12 * rnd(), deep = rim + (wfoot - rim) * (0.45 + 0.5 * rnd()); fill(f, P(ctx, [[x - w, rim - 2], [x + w * 0.5, rim - 2], [x + w * 0.2, deep - 12], [x - w * 0.1, deep]]), 'rgba(96,70,92,0.28)'); }
    for (let i = 0; i < 5; i++) { const y = rim + (wfoot - rim) * (0.12 + 0.17 * i + 0.05 * rnd()); f.fillStyle = i % 2 ? 'rgba(96,66,76,0.3)' : 'rgba(244,220,186,0.3)'; f.fillRect(0, y, U + 20, 1.6 + 2 * rnd()); }
    f.fillStyle = 'rgba(244,224,190,0.65)'; f.fillRect(0, rim - 2, U + 20, 6);
    f.restore();
    // haze hangs in the canyon, thickest under the far wall
    const haze = f.createLinearGradient(0, rim + 40, 0, wfoot + 260);
    haze.addColorStop(0, 'rgba(214,204,200,0)'); haze.addColorStop(0.42, 'rgba(214,204,200,0.46)'); haze.addColorStop(1, 'rgba(214,204,200,0)');
    f.fillStyle = haze; f.fillRect(0, rim + 40, U, wfoot + 220 - rim);
    // ---- the mesa. Its top is seen from a little above: lip is its near edge and back its far one. The face under
    // the lip turns the corner at the brink, and v is how far down it a place lies, from 0 at the lip to 1 at the foot.
    const lip = x => T - 4 + 4 * x / BX, back = x => T - 36 + 9 * x / BX, C2 = [BX + 80, T - 27];
    const fy = (x, v) => lip(x) + (F + 26 - 26 * x / BX - lip(x)) * v, corner = v => [BX + 12 * v, fy(BX, v)], far = v => [C2[0] + 8 * v, C2[1] + (F - 38 - C2[1]) * v];
    // its shadow lies along the canyon's bed, away from the light
    f.save(); f.filter = `blur(${(10 * ctx.S).toFixed(1)}px)`;
    fill(f, P(ctx, [corner(1), far(1), [C2[0] + 470, F - 80], [C2[0] + 560, F + 40], [C2[0] + 420, 1100], [BX, 1100]]), 'rgba(74,54,74,0.42)');
    f.restore();
    // a bed of the front face, or of the side one, as its outline: level beds, a little uneven where they meet
    const jit = (i, k) => 2.4 * Math.sin(i * 1.7 + k * 9.1) + 1.6 * Math.sin(i * 0.6 + k * 4.3);
    const front = (v0, v1, k) => { const p = []; for (let i = 0; i <= 20; i++) { const x = -20 + (corner(v0)[0] + 20) * i / 20; p.push([x, fy(Math.min(x, BX), v0) + (v0 > 0 && i < 20 ? jit(i, k) : 0)]); } for (let i = 20; i >= 0; i--) { const x = -20 + (corner(v1)[0] + 20) * i / 20; p.push([x, fy(Math.min(x, BX), v1) + (i < 20 ? jit(i, k + 1) : 0)]); } return p; };
    const side = (v0, v1) => [corner(v0), far(v0), far(v1), corner(v1)];
    CLIFF_BEDS.forEach(([v0, v1, lit, shade, kind], k) => {
      const A = front(v0, v1, k), B = side(v0, v1), tall = fy(BX, v1) - fy(BX, v0);
      fill(f, P(ctx, A), lit); fill(f, P(ctx, B), shade);
      if (kind === 'wall') {
        // sheer rock: upright strokes, crevices, and buttresses that stand out of it into the light
        daub(f, ctx, rnd, A, Math.PI / 2, Math.round((BX + 20) * tall / 150), [lit, mix(lit, shade, 0.35), mix(lit, '#f6ddb4', 0.4), mix(lit, shade, 0.6), lit], 3.6);
        daub(f, ctx, rnd, B, Math.PI / 2, Math.round(90 * tall / 150), [shade, mix(shade, '#2c1c22', 0.4), mix(shade, lit, 0.25), mix(shade, '#7c6c80', 0.3)], 3.2);
        f.save(); f.clip(P(ctx, A));
        for (let i = 0; i < 12; i++) { const x = (BX + 20) * rnd() - 20; soft(f, x, fy(Math.max(0, x), (v0 + v1) / 2), 26 + 50 * rnd(), tall * 0.7, rnd() < 0.55 ? '70,36,40' : '250,222,180', 0.2 + 0.14 * rnd()); }
        for (let i = 0, n = Math.round(BX / 26); i < n; i++) {
          let x = (BX + 20) * rnd() - 20, y = fy(Math.max(0, x), v0) + tall * 0.3 * rnd() ** 2;
          const len = tall * (0.3 + 0.7 * rnd());
          f.strokeStyle = mix(shade, '#2c1c22', 0.3); f.globalAlpha = 0.3 + 0.4 * rnd(); f.lineWidth = 0.8 + 2.2 * rnd();
          f.beginPath(); f.moveTo(x, y);
          for (let j = 0; j < 4; j++) { x += 7 * (rnd() - 0.5); y += len / 4; f.lineTo(x, y); }
          f.stroke();
        }
        f.globalAlpha = 1; f.restore();
      } else if (kind === 'step') {
        // a softer bed, worn back to a shelf: rubble on it, shade under the wall above, and scrub that has a hold
        daub(f, ctx, rnd, A, 0.1, Math.round(BX / 5), [lit, mix(lit, shade, 0.5), mix(lit, '#d9a880', 0.5)], 3);
        f.strokeStyle = 'rgba(52,26,30,0.5)'; f.lineWidth = 5; f.stroke(P(ctx, A.slice(0, 21).map(([x, y]) => [x, y + 2]), false));
        for (let i = 0; i < 16; i++) { const x = (BX - 40) * rnd(); thicket(f, rnd, x, fy(x, (v0 + v1) / 2), 6 + 9 * rnd(), 4 + 4 * rnd(), sx, 0.1, DES.sage); }
      } else {
        daub(f, ctx, rnd, A, 0.02, Math.round(BX / 9), [lit, mix(lit, shade, 0.3), '#f8e6c2'], 2.6);
        f.strokeStyle = 'rgba(70,40,40,0.5)'; f.lineWidth = 3; f.stroke(P(ctx, A.slice(21).map(([x, y]) => [x, y + 1.5]), false));
      }
    });
    // the corner catches the light down its edge
    f.strokeStyle = 'rgba(250,226,186,0.5)'; f.lineWidth = 2.4; f.beginPath(); f.moveTo(...corner(0.03)); f.lineTo(...corner(0.82)); f.stroke();
    // ---- fallen rock at its foot, lit on the front and in shade round the corner, with boulders come to rest in it
    const scree = P(ctx, ragged([[-20, fy(0, 0.8)], [BX * 0.5, fy(BX * 0.5, 0.8) - 6], corner(0.8), [BX + 40, F - 60], [BX + 110, F + 40], [BX + 190, 1100], [-20, 1100]], 0.04, rnd, 2));
    const dim = P(ctx, ragged([corner(0.8), far(0.8), [C2[0] + 110, F - 40], [C2[0] + 300, F + 30], [C2[0] + 380, 1100], [BX + 190, 1100], [BX + 110, F + 40], [BX + 40, F - 60]], 0.04, rnd, 2));
    fill(f, dim, DES.talusShade); fill(f, scree, DES.talus);
    for (const [path, cols, n] of [[scree, ['214,170,126', '150,104,80', '236,204,160', '176,126,96'], 900], [dim, ['120,84,76', '86,58,60', '150,110,96'], 340]]) {
      f.save(); f.clip(path);
      for (let i = 0; i < n; i++) {
        const x = -20 + (C2[0] + 420) * r2(), y = fy(0, 0.78) + (1100 - fy(0, 0.78)) * r2(), l = 6 + 22 * r2();
        f.strokeStyle = `rgba(${pick3(r2, cols)},${(0.2 + 0.36 * r2()).toFixed(2)})`; f.lineWidth = 1.4 + 4 * r2();
        f.beginPath(); f.moveTo(x, y); f.lineTo(x + l * (0.3 + 0.5 * r2()), y + l); f.stroke();
      }
      f.restore();
    }
    for (let i = 0; i < 9; i++) { const x = BX * (0.1 + 1.1 * rnd()), w = 26 + 64 * rnd(); slab(f, ctx, rnd, x, F + 30 * rnd() + (x > BX ? 20 : 26 - 26 * x / BX), w, w * (0.5 + 0.3 * rnd()), sx, rnd() < 0.6 ? -1 : 1, DES_ROCK); }
    for (let i = 0; i < 14; i++) { const x = (BX + 260) * rnd(); thicket(f, rnd, x, fy(Math.min(x, BX), 0.86 + 0.12 * rnd()) + (x > BX ? 30 : 0), 9 + 12 * rnd(), 6 + 6 * rnd(), sx, 0.05, DES.sage); }
    // ---- the ledge: the cap rock jutting out past the face at the brink, its side in shade and shade under it
    const J = [BX + 44, T + 3], J2 = [C2[0] + 36, C2[1] + 2];
    f.save(); f.filter = `blur(${(5 * ctx.S).toFixed(1)}px)`;
    fill(f, P(ctx, [corner(0.03), far(0.03), [far(0.16)[0], far(0.16)[1]], corner(0.2)]), 'rgba(40,22,28,0.5)');
    f.restore();
    fill(f, P(ctx, [[BX - 6, T], J, [J[0] - 5, J[1] + 25], [BX - 2, T + 27]]), '#efd6aa');
    fill(f, P(ctx, [J, J2, [J2[0] - 4, J2[1] + 21], [J[0] - 5, J[1] + 25]]), '#a48468');
    daub(f, ctx, rnd, [[BX - 6, T], J, [J[0] - 5, J[1] + 25], [BX - 2, T + 27]], 0.05, 24, ['#f8e6c2', '#d9b88c', '#efd6aa'], 2.4);
    f.strokeStyle = 'rgba(60,34,34,0.6)'; f.lineWidth = 2.6; f.beginPath(); f.moveTo(BX - 2, T + 27); f.lineTo(J[0] - 5, J[1] + 25); f.lineTo(J2[0] - 4, J2[1] + 21); f.stroke();
    // ---- the top: pale earth laid in level strokes, the trail along it to the brink, scrub, and a saguaro or two
    const top = P(ctx, [[-20, back(-20)], J2, J, [-20, lip(-20)]]), ground = f.createLinearGradient(0, T - 36, 0, T + 2);
    ground.addColorStop(0, DES.earthFar); ground.addColorStop(1, DES.earth);
    fill(f, top, ground);
    f.save(); f.clip(top);
    for (let i = 0; i < 260; i++) {
      const x = (J[0] + 20) * r2() - 20, y = back(x) + (lip(x) - back(x)) * r2(), l = 8 + 40 * r2();
      f.strokeStyle = `rgba(${pick3(r2, ['240,222,188', '236,206,160', '176,122,86', '214,170,120'])},${(0.2 + 0.3 * r2()).toFixed(2)})`; f.lineWidth = 0.8 + 2 * r2();
      f.beginPath(); f.moveTo(x - l, y); f.lineTo(x + l, y + 0.6 * (r2() - 0.5)); f.stroke();
    }
    const way = x => (lip(x) + back(x)) / 2 + 5;
    f.strokeStyle = Restyle.mix(DES.dust, DES.earth, 0.2); f.lineWidth = 7; f.beginPath(); for (let x = -20; x <= BX + 30; x += 40) f.lineTo(x, way(x)); f.stroke();
    for (const dy of [-2.2, 2.2]) { f.strokeStyle = 'rgba(142,96,66,0.4)'; f.lineWidth = 1.2; f.beginPath(); for (let x = -20; x <= BX + 26; x += 40) f.lineTo(x, way(x) + dy); f.stroke(); }
    f.restore();
    f.strokeStyle = 'rgba(250,232,196,0.9)'; f.lineWidth = 2; f.beginPath(); f.moveTo(-20, lip(-20)); f.lineTo(...J); f.lineTo(...J2); f.stroke();
    const grown = [];
    for (let i = 0; i < 70; i++) { const x = (BX - 60) * rnd(), u = rnd(), y = back(x) + (lip(x) - back(x)) * u; if (Math.abs(y - way(x)) > 7) grown.push([y, x, u]); }
    for (const x of [U * (0.04 + 0.05 * rnd()), U * (0.16 + 0.06 * rnd()), U * (0.29 + 0.05 * rnd())]) grown.push([back(x) + 5 + 4 * rnd(), x, -1, rnd()]);
    grown.sort((a, b) => a[0] - b[0]);
    for (const [y, x, u, r] of grown) {
      if (u < 0) saguaro(f, m, rnd, x, y, (300 + 200 * r) * CLIFF.size, sx, 0.12);
      else thicket(f, rnd, x, y - 2 - 2 * u, 5 + 5 * u + 3 * rnd(), 3 + 3 * u, sx, 0.12 * (1 - u), DES.sage);
    }
    for (const g of [out, f, m, SKY && SKY.g]) if (g) g.restore();
    if (!SKY) out.drawImage(LAND.c, 0, 0);
    const place = desPlace(o, ctx, flip, U), path = [];
    for (let x = -20; x <= BX + 20; x += 20) path.push(place([x, way(x)]));
    return { scene: OUT.c, land: SKY ? LAND.c : null, clouds: SKY && SKY.c, clear: MASK.c, flip, U, path, ledge: place([BX + 22, way(BX + 22)]), size: CLIFF.size * (o.view ? o.view[0] : 1) * ctx.S };
  }
  // The desert for these options, painted once and kept: the sky and the land apart, the clouds on a layer that wraps
  // when they drift, clear, a mask of the cactus for the post to leave unbroken, and the trail as points in px from
  // the foot of the frame to the horizon. Drawn in 1080p units. With rim it is the desert's cliff instead.
  function pasDesert(o, ctx) {
    const key = ['desert', ctx.W, ctx.H, o.seed, o.focus, o.mirror, !!o.drift, !!o.rim, o.view, !!o.front, o.outcrop].join('|');
    if (desKept.has(key)) return desKept.get(key);
    if (desKept.size > 5) desKept.clear();
    if (o.rim) { const kept = desCliff(o, ctx); desKept.set(key, kept); return kept; }
    const OUT = ctx.layer(), out = OUT.g, LAND = ctx.layer(), f = LAND.g, MASK = ctx.layer(), m = MASK.g, SKY = o.drift && !o.view ? ctx.layer() : null, NEAR = o.front || o.outcrop ? ctx.layer() : null, U = units(f, ctx), hz = DES_HZ;
    const rnd = Restyle.rng((o.seed || 1) * 17 + 3), coin = rnd() < 0.5, flip = o.mirror ?? coin, sx = flip ? 1 : -1, pick = list => list[Math.floor(rnd() * list.length)];
    const fx0 = (o.focus ? o.focus[0] : ctx.W * 0.42) / ctx.S, fx = flip ? U - fx0 : fx0, fy = (o.focus ? o.focus[1] : 840 * ctx.S) / ctx.S;
    for (const g of [out, m, SKY && SKY.g, NEAR && NEAR.g]) if (g) units(g, ctx);
    for (const g of [out, f, m, SKY && SKY.g, NEAR && NEAR.g]) if (g) { desView(g, o, U); if (flip) { g.translate(U, 0); g.scale(-1, 1); } }
    desSky(out, SKY && SKY.g, U, hz, rnd, sx);
    desRanges(f, U, hz, rnd, sx);
    // ---- mesas and buttes, the furthest first: a long mesa, buttes beside the gap the trail makes for, and a spire
    const gap = U * (0.66 + 0.06 * rnd());
    const stand = [[U * (0.2 + 0.1 * rnd()), 3, 430 + 160 * rnd(), 120 + 40 * rnd(), 0.5], [U * (0.47 + 0.04 * rnd()), 2, 90 + 50 * rnd(), 70 + 30 * rnd(), 0.55],
      [gap - 190 - 60 * rnd(), 6, 170 + 60 * rnd(), 210 + 50 * rnd(), 0.3], [gap + 150 + 50 * rnd(), 5, 110 + 50 * rnd(), 170 + 40 * rnd(), 0.34], [gap + 290 + 40 * rnd(), 5, 34 + 14 * rnd(), 150 + 40 * rnd(), 0.36],
      [U * (0.96 + 0.05 * rnd()), 8, 260 + 80 * rnd(), 150 + 50 * rnd(), 0.28]];
    for (const [cx, dy, w, h, far] of stand.sort((a, b) => b[4] - a[4])) {
      // its shadow lies along the plain away from the light
      soft(f, cx - sx * w * 0.9, hz + dy + 4, w * 1.1, 5 + h * 0.03, '96,70,84', 0.4 * (1 - far));
      butte(f, ctx, rnd, cx, hz + dy, w, h, sx, far);
    }
    // ---- the desert floor: pale and dusty far off, red earth near, its tones laid over it in level strokes
    const floor = f.createLinearGradient(0, hz, 0, 1080);
    floor.addColorStop(0, DES.earthFar); floor.addColorStop(0.16, DES.earth); floor.addColorStop(0.6, DES.earthNear); floor.addColorStop(1, DES.earthDeep);
    f.globalCompositeOperation = 'destination-over'; f.fillStyle = floor; f.fillRect(0, hz, U, 1080 - hz); f.globalCompositeOperation = 'source-over';
    const r2 = Restyle.rng((o.seed || 1) * 17 + 71);
    f.lineCap = 'round';
    for (let i = 0; i < 900; i++) {
      const d = 4 + 456 * r2() ** 1.6, y = hz + d, q = desPerCm(y), x = U * r2(), l = (40 + 200 * r2()) * q, b = 0.06 * (r2() - 0.5);
      f.strokeStyle = `rgba(${pick3(r2, ['240,222,188', '236,206,160', '176,122,86', '150,104,84', '214,170,120'])},${(0.14 + 0.3 * r2()).toFixed(2)})`; f.lineWidth = Math.max(0.8, (3 + 9 * r2()) * q);
      f.beginPath(); f.moveTo(x - l, y - l * b); f.lineTo(x + l, y + l * b); f.stroke();
    }
    // the shadows of clouds lie across it in long bars, cool and violet
    for (let i = 0; i < 5; i++) { const y = hz + 14 + 240 * rnd() ** 1.5; soft(f, U * rnd(), y, (300 + 500 * rnd()) * (0.3 + (y - hz) / 300), 3 + (y - hz) * 0.1, '92,70,92', 0.3); }
    // ---- the trail: two ruts worn pale, from the foot of the frame under the rider and away to the gap
    const path = [];
    {
      // the curve as points, by walking a line drawn along it
      const knots = [[fx - 620, 1140], [fx - 420, fy + 120], [fx - 170, fy + 22], [fx, fy], [fx + 190, fy - 30], [Math.max(fx + 380, gap - 240), hz + 86], [gap - 50, hz + 38], [gap + 8, hz + 14], [gap, hz + 3]];
      for (let i = 0; i < knots.length - 1; i++) {
        const p0 = knots[Math.max(0, i - 1)], p1 = knots[i], p2 = knots[i + 1], p3 = knots[Math.min(knots.length - 1, i + 2)];
        for (let k = 0; k < 14; k++) {
          const t = k / 14, c = j => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t * t * t);
          path.push([c(0), c(1)]);
        }
      }
      path.push(knots[knots.length - 1]);
    }
    const wide = y => 170 * desPerCm(y), onTrail = (x, y, pad = 1) => path.some(([px, py]) => Math.abs(py - y) < 6 + wide(y) * 0.2 && Math.abs(px - x) < wide(py) * 0.5 * pad + 4);
    for (let i = 1; i < path.length; i++) {
      const [x0, y0] = path[i - 1], [x1, y1] = path[i], w0 = wide(y0), w1 = wide(y1);
      fill(f, P(ctx, [[x0 - w0 / 2, y0 + 1], [x0 + w0 / 2, y0 + 1], [x1 + w1 / 2, y1 - 1], [x1 - w1 / 2, y1 - 1]]), Restyle.mix(DES.dust, DES.earth, 0.25 + 0.3 * Math.min(1, (y0 - hz) / 300)));
    }
    for (const [x, y] of path) {
      const w = wide(y), q = desPerCm(y);
      if (w < 3) continue;
      // its edges are broken, the ruts are darker, and dust lies pale between them
      for (let k = 0; k < 5; k++) {
        const u = r2() - 0.5, l = (10 + 40 * r2()) * q;
        f.strokeStyle = `rgba(${Math.abs(u) > 0.36 ? pick3(r2, ['214,170,120', '176,122,86']) : pick3(r2, ['246,232,200', '226,202,160'])},${(0.3 + 0.4 * r2()).toFixed(2)})`; f.lineWidth = Math.max(0.8, (3 + 6 * r2()) * q);
        f.beginPath(); f.moveTo(x + u * w * 1.2 - l, y + (r2() - 0.5) * 12 * q); f.lineTo(x + u * w * 1.2 + l, y + (r2() - 0.5) * 12 * q); f.stroke();
      }
    }
    for (const side of [-0.27, 0.27]) {
      const half = y => Math.max(0.5, 8 * desPerCm(y)), there = path.map(([x, y]) => [x + side * wide(y) - half(y), y]), back = path.map(([x, y]) => [x + side * wide(y) + half(y), y]).reverse();
      fill(f, P(ctx, [...there, ...back]), 'rgba(142,96,66,0.4)');
    }
    // ---- what grows and lies on it, far to near: scrub thick far off and thin near, saguaros, stones
    const things = [];
    for (let i = 0; i < 420; i++) {
      const d = 5 + 440 * rnd() ** 2.1, y = hz + d, x = U * (rnd() * 1.1 - 0.05);
      if (onTrail(x, y, 1.5) || (Math.abs(x - fx) < 200 * desPerCm(fy) && y > fy - 40 && y < fy + 90)) continue;
      things.push([y, rnd() < (y > 940 ? 0.4 : 0.6) ? 'sage' : rnd() < 0.55 ? 'grass' : 'stone', x, rnd()]);
    }
    // saguaros stand singly, a few of them, none between us and the rider
    for (let i = 0; i < 7; i++) {
      const d = 14 + 120 * rnd() ** 1.3, y = hz + d, x = U * (0.03 + 0.94 * rnd());
      if (onTrail(x, y, 3) || (Math.abs(x - fx) < 330 && y > fy - 150)) continue;
      things.push([y, 'saguaro', x, rnd()]);
    }
    // the tall one that frames the picture, on the side the light comes from, with prickly pear and yucca at its foot
    const tall = U * (0.1 + 0.05 * rnd());
    things.push([930, 'tall', tall, rnd()], [962, 'pear', tall + 120 + 40 * rnd(), rnd()], [985, 'yucca', tall - 110, rnd()], [905, 'pear', U * (0.93 + 0.04 * rnd()), rnd()], [1010, 'yucca', U * (0.83 + 0.05 * rnd()), rnd()]);
    // rock breaks through the floor on the other side: slabs of sandstone, the largest nearest us
    const rx = U * (0.7 + 0.04 * rnd());
    for (let i = 0, n = 4 + Math.floor(rnd() * 2), x = rx; i < n; i++) { const w = 230 - i * 34 + 60 * rnd(); things.push([900 - i * 16 + 24 * rnd(), 'rock', x + w / 2, rnd(), w]); x += w * (0.5 + 0.3 * rnd()); }
    const open = things.filter(t => !(['sage', 'grass'].includes(t[1]) && t[2] > rx - 60 && t[2] < rx + 560 && t[0] > 800 && t[0] < 960));
    things.length = 0; things.push(...open);
    // what is nearer than the rider can be kept apart, and an outcrop stands there, beside the trail
    const crop = o.outcrop && { x: flip ? U - o.outcrop[0] : o.outcrop[0], y: fy + 40, w: o.outcrop[1], h: o.outcrop[2] };
    if (NEAR) things.push([fy + 40, 'near', 0, 0]);
    things.sort((a, b) => a[0] - b[0]);
    const lay = (f, [y, kind, x, r, w]) => {
      const q = desPerCm(y), far = ctx.clamp(1 - (y - hz) / 150, 0, 1) * 0.6;
      if (kind === 'sage') { const k = Math.min(q, 1.25); thicket(f, rnd, x, y - 20 * k, (26 + 30 * r) * k, (17 + 14 * r) * k, sx, far * 0.6, DES.sage); }
      else if (kind === 'grass') {
        f.lineCap = 'round';
        for (let k = 0, n = 9 + Math.floor(r * 8); k < n; k++) { const a = -Math.PI / 2 + (rnd() - 0.5) * 1.3, l = (22 + 30 * rnd()) * q; f.strokeStyle = tone(DES.dry, 0.35 + 0.6 * rnd()); f.lineWidth = Math.max(0.7, 1.6 * q); f.beginPath(); f.moveTo(x + (rnd() - 0.5) * 16 * q, y); f.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); f.stroke(); }
      } else if (kind === 'stone') {
        const rr = (8 + 16 * r) * q;
        soft(f, x - sx * rr * 0.9, y + rr * 0.3, rr * 1.5, rr * 0.6, '70,44,36', 0.55);
        f.fillStyle = desFar(DES.cliffShade, far); f.beginPath(); f.ellipse(x, y, rr, rr * 0.62, 0, 0, TAU); f.fill();
        f.fillStyle = desFar(DES.cliff, far); f.beginPath(); f.ellipse(x + sx * rr * 0.2, y - rr * 0.16, rr * 0.76, rr * 0.44, 0, 0, TAU); f.fill();
        f.fillStyle = desFar(DES.cliffLit, far); f.beginPath(); f.ellipse(x + sx * rr * 0.34, y - rr * 0.28, rr * 0.4, rr * 0.2, 0, 0, TAU); f.fill();
      } else if (kind === 'saguaro') saguaro(f, m, rnd, x, y, (240 + 260 * r) * q, sx, far);
      else if (kind === 'tall') saguaro(f, m, rnd, x, y, 440 * q, sx, 0);
      else if (kind === 'pear') pricklyPear(f, m, rnd, x, y, 46 * q, sx);
      else if (kind === 'yucca') yucca(f, ctx, rnd, x, y, 70 * q, sx);
      else if (kind === 'rock') { soft(f, x - sx * w * 0.5, y + 4, w * 0.9, w * 0.14, '70,44,36', 0.6); slab(f, ctx, rnd, x, y, w, w * (0.42 + 0.3 * r), sx, r < 0.6 ? -1 : 1, DES_ROCK); }
    };
    // from there on they go on a layer of their own, the outcrop first, to be laid over the figures
    let on = f;
    for (const thing of things) {
      if (thing[1] !== 'near') { lay(on, thing); continue; }
      on = NEAR.g;
      if (!crop) continue;
      soft(f, crop.x - sx * crop.w * 0.8, crop.y + 6, crop.w * 1.2, 16, '70,44,36', 0.5);
      butte(on, ctx, Restyle.rng((o.seed || 1) * 17 + 131), crop.x, crop.y, crop.w, crop.h, sx, 0);
    }
    for (const g of [out, f, m, SKY && SKY.g, NEAR && NEAR.g]) if (g) g.restore();
    if (!SKY) out.drawImage(LAND.c, 0, 0);
    const at = desPlace(o, ctx, flip, U), ends = crop && [at([crop.x - crop.w / 2, crop.y - crop.h]), at([crop.x + crop.w / 2, crop.y])];
    const kept = { scene: OUT.c, land: SKY ? LAND.c : null, clouds: SKY && SKY.c, clear: MASK.c, flip, U, path: path.filter(([, y]) => y <= 1080).reverse().map(at),
      front: NEAR && NEAR.c, outcrop: crop && { left: Math.min(ends[0][0], ends[1][0]), right: Math.max(ends[0][0], ends[1][0]), top: ends[0][1], foot: ends[1][1] } };
    desKept.set(key, kept);
    return kept;
  }
  const desKept = new Map();
  const pick3 = (r, list) => list[Math.floor(r() * list.length)];
  Restyle.add({
    name: 'pastoral', title: 'Pastoral river landscape', family: 'masters',
    // frame false leaves off the gilt frame and the wall, and fills the screen with the painting. crisp, from 0 to 1,
    // keeps the subject as sharply as it was drawn, for figures painted with detail of their own. drift moves the
    // scene's clouds across the sky, and across the river that mirrors them, in px a second at 1080p. wind stirs the
    // leaves of trees and bushes, by about that many px at 1080p, and a film can change it from frame to frame. rise
    // lifts the scene's river by that many cm, over its sandbars, its beach and its low banks. storm, from 0 to 1,
    // brings a grey overcast over the sky and the river, and rain, from 0 to 1, breaks the river's mirror as rain
    // does and loses the far shore in a haze, leaving the near one clear. A film whose weather turns gives rise and
    // storm from its first frame, 0 before it does, and changes them. waves are flood waves coming down the river,
    // each [reach, cm, seed, lift]: its front has come that far down the river's flow from its far water, by its
    // channels and round its sandbars, its crest stands cm high, and it leaves the river lift cm higher behind it,
    // which is cm unless given. A film moves each wave's reach from 0 to the scene's past(), then adds its lift to
    // rise. They need rise given.
    defaults: { frame: true, crisp: 0, drift: 0, wind: 0 },
    post: [HEIGHT, PASTORAL],
    uniforms: (o, t, ctx) => ({ hr1: 46 * ctx.S, hr2: 14 * ctx.S, hr3: 26 * ctx.S, hz: o.own ? (o.scene !== 'desert' ? PAS_HZ : o.view ? 540 + ((o.rim ? CLIFF.hz : DES_HZ) - o.view[2]) * o.view[0] : o.rim ? CLIFF.hz : DES_HZ) * ctx.S : o.horizon || 720 * ctx.S, haze: o.own ? 0.15 : 0.22, crisp: o.crisp || 0, wind: o.wind || 0, rain: o.rain || 0 }),
    paint: { line: 0, shade: 0.22, dark: '#26302a' },
    box: pasBox,
    // scene 'desert' gives the style's desert in place of its river: mesas and buttes, saguaros, sagebrush and a
    // trail, with focus the place on the trail where the figure rides, and seed, mirror and drift as for the river.
    // With rim true it is the desert's cliff instead: a mesa seen from beside it, its whole face in the frame down
    // to a canyon, with figures on its top all one size. view, as [how much larger, x, y], looks closer at either
    // scene about a place in it, in px at 1080p, and paints it at that size. front true leaves all that is nearer than
    // the rider off the backdrop, and the scene's front(f, m) lays it over what a film has drawn, so a rider passes
    // behind the brush and rock in the foreground. outcrop, as [x, width, height] in px at 1080p, does the same and
    // stands a butte there too, beside the trail.
    // The style's own river scene, from pasScene, with the land mirrored in the water. It is painted once for each
    // seed and place, and kept. Given the masks, it marks the river in the light mask, so the post leaves the water
    // clear. wade true ends the sandy spit short of the figure, who stands in the shallows, and mirror true or false
    // sets which way round the scene lies. With drift the clouds cross the sky behind the land, and their mirror
    // crosses the open water. With rise the river stands that much higher, and waves come down it.
    backdrop(f, t, o, ctx, m) {
      if (o.scene === 'desert') {
        // the desert: its clouds cross behind the land, and its cactus is left unbroken by the leaves
        const kept = pasDesert(o, ctx), dx = ((((o.drift || 0) * ctx.S * t) % ctx.W) + ctx.W) % ctx.W;
        f.drawImage(kept.scene, 0, 0);
        if (kept.clouds) { for (const x of [dx, dx - ctx.W]) f.drawImage(kept.clouds, x, 0); f.drawImage(kept.land, 0, 0); }
        if (m) m.light.drawImage(kept.clear, 0, 0);
        return;
      }
      const kept = pasKept(o, ctx), { W, H } = ctx;
      f.drawImage(kept.scene, 0, 0);
      if (kept.clouds) {
        // a layer that wraps, moved along, over the sky, and turned over on the open water
        const T = kept.temp, across = (layer, dx, a, mirrored) => {
          f.save(); f.globalAlpha = a; f.beginPath(); f.rect(0, 0, W, kept.top + 8 * ctx.S); f.clip();
          for (const x of [dx, dx - W]) f.drawImage(layer, x, 0);
          f.restore();
          T.g.setTransform(1, 0, 0, 1, 0, 0); T.g.globalCompositeOperation = 'source-over'; T.g.clearRect(0, 0, W, H);
          T.g.translate(0, 2 * kept.top); T.g.scale(1, -1);
          for (const x of [dx, dx - W]) T.g.drawImage(layer, x, 0);
          T.g.setTransform(1, 0, 0, 1, 0, 0); T.g.globalCompositeOperation = 'destination-in'; T.g.drawImage(kept.open, 0, 0);
          f.save(); f.globalAlpha = a * mirrored; f.drawImage(T.c, 0, 0); f.restore();
        }, wrap = v => ((v % W) + W) % W, drift = (o.drift || 0) * ctx.S * t;
        across(kept.clouds, wrap(drift), 1, 0.92);
        // the overcast comes over the clouds, and moves faster than they do
        if (kept.deck && o.storm > 0) across(kept.deck, wrap(drift * 2.5), Math.min(1, o.storm), 0.9);
        // rain loses the far water, and the far land behind the near
        const lost = 0.7 * Math.min(1, o.rain || 0);
        if (lost > 0) {
          const far = f.createLinearGradient(0, kept.top, 0, kept.top + 150 * ctx.S);
          far.addColorStop(0, `rgba(${PAS_MIST},${lost.toFixed(3)})`); far.addColorStop(1, `rgba(${PAS_MIST},0)`);
          f.fillStyle = far; f.fillRect(0, kept.top, W, 150 * ctx.S);
        }
        f.drawImage(kept.land, 0, 0);
        if (lost > 0 && kept.haze) { f.save(); f.globalAlpha = lost; f.drawImage(kept.haze, 0, 0); f.restore(); }
        // the waves go on over the land, and the rain loses the far ones as it does the far water
        if (kept.surf) {
          f.drawImage(kept.surf, 0, 0);
          if (lost > 0) {
            T.g.setTransform(1, 0, 0, 1, 0, 0); T.g.globalCompositeOperation = 'source-over'; T.g.clearRect(0, 0, W, H);
            const far = T.g.createLinearGradient(0, kept.top, 0, kept.top + 150 * ctx.S);
            far.addColorStop(0, `rgba(${PAS_MIST},${lost.toFixed(3)})`); far.addColorStop(1, `rgba(${PAS_MIST},0)`);
            T.g.fillStyle = far; T.g.fillRect(0, 0, W, kept.top + 150 * ctx.S);
            T.g.globalCompositeOperation = 'destination-in'; T.g.drawImage(kept.surf, 0, 0);
            f.drawImage(T.c, 0, 0);
          }
        }
      } else if (kept.surf) f.drawImage(kept.surf, 0, 0);
      if (!m) return;
      // a wave is painted as the land is, and is no mirror
      m.light.drawImage(kept.water, 0, 0);
      if (kept.surf) { m.light.save(); m.light.globalCompositeOperation = 'destination-out'; m.light.drawImage(kept.surf, 0, 0); m.light.restore(); }
    },
    // where things are in that scene, in px, for a film to set its figures in it: path, the way up from the shore to
    // the fortress gate as points a few px apart, starting at the gate, water, a mask of the river, depth(x, y), how
    // many cm the risen river stands over the ground there, and upstream(x, y), the way up the river's open water
    // from a place on it to its far water. For waves: flow(x, y), how far down the river's flow a place lies,
    // past(), the flow by which a wave has left the river in the frame, and pace(y), the px a unit of flow covers
    // at a height in the frame. The desert gives path, its trail as points from where it is lost at the horizon to
    // the foot of the frame, or along the cliff's top to its brink, horizon, scale(y), the px to a cm for a thing
    // standing at a height in the frame, and ledge, the place on the cliff's ledge where a post would stand. It gives
    // front(f, m), and with an outcrop the px of its left, right, top and foot as outcrop.
    places(o, ctx) {
      if (o.scene === 'desert') {
        // the view looks closer at the scene, and what stands in it grows with it
        const kept = pasDesert(o, ctx), [z, , vy] = o.view || [1, 0, 540], at = y => (y / ctx.S - 540) / z + vy;
        // what is near goes on over the figures, and they are no longer the subject where it hides them
        const front = (g, masks) => {
          if (!kept.front) return;
          g.drawImage(kept.front, 0, 0);
          if (masks) { const s = masks.subject; s.save(); s.globalCompositeOperation = 'destination-out'; s.drawImage(kept.front, 0, 0); s.restore(); }
        };
        return { path: kept.path, ledge: kept.ledge, horizon: (540 + ((o.rim ? CLIFF.hz : DES_HZ) - vy) * z) * ctx.S, scale: y => (o.rim ? CLIFF.size : desPerCm(at(y))) * z * ctx.S, outcrop: kept.outcrop, front };
      }
      const kept = pasKept(o, ctx); return { path: kept.path, water: kept.water, depth: kept.deep, upstream: kept.upstream, flow: kept.flow, past: kept.past, pace: kept.pace };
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
