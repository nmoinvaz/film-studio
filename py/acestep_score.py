#!/usr/bin/env python3
"""Score a film with ACE-Step 1.5 (https://github.com/ace-step/ACE-Step-1.5): render a few realistic takes per
style, let the model listen back to each one, keep the take that best fits the brief, and fit it to the film's
loop so it plays in sync with the picture.

Run it inside ACE-Step's own environment:
    uv run --project ~/Source/ACE-Step-1.5 python py/acestep_score.py film/options.json
    uv run --project ~/Source/ACE-Step-1.5 python py/acestep_score.py --describe take.wav   (listen back)

options.json (paths relative to it):
    {
      "bpm": 96, "bars": 20, "key": "C major",
      "mode": "text",                "text" composes from the caption, "cover" restyles a guide recording
      "think": true,                 text only: the planner LM lays the take out first, which follows briefs better
      "negative": "flute, lo-fi",    with think: sounds to steer away from
      "guide": "music.wav",          cover only: a render of the film's own score (see sampled.py)
      "strength": 0.25,              cover only: 1.0 follows the guide closely, 0.2 keeps only its timing and bones
      "takes": 3,                    takes per style
      "avoid": ["flute", "vocal"],   words that rule a take out when its description mentions them
      "out": "options",
      "styles": [{ "id": "lounge", "name": "Guitar Lounge", "caption": "...", "seed": 7,
                   "want": ["electric guitar", "fretless bass"] }]
    }

A style may override bpm, bars, key, guide, mode, strength, think, negative, seed, lyrics and avoid.

Each take is described by the model's own music understanding and scored by the style's `want` words. Any
`avoid` word vetoes it. The best take is kept as <id>.wav, with every take and its description in <id>.json.
Text takes are resampled to the exact tempo, which moves their pitch by a few cents, then cut at a downbeat.
Cover takes keep the guide's timing, so sections and stops land where the film expects them. Takes are
generated with two bars either side of the loop, and the seam is crossfaded so the loop point joins cleanly.
"""
import argparse
import contextlib
import io
import json
import os
import shutil
import sys
import tempfile
import time

import numpy as np
import soundfile as sf
from scipy import signal

ACE = os.path.expanduser(os.environ.get('ACESTEP_ROOT', '~/Source/ACE-Step-1.5'))
sys.path.insert(0, ACE)
os.environ.setdefault('ACESTEP_PROJECT_ROOT', ACE)
PAD_BARS = 2
LYRICS = '[Intro - instrumental]\n\n[Verse - instrumental]\n\n[Breakdown - soft, sparse]\n\n[Chorus - instrumental]\n\n[Outro - instrumental]'


def load_models(lm):
    from acestep.handler import AceStepHandler
    from acestep.llm_inference import LLMHandler
    dit = AceStepHandler()
    msg, ok = dit.initialize_service(project_root=ACE, config_path='acestep-v15-turbo', device='auto')
    if not ok:
        sys.exit(f'DiT failed to load: {msg}')
    llm = None
    if lm:
        llm = LLMHandler()
        msg, ok = llm.initialize(checkpoint_dir=os.path.join(ACE, 'checkpoints'), lm_model_path='acestep-5Hz-lm-1.7B', backend='mlx', device='auto')
        if not ok:
            sys.exit(f'LM failed to load: {msg}')
    return dit, llm


def padded_guide(path, bar, loop):
    """The guide with its last bars before it and its first bars after it, as a circular loop would play."""
    x, sr = sf.read(path, always_2d=True)
    n, pad = int(round(loop * sr)), int(round(PAD_BARS * bar * sr))
    x = x[:n]
    tmp = tempfile.NamedTemporaryFile(suffix='.wav', delete=False).name
    sf.write(tmp, np.concatenate([x[-pad:], x, x[:pad]]), sr)
    return tmp


def onset_envelope(x, sr, hop=512):
    """Spectral flux of a mono signal, one value per hop."""
    f, t, Z = signal.stft(x, sr, nperseg=2048, noverlap=2048 - hop)
    mag = np.log1p(np.abs(Z) * 100)
    flux = np.maximum(0, np.diff(mag, axis=1)).sum(0)
    return np.concatenate([[0], flux]) / (flux.max() or 1), sr / hop


