#!/usr/bin/env python3
"""lipsync: when each sound of a spoken line is said, for a face to shape its mouth from.

    uv run --with cmudict --with numpy --with scipy py/lipsync.py line.wav "My mom bought five blue fish." --out line.json
    ... --say "Moinvaz=M OY1 N V AE2 Z"     how a word is said that the dictionary doesn't have, in ARPAbet
    ... --show line.png                     the voice's spectrum with each sound marked on it, to check by eye (add --with pillow)

mouth.py hears how loud and how bright a voice is, which is enough for a singer in a wide shot. It can't tell an m from an n, so
the lips never meet. This is told the words. It looks up the sounds of each in the CMU dictionary and finds where they fall in the
recording, by which sounds hiss, hum, stop or ring, and how long each one usually lasts. A recording any program can read is
fine, as ffmpeg opens it.

Writes { seconds, sounds: [[from, to, "M"], ...], words: [[from, to, "mom", weight], ...] }. weight is how much the voice leans on
the word, 0 to 1, for the brows and the head. Face.talk in js/face.js takes the whole of it as sounds.

    import lipsync
    line = lipsync.align(x, text)           # x a mono float array at lipsync.SR
"""
import argparse
import json
import re
import subprocess
import sys

import numpy as np

SR = 16000
HOP = 80                                            # 5 ms
EDGES = [80, 350, 1000, 2200, 3800, 7800]           # the bands a sound is known by, in Hz

# each kind of sound: its loudness below the voice's peaks, then how far each band is below the whole, in dB, and how long it lasts
KINDS = {
    'front': ((-9, -3, -12, -15, -12, -26), 0.10), 'mid': ((-7, -6, -4, -8, -15, -27), 0.11), 'open': ((-6, -8, -2, -7, -20, -28), 0.13),
    'back': ((-9, -3, -5, -17, -27, -36), 0.11), 'er': ((-10, -4, -6, -7, -20, -30), 0.09), 'nasal': ((-15, -1, -13, -21, -24, -34), 0.07),
    'hiss': ((-22, -18, -24, -20, -9, -1), 0.10), 'hush': ((-18, -20, -20, -8, -4, -4), 0.10), 'soft': ((-34, -10, -12, -10, -9, -5), 0.08),
    'buzz': ((-20, -1, -12, -18, -20, -20), 0.06), 'stop': ((-36, -6, -9, -10, -11, -9), 0.07), 'sil': ((-60, -8, -9, -10, -11, -9), 0.2)}
WIDE = np.array([9, 7, 7, 7, 8, 9.0])
KIND = {k: v for v, ks in {
    'front': 'IY IH EY Y', 'mid': 'EH AE AH', 'open': 'AA AO AY AW', 'back': 'UW UH OW OY W L', 'er': 'ER R', 'nasal': 'M N NG', 'hiss': 'S Z',
    'hush': 'SH ZH CH JH', 'soft': 'F TH HH', 'buzz': 'V DH', 'stop': 'P B T D K G'}.items() for k in ks.split()}
LONG = {'AY', 'AW', 'OY', 'EY', 'OW'}
SMALL = set('a an the and or but of to in on at for from with is am are was were be been do did does it its i my me you your he his she her '
            'we our they them this that these those as if so than then there will would can could has have had not'.split())


def load(path):
    """Any recording as mono floats at SR."""
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)


def spell(text, said=None):
    """The words of a line, each with its sounds: [('mom', ['M', 'AA1', 'M']), ...]. A comma or a stop gives None."""
    import cmudict
    book, out, lost = cmudict.dict(), [], []
    said = {k.lower(): v.split() for k, v in (said or {}).items()}
    for w in re.findall(r"[A-Za-z']+|[^\sA-Za-z']", text.replace('’', "'")):
        k = w.lower().strip("'")
        if not k or not k[0].isalpha():
            if out and out[-1] is not None and w in '.,;:!?—–-':
                out.append(None)
        elif k in said:
            out.append((k, said[k]))
        elif k in book:
            out.append((k, book[k][0]))
        elif k.endswith("'s") and k[:-2] in book:
            out.append((k, book[k[:-2]][0] + ['Z']))
        else:
            lost.append(w)
    if lost:
        raise SystemExit(f"not in the dictionary: {', '.join(lost)}. Say how with --say \"{lost[0]}=...\", and write numbers out as words")
    return out


