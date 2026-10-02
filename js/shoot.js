#!/usr/bin/env node
// shoot: renders a WebGL film in headless Chrome, since pix sheet and pix video draw with a 2D canvas.
//
//   shoot <film.json> sheet --times 3,20,40 [--cols 3] [--zoom 0.5] [--out sheet.png]
//   shoot <film.json> still --t 12.5 [--out still.png]
//   shoot <film.json> video [--from 0] [--to <loop>] [--fps 30] [--crf 14] [--preset slow] [--out film.mp4] [--silent]
//                           [--chunk 30] [--jobs 2] [--single]
//   shoot <film.json> probe [--from 0] [--to <loop>] [--step 0.05] [--out probe.json]
//   shoot <film.json> crops --times 3,20,40 --crop 760:380:420:320 [--cols 2] [--zoom 1] [--out crops.png]
//   shoot <film.json> check [--from 0] [--to <loop>] [--fps 30] [--size 480x270]
//
// Any time can be given in bars of the song with a b on the end (--times 45.5b,46b, --from 37b), from the song map
// among the film's texts (a JSON text with an offset and a bar length or bpm). Sheets and crops label each frame with
// its time and its bar.
//
// crops renders each time at full size and tiles the same region of each (W:H:X:Y), for checking hands, faces and
// poses at the size the film shows them. check draws every frame without reading any back, small, and lists each
// frame that throws with its time and bar, so a crash is found in seconds rather than partway through a render.
//
// Every command takes --size 960x540 to render smaller, and --define KEY=value,KEY2=value to set self.KEY in the
// page before the film loads, so one render can try a variant without editing the film. A value can hold commas. probe writes the film's
// own probe(t) for every step, for timing events to when their subject is in frame. video writes the next
// draft, film-v1.mp4, film-v2.mp4 and so on, and never overwrites one.
//
// video renders in chunks: the range is cut into --chunk seconds, each rendered by its own shoot process with a
// fresh Chrome, --jobs at a time, then joined and given the soundtrack in one pass, so there are no seams in the
// sound. One long Chrome session slows down and can crash partway through a film; short ones don't, and a chunk
// that fails is rendered again. --single renders the whole range in one session instead.
//
// The page loads the film's scripts and texts exactly as the player does, waits for the film's ready promise if it
// has one, then draws each requested time.
// Set CHROME to Chrome's path if it isn't in /Applications.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
let SIZE = null;
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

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

// --define KEY=value,KEY2=value as [key, value] pairs. It splits only at commas that start another KEY=, so a value
// can hold commas (a list, JSON), and a value keeps everything after its first =.
function defines(o) {
  if (!o.define) return [];
  return String(o.define).split(/,(?=[A-Za-z_$][\w$]*=)/).map(d => { const i = d.indexOf('='); return [d.slice(0, i), d.slice(i + 1)]; });
}

// The next free draft of a render, film-v3.mp4 after film-v1.mp4 and film-v2.mp4, so no draft is overwritten.
// A name that already ends in -vN is used as given.
function draft(file) {
  const { dir, name, ext } = path.parse(file);
  if (/-v\d+$/.test(name)) return file;
  const files = fs.existsSync(dir || '.') ? fs.readdirSync(dir || '.') : [];
  const vs = files.filter(f => f.startsWith(`${name}-v`) && f.endsWith(ext)).map(f => parseInt(f.slice(name.length + 2), 10));
  return path.join(dir, `${name}-v${Math.max(0, ...vs.filter(Number.isFinite)) + 1}${ext}`);
}

