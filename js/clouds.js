// Clouds: a ring of real clouds round a clearing, marched as a volume behind everything else in a three.js scene. They have
// billowing sides, let the light through at their edges and shade themselves, and can be lit from inside by lightning.
//
//   const sky = Clouds.create(THREE, { clear: 6, floor: -5, top: 9 });
//   scene.add(sky.mesh);
//   sky.set({ sun: [0.1, 0.4, -0.9], light: [1.6, 0.9, 0.5], low: [0.1, 0.07, 0.14], high: [0.3, 0.3, 0.45] });
//   sky.flash(0, [x, y, z], 3);      // up to three at once, 0 puts one out
//   sky.expo = (k + 0.5) / n;        // which of a frame's n exposures this is
//
// clear is how far from centre the air is open, floor the top of the bank of cloud below and top the highest tower. head,
// [x, y, z, radius], is one more cloud standing in the clearing with its top at y. The march starts at a different depth
// in each pixel and each exposure, so it needs a frame made of eight or more to be smooth.
// The clouds are drawn where nothing solid is, whatever its depth, so keep solid things inside the clearing.
//
//   new THREE.Mesh(Clouds.bolt(THREE, { from: [x, 15, z], to: [x, -5, z], seed: 3 }), brightMaterial)
//
// is a stroke of lightning: one jagged channel that forks and thins as it goes. width is the channel's radius and forks how
// many branches leave it. Start it above the frame, so it never begins in mid-air, and end it down in the cloud.
const Clouds = (function () {
  'use strict';
  // lumps at three sizes in r, g and b, and a slow swell in a, all repeating
  function noise(THREE, N, seed) {
    let s = seed; const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }, out = new Uint8Array(N * N * N * 4);
    [4, 8, 16].forEach((f, c) => { const P = Array.from({ length: f * f * f }, () => [rnd(), rnd(), rnd()]);
      for (let z = 0, o = c; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o += 4) { const X = x / N * f, Y = y / N * f, Z = z / N * f, i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z); let d = 9;
        for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let g = -1; g < 2; g++) { const q = P[((i + a + f) % f) + f * (((j + b + f) % f) + f * ((k + g + f) % f))], u = i + a + q[0] - X, v = j + b + q[1] - Y, w = k + g + q[2] - Z; d = Math.min(d, u * u + v * v + w * w); }
        out[o] = 255 * Math.max(0, 1 - Math.sqrt(d)); } });
    const L = [4, 8].map(f => [f, Array.from({ length: f * f * f }, rnd)]), ease = v => v * v * (3 - 2 * v);
    for (let z = 0, o = 3; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o += 4) { let v = 0; for (const [f, P] of L) { const X = x / N * f, Y = y / N * f, Z = z / N * f, i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z), u = ease(X - i), w = ease(Y - j), h = ease(Z - k), at = (a, b, c) => P[((i + a) % f) + f * (((j + b) % f) + f * ((k + c) % f))], l = (a, b, t) => a + (b - a) * t;
      v += (f === 4 ? 0.72 : 0.28) * l(l(l(at(0, 0, 0), at(1, 0, 0), u), l(at(0, 1, 0), at(1, 1, 0), u), w), l(l(at(0, 0, 1), at(1, 0, 1), u), l(at(0, 1, 1), at(1, 1, 1), u), w), h); } out[o] = 255 * v; }
    const t = new THREE.Data3DTexture(out, N, N, N); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
  }
  function create(THREE, { clear = 6, floor = -5, top = 9, centre = [0, -2], far = 32, head = null, steps = 34, seed = 7, radius = 35 } = {}) {
    const v3 = (...a) => new THREE.Vector3(...a), U = { tN: { value: noise(THREE, 64, seed) }, sun: { value: v3(0, 1, 0) }, light: { value: v3(1, 1, 1) }, low: { value: v3(0.1, 0.1, 0.2) }, high: { value: v3(0.3, 0.35, 0.5) }, haze: { value: v3(0, 0, 0) }, shape: { value: new THREE.Vector4(clear, floor, top, far) }, mid: { value: new THREE.Vector2(...centre) }, head: { value: new THREE.Vector4(...(head || [0, -99, 0, 1])) }, fp: { value: [v3(), v3(), v3()] }, fk: { value: [0, 0, 0] }, fc: { value: v3(0.55, 0.7, 1.35) }, expo: { value: 0.5 }, k: { value: 1 } };
    const mat = new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, defines: { STEPS: steps },
      vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); }',
      fragmentShader: `precision highp float; precision highp sampler3D; varying vec3 vP; uniform sampler3D tN; uniform vec3 sun, light, low, high, haze, fc, fp[3]; uniform vec4 shape, head; uniform vec2 mid; uniform float fk[3], expo, k;
        // how high the cloud stands over a place, then how thick it is at p
        float roof(vec2 q) { vec2 c = q - mid; float r = length(c), n = texture(tN, vec3(q.x * 0.031, 0.42, q.y * 0.031)).a, m = texture(tN, vec3(q.y * 0.083, 0.17, q.x * 0.083)).a, h = mix(shape.y + 1.5 * m, shape.z, smoothstep(0.38, 0.66, n + 0.2 * (m - 0.5))); h = mix(shape.y + 1.1 * m, h, smoothstep(shape.x, shape.x + 2.4, r + 1.6 * (m - 0.5))); float s = length(q - head.xz); return max(h, head.y - 0.07 * s * s - 9.0 * smoothstep(head.w * 0.75, head.w * 1.25, s + 0.8 * (m - 0.5))); }
        float thick(vec3 p, float fine) { if (p.y > shape.z) return 0.0; vec4 v = texture(tN, p * 0.052 + 0.13); float near = smoothstep(head.w, head.w + 2.0, length(p.xz - head.xz)); vec2 q = p.xz + near * 5.0 * (v.ra - 0.48); float b = clamp((roof(q) - p.y) / mix(0.7, 2.6, near), 0.0, 1.0); if (b <= 0.0) return 0.0;
          vec4 w = texture(tN, p * vec3(0.1, 0.115, 0.1)); float d = b - (1.0 - smoothstep(0.18, 0.72, w.r * 0.6 + w.g * 0.27 + w.b * 0.13)) * 0.9; if (fine > 0.0 && d > -0.12) { vec4 s = texture(tN, p * 0.41 + 0.31); d -= fine * (0.7 - s.r * 0.6 - s.g * 0.32 - s.b * 0.2) * 0.42 * (1.0 - smoothstep(0.05, 0.55, d)); } return smoothstep(0.0, 0.16, d); }
        void main() { vec3 rd = normalize(vP), ro = cameraPosition; float t0 = 0.7, t1 = shape.w, j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + expo), T = 1.0; vec3 c = vec3(0.0); float mu = dot(rd, sun), ph = 0.55 + 0.45 * mu * mu + 1.4 * pow(max(0.0, mu), 12.0);
          for (int i = 0; i < STEPS; i++) { float u = (float(i) + j) / float(STEPS), t = mix(t0, t1, u * (0.45 + 0.55 * u)), dt = (t1 - t0) / float(STEPS) * (0.45 + 1.1 * u); vec3 p = ro + rd * t; float d = thick(p, 1.0); if (d < 0.004) continue;
            float od = 0.0; od += thick(p + sun * 0.22, 1.0) * 0.4; od += thick(p + sun * 0.65, 0.0) * 0.6; od += thick(p + sun * 1.5, 0.0) * 1.1; od += thick(p + sun * 3.2, 0.0) * 1.8;
            float lit = max(exp(-od * 1.5), 0.42 * exp(-od * 0.42)), open = 1.0 - 0.6 * thick(p + vec3(0.0, 0.7, 0.0), 0.0) - 0.22 * thick(p + vec3(0.0, 1.9, 0.0), 0.0);
            vec3 e = light * lit * ph + mix(low, high, clamp(open, 0.0, 1.0)) * (0.55 + 0.45 * open);
            for (int q = 0; q < 3; q++) if (fk[q] > 0.001) { vec3 f = fp[q] - p; float r2 = dot(f, f); f /= sqrt(r2) + 0.001; float s = exp(-1.1 * (thick(p + f * 0.4, 0.0) * 0.7 + thick(p + f * 1.3, 0.0) * 1.2)); e += fc * fk[q] * (0.3 + 1.0 * s) / (1.6 + 0.05 * r2 + 0.004 * r2 * r2); }
            e = mix(haze, e, exp(-t * 0.02)); float a = 1.0 - exp(-d * 3.4 * dt); c += T * a * e; T *= 1.0 - a; if (T < 0.015) break; }
          gl_FragColor = vec4(c * k, (1.0 - T) * k); }` });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 20), mat); mesh.frustumCulled = false; mesh.renderOrder = -1; mesh.userData.still = true;
    return { mesh, uniforms: U, set(o) { for (const n in o) if (n === 'sun') U.sun.value.set(...o.sun).normalize(); else if (Array.isArray(o[n])) U[n].value.set(...o[n]); else U[n].value = o[n]; }, flash(i, at, power) { U.fk.value[i] = power; if (power) U.fp.value[i].set(...at); }, set expo(v) { U.expo.value = v; } };
  }
  function bolt(THREE, { from, to, seed = 1, width = 0.03, forks = 7 } = {}) {
    let s = seed * 7919 + 13; const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }, V = (x, y, z) => new THREE.Vector3(x, y, z), out = [], index = [];
    for (let i = 0; i < 5; i++) rnd();
    const a0 = V(...from), b0 = V(...to), long = a0.distanceTo(b0), down = b0.clone().sub(a0).normalize();
    const jag = (a, b, n, amp) => { let p = [a, b]; for (let k = 0; k < n; k++, amp *= 0.56) p = p.flatMap((q, i) => i ? [p[i - 1].clone().lerp(q, 0.35 + 0.3 * rnd()).add(V(rnd() - 0.5, (rnd() - 0.5) * 0.4, rnd() - 0.5).multiplyScalar(amp)), q] : [q]); return p; };
    // a five-sided tube along the points, from one radius to another
    const strand = (p, r0, r1) => { const base = out.length / 3; p.forEach((q, i) => { const d = p[Math.min(p.length - 1, i + 1)].clone().sub(p[Math.max(0, i - 1)]).normalize(), u = d.clone().cross(Math.abs(d.z) < 0.9 ? V(0, 0, 1) : V(1, 0, 0)).normalize(), w = d.clone().cross(u), r = r0 + (r1 - r0) * (i / (p.length - 1)) ** 0.8;
      for (let k = 0; k < 5; k++) { const a = k / 5 * 2 * Math.PI, v = q.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r); out.push(v.x, v.y, v.z); if (i) { const A = base + (i - 1) * 5 + k, B = base + (i - 1) * 5 + (k + 1) % 5; index.push(A, A + 5, B, B, A + 5, B + 5); } } }); };
    const fork = (a, dir, far, r, again) => { const p = jag(a, a.clone().addScaledVector(dir, far), again ? 5 : 4, far * 0.2); strand(p, r, width * 0.03); if (again) for (const u of [0.3, 0.55, 0.75]) fork(p[Math.floor(u * (p.length - 1))], dir.clone().add(V((rnd() - 0.5) * 1.5, -0.2 - rnd() * 0.3, (rnd() - 0.5) * 0.6)).normalize(), far * (0.22 + 0.25 * rnd()), r * 0.5, false); };
    const main = jag(a0, b0, 6, long * 0.13); strand(main, width, width * 0.55);
    for (let i = 0; i < forks; i++) { const k = Math.floor((0.2 + 0.7 * i / forks + 0.05 * rnd()) * main.length), side = i % 2 ? 1 : -1; fork(main[k], down.clone().multiplyScalar(0.75).add(V(side * (0.5 + 0.5 * rnd()), 0, (rnd() - 0.5) * 0.5)).normalize(), long * (0.08 + 0.13 * rnd()), width * 0.37, true); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); g.setIndex(index); g.computeVertexNormals(); return g;
  }
  return { create, bolt };
})();
