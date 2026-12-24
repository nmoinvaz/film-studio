"""synth: a small music toolkit for looping film scores, built on numpy and scipy.

A Song is a fixed number of bars at a tempo. Sounds are placed on named buses and wrap around the end,
so every note, reverb tail and delay echo spills into the start: the rendered file loops seamlessly.
Instruments are plain functions that return numpy arrays (mono (n,) or stereo (n, 2)).

    from synth import Song, kick, snare, epiano
    song = Song(bpm=120, bars=8)
    for b in range(8):
        song.place('drums', kick(), song.at(b, 0))
        song.place('drums', snare(), song.at(b, 1))
    mix = song.master({'drums': 1.0})
    song.write(mix, 'demo.wav')
"""
import json
import shutil
import subprocess
import wave

import numpy as np
from scipy import signal

SR = 44100
_rng = np.random.default_rng(0)


def seed(n):
    """Reseed the noise used by drums, plucks and effects, for repeatable renders."""
    global _rng
    _rng = np.random.default_rng(n)


def hz(m):
    """MIDI note number to frequency (69 = A4 = 440 Hz)."""
    return 440.0 * 2 ** ((m - 69) / 12)


def tt(n):
    return np.arange(n) / SR


def noise(n):
    return _rng.standard_normal(n)


def lp(f, order=2):
    return signal.butter(order, min(f, SR / 2 - 200), "low", fs=SR, output="sos")


def hp(f, order=2):
    return signal.butter(order, f, "high", fs=SR, output="sos")


def bp(a, b, order=2):
    return signal.butter(order, [a, min(b, SR / 2 - 200)], "band", fs=SR, output="sos")


def stack(*sigs):
    """Sum signals of different lengths (mono or stereo) into one."""
    n = max(len(s) for s in sigs)
    st = any(s.ndim == 2 for s in sigs)
    out = np.zeros((n, 2) if st else n)
    for s in sigs:
        if st and s.ndim == 1:
            out[:len(s)] += s[:, None]
        else:
            out[:len(s)] += s
    return out


# ------------------------------------------------------------------ envelopes and oscillators
def adsr(n, a, d, s, r, dur):
    """Attack, decay to sustain level, and a release that starts at `dur` seconds."""
    t = tt(n)
    e = np.where(t < a, t / max(a, 1e-4), s + (1 - s) * np.exp(-(t - a) / max(d, 1e-4)))
    return e * np.clip((dur - t) / max(r, 1e-4) + 1, 0, 1)


def freq(m, n, glide_from=None, glide=0.05, vibrato=0.0, vib_rate=5.5, vib_delay=0.15, bend=0.0):
    """Per-sample frequency for note m: optional glide from another note, delayed vibrato, and a
    pitch bend in semitones that relaxes over 25 ms (a scoop into the note)."""
    t = tt(n)
    f = np.full(n, hz(m))
    if glide_from is not None:
        f0 = hz(glide_from)
        f = f0 * (hz(m) / f0) ** np.clip(t / glide, 0, 1)
    if bend:
        f = f * 2 ** (bend * np.exp(-t / 0.025) / 12)
    if vibrato:
        f = f * (1 + vibrato * np.clip((t - vib_delay) / 0.15, 0, 1) * np.sin(2 * np.pi * vib_rate * t))
    return f


def saw(f, phase=None):
    """Band-limited sawtooth (polyBLEP) for a per-sample frequency array."""
    ph = (np.cumsum(f) / SR + (_rng.random() if phase is None else phase)) % 1.0
    dt = np.clip(f / SR, 1e-6, 0.5)
    y = 2 * ph - 1
    m = ph < dt
    u = ph[m] / dt[m]
    y[m] -= u + u - u * u - 1
    m = ph > 1 - dt
    u = (ph[m] - 1) / dt[m]
    y[m] -= u * u + u + u + 1
    return y


def pulse(f, duty=0.5, phase=None):
    p0 = _rng.random() if phase is None else phase
    return 0.5 * (saw(f, p0) - saw(f, (p0 + duty) % 1.0))


def sine(f):
    return np.sin(2 * np.pi * np.cumsum(f) / SR)


def tri4(f):
    """The NES triangle: 32 steps, 4-bit."""
    ph = np.cumsum(f) / SR % 1.0
    step = np.floor(ph * 32)
    return np.where(step < 16, step, 31 - step) / 7.5 - 1


def filter_env(x, cutoffs, block=256):
    """Low-pass whose cutoff (Hz, one value per sample) is updated every `block` samples."""
    y = np.zeros_like(x)
    zi = np.zeros((1, 2))
    for i in range(0, len(x), block):
        sos = signal.butter(2, float(np.clip(cutoffs[i], 40, SR / 2 - 200)), "low", fs=SR, output="sos")
        seg, zi = signal.sosfilt(sos, x[i:i + block], zi=zi)
        y[i:i + block] = seg
    return y


def crush(x, hold=2, bits=8):
    """Sample-and-hold plus bit reduction, for chip grit or small-speaker lo-fi."""
    y = np.repeat(x[::hold], hold, axis=0)[:len(x)]
    q = 2 ** (bits - 1)
    return np.round(y * q) / q


def pan(x, p):
    """Mono to stereo with a constant-power pan, p in [-1, 1]."""
    return np.stack([x * np.cos((p + 1) * np.pi / 4), x * np.sin((p + 1) * np.pi / 4)], 1) * 1.414


