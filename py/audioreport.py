#!/usr/bin/env python3
"""audioreport: objective checks for a loop's soundtrack, for when nobody can listen to it yet.

Reports integrated loudness (LUFS, ITU-R BS.1770 with gating), true peak, clipping, DC offset,
stereo width, silences, a click check across the loop point, and per-section level and tonal
balance (sub, low, mid, high, air).

    audioreport.py score.wav --bpm 120 --bars 20            one row per bar
    audioreport.py score.wav --sections 0:4,4:20,20:40      one row per time range (seconds)
    audioreport.py score.flac --json                        machine-readable

Reads 16 and 32 bit WAV directly. Other formats, 24 bit and float WAV among them, are converted with
afconvert or ffmpeg if present.
"""
import argparse
import json
import os
import shutil
import subprocess
import tempfile
import wave

import numpy as np
from scipy import signal

BANDS = [('sub', 20, 60), ('low', 60, 250), ('mid', 250, 2000), ('high', 2000, 8000), ('air', 8000, 20000)]


def _plain(path):
    """Whether a file is a WAV that read can take as it is: 16 or 32 bit whole numbers."""
    try:
        with wave.open(path) as w:
            return w.getsampwidth() in (2, 4)
    except (wave.Error, EOFError):
        return False


def read(path):
    """Return (samples as float (n, 2), sample rate)."""
    if not _plain(path):
        tmp = tempfile.NamedTemporaryFile(suffix='.wav', delete=False).name
        if shutil.which('afconvert'):
            subprocess.run(['afconvert', '-f', 'WAVE', '-d', 'LEI16', path, tmp], check=True)
        elif shutil.which('ffmpeg'):
            subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', path, tmp], check=True)
        else:
            raise SystemExit('only 16 and 32 bit WAV can be read without afconvert or ffmpeg')
        path = tmp
    with wave.open(path) as w:
        sr, ch, width = w.getframerate(), w.getnchannels(), w.getsampwidth()
        raw = w.readframes(w.getnframes())
    dtype = {2: np.int16, 4: np.int32}[width]
    x = np.frombuffer(raw, dtype).reshape(-1, ch).astype(np.float64) / np.iinfo(dtype).max
    if ch == 1:
        x = np.repeat(x, 2, axis=1)
    return x[:, :2], sr


def _biquad(b, a):
    return np.array(b) / a[0], np.array(a) / a[0]


def k_weight(x, sr):
    """BS.1770 K-weighting: a high shelf (+4 dB above ~1.7 kHz) then a high-pass at ~38 Hz."""
    f0, g, q = 1681.974450955533, 3.999843853973347, 0.7071752369554196
    k = np.tan(np.pi * f0 / sr)
    vh = 10 ** (g / 20)
    vb = vh ** 0.4996667741545416
    a0 = 1 + k / q + k * k
    b1, a1 = _biquad([(vh + vb * k / q + k * k), 2 * (k * k - vh), (vh - vb * k / q + k * k)], [a0, 2 * (k * k - 1), 1 - k / q + k * k])
    f0, q = 38.13547087602444, 0.5003270373238773
    k = np.tan(np.pi * f0 / sr)
    a0 = 1 + k / q + k * k
    b2, a2 = np.array([1.0, -2.0, 1.0]), np.array([1.0, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0])
    return signal.lfilter(b2, a2, signal.lfilter(b1, a1, x, axis=0), axis=0)


def lufs(x, sr):
    """Integrated loudness with the absolute (-70) and relative (-10 LU) gates."""
    y = k_weight(x, sr)
    block, hop = int(0.4 * sr), int(0.1 * sr)
    if len(y) < block:
        return float('-inf')
    z = np.array([(y[i:i + block] ** 2).mean(0).sum() for i in range(0, len(y) - block + 1, hop)])
    loud = -0.691 + 10 * np.log10(z + 1e-12)
    z = z[loud > -70]
    if not len(z):
        return float('-inf')
    rel = -0.691 + 10 * np.log10(z.mean()) - 10
    z = z[(-0.691 + 10 * np.log10(z + 1e-12)) > rel]
    return float(-0.691 + 10 * np.log10(z.mean()))


def db(v):
    return float(20 * np.log10(max(v, 1e-12)))


def bands(x, sr):
    X = np.abs(np.fft.rfft(x.mean(1))) ** 2
    f = np.fft.rfftfreq(len(x), 1 / sr)
    tot = X.sum() + 1e-20
    return {n: float(10 * np.log10(X[(f >= a) & (f < b)].sum() / tot + 1e-12)) for n, a, b in BANDS}


