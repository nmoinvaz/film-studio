#!/usr/bin/env node
// pix: render and check pixel films from the command line.
//
//   pix sheet  <film.json> [--times 0,4,8 | --every 2] [--zoom 2] [--cols 4] [--out sheet.png]
//   pix frames <film.json> [--fps 12] [--from 0] [--to <loop>] [--scale 1] [--out frames/]
//   pix cues   <film.json> [--out cues.json]          the film's cue list, for py/synth.py load_cues
//   pix check  <page.html> [--times 0,8] [--phone] [--out check/]
//
// sheet, frames and cues load the film's scripts in a sandbox, exactly as the player page does, and
// draw with @napi-rs/canvas. check opens a built page in headless Chrome (set CHROME to its path).
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function args(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2), next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) out[k] = true;
      else { out[k] = next; i++; }
    } else out._.push(a);
  }
  return out;
}

function loadFilm(configPath) {
  const { createCanvas, Path2D } = require('@napi-rs/canvas');
  const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8')), base = path.dirname(path.resolve(configPath));
  const sandbox = { console, performance: { now: () => Date.now() } };
  sandbox.self = sandbox.window = sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  for (const [name, file] of Object.entries(cfg.film.texts || {}))
    vm.runInContext(`const ${name} = ${JSON.stringify(fs.readFileSync(path.join(base, file), 'utf8'))};`, ctx);
  for (const file of cfg.film.scripts) vm.runInContext(fs.readFileSync(path.join(base, file), 'utf8'), ctx, { filename: file });
  const Film = vm.runInContext(cfg.film.global || 'Film', ctx);
  const W = cfg.art.width, H = cfg.art.height;
  const film = Film.create({ makeCanvas: (w, h) => createCanvas(w, h), Path2D, width: W, height: H });
  return { cfg, film, W, H, createCanvas };
}

function times(o, loop) {
  if (o.times) return String(o.times).split(',').map(Number);
  const every = Number(o.every || loop / 8), out = [];
  for (let t = 0; t < loop - 1e-9; t += every) out.push(+t.toFixed(3));
  return out;
}

async function sheet(o) {
  const { cfg, film, W, H, createCanvas } = loadFilm(o._[1]);
  const ts = times(o, cfg.loop), Z = Number(o.zoom || 2), cols = Number(o.cols || Math.min(4, ts.length));
  const rows = Math.ceil(ts.length / cols), pad = 4;
  const sheetC = createCanvas(cols * (W * Z + pad) - pad, rows * (H * Z + pad) - pad), sg = sheetC.getContext('2d');
  const frame = createCanvas(W, H), fg = frame.getContext('2d');
  sg.fillStyle = '#000';
  sg.fillRect(0, 0, sheetC.width, sheetC.height);
  sg.imageSmoothingEnabled = false;
  let ms = 0;
  ts.forEach((t, i) => {
    const a = Date.now();
    film.draw(fg, t);
    ms += Date.now() - a;
    const x = (i % cols) * (W * Z + pad), y = Math.floor(i / cols) * (H * Z + pad);
    sg.drawImage(frame, 0, 0, W, H, x, y, W * Z, H * Z);
    sg.fillStyle = 'rgba(0,0,0,.6)';
    sg.fillRect(x, y, 48, 16);
    sg.fillStyle = '#fff';
    sg.font = '12px sans-serif';
    sg.fillText(`${t}s`, x + 4, y + 12);
  });
  const out = o.out || 'sheet.png';
  fs.writeFileSync(out, sheetC.toBuffer('image/png'));
  console.log(`${out}: ${ts.length} frames, ${(ms / ts.length).toFixed(1)} ms per frame`);
}

async function frames(o) {
  const { cfg, film, W, H, createCanvas } = loadFilm(o._[1]);
  const fps = Number(o.fps || 12), from = Number(o.from || 0), to = Number(o.to || cfg.loop), S = Number(o.scale || 1);
  const dir = o.out || 'frames';
  fs.mkdirSync(dir, { recursive: true });
  const frame = createCanvas(W, H), fg = frame.getContext('2d');
  const big = createCanvas(W * S, H * S), bg = big.getContext('2d');
  bg.imageSmoothingEnabled = false;
  const n = Math.round((to - from) * fps);
  for (let i = 0; i < n; i++) {
    film.draw(fg, from + i / fps);
    bg.drawImage(frame, 0, 0, W, H, 0, 0, W * S, H * S);
    fs.writeFileSync(path.join(dir, `frame_${String(i).padStart(5, '0')}.png`), big.toBuffer('image/png'));
  }
  console.log(`${dir}: ${n} frames at ${fps} fps (${W * S}x${H * S})`);
}

