// Camera2D: the camera of a drawn film. A view is where it looks and how much of the world's height it takes in, so a
// figure 175 tall in a view 300 high fills a little over half the frame at any size of film. It has no state: every view
// is worked out from the time, so any frame can be drawn on its own.
//
//   const C = Camera2D.create({ width: 1920, height: 1080 });
//   const push = C.moves([[8, WIDE], [10, WIDE], [12, { c: [40, -140], h: 90 }]]);
//   const v = push(bar); v.apply(g); drawScene(g); const [x, y] = v.at(hand);
//
//   view({ c: [x, y], h, roll })   c is the world point at the middle of the frame, h the world's height in it and
//     roll a tilt in radians. It has apply(g) (world units from then on), at(p) (a world point in the frame), world(p)
//     (back again), k (pixels to a unit), w and h, box [x0, y0, x1, y1] (the world it can see), and
//     frames([x0, y0, x1, y1]), how a thing sits in it: { tall, part, whole }, its height as a share of the frame's,
//     how much of it is in the picture, and whether all of it is.
//   between(a, b, u)   a view part way from one to another. The height changes by an equal share each moment, so a push
//     in keeps its pace, and whatever stands still in both views stands still all the way.
//   moves([[bar, view, ease], ...])   a camera through those views, each move eased in and out; two keys alike hold.
//     ease is a function of 0 to 1 for the move into that key. It works in seconds as well as bars.
//   follow(path, { from, to, amount, anchor, room, span })   a point to look at that keeps near path(t), smoothed over
//     span seconds. amount is how much of the way it goes from the anchor, 1 being all: about 0.6 keeps a frame from
//     swinging with a head at work. room is added to it, to leave space ahead of a face. from and to are the shot's
//     own ends in seconds, so nothing outside the shot pulls on it, and anchor is where path starts unless given.
//   layer(view, depth, at)   the same view for a layer further off, 1 being the world itself and 0 the sky, which never
//     moves. Every layer lines up when the camera is at `at`.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Camera2D = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const lerp = (a, b, u) => a + (b - a) * u, smooth = u => u * u * (3 - 2 * u);

  function create({ width, height }) {
    function view({ c, h, roll = 0 }) {
      if (!(h > 0)) throw new Error(`Camera2D: a view needs a height above 0, not ${h}`);
      const k = height / h, w = width / k, cs = Math.cos(roll), sn = Math.sin(roll);
      const at = ([x, y]) => { const dx = (x - c[0]) * k, dy = (y - c[1]) * k; return [width / 2 + dx * cs - dy * sn, height / 2 + dx * sn + dy * cs]; };
      const world = ([x, y]) => { const dx = x - width / 2, dy = y - height / 2; return [c[0] + (dx * cs + dy * sn) / k, c[1] + (dy * cs - dx * sn) / k]; };
      const corners = [[0, 0], [width, 0], [width, height], [0, height]].map(world), xs = corners.map(p => p[0]), ys = corners.map(p => p[1]);
      return {
        c, h, roll, k, w, at, world, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
        apply(g) { g.setTransform(k * cs, k * sn, -k * sn, k * cs, width / 2 - (c[0] * cs - c[1] * sn) * k, height / 2 - (c[0] * sn + c[1] * cs) * k); },
        frames([x0, y0, x1, y1]) {
          const p = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(at), px = p.map(q => q[0]), py = p.map(q => q[1]);
          const a = Math.min(...px), b = Math.max(...px), t = Math.min(...py), l = Math.max(...py);
          const inX = Math.max(0, Math.min(b, width) - Math.max(a, 0)), inY = Math.max(0, Math.min(l, height) - Math.max(t, 0)), part = inX * inY / ((b - a) * (l - t) || 1);
          return { tall: (l - t) / height, part, whole: a >= 0 && t >= 0 && b <= width && l <= height };
        },
      };
    }
    function between(a, b, u) {
      const r = b.h / a.h, near = Math.abs(Math.log(r)) < 1e-6, h = a.h * r ** u, q = near ? u : (h - a.h) / (b.h - a.h);
      return view({ c: [lerp(a.c[0], b.c[0], q), lerp(a.c[1], b.c[1], q)], h, roll: lerp(a.roll || 0, b.roll || 0, u) });
    }
    function moves(keys) {
      for (let i = 1; i < keys.length; i++) if (!(keys[i][0] >= keys[i - 1][0])) throw new Error(`Camera2D: the key at ${keys[i][0]} comes after the one at ${keys[i - 1][0]}`);
      return b => {
        let i = 0; while (i < keys.length - 1 && keys[i + 1][0] <= b) i++;
        const [t0, a] = keys[i];
        if (b <= t0 || i === keys.length - 1) return view(a);
        const [t1, z, ease = smooth] = keys[i + 1];
        return between(a, z, ease((b - t0) / (t1 - t0)));
      };
    }
    function follow(path, { from = -Infinity, to = Infinity, amount = 1, anchor, room = [0, 0], span = 0.6 } = {}) {
      const N = 6;
      const near = t => {
        let x = 0, y = 0, n = 0;
        for (let i = -N; i <= N; i++) { const p = path(Math.min(to, Math.max(from, t + i * span / 2 / N))), w = 1 - Math.abs(i) / (N + 1); x += p[0] * w; y += p[1] * w; n += w; }
        return [x / n + room[0], y / n + room[1]];
      };
      if (amount !== 1 && !anchor && !isFinite(from)) throw new Error('Camera2D: to follow part of the way, give an anchor or the time the shot starts');
      let held = anchor;
      return t => { const p = near(t); if (amount === 1) return p; held = held || near(from); return [lerp(held[0], p[0], amount), lerp(held[1], p[1], amount)]; };
    }
    const layer = (v, depth, at = [0, 0]) => view({ c: [lerp(at[0], v.c[0], depth), lerp(at[1], v.c[1], depth)], h: v.h, roll: v.roll });
    return { view, between, moves, follow, layer, width, height };
  }

  return { create };
});
