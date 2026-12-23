#!/usr/bin/env python3
"""framediff: whether two renders of the same frames are the same picture, and where they are not. For proving that a
change to a shared module leaves a finished film as it was: draw a sheet, make the change, draw it again.

    py/framediff.py before.png after.png
    py/framediff.py before.png after.png --cells 4x4 --allow 2

--cells says how the sheet is laid out, columns by rows, and reports each frame on its own. Two renders of one film can
differ by a level or two in a few pixels, which is the GPU, not the change. Draw the first sheet twice to see how much
that is, and pass it as --allow. Draw both without shoot's --jobs, since some films draw a frame a little differently
depending on which one came before it. Exits non-zero if any pixel differs by more. Needs numpy and pillow.
"""
import argparse
import sys

import numpy as np
from PIL import Image


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('before')
    ap.add_argument('after')
    ap.add_argument('--cells', default='1x1', help='columns by rows of the sheet')
    ap.add_argument('--allow', type=int, default=0, help='levels of 255 a pixel may differ by')
    a = ap.parse_args()
    p, q = [np.asarray(Image.open(f).convert('RGB')).astype(np.int16) for f in (a.before, a.after)]
    if p.shape != q.shape:
        sys.exit(f'different sizes: {p.shape[1]}x{p.shape[0]} and {q.shape[1]}x{q.shape[0]}')
    d = np.abs(p - q).max(2)
    cols, rows = [int(v) for v in a.cells.split('x')]
    h, w = d.shape
    for r in range(rows):
        for c in range(cols):
            x0, y0 = c * w // cols, r * h // rows
            cell = d[y0:(r + 1) * h // rows, x0:(c + 1) * w // cols]
            ys, xs = np.nonzero(cell)
            if len(xs):
                print(f'cell {r * cols + c + 1}: {len(xs)} pixels differ, by up to {cell.max()} levels, '
                      f'in x {x0 + xs.min()}-{x0 + xs.max()}, y {y0 + ys.min()}-{y0 + ys.max()}')
    top = int(d.max())
    print('the same' if top == 0 else f'{(d > 0).sum()} of {d.size} pixels differ, by up to {top} levels')
    sys.exit(1 if top > a.allow else 0)


if __name__ == '__main__':
    main()
