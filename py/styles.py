#!/usr/bin/env python3
"""styles: chord helpers and ready-made grooves (genre starting points) for synth.py songs.

Each style takes a Song, a chord chart and an optional melody, places its parts on buses and returns
the stems to master. Swap styles to audition a film in different moods, then edit the one you keep.

    styles.py --list
    styles.py funk --chords "E7 E7 A7 E7 B7 A7 E7 B7" --bpm 120 --bars 8 --melody auto --out funk.wav
    styles.py lofi --chords "Fmaj7 Em7 Dm7 Cmaj7" --bpm 80 --bars 16 --out lofi.wav --encode flac --report

In Python:
    song = Song(120, 8)
    chart = progression('Am F C G', 8)
    stems = STYLES['synthpop'](song, chart, melody=auto_melody(chart, seed=3))
    song.write(song.master(stems), 'demo.wav')
"""
import argparse
import os
import sys

import numpy as np
from scipy import signal

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import synth as S  # noqa: E402

# ------------------------------------------------------------------ theory
PC = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
TYPES = {
    '': [0, 4, 7], 'm': [0, 3, 7], '7': [0, 4, 7, 10], 'maj7': [0, 4, 7, 11], 'm7': [0, 3, 7, 10], '6': [0, 4, 7, 9],
    'm6': [0, 3, 7, 9], '9': [0, 4, 7, 10, 14], 'maj9': [0, 4, 7, 11, 14], 'm9': [0, 3, 7, 10, 14], 'add9': [0, 4, 7, 14],
    'sus2': [0, 2, 7], 'sus4': [0, 5, 7], '7sus4': [0, 5, 7, 10], '9sus4': [0, 5, 7, 10, 14], 'dim': [0, 3, 6],
    'aug': [0, 4, 8], '11': [0, 7, 10, 14, 17], '13': [0, 4, 7, 10, 14, 21], '7#9': [0, 4, 7, 10, 15], 'm7b5': [0, 3, 6, 10],
}
# which chord tones to keep, most important first, when voicing four notes
PRIORITY = [3, 4, 10, 11, 2, 9, 5, 6, 8, 7, 0]


def note(name, octave=4):
    """'C#4' or 'Bb' -> MIDI number."""
    n = PC[name[0].upper()]
    i = 1
    while i < len(name) and name[i] in '#b':
        n += 1 if name[i] == '#' else -1
        i += 1
    return 12 * ((int(name[i:]) if name[i:] else octave) + 1) + n


def chord(sym, low=55, notes=4):
    """'Am7', 'F#m7b5', 'C/G' -> (bass MIDI note in octave 2, close voicing of up to `notes` notes from `low` up)."""
    main, _, slash = sym.partition('/')
    i = 1 + (len(main) > 1 and main[1] in '#b')
    root, kind = note(main[:i], 2), main[i:]
    if kind not in TYPES:
        raise ValueError(f'unknown chord type {kind!r} in {sym!r}; known: {", ".join(k or "major" for k in TYPES)}')
    pcs = {iv % 12 for iv in TYPES[kind]}
    keep = [p for p in PRIORITY if p in pcs][:notes]
    voicing = sorted(low + ((root + p - low) % 12) for p in keep)
    bass = note(slash, 2) if slash else root
    while bass > 47:
        bass -= 12
    while bass < 36:
        bass += 12
    return bass, voicing


def progression(text, bars=None, low=55):
    """'Am F C G' (use 'Am:2' for two bars of one chord) -> a chart of (bass, voicing), one per bar,
    repeated to fill `bars`."""
    out = []
    for tok in text.split():
        sym, _, n = tok.partition(':')
        out += [chord(sym, low)] * int(n or 1)
    if bars:
        out = [out[i % len(out)] for i in range(bars)]
    return out


