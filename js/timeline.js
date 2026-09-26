// Timeline: musical time for looping films. Think in bars and beats, place keyframes, and collect
// named cues that the music script can read back (see py/synth.py load_cues), so every sound effect
// lands on the frame it belongs to. No dependencies; browser global (Timeline) or CommonJS.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Timeline = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const ease = {
    linear: u => u,
    in: u => u * u,
    out: u => 1 - (1 - u) * (1 - u),
    inOut: u => (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u)),
    smooth: u => u * u * (3 - 2 * u),
    cubicIn: u => u * u * u,
    cubicOut: u => 1 - (1 - u) ** 3,
    outBack: u => { const c = 1.7; return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2; },
  };
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);

  // create({ bpm, bars, beatsPerBar }) -> a clock with helpers and a cue list
  function create(opts) {
    const bpm = opts.bpm, beatsPerBar = opts.beatsPerBar || 4;
    const beat = 60 / bpm, bar = beat * beatsPerBar, loop = opts.loop || bar * opts.bars;
    const cues = [];
    const T = {
      bpm, beat, bar, loop, beatsPerBar,
      // seconds at bar (0-based), beat within the bar, and 16th-note step within the beat
      at: (b, bt = 0, step = 0) => b * bar + bt * beat + step * beat / 4,
      wrap: t => ((t % loop) + loop) % loop,
      beatPhase: t => ((t / beat) % 1 + 1) % 1,
      barPhase: t => ((t / bar) % 1 + 1) % 1,
      // 1 on each beat, decaying toward 0 before the next: good for pulsing lights
      pulse: (t, decay = 7, every = 1) => Math.exp(-(((t / (beat * every)) % 1 + 1) % 1) * decay),
      // integer that ticks every `every` beats: good for 2-frame walk cycles in time with the music
      tick: (t, every = 1) => Math.floor(t / (beat * every)),
      snap: (t, grid = 0.25) => Math.round(t / (beat * grid)) * beat * grid,
      // record a named moment; returns the time so it can be used inline
      cue(name, t, data = {}) { cues.push({ name, t, ...data }); return t; },
      cues,
      exportCues: () => cues.slice().sort((a, b) => a.t - b.t),
    };
    return T;
  }

  // tween([{ t, v, ease }]) -> f(t). v may be a number or an array; each key's ease shapes the way in.
  function tween(keys) {
    return t => {
      if (t <= keys[0].t) return keys[0].v;
      for (let i = 1; i < keys.length; i++) if (t <= keys[i].t) {
        const a = keys[i - 1], b = keys[i], u = (ease[b.ease] || ease.smooth)((t - a.t) / (b.t - a.t));
        return Array.isArray(a.v) ? a.v.map((x, k) => x + (b.v[k] - x) * u) : a.v + (b.v - a.v) * u;
      }
      return keys[keys.length - 1].v;
    };
  }

  // track([{ t, v, hold }]) -> f(t): a smooth (C1 Hermite) path through the keys, with zero speed at held
  // keys and at both ends. Use it for camera moves and flight paths that must not jerk.
  function track(keys) {
    const n = keys.length, dims = Array.isArray(keys[0].v) ? keys[0].v.length : 1;
    const V = keys.map(k => (Array.isArray(k.v) ? k.v : [k.v]));
    const tan = (i, d) => (keys[i].hold || i === 0 || i === n - 1 ? 0 : (V[i + 1][d] - V[i - 1][d]) / (keys[i + 1].t - keys[i - 1].t));
    const out = t => {
      let r;
      if (t <= keys[0].t) r = V[0].slice();
      else if (t >= keys[n - 1].t) r = V[n - 1].slice();
      else {
        let i = 0;
        while (keys[i + 1].t < t) i++;
        const dt = keys[i + 1].t - keys[i].t, u = (t - keys[i].t) / dt, u2 = u * u, u3 = u2 * u;
        const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
        r = [];
        for (let d = 0; d < dims; d++) r.push(h00 * V[i][d] + h10 * dt * tan(i, d) + h01 * V[i + 1][d] + h11 * dt * tan(i + 1, d));
      }
      return dims === 1 ? r[0] : r;
    };
    return out;
  }

  // parabolic hop between t0 and t1 from height a to b, peaking `h` above the straight line
  function hop(t, t0, t1, a, b, h) {
    const u = seg(t, t0, t1);
    return a + (b - a) * u - h * 4 * u * (1 - u);
  }

  return { create, tween, track, hop, ease, seg, clamp };
});
