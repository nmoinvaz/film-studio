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
    spritekit.py anim hero.sprites run.gif --frames run1,run2 --fps 8     animated preview
    spritekit.py onion hero.sprites onion.png --frames run1,run2,run3     each frame over a ghost of the last
    spritekit.py recolor hero.sprites --map "O=#3366ff,o=#2244aa"          palette swap (prints the new file)
    spritekit.py flip hero.sprites --sprites run1,run2 --suffix _left     add mirrored copies
    spritekit.py outline hero.sprites --color "#140d0b"                   add a 1px outline to every sprite
    spritekit.py shade hero.sprites --light up-left                        add highlight and shadow edges
Commands that change sprites print the whole new file, or write it with --out.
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


def dump(pal, sprites):
    """Sprite file text from a palette {key: hex} and sprites {name: [row, ...]}."""
    lines = ['palette'] + [f'  {k} {v}' for k, v in pal.items()]
    for name, rows in sprites.items():
        lines += ['', f'sprite {name}'] + [f'  {r}' for r in rows]
    return '\n'.join(lines) + '\n'


def rows_of(sprites):
    return {n: [r for _, r in rows] for n, rows in sprites.items()}


def pick(sprites, names):
    return list(sprites) if not names else [n.strip() for n in names.split(',')]


def free_key(pal):
    for c in string.ascii_letters + string.digits + '!$%&*+=?@^~':
        if c not in pal:
            return c
    sys.exit('no free palette keys left')


def shift(hexv, amount):
    """Lighter (amount > 0) or darker, nudging hue warm when lighter and cool when darker."""
    r, g, b, _ = rgba(hexv)
    if amount > 0:
        r, g, b = r + (255 - r) * amount, g + (255 - g) * amount * 0.9, b + (255 - b) * amount * 0.6
    else:
        k = 1 + amount
        r, g, b = r * k * 0.95, g * k, b * k * 1.08 + 6
    return '#%02x%02x%02x' % tuple(int(max(0, min(255, v))) for v in (r, g, b))


def finish(text, out):
    if out:
        open(out, 'w').write(text)
        print(f'{out}: written')
    else:
        print(text, end='')


def anim(path, out, frames, fps, zoom, bg):
    pal, sprites = parse(path)
    ims = [to_image(sprites[n], pal) for n in pick(sprites, frames)]
    w, h = max(i.width for i in ims), max(i.height for i in ims)
    seq = []
    for im in ims:
        c = Image.new('RGBA', (w, h), rgba(bg))
        c.alpha_composite(im, (0, h - im.height))
        seq.append(c.resize((w * zoom, h * zoom), Image.Resampling.NEAREST).convert('P', palette=Image.Palette.ADAPTIVE))
    seq[0].save(out, save_all=True, append_images=seq[1:], duration=round(1000 / fps), loop=0)
    print(f'{out}: {len(seq)} frames at {fps:g} fps')


def onion(path, out, frames, zoom, bg):
    pal, sprites = parse(path)
    names = pick(sprites, frames)
    ims = [to_image(sprites[n], pal) for n in names]
    w, h = max(i.width for i in ims), max(i.height for i in ims)
    canvas = Image.new('RGBA', ((w * zoom + 12) * len(ims) + 12, h * zoom + 24), rgba(bg))
    d = ImageDraw.Draw(canvas)
    for k, im in enumerate(ims):
        cell = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        prev = ims[k - 1].copy()
        prev.putalpha(prev.getchannel('A').point(lambda v: v * 0.35))
        cell.alpha_composite(prev, (0, h - prev.height))
        cell.alpha_composite(im, (0, h - im.height))
        x = 12 + k * (w * zoom + 12)
        canvas.alpha_composite(cell.resize((w * zoom, h * zoom), Image.Resampling.NEAREST), (x, 18))
        d.text((x, 2), names[k], fill=(255, 255, 255, 255))
    canvas.save(out)
    print(f'{out}: {len(ims)} frames, each over a ghost of the one before')


def recolor(path, mapping, palette_file, out):
    pal, sprites = parse(path)
    if palette_file:
        pal.update({k: v for k, v in parse(palette_file)[0].items() if k in pal})
    for part in (mapping or '').split(','):
        if part.strip():
            k, v = part.split('=')
            pal[k.strip()] = v.strip()
    finish(dump(pal, rows_of(sprites)), out)


def flip(path, names, suffix, vertical, out):
    pal, sprites = parse(path)
    rows = rows_of(sprites)
    for n in pick(sprites, names):
        rows[n + suffix] = rows[n][::-1] if vertical else [r[::-1] for r in rows[n]]
    finish(dump(pal, rows), out)


