#!/usr/bin/env python3
"""slides: finds where a rendered film is hard on the eyes because the picture slides sideways without a rest.

    py/slides.py dist/film-v7.mp4
    py/slides.py dist/film-v7.mp4 --speed 0.1 --long 2

A hard-edged picture that slides at a steady pace judders at 30 frames a second: every edge jumps a step each frame,
and there is nothing still to look at. A stretch is listed when the picture, or a band of it, slides one way for --long
seconds or more at --speed widths of the frame a second or more. flicker is the mean change of a pixel from one frame to
the next, 0 to 255. Hold the camera and move it in short, blurred steps, slow the slide, or cut instead.

A drawing held for up to --hold frames is still part of a slide. Needs numpy, ffmpeg and ffprobe.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor

import numpy as np

from filmcheck import run, streams

W, ROWS, CHUNK = 480, 27, 400


def shifts(video):
    """px of W the picture slides from each frame to the next, 0 where it doesn't, and the mean change of a pixel."""
    raw = run('ffmpeg', '-v', 'error', '-i', video, '-an', '-vf', f'scale={W}:{ROWS}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'gray', '-').stdout
    f = np.frombuffer(raw, np.uint8).reshape(-1, ROWS, W)

    def part(i):
        p = f[i:i + CHUNK + 1].astype(np.float32)
        flicker = np.abs(np.diff(p, axis=0)).mean((1, 2))
        p -= p.mean(2, keepdims=True)
        a, b = p[:-1], p[1:]
        # a slide leaves less than half of a row's change behind once it is undone
        match = np.fft.irfft(np.conj(np.fft.rfft(a)) * np.fft.rfft(b), n=W)
        k = match.argmax(2)
        moved = np.take_along_axis(a, (np.arange(W) - k[..., None]) % W, 2)
        still, left = np.abs(b - a).mean(2), np.abs(b - moved).mean(2)
        k = np.where(k > W // 2, k - W, k)
        ok = (np.abs(k) >= 1) & (np.abs(k) < W // 6) & (still > 2) & (left < still / 2)
        slide = np.zeros(len(k))
        for n in np.flatnonzero(ok.sum(1) >= ROWS // 7):
            row = k[n][ok[n]]
            s = np.median(row)
            slide[n] = s if (np.abs(row - s) <= 1).mean() > 0.6 else 0
        return slide, flicker

    with ThreadPoolExecutor(4) as pool:
        parts = list(pool.map(part, range(0, len(f) - 1, CHUNK)))
    return tuple(np.concatenate(x) for x in zip(*parts))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('video')
    ap.add_argument('--speed', type=float, default=0.1, help='widths of the frame a second')
    ap.add_argument('--long', type=float, default=1.5, help='seconds')
    ap.add_argument('--hold', type=int, default=4, help='frames a slide can pause for')
    a = ap.parse_args()
    _, fps = streams(a.video)
    slide, flicker = shifts(a.video)

    runs = []
    for i in np.flatnonzero(slide):
        way = np.sign(slide[i])
        if runs and runs[-1][2] == way and i - runs[-1][1] <= a.hold:
            runs[-1][1] = i
        else:
            runs.append([i, i, way])
    found = [(i / fps, (j + 1) / fps, abs(slide[i:j + 1].sum()) / W / ((j + 1 - i) / fps), flicker[i:j + 1].mean()) for i, j, _ in runs]
    found = [r for r in found if r[1] - r[0] >= a.long and r[2] >= a.speed]
    print(f'{len(found)} long slides, {sum(r[1] - r[0] for r in found):.1f} s')
    for t0, t1, speed, change in found:
        print(f'  {int(t0 // 60)}:{t0 % 60:05.2f} to {int(t1 // 60)}:{t1 % 60:05.2f}   {speed:.2f} widths a second   flicker {change:.1f}')


if __name__ == '__main__':
    main()
