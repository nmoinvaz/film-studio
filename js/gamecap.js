#!/usr/bin/env node
// gamecap: films a browser game being played, from its own built page, one exact frame at a time.
//
//   gamecap <film.js> list
//   gamecap <film.js> sheet <shot,...> [--every 1] [--times 0.5,3,7.2] [--cols 4] [--zoom 0.33] [--out sheet.png]
//   gamecap <film.js> shoot <shot,...|all> [--out parts] [--crf 17] [--jobs 1] [--hosts macmini-m5-pro:2,macbook-air-m3]
//   gamecap <film.js> cut [--parts parts] [--out film.mp4] [--lufs -14] [--preset slow]
//
// The page is the game itself, served from its built folder and opened in headless Chrome. Once it is ready its clock is
// taken over: performance.now, Date.now, timers, animation frames and CSS animations all move only when a frame is asked
// for, and Math.random is seeded. So a game too heavy to record live plays at a perfect rate, and a shot played twice
// comes out the same, but for a step or so of the game's after a click. The mouse and keys are Chrome's own input, so hovers, drags and menus answer as they do to a hand.
//
// film.js exports:
//   site     the folder to serve, or url for a page already up
//   page     the path to open in it, '/' unless given
//   view     [w, h], the window in CSS pixels, and scale, its pixel ratio (2 draws at twice that, shrunk to size)
//   size     [w, h] of the video, and fps
//   needs    other folders a host must have, beside the site, the film's folder and this toolkit
//   ready    an expression that is true once the game can be played
//   init     a function run in the page before the game loads, given the shot's name
//   hook     a function run in the page once it is ready, before its clock stops. It sends each sound the game asks for
//            to __cap.sound({ file, gain, pan, rate }), so a silent page still leaves a soundtrack
//   start    a function run in the page once its clock is held, to set going a game that init kept paused
//   shots    { name: { store, play } }. store goes into localStorage before the page loads, a value or { file }.
//            play(p) is the performance, below
//   cut      the shots in order, each a name or { shot, from, to } in its own seconds
//   sounds   the folder the hook's files are in
//   music    [{ file, at, from, dur, gain, in, out }], laid under the cut. at is a time in the film, or a shot's name
//   beds     the same, for anything else that runs under it
//
// p, in a shot's play:
//   wait(s)                 lets the game run and films it
//   until(t)                the same, up to that time in the shot, for landing on a beat
//   skip(s)                 lets it run without filming
//   to(at, s)               moves the mouse there by hand's path. at is [x, y] in the window, a CSS selector, or a function
//                           run in the page that gives [x, y], asked again on every frame, so it can follow what moves
//   click(at, s, button)    goes there and clicks. drag(a, b, s) drags a box or a slider
//   key(code, ...mods)      a key, as Chrome names it ('KeyA', 'Digit1')
//   run(fn, ...args)        runs a function in the page
//   ease(set, from, to, s)  hands set(value) numbers from one to the other over the next s seconds while the rest plays on
//   t                       the seconds filmed so far
'use strict';
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', wasm: 'application/wasm', woff2: 'font/woff2' };

function args(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) { out._.push(argv[i]); continue; }
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[argv[i].slice(2)] = true;
    else { out[argv[i].slice(2)] = next; i++; }
  }
  return out;
}

function run(cmd, argv, input) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, argv, { stdio: [input ? 'pipe' : 'ignore', 'pipe', 'pipe'] }), out = [];
    let err = '';
    p.stdout.on('data', d => out.push(d));
    p.stderr.on('data', d => { err += d; });
    p.on('error', reject);
    p.on('close', c => (c === 0 ? resolve(Buffer.concat(out)) : reject(new Error(`${cmd} exited with ${c}\n${err.slice(-2000)}`))));
    if (input) p.stdin.end(input);
  });
}

