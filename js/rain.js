// Rain: rain that lands. Every drop falls the whole way from the top of the picture to the ground at its own distance, or
// onto whatever is over that spot, and splashes there, so the ground under an umbrella stays dry and the dry patch leans
// with the wind. Drops are worked out from the time alone. It gives lines to draw, in any medium.
//
//   const R = Rain.create({ width: 960, height: 540, ground: [430, 520] });
//   const wet = R.fall(t, { slant: 0.2, covers: [umbrella.cover] });
//   Rain.draw(Brush.ink(ink, g), wet);
//
//   create({ width, height, ground, count, speed, size, clock, seed })
//     ground   where drops land: a height, [the furthest, the nearest], or f(x, z) with z from 0 far to 1 near
//     count    drops falling and landing at full rain, some of them out of frame at the sides
//     speed    px a second for a middling drop
//     size     px to a centimetre, for the splashes and the drips; 1 suits a figure 175 px tall
//     clock    a Rain.clock, to slow the rain, hang it in the air or run it backward
//   fall(t, { level, slant, cam, covers, puddles, z })
//     level    0 to 1, how hard it rains, or f(t). Given f(t), rain that starts comes down from the top, and rain that
//              stops lets its last drops land.
//     slant    how far it is blown to the right for each px it falls, or f(t)
//     cam      the camera's x in px, so near drops pass faster than far ones
//     covers   things that keep it off, each { x0, x1, y, rim }: y a height or f(x), and rim the points it drips from
//     puddles  [{ x, y, rx, ry }], where it makes rings
//     z        [from, to], to take only the far drops, behind the figures, or the near ones, before them
//     It returns
//       streaks  [x0, y0, x1, y1] with z, far to near; the falling end comes first. drips are the same
//       beads    { x, y, z }, the drops when time has all but stopped
//       splashes { x, y, u, s, on, i }: u its age from 0 to 1, s its size, on 'ground', 'cover' or 'puddle'
//   Rain.clock([[t, speed], ...])   pos(t) and speed(t) for a rain whose speed changes in a straight line between keys
//   Rain.crown(splash)   the lines of the little crown a drop throws up
//   Rain.draw(brush, fallen, { color, light, w })   draws it all; w is the width of a near streak
//   R.check(o)   over a few seconds, in px: jump, how far a drop strays from an even fall between frames; wet, how far
//     one gets below a cover; and off, how far a splash is from the ground or the cover it lands on
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Rain = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const lerp = (a, b, u) => a + (b - a) * u, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mod = (a, n) => ((a % n) + n) % n;
  const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const GRAVITY = 981, SPLASH = 0.24, STILL = 0.06;

  function clock(keys) {
    const sum = [0];
    for (let i = 1; i < keys.length; i++) sum.push(sum[i - 1] + (keys[i][0] - keys[i - 1][0]) * (keys[i][1] + keys[i - 1][1]) / 2);
    const find = t => { let i = 0; while (i < keys.length - 1 && keys[i + 1][0] <= t) i++; return i; };
    function speed(t) {
      const i = find(t), [t0, v0] = keys[i], z = keys[i + 1];
      return t <= t0 || !z ? v0 : lerp(v0, z[1], (t - t0) / (z[0] - t0));
    }
    const pos = t => { const i = find(t), [t0, v0] = keys[i]; return sum[i] + (t - t0) * (v0 + speed(t)) / 2; };
    return { pos, speed };
  }

  function create({ width = 960, height = 540, ground = height, count = 260, speed = 820, size = 1, clock: time = { pos: t => t, speed: () => 1 }, seed = 0 } = {}) {
    const floor = typeof ground === 'function' ? ground : Array.isArray(ground) ? (x, z) => lerp(ground[0], ground[1], z) : () => ground;
    // drops come in order of distance, so they are given far to near
    const drops = Array.from({ length: count }, (_, i) => { const z = (i + 0.5) / count; return { i, z, s: lerp(0.62, 1.4, z), wave: hash(seed + i * 2.17 + 3), rank: hash(seed + i * 5.71 + 9) }; });
    // how far down a drop can still have to fall
    const deep = typeof ground === 'function' ? height * 1.25 : Math.max(floor(0, 0), floor(0, 1));
    const value = (v, t, none) => (v === undefined ? none : typeof v === 'function' ? v(t) : v);

    // where the line a drop falls down first meets the top of a cover, or null; wind can carry one in under its side
    function met(covers, x, gy, slant, top) {
      let best = null;
      for (const c of covers) {
        const roof = typeof c.y === 'function' ? c.y : () => c.y, at = y => x - slant * (gy - y), over = y => at(y) > c.x0 && at(y) < c.x1;
        const under = y => over(y) && y >= roof(at(y));
        let a = top;
        for (let y = top; y <= gy; y += 6) {
          if (under(y)) {
            let lo = a, hi = y;
            for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (under(m)) hi = m; else lo = m; }
            if (over(lo) && (best === null || hi < best)) best = hi;
            break;
          }
          a = y;
        }
      }
      return best;
    }

    function fall(t, { level = 1, slant = 0.16, cam = 0, covers = [], puddles = [], z: [near0, near1] = [0, 1] } = {}) {
      const streaks = [], beads = [], splashes = [], drips = [], p = time.pos(t), going = time.speed(t), lean = value(slant, t), still = Math.abs(going) < STILL;
      const top = -40, reach = lean * (height - top), side = 40 + Math.abs(cam ? 60 : 0), left = Math.min(0, reach) - side, span = width + Math.abs(reach) + side * 2;
      for (const d of drops) {
        if (d.z < near0 || d.z >= near1) continue;
        const v = speed * d.s, whole = (deep - top) / v + SPLASH, turn = p / whole + d.wave, n = Math.floor(turn), age = (turn - n) * whole;
        if (d.rank >= value(level, t - age, 1)) continue;
        const x = left + mod(hash(d.i * 1.31 + n * 7.77 + seed) * span - cam * d.s, span), gy = floor(x, d.z), stop = covers.length ? met(covers, x, gy, lean, top) : null, end = stop ?? gy, y = top + v * age;
        if (y < end) {
          const at = q => x - lean * (gy - q);
          if (still) beads.push({ x: at(y), y, z: d.z });
          else { const l = 30 * d.s * Math.min(1, Math.abs(going)) * size, s = [at(y), y, at(y - l), y - l]; s.z = d.z; s.i = d.i; streaks.push(s); }
        } else {
          const u = (age - (end - top) / v) / SPLASH, sx = x - lean * (gy - end);
          if (u < 1) splashes.push({ x: sx, y: end, u, s: d.s * size, on: stop !== null ? 'cover' : puddles.some(q => ((sx - q.x) / q.rx) ** 2 + ((end - q.y) / q.ry) ** 2 < 1) ? 'puddle' : 'ground', i: d.i * 1000 + n });
        }
      }
      // off each point of a rim, one drop gathers and falls, then the next
      const wetness = value(level, t, 1);
      if (wetness > 0.02 && near1 === 1) covers.forEach((c, ci) => apart(c.rim || []).forEach(([x, y], k) => {
        const gy = floor(x, 0.6), time0 = Math.sqrt(2 * Math.max(0, gy - y) / (GRAVITY * size)), every = time0 + SPLASH + 0.35 / wetness, turn = p / every + hash(ci * 31 + k * 3.7 + seed), n = Math.floor(turn), age = (turn - n) * every;
        const h = 0.5 * GRAVITY * size * age * age;
        if (age < time0) drips.push([x, y + h, x, Math.max(y, y + h - Math.max(2 * size, GRAVITY * size * age * 0.02))]);
        else if (age < time0 + SPLASH) splashes.push({ x, y: gy, u: (age - time0) / SPLASH, s: size, on: 'ground', i: 5e6 + ci * 1e5 + k * 1000 + n });
      }));
      return { streaks, beads, splashes, drips };
    }

    // points of a rim too close to drip on their own, as on a furled umbrella, drip as one
    const apart = rim => rim.filter(([x], k) => rim.every(([q], j) => j >= k || Math.abs(q - x) > 9 * size));

    function check({ seconds = 3, fps = 48, ...o } = {}) {
      const r = { jump: 0, wet: 0, off: 0 };
      let was = new Map();
      for (let f = 0; f < seconds * fps; f++) {
        const t = f / fps, now = fall(t, o), next = new Map(), covers = o.covers || [];
        for (const s of now.streaks) {
          next.set(s.i, s);
          const b = was.get(s.i), step = speed * lerp(0.62, 1.4, s.z) * (time.pos(t) - time.pos(t - 1 / fps));
          if (b && (step >= 0 ? s[1] > b[1] : s[1] < b[1])) r.jump = Math.max(r.jump, Math.abs(s[1] - b[1] - step));
          // back up the way it fell: if it was over a cover and above it, it has come through
          const lean = value(o.slant, t, 0.16);
          for (const c of covers) {
            const depth = q => { const x = s[0] - lean * q, y = s[1] - q; return x > c.x0 && x < c.x1 ? y - (typeof c.y === 'function' ? c.y(x) : c.y) : null; }, deep = depth(0);
            if (deep > 0) for (let q = 0; q < s[1] + 40; q += 2) if (depth(q) !== null && depth(q) < -1) { r.wet = Math.max(r.wet, deep); break; }
          }
        }
        for (const s of now.splashes) {
          const c = covers.filter(q => s.x >= q.x0 - 0.5 && s.x <= q.x1 + 0.5).map(q => Math.abs((typeof q.y === 'function' ? q.y(s.x) : q.y) - s.y)), lo = floor(s.x, 0), hi = floor(s.x, 1);
          const land = Math.max(0, Math.min(lo, hi) - s.y, s.y - Math.max(lo, hi));
          r.off = Math.max(r.off, s.on === 'cover' ? Math.min(...c, 99) : land);
        }
        was = next;
      }
      return r;
    }
    return { fall, check };
  }

  // small drops thrown up and out, each a short line along the way it is going
  function crown({ x, y, u, s, on, i }) {
    const out = [], many = on === 'cover' ? 2 : 3;
    for (let k = 0; k < many; k++) {
      const vx = ((k + 0.5) / many - 0.5) * 30 * s + (hash(i * 1.7 + k) - 0.5) * 14 * s, vy = -(22 + 16 * hash(i * 2.9 + k)) * s * (on === 'cover' ? 0.6 : 1);
      const at = q => [x + vx * q, y + vy * q + 34 * s * q * q], a = at(u), b = at(Math.max(0, u - 0.16));
      out.push([a[0], a[1], b[0], b[1]]);
    }
    return out;
  }
  function ring({ x, y, u, s }, n = 14) {
    const r = (3 + 17 * u) * s;
    return Array.from({ length: n + 1 }, (_, k) => { const a = k / n * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r * 0.3]; });
  }

  // far drops thin and faint, near ones broad, in three passes
  function draw(brush, { streaks, beads, splashes, drips }, { color = '#dfe9f5', light = true, w = 1.5, a = 0.85 } = {}) {
    const o = k => ({ color, light, a: a * k });
    [0, 1, 2].forEach(k => { const some = streaks.filter(s => Math.min(2, Math.floor(s.z * 3)) === k); if (some.length) brush.lines(some, w * (0.55 + 0.225 * k), o(0.5 + 0.25 * k)); });
    for (const b of beads) { const r = 1.1 + 1.5 * b.z; brush.shape(Array.from({ length: 9 }, (_, k) => [b.x + Math.cos(k / 9 * Math.PI * 2) * r, b.y + Math.sin(k / 9 * Math.PI * 2) * r]), { fill: light ? color : '#ffffff', tone: 0, line: 0.6 }); }
    const crowns = splashes.filter(s => s.on !== 'puddle').flatMap(crown);
    if (crowns.length) brush.lines(crowns, w * 0.7, o(0.9));
    for (const s of splashes) if (s.on === 'puddle') brush.line(ring(s), w * 0.6, { ...o(1 - s.u), seed: s.i });
    if (drips.length) brush.lines(drips, w * 1.1, o(1));
  }

  return { create, clock, crown, ring, draw };
});
