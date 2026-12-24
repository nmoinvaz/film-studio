#!/usr/bin/env python3
"""Measure each instrument stem of a song so a film can move things only when their instrument plays: a
loudness envelope (0..99 at 30 per second), the times of its note onsets, and how present it is in each bar.
The drum stem is also split into kick (below 150 Hz) and snare and hats (above 2 kHz). Vocals are included
when the song has a vocal stem.

Split the song into stems with Demucs first (6 stems: drums, bass, guitar, piano, other, vocals; a 4 stem split works too):
    uv run --project ~/Source/ACE-Step-1.5 --with demucs python -m demucs -n htdemucs_6s -o stems song.wav
    uv run --with scipy --with numpy py/band.py stems/htdemucs_6s/song band.json --bpm 108.329 --bars 66

The bars are counted from the start of the file, so cut the song to start on a downbeat (py/songcut.py).

--fold shows which 32nds of the bar each part's hits fall on, as a digit from 0 to 9 a step, for placing action on
the kick or the clap when a part's onset list comes out sparse. --fold 9-19 folds only those bars, and --mix song.wav
adds the whole mix's lows and highs, for a kick the drum stem missed.
"""
import argparse
import json
import os

import numpy as np
from scipy import signal
from scipy.io import wavfile

FPS = 30


def load(path):
    sr, x = wavfile.read(path)
    x = x.astype(np.float64)
    if x.ndim == 2:
        x = x.mean(1)
    if np.abs(x).max() > 2:
        x /= 32768.0
    return sr, x


def envelope(x, sr, n):
    hop = sr / FPS
    e = np.array([np.sqrt(np.mean(x[int(i * hop):int((i + 1) * hop)] ** 2) + 1e-12) for i in range(n)])
    db = 20 * np.log10(e + 1e-9)
    return db


def onsets(x, sr, n, min_gap=0.09):
    """Onset times from spectral flux, picked where the flux peaks well above its local median."""
    hop = 256
    f, t, Z = signal.stft(x, sr, nperseg=1024, noverlap=1024 - hop)
    mag = np.log1p(np.abs(Z) * 100)
    flux = np.maximum(0, np.diff(mag, axis=1)).sum(0)
    flux = np.concatenate([[0], flux])
    med = signal.medfilt(flux, 31)
    thr = med + 0.6 * flux.std()
    fps = sr / hop
    out, last = [], -1
    for i in range(1, len(flux) - 1):
        if flux[i] > thr[i] and flux[i] >= flux[i - 1] and flux[i] >= flux[i + 1]:
            tt = i / fps
            if tt - last >= min_gap:
                out.append(round(tt, 3))
                last = tt
    return out


def fold(x, sr, bar, b0, b1, steps=32):
    """How much of a part's onset strength falls on each step of the bar, between bars b0 and b1, 0 to 1."""
    hop = max(1, int(sr * 0.005))
    n = len(x) // hop
    e = np.sqrt((x[:n * hop].reshape(n, hop) ** 2).mean(1))
    rise = np.maximum(0, np.diff(e, prepend=e[0]))
    at = np.arange(n) * hop / sr / bar
    m = (at >= b0) & (at < b1)
    h = np.bincount(((at[m] % 1) * steps).astype(int), weights=rise[m], minlength=steps)
    return h / h.max() if h.max() > 0 else h


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('stems')
    ap.add_argument('out')
    ap.add_argument('--bpm', type=float, required=True)
    ap.add_argument('--bars', type=int, required=True)
    ap.add_argument('--fold', nargs='?', const='all', help='show which 32nds of the bar each part hits on, over all bars or a-b')
    ap.add_argument('--mix', help='the whole song, to fold its lows and highs too')
    a = ap.parse_args()
    bar = 240 / a.bpm
    parts, raw = {}, {}
    for name in ('drums', 'bass', 'guitar', 'piano', 'other', 'vocals'):
        # a four stem split has no guitar or piano, and a song may have no vocals worth following
        if name != 'drums' and not os.path.exists(os.path.join(a.stems, name + '.wav')):
            continue
        sr, x = load(os.path.join(a.stems, name + '.wav'))
        n = int(len(x) / sr * FPS)
        if name == 'drums':
            sos_lo = signal.butter(4, 150, 'low', fs=sr, output='sos')
            sos_hi = signal.butter(4, 2000, 'high', fs=sr, output='sos')
            for sub, y in (('kick', signal.sosfilt(sos_lo, x)), ('hats', signal.sosfilt(sos_hi, x))):
                parts[sub] = (envelope(y, sr, n), onsets(y, sr, n, 0.12 if sub == 'kick' else 0.07))
                raw[sub] = (sr, y)
        parts[name] = (envelope(x, sr, n), onsets(x, sr, n))
        raw[name] = (sr, x)
    # loudness to 0..99 against a shared floor, so a quiet part stays still and a loud one moves fully
    out = {'fps': FPS, 'bpm': a.bpm, 'bars': a.bars, 'parts': {}}
    for name, (db, on) in parts.items():
        top = np.percentile(db, 98)
        lv = np.clip((db - (top - 30)) / 30, 0, 1)
        per_bar = [round(float(lv[int(b * bar * FPS):int((b + 1) * bar * FPS)].mean()), 2) for b in range(a.bars)]
        out['parts'][name] = {'env': [int(v * 99) for v in lv], 'onsets': on, 'bars': per_bar}
        print(f'{name:6s} {len(on):4d} onsets  mean level {lv.mean():.2f}  bars: ' + ''.join(' .:-=+*#%@'[min(9, int(v * 10))] for v in per_bar))
    with open(a.out, 'w') as f:
        json.dump(out, f, separators=(',', ':'))
    print(f'{a.out}: {os.path.getsize(a.out) // 1024} KB')
    if a.fold:
        b0, b1 = (0, a.bars) if a.fold == 'all' else (int(v) for v in a.fold.split('-'))
        if a.mix:
            sr, x = load(a.mix)
            raw['mix low'] = (sr, signal.sosfilt(signal.butter(4, (40, 110), 'bandpass', fs=sr, output='sos'), x))
            raw['mix high'] = (sr, signal.sosfilt(signal.butter(4, (5000, 12000), 'bandpass', fs=sr, output='sos'), x))
        print(f'\nhits on each 32nd of the bar, bars {b0}-{b1} (9 is the strongest step):')
        print(' ' * 10 + ''.join(f'{k + 1:<8d}' for k in range(4)))
        for name, (sr, x) in raw.items():
            print(f'{name:9s} ' + ''.join(str(int(v * 9)) for v in fold(x, sr, bar, b0, b1)))


if __name__ == '__main__':
    main()