# ------------------------------------------------------------------ drums
def kick(v=1.0, f0=50, punch=110, decay=0.22):
    n = int(0.45 * SR)
    t = tt(n)
    y = np.sin(2 * np.pi * np.cumsum(f0 + punch * np.exp(-t / 0.025)) / SR) * np.exp(-t / decay)
    y += 0.3 * signal.sosfilt(bp(2000, 7000), noise(n)) * np.exp(-t / 0.003)
    return np.tanh(1.4 * y) * v


def snare(v=1.0, tone=190, decay=0.12):
    n = int(0.35 * SR)
    t = tt(n)
    return (np.sin(2 * np.pi * tone * t) * np.exp(-t / 0.05) * 0.6 + signal.sosfilt(bp(1400, 9000), noise(n)) * np.exp(-t / decay)) * v


def clap(v=1.0):
    n = int(0.3 * SR)
    t = tt(n)
    e = sum((t >= o) * np.exp(-np.clip(t - o, 0, None) / d) for o, d in ((0, .005), (.011, .005), (.022, .08)))
    return signal.sosfilt(bp(1000, 5500), noise(n)) * e * v


def rim(v=1.0):
    n = int(0.06 * SR)
    t = tt(n)
    return (signal.sosfilt(bp(1500, 6000), noise(n)) * 0.6 + np.sin(2 * np.pi * 900 * t) * 0.5) * np.exp(-t / 0.012) * v


def hat(v=1.0, decay=0.02):
    n = int(decay * 7 * SR)
    return signal.sosfilt(hp(7500, 4), noise(n)) * np.exp(-tt(n) / decay) * v


def shaker(v=1.0):
    n = int(0.08 * SR)
    t = tt(n)
    return signal.sosfilt(bp(4000, 11000), noise(n)) * np.clip(t / 0.01, 0, 1) * np.exp(-t / 0.03) * v


def tom(f=150, v=1.0):
    n = int(0.4 * SR)
    t = tt(n)
    return np.sin(2 * np.pi * np.cumsum(f * (1 + 0.5 * np.exp(-t / 0.03))) / SR) * np.exp(-t / 0.15) * v


def cymbal(v=1.0, decay=0.6):
    n = int(decay * 4 * SR)
    t = tt(n)
    y = signal.sosfilt(hp(5000, 2), noise(n)) + 0.3 * np.sin(2 * np.pi * 4300 * t) * np.sin(2 * np.pi * 6100 * t)
    return y * np.exp(-t / decay) * v


# ------------------------------------------------------------------ bass
def fm_bass(m, dur, v=1.0, pop=False):
    """Slap-style FM bass; pop=True for the bright octave 'pop' notes."""
    n = int((dur + 0.03) * SR)
    t = tt(n)
    f = hz(m)
    idx = (5.5 if pop else 3.0) * np.exp(-t / (0.025 if pop else 0.05)) + 0.5
    y = np.sin(2 * np.pi * f * t + idx * np.sin(2 * np.pi * f * t)) + 0.5 * np.sin(2 * np.pi * f * t)
    e = np.clip(t / 0.0015, 0, 1) * np.exp(-t / 0.5) * np.clip((dur - t) / 0.015 + 1, 0, 1)
    return np.tanh(1.3 * y * e) * v


def sine_bass(m, dur, v=1.0):
    """Round, soft bass: a sine with a touch of second harmonic."""
    n = int((dur + 0.1) * SR)
    t = tt(n)
    y = np.sin(2 * np.pi * hz(m) * t) + 0.25 * np.sin(4 * np.pi * hz(m) * t) * np.exp(-t / 0.15)
    return np.tanh(1.2 * y) * np.clip(t / 0.012, 0, 1) * np.exp(-t / 1.6) * np.clip((dur - t) / 0.06 + 1, 0, 1) * v


def synth_bass(m, dur, v=1.0):
    """Plucky filtered saw bass."""
    n = int((dur + 0.03) * SR)
    t = tt(n)
    return filter_env(saw(np.full(n, hz(m))), 250 + 2200 * np.exp(-t / 0.06)) * adsr(n, 0.002, 0.2, 0.7, 0.02, dur) * v


# ------------------------------------------------------------------ keys, strings, pads, leads
def epiano(m, dur, v=0.7):
    """FM electric piano (stereo, gently detuned, with tremolo)."""
    n = int((dur + 1.2) * SR)
    t = tt(n)
    out = np.zeros((n, 2))
    for ch, det in ((0, 0.998), (1, 1.002)):
        f = hz(m) * det
        mod = (0.6 * v + 0.2) * np.exp(-t / 0.7) * np.sin(2 * np.pi * f * t) + 0.35 * v * np.exp(-t / 0.02) * np.sin(2 * np.pi * f * 14 * t)
        out[:, ch] = np.sin(2 * np.pi * f * t + mod)
    e = np.exp(-t / 2.2) * np.clip((dur - t) / 0.35 + 1, 0, 1) * np.clip(t / 0.006, 0, 1)
    trem = 1 + 0.12 * np.sin(2 * np.pi * 4.2 * t)[:, None] * np.array([1, -1])
    return out * e[:, None] * trem * v