async function cues(o) {
  const { film } = loadFilm(o._[1]);
  const list = typeof film.cues === 'function' ? film.cues() : [];
  const json = JSON.stringify(list, null, 1);
  if (o.out) { fs.writeFileSync(o.out, json + '\n'); console.log(`${o.out}: ${list.length} cues`); }
  else console.log(json);
}

async function check(o) {
  const puppeteer = require('puppeteer-core');
  const chrome = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const page_ = path.resolve(o._[1]), outDir = o.out || 'check';
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: chrome, headless: 'new', args: ['--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto('file://' + page_);
  await page.waitForFunction('window.ready === true', { timeout: 30000 });
  const loop = await page.evaluate(() => window.PLAYER && window.PLAYER.loop);
  const filmError = await page.evaluate(() => window.PLAYER && window.PLAYER.filmError);
  if (filmError) errors.push('film did not start: ' + filmError);
  const grab = t => page.evaluate(t => {
    seek(t);
    const c = document.getElementById('screen'), g = document.createElement('canvas');
    g.width = c.width; g.height = c.height;
    g.getContext('2d').drawImage(c, 0, 0);
    const d = g.getContext('2d').getImageData(0, 0, g.width, g.height).data, out = [];
    for (let i = 0; i < d.length; i += 4 * 37) out.push(d[i], d[i + 1], d[i + 2]);
    return out;
  }, t);
  const a = await grab(loop - 1 / 60), b = await grab(0), mid = await grab(loop / 2);
  const flat = mid.every((v, i) => v === mid[i % 3]);
  if (flat) errors.push(`the frame at ${loop / 2}s is a single flat colour; is the film drawing?`);
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  const perf = await page.evaluate(loop => { const t0 = performance.now(); for (let i = 0; i < 60; i++) seek(i * loop / 60); return (performance.now() - t0) / 60; }, loop);
  const audio = await page.evaluate(async () => {
    if (!window.PLAYER || !window.PLAYER.audioBytes) return null;
    try {
      const buf = await window.PLAYER.audioBytes();
      const ctx = new OfflineAudioContext(2, 44100, 44100);
      const d = await new Promise((res, rej) => ctx.decodeAudioData(buf, res, rej));
      return d.duration;
    } catch (e) { return 'failed: ' + e; }
  });
  for (const t of times(o.times ? o : { every: loop / 4 }, loop)) {
    await page.evaluate(t => seek(t), t);
    await page.screenshot({ path: path.join(outDir, `desktop_${t}s.png`) });
  }
  if (o.phone) for (const [w, h, name] of [[390, 844, 'portrait'], [844, 390, 'landscape']]) {
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await page.evaluate(t => seek(t), (o.poster ? Number(o.poster) : loop / 2));
    await page.screenshot({ path: path.join(outDir, `phone_${name}.png`) });
  }
  console.log(`loop ${loop}s | loop seam mean diff ${(sum / a.length).toFixed(2)} / 255 | ${perf.toFixed(1)} ms per frame | audio ${audio === null ? 'none' : typeof audio === 'number' ? audio.toFixed(4) + 's' : audio}`);
  if (typeof audio === 'number' && Math.abs(audio - loop) > 0.01) console.log(`warning: audio is ${audio.toFixed(3)}s but the film loops every ${loop}s`);
  console.log(`screenshots in ${outDir}/ | errors: ${errors.length ? '\n  ' + errors.join('\n  ') : 'none'}`);
  await browser.close();
  if (errors.length) process.exitCode = 1;
}

const o = args(process.argv.slice(2));
const cmds = { sheet, frames, cues, check };
if (!cmds[o._[0]] || !o._[1]) {
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 11).map(l => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(o._[0] ? 1 : 0);
}
cmds[o._[0]](o).catch(e => { console.error(e.stack || e); process.exit(1); });