// Serves a folder to this machine only.
function serve(dir) {
  const server = http.createServer((req, res) => {
    const want = decodeURIComponent(new URL(req.url, 'http://x').pathname), file = path.join(dir, path.normalize(want.endsWith('/') ? want + 'index.html' : want));
    if (!file.startsWith(dir) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).slice(1)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((ok, no) => { server.once('error', no); server.listen(0, '127.0.0.1', () => ok(server)); });
}

// Runs in the page before anything else. Every clock the page can read goes through one queue. Until hold() it follows
// the real clock, so the game loads as usual. After it, time moves only by step().
function takeClock() {
  const real = { now: performance.now.bind(performance), raf: window.requestAnimationFrame.bind(window), every: window.setInterval.bind(window), date: Date.now };
  const day = real.date() - real.now();
  let t = 0, held = false, ids = 1, frames = new Map(), timers = new Map(), rs = 1, bag = [];
  const now = () => (held ? t : real.now());
  performance.now = now;
  Date.now = () => Math.round(day + now());
  window.requestAnimationFrame = f => { frames.set(ids, f); return ids++; };
  window.cancelAnimationFrame = i => { frames.delete(i); };
  const add = (f, ms, rest, again) => { timers.set(ids, { f: typeof f === 'function' ? f : () => (0, eval)(f), at: now() + Math.max(0, +ms || 0), ms: Math.max(1, +ms || 0), rest, again }); return ids++; };
  window.setTimeout = (f, ms, ...rest) => add(f, ms, rest, false);
  window.setInterval = (f, ms, ...rest) => add(f, ms, rest, true);
  window.clearTimeout = window.clearInterval = i => { timers.delete(i); };
  const safe = (f, a) => { try { f(...a); } catch (e) { console.error(String(e && e.stack || e).split('\n').slice(0, 5).join(' | ')); } };
  function ring(upTo) {
    for (let n = 0; n < 1000; n++) {
      let k = 0, best = Infinity;
      for (const [i, w] of timers) if (w.at <= upTo && w.at < best) { best = w.at; k = i; }
      if (!k) return;
      const w = timers.get(k);
      if (w.again) w.at += w.ms; else timers.delete(k);
      safe(w.f, w.rest);
    }
  }
  function draw(at) { const due = frames; frames = new Map(); for (const f of due.values()) safe(f, [at]); }
  real.every(() => { if (!held) ring(real.now()); }, 4);
  (function live() { real.raf(live); if (!held) draw(real.now()); })();
  // CSS transitions and animations are stopped where they start and moved by hand.
  const anims = new Map(), over = new WeakSet();
  function animate(dt) {
    for (const a of document.getAnimations()) {
      // One that ended but holds its last frame is still listed.
      if (over.has(a)) continue;
      if (!anims.has(a)) { anims.set(a, 0); a.pause(); }
      const end = a.effect ? a.effect.getComputedTiming().endTime : 0, at = anims.get(a) + dt * (a.playbackRate || 1);
      anims.set(a, at);
      if (Number.isFinite(end) && at >= end) { a.finish(); anims.delete(a); over.add(a); } else a.currentTime = at;
    }
  }
  Math.random = () => { rs |= 0; rs = rs + 0x6D2B79F5 | 0; let v = Math.imul(rs ^ rs >>> 15, 1 | rs); v = v + Math.imul(v ^ v >>> 7, 61 | v) ^ v; return ((v ^ v >>> 14) >>> 0) / 4294967296; };

  // Words that should never be on screen, drawn on a canvas. They are listed with the page's errors.
  const text = CanvasRenderingContext2D.prototype.fillText, told = new Set();
  CanvasRenderingContext2D.prototype.fillText = function (s, ...a) {
    if (held && /\b(undefined|NaN)\b/.test(s) && !told.has(s)) { told.add(s); console.error(`"${s}" is written on the screen at ${a.slice(0, 2).map(Math.round)}`); }
    return text.call(this, s, ...a);
  };

  // The mouse's picture, as headless Chrome draws none: the page's own cursor where it has one, or an arrow, a hand or
  // cross hairs.
  const svg = (w, h, body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>${body}</svg>`)}")`;
  const ARROW = [svg(22, 30, "<path d='M2 2v21.5l5.2-4.9 3.6 8.6 4-1.7-3.6-8.4h7.3z' fill='#111' stroke='#fff' stroke-width='1.8' stroke-linejoin='round'/>"), 2, 2];
  const HAND = [svg(26, 30, "<path d='M9 27c-1-3-6-7-6.500-9.500-.4-2 1.900-2.700 3.300-1.200L8 18.500V4.500c0-3 4-3 4 0V12c.3-2 3.700-1.800 3.800.300.5-1.800 3.500-1.500 3.600.500.7-1.400 3.200-1 3.200 1v6c0 3-1.600 4.500-2.100 7.200z' fill='#fff' stroke='#111' stroke-width='1.600' stroke-linejoin='round'/>"), 10, 3];
  const CROSS = [svg(28, 28, "<path d='M14 2v9M14 17v9M2 14h9M17 14h9' stroke='#fff' stroke-width='4'/><path d='M14 2v9M14 17v9M2 14h9M17 14h9' stroke='#111' stroke-width='1.800'/>"), 14, 14];
  let mark = null, shown = '';
  function mouse(x, y, on) {
    if (!mark) {
      mark = document.createElement('div'); mark.id = '__cap_mouse';
      Object.assign(mark.style, { position: 'fixed', left: 0, top: 0, width: '64px', height: '64px', zIndex: 2147483647, pointerEvents: 'none', backgroundRepeat: 'no-repeat' });
      document.documentElement.appendChild(mark);
    }
    mark.style.display = on ? '' : 'none';
    if (!on) return;
    const el = document.elementFromPoint(x, y), css = el ? getComputedStyle(el).cursor : 'auto', own = /^(url\((?:"[^"]*"|'[^']*'|[^)]*)\))(?:\s+([\d.]+)\s+([\d.]+))?/.exec(css);
    const [img, hx, hy] = own ? [own[1], +own[2] || 0, +own[3] || 0] : css === 'pointer' ? HAND : css === 'crosshair' ? CROSS : ARROW;
    if (img !== shown) { shown = img; mark.style.backgroundImage = img; }
    mark.style.transform = `translate(${x - hx}px,${y - hy}px)`;
  }
  window.__cap = {
    hold(seed) { t = real.now(); held = true; rs = seed; },
    // One frame of ms. Says the sounds asked for since the last.
    step(ms, x, y, on) { t += ms; ring(t); draw(t); animate(ms); mouse(x, y, on); const b = bag; bag = []; return b; },
    sound(s) { bag.push(s); },
    get now() { return now(); },
  };
}

// Who plays: the mouse, the keys and the camera crew of one shot.
class Player {
  constructor(page, cdp, film, sink) {
    Object.assign(this, { page, cdp, film, sink, fps: film.fps || 60, n: 0, x: film.view[0] * 0.55, y: film.view[1] * 0.5, shown: true, eases: [], sounds: [], filming: true });
  }

  get t() { return this.n / this.fps; }

  // One frame: the easings, the mouse, the game, then the picture.
  async frame(ms = 1000 / this.fps) {
    for (const e of [...this.eases]) {
      e.t = Math.min(e.s, e.t + ms / 1000);
      const k = e.s ? e.t / e.s : 1, u = e.line ? k : k * k * k * (k * (6 * k - 15) + 10);
      const v = Array.isArray(e.from) ? e.from.map((a, i) => a + (e.to[i] - a) * u) : e.from + (e.to - e.from) * u;
      await this.page.evaluate(e.set, v);
      if (e.t >= e.s) this.eases.splice(this.eases.indexOf(e), 1);
    }
    if (this.follow) { const at = await this.spot(this.follow); if (at) [this.x, this.y] = at; }
    if (this.x !== this.px || this.y !== this.py) { await this.page.mouse.move(this.x, this.y); this.px = this.x; this.py = this.y; }
    const heard = await this.page.evaluate((a, b, c, d) => window.__cap.step(a, b, c, d), ms, this.x, this.y, this.shown);
    if (!this.filming) return;
    for (const s of heard) this.sounds.push({ t: +this.t.toFixed(4), ...s });
    await this.sink(this);
    this.n++;
  }

  async wait(s) { for (let i = Math.round(s * this.fps); i > 0; i--) await this.frame(); }

  // Plays on to a time in the shot, so what follows falls on it.
  async until(t) { while (this.n < Math.round(t * this.fps)) await this.frame(); }

  async skip(s, dt = 0.05) { this.filming = false; for (let i = Math.round(s / dt); i > 0; i--) await this.frame(dt * 1000); this.filming = true; }

  // Where something is in the window now, or null.
  async spot(at) {
    if (Array.isArray(at)) return at;
    if (typeof at === 'function') return this.page.evaluate(at);
    if (at.fn) return this.page.evaluate(at.fn, ...(at.args || []));
    return this.page.evaluate(q => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, at);
  }

  // A hand speeds up, slows as it arrives, and bends its path a little.
  async to(at, s = 0.5) {
    const x0 = this.x, y0 = this.y, n = Math.max(1, Math.round(s * this.fps)), side = (this.bend = -(this.bend || 1));
    for (let i = 1; i <= n; i++) {
      const p = await this.spot(at);
      if (!p) throw new Error(`nothing at ${at.fn || at} ${this.t.toFixed(2)} s into the shot`);
      const k = i / n, u = k * k * k * (k * (6 * k - 15) + 10), dx = p[0] - x0, dy = p[1] - y0, b = Math.sin(Math.PI * u) * 0.06 * side;
      this.x = x0 + dx * u - dy * b; this.y = y0 + dy * u + dx * b;
      await this.frame();
    }
  }

  async press(button = 'left', hold = 0.08) { await this.page.mouse.down({ button }); await this.wait(hold); await this.page.mouse.up({ button }); }
  async click(at, s = 0.5, button = 'left') { if (at) await this.to(at, s); await this.wait(0.05); await this.press(button); }

  async drag(a, b, s = 0.6, before = 0.45, button = 'left') {
    await this.to(a, before);
    await this.page.mouse.down({ button });
    await this.to(b, s);
    await this.wait(0.06);
    await this.page.mouse.up({ button });
  }

  async key(code, ...mods) {
    for (const m of mods) await this.page.keyboard.down(m);
    await this.page.keyboard.down(code); await this.frame(); await this.page.keyboard.up(code);
    for (const m of mods.reverse()) await this.page.keyboard.up(m);
  }

  run(fn, ...a) { return this.page.evaluate(fn, ...a); }
  ease(set, from, to, s, line = false) { this.eases.push({ set, from, to, s, t: 0, line }); }
}

async function playShot(film, name, sink) {
  const puppeteer = require('puppeteer-core');
  const shot = film.shots[name];
  if (!shot) throw new Error(`no shot ${name}. There are ${Object.keys(film.shots).join(', ')}`);
  const server = film.site ? await serve(path.resolve(film.site)) : null, [w, h] = film.view;
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, defaultViewport: null, protocolTimeout: 300000,
    args: ['--mute-audio', '--disable-speech-api', '--disable-speech-synthesis-api', `--window-size=${w},${h + 90}`, '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--force-color-profile=srgb'] });
  try {
    const page = (await browser.pages())[0], errs = new Set();
    await page.setViewport({ width: w, height: h, deviceScaleFactor: film.scale || 2 });
    page.on('pageerror', e => errs.add(String(e.stack || e.message || e).split('\n').slice(0, 4).join(' | ')));
    page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|GPU stall|GL Driver/.test(m.text())) errs.add(m.text()); });
    const store = Object.fromEntries(Object.entries(shot.store || {}).map(([k, v]) => [k, v && v.file ? fs.readFileSync(v.file, 'utf8') : typeof v === 'string' ? v : JSON.stringify(v)]));
    await page.evaluateOnNewDocument(takeClock);
    await page.evaluateOnNewDocument(o => { try { for (const k in o) localStorage.setItem(k, o[k]); } catch (e) { /* no store */ } }, { ...(film.store || {}), ...store });
    if (film.init) await page.evaluateOnNewDocument(film.init, name);
    await page.goto((film.url || `http://127.0.0.1:${server.address().port}`) + (shot.page || film.page || '/'), { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(film.ready || 'document.readyState === "complete"', { timeout: 180000, polling: 200 });
    await page.evaluate(() => document.fonts && document.fonts.ready.then(() => 0));
    if (film.hook) await page.evaluate(film.hook, name);
    await page.evaluate(s => window.__cap.hold(s), shot.seed || 7);
    // One frame on the held clock first, so the game's first step is not measured from the real one.
    if (film.start) { await page.evaluate(ms => { window.__cap.step(ms, 0, 0, false); }, 1000 / (film.fps || 60)); await page.evaluate(film.start, name); }
    const cdp = await page.createCDPSession(), p = new Player(page, cdp, film, sink);
    await shot.play(p);
    for (const e of errs) process.stderr.write(`${name}: ${e}\n`);
    return p;
  } finally { await browser.close(); if (server) server.close(); }
}

const picture = p => p.cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 96, optimizeForSpeed: true }).then(r => Buffer.from(r.data, 'base64'));

