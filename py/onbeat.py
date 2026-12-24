"""Find the beats a recorded dance lands on, so js/onbeat.js can lock it to a song's beat.

    .venv/bin/python py/onbeat.py clips.json [clips.json ...] [--period 0.35-0.9] [--sheet out.png] [--dry]

Takes the clips py/mocap.py writes and adds to each one:

    beats    the seconds at which the movement lands, one a beat of the dancer's own count
    period   the usual gap between them, in seconds
    steady   how evenly they fall, 0 to 1. Under about 0.5 the clip has no count of its own, and is best used as it is.
    lively   how much the body moves in each second of the clip, in hip heights a second, to pick a passage by
    drift    how far the hips wander over the clip, in hip heights

A dancer lands a beat where the body stops: the feet, the hips and the hands slow down together, and the hips are at the
bottom of a dip. That landing strength is searched for its own period, and the beats are then the evenly spaced run of
landings that is strongest overall, as a beat tracker does with the hits of a drum.

--sheet draws every clip as a row of stick figures, one every half second, with its landings under it, to choose from.
--dry prints the figures and leaves the files alone.
"""
import argparse
import json
import os

import numpy as np

# the T-pose each bone turns from: parent, direction to the bone's far end, and length in hip heights
FAR = {
    "pelvis": (None, (0, 1, 0), 0.0), "spine_01": ("pelvis", (0, 1, 0), 0.12), "spine_02": ("spine_01", (0, 1, 0), 0.12),
    "spine_03": ("spine_02", (0, 1, 0), 0.24), "neck_01": ("spine_03", (0, 1, 0), 0.1), "head": ("neck_01", (0, 1, 0), 0.22),
}
for _s, _x in (("l", 1), ("r", -1)):
    FAR.update({
        f"clavicle_{_s}": ("spine_03", (_x, 0, 0), 0.2), f"upperarm_{_s}": (f"clavicle_{_s}", (_x, 0, 0), 0.3),
        f"lowerarm_{_s}": (f"upperarm_{_s}", (_x, 0, 0), 0.27), f"hand_{_s}": (f"lowerarm_{_s}", (_x, 0, 0), 0.18),
        f"thigh_{_s}": ("pelvis", (0, -1, 0), 0.47), f"calf_{_s}": (f"thigh_{_s}", (0, -1, 0), 0.45),
        f"foot_{_s}": (f"calf_{_s}", (0, 0, 1), 0.16),
    })


def spin(q, v):
    """Vectors turned by quaternions x, y, z, w."""
    u, w = q[..., :3], q[..., 3:]
    t = 2 * np.cross(u, v)
    return v + w * t + np.cross(u, t)


def joints(names, clip):
    """The far end of every bone at every frame, in hip heights."""
    n = clip["n"]
    q = np.array(clip["q"], float).reshape(n, len(names), 4) / 1e4
    hip = np.array(clip["hip"], float).reshape(n, 3) / 1e4
    at = {}
    for bone, (parent, way, size) in FAR.items():
        turned = spin(q[:, names.index(bone)], np.tile(way, (n, 1)).astype(float)) * size
        start = hip if parent is None else at[parent]
        if bone.startswith("thigh"):
            start = hip + spin(q[:, names.index("pelvis")], np.tile((0.1 if bone.endswith("l") else -0.1, -0.02, 0), (n, 1)))
        at[bone] = start + turned
    return at


