// Warp: a whole three.js scene pulled into one point, as if a drain had opened there. Every material given to
// Warp.add bends its vertices in world space by the same field, so a figure, the furniture, the walls and the shadows
// they throw all stretch toward the point together, twisting as they go.
//
//   const wp = Warp.create(THREE);
//   wp.add(root);                              // every mesh under root, with matching shadow materials
//   wp.set({ at, normal, reach: 0.8, twist: 1.5, power: 2.4 });
//   lamp.position.copy(wp.point(lampHome));    // a light moves with what holds it
//
// reach is the distance in metres at which things have come half way in, and 0 leaves the scene at rest. power is how
// sharply that falls off. twist turns things about the normal, in radians at the point. What lies behind the point
// is drawn round to the side the normal faces, so it all goes in through the front. bend is how strongly.
//
// A mesh's userData.warp scales the reach for it (1), warpSharp the power and warpTwist the twist, and userData.still
// leaves it out, as for a sky. userData.warpFold 0 keeps it out of the fold and the ring, for a figure standing where the
// ground is still flat, who would be squashed with it. amount(root, a) changes warp later. A vertex attribute aHold
// (0 to 1) holds part of a mesh back while hold is 1.
//
// fold ({ at, start, k }) curls the ground up round a point like the inside of a ball of radius 1/k, from start metres
// out, before anything is drawn in. ring ({ r, high, wide }) sends a swell out along it. null takes either away.
// Geometry has to be cut finely enough to bend: about a vertex every 3 cm near the point.
const Warp = (function () {
  'use strict';
  const GLSL = `
    uniform vec3 wC, wN; uniform float wR, wTw, wPow, wBend, wAmt, wSh, wSp, wHold; uniform vec3 wF, wRing; uniform vec2 wFk; uniform float wFa;
    vec3 foldAt(vec3 p) {
      if (wFa < 0.5 || (wFk.y < 1e-4 && wRing.y < 1e-4)) return p;
      vec2 o = p.xz - wF.xz; float h = length(o) + 1e-5; o /= h; float y = p.y - wF.y;
      y += wRing.y * exp(-pow((h - wRing.x) / wRing.z, 2.0)) * (0.35 + y);
      if (wFk.y > 1e-4) { float k = wFk.y, far = max(0.0, h - wFk.x), a = 2.7 * tanh(k * far / 2.7); y /= 1.0 + 0.8 * max(0.0, y) * k; h = min(h, wFk.x) + (1.0 / k - y) * sin(a); y = 1.0 / k - (1.0 / k - y) * cos(a); }
      return vec3(wF.x + o.x * h, wF.y + y, wF.z + o.y * h);
    }
    vec3 warpAt(vec3 p, float amt) {
      p = foldAt(p);
      float R = wR * amt;
      if (R < 1e-4) return p;
      vec3 v = p - wC; float d = length(v) + 1e-6;
      float q = pow(d / R, wPow * wSh), k = q / (1.0 + q);
      float pull = 1.0 - k, a = wTw * wSp * pull;
      vec3 u = v / d;
      u = u * cos(a) + cross(wN, u) * sin(a) + wN * dot(wN, u) * (1.0 - cos(a));
      u = normalize(mix(u, wN, clamp(pull * pull * wBend, 0.0, 0.97)));
      return wC + u * d * k;
    }`;
  function create(THREE) {
    const U = { wC: { value: new THREE.Vector3() }, wN: { value: new THREE.Vector3(0, 0, 1) }, wR: { value: 0 }, wTw: { value: 0 }, wPow: { value: 2.4 }, wBend: { value: 0.8 }, wHold: { value: 1 }, wF: { value: new THREE.Vector3() }, wFk: { value: new THREE.Vector2() }, wRing: { value: new THREE.Vector3(0, 0, 1) } };
    function patch(mat, mesh, lit) {
      const amt = { value: mesh.userData.warp ?? 1 }, sh1 = { value: mesh.userData.warpSharp ?? 1 }, sp1 = { value: mesh.userData.warpTwist ?? 1 }, fold1 = { value: mesh.userData.warpFold ?? 1 }, held = !!mesh.geometry.attributes.aHold;
      (mesh.userData.warpU = mesh.userData.warpU || []).push(amt);
      const before = mat.onBeforeCompile, key = mat.customProgramCacheKey ? mat.customProgramCacheKey.call(mat) : '';
      mat.onBeforeCompile = (sh, r) => {
        if (before) before.call(mat, sh, r);
        Object.assign(sh.uniforms, U, { wAmt: amt, wSh: sh1, wSp: sp1, wFa: fold1 });
        const hold = held ? 'wAmt * (1.0 - aHold * wHold)' : 'wAmt';
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + (held ? 'attribute float aHold;\n' : '') + GLSL)
          .replace('#include <project_vertex>', `
          { mat4 mm = modelMatrix;
            #ifdef USE_INSTANCING
              mm = modelMatrix * instanceMatrix;
            #endif
            vec3 wp0 = (mm * vec4(transformed, 1.0)).xyz; float am = ${hold};
            vec3 q0 = warpAt(wp0, am);
            ${lit ? `vec3 wn = normalize(mat3(modelMatrix) * objectNormal), up = abs(wn.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
            vec3 t1 = normalize(cross(wn, up)), t2 = cross(wn, t1);
            vec3 n2 = cross(warpAt(wp0 + t1 * 0.004, am) - q0, warpAt(wp0 + t2 * 0.004, am) - q0);
            if (dot(n2, n2) > 1e-16) { transformedNormal = normalize(mat3(viewMatrix) * normalize(n2)); 
              #ifdef FLIP_SIDED
                transformedNormal = -transformedNormal;
              #endif
              vNormal = transformedNormal; }` : ''}
            transformed = (inverse(mm) * vec4(q0, 1.0)).xyz; }
          #include <project_vertex>`);
      };
      mat.customProgramCacheKey = () => key + 'warp' + (held ? 'h' : '') + (lit ? 'l' : 'd');
      return mat;
    }
    function add(root) {
      root.traverse(o => {
        if (!o.isMesh || o.userData.warpU || o.userData.still) return;
        const own = o.material.clone();
        if (o.material.onBeforeCompile) { own.onBeforeCompile = o.material.onBeforeCompile; own.customProgramCacheKey = o.material.customProgramCacheKey; }
        o.material = patch(own, o, !own.isMeshBasicMaterial);
        const dm = new THREE.MeshDepthMaterial({ side: own.side });
        if (own.alphaTest && own.map) { dm.map = own.map; dm.alphaTest = own.alphaTest; }
        o.customDepthMaterial = patch(dm, o, false);
        o.frustumCulled = false;
      });
      return root;
    }
    function set({ at, normal, reach, twist, power, bend, hold, fold, ring }) {
      if (fold !== undefined) { U.wFk.value.set(fold ? fold.start : 0, fold ? fold.k : 0); if (fold) U.wF.value.copy(fold.at); }
      if (ring !== undefined) U.wRing.value.set(ring ? ring.r : 0, ring ? ring.high : 0, ring ? ring.wide : 1);
      if (hold !== undefined) U.wHold.value = hold;
      if (at) U.wC.value.copy(at); if (normal) U.wN.value.copy(normal).normalize();
      if (reach !== undefined) U.wR.value = reach; if (twist !== undefined) U.wTw.value = twist;
      if (power !== undefined) U.wPow.value = power; if (bend !== undefined) U.wBend.value = bend;
    }
    // where a point goes, the same sum as the shader's
    function folded(p) {
      const k = U.wFk.value.y, h0 = U.wFk.value.x, c = U.wF.value; if (k < 1e-4) return p.clone();
      const x = p.x - c.x, z = p.z - c.z, h = Math.hypot(x, z) + 1e-5, a = 2.7 * Math.tanh(k * Math.max(0, h - h0) / 2.7), y0 = p.y - c.y, y = y0 / (1 + 0.8 * Math.max(0, y0) * k), g = Math.min(h, h0) + (1 / k - y) * Math.sin(a);
      return new THREE.Vector3(c.x + x / h * g, c.y + 1 / k - (1 / k - y) * Math.cos(a), c.z + z / h * g);
    }
    function point(p, amt = 1) {
      p = folded(p); const R = U.wR.value * amt; if (R < 1e-4) return p.clone();
      const N = U.wN.value, v = p.clone().sub(U.wC.value), d = v.length() + 1e-6, q = Math.pow(d / R, U.wPow.value), k = q / (1 + q), pull = 1 - k;
      const u = v.divideScalar(d).applyAxisAngle(N, U.wTw.value * pull).lerp(N, Math.min(0.97, pull * pull * U.wBend.value)).normalize();
      return U.wC.value.clone().addScaledVector(u, d * k);
    }
    const amount = (mesh, a) => mesh.traverse(o => (o.userData.warpU || []).forEach(u => { u.value = a; }));
    return { add, set, point, amount, uniforms: U };
  }
  return { create };
})();
