"""Snow and ice: `snowbank` (v0-2 thrown up by a plough, v3-4 lake ice pushed together), `iceblock` (cut from the lake, stacked) and `icesheet` (thin ice, 14 m plates), on the sheet of snowice.py, which runs first.

pwsh -NoProfile -File tools/blender.ps1 -Do ' -b --factory-startup --python art/props/nature/ice.py -- <folder for previews>'
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import nk  # noqa: E402
from nk import k  # noqa: E402
from snowice import FIELDS, SIZE  # noqa: E402


def field(name):
    x, y, w, h, mw, mh = FIELDS[name]
    return lambda a, b: ((a / mw) if w == SIZE else (x + 2 + (w - 4) * min(1, max(0, a / mw))) / SIZE, (y + 2 + (h - 4) * min(1, max(0, b / mh))) / SIZE)


BANK, PLATE, SIDE, FLOE = (field(n) for n in FIELDS)
wave = lambda x, y, s: math.sin(x * 1.7 + s) * math.cos(y * 2.1 + s * 1.3) * 0.6 + math.sin(x * 3.1 - y * 1.9 + s * 2.1) * 0.4


def slab(s, c, r, n, thick, turn, tip, roll, seed, tex, under=False):
    """A broken plate with n uneven corners."""
    g = np.random.default_rng(seed)
    m = np.array(nk.Euler((roll, tip, turn)).to_matrix())
    p = [(math.cos(i / n * math.tau + g.normal(0, 0.12)) * r * g.uniform(0.7, 1.15), math.sin(i / n * math.tau + g.normal(0, 0.12)) * r * g.uniform(0.7, 1.15)) for i in range(n)]
    o = g.uniform(0.35, 0.65, 2) * (1.4, 1.56)
    k_ = min(1, 0.62 / r)
    put = lambda x, y, z: np.array(c) + m @ np.array((x, y, z))
    s.quad([put(x, y, thick / 2) for x, y in p], [tex(o[0] + x * k_, o[1] + y * k_) for x, y in p])
    if under:
        s.quad([put(x, y, -thick / 2) for x, y in p[::-1]], [tex(o[0] + x * k_, o[1] + y * k_) for x, y in p[::-1]], 0.7)
    for i in range(n):
        (x0, y0), (x1, y1) = p[i], p[(i + 1) % n]
        l, u = math.hypot(x1 - x0, y1 - y0), g.uniform(0, 0.3)
        s.quad([put(x0, y0, -thick / 2), put(x1, y1, -thick / 2), put(x1, y1, thick / 2), put(x0, y0, thick / 2)], [SIDE(u + a, 0.3 + b) for a, b in ((0, 0), (l, 0), (l, thick), (0, thick))], 0.85)


def plate(s, c, r, n, turn, tip, roll, seed, step, swept):
    """A tilted plate of lake ice: cloudy blue-green in the breaks, snow on what looks up unless the wind has swept it."""
    g, thick = np.random.default_rng(seed), 0.26
    m = np.array(nk.Euler((roll, tip, turn)).to_matrix())
    p = [(math.cos(w) * l, math.sin(w) * l) for w, l in ((i / n * math.tau + g.normal(0, 0.12), r * g.uniform(0.75, 1.15)) for i in range(n))]
    put = lambda x, y, z: tuple(np.array(c) + m @ np.array((x, y, z)))
    snowy = lambda x, y, z: not swept and (m @ np.array((x, y, z)))[2] > 0.64
    a, o, k_ = g.uniform(0, math.tau), g.uniform(0, 4), 0.27 / r
    clear = lambda x, y: SIDE(0.70 + (x * math.cos(a) - y * math.sin(a)) * k_, 0.46 + (x * math.sin(a) + y * math.cos(a)) * k_)
    for up in (1, -1):
        q = p[::up]
        if not snowy(0, 0, up):
            s.quad([put(x, y, up * thick / 2) for x, y in q], [clear(x, y) for x, y in q], 1 if up > 0 else 0.8)
        elif step:
            s.quad([put(x, y, up * thick / 2) for x, y in q], [BANK(o + x, 0.85 + y * 0.4) for x, y in q])
        else:
            first = len(s.v)
            for x, y, h in [(x, y, 0) for x, y in q] + [(x * f, y * f, g.uniform(0.05, 0.1)) for (x, y), f in zip(q, g.uniform(0.62, 0.8, n))]:
                s.v.append(put(x, y, up * (thick / 2 + h)))
                s.uv.append(BANK(o + x, 0.85 + y * 0.4))
                s.c.append(1)
            s.f += [(first + i, first + (i + 1) % n, first + n + (i + 1) % n, first + n + i) for i in range(n)] + [tuple(range(first + n, first + 2 * n))]
            s.m += [0] * (n + 1)
    for i in range(n):
        (x0, y0), (x1, y1) = p[i], p[(i + 1) % n]
        l = math.hypot(x1 - x0, y1 - y0)
        w, u = min(l, 0.6), g.uniform(0, 0.38)
        s.quad([put(x0, y0, -thick / 2), put(x1, y1, -thick / 2), put(x1, y1, thick / 2), put(x0, y0, thick / 2)],
               [BANK(o + b, 0.8 + h) for b, h in ((0, 0), (l, 0), (l, thick), (0, thick))] if snowy((y1 - y0) / l, (x0 - x1) / l, 0) else [SIDE(u + b, h) for b, h in ((0, 0.76), (w, 0.76), (w, 1.0), (0, 1.0))])


def ridge(half, high, wide, seed):
    """Thrown snow with a slack foot and round ends, as f(u, v) -> point, u along and v across."""
    hx, hy, _ = half
    long = hx * 1.2

    def f(u, v):
        x, a = (u * 2 - 1) * long, v * 2 - 1
        t, e = min(1, abs(x) / long), min(1, max(0, long - abs(x)) / 1.9)
        reach = hy * wide * (1.5 + 0.16 * wave(x * 0.8, 0, seed + 5 + (a > 0))) * math.sqrt(1 - t ** 4)
        crest = 0.88 + 0.12 * wave(x * 0.75, 0.4, seed) + 0.06 * wave(x * 2.1, a * 2.4, seed + 2)
        up = max(0, 1 - a * a) ** 2.2 * e * e * (3 - 2 * e)
        return (x, (a + 0.17 * math.sin(x * 1.1 + seed) * (1 - a * a)) * reach, -0.12 - 0.12 * (1 - e) + (high + 0.12) * up * crest)
    return f


def heap(s, half, high, wide, nu, nv, seed):
    f, g = ridge(half, high, wide, seed), np.random.default_rng(int(seed * 10))
    p = np.array([[f(i / nu, j / nv) for i in range(nu + 1)] for j in range(nv + 1)])
    if nv > 6:
        p[1:-1, 1:-1] += g.normal(0, 0.04, (nv - 1, nu - 1, 3)) * (1, 1, 0.8)
    along = np.r_[0, np.linalg.norm(np.diff(p[nv // 4 or 1], axis=0), axis=1).cumsum()]
    rise = np.linalg.norm(np.diff(p, axis=0), axis=2)
    up = np.minimum(np.r_[np.zeros((1, nu + 1)), rise.cumsum(0)], np.r_[rise[::-1].cumsum(0)[::-1], np.zeros((1, nu + 1))])
    at = lambda u, v: (round(v * nv), round(u * nu))
    s.sheet(lambda u, v: p[at(u, v)], nu, nv, lambda u, v: BANK(along[round(u * nu)] / 1.67 + seed, min(1.2, 0.03 + up[at(u, v)] / 1.67)))
    return f


def clods(s, f, n, seed, low):
    """Lumps that rolled down to the foot."""
    g, sides = np.random.default_rng(seed), 6
    for _ in range(n):
        r = 0.06 + 0.11 * g.random() ** 2
        u, v, turn, o, long = g.uniform(0.12, 0.88), low * g.uniform(0.5, 1), g.uniform(0, math.tau), g.uniform(0, 4), g.uniform(0.75, 1.3)
        v = v if g.random() > 0.5 else 1 - v
        at = lambda a, b: np.array(f(u + a / 7.2, v + b / 3.8))
        n_ = np.cross(at(0.1, 0) - at(-0.1, 0), at(0, 0.1) - at(0, -0.1))
        n_, w, first = n_ / np.linalg.norm(n_), g.uniform(0.82, 1.15, sides), len(s.v)
        rows = [[(math.cos(turn + q * math.tau / sides) * r * k_ * w[q] * long, math.sin(turn + q * math.tau / sides) * r * k_ * w[q], h) for q in range(sides)] for k_, h in ((1.05, -0.09), (0.85, r * 0.6))]
        for row, shade in ((rows[0], 0.85), (rows[1], 1), ([(0, 0, r * g.uniform(0.85, 1.05))], 1)):
            for a, b, h in row:
                s.v.append(tuple(at(a, b) + n_ * h))
                s.uv.append(BANK(o + a, 0.8 + b))
                s.c.append(shade)
        for q in range(sides):
            e = (q + 1) % sides
            s.f += [(first + q, first + e, first + sides + e, first + sides + q), (first + sides + q, first + sides + e, first + 2 * sides)]
            s.m += [0, 0]


def snowbank(v, step, broken):
    half, s = (3.0, 1.0, 0.7), nk.Soup('bank')
    seed, flat, wide = v * 11.3 + 1.7, 0.35 if broken else 1, 1.2 if broken else 1
    if v < 3:
        f = heap(s, half, 1.4 * flat, wide, *((22, 8), (12, 6), (6, 4))[step], seed)
        if step == 0:
            clods(s, f, 15 if broken else 11, v * 7 + broken, 0.3 if broken else 0.17)
        return s.build(180)
    f = heap(s, half, 1.4 * 0.5 * flat, wide, *((16, 6), (8, 4), (4, 4))[step], seed)
    g, n = np.random.default_rng(v * 17 + broken), (13, 7, 2)[step]
    every = [(g.uniform(0.42, 0.8), g.uniform(-0.5, 0.5), g.uniform(0.25, 0.5), g.uniform(0, 6.28), g.uniform(-0.9, 0.9), g.uniform(0.3, 0.95)) for _ in range(13)]
    order = sorted(range(13), key=lambda i: -every[i][0])[:n]
    for i in order:
        r, y, z, a, t, q = every[i]
        lie = 0.25 if broken else 1
        x = ((i + 0.5) / 13 * 2 - 1) * half[0]
        deep = min(1, max(0.2, f(x / (half[0] * 2.4) + 0.5, 0.5)[2] / (0.6 * flat)))
        plate(s, (x, y * half[1] * wide * deep, 1.4 * z * (0.4 if broken else 1) * deep), r * (1 if step == 0 else 1.12), (5, 4, 3)[step], a, t * lie, q * lie, v * 40 + i, step, broken and i % 3 == 0)
    return s.build()


def block(s, c, size, turn, seed, edge):
    """A sawn block, its edges melted round when `edge` > 0."""
    g = np.random.default_rng(seed)
    h, m = np.array(size) / 2, np.array(nk.Euler((g.normal(0, 0.008), g.normal(0, 0.008), turn)).to_matrix())
    o = g.uniform(0, 0.25, 2)
    axes = [(0, 1, 2), (1, 2, 0), (2, 0, 1)]
    at = lambda p: np.array(c) + m @ (np.array(p) * (h - 0) + 0)
    k_ = 1 - edge / h
    for a, b, n in axes:
        for e in (1, -1):
            if n == 2 and e < 0:
                continue
            pts, uv = [], []
            for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                q = [0, 0, 0]
                q[a], q[b], q[n] = x * e * k_[a], y * k_[b], e
                pts.append(at(q))
                across, up = (a, b) if b == 2 else (b, a) if a == 2 else (a, b)
                uv.append(SIDE(o[0] + (q[across] + 1) * h[across] * 0.72, (0.94 if n == 2 else 1.05) - (1 - q[up]) * h[up] * (0.6 if n == 2 else 1)))
            s.quad(pts, uv)
    if not edge:
        return
    for a, b, n in axes:
        for x in (1, -1):
            for y in (1, -1):
                q = lambda u, v, w: [u * x if i == a else v * y if i == b else w for i in (0, 1, 2)]
                if (a == 2 and x < 0) or (b == 2 and y < 0):
                    continue
                pts = [at(q(1, k_[b], -k_[n])), at(q(k_[a], 1, -k_[n])), at(q(k_[a], 1, k_[n])), at(q(1, k_[b], k_[n]))]
                uv = [SIDE(u, 1.03 + v) for u, v in ((0, 0), (0, 0.05), (h[n], 0.05), (h[n], 0))]
                s.quad(pts if x * y > 0 else pts[::-1], uv if x * y > 0 else uv[::-1])
    for x in (1, -1):
        for y in (1, -1):
            pts = [at((x, y * k_[1], k_[2])), at((x * k_[0], y, k_[2])), at((x * k_[0], y * k_[1], 1))]
            s.quad(pts if x * y > 0 else pts[::-1], [SIDE(0.5, 1.05), SIDE(0.53, 1.05), SIDE(0.5, 1.07)])


def iceblock(v, step, broken):
    hx, hy, hz = 1.1, 0.7, 0.45
    s, g, h = nk.Soup('ice'), np.random.default_rng(v + 3), hz * 0.94
    if broken:
        for i in range((12, 9, 3)[step]):
            q = np.random.default_rng(v * 31 + i)
            slab(s, (q.uniform(-1, 1) * hx, q.uniform(-1, 1) * hy, q.uniform(0.03, 0.28)), q.uniform(0.24, 0.46) * (1 if step < 2 else 1.5), (6, 5, 4)[step], q.uniform(0.16, 0.34), q.uniform(0, 6), q.normal(0, 0.4), q.normal(0, 0.4), i, FLOE, True)
        return s.build(40)
    spots = [(x, y, 0) for x in (-1, 1) for y in (-1, 1) if v == 0 or x < 0 or y < 0] + ([(-1, -0.14, 1), (1, 0.14, 1)] if v == 0 else [])
    if step == 2 and v == 0:
        block(s, (0, 0, h / 2), (hx * 1.94, hy * 1.92, h), 0, 1, 0)
        spots = spots[4:]
    for i, (x, y, z) in enumerate(spots):
        block(s, (x * hx / 2 + 0.05 * z, y * hy / 2, h * (z + 0.5)), (hx * 0.94, hy * 0.92, h), (g.random() - 0.5) * 0.2, v * 9 + i, 0.02 if step == 0 else 0)
    if step < 2:
        for x, y, z in (((-1, -0.14, 2), (1, 0.14, 2)) if v == 0 else ((-1, 1, 1), (1, -1, 1))):
            f = lambda a, b: (x * hx / 2 + (a - 0.5) * hx * 0.76, y * hy / 2 + (b - 0.5) * hy * 0.74, h * z - 0.012 + 0.07 * (1 - abs(2 * a - 1) ** 3) * (1 - abs(2 * b - 1) ** 3))
            s.sheet(f, 4, 3, lambda a, b: BANK(a * hx + x, 0.52 + b * hy * 0.9))
    return s.build(30)


def icesheet(v, step, broken):
    s, h = nk.Soup('plate'), 7.0
    if broken:
        for i in range((13, 12, 3)[step]):
            q = np.random.default_rng(v * 53 + i)
            n = 4 if step == 2 else 5 + i % 2
            wild = 0.5 if i < 4 else 0.07
            slab(s, (q.uniform(-1, 1) * 5.6, q.uniform(-1, 1) * 5.6, q.uniform(-0.1, 0.02)), q.uniform(1.0, 2.2), n, 0.26, q.uniform(0, 6), q.normal(0, wild), q.normal(0, wild), i, FLOE, i < 4)
        return s.build(30)
    corner = [(-h, -h), (h, -h), (h, h), (-h, h)]
    uv = [(0, 0), (14, 0), (14, 14), (0, 14)]
    uv = uv[v:] + uv[:v]
    s.quad([(*c, 0.3) for c in corner], [PLATE(*u) for u in uv])
    for i in range(4):
        a, b = corner[i], corner[(i + 1) % 4]
        s.quad([(*a, 0), (*b, 0), (*b, 0.3), (*a, 0.3)], [SIDE(x, z) for x, z in ((0, 0.75), (1, 0.75), (1, 1.05), (0, 1.05))])
    return s.build(30)


def main():
    k.reset()
    work = Path(k.argv()[0])
    work.mkdir(parents=True, exist_ok=True)
    kinds = {kind: {f'v{v}{x}': [make(v, step, bool(x)) for step in range(3)] for v in range(n) for x in ('', 'x')} for kind, make, n in (('snowbank', snowbank, 5), ('iceblock', iceblock, 2), ('icesheet', icesheet, 4))}
    every = [o for m in kinds.values() for s in m.values() for o in s]
    print('[steps]', {f'{kind} {v}': [k.tris(o) for o in s] for kind, m in kinds.items() for v, s in m.items()}, flush=True)
    seen, sheet = nk.seen('snowice'), bpy.data.materials.new('snowice')
    for o in every:
        o.data.materials.append(seen)
    for kind, m in kinds.items():
        for step in range(3):
            line, x, y = [], 0, 0
            for i, s in enumerate(m.values()):
                o = s[step]
                w = float(np.ptp(nk.coords(o)[:, 0]))
                o.location = (x + w / 2, (i % 2) * -float(np.ptp(nk.coords(o)[:, 1])) * 1.5, 0)
                x += (w + 0.6) * (i % 2)
                line.append(o)
            bpy.context.view_layer.update()
            nk.look(work / f'{kind}{step}', line, ((0, 14),), (1900, 420), 85, 24, (0.4, 0.43, 0.47), fit_=1.05)
            for o in line:
                o.location = (0, 0, 0)
    for o in every:
        o.data.materials[0] = sheet
    for kind, m in kinds.items():
        k.prop(kind, {v: tuple(s) for v, s in m.items()}, end={'snowbank': 900, 'iceblock': 700, 'icesheet': 2500}[kind])


if __name__ == '__main__':
    main()