def listen(x):
    """How loud each 5 ms is below the voice's peaks, and how far each band is below that, in dB."""
    n, win = len(x) // HOP, 400
    pad = np.pad(x, win // 2)
    spec = np.abs(np.fft.rfft(np.stack([pad[i * HOP:i * HOP + win] for i in range(n)]) * np.hanning(win), 512)) ** 2
    f = np.fft.rfftfreq(512, 1 / SR)
    bands = np.stack([spec[:, (f >= a) & (f < b)].sum(1) for a, b in zip(EDGES, EDGES[1:])], 1) + 1e-9
    whole = bands.sum(1)
    loud = 10 * np.log10(whole)
    return np.column_stack([np.maximum(loud - np.percentile(loud, 96), -65), 10 * np.log10(bands / whole[:, None])]), spec


def align(x, text, said=None, rounds=4):
    """Where each sound and word of text falls in x, as the dict main writes."""
    words = [w for w in spell(text, said)]
    # the sounds in order, with a gap allowed before every word and expected at a comma or a stop
    seq = [('sil', -1, 'edge')]
    for i, w in enumerate(words):
        if w is None:
            continue
        if len(seq) > 1:
            seq.append(('sil', -1, 'stop' if words[i - 1] is None else 'gap'))
        seq += [(re.sub(r'\d', '', p), i, p) for p in w[1]]
    seq.append(('sil', -1, 'edge'))
    F, _ = listen(x)
    T = len(F)
    mean = {k: np.array(v[0], float) for k, v in KINDS.items()}
    for _ in range(rounds):
        cost = {}
        for k in KINDS:
            z = (F - mean[k]) / WIDE
            # how loud it is says more than the colour of what little there is
            if k in ('sil', 'stop'):
                z[:, 1:] *= 0.3
            cost[k] = np.concatenate([[0], np.cumsum(np.minimum(0.5 * (z ** 2), 8).sum(1))])
        best, back = np.full(T + 1, np.inf), []
        best[0] = 0
        for name, _w, how in seq:
            k = 'sil' if name == 'sil' else KIND[name]
            new, arg = np.full(T + 1, np.inf), np.zeros(T + 1, int)
            if name == 'sil':
                lo, hi = (0 if how != 'stop' else 8), T
                due = None
            else:
                due = KINDS[k][1] * (1.35 if name in LONG else 1) * (0.8 if how.endswith('0') else 1)
                lo, hi = 5, min(T, 90)
            for d in range(lo, hi + 1):
                p = 0 if name == 'sil' and d == 0 else 6 if name == 'sil' else 3 * (np.log(d * HOP / SR / due) / 0.5) ** 2 / 2
                c = best[:T + 1 - d] + cost[k][d:] - cost[k][:T + 1 - d] + p
                m = c < new[d:]
                new[d:][m], arg[d:][m] = c[m], d
            best = new
            back.append(arg)
        t, spans = T, []
        for arg in reversed(back):
            spans.append((t - arg[t], t))
            t -= arg[t]
        spans.reverse()
        # hear the kinds again as this voice says them
        got = {}
        for (name, _w, _h), (a, b) in zip(seq, spans):
            if b > a:
                got.setdefault('sil' if name == 'sil' else KIND[name], []).append(F[a:b])
        for k, L in got.items():
            G = np.concatenate(L)
            w = len(G) / (len(G) + 60)
            mean[k] = w * np.median(G, 0) + (1 - w) * np.array(KINDS[k][0], float)
    s = HOP / SR
    sounds = [[round(a * s, 3), round(b * s, 3), name] for (name, w, _h), (a, b) in zip(seq, spans) if w >= 0]
    said_, lean = [], []
    for i, w in enumerate(words):
        if w is None:
            continue
        L = [q for q, p in zip(spans, seq) if p[1] == i]
        a, b = L[0][0], L[-1][1]
        ring = [q for q, p in zip(spans, seq) if p[1] == i and p[2][-1] in '12']
        lean.append(max((F[p:q, 0].max() + 25 * (q - p) * s for p, q in ring), default=-30) - (9 if w[0] in SMALL else 0))
        said_.append([round(a * s, 3), round(b * s, 3), w[0]])
    lo, hi = np.percentile(lean, 20), max(np.percentile(lean, 95), np.percentile(lean, 20) + 6)
    for q, v in zip(said_, lean):
        q.append(round(float(np.clip((v - lo) / (hi - lo), 0, 1)), 2))
    return {'seconds': round(len(x) / SR, 3), 'sounds': sounds, 'words': said_, 'fit': round(float(best[T] / T), 2)}


def show(x, line, path):
    """The voice's spectrum, 200 px a second, with each sound's place marked on it."""
    from PIL import Image, ImageDraw
    _, spec = listen(x)
    db = 10 * np.log10(spec[:, :230] + 1e-9)
    g = np.clip((db - db.max() + 70) / 70, 0, 1).T[::-1]
    im = Image.fromarray((255 * (1 - 0.85 * g)).astype('uint8')).resize((int(len(x) / SR * 200), 300)).convert('RGB')
    row = 1800
    out = Image.new('RGB', (row, 350 * (im.width // row + 1)), 'white')
    d = ImageDraw.Draw(im)
    for a, _b, _n in line['sounds']:
        d.line([(a * 200, 0), (a * 200, 300)], fill=(220, 60, 60))
    for r in range(im.width // row + 1):
        out.paste(im.crop((r * row, 0, (r + 1) * row, 300)) if (r + 1) * row <= im.width else im.crop((r * row, 0, im.width, 300)), (0, 350 * r + 45))
    d = ImageDraw.Draw(out)
    for L, y in ((line['words'], 4), (line['sounds'], 24)):
        for q in L:
            u = q[0] * 200
            d.text((u % row + 2, 350 * int(u // row) + y), q[2], fill=(20, 20, 20))
    out.save(path)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('voice')
    ap.add_argument('text')
    ap.add_argument('--out')
    ap.add_argument('--say', action='append', default=[], metavar='WORD=SOUNDS')
    ap.add_argument('--show')
    a = ap.parse_args()
    x = load(a.voice)
    line = align(x, a.text, dict(q.split('=', 1) for q in a.say))
    if a.out:
        json.dump(line, open(a.out, 'w'), separators=(',', ':'))
    if a.show:
        show(x, line, a.show)
    print(f"{a.voice}: {line['seconds']} s, {len(line['words'])} words, {len(line['sounds'])} sounds, fit {line['fit']} (under 3 is close)", file=sys.stderr)


if __name__ == '__main__':
    main()
