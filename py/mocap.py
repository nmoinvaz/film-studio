"""Turn motion capture (BVH, such as the Carnegie Mellon library) into small clips for js/mocap.js.

    .venv/bin/python py/mocap.py plan.json out.json
    .venv/bin/python py/mocap.py --mend clips.json out.json    # clips already made, mended

plan.json names each clip and where it comes from, with paths taken from the plan's own folder:

    { "run":  { "src": "09_01.bvh", "stride": true },
      "wait": { "src": "40_10.bvh", "from": 0, "to": 6 },
      "jump": { "src": "118_10.bvh", "from": 1.2, "to": 3.4, "face": "start", "fps": 60 } }

face turns the clip so he looks along +z: "start" by where his hips point as it begins, "mean" by where they point on
average, or "travel" by the way he goes. stride cuts one whole stride out of a run or a walk, joins its ends, takes out the
travel and starts it as the left foot lands. fps is 30 unless given.

rate is how many frames a second the file was really recorded at, when its own header is wrong. The Carnegie Mellon BVH files
all say 120, but some were made at 60, and those play twice too fast. It says so when a clip comes from one of them. from and to
are in real seconds, so they double with "rate": 60. To test another library, a body in the air falls at 9.81 m/s2 when the
rate is right.

beside names a clip earlier in the plan, for two people recorded together: { "her": { "src": "61_01.bvh", "beside": "him" } }. The two
then share one floor plan, turned and moved alike, with places on it in the first one's hip heights and the height of each one's hips in
their own. Give both the same from and to, and both figures the same span in js/mocap.js.

mend: true takes out what no body did: a joint that snaps from one frame to the next, as when markers are lost, has the jump
spread over the frames either side, and the shake is smoothed by a bell shake seconds wide, 0.02 unless given.

Every bone is kept as its turn in the world away from the T-pose, which the first frame of the file must hold, so a clip fits
any figure whose own T-pose is known. Lengths are in hip heights. The CMU data is free to use. Its credit line is "The data
used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217."
"""
import json
import os
import sys

import numpy as np

BONES = {
    "pelvis": "Hips", "spine_01": "LowerBack", "spine_02": "Spine", "spine_03": "Spine1", "neck_01": "Neck1", "head": "Head",
    "clavicle_l": "LeftShoulder", "upperarm_l": "LeftArm", "lowerarm_l": "LeftForeArm", "hand_l": "LeftHand",
    "clavicle_r": "RightShoulder", "upperarm_r": "RightArm", "lowerarm_r": "RightForeArm", "hand_r": "RightHand",
    "thigh_l": "LeftUpLeg", "calf_l": "LeftLeg", "foot_l": "LeftFoot", "ball_l": "LeftToeBase",
    "thigh_r": "RightUpLeg", "calf_r": "RightLeg", "foot_r": "RightFoot", "ball_r": "RightToeBase",
}

# Carnegie Mellon subjects recorded at 60 frames a second, each with its takes that were made at 120
SIXTY = {
    60: "", 61: "", 62: "", 74: "09", 75: "", 77: "21 28", 79: "", 80: "", 84: "09", 88: "03", 89: "02", 93: "", 103: "",
    106: "", 107: "", 115: "", 139: "21", 141: "", 143: "",
}
SIXTY_TAKES = {"87_03", "90_08"}


def recorded(src):
    """60 for a take known to be made at that rate, or None."""
    take = os.path.splitext(os.path.basename(src))[0]
    subject, _, n = take.partition("_")
    return 60 if take in SIXTY_TAKES or (subject.isdigit() and int(subject) in SIXTY and n not in SIXTY[int(subject)].split()) else None


def read(path):
    names, parents, offsets, channels, stack, end = [], [], [], [], [], False
    lines = open(path, errors="ignore").read().split("\n")
    i = 0
    while not lines[i].startswith("MOTION"):
        w = lines[i].split()
        i += 1
        if not w:
            continue
        if w[0] in ("ROOT", "JOINT"):
            names.append(w[1])
            parents.append(stack[-1] if stack else -1)
            offsets.append(None)
            channels.append([])
            stack.append(len(names) - 1)
            end = False
        elif w[0] == "End":
            end = True
            stack.append(-2)
        elif w[0] == "OFFSET" and not end:
            offsets[stack[-1]] = [float(x) for x in w[1:4]]
        elif w[0] == "CHANNELS":
            channels[stack[-1]] = w[2:]
        elif w[0] == "}":
            stack.pop()
            end = False
    n, dt = int(lines[i + 1].split()[1]), float(lines[i + 2].split()[2])
    return names, parents, np.array(offsets), channels, dt, np.array([[float(x) for x in s.split()] for s in lines[i + 3 : i + 3 + n]])


