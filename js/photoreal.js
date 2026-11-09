// Photoreal: three.js films that look photographed. A physically based path tracer (three-gpu-pathtracer) renders
// each frame to a set number of samples, then a lens pass takes out fireflies, adds glare, tone maps with AgX,
// vignettes and grains it. Build scenes at their true size in metres and shoot them through a PhysicalCamera, so the
// depth of field is the lens's own. A tabletop model shot close then reads as a miniature.
//
//   const R = Photoreal.create(THREE, { width: 1920, height: 1080 });
//   const cam = Photoreal.camera(THREE, { aspect: 16 / 9, focal: 85, fStop: 2.8, at: [0, 1, 2], look: [0, 0, 0] });
//   draw(ctx, t) { return R.render(scene, cam, { samples: 512 }).then(() => R.present(ctx)); }
//
// Needs three.js r187 or later with three-gpu-pathtracer bundled as THREE.PT, as a film's vendor/three-pt.js is,
// and js/shoot.js, which waits for a draw that returns a promise. Its own helpers:
//
//   environment(THREE, fn)        an HDR sky from a function of direction, importance sampled by the tracer
//   studio(THREE, { boxes })      a dark studio lit by soft boxes, for reflections in metal and glass
//   M = materials(THREE)          marble, metal, wood, velvet, paper, paint, glass, wax, flame, with textures
//
// render(..., { raster: true }) draws with three.js's own renderer instead, for checking a film's timing quickly.
// render(..., { denoise: true }) denoises each frame with Open Image Denoise through shoot.js (js/oidn.js), so a moving
// shot can take a few dozen samples a frame where a still takes hundreds.
//
// The tracer's WebGL path renders clearcoat black, so no material here uses it, and its merge drops vertex colours
// of three components, so figures carry RGBA.
//   figure(THREE, opts)           a painted miniature person at true proportions, coloured per vertex
//   crowd(THREE, list, material)  many figures merged into one mesh
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Photoreal = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // how the lens develops the picture
  const LENS = {
    exposure: 1, bloom: 0.035, vignette: 0.32, grain: 0.03, aberration: 0.0012, firefly: 5,
    saturation: 1, contrast: 0, warmth: 0, lift: 0,
  };

  const VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

  // A pixel far brighter than all eight neighbours is a firefly, and takes their mean. A NaN or an infinity, which
  // the glare would spread over the whole frame, counts as nothing.
  const FIREFLY = `
    uniform sampler2D tSrc; uniform vec2 px; uniform float k; varying vec2 vUv;
    float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
    // by the bits, since Metal's fast maths folds isnan and comparisons with NaN away
    bool bad(float x) { return (floatBitsToUint(x) & 0x7f800000u) == 0x7f800000u; }
    vec3 safe(vec3 c) { return (bad(c.r) || bad(c.g) || bad(c.b)) ? vec3(0.0) : clamp(c, vec3(0.0), vec3(1.0e4)); }
    void main() {
      vec3 c = safe(texture2D(tSrc, vUv).rgb);
      vec3 sum = vec3(0.0); float mx = 0.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        if (x == 0 && y == 0) continue;
        vec3 n = safe(texture2D(tSrc, vUv + vec2(x, y) * px).rgb);
        sum += n; mx = max(mx, lum(n));
      }
      float l = lum(c);
      gl_FragColor = vec4(l > k * mx + 0.05 ? sum / 8.0 : c, 1.0);
    }`;

  // 13 taps, for a downsample that does not flicker
  const DOWN = `
    uniform sampler2D tSrc; uniform vec2 px; varying vec2 vUv;
    void main() {
      vec3 a = texture2D(tSrc, vUv + px * vec2(-2, 2)).rgb, b = texture2D(tSrc, vUv + px * vec2(0, 2)).rgb, c = texture2D(tSrc, vUv + px * vec2(2, 2)).rgb;
      vec3 d = texture2D(tSrc, vUv + px * vec2(-2, 0)).rgb, e = texture2D(tSrc, vUv).rgb, f = texture2D(tSrc, vUv + px * vec2(2, 0)).rgb;
      vec3 g = texture2D(tSrc, vUv + px * vec2(-2, -2)).rgb, h = texture2D(tSrc, vUv + px * vec2(0, -2)).rgb, i = texture2D(tSrc, vUv + px * vec2(2, -2)).rgb;
      vec3 j = texture2D(tSrc, vUv + px * vec2(-1, 1)).rgb, k = texture2D(tSrc, vUv + px * vec2(1, 1)).rgb;
      vec3 l = texture2D(tSrc, vUv + px * vec2(-1, -1)).rgb, m = texture2D(tSrc, vUv + px * vec2(1, -1)).rgb;
      vec3 o = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
      gl_FragColor = vec4(o, 1.0);
    }`;

  // a tent upsample, added onto the level above
  const UP = `
    uniform sampler2D tSrc; uniform sampler2D tBase; uniform vec2 px; uniform float r; varying vec2 vUv;
    void main() {
      vec2 d = px * r;
      vec3 s = texture2D(tSrc, vUv).rgb * 4.0;
      s += (texture2D(tSrc, vUv + vec2(-d.x, 0)).rgb + texture2D(tSrc, vUv + vec2(d.x, 0)).rgb
        + texture2D(tSrc, vUv + vec2(0, -d.y)).rgb + texture2D(tSrc, vUv + vec2(0, d.y)).rgb) * 2.0;
      s += texture2D(tSrc, vUv + vec2(-d.x, -d.y)).rgb + texture2D(tSrc, vUv + vec2(d.x, -d.y)).rgb
        + texture2D(tSrc, vUv + vec2(-d.x, d.y)).rgb + texture2D(tSrc, vUv + vec2(d.x, d.y)).rgb;
      gl_FragColor = vec4(texture2D(tBase, vUv).rgb + s / 16.0, 1.0);
    }`;

  // glare, exposure, a grade, AgX, the vignette, lateral colour and grain
  const FINAL = `
    uniform sampler2D tSrc; uniform sampler2D tBloom; uniform float bloom, exposure, vignette, grain, aberration;
    uniform float saturation, contrast, warmth, lift, seed; uniform vec2 aspect; varying vec2 vUv;
    #include <tonemapping_pars_fragment>
    float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    vec3 hdr(vec2 uv) { return mix(texture2D(tSrc, uv).rgb, texture2D(tBloom, uv).rgb, bloom); }
    void main() {
      vec2 c = vUv - 0.5;
      vec2 o = c * aberration;
      vec3 col = vec3(hdr(vUv + o).r, hdr(vUv).g, hdr(vUv - o).b) * exposure;
      col *= vec3(1.0 + warmth, 1.0, 1.0 - warmth);
      float r2 = dot(c * aspect, c * aspect);
      col *= mix(1.0, pow(max(0.0, 1.0 - r2), 2.0), vignette);
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = max(vec3(0.0), mix(vec3(l), col, saturation));
      col = AgXToneMapping(col);
      col = col + lift * (1.0 - col);
      col = mix(col, col * col * (3.0 - 2.0 * col), contrast);
      col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
      float g = h12(gl_FragCoord.xy + seed * 97.0) + h12(gl_FragCoord.yx * 1.37 + seed * 13.0) - 1.0;
      col += g * grain * (0.35 + 0.65 * (1.0 - abs(2.0 * dot(col, vec3(0.333)) - 1.0)));
      gl_FragColor = vec4(col, 1.0);
    }`;

  // linear floats to base64 and back, for handing a frame to shoot.js's denoiser
  const toB64 = a => new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result.slice(fr.result.indexOf(',') + 1));
    fr.onerror = reject;
    fr.readAsDataURL(new Blob([a]));
  });
  const fromB64 = async s => new Float32Array(await (await fetch('data:application/octet-stream;base64,' + s)).arrayBuffer());
  let warned = false;
  // the denoise option as a function, or null
  function denoiser(d) {
    if (typeof d === 'function') return d;
    if (!d) return null;
    if (typeof self !== 'undefined' && typeof self.oidnDenoise === 'function') {
      return async (rgb, w, h) => fromB64(await self.oidnDenoise(w, h, await toB64(rgb)));
    }
    if (!warned) { warned = true; console.warn('Photoreal: denoise needs oidnDenoise from shoot.js, so frames are not denoised'); }
    return null;
  }

  function create(THREE, opts = {}) {
    const W = opts.width || 1920, H = opts.height || 1080;
    const canvas = opts.canvas || document.createElement('canvas');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    // The tracer copies every texture into one array at a single size. It cannot change that size once it has
    // drawn, the frames come out black, so a scene that asks for another size gets a tracer of its own.
    let pt = null, ptSize = 0;
    function tracer(ts) {
      if (pt && ptSize === ts) return pt;
      if (pt) {
        // the tracer's own dispose keeps its texture arrays and BVH, which can exhaust the GPU and lose the context
        const m = pt._pathTracer && pt._pathTracer.material;
        if (m) { for (const u of Object.values(m.uniforms || {})) if (u.value && typeof u.value.dispose === 'function') u.value.dispose(); m.dispose(); }
        pt.dispose();
      }
      pt = new THREE.PT.WebGLPathTracer(renderer);
      Object.assign(pt, { renderDelay: 0, fadeDuration: 0, minSamples: 0, renderToCanvas: false, rasterizeScene: false, dynamicLowRes: false });
      // each tile is one draw, kept small so no single draw runs long enough for the watchdog
      pt.tiles.set(...(opts.tiles || [Math.ceil(W / 640), Math.ceil(H / 360)]));
      pt.bounces = opts.bounces ?? 8;
      pt.transmissiveBounces = opts.transmissiveBounces ?? 10;
      pt.filterGlossyFactor = opts.filterGlossy ?? 0.5;
      pt.textureSize.set(ts, ts);
      ptSize = ts; current = null;
      return pt;
    }

    // the lens: a firefly pass, a bloom pyramid and the final pass
    const rt = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    const clean = rt(W, H), levels = [];
    for (let i = 1, w = W, h = H; i <= 6; i++) { w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); levels.push({ down: rt(w, h), up: rt(w, h), w, h }); }
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    const qscene = new THREE.Scene(), qcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    qscene.add(quad);
    const shader = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false });
    const mFire = shader(FIREFLY, { tSrc: { value: null }, px: { value: new THREE.Vector2(1 / W, 1 / H) }, k: { value: 5 } });
    const mDown = shader(DOWN, { tSrc: { value: null }, px: { value: new THREE.Vector2() } });
    const mUp = shader(UP, { tSrc: { value: null }, tBase: { value: null }, px: { value: new THREE.Vector2() }, r: { value: 1 } });
    const mFinal = shader(FINAL, {
      tSrc: { value: clean.texture }, tBloom: { value: null }, aspect: { value: new THREE.Vector2(W / Math.max(W, H), H / Math.max(W, H)).multiplyScalar(1.6) },
      toneMappingExposure: { value: 1 }, seed: { value: 0 },
      ...Object.fromEntries(Object.keys(LENS).filter(k => k !== 'firefly').map(k => [k, { value: LENS[k] }])),
    });
    const pass = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(qscene, qcam); };

    // develops the tracer's frame, or a cleaned frame given as src, onto the canvas
    function develop(lens, src) {
      const L = { ...LENS, ...lens };
      if (!src) {
        mFire.uniforms.tSrc.value = pt.target.texture;
        mFire.uniforms.k.value = L.firefly;
        pass(mFire, clean);
        src = clean.texture;
      }
      mFinal.uniforms.tSrc.value = src;
      let sw = W, sh = H;
      for (const lv of levels) { mDown.uniforms.tSrc.value = src; mDown.uniforms.px.value.set(1 / sw, 1 / sh); pass(mDown, lv.down); src = lv.down.texture; sw = lv.w; sh = lv.h; }
      // up the pyramid, each level added onto the one above
      let acc = levels[levels.length - 1].down.texture;
      for (let i = levels.length - 2; i >= 0; i--) {
        const lv = levels[i], below = levels[i + 1];
        mUp.uniforms.tSrc.value = acc; mUp.uniforms.tBase.value = lv.down.texture; mUp.uniforms.px.value.set(1 / below.w, 1 / below.h);
        pass(mUp, lv.up); acc = lv.up.texture;
      }
      const u = mFinal.uniforms;
      u.tBloom.value = acc;
      for (const k of Object.keys(LENS)) if (u[k]) u[k].value = L[k];
      u.seed.value = (L.seed ?? 1) % 1000;
      pass(mFinal, null);
    }
    // The denoiser takes the frame after the firefly pass, at full float, since it would spread a firefly into a blot,
    // and gives it back as a texture for the rest of the lens.
    let cleanF = null, dnData = null, dnTex = null;
    async function denoised(fn, lens) {
      if (!cleanF) {
        cleanF = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
        dnData = new Float32Array(W * H * 4);
        dnTex = new THREE.DataTexture(dnData, W, H, THREE.RGBAFormat, THREE.FloatType);
      }
      mFire.uniforms.tSrc.value = pt.target.texture;
      mFire.uniforms.k.value = { ...LENS, ...lens }.firefly;
      pass(mFire, cleanF);
      const rgba = new Float32Array(W * H * 4), rgb = new Float32Array(W * H * 3);
      renderer.readRenderTargetPixels(cleanF, 0, 0, W, H, rgba);
      for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) { rgb[j] = rgba[i]; rgb[j + 1] = rgba[i + 1]; rgb[j + 2] = rgba[i + 2]; }
      const out = await fn(rgb, W, H);
      for (let i = 0, j = 0; i < dnData.length; i += 4, j += 3) { dnData[i] = out[j]; dnData[i + 1] = out[j + 1]; dnData[i + 2] = out[j + 2]; dnData[i + 3] = 1; }
      dnTex.needsUpdate = true;
      return dnTex;
    }
    // the pyramid's sum is levels times the image, so the final pass divides it back down
    mFinal.fragmentShader = mFinal.fragmentShader.replace('texture2D(tBloom, uv).rgb', `texture2D(tBloom, uv).rgb / ${levels.length.toFixed(1)}`);

    let current = null, currentCam = null, camKey = '';
    const keyOf = c => JSON.stringify([c.matrixWorld.elements, c.projectionMatrix.elements, c.fStop, c.focusDistance, c.apertureBlades]);
    const tick = () => new Promise(r => setTimeout(r, 0));

    // Renders the scene to the given samples, then develops it onto the canvas. A new scene is built into the tracer;
    // the same scene with changed objects needs { rebuild: true }, changed materials { materials: true }.
    async function render(scene, camera, o = {}) {
      if (o.raster) return raster(scene, camera, o.lens || {});
      const samples = o.samples ?? 256;
      tracer(o.textureSize || opts.textureSize || 2048);
      pt.bounces = o.bounces ?? opts.bounces ?? 8;
      camera.updateMatrixWorld();
      const tSet = performance.now();
      if (scene !== current || o.rebuild) { split(THREE, scene); pt.setScene(scene, camera); current = scene; currentCam = camera; camKey = keyOf(camera); }
      else {
        if (o.materials) pt.updateMaterials();
        if (o.lights) pt.updateLights();
        if (o.environment) pt.updateEnvironment();
        const k = keyOf(camera);
        if (camera !== currentCam || k !== camKey) { pt.setCamera(camera); currentCam = camera; camKey = k; }
        else pt.reset();
      }
      stats.setupMs = performance.now() - tSet;
      const gl = renderer.getContext(), t0 = performance.now(), px = new Float32Array(4);
      // Reading back one pixel waits until the GPU has done its queue. gl.finish does not wait on Metal, so without
      // this the samples pile up until Chrome's watchdog loses the context and the frame comes out black.
      const sync = () => renderer.readRenderTargetPixels(pt.target, 0, 0, 1, 1, px);
      let calls = 0;
      while (pt.samples < samples) {
        if (gl.isContextLost()) throw new Error(`Photoreal: the WebGL context was lost after ${pt.samples} samples`);
        pt.renderSample();
        // wait for the GPU now and then, and yield, so shader compiles get their turn
        if (++calls % 4 === 0 || pt.isCompiling) { sync(); await tick(); }
        if (performance.now() - t0 > (o.timeout ?? 3600e3)) break;
      }
      sync();
      stats.samples = pt.samples; stats.ms = performance.now() - t0;
      // with debug, count the pixels the tracer left as NaN or infinite, and say where the first one is
      if (o.debug) {
        const tg = pt.target, buf = new Float32Array(tg.width * tg.height * 4);
        renderer.readRenderTargetPixels(tg, 0, 0, tg.width, tg.height, buf);
        let nan = 0, first = -1;
        for (let i = 0; i < buf.length; i += 4) if (!Number.isFinite(buf[i] + buf[i + 1] + buf[i + 2])) { nan++; if (first < 0) first = i / 4; }
        stats.nan = nan; stats.firstNan = first < 0 ? null : [first % tg.width, tg.height - 1 - Math.floor(first / tg.width)];
      }
      // denoise: true uses shoot.js's Open Image Denoise, or a function (rgb, w, h) gives the denoised floats
      const dn = denoiser(o.denoise ?? opts.denoise);
      const t1 = performance.now();
      last = dn ? await denoised(dn, o.lens || {}) : null;
      develop(o.lens || {}, last);
      sync();
      stats.denoiseMs = dn ? performance.now() - t1 : 0;
      return stats;
    }
    // A quick look for timing: three.js's own renderer draws the scene straight to the canvas, without the tracer
    // or the lens, so a whole film can be checked for its moves in minutes.
    function raster(scene, camera, lens) {
      const t0 = performance.now(), keep = [renderer.toneMapping, renderer.toneMappingExposure, renderer.outputColorSpace];
      renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = lens.exposure ?? 1; renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      [renderer.toneMapping, renderer.toneMappingExposure, renderer.outputColorSpace] = keep;
      current = null;
      stats.samples = 0; stats.ms = performance.now() - t0; stats.denoiseMs = 0;
      return stats;
    }
    // Develops the last rendered frame again, through another lens or with a new seed for its grain, for a frame
    // where nothing in the picture moved.
    let last = null;
    function again(lens = {}) { develop(lens, last); renderer.readRenderTargetPixels(pt.target, 0, 0, 1, 1, new Float32Array(4)); }
    const stats = { samples: 0, ms: 0 };

    return {
      renderer, canvas, stats, render, again,
      get tracer() { return pt; },
      // copies the developed picture into a 2D context
      present(ctx) { ctx.drawImage(canvas, 0, 0, ctx.canvas.width, ctx.canvas.height); },
    };
  }

  // Replaces each mesh that has an array of materials with one mesh per material. The tracer gives each mesh one
  // material slot when it merges them but flattens material arrays, so every mesh after such a one would take the
  // wrong material. A CSG result or a box with a printed face is such a mesh.
  function split(THREE, root) {
    const todo = [];
    root.traverse(o => { if (o.isMesh && Array.isArray(o.material)) todo.push(o); });
    for (const m of todo) {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, total = g.attributes.position.count;
      const groups = m.geometry.groups.length ? m.geometry.groups : [{ start: 0, count: total, materialIndex: 0 }];
      const byMat = new Map();
      for (const gr of groups) {
        const mat = m.material[gr.materialIndex];
        if (!mat) continue;
        if (!byMat.has(mat)) byMat.set(mat, []);
        byMat.get(mat).push([gr.start, Math.min(total, gr.start + gr.count)]);
      }
      const grp = new THREE.Group();
      grp.position.copy(m.position); grp.quaternion.copy(m.quaternion); grp.scale.copy(m.scale); grp.name = m.name;
      for (const [mat, spans] of byMat) {
        const geo = new THREE.BufferGeometry();
        for (const [name, a] of Object.entries(g.attributes)) {
          const n = spans.reduce((t, [s0, s1]) => t + s1 - s0, 0), arr = new a.array.constructor(n * a.itemSize);
          let off = 0;
          for (const [s0, s1] of spans) { arr.set(a.array.subarray(s0 * a.itemSize, s1 * a.itemSize), off); off += (s1 - s0) * a.itemSize; }
          geo.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize, a.normalized));
        }
        grp.add(new THREE.Mesh(geo, mat));
      }
      const parent = m.parent;
      parent.add(grp); parent.remove(m);
    }
    return root;
  }

  // A PhysicalCamera on a full-frame body: focal length in mm, its f-stop, where it stands and what it looks at.
  // It focuses on what it looks at unless given focus, a distance in metres.
  function camera(THREE, o = {}) {
    const cam = new THREE.PT.PhysicalCamera(40, o.aspect || 16 / 9, o.near || 0.005, o.far || 2000);
    cam.filmGauge = 36;
    cam.setFocalLength(o.focal || 50);
    cam.position.set(...(o.at || [0, 1, 3]));
    const look = new THREE.Vector3(...(o.look || [0, 0, 0]));
    cam.lookAt(look);
    cam.fStop = o.fStop || 4;
    cam.apertureBlades = o.blades ?? 7;
    cam.apertureRotation = 0.3;
    cam.focusDistance = o.focus || cam.position.distanceTo(look);
    if (o.roll) cam.rotateZ(o.roll);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    return cam;
  }

  // An equirectangular HDR sky whose radiance is fn(x, y, z) for each unit direction, in linear RGB. The tracer
  // samples it by importance, so a small bright sun or soft box in it lights the scene without noise.
  function environment(THREE, fn, w = 1024, h = 512) {
    const data = new Float32Array(w * h * 4);
    for (let j = 0; j < h; j++) {
      const phi = (1 - (j + 0.5) / h) * Math.PI, sp = Math.sin(phi), y = Math.cos(phi);
      for (let i = 0; i < w; i++) {
        const theta = ((i + 0.5) / w - 0.5) * 2 * Math.PI;
        // three's equirect mapping: u = atan(dir.z, dir.x) / 2pi + 0.5
        const x = Math.cos(theta) * sp, z = Math.sin(theta) * sp;
        const c = fn(x, y, z), k = (j * w + i) * 4;
        data[k] = c[0]; data[k + 1] = c[1]; data[k + 2] = c[2]; data[k + 3] = 1;
      }
    }
    const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.wrapS = THREE.RepeatWrapping;
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.flipY = false;
    tex.needsUpdate = true;
    return tex;
  }

  const norm = v => { const l = Math.hypot(...v) || 1; return v.map(a => a / l); };
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // A dark studio lit by soft boxes. Each box is { dir, size (degrees), color, power, aspect }, a rounded rectangle
  // seen from the scene in that direction. ambient is the room's dim fill, floor the bounce from below.
  function studio(THREE, o = {}) {
    const boxes = (o.boxes || [{ dir: [-1, 1.2, 0.6], size: 40, power: 6 }]).map(b => {
      const d = norm(b.dir), up = Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
      const r = norm([up[1] * d[2] - up[2] * d[1], up[2] * d[0] - up[0] * d[2], up[0] * d[1] - up[1] * d[0]]);
      const u = [d[1] * r[2] - d[2] * r[1], d[2] * r[0] - d[0] * r[2], d[0] * r[1] - d[1] * r[0]];
      const half = Math.tan((b.size || 30) * Math.PI / 360), asp = b.aspect || 1;
      return { d, r, u, hw: half * Math.sqrt(asp), hh: half / Math.sqrt(asp), c: (b.color || [1, 1, 1]).map(v => v * (b.power ?? 4)) };
    });
    const amb = o.ambient || [0.012, 0.012, 0.014], floor = o.floor || [0.006, 0.005, 0.005];
    return environment(THREE, (x, y, z) => {
      const out = [0, 0, 0];
      const a = y > 0 ? amb : floor;
      for (let k = 0; k < 3; k++) out[k] = a[k] * (y > 0 ? 0.7 + 0.3 * y : 1);
      for (const b of boxes) {
        const dd = x * b.d[0] + y * b.d[1] + z * b.d[2];
        if (dd <= 0) continue;
        const px = (x * b.r[0] + y * b.r[1] + z * b.r[2]) / dd, py = (x * b.u[0] + y * b.u[1] + z * b.u[2]) / dd;
        // a rounded rectangle with a soft edge and a hot centre, as a diffused box has
        const ex = Math.abs(px) / b.hw, ey = Math.abs(py) / b.hh;
        const m = Math.pow(Math.pow(ex, 6) + Math.pow(ey, 6), 1 / 6);
        const f = (1 - smooth(0.88, 1.0, m)) * (0.85 + 0.15 * (1 - m * m));
        for (let k = 0; k < 3; k++) out[k] += b.c[k] * f;
      }
      return out;
    }, o.width || 1024, o.height || 512);
  }

  // ---- textures --------------------------------------------------------------------------------------------------

  function hash(i, j, s) { let h = (i * 374761393 + j * 668265263 + s * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  // value noise that tiles with the given period
  function noise(x, y, s = 0, period = 1 << 20) {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const p = period, i0 = ((i % p) + p) % p, j0 = ((j % p) + p) % p, i1 = (i0 + 1) % p, j1 = (j0 + 1) % p;
    const a = hash(i0, j0, s), b = hash(i1, j0, s), c = hash(i0, j1, s), d = hash(i1, j1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, s = 0, oct = 5, period = 1 << 20) {
    let t = 0, amp = 0.5, f = 1, n = 0;
    for (let o = 0; o < oct; o++) { t += amp * noise(x * f, y * f, s + o * 17, period * f); n += amp; amp *= 0.5; f *= 2; }
    return t / n;
  }

  function canvas(w, h) {
    if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
    return new OffscreenCanvas(w, h);
  }
  // a texture painted pixel by pixel: fn(u, v) gives [r, g, b] from 0 to 1
  function pixels(THREE, size, fn, srgb) {
    const c = canvas(size, size), g = c.getContext('2d'), img = g.createImageData(size, size), d = img.data;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const col = fn(x / size, y / size), k = (y * size + x) * 4;
      d[k] = 255 * Math.min(1, Math.max(0, col[0])); d[k + 1] = 255 * Math.min(1, Math.max(0, col[1]));
      d[k + 2] = 255 * Math.min(1, Math.max(0, col[2])); d[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return texture(THREE, c, srgb);
  }
  function texture(THREE, c, srgb) {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  }
  // a tangent-space normal map from a height function h(u, v), strength in texels of slope
  function normals(THREE, size, h, strength = 2) {
    const hs = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) hs[y * size + x] = h(x / size, y / size);
    const at = (x, y) => hs[((y + size) % size) * size + ((x + size) % size)];
    return pixels(THREE, size, (u, v) => {
      const x = Math.round(u * size), y = Math.round(v * size);
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const n = norm([-dx, dy, 1]);
      return [n[0] * 0.5 + 0.5, n[1] * 0.5 + 0.5, n[2] * 0.5 + 0.5];
    }, false);
  }
  const lin = hex => { const c = parseInt(hex.slice(1), 16); return [(c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255]; };
  const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

  // ---- materials -------------------------------------------------------------------------------------------------

  function materials(THREE, o = {}) {
    const size = o.size || 1024;
    const P = (props) => new THREE.MeshPhysicalMaterial(props);
    // physically measured F0 for bare metals, in linear RGB
    const METALS = { brass: [0.91, 0.78, 0.42], gold: [1.0, 0.77, 0.34], silver: [0.97, 0.96, 0.91], iron: [0.53, 0.51, 0.49],
      steel: [0.56, 0.57, 0.58], copper: [0.95, 0.64, 0.54], bronze: [0.8, 0.55, 0.32], pewter: [0.62, 0.62, 0.6] };
    return {
      // polished stone with veins. base and vein are hex; scale is veins across the texture
      marble({ base = '#eceae4', vein = '#6f6d6a', scale = 3, seed = 1, polish = 0.08, repeat = 1, veins = 1 } = {}) {
        const b = lin(base), vc = lin(vein);
        const vf = (u, v) => {
          const w = fbm(u * 4, v * 4, seed, 6, 4) * 7, w2 = fbm(u * 9 + 3, v * 9, seed + 5, 5, 9);
          const a = Math.abs(Math.sin((u * 0.7 + v * 0.45) * scale * Math.PI * 2 + w));
          const fine = Math.abs(Math.sin((u * 0.3 - v * 0.8) * scale * 2.3 * Math.PI * 2 + w * 1.6 + w2 * 3));
          return Math.min(1, Math.pow(1 - a, 14) * 0.9 * veins + Math.pow(1 - fine, 26) * 0.5 * veins);
        };
        const map = pixels(THREE, size, (u, v) => {
          const cloud = fbm(u * 6, v * 6, seed + 9, 5, 6);
          return mixc(mixc(b, mixc(b, vc, 0.25), cloud * 0.5), vc, vf(u, v));
        }, true);
        const rough = pixels(THREE, size / 2, (u, v) => { const r = polish + 0.05 * fbm(u * 20, v * 20, seed + 3, 3, 20) + 0.15 * vf(u, v); return [r, r, r]; });
        for (const t of [map, rough]) t.repeat.set(repeat, repeat);
        return P({ map, roughnessMap: rough, roughness: 1, metalness: 0, ior: 1.55 });
      },
      // bare or worn metal. wear streaks the polish, brushed draws its lines along u
      metal({ kind = 'brass', roughness = 0.22, wear = 0.5, brushed = 0, seed = 2, repeat = 1, tint } = {}) {
        const col = tint ? lin(tint) : METALS[kind] || METALS.brass;
        const rough = pixels(THREE, size / 2, (u, v) => {
          const n = fbm(u * 10, v * 10, seed, 4, 10), streak = brushed ? fbm(u * 2, v * 300, seed + 4, 3, 300) : 0;
          const r = roughness * (1 - wear * 0.4 + wear * 0.8 * n) + brushed * 0.12 * streak;
          return [r, r, r];
        });
        const map = pixels(THREE, size / 2, (u, v) => {
          const n = fbm(u * 6, v * 6, seed + 7, 4, 6), d = 1 - wear * 0.25 * n;
          return [col[0] * d, col[1] * d, col[2] * d].map(c => Math.pow(c, 1 / 2.2));
        }, true);
        for (const t of [map, rough]) t.repeat.set(repeat, repeat);
        return P({ map, roughnessMap: rough, roughness: 1, metalness: 1 });
      },
      // wood with its grain along u. kind: oak, walnut, mahogany, pine. finish from 0 (raw) to 1 (varnished) smooths
      // it, since the tracer's clearcoat renders black
      wood({ kind = 'oak', scale = 1, finish = 0.3, seed = 3, repeat = 1, roughness = 0.55 } = {}) {
        roughness *= 1 - 0.6 * finish;
        const K = { oak: ['#b08552', '#7a5530'], walnut: ['#5a3a24', '#2e1c10'], mahogany: ['#7a3a22', '#3e1a0e'], pine: ['#d4aa72', '#a87a44'] }[kind] || ['#b08552', '#7a5530'];
        const a = lin(K[0]), b = lin(K[1]);
        const grain = (u, v) => {
          const w = fbm(u * 2, v * 12, seed, 5, 12) * 3 + fbm(u * 0.5, v * 3, seed + 1, 3, 3) * 6;
          const ring = (v * 18 * scale + w) % 1;
          const late = Math.pow(Math.abs(Math.sin(ring * Math.PI)), 6);
          const pores = fbm(u * 120, v * 900, seed + 2, 2, 900);
          return Math.min(1, late * 0.7 + (pores > 0.72 ? 0.35 : 0) + fbm(u * 3, v * 20, seed + 4, 4, 20) * 0.25);
        };
        const map = pixels(THREE, size, (u, v) => mixc(a, b, grain(u, v)), true);
        const rough = pixels(THREE, size / 2, (u, v) => { const r = roughness * (0.8 + 0.4 * grain(u, v)); return [r, r, r]; });
        const nmap = normals(THREE, size / 2, (u, v) => grain(u, v) * 0.6 + fbm(u * 40, v * 400, seed + 9, 2, 400) * 0.4, 1.2);
        for (const t of [map, rough, nmap]) t.repeat.set(repeat, repeat);
        return P({ map, roughnessMap: rough, roughness: 1, normalMap: nmap, normalScale: new THREE.Vector2(0.4, 0.4) });
      },
      // a deep pile cloth: dark body, bright sheen at grazing angles
      velvet({ color = '#5a0d16', sheen = '#b23a4a', roughness = 0.85, seed = 4 } = {}) {
        const c = lin(color);
        const map = pixels(THREE, size / 2, (u, v) => { const n = 0.85 + 0.3 * fbm(u * 30, v * 30, seed, 4, 30); return c.map(x => Math.pow(x * n, 1)); }, true);
        return P({ map, roughness, sheen: 1, sheenColor: new THREE.Color(sheen), sheenRoughness: 0.45, metalness: 0 });
      },
      // aged paper or parchment. ink(ctx, w, h) writes on it in canvas units before it is made a texture
      paper({ base = '#e7d6b0', stain = '#b08a52', age = 0.6, seed = 5, ink, res = 2048, roughness = 0.88 } = {}) {
        // the mottling is painted at up to 1024 and scaled up, so a large sheet for fine writing stays quick
        const lo = Math.min(res, 1024), bc = canvas(lo, lo), bg = bc.getContext('2d'), img = bg.createImageData(lo, lo), d = img.data;
        const b = lin(base), s = lin(stain);
        for (let y = 0; y < lo; y++) for (let x = 0; x < lo; x++) {
          const u = x / lo, v = y / lo;
          const mott = fbm(u * 5, v * 5, seed, 6, 5), fib = fbm(u * 200, v * 40, seed + 1, 2, 200);
          const edge = Math.pow(Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2, 6);
          const t = Math.min(1, age * (0.5 * Math.pow(mott, 2.5) * 2 + edge * 0.8) + fib * 0.06);
          const col = mixc(b, s, t), k = (y * lo + x) * 4;
          d[k] = col[0] * 255; d[k + 1] = col[1] * 255; d[k + 2] = col[2] * 255; d[k + 3] = 255;
        }
        bg.putImageData(img, 0, 0);
        const c = canvas(res, res), g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        const paint = fn => { g.drawImage(bc, 0, 0, res, res); if (fn) fn(g, res, res); };
        paint(ink);
        const map = texture(THREE, c, true);
        const nmap = normals(THREE, 512, (u, v) => fbm(u * 60, v * 60, seed + 3, 4, 60) * 0.5 + fbm(u * 6, v * 6, seed + 4, 3, 6) * 0.5, 1.5);
        const m = P({ map, roughness, normalMap: nmap, normalScale: new THREE.Vector2(0.25, 0.25), side: THREE.DoubleSide, sheen: 0.3, sheenColor: new THREE.Color('#fff3dd'), sheenRoughness: 0.8 });
        // writes the sheet again with other ink, for writing that comes or goes; render with { materials: true } after
        m.userData.repaint = fn => { paint(fn); map.needsUpdate = true; };
        return m;
      },
      // matte or satin paint, as on a model; vertexColors to colour it per vertex
      paint({ color = '#ffffff', roughness = 0.62, vertexColors = false } = {}) {
        return P({ color, roughness, vertexColors, metalness: 0 });
      },
      glass({ tint = '#ffffff', roughness = 0, thickness = 0.004, ior = 1.5, attenuation = 2 } = {}) {
        return P({ color: tint, roughness, transmission: 1, thickness, ior, attenuationColor: new THREE.Color(tint), attenuationDistance: attenuation, metalness: 0 });
      },
      wax({ color = '#efe4cf' } = {}) {
        return P({ color, roughness: 0.45, transmission: 0.35, thickness: 0.02, ior: 1.44, attenuationColor: new THREE.Color('#e8b878'), attenuationDistance: 0.02 });
      },
      // a light seen directly, such as a flame or a hot weld: it glows, and lights little
      flame({ color = '#ffb347', power = 40 } = {}) {
        const m = P({ color: '#000000', emissive: color, emissiveIntensity: power, roughness: 1 });
        // the tracer reads castShadow from the material, so a flame does not shade its own light
        m.castShadow = false;
        return m;
      },
    };
  }

  // ---- figures ---------------------------------------------------------------------------------------------------

  // A painted miniature person standing on y = 0, facing +z, at true proportions for a height of h metres (about
  // 1.75 m, scaled by the model's scale). Coloured per vertex: skin, hair, top, bottom, shoes, and coat if given.
  // pose: stand, walk, wait (hands clasped), case (a briefcase in the right hand), phone, sign. detail adds a nose,
  // ears and eyes for figures seen close.
  function figure(THREE, o = {}) {
    const S = (o.scale || 1) * (o.height || 1.75) / 1.75, seg = o.detail ? 2 : 1;
    const C = k => new THREE.Color(o[k] || { skin: '#c99a7a', hair: '#3a2a20', top: '#355c8a', bottom: '#2f2f36', shoes: '#1d1a18', coatColor: '#4a4a52', accent: '#222', hatColor: '#2a2a2a' }[k]);
    const parts = [];
    const add = (geo, color, m) => {
      if (m) geo.applyMatrix4(m);
      // RGBA, since the tracer's merge drops a colour attribute of three components
      const n = geo.attributes.position.count, col = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { col[i * 4] = color.r; col[i * 4 + 1] = color.g; col[i * 4 + 2] = color.b; col[i * 4 + 3] = 1; }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
      for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) geo.deleteAttribute(k);
      parts.push(geo.index ? geo.toNonIndexed() : geo);
    };
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    // a limb between two points
    const limb = (a, b, r, color, rb) => {
      const len = a.distanceTo(b);
      const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len), 3 * seg, 7 * seg);
      if (rb) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = (p.getY(i) + len / 2 + r) / (len + 2 * r); const k = 1 + (rb / r - 1) * (1 - t); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); }
      const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
      m.compose(a.clone().add(b).multiplyScalar(0.5), q, V(1, 1, 1));
      add(g, color, m);
    };
    const ell = (c, rx, ry, rz, color, ws = 10, hs = 8) => {
      const g = new THREE.SphereGeometry(1, ws * seg, hs * seg);
      add(g, color, new THREE.Matrix4().compose(c, new THREE.Quaternion(), V(rx, ry, rz)));
    };
    const lathe = (pts, sz, color, y0, segs = 10) => {
      const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), segs * seg);
      add(g, color, new THREE.Matrix4().compose(V(0, y0, 0), new THREE.Quaternion(), V(1, 1, sz)));
    };
    const pose = o.pose || 'stand', walk = pose === 'walk' ? (o.stride ?? 0.35) : 0, female = o.sex === 'f';
    const skin = C('skin'), hair = C('hair'), top = C('top'), bottom = C('bottom'), shoes = C('shoes');
    const hipY = 0.9, shY = 1.43, hipX = female ? 0.095 : 0.09;
    // legs and shoes, swung about the hip when walking
    for (const s of [-1, 1]) {
      const sw = walk * s, hip = V(s * hipX, hipY, 0);
      const knee = hip.clone().add(V(0, -0.43 * Math.cos(sw), 0.43 * Math.sin(sw)));
      const ank = knee.clone().add(V(0, -0.41 * Math.cos(sw * 0.6), 0.41 * Math.sin(sw * 0.6)));
      limb(hip, knee, 0.066, bottom, 0.075); limb(knee, ank, 0.05, bottom, 0.062);
      const sh = new THREE.Matrix4().compose(V(ank.x, Math.max(0.04, ank.y - 0.05), ank.z + 0.05), new THREE.Quaternion().setFromEuler(new THREE.Euler(-sw * 0.3, 0, 0)), V(0.05, 0.045, 0.13));
      const g = new THREE.SphereGeometry(1, 8 * seg, 6 * seg); add(g, shoes, sh);
    }
    // torso, with a coat or a skirt when asked
    const torso = [[0.001, 0], [0.165, 0.0], [0.17, 0.08], [0.15, 0.2], [0.165, 0.34], [0.185, 0.46], [0.17, 0.52], [0.09, 0.56], [0.001, 0.57]];
    lathe(torso, 0.6, top, hipY - 0.04);
    if (o.coat) lathe([[0.001, 0], [0.2, 0], [0.19, 0.3], [0.175, 0.62], [0.19, 0.95], [0.2, 1.06], [0.1, 1.1], [0.001, 1.11]], 0.62, C('coatColor'), 0.5);
    if (female && o.skirt) lathe([[0.001, 0], [0.22, 0], [0.17, 0.25], [0.15, 0.4], [0.001, 0.41]], 0.75, bottom, 0.5);
    // neck and head
    limb(V(0, shY - 0.02, 0), V(0, shY + 0.08, 0.005), 0.05, skin);
    const head = V(0, 1.62, 0.01);
    ell(head, 0.082, 0.112, 0.1, skin, 12, 10);
    // hair: a cap over the top and back, longer when asked
    const hl = o.hairLength ?? (female ? 0.6 : 0.15);
    const cap = new THREE.SphereGeometry(1, 12 * seg, 8 * seg, 0, Math.PI * 2, 0, Math.PI * (0.42 + hl * 0.25));
    add(cap, hair, new THREE.Matrix4().compose(head.clone().add(V(0, 0.012, -0.012)), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, 0, 0)), V(0.088, 0.118, 0.106)));
    if (hl > 0.4) ell(head.clone().add(V(0, -0.07, -0.05)), 0.085, 0.13 * hl, 0.05, hair);
    if (o.detail) {
      ell(head.clone().add(V(0, -0.01, 0.1)), 0.014, 0.024, 0.02, skin, 6, 5);
      for (const s of [-1, 1]) {
        ell(head.clone().add(V(s * 0.08, 0, 0.0)), 0.012, 0.026, 0.018, skin, 6, 5);
        ell(head.clone().add(V(s * 0.032, 0.022, 0.087)), 0.011, 0.007, 0.006, new THREE.Color('#1b1512'), 6, 4);
        ell(head.clone().add(V(s * 0.033, 0.042, 0.088)), 0.02, 0.004, 0.006, hair, 6, 4);
      }
      ell(head.clone().add(V(0, -0.055, 0.088)), 0.022, 0.006, 0.008, new THREE.Color(o.lips || '#9a5a52'), 6, 4);
    }
    // arms by pose: shoulder, elbow, wrist for each side
    const arms = { stand: [[0.04, -0.29, 0.02], [0.05, -0.26, 0.04]], wait: [[0.03, -0.28, 0.06], [-0.1, -0.12, 0.17]],
      phone: [[0.03, -0.27, 0.06], [-0.07, 0.0, 0.2]], case: [[0.03, -0.29, 0.01], [0.04, -0.27, 0.02]],
      sign: [[0.06, 0.12, 0.1], [0.02, 0.3, 0.06]], walk: [[0.03, -0.28, 0.0], [0.03, -0.26, 0.0]] };
    for (const s of [-1, 1]) {
      const sh = V(s * 0.19, shY - 0.03, 0);
      const [e, w] = arms[pose] || arms.stand;
      let el = sh.clone().add(V(s * e[0], e[1], e[2])), wr = el.clone().add(V(-s * w[0] * 0.3 + s * 0.01, w[1], w[2]));
      if (pose === 'walk') { const k = -walk * s * 0.9; el = sh.clone().add(V(s * 0.03, -0.28 * Math.cos(k), 0.28 * Math.sin(k))); wr = el.clone().add(V(s * 0.01, -0.26 * Math.cos(k * 1.3), 0.26 * Math.sin(k * 1.3))); }
      if (pose === 'wait' || pose === 'phone') wr = el.clone().add(V(-s * Math.abs(w[0]), w[1], w[2]));
      ell(sh, 0.07, 0.065, 0.065, o.coat ? C('coatColor') : top);
      limb(sh, el, 0.045, o.coat ? C('coatColor') : top, 0.052); limb(el, wr, 0.037, o.coat ? C('coatColor') : top, 0.043);
      const hand = wr.clone().add(wr.clone().sub(el).normalize().multiplyScalar(0.06));
      ell(hand, 0.03, 0.05, 0.022, skin, 7, 6);
      if (pose === 'case' && s === 1) {
        const bx = new THREE.BoxGeometry(0.1, 0.32, 0.42);
        add(bx, C('accent'), new THREE.Matrix4().makeTranslation(hand.x + 0.02, hand.y - 0.2, hand.z));
      }
      if (pose === 'phone' && s === 1) add(new THREE.BoxGeometry(0.075, 0.15, 0.012), new THREE.Color('#111'), new THREE.Matrix4().makeTranslation(hand.x - 0.05, hand.y + 0.04, hand.z + 0.03));
    }
    if (pose === 'sign') add(new THREE.BoxGeometry(0.6, 0.4, 0.01), C('accent'), new THREE.Matrix4().makeTranslation(0, shY + 0.42, 0.12));
    if (o.hat) lathe([[0.001, 0.0], [0.15, 0], [0.15, 0.012], [0.095, 0.015], [0.09, 0.11], [0.001, 0.115]], 1, C('hatColor'), head.y + 0.06);
    const geo = THREE.BufferGeometryUtils.mergeGeometries(parts);
    geo.scale(S, S, S);
    return geo;
  }

  // Many figures merged into one mesh: list holds { x, y, z, rot, ...figure options }. Figures with the same options
  // share one built geometry, so a crowd of thousands builds in a moment.
  function crowd(THREE, list, material) {
    const cache = new Map(), geos = [];
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (const f of list) {
      const { x = 0, y = 0, z = 0, rot = 0, lean = 0, ...opts } = f;
      const key = JSON.stringify(opts);
      if (!cache.has(key)) cache.set(key, figure(THREE, opts));
      const g = cache.get(key).clone();
      m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(lean, rot, 0)), new THREE.Vector3(1, 1, 1));
      g.applyMatrix4(m);
      geos.push(g);
    }
    const geo = THREE.BufferGeometryUtils.mergeGeometries(geos);
    return new THREE.Mesh(geo, material);
  }

  // people's colours, from life: skin tones, hair, and everyday clothes
  const PALETTE = {
    skin: ['#f1c7a6', '#e0ac88', '#c99a7a', '#a8775a', '#8a5a3e', '#6b4430', '#4e3022', '#d9b08c'],
    hair: ['#1b1411', '#2e211a', '#4a3324', '#6e4b2e', '#a07a4c', '#c9a46a', '#8a8580', '#d8d2c8'],
    top: ['#355c8a', '#8a2f2f', '#e8e4dc', '#3c5a3a', '#c9a24a', '#5a4a6e', '#2a2a30', '#b8653a', '#7a8a9a', '#d9c7a8', '#9a3a5a', '#3a6a7a'],
    bottom: ['#2f2f36', '#3a4a6a', '#5a4a3a', '#1e1e22', '#6a6a70', '#8a7a5a', '#2a3a5a'],
    shoes: ['#1d1a18', '#3a2a1e', '#e8e4dc', '#5a5a5a'],
  };
  // an everyday person's options from a seed
  function person(seed, extra = {}) {
    const r = k => hash(seed, k, 77);
    const pick = (arr, k) => arr[Math.floor(r(k) * arr.length) % arr.length];
    const female = r(1) < 0.5;
    return {
      sex: female ? 'f' : 'm', skin: pick(PALETTE.skin, 2), hair: pick(PALETTE.hair, 3), top: pick(PALETTE.top, 4),
      bottom: pick(PALETTE.bottom, 5), shoes: pick(PALETTE.shoes, 6), height: (female ? 1.63 : 1.76) + (r(7) - 0.5) * 0.16,
      hairLength: female ? 0.4 + r(8) * 0.6 : r(8) * 0.3, coat: r(9) < 0.3, coatColor: pick(PALETTE.top, 10),
      ...extra,
    };
  }

  return { create, camera, split, environment, studio, materials, figure, crowd, person, PALETTE, LENS, noise, fbm, hash, pixels, normals, canvas, texture };
});
