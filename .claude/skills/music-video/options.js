#!/usr/bin/env node
// options.js out.png "A  The log at his side=a.png" "B  The log far ahead=b.png" [--cols 1] [--width 1440]: tiles
// pictures with a label over each, for the user to pick from. The ffmpeg here has no drawtext filter, so the labels
// are drawn with @napi-rs/canvas. Each picture is scaled to --width (its own width by default) and --cols sets how
// many go across (all in one row by default). The label is whatever comes before the last = of each argument.
const fs = require('fs');
const { createCanvas, loadImage } = require('@napi-rs/canvas');

(async () => {
  const args = process.argv.slice(2), opt = {}, items = [];
  let out = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith('--')) opt[args[i].slice(2)] = Number(args[++i]);
    else if (!out) out = args[i];
    else { const k = args[i].lastIndexOf('='); items.push([args[i].slice(0, k), args[i].slice(k + 1)]); }
  }
  if (!out || !items.length) { console.error('usage: options.js out.png "label=picture.png" ... [--cols n] [--width px]'); process.exit(2); }
  const pics = [];
  for (const [label, file] of items) pics.push([label, await loadImage(file)]);
  const w = opt.width || Math.max(...pics.map(p => p[1].width)), cols = opt.cols || pics.length, rows = Math.ceil(pics.length / cols);
  const hs = pics.map(p => Math.round(p[1].height * w / p[1].width)), size = Math.max(18, Math.round(w / 48)), band = Math.round(size * 1.9);
  // each row is as tall as its tallest picture
  const rowH = Array.from({ length: rows }, (_, r) => Math.max(...hs.slice(r * cols, (r + 1) * cols))), top = r => rowH.slice(0, r).reduce((a, b) => a + b + band, 0);
  const c = createCanvas(w * cols, top(rows)), g = c.getContext('2d');
  g.fillStyle = '#111'; g.fillRect(0, 0, c.width, c.height);
  pics.forEach(([label, im], i) => {
    const x = (i % cols) * w, y = top(Math.floor(i / cols));
    g.drawImage(im, x, y + band, w, hs[i]);
    g.fillStyle = '#fff'; g.font = `300 ${size}px "Hiragino Sans"`; g.textBaseline = 'middle'; g.fillText(label, x + size * 0.6, y + band / 2);
  });
  fs.writeFileSync(out, c.toBuffer('image/png'));
  console.log(`${out}: ${pics.length} options`);
})();
