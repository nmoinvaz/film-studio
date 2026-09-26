#!/usr/bin/env python3
"""Score for the Block Run example: 6 bars at 120 BPM (12 s) in the gentle chiptune style, with sound
effects placed from the film's cues (bonks, the goal, the crack)."""
import os
import sys

HERE = os.path.dirname(os.path.realpath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '..', 'py'))
import synth as S  # noqa: E402
from styles import STYLES, auto_melody, progression  # noqa: E402

song = S.Song(120, 6, seed_=7)
chart = progression('D Bm G A D A', 6)
stems = STYLES['chiptune'](song, chart, melody=auto_melody(chart, seed=4))
cues_path = os.path.join(HERE, 'cues.json')
for c in S.load_cues(cues_path) if os.path.exists(cues_path) else []:
    if c['name'] == 'bonk':
        song.place('fx', S.woodblock(0.9), c['t'], gain=0.2)
        for k, m in enumerate([86, 91]):
            song.place('fx', S.chip_pulse(m, 0.06, 0.5, decay=0.05, sustain=0.0, soft=3000), c['t'] + k * 0.06, gain=0.08)
    if c['name'] == 'goal':
        for k, m in enumerate([74, 78, 81, 86]):
            song.place('fx', S.bell(m, 0.7, 1.2), c['t'] + k * song.step, gain=0.12)
    if c['name'] == 'crack':
        song.place('fx', S.glass(1.2, 0.8, 0.6), c['t'], gain=0.8)
        song.place('fx', S.thump(0.7), c['t'], gain=0.5)
if 'fx' in song.buses:
    stems.append(('fx', 1.0))
mix = song.master(stems, rms_db=-22)
wav = song.write(mix, os.path.join(HERE, 'score.wav'))
print(S.encode(wav, 'flac'))
