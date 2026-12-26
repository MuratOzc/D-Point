"""The shapes of the ornaments that ship: outlines only, the fine work is in the sheets (tiles.py). `f` stands at the foot in the middle of the piece: x along the wall, y up, z out of it."""
import math

import numpy as np

from lib import COPPER, GILT, IRON, M, Frame, arc, unit
from parts import fill, horseshoe, ogive, round_arch
from tiles import strip, tile

STONE, DARK = M('trim', slot='trim'), M('trim', slot='trim', k=0.72)


def glazed(k, f, name, path, d=0.02, box=None, slot='trim', tint=1.0):
    """A picture of the sheet cut to an arch path."""
    sheet, rect = tile(name)
    xs, ys = [p[0] for p in path], [p[1] for p in path]
    k.tile(f, fill(path), rect, box or (min(xs), min(ys), max(xs) - min(xs), max(ys) - min(ys)), d, M(sheet, slot=slot, k=tint))


def band(k, f, s0, s1, y, name, d, h=None, slot='trim', out=0.0, high=1.0, tint=1.0):
    """A strip of the sheet along a wall; `h` = metres high, `out` = how far its upper edge leans out."""
    sheet, v, vh, long, tall = strip(name)
    h = h or tall
    long *= h / tall
    pts = [f.at(s0, y, d), f.at(s1, y, d), f.at(s1, y + h * high, d + out), f.at(s0, y + h * high, d + out)]
    k._add(pts, [[0, 1, 2, 3]], M(sheet, slot=slot, k=tint), [(s0 / long, v), (s1 / long, v), (s1 / long, v + vh * high), (s0 / long, v + vh * high)], 1)


def surround(k, f, path, out=0.14, wide=0.2, mat=STONE, foot=False, slope=0.04):
    """The moulded frame round an opening: reveal and a face that falls back to the wall."""
    k.mould(f, path, [(0, 0), (slope, out), (wide, out * 0.3)], mat, ends=foot and k.lod == 0, smooth=50)


def window(k, f, s, y, w, h, name='round', kind='round', out=0.14, wide=0.2, sill=True, segs=(6, 3, 2), box=None, tint=1.0, d=0.02):
    g, n = f.sub(s, y), k.n(*segs)
    path = {'round': lambda: round_arch(w, h - w / 2, n), 'gothic': lambda: ogive(w, h - w * 0.866, n), 'square': lambda: [(-w / 2, 0), (-w / 2, h), (w / 2, h), (w / 2, 0)]}[kind]()
    glazed(k, g, name, path, d, box, tint=tint)
    if k.lod < 2:
        surround(k, g, path, out, wide)
        if sill:
            e = w / 2 + wide + 0.06
            k.box(g, (-e, e), (-0.2, 0), (0, out + 0.1), STONE)


def column(k, f, h, r, mat=STONE, capital=0.34, base=0.24, sides=(8, 6, 4)):
    k.box(f, (-r * 1.4, r * 1.4), (0, base), (-r * 1.4, r * 1.4), mat, taper=r * 0.35, foot=False)
    k.lathe(f, [(r, base), (r * 0.9, h - capital)], k.n(*sides), mat, lid=False, smooth=70)
    q = r * 1.6
    k.box(f.sub(0, h).roll(180), (-q, q), (0, capital), (-q, q), mat, taper=q - r * 0.9)


def corner(k, a, y0, y1, w, out, mat, piece):
    """An L-shaped strip round the corner at the right end of wall a."""
    n = a.length
    with k.piece(piece, a.at(n - w / 2, (y0 + y1) / 2, -0.2)):
        q = [(0, -w), (out, -w), (out, out), (-w, out), (-w, 0), (0, 0)]
        k._solid(a.plan(n, 0), [(*p, y) for y in (y1, y0) for p in q], [list(range(6)), list(range(11, 5, -1))] + [[i, 6 + i, 7 + i, i + 1] for i in range(4)], mat, None)


def around(k, frames, y, profile, mat, piece, on=0.1):
    """A cornice round a tower, one piece for each half wall."""
    profile = profile if k.lod == 0 else [profile[0], max(profile, key=lambda p: p[0] + p[1] * 0.01), profile[-1]]
    for f in frames:
        m = f.length / 2
        for s0, s1, ends in ((0, m, ('mitre', 'flat')), (m, f.length, ('flat', 'mitre'))):
            with k.piece(piece, f.at((s0 + s1) / 2, y + on, -0.2)):
                k.cornice(f, s0, s1, y, profile, mat, ends)


