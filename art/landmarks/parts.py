"""Finely modelled ornaments. Nothing here goes into the game as it is: ornaments.py takes the sheets from it, low.py has the shapes that ship. `f` stands at the foot in the middle of the piece: x along the wall, y up, z out of it."""
import math

import bpy
import numpy as np

from lib import IRON, LEAD, GILT, GLASS, M, OAK, TAU, WORLD, Frame, arc


def round_arch(w, spring, n=16):
    """Left foot, up, over the top, right foot."""
    return [(-w / 2, 0), *arc(0, spring, w / 2, 180, 0, n), (w / 2, 0)]


def ogive(w, spring, n=16, sharp=1.0):
    """Pointed arch. `sharp` 1 = both circles have the span as radius."""
    r, m = w * sharp, max(2, n // 2)
    top = math.degrees(math.acos((r - w / 2) / r))
    left, right = arc(r - w / 2, spring, r, 180, 180 - top, m), arc(w / 2 - r, spring, r, top, 0, m)
    return [(-w / 2, 0), *left, *right[1:], (w / 2, 0)]


def ogive_top(w, spring, sharp=1.0):
    r = w * sharp
    return spring + math.sqrt(r * r - (r - w / 2) ** 2)


def horseshoe(w, spring, over=28, n=18, pointed=0.0):
    """Moorish arch: the circle goes on below its middle and the jambs stand in. w is the widest place."""
    r = w / 2
    c = [(x, y + (pointed * r * (1 - abs(x) / r) if y > spring else 0)) for x, y in arc(0, spring, r, 180 + over, -over, n)]
    return [(c[0][0], 0), *c, (c[-1][0], 0)]


def fill(path):
    """The opening under an arch path as a counter-clockwise outline."""
    return list(reversed(path))


def orders(k, f, path, n, step, mat, first=0.0, roll=0.055, deep=None):
    """Archivolts: n rounded steps, each further out and nearer to the viewer."""
    for i in range(n):
        r, d = first + i * step, (deep or step) * (i + 1)
        q, a = roll, step - 2 * roll
        prof = [(r, d - (deep or step)), (r, d - roll * 1.4), (r + 0.012, d - roll * 1.4)] + ([(r + q + q * math.cos(math.radians(g)), d - q + q * math.sin(math.radians(g))) for g in ((180, 135, 90, 45, 0) if k.lod == 0 else (180, 90, 0))]) + [(r + 2 * q, d - 0.02), (r + step, d - 0.02), (r + step, 0)]
        k.mould(f, path, prof, mat, smooth=50)


def cap(k, f, r, h, mat, square=True):
    """Capital: astragal, bell with leaves hinted by a flute, abacus."""
    n = k.n(16, 8)
    k.lathe(f, [(r, 0), (r * 1.22, 0.02 * h / 0.4), (r * 1.22, 0.07 * h / 0.4), (r, 0.09 * h / 0.4), (r * 1.05, h * 0.35), (r * 1.3, h * 0.62), (r * 1.62, h * 0.8)], n, mat, flute=0.1 if k.lod == 0 else 0)
    q = r * 1.62
    if square:
        k.box(f, (-q, q), (h * 0.8, h), (-q, q), mat, bevel=0.012)


def column(k, f, h, r, mat, capital=0.42, base=0.26, entasis=0.92, flute=0.0, square=True):
    k.box(f, (-r * 1.45, r * 1.45), (0, base * 0.4), (-r * 1.45, r * 1.45), mat, bevel=0.01)
    k.lathe(f, [(r * 1.38, base * 0.4), (r * 1.42, base * 0.55), (r * 1.3, base * 0.68), (r * 1.1, base * 0.74), (r * 1.18, base * 0.9), (r, base), (r, base + 0.01), (r * entasis, h - capital)], k.n(20, 8), mat, flute=flute if k.lod == 0 else 0, lid=False)
    cap(k, f.sub(0, h - capital), r * entasis, capital, mat, square)


def dentils(k, f, s0, s1, y, h, out, mat, step=0.24, share=0.55):
    if k.lod:
        return
    n = max(1, round((s1 - s0) / step))
    for i in range(n):
        c = s0 + (s1 - s0) * (i + 0.5) / n
        w = (s1 - s0) / n * share / 2
        k.box(f, (c - w, c + w), (y, y + h), (0, out), mat, bevel=0.0, foot=True)


def brackets(k, f, s0, s1, y, h, out, w, step, mat):
    """Consoles that carry a cornice: an S-curve seen from the side."""
    n = max(1, round((s1 - s0) / step))
    for i in range(n + 1):
        c = s0 + (s1 - s0) * i / n
        side = Frame(f.at(c + w / 2, y, 0), f.z, f.y, -f.x)
        k.prism(side, [(0, 0), (out * 0.28, h * 0.1), (out * 0.42, h * 0.45), (out * 0.92, h * 0.68), (out, h), (0, h)] if k.lod == 0 else [(0, 0), (out * 0.4, h * 0.3), (out, h), (0, h)], (0, w), mat, bevel=0.01)


CORNICE = [(0, 0), (0.06, 0), (0.06, 0.09), (0.12, 0.12), (0.15, 0.2), (0.3, 0.22), (0.3, 0.32), (0.35, 0.34), (0.42, 0.42), (0.42, 0.46), (0, 0.5)]
STRING = [(0, 0), (0.05, 0.02), (0.08, 0.08), (0.08, 0.13), (0.13, 0.15), (0.13, 0.2), (0, 0.27)]


def scaled(profile, k):
    return [(d * k, h * k) for d, h in profile]


def pinnacle(k, f, h, w, mat, crockets=4, turn=0):
    """Gothic pinnacle: square shaft with little gables, a spire with crockets and a finial."""
    g = f.sub(0, 0, 0, turn)
    s = h * 0.42
    k.block(g, w, s, w, mat, bevel=0.015)
    k.block(g.sub(0, s), w * 1.18, w * 0.16, w * 1.18, mat, bevel=0.015)
    for t in (0, 90, 180, 270):
        q = g.sub(0, s * 0.62, 0, t).sub(0, 0, w / 2)
        k.prism(q, [(-w * 0.52, s * 0.3), (w * 0.52, s * 0.3), (0, s * 0.3 + w * 0.95)], (-0.03, w * 0.09), mat, bevel=0.0)
        if k.lod == 0:
            k.prism(q, [(-w * 0.26, -s * 0.42), (w * 0.26, -s * 0.42), (w * 0.26, s * 0.1), (0, s * 0.28), (-w * 0.26, s * 0.1)], (0.0, w * 0.05), mat.dim(0.72), bevel=0.0)
    top = g.sub(0, s + w * 0.16)
    rise = h - s - w * 0.16
    k.block(top, w * 0.84, rise * 0.9, w * 0.84, mat, taper=w * 0.38, bevel=0.0)
    for i in range(crockets if k.lod == 0 else 0):
        t = (i + 0.6) / (crockets + 0.5)
        r = w * 0.42 * (1 - t) * 1.32
        for a in (45, 135, 225, 315):
            leaf(k, top.sub(0, rise * 0.9 * t, 0, a).sub(0, 0, r), w * 0.2, mat)
    finial(k, top.sub(0, rise * 0.86), w * 0.3, mat)


def leaf(k, f, s, mat):
    """Crocket: a bud curling up and out."""
    k.sheet([f.at(-s * 0.35, 0, 0), f.at(s * 0.35, 0, 0), f.at(s * 0.45, s * 0.55, s * 0.75), f.at(-s * 0.45, s * 0.55, s * 0.75), f.at(0, s * 1.05, s * 0.5), f.at(0, s * 0.5, -s * 0.05)], [[0, 1, 2, 3], [3, 2, 4], [1, 5, 4, 2], [5, 0, 3, 4], [1, 0, 5]], mat, smooth=70)


def finial(k, f, r, mat):
    k.lathe(f, [(r * 0.3, 0), (r * 0.8, r * 0.35), (r * 0.3, r * 0.7), (r * 0.3, r * 1.3), (r * 1.15, r * 1.9), (r * 0.9, r * 2.3), (r * 0.2, r * 2.5), (r * 0.42, r * 3.0), (0.004, r * 3.5)], k.n(10, 5), mat, flute=0.25 if k.lod == 0 else 0)


def cross(k, f, h, mat, w=None, t=None):
    w, t = w or h * 0.6, t or h * 0.09
    k.block(f, t, h, t, mat, bevel=0.008)
    k.box(f, (-w / 2, w / 2), (h * 0.62, h * 0.62 + t), (-t / 2, t / 2), mat, bevel=0.008)
    if k.lod == 0:
        for x, y in ((-w / 2, h * 0.62 + t / 2), (w / 2, h * 0.62 + t / 2), (0, h)):
            k.ball(f.sub(x, y), t * 0.95, mat, 8)


def baluster(k, f, h, r, mat):
    k.lathe(f, [(r * 0.8, 0), (r * 0.8, h * 0.08), (r * 0.45, h * 0.12), (r, h * 0.34), (r * 0.8, h * 0.5), (r * 0.38, h * 0.72), (r * 0.42, h * 0.86), (r * 0.8, h * 0.92), (r * 0.8, h)], k.n(10, 5), mat, lid=False)


def balustrade(k, f, s0, s1, h, mat, step=0.3, thick=0.24, post=None):
    """Rail, plinth and turned balusters between s0 and s1; posts at both ends when `post` is a width."""
    e = (post or 0) / 2
    k.box(f, (s0 + e, s1 - e), (0, 0.12), (-thick / 2, thick / 2), mat)
    k.box(f, (s0 + e, s1 - e), (h - 0.14, h), (-thick / 2 - 0.03, thick / 2 + 0.03), mat, bevel=0.02)
    if post:
        for s in (s0, s1):
            k.box(f, (s - e, s + e), (0, h + 0.06), (-e, e), mat, bevel=0.02)
            k.box(f, (s - e - 0.04, s + e + 0.04), (h + 0.02, h + 0.1), (-e - 0.04, e + 0.04), mat, bevel=0.02)
    n = max(1, round((s1 - s0 - 2 * e) / step))
    for i in range(n):
        g = f.sub(s0 + e + (s1 - s0 - 2 * e) * (i + 0.5) / n, 0.12)
        if k.lod == 0:
            baluster(k, g, h - 0.26, step * 0.32, mat)
        else:
            k.block(g, step * 0.45, h - 0.26, step * 0.45, mat, foot=False)


def quatrefoils(k, f, s0, s1, h, mat, step=0.9, thick=0.16):
    """Gothic gallery: a pierced parapet."""
    k.box(f, (s0, s1), (0, 0.14), (-thick * 0.8, thick * 0.8), mat, bevel=0.02)
    k.box(f, (s0, s1), (h - 0.16, h), (-thick * 0.9, thick * 0.9), mat, bevel=0.03)
    n, y = max(1, round((s1 - s0) / step)), (h - 0.02) / 2
    w = (s1 - s0) / n
    r = min(w, h - 0.3) * 0.25
    for i in range(n + 1):
        s = s0 + w * i
        k.box(f, (s - 0.05, s + 0.05), (0.14, h - 0.16), (-thick / 2, thick / 2), mat, foot=False)
    for i in range(n if k.lod == 0 else 0):
        c = s0 + w * (i + 0.5)
        for a in (0, 90, 180, 270):
            x, z = c + r * 0.95 * math.cos(math.radians(a)), y + r * 0.95 * math.sin(math.radians(a))
            for t in (0, 1):
                g = Frame(f.at(0, 0, thick * 0.36), f.x, f.y, f.z) if t == 0 else Frame(f.at(0, 0, -thick * 0.36), -f.x, f.y, -f.z)
                e = 1 if t == 0 else -1
                k.mould(g, [(e * px, py) for px, py in arc(x, z, r, a + 135, a - 135, 8)], [(-0.02, -thick * 0.36), (-0.02, 0.02), (0.05, 0.02), (0.05, -thick * 0.36)] if t == 0 else [(-0.05, -thick * 0.36), (-0.05, 0.02), (0.02, 0.02), (0.02, -thick * 0.36)], mat, ends=False)


def bars(k, f, w, h, nx, ny, t, d, mat):
    for i in range(1, nx):
        k.box(f, (-w / 2 + w * i / nx - t / 2, -w / 2 + w * i / nx + t / 2), (0, h), (d, d + t), mat, bevel=0, foot=False)
    for j in range(1, ny):
        k.box(f, (-w / 2, w / 2), (h * j / ny - t / 2, h * j / ny + t / 2), (d, d + t), mat, bevel=0)


def louvres(k, f, w, h, mat, step=0.24, d=0.02, deep=0.14, path=None):
    """Sloping boards of a bell window, cut to the arch when its path is given."""
    n = max(2, round(h / step))
    for j in range(n):
        y0 = h * j / n
        half = w / 2
        if path:
            half = min(w / 2, max((abs(q[0]) for q in path if q[1] >= y0 + h / n), default=0.0))
        if half < 0.06:
            continue
        k.sheet([f.at(-half, y0, d + deep), f.at(half, y0, d + deep), f.at(half, y0 + h / n * 1.1, d), f.at(-half, y0 + h / n * 1.1, d), f.at(-half, y0 - 0.03, d + deep), f.at(half, y0 - 0.03, d + deep)], [[0, 1, 2, 3], [4, 5, 1, 0]], mat)


def dark(k, f, path, d=0.012, mat=None):
    """The black of an opening, a finger in front of the wall."""
    k.prism(f, fill(path), (d - 0.01, d), mat or M('paint', 0x14110e, 0.35), bevel=0, smooth=1)


def tracery(k, f, w, spring, mat, lights=2, sharp=1.0, d=0.0, t=0.09, glass=True, n=14, seed=1, lost=0.25):
    """Gothic window tracery: mullions with small pointed lights and a foiled circle in the head, lead lattice behind, some of it shot out. Path = the arch it fills."""
    deep = [(-t / 2, d), (-t / 2, d + 0.07), (-t * 0.2, d + 0.13), (t * 0.2, d + 0.13), (t / 2, d + 0.07), (t / 2, d)]
    lw = w / lights
    top = ogive_top(w, spring, sharp)
    cut = spring - lw * 0.15
    m = k.n(n, 6)
    for i in range(1, lights):
        x = -w / 2 + lw * i
        k.mould(f, [(x, 0), (x, cut)], deep, mat)
    for i in range(lights):
        g = f.sub(-w / 2 + lw * (i + 0.5), 0)
        k.mould(g, ogive(lw, cut, m)[1:-1], deep, mat)
        if k.lod == 0:
            for e in (-1, 1):
                k.mould(g, [(e * q[0], q[1]) for q in arc(lw * 0.19, cut + lw * 0.2, lw * 0.21, 250, 70, 6)][::e], [(-0.02, d), (-0.02, d + 0.06), (0.03, d + 0.06), (0.03, d)], mat, ends=False)
    if lights == 2:
        cy, r = cut + (top - cut) * 0.62, w * 0.2
        foil(k, f.sub(0, cy), r, mat, d, t)
    elif lights == 3:
        for x, y, r in ((-w * 0.17, cut + (top - cut) * 0.5, w * 0.13), (w * 0.17, cut + (top - cut) * 0.5, w * 0.13), (0, cut + (top - cut) * 0.77, w * 0.12)):
            foil(k, f.sub(x, y), r, mat, d, t * 0.8)
    if glass:
        leaded(k, f, ogive(w, spring, m, sharp), top, w, d - 0.02, seed, lost)


def foil(k, f, r, mat, d, t, n=4):
    m = k.n(20, 10)
    ring = arc(0, 0, r, 360, 0, m)[:-1]
    k.mould(f, ring, [(-t / 2, d), (-t / 2, d + 0.07), (-t * 0.2, d + 0.13), (t * 0.2, d + 0.13), (t / 2, d + 0.07), (t / 2, d)], mat, closed=True)
    for i in range(n if k.lod == 0 else 0):
        a = 360 * i / n + 45
        c = (r * 0.5 * math.cos(math.radians(a)), r * 0.5 * math.sin(math.radians(a)))
        k.mould(f, arc(c[0], c[1], r * 0.42, a + 130, a - 130, 8), [(-0.02, d), (-0.02, d + 0.06), (0.025, d + 0.06), (0.025, d)], mat, ends=False)


STAIN = (0x26405e, 0x5c2424, 0x3a5236, 0x6b5426, 0x33405a, 0x4a2c44)


def inside(path, x, y):
    n, hit = len(path), False
    for i in range(n):
        (x0, y0), (x1, y1) = path[i], path[(i + 1) % n]
        if (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0) + x0:
            hit = not hit
    return hit


def leaded(k, f, path, top, w, d, seed, lost):
    """Small panes in lead: most of them dirty, some coloured, some gone, over the dark of the inside."""
    dark(k, f, path, d - 0.03)
    if k.lod:
        return
    rnd = np.random.default_rng(seed)
    nx = max(2, round(w / 0.24))
    a = w / nx
    ny = max(2, round(top / (a * 1.4)))
    b = top / ny
    hole = [(rnd.uniform(-w / 2, w / 2), rnd.uniform(top * 0.1, top * 0.9), rnd.uniform(0.25, 0.6) * w) for _ in range(max(1, round(lost * 8)))]
    panes = {}
    for i in range(nx):
        for j in range(ny):
            x, y = -w / 2 + a * (i + 0.5), b * (j + 0.5)
            if not all(inside(path, x + dx * a * 0.46, y + dy * b * 0.46) for dx in (-1, 1) for dy in (-1, 1)):
                continue
            if any(math.hypot(x - hx, y - hy) < hr * rnd.uniform(0.7, 1.1) for hx, hy, hr in hole):
                continue
            edge = i in (0, nx - 1) or j == 0 or rnd.random() < 0.16
            mat = M('zinc', STAIN[rnd.integers(len(STAIN))], 1.1) if edge else GLASS
            t = rnd.uniform(-0.012, 0.012)
            panes.setdefault(mat.name, (mat, []))[1].append([(x - a / 2, y - b / 2, d + t), (x + a / 2, y - b / 2, d - t), (x + a / 2, y + b / 2, d + t), (x - a / 2, y + b / 2, d - t)])
    for mat, list_ in panes.values():
        v, q = [], []
        for p in list_:
            q.append([len(v) + g for g in range(4)])
            v += [f.at(*c) for c in p]
        k.sheet(v, q, mat, smooth=1)
    for i in range(1, nx):
        x = -w / 2 + a * i
        run = [y for y in np.arange(b / 2, top, b) if inside(path, x, y)]
        if run:
            k.box(f, (x - 0.012, x + 0.012), (0, run[-1]), (d, d + 0.022), LEAD.dim(0.5), bevel=0, foot=False)
    for j in range(1, ny, 2):
        y = b * j
        half = max((abs(x) for x in np.arange(-w / 2, w / 2, 0.04) if inside(path, x, y)), default=0)
        if half > 0.05:
            k.box(f, (-half, half), (y - 0.014, y + 0.014), (d, d + 0.03), IRON, bevel=0, foot=False)


def door(k, f, w, h, path=None, mat=None, iron=IRON, d=0.0, open_=0.0):
    """Two leaves of heavy boards with long hinges, studs and a ring. `path` = the arch above it."""
    mat = mat or OAK
    rows = path or [(-w / 2, 0), (-w / 2, h), (w / 2, h), (w / 2, 0)]
    n = max(2, round(w / (0.2 if k.lod == 0 else 0.8)))
    for i in range(n):
        x0, x1 = -w / 2 + w * i / n + 0.006, -w / 2 + w * (i + 1) / n - 0.006
        def head(x):
            ys = [y0 + (y1 - y0) * (x - a) / (b - a) for (a, y0), (b, y1) in zip(rows, rows[1:]) if min(a, b) <= x <= max(a, b) and abs(b - a) > 1e-6]
            return max(ys, default=h)
        k.prism(f, [(x0, 0.03), (x1, 0.03), (x1, head(x1)), (x0, head(x0))], (d, d + 0.055 + 0.008 * (i % 3)), mat, bevel=0.006)
    if k.lod:
        return
    for y in (h * 0.16, h * 0.5, h * 0.8):
        strap = [(-w / 2, y - 0.045), (-w * 0.14, y - 0.03), (-w * 0.09, y - 0.07), (-w * 0.05, y), (-w * 0.09, y + 0.07), (-w * 0.14, y + 0.03), (-w / 2, y + 0.045)]
        for q in (strap, [(-x, v) for x, v in reversed(strap)]):
            k.prism(f, q, (d + 0.06, d + 0.085), iron, bevel=0)
    ring = arc(0.12, h * 0.42, 0.075, 0, 360, 10)[:-1]
    k.tube([f.at(x, y, d + 0.1) for x, y in ring], 0.012, 5, iron, closed=True)


ROMAN = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']


def clock(k, f, r, stone, face=None, time=(5, 42), broken=0.0, seed=3):
    """Tower clock: stone ring, opal glass in an iron frame, roman hours, two hands. `broken` = share of the glass that is shot out."""
    face, n = face or M('stucco', 0xe9e2cf, 1.1), k.n(40, 16)
    circle = lambda q, m=n: arc(0, 0, q, 360, 0, m)[:-1]
    k.mould(f, circle(r), [(-0.02, 0), (-0.02, 0.1), (0.03, 0.16), (r * 0.08, 0.17), (r * 0.1, 0.24), (r * 0.17, 0.26), (r * 0.2, 0.2), (r * 0.2, 0)], stone, closed=True)
    rnd = np.random.default_rng(seed)
    k.prism(f, circle(r)[::-1], (0.0, 0.02), M('paint', 0x17130f, 0.4), bevel=0, smooth=1)
    m, sectors = 12, []
    for i in range(m):
        for a, b in ((0.0, 0.62), (0.62, 1.0)):
            if rnd.random() < broken:
                continue
            g0, g1 = 90 - 360 * i / m, 90 - 360 * (i + 1) / m
            outer, inner = arc(0, 0, r * b, g0, g1, max(1, n // m)), arc(0, 0, r * a, g1, g0, max(1, n // m)) if a else [(0, 0)]
            q = outer + inner
            if rnd.random() < broken * 1.4 and a:
                q = outer[:1] + inner
            sectors.append(q[::-1])
    for q in sectors:
        k.sheet([f.at(x, y, 0.06) for x, y in q], [list(range(len(q)))], face, smooth=1)
    if k.lod == 0:
        for i in range(m):
            t = math.radians(360 * i / m)
            k.beam(f.at(0, 0, 0.065), f.at(math.sin(t) * r, math.cos(t) * r, 0.065), 0.03, 0.02, IRON, up=f.z)
        for q in (r * 0.62, r * 0.93):
            k.tube([f.at(x, y, 0.07) for x, y in circle(q, 36)], 0.016, 4, IRON, closed=True)
        black = M('paint', 0x15120f, 0.4)
        for i, s in enumerate(ROMAN):
            g = f.sub(math.sin(math.radians(30 * i)) * r * 0.78, math.cos(math.radians(30 * i)) * r * 0.78, 0.075).roll(-30 * i)
            h, x, run = r * 0.2, 0.0, []
            for c in s:
                w = {'I': 0.3, 'V': 0.62, 'X': 0.62}[c] * h
                run.append((c, x + w / 2, w))
                x += w
            for c, cx, w in run:
                cx -= x / 2
                lines = {'I': [((0, -0.5), (0, 0.5), 0.13)], 'V': [((-0.32, 0.5), (0, -0.5), 0.14), ((0, -0.5), (0.32, 0.5), 0.07)], 'X': [((-0.32, 0.5), (0.32, -0.5), 0.14), ((-0.32, -0.5), (0.32, 0.5), 0.07)]}[c]
                for p, q, t in lines:
                    k.beam(g.at(cx + p[0] * h * 0.72, p[1] * h, 0), g.at(cx + q[0] * h * 0.72, q[1] * h, 0), t * h, 0.012, black, up=g.z)
        for i in range(60):
            t = math.radians(6 * i)
            a, b = r * (0.9 if i % 5 else 0.87), r * 0.925
            k.beam(f.at(math.sin(t) * a, math.cos(t) * a, 0.075), f.at(math.sin(t) * b, math.cos(t) * b, 0.075), 0.035 if i % 5 else 0.07, 0.01, black, up=f.z)
    hh, mm = time
    for ang, l, w in ((30 * hh + mm / 2, r * 0.5, 0.085 * r), (6 * mm, r * 0.82, 0.055 * r)):
        g = f.sub(0, 0, 0.11 if l < r * 0.6 else 0.14).roll(-ang)
        k.prism(g, [(-w * 0.35, -l * 0.22), (w * 0.35, -l * 0.22), (w * 0.4, l * 0.55), (w, l * 0.72), (0, l), (-w, l * 0.72), (-w * 0.4, l * 0.55)], (0, 0.022), M('paint', 0x15120f, 0.45), bevel=0)
    k.lathe(Frame(f.at(0, 0, 0.1), f.x, f.z, -f.y), [(r * 0.06, 0), (r * 0.06, 0.07), (r * 0.02, 0.1)], k.n(12, 6), GILT)


def bell(k, f, r, mat, yoke=True):
    """Hangs below the frame's origin."""
    k.lathe(f, [(r * 0.98, -r * 1.75), (r, -r * 1.68), (r * 0.8, -r * 1.3), (r * 0.62, -r * 0.8), (r * 0.55, -r * 0.35), (r * 0.45, -r * 0.16), (r * 0.12, -r * 0.06), (0.01, -r * 0.05)], k.n(20, 10), mat, smooth=60, lid=False)
    k.ball(f.sub(0, -r * 1.72), r * 0.16, mat.dim(0.6), 8)
    if yoke:
        k.box(f, (-r * 1.15, r * 1.15), (-0.02, r * 0.3), (-r * 0.17, r * 0.17), OAK, bevel=0.02)


def text(k, f, s, h, mat, deep=0.05, space=1.0):
    """Raised letters centred on the frame's origin, h metres high."""
    cu = bpy.data.curves.new('t', 'FONT')
    cu.body, cu.size, cu.align_x, cu.resolution_u, cu.space_character, cu.extrude = s, h * 1.38, 'CENTER', 2 if k.lod == 0 else 0, space, deep / 2
    ob = bpy.data.objects.new('t', cu)
    bpy.context.scene.collection.objects.link(ob)
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    k.sheet([f.at(v.co.x, v.co.y, v.co.z + deep / 2) for v in me.vertices], [list(p.vertices) for p in me.polygons], mat, smooth=20)
    bpy.data.objects.remove(ob)


def railing(k, pts, h, mat=IRON, posts=1.4, mid=1, r=0.022):
    """Iron or timber rail along points of the game frame."""
    for a, b in zip(pts, pts[1:]):
        a, b = np.array(a, float), np.array(b, float)
        n = max(1, round(float(np.linalg.norm(b - a)) / posts))
        for i in range(n + 1):
            p = a + (b - a) * i / n
            k.beam(p, p + np.array((0, h, 0)), r * 2, r * 2, mat, up=(1, 0, 0))
        for j in range(1, mid + 2):
            y = np.array((0, h * j / (mid + 1), 0))
            k.beam(a + y, b + y, r * 2, r * 2, mat)


def stairs(k, a, b, w, mat, side, rail=True, tread=0.24):
    """Open flight from a to b (game frame), `side` = unit vector across it."""
    a, b, q = np.array(a, float), np.array(b, float), np.array(side, float)
    n = max(2, round(abs(b[1] - a[1]) / tread)) if k.lod == 0 else 4
    for e in (-1, 1):
        k.beam(a + q * e * w / 2, b + q * e * w / 2, 0.07, 0.26, mat)
        if rail:
            railing(k, [a + q * e * w / 2, b + q * e * w / 2], 1.0, mat, 1.8)
    x = (b - a) * np.array((1, 0, 1))
    x /= max(1e-6, np.linalg.norm(x))
    for i in range(n + 1):
        p = a + (b - a) * i / n
        f = Frame(p, x, (0, 1, 0), np.cross(x, (0, 1, 0)))
        k.box(f, (-0.14, 0.14), (0.02, 0.07), (-w / 2, w / 2), mat, bevel=0)


def rose(k, f, r, mat, spokes=12, seed=4):
    """Rose window: ring, hub, round-headed lights between the spokes and a wreath of foils."""
    ring = lambda q, n=48: arc(0, 0, q, 360, 0, n)[:-1]
    leaded(k, f.sub(0, -r), [(x, y + r) for x, y in ring(r)], 2 * r, 2 * r, 0.02, seed, 0.35)
    bar = [(-0.05, 0.03), (-0.05, 0.1), (-0.02, 0.17), (0.02, 0.17), (0.05, 0.1), (0.05, 0.03)]
    k.mould(f, ring(r * 0.95), [(-0.05 * r, 0), (-0.05 * r, 0.12), (0.0, 0.2), (0.05 * r, 0.24), (0.05 * r, 0)], mat, closed=True)
    foil(k, f, r * 0.2, mat, 0.04, 0.09, 6)
    for i in range(spokes):
        a = math.radians(360 * i / spokes)
        k.mould(f, [(math.cos(a) * r * 0.22, math.sin(a) * r * 0.22), (math.cos(a) * r * 0.6, math.sin(a) * r * 0.6)], bar, mat)
        b = a + math.pi / spokes
        c, q = (math.cos(b) * r * 0.62, math.sin(b) * r * 0.62), r * 0.62 * math.sin(math.pi / spokes)
        d = math.degrees(b)
        k.mould(f, arc(c[0], c[1], q, d + 95, d - 95, 10), bar, mat)
        foil(k, f.sub(math.cos(a) * r * 0.81, math.sin(a) * r * 0.81), r * 0.095, mat, 0.03, 0.06, 3)


def sash(k, f, path, w, h, mat, frame, seed, nx=2, ny=4, lost=0.3):
    """Timber window with panes: some whole, some gone."""
    dark(k, f, path, 0.01)
    rnd = np.random.default_rng(seed)
    k.mould(f, path, [(-0.09, 0), (-0.09, 0.05), (0.02, 0.06), (0.02, 0)], frame)
    k.box(f, (-w / 2, w / 2), (0, 0.1), (0, 0.06), frame, bevel=0.01)
    k.box(f, (-0.05, 0.05), (0, h - 0.03), (0, 0.075), frame, bevel=0.01)
    m = nx * 2
    for j in range(1, ny):
        k.box(f, (-w / 2, w / 2), (h * j / ny - 0.025, h * j / ny + 0.025), (0, 0.055), frame, bevel=0.006, foot=False)
    for i in range(m):
        x = -w / 2 + w * i / m
        if i:
            k.box(f, (x - 0.018, x + 0.018), (0, h - 0.05), (0, 0.05), frame, bevel=0.004, foot=False)
    for i in range(m):
        for j in range(ny):
            x0, x1, y0, y1 = -w / 2 + w * i / m, -w / 2 + w * (i + 1) / m, h * j / ny, h * (j + 1) / ny
            if rnd.random() < lost:
                if rnd.random() < 0.6:
                    k.sheet([f.at(x0, y0, 0.03), f.at(x1, y0, 0.03), f.at(x1, y0 + (y1 - y0) * rnd.uniform(0.2, 0.7), 0.03), f.at(x0, y0 + (y1 - y0) * rnd.uniform(0.0, 0.5), 0.03)], [[0, 1, 2, 3]], GLASS, smooth=1)
                continue
            t = rnd.uniform(-0.008, 0.008)
            pane = [(x0, y0, 0.03 + t), (x1, y0, 0.03 - t), (x1, y1, 0.03 + t), (x0, y1, 0.03 - t)]
            if all(inside(path, x * 0.96, y * 0.985 + 0.01) for x, y, _ in pane):
                k.sheet([f.at(*p) for p in pane], [[0, 1, 2, 3]], GLASS, smooth=1)


TILE_WHITE, TILE_GREEN, TILE_BLUE, TILE_OCHRE, GROUT = M('zinc', 0xefe6d0, 3.6), M('zinc', 0x2f7d62, 3.0), M('zinc', 0x2c5a94, 3.0), M('zinc', 0xc98a3a, 3.0), M('paint', 0x2a2620, 0.5)


def octagram(r, turn=0.0, inner=0.765):
    """Eight-pointed star, counter-clockwise."""
    return [((r if i % 2 == 0 else r * inner) * math.cos(math.radians(22.5 * i + turn)), (r if i % 2 == 0 else r * inner) * math.sin(math.radians(22.5 * i + turn))) for i in range(16)]


def zellige(k, f, a, b, h, mat):
    """Band of cut tiles: stars and crosses between two borders."""
    k.prism(f, [(a, 0), (b, 0), (b, h), (a, h)], (-0.02, 0.0), GROUT, bevel=0)
    e = 0.05
    for y0, y1, m in ((0.0, e, mat), (h - e, h, mat), (e + 0.008, e + 0.04, TILE_BLUE), (h - e - 0.04, h - e - 0.008, TILE_BLUE)):
        k.box(f, (a, b), (y0, y1), (-0.02, 0.05 if m is mat else 0.012), m, bevel=0.004)
    c = 0.25
    rows = round((h - 2 * e - 0.09) / c)
    y0 = h / 2 - rows * c / 2
    for i in range(round((b - a) / c)):
        for j in range(rows):
            g = f.sub(a + c * (i + 0.5), y0 + c * (j + 0.5))
            k.prism(g, octagram(c * 0.5), (0, 0.014), (TILE_GREEN, TILE_BLUE)[(i + j) % 2], bevel=0.003)
            k.prism(g, octagram(c * 0.33), (0.014, 0.018), TILE_WHITE, bevel=0.002)
            k.prism(g, octagram(c * 0.2, 22.5), (0.018, 0.022), TILE_OCHRE, bevel=0.002)
            q = c * 0.13
            k.prism(g.sub(c / 2, c / 2), [(q * 1.5, 0), (q * 0.4, q * 0.4), (0, q * 1.5), (-q * 0.4, q * 0.4), (-q * 1.5, 0), (-q * 0.4, -q * 0.4), (0, -q * 1.5), (q * 0.4, -q * 0.4)], (0, 0.014), TILE_WHITE, bevel=0.002)


def knot(k, f, a, b, h, mat):
    """Carved band of two plaited ribbons."""
    k.box(f, (a, b), (0, h * 0.14), (-0.05, 0.05), mat, bevel=0.012)
    k.box(f, (a, b), (h * 0.86, h), (-0.05, 0.05), mat, bevel=0.012)
    step = 3.75 / 12
    ribbon = [(-0.026, -0.02), (-0.026, 0.022), (-0.008, 0.034), (0.008, 0.034), (0.026, 0.022), (0.026, -0.02)]
    n = round((b - a) / step)
    for e in (-1, 1):
        k.mould(f, [(a + step * t / 8, h / 2 + e * h * 0.26 * math.sin(math.pi * t / 8)) for t in range(n * 8 + 1)], ribbon, mat, ends=False)
    for i in range(n):
        k.prism(f.sub(a + step * (i + 0.5), h / 2), octagram(0.05), (0, 0.03), mat, bevel=0.006)


def sebka(k, f, w, h, mat, a=0.5, b=0.72):
    """Net of leaf-shaped meshes, as on the minarets of the Maghreb."""
    bar = [(-0.055, -0.1), (-0.055, 0.0), (-0.02, 0.05), (0.02, 0.05), (0.055, 0.0), (0.055, -0.1)]
    n = 10
    for e in (-1, 1):
        for i in range(-1, round(w / a) + 2):
            path = []
            for t in range(round(h / b * n) + 1):
                s = math.sin(2 * math.pi * t / n)
                path.append((-w / 2 + i * a + e * a / 2 * math.copysign(abs(s) ** 0.55, s) * 0.98, h * t / round(h / b * n)))
            run = [p for p in path if -w / 2 - 0.02 <= p[0] <= w / 2 + 0.02]
            if len(run) == len(path):
                k.mould(f, path, bar, mat, smooth=60)
    for x0, x1, y0, y1 in ((-w / 2, -w / 2 + 0.09, 0, h), (w / 2 - 0.09, w / 2, 0, h), (-w / 2, w / 2, 0, 0.09), (-w / 2, w / 2, h - 0.09, h)):
        k.box(f, (x0, x1), (y0, y1), (-0.1, 0.09), mat, bevel=0.015)


def lattice(k, f, x0, x1, y0, y1, mat, step=0.1, d=0.03):
    """Turned wooden screen in front of a dark room."""
    nx, ny = round((x1 - x0) / step), round((y1 - y0) / step)
    k.prism(f, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], (d - 0.05, d - 0.04), M('paint', 0x14110e, 0.35), bevel=0, smooth=1)
    for i in range(nx + 1):
        x = x0 + (x1 - x0) * i / nx
        k.box(f, (x - 0.011, x + 0.011), (y0, y1), (d, d + 0.022), mat, bevel=0.004)
    for j in range(ny + 1):
        y = y0 + (y1 - y0) * j / ny
        k.box(f, (x0, x1), (y - 0.011, y + 0.011), (d, d + 0.022), mat, bevel=0.004)
        for i in range(nx + 1):
            k.prism(f.sub(x0 + (x1 - x0) * i / nx, y), arc(0, 0, 0.027, 0, 360, 8)[:-1], (d, d + 0.036), mat, bevel=0.006)


def multifoil(w, spring, lobes=7, n=6):
    """Path of an arch made of small lobes."""
    r, pts = w / 2, []
    q = math.pi / lobes
    meet = 90 + math.degrees(q / 2 - math.acos(1 / 1.12))
    for i in range(lobes):
        a = math.pi - q * (i + 0.5)
        c, s = (math.cos(a) * r * 0.9, spring + math.sin(a) * r * 0.9), r * 0.9 * math.sin(q / 2) * 1.12
        d = math.degrees(a)
        pts += arc(c[0], c[1], s, d + meet, d - meet, n)[1 if i == 0 else 0:-1]
    return [(-w / 2 * 0.98, 0), (-w / 2 * 0.98, spring), *pts, (w / 2 * 0.98, spring), (w / 2 * 0.98, 0)]


def lobed(k, f, w, h, mat, wood):
    """Blind window: lobed arch on two small columns in a square frame, a wooden screen in it."""
    o = w * 0.62
    spring = h * 0.58
    path = multifoil(o, spring)
    dark(k, f, path, -0.08)
    lattice(k, f, -o / 2, o / 2, 0.0, spring * 0.98, wood, 0.09, -0.05)
    outer = [(-w / 2, 0), (-w / 2, h), (w / 2, h), (w / 2, 0)]
    k.prism(f, [*outer[::-1][:2], *outer[::-1][2:], *path], (-0.1, 0.0), mat, bevel=0.0)
    k.mould(f, path, [(0.0, -0.1), (0.0, 0.03), (0.05, 0.035), (0.05, 0.0)], mat, ends=False)
    k.mould(f, [(-w / 2 + 0.05, 0), (-w / 2 + 0.05, h - 0.05), (w / 2 - 0.05, h - 0.05), (w / 2 - 0.05, 0)], [(-0.05, 0), (-0.05, 0.05), (0.05, 0.05), (0.05, 0)], mat)
    for e in (-1, 1):
        column(k, f.sub(e * (o / 2 + 0.045), 0, 0.02), spring, 0.045, mat, capital=0.2, base=0.12)
        k.prism(f.sub(e * w * 0.33, h * 0.88), octagram(0.1), (0, 0.035), TILE_GREEN, bevel=0.01)


def star_door(k, f, w, h, wood, iron=IRON):
    """Two leaves with star strapwork, studs and rings."""
    k.box(f, (-w / 2, w / 2), (0, h), (-0.06, 0), wood.dim(0.7), bevel=0)
    c = w / 4
    for i in range(4):
        for j in range(round(h / c)):
            g = f.sub(-w / 2 + c * (i + 0.5), h / round(h / c) * (j + 0.5))
            p = [(c * 0.5 * math.cos(math.radians(45 * t + 22.5)), c * 0.5 * math.sin(math.radians(45 * t + 22.5))) for t in range(8)]
            for t in range(8):
                a, b = p[t], p[(t + 3) % 8]
                k.beam(g.at(*a, 0.01), g.at(*b, 0.01), c * 0.055, 0.03, wood, up=g.z)
            k.lathe(Frame(g.o, g.x, g.z, -g.y), [(0.035, 0), (0.035, 0.03), (0.02, 0.05), (0.0, 0.055)], 10, iron)
    for x0, x1, y0, y1 in ((-w / 2, -w / 2 + 0.08, 0, h), (w / 2 - 0.08, w / 2, 0, h), (-0.07, -0.006, 0, h), (0.006, 0.07, 0, h), (-w / 2, w / 2, 0, 0.12), (-w / 2, w / 2, h * 0.5, h * 0.5 + 0.09), (-w / 2, w / 2, h - 0.09, h)):
        k.box(f, (x0, x1), (y0, y1), (0, 0.045), wood, bevel=0.01)
    for e in (-1, 1):
        k.tube([f.at(e * w * 0.17 + x, h * 0.42 + y, 0.06) for x, y in arc(0, 0, 0.08, 0, 360, 14)[:-1]], 0.012, 6, iron, closed=True)
