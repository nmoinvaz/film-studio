#!/usr/bin/env python3
"""dialogue: spoken lines laid over a film's music and effects so every word is heard, and subtitles timed to them.

    dialogue.py check lines.json --bed score.wav                    which lines would be hard to hear as they are
    dialogue.py mix lines.json --bed score.wav --bed fx.wav --out mix.wav
    dialogue.py srt lines.json --out film.srt

lines.json is a list with one entry for each line. Files are found beside it, at any rate, mono or stereo:

    [{ "file": "voices/anna-1.wav", "at": 2.4, "text": "It was here a minute ago." },
     { "file": "voices/ben-1.wav", "at": 5.1, "text": "Then look again.", "who": "Ben", "as": "radio" }]

    at     when the recording starts, in seconds of the film
    text   what is said, for the subtitles; a line without it gets none
    who    who says it, for the report
    name   put before the words in the subtitle, for a speaker who is out of sight
    as     'radio' or 'speaker', to have the voice come over one
    gain   louder or quieter than the other lines, 1 by default
    pan    -1 left to 1 right

mix brings every line to one loudness, measured where the ear hears words (300 to 5000 Hz) and only while someone is
speaking, so a deep voice and a bright one come out alike. A dull recording has its clear part lifted, and words that
trail off are brought up. While a line is spoken the beds step back until they are --under dB below it. The speech is
then set to --lufs. Both mix and check say how far each line is from the usual level and how far it stands above
everything else, name the ones that are hard to hear, and exit 1 if there are any.

srt times each subtitle to where the voice starts and stops in its recording, keeps it up long enough to read, breaks
long ones in two where the sense allows, and names any that go by too fast.
"""
import argparse
import json
import os
import sys
import wave

import numpy as np
from scipy import ndimage, signal

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import audioreport  # noqa: E402

SR = 44100
LEVEL = 0.1      # the loudness every line is brought to while mixing, before the mix is set to its LUFS
OFF = 1.5        # a line this many dB from the usual level stands out
ABOVE = 11       # a line needs to stand this many dB above the rest to be easy to follow
WIDTH, SPEED = 42, 19       # a subtitle's longest row in letters, and how many letters a second are easy to read


# ------------------------------------------------------------------ listening
def band(x, lo=None, hi=None):
    """x with only what lies between lo and hi Hz, either of which may be left out."""
    kind, edges = ('band', [lo, hi]) if lo and hi else ('high', lo) if lo else ('low', hi)
    return signal.sosfilt(signal.butter(2, edges, kind, fs=SR, output='sos'), x)


def words(x):
    """The part of a sound that words are understood by."""
    return band(x, 300, 5000)


def envelope(x, seconds):
    """How loud x is from moment to moment, smoothed over `seconds`."""
    w = np.hanning(max(3, int(seconds * SR)))
    return np.sqrt(np.maximum(signal.oaconvolve(x * x, w / w.sum(), 'same'), 0) + 1e-12)


def speech_level(x):
    """How loud a line's words are, leaving out the pauses between them."""
    e = envelope(words(x), 0.08)
    return float(np.sqrt(np.mean(e[e > 0.18 * e.max()] ** 2)))


