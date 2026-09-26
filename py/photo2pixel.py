#!/usr/bin/env python3
"""photo2pixel: turn a photo (or a crop of one) into pixel art.

Area-averages the photo down to the target size, lifts contrast and saturation, maps it onto a
palette (your hex colours, or one fitted to the photo with k-means), optionally dithers, and can
drop a flat background and draw a 1px outline so the result works as a sprite.

    photo2pixel.py face.jpg face.png --width 48 --colors 12 --outline "#140d0b" --preview 8
    photo2pixel.py street.jpg bg.png --width 480 --palette "#1c0f24,#6e2a52,#ff6600,#ffc217" --dither 0.6
"""
import argparse

import numpy as np
from PIL import Image, ImageEnhance

BAYER4 = (np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) + 0.5) / 16 - 0.5


def hex_to_rgb(h):
    h = h.strip().lstrip('#')
    return [int(h[i:i + 2], 16) for i in (0, 2, 4)]


def kmeans(pixels, k, iters=24, seed=0):
    """Plain k-means on RGB, seeded from spread-out pixels (k-means++ style)."""
    rng = np.random.default_rng(seed)
    pts = pixels.astype(np.float64)
    centers = [pts[rng.integers(len(pts))]]
    for _ in range(1, k):
        d = np.min(((pts[:, None, :] - np.array(centers)[None]) ** 2).sum(-1), axis=1)
        centers.append(pts[rng.choice(len(pts), p=d / d.sum())])
    centers = np.array(centers)
    for _ in range(iters):
        lab = np.argmin(((pts[:, None, :] - centers[None]) ** 2).sum(-1), axis=1)
        for j in range(k):
            sel = pts[lab == j]
            if len(sel):
                centers[j] = sel.mean(0)
    return np.clip(np.round(centers), 0, 255).astype(np.uint8)


def nearest(img, pal):
    # weight green most, as the eye does, so matches look right rather than merely close in RGB
    w = np.array([0.3, 0.59, 0.11]) * 3
    d = (((img[:, :, None, :] - pal[None, None].astype(np.float64)) ** 2) * w).sum(-1)
    return np.argmin(d, axis=2)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('src')
    ap.add_argument('out')
    ap.add_argument('--width', type=int, required=True, help='output width in pixels')
    ap.add_argument('--height', type=int, help='output height (default keeps the aspect ratio)')
    ap.add_argument('--crop', help='x,y,w,h crop box in source pixels before scaling')
    ap.add_argument('--colors', type=int, default=16, help='palette size fitted to the photo (ignored with --palette)')
    ap.add_argument('--palette', help='comma-separated hex colours to use instead of fitting one')
    ap.add_argument('--dither', type=float, default=0.0, help='ordered dither strength, 0 to 1')
    ap.add_argument('--contrast', type=float, default=1.15)
    ap.add_argument('--saturation', type=float, default=1.15)
    ap.add_argument('--background', help='hex colour of a flat background to make transparent')
    ap.add_argument('--tolerance', type=float, default=40, help='colour distance for --background')
    ap.add_argument('--outline', help='hex colour for a 1px outline around the opaque shape')
    ap.add_argument('--preview', type=int, default=0, help='also save a nearest-neighbour preview at this zoom')
    a = ap.parse_args()

    im = Image.open(a.src).convert('RGB')
    if a.crop:
        x, y, w, h = (int(v) for v in a.crop.split(','))
        im = im.crop((x, y, x + w, y + h))
    height = a.height or max(1, round(im.height * a.width / im.width))
    im = im.resize((a.width, height), Image.Resampling.BOX)
    im = ImageEnhance.Contrast(im).enhance(a.contrast)
    im = ImageEnhance.Color(im).enhance(a.saturation)
    rgb = np.asarray(im).astype(np.float64)

    # transparency: flood the flat background in from the edges
    alpha = np.ones(rgb.shape[:2], bool)
    if a.background:
        bg = np.array(hex_to_rgb(a.background), float)
        close = np.sqrt(((rgb - bg) ** 2).sum(-1)) < a.tolerance
        seen = np.zeros_like(close)
        stack = [(y, x) for y in range(height) for x in (0, a.width - 1)] + [(y, x) for x in range(a.width) for y in (0, height - 1)]
        while stack:
            y, x = stack.pop()
            if 0 <= y < height and 0 <= x < a.width and close[y, x] and not seen[y, x]:
                seen[y, x] = True
                stack += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
        alpha = ~seen

    pal = np.array([hex_to_rgb(h) for h in a.palette.split(',')], np.uint8) if a.palette else kmeans(rgb[alpha].reshape(-1, 3), a.colors)
    work = rgb.copy()
    if a.dither:
        # spread the threshold across roughly the gap between palette colours
        step = 255 / max(2, len(pal) ** (1 / 3))
        yy, xx = np.mgrid[0:height, 0:a.width]
        work += (BAYER4[yy % 4, xx % 4] * step * a.dither)[:, :, None]
    idx = nearest(work, pal)
    out = np.zeros((height, a.width, 4), np.uint8)
    out[:, :, :3] = pal[idx]
    out[:, :, 3] = np.where(alpha, 255, 0)

    if a.outline:
        oc = hex_to_rgb(a.outline)
        pad = np.zeros((height + 2, a.width + 2, 4), np.uint8)
        pad[1:-1, 1:-1] = out
        op = pad[:, :, 3] > 0
        ring = ~op & (np.roll(op, 1, 0) | np.roll(op, -1, 0) | np.roll(op, 1, 1) | np.roll(op, -1, 1))
        pad[ring] = oc + [255]
        out = pad

    Image.fromarray(out, 'RGBA').save(a.out)
    print(f'{a.out}: {out.shape[1]}x{out.shape[0]}, {len(pal)} colours')
    if a.preview:
        p = Image.fromarray(out, 'RGBA').resize((out.shape[1] * a.preview, out.shape[0] * a.preview), Image.Resampling.NEAREST)
        path = a.out.rsplit('.', 1)[0] + f'@{a.preview}x.png'
        p.save(path)
        print(f'{path}: preview')


if __name__ == '__main__':
    main()
