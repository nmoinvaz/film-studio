// Brush: one set of drawing calls over the toolkit's mediums, so a prop worked out as plain points, such as the ones
// umbrella.js, rain.js and phone.js give, is drawn in the film's own ink, charcoal or flat colour. Each brush draws on
// g as it stands, transform and all.
//
//   const B = Brush.charcoal(ch, g);            // or Brush.ink(ink, g), or Brush.flat(g, { ink: '#20242c' })
//   B.shape(points, { fill: '#c43e3c', line: 1.4 }); B.line(points, 2); B.lines([[x0, y0, x1, y1], ...], 1, { light: true });
//
//   shape(points, { fill, tone, line, seed })   a closed shape. fill is its colour in a coloured film. tone, 0 white to
//     1 black, is what ink and charcoal shade it with, taken from fill when it isn't given. line is the outline's
//     width, 0 for none.
//   line(points, w, { color, light, a, seed })   one stroke. light makes it a mark of bare paper in a dark drawing.
//   lines(list, w, { color, light, a })          many short strokes at once, each [x0, y0, x1, y1]
//   text(s, x, y, size, { color, light, align, weight, family })   y is the baseline
//   g   the context, for a clip or a transform round some of them
//
// A film with a medium of its own makes a brush by giving those four calls. Brush.tone(colour) is a colour's darkness.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Brush = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const UI = '-apple-system, "SF Pro Text", "Helvetica Neue", Helvetica, Arial, sans-serif';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rgb = c => { const h = c.replace('#', ''), w = h.length === 3 ? [...h].map(x => x + x).join('') : h; return [0, 2, 4].map(i => parseInt(w.slice(i, i + 2), 16)); };
  const tone = c => { const [r, g, b] = rgb(c); return 1 - (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
  const shade = o => o.tone ?? (o.fill ? tone(o.fill) : 0);
  // black text on a dark shape can't be read, so words take the light mark wherever their own colour is light
  const pale = o => o.light ?? (o.color ? tone(o.color) < 0.45 : false);
  const run = (g, pts) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); };

  function flat(g, { ink = '#1c1f26', paper = '#ffffff' } = {}) {
    const color = o => o.color || (o.light ? paper : ink);
    const within = (a, draw) => { g.save(); g.globalAlpha *= a ?? 1; g.lineJoin = g.lineCap = 'round'; draw(); g.restore(); };
    return {
      g, medium: 'flat',
      shape(pts, o = {}) { within(o.a, () => { run(g, pts); g.closePath(); g.fillStyle = o.fill || paper; g.fill(); if (o.line) { g.strokeStyle = o.color || ink; g.lineWidth = o.line; g.stroke(); } }); },
      line(pts, w = 1, o = {}) { within(o.a, () => { run(g, pts); g.strokeStyle = color(o); g.lineWidth = w; g.stroke(); }); },
      lines(list, w = 1, o = {}) { within(o.a, () => { g.beginPath(); for (const s of list) { g.moveTo(s[0], s[1]); g.lineTo(s[2], s[3]); } g.strokeStyle = color(o); g.lineWidth = w; g.stroke(); }); },
      text(s, x, y, size, o = {}) { within(o.a, () => { g.font = `${o.weight || 400} ${size}px ${o.family || UI}`; g.textAlign = o.align || 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = color(o); g.fillText(s, x, y); }); },
    };
  }

  // ink's tones run from 0, bare paper, to 7, solid black. A light mark is cut wider, or the hatching hides it.
  function ink(pen, g, { k = 1 } = {}) {
    const color = o => (pale(o) ? pen.PAPER : pen.INK);
    return {
      g, medium: 'ink',
      shape(pts, o = {}) { pen.shape(g, pts, clamp(Math.round(shade(o) * 8 - 0.3), 0, 7), { k, line: o.line ?? 1, seed: o.seed || 0, sharp: true, jitter: 0.25 }); },
      line(pts, w = 1, o = {}) { pen.line(g, pts, w, { seed: o.seed || 0, color: color(o), jitter: 0.2, sharp: o.sharp }); },
      lines(list, w = 1, o = {}) { pen.strokes(g, list, pale(o) ? w * 1.8 : w, color(o)); },
      text(s, x, y, size, o = {}) { pen.text(g, s, x, y, size, { align: o.align, weight: o.weight, family: o.family, color: color(o) }); },
    };
  }

  // light marks are rubbed out of the charcoal, as an eraser would
  function charcoal(ch, g) {
    const marks = (o, draw) => { g.save(); if (pale(o)) g.globalCompositeOperation = 'destination-out'; draw(); g.restore(); };
    return {
      g, medium: 'charcoal',
      shape(pts, o = {}) { ch.shape(g, pts, shade(o), { line: o.line ?? 1.2, seed: o.seed || 0, sharp: true }); },
      line(pts, w = 1, o = {}) { marks(o, () => ch.stroke(g, pts, w, { a: o.a ?? 0.9, seed: o.seed || 0, taper: 0.2 })); },
      lines(list, w = 1, o = {}) { marks(o, () => ch.strokes(g, list, w, { a: o.a ?? 0.8 })); },
      text(s, x, y, size, o = {}) { marks(o, () => ch.text(g, s, x, y, size, { align: o.align, weight: pale(o) ? 700 : o.weight, family: o.family || UI, a: pale(o) ? 1 : o.a ?? 0.92 })); },
    };
  }

  return { flat, ink, charcoal, tone, UI };
});