def smooth(x, k):
    k = max(1, int(k)) | 1
    w = np.hanning(k + 2)[1:-1]
    return np.convolve(np.pad(x, k // 2, mode="edge"), w / w.sum(), "valid")


def landings(at, fps):
    """How strongly the body lands at each frame: it was moving, and now it has stopped, with the hips low."""
    weight = {"foot_l": 1.2, "foot_r": 1.2, "hand_l": 0.7, "hand_r": 0.7, "pelvis": 1.5, "head": 0.6}
    total, speed = 0, 0
    for bone, w in weight.items():
        v = smooth(np.linalg.norm(np.gradient(at[bone], 1 / fps, axis=0), axis=-1), fps * 0.07)
        before = np.array([v[max(0, i - int(0.25 * fps)) : i + 1].max() for i in range(len(v))])
        stop = np.maximum(0, before - v) * (np.gradient(v) <= 0.02)
        total = total + w * stop / (np.percentile(before, 90) + 1e-6)
        speed = speed + w * v
    y = at["pelvis"][:, 1]
    low = smooth(y, fps * 0.5) - y
    total = total + 2 * np.maximum(0, low) / (np.std(low) + 1e-6) * 0.5
    return smooth(total, fps * 0.07), speed / sum(weight.values())


def track(s, fps, lo, hi):
    """The strongest evenly spaced run of landings."""
    x = s - smooth(s, fps * 1.5)
    x = np.maximum(0, x / (x.std() + 1e-9))
    lags = np.arange(int(lo * fps), int(hi * fps) + 1)
    if len(x) < 3 * lags[0]:
        return [], 0.0, 0.0
    like = np.array([np.dot(x[:-g], x[g:]) / max(1, len(x) - g) for g in lags]) / (np.mean(x * x) + 1e-9)
    # one count a beat reads best near 0.5 s, so a dancer's half and double time lose a little to it
    like = like * np.exp(-0.5 * (np.log2(lags / fps / 0.5) / 0.9) ** 2)
    gap = float(lags[np.argmax(like)])
    best, back = x.copy(), np.full(len(x), -1)
    for i in range(len(x)):
        a, b = max(0, i - int(1.6 * gap)), i - int(0.6 * gap)
        if b <= a:
            continue
        j = np.arange(a, b)
        c = best[j] - 6 * np.log((i - j) / gap) ** 2
        k = int(np.argmax(c))
        if c[k] > 0:
            best[i], back[i] = x[i] + c[k], j[k]
    i = len(x) - 1 - int(np.argmax(best[::-1][: int(gap)])) if len(x) > gap else int(np.argmax(best))
    out = []
    while i >= 0:
        out.append(i)
        i = back[i]
    out = np.array(out[::-1])
    gaps = np.diff(out) / gap
    even = float(np.exp(-4 * np.std(gaps))) * float(np.clip(like.max() * 1.6, 0, 1)) if len(gaps) > 2 else 0.0
    return (out / fps).round(3).tolist(), gap / fps, even


def sheet(rows, path, span=None):
    from PIL import Image, ImageDraw
    cell, wide = 84, 26
    im = Image.new("RGB", (wide * cell + 90, len(rows) * 130), "#f6f0e2")
    d = ImageDraw.Draw(im)
    chains = [("spine_03", "neck_01", "head"), *[(f"clavicle_{s}", f"upperarm_{s}", f"lowerarm_{s}", f"hand_{s}") for s in "lr"], *[("pelvis", f"thigh_{s}", f"calf_{s}", f"foot_{s}") for s in "lr"], ("pelvis", "spine_01", "spine_02", "spine_03")]
    for r, (name, clip, at) in enumerate(rows):
        a, b = span or (0, clip["n"] / clip["fps"])
        y0, long = r * 130 + 112, min(b, clip["n"] / clip["fps"]) - a
        step = max(0.25, long / wide)
        d.text((4, r * 130 + 4), f"{name}\n{long:.1f} s\nbeat {clip['period']:.2f}\nsteady {clip['steady']:.2f}\nstep {step:.2f} s", fill="#1d1a2b")
        for k in range(wide):
            i = int((a + k * step) * clip["fps"])
            if i >= clip["n"] or a + k * step > b + 1e-6:
                break
            x0 = 90 + k * cell + cell / 2
            for c in chains:
                p = [(x0 + (at[b][i][0] - at["pelvis"][i][0]) * 46, y0 - at[b][i][1] * 46) for b in c]
                d.line(p, fill="#c0392b" if "_l" in c[-1] else "#1f6f8b" if "_r" in c[-1] else "#1d1a2b", width=2)
            h = at["head"][i]
            d.ellipse([x0 + (h[0] - at["pelvis"][i][0]) * 46 - 5, y0 - h[1] * 46 - 2, x0 + (h[0] - at["pelvis"][i][0]) * 46 + 5, y0 - h[1] * 46 + 8], outline="#1d1a2b")
            d.text((x0 - 10, y0 + 4), f"{a + k * step:.1f}", fill="#8a7a60")
        for b in clip["beats"]:
            x = 90 + (b - a) / step * cell
            if x < 90:
                continue
            d.line([(x, y0 + 14), (x, y0 + 17)], fill="#c0392b")
    im.save(path)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("clips", nargs="+")
    ap.add_argument("--period", default="0.35-0.9", help="the shortest and longest beat to look for, in seconds")
    ap.add_argument("--sheet")
    ap.add_argument("--span", help="seconds a-b of each clip to draw on the sheet, all of it unless given")
    ap.add_argument("--dry", action="store_true")
    a = ap.parse_args()
    lo, hi = (float(v) for v in a.period.split("-"))
    rows = []
    for path in a.clips:
        data = json.load(open(path))
        for name, clip in data["clips"].items():
            at = joints(data["bones"], clip)
            s, speed = landings(at, clip["fps"])
            beats, period, even = track(s, clip["fps"], lo, hi)
            f = clip["fps"]
            hip = at["pelvis"][:, [0, 2]]
            clip.update(beats=beats, period=round(period, 3), steady=round(even, 2), drift=round(float(np.ptp(hip, axis=0).max()), 2),
                        lively=[round(float(speed[i : i + f].mean()), 2) for i in range(0, clip["n"], f)])
            print(f"{name:10s} {clip['n'] / f:6.1f} s  beat {period:.2f} s  steady {even:.2f}  drift {clip['drift']:.2f}  lively {np.mean(clip['lively']):.2f}  {len(beats)} beats")
            rows.append((name, clip, at))
        if not a.dry:
            json.dump(data, open(path, "w"), separators=(",", ":"))
    if a.sheet:
        sheet(rows, a.sheet, [float(v) for v in a.span.split('-')] if a.span else None)
        print(a.sheet, os.path.getsize(a.sheet) // 1024, "KB")


if __name__ == "__main__":
    main()
