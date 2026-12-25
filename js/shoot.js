#!/usr/bin/env node
// shoot: renders a WebGL film in headless Chrome, since pix sheet and pix video draw with a 2D canvas.
//
//   shoot <film.json> sheet --times 3,20,40 [--cols 3] [--zoom 0.5] [--out sheet.png]
//   shoot <film.json> still --t 12.5 [--out still.png]
//   shoot <film.json> video [--from 0] [--to <loop>] [--fps 30] [--crf 14] [--preset slow] [--out film.mp4] [--silent]
//                           [--chunk 30] [--jobs 2] [--hosts macmini-m5-pro:3,macbook-air-m3] [--single]
//                           [--reuse film-v3.mp4 --only 147b-151b,186b-188b]
//   shoot <film.json> probe [--from 0] [--to <loop>] [--step 0.05] [--out probe.json]
//   shoot <film.json> crops --times 3,20,40 --crop 760:380:420:320 [--cols 2] [--zoom 1] [--out crops.png]
//   shoot <film.json> crops --at 45.5b:0.5:0.4:600,46b:0.3:0.6:400 [--cols 2] [--out crops.png]
//   shoot <film.json> check [--from 0] [--to <loop>] [--fps 30] [--size 480x270]
//   shoot <film.json> pops [--from 0] [--to <loop>] [--fps 24] [--size 480x270]
//   shoot <film.json> moves [--from 0] [--to <loop>] [--fps 30] [--flex 32] [--back 42] [--aside 20] [--jolt 3]
//   shoot <film.json> bodies [--from 0] [--to <loop>] [--fps 10, or 20 and up for landings and leaps too] [--by 5] [--out bodies.png] [--worst 8]
//
// Any time can be given in bars of the song with a b on the end (--times 45.5b,46b, --from 37b), from the song map
// among the film's texts (a JSON text with an offset and a bar length or bpm). Sheets and crops label each frame with
// its time and its bar, unless given --label off.
//
// crops renders each time at full size and tiles the same region of each (W:H:X:Y), for checking hands, faces and
// poses at the size the film shows them. With --at each time has a region of its own, 16:9: its middle as shares of the
// frame and its width in px. check draws every frame without reading any back, small, and lists each
// frame that throws with its time and bar, so a crash is found in seconds rather than partway through a render.
//
// pops draws every frame small and lists those that change far more than the frames beside them, such as a figure
// that jumps or a thing that flies through the lens. A film that returns cuts and hits beside its draw, in seconds (as
// Timeline.reel gives them), has its cuts left out and its planned hits marked.
//
// moves reads the film's probe(t) for every frame and draws nothing. It lists each wrist bent too far and each place
// where the figure's speed jumps from one frame to the next. probe returns shot, any value that changes at each cut;
// wrists, { l, r } with flex and aside in degrees as Reach.bent gives them; and at, { hips, head, ... } as [x, y, z] in
// meters. Any of them can be left out, and other names than l and r do.
//
// bodies reads every rigged figure the film draws, with nothing asked of the film, and lists each joint bent further than
// a person's goes, by more than --by degrees: a head turned over the back, a finger folded backward, a knee bent sideways, a
// wrung wrist or a bone pulled long. The ranges are Body.RANGE in body.js. With --out it draws the worst moments, each
// frame beside its broken figure as sticks. It draws no pictures otherwise, so a 3-minute film takes a minute or two.
//
// sheet, crops, check, pops, moves and bodies take --jobs 3 to share the frames out between that many Chrome sessions at once,
// and --hosts as video does, to share them with other Macs too.
//
// Every command takes --size 960x540 to render smaller, and --define KEY=value,KEY2=value to set self.KEY in the
// page before the film loads, so one render can try a variant without editing the film. A value can hold commas, and
// --define can be given more than once.
// A film laid out in pixels of one size, whatever width it is given, says "fixed": true beside its art's width and
// height. It then draws at that size and is shrunk to --size, where it would otherwise show its top left corner. probe writes the film's
// own probe(t) for every step, for timing events to when their subject is in frame. video writes the next
// draft, film-v1.mp4, film-v2.mp4 and so on, and never overwrites one.
//
// video renders in chunks: the range is cut into --chunk seconds, each rendered by its own shoot process with a
// fresh Chrome, --jobs at a time, then joined and given the soundtrack in one pass, so there are no seams in the
// sound. One long Chrome session slows down and can crash partway through a film; short ones don't, and a chunk
// that fails is rendered again. --single renders the whole range in one session instead.
//
// --hosts shares the chunks with other Macs over ssh, as many at once on each as the number after its name (1 without
// one), beside the --jobs here (--jobs 0 for none). Each host needs node and ffmpeg on its login shell's path and
// Chrome. Before the first chunk it gets a copy of shoot.js's folder, the film's folder and any other folder of the
// film's scripts, under ~/.cache/shoot-hosts on the same paths, without renders, studies or git. Its chunks come back
// here and join with the rest.
//
// --reuse takes an earlier render of the same range with the same --fps, --chunk and size, and --only the times that
// changed since it. Only the chunks that touch those times are rendered; the rest are copied from the earlier video as
// they are, without encoding them again. A chunk is copied only where the earlier video has a keyframe on its first
// frame, as every chunk shoot encodes does, and comes out with all its frames; any other chunk is rendered. The chunks
// left to render are split among the jobs. A one-chunk fix takes about 3 minutes where a whole film takes 20.
//
// The page loads the film's scripts and texts exactly as the player does, waits for the film's ready promise if it
// has one, then draws each requested time.
// With oidnDenoise on the path, the page can denoise a path-traced frame through window.oidnDenoise (js/oidn.js).
// sheet, still, crops and check use chrome-headless-shell when puppeteer's cache holds one (npx @puppeteer/browsers
// install chrome-headless-shell@stable --path ~/.cache/puppeteer). It starts faster and takes half the memory, but a
// few pixels come out a shade different, so the rest use Chrome.
// Set CHROME to a browser's path to use it for everything, or if Chrome isn't in /Applications.
'use strict';
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const oidn = require('./oidn');
let SIZE = null;
let browserPath = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

