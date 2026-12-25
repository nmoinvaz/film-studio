// Flow: what keeps a moving figure from looking like a puppet on strings. Recorded or posed, a body reads as hung from above when
// its feet slide and hover, when its fingers are cast in one shape, and when every part starts and stops at once. Here the feet
// stand where they come down and carry the hips, the fingers trail the hand, and poses run through one another.
//
//   const flow = Flow.create(THREE, rig), run = flow.read(mocap, 'salsa');       // once, a fifth of a second for a five second clip
//   const f = mocap.frame('salsa', t); rig.reset(); rig.place(mocap.under(f, at, yaw), yaw); mocap.apply(f);
//   run.stand(t); rig.fingers('l', run.trail('l', shape, t));
//
//   Flow.create(THREE, rig)   rig as js/mocap.js takes it, with step(side, ankle, pole). It leaves the rig reset.
//   read(mocap, name, o)   goes through a recording once for where each heel and ball of the foot is down. o.slow is the fastest a foot on
//     the ground moves, 0.45 m/s, near how far above the lowest one still counts, 0.035 m, and far how far a foot may stray before it is
//     let go to stand somewhere new, 0.09 m. It returns:
//       stand(t, { k: 1, hips: true })   call it after the recording is on the rig and the rig is placed on a floor at its own feet's
//         height. The hips come down or up to put the weight on the ground, and each foot that is down is held there, turning on
//         its ball or its heel. k eases it off, and hips false leaves the height of the body alone.
//       trail(side, shape, t, k)   a hand shape for rig.fingers with the fingers lagging behind the hand, the little one most
//       down(t)     how much of each foot is on the ground, [left, right]
//       check()     slide, the 95th percentile of how fast a foot that is down moves, in cm/s, and hover, how far off the floor its sole
//         is, in mm, before and after
//   Flow.path(keys)   a curve through [[t, value], ...], values numbers or arrays, that never overshoots. It stops where the values turn back or
//     hold, and runs through the keys between, where easing in and out of each would halt at every one
//   Flow.late(fn, by)   fn, that much later: give the elbow, the wrist and the fingers of a posed arm a little more delay each
//   Flow.level(fn, { from, to, fps: 60, give: 0.01, ease: 0.05 })   how far a body is raised to clear the floor, as a smooth curve. fn(t) is
//     the height it needs at t. Taken afresh each frame it jolts the whole body whenever another part comes down. The curve falls
//     at most give short of it, to within half a millimetre for a body, and ease is how long, in seconds, it takes to come and go
const Flow = (function () {
  'use strict';
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), io = k => { k = clamp(k); return k * k * (3 - 2 * k); };

  function path(keys) {
    const T = keys.map(k => k[0]), many = Array.isArray(keys[0][1]), Y = keys.map(k => many ? k[1] : [k[1]]), n = T.length, dim = Y[0].length, S = [];
    for (let c = 0; c < dim; c++) {
      const d = [], m = new Array(n).fill(0); for (let i = 0; i + 1 < n; i++) d.push((Y[i + 1][c] - Y[i][c]) / Math.max(1e-9, T[i + 1] - T[i]));
      for (let i = 1; i + 1 < n; i++) if (d[i - 1] * d[i] > 0) { const a = T[i] - T[i - 1], b = T[i + 1] - T[i]; m[i] = 3 * (a + b) / ((2 * b + a) / d[i - 1] + (b + 2 * a) / d[i]); }
      S.push(m);
    }
    return t => {
      let i = 0; while (i < n - 2 && t >= T[i + 1]) i++; const h = Math.max(1e-9, T[i + 1] - T[i]), u = clamp((t - T[i]) / h), a = u * u * (3 - 2 * u), b = u * (1 - u) ** 2 * h, e = -u * u * (1 - u) * h;
      const out = Y[i].map((y, c) => y + (Y[i + 1][c] - y) * a + S[c][i] * b + S[c][i + 1] * e); return many ? out : out[0];
    };
  }
  const late = (fn, by) => t => fn(t - by);
  function level(fn, { from, to, fps = 60, give = 0.01, ease = 0.05 }) {
    const N = Math.max(2, Math.ceil((to - from) * fps) + 1), need = Array.from({ length: N }, (_, i) => fn(Math.min(to, from + i / fps))), w = Math.max(1, Math.round(ease * fps));
    const top = need.map((_, i) => { let m = -Infinity; for (let j = Math.max(0, i - w); j <= Math.min(N - 1, i + w); j++) m = Math.max(m, need[j]); return m - give; }), a = smooth(top, 0.6 * w);
    return t => { const x = clamp((t - from) * fps, 0, N - 1.0001), i = Math.floor(x); return a[i] + (a[i + 1] - a[i]) * (x - i); };
  }

  // a run of numbers smoothed by a bell s samples wide
  const smooth = (a, s) => { const r = Math.ceil(s * 2.5), w = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-(((i - r) / s) ** 2) / 2)); return a.map((_, i) => { let e = 0, n = 0; for (let j = -r; j <= r; j++) { const k = clamp(i + j, 0, a.length - 1); e += a[k] * w[j + r]; n += w[j + r]; } return e / n; }); };
  // the runs of frames for which on holds, with short breaks closed and short runs left out
  function runs(on, gap, least) { const R = []; for (let i = 0; i < on.length; i++) if (on[i]) { const last = R[R.length - 1]; if (last && i - last[1] <= gap + 1) last[1] = i; else R.push([i, i]); } return R.filter(r => r[1] - r[0] + 1 >= least || r[0] === 0 || r[1] === on.length - 1); }

  function create(THREE, rig) {
    const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), B = rig.bones, wp = n => B[n].getWorldPosition(V()), wq = n => B[n].getWorldQuaternion(Q()), leg = {}, sole = {}, hand = {}, ahead = {};
    rig.reset(); const ground = rig.root.position.y;
    for (const s of 'lr') {
      // the heel and the ball of the foot, on the sole, each fixed to its bone
      const a = wp(`foot_${s}`), b = wp(`ball_${s}`), fwd = b.clone().sub(a).setY(0).normalize(), on = (n, p) => [B[n], B[n].worldToLocal(p.setY(ground).clone())]; sole[s] = { heel: on(`foot_${s}`, a.clone().addScaledVector(fwd, -0.035)), ball: on(`foot_${s}`, b.clone().addScaledVector(fwd, 0.015)), root: on(`ball_${s}`, b.clone()), tip: on(`ball_${s}`, b.clone().addScaledVector(fwd, 0.055)) };
      ahead[s] = fwd.clone().applyQuaternion(wq(`thigh_${s}`).invert()); leg[s] = wp(`thigh_${s}`).distanceTo(wp(`calf_${s}`)) + wp(`calf_${s}`).distanceTo(a); const f = wp(`middle_01_${s}`).sub(wp(`hand_${s}`)).normalize(), t = wp(`index_01_${s}`).sub(wp(`pinky_01_${s}`)), n = f.clone().cross(t).normalize().multiplyScalar(s === 'r' ? -1 : 1), q = wq(`hand_${s}`).invert(); hand[s] = { f: f.applyQuaternion(q), n: n.applyQuaternion(q) };
    }
    const spot = (s, k) => sole[s][k][0].localToWorld(sole[s][k][1].clone());

    function read(mocap, name, { slow = 0.45, near = 0.035, far = 0.09, fps = 60 } = {}) {
      const long = mocap.clips[name].seconds, N = Math.max(2, Math.round(long * fps) + 1), P = {}, H = { l: [], r: [] }, hipAt = { l: [], r: [] }, ankle = { l: [], r: [] }, all = [], rootAt = [];
      for (const s of 'lr') P[s] = { heel: [], ball: [] };
      for (let i = 0; i < N; i++) {
        const f = mocap.frame(name, i / fps); rig.reset(); rig.place(mocap.under(f, V(), 0), 0); mocap.apply(f); let low = Infinity;
        for (const s of 'lr') { for (const k of ['heel', 'ball']) { const p = spot(s, k); P[s][k].push(p); low = Math.min(low, p.y); } hipAt[s].push(wp(`thigh_${s}`)); ankle[s].push(wp(`foot_${s}`)); const q = wq(`hand_${s}`); H[s].push({ p: wp(`hand_${s}`), f: hand[s].f.clone().applyQuaternion(q), n: hand[s].n.clone().applyQuaternion(q) }); }
        all.push(low); rootAt.push(rig.root.position.clone());
      }
      rig.reset(); const w = Math.round(0.28 * fps), floor = all.map((_, i) => { let m = Infinity; for (let j = Math.max(0, i - w); j <= Math.min(N - 1, i + w); j++) m = Math.min(m, all[j]); return Math.min(m, 0.075); }), on = {}, speed = (a, i) => { const p = a[Math.max(0, i - 2)], q = a[Math.min(N - 1, i + 2)], dt = (Math.min(N - 1, i + 2) - Math.max(0, i - 2)) / fps; return [Math.hypot(q.x - p.x, q.z - p.z) / dt, Math.abs(q.y - p.y) / dt]; };
      for (const s of 'lr') { on[s] = {}; for (const k of ['heel', 'ball']) { const a = P[s][k], is = a.map((p, i) => { const [x, y] = speed(a, i); return p.y - floor[i] < near && x < slow && y < 0.4; }), r = runs(is, 3, 4); on[s][k] = new Array(N).fill(false); for (const [c, d] of r) for (let i = c; i <= d; i++) on[s][k][i] = true; } }
      // how far the whole body moves up or down to put its lowest planted foot on the floor
      let rise = new Array(N).fill(NaN); for (let i = 0; i < N; i++) { let m = Infinity; for (const s of 'lr') for (const k of ['heel', 'ball']) if (on[s][k][i]) m = Math.min(m, P[s][k][i].y); if (m < Infinity) rise[i] = -m; }
      const known = rise.map((v, i) => isNaN(v) ? -1 : i).filter(i => i >= 0); rise = rise.map((v, i) => { if (!isNaN(v)) return v; if (!known.length) return 0; const b = known.find(j => j > i), a = [...known].reverse().find(j => j < i); return a === undefined ? rise[b] : b === undefined ? rise[a] : rise[a] + (rise[b] - rise[a]) * (i - a) / (b - a); }); rise = smooth(rise, 0.07 * fps);
      // where each foot is kept from: the ball holds it if it is down, or else the heel, and it passes from one to the other where it stands
      const off = {}, flat = {}, held = {}, press = {}, heels = {}; for (const s of 'lr') { flat[s] = smooth(on[s].heel.map((v, i) => +(v && on[s].ball[i])), 0.03 * fps); press[s] = smooth(on[s].ball.map(Number), 0.03 * fps); heels[s] = smooth(on[s].heel.map(Number), 0.03 * fps); }
      const high = (s, k, i) => { const b = P[s].ball[i].y; return k === 'ball' ? b : b + (P[s].heel[i].y - b) * (1 - flat[s][i]); };
      const pin = () => { for (const s of 'lr') {
        const D = new Array(N).fill(null), F = runs(on[s].heel.map((v, i) => v || on[s].ball[i]), 0, 1); held[s] = new Array(N).fill(0);
        let gone = null; for (const [a, b] of F) {
          let from = a; while (from <= b) {
            // it stands at the middle of where the recording has it, and is towed along once that is more than far away
            const kind = i => on[s].ball[i] ? 'ball' : 'heel', k0 = kind(from), c = V(); let n = 0, to = from; for (; to <= b && (kind(to) === k0 || to - from <= 3); to++) { const p = P[s][k0][to]; if ((n < 6 || Math.hypot(p.x - c.x / n, p.z - c.z / n) < far)) { c.add(p); n++; } } to--;
            const at = from > a ? P[s][k0][from].clone().add(D[from - 1]) : c.multiplyScalar(1 / n); if (from === a && gone) at.addScaledVector(gone.d, Math.max(0, 1 - (a - gone.i) / (0.25 * fps)));
            for (let i = from; i <= to; i++) { const p = P[s][k0][i], x = at.x - p.x, z = at.z - p.z, l = Math.hypot(x, z), m = l > far ? far / l : 1; at.set(p.x + x * m, 0, p.z + z * m); D[i] = V(x * m, -(high(s, k0, i) + rise[i]), z * m); held[s][i] = 1; } from = to + 1;
          }
          gone = { i: b, d: V(D[b].x, 0, D[b].z) };
        }
        // through the air it goes from how it left the ground to how it will come down
        const ks = D.map((v, i) => v ? i : -1).filter(i => i >= 0); off[s] = D.map((v, i) => { if (v) return v; if (!ks.length) return V(); const b = ks.find(j => j > i), a = [...ks].reverse().find(j => j < i), u = a === undefined || b === undefined ? 0 : io((i - a) / (b - a)), x = a === undefined ? D[b] : D[a], y = b === undefined ? D[a] : D[b]; return x.clone().lerp(y, u).multiplyScalar(b === undefined || a === undefined ? Math.exp(-((Math.min(Math.abs(i - (a ?? 1e9)), Math.abs(i - (b ?? 1e9))) / (0.25 * fps)) ** 2)) : 1); });
        for (const c of 'xyz') { const v = smooth(off[s].map(p => p[c]), 0.022 * fps); off[s].forEach((p, i) => { p[c] = v[i]; }); }
        // and never goes through the floor
        const sunk = off[s].map((p, i) => Math.max(0, -(Math.min(high(s, 'heel', i), high(s, 'ball', i)) + rise[i] + p.y))), lift = smooth(sunk.map((_, i) => Math.max(...[-2, -1, 0, 1, 2].map(j => sunk[clamp(i + j, 0, N - 1)]))), 0.03 * fps); off[s].forEach((p, i) => { p.y += lift[i]; });
      } };
      pin();
      // a leg that can't reach its foot brings the hips down
      { const short = new Array(N).fill(0); for (let i = 0; i < N; i++) for (const s of 'lr') if (held[s][i]) { const h = hipAt[s][i], a = ankle[s][i], x = a.x + off[s][i].x - h.x, z = a.z + off[s][i].z - h.z, y = h.y + rise[i] - (a.y + rise[i] + off[s][i].y), most = leg[s] * 0.98, over = x * x + z * z + y * y > most * most ? y - Math.sqrt(Math.max(0, most * most - x * x - z * z)) : 0; short[i] = Math.max(short[i], over); } if (Math.max(...short) > 1e-4) { const wide = short.map((_, i) => { let m = 0; for (let j = -4; j <= 4; j++) m = Math.max(m, short[clamp(i + j, 0, N - 1)]); return m; }), v = smooth(wide, 0.05 * fps); rise = rise.map((r, i) => r - v[i]); pin(); } }

      const pick = (a, t) => { const x = clamp(t * fps, 0, N - 1.0001), i = Math.floor(x), k = x - i; return typeof a[0] === 'number' ? a[i] + (a[i + 1] - a[i]) * k : a[i].clone().lerp(a[i + 1], k); }, round = t => mocap.clips[name].loop ? ((t % long) + long) % long : clamp(t, 0, long);
      const firm = {}; for (const s of 'lr') firm[s] = smooth(held[s], 0.05 * fps);
      const lag = {}; for (const s of 'lr') { const v = H[s].map((_, i) => { const a = H[s][Math.max(0, i - 2)].p, b = H[s][Math.min(N - 1, i + 2)].p, d = b.clone().sub(a).multiplyScalar(fps / 4), h = H[s][i]; return -0.1 * d.dot(h.n) + 0.045 * d.dot(h.f); }); lag[s] = smooth(v, 0.035 * fps); }
      function stand(t, { k = 1, hips = true } = {}) {
        t = round(t); const yaw = Math.atan2(...(q => { const v = V(0, 0, 1).applyQuaternion(q); return [v.x, v.z]; })(rig.root.getWorldQuaternion(Q()))), Y = V(0, 1, 0), base = rig.root.position.clone(), was = pick(rootAt, t), up = hips ? pick(rise, t) * k : 0, ground = base.y - was.y, goal = (s, kind) => pick(P[s][kind], t).add(pick(off[s], t).multiplyScalar(k)).sub(was).applyAxisAngle(Y, yaw).add(base).setComponent(1, pick(P[s][kind], t).y + pick(off[s], t).y * k + up + ground); rig.root.position.y += up; rig.root.updateMatrixWorld(true);
        for (const s of 'lr') {
          if (!held[s].some(Boolean)) continue; const even = pick(flat[s], t) * k, toeOn = pick(press[s], t);
          const foot = B[`foot_${s}`], q = wq(`foot_${s}`), a = wp(`foot_${s}`), knee = wp(`calf_${s}`), hip = wp(`thigh_${s}`), ball = spot(s, 'ball'), heel = spot(s, 'heel'), v = ball.clone().sub(heel), level = v.clone().setY(0).normalize(), turn = Q().slerp(Q().setFromUnitVectors(v.normalize(), level), even), pivot = ball.clone(), d = goal(s, 'heel').sub(heel).lerp(goal(s, 'ball').sub(ball), toeOn + (1 - toeOn) * 0.5 * (1 - pick(heels[s], t))); d.lerp(pick(off[s], t).multiplyScalar(k).applyAxisAngle(Y, yaw), 1 - pick(firm[s], t)); if (!hips) d.y = 0;
          const to = a.clone().sub(pivot).applyQuaternion(turn).add(pivot).add(d), lowest = Math.min(ball.y, heel.clone().sub(pivot).applyQuaternion(turn).add(pivot).y) + d.y - ground; if (hips && lowest < 0) to.y -= lowest * k;
          // a leg stops short of dead straight, where the knee would snap, and comes to it gently
          const reach = to.clone().sub(hip), d0 = reach.length(), d1 = leg[s] * 0.98, soft = leg[s] * 0.018; if (d0 > d1) to.copy(hip).addScaledVector(reach, (d1 + soft * (1 - Math.exp((d1 - d0) / soft))) / d0);
          // the knee keeps its own way of bending, but never backward
          const down = a.clone().sub(hip).normalize(), across = v => v.addScaledVector(down, -v.dot(down)), out = across(knee.clone().sub(hip)), fore = across(ahead[s].clone().applyQuaternion(wq(`thigh_${s}`))).normalize(); const ahead1 = out.dot(fore); out.addScaledVector(fore, 0.07 + 0.5 * (Math.hypot(ahead1, 0.06) - ahead1)).normalize(); rig.step(s, to, to.clone().add(wp(`thigh_${s}`)).multiplyScalar(0.5).add(out)); foot.quaternion.copy(foot.parent.getWorldQuaternion(Q()).invert().multiply(turn.multiply(q))); foot.updateMatrixWorld(true);
          // toes lie flat while the ball of the foot is down, and never curl under it
          const toe = B[`ball_${s}`], from = spot(s, 'tip').sub(spot(s, 'root')).normalize(), line = spot(s, 'ball').sub(spot(s, 'heel')).normalize(), side = Y.clone().cross(line).normalize(), rise1 = line.clone().cross(side), under = Math.atan2(from.dot(rise1), from.dot(line)), lay = from.clone(); if (under < -0.1) lay.applyAxisAngle(side, under + 0.1); const bend = Q().setFromUnitVectors(from, lay); lay.lerp(lay.clone().setY(0).normalize(), clamp(toeOn * k)).normalize(); lay.y = Math.max(lay.y, (ground - spot(s, 'root').y) / 0.055); lay.normalize(); bend.premultiply(Q().setFromUnitVectors(from.applyQuaternion(bend), lay)); toe.quaternion.copy(wq(`foot_${s}`).invert().multiply(bend.multiply(wq(`ball_${s}`)))); toe.updateMatrixWorld(true);
        }
        return rig;
      }
      const trail = (s, shape, t, k = 1) => { const o = { ...shape }; ['index', 'middle', 'ring', 'pinky'].forEach((q, i) => { const x = pick(lag[s], clamp(round(t) - 0.03 - 0.022 * i, 0, long)), life = 0.025 * Math.sin(t * 2.1 + i * 0.8 + (s === 'l' ? 0 : 2)); o[q] = clamp((shape[q] ?? 0.3) + k * (clamp(x, -0.2, 0.26) * (0.8 + 0.12 * i) + life), 0, 1); }); o.thumb = clamp((shape.thumb ?? 0.25) + 0.4 * k * clamp(pick(lag[s], clamp(round(t) - 0.04, 0, long)), -0.2, 0.3), 0, 1); return o; };
      const down = t => ['l', 'r'].map(s => pick(held[s], round(t)));
      function check() {
        const go = fix => { const slide = [], hover = []; let last = null; for (let i = 0; i < N; i += 2) { const f = mocap.frame(name, i / fps); rig.reset(); rig.place(mocap.under(f, V(), 0), 0); mocap.apply(f); if (fix) stand(i / fps); const now = {}; for (const s of 'lr') { const k = on[s].ball[i] ? 'ball' : on[s].heel[i] ? 'heel' : null; if (!k) continue; const p = spot(s, k); now[s] = [k, p]; hover.push(Math.abs(p.y) * 1000); if (last && last[s] && last[s][0] === k) slide.push(Math.hypot(p.x - last[s][1].x, p.z - last[s][1].z) * fps / 2 * 100); } last = now; } const top = a => a.length ? +a.sort((x, y) => x - y)[Math.floor(0.95 * (a.length - 1))].toFixed(1) : 0; return { slide: top(slide), hover: top(hover) }; };
        const before = go(false), after = go(true); rig.reset(); return { before, after };
      }
      return { stand, trail, down, check };
    }
    rig.reset(); return { read };
  }
  return { create, path, late, level };
})();
if (typeof module !== 'undefined') module.exports = Flow;
