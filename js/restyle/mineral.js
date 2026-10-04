// Restyle mineral: styles grown as crystals.
//   bismuth   hopper crystals of bismuth: every form a square pit of stair steps in mirror metal, banded in the gold,
//             pink, violet, blue and green of its oxide film, with a hill village of them as its own world
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('../restyle.js'));
  else factory(root.Restyle);
})(typeof self !== 'undefined' ? self : this, function (Restyle) {
  'use strict';
  const TAU = Math.PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mix3 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];

  // ---------- bismuth ----------
  // the oxide film's colours in the order they come as it thickens, which runs round to the first again
  const BIS_PAL = ['#f4c63d', '#f59a4c', '#ef5d8f', '#d03fc0', '#8546d9', '#3f5ae4', '#2f9bec', '#2fd0c9', '#55d882', '#bfdc4a'];
  const BIS_RGB = BIS_PAL.map(Restyle.hex), BIS_SILVER = [224, 226, 236];
  function iri(u) {
    const n = BIS_RGB.length, x = (((u % 1) + 1) % 1) * n, i = Math.floor(x) % n;
    return mix3(BIS_RGB[i], BIS_RGB[(i + 1) % n], x - Math.floor(x));
  }

  // The post leaves the style's own world as it was drawn, and gives it the lustre of metal. It grows everything
  // else as crystals. The frame is cut into squares, large where it is one flat colour and small where it has
  // detail. Each square is a hopper, a pit of steps going down to a point off its middle. A colour keeps its hue,
  // as a place on the oxide's ramp.
  const BISMUTH = `
uniform float own, cell, shimmer, sweep, shadows, nlamps;
uniform sampler2D faces, geom;
uniform vec3 sun, sunc, amb, skyA, skyB, hazec, geo, lampc;
uniform vec2 zr;
uniform vec4 lamps[8];
const vec3 SILVER = vec3(.87, .88, .92);
vec3 iri(float u) {
  float x = fract(u) * ninks;
  int i = int(x), n = int(ninks);
  return mix(inks[i], inks[i + 1 < n ? i + 1 : 0], fract(x));
}
// where a colour falls on the ramp, which runs backward round the hues from gold
float filmOf(vec3 c) {
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), d = mx - mn;
  if (d < 1e-4) return 0.;
  float h = mx == c.r ? mod((c.g - c.b) / d, 6.) : mx == c.g ? (c.b - c.r) / d + 2. : (c.r - c.g) / d + 4.;
  return fract(.125 - h / 6.);
}
// whether the frame is one colour, and all subject or all not, over the square at c0 of side s
bool even(vec2 c0, float s) {
  vec3 a = S(c0 + .5 * s);
  float sa = subject(c0 + .5 * s);
  for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) {
    vec2 q = c0 + s * (.08 + .42 * vec2(float(i), float(j)));
    if (length(S(q) - a) > .07 || abs(subject(q) - sa) > .5) return false;
  }
  return true;
}
// the height of what stands at p in the style's own world, in the lattice's units, and where on the lattice it is
float heightAt(vec2 p) { return mix(zr.x, zr.y, texelFetch(geom, ivec2(p.x, res.y - p.y), 0).r); }
vec3 placeAt(vec2 p) {
  float z = heightAt(p), s = (p.x - geo.x) / (.8660254 * geo.z), d = 2. * ((p.y - geo.y) / geo.z + z);
  return vec3(.5 * (s + d), .5 * (d - s), z);
}
// How much of the sun's light reaches the place from, whose face lies along n. It walks toward the sun, and the
// light is cut off where a box stands higher than the walk at the same place on screen, by no more than the box is
// thick, or than the walk could have gone through it in one step. A box only just higher cuts off part of it, which
// keeps a shadow's edge from breaking into teeth. The steps start about 2 px long on screen, whatever the lattice's
// scale.
float lightAt(vec3 from, vec3 n) {
  float st = 24. * k / geo.z, doubt = (zr.y - zr.x) / 255., far = .3 * st, pace = far, dark = 0.;
  from += n * .12 * st;
  for (int i = 0; i < 48; i++) {
    vec3 q = from + sun * far;
    vec2 at = vec2(geo.x + (q.x - q.y) * .8660254 * geo.z, geo.y + (.5 * (q.x + q.y) - q.z) * geo.z);
    if (at.x < 0. || at.y < 1. || at.x >= res.x || at.y >= res.y || q.z > zr.y) break;
    vec3 box = texelFetch(geom, ivec2(at.x, res.y - at.y), 0).rgb;
    float over = mix(zr.x, zr.y, box.r) - q.z;
    dark = max(dark, smoothstep(1.2 * doubt, 4. * doubt, over) * step(over, max(4. * box.b, 2. * pace)));
    if (dark > .99) break;
    pace = (.1 + .02 * float(i)) * st;
    far += pace;
  }
  return 1. - dark;
}
void main() {
  vec2 p = px();
  // the subject's crystals are half the size, so a figure keeps its shape
  float sj = step(.5, subject(p)), least = cell * k * (1. - .5 * sj), sz = least;
  vec2 c0 = floor(p / sz) * sz;
  for (int i = 3; i >= 1; i--) {
    float s2 = least * exp2(float(i));
    vec2 c2 = floor(p / s2) * s2;
    if (even(c2, s2)) { sz = s2; c0 = c2; break; }
  }
  vec2 mid = c0 + .5 * sz, q = p / k;
  vec3 col;
  // everything that moves comes round again every 30 seconds
  float ph = TAU * t / 30., turn = sin(3. * ph + (q.x * .7 + q.y) / 420.);
  vec2 drift = .4 * vec2(cos(ph), sin(ph));
  if (own > .5 && subject(mid) < .5) {
    col = S(p);
    // how much of this pixel faces along x, along y and up, with still water marked as all three
    vec3 w = texture(faces, uvOf(p)).rgb;
    float wet = min(w.r, min(w.g, w.b));
    w -= wet;
    float tot = w.r + w.g + w.b, land = min(tot, 1.);
    vec3 n = w / max(tot, 1e-3);
    // growth lines along each face, across x on the tops and the y faces and level on the x faces
    float gy = dot(q, vec2(-.5, .866)), gx = dot(q, vec2(.5, .866));
    vec3 lines = vec3(noise(vec2(gx * .8, 3.)) + .7 * noise(vec2(gx * .21, 9.)), noise(vec2(gy * .8, 5.)) + .7 * noise(vec2(gy * .21, 1.)), noise(vec2(gy * .6, 7.)) + .7 * noise(vec2(gy * .17, 4.))) - .85;
    // each way a face can lie mirrors its own part of the sky, which drifts
    vec3 env = vec3(fbm(q / 230. + vec2(3.1, 0.) + drift), fbm(q / 230. + vec2(0., 8.7) - drift.yx), fbm(q / 300. + vec2(5.3, 1.3) + drift.yx)) - .5;
    col *= 1. + dot(w, lines) * .12 + dot(w, env) * .7;
    turn = dot(w, sin(3. * ph + vec3(0., 2.1, 4.2) + (q.x * .7 + q.y) / 420.)) + (1. - land) * turn;
    // the sun or the moon lights each face by how squarely it meets it, where nothing stands in its way
    vec3 here = placeAt(p);
    float facing = max(dot(n, sun), 0.), reach = facing > 0. && land > .3 && shadows > 0. ? mix(1., lightAt(here, n), shadows) : 1.;
    vec3 light = amb + sunc * facing * reach;
    // a lamp lights what is near it, most where a face is turned to it
    for (int i = 0; i < 8; i++) {
      if (float(i) >= nlamps) break;
      vec3 d = lamps[i].xyz - here;
      light += lampc * (.25 + .75 * max(dot(n, normalize(d)), 0.)) / (1. + 3. * dot(d, d) / (lamps[i].w * lamps[i].w));
    }
    // a face that meets the light squarely gleams
    col = col * mix(vec3(1.), light, land) + sunc * pow(facing, 4.) * reach * land * (.16 + .5 * max(dot(w, env), 0.));
    // still water mirrors the sky, and far crystals fade into its haze
    col = mix(col, mix(skyA, skyB, smoothstep(.15, .95, luma(S(p)))), wet);
    col = mix(col, hazec, texelFetch(geom, ivec2(p.x, res.y - p.y), 0).g);
    // light off the brightest metal spills round it
    vec3 near = blur(p, 7. * k);
    col += .55 * pow(max(near - .6, 0.), vec3(1.5)) * luma(amb + .5 * sunc);
  } else {
    vec3 a = S(mid);
    vec2 f = (p - c0) / sz - .5;
    // the pit's deepest point lies off the middle, and the steps crowd toward it
    vec2 e = (vec2(h21(c0), h21(c0 + 7.3)) - .5) * .32, g = (f - e) / (.5 - sign(f - e) * e);
    float n = 2. + floor(log2(sz / least) * 1.4 + .01), st = (1. - max(abs(g.x), abs(g.y))) * n;
    float L = min(floor(st), n - 1.), across = (st - L) * .5 * sz / n;
    // how the wall above this step faces the light, which comes from the upper left
    float side = abs(g.x) > abs(g.y) ? sign(g.x) * .6 : sign(g.y) * .8;
    float mx = max(a.r, max(a.g, a.b)), sat = mx - min(a.r, min(a.g, a.b));
    float u = filmOf(a) + (1. - .6 * sj) * ((h21(c0 + 3.1) > .5 ? .045 : -.045) * L + (h21(c0 + 1.7) - .5) * .06 + .05 * (f.x + f.y));
    col = mix(SILVER, iri(u), smoothstep(.04, .3, sat)) * (.2 + .92 * mx);
    // each step down is deeper in shade, and mirrors a different part of the sky
    col *= pow(.94, L) * (1. + .14 * sin(L * 2.3 + h21(c0) * 6.) - .3 * f.y);
    float wall = (1. - smoothstep(1.1 * k, 2.1 * k, across)) * step(.5, L);
    col = mix(col, side > 0. ? col * 1.45 + .22 : col * .32, wall);
    col *= 1. - .28 * (1. - smoothstep(2. * k, 6. * k, across)) * step(side, 0.) * step(.5, L) * (1. - wall);
    // a dark seam between crystals, and light along the rim's upper and left edges
    float seam = min(min(f.x + .5, .5 - f.x), min(f.y + .5, .5 - f.y)) * sz, tl = min(f.x + .5, f.y + .5) * sz;
    col *= .4 + .6 * smoothstep(0., 1.3 * k, seam);
    col += .28 * smoothstep(.6 * k, 1.4 * k, tl) * (1. - smoothstep(1.6 * k, 2.8 * k, tl));
    // the subject's outline catches the light
    col += .45 * subjectEdge(p, 2. * k);
    // in the style's own world it stands in that world's light
    if (own > .5) col *= amb + .6 * sunc;
  }
  // the oxide's colours drift as the light moves over it, and now and then a band of light crosses the metal
  col = hue(col, shimmer * .22 * turn);
  float band = (p.x * .8 + p.y * .6) / k - mod(t * 300., 4500.) + 600.;
  col *= 1. + sweep * .4 * exp(-band * band / 20000.);
  // lamps and lit windows glow
  float gl = 0.;
  for (int i = 0; i < 16; i++) { float an = float(i) * 2.39996, r = sqrt((float(i) + .5) / 16.) * 26. * k; gl += glowing(p + vec2(cos(an), sin(an)) * r); }
  col += vec3(1., .8, .46) * gl / 16. * .5;
  o = vec4(col * vignette(p, .55), 1.);
}`;

  const smooth = (a, b, v) => { const u = clamp((v - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
  // the sky's colours at its top, its middle and low down, by night, by day and with the sun at the horizon
  const BIS_SKY = { night: [[8, 9, 32], [31, 26, 82], [91, 47, 128]], day: [[34, 92, 208], [92, 166, 236], [200, 232, 244]], dusk: [[50, 44, 120], [204, 88, 142], [255, 174, 98]] };
  // The light at an hour of the day, from 0 to 24. The sun is up from 6 to 18 and crosses the sky from left to right,
  // and the moon crosses it the same way through the night. Gives the sky's three colours, how far it is night, where
  // the sun or the moon stands (across the frame from 0 to 1, and down it in px at 1080p) and its colour, the way to
  // it in the lattice, and the colours of its light and of the light from the sky.
  function bisDay(hour) {
    const h = ((hour % 24) + 24) % 24, up = Math.sin((h - 6) / 12 * Math.PI), sunny = up > 0;
    const day = smooth(-0.08, 0.5, up), dusk = Math.exp(-((up / 0.4) ** 2)), night = 1 - smooth(-0.2, 0.12, up);
    const th = sunny ? (h - 6) / 12 : ((h + 6) % 24) / 12, hi = Math.sin(th * Math.PI), side = -Math.cos(th * Math.PI);
    // the light comes from the side of the frame its source is on, and a little from the front, so the faces we see
    // are lit in turn
    const tilt = 0.15 + hi, level = Math.cos(tilt) / Math.hypot(side, 0.45) * Math.SQRT1_2;
    const orb = sunny ? mix3([255, 120, 56], [255, 246, 224], smooth(0.05, 0.55, hi)) : [150, 176, 255], power = smooth(0, 0.2, hi) * (sunny ? 0.72 : 0.34);
    return {
      sky: [0, 1, 2].map(i => mix3(mix3(BIS_SKY.night[i], BIS_SKY.day[i], day), BIS_SKY.dusk[i], dusk * 0.85)),
      night, sunny, at: [0.03 + 0.94 * th, 370 - 295 * hi], orb,
      dir: [(side + 0.45) * level, (0.45 - side) * level, Math.sin(tilt)],
      sunc: orb.map(v => v / 255 * power),
      amb: mix3(mix3([0.2, 0.2, 0.36], [0.5, 0.54, 0.62], day), [0.54, 0.42, 0.5], dusk * 0.7),
    };
  }

  // Boxes on one lattice, seen from above their +x +y +z corner as a cluster of crystals is, so each shows its top,
  // its y face on the left and its x face on the right. A face can be sunk in square steps, as a hopper crystal's
  // are, and the steps take the oxide's colours in turn. unit is the lattice's spacing in px, and (ox, oy) is where
  // its origin falls. opt.heights is the lowest and highest heights the post must tell apart, and opt.weight scales
  // the lines along edges, for a lattice seen close. With opt.bake the boxes carry their own light, the top lit most
  // and the x face least, for a picture the post will not light.
  const ISO_A = Math.cos(Math.PI / 6), ISO_B = 0.5, AX = [[1, 2], [0, 2], [0, 1]], LIT = [0.5, 0.76, 1], TURN = [0.09, 0.04, 0];
  const FLOORS = { glow: [255, 236, 168], dark: [24, 15, 46], silver: [206, 214, 230] };
  function lattice(ctx, unit, ox, oy, opt = {}) {
    const { W, H } = ctx, S = ctx.S * (opt.weight || 1), boxes = [], bake = opt.bake, [zlo, zhi] = opt.heights || [0, 1];
    // a point on screen, with its height
    const P = (x, y, z) => [ox + (x - y) * ISO_A * unit, oy + ((x + y) * ISO_B - z) * unit, z];
    // a point on the face whose normal is axis n, at c along it
    const V = (n, c, a, b) => (n === 0 ? P(c, a, b) : n === 1 ? P(a, c, b) : P(a, b, c));
    // the openings of one pit, each inside the last, starting with its own region when it has one, as a window does
    function rings(r, pit, rnd) {
      const out = [];
      let [a0, a1, b0, b1] = r;
      for (let i = 0; i < pit.n; i++) {
        if (i || !pit.a) { const [lo, hi] = pit.inset, j = () => lo + (hi - lo) * rnd(); a0 += j(); a1 -= j(); b0 += j(); b1 -= j(); }
        // a pit sunk over a whole face stops before its steps get too fine, and an opening can be as small as an eye
        if (Math.min(a1 - a0, b1 - b0) < (pit.a ? 0.004 : 0.1)) break;
        out.push([a0, a1, b0, b1]);
      }
      return out;
    }
    const auto = (w, h) => { const m = Math.min(w, h); return m < 0.55 ? [] : [{ n: clamp(Math.floor(m / 0.6), 1, 5), inset: [0.07 * m, 0.15 * m], drop: 0.08 * m }]; };
    // A box from (x0, y0, z0) to (x1, y1, z1). o.u is its colour as a place on the oxide's ramp, from 0 to 1 and
    // round again, o.du how far each step down a pit moves along it, o.metal how bare the metal is, o.far how deep in
    // the haze it stands, o.dim how much darker it is, o.drift how far the colour runs along one face, and o.glow
    // and o.heat how much it shines and warms. o.x, o.y and o.top list the pits in those faces, each { n steps,
    // inset: [least, most], drop, floor }, with a: [from, to] and b: [from, to] for a pit that opens in just that
    // part of the face, measured from the face's low corner. A floor is 'glow' for a lit window, 'dark', 'silver'
    // for still water, or a colour as [r, g, b]. o.thick is how thick the thing it is part of is, for its shadow,
    // when that is more than the box's own thinnest side. A
    // face not listed sinks one pit to fit its size, unless o.plain. o.stand says things stand on the floor of its
    // top pit, not on its rim.
    function box(x0, y0, z0, x1, y1, z1, o, rnd) {
      const b = { x0, y0, z0, x1, y1, z1, o: { u: 0, du: 0.04, drift: 0.05, metal: 0, dim: 0, far: 0, glow: 0, ...o, thick: o.thick || Math.min(x1 - x0, y1 - y0, z1 - z0) } };
      const faces = [[y0, y1, z0, z1], [x0, x1, z0, z1], [x0, x1, y0, y1]];
      b.pits = ['x', 'y', 'top'].map((key, n) => {
        const r = faces[n], list = o[key] || (o.plain || o[key] === null ? [] : auto(r[1] - r[0], r[3] - r[2]));
        return list.map(p => ({ ...p, rings: rings(p.a ? [r[0] + p.a[0], r[0] + p.a[1], r[2] + p.b[0], r[2] + p.b[1]] : r, p, rnd) }));
      });
      const top = b.pits[2][0], sunk = top && top.rings.length;
      b.zt = z1 - (o.stand && sunk ? top.rings.length * top.drop : 0);
      b.inner = sunk ? top.rings[top.rings.length - 1] : faces[2];
      boxes.push(b);
      return b;
    }
    // a face's colour, shift along the ramp from its own, each face seeing the film at its own angle
    function shade(o, n, level, shift = 0) {
      const c = mix3(iri(o.u + TURN[n] + level * o.du + shift), BIS_SILVER, o.metal);
      return mix3(c.map(v => v * (bake ? LIT[n] : 1) * 0.93 ** level * (1 - o.dim)), [255, 240, 190], o.glow);
    }
    function poly(pts, closed = true) {
      const p = new ctx.env.Path2D();
      pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
      if (closed) p.closePath();
      return p;
    }
    const FACE = ['#ff0000', '#00ff00', '#0000ff'];
    // a height, with how deep in the haze its box stands and how thick the box is, as a colour for the post to read
    const coded = (z, o) => `rgb(${Math.round(255 * clamp((z - zlo) / (zhi - zlo), 0, 1))},${Math.round(255 * o.far)},${Math.round(255 * clamp(o.thick / 4, 0, 1))})`;
    // Fills four points as a face on axis n, level steps down a pit. The film's colour drifts along it, light at the
    // first point and dark at the third, as polished metal's does. floor is a pit's floor, where it has one of its
    // own. For the post, fg takes which way the face lies, with still water as white and what gives or takes no
    // light as black, and zg its height.
    function quad(G, pts, o, n, level, floor) {
      const [g, fg, , , zg] = G, flat = floor ? FLOORS[floor] || floor : null, p = poly(pts), c = flat || shade(o, n, level), gr = g.createLinearGradient(pts[0][0], pts[0][1], pts[2][0], pts[2][1]);
      const a = flat || shade(o, n, level, -o.drift), b = flat || shade(o, n, level, o.drift), sheen = flat ? 0.12 : 0.24;
      gr.addColorStop(0, Restyle.css(a.map(v => v + (255 - v) * sheen)));
      // a silver floor mirrors the sky, bright along its far edge and dark overhead
      if (flat === FLOORS.silver) { gr.addColorStop(0.22, '#f3f5ff'); gr.addColorStop(0.5, '#8f9bd6'); gr.addColorStop(1, '#2b2a6a'); }
      else { gr.addColorStop(0.5, Restyle.css(c)); gr.addColorStop(1, Restyle.css(b.map(v => v * (1 - sheen)))); }
      g.fillStyle = gr; g.fill(p);
      g.strokeStyle = Restyle.css(c); g.lineWidth = 0.8 * S; g.lineJoin = 'round'; g.stroke(p);
      fg.fillStyle = fg.strokeStyle = floor === 'silver' ? '#fff' : FLOORS[floor] || o.glow > 0.5 ? '#000' : FACE[n]; fg.lineWidth = 0.8 * S; fg.fill(p); fg.stroke(p);
      // a wall's height runs down it, along lines that lie level on the wall
      const zs = pts.map(q => q[2]), hi = Math.max(...zs), lo = Math.max(Math.min(...zs), zlo);
      if (hi - lo < 1e-6) zg.fillStyle = coded(hi, o);
      else {
        const q = pts[zs.indexOf(hi)], d = ISO_A * (hi - lo) * unit, fall = zg.createLinearGradient(q[0], q[1], q[0] + (n ? -ISO_B : ISO_B) * d, q[1] + ISO_A * d);
        fall.addColorStop(0, coded(hi, o)); fall.addColorStop(1, coded(lo, o));
        zg.fillStyle = fall;
      }
      zg.strokeStyle = zg.fillStyle; zg.lineWidth = 0.8 * S; zg.fill(p); zg.stroke(p);
    }
    function line(g, pts, col, w = 1) { g.strokeStyle = col; g.lineWidth = w * S; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(poly(pts, false)); }
    // Ring i of a pit in the face at c on axis n. It draws the two walls that face the eye, the floor, and the
    // rings inside it.
    function sink(G, o, n, c, pit, i) {
      const r = pit.rings[i];
      if (!r) return;
      const [g, fg, lg, , zg] = G, [a0, a1, b0, b1] = r, c1 = c - pit.drop, [na, nb] = AX[n], last = i === pit.rings.length - 1;
      const open = [V(n, c, a0, b0), V(n, c, a1, b0), V(n, c, a1, b1), V(n, c, a0, b1)], corner = V(n, c1, a0, b0);
      const floor = [corner, V(n, c1, a1, b0), V(n, c1, a1, b1), V(n, c1, a0, b1)], mouth = poly(open);
      const light = `rgba(255,255,255,${0.55 * (1 - o.far)})`, dark = `rgba(10,6,30,${0.5 * (1 - 0.6 * o.far)})`;
      for (const m of [g, fg, zg]) { m.save(); m.clip(mouth); }
      quad(G, [open[0], open[3], floor[3], corner], o, na, i + 1);
      quad(G, [open[0], open[1], floor[1], corner], o, nb, i + 1);
      quad(G, n === 2 ? floor : [floor[3], floor[2], floor[1], floor[0]], o, n, i + 1, last ? pit.floor : null);
      if (last && pit.floor === 'glow') { lg.save(); lg.clip(mouth); lg.fillStyle = '#fff'; lg.fill(poly(floor)); lg.restore(); }
      line(g, [floor[3], corner, floor[1]], dark, 0.9);
      line(g, [open[0], corner], dark, 0.9);
      sink(G, o, n, c1, pit, i + 1);
      line(g, [open[1], open[2], open[3]], dark, 1.6);
      for (const m of [g, fg, zg]) m.restore();
      line(g, [open[3], open[0], open[1]], light, 1);
    }
    function one(G, b) {
      const [g, , lg, hg] = G, { x0, y0, z0, x1, y1, z1, o } = b;
      const hull = poly([P(x0, y0, z1), P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0), P(x0, y1, z1)]);
      // it hides the lights behind it
      for (const m of [lg, hg]) { m.globalCompositeOperation = 'destination-out'; m.fillStyle = '#000'; m.fill(hull); m.globalCompositeOperation = 'source-over'; }
      const faces = [[0, x1, [y0, y1, z0, z1]], [1, y1, [x0, x1, z0, z1]], [2, z1, [x0, x1, y0, y1]]];
      for (const [n, c, [a0, a1, b0, b1]] of faces) {
        // a side is lightest along its top, and a top at its far corner
        quad(G, n === 2 ? [V(n, c, a0, b0), V(n, c, a1, b0), V(n, c, a1, b1), V(n, c, a0, b1)] : [V(n, c, a0, b1), V(n, c, a1, b1), V(n, c, a1, b0), V(n, c, a0, b0)], o, n, 0);
        for (const pit of b.pits[n]) sink(G, o, n, c, pit, 0);
      }
      line(g, [P(x0, y1, z1), P(x0, y0, z1), P(x1, y0, z1)], `rgba(10,6,30,${0.35 * (1 - o.far)})`, 0.8);
      const light = `rgba(255,255,255,${0.6 * (1 - o.far)})`;
      line(g, [P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], light, 1.1);
      line(g, [P(x1, y1, z1), P(x1, y1, z0)], light, 1.1);
      if (o.glow) { lg.fillStyle = `rgba(255,255,255,${o.glow})`; lg.fill(hull); }
      if (o.heat) { hg.fillStyle = `rgba(255,255,255,${o.heat})`; hg.fill(hull); }
    }
    // Draws every box, far ones first, into the scene g, with the way each face lies into fg, its lights into lg, its
    // heat into hg and its heights into zg. One box is behind another when it ends, on some axis, before the other
    // starts. Two boxes whose outlines overlap on screen can't each be behind the other, so the order follows those
    // pairs.
    function draw(...G) {
      const e = 1e-6, list = boxes.filter(b => {
        [b.sx0, b.sy0] = P(b.x0, b.y1, 0); [b.sx1] = P(b.x1, b.y0, 0);
        b.sy0 = P(b.x0, b.y0, b.z1)[1]; b.sy1 = P(b.x1, b.y1, b.z0)[1];
        b.next = []; b.wait = 0;
        // its outline on screen is six-sided, and lies between these bounds on x - y, x - z and y - z
        b.hex = [b.x0 - b.y1, b.x1 - b.y0, b.x0 - b.z1, b.x1 - b.z0, b.y0 - b.z1, b.y1 - b.z0];
        return b.sx1 > 0 && b.sx0 < W && b.sy1 > 0 && b.sy0 < H;
      });
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j], p = a.hex, q = b.hex;
        if (p[0] >= q[1] - e || q[0] >= p[1] - e || p[2] >= q[3] - e || q[2] >= p[3] - e || p[4] >= q[5] - e || q[4] >= p[5] - e) continue;
        const ab = a.x1 <= b.x0 + e || a.y1 <= b.y0 + e || a.zt <= b.z0 + e, ba = b.x1 <= a.x0 + e || b.y1 <= a.y0 + e || b.zt <= a.z0 + e;
        if (ab && !ba) { a.next.push(b); b.wait++; } else if (ba && !ab) { b.next.push(a); a.wait++; }
      }
      const ready = list.filter(b => !b.wait);
      let left = list.length;
      while (left) {
        if (!ready.length) {
          // boxes can go round in a ring, each behind the next, so start with the farthest
          const far = list.filter(b => !b.done).reduce((a, b) => (b.x1 + b.y1 + b.z1 < a.x1 + a.y1 + a.z1 ? b : a));
          far.wait = 0; ready.push(far);
        }
        const b = ready.pop();
        if (b.done) continue;
        b.done = true; left--;
        one(G, b);
        for (const nx of b.next) if (!nx.done && --nx.wait === 0) ready.push(nx);
      }
    }
    return { box, draw, P, unit };
  }

  // What a scene is built from, on the lattice L: box, which adds a box, and makers of lamps, houses, trees, furniture
  // and figures. smoke(x, y, z, size) starts smoke rising, and light(x, y, z, reach) puts a lamp's light there for
  // the post, up to eight of them. px gives a lattice point on screen. R, pick and rnd are the scene's own chance.
  function bisKit(L, rnd, S) {
    const R = (a, b) => a + (b - a) * rnd(), pick = l => l[Math.floor(rnd() * l.length)], smokes = [], lights = [];
    const B = (x0, y0, z0, x1, y1, z1, opt = {}) => L.box(x0, y0, z0, x1, y1, z1, opt, rnd);
    const px = (x, y, z) => L.P(x, y, z).slice(0, 2);
    const smoke = (x, y, z, size = 1) => smokes.push([...px(x, y, z), size * L.unit / (24 * S)]);
    const light = (x, y, z, reach) => lights.push([x, y, z, reach]);
    // a lamp on a post, which lights what is within about reach of it when given one
    function lamp(x, y, z, reach) {
      B(x - 0.07, y - 0.07, z, x + 0.07, y + 0.07, z + 1.6, { u: 0.5, metal: 0.7, plain: true });
      B(x - 0.2, y - 0.2, z + 1.6, x + 0.2, y + 0.2, z + 2, { u: 0.02, glow: 0.85, plain: true });
      if (reach) light(x, y, z + 1.8, reach);
    }
    // the windows and the door along one wall, len long, of a house with this many storeys
    function openings(len, storeys, door) {
      const list = [{ n: 1, inset: [0.12, 0.2], drop: 0.05 }], n = Math.max(1, Math.floor((len - 0.5) / 1.25)), gap = len / n, di = door ? Math.floor(rnd() * n) : -1;
      for (let i = 0; i < n; i++) for (let s = 0; s < storeys; s++) {
        const c = gap * (i + 0.5);
        if (i === di && !s) list.push({ a: [c - 0.36, c + 0.36], b: [0, 1.5], n: 2, inset: [0.07, 0.1], drop: 0.12, floor: 'dark' });
        else list.push({ a: [c - 0.3, c + 0.3], b: [1 + s * 2.2, 1.8 + s * 2.2], n: 2, inset: [0.06, 0.09], drop: 0.08, floor: rnd() < 0.7 ? 'glow' : 'dark' });
      }
      return { list, door: di < 0 ? null : gap * (di + 0.5) };
    }
    // A house with gold walls, and a roof stepped up to a ridge or a point in pink and violet, or flat and sunk. Smoke
    // rises from its chimney. Returns door, the spot on the ground in front of its door.
    function house(x0, y0, x1, y1, z) {
      const w = x1 - x0, dp = y1 - y0, storeys = Math.min(w, dp) > 3.3 && rnd() < 0.4 ? 2 : 1, h = storeys === 2 ? R(4.6, 5.1) : R(2.5, 3.1);
      const roof = pick(['gable', 'gable', 'zig', 'flat']), ox = openings(dp, storeys, dp >= w), oy = openings(w, storeys, dp < w);
      B(x0, y0, z, x1, y1, z + h, { u: R(0.96, 1.07), du: 0.03, x: ox.list, y: oy.list, top: roof === 'flat' ? [{ n: 3, inset: [0.22, 0.4], drop: 0.16 }] : null });
      let top = z + h;
      if (roof !== 'flat') {
        const zig = roof === 'zig', alongX = w >= dp, t = 0.4, th = 0.34, n = Math.max(2, Math.floor(Math.min(w, dp) / 2 / t - 0.3)), ru = R(0.17, 0.33);
        for (let i = 0; i < n; i++) {
          const ix = zig || !alongX ? i * t : 0, iy = zig || alongX ? i * t : 0, ov = i ? 0 : 0.18;
          B(x0 + ix - ov, y0 + iy - ov, top, x1 - ix + ov, y1 - iy + ov, top + th, { u: ru + i * 0.022, plain: true, thick: Math.min(w, dp) });
          top += th;
        }
        // a chimney up the back wall
        const cy = y0 + dp * R(0.25, 0.6), ct = top + R(0.3, 0.7);
        smoke(x0 - 0.48, cy + 0.3, ct);
        B(x0 - 0.78, cy, z, x0 - 0.18, cy + 0.6, ct, { u: 0.45, metal: 0.55, x: null, y: null, top: [{ n: 1, inset: [0.12, 0.14], drop: 0.3, floor: 'dark' }] });
      }
      // a step at the door, and a lamp beside it
      if (ox.door !== null) { const c = y0 + ox.door; B(x1, c - 0.5, z, x1 + 0.35, c + 0.5, z + 0.12, { u: 0.4, metal: 0.5, plain: true }); lamp(x1 + 0.45, c + 0.95, z); return { door: [x1 + 0.6, c, z] }; }
      const c = x0 + oy.door;
      B(c - 0.5, y1, z, c + 0.5, y1 + 0.35, z + 0.12, { u: 0.4, metal: 0.5, plain: true }); lamp(c + 0.95, y1 + 0.45, z);
      return { door: [c, y1 + 0.6, z] };
    }
    // a broad tree, with a crown of one crystal and smaller ones grown on its top and sides
    function oak(x, y, z, c) {
      const th = R(0.9, 1.4), u = R(0.76, 0.9), h = c / 2, zc = z + th, grow = () => c * R(0.42, 0.6), off = s => R(-1, 1) * (h - s / 2);
      B(x - 0.16, y - 0.16, z, x + 0.16, y + 0.16, zc, { u: 0.08, metal: 0.5, plain: true });
      B(x - h, y - h, zc, x + h, y + h, zc + c, { u, du: 0.035, thick: c });
      let s = grow(), a = off(s), b = off(s);
      B(x + a - s / 2, y + b - s / 2, zc + c, x + a + s / 2, y + b + s / 2, zc + c + s, { u: u + 0.05, du: 0.035, thick: c });
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        if (rnd() < 0.2) continue;
        s = grow(); a = off(s);
        const zs = zc + R(0, c - s), cx = x + dx * (h + s / 2) + (dx ? 0 : a), cy = y + dy * (h + s / 2) + (dy ? 0 : a);
        B(cx - s / 2, cy - s / 2, zs, cx + s / 2, cy + s / 2, zs + s, { u: u + R(-0.05, 0.05), du: 0.035, thick: c });
      }
    }
    // a tall tree of square tiers, each smaller than the one under it
    function pine(x, y, z, r) {
      const n = 3 + Math.floor(r * 2.2), th = 0.44, u = R(0.72, 0.84), z0 = z + 0.6;
      B(x - 0.14, y - 0.14, z, x + 0.14, y + 0.14, z0, { u: 0.08, metal: 0.5, plain: true });
      for (let i = 0; i < n; i++) { const w = r * (1 - i / n) + 0.1; B(x - w, y - w, z0 + i * th, x + w, y + w, z0 + (i + 1) * th, { u: u + i * 0.02, plain: true, thick: 2 * r }); }
    }
    // a table with a slab for a top, h above the floor at z, on a leg at each corner
    function table(x0, y0, x1, y1, z, h, o = {}) {
      const opt = { u: 0.08, metal: 0.25, plain: true, ...o };
      for (const x of [x0 + 0.05, x1 - 0.12]) for (const y of [y0 + 0.05, y1 - 0.12]) B(x, y, z, x + 0.07, y + 0.07, z + h - 0.05, opt);
      return B(x0, y0, z + h - 0.05, x1, y1, z + h, opt);
    }
    // a stool, a crystal h high with its sides sunk
    const stool = (x, y, z, h, o = {}) => B(x - 0.16, y - 0.16, z, x + 0.16, y + 0.16, z + h, { u: 0.5, metal: 0.35, top: null, ...o });
    // A figure built of crystals at (x, y) on the floor at z, facing 'x', '-x', 'y' or '-y'. o.size scales it, about
    // 0.65 for a small child. o.seat is the height of its seat above the floor, and with none it stands. o.skin,
    // o.hair, o.top and o.legs are colours as places on the ramp, o.grey how silver its hair is, and o.cut its hair,
    // 'crop', 'long', 'bun' or 'tails'. o.mouth is how far its mouth is open and o.blink how far its eyes are shut,
    // each from 0 to 1, and o.lift raises its head a little.
    // o.arms places its left and right hands, each by a pose: 'down', 'table' with the forearm lying on a top o.rest
    // above the floor, 'plate' over a plate o.reach in front of it, 'mouth' or 'up'. A hand can also be { from, to, u },
    // part of the way from one of these to another, or [across, forward, up] in the figure's own measure. The arm runs
    // from the shoulder to the hand along the lattice. o.holds gives each hand a 'spoon' or a 'cup', and o.loaded the
    // colour of the food on a spoon. Returns hands, where its hands are, and at(across, forward), a place beside it.
    function person(x, y, z, facing, o = {}) {
      const s = o.size || 1, [fx, fy] = { x: [1, 0], '-x': [-1, 0], y: [0, 1], '-y': [0, -1] }[facing];
      // a box from l0 to l1 across the figure and f0 to f1 from its back to its front, at heights above the floor
      const span = (l, f) => [x + (l * fy + f * fx) * s, y + (f * fy - l * fx) * s];
      const part = (l0, l1, f0, f1, z0, z1, opt) => {
        const [xa, ya] = span(l0, f0), [xb, yb] = span(l1, f1);
        return B(Math.min(xa, xb), Math.min(ya, yb), z + z0, Math.max(xa, xb), Math.max(ya, yb), z + z1, { plain: true, thick: 0.3 * s, ...opt });
      };
      const sat = o.seat !== undefined, hip = sat ? o.seat : 0.46 * s, sh = hip + 0.42 * s, chin = sh + (0.03 + 0.02 * (o.lift || 0)) * s, crown = chin + 0.24 * s;
      const skin = { u: o.skin ?? 0.04, metal: 0.3 }, cloth = { u: o.top ?? 0.6 }, legs = { u: o.legs ?? 0.5, dim: 0.3 };
      const hair = { u: o.hair ?? 0.45, dim: o.grey ? 0.08 : 0.55, metal: o.grey || 0 }, shoe = { u: 0.45, dim: 0.6 };
      // the legs: standing, or the thighs along the seat and the shins down from the knees, to the floor if they reach
      for (const l0 of [-0.15, 0.03]) {
        if (!sat) { part(l0, l0 + 0.12, -0.06, 0.06, 0.05 * s, hip, legs); part(l0, l0 + 0.12, -0.06, 0.14, 0, 0.05 * s, shoe); continue; }
        const sole = hip <= 0.4 * s ? 0 : hip - 0.34 * s;
        part(l0, l0 + 0.12, 0.09, 0.42, hip, hip + 0.12 * s, legs);
        part(l0, l0 + 0.12, 0.31, 0.42, sole + 0.05 * s, hip, legs);
        part(l0, l0 + 0.12, 0.31, 0.5, sole, sole + 0.05 * s, shoe);
      }
      part(-0.17, 0.17, -0.09, 0.09, hip, sh, cloth);
      part(-0.05, 0.05, -0.05, 0.05, sh, chin, skin);
      // the head, with eyes and a mouth sunk in its face where the face is turned to us
      const open = o.mouth === 'open' ? 1 : o.mouth || 0, shut = o.blink || 0, sunk = { n: 1, inset: [0, 0], drop: 0.012 * s, floor: 'dark' };
      const eye = a => ({ ...sunk, a: [a * s, (a + 0.04) * s], b: [(0.125 + 0.02 * shut) * s, (0.175 - 0.026 * shut) * s] });
      const mouth = { ...sunk, a: [0.09 * s, 0.15 * s], b: [(0.052 - 0.02 * open) * s, (0.066 + 0.014 * open) * s] };
      part(-0.12, 0.12, -0.12, 0.12, chin, crown, { ...skin, [facing]: [eye(0.045), eye(0.155), mouth] });
      part(-0.13, 0.13, -0.13, 0.13, crown, crown + 0.05 * s, hair);
      part(-0.13, 0.13, -0.17, -0.12, crown - (o.cut === 'long' ? 0.32 : o.cut === 'crop' || !o.cut ? 0.1 : 0.17) * s, crown, hair);
      if (o.cut === 'bun') part(-0.06, 0.06, -0.09, 0.03, crown + 0.05 * s, crown + 0.13 * s, hair);
      if (o.cut === 'tails') for (const l0 of [-0.165, 0.12]) part(l0, l0 + 0.045, -0.07, 0.03, crown - 0.22 * s, crown - 0.02 * s, hair);
      // where a hand goes in each pose: across, forward, and up from the floor to its underside
      const top = sh - 0.01 * s, w = 0.085 * s, rest = Math.min(o.rest ?? hip, top - w - 0.04 * s);
      const poses = {
        down: lc => [lc, 0, top - 0.36 * s - w], table: lc => [lc, 0.375, rest], plate: lc => [lc * 0.47, o.reach ?? 0.33, rest + 0.045 * s],
        mouth: lc => [lc * 0.47, 0.175, chin - 0.01 * s], up: lc => [lc, 0, top + 0.3 * s],
      };
      const place = (p, lc) => {
        if (Array.isArray(p)) return p;
        if (typeof p !== 'object') return poses[p || 'down'](lc);
        const a = place(p.from, lc), b = place(p.to, lc);
        return a.map((v, i) => v + (b[i] - v) * p.u);
      };
      // An arm runs down from the shoulder to the elbow, forward, across to the hand when the hand is out of line
      // with the shoulder, and up to the hand when the hand is above the elbow. A hand close in front of the shoulder
      // hangs from it, or is held straight up. The sleeves keep clear of the chest, the face and the table.
      const elbow = Math.max(top - 0.2 * s, rest + 0.045 * s);
      const hands = [0, 1].map(i => {
        const l0 = i ? 0.17 : -0.26, l1 = l0 + 0.09, lc = l0 + 0.045;
        let [hl, hf, hz] = place((o.arms || [])[i], lc);
        if (Math.abs(hl - lc) < 0.02) hl = lc;
        if (hl !== lc) hf = Math.max(hf, hz + w > chin ? 0.175 : 0.135);
        part(hl - 0.045, hl + 0.045, hf - 0.045, hf + 0.045, hz, hz + w, skin);
        if (hl === lc && hf < 0.09) part(l0, l1, hf - 0.045, hf + 0.045, hz > top ? top - 0.1 * s : hz + w, hz > top ? hz : top, cloth);
        else {
          const lv = Math.min(hz, elbow);
          if (Math.abs(hl - lc) >= 0.09) part(Math.min(hl + 0.045, l0), Math.max(hl - 0.045, l1), hf - 0.045, hf + 0.045, lv, lv + w, cloth);
          // the forearm is in two lengths, beside the chest and beyond it, since one length can lie behind the chest
          // and over the table at once, which no order of drawing can show
          part(l0, l1, -0.045, Math.min(hf - 0.045, 0.09), lv, lv + w, cloth);
          if (hf - 0.045 > 0.09) part(l0, l1, 0.09, hf - 0.045, lv, lv + w, cloth);
          if (lv + w < top - 1e-3) part(l0, l1, -0.045, 0.045, lv + w, top, cloth);
          if (hz > lv + 1e-3) part(hl - 0.045, hl + 0.045, hf - 0.045, hf + 0.045, lv, hz, cloth);
        }
        // what it holds lies toward the figure's middle, so a raised hand brings it to the mouth
        const held = (o.holds || [])[i], inn = i ? -1 : 1, a = hl + inn * 0.045;
        if (held === 'cup') {
          const b = a + inn * 0.06;
          part(Math.min(a, b), Math.max(a, b), hf - 0.03, hf + 0.03, hz, hz + 0.075 * s, { u: 0.5, metal: 0.6, plain: false, x: null, y: null, top: [{ n: 1, inset: [0.012 * s, 0.012 * s], drop: 0.015 * s, floor: 'silver' }] });
        } else if (held === 'spoon' && hl === lc) part(hl - 0.014, hl + 0.014, hf + 0.045, hf + 0.125, hz + 0.03 * s, hz + 0.045 * s, { u: 0.5, metal: 0.85 });
        else if (held === 'spoon') {
          const b = a + inn * 0.08;
          part(Math.min(a, b), Math.max(a, b), hf - 0.014, hf + 0.014, hz + 0.03 * s, hz + 0.045 * s, { u: 0.5, metal: 0.85 });
          if (o.loaded) part(Math.min(b, b - inn * 0.03), Math.max(b, b - inn * 0.03), hf - 0.014, hf + 0.014, hz + 0.045 * s, hz + 0.07 * s, { u: o.loaded });
        }
        return [...span(hl, hf), z + hz + w];
      });
      return { hands, at: span };
    }
    return { box: B, R, pick, rnd, px, smoke, light, lamp, openings, house, oak, pine, table, stool, person, smokes, lights };
  }

  // The village is a hill of terraces climbing away from the eye. Each lot is a crystal with its top sunk in steps,
  // and on the lots stand houses, a tower, a square with a well, fields, ponds and trees. Far crystals are its
  // mountains. Gives square, a clear spot beside the well, and doors, the ground in front of each house's door.
  const BIS_VILLAGE = { key: 'village', unit: 24, at: [960, 770], heights: [-10, 22], build: bisVillage };
  function bisVillage(kit) {
    const { box: B, R, pick, rnd, px, lamp, openings, house, oak, pine } = kit, UNIT = BIS_VILLAGE.unit, OY = BIS_VILLAGE.at[1];
    // the height that puts a point at depth d at y on a 1080p screen
    const zAt = (d, y) => (OY + UNIT * ISO_B * d - y) / UNIT;

    // far crystals for mountains, each with smaller ones grown against it
    for (let i = 0; i < 12; i++) {
      const d = R(-62, -40), s = -60 + i * 11 + R(-3, 3), x = (s + d) / 2, y = (d - s) / 2, w = R(3.5, 6.5), dp = R(3.5, 6.5);
      const z = zAt(d, R(260, 410)), opt = { u: R(0.4, 0.62), du: 0.05, metal: 0.12, far: clamp(0.3 + (-d - 40) / 70, 0.3, 0.6) };
      B(x - w, y - dp, -70, x + w, y + dp, z, opt);
      const w2 = w * R(0.4, 0.7), w3 = dp * R(0.4, 0.7);
      B(x + w, y - dp * R(0.2, 0.9), -70, x + w + w2, y + dp * R(0.1, 0.8), z - R(1.5, 5), { ...opt, u: opt.u + 0.05 });
      B(x - w * R(0.2, 0.9), y + dp, -70, x + w * R(0.1, 0.8), y + dp + w3, z - R(1.5, 5), { ...opt, u: opt.u - 0.05 });
      if (rnd() < 0.6) B(x - w * 0.5, y - dp * 0.5, z, x + w * 0.3, y + dp * 0.3, z + R(1, 3.5), { ...opt, u: opt.u + 0.08 });
    }

    // the ground is lots cut from a square, each a terrace at its own height
    const lots = [];
    (function cut(x0, y0, x1, y1) {
      const w = x1 - x0, h = y1 - y0, long = Math.max(w, h);
      if (long < 9 || (long <= 11 && (w * h <= 70 || rnd() < 0.25))) { lots.push({ x0, y0, x1, y1, w, dp: h, s: (x0 + x1 - y0 - y1) / 2, d: (x0 + x1 + y0 + y1) / 2 }); return; }
      if (w > h) { const m = Math.round(x0 + w * R(0.36, 0.64)); cut(x0, y0, m, y1); cut(m, y0, x1, y1); }
      else { const m = Math.round(y0 + h * R(0.36, 0.64)); cut(x0, y0, x1, m); cut(x0, m, x1, y1); }
    })(-40, -40, 40, 40);
    const k1 = R(0, TAU), k2 = R(0, TAU), k3 = R(0, TAU);
    const hill = (s, d) => -0.2 * d + 1.4 * Math.sin(s * 0.08 + k1) * Math.cos(d * 0.1 + k2) + 0.8 * Math.sin(s * 0.19 + k3);
    const ground = lots.filter(l => Math.abs(l.s) < 56 && l.d > -27 && l.d < 30);
    const nearest = (s, d, ok) => ground.filter(ok).reduce((a, l) => (Math.hypot(l.s - s, l.d - d) < Math.hypot(a.s - s, a.d - d) ? l : a));
    const roomy = l => Math.min(l.w, l.dp) >= 6;
    nearest(4, -18, roomy).kind = 'tower';
    nearest(-3, 3, l => roomy(l) && !l.kind).kind = 'square';
    for (const l of ground) {
      const small = Math.min(l.w, l.dp) < 4.6, r = rnd();
      l.kind = l.kind || (small ? (r < 0.5 ? 'grove' : r < 0.85 ? 'field' : 'pond') : r < 0.7 ? 'house' : r < 0.85 ? 'field' : r < 0.92 ? 'pond' : 'grove');
      l.z = Math.round(hill(l.s, l.d) / 0.75) * 0.75;
      l.u = 0.56 - 0.03 * l.z + R(-0.05, 0.05);
      const top = l.kind === 'field' ? { n: 4 + Math.floor(R(0, 4)), inset: [0.26, 0.6], drop: 0.3 } : l.kind === 'pond' ? { n: 3, inset: [0.4, 0.7], drop: 0.18, floor: 'silver' } : { n: 3, inset: [0.22, 0.42], drop: 0.07 };
      const wall = len => [{ a: [0.35, len - 0.35], b: [70 + l.z - 3.4, 70 + l.z - 0.35], n: 3, inset: [0.2, 0.45], drop: 0.14 }];
      l.box = B(l.x0, l.y0, -70, l.x1, l.y1, l.z, { u: l.u, du: pick([-1, 1]) * (l.kind === 'field' ? R(0.09, 0.14) : R(0.05, 0.09)), drift: 0.09, stand: true, top: [top], x: wall(l.dp), y: wall(l.w) });
      l.floor = l.box.zt;
      l.busy = [];
    }
    const lotAt = (x, y) => ground.find(l => x > l.x0 && x < l.x1 && y > l.y0 && y < l.y1);
    const free = (l, x0, y0, x1, y1) => { const [a0, a1, b0, b1] = l.box.inner; return x0 >= a0 && x1 <= a1 && y0 >= b0 && y1 <= b1 && !l.busy.some(q => x0 < q[2] && x1 > q[0] && y0 < q[3] && y1 > q[1]); };
    // a place on the lot's floor for something r across, away from what is already there
    function spot(l, r) {
      const [a0, a1, b0, b1] = l.box.inner;
      for (let i = 0; i < 24; i++) {
        const x = R(a0 + r, a1 - r), y = R(b0 + r, b1 - r);
        if (a1 - a0 > 2 * r && b1 - b0 > 2 * r && free(l, x - r, y - r, x + r, y + r)) { l.busy.push([x - r, y - r, x + r, y + r]); return [x, y]; }
      }
      return null;
    }

    // stairs up to the lot behind, across the far edge on each axis
    for (const l of ground) {
      if (l.kind === 'field' || l.kind === 'pond') continue;
      for (const ax of [0, 1]) {
        const q = (ax ? l.x1 : l.y1) - 2, up = ax ? lotAt(q + 0.6, l.y0 - 0.3) : lotAt(l.x0 - 0.3, q + 0.6), rise = up ? up.z - l.floor : 0;
        const n = Math.ceil(rise / 0.26) - 1, run = 0.32;
        if (rise < 0.4 || rise > 3.3 || n * run > (ax ? l.dp : l.w) - 1.4 || rnd() < 0.15) continue;
        for (let i = 0; i < n; i++) {
          const top = up.z - (i + 1) * rise / (n + 1), opt = { u: l.u + 0.12, metal: 0.4, plain: true };
          if (ax) B(q, l.y0 + i * run, l.floor, q + 1.2, l.y0 + (i + 1) * run, top, opt);
          else B(l.x0 + i * run, q, l.floor, l.x0 + (i + 1) * run, q + 1.2, top, opt);
        }
        l.busy.push(ax ? [q - 0.3, l.y0, q + 1.5, l.y0 + n * run + 0.9] : [l.x0, q - 0.3, l.x0 + n * run + 0.9, q + 1.5]);
        l[ax ? 'stairY' : 'stairX'] = true;
      }
    }

    const doors = [];
    function trees(l, n) {
      for (let i = 0; i < n; i++) {
        const tall = rnd() < 0.45, r = tall ? R(0.55, 0.95) : R(1.15, 1.6), at = spot(l, r);
        if (at) (tall ? pine(at[0], at[1], l.floor, r) : oak(at[0], at[1], l.floor, r * 1.05));
      }
    }
    // small loose crystals
    function stones(l, n) {
      for (let i = 0; i < n; i++) {
        const r = R(0.14, 0.38), at = spot(l, r);
        if (at) B(at[0] - r, at[1] - r, l.floor, at[0] + r, at[1] + r, l.floor + R(0.25, 0.9), { u: rnd(), du: 0.06, metal: R(0, 0.4) });
      }
    }

    let square = null;
    for (const l of ground) {
      const [a0, a1, b0, b1] = l.box.inner, z = l.floor, cx = (a0 + a1) / 2, cy = (b0 + b1) / 2;
      if (l.kind === 'tower') {
        // the tower has three storeys, each smaller, under a stepped cap with a beacon
        let top = z;
        for (const [hw, h] of [[2.1, 4.4], [1.7, 3], [1.3, 2.4]]) {
          const win = openings(2 * hw, Math.floor(h / 2.2) || 1, top === z).list;
          B(cx - hw, cy - hw, top, cx + hw, cy + hw, top + h, { u: R(0.98, 1.06), du: 0.03, x: win, y: openings(2 * hw, Math.floor(h / 2.2) || 1, false).list, top: null });
          B(cx - hw - 0.2, cy - hw - 0.2, top + h, cx + hw + 0.2, cy + hw + 0.2, top + h + 0.25, { u: 0.24, plain: true });
          top += h + 0.25;
        }
        for (let i = 0; i < 4; i++) { const hw = 1.2 - i * 0.3; B(cx - hw, cy - hw, top, cx + hw, cy + hw, top + 0.4, { u: 0.2 + i * 0.03, plain: true }); top += 0.4; }
        B(cx - 0.1, cy - 0.1, top, cx + 0.1, cy + 0.1, top + 1, { u: 0.5, metal: 0.7, plain: true });
        B(cx - 0.24, cy - 0.24, top + 1, cx + 0.24, cy + 0.24, top + 1.48, { u: 0.02, glow: 0.9, plain: true });
        l.busy.push([cx - 2.6, cy - 2.6, cx + 2.6, cy + 2.6]);
        trees(l, 2); stones(l, 3);
      } else if (l.kind === 'square') {
        // the square has a well under a little roof, benches, and a lamp at each corner
        B(cx - 0.8, cy - 0.8, z, cx + 0.8, cy + 0.8, z + 0.6, { u: 0.5, metal: 0.55, x: null, y: null, top: [{ n: 2, inset: [0.16, 0.22], drop: 0.45, floor: 'silver' }] });
        for (const [dx, dy] of [[-1, -1], [1, 1]]) B(cx + dx * 0.72 - 0.08, cy + dy * 0.72 - 0.08, z + 0.6, cx + dx * 0.72 + 0.08, cy + dy * 0.72 + 0.08, z + 1.9, { u: 0.5, metal: 0.6, plain: true });
        for (let i = 0; i < 3; i++) B(cx - 1 + i * 0.3, cy - 1 + i * 0.3, z + 1.9 + i * 0.25, cx + 1 - i * 0.3, cy + 1 - i * 0.3, z + 2.15 + i * 0.25, { u: 0.22 + i * 0.03, plain: true });
        l.busy.push([cx - 1.6, cy - 1.6, cx + 1.6, cy + 1.6]);
        for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) lamp(dx < 0 ? a0 + 0.4 : a1 - 0.4, dy < 0 ? b0 + 0.4 : b1 - 0.4, z);
        B(cx - 0.7, b1 - 1.1, z, cx + 0.7, b1 - 0.7, z + 0.32, { u: 0.4, metal: 0.4, plain: true });
        B(a1 - 1.1, cy - 0.7, z, a1 - 0.7, cy + 0.7, z + 0.32, { u: 0.4, metal: 0.4, plain: true });
        square = px(cx + 1.8, cy + 1.8, z);
        stones(l, 2);
      } else if (l.kind === 'house') {
        // toward the lot's far corner, clear of the stairs, with a yard in front
        const x0 = a0 + 1, y0 = b0 + 0.4, x1 = Math.min(x0 + R(3.6, 5.6), l.stairY ? l.x1 - 2.6 : a1 - 1.1), y1 = Math.min(y0 + R(3.2, 4.6), l.stairX ? l.y1 - 2.6 : b1 - 1.1);
        if (x1 - x0 >= 2.5 && y1 - y0 >= 2.5) { doors.push(px(...house(x0, y0, x1, y1, z).door)); l.busy.push([x0 - 1, y0 - 0.4, x1 + 1.1, y1 + 1.1]); trees(l, 1 + Math.floor(R(0, 3))); stones(l, 3); }
        else { trees(l, 3); stones(l, 4); }
      } else if (l.kind === 'grove') { trees(l, 2 + Math.floor(l.w * l.dp / 12)); stones(l, 5); }
    }

    return { square, doors };
  }

  // A scene of the style's own world, drawn once. o.scene is { key, unit, at, heights, weight, build(kit), live(kit,
  // t) }: a name to keep it by, the lattice's spacing and where its origin falls in px at 1080p, the lowest and
  // highest heights in it, how heavy its lines are, a function that builds it from the kit and gives its places, and
  // one that builds what moves in it at t, which is drawn over the rest each frame. Nothing that build makes may stand
  // in front of what live makes. With no scene it is the village. Returns the land with no sky behind it, which way
  // its faces lie, its heights, its lights as a mask, its windows as they are by day, its stars, a sun and a moon, its
  // smoke, its lamps and its places.
  function bisScene(o, ctx) {
    const { W, H, S } = ctx, sc = o.scene || BIS_VILLAGE, rnd = ctx.rng(o.seed || 1), R = (a, b) => a + (b - a) * rnd();
    const land = ctx.layer(), faces = ctx.layer(), lights = ctx.layer(), geom = ctx.layer(), stars = ctx.layer(), panes = ctx.layer(), spare = ctx.layer(), g = land.g;
    const geo = [W / 2 + (sc.at[0] - 960) * S, sc.at[1] * S, sc.unit * S], L = lattice(ctx, geo[2], geo[0], geo[1], { heights: sc.heights, weight: sc.weight });
    // square stars
    for (let i = 0; i < 150; i++) {
      const x = R(0, W), y = R(0, 0.5 * H), r = R(0.8, 2.6) * S, c = iri(rnd());
      stars.g.fillStyle = Restyle.css(mix3(c, [255, 255, 255], 0.6), R(0.35, 0.95));
      stars.g.fill(ctx.path([[x - 1.7 * r, y], [x, y - r], [x + 1.7 * r, y], [x, y + r]]));
    }
    const kit = bisKit(L, rnd, S), places = sc.build(kit) || {};
    for (const m of [faces.g, geom.g]) { m.fillStyle = '#000'; m.fillRect(0, 0, W, H); }
    L.draw(g, faces.g, lights.g, spare.g, geom.g);
    // by day the windows and lamps are dark glass
    panes.g.drawImage(lights.c, 0, 0);
    panes.g.globalCompositeOperation = 'source-in'; panes.g.fillStyle = '#2b3350'; panes.g.fillRect(0, 0, W, H);
    // the sun and the moon are hopper crystals lit from within, each kept as a picture with it at the middle
    const orb = (r, opt) => {
      const pic = ctx.layer(), K = lattice(ctx, 24 * S, W / 2, H / 2, { bake: true }), pit = [{ n: 5, inset: [0.11 * r, 0.17 * r], drop: 0.1 * r }];
      K.box(-r, -r, -r, r, r, r, { ...opt, x: pit, y: pit, top: pit }, rnd);
      K.draw(pic.g, spare.g, spare.g, spare.g, spare.g);
      return pic.c;
    };
    return {
      land: land.c, faces: faces.c, lights: lights.c, geom: geom.c, stars: stars.c, panes: panes.c,
      sun: orb(1.5, { u: 0, du: 0.035, glow: 0.4 }), moon: orb(1, { u: 0.55, du: 0.02, metal: 0.8, glow: 0.3 }),
      geo, heights: sc.heights, places: { ...places, unit: geo[2] }, smokes: kit.smokes, lamps: kit.lights,
      live: sc.live, weight: sc.weight, seed: o.seed || 1, spare,
      work: sc.live ? { land: ctx.layer(), faces: ctx.layer(), geom: ctx.layer(), lights: ctx.layer(), panes: ctx.layer() } : null,
    };
  }
  // The kept scene as it stands at t, with what its live part builds drawn over copies of its layers. The chance the
  // live part draws on is the same every frame, so its crystals keep their steps.
  function bisNow(kept, ctx, t) {
    if (!kept.live) return kept;
    if (kept.now && kept.now.t === t) return kept.now;
    const { work, geo } = kept, L = lattice(ctx, geo[2], geo[0], geo[1], { heights: kept.heights, weight: kept.weight }), kit = bisKit(L, ctx.rng(kept.seed + 7919), ctx.S);
    kept.live(kit, t);
    for (const key of ['land', 'faces', 'geom', 'lights']) {
      const g = work[key].g;
      g.globalCompositeOperation = 'copy'; g.drawImage(kept[key], 0, 0); g.globalCompositeOperation = 'source-over';
    }
    L.draw(work.land.g, work.faces.g, work.lights.g, kept.spare.g, work.geom.g);
    const pg = work.panes.g;
    pg.globalCompositeOperation = 'copy'; pg.drawImage(work.lights.c, 0, 0);
    pg.globalCompositeOperation = 'source-in'; pg.fillStyle = '#2b3350'; pg.fillRect(0, 0, ctx.W, ctx.H);
    return (kept.now = {
      ...kept, t, land: work.land.c, faces: work.faces.c, geom: work.geom.c, lights: work.lights.c, panes: work.panes.c,
      smokes: kept.smokes.concat(kit.smokes), lamps: kept.lamps.concat(kit.lights),
    });
  }
  // the scene for these options, drawn once and kept, or with none true a blank stand-in for its faces
  const bisScenes = new Map();
  function bisKept(o, ctx, none) {
    const key = none ? 'none' : [ctx.W, ctx.H, o.seed, (o.scene || BIS_VILLAGE).key].join('|');
    if (!bisScenes.has(key)) {
      if (bisScenes.size > 7) bisScenes.clear();
      bisScenes.set(key, none ? ctx.env.makeCanvas(2, 2) : bisScene(o, ctx));
    }
    return bisScenes.get(key);
  }
  // smoke from each place it rises, as square rings lying flat that rise, widen and thin, in the colour tone ('r,g,b')
  function bisSmoke(f, t, kept, ctx, amount, tone) {
    kept.smokes.forEach(([x, y, size], i) => {
      const S = ctx.S * size;
      for (let j = 0; j < 5; j++) {
        const age = (t * 0.2 + j / 5 + ctx.hash(i)) % 1, r = (3.5 + 13 * age) * S, cx = x + Math.sin(age * 4 + i) * 9 * S * age, cy = y - (6 + 78 * age) * S, p = new ctx.env.Path2D();
        for (const q of [r, r * 0.62]) { p.moveTo(cx - 1.73 * q, cy); p.lineTo(cx, cy - q); p.lineTo(cx + 1.73 * q, cy); p.lineTo(cx, cy + q); p.closePath(); }
        f.fillStyle = `rgba(${tone},${(amount * 0.55 * Math.min(1, age * 8) * (1 - age) ** 1.5).toFixed(3)})`;
        f.fill(p, 'evenodd');
      }
    });
  }
  Restyle.add({
    name: 'bismuth', title: 'Bismuth crystal', family: 'mineral',
    // cell is the side of the smallest crystal, in px at 1080p. shimmer is how far the oxide's colours drift with
    // time, sweep how bright a band of light that crosses the metal now and then is, which is off unless given, and
    // smoke how thick the smoke from the village's chimneys is. Each can be 0. All of that motion comes round again
    // every 30 seconds. hour is the time
    // of day in the style's own world, from 0 to 24, which a film can change from frame to frame, and shadows is how
    // dark the shadows its sun and moon throw are. lit is how far its lamps and windows are lit, from 0 to 1, which
    // follows the night when it isn't given. scene is a world a film builds for itself in place of the village, as
    // bisScene describes.
    defaults: { cell: 10, shimmer: 1, sweep: 0, smoke: 1, hour: 9, shadows: 0.85 },
    palette: BIS_PAL,
    post: BISMUTH,
    uniforms(o, t, ctx) {
      const kept = o.own ? bisNow(bisKept(o, ctx), ctx, t) : null, blank = bisKept(o, ctx, true), day = bisDay(o.hour), unit = c => c.map(v => v / 255);
      const lamps = kept ? kept.lamps.slice(0, 8) : [], lit = o.lit ?? day.night;
      return {
        cell: o.cell, shimmer: o.shimmer, sweep: o.sweep, shadows: o.shadows,
        faces: kept ? kept.faces : blank, geom: kept ? kept.geom : blank, geo: kept ? kept.geo : [0, 0, 1], zr: kept ? kept.heights : [0, 1],
        lamps: [...lamps.flat(), ...new Array(32 - 4 * lamps.length).fill(1)], nlamps: lamps.length, lampc: [1.15 * lit, 0.8 * lit, 0.42 * lit],
        sun: day.dir, sunc: day.sunc, amb: day.amb, skyA: unit(day.sky[0]), skyB: unit(day.sky[2]), hazec: unit(mix3(day.sky[1], day.sky[2], 0.4)),
      };
    },
    paint: { line: 0 },
    // The style's own world, a hill village of crystals or the film's own scene, drawn once for each seed and kept.
    // The sky behind it is the hour's, with stars by night and the sun or the moon where the hour puts it, and its
    // windows and lamps are lit by night. Smoke rises from its chimneys. Given the masks, its lit windows, lamps and sun give
    // light and its sun is warm. Call it before drawing anything else into the masks.
    backdrop(f, t, o, ctx, m) {
      const kept = bisNow(bisKept(o, ctx), ctx, t), day = bisDay(o.hour), lit = o.lit ?? day.night, { W, H, S } = ctx, sky = f.createLinearGradient(0, 0, 0, 0.62 * H);
      day.sky.forEach((c, i) => sky.addColorStop(i / 2, Restyle.css(c)));
      f.fillStyle = sky; f.fillRect(0, 0, W, H);
      f.save();
      f.globalAlpha = day.night; f.drawImage(kept.stars, 0, 0);
      // the sun or the moon in its glow, behind the land
      const x = day.at[0] * W, y = day.at[1] * S, orb = day.sunny ? kept.sun : kept.moon, glow = f.createRadialGradient(x, y, 0, x, y, 330 * S);
      glow.addColorStop(0, Restyle.css(day.orb, day.sunny ? 0.6 : 0.3)); glow.addColorStop(1, Restyle.css(day.orb, 0));
      f.globalAlpha = 1; f.globalCompositeOperation = 'lighter'; f.fillStyle = glow; f.fillRect(0, 0, W, H);
      f.globalCompositeOperation = 'source-over';
      f.drawImage(orb, x - W / 2, y - H / 2);
      f.drawImage(kept.land, 0, 0);
      f.globalAlpha = 1 - lit; f.drawImage(kept.panes, 0, 0);
      f.restore();
      if (o.smoke) bisSmoke(f, t, kept, ctx, o.smoke, mix3([222, 214, 244], [96, 92, 140], day.night).map(Math.round).join(','));
      if (!m) return;
      for (const k of day.sunny ? [m.light, m.heat] : []) {
        k.save();
        k.globalAlpha = 0.5; k.drawImage(orb, x - W / 2, y - H / 2);
        k.globalAlpha = 1; k.globalCompositeOperation = 'destination-out'; k.drawImage(kept.land, 0, 0);
        k.restore();
      }
      m.light.save(); m.light.globalAlpha = lit; m.light.drawImage(kept.lights, 0, 0); m.light.restore();
    },
    // Where things are in the scene, in px. The village gives square, a clear spot beside the well, and doors, the
    // ground in front of each house's door. A film's own scene gives what its build returns. unit is the lattice's
    // spacing.
    places(o, ctx) { return bisKept(o, ctx).places; },
  });
});
