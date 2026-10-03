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
    varying vec2 vQ; varying vec3 vCol; varying vec4 vRnd; varying float vWid; varying float vH;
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
      vRnd = aRnd; vQ = position.xy; vH = 0.0;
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
    uniform float dry; uniform float softBig; uniform float useH; uniform sampler2D tH; uniform vec2 resF;
    varying vec2 vQ; varying vec3 vCol; varying vec4 vRnd; varying float vWid; varying float vH;
    float h11(float x) { return fract(sin(x * 127.1 + 311.7) * 43758.5453); }
    float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h11(i), h11(i + 1.0), f); }
    void main() {
      // a stroke never paints over something nearer than the surface it started on
      if (useH > 0.5 && texture2D(tH, gl_FragCoord.xy / resF).r > vH + 2.5) discard;
      float u = vQ.x * 0.5 + 0.5, v = vQ.y, s = vRnd.x * 97.0;
      // a rounded head, a body whose edges wobble, and a tail that thins
      float w = (0.72 + 0.28 * n1(u * 4.0 + s)) * smoothstep(0.0, 0.14, u) * (1.0 - 0.55 * smoothstep(0.55, 1.0, u));
      if (abs(v) > w) discard;
      // bristle streaks, with gaps opening toward the tail where the brush runs dry
      // small strokes are laid smooth, since bristles and dry gaps only read on a stroke big enough to show them
      float big = smoothstep(8.0, 22.0, vWid) * (1.0 - softBig * 0.75 * smoothstep(30.0, 60.0, vWid));
      float br = mix(0.5, 0.6 * n1(v * 7.0 + s) + 0.4 * n1(v * 19.0 + s * 1.7), big);
      if (br < dry * big * smoothstep(0.35, 1.0, u) - 0.05) discard;
      // the head carries the most paint, and a ridge of it builds along each edge
      float load = 1.04 - 0.1 * u;
      float ridge = 1.0 + 0.06 * smoothstep(0.6, 1.0, abs(v) / max(w, 1e-3));
      gl_FragColor = vec4(vCol * (0.8 + 0.4 * br) * load * ridge, 1.0);
    }`;

  // the finish adds a canvas weave, deep blue-brown blacks and a soft vignette
  const FINISH = `
    uniform sampler2D tSrc; uniform vec2 res; uniform vec2 aspect; uniform float contrast; uniform float saturation; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tSrc, vUv).rgb;
      if (contrast != 1.0 || saturation != 1.0) {
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        c = mix(vec3(l), c, saturation);
        c = clamp(0.5 + (c - 0.5) * contrast, 0.0, 1.0);
      }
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
      finish: mat(FINISH, { tSrc: { value: canvasRT.texture }, res: { value: res }, aspect: { value: aspect }, contrast: { value: 1 }, saturation: { value: 1 } }),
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

  // ---------- flat: painting a drawn 2D frame ----------
  // Strokes for a flat frame sit on a jittered grid on the screen, re-laid for every drawing (`seed`), so the paint
  // boils a little from one drawing to the next as in painted animation. A mask, painted alongside the frame, keeps
  // strokes off what should stay smooth (skin): red 1 lays no strokes there.
  const FLAT_VERT = `
    attribute vec2 aUv; attribute vec4 aRnd;
    uniform sampler2D tColor; uniform sampler2D tTensor; uniform sampler2D tMask; uniform sampler2D tLoose; uniform float hasLoose;
    uniform vec2 res; uniform vec2 aspect; uniform vec2 focusUv; uniform float focusR; uniform vec2 cell; uniform float seed;
    uniform float size; uniform float ratio; uniform float jitterV; uniform float jitterH; uniform float fleck;
    uniform float shrink; uniform float angle; uniform float minPx; uniform float maskBlue; uniform float level; uniform float sizeK; uniform float layered;
    uniform sampler2D tH; uniform float useH; uniform float kpxF;
    varying vec2 vQ; varying vec3 vCol; varying vec4 vRnd; varying float vWid; varying float vH;
    ${FLOW}
    ${NOISE}
    float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    vec3 accent(float r) {
      if (r < 0.22) return vec3(0.31, 0.64, 0.65);
      if (r < 0.44) return vec3(0.89, 0.45, 0.36);
      if (r < 0.66) return vec3(0.85, 0.66, 0.27);
      if (r < 0.83) return vec3(0.95, 0.89, 0.63);
      return vec3(0.55, 0.62, 0.85);
    }
    // skin's broken colour by value: ochre and warm white in the light, red and rose at the turn, olive and teal in shadow
    vec3 skinAccent(float lum, float r) {
      if (lum > 0.55) return r < 0.5 ? vec3(0.93, 0.76, 0.44) : vec3(0.98, 0.9, 0.74);
      if (lum > 0.3) return r < 0.55 ? vec3(0.9, 0.4, 0.28) : vec3(0.86, 0.5, 0.46);
      return r < 0.5 ? vec3(0.5, 0.55, 0.32) : vec3(0.3, 0.52, 0.52);
    }
    void main() {
      vRnd = aRnd; vQ = position.xy; vH = 0.0;
      vec2 uv = aUv + (vec2(h21(aRnd.xy + seed), h21(aRnd.zw + seed * 1.7)) - 0.5) * cell;
      vec4 mk = texture2D(tMask, uv);
      float mask = maskBlue > 0.5 ? mk.b : mk.r;
      if ((maskBlue < 0.5 && mask > 0.5) || any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      if (hasLoose > 0.5 && texture2D(tLoose, uv).r < 0.03) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      float away = clamp(smoothstep(0.11 * focusR, focusR, length((uv - focusUv) * aspect)), 0.0, 1.0);
      // how strongly the object under the stroke is painted in planes
      float pl = 0.0;
      if (useH > 0.5) { vec4 hh = texture2D(tH, uv); vH = hh.r; pl = hh.b; }
      vec3 tg = texture2D(tTensor, uv).xyz;
      float detail = sqrt(max(tg.x + tg.y, 0.0)) * 12.0;
      float A; vec2 t = flowOf(texture2D(tTensor, uv).xyz, A);
      // where nothing in the picture sets a direction, broad strokes sweep the same way, bending slowly across the frame
      float wob = layered > 0.5 ? -0.55 + (vnoise(vec3(uv * 2.5, 4.0)) - 0.5) * 0.9 : (vnoise(vec3(uv * 9.0, 2.0)) - 0.5) * 1.2;
      vec2 sd = mat2(cos(wob), sin(wob), -sin(wob), cos(wob)) * vec2(1.0, 0.0);
      if (useH > 0.5 && layered > 0.5) {
        vec2 e = 2.0 / res;
        float h0 = texture2D(tH, uv).r, hx = texture2D(tH, uv + vec2(e.x, 0.0)).r - texture2D(tH, uv - vec2(e.x, 0.0)).r;
        float hy = texture2D(tH, uv + vec2(0.0, e.y)).r - texture2D(tH, uv - vec2(0.0, e.y)).r;
        vec2 gh = vec2(hx, hy) * 0.5 / (e.x * 0.5 * res.x / kpxF);
        float slope = length(gh);
        // on a form painted in planes even a gentle plane sets its strokes' way, so each plane is laid in one direction
        if (pl > 0.0) { float s0 = mix(0.08, 0.03, pl); if (slope > s0 && slope < 6.0) sd = normalize(mix(sd, normalize(vec2(-gh.y, gh.x)), smoothstep(s0, mix(0.4, 0.1, pl), slope))); }
        else if (slope > 0.08 && slope < 6.0) sd = normalize(mix(sd, normalize(vec2(-gh.y, gh.x)), smoothstep(0.08, 0.4, slope)));
      }
      if (dot(sd, t) < 0.0) sd = -sd;
      // in layered painting only a clear edge turns a stroke off the sweep
      t = normalize(mix(sd, t, layered > 0.5 ? smoothstep(0.25, 0.6, A) * smoothstep(0.2, 0.6, detail) : smoothstep(0.08, 0.35, A)));
      float spin = (h21(aRnd.yx + seed * 3.1) - 0.5) * 2.0 * angle * (layered > 0.5 && level < 0.5 ? 0.4 : 1.0);
      if (pl > 0.0) spin *= 1.0 - 0.5 * pl;
      t = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * t;
      // how loose the paint is here: tight on the background's far planes, broad and broken on cloth
      float loose = hasLoose > 0.5 ? texture2D(tLoose, uv).r : 0.5;
      // coarse to fine: broad strokes only on loose masses; small ones only where there is detail or near the focus
      if (layered > 0.5) {
        bool keep = level < 0.5 ? loose > 0.3 && detail < 1.2
                  : level < 1.5 ? loose > 0.15 && (detail > 0.3 || (loose < 0.6 && (pl < 0.5 || fract(aRnd.z * 3.17 + aRnd.y) < 0.4)) || fract(aRnd.z * 7.31 + aRnd.w) < 0.05)
                  : detail > 0.7 || (away < 0.25 && loose < 0.6 && pl < 0.5) || loose < 0.3;
        if (!keep) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      }
      // 0.5 is neutral: tighter and calmer below it, broader and more broken above
      float lk = loose < 0.5 ? mix(0.65, 1.0, loose * 2.0) : mix(1.0, 2.1, loose * 2.0 - 1.0);
      float spread = mix(0.5, 1.4, clamp(loose * 2.0 - 1.0, 0.0, 1.0));
      // a form painted in planes keeps broad strokes even at the focus, laid as flat dabs
      float wid = size * 12.0 * (layered > 0.5 ? sizeK * mix(0.8, 1.2, loose) : lk) * mix(shrink, 1.0, away) * (1.0 - spread * 0.5 + spread * aRnd.w) * res.y / 1080.0;
      if (pl > 0.0) wid *= mix(mix(shrink, 1.0, 0.8 * pl), 1.0, away) / mix(shrink, 1.0, away);
      if (layered > 0.5 && level < 0.5) wid *= exp((fract(aRnd.w * 13.7 + aRnd.y) - 0.45) * 2.0 * smoothstep(0.5, 0.8, loose));
      wid = max(wid, minPx);
      vWid = wid * 1080.0 / res.y;
      float rt = layered > 0.5 && level < 0.5 ? mix(ratio, 1.5, smoothstep(0.6, 0.9, loose) * (1.0 - smoothstep(0.85, 1.0, loose))) : ratio;
      float len = wid * rt * (0.8 + 0.5 * fract(aRnd.w * 7.13));
      vec2 off = t * position.x * len * 0.5 + vec2(-t.y, t.x) * position.y * wid * 0.5;
      gl_Position = vec4(uv * 2.0 - 1.0 + off / res * 2.0, 0.0, 1.0);
      vec3 c = texture2D(tColor, uv).rgb;
      float lum = dot(c, vec3(0.299, 0.587, 0.114));
      vec3 pp = vec3(uv * mix(40.0, 11.0, clamp(loose * 2.0 - 1.0, 0.0, 1.0)), 1.0);
      float pv = mix(fract(aRnd.w * 31.7), vnoise(pp + 3.7), 0.7), ph = mix(fract(aRnd.x * 17.3), vnoise(pp + 11.3), 0.7);
      float calm = (0.35 + 0.65 * away) * mix(0.6, 1.3, loose) * (layered > 0.5 && level < 0.5 ? 0.55 : 1.0);
      // and its strokes vary in value and hue at the focus as much as anywhere
      if (pl > 0.0) calm = mix(calm, max(calm, 0.6), pl);
      float skinK = maskBlue > 0.5 ? mk.b : 0.0;
      c *= 1.0 + (pv - 0.5) * 2.6 * jitterV * calm * (1.0 + 0.6 * skinK);
      float y = dot(c, vec3(0.299, 0.587, 0.114)), i = dot(c, vec3(0.596, -0.274, -0.322)), q = dot(c, vec3(0.211, -0.523, 0.312));
      float h = (ph - 0.5) * 2.6 * jitterH * calm * (1.0 + 1.6 * skinK);
      vec2 iq = mat2(cos(h), sin(h), -sin(h), cos(h)) * vec2(i, q) * (1.0 + 0.4 * jitterH);
      c = vec3(y + 0.956 * iq.x + 0.621 * iq.y, y - 0.272 * iq.x - 0.647 * iq.y, y - 1.106 * iq.x + 1.703 * iq.y);
      // loose paint (cloth) breaks into slabs of accent colour far more often than calm paint
      float slabs = loose > 0.5 ? mix(1.0, 3.0, loose * 2.0 - 1.0) : 1.0;
      float fr = fract(aRnd.z * 13.37 + aRnd.x);
      if (pl > 0.0 && skinK > 0.5 && fr < 0.12 * pl) {
        // skin painted in planes breaks into strokes of its own colours, each at the value of what it sits on
        vec3 ac = skinAccent(lum, fract(aRnd.y * 5.31));
        c = mix(c, ac * (lum / max(dot(ac, vec3(0.299, 0.587, 0.114)), 0.04)), 0.35);
      } else if (fr < fleck * calm * slabs) {
        vec3 ac = accent(fract(aRnd.y * 5.31));
        ac = mix(vec3(0.2, 0.27, 0.42), ac, smoothstep(0.05, 0.4, lum));
        // accents keep the value of what they sit on and only lean toward their colour, so they read as broken colour,
        // not confetti
        vec3 tinted = ac * (lum / max(dot(ac, vec3(0.299, 0.587, 0.114)), 0.04));
        c = mix(c, mix(vec3(dot(tinted, vec3(0.333))), tinted, 0.7), 0.45);
      }
      vCol = clamp(c, 0.0, 1.0);
    }`;

  // ---------- lit: lighting a drawn frame from simple solids ----------
  // A drawn frame comes as an albedo canvas (flat colours and textures) and a data canvas whose red is an object's
  // number (1 to 254, 0 the background, 255 lit by nothing), green its shine and blue 1 where no strokes go (skin).
  // Each object also lists solids in the picture (capsules, a sphere when both ends meet), in centimetres, x right,
  // y down, z toward us. The surface of an object is the smooth union of its solids, clipped to where the drawing puts
  // that object, so drawn outlines keep their detail and light falls on round forms.
  const PRIM_MAX = 384;
  const HEIGHT_FRAG = `
    uniform sampler2D tData; uniform sampler2D tPrims; uniform float count; uniform vec2 res; uniform vec2 camC; uniform float kpx;
    varying vec2 vUv;
    vec4 prim(float i, float j) { return texture2D(tPrims, vec2((i * 4.0 + j + 0.5) / ${PRIM_MAX * 4}.0, 0.5)); }
    void main() {
      float id = floor(texture2D(tData, vUv).r * 255.0 + 0.5);
      vec2 p = camC + (vec2(vUv.x, 1.0 - vUv.y) * res - res * 0.5) / kpx;
      float h = -1e5, base = -1e5, pl = 0.0, hf = 1e5, kf = 1.0, grp = -1.0, ins = -1e5;
      if (id > 0.5 && id < 254.5) {
        for (int i = 0; i < ${PRIM_MAX}; i++) {
          if (float(i) >= count) break;
          vec4 a = prim(float(i), 0.0), b = prim(float(i), 1.0), c = prim(float(i), 2.0), e = prim(float(i), 3.0);
          if (abs(b.w - id) > 0.5) continue;
          // an object is painted in planes as strongly as the strongest of its solids asks
          pl = max(pl, c.y);
          vec2 ab = a.zw - a.xy; float t = clamp(dot(p - a.xy, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
          float r = mix(b.x, b.y, t), d = length(p - (a.xy + ab * t));
          // a flat solid (radius 0) sets a level; a round one rises as a dome over its radius and carries on down at
          // the slope it reached at its edge, so solids blend into one another without rings or cliffs
          if (r < 1e-4) { base = max(base, b.z); continue; }
          float k = c.x;
          // A group of facets is planes cut into one solid, as a sculptor blocks in a head: where they overlap the
          // lowest wins, so neighbouring planes meet in a crease softened over k. Past its footprint a facet rises
          // away so it leaves the rest of the solid to the others. Each group, listed one after another, falls away
          // past all its footprints and joins the object's other solids as a round one does.
          if (e.x > 0.5) {
            if (abs(e.y - grp) > 0.5 && hf < 1e4) {
              float hg = hf - 4.0 * max(-ins, 0.0), q = max(kf - abs(h - hg), 0.0) / kf;
              h = max(h, hg) + q * q * kf * 0.25; hf = 1e5; ins = -1e5;
            }
            grp = e.y; ins = max(ins, r - d);
            float fi = b.z + dot(p - a.xy, c.zw) + 2.0 * max(d - r, 0.0), qf = max(k - abs(hf - fi), 0.0) / k;
            hf = min(hf, fi) - qf * qf * k * 0.25; kf = k;
            continue;
          }
          float u = d / r, hi = u < 1.0 ? b.z + r * (1.0 - u * u) : b.z - 2.0 * (d - r);
          float q = max(k - abs(h - hi), 0.0) / k;
          h = max(h, hi) + q * q * k * 0.25;
        }
      }
      // the faceted solid joins the object's round ones
      if (hf < 1e4) { float hg = hf - 4.0 * max(-ins, 0.0), q = max(kf - abs(h - hg), 0.0) / kf; h = max(h, hg) + q * q * kf * 0.25; }
      if (base > -1e4) h = max(h, base);
      if (h < -1e4) h = 0.0;
      gl_FragColor = vec4(h, id, pl, 1.0);
    }`;
  const LIGHT_FRAG = `
    uniform sampler2D tAlb; uniform sampler2D tData; uniform sampler2D tH; uniform vec2 res; uniform vec2 camC; uniform float kpx; uniform vec2 px;
    uniform vec3 lampPos; uniform vec3 lampCol; uniform float lampRange; uniform vec3 moonDir; uniform vec3 moonCol;
    uniform vec3 ambUp; uniform vec3 ambDown; uniform float shadowLen; uniform float exposure; uniform float debug; uniform vec3 fillDir; uniform vec3 fillCol; uniform float warmEdge; uniform float shadowFade; uniform float loseEdges; uniform float coolShadow;
    uniform vec3 xPos[3]; uniform vec3 xCol[3]; uniform float xRange[3];
    varying vec2 vUv;
    vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
    float hAt(vec2 uv) { return texture2D(tH, uv).r; }
    #ifdef PLANES
    uniform float steps; uniform float stepSoft; uniform float skinRamp; uniform float skinLift;
    ${NOISE}
    // light on an object painted in planes steps into a few flat values, their edges soft or hard by stepSoft
    float stair(float x) { float s = clamp(x, 0.0, 1.0) * steps, f = floor(s); return clamp((f + smoothstep(0.5 - stepSoft, 0.5 + stepSoft, s - f)) / steps, 0.0, 1.0); }
    // Skin as a painter keys it: its values spread wide about the middle, the colour strongest in the middle values,
    // leaning red into the shadow and yellow into the light, and paling to a warm white at the top. Each colour keeps
    // its own hue, so lips and ears stay redder than the cheek.
    vec3 skinKey(vec3 c) {
      float y = dot(c, vec3(0.299, 0.587, 0.114)), i = dot(c, vec3(0.596, -0.274, -0.322)), q = dot(c, vec3(0.211, -0.523, 0.312));
      float y2 = clamp(y < 0.6 ? 0.78 * y : 0.468 + 1.8 * (y - 0.6), 0.04, 0.97);
      float k = (1.0 + 0.3 * exp(-pow((y2 - 0.5) / 0.22, 2.0)) - 0.45 * smoothstep(0.72, 1.0, y2)) * mix(0.55, 1.0, smoothstep(0.04, 0.25, y2));
      float h = (0.45 - y2) * 0.3;
      vec2 iq = mat2(cos(h), sin(h), -sin(h), cos(h)) * vec2(i, q) * k;
      return clamp(vec3(y2 + 0.956 * iq.x + 0.621 * iq.y, y2 - 0.272 * iq.x - 0.647 * iq.y, y2 - 1.106 * iq.x + 1.703 * iq.y), 0.0, 1.0);
    }
    #endif
    void main() {
      vec3 alb = texture2D(tAlb, vUv).rgb; vec4 d = texture2D(tData, vUv);
      float id = floor(d.r * 255.0 + 0.5);
      if (id > 254.5) { gl_FragColor = vec4(alb, 1.0); return; }
      vec2 sp = vec2(vUv.x, 1.0 - vUv.y) * res;
      vec3 P = vec3(camC + (sp - res * 0.5) / kpx, hAt(vUv));
      // the surface's slope from the heights either side, only across pixels of the same object
      float c = P.z, step = 2.0;
      vec2 ox = vec2(px.x * step, 0.0), oy = vec2(0.0, px.y * step);
      vec4 hr = texture2D(tH, vUv + ox), hl = texture2D(tH, vUv - ox), hu = texture2D(tH, vUv + oy), hd = texture2D(tH, vUv - oy);
      float gx = 0.0, gy = 0.0, wx = 0.0, wy = 0.0;
      if (abs(hr.g - id) < 0.5) { gx += hr.r - c; wx += 1.0; } if (abs(hl.g - id) < 0.5) { gx += c - hl.r; wx += 1.0; }
      if (abs(hu.g - id) < 0.5) { gy += c - hu.r; wy += 1.0; } if (abs(hd.g - id) < 0.5) { gy += hd.r - c; wy += 1.0; }
      gx = wx > 0.0 ? gx / wx * kpx / step : 0.0; gy = wy > 0.0 ? gy / wy * kpx / step : 0.0;
      vec3 n = normalize(vec3(-clamp(gx, -6.0, 6.0), -clamp(gy, -6.0, 6.0), 1.0));
      vec3 a = lin(alb);
      // the lamp: wrapped diffuse light falling off with distance, and its shadow cast across the heights
      vec3 L = lampPos - P; float dist = length(L); vec3 l = L / dist;
      float diff = clamp((dot(n, l) + 0.25) / 1.25, 0.0, 1.0);
      #ifdef PLANES
      // An object painted in planes takes its light in steps, their edges wobbling a little as a brush's would, and its
      // lit planes are pushed up into a light family, as a painter separates the light from the rest.
      float pl = texture2D(tH, vUv).b, diff0 = diff, wob = 0.0;
      if (pl > 0.0) { wob = (vnoise(vec3(P.xy * 0.45, 1.3)) - 0.5) * 0.14; diff = mix(diff, stair(diff + wob), pl); diff *= 1.0 + skinLift * pl * d.b * smoothstep(0.7, 0.95, diff); }
      #endif
      float att = 1.0 / (1.0 + pow(dist / lampRange, 2.0));
      vec2 lsp = (lampPos.xy - camC) * kpx + res * 0.5, toL = lsp - sp; float span = length(toL);
      float shadow = 1.0;
      if (id > 0.5 && span > 1.0) {
        // march toward the lamp over the heights; only other objects cast shadows, an object's own round form
        // already shades it. The steps are jittered per pixel so their spacing shows as grain, not bands.
        float maxPx = min(span, shadowLen * kpx), jit = fract(sin(dot(sp, vec2(12.9898, 78.233))) * 43758.5453);
        for (int i = 0; i < 48; i++) {
          float s = maxPx * (float(i) + jit) / 48.0;
          vec2 q = sp + toL / span * s;
          vec4 hs = texture2D(tH, vec2(q.x / res.x, 1.0 - q.y / res.y));
          if (abs(hs.g - id) < 0.5 || hs.g < 0.5) continue;
          float hr2 = P.z + (lampPos.z - P.z) * s / span, gap = max(hs.r - P.z, 0.0);
          float occ = clamp((hs.r - hr2 - 0.5) / (1.5 + s / kpx * 0.25), 0.0, 1.0) * exp(-gap / shadowFade);
          shadow = min(shadow, 1.0 - occ);
        }
      }
      // views for checking the lighting and for guiding other tools: 1 height bands, 2 normals, 3 shadow, 4 each
      // object in its own flat colour, 5 depth toward the viewer (near is light)
      if (debug > 0.5) {
        if (debug < 1.5) gl_FragColor = vec4(vec3(fract(P.z / 4.0)), 1.0);
        else if (debug < 2.5) gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);
        else if (debug < 3.5) gl_FragColor = vec4(vec3(shadow), 1.0);
        else if (debug < 4.5) gl_FragColor = vec4(fract(vec3(id * 0.6180339, id * 0.3819660, id * 0.7548776)), 1.0);
        else gl_FragColor = vec4(vec3(clamp((P.z + 60.0) / 95.0, 0.0, 1.0)), 1.0);
        return;
      }
      vec3 col = a * lampCol * diff * att * mix(0.25, 1.0, shadow);
      // skin lets the light through: a red glow along the edge where it turns into shadow
      float nl = dot(n, l), band = smoothstep(-0.35, 0.1, nl) * (1.0 - smoothstep(0.1, 0.55, nl));
      #ifdef PLANES
      // painted in planes, the glow narrows to a seam of red where the light's first step meets the shadow
      if (pl > 0.0) { float tq = 0.5 / steps, x = diff0 + wob; band = mix(band, smoothstep(tq - 0.09, tq, x) * (1.0 - smoothstep(tq + 0.03, tq + 0.15, x)), pl); }
      #endif
      col += a * lampCol * att * mix(0.4, 1.0, shadow) * vec3(0.95, 0.32, 0.16) * band * d.b * warmEdge;
      #ifdef PLANES
      vec3 lampPart = col;
      #endif
      // the moon from the window, a cool rim, and the room's dim light from above and below
      col += a * moonCol * max(dot(n, normalize(moonDir)), 0.0);
      // more lamps, lit the same way but casting no shadows
      for (int i = 0; i < 3; i++) {
        vec3 Lx = xPos[i] - P; float dx = length(Lx); vec3 lx = Lx / max(dx, 1e-3);
        float ax = 1.0 / (1.0 + pow(dx / max(xRange[i], 1e-3), 2.0));
        #ifdef PLANES
        float dl = clamp((dot(n, lx) + 0.25) / 1.25, 0.0, 1.0);
        col += a * xCol[i] * mix(dl, stair(dl + wob), pl) * ax;
        #else
        col += a * xCol[i] * clamp((dot(n, lx) + 0.25) / 1.25, 0.0, 1.0) * ax;
        #endif
      }
      // a soft fill from the camera's side, wrapped broadly round the forms
      #ifdef PLANES
      float fw = clamp((dot(n, normalize(fillDir)) + 0.6) / 1.6, 0.0, 1.0);
      col += a * fillCol * mix(fw, stair(fw + wob), pl);
      #else
      col += a * fillCol * clamp((dot(n, normalize(fillDir)) + 0.6) / 1.6, 0.0, 1.0);
      #endif
      col += a * mix(ambDown, ambUp, n.y * -0.5 + 0.5);
      // shine: skin and metal catch the lamp
      float lit = diff * att * mix(0.25, 1.0, shadow);
      #ifdef PLANES
      col *= mix(vec3(1.0), vec3(0.96, 0.84, 0.86), (1.0 - smoothstep(0.0, 0.5, lit)) * d.b * 0.7 * (1.0 - pl));
      if (pl > 0.0) {
        // Skin painted in planes breaks its colour by value: yellow ochre in the light, red at the turn, a warm red-brown
        // half-shadow broken by patches of olive or teal, and the shadow sunk toward the dark ground. The warm turn and the ochre
        // light come only as strongly as the lamp is the light there.
        float v = diff * mix(0.25, 1.0, shadow), sk = d.b * pl;
        float share = clamp(dot(lampPart, vec3(0.3, 0.59, 0.11)) / max(dot(col, vec3(0.3, 0.59, 0.11)), 1e-5), 0.0, 1.0);
        float pz = vnoise(vec3(n.xy * 2.2 + P.xy * 0.07, 7.0));
        vec3 cool = mix(vec3(1.06, 0.88, 0.82), mix(vec3(0.86, 0.97, 0.8), vec3(0.8, 0.94, 0.97), smoothstep(0.8, 0.9, pz)), smoothstep(0.68, 0.76, pz));
        vec3 tint = mix(cool, mix(vec3(1.0), vec3(1.14, 0.86, 0.72), share), smoothstep(0.18, 0.42, v));
        tint = mix(tint, mix(vec3(1.0), vec3(1.06, 0.99, 0.8), share), smoothstep(0.75, 0.95, v));
        col *= mix(vec3(1.0), tint * mix(0.8, 1.0, smoothstep(0.04, 0.3, v)), sk);
      }
      #else
      col *= mix(vec3(1.0), vec3(0.96, 0.84, 0.86), (1.0 - smoothstep(0.0, 0.5, lit)) * d.b * 0.7);
      #endif
      float coreS = 1.0 - smoothstep(0.0, 0.45, lit), halfL = smoothstep(0.15, 0.45, lit) * (1.0 - smoothstep(0.45, 0.8, lit));
      vec3 coolT = mix(vec3(0.7, 0.9, 0.78), vec3(0.62, 0.86, 0.92), fract(sin(dot(floor(P.xy / 9.0), vec2(12.9, 78.2))) * 43758.5));
      col *= mix(vec3(1.0), coolT, coreS * (1.0 - d.b) * coolShadow);
      col *= mix(vec3(1.0), vec3(1.08, 0.98, 0.78), halfL * (1.0 - d.b) * coolShadow * 0.6);
      float rim = 1.0 - clamp(n.z, 0.0, 1.0);
      col *= 1.0 - loseEdges * rim * rim * (1.0 - smoothstep(0.0, 0.35, lit));
      vec3 hv = normalize(l + vec3(0.0, 0.0, 1.0));
      #ifdef PLANES
      // skin painted in planes has no shine, and is keyed as a painter keys it
      col += lampCol * att * shadow * d.g * pow(max(dot(n, hv), 0.0), 28.0) * 0.6 * (1.0 - pl);
      col *= exposure;
      col = col / (1.0 + col * 0.35);
      vec3 outC = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
      if (pl > 0.0) outC = mix(outC, skinKey(outC), d.b * pl * skinRamp);
      gl_FragColor = vec4(outC, 1.0);
      #else
      col += lampCol * att * shadow * d.g * pow(max(dot(n, hv), 0.0), 28.0) * 0.6;
      col *= exposure;
      col = col / (1.0 + col * 0.35);
      gl_FragColor = vec4(pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
      #endif
    }`;

  // Paint a 2D canvas: P = Paint.flat(THREE, renderer, W, H); P.render(canvas, mask, { ...LOOKS.oil, focus: [x, y] in
  // pixels, focusR, seed }). The painting lands on the renderer's canvas. With look.lit = { prims, cam, k, lamp, moon,
  // ambient } the canvas is an albedo and the mask a data canvas, and the frame is lit from solids first (see above).
  function flat(THREE, renderer, W, H) {
    const rt = (opts = {}) => new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...opts });
    const ldr = rt(), ta = rt(), tb = rt(), kw = rt(), canvasRT = rt();
    const px = new THREE.Vector2(1 / W, 1 / H), aspect = new THREE.Vector2(W / H, 1), res = new THREE.Vector2(W, H);
    const pos = new THREE.DataTexture(new Float32Array([0, 0, 0, 1]), 1, 1, THREE.RGBAFormat, THREE.FloatType); pos.needsUpdate = true;
    const src = new THREE.CanvasTexture(document.createElement('canvas')), maskTex = new THREE.CanvasTexture(document.createElement('canvas'));
    src.colorSpace = THREE.NoColorSpace; src.flipY = true;
    const mat = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
    const focusUv = { value: new THREE.Vector2(0.5, 0.5) }, focusDepth = { value: 1 }, focusR = { value: 0.45 };
    const M = {
      copyIn: mat(COPY, { tSrc: { value: src } }),
      tensor: mat(TENSOR, { tSrc: { value: ldr.texture }, px: { value: px } }),
      blur: mat(BLUR, { tSrc: { value: null }, dir: { value: new THREE.Vector2() }, sigma: { value: 2.5 } }),
      kuwahara: mat(KUWAHARA, { tSrc: { value: ldr.texture }, tTensor: { value: ta.texture }, tPos: { value: pos }, px: { value: px }, aspect: { value: aspect },
        focusUv, focusDepth, focusR, rMin: { value: 3 }, rMax: { value: 8 }, hardness: { value: 8 }, sharp: { value: 8 } }),
      copy: mat(COPY, { tSrc: { value: kw.texture } }),
      finish: mat(FINISH, { tSrc: { value: canvasRT.texture }, res: { value: res }, aspect: { value: aspect }, contrast: { value: 1 }, saturation: { value: 1 } }),
    };
    // Strokes in layers from coarse to fine, as a painter works: broad strokes on a coarse grid over the big masses,
    // medium ones over the forms, and small ones only where the picture has detail or near the focus. Each layer's
    // strokes sit on its own grid, each with its own random numbers, laid in a random order.
    const strokeU = {
      tColor: { value: kw.texture }, tTensor: { value: ta.texture }, tMask: { value: maskTex }, res: { value: res }, aspect: { value: aspect },
      focusUv, focusR, seed: { value: 0 },
      size: { value: 1 }, ratio: { value: 3 }, jitterV: { value: 0.1 }, jitterH: { value: 0.2 }, fleck: { value: 0.05 }, shrink: { value: 0.5 },
      angle: { value: 0.2 }, minPx: { value: 6 }, dry: { value: 0.4 }, maskBlue: { value: 0 }, tLoose: { value: null }, hasLoose: { value: 0 },
      layered: { value: 0 }, softBig: { value: 0 }, useH: { value: 0 }, tH: { value: null }, resF: { value: res }, kpxF: { value: 1 },
    };
    const LAYERS = [{ cell: 22, size: 3.0, level: 0 }, { cell: 10, size: 1.5, level: 1 }, { cell: 6, size: 1.0, level: 2 }];
    const sScene = new THREE.Scene();
    let sd = 7; const rnd = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
    const quad = new THREE.PlaneGeometry(2, 2);
    LAYERS.forEach((Lr, li) => {
      const CELL = Lr.cell * H / 1080, nx = Math.ceil(W / CELL), ny = Math.ceil(H / CELL), n = nx * ny;
      const aUv = new Float32Array(n * 2), aRnd = new Float32Array(n * 4);
      for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++, k++) {
        aUv[k * 2] = (i + 0.5) / nx; aUv[k * 2 + 1] = (j + 0.5) / ny;
        for (let c = 0; c < 4; c++) aRnd[k * 4 + c] = rnd();
      }
      const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => aRnd[a * 4 + 2] - aRnd[b * 4 + 2]);
      const uvS = new Float32Array(n * 2), rS = new Float32Array(n * 4);
      order.forEach((o, k) => { uvS[k * 2] = aUv[o * 2]; uvS[k * 2 + 1] = aUv[o * 2 + 1]; for (let c = 0; c < 4; c++) rS[k * 4 + c] = aRnd[o * 4 + c]; });
      const ig = new THREE.InstancedBufferGeometry();
      ig.index = quad.index; ig.attributes.position = quad.attributes.position;
      ig.setAttribute('aUv', new THREE.InstancedBufferAttribute(uvS, 2));
      ig.setAttribute('aRnd', new THREE.InstancedBufferAttribute(rS, 4));
      ig.instanceCount = n;
      const uniforms = { ...strokeU, cell: { value: new THREE.Vector2(1 / nx, 1 / ny) }, level: { value: Lr.level }, sizeK: { value: Lr.size } };
      const m = new THREE.Mesh(ig, new THREE.ShaderMaterial({ vertexShader: FLAT_VERT, fragmentShader: STROKE_FRAG, uniforms, depthTest: false, depthWrite: false }));
      m.frustumCulled = false; m.renderOrder = li; m.userData.layer = Lr.level;
      sScene.add(m);
    });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), M.copyIn); q.frustumCulled = false;
    const qScene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); qScene.add(q);
    const pass = (m, target) => { q.material = m; renderer.setRenderTarget(target); renderer.render(qScene, cam); };
    // the lit pass: heights from the solids, then light
    const hRT = rt({ type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const primData = new Float32Array(PRIM_MAX * 4 * 4), primTex = new THREE.DataTexture(primData, PRIM_MAX * 4, 1, THREE.RGBAFormat, THREE.FloatType);
    primTex.minFilter = primTex.magFilter = THREE.NearestFilter;
    const dataTex = new THREE.CanvasTexture(document.createElement('canvas')); dataTex.minFilter = dataTex.magFilter = THREE.NearestFilter; dataTex.colorSpace = THREE.NoColorSpace;
    const looseTex = new THREE.CanvasTexture(document.createElement('canvas')); looseTex.colorSpace = THREE.NoColorSpace;
    const camC = { value: new THREE.Vector2() }, kpx = { value: 1 };
    M.height = mat(HEIGHT_FRAG, { tData: { value: dataTex }, tPrims: { value: primTex }, count: { value: 0 }, res: { value: res }, camC, kpx });
    M.light = mat(LIGHT_FRAG, {
      tAlb: { value: src }, tData: { value: dataTex }, tH: { value: hRT.texture }, res: { value: res }, camC, kpx, px: { value: px },
      lampPos: { value: new THREE.Vector3() }, lampCol: { value: new THREE.Vector3(1, 0.8, 0.6) }, lampRange: { value: 80 },
      moonDir: { value: new THREE.Vector3(-1, -0.6, 0.6) }, moonCol: { value: new THREE.Vector3(0.05, 0.07, 0.12) },
      ambUp: { value: new THREE.Vector3(0.05, 0.06, 0.09) }, ambDown: { value: new THREE.Vector3(0.05, 0.035, 0.025) },
      shadowLen: { value: 40 }, exposure: { value: 1 }, debug: { value: 0 }, fillDir: { value: new THREE.Vector3(0.2, -0.3, 1) }, fillCol: { value: new THREE.Vector3(0, 0, 0) }, warmEdge: { value: 0 }, shadowFade: { value: 1e4 }, loseEdges: { value: 0 }, coolShadow: { value: 0 },
      xPos: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] }, xCol: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] }, xRange: { value: [1, 1, 1] },
      steps: { value: 3 }, stepSoft: { value: 0.14 }, skinRamp: { value: 1 }, skinLift: { value: 0.4 },
    });
    // a facet's plane through three points [x, y, z], as its slope in x and y and its height at the point `at`
    function facet(pts, at) {
      const [[x0, y0, z0], [x1, y1, z1], [x2, y2, z2]] = pts;
      const dx1 = x1 - x0, dy1 = y1 - y0, dz1 = z1 - z0, dx2 = x2 - x0, dy2 = y2 - y0, dz2 = z2 - z0, det = dx1 * dy2 - dx2 * dy1;
      if (Math.abs(det) < 1e-9) return { gx: 0, gy: 0, z: z0 };
      const gx = (dz1 * dy2 - dz2 * dy1) / det, gy = (dx1 * dz2 - dx2 * dz1) / det;
      return { gx, gy, z: z0 + gx * (at[0] - x0) + gy * (at[1] - y0) };
    }
    // the same light compiled with the planes treatment, used only for frames with a solid painted in planes, so frames
    // without one light exactly as they always have
    M.lightP = mat(LIGHT_FRAG, M.light.uniforms); M.lightP.defines = { PLANES: '' };
    // light a drawing into ldr: albedo and data canvases, solids [{ a: [x, y], b: [x, y], r0, r1, z, id, k }] (k, in
    // centimetres, how broadly an object's solids blend into one another), and lights
    function light(albedo, data, prims, L) {
      src.image = albedo; src.needsUpdate = true;
      dataTex.image = data; dataTex.needsUpdate = true;
      const n = Math.min(PRIM_MAX, prims.length);
      for (let i = 0; i < n; i++) {
        const p = prims[i], o = i * 16, f = p.plane && facet(p.plane, p.a);
        primData[o] = p.a[0]; primData[o + 1] = p.a[1]; primData[o + 2] = p.b[0]; primData[o + 3] = p.b[1];
        primData[o + 4] = p.r0; primData[o + 5] = p.r1 ?? p.r0; primData[o + 6] = f ? f.z : p.z; primData[o + 7] = p.id;
        primData[o + 8] = p.k || 1.6; primData[o + 9] = p.planes || 0; primData[o + 10] = f ? f.gx : 0; primData[o + 11] = f ? f.gy : 0;
        primData[o + 12] = f ? 1 : 0; primData[o + 13] = p.group || 0;
      }
      primTex.needsUpdate = true;
      camC.value.set(L.cam[0], L.cam[1]); kpx.value = L.k;
      M.height.uniforms.count.value = n;
      pass(M.height, hRT);
      const U = M.light.uniforms;
      U.lampPos.value.set(...L.lamp.pos); U.lampCol.value.set(...L.lamp.color); U.lampRange.value = L.lamp.range;
      if (L.moon) { U.moonDir.value.set(...L.moon.dir); U.moonCol.value.set(...L.moon.color); }
      if (L.ambient) { U.ambUp.value.set(...L.ambient.up); U.ambDown.value.set(...L.ambient.down); }
      if (L.fill) { U.fillDir.value.set(...L.fill.dir); U.fillCol.value.set(...L.fill.color); } else U.fillCol.value.set(0, 0, 0);
      U.warmEdge.value = L.warmEdge ?? 0; U.shadowFade.value = L.shadowFade ?? 1e4; U.loseEdges.value = L.loseEdges ?? 0; U.coolShadow.value = L.coolShadow ?? 0;
      for (let i = 0; i < 3; i++) { const x = (L.lamps || [])[i]; U.xPos.value[i].set(...(x ? x.pos : [0, 0, 0])); U.xCol.value[i].set(...(x ? x.color : [0, 0, 0])); U.xRange.value[i] = x ? x.range : 1; }
      U.shadowLen.value = L.shadowLen ?? 40; U.exposure.value = L.exposure ?? 1; U.debug.value = L.debug || 0;
      U.steps.value = L.steps ?? 3; U.stepSoft.value = L.stepSoft ?? 0.14; U.skinRamp.value = L.skinRamp ?? 1; U.skinLift.value = L.skinLift ?? 0.4;
      let planes = false;
      for (let i = 0; i < n; i++) if (prims[i].planes > 0) { planes = true; break; }
      pass(planes ? M.lightP : M.light, ldr);
    }

    function render(canvas, mask, look) {
      const L = { ...LOOKS.oil, ...look };
      if (L.lit) light(canvas, mask, L.lit.prims, L.lit);
      else { src.image = canvas; src.needsUpdate = true; pass(M.copyIn, ldr); }
      if (mask) { maskTex.image = mask; maskTex.needsUpdate = true; }
      if (L.raw) { M.finish.uniforms.tSrc.value = ldr.texture; pass(M.finish, null); return; }
      pass(M.tensor, ta);
      M.blur.uniforms.sigma.value = 2.5 * H / 1080;
      M.blur.uniforms.tSrc.value = ta.texture; M.blur.uniforms.dir.value.set(px.x, 0); pass(M.blur, tb);
      M.blur.uniforms.tSrc.value = tb.texture; M.blur.uniforms.dir.value.set(0, px.y); pass(M.blur, ta);
      const f = L.focus || [W / 2, H / 2];
      focusUv.value.set(f[0] / W, 1 - f[1] / H); focusR.value = L.focusR || 0.45;
      const K = M.kuwahara.uniforms, k = H / 1080;
      K.rMin.value = L.rMin * k; K.rMax.value = L.rMax * k; K.hardness.value = L.hardness; K.sharp.value = L.sharp;
      pass(M.kuwahara, kw);
      pass(M.copy, canvasRT);
      for (const key of ['size', 'ratio', 'jitterV', 'jitterH', 'fleck', 'shrink', 'angle', 'dry']) strokeU[key].value = L[key];
      strokeU.minPx.value = (L.minPx || 6) * k; strokeU.seed.value = L.seed || 0;
      strokeU.tMask.value = mask ? maskTex : pos; strokeU.maskBlue.value = L.lit ? 1 : 0;
      // without layering only the finest grid paints, as it always has
      strokeU.layered.value = L.layered ? 1 : 0; strokeU.softBig.value = L.layered ? 1 : 0;
      strokeU.useH.value = L.lit ? 1 : 0; strokeU.tH.value = L.lit ? hRT.texture : pos; strokeU.kpxF.value = L.lit ? L.lit.k : 1;
      for (const m of sScene.children) m.visible = !!L.layered || m.userData.layer === 2;
      if (L.loose) { looseTex.image = L.loose; looseTex.needsUpdate = true; strokeU.tLoose.value = looseTex; strokeU.hasLoose.value = 1; } else { strokeU.tLoose.value = pos; strokeU.hasLoose.value = 0; }
      renderer.autoClear = false; renderer.setRenderTarget(canvasRT); renderer.render(sScene, cam); renderer.autoClear = true;
      M.finish.uniforms.tSrc.value = canvasRT.texture;
      M.finish.uniforms.contrast.value = L.contrast ?? 1; M.finish.uniforms.saturation.value = L.saturation ?? 1;
      pass(M.finish, null);
    }
    return { render };
  }

  // Paint.group(layers, { at, move, turn, scale }, draw) draws a group of things into Paint.flat's layers turned by
  // `turn` (radians) and scaled by `scale` about the point `at`, then carried by `move`. The solids the things add to
  // layers.prims go with them, so something that tumbles, floats or stands far off is still lit as the solid it is.
  // It returns what draw returns.
  function group(Ly, o, draw) {
    const [x, y] = o.at || [0, 0], [dx, dy] = o.move || [0, 0], a = o.turn || 0, s = o.scale ?? 1, c = Math.cos(a) * s, sn = Math.sin(a) * s;
    const ctxs = [Ly.alb, Ly.dat].concat(Ly.loose ? [Ly.loose] : []), n = Ly.prims.length;
    const at = p => [x + dx + (p[0] - x) * c - (p[1] - y) * sn, y + dy + (p[0] - x) * sn + (p[1] - y) * c];
    for (const g of ctxs) { g.save(); g.translate(x + dx, y + dy); g.rotate(a); g.scale(s, s); g.translate(-x, -y); }
    let out;
    try { out = draw(); } finally { for (const g of ctxs) g.restore(); }
    for (let i = n; i < Ly.prims.length; i++) {
      const p = Ly.prims[i];
      // a facet keeps its slope: its plane's points go with the group, their heights scaled about the solid's own
      if (p.plane) p.plane = p.plane.map(q => [...at(q), (p.z || 0) + (q[2] - (p.z || 0)) * s]);
      p.a = at(p.a); p.b = at(p.b); p.r0 *= s;
      if (p.r1 != null) p.r1 *= s;
      if (p.k != null) p.k *= s;
    }
    return out;
  }

  return { create, flat, group, LOOKS };
});
