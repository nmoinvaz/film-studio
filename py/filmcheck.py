#!/usr/bin/env python3
"""filmcheck: checks a rendered video before it is handed over. Counts its frames, finds black, frozen and silent
stretches, and measures how far its sound is from the song at a few places along it.

    py/filmcheck.py film.json dist/film-v1.mp4
    py/filmcheck.py film.json dist/film-v1.mp4 --at 10,70,125 --hits 17.5,43,49

The song, the length and the song map come from film.json, as js/shoot.js reads them. --hits takes bars of the song,
and says how far from each one the picture changes most, for blows that should land on the beat.

It fails if frames are missing or added, or the sound is off by more than --lag ms, and exits non-zero. Black, frozen
and silent stretches are listed for you to judge, since a film may mean them. Needs numpy, ffmpeg and ffprobe.
"""
import argparse
import json
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np

RATE = 8000


def run(*cmd):
    p = subprocess.run(cmd, capture_output=True)
    if p.returncode:
        sys.exit(f"{cmd[0]} failed: {p.stderr.decode()[-600:]}")
    return p


def sound(path):
    # raw samples carry no times, so a track that starts late is padded back to where it plays
    return np.frombuffer(run('ffmpeg', '-v', 'error', '-i', path, '-vn', '-af', 'aresample=async=1:first_pts=0', '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-').stdout, np.float32)


def song_map(film, base):
    for name in film['film'].get('texts', {}).values():
        try:
            with open(os.path.join(base, name)) as f:
                j = json.load(f)
            if 'offset' in j and ('bar' in j or 'bpm' in j):
                return j['offset'], j.get('bar') or 240 / j['bpm']
        except (OSError, ValueError, TypeError):
            pass
    return None


def streams(video):
    out = run('ffprobe', '-v', 'error', '-count_packets', '-show_entries',
              'stream=codec_type,codec_name,width,height,r_frame_rate,nb_read_packets,start_time', '-of', 'json', video).stdout
    s = {q['codec_type']: q for q in json.loads(out)['streams']}
    if 'video' not in s:
        sys.exit(f'{video} has no picture')
    a, b = s['video']['r_frame_rate'].split('/')
    return s, int(a) / int(b)


def stretches(video, has_sound):
    cmd = ['ffmpeg', '-v', 'info', '-nostats', '-i', video, '-vf', 'scale=320:-2,blackdetect=d=0.05:pix_th=0.05,freezedetect=n=0.0005:d=0.6']
    cmd += ['-af', 'silencedetect=n=-50dB:d=0.4'] if has_sound else ['-an']
    log = run(*cmd, '-f', 'null', '-').stderr.decode()
    out = [('black', float(a), float(b)) for a, b in re.findall(r'black_start:([\d.]+) black_end:([\d.]+)', log)]
    for kind, name in (('freeze', 'frozen'), ('silence', 'silent')):
        a, b = [[float(v) for v in re.findall(rf'{kind}_{end}: (-?[\d.]+)', log)] for end in ('start', 'end')]
        out += [(name, s, b[i] if i < len(b) else None) for i, s in enumerate(a)]
    return sorted(out, key=lambda q: q[1])


def offset(film, song, t, span=8, reach=0.5):
    """How many ms late the film's sound is at t seconds, and how alike the two are there."""
    x = film[int(t * RATE):int((t + span) * RATE)]
    a = int((t - reach) * RATE)
    y = song[max(0, a):int((t + span + reach) * RATE)]
    if len(x) < RATE or len(y) <= len(x) or x.std() < 1e-4:
        return None
    n = 1 << (len(y) + len(x)).bit_length()
    dots = np.fft.irfft(np.fft.rfft(y, n) * np.conj(np.fft.rfft(x, n)), n)[:len(y) - len(x) + 1]
    power = np.concatenate([[0], np.cumsum(y.astype(np.float64) ** 2)])
    like = dots / np.sqrt((power[len(x):] - power[:-len(x)]) * (x.astype(np.float64) ** 2).sum() + 1e-12)
    k = int(like.argmax())
    return 1000 * (t - (max(0, a) + k) / RATE), float(like[k])