def pluck(m, dur, damp=0.5, bright=0.7, sustain=0.996):
    """Karplus-Strong string. Low damp and high sustain ring; high damp gives a palm-muted chug."""
    f = hz(m)
    N = max(2, int(round(SR / f)))
    n = int(dur * SR)
    buf = signal.sosfilt(lp(1500 + 9000 * bright), noise(N))
    buf -= buf.mean()
    out = np.zeros(n)
    for k in range(0, n, N):
        seg = buf[:min(N, n - k)]
        out[k:k + len(seg)] = seg
        buf = sustain * (damp * 0.5 * (buf + np.roll(buf, -1)) + (1 - damp) * buf)
    return out * np.clip((dur - tt(n)) / 0.015, 0, 1)


def strum(notes, dur, down=True, spread=0.011, **kw):
    """Strum a chord of MIDI notes (low to high); down=False plays them high to low."""
    order = notes if down else notes[::-1]
    return stack(*[np.concatenate([np.zeros(int(i * spread * SR)), pluck(m, dur, **kw)]) for i, m in enumerate(order)])


def synth_pluck(m, v=1.0, decay=0.12):
    n = int(0.4 * SR)
    t = tt(n)
    x = saw(np.full(n, hz(m))) * 0.7 + pulse(np.full(n, hz(m) * 1.004), 0.3) * 0.4
    return filter_env(x, 500 + 5000 * np.exp(-t / 0.05)) * np.exp(-t / decay) * v


def pad(notes, dur, cutoff=2400, attack=0.2, release=0.4, detune=0.1):
    """Soft detuned-saw chord (stereo)."""
    n = int((dur + release + 0.05) * SR)
    out = np.zeros((n, 2))
    for m in notes:
        for ch, d in ((0, -detune), (1, detune), (0, detune * 0.4), (1, -detune * 0.4)):
            out[:, ch] += saw(np.full(n, hz(m) * 2 ** (d / 12)))
    out = signal.sosfilt(lp(cutoff), out, axis=0)
    return out * adsr(n, attack, 0.5, 0.8, release, dur)[:, None] / (2 * len(notes))


def brass(notes, dur, v=1.0):
    """Synth brass stab: saw ensemble with a snappy filter."""
    n = int((dur + 0.15) * SR)
    t = tt(n)
    x = sum(saw(np.full(n, hz(m) * 2 ** (d / 12))) for m in notes for d in (-0.08, 0, 0.08))
    cut = 800 + 5000 * np.exp(-t / 0.07) + 1200 * (t < dur)
    return filter_env(x, cut) * adsr(n, 0.01, 0.12, 0.7, 0.08, dur) / (3 * len(notes)) * v


def lead(m, dur, prev=None, v=1.0, bright=2500):
    """Two-saw synth lead with portamento from the previous note."""
    n = int((dur + 0.15) * SR)
    t = tt(n)
    f = freq(m, n, glide_from=prev, glide=0.04)
    x = saw(f) * 0.6 + saw(f * 1.006) * 0.5
    return filter_env(x, bright + 2000 * np.exp(-t / 0.1)) * adsr(n, 0.005, 0.25, 0.7, 0.06, dur) * v


def trumpet(m, dur, v=1.0):
    n = int((dur + 0.2) * SR)
    t = tt(n)
    f = freq(m, n, bend=-1.5, vibrato=0.006, vib_delay=0.2)
    x = saw(f) * 0.7 + pulse(f, 0.4) * 0.4
    cut = 1200 + 3800 * np.clip(t / 0.04, 0, 1) * (0.7 + 0.3 * np.exp(-t / 0.2))
    return np.tanh(1.5 * filter_env(x, cut) * adsr(n, 0.02, 0.2, 0.8, 0.06, dur)) * v


def whistle(m, dur, v=1.0):
    n = int((dur + 0.15) * SR)
    f = freq(m, n, bend=-0.6, vibrato=0.012, vib_rate=5.8, vib_delay=0.1)
    y = sine(f) + signal.sosfilt(bp(hz(m) * 0.9, hz(m) * 1.1), noise(n)) * 0.3
    return y * adsr(n, 0.03, 0.2, 0.85, 0.08, dur) * v


# ------------------------------------------------------------------ mallets and bells
def bell(m, v=1.0, dur=1.4, ratio=3.5, index=2.0):
    n = int(dur * SR)
    t = tt(n)
    f = hz(m)
    y = np.sin(2 * np.pi * f * t + index * np.exp(-t / 0.22) * np.sin(2 * np.pi * f * ratio * t)) * np.exp(-t / (dur / 3.5))
    y += 0.25 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t / 0.2)
    return y * np.clip(t / 0.002, 0, 1) * v


def kalimba(m, v=1.0, dur=1.4):
    n = int(dur * SR)
    t = tt(n)
    f = hz(m)
    y = np.sin(2 * np.pi * f * t + 0.8 * np.exp(-t / 0.05) * np.sin(2 * np.pi * f * 5.4 * t))
    y += 0.2 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t / 0.15)
    return y * np.exp(-t / 0.45) * np.clip(t / 0.003, 0, 1) * v


def glock(m, v=1.0, dur=1.2):
    n = int(dur * SR)
    t = tt(n)
    f = hz(m)
    y = np.sin(2 * np.pi * f * t + 0.7 * np.exp(-t / 0.04) * np.sin(2 * np.pi * f * 2.76 * t)) + 0.3 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t / 0.2)
    return y * np.exp(-t / 0.5) * np.clip(t / 0.002, 0, 1) * v


