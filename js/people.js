// People in charcoal: jointed figures in profile, facing right with their feet on (0, 0), about 175
// units tall. A look says what someone wears and how dark each part is. A pose gives joint angles, or
// hand targets solved with a two-bone arm. Flip a figure with scale(-1, 1). Tones run from 0 (bare
// paper) to 1 (black). The limbs away from the viewer are drawn a shade darker, so they sit behind.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.People = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function create(ch) {
    const { hash, TAU, clamp, lerp } = ch;
    const rot = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];
    const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
    const lerp2 = (p, q, u) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u];
    const frame = (o, a, s = 1) => pts => pts.map(p => add(o, rot([p[0] * s, p[1] * s], a)));

    const BODY = {
      man: { hip: 90, torso: 54, thigh: 43, shin: 42, up: 29, fore: 27, thighW: [7.8, 5.8], shinW: [5.2, 3.4], upW: [4.6, 3.8], foreW: [3.8, 2.8], chest: 13, head: 1 },
      old: { hip: 86, torso: 52, thigh: 42, shin: 40, up: 28, fore: 26, thighW: [7.2, 5.4], shinW: [4.8, 3.2], upW: [4.4, 3.6], foreW: [3.6, 2.7], chest: 13.5, head: 1 },
      woman: { hip: 84, torso: 50, thigh: 40, shin: 38, up: 26, fore: 24, thighW: [8, 5.6], shinW: [4.8, 3.1], upW: [4, 3.3], foreW: [3.3, 2.4], chest: 12.5, head: 0.95 },
      big: { hip: 92, torso: 58, thigh: 44, shin: 42, up: 30, fore: 28, thighW: [9.5, 7], shinW: [6, 4], upW: [5.8, 4.8], foreW: [4.6, 3.4], chest: 17, head: 1.08 },
      child: { hip: 52, torso: 34, thigh: 26, shin: 25, up: 18, fore: 16, thighW: [5, 3.8], shinW: [3.6, 2.4], upW: [3, 2.5], foreW: [2.5, 2], chest: 8.5, head: 0.82 },
    };

    // ---------- the cast ----------
    // tones: skin, hair, top, sleeve, bottom, shoe; parts: hair style, headwear, top, bottom, extras
    const LOOKS = {
      son: { body: 'man', skin: 0.52, hair: 'crop', hairT: 0.92, top: 'jacket', topT: 0.74, shirtT: 0.12, bottom: 'pants', bottomT: 0.46, shoeT: 0.08, hood: true },
      father: { body: 'old', skin: 0.6, hair: 'crop', hairT: 0.3, hat: 'cap', hatT: 0.62, beard: true, top: 'coat', topT: 0.4, shirtT: 0.06, bottom: 'pants', bottomT: 0.7, shoeT: 0.85 },
      mother: { body: 'woman', skin: 0.55, hat: 'wrap', hatT: 0.5, top: 'blouse', topT: 0.18, bottom: 'long', bottomT: 0.58, print: 'kanga', shoeT: 0.75 },
      boss: { body: 'big', skin: 0.5, hair: 'bald', hairT: 0.8, top: 'suit', topT: 0.85, shirtT: 0.05, tie: true, bottom: 'pants', bottomT: 0.85, shoeT: 0.95 },
      landlord: { body: 'man', skin: 0.58, hair: 'crop', hairT: 0.85, hat: 'kofia', hatT: 0.1, top: 'shirt', topT: 0.25, bottom: 'pants', bottomT: 0.6, shoeT: 0.8, beard: true },
      police: { body: 'man', skin: 0.55, hair: 'crop', hairT: 0.9, hat: 'peak', hatT: 0.85, top: 'uniform', topT: 0.8, bottom: 'pants', bottomT: 0.85, shoeT: 0.95 },
      thief: { body: 'man', skin: 0.5, hair: 'crop', hairT: 0.9, hat: 'hoodup', hatT: 0.9, top: 'jacket', topT: 0.9, shirtT: 0.9, bottom: 'pants', bottomT: 0.75, shoeT: 0.3 },
      boatman: { body: 'old', skin: 0.62, hair: 'crop', hairT: 0.85, hat: 'brim', hatT: 0.3, top: 'shirt', topT: 0.15, bottom: 'shorts', bottomT: 0.5, shoeT: 0.8 },
      driver: { body: 'man', skin: 0.58, hair: 'crop', hairT: 0.9, hat: 'cap', hatT: 0.85, top: 'shirt', topT: 0.55, bottom: 'pants', bottomT: 0.65, shoeT: 0.8 },
    };
    // children, for the roadside
    function child(n) {
      const r = k => hash(n * 5.17 + k * 2.3);
      return { body: 'child', skin: 0.45 + 0.2 * r(1), hair: r(2) < 0.5 ? 'crop' : 'bun', hairT: 0.85, top: 'shirt', topT: 0.1 + 0.6 * r(3), bottom: r(4) < 0.5 ? 'shorts' : 'skirt', bottomT: 0.3 + 0.5 * r(5), skin2: 0, shoeT: 0.6 };
    }
    // passers-by: a man or a woman in one of a few outfits, picked by number
    function extra(n, isBlack) {
      const r = k => hash(n * 7.31 + k * 1.93);
      // alternate Black and white passers-by, so a crowd is always mixed; a crowd can say which each one is
      const black = isBlack ?? n % 2 === 0, skin = black ? 0.58 + 0.2 * r(2) : 0.1 + 0.12 * r(2), hairT = black ? 0.9 : 0.25 + 0.65 * r(11);
      if (r(1) < 0.45) return { body: 'woman', skin, hair: 'bun', hairT, hat: black && r(3) < 0.3 ? 'wrap' : null, hatT: 0.3 + 0.5 * r(4), top: 'blouse', topT: 0.1 + 0.8 * r(5), bottom: r(6) < 0.6 ? 'skirt' : 'long', bottomT: 0.2 + 0.7 * r(7), shoeT: 0.8, print: black && r(8) < 0.3 ? 'kanga' : null };
      return { body: 'man', skin, hair: 'crop', hairT, hat: r(3) < 0.2 ? 'cap' : null, hatT: 0.7, top: r(5) < 0.4 ? 'suit' : r(5) < 0.7 ? 'shirt' : 'jacket', topT: 0.15 + 0.75 * r(6), shirtT: 0.1, tie: r(9) < 0.3, bottom: 'pants', bottomT: 0.3 + 0.6 * r(7), shoeT: 0.85 };
    }

    // ---------- poses ----------
    // options left undefined keep the pose's own values
    const def = o => { const r = {}; for (const k in o) if (o[k] !== undefined) r[k] = o[k]; return r; };
    // legs and arms are [back, front]; a leg is [thigh angle, knee bend], an arm is [shoulder angle,
    // elbow bend] or { to: [x, y], bend } for a hand target in the figure's own units
    function stand(o = {}) {
      return { lean: 0.02, tilt: 0, legs: [[-0.04, 0.02], [0.05, 0.02]], arms: [[-0.08, 0.2], [0.08, 0.25]], face: 'rest', ...def(o) };
    }
    // p is the phase of a full stride (two steps) in [0, 1)
    function walk(p, o = {}) {
      const s = Math.sin(p * TAU), c = Math.cos(p * TAU), st = o.stride ?? 1;
      return {
        lean: 0.05, tilt: 0, face: 'rest', bob: Math.abs(Math.cos(p * TAU)) * 1.6 * st,
        legs: [[0.42 * s * st, (0.08 + 0.6 * Math.max(0, c)) * st], [-0.42 * s * st, (0.08 + 0.6 * Math.max(0, -c)) * st]],
        arms: [[0.34 * s * st, 0.25 + 0.25 * Math.max(0, s)], [-0.34 * s * st, 0.25 + 0.25 * Math.max(0, -s)]],
        ...def(o),
      };
    }
    function run(p, o = {}) {
      const s = Math.sin(p * TAU), c = Math.cos(p * TAU), st = o.stride ?? 1;
      return {
        lean: 0.2, tilt: -0.05, face: 'rest', bob: -Math.abs(Math.sin(p * TAU)) * 6 * st,
        legs: [[0.75 * s * st, (0.25 + 1.3 * Math.max(0, c)) * st], [-0.75 * s * st, (0.25 + 1.3 * Math.max(0, -c)) * st]],
        arms: [[-0.7 * s * st, 1.5], [0.7 * s * st, 1.5]],
        ...def(o),
      };
    }
    function sit(o = {}) {
      return { lean: -0.02, tilt: 0, face: 'rest', seated: true, legs: [[1.45, 1.4], [1.55, 1.5]], arms: [[0.3, 0.8], [0.4, 0.9]], ...def(o) };
    }

    // ---------- joints ----------
    function solve(body, pose) {
      const B = BODY[body];
      const legs = pose.legs.map(([a, b], i) => {
        const h = [i ? 1.5 : -1.5, 0], k = add(h, [Math.sin(a) * B.thigh, Math.cos(a) * B.thigh]);
        const an = add(k, [Math.sin(a - b) * B.shin, Math.cos(a - b) * B.shin]);
        return { hip: h, knee: k, ankle: an, a, b };
      });
      // the lower ankle stands on the ground (5 units of foot below it), unless seated
      const lift = pose.seated ? (pose.seat ?? B.hip * 0.52) : Math.max(legs[0].ankle[1], legs[1].ankle[1]) + 5;
      const hip = [pose.dx || 0, -lift + (pose.dy || 0) + (pose.bob || 0)];
      for (const L of legs) for (const k of ['hip', 'knee', 'ankle']) L[k] = add(L[k], hip);
      const lean = pose.lean || 0, sh = add(hip, rot([0, -B.torso], lean));
      const head = add(sh, rot([3, -18 * B.head], lean + (pose.tilt || 0) * 0.3));
      const arms = pose.arms.map((arm, i) => {
        const s = add(sh, rot([i ? 1.5 : -2.5, 3], lean));
        let e, w;
        if (Array.isArray(arm)) {
          e = add(s, [Math.sin(arm[0]) * B.up, Math.cos(arm[0]) * B.up]);
          w = add(e, [Math.sin(arm[0] + arm[1]) * B.fore, Math.cos(arm[0] + arm[1]) * B.fore]);
        } else if (arm.el) {
          // an elbow placed by hand, for arms that come towards the viewer and look shorter: a hand at
          // the ear has its elbow out in front of the chest, the upper arm foreshortened
          e = arm.el.slice();
          w = arm.to.slice();
        } else {
          // two-bone reach; bend 1 hangs the elbow down and back, -1 lifts it up and out
          const t = arm.to, dx = t[0] - s[0], dy = t[1] - s[1], full = Math.hypot(dx, dy), d = Math.min(full, (B.up + B.fore) * 0.999);
          const base = Math.atan2(dy, dx), cosA = (B.up * B.up + d * d - B.fore * B.fore) / (2 * B.up * d);
          const ang = base + (arm.bend ?? 1) * Math.acos(clamp(cosA, -1, 1));
          e = add(s, [Math.cos(ang) * B.up, Math.sin(ang) * B.up]);
          const r = full > d ? d / full : 1;
          w = add(s, [dx * r, dy * r]);
        }
        return { sh: s, el: e, wr: w };
      });
      return { B, hip, sh, head, legs, arms, lean, tilt: pose.tilt || 0 };
    }

    // ---------- drawing helpers ----------
    // an outline round a chain of joints with a half-width at each, capped round at both ends
    function chain(pts, ws, flatEnd = false) {
      const n = pts.length, Lp = [], Rp = [];
      for (let i = 0; i < n; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
        const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
        Lp.push([pts[i][0] + nx * ws[i], pts[i][1] + ny * ws[i]]);
        Rp.push([pts[i][0] - nx * ws[i], pts[i][1] - ny * ws[i]]);
      }
      const d = (p, q, w) => { const dx = p[0] - q[0], dy = p[1] - q[1], l = Math.hypot(dx, dy) || 1; return [p[0] + dx / l * w * 0.8, p[1] + dy / l * w * 0.8]; };
      return [...Lp, ...(flatEnd ? [] : [d(pts[n - 1], pts[n - 2], ws[n - 1])]), ...Rp.reverse(), d(pts[0], pts[1], ws[0])];
    }
    // outline width for a figure drawn at scale k, so small figures keep a readable line
    const lw = (k, w = 1.2) => w * (0.55 + 0.45 * k) / k;
    let K = 1, SIL = null, DEPTH = 0, DETAIL = true, FADE = 1, SKINV = -1;
    // a part: filled with tone v (darker when it is behind), outlined in charcoal
    function part(g, pts, v, seed, o = {}) {
      // fading pushes a background figure back by lightening its clothes; skin keeps its tone, so a crowd faded
      // into the distance doesn't turn everyone pale
      const skin = SKINV >= 0 && (Math.abs(v - SKINV) < 1e-6 || Math.abs(v - SKINV - 0.15) < 1e-6);
      const tv = (SIL != null ? SIL : clamp(v + DEPTH, 0, 1)) * (skin ? Math.max(FADE, 0.95) : FADE);
      const p = ch.path(pts, { closed: true, seed, jitter: o.jitter ?? 0.5, sharp: o.sharp });
      ch.tone(g, p, tv);
      if (o.line !== 0 && SIL == null) ch.stroke(g, pts, lw(K, o.line || 1.1), { closed: true, seed, a: 0.8 * FADE, jitter: o.jitter ?? 0.5, halo: 0, step: 3 });
      return p;
    }
    // a limb or sleeve modelled in the round: tone, a shadow band on the side away from the light
    // (up and ahead of the figure), a heavier line along that edge and a lifted edge towards the light
    const LIGHT = [0.5, -0.87];
    function limb(g, pts, ws, v, seed, o = {}) {
      const outline = chain(pts, ws, o.flatEnd);
      const p = part(g, outline, v, seed, { line: SIL != null ? 0 : 0.8 });
      if (SIL != null || !DETAIL) return p;
      const n = pts.length, dark = [], mid = [], lit = [];
      for (let i = 0; i < n; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
        let nx = -dy / l, ny = dx / l;
        if (nx * LIGHT[0] + ny * LIGHT[1] > 0) { nx = -nx; ny = -ny; }
        dark.push([pts[i][0] + nx * ws[i] * 0.95, pts[i][1] + ny * ws[i] * 0.95]);
        mid.push([pts[i][0] + nx * ws[i] * 0.05, pts[i][1] + ny * ws[i] * 0.05]);
        lit.push([pts[i][0] - nx * ws[i] * 0.62, pts[i][1] - ny * ws[i] * 0.62]);
      }
      ch.tone(g, ch.path([...dark, ...mid.slice().reverse()], { closed: true, seed }), 0.2 + 0.15 * (1 - v), { cover: false, soft: 1 });
      ch.stroke(g, dark, lw(K, 1.5), { seed: seed + 1, a: 0.8, halo: 0, jitter: 0.3, taper: 0.8 });
      if (v > 0.25) {
        g.save();
        g.globalCompositeOperation = 'destination-out';
        ch.stroke(g, lit, Math.min(...ws) * 0.55, { seed: seed + 2, a: 0.28, halo: 0, jitter: 0.3, taper: 0.9 });
        g.restore();
      }
      return p;
    }
    // a body part shaded across its width by a soft gradient, darker at the back
    function modelled(g, pts, v, seed, x0, x1, o = {}) {
      const p = part(g, pts, v, seed, o);
      if (SIL != null || !DETAIL) return p;
      ch.grad(g, p, x0[0], x0[1], 0.2 + 0.15 * (1 - v), x1[0], x1[1], 0, { cover: false });
      return p;
    }
    function mark(g, pts, w, seed, a = 0.85) {
      if (SIL != null || !DETAIL) return;
      ch.stroke(g, pts, lw(K, w), { seed, a, jitter: 0.3, halo: 0, taper: 0.6, step: 2 });
    }
    // light on a form, lifted with the eraser
    function lift(g, pts, amount, seed) {
      if (SIL != null || !DETAIL) return;
      ch.erase(g, ch.path(pts, { closed: true, seed, jitter: 0.3 }), amount, { soft: 1.2 });
    }

    // ---------- hands and feet ----------
    function hand(g, look, w, e, seed, o = {}) {
      const a = Math.atan2(w[1] - e[1], w[0] - e[0]), F = frame(w, a);
      const pts = o.fist ? [[-1, -2.6], [2.5, -3], [4.6, -1.5], [4.8, 1.2], [3, 2.8], [-0.5, 2.6]]
        : o.open ? [[-1, -2.6], [4, -3.2], [9, -2.6], [9.6, -0.6], [8.6, 1.4], [4.6, 2.6], [1, 2.8], [-0.5, 2.2]]
          : [[-1, -2.4], [3, -3], [6.5, -2.2], [8.4, -0.4], [7.6, 1.4], [4.6, 2.6], [1, 2.8], [-0.5, 2.2]];
      part(g, F(pts), look.skin, seed, { line: 0.9, jitter: 0.3 });
      if (!o.fist) mark(g, F([[1.5, -2.6], [3.4, -4.2], [5, -3.6]]), 0.8, seed + 1);
    }
    function foot(g, look, L, seed) {
      const a = (L.a - L.b) * 0.45, F = frame(L.ankle, -a);
      part(g, F([[-5, -3], [-3, -6.5], [3, -6.5], [9, -3.5], [14.5, -1.8], [15, 2.2], [-5.5, 2.4]]), look.shoeT ?? 0.8, seed, { line: 1 });
      if (look.shoeT != null && look.shoeT < 0.4) mark(g, F([[-5.2, 1], [14.6, 1]]), 0.9, seed + 3);
    }

    // ---------- limbs ----------
    function leg(g, look, J, L, seed) {
      const B = J.B, pts = [L.hip, lerp2(L.hip, L.knee, 0.45), L.knee, lerp2(L.knee, L.ankle, 0.32), L.ankle];
      const ws = [B.thighW[0], B.thighW[0] * 0.88, B.shinW[0] * 0.92, B.shinW[0] * 1.02, B.shinW[1]];
      if (look.bottom === 'pants') {
        limb(g, pts, ws.map((w, i) => w + (i < 2 ? 1.8 : 1.4)), look.bottomT, seed + 2);
        mark(g, [lerp2(L.hip, L.knee, 0.55), L.knee, lerp2(L.knee, L.ankle, 0.3)], 0.7, seed + 8, 0.5);
        if ((look.worn || 0) > 0.45 && SIL == null && DETAIL && DEPTH === 0) {
          const k0 = lerp2(L.hip, L.knee, 0.9), k1 = lerp2(L.knee, L.ankle, 0.1);
          part(g, chain([k0, k1], [B.thighW[1] * 0.8, B.shinW[0] * 0.8], true), look.bottomT - 0.1, seed + 9, { line: 0.6 });
        }
      } else if (look.bottom === 'shorts') {
        limb(g, pts, ws, look.skin, seed);
        limb(g, [add(L.hip, [0, -3]), lerp2(L.hip, L.knee, 0.5), lerp2(L.hip, L.knee, 0.9)], [B.thighW[0] + 2, B.thighW[0] + 1.6, B.thighW[1] + 2.4], look.bottomT, seed + 2);
      } else {
        // bare shins below a skirt or wrap
        limb(g, pts, ws, look.skin, seed);
      }
      foot(g, look, L, seed + 20);
    }
    function arm(g, look, J, A, seed, o = {}) {
      const B = J.B, pts = [A.sh, lerp2(A.sh, A.el, 0.5), A.el, lerp2(A.el, A.wr, 0.45), A.wr];
      const ws = [B.upW[0], B.upW[0] * 0.9, B.upW[1] * 0.85, B.foreW[0], B.foreW[1]];
      const sleeve = { jacket: 1, coat: 1, suit: 1, uniform: 1 }[look.top] ? 1 : look.top === 'blouse' ? 0.5 : 0.35;
      if (sleeve < 1) limb(g, pts, ws, look.skin, seed);
      if (sleeve >= 1) {
        limb(g, pts.slice(0, 4).concat([lerp2(A.el, A.wr, 0.88)]), ws.map(w => w + 1.5), look.topT, seed + 3);
        mark(g, [lerp2(A.el, A.wr, 0.8), lerp2(A.el, A.wr, 0.88)], 0.7, seed + 4, 0.6);
      } else {
        const end = sleeve <= 0.5 ? lerp2(A.sh, A.el, sleeve * 1.9) : lerp2(A.el, A.wr, sleeve - 0.5);
        limb(g, [add(A.sh, [0, -1.5]), lerp2(A.sh, end, 0.5), end], [B.upW[0] + 1.6, B.upW[0] + 1.3, B.upW[1] + 1.8], look.topT, seed + 3, { flatEnd: true });
      }
      if (!o.noHand) hand(g, look, A.wr, A.el, seed + 5, o);
    }

    // ---------- heads ----------
    const FACE = {
      man: [[-6, 13], [-11, 6], [-13.5, -2], [-11, -11], [-4, -15.5], [5, -14], [10.5, -8], [12, -3], [11.3, -0.5], [14.4, 5.5], [12, 7.2],
        [12.3, 9], [11.4, 10.6], [12, 11.8], [10.6, 13.3], [11, 16], [7, 18.3], [2, 18], [1, 23], [-6, 23]],
      woman: [[-6, 12], [-11, 5], [-13, -3], [-10, -11], [-3, -15], [5, -13.5], [10, -7.5], [11.2, -3], [10.6, -0.5], [13.2, 4.6], [11.4, 6.3],
        [12, 8], [11.3, 9.4], [12.1, 10.4], [10.4, 12], [10.4, 14.5], [6.5, 16.8], [2, 16.5], [1, 21], [-6, 21]],
    };
    const faceOf = look => (look.body === 'woman' ? FACE.woman : FACE.man);
    function head(g, look, J, seed, face) {
      const F = frame(J.head, J.lean + J.tilt * 0.7, J.B.head);
      // neck in shadow under the jaw, then the face in profile
      part(g, F([[-5, 12], [1, 14], [2, 25], [-5.5, 26]]), look.skin + 0.15, seed + 1, { line: 0.9 });
      part(g, F(faceOf(look)), look.skin, seed + 2, { jitter: 0.25 });
      // shadow along the back of the jaw, light down the brow, nose and cheekbone
      if (SIL == null && DETAIL) {
        const fp = ch.path(F(faceOf(look)), { closed: true, seed: seed + 2, jitter: 0.25 });
        g.save();
        g.clip(fp);
        const [jx, jy] = F([[-4, 10]])[0], [cx, cy] = F([[8, -2]])[0], s = J.B.head;
        ch.smudge(g, jx, jy, 12 * s, 9 * s, 0.35);
        ch.glow(g, cx, cy, 7 * s, 0.35);
        g.restore();
      }
      const hairT = look.hairT ?? 0.85;
      if (look.hair === 'crop' && look.hat !== 'hoodup' && look.hat !== 'wrap') {
        // grown out, the hair swells round the crown and back of the head, the face edge stays put
        const gr = look.hairGrow || 0;
        const crop = [[11, -8.6], [9.6, -13], [4, -16.6], [-4, -17.2], [-11, -14], [-14.2, -6], [-14, 2], [-11.6, 6.4], [-8.6, 6.6], [-7.6, 1], [-5.4, -4], [0.6, -8], [6, -9.4]]
          .map(([x, y], i) => (i < 9 ? [x + (x - 1) * 0.3 * gr - 1.5 * gr, y + (y + 2) * 0.32 * gr] : [x, y]));
        part(g, F(crop), hairT, seed + 4, { line: 0.9 });
        if (gr > 0.3 && SIL == null && DETAIL) for (let i = 0; i < 8; i++) { const [x, y] = crop[i]; ch.smudge(g, ...F([[x + (hash(i) - 0.5) * 2, y]])[0], 2.2, 1.6, 0.5); }
      } else if (look.hair === 'bun') {
        part(g, F([[11, -8.6], [9.6, -13], [4, -16.6], [-4, -17.2], [-11, -14], [-14.2, -6], [-13, 3], [-9.6, 6], [-7.6, 1], [-5.4, -4], [0.6, -8], [6, -9.4]]), hairT, seed + 4, { line: 0.9 });
        part(g, F(ch.circle(-13, -12, 5.5, 10)), hairT, seed + 5, { line: 0.9 });
      } else if (look.hair === 'bald') {
        mark(g, F([[-4, -14], [-10, -10]]), 0.8, seed + 4, 0.4);
      }
      // ear, eye, brow, nostril and mouth
      if (look.hat !== 'hoodup' && look.hat !== 'wrap') mark(g, F([[-0.6, -1], [-4.2, -1.6], [-5.4, 2.4], [-4.2, 6.6], [-1.2, 6]]), 1, seed + 6);
      const sad = face === 'sad' || face === 'down', shut = face === 'closed' || face === 'down';
      mark(g, F(sad ? [[4.4, -5.6], [7.4, -4.6], [10, -4.2]] : face === 'glad' ? [[4.4, -5.6], [7.4, -6.2], [10.2, -5.2]] : [[4.4, -4.8], [7.4, -5.4], [10.2, -4.8]]), 1.5, seed + 7);
      if (shut) mark(g, F([[6.2, 0.8], [7.8, 1.6], [9.4, 0.9]]), 0.9, seed + 8);
      else if (SIL == null && DETAIL) { mark(g, F([[6, -0.1], [7.8, -0.7], [9.4, -0.2]]), 0.9, seed + 8); ch.smudge(g, ...F([[8.1, 0.6]])[0], 1.3 * K * 0 + 1.1, 1.1, 0.95); }
      mark(g, F([[10.4, 4.6], [11.6, 5.4]]), 0.8, seed + 9, 0.7);
      const m = face === 'shout' ? [[10, 9.6], [11.6, 12], [10.4, 12.6]] : face === 'glad' ? [[8.8, 10.4], [10.4, 11.4], [11.8, 10.4]] : sad ? [[8.8, 11.2], [10.4, 10.6], [11.8, 11.2]] : [[9.2, 10.8], [10.6, 11], [11.8, 10.7]];
      mark(g, F(m), face === 'shout' ? 1.6 : 1, seed + 10);
      if (typeof look.beard === 'number' && look.beard > 0) {
        // stubble coming in along the jaw, thickening into a beard
        const bd = look.beard;
        if (SIL == null && DETAIL) {
          const beard = F([[0, 6], [5, 11.6], [9.8, 12.6], [11.4, 16.6], [7, 19.8], [1.6, 19.4], [-3, 14], [-4.5, 6]]);
          const bp = ch.path(beard, { closed: true, seed: seed + 11, jitter: 0.3 });
          ch.tone(g, bp, clamp(0.25 + 0.65 * bd, 0, 0.92) * FADE, { cover: false });
          if (bd > 0.5) ch.stroke(g, beard, lw(K, 0.7), { closed: true, a: 0.6 * FADE, seed: seed + 12, halo: 0 });
          mark(g, F([[8.6, 8.6], [10.6, 9.2], [12, 8.8]]), 1.2, seed + 13, 0.4 + 0.5 * bd);
        }
      } else if (look.beard) {
        part(g, F([[1, 9], [6, 12.8], [9.6, 13.2], [11, 16.4], [7, 19.6], [1.6, 19], [-2, 14]]), look.hairT ?? 0.3, seed + 11, { line: 0.6 });
        mark(g, F([[8.6, 8.6], [10.6, 9.2], [12, 8.8]]), 1, seed + 12, 0.7);
      }
      // headwear
      const ht = look.hatT ?? 0.6;
      if (look.hat === 'cap') {
        part(g, F([[-13.6, -4], [-14, -12], [-8, -18.4], [2, -19.6], [10.4, -16.4], [15.6, -11.4], [15.8, -9.4], [8, -9.8], [-2, -7.8], [-10, -3.4]]), ht, seed + 13);
        mark(g, F([[8, -10], [2, -12.4], [-6, -12]]), 0.7, seed + 14, 0.5);
      } else if (look.hat === 'kofia') {
        part(g, F([[-12.4, -9], [-11.6, -20.4], [9.6, -20.4], [10.6, -9.6], [0, -11.6]]), ht, seed + 13);
        mark(g, F([[-9, -15], [7, -15]]), 0.6, seed + 14, 0.4);
      } else if (look.hat === 'peak') {
        part(g, F([[-13, -6], [-13.6, -18], [-6, -22.6], [9, -21.6], [12.6, -16], [11, -10.6], [-2, -9]]), ht, seed + 13);
        part(g, F([[5, -11.6], [17.4, -9.6], [16, -7.6], [4, -9]]), 0.95, seed + 14, { line: 0.8 });
      } else if (look.hat === 'brim') {
        part(g, F([[-20, -9], [-12, -12], [9, -12.6], [19, -10], [19.6, -8], [-19, -7]]), ht, seed + 13);
        part(g, F([[-11, -11.6], [-10, -22], [-2, -24.6], [9, -22], [10.6, -12]]), ht, seed + 14);
        mark(g, F([[-10.6, -14], [10.2, -14]]), 1.4, seed + 15, 0.8);
      } else if (look.hat === 'wrap') {
        // a headwrap: a tall knotted wrap over the crown and back of the head
        const wrap = F([[10.6, -7.6], [9.4, -13], [6, -19], [0, -25], [-8, -27], [-15, -23], [-17.6, -14], [-16.6, -4], [-12.6, 3], [-8.4, 3.4], [-6.4, -2], [-2, -6.6], [4, -8.4]]);
        const wp = part(g, wrap, ht, seed + 13);
        if (SIL == null && DETAIL) {
          g.save();
          g.clip(wp);
          for (let i = 0; i < 5; i++) mark(g, F([[-16 + i * 2, 0 - i * 1.5], [-10 + i * 3, -14 - i * 2.4], [4 + i * 1.2, -20 - i * 1.4]]), 0.8, seed + 20 + i, 0.5);
          g.restore();
        }
        part(g, F([[-2, -26], [3, -30.6], [8, -28], [5, -23], [-1, -22.6]]), ht, seed + 26, { line: 0.9 });
      } else if (look.hat === 'hoodup') {
        part(g, F([[12.6, -9], [11, -16], [4, -21.6], [-6, -22.4], [-14.6, -17], [-18.6, -6], [-17, 8], [-12, 18], [-6, 22], [-5, 12], [-7.6, 2], [-5, -6], [2, -11.6], [8, -12]]), ht, seed + 13);
      }
    }

    // ---------- torsos ----------
    // convex hull, counter-clockwise (Andrew's monotone chain)
    function hull(points) {
      const P = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const lo = [], hi = [];
      for (const q of P) { while (lo.length > 1 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
      for (let i = P.length - 1; i >= 0; i--) { const q = P[i]; while (hi.length > 1 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
      return lo.slice(0, -1).concat(hi.slice(0, -1));
    }
    function torso(g, look, J, seed) {
      const B = J.B, c = B.chest, T = B.torso, F = frame(J.hip, J.lean);
      // skirts first, round both thighs
      if (look.bottom === 'skirt' || look.bottom === 'long') {
        const pts = F([[-c, -2], [c, -2]]), len = look.bottom === 'long' ? 1 : 0.35;
        for (const L of J.legs) {
          const tip = look.bottom === 'long' ? lerp2(L.knee, L.ankle, 0.82) : lerp2(L.knee, L.ankle, 0.25);
          const dx = tip[0] - L.hip[0], dy = tip[1] - L.hip[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, fl = 7 + 2 * len;
          pts.push([tip[0] + nx * fl, tip[1] + ny * fl], [tip[0] - nx * fl, tip[1] - ny * fl], lerp2(L.hip, L.knee, 0.5));
        }
        const skirt = hull(pts), sp = part(g, skirt, look.bottomT, seed + 6);
        if (look.print === 'kanga' && SIL == null && DETAIL) {
          // a printed wrap: a border band at the hem and rows of small marks
          g.save();
          g.clip(sp);
          const box = skirt.reduce((m, q) => [Math.min(m[0], q[0]), Math.min(m[1], q[1]), Math.max(m[2], q[0]), Math.max(m[3], q[1])], [1e9, 1e9, -1e9, -1e9]);
          ch.tone(g, ch.path(ch.rectPts(box[0] - 5, box[3] - 9, box[2] - box[0] + 10, 5), { closed: true, sharp: true }), 0.9, { cover: false });
          for (let y = box[1] + 6, r = 0; y < box[3] - 12; y += 7, r++) for (let x = box[0] + (r % 2) * 4; x < box[2]; x += 8) ch.smudge(g, x, y, 1.8, 1.8, 0.22 + 0.5 * (1 - look.bottomT));
          g.restore();
        }
      }
      const shoulders = [[-7, -T - 2], [-c + 1, -T + 3]], front = [[c - 2.6, -T + 4], [6, -T - 1]];
      if (look.top === 'jacket' || look.top === 'coat' || look.top === 'suit' || look.top === 'uniform') {
        const hem = look.top === 'coat' ? 18 : look.top === 'suit' ? 12 : 6;
        const body = [...shoulders, [-c - 0.4, -T * 0.55], [-c - 0.8, -8], [-c - 1.2, hem], [0, hem + 1.4], [c + 1, hem], [c + 1.4, -8], [c + 1.6, -T * 0.55], ...front, [0, -T - 2.4]];
        const [bk, fr] = F([[-c - 1, -T * 0.5], [c + 1, -T * 0.6]]);
        modelled(g, F(body), look.topT, seed, bk, fr);
        // collar, placket and pockets
        if (look.top === 'jacket') {
          if (look.hood) part(g, F([[-9, -T - 1], [-5, -T - 4.4], [3, -T - 3], [-1, -T + 2.6], [-8, -T + 2.4]]), look.topT + 0.08, seed + 1, { line: 0.8 });
          mark(g, F([[c - 0.4, -T + 6], [c + 0.6, -T * 0.4], [c + 1, hem - 1]]), 0.8, seed + 2, 0.55);
          mark(g, F([[-c, hem - 2], [c + 1, hem - 2]]), 1.2, seed + 3, 0.6);
          // worn through: a patch stitched on, a tear, a frayed hem
          const wn = look.worn || 0;
          if (wn > 0.3 && SIL == null && DETAIL) {
            const pt = F([[-c + 2, -T * 0.55], [-c + 9, -T * 0.57], [-c + 9.4, -T * 0.36], [-c + 2.4, -T * 0.34]]);
            part(g, pt, look.topT - 0.16, seed + 30, { line: 0.6, sharp: true });
            for (let k = 0; k < 4; k++) mark(g, F([[-c + 2.6 + k * 2, -T * 0.58], [-c + 3 + k * 2, -T * 0.55]]), 0.5, seed + 31 + k, 0.7);
          }
          if (wn > 0.55 && SIL == null && DETAIL) {
            mark(g, F([[4, -T * 0.3], [6.5, -T * 0.24], [5, -T * 0.16]]), 0.9, seed + 36, 0.9);
            const fr = [];
            for (let k = 0; k < 7; k++) { const x = -c + k * (2 * c) / 6; fr.push(F([[x, hem], [x + 0.6, hem + 2 + 1.5 * hash(seed + k)]]).flat()); }
            ch.strokes(g, fr, lw(K, 0.6), { a: 0.8 });
          }
        } else {
          part(g, F([[1, -T - 2.4], [6.6, -T - 0.6], [c - 1, -T + 5], [4, -T + 4]]), look.shirtT ?? 0.05, seed + 1, { line: 0.8 });
          mark(g, F([[4, -T + 4], [c - 1, -T * 0.45], [c + 1, -T * 0.1]]), 0.9, seed + 2, 0.7);
          if (look.tie) part(g, F([[6, -T + 2], [8.6, -T + 3], [9.6, -T * 0.4], [7.6, -T * 0.3]]), 0.95, seed + 3, { line: 0.6 });
          if (look.top !== 'uniform') mark(g, F([[c - 8, -12], [c - 1, -12]]), 0.8, seed + 4, 0.5);
          else { part(g, F([[-c - 1, -6], [c + 1.4, -6], [c + 1.4, -1], [-c - 1.2, -1]]), 0.95, seed + 5, { line: 0.6, sharp: true }); }
        }
      } else if (look.top === 'blouse') {
        const [bk, fr] = F([[-c - 1, -T * 0.5], [c + 1, -T * 0.6]]);
        modelled(g, F([...shoulders, [-c - 0.8, -T * 0.55], [-c - 0.6, -6], [-c, 2], [c + 0.6, 2], [c + 1.6, -8], [c + 2.6, -T * 0.55], [c + 1, -T + 6], ...front.slice(1), [0, -T - 2.4]]), look.topT, seed, bk, fr);
        mark(g, F([[2, -T - 1], [5, -T + 4], [8, -T + 3]]), 0.8, seed + 2, 0.6);
      } else {
        // a shirt tucked into trousers, with a belt
        const [bk, fr] = F([[-c - 1, -T * 0.5], [c + 1, -T * 0.6]]);
        modelled(g, F([...shoulders, [-c - 0.6, -T * 0.55], [-c - 0.4, -6], [-c, 1], [c + 0.4, 1], [c + 1, -8], [c + 1.4, -T * 0.55], ...front, [0, -T - 2.4]]), look.topT, seed, bk, fr);
        mark(g, F([[2, -T - 1], [4.6, -T + 5], [8, -T + 3]]), 0.8, seed + 2, 0.6);
        mark(g, F([[c - 0.6, -T + 6], [c + 0.4, -4]]), 0.7, seed + 3, 0.5);
        if (look.bottom === 'pants' || look.bottom === 'shorts') part(g, F([[-c, -3], [c + 0.6, -3], [c + 0.6, 1.6], [-c, 1.6]]), 0.9, seed + 4, { line: 0.5, sharp: true });
      }
    }

    // ---------- a close-up head and shoulders in profile, for the emotional shots ----------
    // In its own units: the head about 110 tall, facing +x, the ear near (0, 0), the neck base at (0, 90).
    // o: { eyes: 'open' | 'down' | 'up' | 'closed' | 'wide', mouth: 'rest' | 'smile' | 'open' | 'tremble',
    //      brows: 'rest' | 'sad' | 'up', tear: 0..1 (a tear from the eye to the jaw), wet: 0..1 (glistening eyes),
    //      tilt (radians, + nods forward), shoulders (draw the jacket), light: 0..1 (how lit the face is) }
    const HEAD = [[-4, -64], [14, -60], [28, -48], [34, -32], [36, -18], [33, -11], [37, -2], [44, 8], [45, 12], [41, 14], [37, 15.5], [35, 17],
      [37, 21], [36.4, 25], [34, 26.4], [36.6, 28.5], [35.5, 31.5], [32, 33.5], [34.5, 39], [33, 45], [28, 49], [18, 50], [12, 57], [14, 96],
      [-30, 96], [-27, 40], [-38, 18], [-45, -10], [-40, -38], [-26, -58]];
    const EARP = [[-6, -14], [-13, -16], [-19, -10], [-20, 2], [-16, 12], [-9, 15], [-5, 10]];
    function hairShape(gr) {
      const g0 = 1 + 0.28 * gr;
      return [[25, -46], [14, -60], [-6, -67], [-28, -60], [-43, -40], [-47, -12], [-40, 14], [-30, 20], [-24, 2], [-17, -18], [-4, -24], [10, -33], [19, -41]]
        .map(([x, y], i) => (i > 0 && i < 8 ? [(x + 8) * g0 - 8, (y + 10) * g0 - 10] : [x, y]));
    }
    function portrait(g, look, o = {}) {
      const sk = look.skin ?? 0.55, lit = o.light ?? 0.6, T = (x, y) => [x, y], sd = o.seed || 7;
      const was = { K, SIL, DETAIL, FADE };
      K = 3; SIL = null; DETAIL = true; FADE = 1;
      g.save();
      // shoulders and the jacket collar, below the head
      if (o.shoulders !== false) {
        const top = look.top === 'blouse' ? look.topT : look.topT ?? 0.7;
        const sh = [[-110, 190], [-96, 128], [-60, 96], [-24, 88], [20, 88], [52, 100], [80, 130], [92, 190]];
        const sp = ch.path(sh, { closed: true, seed: sd });
        ch.tone(g, sp, top);
        ch.grad(g, sp, -100, 120, 0.25, 80, 120, 0, { cover: false });
        ch.stroke(g, sh.slice(1, -1), 2.6, { a: 0.85, seed: sd + 1, halo: 0 });
        if (look.top === 'jacket' || look.top === 'coat') {
          ch.shape(g, [[-30, 88], [-18, 120], [6, 104], [18, 86]], Math.min(1, top + 0.1), { line: 2, seed: sd + 2 });
          ch.stroke(g, [[20, 88], [30, 124], [34, 190]], 2, { a: 0.7, seed: sd + 3 });
        }
        if ((look.worn || 0) > 0.3) { ch.shape(g, [[40, 130], [66, 128], [68, 156], [42, 158]], top - 0.18, { line: 1.2, sharp: true }); for (let k = 0; k < 6; k++) ch.stroke(g, [[42 + k * 4.5, 127], [43 + k * 4.5, 131]], 0.9, { a: 0.8 }); }
      }
      g.translate(0, 90);
      g.rotate(o.tilt || 0);
      g.translate(0, -90);
      // the head and neck: tone, then modelling: shadow round the back of the head, the jaw and under the
      // chin; light lifted along the brow, the ridge of the nose, the cheekbone and the lips
      const hp = ch.path(HEAD, { closed: true, seed: sd, jitter: 0.3 });
      ch.tone(g, hp, sk);
      g.save();
      g.clip(hp);
      ch.grad(g, hp, -40, 0, 0.35, 30, 0, 0, { cover: false });
      ch.smudge(g, 4, 60, 30, 26, 0.35);
      ch.smudge(g, -8, 26, 22, 14, 0.25);
      ch.smudge(g, 22, -12, 10, 6, 0.3);
      ch.glow(g, 24, -34, 14, 0.35 * lit, { squash: 0.7 });
      ch.glow(g, 20, 6, 11, 0.3 * lit, { squash: 0.8 });
      ch.glow(g, 34, 38, 6, 0.25 * lit);
      g.save(); g.globalCompositeOperation = 'destination-out';
      ch.stroke(g, [[34, -14], [38, -2], [43, 7]], 2.2, { a: 0.4 * lit, halo: 0 });
      ch.stroke(g, [[34, 22], [36, 24]], 1.6, { a: 0.35 * lit, halo: 0 });
      g.restore();
      g.restore();
      ch.stroke(g, HEAD.slice(0, 23), 1.8, { a: 0.85, seed: sd + 5, halo: 0, jitter: 0.3 });
      ch.stroke(g, HEAD.slice(24), 1.6, { a: 0.7, seed: sd + 6, halo: 0, jitter: 0.3 });
      ch.stroke(g, [[-12, 30], [0, 40], [12, 47], [20, 49]], 1.2, { a: 0.5, seed: sd + 7 });
      // ear
      const ep = ch.path(EARP, { closed: true, seed: sd + 8 });
      if (look.hat !== 'wrap') {
        ch.tone(g, ep, sk + 0.08);
        ch.stroke(g, EARP, 1.4, { closed: true, a: 0.8, halo: 0 });
        ch.stroke(g, [[-9, -8], [-14, -7], [-15, 2], [-11, 8]], 1, { a: 0.6 });
      }
      // nostril and the line from nose to mouth
      ch.stroke(g, [[35, 11], [38, 13.5], [41, 12.5]], 1.4, { a: 0.85 });
      ch.stroke(g, [[31, 10], [29, 18], [30, 24]], 1, { a: o.mouth === 'smile' ? 0.55 : 0.3 });
      // the eye: lids, iris, lashes; wet eyes catch a second highlight on the lower lid
      const eyes = o.eyes || 'open', E = [23, -6];
      if (eyes === 'closed') {
        ch.stroke(g, [[15, -7], [21, -3.5], [28.5, -5.5]], 1.8, { a: 0.95 });
        for (let k = 0; k < 4; k++) ch.stroke(g, [[18 + k * 2.6, -3.8 + (k === 3 ? -0.6 : 0)], [18.5 + k * 2.6, -1.8]], 0.8, { a: 0.8 });
        ch.stroke(g, [[16, -11], [22, -10.5], [28, -8.5]], 1, { a: 0.5 });
      } else {
        const lidY = eyes === 'down' ? -5.4 : eyes === 'up' ? -9.8 : eyes === 'wide' ? -10.5 : -8.4, iy = eyes === 'down' ? -3.8 : eyes === 'up' ? -7.8 : -6;
        const ey = ch.path([[15.5, -6], [20, lidY - 0.6], [28.8, lidY + 1.8], [29.5, -4.4], [26, -2.6], [18, -3.4]], { closed: true, seed: sd + 9, jitter: 0.1 });
        ch.erase(g, ey, 0.9);
        g.save(); g.clip(ey);
        ch.tone(g, ch.path(ch.circle(E[0] + 2.2, iy, 3, 12), { closed: true }), 0.9, { cover: false });
        ch.glow(g, E[0] + 3.2, iy - 1, 1.1, 0.95);
        g.restore();
        ch.stroke(g, [[15.5, -6], [20, lidY - 0.6], [28.8, lidY + 1.8]], 2, { a: 0.95, halo: 0 });
        ch.stroke(g, [[18, -3.4], [26, -2.6], [29.5, -4.4]], 0.9, { a: 0.6, halo: 0 });
        ch.stroke(g, [[16, lidY - 3.4], [22, lidY - 3.6], [28, lidY - 1.4]], 1, { a: 0.5 });
        if (o.wet) { ch.glow(g, 24, -2.6, 2.2 * o.wet, 0.9); g.save(); g.globalCompositeOperation = 'destination-out'; ch.stroke(g, [[19, -3.1], [27, -2.3]], 0.9, { a: 0.8 * o.wet, halo: 0 }); g.restore(); }
      }
      // the eyebrow
      const br = o.brows || 'rest';
      ch.stroke(g, br === 'sad' ? [[12, -16], [22, -17], [31, -20.5]] : br === 'up' ? [[12, -19], [22, -22], [31, -19]] : [[12, -16.5], [22, -18.5], [31, -15.5]], 3.4, { a: 0.92, taper: 0.8 });
      // the mouth
      const m = o.mouth || 'rest';
      if (m === 'open') {
        ch.shape(g, [[34.2, 25], [30, 24.5], [27.5, 26.5], [30.5, 29], [34.4, 28.5]], 0.95, { line: 1.2 });
      } else if (m === 'smile') {
        ch.stroke(g, [[35, 26.2], [30.5, 26], [26.6, 23]], 1.8, { a: 0.95 });
        ch.stroke(g, [[26.2, 22], [25.4, 24.6]], 1, { a: 0.6 });
      } else if (m === 'tremble') {
        ch.stroke(g, [[35, 26.2], [31, 26.6], [27, 27.8]], 1.8, { a: 0.95 });
      } else ch.stroke(g, [[35, 26.2], [31, 26.2], [27.4, 26]], 1.8, { a: 0.95 });
      // stubble or a beard, and the hair or what covers it
      const bd = typeof look.beard === 'number' ? look.beard : look.beard ? 0.9 : 0;
      if (bd > 0) {
        // the beard grows inside the face's outline: a tone along the jaw and chin, then short hairs
        const grey = look.beard === true, bt = grey ? (look.hairT ?? 0.3) : 0.35 + 0.55 * bd;
        g.save();
        g.clip(hp);
        const beard = ch.path([[-10, 12], [-2, 28], [10, 40], [22, 52], [36, 50], [37, 38], [33, 33.8], [29, 30], [26, 28.5], [20, 30], [10, 22], [0, 12], [-6, 6]], { closed: true, seed: sd + 20 });
        if (grey) ch.erase(g, beard, 0.55); else ch.tone(g, beard, bt * 0.8, { cover: false });
        ch.tone(g, ch.path([[27, 18.6], [36, 19.2], [37.4, 21.6], [30, 22.4], [25, 21]], { closed: true }), grey ? 0 : bt, { cover: false });
        if (grey) ch.erase(g, ch.path([[27, 18.6], [36, 19.2], [37.4, 21.6], [30, 22.4], [25, 21]], { closed: true }), 0.55);
        for (let k = 0; k < 70 * Math.min(1, bd + 0.2); k++) {
          const x = -6 + hash(sd + k * 3.1) * 42, y = 12 + hash(sd + k * 1.7) * 38;
          ch.stroke(g, [[x, y], [x + 0.5, y + 1.8]], 0.8, { a: grey ? 0.45 : 0.7, halo: 0 });
        }
        g.restore();
      }
      if (look.hat === 'cap') {
        ch.shape(g, [[-46, -16], [-47, -38], [-34, -60], [-8, -72], [20, -66], [34, -52], [52, -40], [50, -35], [30, -37], [8, -36], [-20, -30], [-40, -14]], look.hatT ?? 0.6, { line: 2 });
        ch.stroke(g, [[30, -37], [-6, -46], [-40, -30]], 1, { a: 0.5 });
        ch.hatch(g, ch.path([[-46, -16], [-47, -38], [-34, -60], [-8, -72], [20, -66], [34, -52], [30, -37], [-40, -14]], { closed: true }), 0.18, 0.3, 5, { box: [-50, -75, 55, -10], w: 4 });
        if (look.hair === 'crop') {
          // grey hair showing under the cap at the back and above the ear
          const gh = ch.path([[-45, -15], [-44, 6], [-37, 12], [-31, 2], [-31, -14]], { closed: true });
          g.save(); g.clip(hp); ch.erase(g, gh, 0.5); for (let k = 0; k < 16; k++) { const x = -42 + hash(k * 3.3) * 20, y = -14 + hash(k * 1.9) * 24; ch.stroke(g, [[x, y], [x + 1.2, y - 1]], 0.8, { a: 0.5, halo: 0 }); } g.restore();
        }
      } else if (look.hat === 'wrap') {
        const wr = [[26, -44], [22, -60], [8, -78], [-14, -86], [-38, -78], [-52, -56], [-52, -24], [-42, 4], [-30, 14], [-20, -2], [-12, -20], [4, -34], [16, -40]];
        ch.shape(g, wr, look.hatT ?? 0.5, { line: 2 });
        g.save(); g.clip(ch.path(wr, { closed: true }));
        for (let k = 0; k < 7; k++) ch.stroke(g, [[-52 + k * 10, 10 - k * 3], [-30 + k * 9, -50 - k * 4], [10 + k * 6, -70 - k * 2]], 1.4, { a: 0.5, seed: k });
        g.restore();
        ch.shape(g, [[-18, -84], [-8, -100], [8, -94], [4, -80], [-8, -76]], look.hatT ?? 0.5, { line: 1.6 });
      } else if (look.hair === 'crop' || look.hair === 'bun') {
        const hs = hairShape(look.hairGrow || 0);
        ch.shape(g, hs, look.hairT ?? 0.9, { line: 1.6, seed: sd + 30 });
        // tight curls: small dark coils over the hair, lighter where the light catches the crown
        g.save(); g.clip(ch.path(hs, { closed: true }));
        for (let k = 0; k < 90; k++) {
          const x = -46 + hash(sd + k * 2.3) * 72, y = -68 + hash(sd + k * 5.1) * 90;
          ch.stroke(g, [[x, y], [x + 1.4, y - 1.2], [x + 2.4, y + 0.4]], 0.9, { a: 0.9, halo: 0 });
        }
        ch.glow(g, 2, -58, 16, 0.25 * lit, { squash: 0.5 });
        g.restore();
      }
      // a tear: a glistening streak from the corner of the eye down the cheek, a bead at its head
      if (o.tear > 0) {
        const path = [[27.5, -2.5], [28.5, 5], [27, 13], [26.5, 20], [24, 30], [22, 40]], u = Math.min(1, o.tear);
        const n = path.length - 1, i = Math.min(n - 1, Math.floor(u * n)), f = u * n - i;
        const head = [lerp(path[i][0], path[i + 1][0], f), lerp(path[i][1], path[i + 1][1], f)];
        const trail = path.slice(0, i + 1).concat([head]);
        g.save(); g.globalCompositeOperation = 'destination-out';
        ch.stroke(g, trail, 1.8, { a: 0.75, halo: 0, taper: 0.2 });
        g.restore();
        ch.stroke(g, trail.map(([x, y]) => [x + 1.2, y]), 0.6, { a: 0.6, halo: 0 });
        ch.glow(g, head[0], head[1], 2.4, 0.95, { core: 0.5 });
        ch.stroke(g, [[head[0] + 1.4, head[1] - 1], [head[0] + 1.6, head[1] + 1.6]], 0.8, { a: 0.8, halo: 0 });
      }
      g.restore();
      K = was.K; SIL = was.SIL; DETAIL = was.DETAIL; FADE = was.FADE;
    }
    // someone seen from behind, sitting, for a row of people on a bench facing away: shoulders, back and head
    // as simple dark shapes; o.armOver: [x, y] the far shoulder of a neighbour this one's arm reaches round,
    // o.lean (radians, + toward +x), o.head: 'crop' | 'cap' | 'wrap'
    function backView(g, look, x, y, s, o = {}) {
      const v = o.sil ?? 0.88, lean = o.lean || 0, T = (px, py) => [x + (px * Math.cos(lean) - py * Math.sin(lean)) * s, y + (px * Math.sin(lean) + py * Math.cos(lean)) * s];
      const W = look.body === 'woman' ? 20 : look.body === 'old' ? 22 : 23;
      const back = [T(-W - 2, 0), T(-W, -24), T(-W + 2, -46), T(-W + 5, -52), T(-6, -56), T(6, -56), T(W - 5, -52), T(W - 2, -46), T(W, -24), T(W + 2, 0)];
      ch.shape(g, back, v, { line: 1.4 });
      ch.shape(g, [T(-5, -54), T(-5, -62), T(5, -62), T(5, -54)], v, { line: 1 });
      const hr = look.body === 'woman' ? 10 : 11;
      ch.shape(g, ch.circle(...T(0, -72), hr * s, 16), v, { line: 1.4 });
      if (look.hat === 'cap') ch.shape(g, [T(-12, -74), T(-11, -84), T(0, -88), T(11, -84), T(12, -74)], v, { line: 1.2 });
      if (look.hat === 'wrap') ch.shape(g, [T(-12, -72), T(-13, -86), T(-4, -96), T(8, -94), T(13, -84), T(12, -72)], v, { line: 1.2 });
      if (o.kanga) {
        // a kanga round the shoulders, patterned, its border band across the back
        const kp = ch.shape(g, [T(-W - 3, -26), T(-W + 1, -48), T(-W + 6, -54), T(-6, -57), T(6, -57), T(W - 6, -54), T(W - 1, -48), T(W + 3, -26)], v - 0.3, { line: 1.2 });
        g.save(); g.clip(kp);
        for (let k = 0; k < 14; k++) { const q = T(-W + hash(k * 3.1) * 2 * W, -54 + hash(k * 5.3) * 24); ch.shape(g, ch.circle(q[0], q[1], 1.3 * s * 2, 6), v, { line: 0, search: 0 }); }
        ch.tone(g, ch.path([T(-W - 4, -34), T(W + 4, -34), T(W + 4, -26), T(-W - 4, -26)], { closed: true }), v, { cover: false });
        g.restore();
      }
      if (o.stick) ch.stroke(g, [T(W + 6, -40), T(W + 12, 18)], 2.2 * s * 2, { a: v, taper: 0.1 });
      if (o.armOver) {
        const sh = T(W - 4, -50), [ax, ay] = o.armOver;
        ch.stroke(g, [sh, [(sh[0] + ax) / 2, Math.min(sh[1], ay) - 4 * s], [ax, ay]], 7 * s, { a: v, taper: 0.1 });
        ch.shape(g, ch.circle(ax, ay + 1.5 * s, 3.4 * s, 10), v, { line: 0.8 });
      }
    }

    // ---------- the whole figure ----------
    // o: { k (drawing scale), seed, sil (one tone for everything, as a silhouette), detail,
    //      back(g, J) behind the body, hold(g, J) before the front arm, front(g, J) after it,
    //      noHands [back, front], fist, open }
    function draw(g, who, pose, o = {}) {
      const look = typeof who === 'string' ? LOOKS[who] : who;
      const body = look.body || 'man', J = solve(body, pose), sd = (o.seed || 0) + (typeof who === 'string' ? who.length * 101 : 0);
      K = o.k || 1; SIL = o.sil ?? null; DETAIL = o.detail ?? K > 0.3; FADE = o.fade ?? 1; SKINV = look.skin ?? -1;
      // o.pass: 'body' draws everything but the front arm, 'front' only the front arm, so two people can
      // hold each other with each near arm over the other's body
      if (o.pass === 'front') {
        if (o.hold) o.hold(g, J);
        arm(g, look, J, J.arms[1], sd + 160, { noHand: o.noHands && o.noHands[1], fist: o.fists && o.fists[1], open: o.opens && o.opens[1] });
        SIL = null; FADE = 1; SKINV = -1;
        return J;
      }
      if (o.back) o.back(g, J);
      DEPTH = 0.12;
      arm(g, look, J, J.arms[0], sd + 10, { noHand: o.noHands && o.noHands[0], fist: o.fists && o.fists[0], open: o.opens && o.opens[0] });
      leg(g, look, J, J.legs[0], sd + 40);
      DEPTH = 0;
      leg(g, look, J, J.legs[1], sd + 100);
      torso(g, look, J, sd + 70);
      head(g, look, J, sd + 130, pose.face);
      if (o.pass !== 'body') {
        if (o.hold) o.hold(g, J);
        arm(g, look, J, J.arms[1], sd + 160, { noHand: o.noHands && o.noHands[1], fist: o.fists && o.fists[1], open: o.opens && o.opens[1] });
      }
      if (o.front) o.front(g, J);
      SIL = null; FADE = 1; SKINV = -1;
      return J;
    }
    // a duffel bag hanging from the shoulder on its strap, bouncing a little as he moves
    function bag(g, J, swing = 0, tone = 0.8) {
      const s = J.sh, c = [J.hip[0] - 16 + swing, J.hip[1] - 6];
      const pts = [[c[0] - 14, c[1] - 7], [c[0] + 12, c[1] - 9], [c[0] + 16, c[1] + 2], [c[0] + 12, c[1] + 11], [c[0] - 14, c[1] + 12], [c[0] - 18, c[1] + 2]];
      const p = ch.path(pts, { closed: true, seed: 7 });
      ch.tone(g, p, SIL != null ? SIL : tone);
      ch.stroke(g, pts, lw(K, 1.1), { closed: true, seed: 7, a: 0.8, halo: 0 });
      ch.stroke(g, [[s[0] + 1, s[1] - 1], lerp2(s, [c[0] + 8, c[1] - 9], 0.5), [c[0] + 8, c[1] - 9]], lw(K, 1.6), { seed: 9, a: 0.9, halo: 0 });
      ch.stroke(g, [[c[0] - 12, c[1] - 2], [c[0] + 12, c[1] - 3]], lw(K, 0.8), { seed: 11, a: 0.6, halo: 0 });
    }
    // a head and shoulders in profile, big, for close shots
    return { portrait, backView, BODY, LOOKS, extra, child, stand, walk, run, sit, solve, draw, bag, hand, frame, lerp2, add, rot, lw };
  }
  return { create };
});
