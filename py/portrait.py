#!/usr/bin/env python3
"""portrait: a pixel-art portrait from a photo that still looks like the person.

photo2pixel treats every pixel alike. Faces need more care: skin, hair and clothing each get their
own short tone ramp (so a face never picks up a green from the background), the strongest edges of
the full-size photo (eyes, brows, mouth, jaw) become dark feature lines, and the result gets a clean
outline and an optional rim light.

Regions come from --regions, a PNG the size of the photo painted with one flat colour per region
(skin, hair, shirt...). Without it, skin is detected and gets its own ramp while everything else
shares one palette, which keeps stray background colours off the face.

    portrait.py face.jpg face.png --crop 420,180,520,640 --width 40
    portrait.py face.jpg face.png --crop 420,180,520,640 --width 40 --regions face_regions.png --tones 4 \\
        --outline "#140d0b" --rim "#ffd9a0" --background "#ffffff" --preview 10
    portrait.py street.jpg me.png --width 56 --regions me_regions.png --drop "#ff00ff"   (cut out a busy background)
"""
import argparse

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

BAYER4 = (np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) + 0.5) / 16 - 0.5


def hex_rgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float)


def kmeans(px, k, iters=25, seed=0):
    rng = np.random.default_rng(seed)
    c = px[rng.choice(len(px), min(k, len(px)), replace=False)].astype(float)
    for _ in range(iters):
        lab = np.argmin(((px[:, None] - c[None]) ** 2).sum(-1), 1)
        c = np.array([px[lab == j].mean(0) if (lab == j).any() else c[j] for j in range(len(c))])
    return c, lab


