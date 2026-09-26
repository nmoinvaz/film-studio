#!/usr/bin/env python3
"""Real sampled instruments for synth.Song. Each part is written to MIDI and rendered through a SoundFont
with FluidSynth, then placed on the song's buses like any other sound. Tails wrap to the start, so the loop
stays seamless.

    import synth as S, sampled
    song = S.Song(96, 20)
    band = sampled.Band(song)                       # GeneralUser GS from soundfonts/ by default
    band.part('strings', 'strings', [(t, dur, midi, vel), ...], pan=-0.2)
    band.drums('kit', 'brush', [(t, note, vel), ...])
    band.render()
    mix = song.master([('strings', 1.0), ('kit', 0.8)])

Instruments are General MIDI programs, by number or by the names in PROGRAMS. Drum kits are GS kits, by
number or by the names in KITS, with notes from the GM drum map (DRUMS). Times are seconds, velocities 1-127.
Needs `fluidsynth` on PATH (brew install fluid-synth) and mido. Get the SoundFont with:
    curl -L -o soundfonts/GeneralUser-GS.sf2 https://raw.githubusercontent.com/mrbumpy409/GeneralUser-GS/main/GeneralUser-GS.sf2
"""
import os
import subprocess
import tempfile

import mido
import numpy as np
from scipy.io import wavfile

HERE = os.path.dirname(os.path.realpath(__file__))
DEFAULT_SF2 = os.path.join(HERE, '..', 'soundfonts', 'GeneralUser-GS.sf2')
TAIL = 4.0  # seconds rendered past the loop for release and ring, then wrapped to the start

PROGRAMS = {
    'piano': 0, 'bright piano': 1, 'epiano': 4, 'harpsichord': 6, 'celesta': 8, 'glockenspiel': 9, 'music box': 10,
    'vibraphone': 11, 'marimba': 12, 'organ': 16, 'accordion': 21, 'nylon guitar': 24, 'steel guitar': 25,
    'jazz guitar': 26, 'clean guitar': 27, 'acoustic bass': 32, 'fingered bass': 33, 'fretless bass': 35,
    'violin': 40, 'viola': 41, 'cello': 42, 'tremolo strings': 44, 'pizzicato': 45, 'harp': 46, 'timpani': 47,
    'strings': 48, 'slow strings': 49, 'trumpet': 56, 'trombone': 57, 'muted trumpet': 59, 'french horn': 60,
    'brass': 61, 'alto sax': 65, 'tenor sax': 66, 'oboe': 68, 'bassoon': 70, 'clarinet': 71,
}
KITS = {'standard': 0, 'room': 8, 'power': 16, 'jazz': 32, 'brush': 40, 'orchestra': 48}
DRUMS = {'kick': 36, 'rim': 37, 'snare': 38, 'clap': 39, 'brush tap': 38, 'closed hat': 42, 'pedal hat': 44,
         'open hat': 46, 'ride': 51, 'ride bell': 53, 'tambourine': 54, 'crash': 49, 'cowbell': 56,
         'high bongo': 60, 'low bongo': 61, 'high conga': 63, 'low conga': 64, 'shaker': 70, 'triangle': 81,
         'open triangle': 81, 'mute triangle': 80, 'claves': 75, 'wood block': 76, 'cabasa': 69}


class Band:
    def __init__(self, song, sf2=DEFAULT_SF2, gain=0.5):
        self.song, self.sf2, self.gain = song, os.path.abspath(sf2), gain
        self.parts = []
        if not os.path.exists(self.sf2):
            raise FileNotFoundError(f'no SoundFont at {self.sf2}; see the download line in sampled.py')

    def part(self, bus, program, notes, pan=0.0, volume=100, gain=1.0):
        """notes: [(start seconds, length seconds, midi note, velocity)]"""
        prog = PROGRAMS[program] if isinstance(program, str) else program
        self.parts.append(dict(bus=bus, channel=0, program=prog, bank=0, notes=notes, pan=pan, volume=volume, gain=gain))

    def drums(self, bus, kit, hits, pan=0.0, volume=100, gain=1.0, length=0.2):
        """hits: [(start seconds, drum note or DRUMS name, velocity)]"""
        k = KITS[kit] if isinstance(kit, str) else kit
        notes = [(t, length, DRUMS[n] if isinstance(n, str) else n, v) for t, n, v in hits]
        self.parts.append(dict(bus=bus, channel=9, program=k, bank=128, notes=notes, pan=pan, volume=volume, gain=gain))

    def _midi(self, p, path):
        bpm, tpb = self.song.bpm, 480
        tick = lambda s: int(round(s / (60 / bpm) * tpb))
        ch = p['channel']
        ev = [(0, mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(bpm))),
              (0, mido.Message('control_change', channel=ch, control=0, value=127 if p['bank'] == 128 else 0)),
              (0, mido.Message('program_change', channel=ch, program=p['program'])),
              (0, mido.Message('control_change', channel=ch, control=7, value=p['volume'])),
              (0, mido.Message('control_change', channel=ch, control=10, value=int(round(64 + 63 * p['pan'])))),
              (0, mido.Message('control_change', channel=ch, control=91, value=0)),
              (0, mido.Message('control_change', channel=ch, control=93, value=0))]
        for t, d, m, v in p['notes']:
            a = tick(t)
            ev.append((a, mido.Message('note_on', channel=ch, note=int(m), velocity=int(max(1, min(127, v))))))
            ev.append((max(a + 1, tick(t + d)), mido.Message('note_off', channel=ch, note=int(m), velocity=0)))
        # a silent event past the end keeps the renderer going through the release tails
        ev.append((tick(self.song.length + TAIL), mido.Message('control_change', channel=ch, control=110, value=0)))
        ev.sort(key=lambda e: (e[0], e[1].type == 'note_on'))
        tr, now = mido.MidiTrack(), 0
        for a, msg in ev:
            tr.append(msg.copy(time=a - now))
            now = a
        f = mido.MidiFile(ticks_per_beat=tpb)
        f.tracks.append(tr)
        f.save(path)

    def render(self):
        """Render every part and place it on its bus. Returns self."""
        tmp = tempfile.mkdtemp()
        for i, p in enumerate(self.parts):
            mid, wav = os.path.join(tmp, f'{i}.mid'), os.path.join(tmp, f'{i}.wav')
            self._midi(p, mid)
            subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', str(self.gain), '-r', '44100',
                            '-F', wav, self.sf2, mid], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            sr, x = wavfile.read(wav)
            x = x.astype(np.float64) / (32768.0 if x.dtype == np.int16 else 1.0)
            if x.ndim == 1:
                x = np.stack([x, x], 1)
            self.song.place(p['bus'], x, 0.0, gain=p['gain'])
        return self