// The film's song map: the first of its texts that is JSON with an offset and a bar length (or bpm), or null.
function songMap(cfg, base) {
  for (const f of Object.values(cfg.film.texts || {})) {
    try {
      const j = JSON.parse(fs.readFileSync(path.join(base, f), 'utf8'));
      if (typeof j.offset === 'number' && (j.bar || j.bpm)) return { offset: j.offset, bar: j.bar || 240 / j.bpm };
    } catch {}
  }
  return null;
}
// a time in seconds, or in bars with a b on the end
function seconds(v, map) {
  const s = String(v).trim();
  if (!s.endsWith('b')) return Number(s);
  if (!map) throw new Error(`${s} is in bars, but the film has no song map among its texts`);
  return map.offset + Number(s.slice(0, -1)) * map.bar;
}
// a frame's label: its time, and its bar when there is a song map
const stamp = (t, map) => `${t.toFixed(2)}s${map ? `  bar ${((t - map.offset) / map.bar).toFixed(2)}` : ''}`;

async function open(configPath, defs) {
  const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8')), base = path.dirname(path.resolve(configPath));
  if (SIZE) [cfg.art.width, cfg.art.height] = SIZE;
  const W = cfg.art.width, H = cfg.art.height;
  const texts = Object.entries(cfg.film.texts || {}).map(([k, f]) => `const ${k} = ${JSON.stringify(fs.readFileSync(path.join(base, f), 'utf8'))};`).join('\n');
  const scripts = cfg.film.scripts.map(f => `<script src="${new URL('file://' + path.join(base, f)).href}"></script>`).join('\n');
  const html = `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;background:#000">
<script>${texts.replace(/<\/script/g, '<\\/script')}
${(defs || []).map(([k, v]) => `self.${k} = ${JSON.stringify(v)};`).join('\n')}</script>
${scripts}
<script>
  const cv = document.createElement('canvas'); cv.width = ${W}; cv.height = ${H}; document.body.appendChild(cv);
  const ctx = cv.getContext('2d');
  const film = ${cfg.film.global || 'Film'}.create({ makeCanvas: (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; },
    Path2D, width: ${W}, height: ${H} });
  window.shoot = (t, type) => { film.draw(ctx, t); return cv.toDataURL(type || 'image/png'); };
  window.probe = ts => ts.map(t => ({ t, ...(film.probe ? film.probe(t) : {}) }));
  // a film that loads models or textures first gives a ready promise, and nothing is drawn until it settles
  Promise.resolve(film.ready).then(() => { window.ready = true; }, e => { console.error(String(e && e.stack || e)); window.ready = true; });
</script></body></html>`;
  const pagePath = path.join(base, `.shoot-${process.pid}.html`);
  fs.writeFileSync(pagePath, html);
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: true,
    args: ['--allow-file-access-from-files', '--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl', '--hide-scrollbars'],
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning' || process.env.SHOOT_LOG) console.error('[page]', m.text()); });
  await page.setViewport({ width: W, height: H });
  await page.goto('file://' + pagePath);
  await page.waitForFunction('window.ready === true', { timeout: 120000 }).catch(() => {});
  if (errors.length) { console.error(errors.join('\n')); await browser.close(); process.exit(1); }
  const shoot = async (t, type) => {
    const url = await page.evaluate((t, type) => window.shoot(t, type), t, type);
    if (errors.length) throw new Error(errors.join('\n'));
    return Buffer.from(url.split(',')[1], 'base64');
  };
  const map = songMap(cfg, base);
  return { cfg, base, W, H, shoot, browser, page, pagePath, map, time: v => seconds(v, map) };
}

async function sheet(o) {
  const F = await open(o._[0], defines(o));
  const ts = String(o.times || '1').split(',').map(F.time), zoom = Number(o.zoom || 0.5);
  const cols = Number(o.cols || Math.min(3, ts.length)), rows = Math.ceil(ts.length / cols), pad = 6;
  const w = Math.round(F.W * zoom), h = Math.round(F.H * zoom);
  const out = createCanvas(cols * (w + pad) - pad, rows * (h + pad) - pad), g = out.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, out.width, out.height);
  for (let i = 0; i < ts.length; i++) {
    const a = Date.now(), img = await loadImage(await F.shoot(ts[i]));
    const x = (i % cols) * (w + pad), y = Math.floor(i / cols) * (h + pad);
    g.drawImage(img, x, y, w, h);
    label(g, stamp(ts[i], F.map), x, y);
    if (o.verbose) console.error(`${ts[i]}: ${Date.now() - a} ms`);
  }
  const file = o.out || path.join(F.base, 'sheet.png');
  fs.writeFileSync(file, out.toBuffer('image/png'));
  console.log(file);
  await shut(F);
}