def analyze(x, sr, sections=None):
    """Numbers for the whole file and for each (name, start, end) section in seconds."""
    mid, side = x.mean(1), (x[:, 0] - x[:, 1]) / 2
    up = signal.resample_poly(x, 4, 1, axis=0)
    diffs = np.abs(np.diff(x, axis=0)).max(1)
    wrap = np.abs(x[0] - x[-1]).max()
    hf = signal.sosfilt(signal.butter(2, 5000, 'high', fs=sr, output='sos'), np.concatenate([x[-sr // 10:], x[:sr // 10]]).mean(1))
    seam_hf = np.sqrt((hf[len(hf) // 2 - sr // 200: len(hf) // 2 + sr // 200] ** 2).mean())
    typical_hf = np.sqrt((hf ** 2).mean())
    rms50 = np.sqrt(np.convolve(mid ** 2, np.ones(int(0.05 * sr)) / int(0.05 * sr), 'same'))
    quiet = rms50 < 10 ** (-60 / 20)
    silences, start = [], None
    for i in range(0, len(quiet), int(0.01 * sr)):
        if quiet[i] and start is None:
            start = i
        if not quiet[i] and start is not None:
            if (i - start) / sr >= 0.5:
                silences.append((round(start / sr, 2), round(i / sr, 2)))
            start = None
    if start is not None and (len(quiet) - start) / sr >= 0.5:
        silences.append((round(start / sr, 2), round(len(quiet) / sr, 2)))
    out = {
        'duration': len(x) / sr,
        'lufs': lufs(x, sr),
        'rms_db': db(np.sqrt((x ** 2).mean())),
        'true_peak_dbtp': db(np.abs(up).max()),
        'clipped_samples': int((np.abs(x) >= 0.999).sum()),
        'dc_offset': float(np.abs(x.mean(0)).max()),
        'width_db': db(np.sqrt((side ** 2).mean())) - db(np.sqrt((mid ** 2).mean())),
        'bands_db': bands(x, sr),
        'silences': silences,
        # a jump across the loop point far bigger than the file's usual sample-to-sample steps is a click
        'loop_jump': float(wrap),
        'loop_jump_vs_p999': float(wrap / (np.percentile(diffs, 99.9) + 1e-12)),
        'loop_hf_vs_typical': float(seam_hf / (typical_hf + 1e-12)),
        'sections': [],
    }
    for name, a, b in sections or []:
        seg = x[int(a * sr):int(b * sr)]
        if len(seg) < sr // 10:
            continue
        out['sections'].append({'name': name, 'start': a, 'end': b, 'rms_db': db(np.sqrt((seg ** 2).mean())),
                                'lufs': lufs(seg, sr) if b - a >= 0.4 else None, 'bands_db': bands(seg, sr)})
    return out


def report_text(r):
    lines = [f"duration {r['duration']:.3f} s | {r['lufs']:.1f} LUFS | rms {r['rms_db']:.1f} dB | true peak {r['true_peak_dbtp']:.1f} dBTP | "
             f"width {r['width_db']:.1f} dB | clipped {r['clipped_samples']} | DC {r['dc_offset']:.4f}"]
    b = r['bands_db']
    lines.append('tonal balance (share of energy, dB): ' + '  '.join(f'{k} {v:.1f}' for k, v in b.items()))
    click = r['loop_jump_vs_p999'] > 3 or r['loop_hf_vs_typical'] > 4
    lines.append(f"loop point: jump {r['loop_jump']:.3f} ({r['loop_jump_vs_p999']:.1f}x the usual largest step), "
                 f"high-frequency energy {r['loop_hf_vs_typical']:.1f}x typical -> {'possible click' if click else 'clean'}")
    lines.append('silences over 0.5 s: ' + (', '.join(f'{a}-{b}s' for a, b in r['silences']) or 'none'))
    if r['sections']:
        lines.append(f"{'section':>12} {'time':>13} {'rms':>6} {'LUFS':>6}   " + ' '.join(f'{n:>5}' for n, _, _ in BANDS))
        for s in r['sections']:
            lf = f"{s['lufs']:.1f}" if s['lufs'] is not None else '-'
            lines.append(f"{s['name']:>12} {s['start']:5.1f}-{s['end']:5.1f}s {s['rms_db']:6.1f} {lf:>6}   " + ' '.join(f'{v:5.1f}' for v in s['bands_db'].values()))
    warn = []
    if r['true_peak_dbtp'] > -1:
        warn.append('true peak above -1 dBTP: may distort after encoding')
    if r['clipped_samples']:
        warn.append('clipped samples present')
    if r['lufs'] > -12:
        warn.append('very loud (above -12 LUFS)')
    if r['dc_offset'] > 0.01:
        warn.append('DC offset above 1%')
    if click:
        warn.append('the loop point may click')
    lines.append('warnings: ' + ('; '.join(warn) if warn else 'none'))
    return '\n'.join(lines)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('file')
    ap.add_argument('--bpm', type=float)
    ap.add_argument('--bars', type=int)
    ap.add_argument('--beats-per-bar', type=int, default=4)
    ap.add_argument('--sections', help='comma-separated start:end ranges in seconds, optionally name=start:end')
    ap.add_argument('--json', action='store_true')
    a = ap.parse_args()
    x, sr = read(a.file)
    sections = []
    if a.sections:
        for k, part in enumerate(a.sections.split(',')):
            name, rng = part.split('=') if '=' in part else (str(k + 1), part)
            s, e = (float(v) for v in rng.split(':'))
            sections.append((name, s, e))
    elif a.bpm and a.bars:
        bar = 60 / a.bpm * a.beats_per_bar
        sections = [(f'bar {i + 1}', i * bar, (i + 1) * bar) for i in range(a.bars)]
    r = analyze(x, sr, sections)
    print(json.dumps(r, indent=1) if a.json else f'{os.path.basename(a.file)}\n' + report_text(r))


if __name__ == '__main__':
    main()
