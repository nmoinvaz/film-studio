// Restyle scans: styles from instruments that see what eyes can't, by heat or by X-ray, and maps that read the frame
// as terrain, brighter ground higher and the subject standing up out of it as a peak.
//   thermal      a thermal camera: warm bodies glow white-hot through the iron palette, with the camera's readout
//   xray         an X-ray scanner: things glow by how dense they are, and the figure's bones shine through its flesh
//   topo         a topographic quadrangle: brown contours, every fourth bold, green woods and blue water in a collar
//   swissrelief  Swiss relief: soft hillshading lit from the upper left over elevation tints and fine contours
//   tanaka       Tanaka contours: terraces lit like stacked plates, white on the edges facing the light
//   hachure      a hachure map: short strokes running straight downhill, heavier on steeper ground
//   ridgeline    a ridgeline plot: stacked profiles of the scene, each hiding the ones behind, white on black
//   layered      a layered relief model: the terrain cut from stacked birch sheets, each casting a small shadow
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('../restyle.js'));
  else factory(root.Restyle);
})(typeof self !== 'undefined' ? self : this, function (Restyle) {
  'use strict';

  // ---------- thermal ----------
  // the iron palette, coldest first
  const IRON = ['#000005', '#1c0560', '#62068f', '#a8126f', '#df3a2c', '#f9861a', '#fdd03f', '#fffbe0'];
  const IRON_GLSL = `
vec3 iron(float x) {
  vec3 c[8] = vec3[8](${IRON.map(c => { const [r, g, b] = Restyle.hex(c); return `vec3(${(r / 255).toFixed(3)}, ${(g / 255).toFixed(3)}, ${(b / 255).toFixed(3)})`; }).join(', ')});
  x = clamp(x, 0., 1.) * 7.;
  int i = int(min(floor(x), 6.));
  return mix(c[i], c[i + 1], smoothstep(0., 1., x - float(i)));
}`;
  // Heat comes from the masks, not the colours: what is drawn on m.heat is body-warm, what is on m.light is hot,
  // and the rest takes a little warmth from how bright it is, with blue sky reading cold. The optics are soft,
  // the sensor is noisy, and the camera traces the edges faintly over the heat, as these cameras do.
  const THERMAL_POST = IRON_GLSL + `
float heatBlur(vec2 p, float r) {
  float c = 0.;
  for (int i = 0; i < 16; i++) { float a = float(i) * 2.39996, q = sqrt((float(i) + .5) / 16.) * r; c += warm(p + vec2(cos(a), sin(a)) * q); }
  return c / 16.;
}
float lightBlur(vec2 p, float r) {
  float c = 0.;
  for (int i = 0; i < 16; i++) { float a = float(i) * 2.39996, q = sqrt((float(i) + .5) / 16.) * r; c += glowing(p + vec2(cos(a), sin(a)) * q); }
  return c / 16.;
}
void main() {
  vec2 p = px();
  vec3 c = blur(p, 5. * k);
  float cold = clamp((c.b - max(c.r, c.g)) * 2.2, 0., 1.);
  float x = .2 + .28 * luma(c) - .16 * cold + .03 * (fbm(p * .006 + t * .05) - .5);
  // bodies: hottest at the core, cooler at the edges where they meet the air
  float b1 = heatBlur(p, 7. * k), b2 = heatBlur(p, 22. * k);
  float body = b1 * (.62 + .2 * b2) + .05 * (noise(p * .04) - .5) * b1;
  x = max(x, body);
  x = max(x, lightBlur(p, 9. * k) * .97 + lightBlur(p, 40. * k) * .12);
  x += grain(p * .5) * .035;
  vec3 col = iron(x);
  col += vec3(.9, .9, 1.) * edges(p, 1.5 * k) * .18;
  col *= vignette(p, .35);
  o = vec4(col, 1.);
}`;
  function ironCss(u) {
    const x = Math.min(0.9999, Math.max(0, u)) * 7, i = Math.floor(x), f = x - i;
    return Restyle.mix(IRON[i], IRON[i + 1], f);
  }
  Restyle.add({
    name: 'thermal', title: 'Thermal camera', family: 'scans',
    defaults: { lo: 12.0, hi: 41.5, spot: 36.4 },
    post: THERMAL_POST,
    paint: { line: 0 },
    dress(g, t, o, ctx) {
      const { W, H, S } = ctx;
      g.save();
      g.fillStyle = '#fff'; g.strokeStyle = '#fff';
      g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 4 * S;
      g.font = ctx.font(30, 'Helvetica', 'bold');
      g.fillText(`SP1 ${o.spot.toFixed(1)} °C`, 40 * S, 64 * S);
      g.font = ctx.font(18, 'Helvetica');
      g.fillText('ε 0.95', 40 * S, 92 * S);
      // the spot meter's crosshair on the focus
      const [fx, fy] = o.focus || [W / 2, H / 2], r = 26 * S;
      g.lineWidth = 2.5 * S;
      g.beginPath(); g.arc(fx, fy, r, 0, Math.PI * 2); g.stroke();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.beginPath(); g.moveTo(fx + dx * r * 0.5, fy + dy * r * 0.5); g.lineTo(fx + dx * r * 1.6, fy + dy * r * 1.6); g.stroke(); }
      // the scale bar, hottest at the top
      const bx = W - 70 * S, by = 120 * S, bh = H - 260 * S;
      const gr = g.createLinearGradient(0, by + bh, 0, by);
      for (let i = 0; i <= 16; i++) gr.addColorStop(i / 16, ironCss(i / 16));
      g.shadowBlur = 0;
      g.fillStyle = gr; g.fillRect(bx, by, 22 * S, bh);
      g.strokeRect(bx, by, 22 * S, bh);
      g.shadowBlur = 4 * S; g.fillStyle = '#fff';
      g.font = ctx.font(20, 'Helvetica', 'bold'); g.textAlign = 'right';
      g.fillText(`${o.hi.toFixed(1)}`, bx + 22 * S, by - 14 * S);
      g.fillText(`${o.lo.toFixed(1)}`, bx + 22 * S, by + bh + 32 * S);
      // the date and time, ticking with the film
      const [y, mo, d] = o.date || [2026, 10, 1], s = Math.floor(t), hh = 14 + Math.floor(s / 3600), mm = Math.floor(s / 60) % 60, ss = s % 60;
      const two = n => String(n).padStart(2, '0');
      g.textAlign = 'left'; g.font = ctx.font(18, 'Menlo, monospace');
      g.fillText(`${y}-${two(mo)}-${two(d)}  ${two(hh)}:${two(mm)}:${two(ss)}`, 40 * S, H - 40 * S);
      g.restore();
    },
  });

  // ---------- xray ----------
  // A scanner's negative. Empty space is dark, and everything else glows by how dense it looks, darker colours
  // denser and thicker toward the middle of each shape, with rims brightest where the beam crosses the most. The
  // subject's flesh is a pale haze, and its bones shine along the middle of its shape. The first pass measures how
  // far each point of the subject lies from its edge, and the bones are the ridge of that distance.
  const XRAY_DEPTH = `
// the subject swelled by 7 px, which closes the small gaps inside it, like the space between a hand and a knee, so
// the bones don't ring round them
float swell(vec2 q) {
  float e = 7. * k;
  return max(subject(q), max(max(subject(q + vec2(e, 0.)), subject(q - vec2(e, 0.))), max(subject(q + vec2(0., e)), subject(q - vec2(0., e)))));
}
// whether the ring of radius r round p lies inside the swelled subject
bool clear(vec2 p, float r, float turn) {
  for (int j = 0; j < 24; j++) { float a = float(j) * .261799 + turn; if (swell(p + vec2(cos(a), sin(a)) * r) < .5) return false; }
  return true;
}
void main() {
  vec2 p = px();
  float d = 0.;
  if (swell(p) > .5) {
    // rings out in 3 px steps to the first that crosses the edge, then halving back to it
    float lo = 0., hi = 60.;
    for (int i = 1; i <= 20; i++) { float r = float(i) * 3.; if (!clear(p, r * k, float(i) * .37)) { lo = r - 3.; hi = r; break; } }
    if (hi < 60.) for (int i = 0; i < 4; i++) { float m = .5 * (lo + hi); if (clear(p, m * k, m * .37)) lo = m; else hi = m; }
    d = max(.5, .5 * (lo + hi) - 7.);
  }
  o = vec4(d / 60., 0., 0., 1.);
}`;
  const XRAY_POST = `
float D0(vec2 p) { return texture(prev, uvOf(p)).r * 60.; }
// the depth, softened more where it is deeper, so its ridge runs clean through the body's thick middle too
float D(vec2 p) {
  float r = max(2.5, .18 * D0(p)) * k, s = D0(p) * 2.;
  for (int i = 0; i < 8; i++) { float a = float(i) * .785398; s += D0(p + vec2(cos(a), sin(a)) * r) + D0(p + vec2(cos(a + .39), sin(a + .39)) * r * .5); }
  return s / 18.;
}
void main() {
  vec2 p = px();
  vec3 c = blur(p, 1.2 * k);
  float sky = smoothstep(.03, .12, c.b - max(c.r, c.g)) * smoothstep(.35, .6, luma(c));
  float dens = mix(clamp(1.1 - luma(c), .18, 1.), .03, sky);
  float a = dens * (.22 + .45 * inside(p, 12. * k)) + .5 * edges(p, 1.8 * k) + .12 * edges(p, 6. * k);
  // the body: a haze of flesh thickening toward its middle, and the bones along the ridge of its depth
  float d = D(p), body = blurSubject(p, 1.5 * k);
  float rid = 0.;
  if (d > 3.) {
    float e = max(2.5, .3 * d) * k;
    for (int i = 0; i < 4; i++) {
      vec2 v = vec2(cos(float(i) * .785398), sin(float(i) * .785398)) * e;
      rid = max(rid, (d - .5 * (D(p + v) + D(p - v))) / (e / k));
    }
  }
  float bone = smoothstep(.22, .5, rid) * smoothstep(3., 6., d);
  a = mix(a, .16 + .3 * smoothstep(0., 30., d) + .3 * subjectEdge(p, 2. * k), body);
  vec3 col = mix(vec3(.012, .025, .06), vec3(.45, .68, .88), clamp(a, 0., 1.2));
  col = mix(col, vec3(.92, .98, 1.), bone * .95);
  col += vec3(.35, .65, 1.) * .18 * smoothstep(.05, .4, rid) * body;
  // the detector's faint banding and noise
  col *= .97 + .03 * sin(p.y * .9 / k);
  col += grain(p) * .03;
  col *= vignette(p, .4);
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'xray', title: 'X-ray scanner', family: 'scans',
    defaults: { lane: 2, scan: 4172, kv: 160, ma: 0.8, view: 'LATERAL' },
    post: [XRAY_DEPTH, XRAY_POST],
    paint: { line: 0 },
    dress(g, t, o, ctx) {
      const { W, H, S } = ctx, cy = '#9fd8ff';
      g.save();
      g.fillStyle = cy; g.strokeStyle = cy;
      g.font = ctx.font(20, 'Menlo, monospace');
      g.fillText(`LANE ${o.lane}   SCAN ${String(o.scan).padStart(5, '0')}`, 44 * S, 56 * S);
      g.fillText(`${o.kv} kV   ${o.ma.toFixed(1)} mA   ${o.view}`, 44 * S, 84 * S);
      // the side marker, as a technician lays a lead letter on the plate
      g.lineWidth = 2 * S;
      g.strokeRect(W - 96 * S, 36 * S, 52 * S, 52 * S);
      g.font = ctx.font(36, 'Helvetica', 'bold'); g.textAlign = 'center';
      g.fillText('R', W - 70 * S, 76 * S);
      // a ruler along the foot of the plate, in centimetres
      const y0 = H - 40 * S, x0 = 44 * S, step = 18 * S;
      g.globalAlpha = 0.8;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + 40 * step, y0); g.stroke();
      for (let i = 0; i <= 40; i++) { const h = i % 10 === 0 ? 18 : i % 5 === 0 ? 12 : 7; g.beginPath(); g.moveTo(x0 + i * step, y0); g.lineTo(x0 + i * step, y0 - h * S); g.stroke(); }
      g.font = ctx.font(14, 'Menlo, monospace');
      for (let i = 0; i <= 40; i += 10) g.fillText(String(i), x0 + i * step, y0 - 24 * S);
      g.textAlign = 'right'; g.font = ctx.font(18, 'Menlo, monospace');
      const s = Math.floor(t), two = n => String(n).padStart(2, '0');
      g.fillText(`09:${two(41 + Math.floor(s / 60) % 19)}:${two(s % 60)}`, W - 44 * S, H - 40 * S);
      g.restore();
    },
  });

  // ---------- terrain ----------
  // The map styles read the frame as terrain. Brighter is higher, the subject stands up out of it, and the field is
  // softened by a Gaussian in two passes, with gentle hills laid over so flat ground still has a lie to it. Heights
  // travel between passes in two bytes, red high and green low, so contours drawn from them stay smooth.
  const HEIGHT_IO = `
vec4 enc(float h) { float v = floor(clamp(h, 0., 1.) * 65535. + .5); return vec4(floor(v / 256.) / 255., mod(v, 256.) / 255., 0., 1.); }
float dec(ivec2 q) {
  q = clamp(q, ivec2(0), ivec2(res) - 1);
  vec4 c = texelFetch(prev, q, 0);
  return (floor(c.r * 255. + .5) * 256. + floor(c.g * 255. + .5)) / 65535.;
}
// the height at p, between texels
float H(vec2 p) {
  vec2 q = vec2(p.x, res.y - p.y) - .5, i = floor(q), f = q - i;
  ivec2 a = ivec2(i);
  return mix(mix(dec(a), dec(a + ivec2(1, 0)), f.x), mix(dec(a + ivec2(0, 1)), dec(a + ivec2(1, 1)), f.x), f.y);
}
// the slope at p, in height per px, pointing uphill
vec2 hgrad(vec2 p, float e) { return vec2(H(p + vec2(e, 0.)) - H(p - vec2(e, 0.)), H(p + vec2(0., e)) - H(p - vec2(0., e))) / (2. * e); }
// how much a contour line w px wide covers p, for contours every 1/n of height. The distance to the line comes from
// the slope over a few px rather than from neighbouring pixels, which the height's two bytes make ragged on gentle
// ground. Where lines crowd closer than a few px, as down a cliff, they merge into their average tone.
float slopeAt(vec2 p, float n) { return max(length(hgrad(p, 1.5 * k)) * n, 1e-5); }
float contourAt(vec2 p, float n, float w) {
  float gv = slopeAt(p, n), d = abs(fract(H(p) * n + .5) - .5) / gv;
  return mix(clamp(w * .5 + .5 - d, 0., 1.), clamp(w * gv, 0., 1.), smoothstep(.18, .45, gv));
}
// water: blue things, judged on the frame softened a little so shores run smooth, never the subject
float water(vec2 p) { vec3 c = blur(p, 3. * k); return smoothstep(.05, .11, c.b - max(c.r, c.g)) * step(.25, luma(c)) * (1. - blurSubject(p, 3. * k)); }
`;
  // the two passes that make the height field: across, then down with two octaves of gentle hills laid over. The
  // subject stands at top, above anything the frame's brightness reaches, so it always reads as the summit. raw
  // replaces the height read from the frame, as GLSL for a point p.
  function terrain({ sigma = 12, top = 0.8, gain = 0.62, base = 0.1, rough = 0.1, scale = 240, raw = null } = {}) {
    const f = v => v.toFixed(4);
    const blur = sample => `
  float s = ${f(sigma)} * k, sum = 0., wt = 0.;
  for (int i = -12; i <= 12; i++) { float x = float(i) / 4., w = exp(-.5 * x * x); sum += ${sample} * w; wt += w; }`;
    return [HEIGHT_IO + `
float raw(vec2 p) { float l = luma(S(p)); return ${raw || `mix(${f(base)} + ${f(gain)} * l, ${f(top)} + .08 * l, subject(p))`}; }
void main() {
  vec2 p = px();${blur('raw(p + vec2(x * s, 0.))')}
  o = enc(sum / wt);
}`, HEIGHT_IO + `
void main() {
  vec2 p = px();${blur('H(p + vec2(0., x * s))')}
  vec2 q = p / (k * ${f(scale)});
  o = enc(sum / wt + ${f(rough)} * (fbm(q) - .5 + .45 * (fbm(q * 2.6 + 11.) - .5)));
}`];
  }
  // a map's lettering: names made from syllables, never real places
  function placeName(rnd) {
    const a = ['Mer', 'Sel', 'Hal', 'Bran', 'Cor', 'Tal', 'Wen', 'Os', 'Ard', 'Fen', 'Lin', 'Gar'], b = ['ton', 'by', 'wick', 'ley', 'mere', 'dale', 'combe', 'stead', 'more', 'den'];
    return a[Math.floor(rnd() * a.length)] + b[Math.floor(rnd() * b.length)];
  }

  // ---------- topo ----------
  // a quadrangle sheet: cream paper, a woodland tint over green ground, open water in blue with its own depth lines,
  // and brown contours, every fourth one bold, under a faint grid
  const TOPO_POST = HEIGHT_IO + `
void main() {
  vec2 p = px();
  float h = H(p), v = h * 40.;
  vec3 c = blur(p, 3. * k);
  float wet = water(p), woods = smoothstep(.015, .06, c.g - max(c.r, c.b)) * (1. - wet) * (1. - blurSubject(p, 2. * k));
  vec3 col = vec3(.96, .945, .9) * (.97 + .04 * paper(p, 1.));
  col = mix(col, vec3(.79, .89, .7), woods * .9);
  col = mix(col, vec3(.67, .84, .94), wet);
  float idx = step(mod(floor(v + .5), 4.), .5);
  float ln = contourAt(p, 40., mix(1.1, 2.3, idx) * k);
  vec3 brown = mix(vec3(.76, .5, .27), vec3(.62, .36, .16), idx);
  col = mix(col, mix(brown, vec3(.36, .6, .82), wet), ln * mix(.9, .45 * (1. - idx), wet));
  // the shoreline, where the water's edge is
  float shore = clamp(fwidth(wet) * 2.5, 0., 1.);
  col = mix(col, vec3(.2, .45, .75), shore);
  // the grid, a thousand metres a square
  vec2 gq = abs(fract(p / (k * 270.)) - .5) * k * 270.;
  col = mix(col, vec3(.25, .25, .3), .25 * clamp(1. - min(gq.x, gq.y) + .5, 0., 1.));
  o = vec4(col, 1.);
}`;
  function topoBox(ctx) {
    const { W, H, S } = ctx, bh = H - 205 * S, bw = bh * W / H;
    return [(W - bw) / 2, 78 * S, bw, bh];
  }
  Restyle.add({
    name: 'topo', title: 'Topographic map', family: 'scans',
    defaults: { series: '7.5-MINUTE SERIES', interval: 20, summit: null, elevation: 2014 },
    post: [...terrain({ sigma: 18, rough: 0.14, scale: 280 }), TOPO_POST],
    paint: { line: 0 },
    box: topoBox,
    under(g, t, o, ctx) { g.fillStyle = '#f7f4ec'; g.fillRect(0, 0, ctx.W, ctx.H); },
    dress(g, t, o, ctx) {
      const { W, H, S } = ctx, [bx, by, bw, bh] = topoBox(ctx), rnd = Restyle.rng((o.seed || 1) + 41), ink = '#1d1b19';
      const name = (o.title || placeName(rnd)).toUpperCase();
      g.save();
      g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = 2 * S;
      g.strokeRect(bx, by, bw, bh);
      // the sheet's name and series over the top corners, its corner coordinates at the neatline
      g.font = ctx.font(22, 'Helvetica', 'bold'); g.textAlign = 'right';
      g.fillText(`${name} QUADRANGLE`, bx + bw, 32 * S);
      g.font = ctx.font(15, 'Helvetica'); g.fillText(`${o.series} (TOPOGRAPHIC)`, bx + bw, 52 * S);
      g.textAlign = 'left'; g.font = ctx.font(15, 'Helvetica', 'bold');
      g.fillText('DEPARTMENT OF SURVEYS', bx, 32 * S);
      g.font = ctx.font(13, 'Helvetica');
      g.fillText("42°15'", bx - 4 * S, by - 8 * S); g.textAlign = 'right'; g.fillText("71°52'30\"", bx + bw + 4 * S, by - 8 * S);
      g.fillText("42°07'30\"", bx - 8 * S, by + bh + 16 * S);
      // ticks every grid square along the neatline
      const sq = 270 * S * bw / W;
      for (let x = bx + sq; x < bx + bw - 2; x += sq) { g.beginPath(); g.moveTo(x, by); g.lineTo(x, by - 8 * S); g.moveTo(x, by + bh); g.lineTo(x, by + bh + 8 * S); g.stroke(); }
      for (let y = by + sq; y < by + bh - 2; y += sq) { g.beginPath(); g.moveTo(bx, y); g.lineTo(bx - 8 * S, y); g.moveTo(bx + bw, y); g.lineTo(bx + bw + 8 * S, y); g.stroke(); }
      // the summit: the subject is the high point, so it gets a spot height and a name
      const [fx, fy] = o.focus || [W / 2, H / 2], sx = bx + fx * bw / W, sy = by + (fy - 130 * S) * bh / H;
      g.fillStyle = '#7a3f15';
      g.beginPath(); g.moveTo(sx, sy - 6 * S); g.lineTo(sx + 6 * S, sy + 5 * S); g.lineTo(sx - 6 * S, sy + 5 * S); g.closePath(); g.fill();
      g.textAlign = 'left'; g.font = ctx.font(17, 'Helvetica', 'bold');
      g.fillText((o.summit || `${placeName(rnd)} Knob`).toUpperCase(), sx + 14 * S, sy - 4 * S);
      g.font = ctx.font(15, 'Helvetica'); g.fillText(String(o.elevation), sx + 14 * S, sy + 14 * S);
      // place names across the sheet, in the italic used for settlements and features
      g.fillStyle = ink; g.font = ctx.font(15, 'Times', 'italic');
      for (const [u, v] of o.labels || [[0.14, 0.62], [0.72, 0.78], [0.36, 0.86]]) g.fillText(placeName(rnd), bx + u * bw, by + v * bh);
      // the scale bar, the contour interval and a north arrow under the map
      const cx = W / 2, yb = by + bh + 44 * S, unit = 60 * S;
      g.textAlign = 'center'; g.font = ctx.font(15, 'Helvetica', 'bold');
      g.fillText('SCALE 1:24 000', cx, yb - 12 * S);
      for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#f7f4ec' : ink; g.fillRect(cx - 3 * unit + i * unit, yb, unit, 7 * S); }
      g.strokeRect(cx - 3 * unit, yb, 6 * unit, 7 * S);
      g.fillStyle = ink; g.font = ctx.font(12, 'Helvetica');
      for (let i = 0; i <= 6; i += 2) g.fillText(String(i / 2), cx - 3 * unit + i * unit, yb + 22 * S);
      g.fillText('MILES', cx + 3 * unit + 30 * S, yb + 8 * S);
      g.font = ctx.font(14, 'Helvetica'); g.fillText(`CONTOUR INTERVAL ${o.interval} FEET`, cx, yb + 44 * S);
      const nx = bx + 60 * S, ny = yb + 30 * S;
      g.beginPath(); g.moveTo(nx, ny - 34 * S); g.lineTo(nx + 7 * S, ny); g.lineTo(nx, ny - 8 * S); g.lineTo(nx - 7 * S, ny); g.closePath(); g.fill();
      g.font = ctx.font(14, 'Helvetica', 'bold'); g.fillText('N', nx, ny - 40 * S);
      g.textAlign = 'right'; g.font = ctx.font(13, 'Helvetica');
      g.fillText('Compiled from aerial photographs', bx + bw, yb + 4 * S);
      g.fillText('Field checked', bx + bw, yb + 22 * S);
      g.restore();
    },
  });

  // ---------- swissrelief ----------
  // elevation tints from soft green lowlands through straw to pale rock, shaded by a light from the upper left with
  // blue-grey in the shadows and a warm cast on the lit slopes, and faint brown contours
  const SWISS_POST = HEIGHT_IO + `
vec3 tint(float h) {
  vec3 a = vec3(.6, .72, .58), b = vec3(.78, .83, .62), c = vec3(.92, .88, .7), d = vec3(.85, .76, .64), e = vec3(.97, .96, .94);
  return h < .3 ? mix(a, b, h / .3) : h < .5 ? mix(b, c, (h - .3) / .2) : h < .72 ? mix(c, d, (h - .5) / .22) : mix(d, e, clamp((h - .72) / .2, 0., 1.));
}
void main() {
  vec2 p = px();
  float h = H(p);
  vec2 g = hgrad(p, 2.5 * k);
  vec3 n = normalize(vec3(-g * 200. * k, 1.)), L = normalize(vec3(-1., -1., 1.2));
  float s = dot(n, L) / L.z;
  vec3 col = tint(clamp((h - .28) / .42, 0., 1.));
  // the shadows go blue-grey and the lit slopes warm, and the low ground is a little hazier
  col *= mix(vec3(.58, .64, .77), vec3(1.), smoothstep(.1, 1., s));
  col = mix(col, vec3(1., .97, .86), clamp(s - 1., 0., 1.) * .5);
  col = mix(col, vec3(.8, .84, .86), (1. - smoothstep(.3, .5, h)) * .15);
  col = mix(col, vec3(.5, .36, .24), contourAt(p, 40., .8 * k) * .3);
  col *= .985 + .03 * paper(p, 1.);
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'swissrelief', title: 'Swiss relief', family: 'scans',
    post: [...terrain({ sigma: 16, rough: 0.24, scale: 320 }), SWISS_POST],
    paint: { line: 0 },
    dress(g, t, o, ctx) {
      const { W, H, S } = ctx;
      g.save();
      g.strokeStyle = '#3a3a3a'; g.lineWidth = 1.5 * S; g.strokeRect(28 * S, 28 * S, W - 56 * S, H - 56 * S);
      g.fillStyle = 'rgba(247,244,236,0.92)'; g.fillRect(28 * S, H - 96 * S, 360 * S, 68 * S); g.strokeRect(28 * S, H - 96 * S, 360 * S, 68 * S);
      g.fillStyle = '#2a2a2a'; g.font = ctx.font(24, 'Didot, Times, serif');
      g.fillText(o.title || 'Relief', 48 * S, H - 62 * S);
      g.font = ctx.font(13, 'Helvetica'); g.fillText('1:50 000   Äquidistanz 20 m', 48 * S, H - 40 * S);
      g.restore();
    },
  });

  // ---------- tanaka ----------
  // terraces stepped from slate up to pale grey, each edge a line whose weight follows how squarely it faces the
  // light, white on the lit side and near black on the shadowed
  const TANAKA_POST = HEIGHT_IO + `
void main() {
  vec2 p = px();
  float h = H(p), v = h * 34., lev = floor(v);
  vec3 col = mix(vec3(.2, .25, .32), vec3(.8, .82, .85), clamp((lev / 34. - .25) / .5, 0., 1.));
  vec2 g = hgrad(p, 1.5 * k);
  float facing = dot(-g / max(length(g), 1e-6), normalize(vec2(-1., -1.)));
  float ln = contourAt(p, 34., mix(.4, 3.4, abs(facing)) * k) * smoothstep(.0002, .0012, length(g));
  col = mix(col, mix(vec3(.06, .07, .1), vec3(.99, .99, .96), smoothstep(-.2, .2, facing)), ln);
  o = vec4(col, 1.);
}`;
  Restyle.add({ name: 'tanaka', title: 'Tanaka contours', family: 'scans', post: [...terrain({ sigma: 14, rough: 0.22, scale: 300 }), TANAKA_POST], paint: { line: 0 } });

  // ---------- hachure ----------
  // Short strokes on paper, each laid straight downhill and kept between two contours, so they fall into rows down
  // each slope. Steeper ground takes heavier strokes, and flat ground none. Open water is lined like an engraver's.
  const HACHURE_POST = HEIGHT_IO + `
void main() {
  vec2 p = px();
  float cell = 5. * k, band = 1. / 30.;
  float hb = H(p) / band, lev = floor(hb), ink = 0., wet = water(p);
  // a hair of paper between rows, at each contour
  float gap = smoothstep(.0, .08, fract(hb)) * smoothstep(1., .92, fract(hb));
  vec2 q = p / cell;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 id = floor(q) + vec2(i, j);
    vec2 s = (id + .5 + .12 * (vec2(h21(id), h21(id + 9.1)) - .5)) * cell;
    vec2 g = hgrad(s, 2. * k);
    float sl = clamp(length(g) * k / .005, 0., 1.);
    if (sl < .16) continue;
    vec2 d = g / length(g), a = s - d * cell * 1.6, b = s + d * cell * 1.6;
    vec2 pa = p - a, ba = b - a;
    float u = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.);
    float w = mix(.25, 1.1, sl) * k;
    ink = max(ink, clamp(w - length(pa - ba * u) + .5, 0., 1.));
  }
  ink *= gap;
  ink *= 1. - wet;
  float lines = clamp(.8 * k - abs(fract(p.y / (4.5 * k)) - .5) * 4.5 * k + .5, 0., 1.) * mix(.25, .8, smoothstep(.4, 0., wet - .5));
  ink = max(ink, lines * wet);
  ink = max(ink, clamp(fwidth(wet) * 3., 0., 1.));
  vec3 col = mix(vec3(.9, .87, .79), vec3(.96, .94, .89), paper(p, 1.4));
  col = mix(col, vec3(.12, .1, .09), ink * (.86 + .14 * noise(p * .4)));
  o = vec4(col, 1.);
}`;
  Restyle.add({
    name: 'hachure', title: 'Hachure map', family: 'scans',
    post: [...terrain({ sigma: 16, rough: 0.1, scale: 300 }), HACHURE_POST],
    paint: { line: 0 },
    dress(g, t, o, ctx) {
      const { W, H, S } = ctx;
      g.save();
      g.strokeStyle = '#1d1b19'; g.lineWidth = 3 * S; g.strokeRect(26 * S, 26 * S, W - 52 * S, H - 52 * S);
      g.lineWidth = 1 * S; g.strokeRect(36 * S, 36 * S, W - 72 * S, H - 72 * S);
      g.fillStyle = '#1d1b19'; g.textAlign = 'center';
      g.font = ctx.font(30, 'Didot, "Bodoni 72", Times, serif'); g.letterSpacing = `${Math.round(6 * S)}px`;
      g.fillText((o.title || 'Carte').toUpperCase(), W / 2, H - 56 * S);
      g.restore();
    },
  });

  // ---------- ridgeline ----------
  // Rows of the scene's profile stacked down the frame, nearer rows lower. Each row is filled black under its line,
  // so a nearer ridge hides the rows behind wherever it rises past them. The margins stay flat.
  const RIDGE_POST = HEIGHT_IO + `
void main() {
  vec2 p = px();
  float N = 70., top = .13 * res.y, bot = .93 * res.y, gap = (bot - top) / (N - 1.), A = 100. * k, w = 1.3 * k;
  float x = p.x / res.x, win = smoothstep(0., .14, x) * smoothstep(1., .86, x);
  int jhi = int(min(N - 1., floor((p.y + A + w - top) / gap))), jlo = int(max(0., ceil((p.y - w - top) / gap)));
  float minC = 1e9, line = 0.;
  for (int n = 0; n < 48; n++) {
    int j = jhi - n;
    if (j < jlo || p.y > minC + 1.) break;
    float b = top + float(j) * gap, hgt = H(vec2(p.x, b));
    float prof = max(0., hgt - .2) * win * (1. + .06 * (noise(vec2(p.x / (2.5 * k), float(j) * 7.3)) - .5));
    float c = b - A * prof;
    line = max(line, clamp(w - abs(p.y - c) + .5, 0., 1.) * clamp(minC - p.y + .5, 0., 1.));
    minC = min(minC, c);
  }
  o = vec4(mix(vec3(.035), vec3(.95, .94, .9), line), 1.);
}`;
  Restyle.add({ name: 'ridgeline', title: 'Ridgeline plot', family: 'scans', post: [...terrain({ sigma: 2.5, rough: 0.02, scale: 50, raw: '.08 + .3 * luma(S(p)) + .55 * subject(p) + .45 * edges(p, 1.5 * k)' }), RIDGE_POST], paint: { line: 0 } });

  // ---------- layered ----------
  // A model cut from sheets of birch, one per contour interval. Each sheet steps a little in tone, its grain running
  // across, its edge burnt dark by the laser, and the sheets above cast short shadows down and to the right.
  const LAYER_POST = HEIGHT_IO + `
void main() {
  vec2 p = px();
  float n = 20., h = H(p), v = h * n, lev = floor(v);
  vec2 L = normalize(vec2(-1., -1.));
  // each sheet's tone steps a little, less so where the sheets crowd down a cliff and are only a px or two wide
  float crowd = smoothstep(.2, .5, slopeAt(p, n));
  vec3 wood = mix(vec3(.78, .62, .44), vec3(.95, .87, .72), clamp(.15 + (1. - crowd) * (.25 * h21(vec2(lev, 3.)) + .12 * mod(lev, 2.)) + .9 * (v / n - .3), 0., 1.));
  float grn = noise(vec2(p.x / (k * 140.), p.y / (k * 3.5)) + lev * 13.7) * .6 + noise(vec2(p.x / (k * 40.), p.y / (k * 1.6)) + lev * 5.1) * .4;
  wood *= .93 + .1 * grn;
  // a point lies in shadow when a sheet rising toward the light stands taller than its distance from it, softened
  // over a few px at the shadow's edge
  float sh = 0.;
  for (int i = 1; i <= 20; i++) {
    float d = float(i) * 1.1 * k, up = floor(H(p + L * d) * n) - lev;
    sh = max(sh, clamp((up * 9. * k - d) / (3. * k) + .5, 0., 1.) * (1. - float(i) / 24.));
  }
  wood *= 1. - .55 * mix(sh, .6, crowd);
  wood = mix(wood, vec3(.28, .16, .09), contourAt(p, n, 1.7 * k) * .85);
  o = vec4(wood, 1.);
}`;
  Restyle.add({ name: 'layered', title: 'Layered relief model', family: 'scans', post: [...terrain({ sigma: 16, rough: 0.22, scale: 300 }), LAYER_POST], paint: { line: 0 } });
});