function label(g, text, x, y) {
  g.font = '15px sans-serif';
  g.fillStyle = 'rgba(0,0,0,.65)';
  g.fillRect(x, y, g.measureText(text).width + 12, 22);
  g.fillStyle = '#fff';
  g.fillText(text, x + 6, y + 16);
}

// crops: the same region of each frame, at full size, tiled
async function crops(o) {
  const F = await open(o._[0], defines(o));
  const ts = String(o.times || '1').split(',').map(F.time);
  const [cw, ch, cx, cy] = String(o.crop || `${F.W}:${F.H}:0:0`).split(':').map(Number), zoom = Number(o.zoom || 1);
  const cols = Number(o.cols || Math.min(2, ts.length)), rows = Math.ceil(ts.length / cols), pad = 6;
  const w = Math.round(cw * zoom), h = Math.round(ch * zoom);
  const out = createCanvas(cols * (w + pad) - pad, rows * (h + pad) - pad), g = out.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, out.width, out.height);
  for (let i = 0; i < ts.length; i++) {
    const img = await loadImage(await F.shoot(ts[i]));
    const x = (i % cols) * (w + pad), y = Math.floor(i / cols) * (h + pad);
    g.drawImage(img, cx, cy, cw, ch, x, y, w, h);
    label(g, stamp(ts[i], F.map), x, y);
  }
  const file = o.out || path.join(F.base, 'crops.png');
  fs.writeFileSync(file, out.toBuffer('image/png'));
  console.log(file);
  await shut(F);
}

// check: draws every frame from --from to --to, small and without encoding, in fresh Chrome sessions of a few
// thousand frames, and lists every frame that throws. Exits non-zero if any did.
async function check(o) {
  if (!o.size) SIZE = [480, 270];
  const cfg = JSON.parse(fs.readFileSync(o._[0], 'utf8')), map = songMap(cfg, path.dirname(path.resolve(o._[0])));
  const fps = Number(o.fps || 30), from = seconds(o.from || 0, map), to = seconds(o.to || cfg.loop, map);
  const n = Math.round((to - from) * fps), per = 2400, bad = [], start = Date.now();
  for (let a = 0; a < n; a += per) {
    const F = await open(o._[0], defines(o));
    await F.page.evaluate(() => {
      window.tryDraw = ts => ts.map(t => { try { film.draw(ctx, t); return null; } catch (e) { return String((e && e.stack) || e).split('\n').filter(l => !l.includes('pptr:')).slice(0, 2).join(' | '); } });
    });
    for (let i = a; i < Math.min(n, a + per); i += 60) {
      const ts = [];
      for (let j = i; j < Math.min(n, a + per, i + 60); j++) ts.push(from + j / fps);
      const res = await F.page.evaluate(ts => window.tryDraw(ts), ts);
      res.forEach((e, j) => { if (e) bad.push([ts[j], e]); });
      const el = (Date.now() - start) / 1000, done = Math.min(n, i + 60);
      process.stderr.write(`\r${done}/${n} frames, ${el.toFixed(0)} s, ${(el / done * (n - done)).toFixed(0)} s left, ${bad.length} failed   `);
    }
    await shut(F);
  }
  process.stderr.write('\n');
  if (!bad.length) { console.log(`all ${n} frames drew`); return; }
  // one line per run of failing frames with the same error
  const runs = [];
  for (const [t, e] of bad) {
    const last = runs[runs.length - 1];
    if (last && last.e === e && t - last.b <= 1.5 / fps) last.b = t; else runs.push({ a: t, b: t, e });
  }
  for (const r of runs) console.log(`${stamp(r.a, map)}${r.b > r.a ? ` to ${r.b.toFixed(2)}s` : ''}: ${r.e}`);
  throw new Error(`${bad.length} of ${n} frames threw`);
}

