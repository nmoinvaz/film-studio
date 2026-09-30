#!/usr/bin/env node
// shoot: renders a WebGL film in headless Chrome, since pix sheet and pix video draw with a 2D canvas.
//
//   shoot <film.json> sheet --times 3,20,40 [--cols 3] [--zoom 0.5] [--out sheet.png]
//   shoot <film.json> still --t 12.5 [--out still.png]
//   shoot <film.json> video [--from 0] [--to <loop>] [--fps 30] [--crf 14] [--preset slow] [--out film.mp4] [--silent]
//   shoot <film.json> probe [--from 0] [--to <loop>] [--step 0.05] [--out probe.json]
//
// Every command takes --size 960x540 to render smaller, and --define KEY=value,KEY2=value to set self.KEY in the
// page before the film loads, so one render can try a variant without editing the film. probe writes the film's
// own probe(t) for every step, for timing events to when their subject is in frame. video writes the next
// draft, film-v1.mp4, film-v2.mp4 and so on, and never overwrites one.
//
// The page loads the film's scripts and texts exactly as the player does, then draws each requested time.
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

// The next free draft of a render, film-v3.mp4 after film-v1.mp4 and film-v2.mp4, so no draft is overwritten.
// A name that already ends in -vN is used as given.
function draft(file) {
  const { dir, name, ext } = path.parse(file);
  if (/-v\d+$/.test(name)) return file;
  const files = fs.existsSync(dir || '.') ? fs.readdirSync(dir || '.') : [];
  const vs = files.filter(f => f.startsWith(`${name}-v`) && f.endsWith(ext)).map(f => parseInt(f.slice(name.length + 2), 10));
  return path.join(dir, `${name}-v${Math.max(0, ...vs.filter(Number.isFinite)) + 1}${ext}`);
}

async function open(configPath, defines) {
  const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8')), base = path.dirname(path.resolve(configPath));
  if (SIZE) [cfg.art.width, cfg.art.height] = SIZE;
  const W = cfg.art.width, H = cfg.art.height;
  const texts = Object.entries(cfg.film.texts || {}).map(([k, f]) => `const ${k} = ${JSON.stringify(fs.readFileSync(path.join(base, f), 'utf8'))};`).join('\n');
  const scripts = cfg.film.scripts.map(f => `<script src="${new URL('file://' + path.join(base, f)).href}"></script>`).join('\n');
  const html = `<!doctype html><html><body style="margin:0;background:#000">
<script>${texts.replace(/<\/script/g, '<\\/script')}
${(defines || []).map(d => { const [k, v] = d.split('='); return `self.${k} = ${JSON.stringify(v)};`; }).join('\n')}</script>
${scripts}
<script>
  const cv = document.createElement('canvas'); cv.width = ${W}; cv.height = ${H}; document.body.appendChild(cv);
  const ctx = cv.getContext('2d');
  const film = ${cfg.film.global || 'Film'}.create({ makeCanvas: (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; },
    Path2D, width: ${W}, height: ${H} });
  window.shoot = (t, type) => { film.draw(ctx, t); return cv.toDataURL(type || 'image/png'); };
  window.probe = ts => ts.map(t => ({ t, ...(film.probe ? film.probe(t) : {}) }));
  window.ready = true;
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
  return { cfg, base, W, H, shoot, browser, page, pagePath };
}

async function sheet(o) {
  const F = await open(o._[0], o.define ? String(o.define).split(',') : []);
  const ts = String(o.times || '1').split(',').map(Number), zoom = Number(o.zoom || 0.5);
  const cols = Number(o.cols || Math.min(3, ts.length)), rows = Math.ceil(ts.length / cols), pad = 6;
  const w = Math.round(F.W * zoom), h = Math.round(F.H * zoom);
  const out = createCanvas(cols * (w + pad) - pad, rows * (h + pad) - pad), g = out.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, out.width, out.height);
  for (let i = 0; i < ts.length; i++) {
    const a = Date.now(), img = await loadImage(await F.shoot(ts[i]));
    const x = (i % cols) * (w + pad), y = Math.floor(i / cols) * (h + pad);
    g.drawImage(img, x, y, w, h);
    g.fillStyle = 'rgba(0,0,0,.65)';
    g.fillRect(x, y, 84, 22);
    g.fillStyle = '#fff';
    g.font = '15px sans-serif';
    g.fillText(`${ts[i].toFixed(2)}s`, x + 6, y + 16);
    if (o.verbose) console.error(`${ts[i]}: ${Date.now() - a} ms`);
  }
  const file = o.out || path.join(F.base, 'sheet.png');
  fs.writeFileSync(file, out.toBuffer('image/png'));
  console.log(file);
  await F.browser.close();
  fs.rmSync(F.pagePath, { force: true });
}

async function still(o) {
  const F = await open(o._[0], o.define ? String(o.define).split(',') : []);
  const file = o.out || path.join(F.base, 'still.png');
  fs.writeFileSync(file, await F.shoot(Number(o.t || 0)));
  console.log(file);
  await F.browser.close();
  fs.rmSync(F.pagePath, { force: true });
}

// probe: the film's probe(t) for every step from --from to --to, written as JSON
async function probeCmd(o) {
  const F = await open(o._[0], o.define ? String(o.define).split(',') : []);
  const from = Number(o.from || 0), to = Number(o.to || F.cfg.loop), step = Number(o.step || 0.05), out = [];
  for (let t0 = from; t0 < to; t0 += step * 200) {
    const ts = [];
    for (let t = t0; t < Math.min(to, t0 + step * 200); t += step) ts.push(+t.toFixed(4));
    out.push(...await F.page.evaluate(ts => window.probe(ts), ts));
  }
  const file = o.out || path.join(F.base, 'probe.json');
  fs.writeFileSync(file, JSON.stringify(out));
  console.log(file, out.length);
  await F.browser.close();
  fs.rmSync(F.pagePath, { force: true });
}

async function video(o) {
  const F = await open(o._[0], o.define ? String(o.define).split(',') : []);
  const fps = Number(o.fps || 30), from = Number(o.from || 0), to = Number(o.to || F.cfg.loop);
  const file = draft(o.out || path.join(F.base, 'dist', 'film.mp4'));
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
  await new Promise(r => proc.on('close', r));
  process.stderr.write('\n');
  console.log(file);
  await F.browser.close();
  fs.rmSync(F.pagePath, { force: true });
}

const o = args(process.argv.slice(2));
SIZE = o.size ? String(o.size).split('x').map(Number) : null;
const cmd = o._.splice(1, 1)[0];
({ sheet, still, video, probe: probeCmd }[cmd] || (() => { console.error('usage: shoot.js film.json sheet|still|video|probe ...'); process.exit(2); }))(o)
  .catch(e => { console.error(e); process.exit(1); });