def luma(c):
    return c[..., 0] * 0.299 + c[..., 1] * 0.587 + c[..., 2] * 0.114


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('src')
    ap.add_argument('out')
    ap.add_argument('--crop', help='x,y,w,h around the head and shoulders')
    ap.add_argument('--width', type=int, required=True)
    ap.add_argument('--regions', help='PNG, same size as the photo, one flat colour per region')
    ap.add_argument('--colors', type=int, default=10, help='palette size for everything that is not skin (without --regions)')
    ap.add_argument('--tones', type=int, default=4, help='colours per region (and for skin)')
    ap.add_argument('--features', type=float, default=0.5, help='how many edge pixels become feature lines, 0 to 1')
    ap.add_argument('--dither', type=float, default=0.15)
    ap.add_argument('--contrast', type=float, default=1.2)
    ap.add_argument('--saturation', type=float, default=1.15)
    ap.add_argument('--background', help='hex colour of a flat backdrop to drop (made transparent)')
    ap.add_argument('--drop', help='hex colour painted in --regions for areas to cut away (made transparent)')
    ap.add_argument('--tolerance', type=float, default=45)
    ap.add_argument('--outline', default='#140d0b')
    ap.add_argument('--line', help='colour for feature lines (default: a deep shade of each region\'s own colour)')
    ap.add_argument('--rim', help='hex colour for a 1px rim light on the upper-left edge')
    ap.add_argument('--preview', type=int, default=0)
    a = ap.parse_args()

    photo = Image.open(a.src).convert('RGB')
    box = tuple(int(v) for v in a.crop.split(',')) if a.crop else (0, 0, photo.width, photo.height)
    x0, y0, w0, h0 = box
    photo = photo.crop((x0, y0, x0 + w0, y0 + h0))
    W = a.width
    H = max(1, round(h0 * W / w0))
    small = photo.resize((W, H), Image.Resampling.BOX)
    small = ImageEnhance.Color(ImageEnhance.Contrast(small).enhance(a.contrast)).enhance(a.saturation)
    col = np.asarray(small).astype(float)

    # transparency from a flat backdrop, flooded in from the edges
    alpha = np.ones((H, W), bool)
    if a.background:
        bg = hex_rgb(a.background)
        near = np.sqrt(((col - bg) ** 2).sum(-1)) < a.tolerance
        seen = np.zeros_like(near)
        stack = [(y, x) for y in range(H) for x in (0, W - 1)] + [(y, x) for x in range(W) for y in (0, H - 1)]
        while stack:
            y, x = stack.pop()
            if 0 <= y < H and 0 <= x < W and near[y, x] and not seen[y, x]:
                seen[y, x] = True
                stack += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
        alpha = ~seen

    # regions: painted by hand, or skin versus everything else
    if a.regions:
        reg = Image.open(a.regions).convert('RGB').crop((x0, y0, x0 + w0, y0 + h0)).resize((W, H), Image.Resampling.NEAREST)
        rgb = np.asarray(reg)
        if a.drop:
            alpha &= ~(np.abs(rgb.astype(float) - hex_rgb(a.drop)).sum(-1) < 30)
        _, lab = np.unique(rgb.reshape(-1, 3), axis=0, return_inverse=True)
        lab = lab.reshape(H, W)
        sizes = {r: a.tones for r in np.unique(lab)}
    else:
        r_, g_, b_ = col[..., 0], col[..., 1], col[..., 2]
        cb = 128 - 0.168736 * r_ - 0.331264 * g_ + 0.5 * b_
        cr = 128 + 0.5 * r_ - 0.418688 * g_ - 0.081312 * b_
        skin = (cb > 77) & (cb < 127) & (cr > 133) & (cr < 173) & alpha
        lab = np.where(skin, 1, 0)
        sizes = {0: a.colors, 1: a.tones}

    # each region gets its own small palette; pixels take the nearest colour in their own region's
    # palette (hue stays right), with a light ordered dither to soften banding
    out = np.zeros((H, W, 3))
    darkest = {}
    yy, xx = np.mgrid[0:H, 0:W]
    for r in np.unique(lab):
        m = (lab == r) & alpha
        if not m.any():
            continue
        pal, _ = kmeans(col[m], sizes.get(r, a.tones), seed=int(r) + 1)
        pal = pal[np.argsort(luma(pal))]
        darkest[r] = col[m].mean(0) * 0.45
        spread = (luma(pal)[-1] - luma(pal)[0]) / max(1, len(pal) - 1)
        c = col[m] + (BAYER4[yy[m] % 4, xx[m] % 4] * a.dither * 2 * spread)[:, None]
        out[m] = pal[np.argmin(((c[:, None] - pal[None]) ** 2).sum(-1), 1)]

    # feature lines: strong edges in the full-size photo, pooled down to the pixel grid
    if a.features > 0:
        gray = photo.convert('L').filter(ImageFilter.GaussianBlur(max(1, w0 / W / 3)))
        edges = np.asarray(gray.filter(ImageFilter.FIND_EDGES)).astype(float)
        pooled = np.asarray(Image.fromarray(edges.astype(np.uint8)).resize((W, H), Image.Resampling.BOX)).astype(float)
        # keep only edges that are also dark: eyes, brows, lips and hairlines, not highlights
        dark = luma(col) < np.percentile(luma(col[alpha]), 55)
        thresh = np.percentile(pooled[alpha], 100 - 12 * a.features)
        lines = (pooled >= thresh) & dark & alpha
        line_col = hex_rgb(a.line) if a.line else None
        for y, x in zip(*np.nonzero(lines)):
            out[y, x] = line_col if line_col is not None else darkest.get(lab[y, x], out[y, x])

    img = np.zeros((H, W, 4), np.uint8)
    img[..., :3] = np.clip(out, 0, 255)
    img[..., 3] = np.where(alpha, 255, 0)
    # rim light on the upper-left edge, then the outline around everything
    if a.rim:
        rc = hex_rgb(a.rim)
        edge = alpha & ~np.roll(alpha, 1, 0) | alpha & ~np.roll(alpha, 1, 1)
        img[edge, :3] = rc
    pad = np.zeros((H + 2, W + 2, 4), np.uint8)
    pad[1:-1, 1:-1] = img
    if a.outline and not alpha.all():          # a full rectangle needs no outline
        op = pad[..., 3] > 0
        ring = ~op & (np.roll(op, 1, 0) | np.roll(op, -1, 0) | np.roll(op, 1, 1) | np.roll(op, -1, 1))
        pad[ring] = np.append(hex_rgb(a.outline), 255)
    Image.fromarray(pad, 'RGBA').save(a.out)
    print(f'{a.out}: {W + 2}x{H + 2}, {len(np.unique(lab))} regions x {a.tones} tones')
    if a.preview:
        p = Image.fromarray(pad, 'RGBA').resize(((W + 2) * a.preview, (H + 2) * a.preview), Image.Resampling.NEAREST)
        path = a.out.rsplit('.', 1)[0] + f'@{a.preview}x.png'
        p.save(path)
        print(f'{path}: preview')


if __name__ == '__main__':
    main()
