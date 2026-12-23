// Anime3D: three.js models inked and painted as anime cels. Every surface is one flat colour, with a hard edged shadow
// colour, a black for the deepest shade and a second light that cuts a rim along the edges. The lines are drawn from
// the shapes: heavy on the outline, fine inside, thinner far away. Colours come from a palette by paint name, as on
// a colour designer's model sheet, so the same model is recoloured for night, fire or dawn without touching it.
//
//   const A3 = Anime3D.create(THREE, env, { ss: 2 });
//   const m = A3.model();
//   m.add(A3.box(4, 1, 9), 'hull', { at: [0, 2, 0] });
//   m.add(A3.loft(rings), 'glass');
//   scene.add(m.mesh());
//   g.drawImage(A3.render(scene, camera, { palette, key: [1, 2, 1], rim: [-1, 0.2, -1] }), 0, 0);
//   glow.drawImage(A3.lights(), 0, 0);             // what gives light, for Anime's camera stage
//   const [x, y, depth] = A3.project([0, 3, 9]);    // where to draw 2D foam, smoke or fire
//
// Needs three.js as THREE, and renders with js/shoot.js.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Anime3D = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const hex = c => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const mixc = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
  const PAINTS = 128;

  const QUAD = `precision highp float; in vec3 position; out vec2 uv; void main() { uv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;

  // ---------- the drawing pass: which paint, which way it faces, how far, and which part ----------
  const GEO_V = `precision highp float;
in vec3 position, normal; in float paint, part; in vec3 plate; in vec2 tex;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
out vec3 vN, vP, vL, vW; flat out float vPaint, vPart; flat out vec3 vPlate; flat out vec3 vFlat; out vec2 vTex;
void main() {
  vL = position; vFlat = normal; vPaint = paint; vPart = part; vPlate = plate; vTex = tex;
  vec4 w = modelMatrix * vec4(position, 1.);
  vW = w.xyz;
  vN = mat3(modelMatrix) * normal;
  vec4 v = viewMatrix * w;
  vP = v.xyz;
  gl_Position = projectionMatrix * v;
}`;
  const GEO_F = `precision highp float;
in vec3 vN, vP, vL, vW; flat in float vPaint, vPart; flat in vec3 vPlate; flat in vec3 vFlat; in vec2 vTex;
uniform float shift, partShift;
uniform sampler2D atlas;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// panel lines on a plate: courses of plating, each cut at its own lengths
float seams(vec2 q, vec2 cell) {
  q /= cell;
  float row = floor(q.y);
  q.x += h1(vec2(row, 3.7)) * 7.;
  float col = floor(q.x), cut = .3 + .4 * h1(vec2(col, row));
  vec2 f = vec2(fract(q.x), fract(q.y)), w = fwidth(q);
  float dx = min(min(f.x, 1. - f.x), h1(vec2(col, row + 9.)) > .55 ? abs(f.x - cut) : 1.), dy = min(f.y, 1. - f.y);
  // seams closer than a few pixels would fill in, so they are left out
  float keep = smoothstep(.34, .12, max(w.x, w.y));
  return keep * max(1. - smoothstep(w.x * .5, w.x * 1.5, dx), 1. - smoothstep(w.y * .5, w.y * 1.5, dy));
}
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  float s = 0.;
  if (vPlate.x > 0.) {
    vec3 a = abs(vFlat);
    vec2 q = a.y > a.x && a.y > a.z ? vL.zx : a.x > a.z ? vL.zy : vL.xy;
    s = seams(q, vPlate.xy) * vPlate.z;
  }
  // a decal's colour goes in the seam's place, its three bytes packed into one number below -1
  if (vTex.x > -.5) {
    vec4 a = texture(atlas, vTex);
    if (a.a < .5) discard;
    vec3 b = floor(a.rgb * 255. + .5);
    s = -2. - (b.r * 65536. + b.g * 256. + b.b);
  }
  o0 = vec4(n, -vP.z);
  o1 = vec4(vPaint + shift, vPart + partShift, s, 1.);
}`;
  const DEPTH_F = `precision highp float; in vec3 vP; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1; void main() { o0 = vec4(-vP.z); o1 = vec4(1.); }`;

  // ---------- the paint pass ----------
  const PAINT_F = `precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D geo, ids, sun, rimSun, sheet;
