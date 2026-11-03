#!/usr/bin/env python3
"""Build a player page for a pixel film from a JSON config.

    player/build.py examples/skyline/film.json                  standalone HTML next to the config
    player/build.py examples/skyline/film.json --artifact       page body for a Claude artifact
                                                                (no doctype/html/head/body wrapper)

Config (paths are relative to the config file):
    {
      "title": "Skyline Dusk",                 page and tab title
      "credit": "an original loop",            optional line after the title in the player
      "alt": "What the film shows",            canvas description for screen readers
      "art": { "width": 480, "height": 270 },  the film's native size; a game may add "portrait": { "width",
                                               "height" } for a window taller than it is wide
      "loop": 16,                              seconds; must match the music
      "film": {
        "global": "Film",                      the global the last script defines
        "scripts": ["../../js/pixelkit.js", "film.js"],
        "texts": { "SPRITES": "hero.sprites" } text files exposed to the scripts as string globals
      },
      "audio": { "src": "score.flac", "embed": true },  embed=false serves the file next to the page
      "sections": [{ "name": "Intro", "from": 0, "to": 4, "color": "#ff944d" }],
      "cells": 16,                             how many jump targets the timeline strip has
      "poster": 8,                             the still shown when the viewer prefers reduced motion
      "smooth": true,                          scale the picture smoothly (line art) instead of by whole pixels
      "game": { "keys": { "Space": "jump" },   a game: the page has no player deck, and tells the film what is
                "background": "#e9e4d8",       pressed (see the README); loop is then only where pix check looks;
                "fullscreen": true },          fullscreen adds a button for the full screen
      "sounds": { "step": "sfx/step.wav" },    a game's sound effects by name, put into the page
      "page": "page.html",                     a game's own page in place of player/game.html, with the same
                                               /*@SOUNDS@*/ and <!--@SCRIPTS@--> marks, for one that needs more
                                               than the picture and the keys
      "accent": "#ff6600",
      "icon": "icon.png",                      a standalone page's icon, for its tab and a phone's Home Screen,
                                               copied beside the page
      "out": "dist/skyline.html"               default: <config name>.html beside the config
    }
"""
import argparse
import base64
import hashlib
import json
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
WRAP = ('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n')
# a game put on a phone's Home Screen opens with no browser bars, and its page runs up under the status bar
APP = ('<meta name="mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-capable" content="yes">\n'
       '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n')


def film_tags(cfg, base):
    """Inline <script> tags for a film: its text files as string globals, its scripts in order, and a
    hand-off of the film object to the page (a top-level `const Film` is not a window property)."""
    rel = lambda p: os.path.normpath(os.path.join(base, p))
    scripts = []
    for name, path in (cfg['film'].get('texts') or {}).items():
        scripts.append(f'const {name} = {json.dumps(open(rel(path)).read())};')
    for path in cfg['film']['scripts']:
        src = open(rel(path)).read()
        if '</script' in src.lower():
            sys.exit(f'{path} contains "</script", which would end the inline script early')
        scripts.append(src)
    scripts.append(f"window.__FILM__ = {cfg['film'].get('global', 'Film')};")
    return '\n'.join(f'<script>\n{s}\n</script>' for s in scripts)


def wrap(html, app=False, icon=None):
    """Add the document wrapper for a standalone page (artifacts supply their own)."""
    links = f'<link rel="icon" href="{icon}">\n<link rel="apple-touch-icon" href="{icon}">\n' if icon else ''
    return WRAP + (APP if app else '') + links + html.replace('</style>\n', '</style>\n</head>\n<body>\n', 1) + '\n</body>\n</html>\n'


