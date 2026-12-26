"""Coast, warehouse at the harbour: stone gate cases with keystones, iron canopies, pilasters, dentils, a hoist house over the middle gate, ridge vents, round gable windows, wall anchors and guard stones."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lib import IRON, Frame, Kit, M, arc
from low import DARK, STEEL, STONE, UP, band, bar, gable, glazed, lamp, surround
from parts import round_arch

WALL, TILES, OAK, RUST = M('stucco', 0xd8e4ff, 2.3, 'wall'), M('tile'), M('timber', 0x9a7a58, 0.9), M('corrugated_rust', k=0.9)
RISE = 2.7 / 7.5


def gate(k, f, a, b, canopy=True):
    with k.piece('gate', f.at(b + 0.3, 2.0, -0.2)):
        for s0, s1 in ((a - 0.45, a), (b, b + 0.45)):
            k.box(f, (s0, s1), (0, 3.3), (0, 0.16), STONE, foot=False)
            if k.lod < 2:
                k.box(f, (s0 - 0.05, s1 + 0.05), (0, 0.6), (0, 0.24), DARK, foot=False)
    with k.piece('lintel', f.at((a + b) / 2, 3.7, -0.2)):
        k.box(f, (a - 0.55, b + 0.55), (3.3, 3.78), (0, 0.22), STONE)
        c = (a + b) / 2
        if k.lod < 2:
            k.prism(f, [(c - 0.2, 3.24), (c + 0.2, 3.24), (c + 0.34, 3.9), (c - 0.34, 3.9)], (0, 0.25), STONE)
    if canopy:
        with k.piece('canopy', f.at((a + b) / 2, 4.4, -0.2)):
            y, d = 4.55, 1.7
            q = [f.at(a - 0.4, y, 0), f.at(b + 0.4, y, 0), f.at(b + 0.4, y - 0.45, d), f.at(a - 0.4, y - 0.45, d)]
            t = [p + (0, 0.05, 0) for p in q]
            k.sheet(t + q, [[3, 2, 1, 0], [4, 5, 6, 7], [7, 6, 2, 3]], RUST, smooth=5)
            for s in (a - 0.25, (a + b) / 2, b + 0.25) if k.lod < 2 else ():
                bar(k, f.at(s, y - 0.06, 0), f.at(s, y - 0.5, d - 0.05), 0.08, IRON)
                bar(k, f.at(s, y - 0.75, 0.02), f.at(s, y - 0.36, d * 0.7), 0.06, IRON)
    for s in (a - 0.35, b + 0.35) if k.lod == 0 else ():
        with k.piece('guard', f.at(s + (-0.4 if s < a else 0.4), 0.4, -0.2)):
            k.lathe(f.sub(s, 0, 0.02), [(0.24, 0), (0.2, 0.5), (0.1, 0.68)], 7, DARK, smooth=50)


def pilasters(k, f, at):
    for s in at:
        with k.piece('pilaster', f.at(s, 1.5, -0.2)):
            k.box(f, (s - 0.3, s + 0.3), (0, 3.2), (0, 0.14), WALL, foot=False)
            if k.lod < 2:
                k.box(f, (s - 0.38, s + 0.38), (0, 0.7), (0, 0.2), STONE, foot=False)
        with k.piece('pilaster', f.at(s, 4.8, -0.2)):
            k.box(f, (s - 0.3, s + 0.3), (3.2, 5.7), (0, 0.14), WALL, foot=False)
            if k.lod < 2:
                k.box(f, (s - 0.4, s + 0.4), (5.7, 5.92), (0, 0.24), STONE)
            if k.lod == 0:
                k.box(f, (s - 0.04, s + 0.04), (4.05, 4.7), (0.14, 0.19), IRON, foot=False)
                k.box(f, (s - 0.1, s + 0.1), (4.31, 4.45), (0.14, 0.21), IRON, foot=False)


def eaves(k, f):
    n = 6
    for i in range(n):
        a, b = f.length * i / n, f.length * (i + 1) / n
        with k.piece('eaves', f.at((a + b) / 2, 6.2, -0.2)):
            band(k, f, a, b, 5.95, 'dentil', 0.08, 0.36, out=0.12)
            if k.lod < 2:
                bar(k, f.at(a, 6.28, 0.5), f.at(b, 6.28, 0.5), 0.13, STEEL)
    for s in (1.1, f.length - 1.1) if k.lod < 2 else ():
        with k.piece('downpipe', f.at(s, 3.0, -0.2)):
            bar(k, f.at(s, 0.2, 0.12), f.at(s, 5.9, 0.12), 0.11, STEEL)
            bar(k, f.at(s, 5.88, 0.12), f.at(s, 6.24, 0.5), 0.11, STEEL)


def windows(k, f):
    for o in f.openings:
        if o['kind'] == 'arch' and k.lod < 2:
            s = (o['s0'] + o['s1']) / 2
            with k.piece('frame', f.at(s, 5.75, -0.2)):
                surround(k, f.sub(s, 3.4), round_arch(1.8, 1.1, k.n(8, 5)), 0.14, 0.24)
                k.box(f, (s - 1.2, s + 1.2), (3.18, 3.4), (0, 0.26), STONE)


def hoist(k, f, s):
    """A small house on the eaves with a beam, a wheel and a rope."""
    with k.piece('hoist', f.at(s, 7.0, -1.4)):
        g = f.sub(s, 6.2, 0.25)
        k.prism(g, [(-1.15, 0), (1.15, 0), (1.15, 1.9), (0, 2.75), (-1.15, 1.9)], (-3.4, 0), WALL)
        glazed(k, g, 'lead', [(-0.6, 0.2), (-0.6, 1.75), (0.6, 1.75), (0.6, 0.2)], 0.03, slot='none')
        k.mould(g, [(-1.5, 1.72), (0, 2.85), (1.5, 1.72)], [(0, -3.6), (0, 0.4), (0.12, 0.4), (0.12, -3.6)], TILES)
        if k.lod < 2:
            surround(k, g, [(-0.6, 0.2), (-0.6, 1.75), (0.6, 1.75), (0.6, 0.2)], 0.12, 0.18, OAK)
            for e in (-1, 1):
                bar(k, g.at(e * 0.95, -0.7, 0.0), g.at(e * 0.95, 0.05, 0.0), 0.14, OAK)
            k.box(g, (-0.11, 0.11), (2.08, 2.36), (0, 1.5), OAK)
            k.lathe(Frame(g.at(-0.06, 1.9, 1.25), g.z, g.x, g.y), [(0.2, 0), (0.2, 0.12)], k.n(10, 6), IRON)
            bar(k, g.at(0, 1.75, 1.43), g.at(0, -1.5, 1.43), 0.04, M('timber', 0xd8c49a, 1.0))
            k.lathe(g.sub(0, -1.85, 1.43), [(0.04, 0), (0.13, 0.2), (0.03, 0.36)], k.n(6, 4), IRON, lid=False)


def build(k):
    w = [k.wall(i) for i in range(4)]
    for a, b in ((5.9, 9.3), (28.7, 32.1)):
        gate(k, w[0], a, b)
    gate(k, w[0], 17.3, 20.7, False)
    gate(k, w[2], 11.6, 15.0)
    pilasters(k, w[0], (12.2, 25.8))
    pilasters(k, w[2], (6.7, 18.1, 25.2, 31.3))
    for f in w:
        windows(k, f)
    for f in (w[0], w[2]):
        eaves(k, f)
    hoist(k, w[0], 19.0)
    for f in (w[1], w[3]):
        pilasters(k, f, (7.5,))
        gable(k, f, 7.5, 6.4, 2.7, STONE, 0.18, 0.3, 0.4)
        with k.piece('round', f.at(6.2, 7.2, -0.2)):
            g, r = f.sub(7.5, 7.45), 0.72
            ring = arc(0, 0, r, 360, 0, k.n(14, 8, 5))[:-1]
            glazed(k, g, 'roundel', ring, 0.03, (-r, -r * 1.11, 2 * r, 2.22 * r))
            if k.lod < 2:
                surround(k, g, ring + ring[:1], 0.16, 0.22)
    for x in (-12.6, 0.0, 12.6):
        with k.piece('vent', (x, 8.8, 0.4)):
            g = Frame((x, 8.5, 0), *UP)
            for e in (-1, 1):
                q = Frame((x, 8.5, e * 0.7), (e, 0, 0), (0, 1, 0), (0, 0, e))
                glazed(k, q, 'louvre', [(-1.1, 0), (-1.1, 1.35), (1.1, 1.35), (1.1, 0)], 0.0, slot='none')
                q = Frame((x + e * 1.1, 8.5, 0), (0, 0, -e), (0, 1, 0), (e, 0, 0))
                k.sheet([q.at(*p, 0) for p in ((-0.7, 0), (0.7, 0), (0.7, 1.35), (0, 1.85), (-0.7, 1.35))], [[0, 1, 2, 3, 4]], WALL)
            k.prism(Frame((x, 8.5, 0), (0, 0, -1), (0, 1, 0), (1, 0, 0)), [(-0.95, 1.18), (0, 1.86), (0.95, 1.18), (0.95, 1.3), (0, 2.0), (-0.95, 1.3)], (-1.35, 1.35), TILES, smooth=10)
    for s in (5.0, 10.2, 27.8, 33.0) if k.lod < 2 else ():
        with k.piece('lamp', w[0].at(s, 2.6, -0.2)):
            lamp(k, w[0], s, 2.9)


if __name__ == '__main__':
    Kit('magazzino', 'coast').finish(build)