def grid_fit(x, sr, bpm, bars):
    """Where the beat grid falls in a take, and how well: (start of a bar in seconds, beat strength 0-1).
    Bars are found by the beats that hit hardest."""
    env, fps = onset_envelope(x.mean(1), sr)
    beat = 60 / bpm
    best = (0.0, -1.0)
    for phase in np.arange(0, beat, 0.005):
        idx = np.round((phase + np.arange(0, len(env) / fps - phase, beat)) * fps).astype(int)
        idx = idx[idx < len(env)]
        score = env[idx].mean()
        if score > best[1]:
            best = (phase, score)
    phase, score = best
    beats = phase + np.arange(0, len(env) / fps - phase, beat)
    strength = [env[np.round(beats[k::4] * fps).astype(int).clip(0, len(env) - 1)].mean() for k in range(4)]
    return phase + beat * int(np.argmax(strength)), score / (env.mean() or 1)


def tempo_of(x, sr, bpm, spread=0.04):
    """The take's actual tempo near `bpm`, from how well a beat grid of each tempo lines up with its onsets."""
    env, fps = onset_envelope(x.mean(1), sr, hop=256)
    best = (0.0, bpm)
    for b in np.arange(bpm * (1 - spread), bpm * (1 + spread), 0.02):
        beat = 60 / b
        idx = np.round(np.arange(0, len(env) / fps - beat, beat) * fps).astype(int)
        for ph in range(0, int(beat * fps)):
            k = idx + ph
            score = env[k[k < len(env)]].mean()
            if score > best[0]:
                best = (score, b)
    return best[1]


def to_tempo(y, sr, have, want):
    """Resample so `have` BPM plays at `want` BPM, like a tape slowed or sped by a percent or two."""
    from fractions import Fraction
    r = Fraction(have / want).limit_denominator(4000)
    return signal.resample_poly(y, r.numerator, r.denominator, axis=0) if r != 1 else y


def fit_loop(y, sr, start, loop, fade):
    """Cut `loop` seconds from `start` and crossfade the audio that follows the cut into its head."""
    a, n, f = int(round(start * sr)), int(round(loop * sr)), int(round(fade * sr))
    out = y[a:a + n].copy()
    after = y[a + n:a + n + f]
    if len(after) == f and f:
        u = np.linspace(0, 1, f)[:, None]
        out[:f] = out[:f] * np.sin(u * np.pi / 2) + after * np.cos(u * np.pi / 2)
    return out


def master(y, rms_db=-20.0, ceiling_db=-1.0):
    y = y - y.mean(0)
    y *= 10 ** (rms_db / 20) / (np.sqrt((y ** 2).mean()) or 1)
    c = 10 ** (ceiling_db / 20)
    return np.tanh(y / c) * c


def hear(dit, llm, path):
    """The model's own description of a file: (caption, bpm, key)."""
    from acestep.inference import understand_music
    with contextlib.redirect_stdout(io.StringIO()):
        r = understand_music(llm, dit.convert_src_audio_to_codes(path), temperature=0.3)
    return r.caption or '', r.bpm, r.keyscale


def describe(paths):
    """Have the model listen back: a caption, tempo and key for each file."""
    dit, llm = load_models(True)
    for p in paths:
        caption, bpm, key = hear(dit, llm, p)
        print(f"{os.path.basename(p)}: {bpm} BPM, {key}\n  {caption}\n")