uniform vec2 px;
uniform mat4 camWorld, sunM, rimM;
uniform vec3 eye, key, rim, ink, tan2, seaBase, seaMark, seaFar, fogC;
uniform vec2 crest;
uniform float keyAt, blackAt, rimAt, width, ortho, sunBias, sunFar, rimBias, sea, seaT, mode, inner, refDist, fog0, fog1, crease, seaCalm, seaSize, hazeH, hazeA, hazeY, trace, glowFog;
uniform vec3 hazeC;
uniform vec4 fires[4]; uniform vec3 fireC[4]; uniform float nfires;
float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), u.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), u.x), u.y); }
vec4 col(float paint, float row) { return texelFetch(sheet, ivec2(int(paint + .5), int(row)), 0); }
vec3 world(vec2 p, float d) { vec3 v = ortho > .5 ? vec3((p * 2. - 1.) * tan2.xy, -d) : vec3((p * 2. - 1.) * tan2.xy * d, -d); return (camWorld * vec4(v, 1.)).xyz; }
float lit(sampler2D m, mat4 M, vec3 w, float bias) {
  vec4 q = M * vec4(w, 1.);
  if (abs(q.x) > 1. || abs(q.y) > 1.) return 1.;
  float d = texture(m, q.xy * .5 + .5).r;
  return d <= 0. || q.z - bias < d ? 1. : 0.;
}
// the sea: flat dark water with drawn wavelets, long tapering strokes that thin out and crowd toward the horizon
vec4 water(vec3 w, float d) {
  vec2 dir = w.xz - eye.xz;
  float r = length(dir), oct = log2(max(r, 1.) / 9.), o0 = floor(oct), f = oct - o0, mark = 0., glow = 0.;
  vec3 fire = vec3(0.);
  for (int i = 0; i < 4; i++) {
    if (float(i) >= nfires) break;
    vec2 to = fires[i].xy - eye.xz;
    float a = acos(clamp(dot(normalize(dir), normalize(to)), -1., 1.)), g = (1. - smoothstep(fires[i].z * .35, fires[i].z, a)) * smoothstep(.03, .5, r / length(to)) * fires[i].w;
    if (g > glow) { glow = g; fire = fireC[i]; }
  }
  for (int i = 0; i < 2; i++) {
    // strokes three times as long as they are deep, lying along the crests, and larger the farther off they are
    float s = 9. * exp2(o0 + float(i)), k = i == 0 ? 1. - f : f;
    vec2 q = vec2(dot(w.xz, crest) * 9., dot(w.xz, vec2(-crest.y, crest.x)) * 26.) / s * seaSize + vec2(o0 + float(i)) * 17.3;
    q += .7 * vec2(vn(q * .7 + seaT * .11), vn(q * .7 + 9. - seaT * .09)) + vec2(seaT * .04, seaT * .1);
    float ridge = abs(vn(q) - .5), wide = vn(q * .43 + 40.) - (.66 + .1 * seaCalm - .36 * glow) + .08 * vn(q * 2.3) - .5 * (1. - k) * step(k, .5);
    mark = max(mark, step(ridge, wide * .55));
  }
  vec3 c = mix(seaBase, seaFar, smoothstep(150., 1500., r));
  vec3 m = mix(seaMark, fire, smoothstep(.12, .3, glow));
  return vec4(mix(c, m, mark), smoothstep(.12, .3, glow) * mark);
}
void main() {
  vec4 g = texture(geo, uv), id = texture(ids, uv);
  float d = id.a > .5 ? g.a : 1e6;
  vec4 c = vec4(0.);
  float light = 0., lineK = 1.;
  // where the sight line meets the water, if there is any and it is nearer than the model
  if (sea > .5) {
    vec3 a = world(uv, 1.), dir = normalize(a - eye);
    if (dir.y < -.0004) {
      float tt = -eye.y / dir.y, dd = dot(dir * tt, -vec3(camWorld[2]));
      if (dd < d && tt < 60000.) { vec4 s = water(eye + dir * tt, dd); c = vec4(s.rgb, 1.); light = s.a; d = dd; id = vec4(-1., -1., 0., 0.); }
    }
  }
  float e = 0., red = 0., blue = 0.;
  if (id.a > .5) {
    vec3 w = world(uv, d), n = g.xyz;
    vec4 base = col(id.x, 0.), shade = col(id.x, 1.), dark = col(id.x, 2.), edge = col(id.x, 3.), hot = col(id.x, 4.);
    bool decal = id.z < -1.5;
    if (decal) { float q = -id.z - 2.; vec3 b = max(base.rgb, .01), p = vec3(floor(q / 65536.), mod(floor(q / 256.), 256.), mod(q, 256.)) / 255.; shade.rgb = p * min(shade.rgb / b, 1.); dark.rgb = p * min(dark.rgb / b, 1.); base.rgb = p; id.z = 0.; }
    float nl = dot(n, key), s = lit(sun, sunM, w + n * sunBias, sunBias);
    float bright = nl > keyAt ? s : 0.;
    vec3 v = normalize(eye - w);
    c = vec4(bright > .5 ? base.rgb : (nl < blackAt ? dark.rgb : shade.rgb), 1.);
    if (hot.a > 0. && bright > .5 && dot(reflect(-key, n), v) > 1. - hot.a) { c.rgb = hot.rgb; blue = 1.; }
    float nr = dot(n, rim);
    if (nr > rimAt && edge.a > 0. && lit(rimSun, rimM, w + n * rimBias, rimBias) > .5) { c.rgb = edge.rgb; light = max(light, edge.a * .35); }
    if (base.a < .5) { c.rgb = base.rgb; light = 1. - base.a * 2.; if (decal) light *= smoothstep(.3, .8, max(base.r, max(base.g, base.b))); }
    if (hazeA > 0. && base.a >= .5) c.rgb = mix(c.rgb, hazeC, hazeA * exp(-max(w.y - hazeY, 0.) / hazeH));
    // tone edges, for the pencil look: shadow lines in red, highlights in blue
    if (mode > .5) red = bright;
    lineK = clamp(refDist / d, .3, 1.15);
    float fo = fog1 > 0. ? clamp((d - fog0) / (fog1 - fog0), 0., 1.) : 0.;
    if (base.a >= .5) c.rgb = mix(c.rgb, fogC, fo * .85);
    else if (glowFog > 0.) { c.rgb = mix(c.rgb, fogC, fo * glowFog); light *= 1. - fo * glowFog; }
    e = id.z * inner * lineK * (1. - fo) * step(.5, base.a);
  }
  // the lines: heavy where the model ends or one thing stands in front of another, fine along creases and joins
  float wide = max(width * lineK, .6), out2 = 0., in2 = 0.;
  for (int i = 0; i < 4; i++) {
    float a = float(i) * .785398;
    vec2 t = vec2(cos(a), sin(a)) * px;
    for (int k = 0; k < 2; k++) {
      vec2 q = t * wide * (k == 0 ? .95 : .5);
      vec4 ga = texture(geo, uv + q), gb = texture(geo, uv - q), ia = texture(ids, uv + q), ib = texture(ids, uv - q);
      float cov = max(ia.a, ib.a), da = ia.a > .5 ? ga.a : 1e6, db = ib.a > .5 ? gb.a : 1e6;
      if (id.a < .5) {
        // on bare ground or water the outline is drawn outside the model, but not under the waterline
        if (cov > .5 && min(da, db) < d * .9995) out2 = 1.;
        continue;
      }
      float bend = abs(1. / da + 1. / db - 2. / d) * d;
      if (k == 0 && (min(ia.a, ib.a) < .5 || bend > .05)) out2 = 1.;
      if (k == 1 && min(ia.a, ib.a) > .5 && bend <= .05) {
        if (dot(ga.xyz, gb.xyz) < crease || abs(ia.y - ib.y) > .5) in2 = 1.;
      }
    }
  }
  float fade = fog1 > 0. ? 1. - .8 * clamp((min(d, 1e5) - fog0) / (fog1 - fog0), 0., 1.) : 1.;
  float line = max(max(out2, in2 * inner * clamp(wide / 1.2, .35, 1.)), e) * fade;
  vec3 lc = mix(ink, c.rgb * .32, id.a > .5 && in2 > .5 && out2 < .5 ? .35 : 0.);
  if (trace > 0. && id.a > .5) lc = mix(lc, c.rgb * .42 + ink * .2, trace);
  if (c.a < .5) c = vec4(lc, line); else c.rgb = mix(c.rgb, lc, line);
  o = mode > 1.5 ? vec4(line, red, blue, id.a) : vec4(c.rgb * c.a, c.a);
  if (mode < .5 && line > .5) light = 0.;
  if (mode > .4 && mode < .6) o = vec4(c.rgb * light, light);
}`;
  const DOWN_F = `precision highp float; in vec2 uv; out vec4 o; uniform sampler2D src; uniform vec2 px; uniform float n;
