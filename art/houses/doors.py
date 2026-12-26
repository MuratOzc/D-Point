"""Sheets d1 to d3 and sh: door leaves, shutters and small things on a wall. blender -b --factory-startup -P art/houses/doors.py -- <raw folder> [sheet ...]"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kitlib import Sheet, WANT, arc


def ring(s, x, y, z, r, m='iron', t=0.006, n=18):
    p = [(x + r * math.sin(i / n * 2 * math.pi), y - r + r * math.cos(i / n * 2 * math.pi), z) for i in range(n)]
    for i in range(n):
        s.rod(p[i], p[(i + 1) % n], t, m, 8)


def lever(s, x, y, z, d, m='brass'):
    s.box(x - 0.022, x + 0.022, y - 0.13, y + 0.09, z, z + 0.005, m, 0.004)
    s.rod((x, y, z), (x, y, z + 0.045), 0.009, m)
    s.rod((x, y, z + 0.042), (x + 0.115 * d, y - 0.006, z + 0.042), 0.009, m, r1=0.007)
    s.rod((x, y - 0.08, z), (x, y - 0.08, z + 0.008), 0.009, 'iron')


def panel(s, x0, x1, y0, y1, z, m, field=True):
    """Sunk panel with a moulding round it and a raised field."""
    e = 0.024
    s.box(x0, x1, y0, y1, z - 0.03, z - 0.018, m, 0.0)
    for b in ((x0, x1, y0, y0 + e), (x0, x1, y1 - e, y1), (x0, x0 + e, y0 + e, y1 - e), (x1 - e, x1, y0 + e, y1 - e)):
        s.box(*b, z - 0.02, z + 0.006, m, 0.007)
    if field and x1 - x0 > 0.14 and y1 - y0 > 0.14:
        q = e + 0.026
        s.box(x0 + q, x1 - q, y0 + q, y1 - q, z - 0.02, z - 0.002, m, 0.012)


def stiles(s, w, h, rows, m, st=0.11, z=0.0, cols=1, mid=0.09, foot=0.2, glazed=0):
    """Framed leaf; rows = heights of the panels from the bottom as shares; the top `glazed` ones hold glass."""
    s.box(0, st, 0, h, z - 0.04, z, m)
    s.box(w - st, w, 0, h, z - 0.04, z, m)
    s.box(st, w - st, 0, foot, z - 0.04, z, m)
    s.box(st, w - st, h - st, h, z - 0.04, z, m)
    left, y = h - st - foot - 0.1 * (len(rows) - 1), foot
    total = sum(rows)
    for i, q in enumerate(rows):
        y1 = y + left * q / total
        if i:
            s.box(st, w - st, y - 0.1, y, z - 0.04, z, m)
        cw = (w - 2 * st - mid * (cols - 1)) / cols
        for c in range(cols):
            a = st + (cw + mid) * c
            if c:
                s.box(a - mid, a, y, y1, z - 0.04, z, m)
            if i >= len(rows) - glazed:
                e = 0.018
                for b in ((a, a + cw, y, y + e), (a, a + cw, y1 - e, y1), (a, a + e, y, y1), (a + cw - e, a + cw, y, y1)):
                    s.box(*b, z - 0.03, z + 0.004, m, 0.006)
                s.pane(a + e, a + cw - e, y + e, y1 - e, z - 0.025)
                s.box(a + cw / 2 - 0.011, a + cw / 2 + 0.011, y, y1, z - 0.03, z - 0.004, m, 0.004)
                for k in range(1, max(2, round((y1 - y) / 0.32))):
                    yy = y + (y1 - y) * k / max(2, round((y1 - y) / 0.32))
                    s.box(a, a + cw, yy - 0.01, yy + 0.01, z - 0.03, z - 0.006, m, 0.004)
            else:
                panel(s, a, a + cw, y, y1, z, m)
        y = y1 + 0.1


def planks(s, x0, x1, y0, y1, z, n, m, gap=0.006, turn=0.0):
    w = (x1 - x0) / n
    for i in range(n):
        s.box(x0 + w * i + gap / 2, x0 + w * (i + 1) - gap / 2, y0 + s.r.uniform(0, 0.008), y1 - s.r.uniform(0, 0.006), z - 0.03, z + s.r.uniform(-0.003, 0.002), m, 0.004)


def nails(s, pts, z, r=0.008, m='iron'):
    for x, y in pts:
        s.ball((x, y, z), r, m, (1, 1, 0.55), 6)


def strap(s, x0, x1, y, z, m='iron'):
    d = 1 if x1 > x0 else -1
    a, b = min(x0, x1), max(x0, x1)
    s.box(a, b, y - 0.022, y + 0.022, z, z + 0.007, m, 0.003)
    s.plate([(x1, y - 0.035), (x1 + 0.08 * d, y), (x1, y + 0.035)][::d], z + 0.007, m, 0.007, 0.002)
    nails(s, [(a + (b - a) * t, y) for t in (0.08, 0.3, 0.52, 0.74, 0.95)], z + 0.007, 0.009)


def frame(s, w, h, m, f=0.06):
    s.box(0, f, 0, h, -0.09, 0.004, m, 0.006)
    s.box(w - f, w, 0, h, -0.09, 0.004, m, 0.006)
    s.box(f, w - f, h - f, h, -0.09, 0.004, m, 0.006)


class Part:
    """The same sheet with its own origin."""

    def __init__(self, s, x, y):
        self.s, self.o, self.r = s, (x, y), s.r

    def __getattr__(self, k):
        f = getattr(self.s, k)

        def call(*a, **kw):
            x, y, q = self.s.at
            self.s.at = (x + self.o[0] * q, y + self.o[1] * q, q)
            try:
                return f(*a, **kw)
            finally:
                self.s.at = (x, y, q)
        return call


def door_a(s, w, h):
    """Town: frame with a light above, two tall and two low panels."""
    frame(s, w, h, 'paint')
    s.box(0.06, w - 0.06, h - 0.43, h - 0.37, -0.07, 0.006, 'paint', 0.006)
    s.pane(0.07, w - 0.07, h - 0.36, h - 0.07, -0.04)
    for t in (0.33, 0.67):
        s.box(w * t - 0.011, w * t + 0.011, h - 0.37, h - 0.06, -0.05, -0.016, 'paint', 0.004)
    p = Part(s, 0.063, 0.004)
    stiles(p, w - 0.126, h - 0.438, [0.52, 1], 'paint', 0.105, -0.02, 2, 0.085, 0.2)
    lever(s, w - 0.115, 1.0, -0.018, -1)
    s.box(w / 2 - 0.12, w / 2 + 0.12, 0.8, 0.85, -0.018, -0.01, 'brass', 0.004)
    s.box(0.09, w - 0.09, 0.02, 0.17, -0.02, -0.014, 'brass', 0.002)


def door_b(s, w, h):
    """Country: boards on ledges, strap hinges, ring."""
    frame(s, w, h, 'beam', 0.07)
    planks(s, 0.075, w - 0.075, 0.01, h - 0.075, -0.02, 6, 'paint2')
    for y in (0.32, h - 0.42):
        strap(s, 0.05, w - 0.26, y, -0.018)
    for y in (0.32, h / 2, h - 0.42):
        nails(s, [(0.075 + (w - 0.15) * (i + 0.5) / 6, y + 0.05) for i in range(6)], -0.017, 0.006)
    s.box(w - 0.19, w - 0.12, 0.95, 1.12, -0.018, -0.01, 'iron', 0.004)
    ring(s, w - 0.155, 1.07, 0.006, 0.045)


def door_c(s, w, h):
    """Desert: two heavy leaves, rows of studs, carved post and lintel."""
    frame(s, w, h, 'oak', 0.1)
    for i in range(9):
        s.ball((0.05, 0.16 + i * 0.225, 0.004), 0.03, 'oak', (1, 1, 0.45), 8)
        s.ball((w - 0.05, 0.16 + i * 0.225, 0.004), 0.03, 'oak', (1, 1, 0.45), 8)
    for i in range(6):
        s.ball((0.18 + i * (w - 0.36) / 5, h - 0.05, 0.004), 0.034, 'oak', (1, 1, 0.45), 8)
    planks(s, 0.1, w - 0.1, 0.01, h - 0.1, -0.025, 6, 'paint2')
    s.box(w / 2 - 0.04, w / 2 + 0.04, 0.01, h - 0.1, -0.03, 0.012, 'oak', 0.008)
    for i in range(12):
        y = 0.12 + i * 0.165
        s.plate([(w / 2 - 0.03, y), (w / 2, y - 0.06), (w / 2 + 0.03, y), (w / 2, y + 0.06)], 0.022, 'oak', 0.012, 0.005)
    for y in (0.28, 0.72, 1.16, 1.6, h - 0.22):
        for a, b in ((0.11, w / 2 - 0.05), (w / 2 + 0.05, w - 0.11)):
            s.box(a, b, y - 0.035, y + 0.035, -0.024, -0.017, 'rust', 0.002)
            nails(s, [(a + (b - a) * (k + 0.5) / 5, y) for k in range(5)], -0.014, 0.021)
    for x in (w / 2 - 0.11, w / 2 + 0.11):
        ring(s, x, 1.44, 0.004, 0.05)


def door_d(s, w, h):
    """Snow: herringbone boards in a white frame, window with a cross."""
    frame(s, w, h, 'white', 0.075)
    p = Part(s, 0.08, 0.005)
    a, b = w - 0.16, h - 0.085
    s.box(0.08, w - 0.08, 0.01, h - 0.08, -0.06, -0.04, 'paint', 0)
    for i in range(-3, 17):
        for d in (-1, 1):
            y = 0.02 + i * 0.13
            x0, x1 = (0.1, a / 2 - 0.003) if d < 0 else (a / 2 + 0.003, a - 0.1)
            t = 0.52 * d
            v = [(x0, y - (x0 - a / 2) * abs(t) * d), (x1, y - (x1 - a / 2) * abs(t) * d), (x1, y + 0.122 - (x1 - a / 2) * abs(t) * d), (x0, y + 0.122 - (x0 - a / 2) * abs(t) * d)]
            v = [(q[0], min(b - 0.1, max(0.12, q[1]))) for q in v]
            if (max(q[1] for q in v) - min(q[1] for q in v)) > 0.02:
                p.plate(v, -0.022, 'paint', 0.016, 0.003)
    for e in ((0, 0.1, 0, b), (a - 0.1, a, 0, b), (0.1, a - 0.1, 0, 0.13), (0.1, a - 0.1, b - 0.1, b)):
        p.box(*e, -0.05, -0.008, 'paint', 0.005)
    x0, x1, y0, y1 = w / 2 - 0.2, w / 2 + 0.2, 1.35, 1.8
    s.box(x0 - 0.05, x1 + 0.05, y0 - 0.05, y1 + 0.05, -0.03, -0.004, 'white', 0.008)
    s.box(x0, x1, y0, y1, -0.01, -0.002, 'white', 0)
    for c in (0, 1):
        for d in (0, 1):
            a0, b0 = x0 + 0.2 * c + 0.008, y0 + 0.225 * d + 0.008
            s.pane(a0, a0 + 0.184, b0, b0 + 0.209, 0.0)
    lever(s, w - 0.13, 1.02, -0.006, -1, 'iron')


def double_leaf(s, w, h):
    stiles(s, w, h, [0.5, 1.25], 'paint', 0.1, 0, 1, foot=0.24, glazed=1)
    lever(s, w - 0.05, 1.05, 0.002, -1)
    s.box(w - 0.02, w, 0, h, -0.01, 0.014, 'paint', 0.006)


def portal_leaf(s, w, h):
    """Oak, deep panels, a border of studs."""
    stiles(s, w, h, [0.75, 0.4, 1.1], 'oak', 0.13, 0, 1, foot=0.28)
    for i in range(13):
        nails(s, [(0.065, 0.14 + i * (h - 0.28) / 12), (w - 0.065, 0.14 + i * (h - 0.28) / 12)], 0.002, 0.016)
    s.box(0.02, w - 0.02, 0.03, 0.2, 0, 0.005, 'brass', 0.002)
    ring(s, w - 0.066, 1.28, 0.02, 0.06, 'brass', 0.008)
    s.box(w - 0.025, w, 0, h, -0.01, 0.02, 'oak', 0.008)


def gate_leaf(s, w, h):
    planks(s, 0.0, w, 0.03, h, -0.03, 10, 'paint2')
    for b in ((0, 0.14, 0, h), (w - 0.14, w, 0, h), (0.14, w - 0.14, 0.02, 0.2), (0.14, w - 0.14, h - 0.18, h), (0.14, w - 0.14, 1.5, 1.66)):
        s.box(*b, -0.03, 0.012, 'paint2', 0.006)
    for y0, y1 in ((0.2, 1.5), (1.66, h - 0.18)):
        a, b = (0.14, y0), (w - 0.14, y1)
        l = math.hypot(b[0] - a[0], b[1] - a[1])
        dx, dy = (b[0] - a[0]) / l, (b[1] - a[1]) / l
        k = 0.07
        s.plate([(a[0], a[1]), (a[0] + k * 2 * dx, a[1]), (b[0], b[1] - k * 2 * dy), (b[0], b[1]), (b[0] - k * 2 * dx, b[1]), (a[0], a[1] + k * 2 * dy)], 0.008, 'paint2', 0.03, 0.005)
    for y in (0.11, 1.58, h - 0.09):
        strap(s, 0.0, 0.95, y, 0.012)
    nails(s, [(0.06 + (w - 0.12) * (i + 0.5) / 10, y + e) for i in range(10) for y in (0.11, 1.58, h - 0.09) for e in (-0.05, 0.05)], 0.012, 0.007)
    s.rod((w - 0.07, 1.0, 0.02), (w - 0.07, 1.42, 0.02), 0.013, 'iron')
    s.box(w - 0.11, w - 0.03, 1.12, 1.26, 0.012, 0.03, 'rust', 0.004)


def shutter(s, w, h, kind, slats=1.0, m='paint'):
    f = 0.05
    if kind == 'board':
        planks(s, 0, w, 0, h, -0.004, 4, m)
        for y in (0.2, h - 0.2):
            s.box(0.02, w - 0.02, y - 0.05, y + 0.05, -0.004, 0.02, m, 0.005)
            nails(s, [(w * (i + 0.5) / 4, y + e) for i in range(4) for e in (-0.02, 0.02)], 0.02, 0.005)
            strap(s, 0.0, 0.3, y, 0.02)
        s.plate([(0.05, 0.25), (0.14, 0.25), (w - 0.05, h - 0.25), (w - 0.14, h - 0.25)], 0.018, m, 0.022, 0.004)
        return
    for b in ((0, f, 0, h), (w - f, w, 0, h), (f, w - f, 0, 0.09), (f, w - f, h - 0.06, h), (f, w - f, h * 0.45 - 0.04, h * 0.45 + 0.04)):
        s.box(*b, -0.03, 0.004, m, 0.004)
    for y0, y1 in ((0.09, h * 0.45 - 0.04), (h * 0.45 + 0.04, h - 0.06)):
        if kind == 'panel':
            panel(s, f, w - f, y0, y1, 0.0, m)
            continue
        s.box(f, w - f, y0, y1, -0.06, -0.055, 'hole', 0)
        n = round((y1 - y0) / 0.042)
        for i in range(n):
            y = y0 + (y1 - y0) * i / n
            if s.r.random() > slats:
                continue
            t = s.r.uniform(-9, 9) if slats < 1 and s.r.random() < 0.3 else 0
            c, q = (f + w - f) / 2, math.tan(math.radians(t))
            v = [(f, y - (f - c) * -q, 0.0), (w - f, y + (w - f - c) * q, 0.0), (w - f, y + 0.046 + (w - f - c) * q, -0.034), (f, y + 0.046 - (f - c) * -q, -0.034)]
            v += [(x, yy - 0.007, z) for x, yy, z in v[:2]]
            s.mesh(v, [(0, 1, 2, 3), (4, 5, 1, 0)], m)
    for y in (0.18, h - 0.18):
        s.box(-0.0, 0.1, y - 0.015, y + 0.015, 0.004, 0.009, 'iron', 0.002)


def vent(s, w, h):
    s.box(0, w, 0, h, -0.02, 0.006, 'iron', 0.004)
    for i in range(6):
        y = 0.035 + (h - 0.07) * i / 6
        s.box(0.03, w - 0.03, y, y + 0.018, 0.004, 0.012, 'hole', 0)
        s.box(0.03, w - 0.03, y + 0.016, y + 0.024, 0.004, 0.02, 'iron', 0.002)


NUMBERS = (4, 7, 9, 12, 18, 23, 31, 46, 57)
BARS = {'a': (0, 1, 0.86, 1), 'b': (0.72, 1, 0.5, 1), 'c': (0.72, 1, 0, 0.5), 'd': (0, 1, 0, 0.14), 'e': (0, 0.28, 0, 0.5), 'f': (0, 0.28, 0.5, 1), 'g': (0, 1, 0.43, 0.57)}
DIGITS = ('abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg')


def plaque(s, x, y, w, h, number):
    s.box(x, x + w, y, y + h, -0.01, 0.006, 'enamel', 0.003)
    e = 0.014
    for a, b, c, d in ((e, w - e, e, e + 0.008), (e, w - e, h - e - 0.008, h - e), (e, e + 0.008, e, h - e), (w - e - 0.008, w - e, e, h - e)):
        s.box(x + a, x + b, y + c, y + d, 0.005, 0.0065, 'blue', 0)
    n, wide, high = str(number), 0.052, h - 0.08
    for i, t in enumerate(n):
        left = x + w / 2 + (i - len(n) / 2) * (wide + 0.018) + 0.009
        for k in DIGITS[int(t)]:
            a, b, c, d = BARS[k]
            s.box(left + a * wide, left + b * wide, y + 0.04 + c * high, y + 0.04 + d * high, 0.005, 0.0068, 'blue', 0)


def anchor(s, w, h):
    s.rod((w / 2, 0.02, 0.02), (w / 2, h - 0.02, 0.02), 0.017, 'rust')
    s.box(0.04, w - 0.04, h / 2 - 0.02, h / 2 + 0.02, 0.005, 0.035, 'rust', 0.005)
    s.ball((w / 2, h / 2, 0.03), 0.045, 'rust', (1, 1, 0.5))


def pot(s, w, h):
    p = [(0.15, 0), (0.15, 0.04), (0.125, 0.06), (0.115, h - 0.12), (0.14, h - 0.1), (0.14, h - 0.06), (0.12, h - 0.05), (0.125, h)]
    for (r0, y0), (r1, y1) in zip(p[:-1], p[1:]):
        if y1 > y0:
            s.rod((w / 2, y0, 0), (w / 2, y1, 0), r0, 'clay', 28, r1=r1)


def d1():
    s = Sheet('d1', 2.2, seed=21)
    door_a(s.item('door_a', 0.02, 0.02, 1.06, 2.15), 1.06, 2.15)
    door_b(s.item('door_b', 1.11, 0.02, 1.06, 2.15), 1.06, 2.15)
    return s


def d2():
    s = Sheet('d2', 2.2, seed=22)
    door_c(s.item('door_c', 0.02, 0.02, 1.06, 2.15), 1.06, 2.15)
    door_d(s.item('door_d', 1.11, 0.02, 1.06, 2.15), 1.06, 2.15)
    return s


def d3():
    s = Sheet('d3', 3.4, seed=23)
    gate_leaf(s.item('gate_leaf', 0.03, 0.03, 1.7, 3.3), 1.7, 3.3)
    portal_leaf(s.item('portal_leaf', 1.77, 0.03, 0.95, 3.1), 0.95, 3.1)
    double_leaf(s.item('double_leaf', 2.76, 0.03, 0.85, 2.45, 0.73), 0.85, 2.45)
    return s


def sh():
    s = Sheet('sh', 2.1, seed=24)
    for i, (n, k, q, m) in enumerate((('shutter_a', 'louvre', 1, 'paint'), ('shutter_b', 'panel', 1, 'paint'), ('shutter_c', 'board', 1, 'paint2'), ('shutter_d', 'louvre', 0.72, 'paint2'))):
        shutter(s.item(n, 0.02 + i * 0.52, 0.02, 0.5, 1.4), 0.5, 1.4, k, q, m)
    vent(s.item('vent', 0.02, 1.46, 0.36, 0.26), 0.36, 0.26)
    for i, n in enumerate(NUMBERS):
        plaque(s.item('plaque', 1.2, 1.46, 0.24, 0.17) if i == 0 else s, i % 3 * 0.29, i // 3 * 0.2, 0.24, 0.17, n)
    anchor(s.item('anchor', 0.42, 1.46, 0.36, 0.6), 0.36, 0.6)
    pot(s.item('pot', 0.84, 1.46, 0.32, 0.55), 0.32, 0.55)
    return s


for f in (d1, d2, d3, sh):
    if not WANT or f.__name__ in WANT:
        f().render()
