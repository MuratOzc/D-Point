"""Valley, crusher house of the quarry works (site D): concrete frame, dust cyclone with its pipes, hoist beam, stairs to the top floor, gate canopy, roof ventilators."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np

from lib import Frame, Kit, M
from low import bar, climb, flight, rail

RIB, STEEL, RUST, DECK = M('concrete', slot='wall', k=0.82), M('zinc', 0x5f5a54, 0.7), M('corrugated_rust', k=0.9), M('zinc', 0x4a4540, 0.6)
UP = ((1, 0, 0), (0, 1, 0), (0, 0, 1))


def frame(k, f):
    n = f.length
    for y0, y1 in zip(f.levels, f.levels[1:]):
        for s0, s1 in ((0, n / 2), (n / 2, n)):
            with k.piece('ribs', f.at((s0 + s1) / 2 + (1.6 if s1 == n else -1.6), (y0 + y1) / 2, -0.1)):
                a = -0.16 if s0 == 0 else n - 0.5
                k.box(f, (a, a + 0.66), (y0, y1), (0, 0.16), RIB, foot=False)
                k.box(f, (max(s0, 0.5), min(s1, n - 0.5)), (y1 - 0.42, y1 - 0.02), (0, 0.13), RIB)


def pipe(k, pts, r, mat, n=(10, 6, 4)):
    k.tube(pts, r, k.n(*n), mat)


def cyclone(k, f):
    """Dust separator on brackets at the right end of the front."""
    s, d = 8.0, 1.35
    with k.piece('cyclone', f.at(8.0, 9.4, -0.1)):
        g = f.sub(s, 0, d)
        k.lathe(g, [(0.16, 5.6), (0.16, 6.1), (0.95, 8.6), (0.95, 10.4), (0.5, 10.75), (0.5, 11.2)], k.n(14, 9, 6), STEEL, smooth=30)
        k.lathe(g, [(0.9, 8.5), (1.05, 8.55), (1.05, 8.7), (0.9, 8.75)], k.n(14, 9, 6), STEEL, lid=False) if k.lod == 0 else None
        pipe(k, [g.at(0, 11.1), g.at(0, 12.2), g.at(-0.5, 12.9), g.at(-1.6, 13.1, -1.2), g.at(-1.6, 12.2, -1.9)], 0.34, STEEL)
        pipe(k, [f.at(s - 0.6, 9.9, 0.0), f.at(s - 0.6, 9.9, d)], 0.36, STEEL)
        for y in (8.3, 10.2) if k.lod < 2 else ():
            for e in (-0.8, 0.8):
                bar(k, f.at(s + e * 0.9, y, 0), f.at(s + e * 0.9, y, d + 0.3), 0.14, STEEL)
                bar(k, f.at(s + e * 0.9, y - 1.1, 0), f.at(s + e * 0.9, y, d), 0.1, STEEL)


def hoist(k, f):
    with k.piece('hoist', f.at(4.5, 11.4, -0.1)):
        k.box(f, (4.41, 4.59), (11.02, 11.06), (0, 2.3), DECK)
        k.box(f, (4.41, 4.59), (11.28, 11.32), (0, 2.3), DECK)
        k.box(f, (4.48, 4.52), (11.06, 11.28), (0, 2.3), DECK)
        if k.lod < 2:
            bar(k, f.at(4.5, 12.0, 0), f.at(4.5, 11.3, 2.0), 0.08, DECK)
            k.box(f, (4.3, 4.7), (10.55, 11.0), (1.55, 1.95), STEEL)
            bar(k, f.at(4.5, 6.2, 1.75), f.at(4.5, 10.6, 1.75), 0.04, DECK)
            k.box(f, (4.4, 4.6), (5.8, 6.2), (1.65, 1.85), DECK)


def canopy(k, f):
    if k.lod == 2:
        return
    with k.piece('canopy', f.at(1.9, 4.2, -0.1)):
        q = [f.at(2.1, 4.05, 1.7), f.at(6.9, 4.05, 1.7), f.at(6.9, 4.55, 0), f.at(2.1, 4.55, 0)]
        k.sheet(q, [[0, 1, 2, 3]], RUST, both=True)
        for s in (2.3, 4.5, 6.7):
            bar(k, f.at(s, 4.0, 1.65), f.at(s, 4.5, 0), 0.09, DECK)
            bar(k, f.at(s, 3.3 if s != 4.5 else 4.3, 0), f.at(s, 4.08, 1.3), 0.07, DECK)


def way_up(k, f):
    """Steel stairs on the left side, a landing with a door on each floor."""
    if k.lod == 2:
        return
    d, turn = 0.75, 1.15
    for j, (y0, y1) in enumerate(((0, 4.0), (4.0, 8.0))):
        a, b = (1.4, 6.4) if j == 0 else (6.4, 1.4)
        with k.piece('stairs', f.at(3.9 if j else 4.2, y0 + 3.4, -0.1)):
            flight(k, f.at(a, y0, d), f.at(b, y1, d), 0.9, f.z, DECK, 0.28)
            e = 1 if b > a else -1
            x0, x1 = sorted((b, b + e * turn))
            k.box(f, (x0, x1), (y1 - 0.08, y1), (0, 1.25), DECK)
            rail(k, [f.at(b + e * turn, y1, 0.05), f.at(b + e * turn, y1, 1.2), f.at(b, y1, 1.2)], 1.05, DECK, 1.3, 0.05)
            bar(k, f.at((x0 + x1) / 2, y1 - 1.2, 0), f.at((x0 + x1) / 2, y1 - 0.06, 1.1), 0.1, DECK)
            if not j:
                climb(k, f, (a, y0), (b, y1), d, 0.9, 'sheet')
    with k.piece('door', f.at(1.0, 9.4, -0.1)):
        k.box(f, (0.55, 1.45), (8.0, 10.05), (0, 0.06), M('paint', slot='paint'))
        for x0, x1, y0, y1 in ((0.45, 0.55, 8, 10.15), (1.45, 1.55, 8, 10.15), (0.45, 1.55, 10.05, 10.15)):
            k.box(f, (x0, x1), (y0, y1), (0, 0.1), DECK, foot=False)


def roof(k):
    slope = lambda z: 12.2 + (4 - z) / 8 * 1.6
    for i, (x, z) in enumerate(((-2.6, 1.6), (0.6, -1.4))):
        with k.piece('fan', (x, slope(z) - 0.1, z)):
            g = Frame((x, slope(z) - 0.2, z), *UP)
            k.block(g, 1.1, 0.5, 1.1, STEEL, foot=False)
            k.lathe(g, [(0.42, 0.5), (0.42, 1.2), (0.72, 1.25), (0.0, 1.75)], k.n(10, 6, 4), STEEL, lid=False, smooth=30)
    if k.lod < 2:
        with k.piece('rod', (4.0, slope(-3.4), -3.4)):
            bar(k, (4.1, 13.4, -3.5), (4.1, 16.4, -3.5), 0.05, DECK)
    f = k.wall(0)
    for s0, s1 in ((-0.3, 4.5), (4.5, 9.3)):
        with k.piece('fascia', f.at((s0 + s1) / 2, 11.9, -0.1)):
            k.box(f, (s0, s1), (11.86, 12.26), (0.3, 0.42), DECK)


def bunker(k, f):
    """Chute that fills the lorries at the back."""
    with k.piece('chute', f.at(6.9, 5.2, -0.1)):
        g = f.sub(6.9, 0)
        c = [g.at(x, y, d) for x, y, d in ((-0.9, 6.6, 0), (0.9, 6.6, 0), (0.9, 6.6, 1.5), (-0.9, 6.6, 1.5), (-0.35, 4.3, 0.55), (0.35, 4.3, 0.55), (0.35, 4.3, 1.25), (-0.35, 4.3, 1.25), (-0.35, 4.05, 0.65), (0.35, 4.05, 0.65), (0.35, 4.05, 1.3), (-0.35, 4.05, 1.3))]
        k.sheet(c, [[7, 3, 0, 4], [6, 2, 3, 7], [5, 1, 2, 6], [4, 0, 1, 5], [11, 7, 4, 8], [10, 6, 7, 11], [9, 5, 6, 10], [8, 4, 5, 9]], RUST, smooth=10)
        k.box(g, (-1.0, 1.0), (6.55, 6.75), (0, 1.6), DECK)
        if k.lod < 2:
            for e in (-0.95, 0.95):
                bar(k, g.at(e, 5.0, 0), g.at(e, 6.55, 1.4), 0.12, DECK)


def build(k):
    w = [k.wall(i) for i in range(4)]
    for f in w if k.lod < 2 else ():
        frame(k, f)
    cyclone(k, w[0])
    hoist(k, w[0])
    canopy(k, w[0])
    way_up(k, w[3])
    bunker(k, w[2])
    roof(k)


if __name__ == '__main__':
    Kit('crusher', 'valley').finish(build)