void main() { vec4 c = vec4(0.); for (float y = 0.; y < n; y++) for (float x = 0.; x < n; x++) c += texture(src, uv + (vec2(x, y) - (n - 1.) * .5) * px); o = c / (n * n); }`;

  // Anime3D.create(THREE, env, o): o.ss is how many samples across a pixel the lines get (2), o.shadow the shadow
  // map's size (4096)
  function create(THREE, env, o = {}) {
    const W = env.width, H = env.height, ss = o.ss || 2;
    const renderer = o.renderer || new THREE.WebGLRenderer({ canvas: env.makeCanvas(W, H), antialias: false, alpha: true, preserveDrawingBuffer: true, premultipliedAlpha: true });
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    renderer.autoClear = false;
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    const NEAR = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    const G = new THREE.WebGLRenderTarget(W * ss, H * ss, { count: 2, type: THREE.FloatType, ...NEAR });
    const FULL = new THREE.WebGLRenderTarget(W * ss, H * ss, { type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const mapSize = o.shadow || 4096;
    const SUN = new THREE.WebGLRenderTarget(mapSize, mapSize, { count: 2, type: THREE.FloatType, ...NEAR }), RIM = new THREE.WebGLRenderTarget(mapSize / 2, mapSize / 2, { count: 2, type: THREE.FloatType, ...NEAR });
    const raw = (vertexShader, fragmentShader, uniforms, extra = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms, ...extra });
    const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat); blank.needsUpdate = true;
    const inkMat = raw(GEO_V, GEO_F, { shift: { value: 0 }, partShift: { value: 0 }, atlas: { value: blank } }, { side: THREE.DoubleSide });
    // the sheet of drawings that decals are cut from, a canvas; call it again to use another, or after redrawing it
    function atlas(canvas) {
      const x = new THREE.CanvasTexture(canvas);
      Object.assign(x, { colorSpace: THREE.NoColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8 });
      if (inkMat.uniforms.atlas.value !== blank) inkMat.uniforms.atlas.value.dispose();
      inkMat.uniforms.atlas.value = x;
    }
    const depthMat = raw(GEO_V, DEPTH_F, {}, { side: THREE.DoubleSide });
    const sheetData = new Uint8Array(PAINTS * 5 * 4), sheet = new THREE.DataTexture(sheetData, PAINTS, 5, THREE.RGBAFormat);
    Object.assign(sheet, NEAR);
    const v3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) }), num = v => ({ value: v }), m4 = () => ({ value: new THREE.Matrix4() });
    const U = {
      geo: num(G.textures[0]), ids: num(G.textures[1]), sun: num(SUN.textures[0]), rimSun: num(RIM.textures[0]), sheet: num(sheet),
      px: { value: new THREE.Vector2(1 / (W * ss), 1 / (H * ss)) }, camWorld: m4(), sunM: m4(), rimM: m4(), eye: v3(), key: v3(), rim: v3(), ink: v3(), tan2: v3(),
      seaBase: v3(), seaMark: v3(), seaFar: v3(), fogC: v3(), keyAt: num(0), blackAt: num(-2), rimAt: num(0.2), width: num(2), ortho: num(0), sunBias: num(0.05), sunFar: num(1), rimBias: num(0.05),
      sea: num(0), seaT: num(0), seaCalm: num(0), seaSize: num(1), hazeC: v3(), hazeH: num(1), hazeA: num(0), hazeY: num(0), trace: num(0), glowFog: num(0), crest: { value: new THREE.Vector2(1, 0) }, mode: num(0), inner: num(0.8), refDist: num(100), fog0: num(0), fog1: num(0), crease: num(0.8),
      fires: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, fireC: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, nfires: num(0),
    };
    const paintMat = raw(QUAD, PAINT_F, U, { depthTest: false, depthWrite: false });
    const downMat = raw(QUAD, DOWN_F, { src: num(FULL.texture), px: U.px, n: num(ss) }, { depthTest: false, depthWrite: false });
    const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), paintMat);
    quad.frustumCulled = false;
    const quadScene = new THREE.Scene().add(quad), quadCam = new THREE.Camera();
    const paints = {};
    const index = name => {
      if (!(name in paints)) paints[name] = Object.keys(paints).length;
      if (paints[name] >= PAINTS) throw new Error(`more than ${PAINTS} paints`);
      return paints[name];
    };

    // ---------- shapes ----------
    // a geometry from faces, each a list of points, with one flat normal a face so every facet takes one tone
    function faces(list) {
      const pos = [], nor = [], a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
      for (const f of list) {
        n.set(0, 0, 0);
        for (let i = 0; i < f.length; i++) { const p = f[i], q = f[(i + 1) % f.length]; n.x += (p[1] - q[1]) * (p[2] + q[2]); n.y += (p[2] - q[2]) * (p[0] + q[0]); n.z += (p[0] - q[0]) * (p[1] + q[1]); }
        if (n.lengthSq() < 1e-14) continue;
        n.normalize();
        // fan from the first point for convex faces, ear clipping for the rest
        const flat = f.length > 4 ? THREE.ShapeUtils.triangulateShape(flatten(f, n), []) : f.length === 4 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]];
        for (const t of flat) {
          const [p, q, r] = t.map(i => f[i]);
          a.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]); b.set(r[0] - p[0], r[1] - p[1], r[2] - p[2]);
          const order = a.cross(b).dot(n) >= 0 ? [p, q, r] : [p, r, q];
          for (const v of order) { pos.push(...v); nor.push(n.x, n.y, n.z); }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
      return g;
    }
    function flatten(f, n) {
      const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
      return f.map(p => ax > ay && ax > az ? new THREE.Vector2(p[1], p[2]) : ay > az ? new THREE.Vector2(p[0], p[2]) : new THREE.Vector2(p[0], p[1]));
    }
    // a hull or fuselage: rings of points, all with the same count, skinned from one to the next. caps closes the ends,
    // open leaves each ring unjoined at its last point, smooth rounds the shading over the length and the girth
    function loft(rings, { caps = true, open = false, smooth = false } = {}) {
      const out = [], n = rings[0].length;
      for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < (open ? n - 1 : n); j++) {
        const k = (j + 1) % n;
        out.push([rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j]]);
      }
      if (caps) { out.push([...rings[0]].reverse()); out.push(rings[rings.length - 1]); }
      const g = faces(out);
      return smooth ? soften(g, typeof smooth === 'number' ? smooth : 0.5) : g;
    }
    // averages the normals of faces that meet at less than the crease (a cosine), so curved skins shade as one form
    function soften(g, cos = 0.5) {
      const p = g.attributes.position, n = g.attributes.normal, at = new Map(), src = n.array.slice();
      const id = i => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
      for (let i = 0; i < p.count; i++) { const k = id(i); if (!at.has(k)) at.set(k, []); at.get(k).push(i); }
      for (const list of at.values()) for (const i of list) {
        let x = 0, y = 0, z = 0;
        for (const j of list) { const d = src[i * 3] * src[j * 3] + src[i * 3 + 1] * src[j * 3 + 1] + src[i * 3 + 2] * src[j * 3 + 2]; if (d > cos) { x += src[j * 3]; y += src[j * 3 + 1]; z += src[j * 3 + 2]; } }
        const l = Math.hypot(x, y, z) || 1;
        n.setXYZ(i, x / l, y / l, z / l);
      }
      return g;
    }
    const box = (w, h, d, taper = 1, taperZ = taper) => {
      const x = w / 2, z = d / 2, a = x * taper, b = z * taperZ;
      return loft([[[-x, 0, -z], [-x, 0, z], [x, 0, z], [x, 0, -z]], [[-a, h, -b], [-a, h, b], [a, h, b], [a, h, -b]]]);
    };
    // a flat plate from an outline [x, z], from height y0 to y1, its lower edge drawn in by inset
    function plate(outline, y0, y1, inset = 0) {
      const cx = outline.reduce((a, p) => a + p[0], 0) / outline.length, cz = outline.reduce((a, p) => a + p[1], 0) / outline.length;
      const low = outline.map(([x, z]) => { const l = Math.hypot(x - cx, z - cz) || 1; return [x - (x - cx) / l * inset, y0, z - (z - cz) / l * inset]; });
      return loft([low, outline.map(([x, z]) => [x, y1, z])]);
    }
    const ring = (r, z, n = 12, sx = 1, sy = 1, y = 0) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return [Math.cos(a) * r * sx, y + Math.sin(a) * r * sy, z]; });
    // a round bar from a to b, tapering from r to r2
    function bar(a, b, r, r2 = r, n = 6) {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), B.clone().sub(A).normalize()), L = A.distanceTo(B);
      return loft([ring(r, 0, n), ring(r2, L, n)], { smooth: n > 6 ? 0.3 : false }).applyQuaternion(q).translate(...a);
    }

    // a drawing from the atlas laid over a surface: at(u, v) gives the point for u across and v down, 0 to 1, in nu by
    // nv cells, and cell is the drawing's place in the atlas as [left, top, width, height], each a share of the sheet.
    // What is clear in the drawing is cut out. Give a decal the part of what it lies on, so no line is drawn round it
    function skin(at, cell, nu = 1, nv = 1) {
      const pos = [], uv = [], [cx, cy, cw, ch] = cell;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) { const u = (i + a) / nu, v = (j + b) / nv; pos.push(...at(u, v)); uv.push(cx + cw * u, 1 - cy - ch * v); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
      g.computeVertexNormals();
      g.userData.decal = true;
      return nu * nv > 1 ? soften(g, 0.2) : g;
    }
    // a flat decal w by h about the origin, facing +z
    const panel = (w, h, cell) => skin((u, v) => [(u - 0.5) * w, (0.5 - v) * h, 0], cell);
    // a smooth ball, an egg when add() is given a size
    const ball = (r = 1, n = 20) => { const g = new THREE.SphereGeometry(r, n, Math.ceil(n * 0.6)).toNonIndexed(); g.deleteAttribute('uv'); return g; };

    // ---------- models ----------
    // gathers shapes into one mesh. add(shape, paint, { at, turn, size, plates, mirror, part, ghost }): plates [along,
    // across, strength] rules it with panel lines, mirror adds its twin across x, part joins shapes that share it so no
    // line is drawn between them, and ghost true casts a shadow without being seen, to design a shadow's shape
    let partNo = 1;
    function model() {
      const seen = [], ghosts = [];
      const M = {
        add(shape, paint, p = {}) {
          const put = flip => {
            const g = shape.clone(), m = new THREE.Matrix4().compose(new THREE.Vector3(...(p.at || [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(p.turn || [0, 0, 0]))), new THREE.Vector3(...(typeof p.size === 'number' ? [p.size, p.size, p.size] : p.size || [1, 1, 1])));
            g.applyMatrix4(m);
            if (flip) {
              g.scale(-1, 1, 1);
              const a = g.attributes.position.array, n = g.attributes.normal.array;
              for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { [a[i + 3 + k], a[i + 6 + k]] = [a[i + 6 + k], a[i + 3 + k]]; [n[i + 3 + k], n[i + 6 + k]] = [n[i + 6 + k], n[i + 3 + k]]; }
              for (let i = 0; i < n.length; i += 3) if (n[i] === -0) n[i] = 0;
            }
            (p.ghost ? ghosts : seen).push({ g, paint: index(paint), part: p.part ?? partNo++, plates: p.plates || [0, 0, 0] });
          };
          put(false);
          if (p.mirror) put(true);
          return M;
        },
        // flip true builds the model's mirror image, port for starboard
        mesh({ flip = false } = {}) {
          const merge = list => {
            const n = list.reduce((a, s) => a + s.g.attributes.position.count, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), pa = new Float32Array(n), pt = new Float32Array(n), pl = new Float32Array(n * 3), tx = new Float32Array(n * 2).fill(-1);
            let i = 0;
            for (const s of list) {
              const c = s.g.attributes.position.count;
              pos.set(s.g.attributes.position.array, i * 3); nor.set(s.g.attributes.normal.array, i * 3);
              pa.fill(s.paint, i, i + c); pt.fill(s.part, i, i + c);
              if (s.g.userData.decal) tx.set(s.g.attributes.uv.array, i * 2);
              for (let k = i; k < i + c; k++) pl.set([s.plates[0], s.plates[1], s.plates[2] ?? 1], k * 3);
              i += c;
            }
            const g = new THREE.BufferGeometry();
            for (const [name, a, w] of [['position', pos, 3], ['normal', nor, 3], ['paint', pa, 1], ['part', pt, 1], ['plate', pl, 3], ['tex', tx, 2]]) g.setAttribute(name, new THREE.BufferAttribute(a, w));
            return new THREE.Mesh(g, inkMat);
          };
          const out = new THREE.Group();
          if (seen.length) out.add(merge(seen));
          if (ghosts.length) { const m = merge(ghosts); m.userData.ghost = true; m.visible = false; out.add(m); }
          if (flip) out.scale.x = -1;
          return out;
        },
      };
      return M;
    }

    // ---------- hands ----------
    // A hand with four jointed fingers and a thumb, for close views and for person's fingers option. In centimetres, the
    // wrist at the origin, the fingers down -y, the thumb's edge toward +z and the palm toward the body, for the left
    // (side 1) or right (side -1). pose(grip) takes a name of GRIPS or { curl: [[knuckle, joint] index to little],
    // spread, thumb: [[toward the palm, y, z] of each bone] }, or [grip, grip, u] for part of the way between two.
    // tip(i) is where a fingertip is in the world, 0 the index to 3 the little, 4 the thumb
    const GRIPS = {
      open: { curl: [[0.06, 0.1], [0.02, 0.08], [0.06, 0.1], [0.12, 0.14]], spread: 0.15, thumb: [[0.25, -0.6, 0.78], [0.15, -0.8, 0.6]] },
      relaxed: { curl: [[0.3, 0.4], [0.4, 0.5], [0.48, 0.55], [0.55, 0.55]], spread: 0.03, thumb: [[0.45, -0.8, 0.42], [0.4, -0.92, 0.1]] },
      ball: { curl: [[0.42, 0.5], [0.38, 0.5], [0.42, 0.52], [0.52, 0.55]], spread: 0.2, thumb: [[0.7, -0.4, 0.6], [0.75, -0.62, 0.3]] },
      hold: { curl: [[1.15, 1.4], [1.2, 1.45], [1.22, 1.45], [1.25, 1.4]], spread: 0, thumb: [[0.85, -0.45, 0.32], [0.75, -0.66, -0.2]] },
      fist: { curl: [[1.5, 1.75], [1.52, 1.75], [1.52, 1.75], [1.5, 1.7]], spread: 0, thumb: [[0.78, -0.6, 0.3], [0.55, -0.6, -0.6]] },
      point: { curl: [[0.02, 0.06], [1.48, 1.7], [1.5, 1.7], [1.5, 1.7]], spread: 0, thumb: [[0.78, -0.6, 0.3], [0.6, -0.65, -0.5]] },
      pinch: { curl: [[0.82, 0.9], [0.62, 0.7], [0.5, 0.6], [0.4, 0.5]], spread: 0.1, thumb: [[0.72, -0.66, 0.34], [0.62, -0.78, 0.04]] },
      peace: { curl: [[0.02, 0.05], [0.02, 0.05], [1.5, 1.7], [1.5, 1.7]], spread: 0.2, thumb: [[0.85, -0.5, 0.1], [0.5, -0.7, -0.6]] },
    };
    function fingers({ paint = 'skin', side = 1, size = 1, thick = 1 } = {}) {
      const root = new THREE.Group(), s = side, no = partNo++, V = (x, y, z) => new THREE.Vector3(x, y, z), down = V(0, -1, 0);
      const oval = (y, a, b, n = 12) => Array.from({ length: n }, (_, i) => { const q = i / n * Math.PI * 2; return [Math.sin(q) * a * thick, y, Math.cos(q) * b]; });
      const put = (n, f) => { const m = model(); f(m); n.add(m.mesh()); };
      put(root, m => m.add(loft([oval(2, 1.7, 2.5), oval(0, 1.75, 2.7), oval(-3.4, 1.85, 3.9), oval(-7, 1.6, 4.25), oval(-9.8, 1.15, 3.9), oval(-10.4, 0.6, 3.3)], { smooth: 0.1 }), paint, { part: no }));
      const bone = (parent, len, r0, r1, at, end) => {
        const n = new THREE.Group(); n.position.set(...at); parent.add(n);
        put(n, m => m.add(loft([oval(r0 * 0.75, r0 * 0.45, r0 * 0.45, 8), oval(r0 * 0.2, r0 * 0.95, r0 * 0.95, 8), oval(-len * 0.5, (r0 + r1) / 2, (r0 + r1) / 2, 8), oval(-len, r1, r1, 8), ...(end ? [oval(-len - r1 * 0.7, r1 * 0.72, r1 * 0.72, 8), oval(-len - r1, r1 * 0.3, r1 * 0.3, 8)] : [])], { smooth: 0.1 }), paint, { part: no + (end ? 0 : 0) }));
        return n;
      };
      const F = [[3.05, 7.6, -9.3, 0.98], [1.02, 8.5, -9.7, 1], [-1, 7.9, -9.5, 0.96], [-2.9, 6.1, -8.8, 0.84]].map(([z, L, y, r]) => { const a = bone(root, L * 0.46, r, r * 0.92, [0, y, z]), b = bone(a, L * 0.3, r * 0.92, r * 0.84, [0, -L * 0.46, 0]), c = bone(b, L * 0.22, r * 0.84, r * 0.72, [0, -L * 0.3, 0], true); return { a, b, c, L, r }; });
      const t0 = bone(root, 4.4, 1.35, 1.12, [-s * 0.4, -2.6, 2.7]), t1 = bone(t0, 3.1, 1.12, 0.82, [0, -4.4, 0], true), q0 = new THREE.Quaternion(), dir = d => V(-s * d[0], d[1], d[2]).normalize();
      const shape = g => (typeof g === 'string' ? GRIPS[g] : g), mixn = (a, b, u) => (Array.isArray(a) ? a.map((v, i) => mixn(v, b[i], u)) : a + (b - a) * u);
      function pose(grip) {
        const g = Array.isArray(grip) ? (([a, b, u]) => { a = shape(a); b = shape(b); return { curl: mixn(a.curl, b.curl, u), spread: mixn(a.spread, b.spread, u), thumb: mixn(a.thumb, b.thumb, u) }; })(grip) : shape(grip);
        F.forEach((f, i) => { const [k, j] = g.curl[i]; f.a.rotation.set(-g.spread * (1.3 - i), 0, -s * k); f.b.rotation.set(0, 0, -s * j); f.c.rotation.set(0, 0, -s * j * 0.68); });
        t0.quaternion.setFromUnitVectors(down, dir(g.thumb[0])); t1.quaternion.copy(q0.copy(t0.quaternion).invert()).multiply(new THREE.Quaternion().setFromUnitVectors(down, dir(g.thumb[1])));
        return api;
      }
      const tip = i => (i > 3 ? t1.localToWorld(V(0, -3.5, 0)) : F[i].c.localToWorld(V(0, -F[i].L * 0.22 - F[i].r * 0.5, 0))).toArray();
      const api = { mesh: root, pose, tip };
      root.scale.setScalar(size);
      return pose('relaxed');
    }

    // ---------- people ----------
    // A posable person for full figures and crowds, facing +z with the feet on y 0, in metres. look:
    //   body            bone lengths over the defaults, in People's units, 175 to a tall man; broad (1) the girth, tall (1)
    //   hair            'crop', 'long', 'bald' or 'cap'; helmet true wears one, 'hip' carries it on the right hip
    //   vest, coat      a flying vest, a long open coat; bare true leaves the head off, to draw one with Anime.head
    //   paints          paint names for suit, skin, hair, eyes, helmet, stripe, visor, vest, coat, boot and glove, each its own
    //                   name by default
    // pose(p) takes a pose in the terms of People, Walk and the other movement modules: lean, tilt, bob, dy, legs, arms,
    // feet, legOut, armOut, seated and seat, with index 0 the left side and 1 the right. An arm may be { to: [x, y, z],
    // pole, hand } in metres from the feet, pole the way its elbow points and hand the way its fingers do. nod, turn and roll move the head, twist the chest.
    //   dress           clothes and heads of a film's own: { hips, chest, up, lo, hand, thigh, shin, foot, head }, each
    //                   a function (m, side, kit) that adds shapes to that bone's model in place of the usual ones. kit
    //                   has stack and limb, the slices used here, part, the bone lengths B, broad, and h, the head's unit
    //   fingers         true for jointed hands, or fingers()'s options. pose then takes grip: [left, right], names of
    //                   GRIPS, and an arm's palm, the way the palm faces
    // nodes holds the bones, to hang things on.
    // face() is where Anime.head goes for the last camera: { x, y, s, yaw, pitch, depth }
    function person(look = {}) {
      const B = { hip: 90, torso: 54, thigh: 43, shin: 42, up: 29, fore: 27, ...look.body }, wide = look.broad || 1, unit = 0.0102 * (look.tall || 1), N = 12, node = parent => { const n = new THREE.Group(); parent.add(n); return n; };
      const paintOf = k => look.paints?.[k] || k, SUIT = paintOf('suit'), TOP = look.coat ? paintOf('coat') : SUIT;
      // level slices [y, half width, front, back], or an open run of one that leaves the front bare
      const slice = ([y, w, f, b], from = 0, to = Math.PI * 2, n = N) => Array.from({ length: n }, (_, i) => { const a = from + (to - from) * i / (to - from > 6.2 ? n : n - 1), s = Math.sin(a), c = Math.cos(a); return [s * w, y, c * (c > 0 ? f : b)]; });
      const stack = (rows, o = {}, ...arc) => loft(rows.map(r => slice(r, ...arc)), { smooth: 0.2, ...o }), limb = rows => stack(rows.map(([y, r, r2 = r]) => [y, r, r2, r2]));
      const root = new THREE.Group(), hips = node(root), chest = node(hips), head = node(chest), made = [];
      const wear = (n, f) => { const m = model(); f(m); const g = m.mesh(); n.add(g); made.push(g); return g; };
      const G2 = wide, part = () => partNo++, kit = { stack, limb, part, B, broad: wide, h: 0.23 };
      const dress = (key, n, f, s = 0) => wear(n, look.dress?.[key] ? m => look.dress[key](m, s, kit) : f);
      dress('hips', hips, m => { m.add(stack([[-9, 9 * G2, 9, 10], [-3, 14.4 * G2, 10.4, 12], [5, 15 * G2, 10.4, 11.4], [13, 13.6 * G2, 10, 9.6]]), SUIT); if (look.belt !== false) m.add(stack([[9.6, 14.6 * G2, 11, 10.8], [13.6, 14.2 * G2, 10.8, 10.4]]), paintOf('boot')); });
      dress('chest', chest, m => {
        m.add(stack([[10, 13.6 * G2, 10, 9.6], [22, 15 * G2, 11.6, 10.4], [36, 18.4 * G2, 13, 11.8], [46, 19.4 * G2, 11.4, 11], [52, 14.6 * G2, 8.4, 8.6], [56, 7.4, 6.6, 6.8]]), TOP);
        m.add(stack([[52, 7.4, 7.6, 7.4], [58.6, 6.4, 6.6, 7]]), look.vest ? paintOf('glove') : TOP); m.add(stack([[56, 4.8, 5, 5.4], [66, 4.6, 5, 5.2]]), paintOf('skin'));
        if (look.vest) { const p = part(); for (const s of [-1, 1]) m.add(stack([[18, 6.2 * G2, 3.4, 3], [32, 7.2 * G2, 4.4, 3], [45, 6 * G2, 3.4, 3], [52, 4 * G2, 2, 2.4]]), paintOf('vest'), { at: [s * 9 * G2, 0, 9.4], part: p + s }); m.add(stack([[19, 16.4 * G2, 10, 11.6], [27, 17.4 * G2, 10.6, 12.2]]), paintOf('vest')); partNo++; }
        if (look.coat) for (const s of [-1, 1]) m.add(loft([[[s * 2, 48, 12], [s * 13, 50, 10.6], [s * 9, 30, 14]], [[s * 2.2, 47, 13.4], [s * 14, 49, 12], [s * 9, 29, 15.4]]]), TOP);
      });
      // the coat's skirt, in two halves that follow the legs
      const skirt = look.coat ? [1, -1].map(s => { const n = node(hips); n.position.set(0, 10, 0); wear(n, m => m.add(loft([[16, 12.4, 0], [20.6, 16, -22], [24.6, 19, -50]].map(([w, d, y]) => Array.from({ length: 9 }, (_, i) => { const a = 0.3 + (Math.PI - 0.3) * i / 8; return [s * Math.sin(a) * w * G2, y, Math.cos(a) * d]; })), { open: true, caps: false, smooth: 0.2 }), TOP)); return n; }) : [];
      const arms = [1, -1].map(s => {
        const up = node(chest), lo = node(up), hand = node(lo), p = part(); up.position.set(s * 18.4 * G2, 48, 0); lo.position.y = -B.up; hand.position.y = -B.fore;
        dress('up', up, m => { m.add(limb([[4.6, 3.4], [2.6, 5.8], [-3, 6.8], [-14, 5.9], [-B.up, 5.1], [-B.up - 3.6, 3.2]]), TOP, { part: p }); }, s);
        dress('lo', lo, m => { m.add(limb([[3, 3.6], [0, 5.1], [-9, 5.3], [-B.fore + 3, 4]]), TOP, { part: p }); m.add(limb([[-B.fore + 5, 4.5], [-B.fore + 1.6, 4.3]]), paintOf('glove'), {}); }, s);
        if (look.fingers) { const f = fingers({ paint: paintOf('glove'), side: s, ...(look.fingers === true ? {} : look.fingers) }); hand.add(f.mesh); return { up, lo, hand, s, f }; }
        wear(hand, m => { const q = part(); m.add(limb([[1, 2.6, 3.2], [-4, 2.5, 4.4], [-9, 2.3, 4.5], [-14, 2, 3.6], [-17, 1.2, 2.2]]), paintOf('glove'), { part: q }); m.add(bar([0, -3, 3], [-s * 1.6, -10.4, 6.6], 1.6, 1.2), paintOf('glove'), { part: q }); });
        return { up, lo, hand, s };
      });
      const legs = [1, -1].map(s => {
        const up = node(hips), lo = node(up), foot = node(lo), p = part(); up.position.set(s * 7.6 * G2, 0, 0); lo.position.y = -B.thigh; foot.position.y = -B.shin;
        dress('thigh', up, m => { m.add(limb([[5, 6], [0, 9.6], [-8, 10.2], [-26, 8.4], [-B.thigh, 6.6], [-B.thigh - 4, 4.6]]), SUIT, { part: p }); if (look.vest) m.add(limb([[-15, 10.2], [-18.6, 9.9]]), paintOf('boot')); }, s);
        dress('shin', lo, m => { m.add(limb([[4, 4.6], [0, 6.7], [-11, 7.2], [-24, 6]]), SUIT, { part: p }); m.add(limb([[-20, 6.8], [-25, 6.6], [-B.shin + 3, 5], [-B.shin - 2, 5.2]]), paintOf('boot')); }, s);
        dress('foot', foot, m => m.add(loft([[-7.4, 3.6, 3], [-5.6, 4.6, 5], [2, 4.8, 5.4], [10, 5, 1.4], [17, 4.4, -1], [19.8, 2.4, -2.6]].map(([z, w, y]) => [[-w, -5, z], [-w * 0.9, (y - 5) / 2, z], [-w * 0.5, y, z], [w * 0.5, y, z], [w * 0.9, (y - 5) / 2, z], [w, -5, z]]), { smooth: 0.4 }), paintOf('boot')), s);
        return { up, lo, foot, s };
      });
      // the head in Anime.head's slices, a hundredth of the head to a unit
      const h = 0.23, R = (y, w, f, b) => [-y * h, w * h, f * h, b * h], bare = 0.95, full = [bare, Math.PI * 2 - bare, 14];
      head.position.set(0, 72, 3);
      const cover = (m, paint, k, low, o = {}) => { m.add(stack([[-24, 34, 37, 38], [-42, 29, 31, 35], [-54, 18, 20, 24], [-60, 5, 6, 8]].map(([y, w, f, b]) => R(y * (1 + (k - 1) * 0.7), w * k, f * k, b * k))), paintOf(paint), { part: o.part }); m.add(stack([[-24, 34, 37, 38], [-8, 35, 36, 38], [low * 0.5, 33.5, 34, 33], [low, 30, 30, 24]].map(([y, w, f, b]) => R(y, w * k, f * k, b * k)), { open: true, caps: false }, ...full), paintOf(paint), { part: o.part }); };
      const lidOf = (m, k = 1.22) => { const p = part(); cover(m, 'helmet', k, 34, { part: p }); m.add(loft([-1, 1].map(s => Array.from({ length: 9 }, (_, i) => { const a = -0.15 + i / 8 * 2.6; return [s * 6 * h, 14 * h + Math.sin(a) * 60 * h * k * 0.94, Math.cos(a) * 39.4 * h * k]; })), { open: true, caps: false }), paintOf('stripe')); m.add(stack([R(-30, 34 * k, 39 * k, 30), R(-14, 35.6 * k, 41 * k, 30), R(4, 34 * k, 40 * k, 30)], { open: true, caps: false }, -1.12, 1.12, 9), paintOf('visor')); };
      if (!look.bare) dress('head', head, m => {
        m.add(stack([[-52, 14, 16, 22], [-40, 25, 23, 31], [-28, 30.5, 31, 34], [-12, 32.8, 35, 34], [9, 31.6, 33.5, 20], [30, 25.2, 33.5, 12], [45, 13.6, 33, 0], [51, 5, 30, -14]].map(r => R(...r))), paintOf('skin'));
        for (const s of [-1, 1]) { if (look.helmet !== true) m.add(box(8 * h, 5.6 * h, 2 * h), paintOf('eyes'), { at: [s * 13.4 * h, -2.6 * h, 32 * h], turn: [0, s * 0.34, 0] }); if (look.helmet !== true) m.add(box(12 * h, 2 * h, 2 * h), paintOf('hair'), { at: [s * 13.6 * h, 7.4 * h, 33 * h], turn: [0, s * 0.34, s * -0.08] }); }
        if (look.helmet === true) lidOf(m); else if (look.hair !== 'bald') { cover(m, 'hair', 1.06, look.hair === 'long' ? 70 : 12); if (look.hair === 'cap') m.add(stack([R(-30, 38, 58, 40), R(-34, 37, 40, 39), R(-52, 42, 44, 44), R(-60, 30, 34, 34)]), paintOf('coat')); }
      });
      const held = look.helmet === 'hip' ? node(hips) : null; if (held) { held.position.set(-21 * G2, 14, 5); held.rotation.set(0.2, -0.5, -0.5); wear(held, m => lidOf(m)); }
      root.scale.setScalar(unit);

      const down = new THREE.Vector3(0, -1, 0), a3 = new THREE.Vector3(), b3 = new THREE.Vector3(), c3 = new THREE.Vector3(), q3 = new THREE.Quaternion(), q4 = new THREE.Quaternion();
      // turns a bone, whose child hangs along -y, to lie along a direction given in the figure's own frame
      const lay = (n, dir) => { n.parent.getWorldQuaternion(q3); root.getWorldQuaternion(q4); n.quaternion.copy(q3.invert().multiply(q4)).multiply(new THREE.Quaternion().setFromUnitVectors(down, dir.normalize())); n.updateMatrixWorld(true); };
      function pose(p = {}) {
        const L = p.legs || [[0.03, 0.03], [-0.03, 0.03]], lean = p.lean || 0, drop = L.map(([a, b]) => Math.cos(a) * B.thigh + Math.cos(a - b) * B.shin);
        hips.position.set(0, (p.seated ? p.seat ?? B.hip * 0.52 : Math.max(...drop) + 5) - (p.dy || 0) - (p.bob || 0), 0); hips.rotation.set(0, p.hipTurn || 0, 0);
        chest.rotation.set(lean, p.twist || 0, p.side || 0, 'YXZ'); head.rotation.set((p.nod || 0) - lean * 0.7 + (p.tilt || 0) * 0.3, p.turn || 0, p.roll || 0, 'YXZ');
        legs.forEach((g, i) => { const [a, b] = L[i], out = p.legOut?.[i] || 0; g.up.rotation.set(-a, 0, g.s * out, 'ZXY'); g.lo.rotation.set(b, 0, 0); g.foot.rotation.set(p.feet?.[i] == null ? 0 : p.feet[i] + a - b, 0, 0); });
        skirt.forEach((n, i) => { n.rotation.x = -clamp1(L[i][0] * 0.7, -0.7, 1.1); });
        root.updateMatrixWorld(true);
        arms.forEach((g, i) => {
          const q = p.arms?.[i] || [0.05, 0.25], out = p.armOut?.[i] ?? 0.12;
          if (Array.isArray(q)) { g.up.rotation.set(-q[0] - lean, (p.armRoll?.[i] || 0) * -g.s, g.s * out, 'ZXY'); g.lo.rotation.set(-q[1], 0, 0); }
          else {
            // two bones to a point, the elbow kept to the pole's side
            const from = root.worldToLocal(g.up.getWorldPosition(a3)).clone(), to = b3.set(...q.to).divideScalar(unit).sub(from), far = Math.min(to.length(), (B.up + B.fore) * 0.998), dir = to.clone().normalize(), k = (B.up ** 2 + far ** 2 - B.fore ** 2) / (2 * far), rise = Math.sqrt(Math.max(0, B.up ** 2 - k ** 2));
            const pole = c3.set(...(q.pole || [g.s * 0.6, -1, -0.4])); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
            const el = dir.clone().multiplyScalar(k).addScaledVector(pole, rise); lay(g.up, el.clone()); lay(g.lo, dir.multiplyScalar(far).sub(el));
          }
          if (q.hand) lay(g.hand, new THREE.Vector3(...q.hand)); else g.hand.rotation.set(p.wrist?.[i] || 0, 0, 0);
          // the way the palm faces, by turning the hand about its own length
          if (q.palm) { const n = a3.set(...q.palm).applyQuaternion(root.getWorldQuaternion(q4)).applyQuaternion(g.hand.getWorldQuaternion(q3).invert()); g.hand.quaternion.multiply(q3.setFromAxisAngle(b3.set(0, 1, 0), Math.atan2(g.s * n.z, -g.s * n.x))); g.hand.updateMatrixWorld(true); }
          if (g.f) g.f.pose(p.grip?.[i] || 'relaxed');
        });
        root.updateMatrixWorld(true);
        return api;
      }
      const clamp1 = (v, a, b) => Math.min(b, Math.max(a, v));
      const face = (camera = last) => { const at = head.getWorldPosition(new THREE.Vector3()), s = project(at.toArray(), camera), f = new THREE.Vector3(0, 0, 1).applyQuaternion(head.getWorldQuaternion(q3)), v = camera.position.clone().sub(at), r = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion), t = Math.atan2(f.dot(r), f.dot(v.clone().normalize())), flat = Math.hypot(v.x, v.z); return { x: s[0], y: s[1], s: h * unit * scaleAt(s[2], camera), yaw: t, pitch: Math.atan2(-v.y, flat) + Math.asin(clamp1(f.y, -1, 1)) * Math.cos(t), depth: s[2] }; };
      const api = { mesh: root, pose, face, nodes: { root, hips, chest, head, arms, legs }, hand: i => arms[i].hand.getWorldPosition(new THREE.Vector3()).toArray(), foot: i => legs[i].foot.getWorldPosition(new THREE.Vector3()).toArray(), unit };
      pose();
      return api;
    }

    // ---------- the palette ----------
    // a paint is its colour, or { base, shade, dark, rim, hot, gloss, glow }: shade and dark default to the look's tint
    // of the base, rim is what the second light leaves on it (null for none), hot the highlight with gloss its size, and
    // glow true makes it a light, or a number from 0 to 1 how strong a one. A decal has its own colours, and its
    // paint says how they darken in shadow, as shade over base, and whether they glow
    function mixSheet(palette, look) {
      const tint = hex(look.tint || '#5a5f86'), deep = hex(look.deep || '#07080f'), fire = hex(look.rimC || '#ff8a4a'), tones = look.tones ?? 3;
      for (const [name, i] of Object.entries(paints)) {
        const p = typeof palette[name] === 'string' ? { base: palette[name] } : palette[name] || { base: '#ff00ff' };
        const b = hex(p.base), shade = p.shade ? hex(p.shade) : b.map((v, k) => v * tint[k] / 255), rows = [
          [...b, p.glow ? (typeof p.glow === 'number' ? (1 - p.glow) * 127 : 0) : 255],
          [...(tones < 2 ? b : shade), 255],
          [...(tones < 2 ? b : tones < 3 ? shade : p.dark ? hex(p.dark) : mixc(b.map((v, k) => v * tint[k] / 255), deep, 0.72)), 255],
          [...(p.rim ? hex(p.rim) : mixc(b, fire, 0.72)), p.rim === null || tones < 2 ? 0 : 255],
          [...(p.hot ? hex(p.hot) : [255, 255, 255]), Math.round((p.gloss || 0) * 255)],
        ];
        rows.forEach((c, r) => sheetData.set(c.map(Math.round), (r * PAINTS + i) * 4));
      }
      sheet.needsUpdate = true;
    }

    // ---------- rendering ----------
    const shadowCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    function shadow(scene, dir, center, radius, target, M) {
      const d = dir.clone().normalize(), c = shadowCam;
      c.left = c.bottom = -radius; c.right = c.top = radius; c.near = 0; c.far = radius * 4;
      c.position.copy(center).addScaledVector(d, radius * 2);
      c.up.set(0, 1, 0); if (Math.abs(d.y) > 0.98) c.up.set(1, 0, 0);
      c.lookAt(center); c.updateMatrixWorld(); c.updateProjectionMatrix();
      const ghosts = [];
      scene.traverse(n => { if (n.userData.ghost) { ghosts.push(n); n.visible = true; } });
      scene.overrideMaterial = depthMat;
      renderer.setRenderTarget(target); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, c);
      scene.overrideMaterial = null;
      ghosts.forEach(n => { n.visible = false; });
      // to clip x and y, with z left as the distance along the light
      M.makeScale(1 / radius, 1 / radius, -1).multiply(c.matrixWorldInverse);
    }
    let last = null;
    function pass(mode, target) {
      U.mode.value = mode;
      quad.material = paintMat;
      renderer.setRenderTarget(FULL); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(quadScene, quadCam);
      quad.material = downMat;
      renderer.setRenderTarget(null); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(quadScene, quadCam);
      return target;
    }
    // renders the scene as cels and returns the canvas, clear where there is nothing. look:
    //   palette         { paint: colour or paint description }, see mixSheet
    //   key, rim        which way each light lies; rimAt (0.2) lower makes a wider rim, rim null for none
    //   keyAt           how squarely a face must look at the light to be lit (0.05); blackAt goes to black (-0.55)
    //   ink, width      the line's colour and weight in px at 1080p (2.4); inner is the inside lines' strength (0.8),
    //                   crease the cosine at which a fold is drawn (0.8), refDist where lines are full weight
    //   tint, deep      what shadows and blacks are tinted with when a paint doesn't say; rimC the second light's colour
    //   tones           3 light, shade and black (the default), 2 without the black, 1 flat colour with no shade or rim
    //   center, radius  what the lights' shadows cover, in scene units
    //   sea             { base, mark, far, t, calm, size, crest, fires: [{ at: [x, z], color, spread, power }] } draws the
    //                   water at y 0, its strokes lying along crest (radians from +x), best square to the view
    //   fog             { color, from, to, glow } fades far things into the air, and lights too by glow, 0 to 1
    //   haze            { color, height, amount, y } colours what is low down, as a street's light does, thinning out
    //                   over height units above y
    //   trace           0 to 1, how far the lines on a model take the colour of the paint under them
    function render(scene, camera, look = {}) {
      camera.updateMatrixWorld(); camera.updateProjectionMatrix();
      scene.updateMatrixWorld();
      mixSheet(look.palette || {}, look);
      const key = new THREE.Vector3(...(look.key || [0.5, 0.8, 0.4])).normalize(), rim = new THREE.Vector3(...(look.rim || [0, -1, 0])).normalize();
      const center = new THREE.Vector3(...(look.center || [0, 0, 0])), radius = look.radius || 50;
      renderer.setRenderTarget(G); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, camera);
      shadow(scene, key, center, radius, SUN, U.sunM.value);
      if (look.rim) shadow(scene, rim, center, radius, RIM, U.rimM.value);
      const set3 = (u, c) => u.value.set(...hex(c).map(v => v / 255)), k = H / 1080 * ss;
      U.sunBias.value = look.bias || radius / mapSize * 3; U.rimBias.value = look.bias || radius / mapSize * 6;
      U.camWorld.value.copy(camera.matrixWorld); U.eye.value.setFromMatrixPosition(camera.matrixWorld);
      U.ortho.value = camera.isOrthographicCamera ? 1 : 0;
      if (camera.isOrthographicCamera) U.tan2.value.set((camera.right - camera.left) / 2 / camera.zoom, (camera.top - camera.bottom) / 2 / camera.zoom, 0);
      else { const h = Math.tan(camera.fov * Math.PI / 360) / camera.zoom; U.tan2.value.set(h * camera.aspect, h, 0); }
      U.key.value.copy(key); U.rim.value.copy(rim); U.rimAt.value = look.rim ? look.rimAt ?? 0.2 : 9; U.keyAt.value = look.keyAt ?? 0.05; U.blackAt.value = look.blackAt ?? -0.55;
      set3(U.ink, look.ink || '#0a0a12'); U.width.value = (look.width ?? 2.4) * k; U.inner.value = look.inner ?? 0.8; U.crease.value = look.crease ?? 0.8; U.refDist.value = look.refDist || radius * 2;
      const sea = look.sea; U.sea.value = sea ? 1 : 0;
      if (sea) {
        set3(U.seaBase, sea.base || '#020409'); set3(U.seaMark, sea.mark || '#2c3836'); set3(U.seaFar, sea.far || sea.base || '#020409'); U.seaT.value = sea.t || 0; U.seaCalm.value = sea.calm || 0; U.seaSize.value = 1 / (sea.size || 1); U.crest.value.set(Math.cos(sea.crest || 0), Math.sin(sea.crest || 0));
        const f = sea.fires || []; U.nfires.value = Math.min(4, f.length);
        f.slice(0, 4).forEach((q, i) => { U.fires.value[i].set(q.at[0], q.at[1], q.spread || 0.3, q.power ?? 1); U.fireC.value[i].set(...hex(q.color).map(v => v / 255)); });
      }
      U.fog0.value = look.fog ? look.fog.from : 0; U.fog1.value = look.fog ? look.fog.to : 0; if (look.fog) set3(U.fogC, look.fog.color); U.glowFog.value = look.fog?.glow || 0;
      U.trace.value = look.trace || 0;
      U.hazeA.value = look.haze ? look.haze.amount ?? 0.6 : 0; if (look.haze) { set3(U.hazeC, look.haze.color); U.hazeH.value = look.haze.height; U.hazeY.value = look.haze.y || 0; }
      last = camera;
      pass(0);
      return renderer.domElement;
    }
    // the last render's lights alone, on clear: lamps, rims and fire on the water. The canvas is render's own, so draw
    // the picture out first
    const lights = () => { pass(0.5); return renderer.domElement; };
    // the last render as a key animator's sheet: red the lines, green the lit side, blue the highlights
    const sheetOf = () => { pass(2); return renderer.domElement; };
    const pv = new THREE.Vector3();
    // where a point of the scene lands: [x, y, depth] in px, with depth below 0 behind the camera
    function project(p, camera = last) {
      pv.set(...p).applyMatrix4(camera.matrixWorldInverse);
      const d = -pv.z;
      pv.applyMatrix4(camera.projectionMatrix);
      return [(pv.x * 0.5 + 0.5) * W, (0.5 - pv.y * 0.5) * H, d];
    }
    // how many px one unit covers at a depth
    const scaleAt = (depth, camera = last) => H / 2 / (Math.tan(camera.fov * Math.PI / 360) / camera.zoom * Math.max(depth, 1e-3));

    // where a direction of the sky lands: az in degrees from +z toward +x, el in degrees up
    function heaven(az, el, camera = last) {
      const a = az * Math.PI / 180, e = el * Math.PI / 180, c = camera.position;
      return project([c.x + Math.sin(a) * Math.cos(e) * 2000, c.y + Math.sin(e) * 2000, c.z + Math.cos(a) * Math.cos(e) * 2000], camera);
    }
    // the horizon in the frame: a point on it, its tilt, the azimuth the camera looks along and the px to a degree
    function horizon(camera = last) {
      const e = camera.matrixWorld.elements, az = Math.atan2(-e[8], -e[10]) * 180 / Math.PI, p = heaven(az + 8, 0, camera), q = heaven(az - 8, 0, camera);
      return { x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2, turn: Math.atan2(p[1] - q[1], p[0] - q[0]) + (p[0] < q[0] ? Math.PI : 0), az, deg: H / 2 / Math.tan(camera.fov * Math.PI / 360) * Math.PI / 180 };
    }
    // Paints wet ground at y 0 from the horizon down, with the scene upside down in it, torn into strips that sway.
    // glow is finish's glow canvas, or null. look is what render takes, or a function that gives it for a camera. Paint
    // the sky first, and render the scene itself over this.
    let pool = null;
    function wet(g, glow, scene, camera, look = {}, { t = 0, alpha = 0.62, wobble = 1, color = ['#2a1470', '#12083c'], strips = 60 } = {}) {
      const e = camera.matrixWorld.elements, V = (x, y, z) => new THREE.Vector3(x, y, z), low = camera.clone(), k = H / 1080, L = W * 2;
      low.position.set(e[12], -e[13], e[14]); low.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(e[0], -e[1], e[2]), V(-e[4], e[5], -e[6]), V(e[8], -e[9], e[10])));
      low.updateMatrixWorld(true); low.updateProjectionMatrix();
      if (!pool) { const c = env.makeCanvas(W, H); pool = { c, g: c.getContext('2d') }; }
      const c = render(scene, low, { ...(typeof look === 'function' ? look(low) : look), width: 0 });
      pool.g.clearRect(0, 0, W, H); pool.g.drawImage(c, 0, 0); last = camera;
      const h = horizon(camera), cos = Math.cos(h.turn), sin = Math.sin(h.turn), y0 = Math.max(0, Math.floor(h.y - Math.abs(sin) * W)), step = (H - y0) / strips;
      if (step <= 0) return;
      for (const q of glow ? [g, glow] : [g]) {
        q.save(); q.beginPath(); q.moveTo(h.x - cos * L, h.y - sin * L); q.lineTo(h.x + cos * L, h.y + sin * L); q.lineTo(h.x + (cos - sin) * L, h.y + (sin + cos) * L); q.lineTo(h.x - (cos + sin) * L, h.y - (sin - cos) * L); q.closePath(); q.clip();
        if (q === g) { const f = g.createLinearGradient(0, Math.max(0, h.y), 0, H); f.addColorStop(0, color[0]); f.addColorStop(1, color[1]); g.fillStyle = f; g.fillRect(0, 0, W, H); } else q.clearRect(0, 0, W, H);
        q.globalAlpha = q === g ? alpha : alpha * 0.4;
        for (let i = 0; i < strips; i++) {
          const y = y0 + i * step, dx = wobble * (Math.sin(i * 0.8 + t * 4.4) + 0.6 * Math.sin(i * 0.31 - t * 2.7)) * (1 + 13 * i / strips) * k;
          q.save(); q.beginPath(); q.rect(0, y, W, step + 0.6); q.clip(); q.setTransform(1, 0, 0, -1, dx, H); q.drawImage(pool.c, 0, 0); q.restore();
        }
        q.restore();
      }
    }

    return { renderer, canvas: renderer.domElement, atlas, skin, panel, ball, faces, loft, soften, box, plate, ring, bar, model, GRIPS, fingers, person, render, lights, sheet: sheetOf, project, scaleAt, heaven, horizon, wet, paints };
  }

  // Packs a film's drawings onto one canvas for atlas(), each with clear space round it. put(name, w, h, draw) finds a
  // place w by h px and calls draw(g, w, h) there, and cell(name) is that place as skin and panel take it, with its aspect.
  function decals(env, { width = 4096, height = 4096 } = {}) {
    const canvas = env.makeCanvas(width, height), g = canvas.getContext('2d'), cells = {};
    let x = 0, y = 0, row = 0;
    function put(name, w, h, draw) {
      if (x + w + 8 > width) { x = 0; y += row + 8; row = 0; }
      if (w + 8 > width || y + h > height) throw new Error(`no room for ${name} on the decal sheet`);
      g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); draw(g, w, h); g.restore();
      cells[name] = Object.assign([x / width, y / height, w / width, h / height], { aspect: w / h });
      x += w + 8; row = Math.max(row, h);
      return cells[name];
    }
    const cell = name => { if (!cells[name]) throw new Error(`no decal called ${name}`); return cells[name]; };
    return { canvas, cells, put, cell };
  }

  return { create, decals };
});