def score_caption(caption, want, avoid):
    c = caption.lower()
    # any avoided sound rules a take out, however well it matches otherwise
    return sum(w.lower() in c for w in want) - 100 * sum(w.lower() in c for w in avoid)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('options', nargs='+', help='options.json, or audio files with --describe')
    ap.add_argument('--only', nargs='*', help='style ids to render')
    ap.add_argument('--rms', type=float, default=-20.0)
    ap.add_argument('--describe', action='store_true', help='caption the given audio files instead of rendering')
    a = ap.parse_args()
    if a.describe:
        return describe(a.options)
    a.options = a.options[0]
    base = os.path.dirname(os.path.abspath(a.options))
    cfg = json.load(open(a.options))
    out_dir = os.path.join(base, cfg.get('out', 'options'))
    os.makedirs(out_dir, exist_ok=True)
    styles = [s for s in cfg['styles'] if not a.only or s['id'] in a.only]
    padded = {}

    def guide_for(s, bar, loop):
        g = s.get('guide', cfg.get('guide'))
        if g and (g, loop) not in padded:
            padded[g, loop] = padded_guide(os.path.join(base, g), bar, loop)
        return padded.get((g, loop))

    from acestep.constants import TASK_INSTRUCTIONS
    from acestep.inference import GenerationParams, GenerationConfig, generate_music
    dit, llm = load_models(True)
    takes, avoid = cfg.get('takes', 3), cfg.get('avoid', [])
    for s in styles:
        # tempo and length may differ per style, e.g. sections of a score that speeds up
        bpm, bars = s.get('bpm', cfg['bpm']), s.get('bars', cfg['bars'])
        bar = 60 / bpm * 4
        loop = bar * bars
        total = loop + 2 * PAD_BARS * bar
        mode = s.get('mode', cfg.get('mode', 'cover'))
        common = dict(caption=s['caption'], lyrics=s.get('lyrics', LYRICS), instrumental=True, bpm=bpm,
                      keyscale=s.get('key', cfg.get('key', '')), timesignature='4', duration=total, seed=s.get('seed', 1))
        if mode == 'cover':
            params = GenerationParams(task_type='cover', src_audio=guide_for(s, bar, loop), thinking=False, instruction=TASK_INSTRUCTIONS['cover'],
                                      audio_cover_strength=s.get('strength', cfg.get('strength', 0.4)), **common)
        else:
            think = s.get('think', cfg.get('think', True))
            neg = s.get('negative', cfg.get('negative'))
            params = GenerationParams(task_type='text2music', thinking=think, use_cot_caption=False, use_cot_metas=False,
                                      use_cot_language=False, **({'lm_negative_prompt': neg} if neg else {}), **common)
        seed = s.get('seed', 1)
        conf = GenerationConfig(batch_size=takes, use_random_seed=False, seeds=[seed + 100 * k for k in range(takes)], audio_format='wav')
        t0 = time.time()
        res = generate_music(dit, llm, params, conf, save_dir=tempfile.mkdtemp())
        if not res.success or not res.audios:
            print(f"{s['id']}: failed: {res.error or res.status_message}", flush=True)
            continue
        heard = []
        for k, au in enumerate(res.audios):
            y, sr = sf.read(au['path'], always_2d=True)
            if mode == 'cover':
                start, fit = PAD_BARS * bar, grid_fit(y, sr, bpm, bars)[1]
            else:
                y = to_tempo(y, sr, tempo_of(y, sr, bpm), bpm)
                start, fit = grid_fit(y[int(bar * sr):], sr, bpm, bars)
                start += bar
                while start + loop + bar / 4 > len(y) / sr:
                    start -= bar
            path = os.path.join(out_dir, f"{s['id']}-{k + 1}.wav")
            sf.write(path, master(fit_loop(y, sr, start, loop, 60 / bpm), a.rms), sr, subtype='PCM_16')
            caption, hbpm, key = hear(dit, llm, path)
            heard.append({'take': k + 1, 'path': path, 'grid': round(fit, 2), 'bpm': hbpm, 'key': key, 'caption': caption,
                          'score': score_caption(caption, s.get('want', []), s.get('avoid', avoid))})
        best = max(heard, key=lambda h: (h['score'], h['grid']))
        final = os.path.join(out_dir, s['id'] + '.wav')
        shutil.copy(best['path'], final)
        with open(os.path.join(out_dir, s['id'] + '.json'), 'w') as f:
            json.dump({'kept': best['take'], 'takes': heard}, f, indent=2)
        print(f"{s['id']:10s} {mode} {time.time() - t0:5.0f}s  scores {[h['score'] for h in heard]} kept take {best['take']}: "
              f"{best['key']}, {best['caption'][:110]}", flush=True)
    # every style rendered so far, in the config's order, so partial runs add up
    tracks = [{'src': s['id'] + '.wav', 'name': s['name'], 'description': s.get('description', ''), 'facts': s.get('facts', []),
               'color': s.get('color')} for s in cfg['styles'] if os.path.exists(os.path.join(out_dir, s['id'] + '.wav'))]
    with open(os.path.join(out_dir, 'tracks.json'), 'w') as f:
        json.dump([{k: v for k, v in t.items() if v} for t in tracks], f, indent=2)


if __name__ == '__main__':
    main()
