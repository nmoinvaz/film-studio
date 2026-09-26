#!/usr/bin/env python3
"""palette: build pixel-art palettes from brands, images and single colours.

    palette.py from-site https://example.com --top 16        colours used in a site's HTML and CSS
    palette.py from-css styles.css                            colours in a local CSS or HTML file
    palette.py from-image photo.jpg --colors 12               a palette fitted to an image
    palette.py ramp "#ff6600" --steps 7                       a hue-shifted ramp: shadows cool, highlights warm
    palette.py contrast "#fff3eb" "#ff6600"                   WCAG contrast ratio of two colours

Every listing command takes --format hex | js | sprites | css | json, and --swatch out.png to save a
swatch strip. js prints a PixelKit.palette({...}) object; sprites prints a palette block for a sprite file.
"""
import argparse
import colorsys
import json
import re
import string
import sys
import urllib.parse
import urllib.request
from collections import Counter

import numpy as np

HEX = re.compile(r'#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b')
RGB = re.compile(r'rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)')


def norm(h):
    h = h.lstrip('#').lower()
    return '#' + (''.join(c * 2 for c in h) if len(h) == 3 else h)


def rgb(h):
    h = norm(h)
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def hexof(c):
    return '#%02x%02x%02x' % tuple(int(round(max(0, min(255, v)))) for v in c)


def colours_in(text):
    found = [norm(m.group(0)) for m in HEX.finditer(text)]
    found += [hexof((int(a), int(b), int(c))) for a, b, c in RGB.findall(text)]
    return Counter(found)


def fetch(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (palette.py)'})
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.read().decode('utf-8', 'replace')


def from_site(url):
    """Colours from a page and every stylesheet it links, counted by use."""
    html = fetch(url)
    counts = colours_in(html)
    for href in re.findall(r'<link[^>]+href="([^"]+\.css[^"]*)"', html) + re.findall(r"<link[^>]+href='([^']+\.css[^']*)'", html):
        try:
            counts += colours_in(fetch(urllib.parse.urljoin(url, href)))
        except Exception as e:  # a missing stylesheet shouldn't stop the rest
            print(f'skipped {href}: {e}', file=sys.stderr)
    return counts


def merge_close(counts, tol=10):
    """Fold near-identical colours (within tol per channel) into the most used one."""
    kept = []
    for h, n in counts.most_common():
        c = rgb(h)
        for k in kept:
            if max(abs(a - b) for a, b in zip(c, rgb(k[0]))) <= tol:
                k[1] += n
                break
        else:
            kept.append([h, n])
    return sorted(kept, key=lambda k: -k[1])


def from_image(path, k):
    from PIL import Image
    im = Image.open(path).convert('RGB')
    im.thumbnail((160, 160))
    px = np.asarray(im).reshape(-1, 3).astype(float)
    rng = np.random.default_rng(0)
    centers = px[rng.choice(len(px), k, replace=False)]
    for _ in range(30):
        lab = np.argmin(((px[:, None] - centers[None]) ** 2).sum(-1), 1)
        centers = np.array([px[lab == j].mean(0) if (lab == j).any() else centers[j] for j in range(k)])
    counts = np.bincount(lab, minlength=k)
    order = np.argsort(-counts)
    return [[hexof(centers[j]), int(counts[j])] for j in order]


def ramp(base, steps=7, hue_shift=20, spread=0.8):
    """Shades of `base` from dark to light. Shadows turn toward blue-violet and highlights toward
    yellow, the way pixel artists shift hue instead of just adding black or white."""
    r, g, b = (v / 255 for v in rgb(base))
    h, l, s = colorsys.rgb_to_hls(r, g, b)

    def toward(hd, target, amount):
        d = (target - hd + 540) % 360 - 180
        return (hd + max(-amount, min(amount, d))) % 360

    out = []
    for i in range(steps):
        u = (i - (steps - 1) / 2) / ((steps - 1) / 2) if steps > 1 else 0   # -1 darkest .. +1 lightest
        hh = toward(h * 360, 60 if u > 0 else 250, abs(u) * hue_shift) / 360
        ll = l + u * spread * ((0.94 - l) if u > 0 else (l - 0.06))
        ss = max(0.0, min(1.0, s * (1 - 0.2 * abs(u))))
        out.append(hexof(np.array(colorsys.hls_to_rgb(hh, ll, ss)) * 255))
    return out


def luminance(h):
    c = [v / 255 for v in rgb(h)]
    c = [v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4 for v in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def contrast(a, b):
    la, lb = sorted([luminance(a), luminance(b)], reverse=True)
    return (la + 0.05) / (lb + 0.05)


def emit(colours, fmt, swatch=None, names=None):
    names = names or [f'c{i}' for i in range(len(colours))]
    if fmt == 'hex':
        print('\n'.join(colours))
    elif fmt == 'js':
        print('PixelKit.palette({\n' + '\n'.join(f"  {n}: '{c}'," for n, c in zip(names, colours)) + '\n})')
    elif fmt == 'sprites':
        keys = (string.ascii_uppercase + string.ascii_lowercase).replace('.', '')
        print('palette\n' + '\n'.join(f'  {keys[i]} {c}' for i, c in enumerate(colours)))
    elif fmt == 'css':
        print(':root {\n' + '\n'.join(f'  --{n}: {c};' for n, c in zip(names, colours)) + '\n}')
    elif fmt == 'json':
        print(json.dumps(colours))
    if swatch:
        from PIL import Image
        im = Image.new('RGB', (len(colours) * 24, 24))
        for i, c in enumerate(colours):
            im.paste(rgb(c), (i * 24, 0, i * 24 + 24, 24))
        im.save(swatch)
        print(f'{swatch}: {len(colours)} colours', file=sys.stderr)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)
    for name in ('from-site', 'from-css', 'from-image', 'ramp'):
        p = sub.add_parser(name)
        p.add_argument('source')
        p.add_argument('--format', default='hex', choices=['hex', 'js', 'sprites', 'css', 'json'])
        p.add_argument('--swatch')
        if name in ('from-site', 'from-css'):
            p.add_argument('--top', type=int, default=16)
            p.add_argument('--tolerance', type=int, default=10)
        if name == 'from-image':
            p.add_argument('--colors', type=int, default=12)
        if name == 'ramp':
            p.add_argument('--steps', type=int, default=7)
            p.add_argument('--hue-shift', type=float, default=20)
    c = sub.add_parser('contrast')
    c.add_argument('a')
    c.add_argument('b')
    a = ap.parse_args()
    if a.cmd == 'contrast':
        r = contrast(a.a, a.b)
        print(f'{r:.2f}:1  ' + ('passes AA for body text' if r >= 4.5 else 'passes AA for large text only' if r >= 3 else 'fails AA'))
        return
    if a.cmd in ('from-site', 'from-css'):
        counts = from_site(a.source) if a.cmd == 'from-site' else colours_in(open(a.source).read())
        kept = merge_close(counts, a.tolerance)[:a.top]
        for h, n in kept:
            print(f'# {h} used {n}x', file=sys.stderr)
        colours = [h for h, _ in kept]
    elif a.cmd == 'from-image':
        colours = [h for h, _ in from_image(a.source, a.colors)]
    else:
        colours = ramp(a.source, a.steps, a.hue_shift)
    emit(colours, a.format, a.swatch)


if __name__ == '__main__':
    main()
