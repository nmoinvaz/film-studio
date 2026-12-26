// Flow: what keeps a moving figure from looking like a puppet on strings. Recorded or posed, a body reads as hung from above when
// its feet slide and hover, when its fingers are cast in one shape, and when every part starts and stops at once. Here the feet
// stand where they come down and carry the hips, the fingers trail the hand, and poses run through one another.
//
//   const flow = Flow.create(THREE, rig), run = flow.read(mocap, 'salsa');       // once, a fifth of a second for a five second clip
//   const f = mocap.frame('salsa', t); rig.reset(); rig.place(mocap.under(f, at, yaw), yaw); mocap.apply(f);
//   run.stand(t); rig.fingers('l', run.trail('l', shape, t));
//
//   Flow.create(THREE, rig, { touch, solid })   rig as js/mocap.js takes it, with step(side, ankle, pole). It leaves the rig reset. touch is
//     [[bone, point, radius], ...] over the body, the points in each bone's own frame. A figure on its hands, head or back needs it, or
//     its feet are taken to stand.
//   Flow.shod(THREE, rig)   call it first, before any Solid or Flow of the rig. A body measured barefoot stands with the soles of its shoes
//     in the floor. This finds how far, { up, heel, ball } in metres, and raises rig.model in its root by it, for everything else to go by
//   Flow.touch(THREE, rig, solid, { on })   those points, taken from the skin by a Solid: the furthest of each part, every way round
//   read(mocap, name, o)   goes through a recording once for where each heel and ball of the foot is down. o.slow is the fastest a foot on
//     the ground moves, 0.45 m/s, near how far above the lowest one still counts, 0.035 m, and far how far a foot may stray before it is
//     let go to stand somewhere new, 0.09 m. It returns:
//     o.lying is for someone who lies or sits on the floor: the back and the hips rest on it, and a leg recorded under it bends up onto it,
//     where otherwise the body is raised until the feet are clear. It goes by the touch points on the trunk, the thighs and the head.
//     o.ground, from Flow.ground, is what the feet stand on, in the clip's own space, for a recording made on stairs or a slope. With
//     o.carry the recording was made on a flat floor and is carried over that ground: each foot comes down on it, tipped as it
//     slopes, a foot in the air clears it, and the body rises and sinks with the two feet.
//       stand(t, { k: 1, hips: true })   call it after the recording is on the rig and the rig is placed on a floor at its own feet's
//         height. The hips come down or up to put the weight on the ground, and each foot that is down is held there, turning on
//         its ball or its heel. k eases it off, and hips false leaves the height of the body alone. A body that lands from a fall, or that
//         floats without having jumped, is stood on its feet even where the recording lost them. The toes bend only as a hinge, flat where
//         the ball of the foot is down, and the heel comes up where the ankle can bend no further. With a solid, a thigh folded into the
//         belly comes out of it: the back straightens and the knee swings round, the feet and a hand on the floor staying where they are.
//       clear(t, { k: 1, pose, hands: true, legs: false })   call it after stand. An arm recorded inside a leg is taken round it, to one side and in good time. A hand on the floor
//         stays there and only its elbow moves. pose(t) poses the figure at any time as it is before clear, for one that is steadied
//         or posed over. It is gone through once. With a solid, from js/solid.js, it goes by this figure's own thickness and takes an
//         arm out of the other arm and the chest too. hands: false moves only the elbows, for hands that hold something.
//         legs: true takes whichever leg is in the air round the one that stands, for a spin or a step that crosses. It needs a solid
//       trail(side, shape, t, k)   a hand shape for rig.fingers with the fingers lagging behind the hand, the little one most
//       down(t)     how much of each foot is on the ground, [left, right]
//       toes(side)  how the toes are at this moment: up, how far they are bent up from the sole, in degrees, and lift, how far their tip is
//         above the ball of the foot, in metres
//       check()     before and after, the 95th percentile over the feet that are down of slide, how fast one moves, in cm/s, hover, how far off
//         the floor its sole is, in mm, and toes, how far they point up off the floor, in degrees
//       plants      every time a foot stands: { side, from, to, x, y, z }, y being how high the ball of it was recorded, to fit steps to
//   Flow.ground(shapes)   ground made of { x: [a, b], z: [a, b], y }, a step or a box, and { x, z, y: [y0, y1] }, a ramp from y0 at the
//     first z to y1 at the last, on a floor at 0. A function (x, z) => y stands for any other shape. at(x, z) is its height, the highest
//     where two overlap, and slope(x, z) how fast it rises toward x and toward z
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
  // an angle kept between two others, which it comes to gently
  const tame = (x, a, b) => { const e = x > 0 ? b : -a, v = Math.abs(x), k = 0.75 * e; return v <= k ? x : Math.sign(x) * (k + (e - k) * (1 - Math.exp((k - v) / (e - k)))); };
  // about how much of the body each joint carries
  const MASS = [['pelvis', 0.14], ['spine_02', 0.14], ['spine_03', 0.2], ['head', 0.08], ...[...'lr'].flatMap(s => [[`upperarm_${s}`, 0.03], [`lowerarm_${s}`, 0.03], [`calf_${s}`, 0.1], [`foot_${s}`, 0.06]])];
  function level(fn, { from, to, fps = 60, give = 0.01, ease = 0.05 }) {
    const N = Math.max(2, Math.ceil((to - from) * fps) + 1), need = Array.from({ length: N }, (_, i) => fn(Math.min(to, from + i / fps))), w = Math.max(1, Math.round(ease * fps));
    const top = need.map((_, i) => { let m = -Infinity; for (let j = Math.max(0, i - w); j <= Math.min(N - 1, i + w); j++) m = Math.max(m, need[j]); return m - give; }), a = smooth(top, 0.6 * w);
    return t => { const x = clamp((t - from) * fps, 0, N - 1.0001), i = Math.floor(x); return a[i] + (a[i + 1] - a[i]) * (x - i); };
  }

  function ground(shapes) {
    const inside = (v, r) => !r || (v >= r[0] && v <= r[1]), fns = shapes.filter(q => typeof q === 'function'), S = shapes.filter(q => typeof q !== 'function').map(q => { const ramp = Array.isArray(q.y), g = ramp ? (q.y[1] - q.y[0]) / (q.z[1] - q.z[0]) : 0; return { on: (x, z) => inside(x, q.x) && inside(z, q.z), y: (x, z) => ramp ? q.y[0] + g * (z - q.z[0]) : q.y, slope: () => [0, g] }; });
    for (const f of fns) S.push({ on: () => true, y: f, slope: (x, z) => [(f(x + 0.04, z) - f(x - 0.04, z)) / 0.08, (f(x, z + 0.04) - f(x, z - 0.04)) / 0.08] });
    const top = (x, z) => { let best = null, y = 0; for (const q of S) if (q.on(x, z) && q.y(x, z) > y) { y = q.y(x, z); best = q; } return [y, best]; };
    return { at: (x, z) => top(x, z)[0], slope: (x, z) => { const q = top(x, z)[1]; return q ? q.slope(x, z) : [0, 0]; } };
  }

  // a run of numbers smoothed by a bell s samples wide
  const smooth = (a, s) => { const r = Math.ceil(s * 2.5), w = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-(((i - r) / s) ** 2) / 2)); return a.map((_, i) => { let e = 0, n = 0; for (let j = -r; j <= r; j++) { const k = clamp(i + j, 0, a.length - 1); e += a[k] * w[j + r]; n += w[j + r]; } return e / n; }); };
  // each frame given the most of any within r frames of it
  const wide = (a, r) => a.map((_, i) => { let m = -Infinity; for (let j = Math.max(0, Math.ceil(i - r)); j <= Math.min(a.length - 1, i + r); j++) m = Math.max(m, a[j]); return m; });
  // the runs of frames for which on holds, with short breaks closed and short runs left out
  function runs(on, gap, least) { const R = []; for (let i = 0; i < on.length; i++) if (on[i]) { const last = R[R.length - 1]; if (last && i - last[1] <= gap + 1) last[1] = i; else R.push([i, i]); } return R.filter(r => r[1] - r[0] + 1 >= least || r[0] === 0 || r[1] === on.length - 1); }

  const skinOf = touch;
  function create(THREE, rig, { touch = [], solid = null } = {}) {
    const girth = { thigh: 0.062, calf: 0.045, lowerarm: 0.036, hand: 0.032, finger: 0.022, chest: 0.1, ...(solid ? { ...solid.girth, thigh: solid.girth.thigh * 0.8, calf: solid.girth.calf * 0.85, chest: solid.girth.chest * 0.85 } : {}) };
    const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), B = rig.bones, wp = n => B[n].getWorldPosition(V()), wq = n => B[n].getWorldQuaternion(Q()), leg = {}, sole = {}, hand = {}, ahead = {};
    rig.reset(); const ground = rig.root.position.y;
    for (const s of 'lr') {
      // the heel and the ball of the foot, on the sole, each fixed to its bone
      const a = wp(`foot_${s}`), b = wp(`ball_${s}`), fwd = b.clone().sub(a).setY(0).normalize(), { heel: up0 = 0, ball: up1 = 0 } = rig.soles || {}, on = (n, p, up) => [B[n], B[n].worldToLocal(p.setY(ground + up).clone())]; sole[s] = { heel: on(`foot_${s}`, a.clone().addScaledVector(fwd, -0.035), up0), ball: on(`foot_${s}`, b.clone().addScaledVector(fwd, 0.015), up1), root: on(`ball_${s}`, b.clone(), up1), tip: on(`ball_${s}`, b.clone().addScaledVector(fwd, 0.055), up1), side: V(0, 1, 0).cross(fwd).normalize().applyQuaternion(wq(`foot_${s}`).invert()), toe: B[`ball_${s}`].quaternion.clone(), fwd, flat: wq(`foot_${s}`) };
      ahead[s] = fwd.clone().applyQuaternion(wq(`thigh_${s}`).invert()); leg[s] = wp(`thigh_${s}`).distanceTo(wp(`calf_${s}`)) + wp(`calf_${s}`).distanceTo(a); const f = wp(`middle_01_${s}`).sub(wp(`hand_${s}`)).normalize(), t = wp(`index_01_${s}`).sub(wp(`pinky_01_${s}`)), n = f.clone().cross(t).normalize().multiplyScalar(s === 'r' ? -1 : 1), q = wq(`hand_${s}`).invert(); hand[s] = { f: f.applyQuaternion(q), n: n.applyQuaternion(q) };
    }
    // the closest two points of the lines a to b and c to d, as the way from the second to the first
    const between = (a, b, c, d) => {
      const u = b.clone().sub(a), v = d.clone().sub(c), r = a.clone().sub(c), A = u.dot(u) || 1e-9, C = v.dot(v) || 1e-9, m = u.dot(v), n = A * C - m * m; let s = n > 1e-9 ? clamp((m * v.dot(r) - C * u.dot(r)) / n) : 0; const e = clamp((m * s + v.dot(r)) / C); s = clamp((m * e - u.dot(r)) / A);
      return a.clone().addScaledVector(u, s).sub(c.clone().addScaledVector(v, e));
    }, armTo = rig.reach;
    const spot = (s, k) => sole[s][k][0].localToWorld(sole[s][k][1].clone());
    // the way a foot's sole runs, and the way up from it
    const hinge = s => { const line = spot(s, 'ball').sub(spot(s, 'heel')).normalize(); return { line, rise: line.clone().cross(sole[s].side.clone().applyQuaternion(wq(`foot_${s}`))).normalize() }; };

    function read(mocap, name, { slow = 0.45, near = 0.035, far = 0.09, fps = 60, ground: land = null, carry = false, lying = false } = {}) {
      const long = mocap.clips[name].seconds, N = Math.max(2, Math.round(long * fps) + 1), P = {}, H = { l: [], r: [] }, hipAt = { l: [], r: [] }, ankle = { l: [], r: [] }, all = [], rootAt = [], mass = [], rests = touch.filter(([b]) => !(lying ? /^(foot|ball|calf)_/ : /^(foot|ball)_/).test(b.name)), prop = [], trunk = [], back = rests.filter(([b]) => /^(pelvis|spine|thigh|head)/.test(b.name)), arms = [];
      // the skin of each hand and foot, for someone down on the floor
      const skin = {}; if (lying && solid) for (const s of 'lr') { skin[`hand_${s}`] = skinOf(THREE, rig, solid, { on: new RegExp(`^(lowerarm|hand|thumb|index|middle|ring|pinky)(_0\\d)?_${s}$`) }); skin[`foot_${s}`] = skinOf(THREE, rig, solid, { on: new RegExp(`^(foot|ball)_${s}$`) }); }
      const lowOf = n => Math.min(Infinity, ...(skin[n] || []).map(([b, p]) => b.localToWorld(p.clone()).y));
      // heights are kept over the ground under each point: U is that ground, and E how high each foot goes over a flat floor
      const U = {}, E = {}, hill = land && carry, curl = { l: [], r: [] }, tilt = { l: [], r: [] }, slant = p => { if (!land || carry) return V(0, 1, 0); const [x, z] = land.slope(p.x, p.z); return V(-x, 1, -z).normalize(); }; let raise = null; for (const s of 'lr') { P[s] = { heel: [], ball: [] }; U[s] = { heel: [], ball: [] }; }
      for (let i = 0; i < N; i++) {
        const f = mocap.frame(name, i / fps); rig.reset(); rig.place(mocap.under(f, V(), 0), 0); mocap.apply(f); let low = Infinity;
        for (const s of 'lr') { for (const k of ['heel', 'ball']) { const p = spot(s, k), u = land ? land.at(p.x, p.z) : 0; U[s][k].push(u); if (!carry) p.y -= u; P[s][k].push(p); low = Math.min(low, p.y); } { const { line, rise } = hinge(s), v = spot(s, 'tip').sub(spot(s, 'root')); curl[s].push(Math.atan2(v.dot(rise), v.dot(line))); tilt[s].push(Math.asin(clamp(line.dot(slant(spot(s, 'ball'))), -1, 1))); } hipAt[s].push(wp(`thigh_${s}`)); ankle[s].push(wp(`foot_${s}`)); const q = wq(`hand_${s}`); H[s].push({ p: wp(`hand_${s}`), f: hand[s].f.clone().applyQuaternion(q), n: hand[s].n.clone().applyQuaternion(q) }); }
        const lowest1 = L => Math.min(Infinity, ...L.map(([b, p, r]) => { const q = b.localToWorld(p.clone()); return q.y - (r || 0) - (land && !carry ? land.at(q.x, q.z) : 0); })); prop.push(lowest1(rests)); trunk.push(lying ? lowest1(back) : Infinity); arms.push({ l: lowOf('hand_l'), r: lowOf('hand_r') }); all.push(low); rootAt.push(rig.root.position.clone()); { let y = 0, w = 0; for (const [n, k] of MASS) if (B[n]) { y += k * wp(n).y; w += k; } mass.push(y / w); }
      }
      rig.reset(); const w = Math.round(0.28 * fps), floor = all.map((_, i) => { let m = Infinity; for (let j = Math.max(0, i - w); j <= Math.min(N - 1, i + w); j++) m = Math.min(m, all[j]); let e = Infinity; for (let j = Math.max(0, i - 3); j <= Math.min(N - 1, i + 3); j++) e = Math.min(e, prop[j]); return Math.min(m, 0.075, e + 0.03); }), on = {}, speed = (a, i) => { const p = a[Math.max(0, i - 2)], q = a[Math.min(N - 1, i + 2)], dt = (Math.min(N - 1, i + 2) - Math.max(0, i - 2)) / fps; return [Math.hypot(q.x - p.x, q.z - p.z) / dt, Math.abs(q.y - p.y) / dt]; };
      for (const s of 'lr') { on[s] = {}; for (const k of ['heel', 'ball']) { const a = P[s][k], is = a.map((p, i) => { const [x, y] = speed(a, i); return p.y - floor[i] < near && x < slow && y < 0.4; }), r = runs(is, 3, 4); on[s][k] = new Array(N).fill(false); for (const [c, d] of r) for (let i = c; i <= d; i++) on[s][k][i] = true; } }
      // after a fall of more than 0.3 m, when the body falls as anything does, whatever is lowest stops it, however high it was recorded. A foot the recording has standing there is left as it is
      const landed = {}, tow = {}, ways = { l: [], r: [] }; for (const s of 'lr') { landed[s] = new Array(N).fill(0); tow[s] = new Array(N).fill(far); } const aloft = new Array(N).fill(false); { const d = Math.max(1, Math.round(fps / 30)), g = mass.map((_, i) => { const a = clamp(i, d, N - 1 - d); return (mass[a - d] + mass[a + d] - 2 * mass[a]) * (fps / d) ** 2; }), foot = i => Math.min(...[...'lr'].flatMap(s => [P[s].heel[i].y, P[s].ball[i].y]));
        // a body only leaves the ground as fast as it takes to stay up that long
        const rate = i => (mass[Math.min(N - 1, i + 1)] - mass[Math.max(0, i - 1)]) * fps / 2, flies = (a, b) => a === 0 || Math.max(...[-2, -1, 0, 1, 2, 3].map(j => rate(clamp(a + j, 0, N - 1)))) > 3 * (b - a) / fps;
        const free = runs(g.map((v, i) => v < -6 && Math.min(foot(i), prop[i]) > 0.03), 2, 0.07 * fps), air = runs(all.map((_, i) => Math.min(foot(i), prop[i]) > 0.12 || free.some(([a, b]) => i >= a && i <= b)), 2, 0.07 * fps).filter(([a, b]) => free.some(([c, e]) => c <= b && e >= a) && flies(a, b));
        // a foot held flat from frame a to b, pointing as it does on average from frame c to d
        const plant = (s, a, b, c, d) => { const way = V(); for (let i = Math.max(a, c); i <= Math.min(N - 1, d); i++) way.add(P[s].ball[i]).sub(P[s].heel[i]); ways[s].push({ at: (a + b) / 2, way: way.setY(0).normalize() }); for (let i = a; i <= b; i++) { landed[s][i] = 1; tow[s][i] = 1; on[s].ball[i] = on[s].heel[i] = true; } };
        air.forEach(([a, b], j) => {
          if (Math.max(...mass.slice(a, b + 1)) - mass[b] < 0.3) return;
          const next = air[j + 1] ? air[j + 1][0] - 1 : Infinity, from = b + 1; let to = Math.min(next, N - 1, from + Math.round(0.35 * fps)), least = Infinity; for (let i = from; i <= to; i++) { least = Math.min(least, foot(i)); if (i > from + 0.05 * fps && foot(i) > least + 0.04 && g[i] < -3) to = i - 1; }
          for (const s of 'lr') {
            if (on[s].heel.some((v, i) => i >= from && i <= from + 0.12 * fps && (v || on[s].ball[i]))) continue;
            const is = P[s].ball.map((p, i) => i >= from && i <= to && Math.min(P[s].heel[i].y, p.y) < Math.min(foot(i), prop[i]) + 0.08);
            for (const [c, e] of runs(is, 6, 1)) {
              plant(s, c, e, e - Math.round(0.06 * fps), e + Math.round(0.1 * fps)); for (let i = c; i <= e; i++) on[s].heel[i] = i >= from + 0.05 * fps && (to !== next || i <= to - 0.07 * fps);
            }
          }
        }); for (const [a, b] of air) for (let i = a; i <= b; i++) { aloft[i] = true; for (const s of 'lr') on[s].heel[i] = on[s].ball[i] = false; }
        // a body that isn't falling stands on something, so where it floats, the feet that hardly move are down
        const up = i => air.some(([a, b]) => i >= a - 1 && i <= b + 1), idle = runs(all.map((_, i) => !up(i) && prop[i] > foot(i) + 0.02 && ![...'lr'].some(s => on[s].heel[i] || on[s].ball[i])), 0, 0.12 * fps);
        for (const [a, b] of idle) {
          let floats = 0; for (let i = a; i <= b; i++) floats += +(foot(i) > floor[i] + near); if (floats < 0.5 * (b - a + 1) || b - a < 0.12 * fps || (rate(b) - rate(a)) * fps / (b - a) < -4) continue;
          for (const s of 'lr') { const low = i => Math.min(P[s].heel[i].y, P[s].ball[i].y), k = low(a) - P[s].ball[a].y < -0.005 ? 'heel' : 'ball', far1 = Math.max(...P[s][k].slice(a, b + 1).map(p => Math.hypot(p.x - P[s][k][a].x, p.z - P[s][k][a].z))); let near1 = true; for (let i = a; i <= b; i++) near1 = near1 && low(i) < foot(i) + 0.05; if (near1 && far1 < 0.12) { for (let i = a; i <= b; i++) { tow[s][i] = 0.3; for (const k of ['heel', 'ball']) on[s][k][i] = P[s][k][i].y < foot(i) + 0.05; } } }
        } }
      // a foot at rest on its heel, its ball only a little up, is flat on the floor
      for (const s of 'lr') for (const [a, b] of runs(P[s].ball.map((p, i) => { const [x, y] = speed(P[s].ball, i); return on[s].heel[i] && p.y - floor[i] < 0.065 && x < 0.25 && y < 0.25; }), 3, 0.2 * fps)) for (let i = a; i <= b; i++) on[s].ball[i] = true;
      // how far off flat the recording has the toes and the sole of a foot that is flat, which is how far off they are all through
      const set = {}, rolled = {}; for (const s of 'lr') { const is = on[s].ball.map((v, i) => v && on[s].heel[i] ? i : -1).filter(i => i >= 0), mid = a => is.length < 4 ? 0 : is.map(i => a[i]).sort((x, y) => x - y)[is.length >> 1]; set[s] = { toe: clamp(mid(curl[s]), -1, 1), sole: clamp(mid(tilt[s]), -0.21, 0.21) };
        // shoes bend up at the toes as the foot rolls off them, and spring back once it has left the ground
        const a = on[s].ball.map(Number), n = 0.13 * fps; for (let i = 1; i < N; i++) if (!on[s].ball[i]) { let j = i - 1; while (j >= 0 && !on[s].ball[j] && i - j <= n) j--; a[i] = j >= 0 && on[s].ball[j] ? 1 - io((i - j) / n) : 0; } rolled[s] = smooth(a, 0.012 * fps); }
      const flying = smooth(wide(aloft.map(Number), 0.05 * fps), 0.05 * fps);
      // a body recorded floating rests on whatever of it is lowest, unless it is in flight
      const under1 = all.map((v, i) => aloft[i] ? floor[i] : Math.max(floor[i], Math.min(v, prop[i])));
      // how much each foot is up off the floor
      const footUp = {}; for (const s of 'lr') { const up = low => P[s].ball.map((p, i) => on[s].ball[i] ? 0 : io((p.y - low[i] - 0.025) / 0.05)); footUp[s] = smooth(up(under1).map((v, i) => on[s].heel[i] ? 0 : v), 0.03 * fps); }
      // how far the whole body moves up or down to put its lowest planted foot on the floor
      let rise = new Array(N).fill(NaN); for (let i = 0; i < N; i++) { let m = Infinity; for (const s of 'lr') for (const k of ['heel', 'ball']) if (on[s][k][i]) m = Math.min(m, P[s][k][i].y); if (m < Infinity) rise[i] = -m; }
      let sat = new Array(N).fill(0); if (lying) for (let i = 0; i < N; i++) { const by = isNaN(rise[i]) ? 0 : rise[i], k = 1 - io((trunk[i] + by - 0.03) / 0.22); sat[i] = k; if (k > 0) rise[i] = by * (1 - k) - trunk[i] * k;
        // where a hand holds the body up, the body and the arm each give half of what it is recorded under the floor
        const sunk = Math.min(arms[i].l, arms[i].r) + (isNaN(rise[i]) ? 0 : rise[i]); if (sunk < 0) rise[i] = (isNaN(rise[i]) ? 0 : rise[i]) - 0.5 * sunk * (1 - k); }
      const known = rise.map((v, i) => isNaN(v) ? -1 : i).filter(i => i >= 0); rise = rise.map((v, i) => { if (!isNaN(v)) return v; if (!known.length) return 0; const b = known.find(j => j > i), a = [...known].reverse().find(j => j < i); return a === undefined ? rise[b] : b === undefined ? rise[a] : rise[a] + (rise[b] - rise[a]) * (i - a) / (b - a); }); rise = smooth(rise, 0.07 * fps); sat = smooth(sat, 0.07 * fps);
      // where each foot is kept from: the ball holds it if it is down, or else the heel, and it passes from one to the other where it stands
      const off = {}, spotAt = {}, flat = {}, held = {}, press = {}, heels = {}; for (const s of 'lr') { flat[s] = smooth(on[s].heel.map((v, i) => +(v && on[s].ball[i])), 0.045 * fps); press[s] = smooth(on[s].ball.map(Number), 0.03 * fps); heels[s] = smooth(on[s].heel.map(Number), 0.03 * fps); }
      const high = (s, k, i) => { const b = P[s].ball[i].y; return k === 'ball' ? b : b + (P[s].heel[i].y - b) * (1 - flat[s][i]); };
      // how high the floor is, under a body the recording has resting on something else below it
      let deep; const pin = () => { deep = smooth(prop.map((v, i) => Math.min(0, v + rise[i])), 0.03 * fps); for (const s of 'lr') {
        const D = new Array(N).fill(null), F = runs(on[s].heel.map((v, i) => v || on[s].ball[i]), 0, 1); held[s] = new Array(N).fill(0);
        let gone = null; for (const [a, b] of F) {
          let from = a; while (from <= b) {
            // it stands at the middle of where the recording has it, and is towed along once that is more than far away
            const kind = i => on[s].ball[i] ? 'ball' : 'heel', k0 = kind(from), c = V(); let n = 0, to = from; for (; to <= b && (kind(to) === k0 || to - from <= 3); to++) { const p = P[s][k0][to]; if ((n < 6 || Math.hypot(p.x - c.x / n, p.z - c.z / n) < tow[s][to])) { c.add(p); n++; } } to--;
            const near1 = i => tow[s][i], at = from > a ? P[s][k0][from].clone().add(D[from - 1]) : c.multiplyScalar(1 / n); if (from === a && gone) at.addScaledVector(gone.d, Math.max(0, 1 - (a - gone.i) / (0.25 * fps)));
            for (let i = from; i <= to; i++) { const p = P[s][k0][i], x = at.x - p.x, z = at.z - p.z, l = Math.hypot(x, z), m = l > near1(i) ? near1(i) / l : 1; at.set(p.x + x * m, 0, p.z + z * m); D[i] = V(x * m, -(high(s, k0, i) + rise[i]), z * m); held[s][i] = 1; } from = to + 1;
          }
          gone = { i: b, d: V(D[b].x, 0, D[b].z) };
        }
        // through the air it goes from how it left the ground to how it will come down
        const ks = D.map((v, i) => v ? i : -1).filter(i => i >= 0); off[s] = D.map((v, i) => { if (v) return v; if (!ks.length) return V(); const b = ks.find(j => j > i), a = [...ks].reverse().find(j => j < i), u = a === undefined || b === undefined ? 0 : io((i - a) / (b - a)), x = a === undefined ? D[b] : D[a], y = b === undefined ? D[a] : D[b]; return x.clone().lerp(y, u).multiplyScalar(b === undefined || a === undefined ? Math.exp(-((Math.min(Math.abs(i - (a ?? 1e9)), Math.abs(i - (b ?? 1e9))) / (0.25 * fps)) ** 2)) : 1); });
        E[s] = U[s]; if (hill) { const F1 = {}; for (const kind of ['heel', 'ball']) { const u = P[s][kind].map((p, i) => land.at(p.x + off[s][i].x, p.z + off[s][i].z)); U[s][kind] = u; F1[kind] = u.map((v, i) => { if (held[s][i] || !ks.length) return v; const b = ks.find(j => j > i), a = [...ks].reverse().find(j => j < i); return a === undefined ? u[b] : b === undefined ? u[a] : u[a] + (u[b] - u[a]) * io((i - a) / (b - a)); }); } E[s] = F1; }
        spotAt[s] = {}; for (const kind of ['heel', 'ball']) { const a = off[s].map((p, i) => { const v = p.clone().add(P[s][kind][i]); v.y += rise[i] + E[s][kind][i]; return v; }), b = a.map(() => V()); for (const c of 'xyz') smooth(a.map(p => p[c]), 0.022 * fps).forEach((v, i) => { b[i][c] = v; }); spotAt[s][kind] = b; }
        for (const c of 'xyz') { const v = smooth(off[s].map(p => p[c]), 0.022 * fps); off[s].forEach((p, i) => { p[c] = v[i]; }); }
        // and never goes through the floor
        const sunk = off[s].map((p, i) => Math.max(0, deep[i] - (Math.min(...['heel', 'ball'].map(k => high(s, k, i) + (hill ? E[s][k][i] - U[s][k][i] : 0))) + rise[i] + p.y))), lift = smooth(wide(sunk, 2), 0.03 * fps); off[s].forEach((p, i) => { p.y += lift[i]; }); if (hill) for (const kind of ['heel', 'ball']) spotAt[s][kind].forEach((p, i) => { p.y += lift[i]; });
      } if (hill) raise = smooth(E.l.ball.map((_, i) => (E.l.ball[i] + E.l.heel[i] + E.r.ball[i] + E.r.heel[i]) / 4), 0.1 * fps); };
      pin();
      // a leg that can't reach its foot brings the hips down
      { const short = new Array(N).fill(0); for (let i = 0; i < N; i++) for (const s of 'lr') if (held[s][i]) { const h = hipAt[s][i], a = ankle[s][i], x = a.x + off[s][i].x - h.x, z = a.z + off[s][i].z - h.z, y = h.y + rise[i] - (a.y + rise[i] + off[s][i].y) + (hill ? raise[i] - (E[s].heel[i] + E[s].ball[i]) / 2 : 0), most = leg[s] * 0.98, over = x * x + z * z + y * y > most * most ? y - Math.sqrt(Math.max(0, most * most - x * x - z * z)) : 0; short[i] = Math.max(short[i], over); } if (Math.max(...short) > 1e-4) { const v = smooth(wide(short, 4), 0.05 * fps); rise = rise.map((r, i) => r - (lying ? Math.min(v[i], Math.max(0, trunk[i] + r)) : v[i])); pin(); } }

      if (hill) for (const s of 'lr') off[s].forEach((p, i) => { p.y += (E[s].heel[i] + E[s].ball[i]) / 2 - raise[i]; });
      const pick = (a, t) => { const x = clamp(t * fps, 0, N - 1.0001), i = Math.floor(x), k = x - i; return typeof a[0] === 'number' ? a[i] + (a[i + 1] - a[i]) * k : a[i].clone().lerp(a[i + 1], k); }, round = t => mocap.clips[name].loop ? ((t % long) + long) % long : clamp(t, 0, long);
      const firm = {}; for (const s of 'lr') firm[s] = smooth(wide(held[s], 0.08 * fps), 0.035 * fps); const still = {}; for (const s of 'lr') still[s] = ways[s].length ? smooth(landed[s], 0.03 * fps) : null;
      const lag = {}; for (const s of 'lr') { const v = H[s].map((_, i) => { const a = H[s][Math.max(0, i - 2)].p, b = H[s][Math.min(N - 1, i + 2)].p, d = b.clone().sub(a).multiplyScalar(fps / 4), h = H[s][i]; return -0.1 * d.dot(h.n) + 0.045 * d.dot(h.f); }); lag[s] = smooth(v, 0.035 * fps); }
      let need = null, prop1 = null, gave = null, give = null, open = null;
      // how much of a body down on the floor each hand holds up
      const bear = {}; if (lying && solid) for (const s of 'lr') bear[s] = smooth(wide(arms.map((o, i) => io((-o[s] - rise[i] + 0.01) / 0.05)), 0.03 * fps), 0.05 * fps);
      function stand(t, { k = 1, hips = true } = {}) {
        t = round(t); const yaw = Math.atan2(...(q => { const v = V(0, 0, 1).applyQuaternion(q); return [v.x, v.z]; })(rig.root.getWorldQuaternion(Q()))), Y = V(0, 1, 0), base = rig.root.position.clone(), was = pick(rootAt, t), up = hips ? (pick(rise, t) + (hill ? pick(raise, t) : 0)) * k : 0, ground = base.y - was.y, goal = (s, kind) => { const p = pick(P[s][kind], t), q = pick(spotAt[s][kind], t); if (land && !hill) p.y += pick(U[s][kind], t); if (!hips) q.y -= pick(rise, t); p.lerp(q, k); const y = p.y; return p.sub(was).applyAxisAngle(Y, yaw).add(base).setComponent(1, y + ground); }; rig.root.position.y += up; rig.root.updateMatrixWorld(true);
        // the ground under a point in the world: how high it is, the way straight up from it, and the way along it
        const own = p => p.clone().sub(base).applyAxisAngle(Y, -yaw).add(was), under = p => { if (!land) return ground; const c = own(p); return ground + land.at(c.x, c.z); }, slope = p => { const c = own(p); return land.slope(c.x, c.z); }, upright = p => { if (!land) return Y; const [x, z] = slope(p); return V(-x, 1, -z).normalize().applyAxisAngle(Y, yaw); }, along = (h, p) => { if (!land) return h; const n = upright(p); return h.setY(-(h.x * n.x + h.z * n.z) / n.y).normalize(); };
        // the way up from the ground the toes are over, which may turn under them, as at the top of a ramp, but not at the edge of a step
        const over = (p, line) => { const n = upright(p); if (!land) return n; const way = line.clone().setY(0); if (way.length() < 0.2) return n; way.normalize(); const at = d => under(p.clone().addScaledVector(way, d)), y = at(0), y1 = at(0.04), y2 = at(0.08), bent = 2 * y1 - y - y2; if (Math.abs(y2 - y) > 0.04 || Math.abs(bent) > 0.02) return n; const v = way.multiplyScalar(0.08).setY(y2 - y).normalize(); return n.addScaledVector(v, -n.dot(v)).normalize(); };
        for (const s of 'lr') {
          const stands = held[s].some(Boolean), even = pick(flat[s], t) * k, toeOn = pick(press[s], t);
          const foot = B[`foot_${s}`], q = wq(`foot_${s}`), a = wp(`foot_${s}`), knee = wp(`calf_${s}`), hip = wp(`thigh_${s}`), ball = spot(s, 'ball'), heel = spot(s, 'heel'), v = ball.clone().sub(heel), level = along(v.clone().setY(0).normalize(), ball), N = upright(ball), easy = set[s].sole > 0 ? io((a.clone().sub(knee).angleTo(v) - 0.7) / 0.5) : 1, turn = Q().setFromAxisAngle(sole[s].side.clone().applyQuaternion(q), set[s].sole * k * easy * (1 - pick(flying, t))).slerp(Q().setFromUnitVectors(v.normalize(), level), v.y > level.y ? Math.max(even, toeOn * k) : even), pivot = ball.clone(), d = goal(s, 'heel').sub(heel).lerp(goal(s, 'ball').sub(ball), toeOn + (1 - toeOn) * 0.5 * (1 - pick(heels[s], t))); d.lerp(pick(off[s], t).multiplyScalar(k).applyAxisAngle(Y, yaw), 1 - pick(firm[s], t)); if (!hips) d.y = 0;
          // a foot on the ground tips only a little onto its edge
          { const set = turn.clone().multiply(q), side = sole[s].side.clone().applyQuaternion(set), line = v.clone().applyQuaternion(turn), tip = Math.atan2(-side.dot(N), line.clone().cross(side).dot(N)), on = Math.max(toeOn, pick(heels[s], t)) * k * Math.sqrt(Math.max(0, 1 - line.dot(N) ** 2)) * (1 - io((Math.abs(tip) - 1.7) / 0.9)); const shin = knee.clone().sub(a).normalize(), lean = c => Math.abs(Math.asin(clamp(side.clone().applyAxisAngle(line, c).dot(shin), -1, 1))), flat1 = (tip - tame(tip, -0.35, 0.35)) * on; let c = flat1; for (let i = 0; i < 6 && lean(c) > Math.max(0.42, lean(0)); i++) c *= 0.7; turn.premultiply(Q().setFromAxisAngle(line, c)); }
          // a foot that comes down badly recorded stands flat, pointing the way it does once it is read well again
          if (still[s]) { const x = t * fps, n = ways[s].reduce((m, w) => Math.abs(x - w.at) < Math.abs(x - m.at) ? w : m); turn.slerp(Q().setFromUnitVectors(sole[s].fwd, n.way.clone().applyAxisAngle(Y, yaw)).multiply(sole[s].flat).multiply(q.clone().invert()), pick(still[s], t) * k); }
          let extra = give ? pick(give[`foot_${s}`], t) * k : 0; const put = () => {
            const to = a.clone().sub(pivot).applyQuaternion(turn).add(pivot).add(d), heel1 = heel.clone().sub(pivot).applyQuaternion(turn).add(pivot), lowest = land ? Math.min(...[ball, heel1].map(p => p.y + d.y - under(p.clone().add(d)))) : Math.min(ball.y, heel1.y) + d.y - ground - pick(deep, t); const sunk1 = hips && lowest < 0 && (!land || lowest > -0.05) ? -lowest : 0; if (need) need[s] = sunk1; to.y += Math.max(sunk1, prop1 && hips ? pick(prop1[s], t) : 0) * k;
            // the leg of someone sitting on the floor, folded up small, goes with the hips
            if (lying) to.y += (a.y - to.y) * pick(sat, t) * (1 - io((a.distanceTo(hip) / leg[s] - 0.2) / 0.2)) * k; to.y += extra;
            // a leg stops short of dead straight, where the knee would snap, and comes to it gently
            const reach = to.clone().sub(hip), d0 = reach.length(), d1 = leg[s] * 0.98, soft = leg[s] * 0.018; if (d0 > d1) to.copy(hip).addScaledVector(reach, (d1 + soft * (1 - Math.exp((d1 - d0) / soft))) / d0);
            // the knee keeps its own way of bending, but never backward, unless it is bent so far that its way is plain
            const down = a.clone().sub(hip).normalize(), across = v => v.addScaledVector(down, -v.dot(down)), out = across(knee.clone().sub(hip)), fore = across(ahead[s].clone().applyQuaternion(wq(`thigh_${s}`))).normalize(); const ahead1 = out.dot(fore); out.addScaledVector(fore, (lying ? 0.3 : 1) * 0.07 + (lying ? 0.3 : 1) * 0.5 * (Math.hypot(ahead1, 0.06) - ahead1) * (1 - io((out.length() - 0.14) / 0.12))).normalize(); rig.step(s, to, to.clone().add(wp(`thigh_${s}`)).multiplyScalar(0.5).add(out)); foot.quaternion.copy(foot.parent.getWorldQuaternion(Q()).invert().multiply(turn.clone().multiply(q))); foot.updateMatrixWorld(true);
          };
          // how far a foot is bent up toward its shin, and the axis that lets it down
          const cocked = () => { const up = wp(`calf_${s}`).sub(wp(`foot_${s}`)).normalize(), line = spot(s, 'ball').sub(spot(s, 'heel')).normalize(); return { bent: Math.asin(clamp(line.dot(up), -1, 1)), axis: up.cross(line).normalize() }; };
          // a sole stays flat only as far as the ankle bends, and then the heel comes up, or the toes with the leg along the floor
          if (stands) { put(); const { bent, axis } = cocked(), over = bent - tame(bent, lying ? -0.98 : -1.6, 0.87); if (over > 0 || (lying && over < 0)) { turn.premultiply(Q().setFromAxisAngle(axis, over * k)); put(); } }
          // a foot on its side lies on its edge, which is lower than its sole
          if (stands && skin[`foot_${s}`]) for (let i = 0; i < 2; i++) { const low = lowOf(`foot_${s}`) - ground; if (low > -0.002) break; extra -= low * k; put(); }
          if (gave) gave[`foot_${s}`] = extra;
          // a foot in the air hangs: nothing bends it up toward the shin
          const loose = pick(footUp[s], t) * k; if (loose > 0) { const { bent, axis } = cocked(), over = bent - 0.3; if (over > 0) { const w = foot.getWorldQuaternion(Q()).premultiply(Q().setFromAxisAngle(axis, over * loose)); foot.quaternion.copy(foot.parent.getWorldQuaternion(Q()).invert().multiply(w)); foot.updateMatrixWorld(true); } }
          // toes are a hinge: flat on the floor where the ball of the foot is down, near straight in the air, and never through the floor
          const { line, rise: over1 } = hinge(s), root = spot(s, 'root'), v1 = spot(s, 'tip').sub(root).normalize(), n1 = over(root, line), ly = line.dot(n1), oy = over1.dot(n1), most = 1.05 - 1.0 * (1 - pick(rolled[s], t)) * k, R = Math.hypot(ly, oy), floor1 = under(root) + pick(deep, t), g = (floor1 - root.y) * n1.y / 0.055, flat1 = Math.max(-0.1, Math.asin(clamp(g / Math.max(R, 1e-3), -1, 1)) - Math.atan2(ly, oy));
          const close = hips ? 1 - io((root.y - floor1 - 0.02) / 0.05) : 0;
          let bend = tame(Math.atan2(v1.dot(over1), v1.dot(line)) - set[s].toe * k, -0.2, most) - 0.13 * (1 - pick(rolled[s], t)) * k; bend += (tame(flat1, -0.2, 1.05) - bend) * Math.max(toeOn, close) * io(2 * oy); if (hips && R > 1e-3 && g > -R) bend += Math.max(0, Math.min(1.05, Math.asin(clamp(g / R, -1, 1)) - Math.atan2(ly, oy)) - bend);
          B[`ball_${s}`].quaternion.slerp(Q().setFromAxisAngle(sole[s].side, -bend).multiply(sole[s].toe), k); B[`ball_${s}`].updateMatrixWorld(true);
        }
        if (open) unfold({ l: pick(open.l, t) * k, r: pick(open.r, t) * k, lean: V(...['x', 'y', 'z'].map(c => pick(open[c], t) * k)).applyQuaternion(wq('pelvis')) }, s => (lies[s] ? pick(lies[s], t) : 0) * k);
        // a hand that holds the body up lies flat on the floor, with the elbow bent as far as that takes
        if (lying && solid) for (const s of 'lr') {
          const h = B[`hand_${s}`], q = wq(`hand_${s}`), n = hand[s].n.clone().applyQuaternion(q), on = pick(bear[s], t) * k, by = give ? pick(give[`hand_${s}`], t) * k : 0; let all1 = 0;
          const lift = y => { const w = wp(`hand_${s}`), e = wp(`lowerarm_${s}`); w.y += y; e.y += 0.5 * y; all1 += y; armTo.call(rig, s, w, e); h.quaternion.copy(h.parent.getWorldQuaternion(Q()).invert().multiply(q)); h.updateMatrixWorld(true); };
          if (on > 0.001) { q.premultiply(Q().slerp(Q().setFromUnitVectors(n, V(0, -1, 0)), on * 0.85)); lift(by); } else if (by > 1e-4) lift(by);
          for (let i = 0; i < 3; i++) { const low = lowOf(`hand_${s}`) - ground; if (low > -0.002) break; lift(-low * k); }
          if (gave) { gave[`hand_${s}`] = all1; gave[`near_${s}`] = 1 - io((lowOf(`hand_${s}`) - ground - 0.01) / 0.06); }
        }
        return rig;
      }
      // the legs swung about the line from hip to ankle and the back leaned, by the angles given, each hand kept in place as far as it holds him up
      const turnBy = (n, q) => { const b = B[n]; b.quaternion.copy(b.parent.getWorldQuaternion(Q()).invert().multiply(q.clone().multiply(wq(n)))); b.updateMatrixWorld(true); };
      function unfold({ l, r, lean }, holds) {
        for (const [s, a] of [['l', l], ['r', r]]) { if (Math.abs(a) < 1e-4) continue; const f = wq(`foot_${s}`), foot = B[`foot_${s}`]; turnBy(`thigh_${s}`, Q().setFromAxisAngle(wp(`foot_${s}`).sub(wp(`thigh_${s}`)).normalize(), a)); foot.quaternion.copy(foot.parent.getWorldQuaternion(Q()).invert().multiply(f)); foot.updateMatrixWorld(true); }
        const long1 = lean.length(); if (long1 < 1e-4) return; const ax = lean.clone().normalize(), H1 = [...'lr'].map(s => [s, holds(s), wp(`hand_${s}`), wp(`lowerarm_${s}`), wq(`hand_${s}`)]);
        for (const n of ['spine_01', 'spine_02', 'spine_03']) turnBy(n, Q().setFromAxisAngle(ax, long1 / 3)); for (const n of ['neck_01', 'head']) turnBy(n, Q().setFromAxisAngle(ax, -0.3 * long1));
        for (const [s, on1, w, e, q] of H1) { turnBy(`upperarm_${s}`, Q().setFromAxisAngle(ax, -0.85 * long1 * (1 - on1))); if (on1 < 0.01) continue; const h = B[`hand_${s}`]; armTo.call(rig, s, wp(`hand_${s}`).lerp(w, on1), wp(`lowerarm_${s}`).lerp(e, on1)); h.quaternion.copy(h.parent.getWorldQuaternion(Q()).invert().multiply(wq(`hand_${s}`).slerp(q, on1))); h.updateMatrixWorld(true); }
      }
      // what that takes at this moment, found a step at a time by whichever of them gets the leg out soonest
      function folded(i) {
        const sum = { l: 0, r: 0, lean: V() }, room = 0.02, hips1 = wp('spine_01'), hold = o => lies[o] ? lies[o][i] : 0, held1 = [...'lr'].filter(o => hold(o) > 0.05).map(o => [o, wp(`hand_${o}`)]), add = v => { if (sum.lean.clone().add(v).length() > 0.9) return; sum.lean.add(v); unfold({ l: 0, r: 0, lean: v }, hold); };
        const spine = wp('spine_03').sub(hips1).normalize(); if (!held1.length && [...'lr'].every(s => wp(`calf_${s}`).sub(wp(`thigh_${s}`)).normalize().dot(spine) < -0.05)) return sum;
        for (let n = 0; n < 24; n++) {
          let left = 0;
          // no further than the arm he leans on can follow: he tips toward it instead
          if (sum.lean.length() > 1e-3) for (const [o, at] of held1) { const S = wp(`upperarm_${o}`), u = at.clone().sub(S), over = (u.length() - 0.97 * arm1[o]) * hold(o); if (over < 0.003) continue; const g = S.clone().sub(hips1).cross(u.normalize()); left = Math.max(left, over); add(g.multiplyScalar(over / Math.max(0.02, g.lengthSq()))); }
          solid.now(belly);
          for (const s of 'lr') {
            const h = wp(`thigh_${s}`), knee = wp(`calf_${s}`), a = wp(`foot_${s}`), ax = a.clone().sub(h).normalize(); let worst = null, arm = 0; const see = (deep, p, n, lean) => { if (!lean) arm = Math.max(arm, deep + 0.02); if (deep > (worst ? worst.deep : 0.002)) worst = { deep, p, n, lean }; };
            // an arm in the way comes first: the thigh may press on the belly for it
            for (const o of 'lr') if (beside[s + o]?.[i]) for (const [c, d, r1] of [['upperarm', 'lowerarm', 0.8 * solid.girth.upperarm], ['lowerarm', 'hand', girth.lowerarm], ['hand', 'middle_01', girth.hand]]) for (const [p, q, r2] of [[h.clone().lerp(knee, 0.4), knee, girth.thigh], [knee, a.clone().lerp(knee, 0.2), girth.calf]]) {
              const y = wp(`${d}_${o}`), x = wp(`${c}_${o}`).lerp(y, c === 'upperarm' ? 0.4 : 0), v = between(p, q, x, y), u = q.clone().sub(p), w = clamp(x.clone().add(v).sub(p).dot(u) / u.lengthSq()), way = beside[s + o][i].clone().applyQuaternion(wq('pelvis')), d1 = v.dot(way), e1 = (r1 + r2 - 0.004) ** 2 - v.lengthSq(); if (e1 > 0) see(Math.sqrt(d1 * d1 + e1) - d1, p.clone().addScaledVector(u, w), way, false); }
            if (h.distanceTo(a) < 0.93 * leg[s]) for (const u of [0.45, 0.6, 0.75, 0.9, 1]) { const p = h.clone().lerp(knee, u), q = solid.skin(p, { among: belly }); if (q && q.off < 1.3 * Math.abs(q.d) + 0.025) see(solid.girth.thigh * (1 - 0.25 * u) - q.d - room + 0.02 * io(arm / 0.02), p, q.n, true); }
            if (!worst) continue; left = Math.max(left, worst.deep); const { deep, p, n } = worst, j = ax.clone().cross(p.clone().sub(h)).dot(n), g = worst.lean ? p.clone().sub(hips1).cross(n) : V(), all1 = j * j + 1.5 * g.lengthSq() + 1e-3, a1 = clamp(sum[s] + 0.8 * j * deep / all1, -0.8, 0.8) - sum[s], b1 = g.multiplyScalar(-0.8 * 1.5 * deep / all1);
            sum[s] += a1; unfold({ l: s === 'l' ? a1 : 0, r: s === 'r' ? a1 : 0, lean: V() }, hold); add(b1);
          }
          if (left < 0.004) break;
        }
        return sum;
      }
      // how much each hand of someone down there lies on the floor, whether or not it bears him
      const lies = {}; if (lying && solid) for (const s of 'lr') lies[s] = smooth(arms.map((o, i) => 1 - io((o[s] + rise[i] - 0.015) / 0.07)), 0.05 * fps);
      const arm1 = {}; for (const s of 'lr') arm1[s] = wp(`upperarm_${s}`).distanceTo(wp(`lowerarm_${s}`)) + wp(`lowerarm_${s}`).distanceTo(wp(`hand_${s}`));
      const belly = solid ? solid.points.filter(q => /^(spine|clavicle)/.test(q.bone)) : [];
      // which side of each arm he leans on a leg keeps to: the one it is on for most of the time the hand is down, in the hips' own frame
      const beside = {}; for (const o in lies) for (const [a, b] of runs(lies[o].map(v => v > 0.05), 3, 1)) {
        const sum = { l: V(), r: V() }; for (let i = a; i <= b; i += 2) { const f = mocap.frame(name, i / fps); rig.reset(); rig.place(mocap.under(f, V(), 0), 0); mocap.apply(f); stand(i / fps); const q = wq('pelvis').invert(); for (const s of 'lr') { const v = between(wp(`calf_${s}`).lerp(wp(`thigh_${s}`), 0.4), wp(`calf_${s}`).lerp(wp(`foot_${s}`), 0.5), wp(`lowerarm_${o}`), wp(`hand_${o}`)), far1 = v.length(); sum[s].addScaledVector(v.normalize().applyQuaternion(q), 1 / (0.05 + far1)); } }
        for (const s of 'lr') { const way = sum[s].normalize(), L = beside[s + o] ||= []; for (let i = a; i <= b; i++) L[i] = way; }
      }
      // and once more over the smoothed result, for what easing one moment into the next put back
      const far2 = a => a.map((_, i) => { let m = 0; for (let j = Math.max(0, i - 4); j <= Math.min(N - 1, i + 4); j++) if (Math.abs(a[j]) > Math.abs(m)) m = a[j]; return m; });
      if (solid) for (let pass = 0; pass < 2; pass++) {
        const L = { l: [], r: [], x: [], y: [], z: [] }; for (let i = 0; i < N; i++) { const f = mocap.frame(name, i / fps); rig.reset(); rig.place(mocap.under(f, V(), 0), 0); mocap.apply(f); stand(i / fps); const q = folded(i), v = q.lean.applyQuaternion(wq('pelvis').invert()); L.l.push(q.l); L.r.push(q.r); for (const c of 'xyz') L[c].push(v[c]); } rig.reset();
        if (!Object.values(L).some(a => a.some(v => Math.abs(v) > 0.01))) break;
        const was = open; open = {}; for (const c in L) { const x = pass ? smooth(L[c], 0.04 * fps) : smooth(far2(L[c]), 0.06 * fps); open[c] = was ? x.map((v, i) => v + was[c][i]) : x; }
      }
      // over an edge, a foot held up out of the ground is let down over a few frames, not at once
      if (hill) { const L = { l: [], r: [] }; for (let i = 0; i < N; i++) { const f = mocap.frame(name, i / fps); rig.reset(); rig.place(mocap.under(f, V(), 0), 0); mocap.apply(f); need = {}; stand(i / fps); for (const s of 'lr') L[s].push(need[s] || 0); } need = null; prop1 = {}; for (const s of 'lr') prop1[s] = smooth(wide(L[s], 0.07 * fps), 0.04 * fps); rig.reset(); }
      if (lying && solid) { const L = {}; for (let i = 0; i < N; i++) { const f = mocap.frame(name, i / fps); rig.reset(); rig.place(mocap.under(f, V(), 0), 0); mocap.apply(f); gave = {}; stand(i / fps); for (const k in gave) (L[k] ||= []).push(gave[k]); } gave = null; give = {}; for (const k in L) give[k] = smooth(wide(L[k], 0.05 * fps), 0.04 * fps); rig.reset(); }
      const trail = (s, shape, t, k = 1) => { const o = { ...shape }, flat1 = give ? 1 - 0.9 * k * pick(give[`near_${s}`], round(t)) : 1; ['index', 'middle', 'ring', 'pinky'].forEach((q, i) => { const x = pick(lag[s], clamp(round(t) - 0.03 - 0.022 * i, 0, long)), life = 0.025 * Math.sin(t * 2.1 + i * 0.8 + (s === 'l' ? 0 : 2)); o[q] = clamp(((shape[q] ?? 0.3) + k * (clamp(x, -0.2, 0.26) * (0.8 + 0.12 * i) + life)) * flat1, 0, 1); }); o.thumb = clamp((shape.thumb ?? 0.25) + 0.4 * k * clamp(pick(lag[s], clamp(round(t) - 0.04, 0, long)), -0.2, 0.3), 0, 1); return o; };
      const toes = s => { const v = spot(s, 'tip').sub(spot(s, 'root')), { line, rise } = hinge(s); return { up: Math.atan2(v.dot(rise), v.dot(line)) * 180 / Math.PI, lift: v.y }; };
      // how far each arm has to go round a leg it was recorded inside, in the hips' own frame, always to the one side of it
      const round1 = new Map(), wayRound = (pose, kept) => {
        const NAMES = ['upperarm', 'lowerarm', 'hand', 'middle_01', 'middle_03', 'thigh', 'calf', 'foot'], F = Array.from({ length: N }, (_, i) => { pose(i / fps); const p = wp('pelvis'), q = wq('pelvis').invert(), o = {}, at = n => wp(n).sub(p).applyQuaternion(q); for (const s of 'lr') for (const n of NAMES) o[`${n}_${s}`] = at(`${n}_${s}`); if (solid) for (const n of ['spine_02', 'neck_01']) o[n] = at(n); return o; }), out = {};
        const LEG = q => [[`thigh_${q}`, `calf_${q}`, girth.thigh], [`calf_${q}`, `foot_${q}`, girth.calf]], ARM = s => [['lowerarm', 'hand', girth.lowerarm], ['hand', 'middle_01', girth.hand], ['middle_01', 'middle_03', girth.finger]].map(([a, b, r]) => [`${a}_${s}`, `${b}_${s}`, r]);
        for (const s of 'lr') { out[s] = Array.from({ length: N }, () => V()); const o1 = s === 'l' ? 'r' : 'l', mine = kept ? ARM(s).slice(0, 1) : ARM(s);
          // what it can be inside, each with the way out to take when it is right through the middle, and how much of that is this arm's to go
          const met = [...'lr'].map(q => [LEG(q), F1 => F1[`thigh_${q}`].clone().sub(F1[`thigh_${q === 'l' ? 'r' : 'l'}`]), 1]); if (solid) met.push([kept ? ARM(o1).slice(0, 1) : ARM(o1), F1 => F1[`upperarm_${s}`].clone().sub(F1[`upperarm_${o1}`]), 0.5], [[['spine_02', 'neck_01', girth.chest]], F1 => F1[`upperarm_${s}`].clone().sub(F1[`upperarm_${o1}`]).setZ(0.4), 1]);
          for (const [lines, beside, share] of met) {
            const near1 = F.map(o => mine.flatMap(([a, b, r]) => lines.map(([c, d, r1]) => ({ v: between(o[a], o[b], o[c], o[d]), r: r + r1 })))), hit = near1.map(L => L.some(({ v, r }) => v.length() < r - 0.02));
            for (const [a, b] of runs(hit, 6, 1)) {
              const way = V(); let n = 0; for (let i = a; i <= b; i++) for (const { v, r } of near1[i]) if (v.length() < r) { way.addScaledVector(v.clone().normalize(), r - v.length()); n += r - v.length(); }
              if (way.length() < 0.5 * n) way.addScaledVector(beside(F[a]).normalize(), n); way.normalize();
              const far1 = F.map((o, i) => { if (i < a - 4 || i > b + 4) return 0; let x1 = 0; for (let n = 0; n < 6; n++) { let more = 0; for (const [p, q, r] of mine) { const P1 = o[p].clone().addScaledVector(way, x1), Q1 = o[q].clone().addScaledVector(way, x1); for (const [c, d, r1] of lines) { const v = between(P1, Q1, o[c], o[d]), d1 = v.dot(way), e = (r + r1 - 0.01) ** 2 - v.lengthSq(); if (e > 0) more = Math.max(more, Math.sqrt(d1 * d1 + e) - d1); } } x1 += more; if (more < 2e-3) break; } return x1; }), slow1 = solid ? 0.05 + 0.4 * Math.min(0.15, Math.max(...far1)) : 0.05, x = smooth(wide(far1, slow1 * fps), 0.9 * slow1 * fps); x.forEach((k, i) => out[s][i].addScaledVector(way, k * share));
            }
          } } rig.reset(); return out;
      };
      // how far the left leg has to go from the right where they cross, the same way for the whole of a crossing
      let across = null; const apart = pose => {
        const PAIRS = [['calf_l', 'foot_l', 'calf_r', 'foot_r', 2 * solid.girth.calf], ['foot_l', 'ball_l', 'calf_r', 'foot_r', solid.girth.foot + solid.girth.calf], ['calf_l', 'foot_l', 'foot_r', 'ball_r', solid.girth.foot + solid.girth.calf], ['foot_l', 'ball_l', 'foot_r', 'ball_r', 2 * solid.girth.foot]], out = Array.from({ length: N }, () => V());
        const near1 = Array.from({ length: N }, (_, i) => { pose(i / fps); const q = wq('pelvis').invert(); return PAIRS.map(([a, b, c, d, r]) => ({ v: between(wp(a), wp(b), wp(c), wp(d)).applyQuaternion(q), r: 0.9 * r })); });
        for (const [a, b] of runs(near1.map(L => L.some(({ v, r }) => v.length() < r - 0.015)), 6, 1)) {
          const way = V(); for (let i = Math.max(0, a - 6); i <= Math.min(N - 1, b + 6); i++) for (const { v, r } of near1[i]) if (v.length() < 2 * r) way.addScaledVector(v.clone().normalize(), 1 / (0.02 + v.length())); way.normalize();
          const far1 = near1.map((L, i) => i < a - 4 || i > b + 4 ? 0 : Math.max(...L.map(({ v, r }) => { const d = v.dot(way), e = (r - 0.005) ** 2 - v.lengthSq(); return e > 0 ? Math.sqrt(d * d + e) - d : 0; })));
          smooth(wide(far1, 0.08 * fps), 0.07 * fps).forEach((k, i) => out[i].addScaledVector(way, k));
        }
        rig.reset(); return out;
      };
      const plain = t => { const f = mocap.frame(name, t); rig.reset(); rig.place(mocap.under(f, V(), 0), 0); mocap.apply(f); stand(t); };
      function clear(t, { k = 1, pose = plain, hands = true, legs = false } = {}) {
        if (!round1.has(hands) || (legs && solid && !across)) { const was = Object.values(B).map(b => [b, b.quaternion.clone(), b.position.clone()]), at = [rig.root.position.clone(), rig.root.quaternion.clone()]; if (!round1.has(hands)) round1.set(hands, wayRound(pose, !hands)); if (legs && solid && !across) across = apart(pose); for (const [b, q, p] of was) { b.quaternion.copy(q); b.position.copy(p); } rig.root.position.copy(at[0]); rig.root.quaternion.copy(at[1]); rig.root.updateMatrixWorld(true); }
        // whichever leg is in the air goes round the one that stands
        if (legs && across) { const go = pick(across, round(t)).multiplyScalar(k).applyQuaternion(wq('pelvis')), up1 = io(0.5 + (wp('foot_l').y - wp('foot_r').y) / 0.16); if (go.length() > 5e-4) for (const [s, w] of [['l', up1], ['r', up1 - 1]]) { if (Math.abs(w) < 1e-3) continue; const h = wp(`thigh_${s}`), a = wp(`foot_${s}`).sub(h), f = wq(`foot_${s}`), foot = B[`foot_${s}`]; turnBy(`thigh_${s}`, Q().setFromUnitVectors(a.clone().normalize(), a.clone().addScaledVector(go, 1.1 * w).normalize())); foot.quaternion.copy(foot.parent.getWorldQuaternion(Q()).invert().multiply(f)); foot.updateMatrixWorld(true); } }
        const q = wq('pelvis'); for (const s of 'lr') {
          const go = pick(round1.get(hands)[s], round(t)).multiplyScalar(k), long1 = go.length(); if (long1 < 5e-4) continue; go.applyQuaternion(q);
          const W = wp(`hand_${s}`), E = wp(`lowerarm_${s}`), h = wq(`hand_${s}`), bs = ['clavicle', 'upperarm', 'lowerarm', 'hand'].map(n => B[`${n}_${s}`]), was = bs.map(b => b.quaternion.clone()), free = hands ? io((W.y - ground - 0.05) / 0.12) : 0;
          armTo.call(rig, s, W.addScaledVector(go, free), E.addScaledVector(go, hands ? 1.5 : 2.5)); bs[3].quaternion.copy(bs[2].getWorldQuaternion(Q()).invert().multiply(h)); const on1 = io(long1 / 0.015); if (on1 < 1) bs.forEach((b, i) => b.quaternion.copy(was[i].slerp(b.quaternion, on1))); bs[0].updateMatrixWorld(true);
          // not down through the floor
          if (lying && solid) for (let i = 0; i < 2; i++) { const low = lowOf(`hand_${s}`) - ground; if (low > -0.002) break; armTo.call(rig, s, wp(`hand_${s}`).add(V(0, -low, 0)), wp(`lowerarm_${s}`).add(V(0, -0.5 * low, 0))); bs[3].quaternion.copy(bs[2].getWorldQuaternion(Q()).invert().multiply(h)); bs[3].updateMatrixWorld(true); }
        }
      }
      const down = t => ['l', 'r'].map(s => pick(held[s], round(t))), plants = [...'lr'].flatMap(s => runs(held[s].map(Boolean), 0, 3).map(([a, b]) => { const i = (a + b) >> 1, p = P[s].ball[i]; return { side: s, from: a / fps, to: b / fps, x: p.x + off[s][i].x, y: p.y + (land && !hill ? U[s].ball[i] : 0), z: p.z + off[s][i].z }; })).sort((p, q) => p.from - q.from);
      function check() {
        const go = fix => { const slide = [], hover = [], bent = []; let last = null; for (let i = 0; i < N; i += 2) { const f = mocap.frame(name, i / fps); rig.reset(); rig.place(mocap.under(f, V(), 0), 0); mocap.apply(f); if (fix) stand(i / fps); const now = {}; for (const s of 'lr') { const k = on[s].ball[i] ? 'ball' : on[s].heel[i] ? 'heel' : null; if (!k) continue; const p = spot(s, k); now[s] = [k, p]; hover.push(Math.abs(p.y - (land ? land.at(p.x, p.z) : 0)) * 1000); if (k === 'ball') bent.push(Math.asin(clamp(toes(s).lift / 0.055, -1, 1)) * 180 / Math.PI); if (last && last[s] && last[s][0] === k) slide.push(Math.hypot(p.x - last[s][1].x, p.z - last[s][1].z) * fps / 2 * 100); } last = now; } const top = a => a.length ? +a.sort((x, y) => x - y)[Math.floor(0.95 * (a.length - 1))].toFixed(1) : 0; return { slide: top(slide), hover: top(hover), toes: top(bent) }; };
        const before = go(false), after = go(true); rig.reset(); return { before, after };
      }
      return { stand, clear, trail, down, toes, check, plants };
    }
    rig.reset(); return { read };
  }
  // raises a figure's model inside its root until the soles of what it wears are on the floor its root is on
  function shod(THREE, rig) {
    if (rig.soles) return rig.soles; rig.reset(); rig.root.updateMatrixWorld(true); const v = new THREE.Vector3(), at = n => rig.bones[n].getWorldPosition(new THREE.Vector3()), y0 = rig.root.getWorldPosition(new THREE.Vector3()).y, low = { heel: [], ball: [] };
    const feet = [...'lr'].map(s => { const a = at(`foot_${s}`), b = at(`ball_${s}`).sub(a).setY(0), long = b.length(); return { a, fwd: b.normalize(), long }; });
    rig.root.traverse(m => { if (!m.isSkinnedMesh || !m.visible) return; m.skeleton.update(); const P = m.geometry.attributes.position, J = m.geometry.attributes.skinIndex, W = m.geometry.attributes.skinWeight, N = m.skeleton.bones.map(b => (/(foot|ball)_([lr])$/i.exec(b.name) || /(foot|toe\w*)$/i.exec(b.name)) !== null); for (let i = 0; i < P.count; i++) { let k = 0; for (let j = 0; j < 4; j++) if (N[J.getComponent(i, j)]) k += W.getComponent(i, j); if (k < 0.5) continue; m.getVertexPosition(i, v); m.localToWorld(v); for (const f of feet) { const d = v.clone().sub(f.a), x = d.dot(f.fwd), z = Math.abs(d.x * f.fwd.z - d.z * f.fwd.x); if (z > 0.06) continue; if (x > -0.06 && x < 0) low.heel.push(v.y - y0); if (Math.abs(x - f.long) < 0.03) low.ball.push(v.y - y0); } } });
    if (!low.heel.length || !low.ball.length) return null; const heel = Math.min(...low.heel), ball = Math.min(...low.ball), up = -Math.min(heel, ball); rig.model.position.y += up; rig.root.updateMatrixWorld(true); return rig.soles = { up, heel: heel + up, ball: ball + up };
  }
  // the points of a body that can come to rest on a floor: the furthest skin of each part, every way round
  function touch(THREE, rig, solid, { on = /^(pelvis|spine|head|thigh|calf|upperarm|lowerarm)/ } = {}) {
    rig.reset(); rig.root.updateMatrixWorld(true); solid.now(); const by = new Map(), L = []; for (const q of solid.points) if (on.test(q.bone) && rig.bones[q.bone]) { if (!by.has(q.bone)) by.set(q.bone, []); by.get(q.bone).push(q.at.clone()); }
    const ways = []; for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) ways.push(new THREE.Vector3(x, y, z).normalize());
    for (const [n, P] of by) { const b = rig.bones[n], seen = new Set(); for (const w of ways) { let best = P[0]; for (const p of P) if (p.dot(w) > best.dot(w)) best = p; if (!seen.has(best)) { seen.add(best); L.push([b, b.worldToLocal(best.clone()), 0]); } } } return L;
  }
  return { touch, create, ground, path, late, level, shod };
})();
if (typeof module !== 'undefined') module.exports = Flow;