def outline(path, names, color, diagonal, out):
    pal, sprites = parse(path)
    rows = rows_of(sprites)
    key = next((k for k, v in pal.items() if v.lower() == color.lower()), None) or free_key(pal)
    pal[key] = color
    for n in pick(sprites, names):
        g = ['.' + r.ljust(max(map(len, rows[n])), '.') + '.' for r in rows[n]]
        w = len(g[0])
        g = ['.' * w] + g + ['.' * w]
        new = [list(r) for r in g]
        near = [(1, 0), (-1, 0), (0, 1), (0, -1)] + ([(1, 1), (1, -1), (-1, 1), (-1, -1)] if diagonal else [])
        for y in range(len(g)):
            for x in range(w):
                if g[y][x] == '.' and any(0 <= y + dy < len(g) and 0 <= x + dx < w and g[y + dy][x + dx] != '.' for dx, dy in near):
                    new[y][x] = key
        rows[n] = [''.join(r) for r in new]
    finish(dump(pal, rows), out)


def shade(path, names, light, amount, skip, out):
    """Pixels on the lit side of each colour area get a lighter key, the far side a darker one."""
    pal, sprites = parse(path)
    rows = rows_of(sprites)
    lx, ly = {'up-left': (-1, -1), 'up': (0, -1), 'up-right': (1, -1), 'left': (-1, 0), 'right': (1, 0)}[light]
    made = {}

    def variant(k, sign):
        if (k, sign) not in made:
            nk = free_key(pal)
            pal[nk] = shift(pal[k], amount * sign)
            made[(k, sign)] = nk
        return made[(k, sign)]

    for n in pick(sprites, names):
        g = rows[n]
        h, w = len(g), max(map(len, g))
        at = lambda x, y: g[y][x] if 0 <= y < h and 0 <= x < len(g[y]) else '.'
        new = [list(r.ljust(w, '.')) for r in g]
        for y in range(h):
            for x in range(w):
                k = at(x, y)
                if k == '.' or k in skip:
                    continue
                toward = [at(x + lx, y), at(x, y + ly)] if lx and ly else [at(x + lx, y + ly)]
                away = [at(x - lx, y), at(x, y - ly)] if lx and ly else [at(x - lx, y - ly)]
                if any(c != k for c in toward):
                    new[y][x] = variant(k, +1)
                elif any(c != k for c in away):
                    new[y][x] = variant(k, -1)
        rows[n] = [''.join(r) for r in new]
    finish(dump(pal, rows), out)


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
    an = sub.add_parser('anim')
    an.add_argument('file')
    an.add_argument('out')
    an.add_argument('--frames', help='comma-separated sprite names (default: all)')
    an.add_argument('--fps', type=float, default=8)
    an.add_argument('--zoom', type=int, default=6)
    an.add_argument('--bg', default='#4a1f45')
    on = sub.add_parser('onion')
    on.add_argument('file')
    on.add_argument('out')
    on.add_argument('--frames')
    on.add_argument('--zoom', type=int, default=8)
    on.add_argument('--bg', default='#4a1f45')
    rc = sub.add_parser('recolor')
    rc.add_argument('file')
    rc.add_argument('--map', help='key=#hex pairs, comma-separated')
    rc.add_argument('--palette', help='take the colours of matching keys from another sprite file')
    rc.add_argument('--out')
    fl = sub.add_parser('flip')
    fl.add_argument('file')
    fl.add_argument('--sprites')
    fl.add_argument('--suffix', default='_left')
    fl.add_argument('--vertical', action='store_true')
    fl.add_argument('--out')
    ol = sub.add_parser('outline')
    ol.add_argument('file')
    ol.add_argument('--sprites')
    ol.add_argument('--color', default='#140d0b')
    ol.add_argument('--diagonal', action='store_true')
    ol.add_argument('--out')
    sh = sub.add_parser('shade')
    sh.add_argument('file')
    sh.add_argument('--sprites')
    sh.add_argument('--light', default='up-left', choices=['up-left', 'up', 'up-right', 'left', 'right'])
    sh.add_argument('--amount', type=float, default=0.28)
    sh.add_argument('--skip', default='', help='keys to leave alone, such as the outline key')
    sh.add_argument('--out')
    a = ap.parse_args()
    if a.cmd == 'anim':
        anim(a.file, a.out, a.frames, a.fps, a.zoom, a.bg)
    if a.cmd == 'onion':
        onion(a.file, a.out, a.frames, a.zoom, a.bg)
    if a.cmd == 'recolor':
        recolor(a.file, a.map, a.palette, a.out)
    if a.cmd == 'flip':
        flip(a.file, a.sprites, a.suffix, a.vertical, a.out)
    if a.cmd == 'outline':
        outline(a.file, a.sprites, a.color, a.diagonal, a.out)
    if a.cmd == 'shade':
        shade(a.file, a.sprites, a.light, a.amount, a.skip, a.out)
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