def auto_melody(chart, seed=1, low=67, high=86, rhythm=None):
    """A simple original tune from chord tones with stepwise passing notes: [(bar, step, midi, steps)]."""
    rng = np.random.default_rng(seed)
    cells = rhythm or [[(0, 3), (3, 1), (4, 2), (6, 2), (8, 4), (12, 4)], [(0, 2), (2, 2), (4, 4), (8, 2), (10, 2), (12, 4)],
                       [(0, 4), (4, 2), (6, 2), (8, 6), (14, 2)], [(0, 6), (6, 2), (8, 8)]]
    prev, out = (low + high) // 2, []
    for b, (_, voicing) in enumerate(chart):
        tones = sorted({m + 12 * k for m in voicing for k in range(-2, 3) if low <= m + 12 * k <= high})
        pattern = cells[(b // 2 + (b % 2) * 2) % len(cells)] if b % 4 != 3 else cells[3]
        for s, d in pattern:
            cands = sorted(tones, key=lambda m: abs(m - prev) + rng.random() * 3)
            m = cands[0] if rng.random() < 0.6 else cands[min(1, len(cands) - 1)]
            if d <= 1 and rng.random() < 0.5:
                m += 1 if m < prev else -1
            out.append((b, s, int(np.clip(m, low, high)), d))
            prev = m
    return out


def _chart(song, chart):
    return [chart[i % len(chart)] for i in range(song.bars)]


def _melody(song, bus, melody, fn, gain, pan=0.0, **kw):
    for b, s, m, d in melody or []:
        song.place(bus, fn(m, d * song.step * 0.92, **kw), song.at(b, 0, s), pan, gain)


# ------------------------------------------------------------------ the styles
def chiptune(song, chart, melody=None):
    """Gentle NES-style: soft plucked square lead, 8th-note arpeggios, triangle bass, light noise kit."""
    chart = _chart(song, chart)
    for b, (bass, v) in enumerate(chart):
        tones = v + [v[0] + 12]
        for k, s in enumerate(range(0, 16, 2)):
            song.place('arp', S.chip_pulse(tones[[0, 1, 2, 3, 2, 1, 2, 1][k]] + 12, song.step * 1.8, 0.5, decay=0.25, sustain=0.2, soft=1800), song.at(b, 0, s), 0.3, 0.07)
        song.place('bass', S.chip_tri(bass + 12, song.step * 7), song.at(b), 0, 0.14)
        song.place('bass', S.chip_tri(bass + 19, song.step * 7), song.at(b, 2), 0, 0.13)
        if b:
            for s in (0, 8):
                song.place('drums', S.kick(0.6, 55, 80, 0.12), song.at(b, 0, s), 0, 0.3)
            for s in (4, 12):
                song.place('drums', S.rim(0.6), song.at(b, 0, s), 0, 0.12)
            for s in range(2, 16, 4):
                song.place('drums', signal.sosfilt(S.lp(9000), S.chip_noise(0.05, 22000, 0.018)), song.at(b, 0, s), 0.25, 0.05)
    _melody(song, 'lead', melody, lambda m, d: S.chip_pulse(m, d, 0.25, decay=0.16, sustain=0.0, soft=2800), 0.12)
    return [('arp', 1.0), ('bass', 1.0), ('drums', 1.0), ('lead', 1.0)]


def lofi(song, chart, melody=None):
    """Lo-fi chillhop: wobbly electric piano, round bass, swung boom-bap, vinyl crackle, kalimba."""
    chart = _chart(song, chart)
    swing = song.beat * 0.5 * 0.16
    for b, (bass, v) in enumerate(chart):
        song.place('keys', sum(S.epiano(m, song.beat * 2.4, 0.7) for m in v), song.at(b), 0, 0.2)
        song.place('keys', sum(S.epiano(m, song.beat * 1.3, 0.45) for m in v[1:]), song.at(b, 2.5) + 0.02, 0, 0.16)
        song.place('bass', S.sine_bass(bass, song.beat * 1.4), song.at(b), 0, 0.36)
        song.place('bass', S.sine_bass(bass + 7, song.beat * 0.6, 0.7), song.at(b, 2.5), 0, 0.36)
        for bt in (0, 1.75, 2.5):
            song.place('drums', S.kick(0.9 if bt == 0 else 0.7, 48, 60, 0.22), song.at(b, bt) + (swing if bt % 1 == 0.5 else 0), 0, 0.55)
        for bt in (1, 3):
            song.place('drums', signal.sosfilt(S.lp(4500), S.snare(0.9, 190, 0.07)), song.at(b, bt) + 0.01, 0, 0.4)
        for k in range(8):
            song.place('drums', S.hat(0.55 if k % 2 == 0 else 0.35, 0.03), song.at(b, k * 0.5) + (swing if k % 2 else 0), 0.25, 0.22)
    rng = np.random.default_rng(80)
    for _ in range(int(song.length * 14)):
        song.place('vinyl', np.array([1.0, -0.6, 0.3]) * rng.uniform(0.02, 0.12), rng.uniform(0, song.length), rng.uniform(-0.5, 0.5))
    hiss = signal.sosfilt(S.bp(1500, 7000), rng.standard_normal(song.n)) * 0.004
    song.bus('vinyl').x += np.stack([hiss, np.roll(hiss, 1234)], 1)
    _melody(song, 'lead', melody, lambda m, d: S.kalimba(m, 0.8), 0.12, 0.3)
    keys = song.wobble(song.filter(song.bus('keys').x, S.lp(3500)))
    verb = song.reverb(keys * 0.5 + song.bus('lead').x, 1.8)
    return [(keys, 1.0), ('bass', 1.0), (song.filter(song.bus('drums').x, S.lp(6000)), 1.0), ('lead', 1.0), ('vinyl', 1.0), (verb, 0.22)]


def funk(song, chart, melody=None):
    """Playful funk: slap bass, tight drums with claps, clavinet chops, brass stabs, trumpet."""
    chart = _chart(song, chart)
    pat = [(0, 0, 2, 0), (3, 12, 1, 1), (4, 0, 1, 0), (6, 10, 1, 0), (7, 12, 1, 1), (8, 0, 1, 0), (10, 7, 1, 0),
           (11, 12, 1, 1), (13, 10, 1, 0), (14, 12, 1, 1), (15, 7, 1, 0)]
    for b, (bass, v) in enumerate(chart):
        for s in (0, 7, 10):
            song.place('drums', S.kick(1.0, 52, 100, 0.18), song.at(b, 0, s), 0, 0.8)
        for s in (4, 12):
            song.place('drums', S.snare(1.0, 200, 0.1), song.at(b, 0, s), 0, 0.45)
            song.place('drums', S.clap(0.7), song.at(b, 0, s) + 0.005, 0, 0.25)
        for s in (3, 9, 14):
            song.place('drums', S.snare(0.25, 200, 0.05), song.at(b, 0, s), 0, 0.3)
        for s in range(16):
            song.place('drums', S.hat([0.5, 0.2, 0.35, 0.22][s % 4], 0.016), song.at(b, 0, s), 0.3, 0.3)
        for s, iv, d, pop in pat:
            song.place('bass', S.fm_bass(bass + iv, song.step * d * 0.85, 0.55 if pop else 0.6, pop=bool(pop)), song.at(b, 0, s))
        for s in (2, 5, 6, 10, 13, 14):
            for k, m in enumerate(v[:3]):
                song.place('clav', _clav(m + 12, 0.9 if s in (6, 14) else 0.6), song.at(b, 0, s) + k * 0.002, -0.35, 0.12)
        if b % 2:
            for s in (6, 10, 14):
                song.place('brass', S.brass([m + 12 for m in v[:3]], song.step * 1.8), song.at(b, 0, s), 0.2, 0.9)
    _melody(song, 'lead', melody, lambda m, d: S.trumpet(m, d), 0.32)
    verb = song.reverb(song.bus('brass').x * 0.3 + song.bus('lead').x * 0.4, 1.2)
    return [('drums', 1.0), ('bass', 0.9), ('clav', 1.0), ('brass', 1.0), ('lead', 1.0), (verb, 0.25)]


def _clav(m, v):
    n = int(0.14 * S.SR)
    t = S.tt(n)
    f = S.hz(m)
    y = signal.square(2 * np.pi * f * t, 0.3) * 0.6 + np.sin(2 * np.pi * f * 2 * t) * 0.3
    return signal.sosfilt(S.bp(f * 1.2, f * 8), y) * np.exp(-t / 0.045) * np.clip(t / 0.002, 0, 1) * v


def surf(song, chart, melody=None):
    """Desert surf rock: driving drums, picked bass, palm-muted chugs, tremolo-picked twang lead.
    The lead goes through spring reverb; without a melody it tremolo-picks the chord tones."""
    chart = _chart(song, chart)
    for b, (bass, v) in enumerate(chart):
        for s in (0, 6, 8):
            song.place('drums', S.kick(1.0, 55, 90, 0.2), song.at(b, 0, s), 0, 0.7)
        for s in (4, 12):
            song.place('drums', S.snare(1.0, 180, 0.13), song.at(b, 0, s), 0, 0.5)
        for s in range(0, 16, 2):
            song.place('drums', S.cymbal(0.5 if s % 4 == 0 else 0.35, 0.35), song.at(b, 0, s), 0.35, 0.13)
        if b % 4 == 3:
            for i, s in enumerate((12, 13, 14, 15)):
                song.place('drums', S.tom([200, 170, 140, 110][i], 0.8), song.at(b, 0, s), 0.4 - i * 0.25, 0.35)
        for k, s in enumerate(range(0, 16, 2)):
            n = int(song.step * 1.8 * S.SR) + 2205
            t = S.tt(n)
            x = S.saw(np.full(n, S.hz(bass + (12 if k in (3, 7) else 7 if k == 5 else 0)))) * 0.6
            song.place('bass', S.filter_env(x, 300 + 1800 * np.exp(-t / 0.05)) * S.adsr(n, 0.003, 0.3, 0.6, 0.03, song.step * 1.8), song.at(b, 0, s), 0, 0.5)
        for s in range(0, 16, 2):
            if s == 0:
                song.place('rhythm', S.strum([bass + 12] + v[:3], 1.2, damp=0.3, bright=0.8), song.at(b), -0.4, 0.25)
            else:
                for m in (bass + 12, v[0]):
                    song.place('rhythm', S.pluck(m, 0.12, damp=0.85, bright=0.35), song.at(b, 0, s), -0.4, 0.35)
    tune = melody or [(b, s, v[(s // 4) % len(v)] + 12, 4) for b, (_, v) in enumerate(chart) for s in (0, 4, 8, 12)]
    for b, s, m, d in tune:
        for k in range(int(d * 2)):
            song.place('lead', S.pluck(m, 0.16, damp=0.45, bright=0.9) * (0.9 if k % 2 == 0 else 0.6), song.at(b, 0, s) + k * song.step / 2, 0.2, 0.35)
    spring = song.reverb(song.bus('lead').x + song.bus('rhythm').x * 0.4, 1.2, tone=4500)
    slap = np.roll(song.bus('lead').x, int(0.11 * S.SR), axis=0) * 0.35
    return [('drums', 1.0), ('bass', 1.0), ('rhythm', 1.0), ('lead', 1.0), (slap, 1.0), (spring, 0.35)]


def ukulele(song, chart, melody=None):
    """Happy ukulele pop: strums, claps and shaker, round bass, glockenspiel, whistled tune."""
    chart = _chart(song, chart)
    strum_pat = [(0, True, 1.0), (4, True, 0.8), (6, False, 0.55), (10, False, 0.6), (12, True, 0.8), (14, False, 0.55)]
    for b, (bass, v) in enumerate(chart):
        uke = [v[0] + 12 if v[0] < 60 else v[0]] + [m for m in v[1:4]]
        for s, down, vel in strum_pat:
            song.place('uke', S.strum(uke, 0.9, down=down, damp=0.35, bright=0.75, sustain=0.99) * vel, song.at(b, 0, s), -0.1, 0.3)
        song.place('bass', S.sine_bass(bass, song.beat * 1.0), song.at(b), 0, 0.45)
        song.place('bass', S.sine_bass(bass + 7, song.beat * 0.8), song.at(b, 2), 0, 0.4)
        for s in (0, 8):
            song.place('drums', S.kick(0.8, 58, 80, 0.15), song.at(b, 0, s), 0, 0.55)
        for s in (4, 12):
            song.place('drums', S.clap(1.0), song.at(b, 0, s), 0, 0.35)
            song.place('drums', S.clap(0.8), song.at(b, 0, s) + 0.018, 0.3, 0.2)
        for s in range(0, 16, 2):
            song.place('drums', S.shaker(0.6 if s % 4 == 2 else 0.35), song.at(b, 0, s) + (0.02 if s % 4 == 2 else 0), -0.3, 0.25)
        if b < 2:
            for s, k in ((0, 0), (4, 1), (8, 2), (12, 1)):
                song.place('glock', S.glock(v[k % len(v)] + 24, 0.8), song.at(b, 0, s), 0.35, 0.12)
    _melody(song, 'lead', melody, lambda m, d: S.whistle(m + 12, d), 0.16, 0.1)
    verb = song.reverb(song.bus('uke').x * 0.3 + song.bus('lead').x * 0.5 + song.bus('glock').x * 0.6, 1.4)
    return [('drums', 1.0), ('bass', 1.0), ('uke', 1.0), ('glock', 1.0), ('lead', 1.0), (verb, 0.25)]


def synthpop(song, chart, melody=None):
    """Upbeat synth-pop: four on the floor, octave bass, plucked arpeggios, soft pad, bright lead."""
    chart = _chart(song, chart)
    for b, (bass, v) in enumerate(chart):
        for s in (0, 4, 8, 12):
            song.place('drums', S.kick(1.0, 50, 120, 0.2), song.at(b, 0, s), 0, 0.7)
        for s in (4, 12):
            song.place('drums', S.snare(1.0, 210, 0.16), song.at(b, 0, s), 0, 0.4)
            song.place('drums', S.clap(0.8), song.at(b, 0, s), 0, 0.3)
        for s in range(2, 16, 4):
            song.place('drums', S.hat(0.5, 0.06), song.at(b, 0, s), 0.3, 0.22)
        for s in range(0, 16, 2):
            song.place('drums', S.hat(0.3, 0.015), song.at(b, 0, s), -0.3, 0.15)
            song.place('bass', S.synth_bass(bass + (12 if s % 4 == 2 else 0), song.step * 1.6), song.at(b, 0, s), 0, 0.45)
        tones = [m + 12 for m in v[:3]] + [m + 24 for m in v[:3]]
        for s in range(16):
            song.place('arp', S.synth_pluck(tones[[0, 1, 2, 3, 2, 4, 3, 5][s % 8] % len(tones)], 0.9 if s % 4 == 0 else 0.6), song.at(b, 0, s), 0.3 if s % 2 else -0.3, 0.14)
        song.place('pad', S.pad([m + 12 for m in v[:3]], song.bar * 0.97, cutoff=2200), song.at(b), 0, 0.3)
    prev = None
    for b, s, m, d in melody or []:
        song.place('lead', S.lead(m, d * song.step * 0.92, prev), song.at(b, 0, s), 0.05, 0.3)
        prev = m
    dly = song.delay(song.bus('lead').x + song.bus('arp').x * 0.5, song.beat * 0.75, 0.3)
    verb = song.reverb(song.bus('pad').x * 0.3 + song.bus('lead').x * 0.3, 1.6)
    return [('drums', 1.0), ('bass', 1.0), ('arp', 1.0), ('pad', 1.0), ('lead', 1.0), (dly, 0.3), (verb, 0.2)]


def eighties(song, chart, melody=None):
    """Late-80s sophisti-pop: FM electric piano, slap FM bass, gated-reverb snare, strings, brass.
    A brassy lead plays the melody if one is given."""
    chart = _chart(song, chart)
    comp = [(0, 3, 0.8), (3, 2, 0.55), (6, 2, 0.7), (10, 2, 0.6), (12, 4, 0.65)]
    pat = [(0, 0, 3, 0), (3, 12, 1, 1), (4, 0, 1, 0), (6, 0, 1, 0), (7, 12, 1, 1), (8, 0, 2, 0), (10, 7, 1, 0),
           (11, 12, 1, 1), (12, 0, 1, 0), (14, 10, 1, 0), (15, 12, 1, 1)]
    for b, (bass, v) in enumerate(chart):
        for s in (0, 7, 8):
            song.place('drums', S.kick(1.0, 52, 115, 0.2), song.at(b, 0, s), 0, 0.9)
        for s in (4, 12):
            song.place('snare', S.snare(1.0, 186, 0.11), song.at(b, 0, s), 0, 0.55)
        for s in range(16):
            song.place('drums', S.hat([0.5, 0.2, 0.35, 0.22][s % 4], 0.018), song.at(b, 0, s) + (0.01 if s % 2 else 0), 0.3, 0.3)
        for s, iv, d, pop in pat:
            song.place('bass', S.fm_bass(bass + iv, song.step * d * 0.9, 0.9 if pop else 0.8, pop=bool(pop)), song.at(b, 0, s), 0, 0.55)
        for s, d, vel in comp:
            song.place('keys', sum(S.epiano(m, song.step * d * 0.95, vel) for m in v), song.at(b, 0, s), 0, 0.2)
        song.place('strings', S.pad([m + 12 for m in v], song.bar * 0.98, cutoff=3000, attack=0.4), song.at(b), 0, 0.5)
        if b % 4 in (1, 3):
            for s in (0, 6):
                song.place('brass', S.brass([m + 12 for m in v[:3]], song.step * 2.5), song.at(b, 0, s), 0.15, 1.0)
    _melody(song, 'lead', melody, lambda m, d: S.trumpet(m, d, 0.8), 0.3)
    snare = song.bus('snare').x + song.reverb(song.bus('snare').x, 0.34, gate=0.3) * 0.9
    keys = song.chorus(song.bus('keys').x)
    verb = song.reverb(keys * 0.3 + song.bus('strings').x * 0.4 + song.bus('lead').x * 0.35, 2.2)
    return [('drums', 1.0), (snare, 1.2), ('bass', 0.6), (keys, 1.1), ('strings', 0.8), ('brass', 1.3), ('lead', 1.6), (verb, 0.3)]


STYLES = {'chiptune': chiptune, 'lofi': lofi, 'funk': funk, 'surf': surf, 'ukulele': ukulele, 'synthpop': synthpop, 'eighties': eighties}
DEFAULT_CHORDS = {'chiptune': 'D Bm G A', 'lofi': 'Fmaj7 Em7 Dm7 Cmaj7', 'funk': 'E7 E7 A7 E7 B7 A7 E7 B7', 'surf': 'Em D C B7',
                  'ukulele': 'C G Am F', 'synthpop': 'F C Dm Bb', 'eighties': 'Dm9 Bbmaj7 Gm9 C7sus4'}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('style', nargs='?')
    ap.add_argument('--list', action='store_true')
    ap.add_argument('--chords', help='chord symbols, one per bar (Am:2 for two bars)')
    ap.add_argument('--bpm', type=float, default=120)
    ap.add_argument('--bars', type=int, default=8)
    ap.add_argument('--melody', default='none', help="'auto' for a generated tune, or 'none'")
    ap.add_argument('--seed', type=int, default=1)
    ap.add_argument('--rms', type=float, default=-21, help='average level of the master, dB')
    ap.add_argument('--out', default=None)
    ap.add_argument('--encode', choices=['flac', 'aac'])
    ap.add_argument('--report', action='store_true')
    a = ap.parse_args()
    if a.list or not a.style:
        for k, f in STYLES.items():
            print(f'{k:10s} {f.__doc__.splitlines()[0]}  (default chords: {DEFAULT_CHORDS[k]})')
        return
    song = S.Song(a.bpm, a.bars, seed_=a.seed)
    chart = progression(a.chords or DEFAULT_CHORDS[a.style], a.bars)
    melody = auto_melody(chart, seed=a.seed) if a.melody == 'auto' else None
    stems = STYLES[a.style](song, chart, melody)
    mix = song.master(stems, rms_db=a.rms, report=False)
    out = song.write(mix, a.out or f'{a.style}.wav')
    print(f'{out}: {a.style}, {a.bars} bars at {a.bpm:g} BPM ({song.length:.2f} s)')
    if a.encode:
        print(S.encode(out, a.encode))
    if a.report:
        S.report(mix, [(f'bar {i + 1}', i * song.bar, (i + 1) * song.bar) for i in range(a.bars)])


if __name__ == '__main__':
    main()