def write_scores(scores, key, title, rel, where):
    """The scores server for a game, beside its page: scores/ with player/scores.js as its index, play.js, the
    game's rules and setup.js, which says the rules' mark and the pages that may post, and wrangler.jsonc, for
    `npx wrangler deploy` run where the page is. "worker" names the Worker and "origins" the pages."""
    folder = os.path.join(where, 'scores')
    os.makedirs(folder, exist_ok=True)
    shutil.copy(os.path.join(HERE, 'scores.js'), os.path.join(folder, 'index.js'))
    shutil.copy(os.path.join(HERE, '..', 'js', 'play.js'), os.path.join(folder, 'play.js'))
    shutil.copy(rel(scores['rules']), os.path.join(folder, 'rules.js'))
    with open(os.path.join(folder, 'setup.js'), 'w') as f:
        f.write(f"// written by film-studio's player/build.py for {title}: the mark of the rules a run is played under,\n"
                f"// and the pages that may post to the scores\nexport default {json.dumps({'key': key, 'origins': scores.get('origins', [])})};\n")
    wrangler = {
        'name': scores['worker'],
        'main': 'scores/index.js',
        'compatibility_date': '2026-06-01',
        'workers_dev': True,
        'durable_objects': {'bindings': [{'name': 'BOARD', 'class_name': 'Board'}]},
        'migrations': [{'tag': 'v1', 'new_sqlite_classes': ['Board']}],
        'observability': {'enabled': True},
    }
    with open(os.path.join(where, 'wrangler.jsonc'), 'w') as f:
        f.write(f"// the scores server for {title}, written by film-studio's player/build.py\n" + json.dumps(wrangler, indent=2) + '\n')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('config')
    ap.add_argument('--artifact', action='store_true', help='omit the document wrapper, for publishing as an artifact')
    ap.add_argument('--out', help='output path (overrides the config)')
    a = ap.parse_args()
    base = os.path.dirname(os.path.abspath(a.config))
    cfg = json.load(open(a.config))
    rel = lambda p: os.path.normpath(os.path.join(base, p))

    tags = film_tags(cfg, base)

    audio_b64 = ''
    audio = cfg.get('audio')
    if audio and audio.get('embed', True):
        audio_b64 = base64.b64encode(open(rel(audio['src']), 'rb').read()).decode()
    page_cfg = {k: cfg[k] for k in ('title', 'credit', 'art', 'loop', 'film', 'sections', 'cells', 'poster', 'smooth', 'game') if k in cfg}
    # a game that keeps a run across a reload takes it up only under the same rules: a mark of its rules file, or
    # of all its scripts when "resume" names none
    if isinstance(page_cfg.get('game'), dict) and page_cfg['game'].get('resume'):
        named = page_cfg['game']['resume']
        sources = [named] if isinstance(named, str) else (cfg.get('film') or {}).get('scripts', [])
        page_cfg['game'] = dict(page_cfg['game'], resumeKey=hashlib.sha1(b''.join(open(rel(f), 'rb').read() for f in sources)).hexdigest()[:16])
    # a game that looks for its newer versions carries a mark of what it was built from, filled in below
    updates = isinstance(page_cfg.get('game'), dict) and page_cfg['game'].get('updates') and not a.artifact
    if updates:
        page_cfg['game'] = dict(page_cfg['game'], build='@BUILD@')
    # A game that posts its scores names its rules and the server's address. The page gets the address and a mark
    # of the rules, and the server, film-studio's player/scores.js, is written beside the page (see below). An
    # artifact may not reach other sites, so it has no scores.
    scores = isinstance(page_cfg.get('game'), dict) and page_cfg['game'].get('scores')
    if scores:
        score_key = hashlib.sha1(open(rel(scores['rules']), 'rb').read()).hexdigest()[:16]
        game = dict(page_cfg['game'])
        if a.artifact:
            del game['scores']
        else:
            game['scores'] = {'url': scores.get('url', ''), 'key': score_key}
        page_cfg['game'] = game
    page_cfg['film'] = {'global': cfg['film'].get('global', 'Film')}
    if audio:
        page_cfg['audio'] = {'src': os.path.basename(audio['src'])}

    page = rel(cfg['page']) if cfg.get('page') else os.path.join(HERE, 'game.html' if cfg.get('game') else 'template.html')
    html = open(page).read()
    html = (html.replace('/*@TITLE@*/', cfg['title'])
                .replace('/*@ALT@*/', cfg.get('alt', cfg['title']).replace('"', '&quot;'))
                .replace('/*@ACCENT@*/', cfg.get('accent', '#ff6600'))
                .replace('/*@CONFIG@*/', json.dumps(page_cfg))
                .replace('/*@AUDIO@*/', audio_b64)
                .replace('/*@SOUNDS@*/', json.dumps({k: base64.b64encode(open(rel(v), 'rb').read()).decode() for k, v in (cfg.get('sounds') or {}).items()}))
                .replace('<!--@SCRIPTS@-->', tags))
    icon = None if a.artifact else cfg.get('icon')
    if not a.artifact:
        html = wrap(html, app=bool(cfg.get('game')), icon=os.path.basename(icon) if icon else None)

    out = a.out or (rel(cfg['out']) if cfg.get('out') else os.path.splitext(os.path.abspath(a.config))[0] + '.html')
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    if updates:
        # the mark is the page's own hash, and version.json beside it says it, with the rules' mark, for a page
        # already open to compare with its own
        build = hashlib.sha1(html.encode()).hexdigest()[:12]
        html = html.replace('"@BUILD@"', json.dumps(build))
        json.dump({'build': build, 'resumeKey': page_cfg['game'].get('resumeKey')}, open(os.path.join(os.path.dirname(os.path.abspath(out)), 'version.json'), 'w'))
    open(out, 'w').write(html)
    if scores and not a.artifact:
        write_scores(scores, score_key, cfg['title'], rel, os.path.dirname(os.path.abspath(out)))
    if icon:
        dst = os.path.join(os.path.dirname(os.path.abspath(out)), os.path.basename(icon))
        if os.path.abspath(dst) != os.path.abspath(rel(icon)):
            shutil.copy(rel(icon), dst)
    if audio and not audio.get('embed', True):
        dst = os.path.join(os.path.dirname(out), os.path.basename(audio['src']))
        if os.path.abspath(dst) != os.path.abspath(rel(audio['src'])):
            shutil.copy(rel(audio['src']), dst)
    print(f'{out}: {len(html) / 1e6:.2f} MB{" (artifact body)" if a.artifact else ""}')


if __name__ == '__main__':
    main()
