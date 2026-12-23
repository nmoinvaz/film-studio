#!/usr/bin/env python3
"""Cut an edit of a song, and its stems the same way, from whole bars: each chunk is a span of song bars,
joined end to end with a short crossfade. Each join is nudged by up to 25 ms so its beat lines up, sample
for sample, with the music it replaces, and the edit starts exactly on bar `a` of the first chunk. Bar k starts
at offset + k * bar (take --bpm and --offset from py/songmap.py). Pick the chunks with py/songjumps.py. Where a sung line
runs across a join, move both sides of it back to the gap before that line (28-71.5 111.5-148).

    py/songcut.py song.wav stems/htdemucs_6s/song --bpm 108.329 --offset 2.0273 --chunks 0-38 110-138 --out edit

Writes <out>/song.wav and <out>/stems/*.wav, all the same length.
"""
import argparse
import glob
import os

import numpy as np
from scipy.io import wavfile

XFADE = 0.04


def align(x, sr, starts, search=0.025, win=0.06):
    """Nudge each later chunk by up to `search` seconds so its downbeat lines up, sample for sample, with
    the music it replaces: the audio that would have followed the previous chunk."""
    mono = x.mean(1) if x.ndim == 2 else x.astype(np.float64)
    W, D = int(win * sr), int(search * sr)
    out = [starts[0]]
    for (a0, a1), (b0, b1) in zip(starts, starts[1:]):
        ia, ib = int(round(a1 * sr)), int(round(b0 * sr))
        ref = mono[ia - W:ia + W]
        best = max(range(-D, D + 1, 4), key=lambda d: np.dot(ref, mono[ib + d - W:ib + d + W]) / (np.linalg.norm(mono[ib + d - W:ib + d + W]) + 1e-9))
        out.append((b0 + best / sr, b1 + best / sr))
        print(f'  join at {a1:.3f}s -> {b0:.3f}s nudged {1000 * best / sr:+.1f} ms')
    return out


def cut(x, sr, starts, bar):
    n, out = int(XFADE * sr), []
    for k, (a, b) in enumerate(starts):
        # each later chunk reaches a crossfade's length back before its first downbeat, so joins overlap
        i0, i1 = max(0, int(round(a * sr)) - (n if k else 0)), min(len(x), int(round(b * sr)))
        out.append(x[i0:i1].astype(np.float64))
    y = out[0]
    ramp = np.linspace(0, 1, n)[:, None] if y.ndim == 2 else np.linspace(0, 1, n)
    for c in out[1:]:
        y = np.concatenate([y[:-n], y[-n:] * (1 - ramp) + c[:n] * ramp, c[n:]])
    # the song's own tail is kept, with a short fade so it ends cleanly
    f = int(0.4 * sr)
    y[-f:] *= (np.linspace(1, 0, f)[:, None] if y.ndim == 2 else np.linspace(1, 0, f))
    return y


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('song')
    ap.add_argument('stems')
    ap.add_argument('--bpm', type=float, required=True)
    ap.add_argument('--offset', type=float, required=True, help='time of bar 0')
    ap.add_argument('--chunks', nargs='+', required=True, help='song bar spans, a-b with b exclusive, parts of a bar allowed (28-71.5)')
    ap.add_argument('--out', required=True)
    a = ap.parse_args()
    bar = 240 / a.bpm
    spans = [tuple(float(v) for v in c.split('-')) for c in a.chunks]
    starts = [(a.offset + s * bar, a.offset + e * bar) for s, e in spans]
    os.makedirs(os.path.join(a.out, 'stems'), exist_ok=True)
    starts = align(wavfile.read(a.song)[1].astype(np.float64), wavfile.read(a.song)[0], starts)
    for src, dst in [(a.song, os.path.join(a.out, 'song.wav'))] + [(p, os.path.join(a.out, 'stems', os.path.basename(p))) for p in sorted(glob.glob(os.path.join(a.stems, '*.wav')))]:
        sr, x = wavfile.read(src)
        y = cut(x, sr, starts, bar)
        wavfile.write(dst, sr, np.clip(y, -32768, 32767).astype(np.int16))
    total = sum(e - s for s, e in spans)
    print(f'{a.out}: {total:g} bars, {total * bar:.2f} s, from song bars ' + ', '.join(a.chunks))


if __name__ == '__main__':
    main()
