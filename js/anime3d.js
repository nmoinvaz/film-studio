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
  const PAINTS = 64;

  const QUAD = `precision highp float; in vec3 position; out vec2 uv; void main() { uv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;

  // ---------- the drawing pass: which paint, which way it faces, how far, and which part ----------
  const GEO_V = `precision highp float;
in vec3 position, normal; in float paint, part; in vec3 plate;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
out vec3 vN, vP, vL, vW; flat out float vPaint, vPart; flat out vec3 vPlate; flat out vec3 vFlat;
void main() {
  vL = position; vFlat = normal; vPaint = paint; vPart = part; vPlate = plate;
  vec4 w = modelMatrix * vec4(position, 1.);
  vW = w.xyz;
  vN = mat3(modelMatrix) * normal;
  vec4 v = viewMatrix * w;
  vP = v.xyz;
  gl_Position = projectionMatrix * v;
}`;
  const GEO_F = `precision highp float;
in vec3 vN, vP, vL, vW; flat in float vPaint, vPart; flat in vec3 vPlate; flat in vec3 vFlat;
uniform float shift, partShift;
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
uniform float keyAt, blackAt, rimAt, width, ortho, sunBias, sunFar, rimBias, sea, seaT, mode, inner, refDist, fog0, fog1, crease, seaCalm, seaSize;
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
    float nl = dot(n, key), s = lit(sun, sunM, w + n * sunBias, sunBias);
    float bright = nl > keyAt ? s : 0.;
    vec3 v = normalize(eye - w);
    c = vec4(bright > .5 ? base.rgb : (nl < blackAt ? dark.rgb : shade.rgb), 1.);
    if (hot.a > 0. && bright > .5 && dot(reflect(-key, n), v) > 1. - hot.a) { c.rgb = hot.rgb; blue = 1.; }
    float nr = dot(n, rim);
    if (nr > rimAt && edge.a > 0. && lit(rimSun, rimM, w + n * rimBias, rimBias) > .5) { c.rgb = edge.rgb; light = max(light, edge.a * .35); }
    if (base.a < .5) { c.rgb = base.rgb; light = 1.; }
    // tone edges, for the pencil look: shadow lines in red, highlights in blue
    if (mode > .5) red = bright;
    lineK = clamp(refDist / d, .3, 1.15);
    float fo = fog1 > 0. ? clamp((d - fog0) / (fog1 - fog0), 0., 1.) : 0.;
    if (base.a >= .5) c.rgb = mix(c.rgb, fogC, fo * .85);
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
    const inkMat = raw(GEO_V, GEO_F, { shift: { value: 0 }, partShift: { value: 0 } }, { side: THREE.DoubleSide });
    const depthMat = raw(GEO_V, DEPTH_F, {}, { side: THREE.DoubleSide });
    const sheetData = new Uint8Array(PAINTS * 5 * 4), sheet = new THREE.DataTexture(sheetData, PAINTS, 5, THREE.RGBAFormat);
    Object.assign(sheet, NEAR);
    const v3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) }), num = v => ({ value: v }), m4 = () => ({ value: new THREE.Matrix4() });
    const U = {
      geo: num(G.textures[0]), ids: num(G.textures[1]), sun: num(SUN.textures[0]), rimSun: num(RIM.textures[0]), sheet: num(sheet),
      px: { value: new THREE.Vector2(1 / (W * ss), 1 / (H * ss)) }, camWorld: m4(), sunM: m4(), rimM: m4(), eye: v3(), key: v3(), rim: v3(), ink: v3(), tan2: v3(),
      seaBase: v3(), seaMark: v3(), seaFar: v3(), fogC: v3(), keyAt: num(0), blackAt: num(-2), rimAt: num(0.2), width: num(2), ortho: num(0), sunBias: num(0.05), sunFar: num(1), rimBias: num(0.05),
      sea: num(0), seaT: num(0), seaCalm: num(0), seaSize: num(1), crest: { value: new THREE.Vector2(1, 0) }, mode: num(0), inner: num(0.8), refDist: num(100), fog0: num(0), fog1: num(0), crease: num(0.8),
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
            const n = list.reduce((a, s) => a + s.g.attributes.position.count, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), pa = new Float32Array(n), pt = new Float32Array(n), pl = new Float32Array(n * 3);
            let i = 0;
            for (const s of list) {
              const c = s.g.attributes.position.count;
              pos.set(s.g.attributes.position.array, i * 3); nor.set(s.g.attributes.normal.array, i * 3);
              pa.fill(s.paint, i, i + c); pt.fill(s.part, i, i + c);
              for (let k = i; k < i + c; k++) pl.set([s.plates[0], s.plates[1], s.plates[2] ?? 1], k * 3);
              i += c;
            }
            const g = new THREE.BufferGeometry();
            for (const [name, a, w] of [['position', pos, 3], ['normal', nor, 3], ['paint', pa, 1], ['part', pt, 1], ['plate', pl, 3]]) g.setAttribute(name, new THREE.BufferAttribute(a, w));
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

    // ---------- the palette ----------
    // a paint is its colour, or { base, shade, dark, rim, hot, gloss, glow }: shade and dark default to the look's tint
    // of the base, rim is what the second light leaves on it (null for none), hot the highlight with gloss its size, and
    // glow true makes it a light
    function mixSheet(palette, look) {
      const tint = hex(look.tint || '#5a5f86'), deep = hex(look.deep || '#07080f'), fire = hex(look.rimC || '#ff8a4a'), tones = look.tones ?? 3;
      for (const [name, i] of Object.entries(paints)) {
        const p = typeof palette[name] === 'string' ? { base: palette[name] } : palette[name] || { base: '#ff00ff' };
        const b = hex(p.base), shade = p.shade ? hex(p.shade) : b.map((v, k) => v * tint[k] / 255), rows = [
          [...b, p.glow ? 0 : 255],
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
    //   fog             { color, from, to } fades far things into the air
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
      U.fog0.value = look.fog ? look.fog.from : 0; U.fog1.value = look.fog ? look.fog.to : 0; if (look.fog) set3(U.fogC, look.fog.color);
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

    return { renderer, canvas: renderer.domElement, faces, loft, soften, box, plate, ring, bar, model, render, lights, sheet: sheetOf, project, scaleAt, paints };
  }
  return { create };
});
