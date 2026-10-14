#!/usr/bin/env python3
"""Lip shapes from a vocal stem, for a singer to mouth along with: at 30 frames a second, how open the mouth
is, how round (oo, oh) and how wide (ee, eh). Openness follows the voice's loudness and its first formant, and
roundness and width follow its second formant, found by LPC. Between syllables the lips close.

    uv run --with librosa --with soundfile py/mouth.py edit/stems/vocals.wav mouth.json

Writes { fps, open: [], round: [], wide: [] }, each 0..1 per frame, for a face to shape its mouth from.
shapes(y), for a voice at SR, gives the same for a script that measures many lines.
"""
import argparse
import json

import librosa
import numpy as np

FPS = 30
SR = 11025


def formants(frame, order=10):
    """The two lowest formants of a voiced frame, in Hz, or None."""
    x = np.append(frame[0], frame[1:] - 0.97 * frame[:-1]) * np.hamming(len(frame))
    if np.abs(x).max() < 1e-4:
        return None
    a = librosa.lpc(x, order=order)
    roots = [r for r in np.roots(a) if np.imag(r) > 0.01]
    f = sorted(np.angle(r) * SR / (2 * np.pi) for r in roots if -np.log(np.abs(r)) * SR / np.pi < 500)
    f = [v for v in f if v > 200]
    return (f[0], f[1]) if len(f) >= 2 else None


def shapes(y):
    """How open, round and wide a mouth is in each frame of a voice y at SR, as the dict main writes."""
    hop, win = SR // FPS, int(0.04 * SR)
    n = len(y) // hop
    db = np.full(n, -120.0)
    f1, f2 = np.zeros(n), np.zeros(n)
    for i in range(n):
        fr = y[max(0, i * hop - win // 2): i * hop + win // 2]
        if len(fr) < win // 2:
            continue
        db[i] = 20 * np.log10(np.sqrt(np.mean(fr ** 2)) + 1e-9)
        f = formants(fr)
        if f:
            f1[i], f2[i] = f
    # loudness against the vocal's own peaks, gated so bleed from other stems doesn't move the lips
    top = np.percentile(db[db > -100], 97)
    loud = np.clip((db - (top - 24)) / 24, 0, 1)
    loud[loud < 0.15] = 0
    open_ = loud * (0.55 + 0.45 * np.clip((f1 - 300) / 500, 0, 1))
    round_ = np.where(f2 > 0, np.clip((1350 - f2) / 550, 0, 1), 0.3)
    wide = np.where(f2 > 0, np.clip((f2 - 1650) / 650, 0, 1), 0)
    # quick to open, a touch slower to close, and vowel shapes eased so they don't flicker
    out = {'fps': FPS, 'open': [], 'round': [], 'wide': []}
    o = r = w = 0.0
    for i in range(n):
        o += (open_[i] - o) * (0.75 if open_[i] > o else 0.5)
        if loud[i] > 0:
            r += (round_[i] - r) * 0.45
            w += (wide[i] - w) * 0.45
        out['open'].append(round(o, 2)); out['round'].append(round(r, 2)); out['wide'].append(round(w, 2))
    out['voiced'] = float((loud > 0).mean())
    out['heard'] = [float(np.mean(round_[loud > 0])) if (loud > 0).any() else 0.0, float(np.mean(wide[loud > 0])) if (loud > 0).any() else 0.0]
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('vocals')
    ap.add_argument('out')
    a = ap.parse_args()
    y, _ = librosa.load(a.vocals, sr=SR, mono=True)
    out = shapes(y)
    voiced, (rnd, wd) = out.pop('voiced'), out.pop('heard')
    json.dump(out, open(a.out, 'w'), separators=(',', ':'))
    print(f'{a.out}: {len(out["open"])} frames, voiced {voiced:.0%}, mean open {np.mean(out["open"]):.2f}, round {rnd:.2f}, wide {wd:.2f}')


if __name__ == '__main__':
    main()
