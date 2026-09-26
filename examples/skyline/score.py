#!/usr/bin/env python3
"""Example score for the skyline film: 8 bars at 120 BPM (16 s), A minor, soft synth-pop.
Reads cues.json (from `pix cues`) so the whooshes and chimes land on the film's moments."""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '..', 'py'))
from synth import Song, encode, glock, hat, kick, load_cues, pad, sine_bass, snare, synth_pluck, whoosh  # noqa: E402

song = Song(bpm=120, bars=8, seed_=12)
CHORDS = [(45, [57, 60, 64]), (41, [57, 60, 65]), (43, [55, 59, 62]), (40, [55, 59, 64])] * 2   # Am F G Em
for b, (root, triad) in enumerate(CHORDS):
    song.place('pad', pad([m + 12 for m in triad], song.bar * 0.98, cutoff=2200), song.at(b), gain=0.5)
    if b == 0:
        continue
    for beat in (0, 2):
        song.place('drums', kick(0.9), song.at(b, beat), gain=0.7)
    for beat in (1, 3):
        song.place('drums', snare(0.7), song.at(b, beat), gain=0.3)
    for s in range(0, 16, 2):
        song.place('drums', hat(0.4), song.at(b, 0, s), pan_=0.3, gain=0.22)
    song.place('bass', sine_bass(root, song.beat * 1.6), song.at(b), gain=0.5)
    song.place('bass', sine_bass(root + 7, song.beat * 0.8), song.at(b, 2.5), gain=0.4)
    if b >= 2:
        tones = [m + 12 for m in triad] + [triad[0] + 24]
        for s in range(0, 16, 2):
            song.place('arp', synth_pluck(tones[(s // 2) % 4], 0.8), song.at(b, 0, s), pan_=-0.3 if s % 4 else 0.3, gain=0.35)

cues_path = os.path.join(HERE, 'cues.json')
for c in load_cues(cues_path) if os.path.exists(cues_path) else []:
    if c['name'] == 'iris-open':
        song.place('fx', whoosh(0.8, 300, 3000, 0.25), c['t'])
    if c['name'] == 'iris-close':
        song.place('fx', whoosh(1.0, 3000, 300, 0.25, rise=False), c['t'])
    if c['name'] == 'title':
        for k, m in enumerate([81, 84, 88, 93]):
            song.place('fx', glock(m, 0.7), c['t'] + k * song.step, gain=0.25)

verb = song.reverb(song.bus('pad').x * 0.3 + song.bus('arp').x * 0.4 + song.bus('fx').x * 0.5, 1.6)
mix = song.master([('pad', 0.8), ('drums', 1.0), ('bass', 0.9), ('arp', 0.7), ('fx', 0.9), (verb, 0.25)], rms_db=-21)
wav = song.write(mix, os.path.join(HERE, 'score.wav'))
print(encode(wav, 'flac'))