// The newest chrome-headless-shell in puppeteer's cache, or null.
function headlessShell() {
  const cache = process.env.PUPPETEER_CACHE_DIR || path.join(os.homedir(), '.cache', 'puppeteer');
  const folders = dir => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => path.join(dir, d.name)) : []);
  const version = dir => path.basename(dir).split('-').pop();
  return folders(path.join(cache, 'chrome-headless-shell')).sort((a, b) => version(b).localeCompare(version(a), 'en', { numeric: true }))
    .flatMap(folders).map(dir => path.join(dir, 'chrome-headless-shell')).find(f => fs.existsSync(f)) || null;
}

function args(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2), next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) out[k] = true;
      else { out[k] = k === 'define' && out[k] ? `${out[k]},${next}` : next; i++; }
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

// a film's json and its folder. Its soundtrack is given as a path or as { src }
function film(file) {
  const cfg = JSON.parse(fs.readFileSync(file, 'utf8')), base = path.dirname(path.resolve(file));
  if (typeof cfg.audio === 'string') cfg.audio = { src: cfg.audio };
  return { cfg, base };
}

// what a command needs to know of the film before any Chrome is open
function config(o) {
  const { cfg, base } = film(o._[0]), map = songMap(cfg, base);
  const [W, H] = SIZE || [cfg.art.width, cfg.art.height];
  return { cfg, base, map, W, H, time: v => seconds(v, map) };
}

// Hands a list out to --jobs Chrome sessions, each taking the next one left. With fresh, every item gets a new session.
async function share(o, list, work, fresh = false) {
  const jobs = Math.min(Math.max(1, Math.floor(Number(o.jobs) || 1)), list.length);
  let next = 0;
  async function worker() {
    let F = null;
    try {
      while (next < list.length) {
        const i = next++;
        if (F && fresh) { await shut(F); F = null; }
        if (!F) F = await open(o._[0], defines(o));
        await work(F, list[i], i);
      }
    } finally { if (F) await shut(F); }
  }
  await Promise.all(Array.from({ length: jobs }, worker));
}

const pages = new Set();
process.on('exit', () => pages.forEach(p => fs.rmSync(p, { force: true })));
let opened = 0;
// A server on this machine that the page's workers post frames to. A frame returned through puppeteer instead is
// base64 inside a message, slow at both ends.
async function inbox() {
  const got = new Map();
  const server = http.createServer((req, res) => {
    const parts = [];
    req.on('data', d => parts.push(d));
    req.on('end', () => { got.set(req.url, Buffer.concat(parts)); res.writeHead(200, { 'Access-Control-Allow-Origin': '*' }); res.end(); });
  });
  await new Promise((ok, no) => { server.once('error', no); server.listen(0, '127.0.0.1', ok); });
  return { url: `http://127.0.0.1:${server.address().port}`, take: id => { const b = got.get(id); got.delete(id); return b; } };
}

async function open(configPath, defs) {
  const { cfg, base } = film(configPath);
  const own = [cfg.art.width, cfg.art.height];
  if (SIZE) [cfg.art.width, cfg.art.height] = SIZE;
  const W = cfg.art.width, H = cfg.art.height, [FW, FH] = cfg.art.fixed ? own : [W, H];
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
    Path2D, width: ${FW}, height: ${FH} });
${FW === W && FH === H ? '' : `  // a film of a fixed size draws on a canvas of its own, shrunk onto the page's
  { const full = document.createElement('canvas'); full.width = ${FW}; full.height = ${FH};
    const g = full.getContext('2d'), draw = film.draw.bind(film), shrink = c => { c.imageSmoothingQuality = 'high'; c.drawImage(full, 0, 0, ${W}, ${H}); };
    film.draw = (c, t) => { const r = draw(g, t); return r && r.then ? r.then(() => shrink(c)) : shrink(c); }; }
`}  // draw may return a promise, for a frame built over many passes, such as a path-traced one
  window.shoot = async (t, type) => { await film.draw(ctx, t); return cv.toDataURL(type || 'image/png'); };
  // the same picture, posted to a url by a worker while the next frame draws: packed as type, or raw RGBA without one
  // the body is a Blob, since Chrome takes 25 times as long to post a typed array
  const PACKER = 'onmessage = async e => { const { bmp, type, id, url } = e.data; try { const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext("2d"); g.drawImage(bmp, 0, 0); bmp.close(); const body = new Blob([type ? await c.convertToBlob({ type }) : g.getImageData(0, 0, c.width, c.height).data]); await fetch(url, { method: "POST", body }); postMessage({ id }); } catch (err) { postMessage({ id, error: String(err) }); } }';
  const packers = [], waiting = new Map(); let turn = Promise.resolve(), asked = 0;
  window.shootAhead = (t, type, url) => {
    if (!packers.length) for (let i = 0; i < 2; i++) { const w = new Worker(URL.createObjectURL(new Blob([PACKER]))); w.onmessage = e => { const { id, error } = e.data, [ok, no] = waiting.get(id); waiting.delete(id); if (error) no(new Error(error)); else ok(); }; packers.push(w); }
    const drawn = turn.then(async () => { await film.draw(ctx, t); return createImageBitmap(cv); });
    turn = drawn.catch(() => {});
    return drawn.then(bmp => new Promise((ok, no) => { const id = asked++; waiting.set(id, [ok, no]); packers[id % packers.length].postMessage({ bmp, type, id, url }, [bmp]); }));
  };
  window.probe = ts => ts.map(t => ({ t, ...(film.probe ? film.probe(t) : {}) }));
  // a film that loads models or textures first gives a ready promise, and nothing is drawn until it settles
  Promise.resolve(film.ready).then(() => { window.ready = true; }, e => { console.error(String(e && e.stack || e)); window.ready = true; });