async function still(o) {
  const F = await open(o._[0], defines(o));
  const file = o.out || path.join(F.base, 'still.png');
  fs.writeFileSync(file, await F.shoot(F.time(o.t || 0)));
  console.log(file);
  await shut(F);
}

// probe: the film's probe(t) for every step from --from to --to, written as JSON
async function probeCmd(o) {
  const F = await open(o._[0], defines(o));
  const from = F.time(o.from || 0), to = F.time(o.to || F.cfg.loop), step = Number(o.step || 0.05), out = [];
  for (let t0 = from; t0 < to; t0 += step * 200) {
    const ts = [];
    for (let t = t0; t < Math.min(to, t0 + step * 200); t += step) ts.push(+t.toFixed(4));
    out.push(...await F.page.evaluate(ts => window.probe(ts), ts));
  }
  const file = o.out || path.join(F.base, 'probe.json');
  fs.writeFileSync(file, JSON.stringify(out));
  console.log(file, out.length);
  await shut(F);
}

// Closes Chrome, and kills it if it hasn't gone in a few seconds; a close can hang once the page has done its work.
async function shut(F) {
  await Promise.race([F.browser.close().catch(() => {}), new Promise(r => setTimeout(r, 5000))]);
  try { F.browser.process()?.kill('SIGKILL'); } catch {}
  fs.rmSync(F.pagePath, { force: true });
}

// Renders the range in one Chrome session. A chunk's output (--part) is written exactly where it's asked for.
async function videoRange(o) {
  const F = await open(o._[0], defines(o));
  const fps = Number(o.fps || 30), from = F.time(o.from || 0), to = F.time(o.to || F.cfg.loop);
  const file = o.part ? o.out : draft(o.out || path.join(F.base, 'dist', 'film.mp4'));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const audio = !o.silent && F.cfg.audio ? path.join(F.base, F.cfg.audio.src) : null;
  const ff = ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', o.jpeg ? 'mjpeg' : 'png', '-i', '-'];
  if (audio) ff.push('-ss', String(from), '-t', String(to - from), '-i', audio, '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', '256k', '-shortest');
  ff.push('-c:v', 'libx264', '-preset', o.preset || 'slow', '-crf', String(o.crf || 14), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file);
  const proc = spawn('ffmpeg', ff, { stdio: ['pipe', 'inherit', 'inherit'] });
  const n = Math.round((to - from) * fps), start = Date.now();
  for (let i = 0; i < n; i++) {
    const buf = await F.shoot(from + i / fps, o.jpeg ? 'image/jpeg' : 'image/png');
    if (!proc.stdin.write(buf)) await new Promise(r => proc.stdin.once('drain', r));
    if (i % 30 === 0) {
      const el = (Date.now() - start) / 1000, eta = el / (i + 1) * (n - i - 1);
      process.stderr.write(`\r${i}/${n} frames, ${el.toFixed(0)} s, ${eta.toFixed(0)} s left   `);
    }
  }
  proc.stdin.end();
  const code = await new Promise(r => proc.on('close', r));
  process.stderr.write('\n');
  await shut(F);
  if (code !== 0) throw new Error(`ffmpeg exited with ${code}`);
  console.log(file);
}

