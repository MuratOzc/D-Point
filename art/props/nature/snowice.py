"""The sheet `snowice` for snowbank, iceblock and icesheet, painted from height fields; needs no Blender.

python art/props/nature/snowice.py
"""
import math
from pathlib import Path

import numpy as np

from grain import fbm, noise, smoothstep

SIZE = 1024
FIELDS = {'bank': (0, 712, 1024, 312, 4.0, 1.22), 'plate': (0, 0, 700, 700, 14.0, 14.0), 'side': (708, 0, 316, 344, 1.0, 1.09), 'floe': (708, 352, 316, 352, 1.4, 1.56)}
SNOW = np.array((0.655, 0.700, 0.760))


def cells(x, z, n, w, h, seed, wrap=False):
    """Distance to the nearest and second nearest of n points, and which one is nearest."""
    g = np.random.default_rng(seed)
    p, own = g.uniform((0, 0), (w, h), (n, 2)), np.arange(n)
    if wrap:
        p, own = np.concatenate([p + [s * w, 0] for s in (-1, 0, 1)]), np.tile(own, 3)
    q, d1, d2, who = np.stack([x.ravel(), z.ravel()], 1), [], [], []
    for part in np.array_split(q, max(1, len(q) * len(p) // 4_000_000)):
        d = ((part[:, None] - p[None]) ** 2).sum(-1)
        i = np.argpartition(d, 1, 1)[:, :2]
        e = np.take_along_axis(d, i, 1)
        first = e.argmin(1)
        d1.append(np.sqrt(e.min(1)))
        d2.append(np.sqrt(e.max(1)))
        who.append(np.take_along_axis(i, first[:, None], 1)[:, 0])
    i = np.concatenate(who)
    return np.concatenate(d1).reshape(x.shape), np.concatenate(d2).reshape(x.shape), own[i].reshape(x.shape), p[i].reshape(*x.shape, 2)


def blur(a, r, wrap):
    for axis in (0, 1):
        mode = 'wrap' if wrap and axis == 1 else 'edge'
        for _ in range(2):
            b = np.pad(a, [(r + 1, r) if i == axis else (0, 0) for i in (0, 1)], mode=mode).cumsum(axis)
            n = 2 * r + 1
            a = (np.take(b, range(n, b.shape[axis]), axis) - np.take(b, range(0, b.shape[axis] - n), axis)) / n
    return a


def lerp(a, b, t):
    return a + (b - a) * np.asarray(t)[..., None]


def bank(x, z, p):
    g, s, m = np.random.default_rng(2), x.shape, 4 / SIZE
    at = lambda f: f.reshape(s)
    bx, bz = x + at(0.05 * noise(p, 0.13, 5) + 0.012 * noise(p, 0.035, 6)), z + at(0.05 * noise(p, 0.13, 9) + 0.012 * noise(p, 0.035, 10))
    high = at(0.05 * fbm(p, 0.7, 3, 3))
    for n, low, top, up in ((16, 0.16, 0.30, 0.30), (60, 0.06, 0.15, 0.42), (210, 0.016, 0.05, 0.6)):
        for _ in range(n):
            r, cx, cz, long = low + (top - low) * g.random() ** 2, g.uniform(0, 4), g.uniform(-0.1, 1.32), g.uniform(0.7, 1.15)
            d = np.sqrt((((bx - cx + 2) % 4 - 2) * long) ** 2 + (bz - cz) ** 2) / r
            high += r * up * np.clip(1 - d * d, 0, 1) ** 2
    high += at(0.0012 * fbm(p, 0.022, 11, 2))
    deep = np.clip((blur(high, 18, True) - high) / 0.05, 0, 1)
    c = lerp(1.06 * SNOW * at(1 + 0.03 * fbm(p, 0.5, 12, 3))[..., None], SNOW * (0.95, 0.99, 1.03), deep * 0.6)
    foot = 1 - smoothstep(0.12, 0.62, z + at(0.16 * noise(p, 0.45, 20)))
    q = np.stack([p[:, 0], p[:, 1], p[:, 2] * 5 + 0.7 * noise(p, 0.5, 22)], 1)
    soil = foot * smoothstep(-0.05, 0.75, at(fbm(q, 0.6, 21)))
    c = lerp(c, np.array((0.33, 0.30, 0.265)), soil * 0.72)
    grit = np.zeros(s)
    for _ in range(2600):
        r, cx, cz = min(0.009, 0.0022 + g.exponential(0.0014)), g.uniform(0, 4), 0.6 * g.random() ** 1.6
        i, j, w = int(cx / m), int(cz / m), 4
        if g.random() > 0.05 + soil[j, i]:
            continue
        rows, cols = np.arange(max(0, j - w), min(s[0], j + w + 1))[:, None], np.arange(i - w, i + w + 1)
        d = np.hypot((cols + 0.5) * m - cx, (rows + 0.5) * m - cz)
        spot = (rows, (cols % SIZE)[None])
        grit[spot] = np.maximum(grit[spot], np.clip((r - d) / m + 0.5, 0, 1) * g.uniform(0.35, 0.85))
    return lerp(c, np.array((0.16, 0.14, 0.12)), grit), high, 0.82 - 0.1 * foot


def plate(x, z, p):
    s = x.shape
    wx, wz = x + 0.5 * fbm(p, 2.6, 1).reshape(s), z + 0.5 * fbm(p, 2.6, 2).reshape(s)
    a1, a2, _, _ = cells(wx, wz, 16, 14, 14, 4)
    b1, b2, _, _ = cells(wx, wz, 120, 14, 14, 5)
    some = smoothstep(-0.1, 0.35, noise(p, 3.1, 6).reshape(s))
    big, small = 1 - smoothstep(0.02, 0.075, a2 - a1), (1 - smoothstep(0.01, 0.045, b2 - b1)) * some
    haze = (1 - smoothstep(0, 0.6, a2 - a1)) * 0.3 + (1 - smoothstep(0, 0.25, b2 - b1)) * some * 0.2
    c = np.array((0.045, 0.070, 0.082)) * (1 + 0.45 * fbm(p, 1.4, 7).reshape(s))[..., None]
    pale = np.clip(np.maximum(big, small * 0.75) + haze * (0.6 + 0.6 * noise(p, 0.12, 8).reshape(s)), 0, 1)
    c = lerp(c, np.array((0.40, 0.48, 0.53)), pale)
    q = np.stack([p[:, 0] * 0.35 + p[:, 2] * 0.94, p[:, 1], (p[:, 0] * 0.94 - p[:, 2] * 0.35) * 2.6], 1)
    lie = smoothstep(0.16, 0.34, fbm(q, 3.0, 12, 5).reshape(s) + 0.1 * noise(p, 0.1, 13).reshape(s))
    return lerp(c, SNOW * 0.96, lie * 0.93), 0.02 * lie - 0.008 * big + 0.004 * fbm(p, 0.3, 14).reshape(s), 0.14 + 0.35 * pale * (1 - lie) + 0.62 * lie


def side(x, z, p):
    s = x.shape
    a1, a2, _, _ = cells(x + 0.06 * noise(p, 0.2, 1).reshape(s), z + 0.06 * noise(p, 0.2, 2).reshape(s), 14, 1, 1.09, 3)
    crack = (1 - smoothstep(0.002, 0.012, a2 - a1)) * smoothstep(-0.1, 0.3, noise(p, 0.3, 4).reshape(s))
    b1, _, _, _ = cells(x, z, 420, 1, 1.09, 6)
    bubble = (1 - smoothstep(0.003, 0.007, b1)) * 0.6
    saw = noise(np.stack([p[:, 0], 0 * p[:, 0], p[:, 2] * 0.06], 1), 0.013, 7).reshape(s)
    cloud = smoothstep(-0.5, 0.7, fbm(p, 0.35, 8).reshape(s))
    c = lerp(np.array((0.17, 0.32, 0.38)), np.array((0.36, 0.52, 0.57)), cloud * 0.8 + 0.1 * saw)
    frost = smoothstep(0.94, 1.07, z + 0.05 * noise(p, 0.08, 9).reshape(s))
    c = lerp(c, np.array((0.60, 0.68, 0.73)), np.clip(crack * 0.8 + bubble + frost * 0.85, 0, 1))
    return c, 0.0016 * saw + 0.006 * fbm(p, 0.3, 10).reshape(s) - 0.004 * crack, 0.24 + 0.1 * cloud + 0.35 * np.clip(crack + frost, 0, 1)


def floe(x, z, p):
    s, g = x.shape, np.random.default_rng(8)
    a1, a2, who, at = cells(x + 0.03 * noise(p, 0.15, 1).reshape(s), z + 0.03 * noise(p, 0.15, 2).reshape(s), 48, 1.4, 1.56, 3)
    lean, tone, up = g.normal(0, 0.28, (48, 2))[who], g.uniform(0.78, 1.18, 48)[who], g.normal(0, 0.012, 48)[who]
    edge = 1 - smoothstep(0.003, 0.02, a2 - a1)
    rime = smoothstep(0.1, 0.6, fbm(p, 0.3, 5).reshape(s))
    c = lerp(np.array((0.24, 0.41, 0.47)) * tone[..., None], np.array((0.60, 0.68, 0.73)), np.clip(edge * 0.75 + rime * 0.55, 0, 1))
    return c, (lean[..., 0] * (x - at[..., 0]) + lean[..., 1] * (z - at[..., 1])) + up + 0.003 * fbm(p, 0.05, 6).reshape(s), 0.26 + 0.4 * np.clip(edge + rime, 0, 1)


def paint():
    """Colour (sRGB), normal, roughness and occlusion of the whole sheet, bottom row first."""
    color, normal, rough, occ = np.full((SIZE, SIZE, 3), 0.4), np.zeros((SIZE, SIZE, 3)) + (0.5, 0.5, 1), np.full((SIZE, SIZE), 0.7), np.ones((SIZE, SIZE))
    for name, make in (('bank', bank), ('plate', plate), ('side', side), ('floe', floe)):
        x0, y0, w, h, mw, mh = FIELDS[name]
        wrap, m = w == SIZE, mw / w
        x, z = np.meshgrid((np.arange(w) + 0.5) * m, (np.arange(h) + 0.5) * mh / h)
        r = mw / math.tau
        p = np.stack([np.cos(x / r) * r, np.sin(x / r) * r, z] if wrap else [x, 0 * x, z], -1).reshape(-1, 3)
        c, high, ro = make(x, z, p)
        dx = (np.roll(high, -1, 1) - np.roll(high, 1, 1)) / (2 * m) if wrap else np.gradient(high, m, axis=1)
        n = np.stack([-dx, -np.gradient(high, m, axis=0), np.ones_like(x)], -1)
        n /= np.linalg.norm(n, axis=-1)[..., None]
        hollow = sum(np.clip((blur(high, q, wrap) - high) / (q * m), 0, 1) for q in (4, 12))
        at = (slice(y0, y0 + h), slice(x0, x0 + w))
        c = np.clip(c, 0, 1)
        color[at] = np.where(c < 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)
        normal[at], rough[at], occ[at] = n * 0.5 + 0.5, ro, np.clip(1 - (0.2 if name == 'bank' else 0.8) * hollow, 0.25, 1)
    return color, normal, rough, occ


if __name__ == '__main__':
    from PIL import Image
    out = Path(__file__).resolve().parents[3] / 'public/assets/props'
    color, normal, rough, occ = paint()
    for a, name in ((np.dstack([color, rough]), 'snowice'), (np.dstack([normal[..., :2], 0 * occ, occ]), 'snowice_n')):
        Image.fromarray((np.clip(a[::-1], 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(out / f'{name}.webp', quality=80, alpha_quality=70, method=6, exact=True)
        print(name, (out / f'{name}.webp').stat().st_size // 1024, 'KB')