</script></body></html>`;
  const pagePath = path.join(base, `.shoot-${process.pid}${opened ? `-${opened}` : ''}.html`);
  opened++;
  pages.add(pagePath);
  fs.writeFileSync(pagePath, html);
  const browser = await puppeteer.launch({
    executablePath: browserPath, headless: true,
    // a path-traced frame can take minutes, past puppeteer's default of three
    protocolTimeout: 2 * 3600 * 1000,
    args: ['--allow-file-access-from-files', '--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl', '--hide-scrollbars',
      '--mute-audio', '--disable-speech-api', '--disable-speech-synthesis-api'],
  });
  const page = await browser.newPage();
  // With Open Image Denoise installed, the page gets window.oidnDenoise(w, h, color, albedo, normal): each image is
  // linear RGB floats in base64, and the promise gives the denoised colour the same way.
  if (oidn.available()) {
    const f32 = b => (b ? new Float32Array(new Uint8Array(Buffer.from(b, 'base64')).buffer) : null);
    await page.exposeFunction('oidnDenoise', async (width, height, color, albedo, normal) => {
      const out = await oidn.denoise({ width, height, color: f32(color), albedo: f32(albedo), normal: f32(normal) });
      return Buffer.from(out.buffer, out.byteOffset, out.byteLength).toString('base64');
    });
  }
  const errors = [];
  const threw = new Promise(done => page.on('pageerror', e => { errors.push(String(e)); done(); }));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warn' || process.env.SHOOT_LOG) console.error('[page]', m.text()); });
  await page.setViewport({ width: W, height: H });
  await page.goto('file://' + pagePath);
  await Promise.race([page.waitForFunction('window.ready === true', { timeout: 120000 }).catch(() => {}), threw]);
  if (errors.length) { console.error(errors.join('\n')); await browser.close(); fs.rmSync(pagePath, { force: true }); process.exit(1); }
  const shoot = async (t, type) => {
    const url = await page.evaluate((t, type) => window.shoot(t, type), t, type);
    if (errors.length) throw new Error(errors.join('\n'));
    return Buffer.from(url.split(',')[1], 'base64');
  };
  let box = null, asked = 0;
  const shootAhead = async (t, type) => {
    box ||= inbox();
    const { url, take } = await box, id = `/${asked++}`;
    await page.evaluate((t, type, url) => window.shootAhead(t, type, url), t, type, url + id);
    if (errors.length) throw new Error(errors.join('\n'));
    return take(id);
  };
  const map = songMap(cfg, base);
  return { cfg, base, W, H, shoot, shootAhead, browser, page, pagePath, map, time: v => seconds(v, map) };
}

async function sheet(o) {
  const C = config(o), ts = String(o.times || '1').split(',').map(C.time), zoom = Number(o.zoom || 0.5);
  if (o.cells) return cellColumn(o, C);
  await tile(o, C, ts.map(t => ({ t, from: [0, 0, C.W, C.H] })), Math.round(C.W * zoom), Math.round(C.H * zoom), Number(o.cols || Math.min(3, ts.length)), 'sheet.png');
}

// draws a region of each frame into a grid of tiles w by h, labelled, and writes it
async function tile(o, C, cells, w, h, cols, name) {
  const rows = Math.ceil(cells.length / cols), pad = 6, out = createCanvas(cols * (w + pad) - pad, rows * (h + pad) - pad), g = out.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, out.width, out.height);
  const place = (img, i, from) => {
    const x = (i % cols) * (w + pad), y = Math.floor(i / cols) * (h + pad);
    g.drawImage(img, ...from, x, y, w, h);
    if (o.label !== 'off') label(g, stamp(cells[i].t, C.map), x, y);
  };
  if (o.hosts) await tileOnHosts(o, C, cells, w, h, place);
  else await share(o, cells, async (F, { t, from }, i) => {
    const a = Date.now();
    place(await loadImage(await F.shoot(t)), i, from);
    if (o.verbose) console.error(`${t}: ${Date.now() - a} ms`);
  });
  const file = o.out || path.join(C.base, name);
  fs.writeFileSync(file, out.toBuffer('image/png'));
  console.log(file);
}

// Shares a tile's cells out between the hosts and here, by how many jobs each runs, and places what each sends back.
async function tileOnHosts(o, C, cells, w, h, place) {
  const shares = crew(o).map(m => ({ ...m, mine: [] })), slots = shares.flatMap(s => Array(s.jobs).fill(s));
  cells.forEach((c, i) => slots[i % slots.length].mine.push(i));
  const used = shares.filter(s => s.mine.length), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shoot-tile-'));
  await Promise.all(used.filter(s => s.host).map(s => readyHost(s.host, C.cfg, C.base)));
  await Promise.all(used.map(async ({ host, jobs, mine }, k) => {
    const out = path.join(dir, `${k}.png`), there = host && `/tmp/shoot-parts/${path.basename(dir)}-${k}.png`;
    await shootOn(host, o._[0], ['sheet', '--cells', JSON.stringify({ w, h, list: mine.map(i => cells[i]) }), '--jobs', String(jobs), '--out', there || out, ...others(o, ['times', 'at', 'crop', 'cols', 'zoom', 'label'])]);
    if (host) await fetchFrom(host, there, out);
    const img = await loadImage(out);
    mine.forEach((i, j) => place(img, i, [0, j * h, w, h]));
  }));
  fs.rmSync(dir, { recursive: true, force: true });
}

// A host's share of a tile: its cells one under another, without labels or gaps.
async function cellColumn(o, C) {
  const { w, h, list } = JSON.parse(o.cells), out = createCanvas(w, h * list.length), g = out.getContext('2d');
  await share(o, list, async (F, { t, from }, i) => g.drawImage(await loadImage(await F.shoot(t)), ...from, 0, i * h, w, h));
  fs.writeFileSync(o.out, out.toBuffer('image/png'));
}

function label(g, text, x, y) {
  g.font = '15px sans-serif';
  g.fillStyle = 'rgba(0,0,0,.65)';
  g.fillRect(x, y, g.measureText(text).width + 12, 22);
  g.fillStyle = '#fff';
  g.fillText(text, x + 6, y + 16);
}

// crops: a region of each frame at full size, tiled: the same one of each, or with --at one for each time
async function crops(o) {
  const C = config(o);
  if (o.at) {
    const list = String(o.at).split(',').map(a => a.split(':')), cols = Number(o.cols || Math.min(2, list.length)), w = Math.floor(1980 / cols);
    const hold = (v, max) => Math.round(Math.min(Math.max(0, v), max));
    const cells = list.map(([t, cx = 0.5, cy = 0.5, width = C.W]) => {
      const cw = Math.min(Number(width), C.W, C.H * 16 / 9), ch = cw * 9 / 16;
      return { t: C.time(t), from: [hold(cx * C.W - cw / 2, C.W - cw), hold(cy * C.H - ch / 2, C.H - ch), cw, ch] };
    });
    return tile(o, C, cells, w, Math.round(w * 9 / 16), cols, 'crops.png');
  }
  const ts = String(o.times || '1').split(',').map(C.time);
  const [cw, ch, cx, cy] = String(o.crop || `${C.W}:${C.H}:0:0`).split(':').map(Number), zoom = Number(o.zoom || 1);
  return tile(o, C, ts.map(t => ({ t, from: [cx, cy, cw, ch] })), Math.round(cw * zoom), Math.round(ch * zoom), Number(o.cols || Math.min(2, ts.length)), 'crops.png');
}

// check, pops, moves or bodies over the hosts and here: each takes a run of the frames for every job it has, and what they
// print comes out in the film's order.
async function onHosts(o, name, fps) {
  const C = config(o), from = C.time(o.from || 0), to = C.time(o.to || C.cfg.loop), n = Math.round((to - from) * fps), team = crew(o), all = team.reduce((s, m) => s + m.jobs, 0);
  await Promise.all(team.filter(m => m.host).map(m => readyHost(m.host, C.cfg, C.base)));
  let a = 0, i = 0;
  const parts = team.map(m => { i += m.jobs; const b = Math.round(n * i / all), part = { ...m, a, b }; a = b; return part; });
  const said = await Promise.all(parts.map(({ host, jobs, a: s, b: e }) => shootOn(host, o._[0], [name, '--from', String(from + s / fps), '--to', String(from + e / fps), '--jobs', String(jobs), ...others(o)])
    .then(text => ({ text }), err => ({ text: err.out || '', err }))));
  for (const { text } of said) for (const line of text.split('\n')) if (line && !/^all \d+ frames drew$/.test(line)) console.log(line);
  const failed = said.filter(s => s.err);
  if (failed.length) throw new Error(failed.map(s => s.err.message).join('\n'));
  if (name === 'check') console.log(`all ${n} frames drew`);
}

// Every frame from --from to --to, small unless --size says, in runs of at most per frames: work(F, times, first) takes
// 60 at a time, first being the index of the first one, and may return a note for the progress line. Each run starts
// lead frames early, for work that compares.
async function every(o, fps, per, prepare, work, lead = 0) {
  if (!o.size) SIZE = [480, 270];
  const C = config(o), from = C.time(o.from || 0), to = C.time(o.to || C.cfg.loop), n = Math.round((to - from) * fps), start = Date.now(), runs = [];
  const size = Math.max(1, Math.min(per, Math.ceil(n / Math.max(1, Number(o.jobs) || 1))));
  for (let a = 0; a < n; a += size) runs.push([a, Math.min(n, a + size)]);
  let done = 0;
  await share(o, runs, async (F, [a, b]) => {
    await F.page.evaluate(prepare);
    for (let i = Math.max(0, a - lead); i < b; i += 60) {
      const ts = [];
      for (let j = i; j < Math.min(b, i + 60); j++) ts.push(from + j / fps);
      const note = await work(F, ts, i);
      done = Math.min(n, done + ts.length);
      const el = (Date.now() - start) / 1000;
      process.stderr.write(`\r${done}/${n} frames, ${el.toFixed(0)} s, ${(el / done * (n - done)).toFixed(0)} s left${note ? `, ${note}` : ''}   `);
    }
  }, true);
  process.stderr.write('\n');
  return { ...C, from, n };
}

// pops: every frame that changes more than twice as much as the three either side of it, away from the cuts
async function pops(o) {
  const fps = Number(o.fps || 24), change = [];
  if (o.hosts) return onHosts(o, 'pops', fps);
  let marks = null;
  const { map, from, n } = await every(o, fps, 1200, () => {
    const small = document.createElement('canvas'), g = small.getContext('2d', { willReadFrequently: true });
    small.width = 240; small.height = 135;
    let last = null;
    window.change = async ts => {
      const out = [];
      for (const t of ts) {
        await film.draw(ctx, t);
        g.drawImage(cv, 0, 0, 240, 135);
        const d = g.getImageData(0, 0, 240, 135).data;
        let sum = 0;
        if (last) for (let i = 0; i < d.length; i++) sum += Math.abs(d[i] - last[i]);
        out.push(last ? sum / (240 * 135 * 3) : null);
        last = d;
      }
      return out;
    };
  }, async (F, ts, i) => {
    if (!marks) marks = await F.page.evaluate(() => ({ cuts: film.cuts || [], hits: film.hits || [] }));
    (await F.page.evaluate(ts => window.change(ts), ts)).forEach((v, j) => { if (v !== null) change[i + j] = v; });
  }, 1);
  const at = i => from + i / fps, near = (list, t, before, after) => list.some(c => t > c - before / fps && t < c + after / fps);
  let found = 0;
  for (let i = 1; i < n; i++) {
    const beside = [i - 3, i - 2, i - 1, i + 1, i + 2, i + 3].filter(j => j > 0 && j < n).map(j => change[j]).sort((a, b) => a - b);
    if (!beside.length || near(marks.cuts, at(i), 0.5, 1.5)) continue;
    const usual = (beside[Math.floor((beside.length - 1) / 2)] + beside[Math.ceil((beside.length - 1) / 2)]) / 2;
    if (change[i] <= 2.4 * usual + 3) continue;
    found++;
    console.log(`${stamp(at(i), map)}  changes ${change[i].toFixed(1)}, beside ${usual.toFixed(1)}${near(marks.hits, at(i), 1.5, 8) ? '  (at a planned hit)' : ''}`);
  }
  console.log(`${found} of ${n} frames jump, ${marks.cuts.length ? `with ${marks.cuts.length} cuts left out` : 'cuts among them, since the film gives none'}`);
}

// check: draws every frame from --from to --to, small and without encoding, in fresh Chrome sessions of a few
// thousand frames, and lists every frame that throws. Exits non-zero if any did.
async function check(o) {
  const fps = Number(o.fps || 30), bad = [];
  if (o.hosts) return onHosts(o, 'check', fps);
  const { map, n } = await every(o, fps, 2400, () => {
    window.tryDraw = ts => ts.map(t => { try { film.draw(ctx, t); return null; } catch (e) { return String((e && e.stack) || e).split('\n').filter(l => !l.includes('pptr:')).slice(0, 2).join(' | '); } });
  }, async (F, ts) => {
    (await F.page.evaluate(ts => window.tryDraw(ts), ts)).forEach((e, j) => { if (e) bad.push([ts[j], e]); });
    return `${bad.length} failed`;
  });
  bad.sort((p, q) => p[0] - q[0]);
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

// moves: wrists bent past what a wrist does, and jumps in the figure's speed, from the film's own probe(t)
async function moves(o) {
  if (o.hosts) return onHosts(o, 'moves', Number(o.fps || 30));
  const fps = Number(o.fps || 30), most = { flex: Number(o.flex || 32), back: Number(o.back || 42), aside: Number(o.aside || 20) }, jolt = Number(o.jolt || 3), P = [];
  const { map, n } = await every(o, fps, 600, () => {}, async (F, ts) => { P.push(...await F.page.evaluate(ts => window.probe(ts), ts)); return `${P.length} read`; });
  P.sort((a, b) => a.t - b.t);
  const runs = [], add = (what, t, shot, size, note) => {
    const last = runs.findLast(r => r.what === what);
    if (!last || last.shot !== shot || t - last.b > 4.5 / fps) runs.push({ what, shot, a: t, b: t, n: 1, size, note });
    else { last.b = t; last.n++; if (size > last.size) Object.assign(last, { size, note }); }
  };
  for (const p of P) for (const side in p.wrists || {}) {
    const { flex = 0, aside = 0 } = p.wrists[side], over = Math.max(flex / most.flex, -flex / most.back, Math.abs(aside) / most.aside);
    if (over > 1) add(`wrist ${side}`, p.t, p.shot, over, `flex ${Math.round(flex)}, aside ${Math.round(aside)} degrees`);
  }
  for (let i = 1; i < P.length - 1; i++) {
    const [a, p, b] = [P[i - 1], P[i], P[i + 1]]; if (a.shot !== b.shot || !p.at) continue;
    for (const k of ['hips', 'head']) {
      if (!a.at?.[k] || !p.at[k] || !b.at?.[k]) continue;
      const by = Math.hypot(...[0, 1, 2].map(j => (b.at[k][j] - 2 * p.at[k][j] + a.at[k][j]) * fps)); if (by > jolt) add(`${k} jolt`, p.t, p.shot, by, `${by.toFixed(1)} m/s in one frame`);
    }
  }
  if (!P.some(p => p.wrists || p.at)) throw new Error('the film\'s probe(t) returns neither wrists nor at');
  for (const r of runs.sort((a, b) => a.a - b.a)) console.log(`${stamp(r.a, map)}${r.b > r.a ? ` to ${r.b.toFixed(2)}s` : ''}: ${r.what}, ${r.n} frame${r.n > 1 ? 's' : ''}, worst ${r.note}`);
  console.log(`${n} frames read, ${runs.length} place${runs.length === 1 ? '' : 's'} to look at`);
}

// bodies: joints past their range in every skeleton the film draws, by js/body.js
async function bodies(o) {
  const fps = Number(o.fps || 10), least = Number(o.by || 5), file = path.join(__dirname, 'body.js'), found = [], down = [], leapt = [], ready = new WeakSet(), watched = fps >= 20; let count = 0;
  if (o.hosts) return onHosts(o, 'bodies', fps);
  const { map, n } = await every(o, fps, 400, () => {}, async (F, ts) => {
    if (!ready.has(F.page)) {
      ready.add(F.page); await F.page.addScriptTag({ path: file });
      await F.page.evaluate(() => {
        if (typeof THREE === 'undefined' || !THREE.Skeleton) throw new Error('bodies reads three.js skeletons, and this film has no global THREE');
        for (const C of [WebGL2RenderingContext, WebGLRenderingContext]) for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) if (C.prototype[k]) C.prototype[k] = () => {};
        const seen = Body.watch(THREE); window.bodies = async (ts, lead, fps) => {
          // the second before is drawn too, so that a landing right after it is seen whole
          const out = [], tracks = []; for (const t of [...lead, ...ts]) {
            seen.start(); await film.draw(ctx, t); const all = seen.take(); if (t >= ts[0]) out.push([all.length, all.filter(b => b.bad.length).map(({ id, at, bad }) => ({ id, at, bad }))]);
            if (fps) for (const b of all) { const p = b.at.pelvis, near = tracks.filter(k => k.id === b.id && t - k.at(-1).t < 1.5 / fps && t > k.at(-1).t).map(k => [Math.hypot(...k.at(-1).at.pelvis.map((v, i) => v - p[i])) / Math.hypot(...k.at(-1).at.thigh_l.map((v, i) => v - k.at(-1).at.foot_l[i])), k, ['pelvis', 'head', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r', 'middle_03_l', 'middle_03_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'].reduce((d, n) => d + (b.at[n] ? Math.hypot(...b.at[n].map((v, i) => v - k.at(-1).at[n][i])) : 0), 0)]).sort((a, b) => a[2] - b[2])[0]; let k = near && near[0] < 0.5 ? near[1] : null; if (!k) { k = []; k.id = b.id; tracks.push(k); } k.push({ t, at: b.at, feet: b.feet }); }
          }
          const of = f => tracks.flatMap(k => f(k, fps).filter(q => q.t >= ts[0]).map(q => ({ ...q, id: k.id }))); return { out, down: of(Body.landings), leapt: of(Body.leaps) };
        };
      });
    }
    const lead = watched ? Array.from({ length: Math.round(fps) }, (_, i) => ts[0] - (Math.round(fps) - i) / fps).filter(t => t >= 0) : [], got = await F.page.evaluate((ts, lead, fps) => window.bodies(ts, lead, fps), ts, lead, watched ? fps : 0); down.push(...got.down); leapt.push(...got.leapt); got.out.forEach(([c, list], i) => { count += c; for (const b of list) { b.bad = b.bad.filter(q => q.by > least); if (b.bad.length) found.push({ t: ts[i], ...b }); } });
    return `${found.length} broken`;
  });
  if (!count) throw new Error('the film draws no rigged figure with the bones body.js knows');
  found.sort((a, b) => a.t - b.t);
  const PART = [[/^(head|neck|nod)/, 'neck'], [/^(index|middle|ring|pinky|thumb|fist)/, 'fingers'], [/^back/, 'back'], [/^length/, 'bone length']], part = j => (PART.find(q => q[0].test(j)) || [0, j.replace(/_[lr]$/, '')])[1], runs = [], sums = {};
  for (const f of found) for (const [p, list] of [...new Set(f.bad.map(q => part(q.joint)))].map(p => [p, f.bad.filter(q => part(q.joint) === p)])) {
    const q = list[0], last = runs.findLast(r => r.p === p && r.id === f.id), sum = sums[p] ||= { times: new Set(), by: 0 }; sum.times.add(f.t); if (q.by > sum.by) Object.assign(sum, { by: q.by, t: f.t });
    if (last && f.t - last.b < 2.5 / fps) { last.b = f.t; last.n++; if (q.by > last.q.by) Object.assign(last, { q, t: f.t }); } else runs.push({ p, id: f.id, a: f.t, b: f.t, n: 1, q, t: f.t });
  }
  const say = q => `${q.joint.replace(/_l$/, ', left').replace(/_r$/, ', right')} ${q.what} ${q.is}${q.joint === 'length' ? `% at ${q.at}` : ''}, ${Math.round(q.by)} past`;
  for (const r of runs) console.log(`${stamp(r.a, map)}${r.b > r.a ? ` to ${r.b.toFixed(2)}s` : ''}: figure ${r.id}, ${r.p}, worst ${say(r.q)}`);
  for (const [p, s] of Object.entries(sums).sort((a, b) => b[1].times.size - a[1].times.size)) console.log(`${p.padEnd(12)} ${String(s.times.size).padStart(5)} frames, worst ${Math.round(s.by)} past, at ${stamp(s.t, map)}`);
  console.log(`${n} frames and ${count} figures read, ${new Set(found.map(f => f.t)).size} frames with a joint past its range`);
  if (watched) {
    down.sort((a, b) => a.t - b.t); const off = down.filter(q => q.tilt > 25 || q.toes > 35);
    for (const q of off) console.log(`${stamp(q.t, map)}: figure ${q.id} comes down ${q.fell.toFixed(1)} leg lengths, a sole ${Math.round(q.tilt)} from level, toes bent up ${Math.round(Math.max(0, q.toes))}`);
    console.log(`${down.length} landings, ${off.length} with a foot that isn't flat`);
    leapt.sort((a, b) => a.t - b.t); for (const q of leapt) console.log(`${stamp(q.t, map)}: figure ${q.id}, ${q.joint.replace(/_l$/, ', left').replace(/_r$/, ', right')} jumps ${(100 * q.by).toFixed(0)}% of a leg in one frame`);
    console.log(`${leapt.length} joints that jump in a single frame`);
  }
  if (!o.out || !found.length) return;
  // the worst moments, at least a second apart unless they are different figures
  const top = []; for (const f of [...found].sort((a, b) => b.bad[0].by - a.bad[0].by)) { if (top.length >= Number(o.worst || 8)) break; if (!top.some(q => Math.abs(q.t - f.t) < 1 && (q.id === f.id || part(q.bad[0].joint) === part(f.bad[0].joint)))) top.push(f); }
  const Body = require('./body.js'), h = 360, w = Math.round(h * 16 / 9), sw = 660, out = createCanvas(w + sw, (h + 6) * top.length - 6), g = out.getContext('2d'); g.fillStyle = '#fbfaf6'; g.fillRect(0, 0, out.width, out.height);
  SIZE = o.size ? SIZE : null; await share(o, top, async (F, f, i) => { const img = await loadImage(await F.shoot(f.t)), y = i * (h + 6); g.drawImage(img, 0, y, w, h); label(g, stamp(f.t, map), 0, y); Body.draw(g, f.at, f.bad, { x: w + 6, y: y + 24, size: h - 30 }); label(g, `figure ${f.id}: ${say(f.bad[0])}`, w + 6, y); });
  fs.writeFileSync(o.out, out.toBuffer('image/png')); console.log(o.out);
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
  const type = o.jpeg ? 'image/jpeg' : null, frames = type ? ['-f', 'image2pipe', '-c:v', 'mjpeg'] : ['-f', 'rawvideo', '-pix_fmt', 'rgba', '-video_size', `${F.W}x${F.H}`];
  const ff = ['-y', '-loglevel', 'error', ...frames, '-framerate', String(fps), '-i', '-'];
  if (audio) ff.push('-ss', String(from), '-t', String(to - from), '-i', audio, '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', '256k', '-shortest');
  ff.push('-c:v', 'libx264', '-preset', o.preset || 'slow', '-crf', String(o.crf || 14), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file);
  const proc = spawn('ffmpeg', ff, { stdio: ['pipe', 'inherit', 'inherit'] });
  const n = Math.round((to - from) * fps), start = Date.now();
  const ahead = [];
  for (let i = 0, next = 0; i < n; i++) {
    // three frames are on the go at once, one drawing and two being sent
    while (ahead.length < 3 && next < n) { const p = F.shootAhead(from + next++ / fps, type); p.catch(() => {}); ahead.push(p); }
    const buf = await ahead.shift();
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

// The frames of a video that are keyframes, by index at fps.
async function keyframes(file, fps) {
  const out = await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-skip_frame', 'nokey', '-show_entries', 'frame=pts_time', '-of', 'csv=p=0', file]);
  return new Set(out.split('\n').filter(Boolean).map(v => Math.round(parseFloat(v) * fps)));
}
// Frames a to b of an earlier render copied into a chunk of their own without encoding them again. It starts half a
// frame in, so the seek lands on the keyframe at a, and it is kept only if it holds every frame.
async function copyPart(src, a, b, fps, out) {
  try {
    await run('ffmpeg', ['-y', '-loglevel', 'error', '-ss', ((a + 0.5) / fps).toFixed(6), '-i', src, '-map', '0:v:0', '-frames:v', String(b - a), '-c', 'copy', '-avoid_negative_ts', 'make_zero', out]);
    const n = parseInt(await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', out]), 10);
    if (n === b - a) return true;
  } catch (e) { /* rendered instead */ }
  fs.rmSync(out, { force: true });
  return false;
}
// a command's output, or an error with what it printed
function run(cmd, argv) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, argv, { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { err += d; });
    p.on('close', code => (code === 0 ? resolve(out) : reject(new Error(`${cmd} exited with ${code}\n${err.slice(-2000)}`))));
  });
}