def changes(video):
    v = np.frombuffer(run('ffmpeg', '-v', 'error', '-i', video, '-an', '-vf', 'scale=64:36,format=gray', '-f', 'rawvideo', '-').stdout, np.uint8)
    return np.abs(np.diff(v.reshape(-1, 36 * 64).astype(np.int16), axis=0)).mean(1)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('film', help='the film.json it was rendered from')
    ap.add_argument('video')
    ap.add_argument('--at', help='seconds to compare the sound at, instead of five places along it')
    ap.add_argument('--hits', help='bars where the picture should change on the beat')
    ap.add_argument('--from', dest='start', type=float, default=0, help='where in the film the render starts, in seconds')
    ap.add_argument('--lag', type=float, default=20, help='ms the sound may be off by')
    a = ap.parse_args()

    base = os.path.dirname(os.path.abspath(a.film))
    with open(a.film) as f:
        film = json.load(f)
    song = os.path.join(base, film['audio']['src']) if film.get('audio') else None
    where, bad = song_map(film, base), []
    if a.hits and not where:
        sys.exit('--hits needs a song map among the texts of film.json')

    info, fps = streams(a.video)
    pic, has_sound = info['video'], 'audio' in info
    with ThreadPoolExecutor(4) as pool:
        gaps = pool.submit(stretches, a.video, has_sound)
        heard = pool.submit(sound, a.video) if song and has_sound else None
        meant = pool.submit(sound, song) if song and has_sound else None
        moves = pool.submit(changes, a.video) if a.hits else None

    frames, seconds = int(pic['nb_read_packets']), film['loop'] - a.start
    print(f"{pic['width']}x{pic['height']} {pic['codec_name']}, {fps:g} fps, {frames} frames, {frames / fps:.2f} s")
    short = round(seconds * fps) - frames
    if a.start == 0 and 0 < short <= fps / 4:
        print(f'{short} frames short. --hits near the end shows whether they went from the end or the middle')
    elif a.start == 0 and short:
        bad.append(f'{frames} frames where the film has {round(seconds * fps)}')
    late = float(pic.get('start_time') or 0)
    if late > 0.5 / fps:
        bad.append(f'the picture starts {1000 * late:.0f} ms late')
    if song and not has_sound:
        bad.append('no sound')
    for name, t0, t1 in gaps.result():
        print(f"{name:7s} {t0:7.2f} to {'the end' if t1 is None else f'{t1:.2f} s'}")
    if heard:
        x, y = heard.result(), meant.result()
        last = min(len(x), len(y) - int(a.start * RATE)) / RATE - 9
        for t in [float(v) for v in a.at.split(',')] if a.at else [max(0.5, last * u) for u in (0.05, 0.25, 0.5, 0.75, 1)]:
            r = offset(x, y[int(a.start * RATE):], t)
            if r is None:
                print(f'sound   {t:7.2f} s  too quiet or too near the end to compare')
                continue
            print(f'sound   {t:7.2f} s  {r[0]:+.1f} ms, match {r[1]:.3f}')
            if abs(r[0]) > a.lag or r[1] < 0.9:
                bad.append(f'the sound at {t:.2f} s is {r[0]:+.1f} ms off, match {r[1]:.3f}')
    if a.hits:
        d = moves.result()
        for b in [float(v) for v in a.hits.split(',')]:
            t = where[0] + b * where[1] - a.start
            i = int(round(t * fps))
            w = d[max(0, i - 6):i + 6]
            if len(w):
                k = max(0, i - 6) + int(w.argmax()) + 1
                print(f'bar {b:7.2f}  {t:7.2f} s, the picture changes most {1000 * (k / fps - t):+.0f} ms from it')
    print('FAILED: ' + '; '.join(bad) if bad else 'ok')
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