def woodblock(v=1.0, f=820):
    n = int(0.12 * SR)
    t = tt(n)
    return (np.sin(2 * np.pi * f * t) * 0.7 + np.sin(2 * np.pi * f * 1.63 * t) * 0.3) * np.exp(-t / 0.025) * v


# ------------------------------------------------------------------ chip voices (NES-style)
def chip_pulse(m, dur, duty=0.5, decay=None, sustain=1.0, soft=None, v=1.0, slide_to=None):
    """Square/pulse voice with 16-step volume. soft=Hz low-passes it into a rounder tone."""
    n = int((dur + 0.03) * SR)
    t = tt(n)
    f = np.full(n, hz(m)) if slide_to is None else hz(m) * (hz(slide_to) / hz(m)) ** np.clip(t / dur, 0, 1)
    ph = np.cumsum(f) / SR % 1.0
    e = np.clip(t / 0.004, 0, 1) * np.clip((dur - t) / 0.02 + 1, 0, 1)
    if decay:
        e = e * (sustain + (1 - sustain) * np.exp(-t / decay))
    y = np.where(ph < duty, 1.0, -1.0) * np.round(e * 15) / 15 * v
    return signal.sosfilt(lp(soft), y) if soft else y


def chip_tri(m, dur, v=1.0):
    n = int((dur + 0.02) * SR)
    return tri4(np.full(n, hz(m))) * np.clip((dur - tt(n)) / 0.01 + 1, 0, 1) * v