// The hosts of --hosts, each with the chunks it renders at once.
function hostList(spec) {
  return String(spec || '').split(',').filter(Boolean).map(h => { const [host, n] = h.split(':'); return { host, jobs: Math.max(1, Number(n) || 1) }; });
}
// Everyone who draws: this machine with its --jobs, unless that is 0, and the hosts.
function crew(o) {
  const here = o.jobs === undefined ? 2 : Number(o.jobs);
  return [...(here > 0 ? [{ host: null, jobs: here }] : []), ...hostList(o.hosts)];
}
// The options a command was given, less those its shares are given their own of.
function others(o, but = []) {
  const skip = ['_', 'from', 'to', 'out', 'chunk', 'jobs', 'hosts', 'single', 'silent', 'reuse', 'only', ...but];
  return Object.entries(o).filter(([k]) => !skip.includes(k)).flatMap(([k, v]) => (v === true ? [`--${k}`] : [`--${k}`, String(v)]));
}
// Starts shoot on a host, or here without one.
function launch(host, configPath, argv) {
  const stdio = { stdio: ['ignore', 'pipe', 'pipe'] };
  if (!host) return spawn(process.execPath, [__filename, configPath, ...argv], stdio);
  return spawn('ssh', onHost(host, `cd && node ${[mirror(__filename), mirror(configPath), ...argv].map(quote).join(' ')}`), stdio);
}
// Runs shoot on a host or here to its end, for what it prints.
function shootOn(host, configPath, argv) {
  return new Promise((resolve, reject) => {
    const p = launch(host, configPath, argv);
    let out = '', err = '';
    p.stdout.on('data', d => { out += d; });
    p.stderr.on('data', d => { err += d; });
    p.on('close', code => (code === 0 ? resolve(out) : reject(Object.assign(new Error(`${argv[0]}${host ? ` on ${host}` : ''} exited with ${code}\n${err.slice(-2000)}`), { out }))));
  });
}
async function fetchFrom(host, there, here) {
  await run('scp', ['-q', '-o', 'BatchMode=yes', `${host}:${there}`, here]);
  await run('ssh', ['-o', 'BatchMode=yes', host, `rm -f ${quote(there)}`]);
}
// Where a folder of this machine sits on a host, so the film finds the toolkit beside it as it does here.
const mirror = p => path.posix.join('.cache/shoot-hosts', path.resolve(p));
const quote = s => `'${String(s).replace(/'/g, `'\\''`)}'`;
// A line for a host's login shell, which has node and ffmpeg on its path where ssh's own shell doesn't.
const onHost = (host, line) => ['-o', 'BatchMode=yes', host, `zsh -lic ${quote(line)}`];

// Copies to a host what its chunks need: shoot.js's folder, the film's folder and the other folders its scripts load from.
async function readyHost(host, cfg, base) {
  await run('ssh', onHost(host, 'command -v node && command -v ffmpeg && mkdir -p /tmp/shoot-parts')).catch(e => {
    throw new Error(`${host} has no node or ffmpeg on its path\n${e.message}`);
  });
  const dirs = [];
  for (const d of [path.resolve(__dirname, '..'), base, ...cfg.film.scripts.map(f => path.dirname(path.join(base, f)))]) {
    if (!dirs.some(k => d === k || d.startsWith(k + path.sep))) dirs.push(d);
  }
  for (const d of dirs) {
    await run('ssh', ['-o', 'BatchMode=yes', host, `mkdir -p ${quote(mirror(d))}`]);
    await run('rsync', ['-a', '-e', 'ssh -o BatchMode=yes', '--delete', '--delete-excluded', '--copy-unsafe-links', '--exclude=.git', '--exclude=.venv', '--exclude=dist/',
      '--exclude=review/', '--exclude=.parts-*', '--exclude=.shoot-*', `${d}/`, `${host}:${mirror(d)}/`]);
  }
}

// Renders the range in chunks, each in its own shoot process, then joins them and adds the soundtrack.
async function video(o) {
  const heard = film(o._[0]), track = !o.silent && heard.cfg.audio && path.join(heard.base, String(heard.cfg.audio.src));
  if (track && !fs.existsSync(track)) throw new Error(`no soundtrack at ${track}`);
  if (o.single || o.part) return videoRange(o);
  const configPath = o._[0], { cfg, base } = film(configPath);
  const map = songMap(cfg, base), fps = Number(o.fps || 30), from = seconds(o.from || 0, map), to = seconds(o.to || cfg.loop, map);
  const hosts = hostList(o.hosts), here = hosts.length && Number(o.jobs) === 0 ? 0 : Math.max(1, Number(o.jobs || 2));
  const slots = [...Array(here).fill(null), ...hosts.flatMap(h => Array(h.jobs).fill(h.host))];
  const jobs = slots.length, per = Math.max(1, Math.round(Number(o.chunk || 30) * fps));
  const file = draft(o.out || path.join(base, 'dist', 'film.mp4'));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // chunks are whole frames, so they join without a frame lost or doubled
  const n = Math.round((to - from) * fps);
  let parts = [];
  for (let a = 0; a < n; a += per) parts.push([a, Math.min(n, a + per)]);
  // each chunk's file is named by its first frame, so they join in order
  const dir = fs.mkdtempSync(path.join(path.dirname(file), '.parts-')), partFile = a => path.join(dir, `part-${String(a).padStart(7, '0')}.mp4`);
  // with --reuse, the chunks that don't touch a time given in --only are copied from the earlier render
  const reuse = o.reuse ? path.resolve(String(o.reuse)) : null;
  let copied = parts.map(() => false);
  if (reuse) {
    if (!o.only) throw new Error('--reuse needs --only, the times that changed');
    if (!fs.existsSync(reuse)) throw new Error(`no earlier render at ${reuse}`);
    const spans = String(o.only).split(',').map(r => { const [a, b = a] = r.split('-'); const s0 = seconds(a, map), s1 = seconds(b, map); return [Math.min(s0, s1), Math.max(s0, s1)]; });
    const keys = await keyframes(reuse, fps);
    for (let i = 0; i < parts.length; i++) {
      const [a, b] = parts[i];
      if (spans.some(([s0, s1]) => from + a / fps <= s1 && from + b / fps >= s0) || !keys.has(a)) continue;
      copied[i] = await copyPart(reuse, a, b, fps, partFile(a));
    }
    process.stderr.write(`copied ${copied.filter(Boolean).length} of ${parts.length} chunks from ${path.basename(reuse)}\n`);
    // The chunks left to render are cut finer, so every job has a share of them. Each piece is encoded on its own and
    // starts on a keyframe, so the chunk boundaries a later --reuse looks for are still keyframes.
    const left = copied.filter(c => !c).length, k = left ? Math.max(1, Math.floor(jobs / left)) : 1;
    if (k > 1) {
      const P = [], C = [];
      parts.forEach(([a, b], i) => {
        if (copied[i]) { P.push([a, b]); C.push(true); return; }
        const m = Math.ceil((b - a) / k);
        for (let c = a; c < b; c += m) { P.push([c, Math.min(b, c + m)]); C.push(false); }
      });
      parts = P; copied = C;
    }
  }
  // each chunk gets every option this render was given, except its range, output and the chunking itself
  const passOn = others(o);
  const done = parts.map(([a, b], i) => (copied[i] ? b - a : 0)), start = Date.now();
  const report = () => {
    const f = done.reduce((s, v) => s + v, 0), el = (Date.now() - start) / 1000;
    process.stderr.write(`\r${f}/${n} frames, ${el.toFixed(0)} s, ${(f ? el / f * (n - f) : 0).toFixed(0)} s left   `);
  };
  function renderPart(i, host) {
    const [a, b] = parts[i], out = partFile(a);
    const range = ['video', '--part', '--silent', '--from', String(from + a / fps), '--to', String(from + b / fps)];
    // a host writes its chunk to its own /tmp, and it is copied here once it's done
    const there = host && `/tmp/shoot-parts/${path.basename(dir)}-${path.basename(out)}`;
    return new Promise((resolve, reject) => {
      const p = launch(host, configPath, [...range, '--out', there || out, ...passOn]);
      let log = '';
      p.stdout.on('data', d => { log += d; });
      p.stderr.on('data', d => {
        log += d;
        const m = [...String(d).matchAll(/(\d+)\/\d+ frames/g)].pop();
        if (m) { done[i] = Number(m[1]); report(); }
      });
      p.on('close', async code => {
        if (code === 0 && host) {
          try { await fetchFrom(host, there, out); } catch (e) { log += `\n${e.message}`; code = 1; }
        }
        if (code === 0 && fs.existsSync(out)) { done[i] = b - a; report(); resolve(out); return; }
        // a chunk that died here leaves its page behind, and one on a host is cleared by its next copy
        if (!host) fs.rmSync(path.join(base, `.shoot-${p.pid}.html`), { force: true });
        reject(new Error(`chunk ${i}${host ? ` on ${host}` : ''} exited with ${code}\n${log.slice(-2000)}`));
      });
    });
  }
  const todo = parts.map((_, i) => i).filter(i => !copied[i]);
  let next = 0;
  const drew = new Map();
  async function worker(host) {
    while (next < todo.length) {
      const i = todo[next++];
      for (let tries = 1; ; tries++) {
        try { await renderPart(i, host); drew.set(host, (drew.get(host) || 0) + parts[i][1] - parts[i][0]); break; } catch (e) {
          if (tries >= 3) throw e;
          done[i] = 0;
          process.stderr.write(`\nchunk ${i}${host ? ` on ${host}` : ''} failed, rendering it again\n`);
        }
      }
    }
  }
  const used = slots.slice(0, todo.length);
  await Promise.all([...new Set(used.filter(Boolean))].map(h => readyHost(h, cfg, base)));
  await Promise.all(used.map(worker));
  process.stderr.write(`\ndrew ${[...drew].map(([h, f]) => `${f} ${h ? `on ${h}` : 'here'}`).join(', ') || 'nothing'} in ${((Date.now() - start) / 1000).toFixed(0)} s\n`);
  const list = path.join(dir, 'list.txt');
  // ffmpeg reads the list's paths relative to the list, which sits beside the chunks
  fs.writeFileSync(list, parts.map(([a]) => `file '${path.basename(partFile(a))}'`).join('\n') + '\n');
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
if (!process.env.CHROME && ['sheet', 'still', 'crops', 'check'].includes(cmd)) browserPath = headlessShell() || browserPath;
({ sheet, still, crops, check, pops, moves, bodies, video, probe: probeCmd }[cmd] || (() => { console.error('usage: shoot.js film.json sheet|still|crops|check|pops|moves|bodies|video|probe ...'); process.exit(2); }))(o)
  .then(() => process.exit(0), e => { console.error(e); process.exit(1); });
