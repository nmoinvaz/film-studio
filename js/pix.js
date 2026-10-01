#!/usr/bin/env node
// pix: render and check pixel films from the command line.
//
//   pix sheet  <film.json> [--times 0,4,8 | --every 2] [--zoom 2] [--cols 4] [--out sheet.png]
//   pix frames <film.json> [--fps 12] [--from 0] [--to <loop>] [--scale 1] [--out frames/]
//   pix cues   <film.json> [--out cues.json]          the film's cue list, for py/synth.py load_cues
//   pix check  <page.html> [--times 0,8] [--phone] [--out check/]
//   pix new    <dir> [--title "Name"] [--size 320x180] [--bpm 120] [--bars 8] [--style synthpop]
//   pix dev    <film.json> [--port 8080] [--score score.py]   rebuild and reload the browser on save
//   pix video  <film.json> [--out film.mp4] [--fps 30] [--scale 4] [--loops 1]   needs ffmpeg
//   pix svg    <logo.svg> [--height 24 | --width 96] [--color "#fff"] [--outline "#000"] [--out logo.png|.sprites]
//   pix audition <film.json> --tracks a.wav b.wav ...        same as player/audition.py
//
// sheet, frames, cues and video load the film's scripts in a sandbox, exactly as the player page does,
// and draw with @napi-rs/canvas. check opens a built page in headless Chrome (set CHROME to its path).
// video writes the next draft, film-v1.mp4, film-v2.mp4 and so on, and never overwrites one.
// dev, new and audition call the Python tools with $PYTHON (default python3).
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { spawn, spawnSync } = require('child_process');
const REPO = path.resolve(__dirname, '..');
const PYTHON = process.env.PYTHON || 'python3';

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
  const flags = ['--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required'];
  if (process.env.CI) flags.push('--no-sandbox');               // CI runners do not allow Chrome's sandbox
  const browser = await puppeteer.launch({ executablePath: chrome, headless: 'new', args: flags });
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