def turn(axis, a):
    c, s, o, z = np.cos(a), np.sin(a), np.ones_like(a), np.zeros_like(a)
    m = {"X": [o, z, z, z, c, -s, z, s, c], "Y": [c, z, s, z, o, z, -s, z, c], "Z": [c, -s, z, s, c, z, z, z, o]}[axis]
    return np.stack(m, -1).reshape(-1, 3, 3)


def place(path):
    """Every joint's turn and place in the world, frame 0 the T-pose."""
    names, par, off, ch, dt, data = read(path)
    n, rs, ps, k = len(data), [], [], 0
    for j in range(len(names)):
        t, r = np.tile(off[j], (n, 1)), np.tile(np.eye(3), (n, 1, 1))
        for c in ch[j]:
            v = data[:, k]
            k += 1
            if c.endswith("position"):
                a = "XYZ".index(c[0])
                t[:, a] = v + (off[j][a] if j else 0)
            else:
                r = r @ turn(c[0], np.radians(v))
        ps.append(t if par[j] < 0 else ps[par[j]] + np.einsum("nij,nj->ni", rs[par[j]], t))
        rs.append(r if par[j] < 0 else rs[par[j]] @ r)
    return {m: i for i, m in enumerate(names)}, np.stack(rs, 1), np.stack(ps, 1), dt


def quats(m):
    """Turn matrices to quaternions x, y, z, w."""
    out = np.empty(m.shape[:-2] + (4,))
    for i in np.ndindex(m.shape[:-2]):
        a = m[i]
        k = np.array([
            [a[0, 0] - a[1, 1] - a[2, 2], 0, 0, 0],
            [a[0, 1] + a[1, 0], a[1, 1] - a[0, 0] - a[2, 2], 0, 0],
            [a[0, 2] + a[2, 0], a[1, 2] + a[2, 1], a[2, 2] - a[0, 0] - a[1, 1], 0],
            [a[2, 1] - a[1, 2], a[0, 2] - a[2, 0], a[1, 0] - a[0, 1], a[0, 0] + a[1, 1] + a[2, 2]],
        ]) / 3
        w, v = np.linalg.eigh(k)
        out[i] = v[:, np.argmax(w)]
    return out


def steady(q):
    """Flip signs so each bone's quaternion never jumps to its opposite."""
    for i in range(1, len(q)):
        q[i][(q[i] * q[i - 1]).sum(-1) < 0] *= -1
    return q


def blend(a, b, k):
    b = np.where((a * b).sum(-1, keepdims=True) < 0, -b, b)
    q = a * (1 - k) + b * k
    return q / np.linalg.norm(q, axis=-1, keepdims=True)


UP = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20]


def times(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0)
    bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)


def back(q):
    return q * [-1, -1, -1, 1]


def spin(q):
    """A turn as its axis times its angle."""
    q = np.where(q[..., 3:] < 0, -q, q)
    s = np.linalg.norm(q[..., :3], axis=-1, keepdims=True)
    return q[..., :3] * np.where(s > 1e-9, 2 * np.arctan2(s, q[..., 3:]) / np.maximum(s, 1e-9), 2)


def unspin(v):
    a = np.linalg.norm(v, axis=-1, keepdims=True)
    return np.concatenate([v * np.where(a > 1e-9, np.sin(a / 2) / np.maximum(a, 1e-9), 0.5), np.cos(a / 2)], -1)


