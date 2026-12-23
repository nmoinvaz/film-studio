// Anime: drawing, effects, timing and finish for films that look like Japanese cel animation. Anime is made in stages
// and so is this file. The drawings are inked in lines that swell and taper and painted flat, with a hard edged shadow,
// a second darker one and solid black. The effects are drawn, not simulated: bubbling fire, corkscrewing missiles, focus
// lines, impact frames. The timing holds each drawing for two or three frames of 24. The camera stage then lays the
// cels over a painted ground and adds what paint can't: light shone through from behind, graded shade, soft filters
// and film.
//
//   const A = Anime.create(env), look = Anime.LOOKS.ova;
//   A.cel(g, A.shape(points), { base: '#e8b48c', shade: '#b0725c' }, { shade: [A.shape(shadow)], w: 2.4 });
//   A.head(g, who, { x: 960, y: 420, s: 5, yaw: 0.4, look: [0.3, 0], mouth: 0 });
//   A.fireball(g, 400, 500, 180, { u: 0.4, seed: 3, light: [0.4, -0.8] });
//   A.finish(g, frame, glow, look, t);               // the camera stage, needs js/gl.js and js/shoot.js
//
// Hold a drawing with Anime.koma: draw the figures at koma(t, 3), their quick moves at koma(t, 2), and the camera at t.
// LOOKS are the medium at different times, from 1970s television to today, plus the key animator's pencil sheet. All
// but finish draw on a plain 2D canvas, so they work with js/pix.js too. js/anime3d.js inks and paints 3D models to
// match, and js/restyle/anime.js gives the looks to any flat scene.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Anime = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TAU = Math.PI * 2, FPS = 24;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, u) => a + (b - a) * u;
  const ease = (a, b, v) => { const u = clamp((v - a) / (b - a)); return u * u * (3 - 2 * u); };
  const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const hex = c => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const toHex = a => '#' + a.map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, u) => { const p = hex(a), q = hex(b); return toHex(p.map((v, i) => lerp(v, q[i], u))); };
  const times = (a, b) => { const p = hex(a), q = hex(b); return toHex(p.map((v, i) => v * q[i] / 255)); };
  const rgba = (c, a) => { const [r, g, b] = hex(c); return `rgba(${r},${g},${b},${a})`; };
  // smooth noise over a line, -1 to 1
  const wave = (x, seed = 0) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hash(i + seed * 57), hash(i + 1 + seed * 57), u) * 2 - 1; };

  // ---------- timing ----------
  // the time of the drawing on screen at t, when each is held for n frames of 24: 1 for the camera and the quickest
  // moves, 2 for action, 3 for ordinary acting, 4 and more for weight and size
  const koma = (t, n = 2, fps = FPS) => Math.floor(t * fps / n + 1e-6) * n / fps;
  // which drawing that is, for seeding what changes from one drawing to the next
  const frameNo = (t, n = 2, fps = FPS) => Math.floor(t * fps / n + 1e-6);
  // a move whose timing changes on the way: keys [[time, value, n]], each held on n frames until the next key. The
  // spacing is uneven, most of each move spent near its end, so poses snap and settle
  function modulate(t, keys, snap = 2.6) {
    let i = 0;
    while (i < keys.length - 1 && keys[i + 1][0] <= t) i++;
    const [t0, a, n = 2] = keys[i], next = keys[i + 1];
    if (!next || t < t0) return a;
    const u = clamp((koma(t - t0, n)) / (next[0] - t0));
    return lerp(a, next[1], 1 - Math.pow(1 - u, snap));
  }
  // an eye's blink in three drawings, open, half and shut, at uneven times: 0 open, 1 shut
  function blink(t, { every = 3.4, seed = 1 } = {}) {
    const k = Math.floor(t / every), at = (0.2 + 0.6 * hash(k + seed * 31)) * every, f = Math.floor((t - k * every - at) * FPS / 2);
    return [0.55, 1, 1, 0.45][f] || 0;
  }
  // the mouth's three drawings, shut 0, half 0.5 and open 1, from a voice's loudness 0 to 1, changing on threes
  const lips = (level, t = 0) => (level < 0.12 ? 0 : level < 0.45 || hash(frameNo(t, 3)) < 0.3 ? 0.5 : 1);
  // the camera shaken by a blow at u seconds after it: [dx, dy] in px, a new throw every drawing, up and down more than across
  function shake(u, { size = 26, time = 0.6, n = 2, seed = 1 } = {}) {
    if (u < 0 || u > time) return [0, 0];
    const k = frameNo(u, n), d = (1 - u / time) ** 1.6 * size, s = k % 2 ? 1 : -1;
    return [d * 0.45 * (hash(k * 3.1 + seed) * 2 - 1), d * s * (0.6 + 0.4 * hash(k * 5.3 + seed))];
  }
  // three quick repeats of one pan, then the held picture: 0 to 1 over a move, for a moment the film wants seen three
  // times. u is the time over the whole of it, 0 to 1
  function triple(u) { if (u >= 1) return 1; const k = Math.min(2, Math.floor(u * 3)), v = u * 3 - k; return k < 2 ? ease(0, 0.9, v) * 0.82 : ease(0, 1, v); }

  // ---------- looks ----------
  // ink, skinInk    the line's colour, and the line within skin
  // width           the outline's weight in px at 1080p
  // tint, deep      a paint's shadow is its colour times tint; the second shadow goes toward deep
  // tones           how many flat tones a form gets: 1 no shadow, 2 light and shade, 3 with black
  // koma            how many frames an ordinary drawing is held
  // film            the camera stage: soft (a filter's haze), glow and halo (light through the cel), grain, dust, weave,
  //                 lines soft (softness of the whole picture), sat, lift, gain, tone (a wash over everything), para
  const LOOKS = {
    // 1970s television: a heavy, rough hand-traced line in few bright paints, one shadow, on worn 16 mm film
    tv: { title: '1970s television', ink: '#17110f', skinInk: '#4a1f12', width: 4.2, tint: '#8f86b0', deep: '#2a1c30', tones: 2, koma: 3, inner: 0.9,
      film: { soft: 0.16, glow: 0.5, halo: 0.4, grain: 0.1, dust: 1, weave: 1.6, blur: 1, sat: 1.15, lift: '#120c0a', gain: '#fff6e0', vignette: 0.2, chroma: 0.8 } },
    // 1980s video animation: fine lines, two shadows and solid black, airbrushed glow over dark metal and hot fire
    ova: { title: '1980s video animation', ink: '#07070c', skinInk: '#1c0f10', width: 2, tint: '#646488', deep: '#06070d', tones: 3, koma: 2, inner: 0.65,
      film: { soft: 0.2, glow: 1, halo: 1, grain: 0.07, dust: 0.25, weave: 0.5, blur: 0.5, sat: 1.04, lift: '#04060c', gain: '#fffaf0', vignette: 0.3, chroma: 0.35 } },
    // 1990s film: muted earthy paints, a brown black line, strong black shadow, a soft lens
    film: { title: '1990s film', ink: '#120d0c', skinInk: '#3a1e16', width: 2.2, tint: '#7f7480', deep: '#0d0b0f', tones: 3, koma: 2, inner: 0.6,
      film: { soft: 0.3, glow: 0.8, halo: 1.3, grain: 0.09, dust: 0.15, weave: 0.35, blur: 0.8, sat: 0.74, lift: '#0c1012', gain: '#f3efdf', vignette: 0.34, chroma: 0.5 } },
    // the first years of digital paint: an even, clean line, bright paints, gradient shine, no film at all
    digital: { title: 'Early digital', ink: '#1a1430', skinInk: '#7a3a34', width: 1.7, tint: '#a69cd8', deep: '#4a4488', tones: 2, koma: 3, inner: 0.5,
      film: { soft: 0.12, glow: 0.7, halo: 0.6, grain: 0, dust: 0, weave: 0, blur: 0, sat: 1.32, lift: '#0c0a1e', gain: '#ffffff', vignette: 0, chroma: 0, para: [['#3a5cff', 0.16, -1.57], ['#ff9ad0', 0.12, 1.57]] } },
    // the modern feature: coloured lines, violet shade, a luminous sky, light spilling in from outside the frame
    feature: { title: 'Modern feature', ink: '#241c3c', skinInk: '#8a4238', width: 1.5, tint: '#8c86c8', deep: '#2c2a5c', tones: 2, koma: 2, inner: 0.45, trace: 0.5,
      film: { soft: 0.42, glow: 1.2, halo: 1.6, grain: 0.02, dust: 0, weave: 0, blur: 0, sat: 1.2, lift: '#101638', gain: '#fff8ee', vignette: 0.14, chroma: 0.6, para: [['#ffb070', 0.34, -0.7], ['#2438a8', 0.3, 2.44]], sun: 0.8 } },
    // no shadows and next to no line: everything told by the silhouette and the colour
    flat: { title: 'Shadowless', ink: '#20284a', skinInk: '#c86a50', width: 0, tint: '#ffffff', deep: '#ffffff', tones: 1, koma: 1, inner: 0,
      film: { soft: 0, glow: 0.2, halo: 0, grain: 0, dust: 0, weave: 0, blur: 0, sat: 1.25, lift: '#161a3a', gain: '#ffffff', vignette: 0, chroma: 0 } },
    // pop neon: flat bright cels at night, a violet line, signs that glow, a clean lens
    neon: { title: 'Pop neon', ink: '#1c0a4a', skinInk: '#7a2a5c', width: 2.2, tint: '#9a7cf0', deep: '#3a1c8c', tones: 2, koma: 2, inner: 0.5,
      film: { soft: 0.1, glow: 0.85, halo: 0.55, grain: 0, dust: 0, weave: 0, blur: 0, sat: 1.12, lift: '#0a0424', gain: '#ffffff', vignette: 0.12, chroma: 0.35 } },
    // a key animator's sheet: pencil on punched paper, shadow edges in red and highlights in blue
    genga: { title: 'Key animation', ink: '#101016', skinInk: '#101016', width: 2, tint: '#c8d0ea', deep: '#a8b0d0', tones: 2, koma: 3, inner: 0.9, pencil: 1,
      film: { soft: 0, glow: 0, halo: 0, grain: 0.02, dust: 0, weave: 0, blur: 0, sat: 1, lift: '#000000', gain: '#ffffff', vignette: 0.1, chroma: 0 } },
    // the held memory: the drawing freezes and is painted over in pastel, rough line and rubbed light
    memory: { title: 'Postcard memory', ink: '#2a1a24', skinInk: '#5a2a22', width: 3.4, tint: '#8a6a90', deep: '#2a1830', tones: 3, koma: 99, inner: 0.8, pastel: 1,
      film: { soft: 0.5, glow: 1, halo: 1.4, grain: 0.05, dust: 0, weave: 0, blur: 0.4, sat: 1.1, lift: '#1a0e16', gain: '#fff0d8', vignette: 0.5, chroma: 0, para: [['#ffb860', 0.4, -0.8]] } },
  };

  // ---------- the camera stage ----------
  const FINISH = `
uniform sampler2D src, near, wide, lamp, lampNear, lampWide;
uniform float soft, glow, halo, grain, dust, weave, blurry, sat, vignette, chroma, pencil, pastel, impact, sun, flash, k, seed, invert;
uniform vec3 lift, gain, tone, para1, para2, sunC, ink1, ink2;
uniform float toneA; uniform vec2 paraA1, paraA2, sunAt, jolt;
float luma(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
float speck(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 screen(vec3 a, vec3 b) { return 1. - (1. - a) * (1. - clamp(b, 0., 1.)); }
vec3 at(vec2 u) { return texture(src, u).rgb; }
void main() {
  float fr = floor(t * 24. + .01);
  vec2 u = gl_FragCoord.xy / res, p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  // the film gate: the picture drifts a hair from frame to frame
  u += (vec2(hash(vec2(fr, 1.3)), hash(vec2(fr, 7.9))) - .5) * weave / res * k + jolt / res;
  vec2 d = 1. / res;
  vec3 c = at(u);
  if (chroma > 0.) { vec2 off = (u - .5) * chroma * 2.4 * k * d; c = vec3(at(u + off).r, c.g, at(u - off).b); }
  if (blurry > 0.) { float r = blurry * k; vec3 s = c * 2.; for (int i = 0; i < 8; i++) { float a = float(i) * .7854; s += at(u + vec2(cos(a), sin(a)) * r * d); } c = s / 10.; }
  if (pencil > .5) {
    // drawn on paper: the line where a drawn line is, red where a tone changes, and a light rubbing of the shade
    float l = luma(c), e = 0., ink = 0.;
    vec2 w = d * k * 1.5;
    vec2 j = (vec2(noise(p / (34. * k) + fr * 0.), noise(p / (34. * k) + 40.)) - .5) * 3. * k * d;
    vec3 a = at(u + j + vec2(w.x, 0.)), b = at(u + j - vec2(w.x, 0.)), q = at(u + j + vec2(0., w.y)), r = at(u + j - vec2(0., w.y));
    e = length(a - b) + length(q - r);
    float dark = min(min(luma(a), luma(b)), min(luma(q), luma(r)));
    // a thin dark mark is one line, not an edge down either side of it
    vec2 far = d * k * 6.; float thick = max(max(luma(at(u + j + vec2(far.x, 0.))), luma(at(u + j - vec2(far.x, 0.)))), max(luma(at(u + j + vec2(0., far.y))), luma(at(u + j - vec2(0., far.y)))));
    ink = max(smoothstep(.1, .5, e), (1. - smoothstep(.12, .3, luma(at(u + j)))) * step(.3, thick));
    float tooth = .55 + .45 * noise(p / (1.7 * k)) * noise(p / (.9 * k) + 3.);
    float hatch = smoothstep(.25, .6, sin((p.x + p.y * .62) / (2.6 * k) + 1.4 * noise(p / (30. * k))) * .5 + .5);
    vec3 paper = vec3(.955, .945, .905) - .03 * fbm(p / (240. * k)) - .025 * noise(p / (2.2 * k));
    vec3 pen = dark < .16 ? vec3(.17, .17, .2) : vec3(.78, .2, .2);
    vec3 lampc = texture(lamp, u).rgb;
    if (luma(lampc) > .2) pen = vec3(.2, .42, .82);
    vec3 o1 = paper * mix(vec3(1.), vec3(.82, .86, .95), (1. - smoothstep(.12, .5, luma(c))) * (.55 + .45 * hatch) * .75);
    o1 = mix(o1, pen, clamp(ink * tooth * 1.15, 0., 1.));
    // the punched holes along the top, and the frame ruled round the shot
    vec2 z = p / k; float hole = min(length(z - vec2(res.x / k * .5, 26.)) - 11., min(length(max(abs(z - vec2(res.x / k * .5 - 330., 26.)) - vec2(26., 0.), 0.)) - 9., length(max(abs(z - vec2(res.x / k * .5 + 330., 26.)) - vec2(26., 0.), 0.)) - 9.));
    o1 = mix(o1, vec3(.24, .23, .25), 1. - smoothstep(-.6, .6, hole));
    vec2 fr2 = abs(z - vec2(res.x / k * .5, 560.)) - vec2(res.x / k * .5 - 56., 474.);
    float rule = abs(max(fr2.x, fr2.y)); o1 = mix(o1, vec3(.35, .35, .4), (1. - smoothstep(.5, 1.6, rule)) * .7);
    o = vec4(o1, 1.); return;
  }
  if (pastel > 0.) {
    // painted over by hand: chalk laid in one slant, in patches that overlap, and the dark parts hatched with a brush
    float cellA = .82 + .5 * (noise(floor(p / (210. * k) + .6 * vec2(noise(p / (60. * k)), noise(p / (60. * k) + 5.))) * 7.3) - .5);
    vec2 dir = vec2(cos(cellA), -sin(cellA)), nor = vec2(dir.y, -dir.x);
    vec3 s = vec3(0.); float along = dot(p, dir), across = dot(p, nor);
    vec2 slip = nor * (noise(vec2(along / (46. * k), across / (6. * k))) - .5) * 5.;
    for (int i = -3; i <= 3; i++) s += at(u + vec2(dir.x, -dir.y) * float(i) * 3. * k * d + vec2(slip.x, -slip.y) * k * d);
    s /= 7.;
    float chalk = noise(vec2(along / (38. * k), across / (8. * k))) * .65 + noise(vec2(along / (15. * k), across / (3.4 * k)) + 30.) * .35, tooth = noise(p / (1.5 * k));
    float l = luma(s);
    s *= .9 + .2 * chalk; s += (tooth - .5) * .1 * (.4 + l);
    s = mix(s, s * vec3(.5, .4, .56), smoothstep(.54, .62, chalk) * (1. - smoothstep(.2, .42, l)) * .6);
    s = mix(s, vec3(1., .93, .8), smoothstep(.6, .7, chalk) * smoothstep(.45, .8, l) * .4);
    c = mix(c, mix(s, c, step(luma(c), .07)), pastel);
  }
  // a wash of graded colour from the edge, as an airbrushed cel laid over
  float g1 = clamp(dot(vec2(u.x - .5, .5 - u.y), vec2(cos(paraA1.y), sin(paraA1.y))) + .5, 0., 1.), g2 = clamp(dot(vec2(u.x - .5, .5 - u.y), vec2(cos(paraA2.y), sin(paraA2.y))) + .5, 0., 1.);
  c = screen(c, para1 * paraA1.x * g1 * g1);
  c = mix(c, c * mix(vec3(1.), para2, .8), paraA2.x * g2);
  c = mix(c, tone, toneA);
  // light from behind the cel: the lamp itself burns white, and spills over whatever is round it
  vec3 L = texture(lamp, u).rgb, Ln = texture(lampNear, u).rgb, Lw = texture(lampWide, u).rgb;
  c = screen(c, Ln * glow * .6 + Lw * glow * .85 * halo);
  c = mix(c, screen(c, L * .8 + .25 * step(.4, luma(L))), clamp(luma(L) * 1.4, 0., 1.) * min(glow, 1.));
  // a soft filter over the lens lets the bright parts bleed into the dark
  vec3 nb = texture(near, u).rgb, wb = texture(wide, u).rgb;
  c = mix(c, max(c, screen(c * .92, pow(nb, vec3(1.6)) * .55 + pow(wb, vec3(2.)) * .5)), soft);
  // light coming in from outside the frame, in shafts
  if (sun > 0.) {
    vec2 v = vec2(u.x * res.x / res.y, 1. - u.y) - sunAt; float an = atan(v.y, v.x), r = length(v);
    float ray = .5 + .5 * noise(vec2(an * 9., 3.)) * noise(vec2(an * 23. + t * .12, 8.));
    c = screen(c, sunC * sun * (exp(-r * 1.5) * .9 + ray * exp(-r * .9) * .34));
  }
  c = mix(vec3(luma(c)), c, sat);
  c = lift + c * (gain - lift);
  // an impact frame: the drawing in two flat inks for a frame or two, black where it was dark or the other way round
  if (impact > .5) {
    float l = luma(at(u)), e = step(.36 + .1 * noise(p / (60. * k)), l);
    if (invert > .5) e = 1. - e;
    c = mix(ink1, ink2, e);
  }
  c = screen(c, vec3(flash));
  c *= 1. - vignette * smoothstep(.25, .95, length((u - .5) * vec2(1.15, 1.)) * 1.25);
  if (grain > 0.) { float n = speck(vec3(floor(p), mod(fr, 97.))) - .5, n2 = noise(p / (1.8 * k) + fr * 13.1) - .5; c += (n * .9 + n2 * .3) * grain * (1. - .55 * luma(c)); }
  if (dust > 0.) {
    // specks on the cel stay with a drawing, hairs and scratches with one frame
    vec2 cell = floor(p / (150. * k)); float dr = floor(fr / 3.); vec2 q = fract(p / (150. * k)) - vec2(hash(cell + dr * 3.1), hash(cell + dr * 5.7));
    float sp = step(hash(cell + dr), .035 * dust) * (1. - smoothstep(.004, .016, length(q * vec2(1., .5 + hash(cell)))));
    c = mix(c, vec3(hash(cell + 3.) > .5 ? .95 : .05), sp * .75);
    float sx = hash(vec2(floor(fr / 5.), 4.2)), on = step(hash(vec2(floor(fr / 5.), 9.1)), .16 * dust);
    c += on * (1. - smoothstep(.0, 1.2 * k, abs(p.x - sx * res.x + 2. * k * noise(vec2(p.y / (90. * k), fr))))) * .12 * noise(vec2(p.y / (40. * k), 2.));
  }
  o = vec4(clamp(c, 0., 1.), 1.);
}`;

  function create(env) {
    const W = env.width, H = env.height, K = H / 1080;

    // ---------- lines and shapes ----------
    // Points are [x, y], and [x, y, 1] is a corner; the curve runs smoothly through the rest.
    const ctrl = (p, i, closed) => {
      const n = p.length, at = j => closed ? p[(j + n) % n] : p[clamp(j, 0, n - 1)], a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
      const c1 = b[2] ? [b[0] + (c[0] - b[0]) / 3, b[1] + (c[1] - b[1]) / 3] : [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6];
      const c2 = c[2] ? [c[0] - (c[0] - b[0]) / 3, c[1] - (c[1] - b[1]) / 3] : [c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6];
      return [b, c1, c2, c];
    };
    function shape(pts, closed = true, into = new env.Path2D()) {
      into.moveTo(pts[0][0], pts[0][1]);
      for (let i = 0; i < (closed ? pts.length : pts.length - 1); i++) { const [, a, b, c] = ctrl(pts, i, closed); into.bezierCurveTo(a[0], a[1], b[0], b[1], c[0], c[1]); }
      if (closed) into.closePath();
      return into;
    }
    // points along the same curve, about step px apart
    function sample(pts, step = 5, closed = false) {
      const out = [];
      for (let i = 0; i < (closed ? pts.length : pts.length - 1); i++) {
        const [a, b, c, d] = ctrl(pts, i, closed), n = Math.max(2, Math.ceil(Math.hypot(d[0] - a[0], d[1] - a[1]) / step));
        for (let k = out.length ? 1 : 0; k <= n; k++) { const u = k / n, v = 1 - u; out.push([0, 1].map(q => v * v * v * a[q] + 3 * v * v * u * b[q] + 3 * v * u * u * c[q] + u * u * u * d[q])); }
      }
      return out;
    }
    // an inked line that swells and tapers as a pen's does: w its weight in px, in and out the share of its length
    // spent coming up to weight and leaving it, and rough how far the hand wavers
    function stroke(g, pts, w = 2, { color = '#07070c', in: a = 0.3, out: b = 0.45, closed = false, rough = 0, seed = 1, step } = {}) {
      if (w <= 0 || pts.length < 2) return;
      const p = sample(pts, step || Math.max(3, w * 2), closed), n = p.length, len = [0];
      for (let i = 1; i < n; i++) len.push(len[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
      const L = len[n - 1] || 1, left = [], right = [];
      for (let i = 0; i < n; i++) {
        const q = p[Math.min(n - 1, i + 1)], r = p[Math.max(0, i - 1)], dx = q[0] - r[0], dy = q[1] - r[1], l = Math.hypot(dx, dy) || 1, u = len[i] / L;
        const k = closed ? 1 : Math.pow(a > 0 ? Math.min(1, u / a) : 1, 0.75) * Math.pow(b > 0 ? Math.min(1, (1 - u) / b) : 1, 0.75);
        const h = w * 0.5 * Math.max(0.12, k) * (1 + rough * wave(len[i] / 26, seed)), o = rough * w * 0.35 * wave(len[i] / 60 + 9, seed);
        left.push([p[i][0] - dy / l * (h + o), p[i][1] + dx / l * (h + o)]); right.push([p[i][0] + dy / l * (h - o), p[i][1] - dx / l * (h - o)]);
      }
      const s = new env.Path2D();
      left.forEach((q, i) => (i ? s.lineTo(...q) : s.moveTo(...q)));
      for (let i = n - 1; i >= 0; i--) s.lineTo(...right[i]);
      s.closePath();
      g.fillStyle = color; g.fill(s);
    }
    // a colour's own shadow in a look, and its second, deeper one
    const shadeOf = (c, look = LOOKS.ova) => times(c, look.tint), darkOf = (c, look = LOOKS.ova) => mix(times(c, look.tint), look.deep, 0.7);
    // paints one cel: a flat base, then its shadow shapes, darks and lights cut to it, then its outline. paint is a
    // colour or { base, shade, dark, light, line }; o.shade, o.dark and o.light are lists of paths, o.rim an [offset x,
    // offset y, colour] that leaves an edge of light on the side away from the offset, w the outline
    function cel(g, path, paint, o = {}) {
      const p = typeof paint === 'string' ? { base: paint } : paint, look = o.look || LOOKS.ova;
      g.fillStyle = p.base; g.fill(path);
      const cut = [[o.shade, p.shade || shadeOf(p.base, look), look.tones > 1], [o.dark, p.dark || darkOf(p.base, look), look.tones > 1], [o.light, p.light || '#ffffff', true]].filter(c => c[0] && c[0].length && c[2]);
      if (cut.length || o.rim) {
        g.save(); g.clip(path);
        for (const [list, color] of cut) { g.fillStyle = color; for (const s of list) g.fill(s); }
        if (o.rim) { g.strokeStyle = o.rim[2]; g.lineWidth = Math.hypot(o.rim[0], o.rim[1]) * 2; g.translate(o.rim[0] * 0.55, o.rim[1] * 0.55); g.stroke(path); }
        g.restore();
      }
      const w = o.w ?? look.width * K;
      if (w > 0) { g.strokeStyle = p.line || look.ink; g.lineWidth = w; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(path); }
    }

    // ---------- the head ----------
    // A head is a stack of level slices, so its outline, jaw and features keep their places as it turns. Units are a
    // hundredth of the head from crown to chin, the origin between the eyes, y down and z toward the viewer.
    // Each row is [y, half width, how far forward, how far back].
    const ROWS = [[-40, 25, 23, 31], [-28, 30.5, 31, 34], [-12, 32.8, 35, 34], [-2, 31.4, 31.5, 28], [9, 31.6, 33.5, 9], [20, 29, 33, 4], [30, 25.2, 33.5, 0], [38, 20.5, 32, -5], [45, 13.6, 33, -14], [49.4, 7.6, 32, -22], [51, 3, 30, -26]];
    const row = y => { let i = 0; while (i < ROWS.length - 2 && ROWS[i + 1][0] < y) i++; const a = ROWS[i], b = ROWS[i + 1], u = clamp((y - a[0]) / (b[0] - a[0]), -0.6, 1); return a.map((v, k) => lerp(v, b[k], u)); };

    // who: how a person is drawn.
    //   skin, hair, brow, iris   paints; lip the mouth's inside
    //   wide, jaw, chin          the face's width, the jaw's and the chin's (1 each)
    //   eye { w, h, tilt, gap }  an eye's size, slant and distance apart; brows { h, tilt, thick, low }
    //   nose { len, w }, mouth { w, down }, lines (0 to 1, age and hardness), lash 1 for lashes
    //   style                    a hair style of HAIR; beard 'full', 'stubble' or none; glasses a colour
    // p: how it is posed.
    //   x, y, s, yaw, pitch, roll   where, how large (px a unit), and turned how far, in radians, + toward the right
    //   light (-1 left, 1 right), side (0 to 1, how much of the face is in shade), under true for light from below
    //   look [x, y], blink, wide, mouth (0 shut to 1 open), smile, grit (teeth set), brow (-1 worried to 1 angry), sweat
    //   laugh 0 to 1                a laugh, the eyes shut in arcs and the mouth wide, in front of any beard
    //   back false                  leaves out hair behind the shoulders, for a head over a body already drawn
    //   rim { side, color }         a second light on one edge; glint 0 to 1 a flash over the glasses
    //   wind [x, y], t              what blows the hair, and the time its drawings come from
    function head(g, who, p) {
      const look = p.look3 || p.style || LOOKS.ova, s = p.s || 5, a = p.yaw || 0, b = p.pitch || 0, r = p.roll || 0, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cr = Math.cos(r), sr = Math.sin(r);
      const wide = who.wide || 1, L = p.light || -1, ink = look.ink, soft = who.skin.line || look.skinInk, w = (look.width || 1) * K * clamp(s / 5, 0.55, 1.7);
      const P = (x, y, z = 0) => { const X = x * ca + z * sa, Z = z * ca - x * sa, Y = y * cb - Z * sb; return [p.x + (X * cr - Y * sr) * s, p.y + (X * sr + Y * cr) * s]; };
      const half = y => { const q = row(y), low = clamp((y - 8) / 30); return q[1] * wide * lerp(1, lerp(who.jaw || 1, who.chin || 1, ease(34, 48, y)), low); };
      const front = (x, y) => { const q = row(y), h = half(y) + 1.5; return q[2] * Math.sqrt(Math.max(0, 1 - (x / h) ** 2)); };
      const F = (x, y, out = 0) => P(x, y, front(x, y) + out);
      // the outline's x at a height, on the side sg, from the slice's reach that way
      const edge = (y, sg) => { const q = row(y), h = half(y) * ca, far = sg * sa > 0; if (far) return sg * Math.hypot(h, q[2] * sa); return q[3] >= 0 ? sg * Math.hypot(h, q[3] * sa) : -q[3] * sa + sg * h; };
      const E = (y, sg) => { const X = edge(y, sg), Y = y * cb - 18 * sb * (y < 20 ? 0.4 : 1); return [p.x + (X * cr - Y * sr) * s, p.y + (X * sr + Y * cr) * s]; };
      const line = (pts, k = 1, o = {}) => stroke(g, pts, w * k, { color: ink, ...o });
      const skin = who.skin, shade = skin.shade || shadeOf(skin.base, look), dark = skin.dark || darkOf(skin.base, look), tones = look.tones > 1;
      const sty = HAIR[who.style] || HAIR.crop, wind = p.wind || [0, 0];
      const H3 = { P, F, E, line, g, s, w, ink, look, who, p, L, wind, edge, half, ca, sa, wave: (i, k = 1) => (wind[0] || wind[1] ? k * (0.6 + 0.4 * Math.sin((p.t || 0) * 9 + i * 1.3)) : 0) };

      if (sty.back && p.back !== false) sty.back(H3);
      // the neck, with the jaw's shadow across it
      if (p.neck !== 0) {
        const nw = (who.neck || 1) * 15.5, n0 = P(-nw, 34, -4), n1 = P(nw, 34, -4), n2 = P(nw + 3, 74, -10), n3 = P(-nw - 3, 74, -10), neck = shape([[...n0, 1], [...n1, 1], [...P(nw - 0.5, 56, -6)], [...n2, 1], [...n3, 1], [...P(-nw + 0.5, 56, -6)]]);
        const d = 8 * sa, sh = shape([[...P(-26, 30, 4), 1], [...P(26, 30, 4), 1], [...P(nw + 4, 56 - L * 4, 0), 1], P(6 + d, 61, 4), [...P(-nw - 4, 56 + L * 4, 0), 1]]);
        cel(g, neck, skin, { look, w, shade: [sh], dark: look.tones > 2 ? [shape([[...P(-26, 30, 4), 1], [...P(26, 30, 4), 1], [...P(nw + 4, 47 - L * 3, 0), 1], P(4 + d, 53, 4), [...P(-nw - 4, 47 + L * 3, 0), 1]])] : [] });
        if (who.lines) { line([P(-9, 52, 2), P(-4, 66, 0), P(-1.5, 73, 0)], 0.55, { color: soft }); line([P(9, 52, 2), P(4, 66, 0), P(1.5, 73, 0)], 0.55, { color: soft }); }
      }
      // the ears, out from the side of the head, the far one hidden once it turns
      const ears = () => { for (const sg of [-1, 1]) {
        if (sg * sa > 0.32) continue;
        const k = who.ear || 1, e = (u, y) => P(sg * (31.2 * wide + 0.36 * u), 2 + (y - 2) * 0.84, 1 - u * 0.8);
        const o = [[...e(-1, -6), 1], e(4 * k, -10.5 * k), e(11 * k, -9 * k), e(13.5 * k, -2), e(11 * k, 6), e(7.5 * k, 12), e(4, 16.5 * k), e(0, 15), [...e(-2, 11), 1]];
        cel(g, shape(o), skin, { look, w: w * 0.9, shade: tones ? [shape([e(-2, -5), e(4, -6), e(8.5, -4), e(7.5, 2), e(4.5, 7), e(1, 11), e(-2, 10)])].concat(sg !== L ? [shape(o)] : []) : [] });
        line([e(3, -6), e(8.4, -5.6), e(9.6, 0), e(6, 6)], 0.6, { color: soft }); line([e(3.4, -1), e(6, 1), e(3.6, 6)], 0.6, { color: soft });
      } };
      if (!sty.ears) ears();

      // the face
      const ys = [-40, -34, -28, -20, -12, -7, -2, 4, 9, 15, 20, 25, 30, 34, 38, 42, 45, 47.5, 49.4, 51];
      const outline = [...ys.map(y => E(y, 1)), ...[...ys].reverse().map(y => E(y, -1))], face = shape(outline);
      const S = -L, st = p.side ?? 0.35, shades = [], darks = [], lights = [];
      if (tones) {
        // the side away from the light: its edge runs down the brow, into the eye socket, over the cheek and to the chin
        const e = (x, y) => F(S * x, y), k = lerp(33, 3, st);
        if (st > 0) shades.push(shape([[...e(k + 2, -44), 1], e(k + 1, -28), e(k - 1, -13), [...e(k + 3, -6), 1], e(k + 5, 3), e(k + 1.5, 9), e(k - 1, 14), e(k + 0.5, 21), e(k - 1, 27), e(Math.max(7, k - 6), 36), e(Math.max(5, k - 13), 45), [...e(Math.max(3, k - 18), 54), 1], [...P(S * 60, 56), 1], [...P(S * 60, -46), 1]]));
        // the hair's shadow on the forehead, the sockets under the brows, the side and underside of the nose, the lip
        if (sty.shadow) shades.push(shape(sty.shadow(H3)));
        const n = who.nose || {}, nl = (n.len || 1) * 24, nw = (n.w || 1) * 5.4;
        for (const sg of [-1, 1]) shades.push(shape([[...F(sg * 5.4, -5), 1], F(sg * 12, -7.5), F(sg * 20, -7), [...F(sg * 22.5, -3), 1], F(sg * 15, -3.4), F(sg * 9.5, 0.5), [...F(sg * 5.4, 4), 1]]));
        shades.push(shape([[...F(S * 4.6, -6, 1), 1], [...F(S * 2.2, 2, 3), 0], F(S * 2.1, nl * 0.6, 7), [...F(S * 1.2, nl * 0.84, 11), 1], [...F(-S * nw * 0.55, nl * 0.98, 7), 1], F(0, nl * 1.02, 8), [...F(S * nw, nl * 0.98, 4), 1], F(S * nw * 1.05, nl * 0.82, 3), F(S * 5.2, nl * 0.5, 1), [...F(S * 6.4, 3), 1]]));
        shades.push(shape([[...F(-4.8, 37.8, 1), 1], F(0, 37.4, 2), [...F(4.8, 37.8, 1), 1], F(0, 40, 1)]));
        if (who.lines > 0.3) for (const sg of [-1, 1]) shades.push(shape([[...F(sg * 26.4, 10), 1], F(sg * 21.4, 16), [...F(sg * 17, 28), 1], F(sg * 21.6, 20.6)]));
        if (look.tones > 2) darks.push(shape([[...F(S * 4.4, -5.5, 1), 1], [...F(S * 2.6, 1, 2), 0], [...F(S * 3.4, 8, 3), 1], F(S * 6, 3), [...F(S * 9, -4), 1]]));
        if (p.under) lights.length = 0;
      }
      const rim = p.rim && p.rim.side ? [-p.rim.side * -2.6 * s * 0.55, 0, p.rim.color] : null;
      cel(g, face, skin, { look, w: 0, shade: shades, dark: darks });
      if (rim) { g.save(); g.clip(face); g.fillStyle = p.rim.color; const q = p.rim.side; g.fill(shape([...ys.slice(2).map(y => E(y, q)), ...[...ys.slice(2)].reverse().map(y => { const e0 = E(y, q), k = 2.2 + 1.2 * Math.sin(y * 0.31) + (y > -4 && y < 14 ? 1.4 : 0); return [e0[0] - q * k * s * cr, e0[1] - q * k * s * sr]; })])); g.restore(); }
      // stubble or a beard's shade under the line work
      if (who.beard === 'stubble') { g.save(); g.clip(face); g.globalAlpha = 0.1; g.fillStyle = who.hair.base; g.fill(shape([[...F(-27, 14), 1], F(-21, 26), F(-12, 28.4), F(-6, 27.6), F(0, 28.6), F(6, 27.6), F(12, 28.4), F(21, 26), [...F(27, 14), 1], [...P(34, 60, 10), 1], [...P(-34, 60, 10), 1]])); g.globalAlpha = 0.5; for (let i = 0; i < 120; i++) { const x = (hash(i * 3.3) - 0.5) * 50, y = lerp(26 - Math.max(0, Math.abs(x) - 12) * 0.8, 51, hash(i * 7.9)); if (Math.abs(x) < 11 && y > 29.5 && y < 38) continue; const q = F(x, y); stroke(g, [q, [q[0] + x * 0.012 * s, q[1] + 1.1 * s]], w * 0.42, { color: who.hair.base, in: 0.1, out: 0.7 }); } g.restore(); }
      line([...ys.slice(4).map(y => E(y, -1)), ...ys.slice(4).reverse().map(y => E(y, 1))], 1.15, { in: 0.12, out: 0.12 });

      // the eyes
      const ey = who.eye || {}, ew = (ey.w || 1) * 6.6, eh = (ey.h || 1) * 4, gap = (ey.gap || 1) * 14.6, tilt = ey.tilt ?? 1, bl = p.blink || 0, open = (1 - bl) * (1 + 0.35 * (p.wide || 0)), lk = p.look || [0, 0];
      const br = who.brows || {}, bt = p.brow ?? 0.4;
      for (const sg of [-1, 1]) {
        if (sg * sa < -0.92) continue;
        const Q = (x, y) => F(sg * (gap + x), 1.5 + y - tilt * (x / ew) * 0.9), ty = -eh * open, squint = 0.6 * Math.max(0, bt) * eh * 0.4;
        const top = [Q(-ew, 1.6), Q(-ew * 0.62, lerp(1.5, ty * 0.72 + squint, open)), Q(-ew * 0.05, lerp(1.7, ty + squint * 0.6, open)), Q(ew * 0.6, lerp(1.4, ty * 0.78, open)), Q(ew, 0.2)], lo = 0.55 + 0.45 * (ey.h || 1), bot = [Q(ew, 0.2), Q(ew * 0.62, 2 * lo), Q(0, 2.7 * lo), Q(-ew * 0.6, 2.5 * lo), Q(-ew, 1.6)];
        if (p.laugh > 0.5) { line([Q(-ew * 1.02, 2.4), Q(-ew * 0.56, -0.7), Q(0, -1.9), Q(ew * 0.58, -0.6), Q(ew * 1.12, 2.2)], 2.7 * (ey.lid || 1), { in: 0.3, out: 0.3 }); line([Q(-ew * 0.7, 5), Q(0, 4), Q(ew * 0.8, 5.2)], 0.7, { color: soft, in: 0.5, out: 0.5 }); if (who.lash) line([Q(ew * 0.95, 1.6), Q(ew * 1.5, 0.4)], 1.4, { in: 0, out: 0.9 }); }
        const eye = shape([[...top[0], 1], top[1], top[2], top[3], [...top[4], 1], bot[1], bot[2], bot[3]]);
        if (bl < 0.9 && !(p.laugh > 0.5)) {
          g.fillStyle = who.white || '#eceaf0'; g.fill(eye);
          g.save(); g.clip(eye);
          const [ix, iy] = Q(sg * lk[0] * 3.4 + 0.2, lk[1] * 2.2 - 0.4), ir = (ey.iris || 1) * 3.7 * s, sq = lerp(1, 0.72, clamp(Math.abs(sa - sg * 0.18) * 1.1)), iris = who.iris || '#4a5a78';
          const disc = (rx, ry, x = ix, y = iy) => { g.beginPath(); g.ellipse(x, y, rx, ry, r, 0, TAU); g.fill(); };
          g.fillStyle = ink; disc(ir * sq * 1.08, ir * 1.12);
          g.fillStyle = iris; disc(ir * sq * 0.9, ir * 0.94);
          g.fillStyle = mix(iris, '#05050a', 0.62); g.beginPath(); g.ellipse(ix, iy - ir * 0.36, ir * sq * 0.92, ir * 0.7, r, 0, TAU); g.fill();
          g.fillStyle = '#04040a'; disc(ir * sq * 0.42, ir * 0.46);
          // the lid's shadow over the ball of the eye
          g.fillStyle = rgba(mix(shade, '#10101c', 0.4), 0.55); g.fill(shape([top[0], top[1], top[2], top[3], top[4], ...[...top].reverse().map(q => [q[0], q[1] + 1.5 * s])]));
          g.fillStyle = '#ffffff'; disc(ir * 0.24, ir * 0.27, ix - L * -ir * 0.34, iy - ir * 0.36);
          if (p.shine) disc(ir * 0.13, ir * 0.13, ix + L * -ir * 0.36, iy + ir * 0.4);
          g.restore();
        }
        // the upper lid is the heaviest line in the face; the lower barely there
        if (!(p.laugh > 0.5)) {
        line(top, 2.5 * (ey.lid || 1), { in: 0.25, out: 0.12 }); line([top[3], top[4], Q(ew * 1.18, who.lash ? -1.6 : 1)], 1.8, { in: 0.2, out: 0.8 });
        if (who.lash) for (const [u, v] of [[0.72, -3.2], [0.95, -2.8]]) line([Q(ew * u, ty * 0.6), Q(ew * (u + 0.34), ty * 0.6 + v)], 1.2, { in: 0, out: 0.9 });
        line([bot[1], bot[2], bot[3]], 0.7, { color: soft, in: 0.5, out: 0.5 });
        line([Q(-ew * 0.8, ty * 1.1 - 1.2), Q(0, ty - 2.4 + squint), Q(ew * 0.85, ty * 0.6 - 1.8)], 0.6, { color: soft, in: 0.5, out: 0.3 });
        }
        if (who.lines) { line([Q(-ew * 0.9, 3.6), Q(-ew * 0.1, 6 + who.lines), Q(ew * 0.7, 4.8)], 0.6 * who.lines + 0.2, { color: soft, in: 0.4, out: 0.6 }); if (who.lines > 0.6) for (const v of [1.4, 3.4]) line([Q(ew * 1.25, v), Q(ew * 1.75, v * 1.5)], 0.5, { color: soft }); }
        // the brow: a tapered shape, low and knit when angry
        const by = -7.4 + (br.low || 0) * 2, bh = (br.thick || 1) * 2.7, B = (x, y) => F(sg * (gap + x), by + y + (ew - x) / (2 * ew) * 3.6 * bt - (x / ew) * 1.2 * (br.tilt ?? 1), 1);
        cel(g, shape([[...B(-ew * 1.2, bh * 0.62), 1], [...B(-ew * 1.12, -bh * 0.5), 1], B(-ew * 0.4, -bh * 0.66), [...B(ew * 0.5, -bh * 0.92 - (br.arch || 0)), 1], [...B(ew * 1.55, 1.1), 1], B(ew * 0.5, bh * 0.02), B(-ew * 0.4, bh * 0.42)]), who.brow || who.hair, { look, w: w * 0.55 });
        if (bt > 0.45) line([F(sg * 3.6, -9), F(sg * 2.7, -5.5, 1), F(sg * 4, -2)], 0.8 * bt, { color: soft, in: 0.4, out: 0.6 });
      }

      // the nose: one line down the shaded side of the bridge, the tip and a nostril
      const n = who.nose || {}, nl = (n.len || 1) * 24, nw = (n.w || 1) * 5.4;
      const N = Math.abs(sa) > 0.28 ? Math.sign(sa) : S, tn = clamp(Math.abs(sa) * 1.6);
      line([F(N * lerp(2.6, 3.4, tn), lerp(nl * 0.32, -6, tn), 2), F(N * 2.4, nl * 0.3, 4.6), F(N * 2.2, nl * 0.62, 9), F(N * 1.7, nl * 0.88, 14), ...(tn > 0.4 ? [F(N * 0.6, nl * 0.99, 12)] : [])], lerp(0.7, 1.15, tn), { color: tn > 0.4 ? ink : soft, in: 0.6, out: 0.2 });
      line([F(-nw * 0.5, nl * 0.97, 6), F(0, nl * 1.03, 9), F(nw * 0.55, nl * 0.97, 6)], 0.9, { color: ink, in: 0.4, out: 0.4 });
      for (const sg of [-1, 1]) if (sg * sa > -0.55) line([F(sg * nw * 0.98, nl * 0.8, 3), F(sg * nw * 1.12, nl * 0.92, 3), F(sg * nw * 0.7, nl * 1.0, 4)], 0.8, { color: sg === S ? ink : soft, in: 0.5, out: 0.4 });

      // the mouth
      const mo = who.mouth || {}, mw = (mo.w || 1) * 9.6, my = 33, om = p.mouth || 0, sm = (p.smile || 0) - (mo.down ?? 0.3);
      const M = (x, y) => F(x, my + y - sm * 1.1 * (Math.abs(x) / mw) ** 2, 1.5);
      if (p.laugh) { /* drawn below, over the beard */ } else if (om > 0.05 || p.grit) {
        const oh = p.grit ? 2.6 : 7.5 * om, narrow = 1 - 0.22 * om, hole = [[...M(-mw * narrow, 0), 1], M(-mw * 0.5, -1.2 - om), M(0, -1.4 - om * 0.7), M(mw * 0.5, -1.2 - om), [...M(mw * narrow, 0), 1], M(mw * 0.55, oh * 0.8), M(0, oh), M(-mw * 0.55, oh * 0.8)];
        const pa = shape(hole);
        g.fillStyle = who.lip || '#4a1418'; g.fill(pa); g.save(); g.clip(pa);
        g.fillStyle = '#f2eee8'; g.fill(shape([[...M(-mw, -4), 1], [...M(mw, -4), 1], [...M(mw * 0.8, p.grit ? 5 : 0.7 + om * 0.6), 1], [...M(-mw * 0.8, p.grit ? 5 : 0.7 + om * 0.6), 1]]));
        if (!p.grit && om > 0.5) { g.fillStyle = '#b4524c'; g.fill(shape([M(-mw * 0.5, oh), M(0, oh * 0.62), M(mw * 0.5, oh), M(0, oh * 1.4)])); }
        g.restore();
        if (p.grit) line([M(-mw * 0.9, 0.7), M(0, 0.4), M(mw * 0.9, 0.7)], 0.5, { color: soft });
        stroke(g, hole, w * 1.05, { color: ink, closed: true });
      } else {
        line([M(-mw, 0.3), M(-mw * 0.45, -0.25), M(0, 0.12), M(mw * 0.45, -0.25), M(mw, 0.3)], 1.4, { in: 0.2, out: 0.2 });
        for (const sg of [-1, 1]) line([M(sg * mw * 1.02, -0.5), M(sg * mw * 1.1, 1.2)], 0.8, { color: soft, in: 0.3, out: 0.7 });
      }
      line([F(-4.4, 38.6 + om * 5, 1), F(0, 39.2 + om * 5, 2), F(4.4, 38.6 + om * 5, 1)], 0.75, { color: soft, in: 0.4, out: 0.4 });
      if (who.lines) {
        const q = who.lines;
        for (const sg of [-1, 1]) {
          line([F(sg * 7.6, 21), F(sg * 12.5, 27), F(sg * 14.4, 33)], 0.8 * q, { color: soft, in: 0.2, out: 0.7 });
          line([F(sg * 26, 10), F(sg * 21, 17), F(sg * 17.4, 27)], 0.8 * q, { color: soft, in: 0.5, out: 0.6 });
        }
        if (q > 0.7) for (const [y, x] of [[-20, 15], [-25, 12]]) line([F(-x, y), F(-3, y + 1.2), F(x, y - 0.4)], 0.55, { color: soft, in: 0.5, out: 0.5 });
      }
      if (who.beard === 'full' || who.beard === 'white') HAIR.beard(H3);
      if (p.laugh) {
        const q = p.laugh, v = mw * lerp(1.05, 1.3, q), oh = 2 + 8.4 * q, J = (x, y) => F(x * v, 32.4 + y - 2.6 * q * Math.abs(x) ** 2, 2.4), hole = [[...J(-1, 0), 1], J(-0.5, 0.5), J(0, 0.7), J(0.5, 0.5), [...J(1, 0), 1], J(0.76, oh * 0.68), J(0.34, oh), J(-0.34, oh), J(-0.76, oh * 0.68)], pa = shape(hole);
        g.fillStyle = who.lip || '#4a1418'; g.fill(pa); g.save(); g.clip(pa);
        g.fillStyle = '#b4524c'; g.fill(shape([J(-0.6, oh * 1.1), J(-0.3, oh * 0.68), J(0.3, oh * 0.68), J(0.6, oh * 1.1), J(0, oh * 1.5)]));
        g.fillStyle = '#f2eee8'; g.fill(shape([[...J(-1.1, -3), 1], [...J(1.1, -3), 1], [...J(0.9, 1.6 + q), 1], J(0, 2.6 + 1.4 * q), [...J(-0.9, 1.6 + q), 1]]));
        g.restore(); stroke(g, hole, w * 1.05, { color: ink, closed: true });
        for (const sg of [-1, 1]) line([F(sg * 8, 20.5), F(sg * (v + 3), 25.5), F(sg * (v + 4.4), 32)], 0.9, { color: soft, in: 0.3, out: 0.6 });
      }
      if (sty.front) sty.front(H3);
      if (sty.ears) ears();
      if (who.glasses) glasses(H3, F, P);
      if (p.sweat) { const q = F(-L * 24, -14 + (p.sweat % 1) * 20, 2); cel(g, shape([[q[0], q[1] - 4 * s, 1], [q[0] + 1.5 * s, q[1]], [q[0], q[1] + 1.8 * s], [q[0] - 1.5 * s, q[1]]]), '#dcecf8', { look, w: w * 0.6 }); }
      return { P, F, E, half };
    }

    // rectangular frames, their arms back to the ears, and light over the lenses
    function glasses({ g, line, s, w, who, p, look, sa }, F, P) {
      const c = who.glasses, gz = 37, G = (x, y) => P(x, y, gz - x * x * 0.019), lw = (who.frame || 1) * 1.7;
      for (const sg of [-1, 1]) {
        const lens = [[...G(sg * 4.4, -3.8), 1], [...G(sg * 24.6, -4.8), 1], [...G(sg * 24, 7), 0], G(sg * 20, 9.6), G(sg * 9.5, 9.6), [...G(sg * 5, 6.5), 0]], pa = shape(lens);
        g.save(); g.clip(pa);
        const gl = p.glint || 0;
        g.fillStyle = rgba('#dfeeff', 0.1); g.fill(pa);
        if (gl > 0) { g.fillStyle = rgba(p.glintC || '#e8f4ff', Math.min(1, gl * 1.05)); g.fill(pa); g.fillStyle = rgba(p.glintD || '#9cc4f0', gl * 0.8); g.fill(shape([[...G(sg * 14 - 5, -8), 1], [...G(sg * 14 + 1, -8), 1], [...G(sg * 14 - 5, 14), 1], [...G(sg * 14 - 11, 14), 1]])); }
        else { g.fillStyle = 'rgba(235,245,255,0.38)'; for (const [x, k] of [[15, 3], [20, 1.2]]) g.fill(shape([[...G(sg * 14 + x - 15, -8), 1], [...G(sg * 14 + x - 15 + k, -8), 1], [...G(sg * 14 + x - 21 + k, 14), 1], [...G(sg * 14 + x - 21, 14), 1]])); }
        g.restore();
        g.strokeStyle = c; g.lineJoin = 'round'; g.lineWidth = w * lw; g.stroke(pa);
        if (sg * sa < 0.3) stroke(g, [G(sg * 24.6, -3.4), P(sg * 32.5, -4.5, 8), P(sg * 34, -4, -2)], w * lw * 0.95, { color: c, in: 0, out: 0.1 });
      }
      stroke(g, [G(-4.6, -1.6), G(0, -3), G(4.6, -1.6)], w * lw * 0.95, { color: c, in: 0, out: 0 });
    }

    // ---------- hair ----------
    // A style draws what is behind the head (back), what is over it (front) and the shadow it throws on the forehead.
    // Its outline is a designed shape with a few tufts, in head units, that keeps its place on the skull as it turns.
    // Strands run from the hairline to the tufts, the light lies across them in tapering streaks, and the wind bends
    // whatever ends in a point. ears true draws the ears over the hair.
    //
    // O is a point on the hair's outer edge, D one on the hairline
    function hairKit(h) {
      const { ca, sa, p, s, F, P, L, g, w, look } = h, R = p.roll || 0, dir = Math.sign(h.wind[0] || 1);
      const O = (x, y, c, i) => { const sg = Math.sign(x) || 1, X = sg * Math.hypot(x * ca, Math.abs(x) * (sg * sa > 0 ? 1 : 1.13) * sa) + (c && i ? h.wave(i, 2.2) * dir : 0); const q = [p.x + (X * Math.cos(R) - y * Math.sin(R)) * s, p.y + (X * Math.sin(R) + y * Math.cos(R)) * s - (p.pitch || 0) * 14 * s * (y > -40 ? 0.4 : -0.3)]; return c ? [...q, 1] : q; };
      const D = (x, y, c, out = 2, i) => {
        const hx = h.half(y) * 0.97, sg = Math.sign(x) || 1, xx = clamp(x, -hx, hx) + (c && i ? h.wave(i, 2.6) * dir : 0), q = F(xx, y, out), e = h.E(y, sg);
        // past the turn of the far temple a point stays on the face's edge
        const on = sg * sa > 0.12 && (q[0] - e[0]) * sg > 0 ? [e[0], q[1]] : q;
        return c ? [...on, 1] : on;
      };
      let within = null;
      const paint = (outer, inner, shade, H1) => { within = shape([...outer, ...inner]); cel(g, within, H1, { look, w: 0, shade }); stroke(g, outer, w * 1.25, { color: h.ink, in: 0.04, out: 0.04 }); stroke(g, inner, w * 0.95, { color: h.ink, in: 0.06, out: 0.06 }); };
      const strands = (list, k, color, taper = [0.3, 0.6]) => { g.save(); if (within) g.clip(within); for (const q of list) stroke(g, q[0], w * k * (q[1] || 1), { color, in: taper[0], out: taper[1] }); g.restore(); };
      // a point on the top of the head between the hairline and the crown
      const T = (x, y) => { const v = clamp((-34 - y) / 26); return P(x, y, lerp(30, 2, v * v)); };
      return { O, D, T, P, F, L, paint, strands };
    }
    // a wedge from a wide root to a point, bent sideways, half of it in shade
    function lock(h, root, tip, width, bend = 0, paint = h.who.hair, o = {}) {
      const { g, look, w } = h, a = root, b = tip, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, k = width * h.s / 2, m = [(a[0] + b[0]) / 2 + nx * bend * h.s, (a[1] + b[1]) / 2 + ny * bend * h.s];
      const pts = [[a[0] + nx * k, a[1] + ny * k, 1], [m[0] + nx * k * 0.86, m[1] + ny * k * 0.86], [b[0], b[1], 1], [m[0] - nx * k * 0.7, m[1] - ny * k * 0.7], [a[0] - nx * k, a[1] - ny * k, 1]], sg = o.dark ?? (nx * h.L < 0 ? 1 : -1);
      const half = [[a[0], a[1], 1], [m[0] + nx * k * 0.1 * sg, m[1] + ny * k * 0.1 * sg], [b[0], b[1], 1], [m[0] - nx * k * sg, m[1] - ny * k * sg], [a[0] - nx * k * sg, a[1] - ny * k * sg, 1]];
      cel(g, shape(pts), paint, { look, w: 0, shade: o.shade === false ? [] : [shape(half)] });
      stroke(g, [pts[0], pts[1], pts[2]], w * 0.8, { color: paint.line || h.ink, in: 0.5, out: 0.1 }); stroke(g, [pts[4], pts[3], pts[2]], w * 0.8, { color: paint.line || h.ink, in: 0.5, out: 0.1 });
    }
    const nape = (h, x, y, w2 = 1) => { const { O, P } = hairKit(h); cel(h.g, shape([O(-x, -44), O(0, -56), O(x, -44), O(x + 0.5, -14), P(x * 0.8, y, -20), P(0, y + 5, -28), P(-x * 0.8, y, -20), O(-x - 0.5, -14)]), { base: h.who.hair.shade || shadeOf(h.who.hair.base, h.look) }, { look: h.look, w: h.w * w2 }); };
    const HAIR = {
      // no hair, for a head that takes a helmet or a hood
      none: { shadow: h => [[...h.F(-31, -34), 1], [...h.F(31, -34), 1], [...h.F(29, -12), 1], h.F(16, -21), h.F(0, -23), h.F(-16, -21), [...h.F(-29, -12), 1]] },
      // brushed straight back from a high forehead, in long strands
      slick: {
        ears: true,
        shadow: h => [[...h.F(-31, -35), 1], h.F(-16, -37), h.F(0, -36), h.F(16, -37), [...h.F(31, -35), 1], [...h.F(28.6, -20), 1], h.F(24, -26), h.F(14, -31), h.F(1, -29.6), h.F(-13, -31), h.F(-24, -26), [...h.F(-28.6, -18), 1]],
        back: h => nape(h, 32, 20),
        front: h => {
          const { O, D, T, L, paint, strands } = hairKit(h), H1 = h.who.hair;
          const outer = [O(-32.4, 4, 1), O(-34, -8), O(-35, -22), O(-34.4, -36), O(-29, -48), O(-18, -57), O(-4, -61), O(8, -61.4), O(20, -57), O(30, -48), O(35, -35), O(35.2, -22), O(34, -8), O(32.4, 4, 1)];
          const inner = [D(30.6, 5, 1), D(29.8, -4), D(29, -13), D(28.6, -20, 1), D(24.6, -29), D(15, -34.4), D(6, -34.6), D(1, -31.6, 1), D(-5, -34.6), D(-15, -34.6), D(-24.6, -29), D(-28.6, -20, 1), D(-29, -13), D(-29.8, -4), D(-30.6, 5, 1)];
          paint(outer, inner, [shape([O(-L * 60, -70, 1), O(-L * 16, -62, 1), T(-L * 13, -50), T(-L * 17, -40), D(-L * 20, -31, 1), D(-L * 27, -20), D(-L * 27.5, 8, 1), O(-L * 60, 8, 1)])], H1);
          const flow = [], lights = [];
          for (let i = 0; i < 25; i++) { const u = i / 24 * 2 - 1, q = hash(i * 5.7), a = Math.abs(u), x = u * 27, y0 = -35 + a ** 2.6 * 17; flow.push([[D(x, y0), T(x * 1.07 + u * 2.4, -44 + a * a * 11 + q), O(x * 0.98 + u * 6, -53 + a * a * 21 - q * 3)], 0.55 + 0.7 * q, i]); }
          strands(flow.filter(f => f[2] % 2), 0.95, H1.shade || h.ink); strands(flow.filter(f => f[2] % 4 === 0), 0.85, H1.line || h.ink);
          for (let i = 0; i < 15; i++) { const u = i / 14 * 1.5 - 0.75, q = hash(i * 3.3 + 1), a = Math.abs(u); if (u * -L > 0.3) continue; const x = u * 27 + 1, y = -45 + a * a * 13 - q * 3; lights.push([[T(x, y + 5), T(x * 1.03, y), T(x * 0.98, y - 6 - 4 * q)], 0.9 + 2.4 * q]); }
          strands(lights, 1.2, H1.light || '#ffffff', [0.5, 0.5]);
          for (const sg of [-1, 1]) strands([[[D(sg * 28.8, -17), O(sg * 33, -20), O(sg * 34.6, -30)], 1], [[D(sg * 29.4, -9), O(sg * 33, -11), O(sg * 34.8, -20)], 1], [[D(sg * 30, -2), O(sg * 33, -4), O(sg * 34.2, -11)], 0.8]], 0.8, H1.line || h.ink);
        },
      },
      // short and dark, parted at the side, the fringe swept across in a few curved points
      crop: {
        ears: true,
        shadow: h => [[...h.F(-31, -34), 1], [...h.F(31, -34), 1], [...h.F(29.6, -10), 1], h.F(26, -15), [...h.F(22, -10.5), 1], h.F(17, -20), [...h.F(12, -12.5), 1], h.F(6, -23), [...h.F(0, -17), 1], h.F(-7, -27), h.F(-13, -29), [...h.F(-22, -17), 1], h.F(-25, -20), [...h.F(-29.6, -10), 1]],
        back: h => nape(h, 31.5, 21),
        front: h => {
          const { O, D, T, L, paint, strands } = hairKit(h), H1 = h.who.hair;
          const outer = [O(-31.8, 6, 1), O(-33.4, -8), O(-34.4, -24), O(-33, -38), O(-35.4, -43.5, 1, 1), O(-29, -47), O(-23, -53), O(-24, -58.5, 1, 2), O(-15, -58), O(-5, -61), O(-2, -66, 1, 3), O(5, -61.5), O(12, -61), O(19, -64, 1, 4), O(22, -56.5), O(28, -51), O(35, -50, 1, 5), O(34, -41), O(36, -33), O(39, -29, 1, 6), O(35.4, -22), O(33.6, -8), O(31.8, 6, 1)];
          const inner = [D(30.4, 7, 1), D(29.6, -4), D(28.6, -13), D(27.5, -9.5, 1, 4, 7), D(24, -18), D(22.6, -23), D(20, -11, 1, 6, 8), D(14.4, -20), D(12, -26), D(9.4, -13, 1, 7, 9), D(3, -22), D(0.6, -28.6), D(-3, -17.5, 1, 7, 10), D(-9, -26), D(-11, -34, 1, 3), D(-15, -29), D(-21, -18, 1, 5, 11), D(-22.4, -25), D(-27, -14, 1, 3, 12), D(-28.6, -16), D(-29.6, -4), D(-30.4, 7, 1)];
          paint(outer, inner, [
            shape(L < 0 ? [O(60, -70, 1), O(9, -64, 1), T(16, -52), T(13, -42), T(21, -34), D(17, -26, 1), D(24, -20), D(27, 8, 1), O(60, 8, 1)] : [O(-60, -70, 1), O(-14, -62, 1), T(-19, -50), D(-13, -36, 1), D(-19, -27), D(-27, 8, 1), O(-60, 8, 1)]),
            shape([D(-10, -31, 1), D(-3, -24), D(-3, -17, 1), D(1.6, -27, 1), D(8, -20), D(9.4, -12, 1), D(13, -25, 1), D(19, -17), D(20, -10, 1), D(23, -22, 1), D(26, -14), D(27.5, -8, 1), D(29, -8, 1), D(28.5, -20, 1), D(18, -29), D(4, -32)])], H1);
          // the strands start at the parting and fall with the fringe
          const root = [-11, -35], fall = (x, y, k = 1, dx = 0) => [[D(root[0] + dx, root[1] - 0.4), T((root[0] + x) / 2 + 2, (root[1] + y) / 2 - 8), D(x, y)], k];
          strands([fall(-2, -20, 1), fall(5, -24, 0.7), fall(10.4, -16, 1), fall(16, -22, 0.7), fall(21, -14, 1), fall(25, -20, 0.7)], 0.9, H1.line || h.ink, [0.5, 0.4]);
          strands([[[D(-11, -34.5), T(-10, -46), O(-5, -57)], 1.2], [[D(-14, -31), T(-20, -40), O(-26, -47)], 0.8], [[D(-19, -23), T(-26, -30), O(-32, -34)], 0.8], [[T(2, -45), T(4, -53), O(4, -60)], 0.7], [[T(14, -44), T(18, -51), O(20, -56)], 0.8], [[T(23, -38), T(29, -42), O(33, -44)], 0.7]], 0.9, H1.line || h.ink, [0.5, 0.4]);
          const lit = []; for (let i = 0; i < 17; i++) { const u = i / 16, q = hash(i * 4.9 + 2), x = -7 + u * 31, y = -46.5 + u * u * 12 + q * 1.4; if (L < 0 ? u > 0.74 : u < 0.14) continue; lit.push([[T(x - 2.4, y - 4.5 - 2 * q), T(x, y), T(x + 2.2 + u * 2, y + 5 + 3 * q)], 0.6 + 2.6 * q]); }
          for (let i = 0; i < 5; i++) lit.push([[T(-15 - i * 3, -47 + i * 3), T(-17 - i * 3, -42 + i * 3), T(-19 - i * 2.6, -37 + i * 3)], 0.6 + 1.4 * hash(i * 7)]);
          strands(lit, 1.15, H1.light || '#8a9ac0', [0.5, 0.5]);
          for (const sg of [-1, 1]) strands([[[O(sg * 33.8, -26), D(sg * 30, -17), D(sg * 29.6, -8)], 1], [[O(sg * 33.2, -16), O(sg * 31.6, -6), D(sg * 30.2, 3)], 0.8]], 0.7, H1.light || h.ink);
        },
      },
      // thick and unkempt, swept back off a high forehead, its ends flicking out over the ears
      mane: {
        shadow: h => [[...h.F(-31, -34), 1], [...h.F(31, -34), 1], [...h.F(29, -12), 1], h.F(24, -22), h.F(13, -30), [...h.F(4, -22), 1], h.F(-3, -31), h.F(-12, -31), [...h.F(-20, -20), 1], h.F(-23, -24), [...h.F(-29, -12), 1]],
        back: h => {
          nape(h, 33, 25);
          for (const sg of [-1, 1]) [[-6, 43, 6, 12, 3], [4, 42, 19, 12, 4], [12, 37, 29, 11, 4], [20, 28, 36, 9, 3]].forEach(([y, x1, y1, k, b], i) => lock(h, h.P(sg * 30, y, -8), h.P(sg * x1 + h.wave(i + sg * 3, 3) * Math.sign(h.wind[0] || 1), y1, -12), k, -sg * b));
        },
        front: h => {
          const { O, D, T, L, paint, strands } = hairKit(h), H1 = h.who.hair;
          // each tuft is [the fold under it, its tip, the back of the lock above it], from the left ear over the crown
          const tufts = [[[-33, 11], [-41, 15], [-39.5, 4]], [[-36.4, -2], [-44, 1], [-41.6, -12]], [[-38, -17], [-45, -17], [-42, -30]], [[-36.6, -36], [-39, -42], [-32, -50]], [[-25, -53], [-25, -61], [-16, -59]], [[-7, -59.6], [1, -68], [9, -64]], [[17, -58], [28, -63.5], [31, -56]], [[31, -47], [42, -46], [41.4, -36]], [[37.6, -31], [47, -27], [43.6, -17]], [[38.6, -12], [47, -5], [42, 4]], [[36, 4], [42, 14], [36, 15]]];
          const outer = [O(-31.6, 14, 1)]; tufts.forEach(([u, v, b], i) => outer.push(O(...u, 1), O(...v, 1, i + 1), O(...b))); outer.push(O(31.6, 14, 1));
          const inner = [D(30, 15, 1), D(29.4, 0), D(28.6, -13), D(25, -24), D(17, -31.4), D(9.4, -34), D(3, -25, 1, 6, 20), D(0, -33), D(-6, -36), D(-13, -35), D(-20.6, -23.6, 1, 6, 21), D(-22, -29), D(-26, -22), D(-28.6, -12), D(-29.4, 0), D(-30, 15, 1)];
          const under = tufts.map(([u, v, b], i) => { const low = v[0] * L > 0 ? 0.62 : 0.86, m = [(v[0] + b[0]) / 2, (v[1] + b[1]) / 2]; return shape([O(...v, 1, i + 1), O(...u, 1), O(u[0] * 0.72, u[1] * 0.74 - 3, 1), O(lerp(u[0], m[0], 0.4) * low, lerp(u[1], m[1], 0.5) * 0.92)]); });
          paint(outer, inner, [shape([O(-L * 60, -72, 1), O(-L * 18, -68, 1), T(-L * 14, -52), O(-L * 25, -41, 1), D(-L * 20, -33), D(-L * 25, -22, 1), D(-L * 27, 16, 1), O(-L * 60, 16, 1)]), ...under], H1);
          tufts.forEach(([u, v, b], i) => { const q = i / (tufts.length - 1) * 2 - 1, a = Math.abs(q), rx = q * 30, ry = -37 + a ** 2.4 * 42, m = [(v[0] + b[0]) / 2, (v[1] + b[1]) / 2]; strands([[[D(rx, ry), O(lerp(rx, m[0], 0.55), lerp(ry, m[1], 0.5) - 4 * (1 - a)), O(v[0] * 0.96, v[1] * 0.97)], 1.2]], 0.85, H1.line || h.ink, [0.35, 0.5]); for (const k of [0.3, 0.62]) strands([[[D(rx + k * 5, ry - 1), O(lerp(rx, m[0], 0.5) + k * 4, lerp(ry, m[1], 0.5) - 3 * (1 - a)), O(lerp(v[0], b[0], k) * 0.98, lerp(v[1], b[1], k) * 0.97)], 0.8 + 0.6 * hash(i + k)]], 0.8, H1.shade || h.ink, [0.35, 0.5]); });
          strands([[[D(5, -35), D(3.6, -30), D(3, -26)], 0.9], [[D(-16, -34), D(-19, -29), D(-20.4, -25)], 0.9]], 0.7, H1.shade || h.ink);
        },
      },
      // long, parted in the middle, falling behind the shoulders, a lock loose either side of the face
      long: {
        shadow: h => [[...h.F(-31, -34), 1], [...h.F(31, -34), 1], [...h.F(29, -2), 1], h.F(24, -14), h.F(12, -24), [...h.F(2, -31), 1], h.F(-10, -23), h.F(-22, -13), [...h.F(-29, 0), 1]],
        back: h => {
          const { P } = h, H1 = h.who.hair, dir = Math.sign(h.wind[0] || 1), v = i => h.wave(i, 7) * dir, d = h.wind[0] * 16, u = h.wind[1] * 10, { O } = hairKit(h);
          cel(h.g, shape([O(-32, -44), O(0, -58), O(32, -44), O(36, -10), P(37, 30, -18), P(41 + d * 0.4, 66 + u, -26), [...P(30 + d + v(1), 104 + u, -30), 1], P(18 + d * 0.8, 84 + u, -30), [...P(6 + d + v(2), 112 + u, -30), 1], P(-6 + d * 0.7, 84 + u, -30), [...P(-26 + d + v(3), 106 + u, -30), 1], P(-39 + d * 0.4, 66 + u, -26), P(-37, 30, -18), O(-36, -10)]), { base: H1.shade || shadeOf(H1.base, h.look) }, { look: h.look, w: h.w });
        },
        front: h => {
          const { O, D, T, P, L, paint, strands } = hairKit(h), H1 = h.who.hair;
          const outer = [O(-33, 26, 1), O(-36, 6), O(-37, -16), O(-35.4, -34), O(-29, -48), O(-17, -58), O(-3, -61, 1), O(1, -60.4), O(16, -58.6), O(29, -48), O(35.4, -34), O(37, -16), O(36, 6), O(33, 26, 1)];
          const inner = [D(30, 30, 1), D(27.6, 10), D(27, -4), D(22, -18), D(11, -29), D(1, -37, 1), D(-10, -28), D(-21, -17), D(-26.6, -3), D(-27.6, 12), D(-30, 32, 1)];
          paint(outer, inner, [shape([O(-L * 60, -72, 1), O(-L * 10, -64, 1), T(-L * 13, -50), D(-L * 13, -31, 1), D(-L * 25, -14), D(-L * 27, 34, 1), O(-L * 60, 34, 1)])], H1);
          for (const u of [-0.92, -0.72, -0.5, -0.28, 0.28, 0.5, 0.72, 0.92]) strands([[[T(u * 5 + 1, -54), T(u * 21 + 1, -46 + Math.abs(u) * 6), D(u * 28, -20 + Math.abs(u) * 14)], 1]], 0.7, H1.line || h.ink, [0.4, 0.5]);
          const lit = []; for (let i = 0; i < 18; i++) { const u = i / 17 * 2 - 1, q = hash(i * 5.1), a = Math.abs(u); if (u * -L > 0.35 || a < 0.1) continue; lit.push([[T(u * 18, -51 + a * 3), T(u * 22, -45 + a * a * 9), T(u * 25, -39 + a * a * 14)], 0.8 + 2.2 * q]); }
          strands(lit, 1.2, H1.light || '#ffffff', [0.5, 0.5]);
          for (const sg of [-1, 1]) lock(h, D(sg * 25, -20, 0, 4), P(sg * 29 + h.wave(sg, 3) * Math.sign(h.wind[0] || 1), 42, 20), 5.4, sg * 3.4);
        },
      },
      // a short full beard along the jaw, with the moustache brushed down over the lip
      beard(h) {
        const { g, F, P, E, who, look, w, L } = h, c = who.beardC || who.hair, bump = (y, sg, k) => { const e = E(y, sg), q = F(sg * 6, y); return [e[0] + Math.sign(e[0] - q[0]) * k * h.s, e[1] + k * 0.5 * h.s]; };
        const o = [[...F(-29.4, 6), 1], F(-27, 15), F(-21, 22.5), F(-13, 26), F(-6, 25), F(0, 26.4, 1), F(6, 25), F(13, 26), F(21, 22.5), F(27, 15), [...F(29.4, 6), 1], bump(14, 1, 0.4), bump(24, 1, 0.8), [...bump(32, 1, 2.6), 1], bump(36, 1, 1.2), [...bump(43, 1, 3.4), 1], P(14.5, 50, 20), [...P(10, 57.4, 25), 1], P(5.4, 54.4, 27), [...P(0, 60, 28), 1], P(-5, 54.6, 27), [...P(-10.6, 57, 24), 1], P(-14.5, 49.6, 20), [...bump(43, -1, 3.4), 1], bump(36, -1, 1.2), [...bump(32, -1, 2.6), 1], bump(24, -1, 0.8), bump(14, -1, 0.4)];
        cel(g, shape(o), c, { look, w: 0, shade: [shape([[...F(-8.6, 35.6, 2), 1], F(0, 36.8, 3), [...F(8.6, 35.6, 2), 1], F(5, 39.6, 2), F(-5, 39.6, 2)]), shape([[...F(-L * 28, 5), 1], F(-L * 21, 24), F(-L * 15, 36), F(-L * 7, 46), [...P(-L * 4, 64, 26), 1], [...P(-L * 44, 64, 10), 1], [...P(-L * 44, 4, 0), 1]])] });
        stroke(g, o, w, { color: h.ink, closed: true });
        for (const [x0, y0, x1, y1] of [[-24, 21, -21, 32], [-19, 27, -16, 42], [-13, 40, -10, 52], [-6, 43, -5, 55], [3, 43, 2, 56], [9, 42, 8, 53], [16, 32, 14, 47], [21, 25, 19, 38]]) stroke(g, [F(x0, y0, 1), F((x0 + x1) / 2 + 0.8, (y0 + y1) / 2, 1), P(x1, y1, 24)], w * 0.7, { color: c.shade || h.ink, in: 0.4, out: 0.6 });
        // the moustache, two brushed wings that hide the upper lip
        for (const sg of [-1, 1]) {
          const m = [[...F(sg * 0.3, 26.4, 4), 1], F(sg * 6, 26.2, 3), F(sg * 12, 29.6, 2), [...F(sg * 16.4, 36.6, 1), 1], F(sg * 11, 35.2, 2), [...F(sg * 8.4, 36.4, 2), 1], F(sg * 5, 34, 3), [...F(sg * 0.3, 34.4, 4), 1]];
          cel(g, shape(m), c, { look, w: w * 0.9, shade: sg === -L ? [shape([[...F(sg * 1, 31, 4), 1], F(sg * 7, 31, 3), [...F(sg * 16.4, 36.6, 1), 1], F(sg * 9, 37, 2), [...F(sg * 0.3, 36, 4), 1]])] : [] });
          for (const [x0, x1] of [[2.4, 4], [5.4, 9], [8.4, 13]]) stroke(g, [F(sg * x0, 27.6, 4), F(sg * (x0 + x1) / 2 + sg * 0.6, 30.4, 3), F(sg * x1, 34.6, 2)], w * 0.6, { color: c.shade || h.ink, in: 0.4, out: 0.5 });
        }
      },
    };

    // ---------- fire and smoke ----------
    // Billows are heaps of lobes. Each lobe is a scalloped blob painted in flat tones, every tone a smaller blob slid
    // toward the light inside the last, so the mass reads as a drawing and not as a pile of balls. tones run dark to
    // light, and a lobe is { x, y, r, z, seed, cool }: z orders them, and cool leaves off that many of the bright tones
    function billow(g, lobes, tones, { light = [0.4, -0.75], line = null, w = 2 * K } = {}) {
      const list = [...lobes].filter(b => b.r > 0.8).sort((p, q) => p.z - q.z), n = tones.length, l = Math.hypot(...light) || 1, lx = light[0] / l, ly = light[1] / l;
      const blob = (b, u, grow, jit) => {
        const cx = b.x + lx * b.r * u * 0.5, cy = b.y + ly * b.r * u * 0.5, k = 1 - u * 0.86, m = Math.max(5, Math.min(11, Math.round(5 + b.r / (16 * K)))), core = b.r * 0.74 * k + grow;
        g.moveTo(cx + core, cy); g.arc(cx, cy, core, 0, TAU);
        for (let i = 0; i < m; i++) { const q = hash(i * 3.7 + b.seed * 13 + jit), an = (i + 0.7 * hash(i * 1.9 + b.seed * 7 + jit)) / m * TAU, r = b.r * (0.24 + 0.2 * q) * (0.35 + 0.65 * k) + grow, d = b.r * (0.62 + 0.12 * q) * k; g.moveTo(cx + Math.cos(an) * d + r, cy + Math.sin(an) * d); g.arc(cx + Math.cos(an) * d, cy + Math.sin(an) * d, r, 0, TAU); }
      };
      for (const b of list) {
        if (line) { g.fillStyle = line; g.beginPath(); blob(b, 0, w, 0); g.fill(); }
        for (let i = 0; i < n - (b.cool || 0); i++) { g.fillStyle = tones[i]; g.beginPath(); blob(b, i / n, 0, i * 5.1); g.fill(); }
      }
    }
    const FIRE = ['#a8371a', '#e8702a', '#ffb648', '#fff0b4'], FIRESMOKE = ['#1a161e', '#33282e', '#5c3c38'];
    // towers of fire or cloud along a line, as on a horizon: from x0 to x1 standing on y, h tall. seed picks the
    // drawing and t makes it climb
    function bank(g, x0, x1, y, h, { tones = ['#d8642a', '#f79a3a', '#ffcf6a', '#fff0b0'], seed = 1, t = 0, light = [0.3, -0.8], line = null, w, rise = 0.1, n = 6 } = {}) {
      const lobes = [], span = x1 - x0;
      for (let c = 0; c < n; c++) {
        const cx = x0 + span * ((c + 0.5) / n + 0.12 * (hash(c + seed * 9) - 0.5)), tall = h * (0.4 + 0.6 * hash(c * 3.7 + seed)), wid = span / n * 0.8;
        for (let i = 0; i < 9; i++) {
          const q = hash(i * 1.7 + c * 41 + seed * 7), life = (i / 9 + 0.1 * q + t * rise) % 1, up = life ** 0.85;
          lobes.push({ x: cx + (hash(i * 2.9 + c + seed) - 0.5) * wid * (1.1 - up * 0.8), y: y - up * tall, r: wid * (0.34 + 0.2 * q) * (1.15 - 0.72 * up) * Math.min(1, life * 6, (1 - life) * 9), z: -up + q * 0.35, seed: i + c * 13 + seed });
        }
      }
      for (let i = 0; i < n * 2.4; i++) { const q = hash(i * 6.3 + seed), u = (i + 0.5) / (n * 2.4), e = Math.min(1, Math.min(u, 1 - u) * 6 + 0.35); lobes.push({ x: x0 + span * u, y: y - h * 0.06 * q, r: span / n * (0.3 + 0.18 * q) * e, z: -0.1 + q * 0.5, seed: i + seed * 3 }); }
      g.save(); g.beginPath(); g.rect(x0 - span, y - h * 3, span * 3, h * 3); g.clip();
      billow(g, lobes, tones, { light, line, w });
      g.restore();
    }
    // one explosion at u from 0 to 1: a white flash, a ball of fire that swells and cools to smoke, and sparks thrown
    // out. glow, given, gets its light for the camera stage
    function fireball(g, x, y, r, { u = 0.5, seed = 1, light = [0.3, -0.8], glow = null, fire = FIRE, smoke = FIRESMOKE, line = '#140c10', sparks = 14, squash = 1 } = {}) {
      if (u < 0 || u >= 1) return;
      const swell = 1 - (1 - Math.min(1, u * 1.7)) ** 3;
      if (u < 0.12) {
        const k = u / 0.12, pts = [], n = 22;
        for (let i = 0; i < n; i++) { const a = i / n * TAU + hash(seed) * 6, l = r * (i % 2 ? 0.34 : 0.6 + 0.8 * hash(i + seed * 3)) * (0.5 + k); pts.push([x + Math.cos(a) * l, y + Math.sin(a) * l * squash, 1]); }
        for (const [q, c] of [[g, '#fffbe8'], [glow, '#c08030']]) if (q) { q.fillStyle = c; q.fill(shape(pts)); }
        if (k < 0.5) return;
      }
      // lobes round a middle one: the outer cool first, then draw apart and shrink away
      const lobes = [], cool = clamp((u - 0.2) / 0.55);
      for (let i = 0; i < 13; i++) {
        const q = hash(i * 1.3 + seed * 5), a = (i + 0.6 * q) / 12 * TAU + seed, d = i ? r * (0.34 + 0.4 * hash(i * 7.3 + seed)) * swell * (1 + 0.45 * u) : 0, age = clamp(cool * 1.25 - (i ? 0 : 0.35) - 0.25 * q);
        lobes.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * squash - r * 0.4 * u * u, r: r * (i ? 0.26 + 0.2 * q : 0.52) * swell * (1 - 0.95 * clamp((u - 0.5 - 0.3 * q) / 0.32)), z: i ? q : 0.6, seed: i + seed * 17, age });
      }
      for (const b of lobes.sort((p, q) => p.z - q.z)) {
        const hot = Math.round(b.age * fire.length), tones = b.age >= 1 ? smoke : [...smoke.slice(0, Math.min(hot, 2)), ...fire.slice(0, fire.length - hot + (hot ? 1 : 0))];
        billow(g, [b], tones.slice(0, 5), { light, line, w: 1.6 * K });
        if (glow && b.age < 0.75) { glow.fillStyle = rgba('#e06a1c', 0.75 * (1 - b.age)); glow.beginPath(); glow.arc(b.x, b.y, b.r * 0.72, 0, TAU); glow.fill(); }
      }
      for (let i = 0; i < sparks; i++) {
        const a = hash(i * 9.7 + seed * 3) * TAU, sp = 0.8 + 1.5 * hash(i * 4.1 + seed), d0 = r * sp * (1 - (1 - u) ** 2.4), d1 = r * sp * (1 - (1 - Math.max(0, u - 0.07)) ** 2.4), c = [Math.cos(a), Math.sin(a) * squash], fall = r * 0.5 * u * u;
        const l = [[x + c[0] * d1, y + c[1] * d1 + fall * 0.8], [x + c[0] * d0, y + c[1] * d0 + fall]];
        for (const q of [g, glow]) if (q && u < 0.85) stroke(q, l, r * 0.034 * (1 - u) + 1.5 * K, { color: q === g ? '#fff0c0' : '#a85a20', in: 0.9, out: 0.1 });
      }
    }
    // a column of water thrown up by a shell, standing on y and h tall, at u from 0 to 1: it leaps, hangs and falls back
    // as spray. tones run dark to light
    function splash(g, x, y, h, { u = 0.5, seed = 1, wide = 0.2, tones = ['#5c6484', '#9aa2c0', '#dfe4f4'], light = [0.4, -0.75] } = {}) {
      if (u <= 0 || u >= 1) return;
      // the whole column rises and sinks as one, narrow at the neck and torn at the crown, so it stays a body of water
      const up = 1 - (1 - Math.min(1, u * 2.6)) ** 3, down = clamp((u - 0.4) / 0.6), tall = h * up * (1 - down ** 1.6), lobes = [];
      for (let i = 0; i < 34; i++) {
        const v = (i + hash(i * 3.1 + seed)) / 34, q = hash(i * 7.7 + seed * 3), out = (hash(i * 5.3 + seed) - 0.5) * h * wide * (0.9 - 0.5 * v + 0.9 * down);
        lobes.push({ x: x + out, y: y - v * tall, r: h * wide * (0.56 - 0.34 * v) * (0.75 + 0.5 * q) * Math.min(1, u * 9) * (1 - 0.85 * down ** 2.4), z: q - v * 0.5, seed: i + seed * 11 });
      }
      g.save(); g.beginPath(); g.rect(x - h * 2, y - h * 3, h * 4, h * 3); g.ellipse(x, y, h * wide * 0.9, h * 0.05, 0, 0, TAU); g.clip();
      billow(g, lobes, tones, { light });
      // drops thrown clear, each a short stroke along its fall
      for (let i = 0; i < 26; i++) {
        const a = (hash(i * 4.3 + seed) - 0.5) * 1.5, v = 0.7 + 0.7 * hash(i * 9.1 + seed), at = q => [x + Math.sin(a) * h * v * q * 0.9, y - h * v * (2.1 * q - 1.9 * q * q)], p = at(u), b = at(Math.max(0, u - 0.05));
        if (p[1] < y) stroke(g, [b, p], h * 0.018 * (1 - 0.6 * u) + 1.2 * K, { color: tones[tones.length - 1], in: 0.8, out: 0.1 });
      }
      g.restore();
      // foam round its foot, where it leaves the water
      const foot = [], ring = h * wide * (0.7 + 0.7 * u);
      for (let i = 0; i < 15; i++) { const a = i / 15 * TAU + hash(i + seed), q = hash(i * 3.7 + seed); if (Math.sin(a) > -0.3) foot.push({ x: x + Math.cos(a) * ring, y: y + Math.sin(a) * h * 0.045, r: h * wide * (0.12 + 0.14 * q) * Math.min(1, u * 9) * (1 - down ** 2), z: Math.sin(a), seed: i + seed * 5 }); }
      billow(g, foot, tones, { light });
    }
    // missiles that fan out, corkscrew and close on a target. For each of n it gives its path at u: { at: [x, y, z],
    // trail: [[x, y, z]...], live, hit }. from and to are functions of time that give a point, so they can move
    function circus({ n = 16, seed = 1, from, to, spread = 40, wind = 1, time = 2.2, stagger = 0.03, tail = 0.9, points = 26 }, t) {
      const list = [], path = (i, q) => {
        const start = i * stagger, u = clamp((q - start) / time), A = from(start), B = to(start + u * time), a = hash(i * 3.3 + seed) * TAU, k = 0.5 + hash(i * 7.1 + seed), out = Math.sin(Math.min(1, u * 1.15) * Math.PI) ** 0.8 * spread * k, e = u * u * (1.6 - 0.6 * u), turn = a + wind * (1.5 + 3 * hash(i * 2.2 + seed)) * u * (i % 2 ? 1 : -1), wob = spread * 0.16 * Math.sin(u * 17 + i) * (1 - u);
        const side = [Math.cos(turn) * (out + wob), Math.sin(turn) * (out + wob)];
        return [lerp(A[0], B[0], e) + side[0], lerp(A[1], B[1], e) + side[1], lerp(A[2], B[2], e) + side[0] * 0.3 * Math.sin(i)];
      };
      for (let i = 0; i < n; i++) {
        const start = i * stagger; if (t < start) continue;
        const trail = []; for (let k = 0; k <= points; k++) { const q = t - tail * k / points; if (q < start) break; trail.push(path(i, Math.min(q, start + time))); }
        list.push({ i, at: path(i, t), trail, live: t < start + time, hit: t - start - time });
      }
      return list;
    }
    // a smoke trail through points [x, y, width], new end first: a flat ribbon of puffs with a shaded underside
    function trail(g, pts, { color = '#eef0f6', shade = '#9aa2ba', line = null, w = 1.6 * K, seed = 1, puff = 1, fade = 0 } = {}) {
      if (pts.length < 2) return;
      // puffs close enough to run together, however far apart the points are
      const dense = [];
      for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], m = Math.min(60, Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.max(1.2 * K, (a[2] + b[2]) * 0.3)))); for (let j = 0; j < m; j++) dense.push([0, 1, 2].map(q => lerp(a[q], b[q], j / m))); }
      dense.push(pts[pts.length - 1]); pts = dense;
      const n = pts.length, draw = (c, k, dx, dy) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < n; i++) { const [x, y, r] = pts[i], q = r * (0.75 + 0.5 * hash(i * 3.7 + seed) * puff) * k * (fade ? 1 - fade * i / n : 1), o = r * 0.35 * puff * (hash(i * 1.9 + seed) - 0.5); if (q <= 0.2) continue; g.moveTo(x + o + dx * r + q, y - o + dy * r); g.arc(x + o + dx * r, y - o + dy * r, q, 0, TAU); } g.fill(); };
      if (line) { g.fillStyle = line; g.beginPath(); for (let i = 0; i < n; i++) { const [x, y, r] = pts[i], q = r * (0.75 + 0.5 * hash(i * 3.7 + seed) * puff) * (fade ? 1 - fade * i / n : 1) + w, o = r * 0.35 * puff * (hash(i * 1.9 + seed) - 0.5); g.moveTo(x + o + q, y - o); g.arc(x + o, y - o, q, 0, TAU); } g.fill(); }
      draw(shade, 1, 0, 0); draw(color, 0.8, -0.05, -0.2);
    }
    // bits thrown from a burst: 'cube' blocks lit on three faces, 'shard' slivers, at u from 0 to 1
    function debris(g, x, y, r, { u, n = 18, seed = 1, kind = 'cube', size = 1, colors = ['#6a7288', '#3c4256', '#14161f'], fall = 0.8, line = '#07070c' } = {}) {
      for (let i = 0; i < n; i++) {
        const a = hash(i * 5.1 + seed) * TAU, sp = 0.35 + 1.2 * hash(i * 2.3 + seed), d = r * sp * (1 - (1 - u) ** 2), px = x + Math.cos(a) * d, py = y + Math.sin(a) * d + fall * r * u * u, z = r * 0.075 * size * (0.4 + 1.3 * hash(i * 8.9 + seed) ** 2) * (1 - u * 0.4), th = hash(i) * 6 + u * (hash(i * 3) - 0.5) * 14;
        if (kind === 'cube') {
          const c = k => [px + Math.cos(th + k) * z, py + Math.sin(th + k) * z * 0.62], up = [0, -z * 1.15], q = [0, 1.57, 3.14, 4.71].map(c), top = q.map(v => [v[0] + up[0], v[1] + up[1], 1]), order = [0, 1, 2, 3].sort((m, k) => (q[m][1] + q[(m + 1) % 4][1]) - (q[k][1] + q[(k + 1) % 4][1])).slice(2);
          order.forEach((m, j) => { const v = (m + 1) % 4; cel(g, shape([[...q[m], 1], [...q[v], 1], top[v], top[m]]), colors[1 + j], { w: 1.4 * K, look: { ...LOOKS.ova, ink: line } }); });
          cel(g, shape(top), colors[0], { w: 1.4 * K, look: { ...LOOKS.ova, ink: line } });
        } else cel(g, shape([[px + Math.cos(th) * z * 2, py + Math.sin(th) * z * 2, 1], [px + Math.cos(th + 2.4) * z * 0.8, py + Math.sin(th + 2.4) * z * 0.8, 1], [px + Math.cos(th + 3.7) * z, py + Math.sin(th + 3.7) * z, 1]]), colors[i % 3], { w: 1.2 * K, look: { ...LOOKS.ova, ink: line } });
      }
    }

    // ---------- light ----------
    // a beam from a to b: a white core in a coloured sleeve that bulges and thins along its length. glow gets its light
    function beam(g, glow, a, b, w, { color = '#58c8ff', t = 0, seed = 1 } = {}) {
      const n = 14, pts = Array.from({ length: n + 1 }, (_, i) => { const u = i / n, k = wave(u * 7 - frameNo(t, 2) * 0.9, seed) * w * 0.12, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [lerp(a[0], b[0], u) - dy / l * k, lerp(a[1], b[1], u) + dx / l * k]; });
      if (glow) stroke(glow, pts, w * 1.15, { color, in: 0.02, out: 0.04 });
      stroke(g, pts, w * 1.3, { color, in: 0.02, out: 0.05 }); stroke(g, pts, w * 0.75, { color: '#ffffff', in: 0.02, out: 0.05 });
    }
    // a hand-drawn star of light: long thin points, four large ones and the rest short, a ring and a hot middle
    function flare(g, glow, x, y, r, { color = '#a8d8ff', turn = 0.2, rays = 12, seed = 1, ring = true, long = 4 } = {}) {
      const pts = []; for (let i = 0; i < rays * 2; i++) { const a = turn + i / rays * Math.PI, big = i % (rays * 2 / long) === 0; pts.push([x + Math.cos(a) * r * (i % 2 ? 0.07 : big ? 1 : 0.24 + 0.22 * hash(i + seed)), y + Math.sin(a) * r * (i % 2 ? 0.07 : big ? 1 : 0.24 + 0.22 * hash(i + seed)), 1]); }
      const s = shape(pts); g.fillStyle = '#ffffff'; g.fill(s); if (glow) { glow.fillStyle = color; glow.fill(s); glow.beginPath(); glow.arc(x, y, r * 0.16, 0, TAU); glow.fill(); }
      if (ring) for (const q of [g, glow]) if (q) { q.strokeStyle = rgba(color, 0.55); q.lineWidth = r * 0.012 + K; q.beginPath(); q.arc(x, y, r * 0.42, 0, TAU); q.stroke(); }
    }
    // a bolt that jumps to a new path each drawing, with forks
    function bolt(g, glow, a, b, { w = 7 * K, color = '#9fd0ff', seed = 1, jag = 0.16, forks = 4 } = {}) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L, n = 11, pts = Array.from({ length: n + 1 }, (_, i) => { const u = i / n, k = (hash(i * 7.7 + seed) - 0.5) * L * jag * Math.sin(u * Math.PI) ** 0.5; return [lerp(a[0], b[0], u) + nx * k, lerp(a[1], b[1], u) + ny * k, 1]; });
      for (const [q, c, k] of [[glow, color, 2.4], [g, color, 1.7], [g, '#ffffff', 0.9]]) if (q) { stroke(q, pts, w * k, { color: c, in: 0.02, out: 0.5 }); for (let f = 0; f < forks; f++) { const i = 1 + Math.floor(hash(f * 3 + seed) * (n - 3)), s = f % 2 ? 1 : -1, l = L * 0.2 * (0.5 + hash(f + seed)); stroke(q, [pts[i], [pts[i][0] + (b[0] - a[0]) / L * l * 0.6 + nx * l * 0.5 * s, pts[i][1] + (b[1] - a[1]) / L * l * 0.6 + ny * l * 0.5 * s, 1], [pts[i][0] + (b[0] - a[0]) / L * l * 1.4 + nx * l * 0.6 * s, pts[i][1] + (b[1] - a[1]) / L * l * 1.4 + ny * l * 0.6 * s, 1]], w * k * 0.5, { color: c, in: 0.02, out: 0.9 }); } }
    }

    // ---------- lines of motion ----------
    // focus lines: wedges from the frame's edge that point at [x, y] and leave it clear out to r
    function focus(g, x, y, r, { n = 90, color = '#07070c', w = 15 * K, seed = 1, squash = 0.62 } = {}) {
      g.fillStyle = color; g.beginPath();
      const far = Math.hypot(W, H);
      for (let i = 0; i < n; i++) {
        const a = (i + hash(i * 3.1 + seed)) / n * TAU, k = r * (1 + 0.55 * hash(i * 1.7 + seed * 3)), c = Math.cos(a), s = Math.sin(a), hw = w * (0.25 + 1.2 * hash(i * 9.1 + seed) ** 2) * far / 1100 / K;
        g.moveTo(x + c * k, y + s * k * squash); g.lineTo(x + c * far - s * hw, y + s * far + c * hw); g.lineTo(x + c * far + s * hw, y + s * far - c * hw);
      }
      g.fill();
    }
    // streaks across the frame at angle a, for a background gone to pure speed. colors run back to front
    function streaks(g, t, { a = 0, n = 70, speed = 9, colors = ['#1b2a56', '#3f63b4', '#a9c8ff', '#ffffff'], w = 26 * K, seed = 1, long = 0.7 } = {}) {
      const L = Math.hypot(W, H); g.save(); g.translate(W / 2, H / 2); g.rotate(a);
      for (let i = 0; i < n; i++) {
        const q = hash(i * 2.7 + seed), y = (hash(i * 5.9 + seed) - 0.5) * L, sp = speed * (0.6 + q), len = L * long * (0.35 + hash(i * 8.3 + seed)), x = ((hash(i * 1.3 + seed) + t * sp * 0.31) % 1) * (L + len * 2) - L / 2 - len;
        stroke(g, [[x, y], [x + len * 0.5, y], [x + len, y]], w * (0.08 + 0.9 * (1 - i / n) * q), { color: colors[Math.min(colors.length - 1, Math.floor(i / n * colors.length))], in: 0.5, out: 0.35, step: len / 6 });
      }
      g.restore();
    }
    // a smear: what one drawing leaves between two poses of something quick, a swept shape in its colours, torn into
    // streaks at the trailing edge. pts is the path of its middle, w its width at the leading end
    function smear(g, pts, w, colors, { seed = 1, n = 7, line = null } = {}) {
      const p = sample(pts, 12 * K);
      for (let i = 0; i < n; i++) {
        const o = ((i + 0.5) / n - 0.5) * w, cut = Math.floor(p.length * 0.55 * hash(i * 3.3 + seed)), path = p.slice(cut).map((q, k, l) => { const a = l[Math.min(l.length - 1, k + 1)], b = l[Math.max(0, k - 1)], d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; return [q[0] - (a[1] - b[1]) / d * o, q[1] + (a[0] - b[0]) / d * o]; });
        if (path.length < 2) continue;
        if (line) stroke(g, path, w / n * 1.5 + 2.4 * K, { color: line, in: 0.8, out: 0.02 });
        stroke(g, path, w / n * 1.5, { color: colors[Math.floor(i / n * colors.length)], in: 0.8, out: 0.02 });
      }
    }

    // ---------- skies and water ----------
    // a painted sky: a graded ground with broad dry brush marks across it, in the colours of the grade
    function sky(g, stops, { y0 = 0, y1 = H, brush = 0.35, seed = 1, n = 90, slant = -0.06, x0 = 0, x1 = W } = {}) {
      const gr = g.createLinearGradient(0, y0, 0, y1); stops.forEach(([u, c]) => gr.addColorStop(u, c)); g.fillStyle = gr; g.fillRect(x0, y0, x1 - x0, y1 - y0);
      if (!brush) return;
      const at = u => { let i = 0; while (i < stops.length - 2 && stops[i + 1][0] < u) i++; return mix(stops[i][1], stops[i + 1][1], clamp((u - stops[i][0]) / (stops[i + 1][0] - stops[i][0]))); };
      g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip(); g.globalAlpha = brush;
      for (let i = 0; i < n; i++) { const y = y0 + (y1 - y0) * hash(i * 3.7 + seed), x = x0 + (x1 - x0) * (hash(i * 9.1 + seed) * 1.3 - 0.3), l = (x1 - x0) * (0.12 + 0.3 * hash(i * 1.9 + seed)), k = clamp((y - y0) / (y1 - y0) + 0.07 * (hash(i * 6.1 + seed) - 0.5)); stroke(g, [[x, y], [x + l * 0.5, y + l * slant * 0.6], [x + l, y + l * slant]], (8 + 34 * hash(i * 4.3 + seed)) * K, { color: at(k), in: 0.3, out: 0.5, step: 60 }); }
      g.restore();
    }
    // white water along a line of points [x, y, height]: torn peaks that lean back, a paler shade in their folds, and
    // slips of foam below. seed changes with each drawing
    function foam(g, pts, { seed = 1, color = '#d8dcf4', shade = '#9aa0c4', lean = 0.5, slips = 1, step = 16 * K } = {}) {
      const p = [], n0 = pts.length; for (let i = 0; i < n0 - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], m = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 0; k < m; k++) p.push([0, 1, 2].map(q => lerp(a[q], b[q], k / m))); } p.push(pts[n0 - 1]);
      const up = (k, sd) => p.map(([x, y, h], i) => { const big = Math.max(0, 0.5 + wave(i / 4.6, sd) * 0.9), q = h * k * (0.18 + big * (i % 2 ? 1 : 0.62) * (0.7 + 0.6 * hash(i + sd))); return [x + lean * q * 0.6, y - q, 1]; });
      const under = p.map(([x, y, h], i) => [x, y + h * 0.13 * (0.4 + hash(i * 3 + seed))]).reverse();
      g.fillStyle = shade; g.fill(shape([...up(1.06, seed), ...under])); g.fillStyle = color; g.fill(shape([...up(0.94, seed).map(([x, y], i) => [x - 2 * K, y + p[i][2] * 0.05, 1]), ...under]));
      g.fillStyle = shade; for (let i = 3; i < p.length - 3; i += 5) { const [x, y, h] = p[i], q = h * 0.42 * hash(i * 7 + seed); if (q > 3 * K) g.fill(shape([[x, y - q * 0.2, 1], [x + q * 0.3 * lean + q * 0.2, y - q, 1], [x + q * 0.75, y - q * 0.1, 1]])); }
      if (slips) for (let i = 0; i < p.length; i += 4) if (hash(i * 11 + seed) < 0.5 * slips) { const [x, y, h] = p[i], l = (40 + 130 * hash(i * 5 + seed)) * K; stroke(g, [[x - l * 0.5, y + h * (0.25 + 0.7 * hash(i + seed))], [x, y + h * (0.22 + 0.7 * hash(i + seed))], [x + l * 0.6, y + h * (0.3 + 0.7 * hash(i + seed))]], (2 + 5 * hash(i * 2 + seed)) * K, { color, in: 0.5, out: 0.6 }); }
    }

    // ---------- the camera stage ----------
    let GL = null, prog, S1;
    const small = (k) => { const c = env.makeCanvas(Math.ceil(W / k), Math.ceil(H / k)); return { c, g: c.getContext('2d'), k }; };
    function soften(from, L, px) { L.g.setTransform(1, 0, 0, 1, 0, 0); L.g.fillStyle = '#000000'; L.g.fillRect(0, 0, L.c.width, L.c.height); L.g.filter = px ? `blur(${px}px)` : 'none'; L.g.imageSmoothingQuality = 'high'; L.g.drawImage(from, 0, 0, L.c.width, L.c.height); L.g.filter = 'none'; return L.c; }
    // shoots a frame: frame is the finished drawing, glow a canvas on black or clear that holds only what gives light,
    // in its own colours (or null), look one of LOOKS or a copy of one. o overrides the look's film settings and adds
    //   tone [colour, amount]   a wash over the picture; para [[colour, amount, angle], [..]] a light and a dark grade
    //   sun, sunAt, sunC        light from outside the frame, how strong, where (in frame heights) and its colour
    //   impact 1, inks [a, b], invert   an impact frame in two inks; flash 0 to 1 toward white; jolt [x, y] px
    function finish(g, frame, glow, look, t, o = {}) {
      if (!GL) { GL = Gl.create(env, W, H); prog = GL.program(Gl.LIB + FINISH); S1 = { near: small(4), wide: small(10), ln: small(4), lw: small(12), lamp: small(1), none: small(40) }; soften(S1.none.c, S1.none, 0); }
      const f = { ...look.film, ...o }, v = c => hex(c).map(q => q / 255), para = f.para || [], tone = f.tone || ['#000000', 0], lamp = glow ? soften(glow, S1.lamp, 0) : S1.none.c;
      const u = {
        t, k: K, seed: o.seed || 1, src: frame, near: soften(frame, S1.near, 5), wide: soften(frame, S1.wide, 9), lamp, lampNear: glow ? soften(glow, S1.ln, 4) : lamp, lampWide: glow ? soften(glow, S1.lw, 9) : lamp,
        soft: f.soft || 0, glow: f.glow || 0, halo: f.halo || 0, grain: f.grain || 0, dust: f.dust || 0, weave: f.weave || 0, blurry: f.blur || 0, sat: f.sat ?? 1, vignette: f.vignette || 0, chroma: f.chroma || 0,
        pencil: look.pencil || 0, pastel: look.pastel || 0, impact: f.impact || 0, invert: f.invert ? 1 : 0, flash: f.flash || 0, jolt: f.jolt ? [-f.jolt[0], f.jolt[1]] : [0, 0],
        sun: f.sun || 0, sunAt: f.sunAt || [1.5, -0.1], sunC: v(f.sunC || '#ffe2b0'), lift: v(f.lift || '#000000'), gain: v(f.gain || '#ffffff'), tone: v(tone[0]), toneA: tone[1],
        para1: v(para[0] ? para[0][0] : '#000000'), paraA1: para[0] ? [para[0][1], para[0][2]] : [0, 0], para2: v(para[1] ? para[1][0] : '#000000'), paraA2: para[1] ? [para[1][1], para[1][2]] : [0, 0],
        ink1: v((f.inks || ['#050508', '#ffffff'])[0]), ink2: v((f.inks || ['#050508', '#ffffff'])[1]),
      };
      g.drawImage(GL.draw(prog, u), 0, 0);
    }

    return { W, H, K, shape, sample, stroke, cel, shadeOf, darkOf, head, HAIR, lock, billow, bank, fireball, splash, circus, trail, debris, beam, flare, bolt, focus, streaks, smear, sky, foam, finish };
  }

  // Cuts a film's shots to its song. map is the song map, and every place is a bar of it.
  //   shots [bar, draw]                   in order, each held until the next; the last one stops at end
  //   impact [bar, frames, ink, paper]    an impact frame, or a few that swap their two inks
  //   flash [bar, length, strength], jolt [bar, length, px]    both die away over their length
  //   fadeIn, fadeOut [from, to]          up from black and down to it
  // at(t) gives the shot's draw, u from 0 to 1 over it, the bar b, how dark the fade is, and film, the hits as finish
  // takes them. cuts and hits are in seconds, for the film to return beside its draw for shoot.js pops.
  function reel({ map, shots, end, impact = [], flash = [], jolt = [], fadeIn = null, fadeOut = null }) {
    const bar = map.bar || 240 / map.bpm, sec = q => map.offset + q[0] * bar;
    function at(t) {
      const b = (t - map.offset) / bar, film = {};
      let i = 0; while (i < shots.length - 1 && shots[i + 1][0] <= b + 1e-4) i++;
      const [from, draw] = shots[i], to = i < shots.length - 1 ? shots[i + 1][0] : end;
      for (const [q, n, ink, paper] of impact) { const k = Math.floor((b - q) * bar * FPS + 0.01); if (k >= 0 && k < n && b >= q - 1e-3) Object.assign(film, { impact: 1, inks: [ink, paper], invert: k % 2 === 1 }); }
      for (const [q, len, a] of flash) if (b >= q && b < q + len && !film.impact) film.flash = Math.max(film.flash || 0, a * (1 - (b - q) / len) ** 2);
      for (const [q, len, a] of jolt) if (b >= q && b < q + len) { const k = (1 - (b - q) / len) ** 2 * a, n = frameNo(t, 2); film.jolt = [(hash(n * 3.3) - 0.5) * 2 * k, (hash(n * 7.7) - 0.5) * 2 * k]; }
      const dark = Math.max(fadeIn ? 1 - ease(...fadeIn, b) : 0, fadeOut ? ease(...fadeOut, b) : 0);
      return { i, from, to, b: Math.max(b, from), u: clamp((b - from) / (to - from)), draw, film, dark };
    }
    return { at, cuts: shots.slice(1).map(sec), hits: [...impact, ...flash, ...jolt].map(sec) };
  }

  return { create, reel, LOOKS, FINISH, koma, frameNo, modulate, blink, lips, shake, triple, wave, hash, mix, times, rgba, ease, clamp, lerp, FPS };
});
