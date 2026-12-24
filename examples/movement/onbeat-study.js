// OnBeat study: one recorded dance against a click, as it was recorded and then locked to three tempos by js/onbeat.js.
// Under each dancer runs a strip of time: the song's beats are the ticks, the dancer's landings the dots. Locked, every dot
// sits on a tick. The recording's own drift off them.
//   t plays it. A half beat of light round a dancer's feet marks each landing.
// Motion capture: mocap.cs.cmu.edu, created with funding from NSF EIA-0196217.
const OnBeatStudy = { create(env) {
  const W = env.width, H = env.height, data = JSON.parse(CLIP), clip = data.clips.groove, names = data.bones, INK = '#1d1a22', RED = '#e0245a', BLUE = '#2468f2';
  const FAR = { pelvis: [null, [0, 1, 0], 0], spine_01: ['pelvis', [0, 1, 0], 0.12], spine_02: ['spine_01', [0, 1, 0], 0.12], spine_03: ['spine_02', [0, 1, 0], 0.24], neck_01: ['spine_03', [0, 1, 0], 0.1], head: ['neck_01', [0, 1, 0], 0.22] };
  for (const [s, x] of [['l', 1], ['r', -1]]) Object.assign(FAR, { [`clavicle_${s}`]: ['spine_03', [x, 0, 0], 0.2], [`upperarm_${s}`]: [`clavicle_${s}`, [x, 0, 0], 0.3], [`lowerarm_${s}`]: [`upperarm_${s}`, [x, 0, 0], 0.27], [`hand_${s}`]: [`lowerarm_${s}`, [x, 0, 0], 0.18], [`thigh_${s}`]: ['pelvis', [0, -1, 0], 0.47], [`calf_${s}`]: [`thigh_${s}`, [0, -1, 0], 0.45], [`foot_${s}`]: [`calf_${s}`, [0, 0, 1], 0.16] });
  const turn = ([x, y, z, w], v) => { const c = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], t = c([x, y, z], v).map(q => 2 * q), u = c([x, y, z], t); return v.map((q, i) => q + w * t[i] + u[i]); };
  // each bone's two ends at a second of the recording, in hip heights
  function bones(s) {
    const f = Math.min(clip.n - 1.001, Math.max(0, s * clip.fps)), i = Math.floor(f), k = f - i, at = {}, hip = [0, 1, 2].map(a => (clip.hip[i * 3 + a] * (1 - k) + clip.hip[i * 3 + 3 + a] * k) / 1e4);
    const q = n => { const b = names.indexOf(n), A = [0, 1, 2, 3].map(j => clip.q[(i * names.length + b) * 4 + j]), B = [0, 1, 2, 3].map(j => clip.q[((i + 1) * names.length + b) * 4 + j]), g = A.reduce((v, a, j) => v + a * B[j], 0) < 0 ? -1 : 1, m = A.map((a, j) => a * (1 - k) + g * B[j] * k), L = Math.hypot(...m); return m.map(v => v / L); };
    for (const [n, [from, way, size]] of Object.entries(FAR)) { const a = !from ? hip : n.startsWith('thigh') ? turn(q('pelvis'), [n.endsWith('l') ? 0.1 : -0.1, -0.02, 0]).map((v, j) => v + hip[j]) : at[from][1], d = turn(q(n), way); at[n] = [a, a.map((v, j) => v + d[j] * size)]; }
    return at;
  }
  const slow = s => { let x = 0, z = 0, n = 0; for (let k = -0.5; k <= 0.5; k += 0.1) { const i = Math.min(clip.n - 1, Math.max(0, Math.round((s + k) * clip.fps))); x += clip.hip[i * 3]; z += clip.hip[i * 3 + 2]; n++; } return [x / n / 1e4, z / n / 1e4]; };
  const COLS = [['as it was recorded', 130, false], ['locked to 104 BPM', 104, true], ['locked to 130 BPM', 130, true], ['locked to 156 BPM', 156, true]].map(([name, bpm, lock]) => ({ name, bpm, lock, O: OnBeat.create(data, { bpm }) }));
  const FROM = 0.6, BEATS = 8, way = { from: FROM, beats: BEATS, back: true, every: 1 };
  function dancer(g, x, y, k, s, lit) {
    const B = bones(s), [cx, cz] = slow(s), p = v => [x + (v[0] - cx) * k + (v[2] - cz) * k * 0.25, y - v[1] * k + (v[2] - cz) * k * 0.12];
    g.fillStyle = lit > 0 ? `rgba(224,36,90,${0.55 * lit})` : 'rgba(29,26,34,0.1)'; g.beginPath(); g.ellipse(x, y + 6, k * 0.42, k * 0.1, 0, 0, Math.PI * 2); g.fill();
    g.lineCap = 'round'; g.lineJoin = 'round'; const near = s0 => B[`hand_${s0}`][0][2];
    const limb = (list, w, c) => { g.strokeStyle = c; g.lineWidth = w * k; g.beginPath(); list.forEach((v, i) => { const [a, b] = p(v); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.stroke(); };
    for (const s0 of near('l') < near('r') ? ['l', 'r'] : ['r', 'l']) { const c = s0 === 'l' ? BLUE : RED; limb([B[`thigh_${s0}`][0], B[`thigh_${s0}`][1], B[`calf_${s0}`][1], B[`foot_${s0}`][1]], 0.085, c); limb([B[`upperarm_${s0}`][0], B[`upperarm_${s0}`][1], B[`lowerarm_${s0}`][1], B[`hand_${s0}`][1]], 0.065, c); }
    limb([B.thigh_l[0], B.thigh_r[0], B.spine_01[1], B.spine_03[1], B.neck_01[1]], 0.13, INK); limb([B.clavicle_l[1], B.clavicle_r[1]], 0.1, INK); const [hx, hy] = p(B.head[1].map((v, i) => (v + B.head[0][i]) / 2)); g.fillStyle = INK; g.beginPath(); g.ellipse(hx, hy, k * 0.1, k * 0.13, 0, 0, Math.PI * 2); g.fill();
  }
  return { draw(g, t) {
    g.fillStyle = '#fbfaf6'; g.fillRect(0, 0, W, H); g.fillStyle = INK; g.font = '600 34px sans-serif'; g.textAlign = 'left'; g.fillText('One recorded dance, locked to the beat', 60, 74); g.font = '22px sans-serif'; g.fillText('Ticks are the song\'s beats. Dots are the dancer\'s landings.', 60, 110);
    COLS.forEach((c, i) => {
      const cw = (W - 120) / COLS.length, x = 60 + cw * (i + 0.5), spb = 60 / c.bpm, beat = t / spb, b0 = clip.beats.reduce((a, b) => Math.abs(b - FROM) < Math.abs(a - FROM) ? b : a), span = BEATS * spb;
      const u = ((t % (2 * span)) + 2 * span) % (2 * span), raw = b0 + (u > span ? 2 * span - u : u), s = c.lock ? c.O.at('groove', beat, way) : raw, gap = Math.min(...clip.beats.map(b => Math.abs(b - s)));
      dancer(g, x, 800, 330, s, Math.max(0, 1 - gap / 0.09)); g.fillStyle = INK; g.textAlign = 'center'; g.font = '600 24px sans-serif'; g.fillText(c.name, x, 190);
      // two beats either side of now
      const w = cw * 0.42, px = d => x + d / 2.2 * w; g.strokeStyle = 'rgba(29,26,34,0.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - w, 930); g.lineTo(x + w, 930); g.stroke();
      for (let k = Math.ceil(beat - 2.2); k <= beat + 2.2; k++) { g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(px(k - beat), 905); g.lineTo(px(k - beat), 955); g.stroke(); }
      let last = -9; g.fillStyle = RED; for (let d = -2.2; d <= 2.2; d += 0.01) { const q = c.lock ? c.O.at('groove', beat + d, way) : (() => { const v = (((t + d * spb) % (2 * span)) + 2 * span) % (2 * span); return b0 + (v > span ? 2 * span - v : v); })(); if (d - last > 0.2 && clip.beats.some(b => Math.abs(b - q) < 0.0035)) { g.beginPath(); g.arc(px(d), 930, 11, 0, Math.PI * 2); g.fill(); last = d; } }
      g.strokeStyle = BLUE; g.lineWidth = 3; g.beginPath(); g.moveTo(x, 885); g.lineTo(x, 975); g.stroke();
    });
  } };
} };
