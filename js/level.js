// Level: text tilemaps, a follow camera and scripted actors for side-scrolling pixel scenes.
//
//   const map = Level.parse(`
//     ........?...?.........
//     ......................
//     ###########..#########`, 16);
//   Level.draw(fb, map, { '#': groundTile, '?': t => blockTile }, camX, 0, t);
//
// Actors are timelines, not physics: horizontal motion comes from keys, jumps from a list of arcs,
// and the pose follows from both. Everything stays a pure function of t.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./pixelkit.js'));
  else root.Level = factory(root.PixelKit);
})(typeof self !== 'undefined' ? self : this, function (PK) {
  'use strict';
  const { blit, clamp } = PK;
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);

  // ---------- tilemaps ----------
  // text: rows of characters, one per tile ('.' or space is empty). Leading indentation is ignored.
  function parse(text, size = 16) {
    const lines = text.split('\n').filter(l => l.trim().length);
    const indent = Math.min(...lines.map(l => l.match(/^ */)[0].length));
    const rows = lines.map(l => l.slice(indent));
    const w = Math.max(...rows.map(r => r.length)), h = rows.length;
    const at = (tx, ty) => (ty >= 0 && ty < h && tx >= 0 && tx < rows[ty].length ? rows[ty][tx] : '.');
    const find = ch => { const out = []; rows.forEach((r, ty) => { for (let tx = 0; tx < r.length; tx++) if (r[tx] === ch) out.push({ tx, ty, x: tx * size, y: ty * size }); }); return out; };
    return { rows, w, h, size, at, find, width: w * size, height: h * size };
  }
  // tiles: { char: layer | (t, tx, ty) => layer | null }; offsetY places the map's top row on screen
  function draw(L, map, tiles, camX, camY, t, offsetY = 0) {
    const s = map.size, tx0 = Math.floor(camX / s), tx1 = Math.ceil((camX + L.w) / s);
    const ty0 = Math.max(0, Math.floor((camY - offsetY) / s)), ty1 = Math.min(map.h, Math.ceil((camY - offsetY + L.h) / s));
    for (let ty = ty0; ty < ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const ch = map.at(tx, ty), spec = tiles[ch];
      if (!spec) continue;
      const img = typeof spec === 'function' ? spec(t, tx, ty) : spec;
      if (img) blit(L, img, tx * s - camX, ty * s + offsetY - camY);
    }
  }
  // is the tile under a world point one of the given characters?
  const solidAt = (map, x, y, chars = '#', offsetY = 0) => chars.includes(map.at(Math.floor(x / map.size), Math.floor((y - offsetY) / map.size)));

  // ---------- camera ----------
  // keep `x` at `anchor` of the screen width, without showing past either end of the world
  const camera = (x, screenW, worldW, anchor = 0.35) => clamp(x - screenW * anchor, 0, Math.max(0, worldW - screenW));

  // ---------- actors ----------
  // horizontal motion: keys [{ t, x }] joined by straight runs (constant speed between keys)
  function path(keys) {
    return t => {
      if (t <= keys[0].t) return keys[0].x;
      for (let i = 1; i < keys.length; i++) if (t <= keys[i].t) return keys[i - 1].x + (keys[i].x - keys[i - 1].x) * seg(t, keys[i - 1].t, keys[i].t);
      return keys[keys.length - 1].x;
    };
  }
  const speedOf = (xf, t, dt = 0.02) => (xf(t + dt) - xf(t - dt)) / (2 * dt);

  // vertical motion: arcs [{ t0, t1, h, from, to, peak }] over a ground line. `peak` (a time) makes a
  // head-bonk arc that rises until then and drops faster. Returns t -> { y, air }.
  function jumps(list, ground) {
    return t => {
      for (const j of list) {
        if (t < j.t0 || t >= j.t1) continue;
        const a = j.from ?? ground, b = j.to ?? ground;
        if (j.peak !== undefined) {
          if (t < j.peak) { const u = seg(t, j.t0, j.peak); return { y: a - j.h * (1 - (1 - u) * (1 - u)), air: true }; }
          const u = seg(t, j.peak, j.t1); return { y: lerpN(a, b, u) - j.h * (1 - u * u), air: true };
        }
        const u = seg(t, j.t0, j.t1);
        return { y: lerpN(a, b, u) - j.h * 4 * u * (1 - u), air: true };
      }
      return { y: ground, air: false };
    };
  }
  const lerpN = (a, b, u) => a + (b - a) * u;

  // choose a frame: frames { stand: [..], run: [..], jump: layer }; steps per second for the run cycle
  function pose(t, xf, yf, frames, stepRate = 8) {
    const v = Math.abs(speedOf(xf, t)), y = yf(t);
    if (y.air) return frames.jump;
    if (v > 5) return frames.run[Math.floor(t * stepRate) % frames.run.length];
    return frames.stand[Math.floor(t * 2) % frames.stand.length];
  }

  // a block that bounces up when hit at any of `times`
  function bump(t, times, dur = 0.16, height = 5) {
    for (const t0 of times) { const dt = t - t0; if (dt >= 0 && dt < dur) return -Math.round(height * Math.sin(Math.PI * dt / dur)); }
    return 0;
  }

  // where item i sits in a stack carried on a character's back: columns wide, swaying more near the top
  function stackSlot(i, x, y, t, o = {}) {
    const cols = o.cols || 2, w = o.w || 7, h = o.h || 7, col = i % cols, row = Math.floor(i / cols);
    return [x + col * w + Math.round(Math.sin(t * (o.sway || 9) + row * 0.7) * row * 0.3), y - (row + 1) * h];
  }

  // an item that flies in an arc from a to b between t0 and t1 (b may move: pass a function of t)
  function fly(t, t0, t1, a, b, arc = 26) {
    const u = seg(t, t0, t1), [bx, by] = typeof b === 'function' ? b(t) : b;
    return [a[0] + (bx - a[0]) * u, a[1] + (by - a[1]) * u - arc * 4 * u * (1 - u)];
  }

  return { parse, draw, solidAt, camera, path, speedOf, jumps, pose, bump, stackSlot, fly };
});
