// Song: what a song is doing at any moment, read from the files py/songmap.py and py/band.py write. It turns bars into
// seconds and back, on a steady grid or along a band's own drifting beats, and says how loud an instrument is, how many
// times it has struck, how long since it last did and which of its hits are the strongest.
//
//   const S = Song.create({ map: JSON.parse(SONGMAP), band: JSON.parse(BAND_JSON) });
//   const b = S.barAt(t), wind = S.level('bass', t), boil = S.count('hats', t), flare = S.hit('kick', t);
//
//   Song.create({ map, band, tempo })   map is songmap.py's file ({ bpm, offset }), or any { bpm } whose bar 0 is at 0.
//     tempo is { beats: [seconds] }, every beat of a band that drifts, with beat 0 a downbeat, and takes map's place.
//     band is band.py's file. Without a map or a tempo, the band's own bpm is used with bar 0 at 0.
//
//   at(bar, beat, step)       seconds at a bar, a beat of it and a sixteenth of that beat; fractions are fine
//   barAt(t), beatAt(t)       the bar and the beat at a time, counted from 0; before bar 0 they are negative
//   phase(t, every)           0 to 1 through each `every` beats
//   level(part, t, smooth)    how loud a part is, 0 to 1, 0 outside the song; smooth averages over that many seconds
//   plays(part, bar, floor)   whether a part plays in a bar at all
//   count(part, t)            how many times it has struck by t, a whole number that steps on each hit
//   last(part, t), next(part, t)     the time of the hit before or at t, and of the one after; -Infinity and Infinity
//   since(part, t), until(part, t)   seconds since the last hit, and to the next
//   hit(part, t, decay)       1 on a hit and dying away; decay is per beat, 7 being gone by the next one
//   recent(part, t, n)        the times of the last n hits, the newest first
//   strongest(part, a, z, { gap, floor })   its loudest hits from bar a to bar z, no two within `gap` beats, in order,
//                             each { t, bar, level }: what to give each one a thing of its own on screen
//
// Parts are kick, hats, drums, bass, guitar, piano, other and vocals. A song split four ways has no guitar or piano, so
// asking for one stops with a message; has(part) says whether it is there.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Song = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // how many of a sorted list are at or before v
  function upTo(list, v) {
    let lo = 0, hi = list.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (list[m] <= v) lo = m + 1; else hi = m; }
    return lo;
  }

  function create({ map, band, tempo } = {}) {
    const beats = tempo && tempo.beats, grid = map || band;
    if (beats ? beats.length < 2 : !(grid && grid.bpm > 0)) throw new Error('Song: give it a map or a band with a bpm, or a tempo with its beats');
    const n = beats ? beats.length : 0, offset = beats ? beats[0] : (map && map.offset) || 0;
    const beat = beats ? (beats[n - 1] - beats[0]) / (n - 1) : 60 / grid.bpm;

    // past either end of the tracked beats, the nearest one's length carries on
    function secondsAt(q) {
      if (!beats) return offset + q * beat;
      const i = clamp(Math.floor(q), 0, n - 2);
      return beats[i] + (q - i) * (beats[i + 1] - beats[i]);
    }
    function beatAt(t) {
      if (!beats) return (t - offset) / beat;
      const i = clamp(upTo(beats, t) - 1, 0, n - 2);
      return i + (t - beats[i]) / (beats[i + 1] - beats[i]);
    }
    const at = (bar, bt = 0, step = 0) => secondsAt(bar * 4 + bt + step / 4), barAt = t => beatAt(t) / 4;
    const phase = (t, every = 1) => { const q = beatAt(t) / every; return q - Math.floor(q); };

    const parts = band ? band.parts : {}, fps = band ? band.fps : 30;
    const has = part => !!parts[part];
    function part(name) {
      if (!parts[name]) throw new Error(`Song: no part "${name}"; this song has ${Object.keys(parts).join(', ') || 'no band'}`);
      return parts[name];
    }
    const smoothed = new Map();
    function envelope(name, smooth) {
      const env = part(name).env, w = smooth ? Math.round(smooth * fps / 2) : 0;
      if (!w) return env;
      const key = name + w;
      if (!smoothed.has(key)) {
        const sum = [0], out = new Float32Array(env.length);
        for (const v of env) sum.push(sum[sum.length - 1] + v);
        for (let i = 0; i < env.length; i++) { const a = Math.max(0, i - w), z = Math.min(env.length, i + w + 1); out[i] = (sum[z] - sum[a]) / (z - a); }
        smoothed.set(key, out);
      }
      return smoothed.get(key);
    }
    function level(name, t, smooth = 0) {
      const env = envelope(name, smooth), f = t * fps, i = Math.floor(f);
      return i < 0 || i >= env.length - 1 ? 0 : (env[i] + (env[i + 1] - env[i]) * (f - i)) / 99;
    }
    const plays = (name, bar, floor = 0.3) => (part(name).bars[Math.floor(bar)] || 0) > floor;

    const count = (name, t) => upTo(part(name).onsets, t);
    const last = (name, t) => { const k = count(name, t); return k ? part(name).onsets[k - 1] : -Infinity; };
    const next = (name, t) => part(name).onsets[count(name, t)] ?? Infinity;
    const since = (name, t) => t - last(name, t), until = (name, t) => next(name, t) - t;
    const hit = (name, t, decay = 7) => Math.exp(-decay * since(name, t) / beat);
    const recent = (name, t, many = 4) => { const k = count(name, t); return part(name).onsets.slice(Math.max(0, k - many), k).reverse(); };
    // a hit is judged a moment after it starts, when it has reached its loudness
    function strongest(name, a, z, { gap = 1, floor = 0.3 } = {}) {
      const from = at(a), to = at(z), keep = [];
      const all = part(name).onsets.filter(t => t >= from && t < to).map(t => ({ t, bar: barAt(t), level: level(name, t + 0.03) })).filter(h => h.level > floor);
      for (const h of all.sort((p, q) => q.level - p.level || p.t - q.t)) if (keep.every(k => Math.abs(k.t - h.t) >= gap * beat * 0.98)) keep.push(h);
      return keep.sort((p, q) => p.t - q.t);
    }

    return { at, barAt, beatAt, phase, beat, bar: beat * 4, bpm: 60 / beat, offset, steady: !beats, has, parts: Object.keys(parts),
      level, plays, count, last, next, since, until, hit, recent, strongest };
  }

  return { create };
});