// Films one shot to name.mp4, with its sounds beside it in name.json.
async function film1(film, name, dir, o) {
  fs.mkdirSync(dir, { recursive: true });
  const [W, H] = film.size, fps = film.fps || 60, file = path.join(dir, `${name}.mp4`), t0 = Date.now();
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-', '-vf', `scale=${W}:${H}:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'slow', '-crf', String(o.crf || 17), '-g', String(fps), '-video_track_timescale', '15360', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', file], { stdio: ['pipe', 'inherit', 'inherit'] });
  const ended = new Promise((ok, no) => { ff.on('error', no); ff.on('close', c => (c ? no(new Error(`ffmpeg exited with ${c}`)) : ok())); });
  const p = await playShot(film, name, async q => {
    const b = await picture(q);
    if (!ff.stdin.write(b)) await new Promise(r => ff.stdin.once('drain', r));
    if (q.n % 60 === 59) process.stderr.write(`${name} ${(q.t + 1 / fps).toFixed(0)} s in ${((Date.now() - t0) / 1000).toFixed(0)} s\n`);
  });
  ff.stdin.end();
  await ended;
  fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify({ name, dur: p.n / fps, sounds: p.sounds }));
  console.log(`${file} ${(p.n / fps).toFixed(2)} s, ${p.sounds.length} sounds, ${((Date.now() - t0) / 1000).toFixed(0)} s to film`);
}

