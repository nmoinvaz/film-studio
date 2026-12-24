// Umbrella: an umbrella built in the round, so it opens the way one does and can be seen from the side, from above or
// from below. Its ribs keep their length as they swing out from the shaft, the cloth hangs slack between them until it
// snaps tight, and too strong a wind turns it inside out. It gives points to draw, in any medium.
//
// Units are the figure's own, centimetres for a figure about 175 tall, y down. A full-size umbrella is the default.
//
//   const U = Umbrella.create();
//   const p = U.pose({ hand, ...U.over({ head, hand, lean: 0.12 }), open: Umbrella.open(t - T0) });
//   Umbrella.draw(Brush.ink(ink, g), p, { colors: ['#1c1f26', '#ffffff'] });
//   const wet = rain.fall(t, { covers: [p.cover] });          // rain.js keeps the ground under it dry
//
//   create({ length, radius, dome, ribs })   the shaft from the hand to the crown, the open canopy's radius and how
//     deep it is, and how many ribs it has
//   pose({ hand, tilt, open, spin, elev, blown, hook })   hand is where it is held. tilt leans it to the right, open is
//     0 shut to 1 open, and spin turns it about its shaft. elev is how far we look down on it, in radians: 0 from the
//     side, PI / 2 from straight above, below 0 up into it. blown turns it inside out, 0 to 1. hook, 1 or -1, is the
//     side its handle curls to. It returns
//       parts    back to front, each { kind, pts, ... }: 'gore' (a panel of cloth, with i, inside when we see its lining,
//                and light, 0 to 1), 'strut', 'shaft', 'tip' and 'hook'
//       crown, tips, runner   the top of the shaft, the ribs' ends and the slide that pushes the ribs out
//       cover    { x0, x1, y(x), rim }, the canopy as a roof, for rain.js
//   over({ head, hand, lean })   the tilt that brings the canopy over a head from a hand held to one side of it, plus
//     lean, into the wind
//   clear(pose, head, r)   how far the canopy is above the top of a head of radius r; below 0 it is down over the eyes
//   Umbrella.open(age, seconds), Umbrella.shut(age, seconds)   `open` over time: pushed up, a snap past tight, settled
//   Umbrella.draw(brush, pose, { colors, lining, shaft, line })   draws it, colors taken in turn round the panels
//   U.check()   stretch, how much a rib's length changes as it opens and blows out, and poke, how far the hem ever
//     hangs out past the ribs' ends
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Umbrella = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TAU = Math.PI * 2, D = Math.PI / 180, SEGS = 6;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, u) => a + (b - a) * u;
  const smooth = u => { u = clamp(u); return u * u * (3 - 2 * u); };

  function create({ length = 88, radius = 52, dome = 23, ribs = 8 } = {}) {
    // the open rib as a chain of short lengths, each at its own angle from straight down the shaft
    const END = 64 * D, curve = i => { const a = END * i / SEGS; return [radius * Math.sin(a) / Math.sin(END), dome * (1 - Math.cos(a)) / (1 - Math.cos(END))]; };
    const seg = [], wide = [];
    for (let i = 0; i < SEGS; i++) { const [x0, y0] = curve(i), [x1, y1] = curve(i + 1); seg.push(Math.hypot(x1 - x0, y1 - y0)); wide.push(Math.atan2(x1 - x0, y1 - y0)); }
    const furled = i => (6 - 2.2 * i) * D, inverted = i => Math.PI - wide[i] * 0.78;
    const HOLD = 3, STRUT = curve(HOLD)[0] * 1.13;

    // the rib in the plane of the shaft, [out from it, down from the crown]
    function rib(open, blown) {
      const out = [[0, 0]];
      let x = 0, y = 0;
      for (let i = 0; i < SEGS; i++) { const a = lerp(lerp(furled(i), wide[i], open), inverted(i), blown * open); x += Math.sin(a) * seg[i]; y += Math.cos(a) * seg[i]; out.push([Math.max(0.4, x), y]); }
      return out;
    }

    // how far out the hem hangs midway between two ribs: drawn in when tight, a small fold past them when furled
    const hem = (r, slack) => lerp(r * 0.86, r + 2.5, slack * slack * slack);

    function pose({ hand = [0, 0], tilt = 0, open = 1, spin = 0, elev = 0, blown = 0, hook = 1 } = {}) {
      const ct = Math.cos(tilt), st = Math.sin(tilt), ce = Math.cos(elev), se = Math.sin(elev);
      // from the umbrella's own frame, y down the shaft and z toward us, to the picture and its depth
      const put = (x, y, z) => { const X = x * ct - y * st, Y = x * st + y * ct; return [hand[0] + X, hand[1] + Y * ce + z * se, z * ce - Y * se]; };
      const line = rib(open, blown), flat = p => [p[0], p[1]];
      const spokes = Array.from({ length: ribs }, (_, k) => { const a = spin + (k + 0.5) / ribs * TAU, c = Math.cos(a), s = Math.sin(a); return { c, s, pts: line.map(([r, y]) => put(r * c, y - length, r * s)) }; });
      const crown = put(0, -length, 0), slack = 1 - clamp(line[SEGS][0] / radius);
      const gores = spokes.flatMap((A, k) => {
        const B = spokes[(k + 1) % ribs], [r, y] = line[SEGS], mid = Math.hypot((A.c + B.c) / 2, (A.s + B.s) / 2), out = lerp(hem(r, slack), mid * r, blown);
        const low = put((A.c + B.c) / 2 / mid * out, y - length + lerp(-1.6, 3, slack) * (1 - blown), (A.s + B.s) / 2 / mid * out);
        const a = A.pts[SEGS], b = B.pts[SEGS], edge = [1, 2, 3, 4, 5].map(i => { const u = i / 6, q = 1 - u; return [0, 1].map(j => q * q * a[j] + 2 * q * u * (2 * low[j] - (a[j] + b[j]) / 2) + u * u * b[j]); });
        // where a panel bends out of sight, the part turned away shows its lining and is drawn as a piece of its own
        const face = i => { const p = A.pts[i], q = A.pts[i + 1], r = B.pts[i + 1], v = q.map((n, j) => n - p[j]), w = r.map((n, j) => n - p[j]); return [v[1] * w[2] - v[2] * w[1], v[2] * w[0] - v[0] * w[2], v[0] * w[1] - v[1] * w[0]]; };
        const pieces = [];
        for (let i = 0; i < SEGS; i++) { const n = face(i), inside = n[2] < 0, last = pieces[pieces.length - 1]; if (last && last.inside === inside) { last.to = i + 1; last.n = last.n.map((v, j) => v + n[j]); } else pieces.push({ from: i, to: i + 1, inside, n }); }
        return pieces.map(({ from, to, inside, n }) => {
          const l = (Math.hypot(...n) || 1) * (inside ? -1 : 1), up = A.pts.slice(from, to + 1), down = B.pts.slice(from, to + 1).reverse();
          return { kind: 'gore', i: k, inside, depth: (up[0][2] + up[up.length - 1][2] + down[0][2] + down[down.length - 1][2]) / 4, light: clamp(0.5 + 0.5 * (n[0] * -0.45 + n[1] * -0.75 + n[2] * 0.48) / l), pts: [...up.map(flat), ...(to === SEGS ? edge : []), ...down.map(flat)] };
        });
      }).sort((a, b) => a.depth - b.depth);
      const [hr, hy] = line[HOLD], slide = hy - length + Math.sqrt(Math.max(0, STRUT * STRUT - hr * hr)), runner = put(0, slide, 0);
      const bend = [[0, 0], [0, 7], [0.8, 10.4], [3.6, 12.4], [6.8, 11.2], [7.8, 8]].map(([x, y]) => flat(put(x * hook, y, 0)));
      const under = [...spokes.map(s => ({ kind: 'strut', pts: [flat(runner), flat(s.pts[HOLD])] })), { kind: 'shaft', pts: [flat(put(0, 0, 0)), flat(crown)] }, { kind: 'hook', pts: bend }];
      const tip = { kind: 'tip', pts: [flat(crown), flat(put(0, -length - 7, 0))] }, upside = line[SEGS][1] < 0;
      // the struts lie against the lining, so they go after the last panel whose lining we see and before the rest
      const seen = gores.map(g => g.inside).lastIndexOf(true) + 1, parts = [...gores.slice(0, seen), ...under, ...gores.slice(seen)];
      if (upside) parts.splice(gores.findIndex(g => g.inside), 0, tip); else parts.push(tip);
      const tips = spokes.map(s => flat(s.pts[SEGS]));
      return { parts, crown: flat(crown), tips, runner: flat(runner), hand, tilt, cover: roof(gores, tips) };
    }
    // the canopy's top edge in the picture
    function roof(gores, rim) {
      const edges = gores.flatMap(g => g.pts.map((p, i) => [p, g.pts[(i + 1) % g.pts.length]])), xs = gores.flatMap(g => g.pts.map(p => p[0]));
      const y = x => { let top = Infinity; for (const [a, b] of edges) if ((a[0] <= x) !== (b[0] <= x)) top = Math.min(top, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])); return top; };
      return { x0: Math.min(...xs), x1: Math.max(...xs), y, rim };
    }

    const over = ({ head, hand, lean = 0 }) => ({ tilt: Math.asin(clamp((head[0] - hand[0]) / length, -0.9, 0.9)) + lean });
    const clear = (p, head, r = 11) => head[1] - r - p.cover.y(head[0]);
    function check() {
      let stretch = 0, poke = 0;
      const long = seg.reduce((a, b) => a + b);
      for (let i = 0; i <= 60; i++) for (const blown of [0, 0.5, 1]) {
        const line = rib(i / 60 * 1.06, blown), r = line[SEGS][0]; let l = 0; for (let j = 1; j < line.length; j++) l += Math.hypot(line[j][0] - line[j - 1][0], line[j][1] - line[j - 1][1]);
        stretch = Math.max(stretch, Math.abs(l - long)); poke = Math.max(poke, hem(r, 1 - clamp(r / radius)) - r);
      }
      return { stretch, poke };
    }
    return { pose, over, clear, check, length, radius };
  }

  function open(age, seconds = 0.6) {
    const u = age / seconds, PUSH = 0.6, AT = 0.55;
    if (u <= 0) return 0;
    if (u < PUSH) return AT * Math.pow(u / PUSH, 1.7);
    const v = (u - PUSH) / (1 - PUSH);
    return 1 - (1 - AT) * Math.exp(-3.4 * v) * Math.cos(5.2 * v);
  }
  const shut = (age, seconds = 0.7) => 1 - smooth(age / seconds);

  function draw(brush, p, { colors = ['#c43e3c'], lining, shaft = '#23262d', line = 1 } = {}) {
    for (const q of p.parts) {
      if (q.kind !== 'gore') { brush.line(q.pts, line * { strut: 0.6, shaft: 1.7, tip: 2, hook: 3 }[q.kind], { color: shaft, light: false, sharp: q.kind !== 'hook' }); continue; }
      const c = q.inside && lining ? lining : colors[q.i % colors.length], n = parseInt(c.slice(1), 16), k = q.inside ? 0.62 : 0.72 + 0.4 * q.light;
      const fill = '#' + [16, 8, 0].map(s => Math.round(clamp(((n >> s) & 255) * k, 0, 255)).toString(16).padStart(2, '0')).join('');
      brush.shape(q.pts, { fill, line, seed: q.i + 3 });
    }
  }

  return { create, open, shut, draw };
});
