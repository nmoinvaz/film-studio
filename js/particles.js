// Particles for pixel films, with no state. Each particle is born in a numbered slot and its position
// is a closed-form function of its age, so any frame can be drawn on demand and the loop stays exact.
//
//   const trail = Particles.trail({ path: t => [hero.x(t), hero.y(t)], colors: [P.lemon, P.gold, P.tang] });
//   trail.draw(fb, t, camX);                      // in draw(ctx, t)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./pixelkit.js'));
  else root.Particles = factory(root.PixelKit);
})(typeof self !== 'undefined' ? self : this, function (PK) {
  'use strict';
  const { put, rect, hash } = PK;
  const TAU = Math.PI * 2;
  const pick = (v, r) => (Array.isArray(v) ? v[0] + (v[1] - v[0]) * r : v);

  // The general emitter. Either continuous (rate per second between `from` and `to`) or a burst
  // (`count` particles at time `at`). Callbacks get the particle index i and rnd(k), a stable random
  // number in [0, 1) per particle and k.
  //   origin(ts, i, rnd) -> [x, y]   where it is born (ts is its birth time), in world pixels
  //   velocity(i, rnd)   -> [vx, vy] px/s
  //   life: seconds or [min, max]; gravity px/s^2 (down); drag per second
  //   colors: packed colours through its life; size: 1, 2 or f(ageFraction)
  //   flicker: 0..1 chance a dying particle skips a frame; loop: film length, so particles born near
  //   the end of the loop still show at the start
  function emitter(o) {
    const seed = o.seed ?? 1, life = o.life ?? 0.6, g = o.gravity || 0, drag = o.drag || 0;
    const sizeAt = typeof o.size === 'function' ? o.size : () => o.size || 1;
    const rndFor = i => k => hash(seed * 1013 + i * 13.37 + k * 7.91);
    function one(L, i, ts, age, cx, cy) {
      const rnd = rndFor(i), lf = pick(life, rnd(9));
      if (age < 0 || age > lf) return;
      const f = age / lf;
      if (o.flicker && f > 0.6 && hash(i * 3.1 + Math.floor(age * 30)) < o.flicker * (f - 0.6) / 0.4) return;
      const [x0, y0] = o.origin(ts, i, rnd), [vx, vy] = o.velocity ? o.velocity(i, rnd) : [0, 0];
      const k = drag ? (1 - Math.exp(-drag * age)) / drag : age;
      const x = x0 + vx * k - cx, y = y0 + vy * k + 0.5 * g * age * age - cy;
      const c = o.colors[Math.min(o.colors.length - 1, Math.floor(f * o.colors.length))];
      const s = sizeAt(f);
      if (s <= 1) put(L, x, y, c);
      else rect(L, Math.round(x - s / 2), Math.round(y - s / 2), s, s, c);
    }
    function draw(L, t, cx = 0, cy = 0) {
      const shifts = o.loop ? [0, o.loop] : [0];
      for (const sh of shifts) {
        const tt = t + sh;
        if (o.count !== undefined) {
          const at = o.at || 0;
          for (let i = 0; i < o.count; i++) one(L, i, at, tt - at, cx, cy);
          continue;
        }
        const rate = o.rate || 30, from = o.from ?? -Infinity, to = o.to ?? Infinity, maxLife = Array.isArray(life) ? life[1] : life;
        for (let n = Math.floor((tt - maxLife) * rate); n <= Math.floor(tt * rate); n++) {
          const ts = n / rate;
          if (ts < from || ts >= to || (o.loop && ts >= o.loop)) continue;
          one(L, n, ts, tt - ts, cx, cy);
        }
      }
    }
    return { draw };
  }

  // exhaust or sparkle trail behind a moving point: path(t) -> [x, y]
  function trail(o) {
    const spread = o.spread ?? 3, drift = o.drift || [-30, 36];
    return emitter({ rate: o.rate || 30, life: o.life ?? 0.5, from: o.from, to: o.to, loop: o.loop, seed: o.seed, colors: o.colors,
      size: o.size || (f => (f > 0.5 ? 2 : 1)), flicker: 0.5,
      origin: (ts, i, rnd) => { const [x, y] = o.path(ts); return [x + (rnd(1) - 0.5) * spread, y + (rnd(2) - 0.5) * spread]; },
      velocity: (i, rnd) => [drift[0] * (0.6 + 0.8 * rnd(3)), drift[1] * (0.6 + 0.8 * rnd(4))] });
  }

  // a radial burst: explosions, firework shells, block hits
  function burst(o) {
    const speed = o.speed || [25, 55];
    return emitter({ count: o.count || 24, at: o.at, life: o.life ?? [0.7, 1.1], seed: o.seed, colors: o.colors, gravity: o.gravity ?? 30,
      drag: o.drag ?? 1.2, size: o.size || 1, flicker: 0.8,
      origin: () => [o.x, o.y],
      velocity: (i, rnd) => { const a = (i + rnd(1) * 0.5) / (o.count || 24) * TAU, s = pick(speed, rnd(2)); return [Math.cos(a) * s, Math.sin(a) * s]; } });
  }

  // several shells at given times: shells [{ at, x, y, colors }]
  function fireworks(shells, opts = {}) {
    const list = shells.map((s, k) => burst({ count: opts.count || 22, speed: opts.speed || [26, 44], ...s, seed: (opts.seed || 5) + k }));
    return { draw: (L, t, cx, cy) => { for (const b of list) b.draw(L, t, cx, cy); for (const s of shells) if (t >= s.at && t < s.at + 0.07) PK.disc(L, s.x - (cx || 0), s.y - (cy || 0), 3, s.colors[0]); } };
  }

  // a landing puff that spreads sideways along the ground
  function dust(o) {
    return emitter({ count: o.count || 14, at: o.at, life: o.life ?? [0.4, 0.7], seed: o.seed, colors: o.colors, drag: 4,
      origin: () => [o.x, o.y],
      velocity: (i, rnd) => [(i % 2 ? 1 : -1) * (30 + 50 * rnd(1)), -12 * rnd(2)] });
  }

  // twinkles scattered over a rectangle
  function sparkle(o) {
    return emitter({ rate: o.rate || 20, life: o.life ?? [0.2, 0.5], from: o.from, to: o.to, loop: o.loop, seed: o.seed, colors: o.colors,
      origin: (ts, i, rnd) => [o.x + rnd(1) * o.w, o.y + rnd(2) * o.h], velocity: () => [0, -4] });
  }

  // tumbling paper squares that flutter as they fall
  function confetti(o) {
    return {
      draw(L, t, cx = 0, cy = 0) {
        for (let i = 0; i < (o.count || 40); i++) {
          const rnd = k => hash((o.seed || 3) * 1013 + i * 13.37 + k * 7.91), lf = pick(o.life ?? [2, 3], rnd(9)), age = t - (o.at || 0);
          if (age < 0 || age > lf) continue;
          const k = (1 - Math.exp(-2.5 * age)) / 2.5;
          const x = o.x + (rnd(1) - 0.5) * 160 * k + Math.sin(age * 6 + i) * 4 - cx, y = o.y + (-60 - 90 * rnd(2)) * k + 30 * age * age - cy;
          const c = o.colors[i % o.colors.length], flat = Math.floor(age * 8 + i) % 2;
          rect(L, Math.round(x), Math.round(y), flat ? 2 : 1, flat ? 1 : 2, c);
        }
      },
    };
  }

  // falling glass bits after an impact
  function shards(o) {
    return emitter({ count: o.count || 12, at: o.at, life: o.life ?? [0.6, 1.0], seed: o.seed, colors: o.colors, gravity: 180,
      origin: () => [o.x, o.y], velocity: (i, rnd) => [(rnd(1) - 0.5) * 100, -20 - 40 * rnd(2)] });
  }

  // soft rising puffs from a point that can move: path(t) -> [x, y]
  function smoke(o) {
    return emitter({ rate: o.rate || 12, life: o.life ?? [0.8, 1.4], from: o.from, to: o.to, loop: o.loop, seed: o.seed, colors: o.colors,
      size: f => (f < 0.3 ? 1 : f < 0.7 ? 2 : 3), drag: 0.8,
      origin: (ts, i, rnd) => { const [x, y] = o.path(ts); return [x + (rnd(1) - 0.5) * 4, y]; },
      velocity: (i, rnd) => [(rnd(2) - 0.5) * 10 + (o.wind || 0), -(o.rise || 18) * (0.7 + 0.6 * rnd(3))] });
  }

  // ambient rain or snow over the whole frame, wrapping so it never runs out
  function weather(o) {
    const n = o.count || 80, speed = o.speed || (o.kind === 'snow' ? 18 : 160), wind = o.wind ?? (o.kind === 'snow' ? 6 : -40);
    return {
      draw(L, t) {
        for (let i = 0; i < n; i++) {
          const r1 = hash(i * 1.7 + 3), r2 = hash(i * 2.9 + 5), s = speed * (0.7 + 0.6 * hash(i * 4.1));
          const y = ((r2 * L.h + t * s) % (L.h + 8) + L.h + 8) % (L.h + 8) - 4;
          const x = ((r1 * L.w + t * wind * (s / speed) + (o.kind === 'snow' ? Math.sin(t * 2 + i) * 2 : 0)) % L.w + L.w) % L.w;
          const c = o.colors[i % o.colors.length];
          if (o.kind === 'snow') put(L, x, y, c);
          else { put(L, x, y, c); put(L, x - wind / speed, y - 1, c); put(L, x - 2 * wind / speed, y - 2, c); }
        }
      },
    };
  }

  return { emitter, trail, burst, fireworks, dust, sparkle, confetti, shards, smoke, weather };
});
