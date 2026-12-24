#!/usr/bin/env python3
"""pacing: finds where a rendered film goes slow. For each bar of the song it measures how much the picture moves
between beats and how many beats bring a new picture, and lists the stretches where neither happens.

    py/pacing.py film.json dist/film-v2.mp4
    py/pacing.py film.json dist/film-v2.mp4 --against dist/film-v1.mp4
    py/pacing.py film.json dist/film-v2.mp4 --all --bpm 130 --offset 0

motion is the mean change of a pixel, 0 to 255, from one sixth of a beat to the next. In a drawn film a dance runs at
20 to 35, a held picture with one small thing moving at 1 to 5. A cut is a sixth of a beat that changes the picture by
--cut or more. A bar is slow when its motion is under --slow and it has fewer than --cuts cuts.

The beat comes from the song map among film.json's texts, as js/shoot.js reads it, or from --bpm and --offset. A quiet
stretch can be meant, so listen to the song there before filling it. Needs numpy, ffmpeg and ffprobe.
"""
import argparse
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np

from filmcheck import run, song_map, streams

W, H, STEPS = 96, 54, 6


def bars(video, offset, bar, beats):
    """motion, cuts and difference from the bar before, for each bar of the video."""
    _, fps = streams(video)
    raw = run('ffmpeg', '-v', 'error', '-threads', '3', '-i', video, '-an', '-vf', f'scale={W}:{H}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-').stdout
    f = np.frombuffer(raw, np.uint8).reshape(-1, H * W * 3)
    n, first = beats * STEPS, int(np.floor(-offset / bar))
    last = int(np.ceil((len(f) / fps - offset) / bar))
    # the middle of each sixth of a beat, so a drawing held for one is never missed
    t = offset + (np.arange(first * n, last * n) + 0.5) * bar / n
    i = np.round(t * fps - 0.5).astype(int)
    inside = (i >= 0) & (i < len(f))
    p = f[np.clip(i, 0, len(f) - 1)].astype(np.int16)
    d = np.abs(np.diff(p, axis=0, prepend=p[:1])).mean(1)
    out = []
    for b in range(last - first):
        k = slice(b * n, (b + 1) * n)
        if not inside[k].any():
            continue
        new = np.abs(p[k] - p[b * n - n:b * n]).mean() if b else 0
        out.append((first + b, offset + (first + b) * bar, d[k][inside[k]], new))
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('film', help='the film.json it was rendered from')
    ap.add_argument('video')
    ap.add_argument('--against', help='an earlier draft, measured the same way beside it')
    ap.add_argument('--all', action='store_true', help='list every bar, not only the slow stretches')
    ap.add_argument('--bpm', type=float)
    ap.add_argument('--offset', type=float, help='when bar 0 starts, in seconds')
    ap.add_argument('--beats', type=int, default=4, help='beats to a bar')
    ap.add_argument('--slow', type=float, default=8, help='motion under which a bar is slow')
    ap.add_argument('--cut', type=float, default=40, help='change that counts as a new picture')
    ap.add_argument('--cuts', type=int, default=2, help='new pictures that save a still bar from being slow')
    a = ap.parse_args()

    with open(a.film) as f:
        where = song_map(json.load(f), os.path.dirname(os.path.abspath(a.film)))
    if not where and not a.bpm:
        sys.exit('no song map among the texts of film.json: give --bpm')
    bar = a.beats * 60 / a.bpm if a.bpm else where[1]
    offset = a.offset if a.offset is not None else where[0] if where else 0

    def measure(video):
        return {b: (t, m := float(d.mean()), c := int((d > a.cut).sum()), new, m < a.slow and c < a.cuts) for b, t, d, new in bars(video, offset, bar, a.beats)}

    with ThreadPoolExecutor(2) as pool:
        old, now = pool.map(lambda v: measure(v) if v else {}, (a.against, a.video))
    if a.all:
        print('   bar      time  motion  cuts  new' + ('   before: motion  cuts' if old else ''))
        for b, (t, m, c, new, slow) in now.items():
            was = f'          {old[b][1]:6.1f}  {old[b][2]:4d}' if b in old else ''
            print(f"{b:6d}  {int(t // 60)}:{t % 60:05.2f}  {m:6.1f}  {c:4d}  {new:3.0f}{was}{'  slow' if slow else ''}")

    def stretches(rows):
        out = []
        for b, (t, m, c, _, slow) in rows.items():
            if slow and out and out[-1][1] == b - 1:
                out[-1][1] = b
                out[-1][2].append(m)
            elif slow:
                out.append([b, b, [m]])
        return out

    def tell(name, rows):
        s, total = stretches(rows), sum(q[4] for q in rows.values())
        print(f'{name}: {total} of {len(rows)} bars slow, {total * bar:.1f} s')
        for b0, b1, m in s:
            t0, t1 = rows[b0][0], rows[b1][0] + bar
            print(f"  bars {b0:3d} to {b1 + 1:3d}   {int(max(0, t0) // 60)}:{max(0, t0) % 60:05.2f} to {int(t1 // 60)}:{t1 % 60:05.2f}   motion {np.mean(m):.1f}")

    if old:
        tell(os.path.basename(a.against), old)
    tell(os.path.basename(a.video), now)


if __name__ == '__main__':
    main()
