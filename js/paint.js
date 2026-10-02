// Paint: repaints a three.js render as an oil painting. A warm key on a dark ground, strokes that follow the forms,
// flecks of broken colour, dry-brush edges that flick into the dark, and detail held tight at the focus and loosened
// away from it. Needs three.js (r150 or later), so films that use it render with js/shoot.js.
//
//   const P = Paint.create(THREE, renderer, W, H);
//   P.addStrokes(scene);                                         // once, after the scene is built
//   P.render(scene, camera, { ...Paint.LOOKS.oil, focus, overlay });   // paints to the renderer's canvas
//
// It renders the scene (linear HDR) and its world positions, tone maps it, finds the structure tensor and blurs it,
// lays an anisotropic Kuwahara underpainting whose radius grows away from the focus, then brushstrokes over it.
// Each stroke is anchored to a point on a surface, so strokes travel with things as they move. A stroke takes its
// colour from the underpainting under its anchor and lies along the image's flow. LOOKS holds three treatments,
// oil, brushed and loose, from tight to loose, and raw shows the render unpainted.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Paint = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // three treatments, from tight to loose
  const LOOKS = {
    raw: { raw: 1 },
    oil: { rMin: 2.5, rMax: 7, minPx: 8, size: 0.75, ratio: 2.6, jitterV: 0.07, jitterH: 0.07, fleck: 0.025, dry: 0.25, keep: 0, shrink: 0.45, angle: 0.15, hardness: 9, sharp: 8 },
    brushed: { rMin: 3, rMax: 9, minPx: 8, size: 1.0, ratio: 3.0, jitterV: 0.1, jitterH: 0.13, fleck: 0.06, dry: 0.4, keep: 0.15, shrink: 0.5, angle: 0.25, hardness: 8, sharp: 8 },
    loose: { rMin: 4, rMax: 12, minPx: 11, size: 1.45, ratio: 3.4, jitterV: 0.14, jitterH: 0.22, fleck: 0.12, dry: 0.55, keep: 0.25, shrink: 0.6, angle: 0.4, hardness: 7, sharp: 7 },
  };

  const NOISE = `
    float h13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float vnoise(vec3 p) {
      vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(h13(i), h13(i + vec3(1, 0, 0)), f.x), mix(h13(i + vec3(0, 1, 0)), h13(i + vec3(1, 1, 0)), f.x), f.y),
                 mix(mix(h13(i + vec3(0, 0, 1)), h13(i + vec3(1, 0, 1)), f.x), mix(h13(i + vec3(0, 1, 1)), h13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
    }`;

  const VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

  // the structure tensor's flow, which is the direction along edges, and how strongly the image has one
  const FLOW = `
    vec2 flowOf(vec3 g, out float A) {
      float E = g.x, G = g.y, F = g.z;
      float root = sqrt(max(0.0, (E - G) * (E - G) + 4.0 * F * F));
      float l1 = 0.5 * (E + G + root), l2 = 0.5 * (E + G - root);
      A = (l1 + l2 > 1e-7) ? (l1 - l2) / (l1 + l2) : 0.0;
      vec2 v = vec2(l1 - E, -F);
      return length(v) > 1e-9 ? normalize(v) : vec2(0.0, 1.0);
    }`;

  // linear HDR to display, with exposure and a filmic shoulder
  const TONE = `
    uniform sampler2D tSrc; uniform float exposure; varying vec2 vUv;
    vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    void main() {
      vec3 c = aces(texture2D(tSrc, vUv).rgb * exposure);
      gl_FragColor = vec4(pow(c, vec3(1.0 / 2.2)), 1.0);
    }`;

  // the structure tensor from Sobel gradients, stored as (E, G, F) = (gx*gx, gy*gy, gx*gy)
  const TENSOR = `
    uniform sampler2D tSrc; uniform vec2 px; varying vec2 vUv;
    vec3 c(float x, float y) { return texture2D(tSrc, vUv + vec2(x, y) * px).rgb; }
    void main() {
      vec3 gx = (-c(-1., -1.) - 2. * c(-1., 0.) - c(-1., 1.) + c(1., -1.) + 2. * c(1., 0.) + c(1., 1.)) / 4.;
      vec3 gy = (-c(-1., -1.) - 2. * c(0., -1.) - c(1., -1.) + c(-1., 1.) + 2. * c(0., 1.) + c(1., 1.)) / 4.;
      gl_FragColor = vec4(dot(gx, gx), dot(gy, gy), dot(gx, gy), 1.0);
    }`;

  const BLUR = `
    uniform sampler2D tSrc; uniform vec2 dir; uniform float sigma; varying vec2 vUv;
    void main() {
      vec4 s = vec4(0.0); float w = 0.0;
      int r = int(ceil(2.5 * sigma));
      for (int i = -r; i <= r; i++) { float k = exp(-float(i * i) / (2.0 * sigma * sigma)); s += texture2D(tSrc, vUv + dir * float(i)) * k; w += k; }
      gl_FragColor = s / w;
    }`;

  // how far a point is from the focus, 0 at the focus and 1 well away from it, on screen and in depth
  const AWAY = `
    uniform float focusR;
    float awayFrom(vec2 uv, float depth, vec2 focusUv, float focusDepth, vec2 aspect) {
      float off = length((uv - focusUv) * aspect);
      float dz = abs(log2(max(depth, 0.01) / max(focusDepth, 0.01)));
      return clamp(smoothstep(0.11 * focusR, focusR, off) + smoothstep(0.15, 1.3, dz), 0.0, 1.0);
    }`;

  // Anisotropic Kuwahara with polynomial sector weights (Kyprianidis et al.), the underpainting
  const KUWAHARA = `
    uniform sampler2D tSrc; uniform sampler2D tTensor; uniform sampler2D tPos; uniform vec2 px; uniform vec2 aspect;
    uniform vec2 focusUv; uniform float focusDepth; uniform float rMin; uniform float rMax; uniform float hardness; uniform float sharp;
    varying vec2 vUv;
    ${FLOW}
    ${AWAY}
    void main() {
      float A; vec2 t = flowOf(texture2D(tTensor, vUv).xyz, A);
      float phi = -atan(t.y, t.x);
      float radius = mix(rMin, rMax, awayFrom(vUv, texture2D(tPos, vUv).w, focusUv, focusDepth, aspect));
      float a = radius * clamp(1.0 + A, 0.1, 2.0);
      float b = radius * clamp(1.0 / (1.0 + A), 0.1, 2.0);
      float cp = cos(phi), sp = sin(phi);
      mat2 SR = mat2(0.5 / a, 0.0, 0.0, 0.5 / b) * mat2(cp, sp, -sp, cp);
      int mx = int(sqrt(a * a * cp * cp + b * b * sp * sp));
      int my = int(sqrt(a * a * sp * sp + b * b * cp * cp));
      float zeta = 2.0 / radius;
      float zc = 0.58, szc = sin(zc);
      float eta = (zeta + cos(zc)) / (szc * szc);
      vec4 m[8]; vec3 s[8];
      for (int k = 0; k < 8; k++) { m[k] = vec4(0.0); s[k] = vec3(0.0); }
      for (int y = -my; y <= my; y++) for (int x = -mx; x <= mx; x++) {
        vec2 q = SR * vec2(float(x), float(y));
        if (dot(q, q) > 0.25) continue;
        vec3 c = clamp(texture2D(tSrc, vUv + vec2(float(x), float(y)) * px).rgb, 0.0, 1.0);
        float w[8]; float sum = 0.0, z, vxx, vyy;
        vxx = zeta - eta * q.x * q.x; vyy = zeta - eta * q.y * q.y;
        z = max(0.0, q.y + vxx); w[0] = z * z; sum += w[0];
        z = max(0.0, -q.x + vyy); w[2] = z * z; sum += w[2];
        z = max(0.0, -q.y + vxx); w[4] = z * z; sum += w[4];
        z = max(0.0, q.x + vyy); w[6] = z * z; sum += w[6];
        vec2 r = 0.70710678 * vec2(q.x - q.y, q.x + q.y);
        vxx = zeta - eta * r.x * r.x; vyy = zeta - eta * r.y * r.y;
        z = max(0.0, r.y + vxx); w[1] = z * z; sum += w[1];
        z = max(0.0, -r.x + vyy); w[3] = z * z; sum += w[3];
        z = max(0.0, -r.y + vxx); w[5] = z * z; sum += w[5];
        z = max(0.0, r.x + vyy); w[7] = z * z; sum += w[7];
        float gk = exp(-3.125 * dot(q, q)) / max(sum, 1e-6);
        for (int k = 0; k < 8; k++) { float wk = w[k] * gk; m[k] += vec4(c * wk, wk); s[k] += c * c * wk; }
      }
      vec4 o = vec4(0.0);
      for (int k = 0; k < 8; k++) {
        if (m[k].w <= 0.0) continue;
        vec3 mu = m[k].rgb / m[k].w;
        vec3 var = abs(s[k] / m[k].w - mu * mu);
        float wk = 1.0 / (1.0 + pow(hardness * 1000.0 * (var.r + var.g + var.b), 0.5 * sharp));
        o += vec4(mu * wk, wk);
      }
      gl_FragColor = vec4(o.w > 0.0 ? o.rgb / o.w : texture2D(tSrc, vUv).rgb, 1.0);
    }`;

  // A brushstroke for each anchor is a quad laid along the flow at the anchor's place on screen, sized in world units
  // so near things get bigger strokes, culled when its anchor is hidden behind something nearer.
  const STROKE_VERT = `
    attribute vec3 aPos; attribute vec3 aNrm; attribute vec4 aRnd; attribute float aSize; attribute float aCalm;
    uniform sampler2D tColor; uniform sampler2D tTensor; uniform sampler2D tPos;
    uniform vec2 res; uniform vec2 aspect; uniform float pxScale; uniform vec2 focusUv; uniform float focusDepth;
    uniform float size; uniform float ratio; uniform float jitterV; uniform float jitterH; uniform float fleck;
    uniform float keep; uniform float shrink; uniform float angle; uniform float minPx;
    varying vec2 vQ; varying vec3 vCol; varying vec4 vRnd; varying float vWid;
    #include <skinning_pars_vertex>
    ${FLOW}
    ${AWAY}
    ${NOISE}
    vec3 accent(float r) {
      if (r < 0.22) return vec3(0.31, 0.64, 0.65);
      if (r < 0.44) return vec3(0.89, 0.45, 0.36);
      if (r < 0.66) return vec3(0.85, 0.66, 0.27);
      if (r < 0.83) return vec3(0.95, 0.89, 0.63);
      return vec3(0.55, 0.62, 0.85);
    }
    void main() {
      vRnd = aRnd; vQ = position.xy;
      // an anchor on a skinned mesh moves with the bones that move the vertex it sits on
      vec4 ap = vec4(aPos, 1.0); vec3 an = aNrm;
      #ifdef USE_SKINNING
        mat4 bX = getBoneMatrix(skinIndex.x), bY = getBoneMatrix(skinIndex.y), bZ = getBoneMatrix(skinIndex.z), bW = getBoneMatrix(skinIndex.w);
        mat4 sm = bindMatrixInverse * (skinWeight.x * bX + skinWeight.y * bY + skinWeight.z * bZ + skinWeight.w * bW) * bindMatrix;
        ap = sm * ap; an = (sm * vec4(an, 0.0)).xyz;
      #endif
      vec4 wp = modelMatrix * ap;
      vec4 vp = viewMatrix * wp;
      vec4 cp = projectionMatrix * vp;
      vec2 ndc = cp.xy / cp.w, suv = ndc * 0.5 + 0.5;
      float depth = -vp.z;
      vec4 scene = texture2D(tPos, suv);
      vec3 wn = normalize(mat3(modelMatrix) * an);
      float facing = abs(dot(wn, normalize(cameraPosition - wp.xyz)));
      float away = awayFrom(suv, depth, focusUv, focusDepth, aspect);
      bool hidden = depth > scene.w * 1.015 + 0.002 || scene.w <= 0.0 || facing < 0.08 || cp.w <= 0.0
        || any(lessThan(suv, vec2(-0.05))) || any(greaterThan(suv, vec2(1.05))) || aRnd.z > mix(keep, 1.0, away);
      if (hidden) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      float A; vec2 t = flowOf(texture2D(tTensor, suv).xyz, A);
      // where the image has no grain to follow, strokes run across the surface, level with the floor
      vec3 across = cross(wn, vec3(0.0, 1.0, 0.0));
      if (length(across) < 0.2) across = vec3(1.0, 0.0, 0.0);
      vec4 cq = projectionMatrix * viewMatrix * vec4(wp.xyz + normalize(across) * 0.02, 1.0);
      vec2 sd = cq.xy / cq.w - ndc;
      sd = length(sd) > 1e-6 ? normalize(sd * res) : vec2(1.0, 0.0);
      float wob = (vnoise(wp.xyz * 3.0 + 5.0) - 0.5) * 1.2;
      sd = mat2(cos(wob), sin(wob), -sin(wob), cos(wob)) * sd;
      if (dot(sd, t) < 0.0) sd = -sd;
      t = normalize(mix(sd, t, smoothstep(0.08, 0.35, A)));
      float spin = (aRnd.x - 0.5) * 2.0 * angle;
      t = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * t;
      if (aRnd.y > 0.5) t = -t;
      float wid = aSize * size * mix(shrink, 1.0, away) * (0.75 + 0.5 * aRnd.w) / (depth * pxScale);
      // far off, strokes keep a smallest brush and fewer of them are laid, so the coverage stays the same
      if (wid < minPx) {
        if (fract(aRnd.y * 7.77 + aRnd.x * 3.1) > (wid * wid) / (minPx * minPx)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        wid = minPx;
      }
      wid = min(wid, 70.0 * res.y / 1080.0);
      vWid = wid * 1080.0 / res.y;
      float len = wid * ratio * (0.8 + 0.5 * fract(aRnd.w * 7.13));
      vec2 off = t * position.x * len * 0.5 + vec2(-t.y, t.x) * position.y * wid * 0.5;
      gl_Position = vec4((ndc + off / res * 2.0) * cp.w, cp.z, cp.w);
      // it takes the underpainting's colour at the anchor, a little lighter or darker, a little warmer or cooler
      vec3 c = texture2D(tColor, suv).rgb;
      float lum = dot(c, vec3(0.299, 0.587, 0.114));
      // neighbouring strokes share a mix of paint, so the variation comes in patches a few strokes across
      vec3 pp = aPos / (aSize * 5.0);
      float pv = mix(fract(aRnd.w * 31.7), vnoise(pp + 3.7), 0.7), ph = mix(fract(aRnd.x * 17.3), vnoise(pp + 11.3), 0.7);
      float calm = aCalm * (0.35 + 0.65 * away);
      c *= 1.0 + (pv - 0.5) * 2.6 * jitterV * calm;
      float y = dot(c, vec3(0.299, 0.587, 0.114)), i = dot(c, vec3(0.596, -0.274, -0.322)), q = dot(c, vec3(0.211, -0.523, 0.312));
      float h = (ph - 0.5) * 2.6 * jitterH * calm;
      vec2 iq = mat2(cos(h), sin(h), -sin(h), cos(h)) * vec2(i, q) * (1.0 + 0.4 * jitterH);
      c = vec3(y + 0.956 * iq.x + 0.621 * iq.y, y - 0.272 * iq.x - 0.647 * iq.y, y - 1.106 * iq.x + 1.703 * iq.y);
      // a few strokes are flecks of an accent colour at the value of what they sit on
      if (fract(aRnd.z * 13.37 + aRnd.x) < fleck * calm) {
        vec3 ac = accent(fract(aRnd.y * 5.31));
        float lit = smoothstep(0.05, 0.4, lum);
        ac = mix(vec3(0.2, 0.27, 0.42), ac, lit);
        c = mix(c, ac * (lum / max(dot(ac, vec3(0.299, 0.587, 0.114)), 0.04)), 0.75);
      }
      vCol = clamp(c, 0.0, 1.0);
    }`;

  const STROKE_FRAG = `
    uniform float dry; varying vec2 vQ; varying vec3 vCol; varying vec4 vRnd; varying float vWid;
    float h11(float x) { return fract(sin(x * 127.1 + 311.7) * 43758.5453); }
    float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h11(i), h11(i + 1.0), f); }
    void main() {
      float u = vQ.x * 0.5 + 0.5, v = vQ.y, s = vRnd.x * 97.0;
      // a rounded head, a body whose edges wobble, and a tail that thins
      float w = (0.72 + 0.28 * n1(u * 4.0 + s)) * smoothstep(0.0, 0.14, u) * (1.0 - 0.55 * smoothstep(0.55, 1.0, u));
      if (abs(v) > w) discard;
      // bristle streaks, with gaps opening toward the tail where the brush runs dry
      // small strokes are laid smooth, since bristles and dry gaps only read on a stroke big enough to show them
      float big = smoothstep(8.0, 22.0, vWid);
      float br = mix(0.5, 0.6 * n1(v * 7.0 + s) + 0.4 * n1(v * 19.0 + s * 1.7), big);
      if (br < dry * big * smoothstep(0.35, 1.0, u) - 0.05) discard;
      // the head carries the most paint, and a ridge of it builds along each edge
      float load = 1.04 - 0.1 * u;
      float ridge = 1.0 + 0.06 * smoothstep(0.6, 1.0, abs(v) / max(w, 1e-3));
      gl_FragColor = vec4(vCol * (0.8 + 0.4 * br) * load * ridge, 1.0);
    }`;

  // the finish adds a canvas weave, deep blue-brown blacks and a soft vignette
  const FINISH = `
    uniform sampler2D tSrc; uniform vec2 res; uniform vec2 aspect; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tSrc, vUv).rgb;
      vec2 p = vUv * res;
      c *= 0.985 + 0.03 * (sin(p.x * 1.9) * sin(p.y * 1.9) * 0.5 + 0.5);
      c = mix(vec3(0.05, 0.045, 0.06), vec3(1.0), c);
      c = pow(c, vec3(1.02, 1.0, 0.97));
      float vig = length((vUv - 0.5) * aspect * vec2(1.0, 1.1));
      c *= 1.0 - 0.45 * smoothstep(0.35, 0.95, vig);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`;

  const COPY = `uniform sampler2D tSrc; varying vec2 vUv; void main() { gl_FragColor = texture2D(tSrc, vUv); }`;

  const POS_VERT = `varying vec3 vW; varying float vD;
    #include <common>
    #include <morphtarget_pars_vertex>
    #include <skinning_pars_vertex>
    void main() {
      #include <begin_vertex>
      #include <morphtarget_vertex>
      #include <skinbase_vertex>
      #include <skinning_vertex>
      vec4 w = modelMatrix * vec4(transformed, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv;
    }`;
  const POS_FRAG = `varying vec3 vW; varying float vD; void main() { gl_FragColor = vec4(vW, vD); }`;

  const STROKE_LAYER = 5;

  function create(THREE, renderer, W, H) {
    const rt = (type, opts = {}) => new THREE.WebGLRenderTarget(W, H, { type, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...opts });
    const hdr = rt(THREE.HalfFloatType, { depthBuffer: true, samples: 4 });
    const pos = rt(THREE.FloatType, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const ldr = rt(THREE.HalfFloatType), ta = rt(THREE.HalfFloatType), tb = rt(THREE.HalfFloatType), kw = rt(THREE.HalfFloatType);
    const canvasRT = rt(THREE.HalfFloatType, { depthBuffer: true });
    const px = new THREE.Vector2(1 / W, 1 / H), aspect = new THREE.Vector2(W / H, 1), res = new THREE.Vector2(W, H);
    const mat = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
    const focusUv = { value: new THREE.Vector2(0.5, 0.5) }, focusDepth = { value: 1 }, focusR = { value: 0.45 };
    const M = {
      tone: mat(TONE, { tSrc: { value: hdr.texture }, exposure: { value: 1 } }),
      tensor: mat(TENSOR, { tSrc: { value: ldr.texture }, px: { value: px } }),
      blur: mat(BLUR, { tSrc: { value: null }, dir: { value: new THREE.Vector2() }, sigma: { value: 2.5 } }),
      kuwahara: mat(KUWAHARA, {
        tSrc: { value: ldr.texture }, tTensor: { value: ta.texture }, tPos: { value: pos.texture }, px: { value: px }, aspect: { value: aspect },
        focusUv, focusDepth, focusR, rMin: { value: 4 }, rMax: { value: 10 }, hardness: { value: 8 }, sharp: { value: 8 },
      }),
      copy: mat(COPY, { tSrc: { value: kw.texture } }),
      finish: mat(FINISH, { tSrc: { value: canvasRT.texture }, res: { value: res }, aspect: { value: aspect } }),
    };
    const strokeU = {
      tColor: { value: kw.texture }, tTensor: { value: ta.texture }, tPos: { value: pos.texture }, res: { value: res }, aspect: { value: aspect },
      pxScale: { value: 0.001 }, focusUv, focusDepth, focusR, size: { value: 1 }, ratio: { value: 3 }, jitterV: { value: 0.1 }, jitterH: { value: 0.2 },
      fleck: { value: 0.05 }, keep: { value: 0.4 }, shrink: { value: 0.5 }, angle: { value: 0.2 }, dry: { value: 0.4 }, minPx: { value: 6 },
    };
    const strokeMat = new THREE.ShaderMaterial({ vertexShader: STROKE_VERT, fragmentShader: STROKE_FRAG, uniforms: strokeU, depthTest: true, depthWrite: true });
    const posMat = new THREE.ShaderMaterial({ vertexShader: POS_VERT, fragmentShader: POS_FRAG, side: THREE.DoubleSide });
    // the scene's depth, pushed back a hair so strokes lying on a surface still pass, laid before the strokes so a far
    // stroke can't paint over something nearer that carries no strokes of its own
    const depthMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), M.tone);
    quad.frustumCulled = false;
    const qScene = new THREE.Scene(), qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    qScene.add(quad);
    const pass = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(qScene, qCam); };
    const V = new THREE.Vector3();

    // Scatters anchors over every mesh by area, about one per stroke width, and hangs the strokes on the mesh so
    // they share its transform. A mesh's userData.stroke sets its stroke width in metres, userData.calm (0 to 1) how much
    // its strokes vary in colour, and userData.noStrokes skips it.
    function addStrokes(scene, { stroke = 0.006, max = 80000, seed = 1 } = {}) {
      let s = seed;
      const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
      const meshes = [];
      scene.traverse(o => { if (o.isMesh && !o.userData.noStrokes && !o.userData.noPos && !o.userData.isStrokes) meshes.push(o); });
      const quadGeo = new THREE.PlaneGeometry(2, 2);
      let total = 0;
      for (const mesh of meshes) {
        const g = mesh.geometry, P = g.attributes.position, Nn = g.attributes.normal, idx = g.index;
        if (!P || !Nn) continue;
        const size = mesh.userData.stroke || stroke;
        const tri = idx ? idx.count / 3 : P.count / 3, areas = new Float32Array(tri);
        const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
        const vi = k => idx ? idx.getX(k) : k;
        let sum = 0;
        for (let t = 0; t < tri; t++) {
          a.fromBufferAttribute(P, vi(t * 3)); b.fromBufferAttribute(P, vi(t * 3 + 1)); c.fromBufferAttribute(P, vi(t * 3 + 2));
          sum += areas[t] = b.sub(a).cross(c.sub(a)).length() / 2;
        }
        const n = Math.min(max, Math.max(4, Math.round(sum / (size * 0.75) ** 2)));
        const aPos = new Float32Array(n * 3), aNrm = new Float32Array(n * 3), aRnd = new Float32Array(n * 4), aSize = new Float32Array(n), aCalm = new Float32Array(n);
        const calm = mesh.userData.calm ?? 1;
        const skinned = mesh.isSkinnedMesh, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
        const aSkinI = skinned ? new Float32Array(n * 4) : null, aSkinW = skinned ? new Float32Array(n * 4) : null;
        const cdf = new Float32Array(tri);
        let run = 0;
        for (let t = 0; t < tri; t++) cdf[t] = (run += areas[t]) / sum;
        const na = new THREE.Vector3(), nb = new THREE.Vector3(), nc = new THREE.Vector3();
        for (let k = 0; k < n; k++) {
          const r = rnd();
          let lo = 0, hi = tri - 1;
          while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] < r) lo = m + 1; else hi = m; }
          let u = rnd(), v = rnd();
          if (u + v > 1) { u = 1 - u; v = 1 - v; }
          const i0 = vi(lo * 3), i1 = vi(lo * 3 + 1), i2 = vi(lo * 3 + 2);
          a.fromBufferAttribute(P, i0); b.fromBufferAttribute(P, i1); c.fromBufferAttribute(P, i2);
          na.fromBufferAttribute(Nn, i0); nb.fromBufferAttribute(Nn, i1); nc.fromBufferAttribute(Nn, i2);
          const w0 = 1 - u - v;
          aPos[k * 3] = a.x * w0 + b.x * u + c.x * v; aPos[k * 3 + 1] = a.y * w0 + b.y * u + c.y * v; aPos[k * 3 + 2] = a.z * w0 + b.z * u + c.z * v;
          aNrm[k * 3] = na.x * w0 + nb.x * u + nc.x * v; aNrm[k * 3 + 1] = na.y * w0 + nb.y * u + nc.y * v; aNrm[k * 3 + 2] = na.z * w0 + nb.z * u + nc.z * v;
          aRnd[k * 4] = rnd(); aRnd[k * 4 + 1] = rnd(); aRnd[k * 4 + 2] = rnd(); aRnd[k * 4 + 3] = rnd();
          aSize[k] = size; aCalm[k] = calm;
          if (skinned) {
            const near = w0 >= u && w0 >= v ? i0 : u >= v ? i1 : i2;
            for (let j = 0; j < 4; j++) { aSkinI[k * 4 + j] = SI.getComponent(near, j); aSkinW[k * 4 + j] = SW.getComponent(near, j); }
          }
        }
        const ig = new THREE.InstancedBufferGeometry();
        ig.index = quadGeo.index; ig.attributes.position = quadGeo.attributes.position;
        ig.setAttribute('aPos', new THREE.InstancedBufferAttribute(aPos, 3));
        ig.setAttribute('aNrm', new THREE.InstancedBufferAttribute(aNrm, 3));
        ig.setAttribute('aRnd', new THREE.InstancedBufferAttribute(aRnd, 4));
        ig.setAttribute('aSize', new THREE.InstancedBufferAttribute(aSize, 1));
        ig.setAttribute('aCalm', new THREE.InstancedBufferAttribute(aCalm, 1));
        ig.instanceCount = n;
        let strokes;
        if (skinned) {
          ig.setAttribute('skinIndex', new THREE.InstancedBufferAttribute(aSkinI, 4));
          ig.setAttribute('skinWeight', new THREE.InstancedBufferAttribute(aSkinW, 4));
          strokes = new THREE.SkinnedMesh(ig, strokeMat);
          strokes.bind(mesh.skeleton, mesh.bindMatrix);
        } else strokes = new THREE.Mesh(ig, strokeMat);
        strokes.frustumCulled = false;
        strokes.layers.set(STROKE_LAYER);
        strokes.userData.isStrokes = true;
        mesh.add(strokes);
        total += n;
      }
      return total;
    }

    // look takes one of LOOKS, the focus point and how far round it stays in detail (focusR, a fraction of the frame
    // height), the exposure, and an overlay scene drawn over the painting
    function render(scene, camera, look) {
      const L = { ...LOOKS.brushed, ...look };
      const layers = camera.layers.mask;
      // the scene, then its world positions and view depth with points, sprites and glows hidden
      renderer.shadowMap.autoUpdate = true;
      renderer.setRenderTarget(hdr);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.shadowMap.autoUpdate = false;
      const hidden = [];
      scene.traverse(o => { if (o.visible && (o.isPoints || o.isSprite || o.userData.noPos)) { hidden.push(o); o.visible = false; } });
      const bg = scene.background; scene.background = null;
      scene.overrideMaterial = posMat;
      renderer.setRenderTarget(pos);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(scene, camera);
      scene.overrideMaterial = null; scene.background = bg;
      hidden.forEach(o => { o.visible = true; });

      M.tone.uniforms.exposure.value = L.exposure ?? 1;
      pass(M.tone, ldr);
      if (L.raw) {
        M.finish.uniforms.tSrc.value = ldr.texture;
      } else {
        pass(M.tensor, ta);
        M.blur.uniforms.sigma.value = 2.5 * H / 1080;
        M.blur.uniforms.tSrc.value = ta.texture; M.blur.uniforms.dir.value.set(px.x, 0); pass(M.blur, tb);
        M.blur.uniforms.tSrc.value = tb.texture; M.blur.uniforms.dir.value.set(0, px.y); pass(M.blur, ta);
        const f = L.focus || V.set(0, 0, 0);
        V.copy(f).project(camera);
        focusUv.value.set(V.x * 0.5 + 0.5, V.y * 0.5 + 0.5);
        focusDepth.value = camera.position.distanceTo(f);
        focusR.value = L.focusR || 0.45;
        const K = M.kuwahara.uniforms;
        const k = H / 1080;
        K.rMin.value = L.rMin * k; K.rMax.value = L.rMax * k; K.hardness.value = L.hardness; K.sharp.value = L.sharp;
        pass(M.kuwahara, kw);
        // the underpainting, then the strokes over it, nearest on top
        pass(M.copy, canvasRT);
        strokeU.pxScale.value = 2 * Math.tan(camera.fov * Math.PI / 360) / H;
        for (const k of ['size', 'ratio', 'jitterV', 'jitterH', 'fleck', 'keep', 'shrink', 'angle', 'dry']) strokeU[k].value = L[k];
        strokeU.minPx.value = (L.minPx || 6) * H / 1080;
        renderer.autoClear = false;
        renderer.setRenderTarget(canvasRT);
        renderer.clearDepth();
        scene.traverse(o => { if (o.visible && (o.isPoints || o.isSprite || o.userData.noPos)) { hidden.push(o); o.visible = false; } });
        scene.overrideMaterial = depthMat; scene.background = null;
        renderer.render(scene, camera);
        scene.overrideMaterial = null; scene.background = bg;
        hidden.forEach(o => { o.visible = true; });
        camera.layers.set(STROKE_LAYER);
        renderer.render(scene, camera);
        renderer.autoClear = true;
        camera.layers.mask = layers;
        M.finish.uniforms.tSrc.value = canvasRT.texture;
      }
      pass(M.finish, null);
      if (L.overlay) {
        renderer.autoClear = false;
        renderer.render(L.overlay, camera);
        renderer.autoClear = true;
      }
    }
    return { render, addStrokes, LOOKS };
  }

  return { create, LOOKS };
});
