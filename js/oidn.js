// oidn: denoises a path-traced frame with Intel Open Image Denoise (brew install open-image-denoise), whose
// oidnDenoise reads and writes PFM. shoot.js hands it to the page as window.oidnDenoise, so a film rendered by
// photoreal.js can take a few dozen samples a frame instead of hundreds.
//
//   const out = await denoise({ width, height, color, albedo, normal });
//
// Every image is linear RGB as 32-bit floats, rows from the bottom up as WebGL reads them, which is PFM's order too.
// albedo and normal are optional guides, a normal in -1..1.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

let bin;
// the path of oidnDenoise, or null when it isn't installed
function find() {
  if (bin !== undefined) return bin;
  const r = spawnSync('/bin/sh', ['-c', 'command -v oidnDenoise'], { encoding: 'utf8' });
  bin = r.status === 0 && r.stdout.trim() ? r.stdout.trim() : null;
  return bin;
}

function writePfm(file, w, h, rgb) {
  const head = Buffer.from(`PF\n${w} ${h}\n-1.0\n`, 'ascii');
  fs.writeFileSync(file, Buffer.concat([head, Buffer.from(rgb.buffer, rgb.byteOffset, rgb.byteLength)]));
}

function readPfm(file) {
  const buf = fs.readFileSync(file);
  // three lines of header, then the floats
  let at = 0;
  for (let lines = 0; lines < 3; at++) if (buf[at] === 0x0a) lines++;
  const [w, h] = buf.slice(0, at).toString('ascii').split('\n')[1].split(/\s+/).map(Number);
  const out = new Float32Array(w * h * 3);
  Buffer.from(out.buffer).set(buf.subarray(at, at + out.byteLength));
  return out;
}

// one folder of scratch files for the process, overwritten each frame, and its known files removed at exit
let dir = null;
const NAMES = ['color', 'albedo', 'normal', 'out'];
function scratch() {
  if (dir) return dir;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oidn-'));
  process.on('exit', () => {
    for (const n of NAMES) try { fs.unlinkSync(path.join(dir, `${n}.pfm`)); } catch {}
    try { fs.rmdirSync(dir); } catch {}
  });
  return dir;
}

async function denoise({ width, height, color, albedo, normal, quality = 'high' }) {
  if (!find()) throw new Error('oidnDenoise is not installed (brew install open-image-denoise)');
  const f = n => path.join(scratch(), `${n}.pfm`);
  writePfm(f('color'), width, height, color);
  const argv = ['--hdr', f('color'), '-o', f('out'), '-q', quality, '-v', '0'];
  // the normal guide helps only beside an albedo one
  if (albedo) { writePfm(f('albedo'), width, height, albedo); argv.push('--alb', f('albedo')); }
  if (albedo && normal) { writePfm(f('normal'), width, height, normal); argv.push('--nrm', f('normal')); }
  await new Promise((resolve, reject) => {
    const p = spawn(find(), argv, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', d => { err += d; });
    p.on('close', code => (code === 0 ? resolve() : reject(new Error(`oidnDenoise exited with ${code}: ${err.slice(-500)}`))));
  });
  return readPfm(f('out'));
}

module.exports = { denoise, available: () => !!find(), readPfm, writePfm };