def mend(q, hips, fps, shake=0.02, least=14.0, spread=0.1):
    """Spread single-frame snaps over spread seconds either side and smooth the shake. Turns are in the world, frames by bones."""
    n, fixed, w = len(q), 0, max(2, int(round(spread * fps)))
    own = q.copy()
    for j, p in enumerate(UP):
        if p >= 0:
            own[:, j] = times(back(q[:, p]), q[:, j])
    steady(own)
    for j in range(len(UP)):
        for _ in range(3):
            v = np.degrees(spin(times(own[1:, j], back(own[:-1, j]))))
            snaps = []
            for i in range(len(v)):
                near = np.concatenate([v[max(0, i - 4) : i], v[i + 1 : i + 5]])
                usual = np.median(near, 0)
                over = np.linalg.norm(v[i] - usual)
                if over > max(least, 1.6 * np.median(np.linalg.norm(near, axis=-1))):
                    snaps.append((over, i, usual))
            if not snaps:
                break
            taken = []
            for over, i, usual in sorted(snaps, key=lambda x: -x[0]):
                if any(abs(i - k) <= 1 for k in taken):
                    continue
                taken.append(i)
                jump = np.radians(v[i] - usual)
                for k in range(max(0, i - w + 1), min(n, i + w + 1)):
                    u = (k - (i - w)) / (2 * w + 1)
                    u = u * u * (3 - 2 * u)
                    own[k, j] = times(unspin(jump * (u if k <= i else u - 1)), own[k, j])
                fixed += 1
        steady(own)
    if shake:
        r = max(1, int(np.ceil(2.5 * shake * fps)))
        bell = np.exp(-0.5 * (np.arange(-r, r + 1) / (shake * fps)) ** 2)
        bell /= bell.sum()
        ease = lambda x: np.apply_along_axis(lambda a: np.convolve(np.pad(a, r, "edge"), bell, "valid"), 0, x)
        own, hips = ease(own), ease(hips)
        own /= np.linalg.norm(own, axis=-1, keepdims=True)
    out = own.copy()
    for j, p in enumerate(UP):
        if p >= 0:
            out[:, j] = times(out[:, p], own[:, j])
    return steady(out), hips, fixed


