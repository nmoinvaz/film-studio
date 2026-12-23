// Cinema: a real-time three.js picture finished like film. The scene is drawn in linear HDR with multisampling, then
// contact shadow is worked out from its depth, the beams of chosen spotlights are marched through hazy air with
// their own shadow maps (so a hand in front of a light cuts a shaft), bright things bloom, and a lens and a
// filmic curve finish it.
//
//   const C = Cinema.create(THREE, renderer, W, H);
//   C.render(scene, camera, { beams: [{ light, k: 1 }], haze: 0.5, bloom: 0.08, exposure: 1, t });
//
// For motion blur, or a picture inside the picture, take it apart: gather(scene, camera, o, target) makes one HDR
// picture, expose(k, first) adds the last one gathered to the film, and finish(o) develops it. plate() makes a target
// to gather into. o.steps is how finely the beams are marched and o.seed moves their grain, so many short exposures
// come out smooth.
//
// beams takes up to three SpotLights that cast shadows, marched for air metres from the eye (9), and the first may
// throw a picture (its map). pull ([x, y] in 0..1, and pullK) smears the picture's edges toward a point, for
// something being drawn in. Drawn to the renderer's own canvas.
const Cinema = (function () {
  'use strict';
  const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const COMMON = `
    precision highp float; varying vec2 vUv; uniform mat4 iProj, iView; uniform sampler2D tDepth; uniform vec2 px; uniform float near, far;
    float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    vec3 viewAt(vec2 uv) { float z = texture2D(tDepth, uv).r; vec4 p = iProj * vec4(vec3(uv, z) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }`;
  const AO = COMMON + `
    uniform mat4 proj; uniform float radius;
    void main() {
      vec3 p = viewAt(vUv);
      if (-p.z > far * 0.9) { gl_FragColor = vec4(1.0); return; }
      vec3 r = viewAt(vUv + vec2(px.x, 0.0)) - p, l = p - viewAt(vUv - vec2(px.x, 0.0)), u = viewAt(vUv + vec2(0.0, px.y)) - p, d = p - viewAt(vUv - vec2(0.0, px.y));
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
      float a0 = ign(gl_FragCoord.xy) * 6.2831853, occ = 0.0;
      float rs = radius * proj[1][1] * 0.5 / -p.z;
      for (int i = 0; i < 20; i++) {
        float f = (float(i) + 0.5) / 20.0, a = a0 + float(i) * 2.3999632;
        vec2 o = vec2(cos(a), sin(a)) * f * rs * vec2(px.x / px.y, 1.0);
        vec3 v = viewAt(vUv + o) - p; float dd = dot(v, v);
        occ += max(0.0, dot(n, v) / sqrt(dd + 1e-5) - 0.08) * smoothstep(radius * radius * 1.6, 0.0, dd);
      }
      gl_FragColor = vec4(vec3(clamp(1.0 - occ / 20.0 * 2.6, 0.0, 1.0)), 1.0);
    }`;
  // light scattered toward the eye along each sight line, from each beam where its shadow map says it reaches
  const BEAMS = COMMON + `
    precision highp sampler2DShadow;
    uniform sampler2DShadow sh0, sh1, sh2; uniform sampler2D cookie; uniform float hasCookie; uniform mat4 sm[3]; uniform vec3 lp[3], ld[3], lc[3]; uniform vec2 cone[3]; uniform float lk[3]; uniform int n; uniform float t, haze, seed, air0; uniform int steps;
    float h31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
    float seen(int i, vec3 w) { vec4 c = sm[i] * vec4(w, 1.0); vec3 q = c.xyz / c.w; if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0 || q.z > 1.0) return 1.0;
      q.z -= 0.0015; return i == 0 ? texture(sh0, q) : i == 1 ? texture(sh1, q) : texture(sh2, q); }
    void main() {
      vec3 vp = viewAt(vUv); vec3 eye = (iView * vec4(0.0, 0.0, 0.0, 1.0)).xyz, end = (iView * vec4(vp, 1.0)).xyz;
      vec3 dir = end - eye; float L = min(length(dir), air0); dir = normalize(dir);
      vec3 sum = vec3(0.0); float j = fract(ign(gl_FragCoord.xy + 13.0) + seed); float ds = L / float(steps);
      for (int s = 0; s < 96; s++) { if (s >= steps) break;
        vec3 w = eye + dir * (float(s) + j) * ds;
        float air = 0.45 + 1.1 * vn(w * 2.3 + vec3(0.0, -t * 0.12, t * 0.07)) * vn(w * 5.1 + vec3(t * 0.1, 0.0, 0.0));
        for (int i = 0; i < n; i++) {
          vec3 v = w - lp[i]; float d2 = dot(v, v), d = sqrt(d2); float c = dot(v / d, ld[i]);
          float a = smoothstep(cone[i].x, cone[i].y, c); if (a <= 0.0) continue; vec3 tint = vec3(1.0);
          if (i == 0 && hasCookie > 0.5) { vec4 q = sm[0] * vec4(w, 1.0); tint = texture2D(cookie, q.xy / q.w).rgb; }
          float g = dot(dir, -v / d), phase = 0.55 + 0.75 * pow(max(0.0, g), 3.0) + 0.35 * pow(max(0.0, -g), 2.0);
          sum += tint * lc[i] * lk[i] * a * phase * air * seen(i, w) / (d2 + 0.03) * ds;
        }
      }
      gl_FragColor = vec4(sum * haze, 1.0);
    }`;
  // a blur that keeps to its own side of a depth edge
  const SOFT = COMMON + `
    uniform sampler2D tSrc; uniform vec2 dir;
    void main() { float z = -viewAt(vUv).z; vec3 s = vec3(0.0); float w = 0.0;
      for (int i = -4; i <= 4; i++) { vec2 uv = vUv + dir * float(i); float zi = -viewAt(uv).z, k = exp(-float(i * i) / 9.0) * exp(-abs(zi - z) / (0.03 * z + 0.02)); s += texture2D(tSrc, uv).rgb * k; w += k; }
      gl_FragColor = vec4(s / w, 1.0); }`;
  const MERGE = `precision highp float; varying vec2 vUv; uniform sampler2D tSrc, tAO, tBeam; uniform float ao;
    void main() { vec3 c = texture2D(tSrc, vUv).rgb; float l = dot(c, vec3(0.3, 0.6, 0.1));
      c *= mix(1.0, texture2D(tAO, vUv).r, ao * (1.0 - smoothstep(1.0, 3.0, l))); gl_FragColor = vec4(min(c + texture2D(tBeam, vUv).rgb, vec3(60.0)), 1.0); }`;
  const ADD = `precision highp float; varying vec2 vUv; uniform sampler2D tSrc; uniform float k; void main() { gl_FragColor = vec4(texture2D(tSrc, vUv).rgb * k, 1.0); }`;
  const DOWN = `precision highp float; varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 px; uniform float first;
    vec3 s(vec2 o) { vec3 c = texture2D(tSrc, vUv + o * px).rgb; return first > 0.5 ? c / (1.0 + max(c.r, max(c.g, c.b)) * 0.12) : c; }
    void main() { vec3 c = s(vec2(0)) * 0.125 + (s(vec2(-2, 2)) + s(vec2(2, 2)) + s(vec2(-2, -2)) + s(vec2(2, -2))) * 0.03125
      + (s(vec2(0, 2)) + s(vec2(-2, 0)) + s(vec2(2, 0)) + s(vec2(0, -2))) * 0.0625 + (s(vec2(-1, 1)) + s(vec2(1, 1)) + s(vec2(-1, -1)) + s(vec2(1, -1))) * 0.125; gl_FragColor = vec4(c, 1.0); }`;
  const UP = `precision highp float; varying vec2 vUv; uniform sampler2D tSrc, tLow; uniform vec2 px; uniform float k;
    void main() { vec3 c = vec3(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) c += texture2D(tLow, vUv + vec2(x, y) * px).rgb * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0) / 16.0;
      gl_FragColor = vec4(mix(texture2D(tSrc, vUv).rgb, c, k), 1.0); }`;
  const LAST = `precision highp float; varying vec2 vUv; uniform sampler2D tSrc, tBloom; uniform float exposure, bloom, vignette, aberration, pullK, sat, aspect, t; uniform vec2 pull;
    float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    vec3 film(vec3 c) { const mat3 A = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777), B = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
      c = A * c; c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081); return clamp(B * c, 0.0, 1.0); }
    vec3 at(vec2 uv) { return mix(texture2D(tSrc, uv).rgb, texture2D(tBloom, uv).rgb, bloom); }
    void main() {
      vec2 q = vUv - pull; float r = length(q * vec2(aspect, 1.0)); vec3 c = vec3(0.0);
      float ab = aberration + pullK * 0.006 * smoothstep(0.15, 0.9, r), sm = pullK * 0.035 * smoothstep(0.2, 1.0, r), j = h21(gl_FragCoord.xy);
      for (int i = 0; i < 8; i++) { float f = (float(i) + j) / 8.0, m = 1.0 - sm * f; c.r += at(pull + q * m * (1.0 + ab)).r; c.g += at(pull + q * m).g; c.b += at(pull + q * m * (1.0 - ab)).b; }
      c *= exposure / 8.0;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(vec3(0.0), mix(vec3(l), c, sat));
      vec2 v = (vUv - 0.5) * vec2(aspect, 1.0); c *= mix(1.0, smoothstep(1.25, 0.25, length(v)), vignette);
      c = pow(film(c), vec3(1.0 / 2.2)); gl_FragColor = vec4(c + (h21(gl_FragCoord.xy + 7.0) - 0.5) / 255.0, 1.0); }`;
  function create(THREE, renderer, W, H) {
    const HF = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    const main = new THREE.WebGLRenderTarget(W, H, { ...HF, depthBuffer: true, samples: 4 });
    main.depthTexture = new THREE.DepthTexture(W, H, THREE.FloatType);
    const w2 = W >> 1, h2 = H >> 1, rt = (w, h) => new THREE.WebGLRenderTarget(w, h, HF);
    const aoA = rt(w2, h2), aoB = rt(w2, h2), bA = rt(w2, h2), bB = rt(w2, h2), sum = rt(W, H), film = rt(W, H);
    const chain = []; for (let i = 0, w = w2, h = h2; i < 7; i++, w = Math.max(2, w >> 1), h = Math.max(2, h >> 1)) chain.push([rt(w, h), rt(w, h), w, h]);
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(); quad.frustumCulled = false; qs.add(quad);
    const mat = (f, u) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: f, uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false, toneMapped: false });
    const base = { iProj: new THREE.Matrix4(), iView: new THREE.Matrix4(), tDepth: main.depthTexture, px: new THREE.Vector2(1 / w2, 1 / h2), near: 0.1, far: 50 };
    const V3 = () => [0, 1, 2].map(() => new THREE.Vector3());
    const M = {
      ao: mat(AO, { ...base, proj: new THREE.Matrix4(), radius: 0.16 }),
      beams: mat(BEAMS, { ...base, sh0: null, sh1: null, sh2: null, sm: [0, 1, 2].map(() => new THREE.Matrix4()), lp: V3(), ld: V3(), lc: V3(), cone: [0, 1, 2].map(() => new THREE.Vector2()), lk: [0, 0, 0], n: 0, t: 0, haze: 0.5, cookie: null, hasCookie: 0, seed: 0, steps: 56, air0: 9 }),
      soft: mat(SOFT, { ...base, tSrc: null, dir: new THREE.Vector2() }),
      merge: mat(MERGE, { tSrc: main.texture, tAO: aoA.texture, tBeam: bA.texture, ao: 0.85 }),
      down: mat(DOWN, { tSrc: null, px: new THREE.Vector2(), first: 0 }),
      up: mat(UP, { tSrc: null, tLow: null, px: new THREE.Vector2(), k: 0.7 }),
      last: mat(LAST, { tSrc: sum.texture, tBloom: null, exposure: 1, bloom: 0.1, vignette: 0.6, aberration: 0.0006, pullK: 0, sat: 1.08, aspect: W / H, t: 0, pull: new THREE.Vector2(0.5, 0.5) }),
    };
    M.add = mat(ADD, { tSrc: sum.texture, k: 1 }); M.add.blending = THREE.CustomBlending; M.add.blendSrc = M.add.blendDst = THREE.OneFactor; M.add.transparent = true;
    const pass = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(qs, cam); };
    function gather(scene, camera, o = {}, to = sum) {
      renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
      renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera);
      for (const m of [M.ao, M.beams, M.soft]) { m.uniforms.iProj.value.copy(camera.projectionMatrixInverse); m.uniforms.iView.value.copy(camera.matrixWorld); m.uniforms.near.value = camera.near; m.uniforms.far.value = camera.far; }
      M.ao.uniforms.proj.value.copy(camera.projectionMatrix); M.ao.uniforms.radius.value = o.aoRadius ?? 0.16; pass(M.ao, aoA);
      const soften = (a, b) => { for (const [s, d, x, y] of [[a, b, 1.2 / w2, 0], [b, a, 0, 1.2 / h2]]) { M.soft.uniforms.tSrc.value = s.texture; M.soft.uniforms.dir.value.set(x, y); pass(M.soft, d); } };
      soften(aoA, aoB);
      const u = M.beams.uniforms, bs = (o.beams || []).filter(b => b.light.shadow.map).slice(0, 3); u.n.value = bs.length; u.t.value = o.t || 0; u.haze.value = o.haze ?? 0.5; u.steps.value = o.steps ?? 56; u.seed.value = o.seed ?? 0; u.air0.value = o.air ?? 9;
      const dt = i => { const m = (bs[i] || bs[0]).light.shadow.map; return m.depthTexture || m.texture; };
      if (bs.length) { u.cookie.value = bs[0].light.map; u.hasCookie.value = bs[0].light.map ? 1 : 0; u.sh0.value = dt(0); u.sh1.value = dt(1); u.sh2.value = dt(2); }
      bs.forEach((b, i) => { const L = b.light, p = L.getWorldPosition(new THREE.Vector3()), q = L.target.getWorldPosition(new THREE.Vector3());
        u.sm.value[i].copy(L.shadow.matrix); u.lp.value[i].copy(p); u.ld.value[i].copy(q.sub(p).normalize()); u.lc.value[i].set(L.color.r, L.color.g, L.color.b).multiplyScalar(L.intensity * 0.02);
        u.cone.value[i].set(Math.cos(L.angle), Math.cos(L.angle * (1 - L.penumbra))); u.lk.value[i] = b.k ?? 1; });
      pass(M.beams, bA); soften(bA, bB);
      M.merge.uniforms.ao.value = o.ao ?? 0.85; pass(M.merge, to);
    }
    function expose(k, first) { const auto = renderer.autoClear; renderer.autoClear = !!first; M.add.uniforms.k.value = k; pass(M.add, film); renderer.autoClear = auto; }
    const render = (scene, camera, o) => { gather(scene, camera, o); finish(o, sum); };
    function finish(o = {}, from = film) {
      let src = from, sw = W, sh = H;
      chain.forEach(([d, , w, h], i) => { M.down.uniforms.tSrc.value = src.texture; M.down.uniforms.px.value.set(1 / sw, 1 / sh); M.down.uniforms.first.value = i ? 0 : 1; pass(M.down, d); src = d; sw = w; sh = h; });
      let low = chain[chain.length - 1][0];
      for (let i = chain.length - 2; i >= 0; i--) { const lw = chain[i + 1]; M.up.uniforms.tSrc.value = chain[i][0].texture; M.up.uniforms.tLow.value = low.texture; M.up.uniforms.px.value.set(1 / lw[2], 1 / lw[3]); M.up.uniforms.k.value = o.spread ?? 0.72; pass(M.up, chain[i][1]); low = chain[i][1]; }
      const f = M.last.uniforms; f.tSrc.value = from.texture; f.tBloom.value = low.texture; f.exposure.value = o.exposure ?? 1; f.bloom.value = o.bloom ?? 0.1; f.vignette.value = o.vignette ?? 0.6; f.sat.value = o.sat ?? 1.08; f.pullK.value = o.pullK ?? 0; f.aberration.value = o.aberration ?? 0.0006;
      f.pull.value.set(...(o.pull || [0.5, 0.5])); f.t.value = o.t || 0; pass(M.last, null);
    }
    return { render, gather, expose, finish, target: main, plate: () => rt(W, H) };
  }
  return { create };
})();
