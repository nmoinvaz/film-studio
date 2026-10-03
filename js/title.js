// Title: a film's opening credit. The song's title and artist are written on from the left in small, thin, clean
// type, with the maker's handle and the model's name in smaller print in the opposite corner, and all of it has faded
// out before ten seconds. Draw it on the finished frame, after any paint or post pass, so the type stays crisp.
//
//   Title.draw(ctx, t, { title: 'Me & U', artist: 'Cassie', handle: 'x.com/nmnvzr', model: 'Opus 5.5' }, { width: 1920, height: 1080 });
//
// The credit's fields are all optional, so a film keeps them in a small song.json text global. o:
//   width, height   the film's own size; the type scales with the canvas it is drawn on
//   start, write    when it comes in (0.3 s) and how long the writing on takes (1.6 s)
//   end, fade       when it has gone (9 s) and how long it takes to go (0.8 s)
//   color, accent   the title's colour and the artist's; credit, the corner credits' colour
//   size            the title's height in pixels at 1080 (34); the artist's is 0.65 of it and the credits' 0.44
//   margin, bottom  how far in from the side (72) and up from the bottom (52), at 1080
//   side            'left' puts the title bottom left and the credits bottom right (the default), 'right' swaps them
//   shadow          a soft shadow under the type, 0 to 1 (0.45), so it reads over a light picture
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Title = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const clamp = v => Math.min(1, Math.max(0, v));
  const io = (t, a, b) => { const u = clamp((t - a) / (b - a)); return u * u * (3 - 2 * u); };
  // napi-rs canvas loads only the first weight of each macOS font collection, so off the browser the thin type is
  // Hiragino Sans, which has real thin weights
  const FACE = typeof document !== 'undefined' ? '"Helvetica Neue", Helvetica, Arial, sans-serif' : '"Hiragino Sans", "Helvetica Neue", Helvetica, Arial, sans-serif';

  // Title.draw(ctx, t, credit, o) draws the credit at t seconds onto the film's finished frame
  function draw(ctx, t, credit = {}, o = {}) {
    const W = o.width || ctx.canvas.width, H = o.height || ctx.canvas.height, k = ctx.canvas.width / W, u = H / 1080;
    const start = o.start ?? 0.3, end = o.end ?? 9, fade = o.fade ?? 0.8, a = io(t, start, start + 0.3) * (1 - io(t, end - fade, end));
    if (a <= 0) return;
    const size = (o.size ?? 34) * u, mx = (o.margin ?? 72) * u, my = (o.bottom ?? 52) * u, right = o.side === 'right', shadow = o.shadow ?? 0.45;
    const type = (weight, px) => `${weight} ${px}px ${FACE}`, soft = blur => { ctx.shadowColor = `rgba(0,0,0,${shadow})`; ctx.shadowBlur = blur * u * k; };
    const lines = [[credit.title, type(200, size), o.color || 'rgba(255,255,255,0.95)', H - my - size], [credit.artist, type(300, size * 0.65), o.accent || '#f3cf7a', H - my]].filter(l => l[0]);
    if (lines.length) {
      ctx.save(); ctx.scale(k, k); ctx.globalAlpha = a; ctx.textBaseline = 'alphabetic'; ctx.textAlign = right ? 'right' : 'left';
      // written on from the left: the block's own width, uncovered over the writing time
      let wide = 0;
      for (const [text, font] of lines) { ctx.font = font; wide = Math.max(wide, ctx.measureText(text).width); }
      const x = right ? W - mx : mx, x0 = (right ? x - wide : x) - size, wr = io(t, start + 0.1, start + 0.1 + (o.write ?? 1.6));
      ctx.beginPath(); ctx.rect(x0, H - my - size * 2.6, (wide + size * 2) * wr, size * 3.6); ctx.clip();
      soft(8);
      for (const [text, font, color, y] of lines) { ctx.font = font; ctx.fillStyle = color; ctx.fillText(text, x, y); }
      ctx.restore();
    }
    // the maker's handle and the model's name, the last on the bottom line
    const small = [credit.handle, credit.model].filter(Boolean);
    if (small.length) {
      ctx.save(); ctx.scale(k, k); ctx.globalAlpha = a * 0.8; ctx.textBaseline = 'alphabetic'; ctx.textAlign = right ? 'left' : 'right';
      ctx.font = type(300, size * 0.44); ctx.fillStyle = o.credit || 'rgba(255,255,255,0.9)'; soft(6);
      small.forEach((text, i) => ctx.fillText(text, right ? mx : W - mx * 0.78, H - my * 0.5 - (small.length - 1 - i) * size * 0.59));
      ctx.restore();
    }
  }
  return { draw };
});