def clip(spec, folder, frames):
    ix, r, p, dt = place(os.path.join(folder, spec["src"]))
    known = recorded(spec["src"])
    if "rate" in spec:
        dt = 1 / spec["rate"]
    elif known and abs(dt * known - 1) > 0.01:
        print(f"  {spec['src']} was recorded at {known} frames a second and plays {1 / dt / known:.1f}x too fast. Add \"rate\": {known}")
    hip0 = p[0, ix["Hips"], 1] - min(p[0, ix["LeftToeBase"], 1], p[0, ix["RightToeBase"], 1])
    rest = np.swapaxes(r[0], -1, -2)
    a, b = 1 + int(spec.get("from", 0) / dt), min(len(r), 1 + int(spec["to"] / dt)) if "to" in spec else len(r)
    first = frames.get(spec.get("beside"))
    if "beside" in spec and not first:
        sys.exit(f"mocap: {spec['src']} is beside {spec['beside']}, which isn't earlier in the plan")
    wide = first["hip0"] if first else hip0
    r, p = r[a:b] @ rest, p[a:b] / [wide, hip0, wide]
    across = p[:, ix["LeftUpLeg"]] - p[:, ix["RightUpLeg"]]
    yaw = np.unwrap(np.arctan2(-across[:, 2], across[:, 0]))
    face = spec.get("face", "travel" if spec.get("stride") else "mean")
    go = p[-1, ix["Hips"]] - p[0, ix["Hips"]]
    y = {"start": yaw[: max(1, int(0.1 / dt))].mean(), "mean": yaw.mean(), "travel": np.arctan2(go[0], go[2])}[face]
    if first:
        y = first["yaw"]
    back = turn("Y", np.array([-y]))[0]
    r, p = back @ r, p @ back.T
    floor = min(np.percentile(p[:, ix[s + "ToeBase"], 1], 3) for s in ("Left", "Right"))
    feet = np.stack([p[:, ix[s + "ToeBase"]] for s in ("Left", "Right")], 1)
    p0 = np.array([p[0, ix["Hips"], 0], floor, p[0, ix["Hips"], 2]]) if not spec.get("still") else np.array([*[feet[:, :, 0].mean()], floor, feet[:, :, 2].mean()])
    if first:
        p0 = np.array([first["at"][0], floor, first["at"][2]])
    spec["frame"] = {"hip0": wide, "yaw": y, "at": p0}
    hips, feet = p[:, ix["Hips"]] - p0, feet - p0
    q = steady(quats(r[:, [ix[n] for n in BONES.values()]]))
    speed = np.linalg.norm(np.gradient(feet, dt, axis=0), axis=-1)
    down = np.clip(1 - np.maximum((feet[..., 1] - 0.03) / 0.05, (speed - 0.35) / 0.6), 0, 1)
    if spec.get("stride"):
        lo, hi, lead = int(0.5 / dt), int(spec.get("longest", 0.95) / dt), int(0.12 / dt)
        still = lambda i, n: float((1 - np.abs((q[i] * q[i + n]).sum(-1))).sum())
        cost, start, n = min((still(i, n) + still(i - lead, n), i, n) for n in range(lo, min(hi, len(q) - lead - 1)) for i in range(lead, len(q) - n))
        pace = (hips[start + n] - hips[start]) / n
        hips = hips - np.arange(len(hips))[:, None] * pace * [1, 0, 1]
        feet = feet - (np.arange(len(feet))[:, None] * pace * [1, 0, 1])[:, None]
        k = np.clip((np.arange(n) - (n - lead)) / lead, 0, 1)
        q1, h1, d1 = q[start : start + n].copy(), hips[start : start + n].copy(), down[start : start + n].copy()
        for i in range(n):
            if k[i] > 0:
                q1[i], h1[i], d1[i] = blend(q1[i], q[start + i - n], k[i]) if start + i - n >= 0 else q1[i], h1[i], d1[i]
        f1 = feet[start : start + n]
        ahead = f1[:, 0, 2] - h1[:, 2]
        land = next(i for i in np.argsort(-ahead) if True)
        roll = lambda x: np.roll(x, -land, axis=0)
        q, hips, down = steady(roll(q1)), roll(h1), roll(d1)
        hips = hips - [hips[:, 0].mean(), 0, hips[:, 2].mean()]
        spec = {**spec, "pace": round(float(np.hypot(pace[0], pace[2]) * n), 4), "period": round(n * dt, 4)}
        print(f"  a stride of {n * dt:.3f} s and {spec['pace']:.2f} hip heights, ends {cost:.4f} apart")
    fps, n = spec.get("fps", 60 if spec.get("stride") else 30), len(q)
    count = int(round((n if spec.get("stride") else n - 1) * dt * fps)) + (0 if spec.get("stride") else 1)
    at = np.arange(count) / count * n if spec.get("stride") else np.linspace(0, n - 1, count)
    i0 = np.floor(at).astype(int) % n
    i1, k = (i0 + 1) % n if spec.get("stride") else np.minimum(i0 + 1, n - 1), (at % 1)[:, None]
    q = steady(blend(q[i0], q[i1], k[..., None]))
    hips, down = hips[i0] * (1 - k) + hips[i1] * k, down[i0] * (1 - k) + down[i1] * k
    if spec.get("mend"):
        q, hips, fixed = mend(q, hips, fps, spec.get("shake", 0.02))
        print(f"  {fixed} snaps spread")
    out = {"fps": fps, "n": count, "q": whole(q, 1e4), "hip": whole(hips, 1e4), "down": whole(down, 100)}
    if spec.get("stride"):
        out.update(loop=True, pace=spec["pace"], period=spec["period"])
    return out


def whole(x, m):
    return np.round(x * m).astype(int).flatten().tolist()


def main():
    if sys.argv[1] == "--mend":
        data = json.load(open(sys.argv[2]))
        for name, c in data["clips"].items():
            q, hips, fixed = mend(np.array(c["q"], float).reshape(c["n"], -1, 4) / 1e4, np.array(c["hip"], float).reshape(-1, 3) / 1e4, c["fps"])
            c["q"], c["hip"] = whole(q, 1e4), whole(hips, 1e4)
            print(f"{name}: {fixed} snaps spread")
        json.dump(data, open(sys.argv[3], "w"), separators=(",", ":"))
        return
    plan, out = sys.argv[1:3]
    folder = os.path.dirname(os.path.abspath(plan))
    clips, frames = {}, {}
    for name, spec in json.load(open(plan)).items():
        clips[name] = clip(spec, folder, frames)
        frames[name] = spec["frame"]
        c = clips[name]
        print(f"{name}: {c['n']} frames at {c['fps']} a second, hips {min(c['hip'][1::3]) / 1e4:.2f} to {max(c['hip'][1::3]) / 1e4:.2f}")
    json.dump({"bones": list(BONES), "clips": clips}, open(out, "w"), separators=(",", ":"))
    print(out, os.path.getsize(out) // 1024, "KB")


if __name__ == "__main__":
    main()
