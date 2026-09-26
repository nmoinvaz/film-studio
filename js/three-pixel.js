// ThreePixel: helpers for films that break out of the pixel frame into three.js (r128 or later).
//
//   pane      a plane that shows the pixel canvas and exactly fills a perspective camera's view
//   shatter   glass shards cut along Transitions.cracks cells, textured with a pixel frame
//   pixelPass a final pass that pixelates, snaps colours to a palette and dithers, so a 3D render can
//             melt back into pixel art (and a pixel frame can resolve into HD)
//
// Nothing here owns the render loop: call the pieces from your own draw(t).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ThreePixel = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

  // a crisp CanvasTexture for a pixel canvas (call texture.needsUpdate = true after redrawing it)
  function pixelTexture(THREE, canvas) {
    const t = new THREE.CanvasTexture(canvas);
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace; else t.encoding = THREE.sRGBEncoding;
    return t;
  }

  // A plane of width x height world units showing `texture`, and the distance at which it exactly
  // fills a camera with vertical field of view `fov` (degrees). Put the camera at z = distance.
  function pane(THREE, texture, { width = 16, height = 9, fov = 40 } = {}) {
    const mat = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false, fog: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
    const distance = (height / 2) / Math.tan(fov * Math.PI / 360);
    return { mesh, distance, width, height };
  }

  // Shards cut from `cells` (pixel polygons, e.g. Transitions.cracks(...).cells) of a pw x ph pixel
  // frame, laid over a width x height pane. Returns { group, shards, place(tau) } where place(tau) moves
  // them `tau` seconds after the break: centre pieces fly fastest, toward the camera, spinning.
  function shatter(THREE, texture, cells, { pw, ph, width = 16, height = 9, depth = 0.07, impact = null, speed = 1 } = {}) {
    const toPane = (x, y) => [(x / pw - 0.5) * width, (0.5 - y / ph) * height];
    const clip = pts => {
      const edges = [[p => p[0] >= 0, (a, b) => a[0] / (a[0] - b[0])], [p => p[0] <= pw, (a, b) => (pw - a[0]) / (b[0] - a[0])],
        [p => p[1] >= 0, (a, b) => a[1] / (a[1] - b[1])], [p => p[1] <= ph, (a, b) => (ph - a[1]) / (b[1] - a[1])]];
      let out = pts;
      for (const [inside, cut] of edges) {
        const src = out;
        out = [];
        for (let i = 0; i < src.length; i++) {
          const a = src[i], b = src[(i + 1) % src.length], ia = inside(a), ib = inside(b);
          if (ia) out.push(a);
          if (ia !== ib) { const u = cut(a, b); out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); }
        }
        if (!out.length) break;
      }
      return out;
    };
    const mat = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false, fog: false, side: THREE.DoubleSide });
    const group = new THREE.Group(), shards = [];
    const [ix, iy] = impact ? toPane(impact[0], impact[1]) : [0, 0];
    cells.forEach((cell, k) => {
      const pts = clip(cell.pts);
      if (pts.length < 3) return;
      const pl = pts.map(p => toPane(p[0], p[1]));
      const cx = pl.reduce((s, p) => s + p[0], 0) / pl.length, cy = pl.reduce((s, p) => s + p[1], 0) / pl.length;
      const shape = new THREE.Shape(pl.map(p => new THREE.Vector2(p[0] - cx, p[1] - cy)));
      const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
      geo.translate(0, 0, -depth);
      const pos = geo.attributes.position, uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + cx) / width + 0.5, (pos.getY(i) + cy) / height + 0.5);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(cx, cy, 0);
      group.add(mesh);
      const dx = cx - ix, dy = cy - iy, r = Math.hypot(dx, dy) || 1e-3;
      shards.push({ mesh, cx, cy, r, dir: [dx / r, dy / r], axis: new THREE.Vector3(hash(k) - 0.5, hash(k + 1) - 0.5, hash(k + 2) - 0.5).normalize(),
        spin: 1.5 + hash(k + 3) * 4, vr: 1.2 + 11 * Math.exp(-r / 2.6) + hash(k + 4) * 1.5, vz: 2 + 10 * Math.exp(-r / 2.4) + hash(k + 5) * 3 });
    });
    // a fast burst that settles into slow motion
    function place(tau) {
      for (const s of shards) {
        const d = tau <= 0 ? 0 : (0.25 * (1 - Math.exp(-6 * tau)) + 0.32 * tau) * speed;
        s.mesh.position.set(s.cx + s.dir[0] * s.vr * d, s.cy + s.dir[1] * s.vr * d - 0.35 * Math.max(0, tau) ** 2, s.vz * d);
        s.mesh.quaternion.setFromAxisAngle(s.axis, s.spin * d);
      }
    }
    place(0);
    return { group, shards, place, material: mat };
  }

  // Render `scene` to an offscreen target, then draw it to the screen through a pass that can
  // pixelate (cell = screen pixels per art pixel) and snap to a palette with ordered dithering.
  // palette: ['#hex', ...]. Colours stay linear in the target and are converted to sRGB here.
  function pixelPass(THREE, renderer, { palette = [] } = {}) {
    const cols = palette.map(h => new THREE.Color(h));
    while (cols.length < 1) cols.push(new THREE.Color('#000000'));
    const n = cols.length;
    const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const mat = new THREE.ShaderMaterial({
      uniforms: { tScene: { value: rt.texture }, res: { value: new THREE.Vector2(2, 2) }, cell: { value: 1 }, quant: { value: 0 }, dither: { value: 1 },
        pal: { value: cols.map(c => new THREE.Vector3(c.r, c.g, c.b)) } },
      depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tScene; uniform vec2 res; uniform float cell, quant, dither; uniform vec3 pal[${n}]; varying vec2 vUv;
        vec3 toSRGB(vec3 c){ c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
        float bayer4(vec2 p){ p = mod(p, 4.0); float a = mod(p.x, 2.0), b = mod(p.y, 2.0), c = floor(p.x / 2.0), d = floor(p.y / 2.0);
          return (4.0 * (2.0 * a * (1.0 - b) + 3.0 * a * b + (1.0 - a) * b) + (2.0 * c * (1.0 - d) + 3.0 * c * d + (1.0 - c) * d) + 0.5) / 16.0; }
        void main(){
          vec2 fc = gl_FragCoord.xy, uv = vUv;
          if (cell > 1.0) uv = (floor(fc / cell) + 0.5) * cell / res;
          vec3 s = toSRGB(texture2D(tScene, uv).rgb);
          if (quant > 0.0) {
            vec3 q = s + (bayer4(floor(fc / max(cell, 1.0))) - 0.5) * 0.14 * dither;
            vec3 best = pal[0]; float bd = 1e9;
            for (int i = 0; i < ${n}; i++) { vec3 d = q - pal[i]; float e = dot(d * vec3(0.9, 1.2, 0.7), d); if (e < bd) { bd = e; best = pal[i]; } }
            s = mix(s, best, quant);
          }
          gl_FragColor = vec4(s, 1.0);
        }`,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), fsScene = new THREE.Scene(), fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    quad.frustumCulled = false;
    fsScene.add(quad);
    return {
      target: rt,
      setSize(w, h) { rt.setSize(w, h); mat.uniforms.res.value.set(w, h); },
      // opts: { cell, quant, dither } where quant 0..1 blends toward the palette
      render(scene, camera, opts = {}) {
        mat.uniforms.cell.value = opts.cell || 1;
        mat.uniforms.quant.value = opts.quant || 0;
        mat.uniforms.dither.value = opts.dither ?? 1;
        renderer.setRenderTarget(rt);
        renderer.clear();
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        renderer.render(fsScene, fsCam);
      },
    };
  }

  return { pixelTexture, pane, shatter, pixelPass };
});
