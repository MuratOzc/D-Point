"""Sheets w5 (arched and narrow windows), s1 (round an opening), i1 (railings, cut out), b1 (broken faces, furniture), t1 (mouldings that repeat sideways). blender -b --factory-startup -P art/houses/trims.py -- <raw folder> [sheet ...]
The Blender queue is long: one run bakes the asked sheet first and then every other one that is older than this script."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kitlib import OUT_RAW, Sheet, WANT


def arc(cx, cy, rx, ry, a0, a1, n):
    return [(cx + rx * math.cos(a0 + (a1 - a0) * i / n), cy + ry * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]


def hoop(s, cx, cy, rx, ry, t, z0, z1, m, n=24):
    """Half ring of timber, t wide inwards."""
    o, i = arc(cx, cy, rx, ry, 0, math.pi, n), arc(cx, cy, rx - t, ry - t, 0, math.pi, n)
    v = [(*p, z) for z in (z0, z1) for ring in (i, o) for p in ring]
    q = n + 1
    f = [(2 * q + k, 3 * q + k, 3 * q + k + 1, 2 * q + k + 1) for k in range(n)] + [(k, 2 * q + k, 2 * q + k + 1, k + 1) for k in range(n)] + [(3 * q + k, q + k, q + k + 1, 3 * q + k + 1) for k in range(n)]
    s.mesh(v, f, m)


def arch(s, w, h):
    rx, ry = w / 2, min(w / 2, h * 0.45)
    y, f = h - ry, 0.055
    s.box(0, w, 0, h, -0.12, -0.11, 'paint', 0)
    hoop(s, rx, y, rx + 0.02, ry + 0.02, f + 0.02, -0.07, 0.0, 'paint')
    for x in (0, w - f):
        s.box(x, x + f, 0, y, -0.07, 0, 'paint')
    s.box(f, w - f, 0, f, -0.07, 0.004, 'paint')
    s.box(f, w - f, y - 0.035, y + 0.035, -0.07, 0.01, 'paint')
    s.pane(f, w - f, y, h - f, -0.045)
    for a in (45, 90, 135):
        c, q = math.cos(math.radians(a)), math.sin(math.radians(a))
        s.rod((rx + c * 0.2, y + q * 0.2, -0.03), (rx + c * (rx - f), y + q * (ry - f), -0.03), 0.013, 'paint', 8)
    hoop(s, rx, y, 0.22, 0.22 * ry / rx, 0.028, -0.045, -0.016, 'paint', 12)
    lw = (w - 2 * f) / 2
    for i in range(2):
        a, b, st = f + lw * i + 0.002, f + lw * (i + 1) - 0.002, 0.05
        for e in ((a, a + st, f, y - 0.035), (b - st, b, f, y - 0.035), (a + st, b - st, f, f + 0.08), (a + st, b - st, y - 0.085, y - 0.035)):
            s.box(*e, -0.06, -0.012, 'paint')
        g0, g1, h0, h1 = a + st, b - st, f + 0.08, y - 0.085
        m = (g0 + g1) / 2
        s.box(m - 0.011, m + 0.011, h0, h1, -0.052, -0.016, 'paint', 0.004)
        for k in range(3):
            p0, p1 = h0 + (h1 - h0) * k / 3, h0 + (h1 - h0) * (k + 1) / 3
            if k:
                s.box(g0, g1, p0 - 0.011, p0 + 0.011, -0.052, -0.016, 'paint', 0.004)
            for c, d in ((g0, m), (m, g1)):
                s.pane(c, d, p0, p1, -0.04)
    s.box(w / 2 - 0.022, w / 2 + 0.022, f, y - 0.035, -0.02, 0.004, 'paint', 0.006)


def lead(s, w, h):
    """Church glass: iron frame, lead net of diamonds."""
    s.pane(0, w, 0, h, -0.03)
    for e in ((0, 0.03, 0, h), (w - 0.03, w, 0, h), (0, w, 0, 0.03), (0, w, h - 0.03, h), (0, w, h / 2 - 0.012, h / 2 + 0.012)):
        s.box(*e, -0.03, 0, 'iron', 0.003)
    d, t = 0.15, h / w
    n = round(w / d)
    for i in range(-n * 3, n * 3):
        for q in (1, -1):
            p = []
            x0 = i * w / n
            for y in (0.0, h):
                p.append((x0 + q * y / 1.5, y))
            a, b = p
            k0, k1 = 0.0, 1.0
            dx = b[0] - a[0]
            for lim, sg in ((0, 1), (w, -1)):
                u, v = (a[0] - lim) * sg, (b[0] - lim) * sg
                if u < 0 and v < 0:
                    k0, k1 = 1, 0
                elif u < 0:
                    k0 = max(k0, u / (u - v))
                elif v < 0:
                    k1 = min(k1, u / (u - v))
            if k1 - k0 > 0.02:
                s.rod((a[0] + dx * k0, h * k0, -0.026), (a[0] + dx * k1, h * k1, -0.026), 0.0055, 'iron', 6)


def slit(s, w, h):
    s.pane(0, w, 0, h, -0.09, 'gone')
    for i in (1, 2):
        s.rod((w * i / 3, 0, 0), (w * i / 3, h, 0), 0.011, 'rust', 8)
    for e in ((0, 0.025, 0, h), (w - 0.025, w, 0, h), (0, w, 0, 0.025), (0, w, h - 0.025, h)):
        s.box(*e, -0.05, -0.01, 'beam', 0.004)


def lattice(s, w, h):
    """Desert: turned lattice in a frame."""
    s.box(0, w, 0, h, -0.09, -0.085, 'hole', 0)
    f = 0.06
    for e in ((0, f, 0, h), (w - f, w, 0, h), (f, w - f, 0, f), (f, w - f, h - f, h), (w / 2 - 0.025, w / 2 + 0.025, f, h - f)):
        s.box(*e, -0.05, 0.004, 'paint2', 0.005)
    n, m = round((w - 2 * f) / 0.075), round((h - 2 * f) / 0.075)
    for i in range(1, n):
        s.rod((f + (w - 2 * f) * i / n, f, -0.03), (f + (w - 2 * f) * i / n, h - f, -0.03), 0.009, 'paint2', 8)
    for j in range(1, m):
        y = f + (h - 2 * f) * j / m
        s.rod((f, y, -0.03), (w - f, y, -0.03), 0.009, 'paint2', 8)
        for i in range(1, n):
            s.ball((f + (w - 2 * f) * i / n, y, -0.03), 0.019, 'paint2', n=6)


def w5():
    s = Sheet('w5', 2.3, seed=31)
    arch(s.item('arch_a', 0.02, 0.02, 1.4, 1.84), 1.4, 1.84)
    lead(s.item('lead_a', 1.45, 0.02, 0.8, 1.2), 0.8, 1.2)
    lattice(s.item('lattice_a', 1.45, 1.26, 0.8, 0.85), 0.8, 0.85)
    slit(s.item('slit_a', 0.02, 1.88, 0.3, 0.9, 0.45), 0.3, 0.9)
    return s


STONE = [(0, 0), (0.03, 0), (0.035, 0.02), (0.05, 0.03), (0.055, 0.045)]


def blocks(s, x0, x1, y0, y1, z, n, m, lift=0.0, bevel=0.008):
    w = (x1 - x0) / n
    for i in range(n):
        s.box(x0 + w * i + 0.002, x0 + w * (i + 1) - 0.002, y0 + 0.002, y1 - 0.002, z - 0.05, z + s.r.uniform(0, 0.004) + lift, m, bevel)


def hood_a(s, w, h):
    s.box(0, w, 0, h, -0.06, -0.012, 'stone', 0)
    blocks(s, 0, w, 0, h * 0.62, 0, 7, 'stone')
    s.profile([(-0.02, h * 0.62), (0.01, h * 0.62), (0.016, h * 0.7), (0.035, h * 0.74), (0.05, h * 0.84), (0.062, h * 0.86), (0.062, h * 0.98), (-0.02, h)], 0, w, 'stone', bevel=0.002)
    k = 0.085
    s.plate([(w / 2 - k * 0.78, 0.0), (w / 2 + k * 0.78, 0.0), (w / 2 + k * 1.25, h * 0.9), (w / 2 - k * 1.25, h * 0.9)], 0.075, 'stone', 0.1, 0.012)
    s.plate([(w / 2 - k * 0.42, h * 0.12), (w / 2 + k * 0.42, h * 0.12), (w / 2 + k * 0.75, h * 0.78), (w / 2 - k * 0.75, h * 0.78)], 0.088, 'stone', 0.02, 0.008)


def hood_b(s, w, h):
    """Flat arch of wedge stones."""
    s.box(0, w, 0, h, -0.06, -0.012, 'stone', 0)
    n = 9
    for i in range(n):
        a, b = i / n, (i + 1) / n
        t = lambda q: (q - 0.5) * 0.34
        up = 0.0
        p = [(a * w - t(a) * 0.25 * (0 < i) + 0.002, 0), (b * w - t(b) * 0.25 * (i < n - 1) - 0.002, 0), (b * w - 0.002, h + up), (a * w + 0.002, h + up)]
        s.plate(p, 0.004 + (0.02 if i == n // 2 else 0), 'stone', 0.05, 0.008)


def sill_a(s, w, h):
    s.profile([(-0.02, h * 0.42), (0.05, h * 0.42), (0.055, h * 0.5), (0.085, h * 0.58), (0.09, h * 0.7), (0.09, h * 0.96), (-0.02, h)], 0, w, 'stone', bevel=0.003)
    s.box(0, w, 0, h * 0.44, -0.05, 0.0, 'stone', 0)
    for x in (0.13, w - 0.13):
        s.profile([(0.0, 0.0), (0.025, 0.004), (0.035, h * 0.2), (0.07, h * 0.3), (0.075, h * 0.42)], x - 0.06, x + 0.06, 'stone', bevel=0.004)


def sill_b(s, w, h):
    blocks(s, 0, w, 0, h, 0.03, 2, 'stone', bevel=0.014)


def jamb_a(s, w, h):
    y, i = 0.0, 0
    s.box(0, w, 0, h, -0.06, -0.012, 'stone', 0)
    while y < h - 0.02:
        q = min(h, y + (0.3 if i % 2 else 0.2))
        s.box(0.002, w - 0.002, y + 0.002, q - 0.002, -0.05, 0.004 * (i % 2), 'stone', 0.009)
        y, i = q, i + 1


def jamb_b(s, w, h):
    s.profile([(-0.02, 0), (0.012, 0.0), (0.018, 0.02), (0.006, 0.03), (0.006, 0.09), (0.02, 0.1), (0.03, 0.118), (0.03, w), (-0.02, w)], 0, h, 'stone')


def timber_lintel(s, w, h):
    s.box(0, w, 0, h, -0.04, 0.006, 'oak', 0.01, along=0)
    for x in (0.07, w - 0.07):
        s.ball((x, h / 2, 0.006), 0.014, 'iron', (1, 1, 0.5), 7)


def carved(s, w, h):
    """Snow: sawn board with a crest of waves and drilled holes over a cornice."""
    s.box(0, w, 0, h, -0.05, -0.02, 'white', 0)
    s.box(0, w, 0, 0.1, -0.03, 0.0, 'white', 0.004)
    n = 9
    for i in range(n):
        c = w * (i + 0.5) / n
        r = w / n / 2
        s.plate(arc(c, 0.1, r - 0.004, 0.09, 0, math.pi, 12), 0.004, 'white', 0.02, 0.003)
        s.ball((c, 0.135, 0.004), 0.013, 'hole', (1, 1, 0.3), 6)
        s.plate([(c - 0.022, 0.05), (c, 0.02), (c + 0.022, 0.05), (c, 0.08)], 0.01, 'white', 0.02, 0.004)
    s.box(0, w, h - 0.075, h - 0.04, -0.03, 0.03, 'white', 0.006)
    s.box(0, w, h - 0.04, h, -0.03, 0.055, 'white', 0.008)
    for i in range(24):
        s.box(w * (i + 0.2) / 24, w * (i + 0.8) / 24, h - 0.095, h - 0.07, -0.02, 0.016, 'white', 0.002)


def carved_jamb(s, w, h):
    s.box(0, w, 0, h, -0.03, 0.0, 'white', 0.004, along=1)
    n = round(h / 0.2)
    for i in range(n):
        y = h * (i + 0.5) / n
        s.plate([(w / 2 - 0.03, y), (w / 2, y - 0.055), (w / 2 + 0.03, y), (w / 2, y + 0.055)], 0.01, 'white', 0.02, 0.005)
        s.ball((w / 2, y + h / n / 2, 0.0), 0.014, 'white', (1, 1, 0.8), 7)
    for x in (0.012, w - 0.012):
        s.rod((x, 0, 0.0), (x, h, 0.0), 0.008, 'white', 8)


def soldier(s, w, h):
    s.box(0, w, 0, h, -0.06, -0.008, 'mortar', 0)
    n = round(w / 0.075)
    for i in range(n):
        s.box(w * i / n + 0.005, w * (i + 1) / n - 0.005, 0.004, h - 0.004, -0.05, s.r.uniform(-0.002, 0.004), 'brick', 0.005)


def s1():
    s = Sheet('s1', 2.3, seed=41)
    y = 0.02
    for name, f, w, h in (('hood_a', hood_a, 1.4, 0.3), ('hood_b', hood_b, 1.4, 0.22), ('hood_c', carved, 1.4, 0.32), ('hood_d', timber_lintel, 1.4, 0.15), ('hood_e', soldier, 1.4, 0.24), ('sill_a', sill_a, 1.4, 0.22), ('sill_b', sill_b, 1.4, 0.1), ('sill_c', timber_lintel, 1.4, 0.1)):
        f(s.item(name, 0.02, y, w, h), w, h)
        y += h + 0.03
    x = 1.47
    for name, f, w, h in (('jamb_a', jamb_a, 0.15, 1.5), ('jamb_b', jamb_b, 0.15, 1.5), ('jamb_c', carved_jamb, 0.13, 1.5)):
        if f is jamb_b:
            s.item(name, x, 0.02, w, h)
            upright(s, w, h)
        else:
            f(s.item(name, x, 0.02, w, h), w, h)
        x += w + 0.03
    s.item('jamb_d', x, 0.02, 0.12, 1.5).box(0, 0.12, 0, 1.5, -0.04, 0.0, 'oak', 0.008)
    return s


def upright(s, w, h):
    """Moulded architrave standing on a block."""
    p = [(-0.02, 0.0), (0.012, 0.0), (0.018, 0.02), (0.006, 0.03), (0.006, 0.09), (0.02, 0.1), (0.03, 0.118), (0.03, w), (-0.02, w)]
    v = [(q[1], y, q[0]) for y in (0.12, h) for q in p]
    n = len(p)
    s.mesh(v, [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)], 'stone')
    s.box(0, w, 0, 0.12, -0.02, 0.036, 'stone', 0.006)


def scroll(s, x, y, r, d, m='iron'):
    p = [(x + d * (r * (1 - t / 22)) * math.cos(t / 22 * 9 - 1.57), y + r * (1 - t / 22) * math.sin(t / 22 * 9 - 1.57), 0) for t in range(21)]
    for a, b in zip(p[:-1], p[1:]):
        s.rod(a, b, 0.0065, m, 6)


def rail(s, w, h, rich):
    s.box(0, w, h - 0.035, h, -0.02, 0.02, 'iron', 0.008)
    s.box(0, w, 0.06, 0.08, -0.012, 0.012, 'iron', 0.002)
    n = round(w / 0.12)
    for i in range(n + 1):
        x = 0.008 + (w - 0.016) * i / n
        s.rod((x, 0 if i % 4 == 0 else 0.07, 0), (x, h - 0.03, 0), 0.0085 if i % 4 else 0.013, 'iron', 8)
        if i % 4 == 2:
            s.ball((x, h * 0.5, 0), 0.022, 'iron', n=7)
    if rich:
        s.box(0, w, h - 0.2, h - 0.185, -0.01, 0.01, 'iron', 0.002)
        for i in range(n):
            c = (w - 0.016) * (i + 0.5) / n + 0.008
            for d in (-1, 1):
                scroll(s, c + d * 0.024, h * 0.52 - 0.055, 0.045, d)
                scroll(s, c + d * 0.024, h * 0.52 + 0.08, 0.035, d)


def valance(s, w, h):
    s.box(0, w, h * 0.45, h, -0.004, 0, 'cloth', 0)
    n = 10
    for i in range(n):
        s.plate(arc(w * (i + 0.5) / n, h * 0.47, w / n / 2, h * 0.45, math.pi, 2 * math.pi, 14), 0, 'cloth', 0.004)


def quoin(s, w, h):
    n = 6
    for i in range(n):
        q = w if i % 2 else w * 0.62
        s.box(0, q, h * i / n + 0.006, h * (i + 1) / n - 0.006, -0.03, 0.0, 'stone', 0.014)


def i1():
    s = Sheet('i1', 2.3, cut=True, seed=51)
    rail(s.item('rail_a', 0.0, 0.02, 1.8, 1.0), 1.8, 1.0, True)
    rail(s.item('rail_b', 0.0, 1.08, 1.68, 0.95), 1.68, 0.95, False)
    quoin(s.item('quoin_a', 1.84, 0.02, 0.44, 1.7), 0.44, 1.7)
    valance(s.item('valance_a', 0.0, 2.08, 1.8, 0.2), 1.8, 0.2)
    return s


def bricks(s, w, h):
    """Torn end of a brick wall, seen on the broken side: headers and stretchers that stick out, mortar in between."""
    s.box(0, w, 0, h, -0.2, -0.05, 'mortar', 0)
    r, n = s.r, round(h / 0.078)
    for j in range(n):
        y, x = h * j / n, -r.uniform(0, 0.2)
        while x < w:
            q = 0.115 if r.random() < 0.55 else 0.24
            z = r.uniform(-0.06, 0.03)
            if r.random() > 0.08:
                a, b = max(0.0, x + 0.005), min(w, x + q - 0.005)
                if b - a > 0.02:
                    s.box(a, b, y + 0.005, y + h / n - 0.006, -0.18, z, 'brick', 0.008, turn=r.uniform(-1.5, 1.5))
            x += q


def rubble(s, w, h):
    """Torn end of a stone wall."""
    s.box(0, w, 0, h, -0.2, -0.06, 'mortar', 0)
    r = s.r
    y = 0.0
    while y < h:
        q, x = r.uniform(0.1, 0.19), -r.uniform(0, 0.1)
        while x < w:
            l = r.uniform(0.12, 0.3)
            a, b, c, d = max(0.0, x), min(w, x + l), y, min(h, y + q)
            if b - a > 0.03 and d - c > 0.03:
                k, m = 0.02, 0.012
                p = [(a + k * r.random(), c + m), (b - k, c + m * r.random()), (b - m * r.random(), c + (d - c) * 0.4), (b - k * r.random() - m, d - m), (a + k, d - m * r.random()), (a + m * r.random(), c + (d - c) * 0.55)]
                s.plate(p, r.uniform(-0.05, 0.05), 'rock', 0.14, 0.02)
            x += l
        y += q


def shelf(s, w, h):
    s.box(0, w, 0, h, -0.3, -0.25, 'oak', 0)
    for e in ((0, 0.03, 0, h), (w - 0.03, w, 0, h)):
        s.box(*e, -0.28, 0, 'oak')
    n = 5
    for j in range(n + 1):
        y = (h - 0.03) * j / n
        s.box(0.03, w - 0.03, y, y + 0.03, -0.28, 0, 'oak')
        if j == n:
            break
        x = 0.04
        while x < w - 0.1:
            t = s.r.uniform(0.02, 0.055)
            if s.r.random() < 0.82:
                s.box(x, x + t - 0.002, y + 0.03, y + 0.03 + s.r.uniform(0.16, 0.25), -0.2, s.r.uniform(-0.08, -0.02), s.r.choice(('book1', 'book2', 'book3', 'book4')), 0.004, turn=s.r.choice((0, 0, 0, 5)))
            x += t


def dresser(s, w, h):
    s.box(0, w, 0.06, h, -0.4, -0.02, 'oak', 0.006)
    s.box(-0.0, w, h - 0.035, h, -0.4, 0.02, 'oak', 0.008)
    for i in range(2):
        for j in range(3):
            a, b, c, d = 0.03 + i * (w - 0.03) / 2, (i + 1) * (w - 0.03) / 2, 0.1 + j * (h - 0.16) / 3, 0.07 + (j + 1) * (h - 0.16) / 3
            s.box(a, b, c, d, -0.03, 0.0, 'oak', 0.01)
            s.box(a + 0.03, b - 0.03, c + 0.03, d - 0.03, -0.01, 0.007, 'oak', 0.006)
            s.ball(((a + b) / 2, (c + d) / 2, 0.02), 0.016, 'brass')


def sofa(s, w, h):
    s.box(0, w, 0.1, h * 0.95, -0.3, -0.2, 'cloth2', 0.04, seg=4)
    for x in (0, w - 0.16):
        s.box(x, x + 0.16, 0.08, h * 0.7, -0.3, 0.02, 'cloth2', 0.05, seg=4)
    for i in range(2):
        a = 0.16 + i * (w - 0.32) / 2
        s.box(a + 0.004, a + (w - 0.32) / 2 - 0.004, h * 0.45, h * 0.93, -0.25, -0.12, 'cloth2', 0.05, seg=4)
        s.box(a + 0.004, a + (w - 0.32) / 2 - 0.004, h * 0.25, h * 0.47, -0.2, 0.0, 'cloth2', 0.045, seg=4)
    s.box(0.1, w - 0.1, 0.07, h * 0.26, -0.2, -0.03, 'cloth2', 0.01)
    for x in (0.08, w - 0.08):
        s.rod((x, 0, -0.05), (x, 0.09, -0.05), 0.02, 'oak')


def picture(s, w, h):
    s.box(0, w, 0, h, -0.02, 0, 'blue2', 0)
    s.box(0.04, w - 0.04, 0.04, h * 0.4, -0.01, 0.002, 'book3', 0)
    s.ball((w * 0.65, h * 0.62, 0.0), 0.05, 'enamel', (1, 1, 0.1))
    for e in ((0, w, 0, 0.04), (0, w, h - 0.04, h), (0, 0.04, 0, h), (w - 0.04, w, 0, h)):
        s.box(*e, -0.02, 0.02, 'brass', 0.008)


def b1():
    s = Sheet('b1', 2.3, seed=61)
    bricks(s.item('tear_brick', 0.02, 0.02, 0.6, 1.2), 0.6, 1.2)
    rubble(s.item('tear_stone', 0.66, 0.02, 0.6, 1.2), 0.6, 1.2)
    shelf(s.item('shelf', 1.3, 0.02, 0.95, 1.2), 0.95, 1.2)
    dresser(s.item('dresser', 0.02, 1.27, 1.0, 0.85), 1.0, 0.85)
    sofa(s.item('sofa', 1.06, 1.27, 1.2, 0.6), 1.2, 0.6)
    picture(s.item('picture', 1.06, 1.9, 0.5, 0.36), 0.5, 0.36)
    return s


def strip(s, name, y, h, f):
    s.item(name, 0, y, s.span, h)
    f(s, s.span, h)


def t1():
    """Everything repeats after 4.8 m."""
    s = Sheet('t1', 4.8, tile=True, seed=71)

    def cornice(s, w, h):
        s.profile([(-0.02, 0), (0.02, 0), (0.024, 0.03), (0.01, 0.05), (0.01, h * 0.42), (0.03, h * 0.5), (0.12, h * 0.52), (0.13, h * 0.7), (0.15, h * 0.78), (0.17, h * 0.9), (0.18, h), (-0.02, h)], 0, w, 'stone', ends=False)
        n = 24
        for i in range(n):
            x = w * (i + 0.5) / n
            s.box(x - 0.045, x + 0.045, h * 0.24, h * 0.52, 0, 0.09, 'stone', 0.008)

    def band(s, w, h):
        s.profile([(-0.02, 0), (0.03, 0), (0.034, h * 0.2), (0.05, h * 0.34), (0.05, h * 0.72), (0.036, h * 0.8), (0.03, h), (-0.02, h)], 0, w, 'stone', ends=False)

    def plinth(s, w, h):
        s.box(0, w, 0, h, -0.06, -0.012, 'stone', 0)
        for j, (a, b) in enumerate(((0, h * 0.52), (h * 0.52, h - 0.07))):
            n = 8
            for i in range(n):
                x = w * (i + 0.5 * (j % 2)) / n
                s.box(x + 0.003, x + w / n - 0.003, a + 0.003, b - 0.003, -0.05, s.r.uniform(0, 0.006), 'stone', 0.012)
        s.profile([(-0.02, h - 0.07), (0.02, h - 0.07), (0.02, h - 0.03), (0.0, h), (-0.02, h)], 0, w, 'stone', ends=False)

    def rubble_foot(s, w, h):
        s.box(0, w, 0, h, -0.1, -0.03, 'mortar', 0)
        for j in range(3):
            x = 0.0
            row = []
            while x < w - 0.15:
                row.append(x)
                x += s.r.uniform(0.18, 0.42)
            row.append(w)
            for a, b in zip(row[:-1], row[1:]):
                c, d, k = h * j / 3, h * (j + 1) / 3, 0.022
                s.plate([(a + k, c + 0.006), (b - k * 1.2, c + 0.01), (b - 0.006, c + (d - c) * 0.45), (b - k, d - 0.008), (a + k * 1.3, d - 0.006), (a + 0.006, c + (d - c) * 0.6)], s.r.uniform(-0.012, 0.012), 'rock', 0.08, 0.016)

    def gutter(s, w, h):
        s.profile([(0, 0)] + [(0.06 + 0.06 * math.cos(a), 0.06 + 0.06 * math.sin(a)) for a in [-1.57 + i * 0.2 for i in range(9)]] + [(0.13, h - 0.03), (0.135, h - 0.015), (0.125, h), (0, h)], 0, w, 'zinc', ends=False)
        for i in range(6):
            x = w * (i + 0.5) / 6
            s.box(x - 0.012, x + 0.012, 0.0, h, 0.11, 0.136, 'iron', 0.002)

    def barge(s, w, h):
        s.box(0, w, h * 0.5, h, -0.03, 0, 'white', 0, along=0)
        n = 24
        for i in range(n):
            c = w * (i + 0.5) / n
            s.plate(arc(c, h * 0.52, w / n / 2 - 0.004, h * 0.46, math.pi, 2 * math.pi, 14), 0, 'white', 0.03, 0.003)
            s.ball((c, h * 0.36, 0), 0.016, 'hole', (1, 1, 0.3), 6)
            s.ball((c + w / n / 2, h * 0.66, 0), 0.012, 'hole', (1, 1, 0.3), 6)
        s.profile([(0, h * 0.86), (0.02, h * 0.87), (0.024, h * 0.93), (0.02, h), (0, h)], 0, w, 'white', ends=False)

    def beam(s, w, h):
        x = [0, 1.7, 3.3, 4.8]
        for a, b in zip(x[:-1], x[1:]):
            s.box(a, b, 0, h, -0.05, 0.0, 'oak', 0.01, along=0)
            for q in (a + 0.05, b - 0.05):
                s.ball((q, h / 2, 0), 0.014, 'oak', (1, 1, 0.8), 7)

    def ridge(s, w, h):
        n = 14
        for i in range(n):
            a, b = w * i / n, w * (i + 1) / n
            v = [(x, h * t, 0.11 * math.sin(t * math.pi) + e) for x, e in ((a, 0.012), (b + 0.02, 0.0)) for t in [k / 8 for k in range(9)]]
            s.mesh(v, [(k, 9 + k, 10 + k, k + 1) for k in range(8)], 'clay', smooth=True)
            s.mesh([(a, h * t, z) for t in [k / 8 for k in range(9)] for z in (0.11 * math.sin(t * math.pi) + 0.012, 0.11 * math.sin(t * math.pi) - 0.03)], [(2 * k, 2 * k + 2, 2 * k + 3, 2 * k + 1) for k in range(8)], 'clay')

    def eave(s, w, h):
        """Lowest course of pantiles seen from the front: round ends and shadows."""
        s.box(0, w, 0, h, -0.2, -0.12, 'hole', 0)
        n = 22
        for i in range(n):
            c = w * (i + 0.5) / n
            r = w / n / 2
            for a0, a1, z in ((0, math.pi, 0.0), (math.pi, 2 * math.pi, -0.03)):
                x = c if a0 == 0 else c + r
                o, q = arc(x, h * 0.42 if a0 == 0 else h * 0.62, r * 1.04, h * 0.5, a0, a1, 10), arc(x, h * 0.42 if a0 == 0 else h * 0.62, r * 0.8, h * 0.36, a0, a1, 10)
                for k in range(10):
                    s.plate([q[k], o[k], o[k + 1], q[k + 1]], z + s.r.uniform(-0.004, 0.004), 'clay', 0.06, 0.002)

    def coping(s, w, h):
        blocks(s, 0, w, 0, h, 0.02, 7, 'stone', bevel=0.012)

    def courses(s, w, h):
        soldier(s, w, h)

    def concrete(s, w, h):
        s.box(0, w, 0, h, -0.1, 0, 'concrete', 0)
        for i in range(4):
            x = w * (i + 0.5) / 4 + s.r.uniform(-0.3, 0.3)
            s.plate([(x - 0.12, 0.0), (x + 0.16, 0.0), (x + 0.1, h * 0.6), (x - 0.05, h * 0.75)], 0.002, 'rock', 0.01, 0.004)
            s.rod((x - 0.12, h * 0.3, 0.006), (x + 0.12, h * 0.32, 0.006), 0.008, 'rust', 8)

    def logs(s, w, h):
        """Three round logs with moss in the joints; repeats upwards too."""
        s.box(0, w, 0, h, -0.16, -0.075, 'moss', 0)
        for i in range(3):
            y = h * (i + 0.5) / 3
            x = [0, 2.1 + 0.4 * i, 4.8]
            for a, b in zip(x[:-1], x[1:]):
                q = s.r.uniform(-0.004, 0.004)
                s.rod((a + 0.002, y + q, -0.142), (b - 0.002, y - q, -0.142), 0.142, 'log', 28)

    y = 0.0
    for name, h, f in (('cornice', 0.42, cornice), ('band', 0.16, band), ('plinth', 0.62, plinth), ('footing', 0.62, rubble_foot), ('gutter', 0.13, gutter), ('barge', 0.28, barge), ('beam', 0.18, beam), ('ridge', 0.3, ridge), ('eave', 0.14, eave), ('coping', 0.14, coping), ('soldier', 0.24, courses), ('slab', 0.2, concrete), ('logs', 0.81, logs)):
        strip(s, name, y, h, f)
        y += h + 0.04
    return s


def fresh(name):
    p = OUT_RAW / f'{name}.npz'
    return p.exists() and p.stat().st_mtime > Path(__file__).stat().st_mtime


ALL = {f.__name__: f for f in (t1, s1, b1, w5, i1)}
for n in sorted(ALL, key=lambda n: n not in WANT):
    if not fresh(n):
        ALL[n]().render()