// ---------- new: a working film to start from ----------
async function newFilm(o) {
  let dir = path.resolve(o._[1]);
  if (fs.existsSync(dir) && fs.readdirSync(dir).length) throw new Error(`${dir} is not empty`);
  fs.mkdirSync(dir, { recursive: true });
  // relative links must agree with the file system even when a parent is a symlink (such as /tmp)
  dir = fs.realpathSync(dir);
  const repo = fs.realpathSync(REPO);
  const [W, H] = String(o.size || '320x180').split('x').map(Number), bpm = Number(o.bpm || 120), bars = Number(o.bars || 8);
  const loop = +(bars * 4 * 60 / bpm).toFixed(4), title = o.title || path.basename(dir), js = path.relative(dir, path.join(repo, 'js'));
  const lib = ['pixelkit', 'scenery', 'timeline', 'transitions', 'particles', 'level'].map(n => `${js}/${n}.js`);
  fs.writeFileSync(path.join(dir, 'film.json'), JSON.stringify({
    title, credit: 'made with the movie-studio tools', alt: `${title}: a looping pixel-art film.`, art: { width: W, height: H }, loop,
    film: { global: 'Film', scripts: [...lib, 'film.js'], texts: { SPRITES: 'sprites.sprites' } },
    audio: { src: 'score.flac', embed: true }, sections: [{ name: 'Intro', from: 0, to: loop / 2, color: '#ff944d' }, { name: 'Outro', from: loop / 2, to: loop, color: '#9c3a5a' }],
    cells: Math.min(24, Math.round(loop)), poster: loop / 2, accent: '#ff7e29', out: 'dist/index.html',
  }, null, 2) + '\n');
  fs.writeFileSync(path.join(dir, 'sprites.sprites'), `palette
  K #140d0b
  O #ff7e29
  W #fff3eb
  G #ffc217

sprite walk1
  ..KKKK..
  .KOOOOK.
  KOWKOWKK
  KOOOOOOK
  .KOOOOK.
  .KGKKGK.
  KGK..KGK
  KK....KK

sprite walk2
  ..KKKK..
  .KOOOOK.
  KOWKOWKK
  KOOOOOOK
  .KOOOOK.
  ..KGGK..
  ..KGGK..
  ..KKKK..
`);
  fs.writeFileSync(path.join(dir, 'film.js'), `// ${title}: ${bars} bars at ${bpm} BPM (${loop} s). draw(ctx, t) must be a pure function of t.
const Film = (function () {
  'use strict';
  const PK = PixelKit;
  const T = Timeline.create({ bpm: ${bpm}, bars: ${bars} });
  const P = PK.palette({ ink: '#140d0b', night: '#1c0f24', dusk: '#4a1f45', rose: '#6e2a52', coral: '#c94f4f', tang: '#ff7e29',
    gold: '#ffc217', lemon: '#fff0b0', cream: '#ffdac2', ground: '#734526', grass: '#a3a352' });
  T.cue('title', T.at(1));                         // the score plays a chime here (see score.py)

  function create(env) {
    const W = env.width, H = env.height, scr = PK.screen(W, H, P.ink);
    const sky = PK.gradient(W, H, [[0, P.night], [H * 0.35, P.dusk], [H * 0.6, P.rose], [H * 0.75, P.coral], [H * 0.85, P.tang]]);
    const hills = Scenery.ridge(W * 2, H, { base: H * 0.82, amp: H * 0.08, scale: 40, body: P.rose, rim: P.coral, seed: 2 });
    const sprites = PK.spriteSet(SPRITES);
    const sparkles = Particles.sparkle({ x: 0, y: 0, w: W, h: H * 0.4, rate: 8, colors: [P.cream, P.lemon], loop: T.loop });
    function draw(ctx, t) {
      t = T.wrap(t);
      const fb = scr.fb;
      fb.d.set(sky.d);
      sparkles.draw(fb, t);
      Scenery.retroSun(fb, W * 0.7, H * 0.55, H * 0.14, t, [P.lemon, P.gold, P.tang]);
      PK.blitWrap(fb, hills, t * 10, 0);
      PK.rect(fb, 0, H * 0.86, W, H, P.ground);
      PK.rect(fb, 0, H * 0.86, W, 1, P.grass);
      const x = -10 + (t / T.loop) * (W + 20), frame = T.tick(t, 0.5) % 2 ? sprites.walk1 : sprites.walk2;
      PK.blit(fb, frame, x, H * 0.86 - 8 - Math.round(2 * T.pulse(t, 10)));
      const n = Math.floor((t - T.at(1)) / (T.beat / 4)) + 1;
      if (n > 0) PK.text(fb, ${JSON.stringify(title.toUpperCase().slice(0, 16))}, 12, 12, P.cream, { scale: 2, shadow: P.ink, max: n });
      scr.present(ctx);
    }
    return { draw, cues: () => T.exportCues() };
  }
  return { create };
})();
`);
  const style = o.style || 'synthpop';
  fs.writeFileSync(path.join(dir, 'score.py'), `#!/usr/bin/env python3
"""Score for ${title}: ${bars} bars at ${bpm} BPM, from the '${style}' starting point. Change the chords, the
style, or write your own parts on song buses. Reads cues.json (from \`pix cues\`) for sound effects."""
import os
import sys

HERE = os.path.dirname(os.path.realpath(__file__))
sys.path.insert(0, os.path.join(HERE, ${JSON.stringify(path.relative(dir, path.join(repo, 'py')))}))
import synth as S  # noqa: E402
from styles import STYLES, auto_melody, progression  # noqa: E402

song = S.Song(${bpm}, ${bars}, seed_=1)
chart = progression('${style === 'lofi' ? 'Fmaj7 Em7 Dm7 Cmaj7' : 'Am F C G'}', ${bars})
stems = STYLES['${style}'](song, chart, melody=auto_melody(chart, seed=1))
cues = os.path.join(HERE, 'cues.json')
for c in (S.load_cues(cues) if os.path.exists(cues) else []):
    if c['name'] == 'title':
        for k, m in enumerate([81, 84, 88]):
            song.place('fx', S.glock(m, 0.7), c['t'] + k * song.step, gain=0.25)
if 'fx' in song.buses:
    stems.append(('fx', 1.0))
mix = song.master(stems, rms_db=-21)
wav = song.write(mix, os.path.join(HERE, 'score.wav'))
print(S.encode(wav, 'flac'))
`);
  console.log(`${dir}: film.js, film.json, sprites.sprites, score.py
next:
  node ${path.relative(process.cwd(), path.join(REPO, 'js/pix.js'))} cues ${path.relative(process.cwd(), dir)}/film.json --out ${path.relative(process.cwd(), dir)}/cues.json
  ${PYTHON} ${path.relative(process.cwd(), dir)}/score.py
  node ${path.relative(process.cwd(), path.join(REPO, 'js/pix.js'))} dev ${path.relative(process.cwd(), dir)}/film.json --score ${path.relative(process.cwd(), dir)}/score.py`);
}

