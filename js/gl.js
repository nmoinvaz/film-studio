// Gl: full-screen fragment shaders on their own WebGL2 canvas, for the fields a 2D canvas can't draw (liquid colour,
// a wormhole, rippled water), in a film that otherwise draws with a 2D canvas. Draw a program, then drawImage its
// canvas into the film. Films that use it render with js/shoot.js, since pix has no WebGL. Every program starts
// with Gl.LIB: the uniforms res (the canvas size) and t, the output o, and noise, fbm, a cosine palette, a hue
// rotation and sRGB conversions. A uniform given a canvas or image binds it as a texture.
//
//   const GL = Gl.create(env, 1920, 1080);
//   const sky = GL.program(Gl.LIB + `void main() { o = vec4(gl_FragCoord.xy / res, 0., 1.); }`);
//   g.drawImage(GL.draw(sky, { t: 3.2, sun: [900, 400] }), 0, 0);
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Gl = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const VERT = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;

  // shared GLSL: noise, fbm, hue rotation and a cosine palette. Every program starts with this.
  const LIB = `#version 300 es
precision highp float;
uniform vec2 res;
uniform float t;
out vec4 o;
#define TAU 6.28318530718
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return v; }
vec3 pal(float x, vec3 a, vec3 b, vec3 c, vec3 d) { return a + b * cos(TAU * (c * x + d)); }
vec3 hue(vec3 c, float a) {
  const vec3 k = vec3(.57735);
  float ca = cos(a);
  return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1. - ca);
}
vec3 srgb(vec3 c) { return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
`;

  function create(env, w, h) {
    const cv = env.makeCanvas(w, h);
    const gl = cv.getContext('webgl2', { preserveDrawingBuffer: true, premultipliedAlpha: false, antialias: false, alpha: true });
    if (!gl) throw new Error('WebGL2 is not available');
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    function shader(type, src) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const lines = src.split('\n').map((l, i) => `${i + 1}: ${l}`).join('\n');
        throw new Error(gl.getShaderInfoLog(s) + '\n' + lines);
      }
      return s;
    }
    function program(frag) {
      const pr = gl.createProgram();
      gl.attachShader(pr, shader(gl.VERTEX_SHADER, VERT));
      gl.attachShader(pr, shader(gl.FRAGMENT_SHADER, frag));
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
      const uni = {};
      const n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) {
        const u = gl.getActiveUniform(pr, i), name = u.name.replace(/\[0\]$/, '');
        uni[name] = { loc: gl.getUniformLocation(pr, u.name), type: u.type, size: u.size };
      }
      return { pr, uni, loc: gl.getAttribLocation(pr, 'p') };
    }
    // textures uploaded from canvases, one unit each, reused between frames
    const texs = [];
    function texture(unit, src) {
      if (!texs[unit]) {
        texs[unit] = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texs[unit]);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      }
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texs[unit]);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    }
    // draws the program over the whole canvas with these uniforms; a canvas as a value binds a texture
    function draw(P, u = {}) {
      gl.viewport(0, 0, w, h);
      gl.useProgram(P.pr);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(P.loc);
      gl.vertexAttribPointer(P.loc, 2, gl.FLOAT, false, 0, 0);
      const all = { res: [w, h], ...u };
      let unit = 0;
      for (const k in all) {
        const U = P.uni[k];
        if (!U) continue;
        const v = all[k];
        if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Float32Array)) {
          texture(unit, v);
          gl.uniform1i(U.loc, unit++);
          continue;
        }
        const a = typeof v === 'number' ? [v] : Array.from(v);
        switch (U.type) {
          case gl.FLOAT: gl.uniform1fv(U.loc, a); break;
          case gl.FLOAT_VEC2: gl.uniform2fv(U.loc, a); break;
          case gl.FLOAT_VEC3: gl.uniform3fv(U.loc, a); break;
          case gl.FLOAT_VEC4: gl.uniform4fv(U.loc, a); break;
          case gl.INT: gl.uniform1iv(U.loc, a.map(Math.round)); break;
          default: throw new Error('uniform type ' + U.type + ' for ' + k);
        }
      }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return cv;
    }
    return { canvas: cv, gl, program, draw };
  }
  return { create, LIB };
});