STRING = [(0.02, 0), (0.12, 0.12), (0.12, 0.2), (0, 0.28)]
CROWN = [(0.04, 0), (0.1, 0.12), (0.3, 0.26), (0.36, 0.46), (0, 0.56)]


def scaled(profile, k):
    return [(d * k, h * k) for d, h in profile]


def spike(k, f, r, h, mat, sides=(8, 6, 4), knob=0.0, tint=None):
    """A slim cone, with a ball on it when `knob` is a radius."""
    k.lathe(f, [(r, 0), (0.0, h)], k.n(*sides), mat, lid=False, smooth=60)
    if knob and k.lod < 2:
        k.lathe(f.sub(0, h * 0.86), [(0, -knob), (knob, 0), (0, knob)], k.n(6, 4), tint or GILT, lid=False, smooth=80)


def pinnacle(k, f, h, w, mat=STONE, crockets=3, corbel=0.0):
    """Square shaft, collar and a spire; buds on its edges near by. `corbel` = height of the wedge it grows out of."""
    s = h * 0.42
    if corbel:
        k.lathe(f.sub(0, -corbel, 0, 45), [(w * 0.1, 0), (w * 0.7071, corbel)], 4, mat, lid=False, smooth=20)
    k.block(f, w, s, w, mat, foot=False)
    if k.lod < 2:
        k.block(f.sub(0, s), w * 1.22, w * 0.2, w * 1.22, mat)
    rise = h - s - w * 0.2
    top = f.sub(0, s + w * 0.2)
    k.lathe(top.sub(0, 0, 0, 45), [(w * 0.62, 0), (0.0, rise)], 4, mat, lid=False, smooth=20)
    if k.lod == 0:
        for i in range(crockets):
            t = (i + 0.7) / (crockets + 0.8)
            for a in (45, 135, 225, 315):
                bud(k, top.sub(0, rise * t, 0, a).sub(0, 0, w * 0.6 * (1 - t)), w * 0.24, mat)
        k.lathe(top.sub(0, rise * 0.93), [(0, -w * 0.05), (w * 0.17, w * 0.1), (0, w * 0.3)], 4, mat, lid=False)


def bud(k, f, s, mat):
    k.sheet([f.at(-s * 0.3, 0, 0), f.at(s * 0.3, 0, 0), f.at(0, s * 0.9, s * 0.75), f.at(0, s * 0.7, -s * 0.05)], [[0, 1, 2], [1, 3, 2], [3, 0, 2]], mat, smooth=60)


def cross(k, f, h, mat, w=None, t=None):
    w, t = w or h * 0.6, t or h * 0.09
    k.block(f, t, h, t, mat, foot=False)
    k.box(f, (-w / 2, w / 2), (h * 0.62, h * 0.62 + t), (-t / 2, t / 2), mat)


def brackets(k, f, s0, s1, y, h, out, w, step, mat=STONE):
    """Wedges that carry a cornice."""
    n = max(1, round((s1 - s0) / step))
    for i in range(n if k.lod == 0 else 0):
        c = s0 + (s1 - s0) * (i + 0.5) / n
        k.sheet([f.at(c - w / 2, y, 0), f.at(c + w / 2, y, 0), f.at(c + w / 2, y + h, out), f.at(c - w / 2, y + h, out), f.at(c - w / 2, y + h, 0), f.at(c + w / 2, y + h, 0)], [[0, 1, 2, 3], [0, 3, 4], [1, 5, 2]], mat, smooth=10)