def chip_noise(dur, rate=8000, decay=0.05, v=1.0):
    n = int(dur * SR)
    hold = max(1, int(SR / rate))
    y = np.repeat(np.sign(_rng.standard_normal(n // hold + 2)), hold)[:n]
    return y * np.round(np.exp(-tt(n) / decay) * 15) / 15 * v


# ------------------------------------------------------------------ a voice
def voice(pitch, formants, dur, level=None, breath=0.02, widths=(70, 90, 130, 180, 220), v=1.0):
    """A voice on vowels that glide, such as "wow" or "yeah": the harmonics of a pitch, each as loud as the
    mouth's resonances make it at that moment.

    pitch is [(u, Hz), ...] with u from 0 to 1 through the sound, and formants a list of the same, one for each
    resonance from the lowest up. Two say which vowel it is: about 300 and 700 Hz for oo, 780 and 1200 for ah,
    300 and 2300 for ee. Higher ones give the voice its body, and two are added if fewer than four are given.
    level is how loud it is through the sound, as [(u, 0 to 1), ...].
    """
    n = int(dur * SR)
    u = np.linspace(0, 1, n)
    curve = lambda pts: np.interp(u, [q[0] for q in pts], [q[1] for q in pts])
    # the pitch wavers a little, as a throat's does
    f = curve(pitch) * (1 + 0.012 * signal.sosfilt(lp(9), noise(n)) / 0.05)
    phase = 2 * np.pi * np.cumsum(f) / SR
    F = [curve(q) for q in formants] + [np.full(n, hz_) for hz_ in (3400, 4400)][max(0, len(formants) - 2):]
    y = np.zeros(n)
    for k in range(1, int(6000 / f.min()) + 1):
        fk = k * f
        # the throat's buzz falls away 6 dB an octave, and each resonance lifts what lies near it
        amp = 1.0 / k
        for Fi, bw in zip(F, widths):
            amp = amp / np.sqrt((1 - (fk / Fi) ** 2) ** 2 + (fk * bw / Fi ** 2) ** 2)
        y += np.where(fk < SR * 0.45, amp, 0) * np.sin(k * phase)
    if breath:
        y += breath * np.abs(y).max() * signal.sosfilt(bp(500, 4000), noise(n))
    e = curve(level) if level else np.ones(n)
    t = tt(n)
    return y / (np.abs(y).max() or 1) * e * np.clip(t / 0.02, 0, 1) * np.clip((dur - t) / 0.05, 0, 1) * v


# ------------------------------------------------------------------ effects for moments in the picture
def whoosh(dur, fa, fb, v=1.0, rise=True):
    """Band of noise sweeping from fa to fb Hz; rise=True swells in, False fades out (stereo)."""
    n = int(dur * SR)
    t = tt(n)
    src = noise(n)
    out = np.zeros(n)
    for i in range(0, n, 1024):
        f = fa * (fb / fa) ** (i / n)
        blk = signal.sosfilt(bp(max(40, f * 0.6), min(f * 1.6, 18000)), src[max(0, i - 4096):i + 1024])
        out[i:i + 1024] = blk[-min(1024, n - i):]
    e = (t / dur) ** 2 if rise else np.clip(t / 0.03, 0, 1) * np.exp(-t / (dur * 0.35))
    return np.stack([out * e, np.roll(out, 220) * e], 1) * v


def thump(v=1.0, f0=70):
    n = int(0.5 * SR)
    t = tt(n)
    return np.tanh(2 * np.sin(2 * np.pi * np.cumsum(f0 * (1 + 1.5 * np.exp(-t / 0.03))) / SR) * np.exp(-t / 0.18)) * v


def glass(dur=1.5, v=1.0, density=1.0, seed_=4):
    """Breaking glass: a noise crack plus dozens of high, randomly timed tinkles (stereo)."""
    r = np.random.default_rng(seed_)
    n = int(dur * SR)
    t = tt(n)
    out = np.zeros((n, 2))
    for _ in range(int(60 * density)):
        st = int(r.exponential(0.1 * dur) * SR)
        if st >= n:
            continue
        m = n - st
        tone = np.sin(2 * np.pi * r.uniform(2500, 9500) * tt(m) + r.random() * 6) * np.exp(-tt(m) / r.uniform(0.02, 0.15))
        p = r.uniform(-1, 1)
        out[st:, 0] += tone * np.cos((p + 1) * np.pi / 4) * r.uniform(0.3, 1)
        out[st:, 1] += tone * np.sin((p + 1) * np.pi / 4) * r.uniform(0.3, 1)
    out += (signal.sosfilt(hp(2500), noise(n)) * np.exp(-t / 0.05))[:, None] * 0.8
    return out * v / 6


def balance(x, p):
    """Lean a stereo signal left or right, p in [-1, 1], by turning down the far side."""
    return x * np.array([min(1.0, 1 - p), min(1.0, 1 + p)])


def _scatter(out, sig, t, p):
    """Add a mono signal to a stereo one at t seconds, panned to p, wrapping past its end."""
    idx = (np.arange(len(sig)) + int(t * SR)) % len(out)
    np.add.at(out[:, 0], idx, sig * np.cos((p + 1) * np.pi / 4))
    np.add.at(out[:, 1], idx, sig * np.sin((p + 1) * np.pi / 4))


def plop(v=1.0, f0=420, rise=2.4, dur=0.16):
    """A drop, or a small thing, going into water: the chirp of the bubble it makes, rising from f0 Hz by
    `rise` times, under a tick of spray."""
    n = int(dur * SR)
    t = tt(n)
    f = f0 * (1 + (rise - 1) * (t / dur) ** 0.6)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (dur * 0.3)) * np.clip(t / 0.004, 0, 1)
    return (y + signal.sosfilt(hp(3000), noise(n)) * np.exp(-t / 0.006) * 0.25) * v


def splash(v=1.0, size=1.0, seed_=7):
    """Something breaking the water (stereo): a slap of spray that darkens as it falls away, the hollow plunge
    under it, and the drops that land after. size 0.1 is a fish's tail, 1 a fish hauled out, 2 a body going in."""
    r = np.random.default_rng(seed_)
    n = int((0.5 + 0.9 * size) * SR)
    t = tt(n)
    src = r.standard_normal(n)
    crash = np.zeros(n)
    for i in range(0, n, 512):
        fc = 900 + 7000 * np.exp(-i / SR / (0.09 * (0.5 + size)))
        blk = signal.sosfilt(bp(250, fc), src[max(0, i - 2048):i + 512])
        crash[i:i + 512] = blk[-min(512, n - i):]
    crash *= np.clip(t / 0.004, 0, 1) * (0.75 * np.exp(-t / (0.07 + 0.1 * size)) + 0.25 * np.exp(-t / (0.25 + 0.3 * size)))
    f = 150 / np.sqrt(size + 0.2) * (1 + 0.8 * np.exp(-t / 0.05))
    plunge = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (0.08 + 0.06 * size)) * 0.5 * min(1.0, size)
    out = np.stack([crash, np.roll(crash, 180)], 1) + plunge[:, None]
    for _ in range(int(10 * size)):
        st = r.uniform(0.08, 0.4 + 0.7 * size)
        d = plop(r.uniform(0.2, 0.5), r.uniform(500, 1500), r.uniform(1.6, 2.6), r.uniform(0.05, 0.11))
        m = min(len(d), n - int(st * SR))
        _scatter(out, d[:m], st, r.uniform(-0.8, 0.8))
    return out * v * 0.6


def _shaped(r, n, shape):
    """Noise n samples long with the spectrum `shape` (one gain for each rfft bin). It runs round into itself, so it
    loops without a seam."""
    x = np.fft.irfft(np.fft.rfft(r.standard_normal(n)) * shape, n=n)
    return x / np.abs(x).max()


def stream(dur, v=1.0, babble=1.0, seed_=3):
    """A river running by for dur seconds (stereo), looping without a seam: the wash of the water, swelling and
    falling slowly, and the babble of bubbles over stones. babble 0 is a broad, smooth river and 2 a busy brook."""
    r = np.random.default_rng(seed_)
    n = int(dur * SR)
    t = tt(n)
    fr = np.fft.rfftfreq(n, 1 / SR)
    shape = (fr / 600) / (1 + (fr / 600) ** 2) / (1 + (fr / 5000) ** 2) + 0.06 / (1 + (fr / 9000) ** 4)
    out = np.zeros((n, 2))
    for ch in range(2):
        swell = 1 + sum(a * np.sin(2 * np.pi * t * max(1, round(dur * c)) / dur + r.uniform(0, 6)) for a, c in ((0.22, 0.11), (0.14, 0.31)))
        out[:, ch] = _shaped(r, n, shape) * swell
    for _ in range(int(dur * 14 * babble)):
        _scatter(out, plop(r.uniform(0.05, 0.2), r.uniform(300, 1100), r.uniform(1.3, 2.2), r.uniform(0.03, 0.09)), r.uniform(0, dur), r.uniform(-1, 1))
    return out * v * 0.3


def breeze(dur, v=1.0, gusts=1.0, seed_=5):
    """Wind in leaves for dur seconds (stereo), looping without a seam: a soft hiss that rises in gusts and dies
    away. gusts 0 is a steady air and 2 a restless one."""
    r = np.random.default_rng(seed_)
    n = int(dur * SR)
    fr = np.fft.rfftfreq(n, 1 / SR)
    shape = (fr / 2500) ** 2 / (1 + (fr / 2500) ** 2) ** 2 / (1 + (fr / 7000) ** 2)
    slow = _shaped(r, n, (fr < 0.6) * (fr > 0))
    env = np.clip(0.55 + 0.45 * gusts * slow, 0.08, None) ** 2
    return np.stack([_shaped(r, n, shape) * env, _shaped(r, n, shape) * np.roll(env, n // 9)], 1) * v * 0.2


def birdsong(dur, v=1.0, density=1.0, low=2200, high=6000, seed_=11):
    """Small birds singing over dur seconds (stereo), wrapping past the end so it loops. Each song is a few quick
    notes from a bird somewhere to the left or right: falling chirps, a trill, a two-note call or rising whistles.
    density is how many songs there are every three seconds, spread evenly through the time, and low and high bound
    their pitch in Hz."""
    r = np.random.default_rng(seed_)
    out = np.zeros((int(dur * SR), 2))

    def note(f0, f1, d, vib=0.0, rate=28):
        t = tt(int(d * SR))
        ph = 2 * np.pi * np.cumsum(f0 * (f1 / f0) ** (t / d) * (1 + vib * np.sin(2 * np.pi * rate * t))) / SR
        return (np.sin(ph) + 0.15 * np.sin(2 * ph)) * np.sin(np.pi * t / d) ** 0.7

    count = max(1, int(round(dur / 3 * density)))
    for i in range(count):
        st, p, g, f, kind = (i + r.random()) * dur / count, r.uniform(-0.9, 0.9), r.uniform(0.35, 1.0), r.uniform(low, high), r.integers(0, 4)
        if kind == 0:
            gap = r.uniform(0.09, 0.14)
            notes = [(i * gap, note(f * 1.25, f * 0.8, r.uniform(0.05, 0.08))) for i in range(r.integers(3, 7))]
        elif kind == 1:
            k, gap = r.integers(8, 16), r.uniform(0.045, 0.06)
            notes = [(i * gap, note(f * (1 + 0.02 * i), f * 1.12 * (1 + 0.02 * i), gap * 0.7) * (0.5 + 0.5 * i / k)) for i in range(k)]
        elif kind == 2:
            notes = [(0, note(f * 1.2, f * 1.18, 0.16, 0.01, 25)), (0.22, note(f * 0.9, f * 0.82, 0.24, 0.012, 22))]
        else:
            notes = [(i * 0.2, note(f * 0.8, f * 1.3, 0.13)) for i in range(r.integers(2, 4))]
        for off, s in notes:
            _scatter(out, s * g, st + off, p)
    return out * v * 0.2


def boom(v=1.0, size=1.0, seed_=9):
    """An explosion (stereo): a crack, a blast that darkens as it dies away, and a low drop under them. size 0.4 is a
    grenade across the street, 1 a car going up and 2 a building, longer and deeper."""
    r = np.random.default_rng(seed_)
    n = int((1.2 + 1.4 * size) * SR)
    t = tt(n)
    f = 26 + (110 / size - 26) * np.exp(-t / (0.12 * size))
    drop = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.clip(t / 0.003, 0, 1) * np.exp(-t / (0.3 + 0.22 * size))
    out = np.zeros((n, 2))
    for ch in range(2):
        src = r.standard_normal(n)
        crack = signal.sosfilt(bp(800, 6000), src) * np.exp(-t / 0.045)
        blast = signal.sosfilt(lp(900 / size), src) * np.exp(-t / (0.22 + 0.2 * size))
        rumble = signal.sosfilt(lp(120), src) * np.clip(t / 0.08, 0, 1) * np.exp(-t / (0.4 + 0.45 * size))
        out[:, ch] = crack * 0.5 + blast * 5 * np.sqrt(size) + rumble * 6 + drop * 1.1
    out = np.tanh(out * 0.9)
    return out * np.clip((n - np.arange(n)) / (0.2 * SR), 0, 1)[:, None] * v


def flyby(dur, v=1.0, peak=0.45, near=1.0, side=1, seed_=13):
    """A jet or a fast machine going past in dur seconds (stereo): a roar and a hiss that swell to `peak` of the way
    through, its whine falling as it goes by. near 0.5 passes far off and slowly, 2 close and sudden. side 1 goes
    from left to right and -1 from right to left."""
    r = np.random.default_rng(seed_)
    n = int(dur * SR)
    t = tt(n) / dur
    past = (t - peak) * near / 0.16
    e = 0.06 + 0.94 / (1 + past ** 2)
    whine = np.sin(2 * np.pi * np.cumsum(1050 - 350 * past / np.sqrt(1 + past ** 2)) / SR)
    roar = signal.sosfilt(bp(40, 420), r.standard_normal(n))
    hiss = signal.sosfilt(bp(700, 5200), r.standard_normal(n))
    # the hiss is heard as it comes, and the low roar is what it leaves behind
    y = (roar * (4 + 3 * np.tanh(past)) + hiss * (0.9 - 0.4 * np.tanh(past)) + whine * 0.12) * e
    y *= np.clip(t * dur / 0.1, 0, 1) * np.clip((1 - t) * dur / 0.3, 0, 1)
    p = side * past / np.sqrt(1 + past ** 2) * 0.85
    y = np.stack([y * np.cos((p + 1) * np.pi / 4), y * np.sin((p + 1) * np.pi / 4)], 1)
    return y / np.abs(y).max() * 0.9 * v


def alarm(dur, v=1.0, low=620, high=830, rate=1.2):
    """A two-tone alarm for dur seconds, going from high to low and back `rate` times a second."""
    n = int(dur * SR)
    t = tt(n)
    p = 2 * np.pi * np.cumsum(np.where((t * rate) % 1 < 0.5, high, low)) / SR
    y = np.sin(p) + 0.3 * np.sin(3 * p) + 0.12 * np.sin(5 * p)
    return y * np.clip(t / 0.01, 0, 1) * np.clip((dur - t) / 0.05, 0, 1) * 0.6 * v


def fire(dur, v=1.0, crackle=1.0, seed_=17):
    """A fire burning for dur seconds (stereo), looping without a seam: a low, uneven roar and the snap of the wood.
    crackle 0 is a steady blaze and 2 a fresh, spitting one."""
    r = np.random.default_rng(seed_)
    n = int(dur * SR)
    fr = np.fft.rfftfreq(n, 1 / SR)
    shape = (fr / 120) / (1 + (fr / 120) ** 2) / (1 + (fr / 900) ** 2)
    slow = _shaped(r, n, (fr < 5) * (fr > 0))
    out = np.stack([_shaped(r, n, shape) * (0.7 + 0.3 * slow), _shaped(r, n, shape) * (0.7 + 0.3 * np.roll(slow, n // 7))], 1)
    for _ in range(int(dur * 16 * crackle)):
        m = int(r.uniform(0.004, 0.02) * SR)
        snap = signal.sosfilt(bp(1200, 7000), r.standard_normal(m)) * np.exp(-tt(m) / 0.003)
        _scatter(out, snap * r.uniform(0.1, 1) ** 2, r.uniform(0, dur), r.uniform(-0.7, 0.7))
    return out * v * 0.4


# ------------------------------------------------------------------ songs, buses, mixing
class Bus:
    def __init__(self, n):
        self.x = np.zeros((n, 2))

    def place(self, sig, t, pan_=0.0, gain=1.0):
        """Add a signal starting at t seconds; anything past the end wraps to the start."""
        n = len(self.x)
        idx = (np.arange(len(sig)) + int(round(t * SR))) % n
        if sig.ndim == 1:
            lg, rg = np.cos((pan_ + 1) * np.pi / 4) * 1.414, np.sin((pan_ + 1) * np.pi / 4) * 1.414
            np.add.at(self.x[:, 0], idx, sig * lg * gain)
            np.add.at(self.x[:, 1], idx, sig * rg * gain)
        else:
            np.add.at(self.x[:, 0], idx, sig[:, 0] * gain)
            np.add.at(self.x[:, 1], idx, sig[:, 1] * gain)


class Song:
    def __init__(self, bpm, bars, beats_per_bar=4, seed_=0):
        seed(seed_)
        self.bpm, self.bars = bpm, bars
        self.beat = 60 / bpm
        self.bar = self.beat * beats_per_bar
        self.step = self.beat / 4
        self.length = self.bar * bars
        self.n = int(round(self.length * SR))
        self.t = np.arange(self.n) / SR
        self.buses = {}

    # ---- time
    def at(self, bar, beat=0.0, step=0.0):
        """Seconds at a bar (0-based), a beat within it and a 16th-note step within that beat."""
        return bar * self.bar + beat * self.beat + step * self.step

    # ---- placing sounds
    def bus(self, name):
        if name not in self.buses:
            self.buses[name] = Bus(self.n)
        return self.buses[name]

    def place(self, bus, sig, t, pan_=0.0, gain=1.0):
        self.bus(bus).place(sig, t, pan_, gain)

    def play(self, bus, bar, notes, instrument, gain=1.0, pan_=0.0, length=0.95, **kw):
        """notes: [(step16, midi, steps)] within `bar`; instrument(midi, seconds, **kw) -> signal."""
        for step, m, d in notes:
            self.place(bus, instrument(m, d * self.step * length, **kw), self.at(bar, 0, step), pan_, gain)

    # ---- whole-bus effects, all circular so the loop stays seamless
    def filter(self, x, sos):
        return signal.sosfilt(sos, np.concatenate([x, x], axis=0), axis=0)[len(x):]

    def conv(self, x, ir):
        irp = np.zeros(len(x))
        irp[:len(ir)] = ir
        return np.fft.irfft(np.fft.rfft(x) * np.fft.rfft(irp), n=len(x))

    def sweep(self, x, cutoff_at, kind="low", block=512):
        """Time-varying Butterworth: cutoff_at(seconds) -> Hz."""
        out = np.zeros_like(x)
        zi = None
        for rep in range(2):
            for i in range(0, len(x), block):
                sos = signal.butter(2, float(np.clip(cutoff_at(i / SR), 30, SR / 2 - 200)), kind, fs=SR, output="sos")
                if zi is None:
                    zi = np.zeros((sos.shape[0], 2, x.shape[1]))
                y, zi = signal.sosfilt(sos, x[i:i + block], axis=0, zi=zi)
                if rep:
                    out[i:i + block] = y
        return out

    def reverb(self, x, seconds=1.8, tone=6000, seed_=1, gate=None):
        """Noise-tail reverb. gate=seconds gives an 80s gated room (flat then cut)."""
        out = np.zeros_like(x)
        for ch in range(2):
            r = np.random.default_rng(seed_ + ch)
            n = int(seconds * SR)
            t = tt(n)
            env = np.exp(-t * 6.9 / seconds) if gate is None else np.clip((gate - t) / 0.025, 0, 1)
            ir = signal.sosfilt(lp(tone), r.standard_normal(n) * env)
            ir[:int(0.01 * SR)] = 0
            out[:, ch] = self.conv(x[:, ch], ir / np.sqrt((ir ** 2).sum()))
        return out

    def delay(self, x, seconds, feedback=0.35, taps=6, pingpong=True):
        n = int(seconds * taps * SR) + 2
        irl, irr = np.zeros(n), np.zeros(n)
        for k in range(1, taps + 1):
            (irl if (k % 2 or not pingpong) else irr)[int(round(k * seconds * SR))] = feedback ** (k - 1)
        if not pingpong:
            irr = irl
        mono = x.mean(1)
        return np.stack([self.conv(mono, irl), self.conv(mono, irr)], 1)

    def chorus(self, x, depth=0.0025, rate=0.8, base=0.012, mix=0.6):
        out = np.zeros_like(x)
        for ch, ph in ((0, 0.0), (1, np.pi / 2)):
            d = (base + depth * np.sin(2 * np.pi * rate * self.t + ph)) * SR
            idx = np.arange(self.n) - d
            i0 = np.floor(idx).astype(int)
            fr = idx - i0
            out[:, ch] = x[i0 % self.n, ch] * (1 - fr) + x[(i0 + 1) % self.n, ch] * fr
        return x * (1 - mix) + out * mix

    def wobble(self, x, depth=0.0015, rate=0.35):
        """Tape wow: a slowly swaying delay that bends pitch a little."""
        return self.chorus(x, depth=depth, rate=rate, base=0.004, mix=1.0)

    def duck(self, times, depth=0.5, release=0.09):
        """A gain curve that dips after each time (sidechain pumping from a kick)."""
        g = np.ones(self.n)
        for k in times:
            i0 = int(round(k * SR))
            n = int(release * 4 * SR)
            idx = (np.arange(n) + i0) % self.n
            g[idx] = np.minimum(g[idx], 1 - depth * np.exp(-np.arange(n) / SR / release))
        return g

    # ---- the finished file
    def master(self, stems, rms_db=-21.0, ceiling=0.7, lowpass=15000, highpass=30, drive=1.2, report=True):
        """stems: {bus name: gain} or [(bus name or array, gain)]. Sums, gently saturates, then sets
        the average level to rms_db and keeps peaks under `ceiling`. Returns a stereo float array."""
        parts = []
        for k, g in (stems.items() if isinstance(stems, dict) else stems):
            x = self.buses[k].x if isinstance(k, str) else k
            parts.append((k if isinstance(k, str) else 'stem', x * g))
        mix = sum(x for _, x in parts)
        mix = self.filter(self.filter(mix, lp(lowpass)), hp(highpass))
        peak = np.abs(mix).max() or 1.0
        mix = np.tanh(mix / peak * drive) / drive
        out = mix * (10 ** (rms_db / 20) / np.sqrt((mix ** 2).mean()))
        out *= min(1.0, ceiling / np.abs(out).max())
        if report:
            for name, x in parts:
                if isinstance(name, str):
                    print(f"  {name:10s} {20 * np.log10(np.sqrt((x ** 2).mean()) / peak + 1e-9):6.1f} dB")
            print(f"  mix        rms {20 * np.log10(np.sqrt((out ** 2).mean())):.1f} dB, peak {20 * np.log10(np.abs(out).max()):.1f} dBFS")
        return out

    def write(self, x, path):
        with wave.open(path, "wb") as w:
            w.setnchannels(2)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes())
        return path


def encode(wav_path, fmt="flac"):
    """Encode a WAV to 'flac' (lossless, sample-exact loops) or 'aac' (.mp4, small), using macOS
    afconvert or else ffmpeg."""
    out = wav_path.rsplit(".", 1)[0] + (".flac" if fmt == "flac" else ".mp4")
    if shutil.which("afconvert"):
        args = ["-f", "flac", "-d", "flac"] if fmt == "flac" else ["-f", "mp4f", "-d", "aac", "-b", "192000"]
        subprocess.run(["afconvert", *args, wav_path, out], check=True)
    elif shutil.which("ffmpeg"):
        args = ["-c:a", "flac"] if fmt == "flac" else ["-c:a", "aac", "-b:a", "192k"]
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav_path, *args, out], check=True)
    else:
        raise RuntimeError("neither afconvert nor ffmpeg is installed; use the WAV or encode it elsewhere")
    return out


def report(x, sections=None):
    """Print the audioreport summary for a mixed array: loudness, peaks, balance, loop click."""
    import audioreport
    r = audioreport.analyze(x, SR, sections)
    print(audioreport.report_text(r))
    return r


def load_cues(path):
    """Read the cue list written by `pix cues` (from Timeline.exportCues): [{name, t, ...}]."""
    with open(path) as f:
        return json.load(f)
