// Timeline: musical time for looping films, and the shots of a film cut to a song. Think in bars and beats, place
// keyframes, and collect named cues that the music script can read back (see py/synth.py load_cues), so every sound effect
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

  // Cuts a film's shots to its song. Every place is a bar, read from map (songmap.py's file, or any { bpm, offset }) or
  // from song, a Song.create, whose beats may drift.
  //   shots [bar, draw, ...]              or { at: bar, draw, ... } with whatever else the film keeps with a shot, in
  //                                       order, each held until the next; the last one stops at end
  //   impact [bar, frames, ink, paper]    an impact frame, or a few that swap their two inks
  //   flash [bar, length, strength], jolt [bar, length, px]    both die away over their length
  //   fadeIn, fadeOut [from, to]          up from black and down to it
  // at(t) gives the shot itself, its number i and its draw, from and to, u from 0 to 1 over it, the bar b, how dark the
  // fade is, and film, the hits as Anime's finish takes them ({ impact, inks, invert, flash, jolt }). cuts and hits are
  // in seconds, for the film to return beside its draw for shoot.js pops.
  function reel({ map, song, shots, end, impact = [], flash = [], jolt = [], fadeIn = null, fadeOut = null, fps = 24 }) {
    const bar = song ? song.bar : map.bar || 240 / map.bpm, offset = song ? 0 : map.offset || 0;
    const sec = q => (song ? song.at(q) : offset + q * bar), barAt = t => (song ? song.barAt(t) : (t - offset) / bar);
    const list = shots.map(s => (Array.isArray(s) ? { at: s[0], draw: s[1], shot: s } : { at: s.at, draw: s.draw, shot: s }));
    list.forEach((s, i) => { if (!(i ? s.at >= list[i - 1].at : isFinite(s.at))) throw new Error(`Timeline.reel: shot ${i} is at bar ${s.at}, ${i ? 'before the one ahead of it' : 'not a number'}`); });
    if (!list.length || !(end > list[list.length - 1].at)) throw new Error('Timeline.reel: give it shots, and an end after the last one');
    const rnd = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
    function at(t) {
      const b = barAt(t), film = {};
      let i = 0; while (i < list.length - 1 && list[i + 1].at <= b + 1e-4) i++;
      const { at: from, draw, shot } = list[i], to = i < list.length - 1 ? list[i + 1].at : end;
      for (const [q, n, ink, paper] of impact) { const k = Math.floor((song ? t - sec(q) : (b - q) * bar) * fps + 0.01); if (k >= 0 && k < n && b >= q - 1e-3) Object.assign(film, { impact: 1, inks: [ink, paper], invert: k % 2 === 1 }); }
      for (const [q, len, a] of flash) if (b >= q && b < q + len && !film.impact) film.flash = Math.max(film.flash || 0, a * (1 - (b - q) / len) ** 2);
      for (const [q, len, a] of jolt) if (b >= q && b < q + len) { const k = (1 - (b - q) / len) ** 2 * a, n = Math.floor(t * fps / 2 + 1e-6); film.jolt = [(rnd(n * 3.3) - 0.5) * 2 * k, (rnd(n * 7.7) - 0.5) * 2 * k]; }
      const dark = Math.max(fadeIn ? 1 - ease.smooth(seg(b, ...fadeIn)) : 0, fadeOut ? ease.smooth(seg(b, ...fadeOut)) : 0);
      return { i, shot, from, to, b: Math.max(b, from), u: clamp((b - from) / (to - from), 0, 1), draw, film, dark };
    }
    return { at, cuts: list.slice(1).map(s => sec(s.at)), hits: [...impact, ...flash, ...jolt].map(h => sec(h[0])) };
  }

  return { create, tween, track, hop, reel, ease, seg, clamp };
});