def brace(k, f, s0, s1, y0, y1, mat, t=0.2, d=0.1, both=True):
    """A crossed pair of timbers on a wall."""
    for i, (a, b) in enumerate((((s0, y0), (s1, y1)), ((s0, y1), (s1, y0)))[:2 if both else 1]):
        n = (-(b[1] - a[1]), b[0] - a[0])
        q = t / 2 / math.hypot(*n)
        n = (n[0] * q, n[1] * q)
        p = [(a[0] - n[0], a[1] - n[1]), (b[0] - n[0], b[1] - n[1]), (b[0] + n[0], b[1] + n[1]), (a[0] + n[0], a[1] + n[1])]
        if (p[1][0] - p[0][0]) * (p[2][1] - p[1][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[1][0]) < 0:
            p.reverse()
        k.prism(f, p, (0, d + 0.015 * i), mat)


def bar(k, a, b, t, mat, w=None):
    """A square timber or steel bar without ends."""
    a, b = np.array(a, float), np.array(b, float)
    x = unit(b - a)
    z = unit(np.cross(x, (0, 1, 0))) if abs(x[1]) < 0.98 else np.array((0, 0, 1.0))
    y, h, v = np.cross(z, x), t / 2, (w or t) / 2
    c = [p + y * i * h + z * j * v for p in (a, b) for i, j in ((-1, -1), (-1, 1), (1, 1), (1, -1))]
    k._add(c, [[4 + i, 4 + (i + 1) % 4, (i + 1) % 4, i] for i in range(4)], mat, None, 20, 0, (x, y, z))


def wheel(k, f, r, mat, spokes=8, rim=0.2, wide=0.26, sides=(20, 12, 8)):
    """Turns about the z axis of its frame: a grooved rim, a hub and spokes."""
    n = k.n(*sides)
    axis = Frame(f.at(0, 0, -wide / 2), f.x, f.z, -f.y)
    k.lathe(axis, [(r - rim, 0), (r, 0), (r - rim * 0.45, wide / 2), (r, wide), (r - rim, wide), (r - rim, 0)] if k.lod == 0 else [(r - rim, 0), (r, 0), (r, wide), (r - rim, wide), (r - rim, 0)], n, mat, lid=False, smooth=30)
    if k.lod < 2:
        k.lathe(axis, [(0, -wide * 0.7), (r * 0.12, -wide * 0.7), (r * 0.12, wide * 1.7), (0, wide * 1.7)], k.n(8, 6, 4), mat, lid=False, smooth=30)
    for i in range(spokes if k.lod < 2 else spokes // 2):
        t = 2 * math.pi * i / (spokes if k.lod < 2 else spokes // 2)
        e = 0.3 * wide * (1 if i % 2 else -1)
        bar(k, f.at(0, 0, e), f.at(math.cos(t) * (r - rim), math.sin(t) * (r - rim), 0), 0.1, mat)


def rail(k, pts, h, mat, posts=1.8, t=0.06):
    """Hand rail, knee rail and posts along points of the game frame."""
    if k.lod == 2:
        return
    for a, b in zip(pts, pts[1:]):
        a, b = np.array(a, float), np.array(b, float)
        n = max(1, round(float(np.linalg.norm(b - a)) / posts))
        for y in (h, h * 0.5)[:2 - k.lod]:
            bar(k, a + (0, y, 0), b + (0, y, 0), t, mat)
        for i in range(n + 1) if k.lod == 0 else ():
            p = a + (b - a) * i / n
            bar(k, p, p + (0, h, 0), t, mat)


def flight(k, a, b, w, side, mat, step=0.3):
    """Open stairs from a to b; `side` = unit vector across them. Rails on both sides."""
    a, b, q = np.array(a, float), np.array(b, float), np.array(side, float)
    for e in (-1, 1):
        bar(k, a + q * e * w / 2, b + q * e * w / 2, 0.26, mat, 0.07)
        rail(k, [a + q * e * w / 2, b + q * e * w / 2], 1.0, mat, 2.4)
    n = round(abs(b[1] - a[1]) / step)
    for i in range(1, n) if k.lod == 0 else ():
        p = a + (b - a) * i / n
        x = unit((b - a) * (1, 0, 1)) * 0.14
        u = q * w / 2
        k.sheet([p - x - u, p + x - u, p + x + u, p - x + u], [[0, 1, 2, 3]], mat, both=True)


def climb(k, f, a, b, d, w, mat, n=4):
    """Solid parts of a flight that starts on the ground: a and b = (s, y) with a on the left, d = its middle, w = its width."""
    at = lambda t: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
    rows = [(at(i / n), at((i + 1) / n)) for i in range(n)]
    k.solids(f, [((p[0], q[0]), (p[1] - 0.2 if i else 0, q[1] + 0.1), (d - w / 2, d + w / 2)) for i, (p, q) in enumerate(rows)], mat, [p[0] for p, _ in rows[1:]])


STUCCO = M('stucco', slot='wall')


def panel(k, f, s, y, w, h, name, slot='wall', d=0.03, out=0.1, wide=0.12, box=None):
    """A rectangle of the desert sheet in a raised frame."""
    g = f.sub(s, y)
    path = [(-w / 2, 0), (-w / 2, h), (w / 2, h), (w / 2, 0)]
    glazed(k, g, name, path, d, box, slot)
    if k.lod < 2 and wide:
        surround(k, g, [(-w / 2, 0), (-w / 2, h), (w / 2, h), (w / 2, 0), (-w / 2, 0)], out, wide, STUCCO, slope=0.02)


def merlons(k, f, s0, s1, y, h, w, thick, mat=STUCCO, step=None, point=False):
    """Stepped battlement teeth, or plain ones that end in a point."""
    n = max(1, round((s1 - s0) / (step or w * 1.35)))
    c = (s1 - s0) / n
    for i in range(n):
        g = f.sub(s0 + c * (i + 0.5), y)
        a, b, t = w / 2, w * 0.3, w * 0.12
        if k.lod == 2:
            k.sheet([g.at(x, v) for x, v in ((-a, 0), (a, 0), (t, h), (-t, h))], [[0, 1, 2, 3]], mat, both=True)
            continue
        if point:
            k.prism(g, [(-a, 0), (a, 0), (a, h * 0.5), (0, h), (-a, h * 0.5)], (-thick / 2, thick / 2), mat, smooth=10)
            continue
        poly = [(-a, 0), (a, 0), (a, h * 0.36), (b, h * 0.36), (b, h * 0.7), (t, h * 0.7), (t, h), (-t, h), (-t, h * 0.7), (-b, h * 0.7), (-b, h * 0.36), (-a, h * 0.36)]
        k.prism(g, poly, (-thick / 2, thick / 2), mat, smooth=10)


def jamur(k, f, r, mat=GILT):
    """Rod with three balls and a crescent."""
    rows = [(0.05 * r, 0)]
    y = 0.6 * r
    for q in (1.0, 0.72, 0.5):
        rows += [(0.05 * r, y), (q * r * 0.7, y + q * r * 0.4), (q * r * 0.7, y + q * r * 0.95), (0.05 * r, y + q * r * 1.35)] if k.lod == 0 else [(0.05 * r, y), (q * r * 0.75, y + q * r * 0.68), (0.05 * r, y + q * r * 1.35)]
        y += q * r * 1.55
    if k.lod == 2:
        rows = [(0.3 * r, 0), (0.0, y)]
    k.lathe(f, rows + ([(0.0, y + r * 0.5)] if k.lod < 2 else []), k.n(8, 6, 4), mat, lid=False, smooth=60)
    if k.lod == 0:
        ring = arc(0, y + r * 0.95, r * 0.5, 130, 410, 8)
        for a, b in zip(ring, ring[1:]):
            bar(k, f.at(*a, 0), f.at(*b, 0), 0.12 * r, mat)


def horseshoe_frame(k, f, w, spring, out, wide, n, mat=STUCCO, over=22, point=0.12):
    """The reveal and moulding of a Moorish arch round an opening that is w wide."""
    path = horseshoe(w, spring, over, n, point)
    k.mould(f, path, [(0, 0), (0.05, out), (wide, out), (wide + 0.02, out * 0.3)] if k.lod == 0 else [(0, 0), (0.05, out), (wide, out * 0.3)], mat, ends=False, smooth=50)
    return path


UP = ((1, 0, 0), (0, 1, 0), (0, 0, 1))
STEEL, PALE, PANE = M('zinc', 0x7c868b, 0.8), M('zinc', 0xb9bcb4, 0.9), M('zinc', 0x46535d, 0.7)


def weathercock(k, g):
    k.lathe(g, [(0.22, 0), (0.34, 0.3), (0.1, 0.6), (0.05, 1.0)], k.n(6, 4), COPPER, lid=False)
    k.lathe(g.sub(0, 1.1), [(0, -0.2), (0.2, 0), (0, 0.2)], k.n(6, 4), GILT, lid=False, smooth=80)
    bar(k, g.at(0, 0.9), g.at(0, 2.7), 0.05, IRON)
    if k.lod < 2:
        bar(k, g.at(-0.5, 1.7), g.at(0.5, 1.7), 0.05, IRON)
        q = g.sub(0, 2.2, 0, 35)
        k.prism(q, [(0.62, 0.42), (0.5, 0.5), (0.42, 0.62), (0.3, 0.55), (0.24, 0.28), (-0.12, 0.2), (-0.3, 0.55), (-0.62, 0.62), (-0.55, 0.2), (-0.3, -0.06), (0.05, -0.12), (0.3, 0.02), (0.44, 0.32)], (-0.02, 0.02), GILT)


def monitor(k, x0, x1, n, ridge, w, h, side, cap, over=0.25, rise=0.4, posts=None, z=0.0):
    """A raised vent along a ridge that runs in x, in n pieces; louvres on both sides, a small gable roof."""
    c = (x1 - x0) / n
    for i in range(n):
        a, b = x0 + c * i, x0 + c * (i + 1)
        with k.piece('monitor', ((a + b) / 2, ridge - 0.25, z + 0.4)):
            top = h + w * 0.35
            for e in (-1, 1):
                g = Frame((a if e > 0 else b, ridge - w * 0.35, z + e * w / 2), (e, 0, 0), (0, 1, 0), (0, 0, e))
                sheet, rect = tile('louvre')
                for j in range(2 if k.lod < 2 else 1):
                    m = c / (2 if k.lod < 2 else 1)
                    k.tile(g, [(m * j, 0), (m * j + m, 0), (m * j + m, top), (m * j, top)], rect, (m * j, 0, m, top), 0, side)
                for j in range(3) if k.lod == 0 and posts else ():
                    k.box(g, (c * j / 2 - 0.07, c * j / 2 + 0.07), (0, top), (0, 0.06), posts, foot=False)
            for e, x in ((-1, a), (1, b)):
                if k.lod < 2 or (i == 0 and e < 0) or (i == n - 1 and e > 0):
                    g = Frame((x, ridge - w * 0.35, z), (0, 0, -e), (0, 1, 0), (e, 0, 0))
                    k.sheet([g.at(*q, 0) for q in ((-w / 2, 0), (w / 2, 0), (w / 2, top), (0, top + rise), (-w / 2, top))], [[0, 1, 2, 3, 4]], posts or cap)
            u = w / 2 + over
            y = top - over * rise / (w / 2)
            q = Frame((0, ridge - w * 0.35, z), (0, 0, -1), (0, 1, 0), (1, 0, 0))
            k.prism(q, [(-u, y), (0, top + rise), (u, y), (u, y + 0.12), (0, top + rise + 0.14), (-u, y + 0.12)], (a - (0.2 if i == 0 else 0), b + (0.2 if i == n - 1 else 0)), cap, smooth=10)


def ladder(k, f, s, y0, y1, mat=STEEL, d=0.22):
    if k.lod == 2:
        return
    for e in (-0.24, 0.24):
        bar(k, f.at(s + e, y0, d), f.at(s + e, y1, d), 0.06, mat)
    n = round((y1 - y0) / 0.34)
    for i in range(1, n) if k.lod == 0 else ():
        y = y0 + (y1 - y0) * i / n
        bar(k, f.at(s - 0.24, y, d), f.at(s + 0.24, y, d), 0.035, mat)


def lamp(k, f, s, y, out=0.7, mat=STEEL):
    """A goose neck with an enamel shade."""
    if k.lod == 2:
        return
    bar(k, f.at(s, y, 0), f.at(s, y + 0.3, out * 0.6), 0.05, mat)
    bar(k, f.at(s, y + 0.3, out * 0.6), f.at(s, y + 0.12, out), 0.05, mat)
    k.lathe(f.sub(s, y - 0.12, out), [(0.24, 0), (0.05, 0.24)], k.n(8, 5), mat, smooth=60)


def cyclone(k, f, r, mat=STEEL, legs=1.4):
    """Dust collector: a drum over a cone on four legs, f at the foot of the legs."""
    n = k.n(12, 8, 5)
    k.lathe(f, [(r * 0.2, legs * 0.45), (r * 0.2, legs * 0.6), (r, legs + r * 1.5), (r, legs + r * 2.9), (r * 0.42, legs + r * 3.1), (r * 0.42, legs + r * 3.5)], n, mat, lid=False, smooth=40)
    k.lathe(f.sub(0, legs + r * 3.6), [(r * 0.7, 0), (0.0, r * 0.4)], n, mat, smooth=40)
    for i in range(4 if k.lod < 2 else 0):
        a = math.radians(45 + 90 * i)
        x, z = math.cos(a) * r, math.sin(a) * r
        bar(k, f.at(x, -0.5, z), f.at(x, legs + r * 1.7, z), 0.1, mat)
        if k.lod == 0:
            b = a + math.pi / 2
            bar(k, f.at(x, 0.1, z), f.at(math.cos(b) * r, legs + r, math.sin(b) * r), 0.05, mat)


def gable(k, f, half, eave, rise, mat, out=0.16, h=0.3, over=0.35, name='barge', cap=None, deep=-0.05):
    """Boards along both slopes of a gable wall; f = its frame."""
    m = f.length / 2
    drop = over * rise / half
    for x in (-1, 1):
        with k.piece(name, f.at(m + x * half * 0.5, eave + rise * 0.3, deep)):
            q = [(m + x * (half + over), eave - drop), (m + x * (half + over), eave - drop + h), (m, eave + rise + h), (m, eave + rise)]
            q = q if x > 0 else q[::-1]
            k.prism(f, q, (-0.02, out), mat)
            if cap and k.lod < 2:
                lo, hi = (q[1], q[2]) if x > 0 else (q[2], q[1])
                c = [lo, (lo[0], lo[1] + 0.14), (hi[0], hi[1] + 0.14), hi]
                k.prism(f, c if x > 0 else c[::-1], (-0.1, out + 0.06), cap)



def hood(k, f, a, b, y, top, under, out=1.25):
    """Small roof over a door between a and b, on two struts."""
    with k.piece('hood', f.at((a + b) / 2, y + 0.4, -0.05)):
        q = [f.at(a - 0.3, y + out * 0.5, 0), f.at(b + 0.3, y + out * 0.5, 0), f.at(b + 0.3, y + 0.1, out), f.at(a - 0.3, y + 0.1, out)]
        t = [p + (0, 0.2, 0) for p in q]
        k.sheet(t + q, [[3, 2, 1, 0], [7, 6, 2, 3], [6, 5, 1, 2], [4, 7, 3, 0]], top, smooth=60)
        k.sheet(q, [[0, 1, 2, 3]], under)
        for s in (a - 0.1, b + 0.1) if k.lod < 2 else ():
            bar(k, f.at(s, y - 0.7, 0.05), f.at(s, y + 0.12, out * 0.88), 0.14, under)


ROUND = ((0.2, 0, 0.8, 0), (0.8, 0, 1, 0.25), (1, 0.25, 1, 0.75), (1, 0.75, 0.8, 1), (0.8, 1, 0.2, 1), (0.2, 1, 0, 0.75), (0, 0.75, 0, 0.25), (0, 0.25, 0.2, 0))
STROKES = {
    'M': ((0, 0, 0, 1), (0, 1, 0.5, 0.35), (0.5, 0.35, 1, 1), (1, 1, 1, 0)), 'O': ROUND, 'L': ((0, 1, 0, 0), (0, 0, 0.9, 0)), 'I': ((0.5, 0, 0.5, 1),), 'N': ((0, 0, 0, 1), (0, 1, 1, 0), (1, 0, 1, 1)),
    'F': ((0, 0, 0, 1), (0, 1, 0.9, 1), (0, 0.55, 0.7, 0.55)), 'J': ((0.9, 1, 0.9, 0.25), (0.9, 0.25, 0.6, 0), (0.6, 0, 0.1, 0.12)), 'E': ((0.9, 0, 0, 0), (0, 0, 0, 1), (0, 1, 0.9, 1), (0, 0.55, 0.7, 0.55)),
}


def letter(k, f, c, w, h, t, mat, solid=True):
    """A capital on a frame at its lower left corner: bars, or flat strokes on a board."""
    for x0, y0, x1, y1 in STROKES[c]:
        a, b = f.at(x0 * w, y0 * h), f.at(x1 * w, y1 * h)
        if solid and k.lod < 2:
            bar(k, a, b, t, mat)
        else:
            d = unit(b - a)
            q, e = np.cross(f.z, d) * t / 2, d * t / 2
            k.sheet([a - e - q, b + e - q, b + e + q, a - e + q], [[0, 1, 2, 3]], mat, both=solid)