// Runs f over a list, so many at once, and gives what each came to in order.
async function pool(list, jobs, f) {
  const out = [], left = list.map((v, i) => [v, i]);
  await Promise.all(Array.from({ length: Math.min(jobs, list.length) }, async () => { while (left.length) { const [v, i] = left.shift(); out[i] = await f(v); } }));
  return out;
}

// Stills of a shot at the times asked for, tiled, each with its time.
async function sheet(film, names, o) {
  const { createCanvas, loadImage } = require('@napi-rs/canvas');
  const zoom = +(o.zoom || 0.33), [w, h] = film.view.map(v => Math.round(v * zoom)), cols = +(o.cols || 4), times = o.times ? String(o.times).split(',').map(Number) : null, every = +(o.every || 1), fps = film.fps || 60;
  const rows = await pool(names, +(o.jobs || 3), async name => {
    const got = [], want = times && new Set(times.map(t => Math.round(t * fps)));
    await playShot(film, name, async p => { if (want ? want.has(p.n) : p.n % Math.round(every * fps) === 0) got.push([`${name} ${p.t.toFixed(1)}`, await picture(p)]); })
      .catch(e => process.stderr.write(`${name} stopped: ${e.message}\n`));
    return got;
  });
  const cells = rows.flat(), c = createCanvas(cols * w, Math.ceil(cells.length / cols) * h), g = c.getContext('2d');
  for (const [i, [label, b]] of cells.entries()) {
    const x = i % cols * w, y = (i / cols | 0) * h;
    g.drawImage(await loadImage(b), x, y, w, h);
    g.font = '600 13px Helvetica'; g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(x, y, g.measureText(label).width + 10, 19); g.fillStyle = '#fff'; g.fillText(label, x + 5, y + 14);
  }
  const out = o.out || 'sheet.png';
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, c.toBuffer('image/png'));
  console.log(out);
}

