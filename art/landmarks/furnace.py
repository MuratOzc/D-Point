"""City, blast furnace of the steel works: hoops and a railed platform round the stack, ring main with tuyeres, gas pipe over to the stoves, stove domes, bleeders, braced hoist, cast house with a louvred ridge and a crane."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lib import IRON, Frame, Kit, M
from low import STEEL, UP, bar, ladder, monitor, wheel

RUST, DARK, BRICK, SHEET = M('zinc', 0x7a4a34, 0.6), M('zinc', 0x3c3a3a, 0.6), M('brick_dark', k=0.9), M('corrugated_rust', k=0.8)
STOVES, Z = (-6.4, 0.0, 6.4), -9.6


def ring(f, y, out):
    """Left and right corner of a leaning wall at a height, `out` metres outside it."""
    pts = []
    for q in (f.at(0, 0), f.at(f.length, 0)):
        r = math.hypot(q[0], q[2])
        c = r - f.lean / math.cos(math.pi / 12) * y + out
        pts.append((q[0] / r * c, y, q[2] / r * c))
    return pts


def stack(k, walls):
    for f in walls:
        on = lambda y: f.at(f.length / 2, y, -0.25 - f.lean * y)
        for y in (5.3, 10.8, 16.3) if k.lod < 2 else ():
            with k.piece('hoop', on(y + 0.3)):
                a, b, c, d, e, g = *ring(f, y, 0.02), *ring(f, y, 0.16), *ring(f, y + 0.4, 0.16)
                k.sheet([a, b, c, d, e, g], [[2, 3, 5, 4], [0, 1, 3, 2]], RUST)
        with k.piece('platform', on(17.0)):
            a, b, c, d = *ring(f, 17.0, 0.0), *ring(f, 17.0, 1.15)
            k.sheet([a, b, c, d], [[2, 3, 1, 0]], DARK, both=k.lod < 2)
            if k.lod < 2:
                e, g = ring(f, 17.18, 1.15)
                k.sheet([c, d, e, g], [[0, 1, 3, 2]], RUST)
                for y in (18.05, 17.6)[:2 - k.lod]:
                    p, q = ring(f, y, 1.1)
                    bar(k, p, q, 0.06, STEEL)
            if k.lod == 0:
                for p, q in zip(ring(f, 17.0, 1.1)[:1], ring(f, 18.05, 1.1)[:1]):
                    bar(k, p, q, 0.06, STEEL)
                bar(k, ring(f, 15.9, 0.0)[0], ring(f, 17.0, 1.05)[0], 0.1, RUST)
        with k.piece('main', on(4.4)):
            p, q = ring(f, 4.5, 1.25)
            p, q = [tuple(i + (i - j) * 0.05 for i, j in zip(*e)) for e in ((p, q), (q, p))]
            k.tube([p, q], 0.42, k.n(8, 5, 4), RUST)
        if k.lod < 2:
            with k.piece('tuyere', on(4.4)):
                m = [(i + j) / 2 for i, j in zip(p, q)]
                n = [(i + j) / 2 for i, j in zip(*ring(f, 2.3, 0.5))]
                bar(k, m, n, 0.24, DARK)
                if k.lod == 0:
                    bar(k, n, [(i + j) / 2 for i, j in zip(*ring(f, 2.0, -0.1))], 0.3, RUST)
                c = f.length / 2
                k.solid(f, (c - 0.16, c + 0.16), (1.9, 4.0), (-0.3, 0.75), 'sheet')


def top(k):
    n = k.n(10, 6, 4)
    with k.piece('uptake', (0.0, 23.5, -1.9)):
        k.lathe(Frame((0, 24.2, 0), *UP), [(1.25, 0), (1.25, 0.9), (0.85, 1.4), (0.85, 2.7)], n, RUST, smooth=40)
        k.tube([(0, 26.4, 0), (0, 27.3, -1.2), (0, 27.2, -3.2), (0, 25.6, -6.4), (0, 23.4, Z)] if k.lod < 2 else [(0, 26.2, 0), (0, 27.4, -2.2), (0, 23.4, Z)], 0.72, n, RUST)
    for x in (-1.9, 1.9):
        with k.piece('bleeder', (x, 23.5, 1.1)):
            k.lathe(Frame((x, 23.0, 1.0), *UP), [(0.26, 0), (0.26, 5.6), (0.5, 5.8), (0.0, 6.3)], k.n(7, 5, 3), DARK, lid=False, smooth=50)
            if k.lod == 0:
                bar(k, (x, 26.2, 1.0), (0, 24.8, 0), 0.07, STEEL)


def stoves(k):
    for i, x in enumerate(STOVES):
        g = Frame((x, 0, Z), *UP)
        with k.piece('dome', (x, 19.5, Z)):
            k.lathe(g.sub(0, 21), [(2.5, -0.35), (2.62, -0.3), (2.3, 1.0), (1.4, 1.7), (0.0, 2.0)] if k.lod < 2 else [(2.6, 0), (1.9, 1.4), (0, 2.0)], k.n(16, 10, 7), RUST, lid=False, smooth=60)
        for j, y in enumerate((5.25, 10.5, 15.75)) if k.lod < 2 else ():
            with k.piece('hoop', (x, y - 1.5, Z)):
                k.lathe(g.sub(0, y), [(2.5, -0.18), (2.62, -0.18), (2.62, 0.18), (2.5, 0.18)] if k.lod == 0 else [(2.62, -0.18), (2.62, 0.18)], k.n(14, 8), DARK, lid=False, smooth=30)
        for y0, y1 in ((0.4, 5.2), (5.2, 10.5), (10.5, 15.8), (15.8, 21.0)) if i == 0 else ():
            with k.piece('ladder', (x, (y0 + y1) / 2, Z)):
                ladder(k, g.sub(0, 0, 2.5), 0, y0, y1, STEEL, 0.2)
    with k.piece('blast', (-3.0, 2.6, Z + 1.0)):
        k.tube([(-6.4, 4.6, Z + 3.1), (6.4, 4.6, Z + 3.1)], 0.5, k.n(8, 5, 4), RUST, caps=True)
        k.tube([(0, 4.6, Z + 3.1), (0, 4.5, -5.6)], 0.42, k.n(8, 5, 4), RUST)
        for x in STOVES if k.lod < 2 else ():
            k.tube([(x, 4.6, Z + 3.1), (x, 4.6, Z + 2.3)], 0.42, k.n(8, 5), RUST)


def hoist(k):
    """Braces and the sheave of the skip hoist on the left."""
    for i in range(4):
        y0, y1 = 5.6 * i + 0.1, 5.6 * (i + 1) - 0.1
        for z in (-1.5, 1.5) if k.lod < 2 else ():
            with k.piece('brace', (-9, (y0 + y1) / 2, z)):
                bar(k, (-9, y0, z), (-9, y1, -z), 0.12, DARK)
                bar(k, (-9, y1 - 0.1, z), (-9, y1 - 0.1, 0), 0.2, DARK)
    with k.piece('sheave', (-6.6, 22.2, 0)):
        for z in (-0.5, 0.5):
            bar(k, (-8.3, 22.3, z), (-7.4, 24.4, z), 0.16, DARK)
            bar(k, (-6.2, 22.3, z), (-7.4, 24.4, z), 0.16, DARK)
        wheel(k, Frame((-7.4, 24.4, 0), *UP), 0.95, DARK, 6, 0.14, 0.2, (12, 8, 5))
        if k.lod < 2:
            bar(k, (-8.35, 24.4, 0), (-8.8, 1.0, 0), 0.04, IRON)


def cast_house(k, w):
    for f in w:
        n = f.length
        for s in (0.35, n / 2 if not 5.4 < n / 2 < 12.6 or n == 15 else n - 0.35, n - 0.35) if k.lod < 2 else ():
            if any(o['s0'] - 0.4 < s < o['s1'] + 0.4 for o in f.openings):
                continue
            with k.piece('pier', f.at(s, 1.6, -0.2)):
                k.box(f, (s - 0.35, s + 0.35), (0, 3.4), (0, 0.2), BRICK, foot=False)
            with k.piece('pier', f.at(s, 5.0, -0.2)):
                k.box(f, (s - 0.35, s + 0.35), (3.4, 6.7), (0, 0.2), BRICK, foot=False)
        for i in range(3 if k.lod < 2 else 0):
            a, b = n * i / 3, n * (i + 1) / 3
            with k.piece('beam', f.at((a + b) / 2, 6.6, -0.2)):
                k.box(f, (a, b), (6.45, 6.8), (0, 0.24), M('concrete', k=0.8))
    monitor(k, -8.6, 8.6, 4, 10.3, 2.4, 1.0, M('orna', k=0.6), SHEET, 0.35, 0.6, RUST, 13.0)
    if k.lod == 2:
        return
    for x, z in ((-2.2, 9.4), (2.2, 9.4), (2.2, 16.6), (-6.8, 9.4)):
        with k.piece('girder', (x, 8.7, z)):
            bar(k, (x - 2.2, 6.9, z), (x + 2.2, 6.9, z), 0.45, STEEL, 0.25)
            bar(k, (x, 6.9, z), (x, 8.7, z), 0.16, STEEL)
    with k.piece('crane', (2.2, 8.7, 9.4)):
        bar(k, (1.2, 7.3, 6.2), (1.2, 7.3, 19.8), 0.7, M('paint', 0xc99a22, 0.8), 0.35)
        bar(k, (1.2, 7.0, 12.0), (1.2, 4.9, 12.0), 0.06, IRON)
        k.block(Frame((1.2, 4.4, 12.0), *UP), 0.5, 0.6, 0.3, STEEL)


def build(k):
    w = [k.wall(i) for i in range(16)]
    stack(k, w[:12])
    top(k)
    stoves(k)
    hoist(k)
    cast_house(k, w[12:])


if __name__ == '__main__':
    Kit('furnace', 'city').finish(build)