def spoken(x):
    """Where the voice starts and stops in a line, in seconds, to a hundredth."""
    k = SR // 100
    e = np.sqrt((x[:len(x) // k * k].reshape(-1, k) ** 2).mean(1)) if len(x) >= k else np.zeros(1)
    on = np.flatnonzero(e > 0.03 * e.max())
    return (on[0] / 100, (on[-1] + 1) / 100) if len(on) else (0.0, len(x) / SR)


def db(v):
    return 20 * np.log10(max(float(v), 1e-9))


def rms(x):
    return float(np.sqrt(np.mean(x ** 2))) if len(x) else 0.0


# ------------------------------------------------------------------ treating a voice
def clear(x):
    """A recorded voice made easy to follow: rumble taken off, a dull voice's clear part lifted, and the words that
    trail off brought up toward the rest."""
    x = band(x, 85)
    low, high = band(x, 250, 1000), band(x, 1300, 5500)
    dull = db(rms(low)) - db(rms(high))
    x = x + high * (10 ** (np.clip(dull - 5, 0, 9) / 20) - 1)
    e, usual = envelope(words(x), 0.16), speech_level(x)
    g = np.clip(usual / np.maximum(e, 0.12 * usual), 0.6, 3.6) ** 0.75
    g[e < 0.05 * e.max()] = 1       # leave the breath and the room between words alone
    w = np.hanning(int(0.06 * SR))
    return x * ndimage.convolve1d(g, w / w.sum(), mode='nearest')


def radio(x):
    """A voice over a radio: a narrow band, driven hard."""
    y = band(x, 240, 6800)
    return np.tanh(2 * y / (rms(y) + 1e-9))


def speaker(x, seed=7):
    """A voice from a loudspeaker in a hard room."""
    y, n = band(x, 220, 6800), int(0.8 * SR)
    room = band(np.random.default_rng(seed).standard_normal(n), 200, 5000) * np.exp(-6 * np.arange(n) / n)
    wet = signal.oaconvolve(y, room)
    return np.pad(y, (0, n - 1)) + wet * 0.2 * np.abs(y).max() / (np.abs(wet).max() + 1e-9)


VOICES = {'radio': radio, 'speaker': speaker}


def level(x, to=LEVEL):
    """x at one loudness for its words, its sharpest peaks rounded off."""
    x = 0.8 * np.tanh(x * to / (speech_level(x) + 1e-12) / 0.8)
    return x * to / (speech_level(x) + 1e-12)


# ------------------------------------------------------------------ the mix
def load(path):
    """A sound file as stereo at SR."""
    x, sr = audioreport.read(path)
    return x if sr == SR else signal.resample_poly(x, SR, sr, axis=0)


def read_lines(path):
    """The lines of a lines.json in the order they are spoken, each with its voice as a mono array in 'x'."""
    base = os.path.dirname(os.path.abspath(path))
    with open(path, encoding='utf-8') as f:
        lines = json.load(f)
    for l in lines:
        l['x'] = load(os.path.join(base, l['file'])).mean(1)
        if not len(l['x']) or np.abs(l['x']).max() < 1e-5:
            raise SystemExit(f"{l['file']} is silent")
        if l.get('as') and l['as'] not in VOICES:
            raise SystemExit(f"{l['file']}: no voice called {l['as']}, only {' and '.join(VOICES)}")
    return sorted(lines, key=lambda l: l['at'])


def lay(lines, n):
    """The lines on one stereo track n samples long."""
    out = np.zeros((n, 2))
    for l in lines:
        i, p, g = int(l['at'] * SR), l.get('pan', 0), l.get('gain', 1)
        x = l['x'][:max(0, n - i)] * g
        out[i:i + len(x), 0] += x * np.cos((p + 1) * np.pi / 4) * np.sqrt(2)
        out[i:i + len(x), 1] += x * np.sin((p + 1) * np.pi / 4) * np.sqrt(2)
    return out


def duck(bed, lines, under=15.5, most=0.4):
    """The bed stepping back while each line is spoken, until what it has where words are heard lies `under` dB below
    the voice. It always goes down to `most` of itself at least, so a quiet bed makes room as well."""
    step = SR // 100
    speaking = np.zeros(len(bed) // step + 2)
    for l in lines:
        a, b = spoken(l['x'])
        speaking[max(0, int((l['at'] + a - 0.05) * 100)):int((l['at'] + b + 0.1) * 100)] = 1
    w = np.hanning(33)
    speaking = np.convolve(speaking, w / w.sum(), 'same')
    e = envelope(words(bed.mean(1)), 0.3)[::step]
    want = np.minimum(most, LEVEL * 10 ** (-under / 20) / np.maximum(e, 1e-6))
    g = 1 - speaking[:len(e)] * (1 - want)
    return bed * np.interp(np.arange(len(bed)) / step, np.arange(len(g)), g)[:, None]


def limit(x, ceiling=0.85):
    """x with its peaks held under the ceiling by turning it down just before each one."""
    k = int(0.005 * SR) * 2 + 1
    need = np.minimum(1, ceiling / np.maximum(np.abs(x).max(1), 1e-9))
    w = np.hanning(k + 2)[1:-1]
    return x * ndimage.convolve1d(ndimage.minimum_filter1d(need, k, mode='nearest'), w / w.sum(), mode='nearest')[:, None]


def measure(lines, voice, rest, usual):
    """How each line comes out: dB from the usual level, dB above everything else, and whether it is hard to hear."""
    vw, rw, out = words(voice.mean(1)), words(rest.mean(1)), []
    for l in lines:
        a, b = (int((l['at'] + s) * SR) for s in spoken(l['x']))
        side = db(np.cos(l.get('pan', 0) * np.pi / 4))      # what a panned voice loses when its channels are averaged
        off = db(speech_level(voice[a:b].mean(1))) - db(usual * l.get('gain', 1)) - side
        over = db(rms(vw[a:b])) - db(rms(rw[a:b])) - side
        out.append({'at': l['at'], 'who': l.get('who', ''), 'file': l['file'], 'off': off, 'above': over, 'hard': abs(off) > OFF or over < ABOVE})
    return out


def report(rows):
    """Print the measures and return how many lines are hard to hear."""
    print(f"{'at':>8} {'level':>9} {'above the rest':>15}   line")
    for r in rows:
        above = 'alone' if r['above'] > 60 else f"{r['above']:.1f} dB"
        print(f"{r['at']:7.2f}s {r['off']:+6.1f} dB {above:>15}   {r['who'] + '  ' if r['who'] else ''}{r['file']}{'   HARD TO HEAR' if r['hard'] else ''}")
    hard = sum(r['hard'] for r in rows)
    print(f'{len(rows)} lines, {hard} hard to hear')
    return hard


def beds(paths, lines, seconds=None):
    """The beds summed on one stereo track, as long as the longest of them or as the last line needs."""
    xs = [load(p) for p in paths]
    n = int(seconds * SR) if seconds else max([len(x) for x in xs] + [int((l['at'] + 0.5) * SR) + len(l['x']) for l in lines])
    out = np.zeros((n, 2))
    for x in xs:
        out[:min(n, len(x))] += x[:n]
    return out


def mix(lines, bed, lufs=-16.0, under=15.5):
    """The finished mix as a stereo array at SR, and the measures of its lines. The voices in `lines` are treated in
    place."""
    for l in lines:
        x = clear(l['x'])
        l['x'] = level(VOICES[l['as']](x) if l.get('as') else x)
    voice, bed = lay(lines, len(bed)), duck(bed, lines, under)
    rows = measure(lines, voice, bed, LEVEL)
    gain = 10 ** ((lufs - audioreport.lufs(voice, SR)) / 20)
    return limit((voice + bed) * gain), rows


def write(path, x):
    with wave.open(path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes())


# ------------------------------------------------------------------ subtitles
# words that read badly at the end of a row, cut off from what follows
JOINED = {'the', 'a', 'an', 'to', 'of', 'in', 'on', 'at', 'my', 'your', 'and', 'or', 'but', 'mr.', 'mrs.', 'dr.', "i'm", "we're"}


def wrap(text, width=WIDTH):
    """A subtitle on one row if it fits, else on two, broken where the sense allows and the rows are near even."""
    if len(text) <= width:
        return text
    w, best = text.split(), None
    for i in range(1, len(w)):
        a, b = ' '.join(w[:i]), ' '.join(w[i:])
        cost = abs(len(a) - len(b)) + 60 * (max(len(a), len(b)) > width)
        cost += -16 if a[-1] in '.!?' else -11 if a[-1] in ',;:' else 14 if w[i - 1].lower() in JOINED else 0
        if best is None or cost < best[0]:
            best = (cost, a + '\n' + b)
    return best[1] if best else text


def subtitles(lines, width=WIDTH, speed=SPEED):
    """[start, end, text, problem] for each line with text. A subtitle comes on just before the voice and stays until
    it can be read, but never into the next one."""
    out = []
    for l in lines:
        if l.get('text'):
            a, b = spoken(l['x'])
            out.append([max(0, l['at'] + a - 0.04), l['at'] + b, wrap((l['name'] + ': ' if l.get('name') else '') + l['text'], width)])
    for i, c in enumerate(out):
        stop, room = c[1], out[i + 1][0] - 0.08 if i + 1 < len(out) else 1e9
        c[1] = max(min(max(stop + 0.35, c[0] + 1.1, c[0] + len(c[2]) / speed), room), c[0] + 0.1)
        rate, rows = len(c[2]) / (c[1] - c[0]), c[2].split('\n')
        c.append(', '.join(p for p, bad in (('goes off before the voice does', c[1] < stop), (f'{rate:.0f} letters a second', rate > speed + 2),
                                            (f'a row of {max(map(len, rows))} letters', max(map(len, rows)) > width)) if bad))
    return out


def srt(cues):
    ms = lambda t: int(round(t * 1000))
    code = lambda m: f'{m // 3600000:02d}:{m // 60000 % 60:02d}:{m // 1000 % 60:02d},{m % 1000:03d}'
    return ''.join(f'{i}\n{code(ms(a))} --> {code(ms(b))}\n{text}\n\n' for i, (a, b, text, _) in enumerate(cues, 1))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)
    for name, about in (('check', 'say which lines would be hard to hear'), ('mix', 'mix the lines over the beds'), ('srt', 'write subtitles')):
        p = sub.add_parser(name, help=about)
        p.add_argument('lines')
        if name != 'srt':
            p.add_argument('--bed', action='append', default=[], help='music, effects or room tone from the start of the film; repeat for more')
        if name != 'check':
            p.add_argument('--out', required=True)
        if name == 'mix':
            p.add_argument('--seconds', type=float, help="the film's length (default: the longest bed's, or the last line's end)")
            p.add_argument('--lufs', type=float, default=-16.0, help='loudness of the speech (default -16)')
            p.add_argument('--under', type=float, default=15.5, help='dB the beds step back to below a voice (default 15.5)')
    a = ap.parse_args()
    lines = read_lines(a.lines)
    if not lines:
        raise SystemExit(f'{a.lines} has no lines')
    if a.cmd == 'srt':
        cues = subtitles(lines)
        with open(a.out, 'w', encoding='utf-8') as f:
            f.write(srt(cues))
        for start, _, text, problem in cues:
            if problem:
                print(f'{start:7.2f}s  {problem}: {text!r}')
        print(f'{a.out}: {len(cues)} subtitles, {sum(bool(c[3]) for c in cues)} to look at')
        return
    if a.cmd == 'check':
        bed = beds(a.bed, lines)
        usual = float(np.median([speech_level(l['x']) for l in lines]))
        sys.exit(1 if report(measure(lines, lay(lines, len(bed)), bed, usual)) else 0)
    late = [l['file'] for l in lines if a.seconds and l['at'] >= a.seconds]
    if late:
        raise SystemExit(f"spoken after the film's end: {', '.join(late)}")
    bed = beds(a.bed, lines, a.seconds)
    y, rows = mix(lines, bed, a.lufs, a.under)
    write(a.out, y)
    hard = report(rows)
    print(f'{a.out}: {len(y) / SR:.2f} s, {audioreport.lufs(y, SR):.1f} LUFS')
    sys.exit(1 if hard else 0)


if __name__ == '__main__':
    main()