// ---- Other Macs ---------------------------------------------------------------------------------------------------

const quote = s => `'${String(s).replace(/'/g, `'\\''`)}'`;
const mirror = p => path.posix.join('.cache/shoot-hosts', path.resolve(p));
const onHost = (host, line) => ['-o', 'BatchMode=yes', host, `zsh -lic ${quote(line)}`];

async function readyHost(host, film, file) {
  await run('ssh', onHost(host, 'command -v node && command -v ffmpeg')).catch(e => { throw new Error(`${host} has no node or ffmpeg on its path\n${e.message}`); });
  const all = [path.resolve(__dirname, '..'), path.dirname(file), ...(film.site ? [film.site] : []), ...(film.needs || [])].map(d => path.resolve(d));
  for (const d of all.filter((x, i) => all.indexOf(x) === i)) {
    await run('ssh', ['-o', 'BatchMode=yes', host, `mkdir -p ${quote(mirror(d))}`]);
    await run('rsync', ['-a', '-e', 'ssh -o BatchMode=yes', '--delete', '--copy-unsafe-links', '--exclude=.git', '--exclude=.venv', '--exclude=dist/', '--exclude=review/', '--exclude=parts*/', '--exclude=.parts-*', '--exclude=.shoot-*', `${d}/`, `${host}:${mirror(d)}/`]);
  }
}

// Films shots a process each, here and on the hosts, each taking the next as it comes free.
async function shoot(film, file, names, o) {
  const dir = path.resolve(o.out || path.join(path.dirname(file), 'parts')), here = o.jobs === undefined ? 1 : +o.jobs;
  const hosts = String(o.hosts || '').split(',').filter(Boolean).map(s => { const [host, n] = s.split(':'); return { host, n: +n || 1 }; });
  if (names.length === 1 && !hosts.length) return film1(film, names[0], dir, o);
  fs.mkdirSync(dir, { recursive: true });
  // The longest first, where the cut says how long each is, so none is left running alone at the end.
  const long = Object.fromEntries((film.cut || []).filter(c => c.shot).map(c => [c.shot, (c.to || 0) - (c.from || 0)]));
  const todo = names.slice().sort((a, b) => (long[b] || 0) - (long[a] || 0)), crf = ['--crf', String(o.crf || 17)];
  const one = (cmd, argv) => new Promise((ok, no) => { const p = spawn(cmd, argv, { stdio: ['ignore', 'inherit', 'inherit'] }); p.on('error', no); p.on('close', c => (c ? no(new Error(`exited with ${c}`)) : ok())); });
  async function work(host) {
    while (todo.length) {
      const name = todo.shift();
      for (let tries = 1; ; tries++) {
        try {
          if (!host) await one(process.execPath, [__filename, file, 'shoot', name, '--out', dir, ...crf]);
          else {
            const there = `/tmp/gamecap-${process.pid}`;
            await one('ssh', onHost(host, `cd && node ${[mirror(__filename), mirror(file), 'shoot', name, '--out', there, ...crf].map(quote).join(' ')}`));
            await run('scp', ['-q', '-o', 'BatchMode=yes', `${host}:${there}/${name}.mp4`, `${host}:${there}/${name}.json`, dir]);
          }
          break;
        } catch (e) { if (tries >= 2) throw new Error(`${name}${host ? ` on ${host}` : ''}: ${e.message}`); process.stderr.write(`${name}${host ? ` on ${host}` : ''} failed, filming it again\n`); }
      }
    }
  }
  const crews = [...Array.from({ length: here }, () => work(null)), ...hosts.map(h => readyHost(h.host, film, file).then(() => Promise.all(Array.from({ length: h.n }, () => work(h.host)))))];
  await Promise.all(crews);
}

// ---- The cut and its sound ----------------------------------------------------------------------------------------

const RATE = 48000;
const decode = async f => { const b = await run('ffmpeg', ['-loglevel', 'error', '-i', f, '-f', 'f32le', '-ac', '2', '-ar', String(RATE), '-']); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

async function cut(film, file, o) {
  const base = path.dirname(file), dir = path.resolve(o.parts || path.join(base, 'parts')), out = path.resolve(o.out || path.join(base, 'dist', 'film.mp4')), fps = film.fps || 60;
  fs.mkdirSync(path.dirname(out), { recursive: true });
  let at = 0;
  const parts = film.cut.map(c => {
    const s = typeof c === 'string' ? { shot: c } : c, log = JSON.parse(fs.readFileSync(path.join(dir, `${s.shot}.json`), 'utf8'));
    const from = Math.round((s.from || 0) * fps) / fps, to = Math.min(log.dur, Math.round((s.to ?? log.dur) * fps) / fps), p = { ...s, log, from, to, at };
    at += to - from;
    return p;
  });
  const total = at, n = Math.ceil((total + 0.05) * RATE), L = new Float32Array(n), R = new Float32Array(n), bank = new Map();
  const wave = f => { if (!bank.has(f)) bank.set(f, decode(f)); return bank.get(f); };
  const lay = (b, t, { from = 0, dur = Infinity, gain = 1, pan = 0, rate = 1, fin = 0, fout = 0 }) => {
    const i0 = Math.round(t * RATE), len = Math.min(Math.floor((b.length / 2 - from * RATE) / rate), Math.round(Math.min(dur, 1e6) * RATE), n - i0), a = Math.max(0, -i0);
    // The Web Audio panner's law for a stereo source.
    const p = (pan <= 0 ? pan + 1 : pan) * Math.PI / 2, gl = Math.cos(p), gr = Math.sin(p);
    for (let i = a; i < len; i++) {
      const s = from * RATE + i * rate, j = s | 0, f = s - j, k = j * 2;
      if (k + 3 >= b.length) break;
      let l = b[k] + (b[k + 2] - b[k]) * f, r = b[k + 1] + (b[k + 3] - b[k + 1]) * f;
      if (pan < 0) { l += r * gl; r *= gr; } else if (pan > 0) { r += l * gr; l *= gl; }
      const e = gain * (fin ? Math.min(1, i / (fin * RATE)) : 1) * (fout ? Math.min(1, (len - i) / (fout * RATE)) : 1);
      L[i0 + i] += l * e; R[i0 + i] += r * e;
    }
  };
  for (const p of parts) for (const s of p.log.sounds) {
    if (s.t < p.from || s.t >= p.to) continue;
    // A shot's sounds ring a little past its cut and no further.
    lay(await wave(path.join(film.sounds, s.file)), p.at + s.t - p.from, { ...s, gain: (s.gain ?? 1) * (film.effects ?? 1) * (p.gain ?? 1), dur: p.to - s.t + (s.tail ?? 0.5), fout: 0.25 });
  }
  const start = m => (typeof m.at === 'string' ? (parts.find(p => p.shot === m.at) || { at: 0 }).at + (m.plus || 0) : m.at || 0);
  for (const m of [...(film.music || []), ...(film.beds || [])]) lay(await wave(path.resolve(base, m.file)), start(m), { from: m.from || 0, dur: Math.min(m.dur ?? Infinity, total - start(m)), gain: m.gain ?? 1, fin: m.in || 0, fout: m.out || 0 });
  const mix = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { mix[i * 2] = L[i]; mix[i * 2 + 1] = R[i]; }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gamecap-')), wav = path.join(tmp, 'mix.wav');
  await run('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', '-', '-af', `loudnorm=I=${o.lufs || -14}:TP=-1.5:LRA=14,aresample=${RATE}`, wav], Buffer.from(mix.buffer));
  // Shots used whole are joined as they are, with no second encode. A trimmed one is encoded again, on its own.
  const list = await pool(parts, 2, async p => {
    const shot = path.join(dir, `${p.shot}.mp4`), n0 = Math.round(p.from * fps), n1 = Math.round(p.to * fps);
    if (!n0 && n1 === Math.round(p.log.dur * fps)) return shot;
    const piece = path.join(tmp, `${parts.indexOf(p)}.mp4`);
    await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', shot, '-vf', `trim=start_frame=${n0}:end_frame=${n1},setpts=PTS-STARTPTS`, '-an', '-c:v', 'libx264', '-preset', String(o.preset || 'slow'), '-crf', String(o.crf || 17), '-g', String(fps), '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-video_track_timescale', '15360', piece]);
    return piece;
  });
  fs.writeFileSync(path.join(tmp, 'list.txt'), list.map(f => `file '${f.replace(/'/g, "'\\''")}'`).join('\n'));
  await run('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(tmp, 'list.txt'), '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-t', total.toFixed(4), '-movflags', '+faststart', out]);
  for (const p of parts) console.log(`${p.at.toFixed(2).padStart(7)}  ${p.shot} ${(p.to - p.from).toFixed(2)} s`);
  console.log(`${out} ${total.toFixed(2)} s`);
}

if (require.main === module) {
  const o = args(process.argv.slice(2)), [file0, cmd, which] = o._;
  if (!file0 || !['list', 'sheet', 'shoot', 'cut'].includes(cmd)) { console.error('usage: gamecap.js film.js list|sheet|shoot|cut ...'); process.exit(2); }
  const file = path.resolve(file0), film = require(file), names = !which || which === 'all' ? Object.keys(film.shots) : which.split(',');
  const does = { list: async () => console.log(names.join('\n')), sheet: () => sheet(film, names, o), shoot: () => shoot(film, file, names, o), cut: () => cut(film, file, o) }[cmd];
  does().then(() => process.exit(0), e => { console.error(e.stack || e); process.exit(1); });
}
module.exports = { takeClock, Player, playShot };
