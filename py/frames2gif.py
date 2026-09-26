#!/usr/bin/env python3
"""frames2gif: stitch a folder of PNG frames (from `pix frames`) into a looping GIF.

    frames2gif.py out/frames anim.gif --fps 12 --scale 2
"""
import argparse
import glob
import os

from PIL import Image


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('frames', help='folder of PNGs, taken in name order')
    ap.add_argument('out')
    ap.add_argument('--fps', type=float, default=12)
    ap.add_argument('--scale', type=int, default=1, help='nearest-neighbour upscale')
    a = ap.parse_args()
    files = sorted(glob.glob(os.path.join(a.frames, '*.png')))
    if not files:
        raise SystemExit(f'no PNGs in {a.frames}')
    ims = []
    for f in files:
        im = Image.open(f).convert('RGB')
        if a.scale > 1:
            im = im.resize((im.width * a.scale, im.height * a.scale), Image.Resampling.NEAREST)
        # an adaptive palette per frame keeps pixel art colours exact when there are 256 or fewer
        ims.append(im.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE))
    ims[0].save(a.out, save_all=True, append_images=ims[1:], duration=round(1000 / a.fps), loop=0, disposal=1)
    print(f'{a.out}: {len(ims)} frames at {a.fps:g} fps')


if __name__ == '__main__':
    main()
