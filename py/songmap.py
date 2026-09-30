#!/usr/bin/env python3
"""songmap: the shape of an existing song, for cutting a film to it. Finds the tempo near a hint, the first
downbeat, the level of every bar, and splits the song into sections where the energy changes, labelled
intro, build, drop, break or outro. Writes JSON a film can read as a text global.

    py/songmap.py song.mp3 --bpm 125 --out songmap.json
    py/songmap.py song.wav --bpm 125 --phrase 8 --out songmap.json --report

Non-WAV files are converted with afconvert (macOS) or ffmpeg first.

{ "bpm": 125.0, "beat": 0.48, "bar": 1.92, "offset": 0.12, "duration": 142.3, "bars": [-21.4, ...],
  "sections": [{ "name": "intro", "from": 0.12, "to": 30.84, "bars": [0, 16], "level": -24.1 }, ...] }
"""
import argparse
import json
import os
import shutil
import subprocess
import tempfile

import numpy as np
from scipy import signal
from scipy.io import wavfile


def load(path):
    if not path.lower().endswith('.wav'):
        tmp = tempfile.NamedTemporaryFile(suffix='.wav', delete=False).name
        if shutil.which('afconvert'):
            subprocess.run(['afconvert', '-f', 'WAVE', '-d', 'LEI16@44100', path, tmp], check=True)
        else:
            subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', path, '-ar', '44100', tmp], check=True)
        path = tmp
    sr, x = wavfile.read(path)
    x = x.astype(np.float64)
    if x.dtype != np.float64 or np.abs(x).max() > 2:
        x /= 32768.0
    return sr, x.mean(1) if x.ndim == 2 else x


def onsets(x, sr, hop=256):
    f, t, Z = signal.stft(x, sr, nperseg=2048, noverlap=2048 - hop)
    mag = np.log1p(np.abs(Z) * 100)
    low = mag[f < 150].sum(0)                       # kick drum band, for finding downbeats
    flux = np.maximum(0, np.diff(mag, axis=1)).sum(0)
    lflux = np.maximum(0, np.diff(low))
    return np.concatenate([[0], flux]), np.concatenate([[0], lflux]), sr / hop


def grid(env, fps, bpm_hint, spread=0.03):
    """Best tempo near the hint and the phase of its beat grid."""
    best = (0, bpm_hint, 0.0)
    for bpm in np.arange(bpm_hint * (1 - spread), bpm_hint * (1 + spread), 0.02):
        beat = 60 / bpm
        idx = np.round(np.arange(0, len(env) / fps - beat, beat) * fps).astype(int)
        for ph in range(int(beat * fps)):
            k = idx + ph
            k = k[k < len(env)]
            sc = env[k].mean()
            if sc > best[0]:
                best = (sc, bpm, ph / fps)
    return best[1], best[2]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('audio')
    ap.add_argument('--bpm', type=float, required=True, help='tempo hint; the search looks within 3%%')
    ap.add_argument('--phrase', type=int, default=8, help='bars per phrase; sections change on phrase lines')
    ap.add_argument('--threshold', type=float, default=2.5, help='dB change in level that starts a new section')
    ap.add_argument('--out')
    ap.add_argument('--report', action='store_true')
    a = ap.parse_args()

    sr, x = load(a.audio)
    dur = len(x) / sr
    env, kick, fps = onsets(x, sr)
    bpm, phase = grid(env, fps, a.bpm)
    beat = 60 / bpm
    # downbeat: the beat of four whose kicks land hardest
    beats = phase + np.arange(0, dur - phase, beat)
    strength = [kick[np.round(beats[k::4] * fps).astype(int).clip(0, len(kick) - 1)].mean() for k in range(4)]
    offset = phase + beat * int(np.argmax(strength))
    bar = beat * 4
    nbars = int((dur - offset) / bar)
    levels = []
    for b in range(nbars):
        seg = x[int((offset + b * bar) * sr):int((offset + (b + 1) * bar) * sr)]
        levels.append(round(float(20 * np.log10(np.sqrt((seg ** 2).mean()) + 1e-9)), 2))
    # sections: whole phrases, split where the phrase level moves by more than the threshold
    phr = [float(np.mean(levels[i:i + a.phrase])) for i in range(0, nbars, a.phrase)]
    cuts = [0] + [i for i in range(1, len(phr)) if abs(phr[i] - phr[i - 1]) >= a.threshold] + [len(phr)]
    loud = max(phr)
    sections = []
    for k in range(len(cuts) - 1):
        b0, b1 = cuts[k] * a.phrase, min(nbars, cuts[k + 1] * a.phrase)
        lv = float(np.mean(levels[b0:b1]))
        rising = k + 1 < len(cuts) - 1 and phr[cuts[k + 1]] > lv + a.threshold
        if k == 0 and lv < loud - 3:
            name = 'intro'
        elif k == len(cuts) - 2 and lv < loud - 3:
            name = 'outro'
        elif lv >= loud - 2.5:
            name = 'drop'
        elif rising:
            name = 'build'
        else:
            name = 'break'
        sections.append({'name': name, 'from': round(offset + b0 * bar, 3), 'to': round(offset + b1 * bar, 3),
                         'bars': [b0, b1], 'level': round(lv, 2)})
    out = {'bpm': round(bpm, 3), 'beat': round(beat, 5), 'bar': round(bar, 5), 'offset': round(offset, 4),
           'duration': round(dur, 3), 'bars': levels, 'sections': sections}
    if a.out:
        with open(a.out, 'w') as f:
            json.dump(out, f, indent=1)
    if a.report or not a.out:
        print(f"{os.path.basename(a.audio)}: {dur:.2f} s, {bpm:.2f} BPM, first downbeat at {offset:.3f} s, {nbars} bars")
        for s in sections:
            print(f"  {s['name']:6s} bars {s['bars'][0]:3d}-{s['bars'][1]:3d}  {s['from']:7.2f}-{s['to']:7.2f} s  {s['level']:6.1f} dB")


if __name__ == '__main__':
    main()
