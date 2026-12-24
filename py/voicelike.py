#!/usr/bin/env python3
"""voicelike: say a recorded line again in the synth's own voice.

    voicelike.py measure recording.mp3 --start 0.3 --end 2.1 --out line.json
    voicelike.py say line.json --out line.wav [--like recording.mp3 --start 0.3 --end 2.1]

measure follows a voice through a line, every 5 ms: its pitch, whether it is voiced, and how loud it is in each
of 30 bands from low to high, which is the shape the mouth gives it. Sound that is there all through, a hum or a
hiss behind the voice, is taken off. It keeps these as a track. say makes the line again from a track, as a
vocoder does: the synth's own buzz at that pitch, and noise where the line was unvoiced, made as loud in each
band as the line was. It has the tune, the timing and the words of the recording, in a voice that is the synth's
and not the speaker's. None of the recording's sound is in it. With --like it also says how near the two are.

    import voicelike
    track = voicelike.measure(x, rate)          # x a mono float array
    y = voicelike.say(track)                    # at synth.SR

A track has no sound in it, so it can be reworked before it is said. stretch(track, spans) draws out or hurries
stretches of it, a vowel held three times as long, and join(tracks, gap) makes one line of several.
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import wave

import numpy as np
from scipy import signal

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import synth as S  # noqa: E402

HOP, BANDS, LOW, HIGH = 0.005, 30, 90.0, 9000.0


def load(path, start=0.0, end=None, rate=22050):
    """A stretch of a recording as a mono float array at `rate`, by way of afconvert or else ffmpeg."""
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, 'whole.wav')
        if shutil.which('afconvert'):
            subprocess.run(['afconvert', '-f', 'WAVE', '-d', f'LEI16@{rate}', '-c', '1', path, wav], check=True)
        elif shutil.which('ffmpeg'):
            subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', path, '-ar', str(rate), '-ac', '1', wav], check=True)
        else:
            raise SystemExit('reading a recording needs afconvert or ffmpeg')
        w = wave.open(wav)
        w.setpos(min(w.getnframes(), int(start * rate)))
        n = w.getnframes() - w.tell() if end is None else int((end - start) * rate)
        return np.frombuffer(w.readframes(n), np.int16).astype(float) / 32768


def _bank(rate):
    """The bands: a filter for each, evenly spaced by ear from LOW to HIGH."""
    edges = np.geomspace(LOW, min(HIGH, rate * 0.45), BANDS + 1)
    return [signal.butter(2, [a, b], 'band', fs=rate, output='sos') for a, b in zip(edges[:-1], edges[1:])]


def _loud(x, rate):
    """How loud a signal is from moment to moment, smoothed over a 50th of a second, which keeps the knock of a
    consonant."""
    return np.sqrt(np.maximum(signal.sosfiltfilt(signal.butter(2, 50, 'low', fs=rate, output='sos'), x * x), 0))


def _pitch(x, rate, n, lowest=70, highest=480):
    """The pitch at each of n frames, and how sure it is (0 to 1). Each frame offers its strongest repeats, an
    octave lower being taken where it is nearly as strong, and the path through them that leaps least is kept."""
    low = signal.sosfiltfilt(signal.butter(4, 1000, 'low', fs=rate, output='sos'), x)
    win, hop, lo, hi = int(0.045 * rate), int(HOP * rate), int(rate / highest), int(rate / lowest)
    cands = []
    for i in range(n):
        seg = low[max(0, i * hop - win // 2):i * hop + win // 2]
        if len(seg) < hi * 2:
            seg = np.pad(seg, (0, hi * 2 - len(seg)))
        seg = seg - seg.mean()
        ac = signal.correlate(seg, seg, 'full', 'fft')[len(seg) - 1:]
        ac = ac / (ac[0] + 1e-12)
        peaks, _ = signal.find_peaks(ac[lo:hi])
        peaks = sorted(peaks + lo, key=lambda k: -ac[k])[:4] or [lo]
        # twice a repeat is a repeat too: where it is nearly as strong, it is the true one
        lower = [int(np.argmax(ac[2 * k - 3:2 * k + 4]) + 2 * k - 3) for k in peaks if 2 * k + 4 < hi]
        seen = {}
        for k in peaks + [k for k in lower if ac[k] > 0.8 * ac[k // 2]]:
            seen[k] = float(np.clip(ac[k], 0, 1)) + (0.06 if k in lower else 0)
        cands.append([(rate / k, s) for k, s in seen.items()])
    cost, back = [[-s for f, s in cands[0]]], []
    for i in range(1, n):
        row, ptr = [], []
        for f, s in cands[i]:
            steps = [cost[-1][j] + 3.0 * abs(np.log2(f / g)) for j, (g, t) in enumerate(cands[i - 1])]
            j = int(np.argmin(steps))
            row.append(steps[j] - s)
            ptr.append(j)
        cost.append(row)
        back.append(ptr)
    j = int(np.argmin(cost[-1]))
    path = [j]
    for ptr in reversed(back):
        j = ptr[j]
        path.append(j)
    path.reverse()
    return np.array([cands[i][j][0] for i, j in enumerate(path)]), np.array([min(1.0, cands[i][j][1]) for i, j in enumerate(path)])


def measure(x, rate, clean=1.15):
    """A track of a recorded line: every HOP seconds its pitch, how surely it is voiced, and its loudness in each
    band. `clean` is how many times the steady sound behind the voice, band by band, is taken off."""
    x = np.asarray(x, float)
    hop, n = int(HOP * rate), int(len(x) / (HOP * rate))
    at = (np.arange(n) * hop + hop // 2).clip(0, len(x) - 1)
    bands = np.array([_loud(signal.sosfiltfilt(sos, x), rate)[at] for sos in _bank(rate)])
    # what is there all the time is not the voice
    floor = np.percentile(bands, 8, axis=1, keepdims=True)
    bands = np.maximum(bands - clean * floor, 0)
    level = np.sqrt((bands ** 2).sum(0))
    pitch, sure = _pitch(x, rate, n)
    voiced = np.clip((sure - 0.35) / 0.25, 0, 1) * (level > 0.05 * level.max())
    voiced = signal.medfilt(voiced, 9)
    # the pitch runs on through the unvoiced stretches from the voiced ones either side
    ok = voiced > 0.5
    if ok.sum() > 2:
        pitch = np.interp(np.arange(n), np.flatnonzero(ok), pitch[ok])
    pitch = signal.medfilt(pitch, 7)
    top = bands.max() or 1
    return {'hop': HOP, 'seconds': round(len(x) / rate, 3), 'low': LOW, 'high': float(min(HIGH, rate * 0.45)),
            'pitch': [round(float(q), 1) for q in pitch], 'voiced': [round(float(q), 2) for q in voiced],
            'bands': [[round(float(q), 4) for q in row] for row in bands / top]}


def stretch(track, spans):
    """A track with stretches of it drawn out or hurried. Each of `spans` is (start, end, times), in seconds of
    the track, and what is outside them is left as it was. A vowel held longer is the same vowel at the same
    pitch, since there is no sound in a track to slow."""
    hop, n = track['hop'], len(track['pitch'])
    # how many new frames each old one lasts, and so where its middle falls in the new track
    lasts = np.ones(n)
    for start, end, times in spans:
        lasts[int(round(start / hop)):int(round(end / hop))] = times
    ends = np.cumsum(lasts)
    m = int(round(ends[-1]))
    src = np.interp(np.arange(m) + 0.5, ends - lasts / 2, np.arange(n))
    take = lambda row: [round(float(q), 4) for q in np.interp(src, np.arange(n), row)]
    return {**track, 'seconds': round(m * hop, 3), 'pitch': take(track['pitch']), 'voiced': take(track['voiced']),
            'bands': [take(row) for row in track['bands']]}


def join(tracks, gap=0.0):
    """Tracks said one after another as one line, with `gap` seconds of quiet between each and the next."""
    quiet = int(round(gap / tracks[0]['hop']))
    pitch, voiced, bands = [], [], [[] for _ in tracks[0]['bands']]
    for i, track in enumerate(tracks):
        if i and quiet:
            pitch += [pitch[-1]] * quiet
            voiced += [0.0] * quiet
            for row in bands:
                row += [0.0] * quiet
        pitch += list(track['pitch'])
        voiced += list(track['voiced'])
        for row, more in zip(bands, track['bands']):
            row += list(more)
    return {**tracks[0], 'seconds': round(len(pitch) * tracks[0]['hop'], 3), 'pitch': pitch, 'voiced': voiced, 'bands': bands}


def say(track, lift=1.0, breath=0.7, bright=0.3, air=3200.0):
    """The line of a track, said by the synth. Its buzz, a tone with every harmonic, follows the track's pitch
    where the line was voiced, and noise stands in where it was not. Both go through the same bands as the line
    did and are made as loud in each. `lift` raises or lowers the pitch, and `breath` is how much noise there is.
    A voice made this way is dull beside the one it follows, so two things clear it: the bands above about 800 Hz
    are lifted, more the higher they are, by `bright`, and above `air` the bands are filled with noise and not
    buzz, as the hiss of real speech is."""
    rate, n, dur = S.SR, len(track['pitch']), track['seconds']
    m = int(dur * rate)
    u, at = (np.arange(n) + 0.5) / n, (np.arange(m) + 0.5) / m
    f = np.interp(at, u, track['pitch']) * lift
    # the throat's buzz: harmonics falling away, a little unsteady as a throat is
    f = f * (1 + 0.01 * signal.sosfilt(S.lp(8), S.noise(m)) / 0.05)
    phase = 2 * np.pi * np.cumsum(f) / rate
    buzz = np.zeros(m)
    for k in range(1, int(9000 / f.min()) + 1):
        buzz += np.where(k * f < rate * 0.45, 1.0 / k, 0) * np.sin(k * phase)
    v = np.interp(at, u, track['voiced'])
    hiss = S.noise(m)
    src = v * buzz / (np.sqrt(np.mean(buzz ** 2)) + 1e-9) + breath * (1 - 0.85 * v) * hiss
    edges = np.geomspace(track['low'], track['high'], len(track['bands']) + 1)
    y = np.zeros(m)
    for row, a, b in zip(track['bands'], edges[:-1], edges[1:]):
        mid = np.sqrt(a * b)
        # how far this band is noise and not buzz, and how much it is lifted
        w = float(np.clip((mid - air * 0.75) / (air * 0.6), 0, 1))
        row = np.array(row) * min(3.0, max(1.0, mid / 800.0) ** bright)
        part = signal.sosfiltfilt(signal.butter(2, [a, b], 'band', fs=rate, output='sos'), (1 - w) * src + w * hiss)
        # as loud as the line was in this band, and where the synth has next to nothing in it, left quiet
        have = _loud(part, rate)
        y += part * np.interp(at, u, row) / np.maximum(have, 0.25 * np.sqrt(np.mean(part ** 2)) + 1e-9)
    k = int(0.01 * rate)
    y[:k] *= np.linspace(0, 1, k)
    y[-k:] *= np.linspace(1, 0, k)
    return y / (np.abs(y).max() or 1)


def likeness(x, rate, y):
    """How near a said line is to the recorded one, 0 to 1: the match of their loudness band by band and moment
    by moment."""
    y = signal.resample_poly(y, rate, S.SR)[:len(x)]
    x = x[:len(y)]
    spec = lambda q: np.log1p(30 * np.abs(signal.stft(q, rate, nperseg=512, noverlap=384)[2][2:190]))
    a, b = spec(x / (np.abs(x).max() or 1)), spec(y / (np.abs(y).max() or 1))
    cuts = np.unique(np.geomspace(1, a.shape[0], 25).astype(int))
    band = lambda q: np.array([q[i:j].mean(0) for i, j in zip(cuts[:-1], cuts[1:])])
    a, b = band(a), band(b)
    a, b = a - a.mean(), b - b.mean()
    return float((a * b).sum() / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-9))


def write(path, y, rate=None):
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate or S.SR)
        w.writeframes((np.clip(y, -1, 1) * 32767).astype(np.int16).tobytes())


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('what', choices=['measure', 'say'])
    ap.add_argument('source', help='a recording to measure, or a track to say')
    ap.add_argument('--start', type=float, default=0.0)
    ap.add_argument('--end', type=float)
    ap.add_argument('--out', required=True)
    ap.add_argument('--like', help='with say: the recording to compare with')
    ap.add_argument('--lift', type=float, default=1.0)
    a = ap.parse_args()
    if a.what == 'measure':
        track = measure(load(a.source, a.start, a.end), 22050)
        json.dump(track, open(a.out, 'w'))
        print(f"{a.out}: {track['seconds']} s, {len(track['pitch'])} frames, pitch {min(track['pitch']):.0f} to {max(track['pitch']):.0f} Hz, voiced {np.mean(track['voiced']):.0%}")
    else:
        y = say(json.load(open(a.source)), a.lift)
        write(a.out, y * 0.85)
        note = f', likeness to the recording {likeness(load(a.like, a.start, a.end), 22050, y):.2f}' if a.like else ''
        print(f'{a.out}: {len(y) / S.SR:.2f} s{note}')


if __name__ == '__main__':
    main()
