#!/usr/bin/env python3
"""Build an audition page: the film plays silently at the top, with a card per soundtrack below it.
Playing a card syncs the film to that track, so each option is heard against the real picture.

    player/audition.py examples/skyline/film.json --tracks funk.wav surf.wav lofi.wav
    player/audition.py film.json --tracks tracks.json --artifact --encode aac --out dist/audition/index.html

tracks.json lists richer cards:
    [{ "src": "funk.wav", "name": "Playful funk", "description": "Slap bass, claps, brass",
       "facts": ["120 BPM", "E7"], "color": "#ff944d" }]

Audio files are copied next to the page (use --embed to inline them for opening from disk). With
--encode aac, WAVs are converted to .mp4 first, which artifacts can serve and which is much smaller.
"""
import argparse
import base64
import html
import json
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..', 'py'))
from build import film_tags, wrap  # noqa: E402

COLORS = ['#ff944d', '#e8a86a', '#ffd966', '#ff6600', '#c94f4f', '#9c3a5a', '#76803c', '#6d9dc5']
MIME = {'.mp4': 'audio/mp4', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.flac': 'audio/flac', '.webm': 'audio/webm'}

PAGE = """<title>{title}</title>
<style>
  :root {{ color-scheme: dark; --bg: #15100e; --surface: #221a17; --surface-hi: #2c221e; --rule: rgba(255, 148, 77, 0.22);
    --text: #f8f1ea; --muted: #b9aca3; --accent: {accent};
    --font: ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }}
  body {{ background: var(--bg); color: var(--text); font: 15px/1.5 var(--font); }}
  .page {{ max-width: 980px; margin: 0 auto; padding-inline: 16px; padding-block: 28px 48px; display: grid; gap: 20px; }}
  .eyebrow {{ margin: 0; font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: var(--accent); }}
  h1 {{ margin: 0; font-size: clamp(26px, 4.5vw, 40px); line-height: 1.1; text-wrap: balance; }}
  .lede {{ margin: 0; max-width: 62ch; color: var(--muted); }}
  .screen {{ margin: 0; position: relative; border: 1px solid var(--rule); border-radius: 10px; overflow: hidden; background: #000; }}
  .screen canvas {{ display: block; width: 100%; aspect-ratio: {w} / {h}; image-rendering: pixelated; }}
  .screen figcaption {{ position: absolute; left: 10px; bottom: 8px; padding: 3px 8px; border-radius: 999px; background: rgba(21, 16, 14, .72); font-size: 12px; color: var(--muted); }}
  .picks {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 14px; }}
  .pick {{ display: grid; grid-template-rows: auto auto 1fr auto; gap: 8px; padding: 16px; border: 1px solid var(--rule); border-top: 4px solid var(--c); border-radius: 10px; background: var(--surface); }}
  .pick.on {{ background: var(--surface-hi); box-shadow: 0 0 0 1px var(--c) inset; }}
  .pick h2 {{ margin: 0; font-size: 20px; line-height: 1.15; }}
  .facts {{ margin: 0; display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 12px; color: var(--c); font-variant-numeric: tabular-nums; }}
  .desc {{ margin: 0; color: var(--muted); }}
  .player {{ display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 12px; }}
  .play {{ min-width: 92px; padding: 9px 14px; border: 0; border-radius: 999px; background: var(--c); color: #1a0f08; font: 600 14px var(--font); cursor: pointer; }}
  .play:focus-visible {{ outline: 2px solid #ffc217; outline-offset: 3px; }}
  .bar {{ height: 6px; border-radius: 999px; background: rgba(248, 241, 234, .12); overflow: hidden; }}
  .bar i {{ display: block; height: 100%; width: 0; background: var(--c); }}
  .time {{ font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; }}
</style>
<main class="page">
  <header style="display:grid;gap:6px">
    <p class="eyebrow">Soundtrack audition</p>
    <h1>{title}</h1>
    <p class="lede">{lede}</p>
  </header>
  <figure class="screen"><canvas id="film" width="{w}" height="{h}" aria-label="{alt}"></canvas><figcaption id="cap">Film playing silently</figcaption></figure>
  <section class="picks" aria-label="Soundtracks">
{cards}
  </section>
</main>
{scripts}
<script>
'use strict';
const LOOP = {loop}, W = {w}, H = {h};
const cv = document.getElementById('film'), cg = cv.getContext('2d');
const mk = (w, h) => {{ const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }};
let film = null;
try {{ film = window.__FILM__.create({{ makeCanvas: mk, Path2D: window.Path2D, width: W, height: H }}); }}
catch (e) {{ document.getElementById('cap').textContent = 'The film could not start: ' + e.message; }}
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const t0 = performance.now();
let current = null;
// while a track plays the film follows it, so every option is heard against the same frames
function frame(now) {{
  const t = current && !current.audio.paused ? current.audio.currentTime % LOOP : reduce ? {poster} : ((now - t0) / 1000) % LOOP;
  if (film) film.draw(cg, t);
  requestAnimationFrame(frame);
}}
requestAnimationFrame(frame);
const fmt = s => `${{Math.floor(s / 60)}}:${{String(Math.floor(s % 60)).padStart(2, '0')}}`;
function stop(p) {{ p.audio.pause(); p.el.classList.remove('on'); p.btn.textContent = 'Play'; p.btn.setAttribute('aria-label', 'Play ' + p.name); }}
[...document.querySelectorAll('.pick')].forEach(el => {{
  const audio = new Audio(el.dataset.src);
  audio.loop = true;
  audio.preload = 'auto';
  audio.setAttribute('playsinline', '');
  const p = {{ el, audio, btn: el.querySelector('.play'), name: el.querySelector('h2').textContent }};
  p.btn.setAttribute('aria-label', 'Play ' + p.name);
  p.btn.addEventListener('click', () => {{
    if (current === p && !audio.paused) {{ stop(p); current = null; return; }}
    // switching keeps the moment, so options can be compared on the same shot
    const at = current ? current.audio.currentTime : 0;
    if (current) stop(current);
    current = p;
    audio.currentTime = at;
    const r = audio.play();
    el.classList.add('on');
    p.btn.textContent = 'Pause';
    p.btn.setAttribute('aria-label', 'Pause ' + p.name);
    if (r && r.catch) r.catch(() => {{ stop(p); el.querySelector('.time').textContent = 'Could not play'; }});
  }});
  audio.addEventListener('timeupdate', () => {{
    el.querySelector('.bar i').style.width = (audio.currentTime / (audio.duration || LOOP) * 100).toFixed(1) + '%';
    el.querySelector('.time').textContent = fmt(audio.currentTime);
  }});
}});
window.ready = true;
</script>
"""

CARD = """    <article class="pick" style="--c:{color}" data-src="{src}">
      <h2>{name}</h2>
      <p class="facts">{facts}</p>
      <p class="desc">{desc}</p>
      <div class="player"><button class="play" type="button">Play</button><div class="bar"><i></i></div><span class="time">0:00</span></div>
    </article>"""


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('config', help='the film config (player/build.py format)')
    ap.add_argument('--tracks', nargs='+', required=True, help='audio files, or one tracks.json')
    ap.add_argument('--title', help='page heading (default: the film title)')
    ap.add_argument('--lede', default='Each option loops against the film. Only one plays at a time.')
    ap.add_argument('--out', help='output page (default: dist/audition.html beside the config)')
    ap.add_argument('--embed', action='store_true', help='inline the audio as data URIs (works from disk)')
    ap.add_argument('--encode', choices=['aac'], help='convert WAVs to .mp4 (AAC) before publishing')
    ap.add_argument('--artifact', action='store_true', help='omit the document wrapper')
    a = ap.parse_args()
    cfg = json.load(open(a.config))
    base = os.path.dirname(os.path.abspath(a.config))
    if len(a.tracks) == 1 and a.tracks[0].endswith('.json'):
        tdir = os.path.dirname(os.path.abspath(a.tracks[0]))
        tracks = [{**t, 'src': os.path.join(tdir, t['src'])} for t in json.load(open(a.tracks[0]))]
    else:
        tracks = [{'src': os.path.abspath(p), 'name': os.path.splitext(os.path.basename(p))[0].replace('_', ' ').replace('-', ' ').capitalize()} for p in a.tracks]
    out = a.out or os.path.join(base, 'dist', 'audition.html')
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)

    cards = []
    for k, t in enumerate(tracks):
        src = t['src']
        if a.encode and src.lower().endswith('.wav'):
            import synth
            src = synth.encode(src, 'aac')
        if a.embed:
            ext = os.path.splitext(src)[1].lower()
            url = f'data:{MIME.get(ext, "audio/mp4")};base64,' + base64.b64encode(open(src, 'rb').read()).decode()
        else:
            url = os.path.basename(src)
            dst = os.path.join(os.path.dirname(os.path.abspath(out)), url)
            if os.path.abspath(dst) != os.path.abspath(src):
                shutil.copy(src, dst)
        cards.append(CARD.format(color=t.get('color', COLORS[k % len(COLORS)]), src=url, name=html.escape(t.get('name', f'Option {k + 1}')),
                                 facts=''.join(f'<span>{html.escape(f)}</span>' for f in t.get('facts', [])), desc=html.escape(t.get('description', ''))))
    page = PAGE.format(title=html.escape(a.title or cfg['title']), lede=html.escape(a.lede), accent=cfg.get('accent', '#ff6600'),
                       w=cfg['art']['width'], h=cfg['art']['height'], alt=html.escape(cfg.get('alt', cfg['title'])), loop=cfg['loop'],
                       poster=cfg.get('poster', 0), cards='\n'.join(cards), scripts=film_tags(cfg, base))
    if not a.artifact:
        page = wrap(page)
    open(out, 'w').write(page)
    print(f'{out}: {len(tracks)} tracks, {len(page) / 1e6:.2f} MB{" (artifact body)" if a.artifact else ""}')
    if not a.embed:
        print('publish the audio files next to the page: ' + ', '.join(os.path.basename(c.split('data-src="')[1].split('"')[0]) for c in cards))


if __name__ == '__main__':
    main()
