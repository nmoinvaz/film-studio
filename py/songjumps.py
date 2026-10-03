#!/usr/bin/env python3
"""songjumps: where a song can be cut without anyone hearing it. Scores every jump "play up to bar a, then carry
on from bar b" by how alike the bars around a and b are: their harmony (chroma), their timbre (MFCC) and which
stems are playing. Songs repeat themselves, so the best jumps land on a repeat of the same passage and are
seamless. Cutting on phrase lines between different sections is what sounds clipped.

    uv run --with librosa --with soundfile py/songjumps.py song.wav stems/htdemucs_6s/song \\
        --songmap songmap.json --bars 66

Prints the best jumps anywhere, then the best edits of --bars bars with one cut and with two, each as chunks
for py/songcut.py. A score near 1.0 is inaudible; below about 0.8 you'll hear the join.

To trim a finished film a few bars at a time, --skips 2,4,8 lists every cut of those lengths, on even bars, that
scores at least --min (0.9). Pick the ones that fall on the film's shot changes and leave out nothing the story needs.
"""
import argparse
import glob
import json
import os

import librosa
import numpy as np

SR, HOP = 22050, 512


def per_bar(F, fps, off, bar, n):
    return np.array([F[:, int((off + k * bar) * fps):max(int((off + k * bar) * fps) + 1, int((off + (k + 1) * bar) * fps))].mean(1) for k in range(n)])


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('song')
    ap.add_argument('stems', help='a folder of stem WAVs, from Demucs')
    ap.add_argument('--songmap', required=True, help='py/songmap.py output, for the tempo and first downbeat')
    ap.add_argument('--bars', type=int, help='length of the edit to search for')
    ap.add_argument('--min-skip', type=int, default=8, help='shortest jump worth listing, in bars')
    ap.add_argument('--top', type=int, default=12)
    ap.add_argument('--skips', help='cut lengths in bars to list every good short cut of, such as 2,4,8')
    ap.add_argument('--min', type=float, default=0.9, help='the lowest score --skips lists')
    a = ap.parse_args()
    m = json.load(open(a.songmap))
    off, bar = m['offset'], m['bar']
    y, _ = librosa.load(a.song, sr=SR, mono=True)
    N = int((len(y) / SR - off) / bar)
    fps = SR / HOP
    chroma = per_bar(librosa.feature.chroma_cqt(y=y, sr=SR, hop_length=HOP), fps, off, bar, N)
    mfcc = per_bar(librosa.feature.mfcc(y=y, sr=SR, n_mfcc=20, hop_length=HOP)[1:], fps, off, bar, N)
    stems = []
    for p in sorted(glob.glob(os.path.join(a.stems, '*.wav'))):
        s, _ = librosa.load(p, sr=SR, mono=True)
        stems.append([20 * np.log10(np.sqrt(np.mean(s[int((off + k * bar) * SR):int((off + (k + 1) * bar) * SR)] ** 2)) + 1e-6) for k in range(N)])
    stems = np.clip((np.array(stems).T - np.max(stems, 1)) / 30 + 1, 0, 1)
    z = lambda X: (X - X.mean(0)) / (X.std(0) + 1e-9)
    F = np.hstack([z(chroma), z(mfcc) * 0.6, stems * 3.0])
    F /= np.linalg.norm(F, axis=1, keepdims=True)
    S = F @ F.T

    def jump(p, q, w=2):
        """how alike the two bars either side of p are to the two either side of q"""
        if min(p, q) < w or max(p, q) + w > N:
            return -1.0
        return float(np.mean([S[p + i, q + i] for i in range(-w, w)]))

    print(f'{os.path.basename(a.song)}: {N} bars of {bar:.3f} s from {off:.3f} s\n\nbest jumps anywhere (score, play to bar a, carry on from bar b):')
    best = sorted(((jump(p, q), p, q) for p in range(2, N - 2) for q in range(p + a.min_skip, N - 2)), reverse=True)
    for sc, p, q in best[:a.top]:
        print(f'  {sc:.3f}  {p:3d} -> {q:3d}  skips {q - p} bars')
    if a.skips:
        print(f'\nshort cuts scoring {a.min} or more (play to bar a, carry on from bar b):')
        for k in (int(v) for v in a.skips.split(',')):
            hits = [(p, jump(p, p + k)) for p in range(2, N - k - 2, 2)]
            hits = [f'{p}->{p + k} {sc:.2f}' for p, sc in hits if sc >= a.min]
            print(f'  {k:2d} bars: ' + ('  '.join(hits) if hits else 'none'))
    if not a.bars:
        return
    cut = N - a.bars
    if cut <= 0:
        print(f'\nthe song is only {N} bars, so there is nothing to cut for {a.bars}')
        return
    print(f'\nbest {a.bars}-bar edits with one cut (chunks for songcut.py):')
    one = sorted(((jump(p, p + cut), p) for p in range(2, N - cut - 2)), reverse=True)[:a.top // 2]
    for sc, p in one:
        print(f'  {sc:.3f}  --chunks 0-{p} {p + cut}-{N}')
    print(f'\nbest {a.bars}-bar edits with two cuts (worst join first):')
    two = []
    for p1 in range(4, N):
        for q1 in range(p1 + 4, N):
            for p2 in range(q1 + 4, N):
                q2 = p2 + (cut - (q1 - p1))
                if q2 < p2 + 4 or q2 > N - 2:
                    continue
                s1, s2 = jump(p1, q1), jump(p2, q2)
                two.append((min(s1, s2), s1, s2, p1, q1, p2, q2))
    for r in sorted(two, reverse=True)[:a.top // 2]:
        print(f'  {r[0]:.3f} ({r[1]:.3f}, {r[2]:.3f})  --chunks 0-{r[3]} {r[4]}-{r[5]} {r[6]}-{N}')


if __name__ == '__main__':
    main()
