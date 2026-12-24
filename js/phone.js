// Phone: a phone, what is on its screen, and a finger that opens the app it touches. The icon lights, the finger comes
// down on it, the icon gives, and the app grows out of that spot, all from one time, so the tap is never off its icon or
// ahead of its beat. Screens are lists of plain shapes, to draw in any medium or on a texture for a 3D phone.
//
//   const P = Phone.create(env, { apps: ['chat', 'maps', 'music', 'camera'] });
//   const tap = P.tap({ at: S.at(12), app: 'music' }), s = tap(t), at = Phone.place({ at: [960, 540], h: 900, turn: 0.2 });
//   P.draw(Brush.flat(g), at, P.open(P.home({ time: '9:41', ...s }), s, playerScreen));
//   P.hand(Hand2D.create(env), g, at, s, { sleeve: '#2b3550' });      // or the film's own hand, its fingertip at
//                                                                     // at.point(s.finger, s.lift)
//
// The screen is 390 by 844 points, y down, about 60 points to a centimetre.
//
//   Phone.create(env, { apps, dock })   the home screen's icons in rows of four, and up to four along the foot. Each is
//     the name of one of Phone.APPS or { id, color, glyph, name }, where glyph is one of Phone.GLYPHS or gives shapes.
//     env, with makeCanvas, is for measuring words.
//   icon(id)   { x, y, r }, its middle and half its width
//   tap({ at, app, to, from, reach, hold, open })   a tap landing at `at` seconds on an app's icon, or on the point to.
//     reach is how long the finger takes to come, hold how long it presses, open how long the app takes to fill the
//     screen. The hand comes from `from`, below and to the right along its own arm, and goes back there. It returns f(t):
//     { app, finger: [x, y], lift (points off the glass), touch, lit, press, open }
//   flicks([[at, by], ...], seconds)   f(t), how far a page has scrolled: each flick throws it `by` points and it slows
//   home({ time, battery, app, lit, press })   the home screen; a tap's state can be spread into it
//   lock({ time, date, t, notes })             the lock screen, each note { at, from, text, app } dropping in at its time
//   chat({ t, name, lines })                   a conversation, each line { at, text, me, typing }, typing being how many
//                                              seconds the dots run before it comes; old lines move up to make room
//   call({ name, note, answered })             a call coming in, or one under way
//   open(under, state, items)   the app's own screen growing out of its icon over the one under it
//   draw(brush, place, items, { body, line })   the handset and the lit screen on it
//   paint(brush, items)                        only the screen, at 390 by 844, as for a texture
//   hand(hands, g, place, state, { skin, angle, left, sleeve })   a hand2d.js hand reaching in, its fingertip where the
//     tap says and its size the phone's, with its shadow on the glass. angle is the way it points, and sleeve the colour
//     of a cuff over its wrist. It returns the wrist
//   check({ taps, lines, end })   off, how far each finger lands from the middle of its icon, in points; early, how long
//     it touches the glass before its time, in seconds; under, how far it goes into the glass; and brief, how many
//     seconds short of two the last words to come are on the screen, end being when they go
//   Phone.place({ at, h, turn, tip, roll })   where the phone is in the picture: its middle, its height, and how far it is
//     turned about its upright, tipped back and rolled, in radians. It has point([x, y], lift), back([x, y]), k (picture
//     units to a point), apply(g), and corners.
//
// Shapes on a screen are { k: 'box', x, y, w, h, r, fill }, { k: 'disc', x, y, r, fill }, { k: 'poly', pts, fill },
// { k: 'line', pts, w, fill }, { k: 'text', s, x, y, size, weight, align, fill } and { k: 'group', at, scale, clip, items }.
// fill is a colour or [top, bottom] and a is how solid the shape is. For ink and charcoal, tone, 0 to 1, is how dark it is
// when its colour won't do, such as a ground that white words must read on, and rule the width of a line round it.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Phone = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const W = 390, H = 844, CORNER = 52, BEZEL = 13, TAU = Math.PI * 2;
  const UI = '-apple-system, "SF Pro Text", "Helvetica Neue", Helvetica, Arial, sans-serif';
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, u) => a + (b - a) * u, seg = (t, a, b) => clamp((t - a) / (b - a));
  const smooth = u => u * u * (3 - 2 * u), reachEase = u => u * u * u * (10 + u * (6 * u - 15)), settle = u => 1 - (1 - u) ** 4;

  const box = (x, y, w, h, r, fill, o) => ({ k: 'box', x, y, w, h, r, fill, ...o }), disc = (x, y, r, fill, o) => ({ k: 'disc', x, y, r, fill, ...o });
  const poly = (pts, fill, o) => ({ k: 'poly', pts, fill, ...o }), line = (pts, w, fill, o) => ({ k: 'line', pts, w, fill, ...o }), text = (s, x, y, size, fill, o) => ({ k: 'text', s, x, y, size, fill, ...o });
  const arc = (x, y, r, a, b, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const q = lerp(a, b, i / n); return [x + Math.cos(q) * r, y + Math.sin(q) * r]; });
  function rounded(x, y, w, h, r, n = 6) {
    r = Math.min(r, w / 2, h / 2);
    return [[x + w - r, y + r, -0.25], [x + w - r, y + h - r, 0], [x + r, y + h - r, 0.25], [x + r, y + r, 0.5]].flatMap(([cx, cy, q]) => arc(cx, cy, r, q * TAU, (q + 0.25) * TAU, n));
  }

  // each drawn in a square from -1 to 1, w being white and c the icon's own colour
  const GLYPHS = {
    chat: w => [poly([...arc(0, -0.08, 0.58, 0.72 * Math.PI, 2.62 * Math.PI, 22), [-0.52, 0.62]], w)],
    call: w => [line([[-0.46, -0.44], [-0.36, -0.02], [-0.02, 0.34], [0.42, 0.46]], 0.24, w), line([[-0.52, -0.5], [-0.34, -0.3]], 0.36, w), line([[0.28, 0.36], [0.5, 0.52]], 0.36, w)],
    mail: (w, c) => [box(-0.62, -0.44, 1.24, 0.88, 0.12, w), line([[-0.5, -0.3], [0, 0.12], [0.5, -0.3]], 0.1, c)],
    camera: (w, c) => [box(-0.64, -0.36, 1.28, 0.86, 0.16, w), box(-0.26, -0.52, 0.52, 0.3, 0.08, w), disc(0, 0.06, 0.3, c), disc(0, 0.06, 0.19, w)],
    photos: (w, c) => [box(-0.6, -0.5, 1.2, 1, 0.12, w), disc(-0.28, -0.18, 0.13, c), poly([[-0.5, 0.38], [-0.12, -0.02], [0.08, 0.16], [0.24, 0], [0.5, 0.38]], c)],
    music: w => [line([[-0.26, 0.4], [-0.26, -0.42], [0.42, -0.54], [0.42, 0.26]], 0.13, w), disc(-0.4, 0.42, 0.2, w), disc(0.28, 0.28, 0.2, w)],
    maps: (w, c) => [poly([...arc(0, -0.18, 0.44, 0.86 * Math.PI, 2.14 * Math.PI, 16), [0, 0.7]], w), disc(0, -0.18, 0.17, c)],
    clock: (w, c) => [disc(0, 0, 0.62, w), line([[0, 0], [0, -0.42]], 0.09, c), line([[0, 0], [0.28, 0.16]], 0.09, c)],
    weather: w => [disc(-0.22, -0.24, 0.32, '#ffd24a'), disc(-0.26, 0.24, 0.26, w), disc(0.12, 0.08, 0.36, w), disc(0.42, 0.28, 0.22, w), box(-0.3, 0.22, 0.76, 0.28, 0.14, w)],
    video: w => [poly([[-0.34, -0.52], [0.56, 0], [-0.34, 0.52]], w)],
    shop: (w, c) => [poly([[-0.5, -0.2], [0.5, -0.2], [0.58, 0.6], [-0.58, 0.6]], w), line(arc(0, -0.2, 0.28, Math.PI, TAU, 10), 0.1, w), line(arc(0, 0.08, 0.24, 0.1 * Math.PI, 0.9 * Math.PI, 8), 0.08, c)],
    games: (w, c) => [box(-0.68, -0.32, 1.36, 0.72, 0.34, w), box(-0.46, -0.03, 0.34, 0.11, 0.02, c), box(-0.345, -0.145, 0.11, 0.34, 0.02, c), disc(0.26, 0.12, 0.09, c), disc(0.46, -0.06, 0.09, c)],
    food: w => [poly([[-0.62, -0.02], [0.62, -0.02], ...arc(0, 0, 0.6, 0.06 * Math.PI, 0.94 * Math.PI, 12)], w), line([[0.02, -0.12], [0.5, -0.62]], 0.08, w), line([[0.2, -0.12], [0.64, -0.5]], 0.08, w)],
    car: (w, c) => [poly([[-0.66, 0.3], [-0.66, 0], [-0.4, -0.06], [-0.22, -0.38], [0.26, -0.38], [0.46, -0.06], [0.66, 0.02], [0.66, 0.3]], w), disc(-0.34, 0.32, 0.16, c), disc(0.36, 0.32, 0.16, c)],
    notes: (w, c) => [box(-0.5, -0.6, 1, 1.2, 0.1, w), ...[-0.28, 0, 0.28].map(y => line([[-0.3, y], [0.3, y]], 0.07, c))],
    wallet: (w, c) => [box(-0.62, -0.42, 1.24, 0.88, 0.14, w), box(0.2, -0.08, 0.44, 0.24, 0.1, c)],
  };
  const APPS = { chat: '#34c759', call: '#2fb24c', mail: '#2f7cf6', camera: '#5b616b', photos: '#f2a33a', music: '#f0425f', maps: '#2aa198', clock: '#1d1f26', weather: '#4a9df0', video: '#e5483b', shop: '#8a5cf0', games: '#6a4be0', food: '#f07a3a', car: '#23262d', notes: '#e8b730', wallet: '#30506e' };

  function place({ at = [W / 2, H / 2], h = H, turn = 0, tip = 0, roll = 0 } = {}) {
    const k = h / (H + 2 * BEZEL), ct = Math.cos(turn), st = Math.sin(turn), cp = Math.cos(tip), sp = Math.sin(tip), cr = Math.cos(roll), sr = Math.sin(roll);
    // the glass's own right, down and out, laid flat on the picture
    const spin = (x, y) => [(x * cr - y * sr) * k, (x * sr + y * cr) * k], R = spin(ct, st * sp), D = spin(0, cp), N = spin(st, -ct * sp);
    const point = ([x, y], lift = 0) => { const dx = x - W / 2, dy = y - H / 2; return [0, 1].map(i => at[i] + R[i] * dx + D[i] * dy + N[i] * lift); };
    const det = R[0] * D[1] - R[1] * D[0], o = point([0, 0]);
    return { k, point, corners: [[0, 0], [W, 0], [W, H], [0, H]].map(p => point(p)), apply(g) { g.transform(R[0], R[1], D[0], D[1], o[0], o[1]); },
      back: ([x, y]) => { const dx = x - o[0], dy = y - o[1]; return [(dx * D[1] - dy * D[0]) / det, (dy * R[0] - dx * R[1]) / det]; } };
  }

  function create(env, { apps = ['chat', 'mail', 'camera', 'photos', 'music', 'maps', 'clock', 'weather', 'video', 'shop', 'games', 'food'], dock = [] } = {}) {
    const known = a => { const q = typeof a === 'string' ? { id: a } : a, glyph = q.glyph || q.id; if (typeof glyph !== 'function' && !GLYPHS[glyph]) throw new Error(`Phone: no picture for "${q.id}"; use one of ${Object.keys(GLYPHS).join(', ')}, or give it a glyph`); return { color: APPS[q.id] || '#4a5160', name: q.id[0].toUpperCase() + q.id.slice(1), ...q, glyph: typeof glyph === 'function' ? glyph : GLYPHS[glyph] }; };
    const R = 32, col = i => 60 + i * 90, icons = [...apps.map((a, i) => ({ ...known(a), x: col(i % 4), y: 128 + Math.floor(i / 4) * 104, r: R })), ...dock.map((a, i) => ({ ...known(a), x: col(i), y: 758, r: R, docked: true }))];
    const icon = id => { const q = icons.find(a => a.id === id); if (!q) throw new Error(`Phone: "${id}" is not on the home screen, which has ${icons.map(a => a.id).join(', ')}`); return q; };
    const pen = env && env.makeCanvas ? env.makeCanvas(8, 8).getContext('2d') : null;
    const wide = (s, size, weight = 400) => { if (!pen) return s.length * size * 0.52; pen.font = `${weight} ${size}px ${UI}`; return pen.measureText(s).width; };
    function wrap(s, size, max) {
      const out = [''];
      for (const w of s.split(' ')) { const q = out[out.length - 1], n = q ? q + ' ' + w : w; if (q && wide(n, size) > max) out.push(w); else out[out.length - 1] = n; }
      return out;
    }

    function tap({ at, app, to, from, reach = 0.55, hold = 0.12, open = 0.36 }) {
      const end = to || [icon(app).x, icon(app).y], start = from || [end[0] + 400, end[1] + 900];
      return t => {
        const u = seg(t, at - reach, at), e = reachEase(u), v = smooth(seg(t, at + hold, at + hold + 0.7)), on = t >= at && t <= at + hold;
        // it comes across the glass well clear of it, then drops the last of the way
        const finger = v > 0 ? [0, 1].map(i => lerp(end[i], start[i], v)) : [0, 1].map(i => lerp(start[i], end[i], e)), lift = v > 0 ? 110 * Math.min(1, v * 3) : on ? 0 : 76 * (1 - e) + 34 * (1 - smooth(seg(u, 0.72, 1)));
        return { app, at: end, finger, lift, touch: on ? 1 : 0, lit: smooth(seg(t, at - 0.45, at - 0.2)) * (1 - seg(t, at + hold, at + hold + open)), press: smooth(seg(t, at, at + 0.05)) * (1 - smooth(seg(t, at + hold, at + hold + 0.14))), open: settle(seg(t, at + hold * 0.7, at + hold * 0.7 + open)) };
      };
    }
    const flicks = (list, seconds = 0.9) => t => list.reduce((y, [at, by]) => y + (t > at ? by * (1 - Math.exp(-5 * (t - at) / seconds)) : 0), 0);

    const ink = '#101319', grey = '#8a8f99';
    const status = (time, battery, fill) => [text(time, 52, 38, 17, fill, { weight: 600, align: 'center' }), box(W - 62, 24, 28, 14, 4, fill, { a: 0.4 }), box(W - 60, 26, Math.max(3, 24 * clamp(battery / 100)), 10, 2.5, battery < 21 ? '#ff4b3e' : fill), box(W - 32, 28.5, 2.5, 5, 1, fill, { a: 0.4 }), ...[0, 1, 2, 3].map(i => box(W - 92 + i * 6, 35 - i * 3, 4, 3 + i * 3, 1, fill))];
    const drawIcon = (q, { lit = 0, press = 0 } = {}) => {
      const r = q.r * (1 - 0.13 * press), glyph = q.glyph('#ffffff', q.color).map(s => ({ ...scaled(s, r * 0.86, q.x, q.y), tone: s.fill === '#ffffff' ? 0.95 : s.fill === q.color ? 0 : 0.4 }));
      return [...(lit > 0 ? [box(q.x - q.r - 6, q.y - q.r - 6, q.r * 2 + 12, q.r * 2 + 12, 21, '#ffffff', { a: 0.8 * lit })] : []), box(q.x - r, q.y - r, r * 2, r * 2, r * 0.46, q.color, { tone: 0, rule: 2 }), ...glyph, ...(press > 0 ? [box(q.x - r, q.y - r, r * 2, r * 2, r * 0.46, '#000000', { a: 0.28 * press, shade: true })] : [])];
    };
    const scaled = (s, k, x, y) => ({ ...s, ...(s.pts ? { pts: s.pts.map(p => [x + p[0] * k, y + p[1] * k]) } : { x: x + s.x * k, y: y + s.y * k }), ...(s.r !== undefined ? { r: s.r * k } : {}), ...(s.w !== undefined ? { w: s.w * k } : {}), ...(s.h !== undefined ? { h: s.h * k } : {}) });

    function home({ time = '9:41', battery = 80, wall = ['#3b4a7a', '#c9826b'], app, lit = 0, press = 0 } = {}) {
      return [box(0, 0, W, H, 0, wall, { tone: 0.95 }), ...status(time, battery, '#ffffff'), ...(dock.length ? [box(16, 706, W - 32, 104, 34, '#ffffff', { a: 0.28, tone: 0.55 })] : []),
        ...icons.flatMap(q => [...drawIcon(q, q.id === app ? { lit, press } : {}), ...(q.docked ? [] : [text(q.name, q.x, q.y + 53, 12.5, '#ffffff', { align: 'center', weight: 500 })])])];
    }
    function lock({ time = '9:41', date, t = Infinity, notes = [], battery = 80, wall = ['#1a1f3a', '#5a3a58'] } = {}) {
      const out = [box(0, 0, W, H, 0, wall, { tone: 0.95 }), ...status('', battery, '#ffffff'), ...(date ? [text(date, W / 2, 128, 21, '#ffffff', { align: 'center', weight: 500 })] : []), text(time, W / 2, 218, 92, '#ffffff', { align: 'center', weight: 300 })];
      let y = 300;
      for (const n of notes.slice().reverse()) {
        const u = settle(seg(t, n.at ?? -1, (n.at ?? -1) + 0.4)), rows = wrap(n.text, 18, W - 120), h = 56 + rows.length * 23;
        if (u <= 0) continue;
        const top = y - 30 * (1 - u);
        out.push(box(18, top, W - 36, h, 24, '#ffffff', { a: 0.9 * u }), box(34, top + 18, 36, 36, 10, APPS[n.app || 'chat'], { a: u }), ...GLYPHS[n.app || 'chat']('#ffffff', APPS[n.app || 'chat']).map(q => ({ ...scaled(q, 15.5, 52, top + 36), a: u })), text(n.from, 84, top + 33, 17, ink, { weight: 600, a: u }), ...rows.map((s, i) => text(s, 84, top + 57 + i * 23, 18, ink, { a: u })));
        y += (h + 12) * u;
      }
      return out;
    }
    function chat({ t = Infinity, name = '', lines = [], battery = 80, time = '9:41', mine = '#2f7cf6' } = {}) {
      const SIZE = 21, STEP = 27, rows = [];
      for (const q of lines) {
        const dots = !q.me && q.typing > 0 && t >= q.at - q.typing && t < q.at, u = settle(seg(t, q.at, q.at + 0.28));
        if (!dots && u <= 0) continue;
        const words = dots ? [] : wrap(q.text, SIZE, 232), w = dots ? 74 : Math.max(...words.map(s => wide(s, SIZE))) + 36, h = (dots ? STEP : words.length * STEP) + 20;
        rows.push({ q, u: dots ? settle(seg(t, q.at - q.typing, q.at - q.typing + 0.2)) : u, dots, words, w, h });
      }
      // the newest sits at the foot, and what was there moves up as it comes in
      let y = 742; const out = [];
      for (const r of rows.slice().reverse()) {
        const s = lerp(0.6, 1, r.u), x = r.q.me ? W - 18 - r.w * s : 18, top = y - r.h * s, fill = r.q.me ? mine : '#e7e9ee';
        out.unshift(box(x, top, r.w * s, r.h * s, 21, fill, { a: r.u, tone: r.q.me ? 0.95 : undefined }), ...(r.dots ? [0, 1, 2].map(i => disc(x + 22 + i * 15, top + r.h / 2 - 3 * Math.max(0, Math.sin((t - r.q.at) * 9 - i * 0.9)), 4.6, grey)) : r.words.map((w, i) => text(w, x + 18, top + 30 + i * STEP, SIZE, r.q.me ? '#ffffff' : ink, { a: seg(r.u, 0.5, 1) }))));
        y -= (r.h + 10) * r.u;
      }
      return [box(0, 0, W, H, 0, '#ffffff'), ...out, box(0, 0, W, 112, 0, '#f6f7f9'), ...status(time, battery, ink), disc(W / 2, 74, 0, ink), text(name, W / 2, 92, 20, ink, { align: 'center', weight: 600 }), line([[0, 112], [W, 112]], 1, '#d5d8de'), box(18, 764, W - 36, 44, 22, '#ffffff', { edge: '#c9cdd5' })];
    }
    function call({ name, note = 'calling', answered = false, time = '9:41', battery = 80 } = {}) {
      const round = (x, fill, a) => { const g = GLYPHS.call('#ffffff').map(s => scaled(s, 30, 0, 0)).map(s => ({ ...s, pts: s.pts.map(([p, q]) => [x + p * Math.cos(a) - q * Math.sin(a), 690 + p * Math.sin(a) + q * Math.cos(a)]) })); return [disc(x, 690, 40, fill), ...g]; };
      return [box(0, 0, W, H, 0, ['#232a3d', '#11141c'], { tone: 0.95 }), ...status(time, battery, '#ffffff'), disc(W / 2, 260, 66, '#8d97ad'), text((name || '?')[0], W / 2, 284, 66, '#ffffff', { align: 'center', weight: 500 }), text(name, W / 2, 392, 38, '#ffffff', { align: 'center', weight: 500 }), text(note, W / 2, 428, 20, '#c3cad8', { align: 'center' }), ...round(answered ? W / 2 : 104, '#ff4b3e', 2.3), ...(answered ? [] : round(W - 104, '#34c759', 0))];
    }
    function open(under, s, items) {
      const u = s.open;
      if (u <= 0) return under;
      const q = s.app ? icon(s.app) : { x: s.at[0], y: s.at[1], r: 8 }, x = lerp(q.x - q.r, 0, u), y = lerp(q.y - q.r, 0, u), w = lerp(q.r * 2, W, u), h = lerp(q.r * 2, H, u);
      return u >= 1 ? items : [...under, { k: 'group', at: [x, y], scale: w / W, clip: rounded(0, 0, W, h * W / w, lerp(q.r * 0.46, CORNER, u) * W / w), items }];
    }

    // in ink and charcoal a fill is a tone, and a see-through shape is one only as dark as it looks
    function paint(brush, items) {
      const { g } = brush, solid = brush.medium !== 'flat';
      for (const s of items) {
        const [top, foot] = Array.isArray(s.fill) ? s.fill : [s.fill, null], a = s.a ?? 1;
        if (a <= 0.02) continue;
        if (s.k === 'group') { g.save(); g.translate(...s.at); g.scale(s.scale, s.scale); clip(g, s.clip); paint(brush, s.items); g.restore(); continue; }
        if (s.k === 'text') { if (s.s) brush.text(s.s, s.x, s.y, s.size, { color: top, align: s.align, weight: s.weight, family: UI, a }); continue; }
        if (s.k === 'line') { brush.line(s.pts, s.w, solid && s.tone !== undefined ? { light: s.tone < 0.5 } : { color: top, a }); continue; }
        if (solid && s.shade) continue;
        const pts = s.k === 'poly' ? s.pts : s.k === 'disc' ? arc(s.x, s.y, s.r, 0, TAU, 20) : rounded(s.x, s.y, s.w, s.h, s.r);
        if (foot && !solid) { const q = g.createLinearGradient(0, s.y, 0, s.y + s.h); q.addColorStop(0, top); q.addColorStop(1, foot); brush.shape(pts, { fill: q, a }); }
        else brush.shape(pts, { fill: top, tone: s.tone, line: s.edge ? 1.5 : solid && s.rule ? s.rule : 0, color: s.edge, a });
      }
    }
    const run = (g, pts) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); };
    const clip = (g, pts) => { run(g, pts); g.clip(); };
    function draw(brush, at, items, { body = '#15171c', rim = '#5d6470', edge = 1.5 } = {}) {
      const { g } = brush, shell = rounded(-BEZEL, -BEZEL, W + 2 * BEZEL, H + 2 * BEZEL, CORNER + BEZEL, 10), THICK = 46;
      // turned or tipped, its side shows behind the glass; the outline of the two together is the handset
      brush.shape(hull([...shell.map(p => at.point(p, -THICK)), ...shell.map(p => at.point(p))]), { fill: rim, line: edge });
      brush.shape(shell.map(p => at.point(p)), { fill: body, line: edge * 0.6 });
      g.save(); at.apply(g); clip(g, rounded(0, 0, W, H, CORNER, 10)); paint(brush, items); g.restore();
    }

    function hand(hands, g, at, s, { skin = '#dba684', angle = -2.0, left = false, sleeve } = {}) {
      const scale = 60 * at.k, give = 7 * s.press, bent = hands.POSES.point, p = { ...bent, fingers: [[20, 16 + give, 8 - 2 * give, 2], ...bent.fingers.slice(1)] }, o = { angle, left, skin, scale };
      const wrist = hands.wristFor(p, o, 'tip', at.point(s.finger, s.lift)), [x, y] = at.point(s.finger), back = [-Math.cos(angle), -Math.sin(angle)], side = [-back[1], back[0]];
      // the shadow draws in under the finger as it comes down
      const off = (4 + s.lift * 0.55) * at.k, soft = g.createRadialGradient(x + off, y + off, 0, x + off, y + off, (58 + s.lift * 0.5) * at.k);
      soft.addColorStop(0, `rgba(0,0,0,${0.42 / (1 + s.lift / 60)})`); soft.addColorStop(1, 'rgba(0,0,0,0)');
      g.save(); g.fillStyle = soft; g.fillRect(x + off - 200 * at.k, y + off - 200 * at.k, 400 * at.k, 400 * at.k);
      g.restore();
      hands.flat(g, p, { ...o, wrist });
      if (sleeve) {
        // the cuff goes over the root of the hand, so no wrist shows its end
        const q = (along, out) => [0, 1].map(i => wrist[i] + (back[i] * along + side[i] * out) * scale), n = parseInt(sleeve.slice(1), 16), dark = `rgb(${[16, 8, 0].map(b => Math.round(((n >> b) & 255) * 0.5)).join()})`;
        g.save(); g.lineJoin = 'round'; g.strokeStyle = dark; g.lineWidth = 0.26 * scale;
        for (const pts of [[q(1.6, -3.7), q(1.6, 3.7), q(45, 7), q(45, -7)], [q(-0.9, -3.75), q(-0.4, 0), q(-0.9, 3.75), q(1.9, 3.95), q(2.3, 0), q(1.9, -3.95)]]) { run(g, pts); g.stroke(); g.fillStyle = sleeve; g.fill(); }
        g.restore();
      }
      return wrist;
    }

    function check({ taps = [], lines = [], end } = {}) {
      const r = { off: 0, early: 0, under: 0, brief: 0 };
      for (const o of taps) {
        const f = tap(o), q = o.app ? icon(o.app) : { x: o.to[0], y: o.to[1] };
        for (let t = o.at - 1.5; t < o.at + 1.5; t += 1 / 240) {
          const s = f(t); r.under = Math.max(r.under, -s.lift);
          if (s.lift < 0.5) { r.off = Math.max(r.off, Math.hypot(s.finger[0] - q.x, s.finger[1] - q.y)); r.early = Math.max(r.early, o.at - t - 1 / 60); }
        }
      }
      for (const q of lines) if (end !== undefined) r.brief = Math.max(r.brief, 2 - (end - q.at));
      return r;
    }
    return { icon, icons, tap, flicks, home, lock, chat, call, open, paint, draw, hand, check, wrap };
  }
  // the smallest outline round some points
  function hull(pts) {
    const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = list => { const out = []; for (const q of list) { while (out.length > 1 && turn(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop(); out.push(q); } out.pop(); return out; };
    return [...half(p), ...half(p.reverse())];
  }

  return { create, place, W, H, APPS, GLYPHS, box, disc, poly, line, text, rounded };
});