// Renders the range in chunks, each in its own shoot process, then joins them and adds the soundtrack.
async function video(o) {
  if (o.single || o.part) return videoRange(o);
  const configPath = o._[0], cfg = JSON.parse(fs.readFileSync(configPath, 'utf8')), base = path.dirname(path.resolve(configPath));
  const map = songMap(cfg, base), fps = Number(o.fps || 30), from = seconds(o.from || 0, map), to = seconds(o.to || cfg.loop, map);
  const jobs = Math.max(1, Number(o.jobs || 2)), per = Math.max(1, Math.round(Number(o.chunk || 30) * fps));
  const file = draft(o.out || path.join(base, 'dist', 'film.mp4'));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // chunks are whole frames, so they join without a frame lost or doubled
  const n = Math.round((to - from) * fps), parts = [];
  for (let a = 0; a < n; a += per) parts.push([a, Math.min(n, a + per)]);
  const dir = fs.mkdtempSync(path.join(path.dirname(file), '.parts-')), partFile = i => path.join(dir, `part-${String(i).padStart(3, '0')}.mp4`);
  // each chunk gets every option this render was given, except its range, output and the chunking itself
  const passOn = Object.entries(o).filter(([k]) => !['_', 'from', 'to', 'out', 'chunk', 'jobs', 'single', 'silent'].includes(k))
    .flatMap(([k, v]) => (v === true ? [`--${k}`] : [`--${k}`, String(v)]));
  const done = parts.map(() => 0), start = Date.now();
  const report = () => {
    const f = done.reduce((s, v) => s + v, 0), el = (Date.now() - start) / 1000;
    process.stderr.write(`\r${f}/${n} frames, ${el.toFixed(0)} s, ${(f ? el / f * (n - f) : 0).toFixed(0)} s left   `);
  };
  function renderPart(i) {
    const [a, b] = parts[i], out = partFile(i);
    const argv = [__filename, configPath, 'video', '--part', '--silent', '--from', String(from + a / fps), '--to', String(from + b / fps), '--out', out, ...passOn];
    return new Promise((resolve, reject) => {
      const p = spawn(process.execPath, argv, { stdio: ['ignore', 'pipe', 'pipe'] });
      let log = '';
      p.stdout.on('data', d => { log += d; });
      p.stderr.on('data', d => {
        log += d;
        const m = [...String(d).matchAll(/(\d+)\/\d+ frames/g)].pop();
        if (m) { done[i] = Number(m[1]); report(); }
      });
      p.on('close', code => {
        if (code === 0 && fs.existsSync(out)) { done[i] = b - a; report(); resolve(out); return; }
        // a chunk that died leaves its page behind
        fs.rmSync(path.join(base, `.shoot-${p.pid}.html`), { force: true });
        reject(new Error(`chunk ${i} exited with ${code}\n${log.slice(-2000)}`));
      });
    });
  }
  let next = 0;
  async function worker() {
    while (next < parts.length) {
      const i = next++;
      for (let tries = 1; ; tries++) {
        try { await renderPart(i); break; } catch (e) {
          if (tries >= 3) throw e;
          done[i] = 0;
          process.stderr.write(`\nchunk ${i} failed, rendering it again\n`);
        }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(jobs, parts.length) }, worker));
  process.stderr.write('\n');
  const list = path.join(dir, 'list.txt');
  // ffmpeg reads the list's paths relative to the list, which sits beside the chunks
  fs.writeFileSync(list, parts.map((_, i) => `file '${path.basename(partFile(i))}'`).join('\n') + '\n');
  const audio = !o.silent && cfg.audio ? path.join(base, cfg.audio.src) : null;
  const ff = ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list];
  if (audio) ff.push('-ss', String(from), '-t', String(to - from), '-i', audio, '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', '256k', '-shortest');
  ff.push('-c:v', 'copy', '-movflags', '+faststart', file);
  const code = await new Promise(r => spawn('ffmpeg', ff, { stdio: ['ignore', 'inherit', 'inherit'] }).on('close', r));
  if (code !== 0) throw new Error(`ffmpeg couldn't join the chunks in ${dir}`);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(file);
}

const o = args(process.argv.slice(2));
SIZE = o.size ? String(o.size).split('x').map(Number) : null;
const cmd = o._.splice(1, 1)[0];
({ sheet, still, crops, check, video, probe: probeCmd }[cmd] || (() => { console.error('usage: shoot.js film.json sheet|still|crops|check|video|probe ...'); process.exit(2); }))(o)
  .then(() => process.exit(0), e => { console.error(e); process.exit(1); });