// ---------- dev: rebuild on save and reload the browser ----------
async function dev(o) {
  const http = require('http'), os = require('os');
  const cfgPath = path.resolve(o._[1]), base = path.dirname(cfgPath);
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pix-dev-')), out = path.join(outDir, 'index.html');
  const score = o.score ? path.resolve(o.score) : null, port = Number(o.port || 8080);
  const clients = new Set();
  const run = (cmd, argv) => { const r = spawnSync(cmd, argv, { encoding: 'utf8' }); if (r.status) console.log((r.stderr || r.stdout).trim()); return !r.status; };
  function rebuild(why) {
    const t0 = Date.now();
    if (score && why !== 'page') {
      try { fs.writeFileSync(path.join(base, 'cues.json'), JSON.stringify(loadFilm(cfgPath).film.cues?.() || [], null, 1) + '\n'); } catch (e) { console.log('cues:', e.message); }
      if (!run(PYTHON, [score])) return;
    }
    if (!run(PYTHON, [path.join(REPO, 'player/build.py'), cfgPath, '--out', out])) return;
    const html = fs.readFileSync(out, 'utf8').replace('</body>', "<script>new EventSource('/__events').onmessage = () => location.reload();</script>\n</body>");
    fs.writeFileSync(out, html);
    for (const c of clients) c.write('data: reload\n\n');
    console.log(`rebuilt (${why}) in ${Date.now() - t0} ms`);
  }
  const watchList = () => {
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    const files = [cfgPath, ...cfg.film.scripts.map(f => path.join(base, f)), ...Object.values(cfg.film.texts || {}).map(f => path.join(base, f))];
    if (cfg.audio) files.push(path.join(base, cfg.audio.src));
    if (score) files.push(score);
    return files;
  };
  rebuild('start');
  for (const f of watchList()) fs.watchFile(f, { interval: 300 }, (cur, prev) => {
    if (cur.mtimeMs === prev.mtimeMs) return;
    const audio = f.endsWith('.flac') || f.endsWith('.wav') || f.endsWith('.mp4');
    rebuild(audio ? 'page' : f === score ? 'score' : path.basename(f));
  });
  http.createServer((req, res) => {
    if (req.url === '/__events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    const file = path.join(outDir, req.url === '/' ? 'index.html' : decodeURIComponent(req.url.split('?')[0]));
    if (!file.startsWith(outDir) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': file.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  }).listen(port, () => console.log(`http://localhost:${port}  (watching ${watchList().length} files; Ctrl-C to stop)`));
  await new Promise(() => {});
}

// ---------- video: an MP4 with the soundtrack, through ffmpeg ----------
async function video(o) {
  if (spawnSync('ffmpeg', ['-version']).error) throw new Error('pix video needs ffmpeg on the PATH (for example: brew install ffmpeg)');
  const { cfg, film, W, H, createCanvas } = loadFilm(o._[1]);
  const base = path.dirname(path.resolve(o._[1]));
  const fps = Number(o.fps || 30), S = Number(o.scale || 4), loops = Number(o.loops || 1), out = draft(o.out || 'film.mp4');
  const audio = cfg.audio && !o.silent ? path.join(base, cfg.audio.src) : null;
  const argv = ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(fps), '-i', '-'];
  if (audio) argv.push('-stream_loop', String(loops - 1), '-i', audio);
  argv.push('-vf', `scale=${W * S}:${H * S}:flags=neighbor`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', '-preset', 'medium');
  if (audio) argv.push('-c:a', 'aac', '-b:a', '192k', '-shortest');
  argv.push('-movflags', '+faststart', out);
  const ff = spawn('ffmpeg', argv, { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => ff.on('close', code => (code ? rej(new Error(`ffmpeg exited with ${code}`)) : res())));
  const canvas = createCanvas(W, H), g = canvas.getContext('2d'), n = Math.round(cfg.loop * loops * fps);
  for (let i = 0; i < n; i++) {
    film.draw(g, (i / fps) % cfg.loop);
    const buf = Buffer.from(g.getImageData(0, 0, W, H).data.buffer);
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
  }
  ff.stdin.end();
  await done;
  console.log(`${out}: ${n} frames at ${fps} fps, ${W * S}x${H * S}${audio ? ', with soundtrack' : ''}`);
}

// ---------- svg: a logo or icon as crisp pixels ----------
async function svg(o) {
  const { createCanvas, Path2D } = require('@napi-rs/canvas');
  const PK = require('./pixelkit.js');
  const markup = fs.readFileSync(o._[1], 'utf8');
  if (/<(rect|circle|ellipse|polygon|polyline|line)\b/.test(markup)) console.log('note: only <path> elements are drawn');
  if (/<path\b[^>]*transform=/.test(markup)) console.log('note: path transforms are ignored');
  const vb = (markup.match(/viewBox="([^"]+)"/) || [])[1];
  let [x0, y0, vw, vh] = vb ? vb.split(/[\s,]+/).map(Number) : [0, 0, parseFloat(markup.match(/width="([\d.]+)/)[1]), parseFloat(markup.match(/height="([\d.]+)/)[1])];
  const scale = o.height ? Number(o.height) / vh : o.width ? Number(o.width) / vw : 1;
  const L = PK.fromPaths({ makeCanvas: createCanvas, Path2D }, PK.svgPaths(markup), { scale, x0, y0, width: vw, height: vh,
    color: o.color ? PK.pack(o.color) : null, outline: o.outline ? PK.pack(o.outline) : null });
  const out = o.out || o._[1].replace(/\.svg$/i, '.png');
  if (out.endsWith('.sprites')) {
    const keys = {}, letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
    const rows = [];
    for (let y = 0; y < L.h; y++) {
      let r = '';
      for (let x = 0; x < L.w; x++) {
        const c = L.d[y * L.w + x];
        if (!c) { r += '.'; continue; }
        if (!(c in keys)) keys[c] = letters[Object.keys(keys).length];
        r += keys[c];
      }
      rows.push(r);
    }
    const hex = c => '#' + PK.unpack(Number(c)).map(v => v.toString(16).padStart(2, '0')).join('');
    fs.writeFileSync(out, 'palette\n' + Object.entries(keys).map(([c, k]) => `  ${k} ${hex(c)}`).join('\n') + `\n\nsprite ${o.name || 'logo'}\n` + rows.map(r => '  ' + r).join('\n') + '\n');
  } else {
    const c = createCanvas(L.w, L.h), g = c.getContext('2d'), img = g.createImageData(L.w, L.h);
    new Uint32Array(img.data.buffer).set(L.d);
    g.putImageData(img, 0, 0);
    fs.writeFileSync(out, c.toBuffer('image/png'));
  }
  console.log(`${out}: ${L.w}x${L.h}`);
}

async function audition(o) {
  const r = spawnSync(PYTHON, [path.join(REPO, 'player/audition.py'), ...process.argv.slice(3)], { stdio: 'inherit' });
  process.exitCode = r.status || 0;
}

const o = args(process.argv.slice(2));
const cmds = { sheet, frames, cues, check, new: newFilm, dev, video, svg, audition };
if (!cmds[o._[0]] || !o._[1]) {
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 18).map(l => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(o._[0] ? 1 : 0);
}
cmds[o._[0]](o).catch(e => { console.error(e.stack || e); process.exit(1); });
