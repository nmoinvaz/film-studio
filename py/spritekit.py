#!/usr/bin/env python3
"""spritekit: check, preview, export and import sprites written as text.

A sprite file lists a palette of one-character keys and then any number of sprites, one row of
characters per pixel row. '.' is transparent. js/pixelkit.js reads the same format (spriteSet).

    palette
      K #140d0b
      O #ff6600
    sprite idle
      ..KK..
      .KOOK.

Commands:
    spritekit.py check hero.sprites                 row widths, unknown keys, sizes
    spritekit.py sheet hero.sprites sheet.png       labelled preview of every sprite (--zoom, --bg)
    spritekit.py export hero.sprites outdir/        one PNG per sprite (--zoom for bigger copies)
    spritekit.py import walk.png --name walk        a PNG (drawn in Aseprite, Piskel...) as sprite text;
                                                    --palette hero.sprites reuses that file's keys
"""
import argparse
import os
import string
import sys

from PIL import Image, ImageDraw


def parse(path):
    pal, sprites, mode, name = {}, {}, None, None
    with open(path) as f:
        for n, raw in enumerate(f, 1):
            s = raw.strip()
            if not s or s.startswith('#'):
                continue
            if s == 'palette':
                mode = 'palette'
                continue
            if s.startswith('sprite '):
                mode, name = 'sprite', s.split(None, 1)[1].strip()
                sprites[name] = []
                continue
            if mode == 'palette':
                k, hexv = s.split()[:2]
                pal[k] = hexv
            elif mode == 'sprite':
                sprites[name].append((n, s))
    return pal, sprites


def rgba(hexv):
    h = hexv.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + (255,)


def to_image(rows, pal):
    w, h = max(len(r) for _, r in rows), len(rows)
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    for y, (_, r) in enumerate(rows):
        for x, ch in enumerate(r):
            if ch != '.' and ch in pal:
                im.putpixel((x, y), rgba(pal[ch]))
    return im


def check(path):
    pal, sprites = parse(path)
    bad = 0
    for name, rows in sprites.items():
        widths = {len(r) for _, r in rows}
        w = max(widths) if widths else 0
        for n, r in rows:
            if len(r) != w:
                print(f'{path}:{n}: sprite {name}: row is {len(r)} wide, others are {w}')
                bad += 1
            for ch in set(r) - set(pal) - {'.'}:
                print(f'{path}:{n}: sprite {name}: key {ch!r} is not in the palette')
                bad += 1
        print(f'  {name:16s} {w}x{len(rows)}')
    print(f'{len(sprites)} sprites, {len(pal)} palette keys, {bad} problems')
    return bad


def sheet(path, out, zoom, bg):
    pal, sprites = parse(path)
    ims = [(n, to_image(r, pal)) for n, r in sprites.items()]
    pad, label = 12, 14
    width = sum(im.width * zoom + pad for _, im in ims) + pad
    height = max(im.height * zoom for _, im in ims) + pad * 2 + label
    canvas = Image.new('RGBA', (width, height), rgba(bg))
    d = ImageDraw.Draw(canvas)
    x = pad
    for name, im in ims:
        canvas.alpha_composite(im.resize((im.width * zoom, im.height * zoom), Image.Resampling.NEAREST), (x, pad + label))
        d.text((x, pad - 4), f'{name} {im.width}x{im.height}', fill=(255, 255, 255, 255))
        x += im.width * zoom + pad
    canvas.save(out)
    print(f'{out}: {len(ims)} sprites at {zoom}x')


def export(path, outdir, zoom):
    pal, sprites = parse(path)
    os.makedirs(outdir, exist_ok=True)
    for name, rows in sprites.items():
        im = to_image(rows, pal)
        if zoom > 1:
            im = im.resize((im.width * zoom, im.height * zoom), Image.Resampling.NEAREST)
        im.save(os.path.join(outdir, f'{name}.png'))
    print(f'{len(sprites)} PNGs in {outdir}')


def import_png(src, name, palette_file, zoom=1):
    im = Image.open(src).convert('RGBA')
    if zoom > 1:
        im = im.resize((im.width // zoom, im.height // zoom), Image.Resampling.NEAREST)
    pal = parse(palette_file)[0] if palette_file else {}
    by_color = {rgba(v)[:3]: k for k, v in pal.items()}
    free = [c for c in string.ascii_letters + string.digits if c not in pal]
    new = {}
    rows = []
    for y in range(im.height):
        row = ''
        for x in range(im.width):
            r, g, b, a = im.getpixel((x, y))
            if a < 128:
                row += '.'
                continue
            key = by_color.get((r, g, b))
            if key is None:
                if not free:
                    sys.exit('more colours than available keys; reduce the palette first')
                key = free.pop(0)
                by_color[(r, g, b)] = key
                new[key] = f'#{r:02x}{g:02x}{b:02x}'
            row += key
        rows.append(row)
    if new:
        print('palette')
        for k, v in new.items():
            print(f'  {k} {v}')
    print(f'sprite {name}')
    for r in rows:
        print(f'  {r}')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)
    c = sub.add_parser('check')
    c.add_argument('file')
    s = sub.add_parser('sheet')
    s.add_argument('file')
    s.add_argument('out')
    s.add_argument('--zoom', type=int, default=8)
    s.add_argument('--bg', default='#4a1f45')
    e = sub.add_parser('export')
    e.add_argument('file')
    e.add_argument('outdir')
    e.add_argument('--zoom', type=int, default=1)
    i = sub.add_parser('import')
    i.add_argument('png')
    i.add_argument('--name', required=True)
    i.add_argument('--palette', help='existing sprite file whose keys should be reused')
    i.add_argument('--zoom', type=int, default=1, help='the PNG is scaled up by this much; sample it back down')
    a = ap.parse_args()
    if a.cmd == 'check':
        sys.exit(1 if check(a.file) else 0)
    if a.cmd == 'sheet':
        sheet(a.file, a.out, a.zoom, a.bg)
    if a.cmd == 'export':
        export(a.file, a.outdir, a.zoom)
    if a.cmd == 'import':
        import_png(a.png, a.name, a.palette, a.zoom)


if __name__ == '__main__':
    main()
