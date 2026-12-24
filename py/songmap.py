#!/usr/bin/env python3
"""songmap: the shape of an existing song, for cutting a film to it. Finds the tempo near a hint, the first
downbeat, the level of every bar, and splits the song into sections where the energy changes, labelled
intro, build, drop, break or outro. Writes JSON a film can read as a text global.

    py/songmap.py song.mp3 --bpm 125 --out songmap.json
    py/songmap.py song.wav --bpm 125 --phrase 8 --out songmap.json --report

    py/songmap.py song.wav --bpm 130 --fit stems/htdemucs_6s/song/drums.wav --out songmap.json --report
    py/songmap.py song.wav --bpm 130 --levels
    py/songmap.py song.wav --bpm 130 --builds stems/htdemucs/song

--fit lays a line through the attack of every beat in a drum stem, for a tempo and first downbeat good to a few
milliseconds, and says how far the beats miss it. Misses of a few milliseconds mean the song is on a steady grid from
start to end. More, or a grid that bends, its middle early or late beside its ends, means it isn't.

--levels prints each bar's low, mid and high level in dB, then the lows and the highs in each sixteenth of it as digits
from 0 to 9, for seeing where a kick drops out, a fill starts or the hats come in.

--builds lists where the song tightens and lets go, from a folder with its drums and bass stems: the bass leaving and
coming back, the drums hitting twice as often, a hush, and the drop after it, each with its time, bar and beat.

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


def fit(path, beat, phase):
    """The beat grid drawn through the attacks of a drum stem: beat, phase, beats used, median miss and bend in s."""
    sr, x = load(path)
    e = np.abs(signal.sosfiltfilt(signal.butter(4, [1500, 9000], 'band', fs=sr, output='sos'), x))
    ks, ts = [], []
    for k in range(int((len(x) / sr - phase) / beat)):
        a = max(0, int((phase + k * beat - 0.05) * sr))
        w = e[a:a + int(0.1 * sr)]
        if len(w) and w.max() > 0.1 * np.percentile(e, 99.9):
            ks.append(k)
            ts.append((a + int(np.argmax(w > 0.35 * w.max()))) / sr)
    k, t = np.array(ks), np.array(ts)
    if len(k) < 16:
        raise SystemExit(f'only {len(k)} beats have an attack in {path}, too few to fit')
    for _ in range(6):
        line = np.polyfit(k, t, 1)
        miss = np.abs(t - np.polyval(line, k))
        keep = miss < max(0.003, 2.5 * np.median(miss))
        if keep.all():
            break
        k, t = k[keep], t[keep]
    line = np.polyfit(k, t, 1)
    off = t - np.polyval(line, k)
    third = max(1, len(k) // 3)
    bend = np.median(off[-third:]) + np.median(off[:third]) - 2 * np.median(off[third:-third] if len(k) > 2 * third else off)
    return line[0], line[1], len(k), float(np.median(np.abs(off))), float(bend / 2)


def print_levels(x, sr, offset, bar, nbars):
    band = lambda lo, hi: signal.sosfilt(signal.butter(4, [lo, hi], 'band', fs=sr, output='sos'), x)
    low, mid, high = band(35, 120), band(300, 2500), band(6000, 15000)

    def db(v, b, i=0, n=1):
        s = v[int((offset + (b + i / n) * bar) * sr):int((offset + (b + (i + 1) / n) * bar) * sr)]
        return 20 * np.log10(np.sqrt(np.mean(s ** 2)) + 1e-6) if len(s) else -120
    digits = lambda v, b, floor, step: ''.join(str(int(np.clip((db(v, b, i, 16) - floor) / step, 0, 9))) for i in range(16))
    print(' bar    time   low   mid  high  low by sixteenth  high by sixteenth')
    for b in range(nbars):
        print(f'{b:4d} {offset + b * bar:7.2f} {db(low, b):5.0f} {db(mid, b):5.0f} {db(high, b):5.0f}  {digits(low, b, -40, 4)}  {digits(high, b, -60, 4)}')


def print_builds(folder, x, sr, offset, beat):
    stem = {}
    for name in ('drums', 'bass'):
        rate, v = load(os.path.join(folder, name + '.wav'))
        stem[name] = v if rate == sr else signal.resample_poly(v, sr, rate)
    n = int((min(len(x), *(len(v) for v in stem.values())) / sr - offset) / beat)

    def db(v):
        at = [v[int((offset + b * beat) * sr):int((offset + (b + 1) * beat) * sr)] for b in range(n)]
        return np.array([20 * np.log10(np.sqrt(np.mean(s ** 2)) + 1e-5) for s in at])
    mix, bass = db(x), db(stem['bass'])
    hop = 256
    frames = stem['drums'][:len(stem['drums']) // hop * hop].reshape(-1, hop)
    env = np.sqrt((frames ** 2).mean(1))
    rise = np.maximum(0, np.diff(np.log(env + 0.02 * env.max())))
    hits, last = np.zeros(n), -1.0
    for i in range(1, len(rise) - 1):
        t = (i + 1) * hop / sr
        if rise[i] > 0.35 and rise[i] >= rise[i - 1] and rise[i] >= rise[i + 1] and t - last > beat * 0.11:
            last, b = t, int((t + 0.02 - offset) / beat)
            if 0 <= b < n:
                hits[b] += 1
    found = []
    # the bass is out when it is far under its usual level for a bar or more
    there = bass > np.percentile(bass, 80) - 18
    start = 0
    for b in range(1, n + 1):
        if b == n or there[b] != there[start]:
            if not there[start] and b - start >= 4 and start:
                found.append((start, 'bass out'))
                if b < n:
                    found.append((b, f'bass back after {b - start} beats'))
            start = b
    # the drums' usual hits to a beat over a bar, against the bar before
    for b in range(4, n - 3):
        was, now = np.median(hits[b - 4:b]), np.median(hits[b:b + 4])
        if was and now >= 2 * was and hits[b] >= 2 * was and not (found and any(e == b - 1 and 'drums' in w for e, w in found)):
            found.append((b, f'drums {was:g} to {now:g} hits a beat'))
    quiet = np.array([b >= 4 and mix[b] < np.median(mix[b - 4:b]) - 8 for b in range(n)])
    for b in range(4, n - 4):
        if quiet[b] and not quiet[b - 1]:
            found.append((b, f'hush, {mix[b] - np.median(mix[b - 4:b]):.0f} dB'))
    jump = np.array([mix[b:b + 4].mean() - mix[b - 4:b].mean() if 4 <= b <= n - 4 else 0 for b in range(n)])
    for b in range(4, n - 4):
        if jump[b] >= 4 and jump[b] == jump[max(0, b - 4):b + 5].max() and mix[b] - mix[b - 1] > 2:
            found.append((b, f'drop, +{jump[b]:.0f} dB'))
    print('  time    bar  beat')
    for b, what in sorted(found):
        t = offset + b * beat
        print(f'{int(t // 60)}:{t % 60:05.2f} {b // 4:5d} {b % 4 + 1:3d}   {what}')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('audio')
    ap.add_argument('--bpm', type=float, required=True, help='tempo hint; the search looks within 3%%')
    ap.add_argument('--phrase', type=int, default=8, help='bars per phrase; sections change on phrase lines')
    ap.add_argument('--threshold', type=float, default=2.5, help='dB change in level that starts a new section')
    ap.add_argument('--out')
    ap.add_argument('--report', action='store_true')
    ap.add_argument('--fit', metavar='DRUMS', help='a drum stem to fit the beat grid to, to a few milliseconds')
    ap.add_argument('--levels', action='store_true', help="print each bar's levels, and its lows and highs by sixteenth")
    ap.add_argument('--builds', metavar='STEMS', help='list the builds, hushes and drops, from a folder with drums.wav and bass.wav')
    a = ap.parse_args()

    sr, x = load(a.audio)
    dur = len(x) / sr
    env, kick, fps = onsets(x, sr)
    bpm, phase = grid(env, fps, a.bpm)
    beat = 60 / bpm
    if a.fit:
        beat, phase, used, miss, bend = fit(a.fit, beat, phase)
        bpm, phase = 60 / beat, phase % beat
        print(f'fitted to {used} beats: {bpm:.4f} BPM, half of them within {1000 * miss:.1f} ms, bend {1000 * bend:+.1f} ms')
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
    if a.levels:
        print_levels(x, sr, offset, bar, nbars)
    if a.builds:
        print_builds(a.builds, x, sr, offset, beat)
    if a.report or not (a.out or a.levels or a.builds):
        print(f"{os.path.basename(a.audio)}: {dur:.2f} s, {bpm:.2f} BPM, first downbeat at {offset:.3f} s, {nbars} bars")
        for s in sections:
            print(f"  {s['name']:6s} bars {s['bars'][0]:3d}-{s['bars'][1]:3d}  {s['from']:7.2f}-{s['to']:7.2f} s  {s['level']:6.1f} dB")


if __name__ == '__main__':
    main()
