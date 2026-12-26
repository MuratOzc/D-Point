"""Coast, lighthouse: red bands, corbelled gallery with a railing, glass lantern with a lamp, wind vane, door case."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np

from lib import GILT, IRON, Frame, Kit, M
from low import STONE, bar, glazed, surround

RED, BLACK = M('stucco', 0x9e2c1e, 1.0), M('zinc', 0x2c3032, 0.6)
UP = ((1, 0, 0), (0, 1, 0), (0, 0, 1))
SIDES = 14


def rim(f, y, out):
    """Left and right corner of a leaning wall at a height."""
    pts = []
    for p in (f.o, f.o + f.x * f.length):
        q = np.array((p[0], 0, p[2]))
        r = np.linalg.norm(q)
        pts.append(q / r * (r - f.lean / math.cos(math.pi / SIDES) * y + out) + (0, y, 0))
    return pts


def bands(k, f):
    for y0, y1, on in ((6.2, 9.0, 7), (14.2, 17.0, 15), (22.2, 23.3, 22.7)):
        with k.piece('band', f.at(f.length / 2, on, -0.35 - f.lean * on)):
            (a, b), (d, c) = rim(f, y0, 0.03), rim(f, y1, 0.03)
            k.sheet([a, b, c, d], [[0, 1, 2, 3]], RED)


def gallery(k, f):
    with k.piece('gallery', f.at(f.length / 2, 23.6, -0.35 - f.lean * 23.6)):
        rows = [rim(f, y, o) for y, o in ((23.3, 0.02), (23.55, 0.18), (23.75, 0.5), (24.0, 0.8), (24.16, 0.8), (24.16, 0.3))]
        rows = rows if k.lod == 0 else [rows[0], rows[3], rows[4], rows[5]]
        k.sheet([p for r in rows for p in r], [[2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2] for i in range(len(rows) - 1)], STONE, smooth=20)
        if k.lod < 2:
            (a, b) = rim(f, 24.16, 0.72)
            for y in (1.05, 0.7, 0.35) if k.lod == 0 else (1.05, 0.5):
                bar(k, a + (0, y, 0), b + (0, y, 0), 0.05, BLACK)
            bar(k, a, a + (0, 1.05, 0), 0.07, BLACK)


def lantern(k, w):
    for f in w:
        n = f.length
        with k.piece('pane', f.at(n / 2 - 0.3, 25.5, -0.05)):
            k.box(f, (-0.03, n + 0.03), (24.2, 24.95), (0, 0.06), RED, foot=False)
            glazed(k, f, 'lead', [(0, 24.95), (0, 26.8), (n, 26.8), (n, 24.95)], 0.05, (0, 24.95, 1.3, 1.85), slot='none')
            if k.lod < 2:
                bar(k, f.at(0, 24.95, 0.05), f.at(0, 26.85, 0.05), 0.1, BLACK)
    with k.piece('cap', (0.6, 27.9, 0.9)):
        g = Frame((0, 0, 0), *UP)
        k.lathe(g, [(1.5, 26.78), (1.82, 26.86), (1.82, 26.98), (1.42, 27.06)], k.n(20, 10, 10), RED, lid=False, smooth=30)
        k.lathe(g, [(0.42, 28.0), (0.42, 28.4), (0.6, 28.45), (0.22, 28.8), (0.05, 29.0), (0.03, 30.6)] if k.lod < 2 else [(0.5, 28.0), (0, 30.2)], k.n(8, 6, 4), RED, lid=False, smooth=40)
        if k.lod == 2:
            return
        vane = g.sub(0, 29.9, 0, 40)
        k.prism(vane, [(-0.8, 0.0), (-0.45, 0.1), (0.35, 0.1), (0.35, 0), (0.7, 0.14), (0.35, 0.28), (0.35, 0.18), (-0.45, 0.18), (-0.8, 0.28)], (-0.02, 0.02), GILT)
        for t in (0, 90):
            q = g.sub(0, 29.5, 0, t)
            bar(k, q.at(-0.45, 0), q.at(0.45, 0), 0.04, IRON)


def door(k, f):
    if k.lod == 2:
        return
    with k.piece('door', f.at(0.1, 2.6, -0.4)):
        c = 0.75
        k.prism(f, [(c - 1.05, 2.35), (c + 1.05, 2.35), (c, 3.15)], (0, 0.25), STONE)
        for e in (-1, 1):
            k.box(f, (c + e * 0.74 - 0.14, c + e * 0.74 + 0.14), (0, 2.35), (0, 0.24), STONE, foot=False)


def build(k):
    w = [k.wall(i) for i in range(24)]
    for f in w[:SIDES]:
        bands(k, f)
        gallery(k, f)
    lantern(k, w[SIDES:])
    door(k, w[0])


if __name__ == '__main__':
    Kit('faro', 'coast').finish(build)
