"""Coast, grain silo in the harbour: steel hoops on the tubes, bucket elevators up the front, spouts from the head house, railings, caged ladder, canopy, loading hoppers and the big letters on the roof."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lib import IRON, Frame, Kit, M
from low import PALE, STEEL, UP, bar, ladder, lamp, letter, rail

RUST, SHEET, RED = M('zinc', 0x7a4a34, 0.7), M('corrugated', k=0.9), M('paint', 0xa8321e, 1.0)
ROWS, R = (-13.0, -6.5, 0.0, 6.5, 13.0), 3.15


def tubes(k):
    for e in (-1, 1):
        for z in ROWS:
            g = Frame((e * 5, 0, z), *UP)
            a = 90 if e > 0 else 270
            for y in (4.0, 12.2, 20.4) if k.lod < 2 else ():
                with k.piece('hoop', (e * 5, y + 0.2, z)):
                    k.lathe(g.sub(0, y), [(R + 0.12, 0), (R + 0.12, 0.24), (R, 0.24)] if k.lod == 0 else [(R + 0.12, 0), (R + 0.12, 0.24)], k.n(9, 6), RUST, a - 95, a + 95, smooth=60, lid=False)
            with k.piece('crown', (e * 5, 23.5, z)):
                k.lathe(g.sub(0, 24.1), [(R, -0.3), (R + 0.3, 0), (R + 0.3, 0.5), (R, 0.52)] if k.lod == 0 else [(R + 0.25, -0.2), (R + 0.25, 0.5)], k.n(10, 7, 4), M('concrete'), a - 95, a + 95, smooth=40, lid=False)
                if k.lod < 2:
                    rail(k, [(e * 7.6, 24.6, z - 3.2), (e * 7.6, 24.6, z + 3.2)], 1.05, STEEL, 2.1)
            if k.lod < 2:
                with k.piece('hopper', (e * 5, 6.0, z)):
                    h = Frame((e * (5 + R), 0, z), *UP)
                    k.lathe(h, [(0.16, 4.2), (0.2, 4.7), (0.62, 5.6), (0.62, 6.2), (0.0, 6.6)], k.n(8, 5), STEEL, lid=False, smooth=40)
                    if k.lod == 0:
                        bar(k, h.at(e * 0.5, 5.7, 0), h.at(-e * 0.05, 7.4, 0), 0.08, RUST)


def front(k, f, up):
    for s in (0.75, 1.55):
        for y0, y1 in ((0.3, 8.0), (8.0, 16.0), (16.0, 24.3)):
            with k.piece('elevator', f.at(s, (y0 + y1) / 2, -0.25)):
                k.box(f, (s - 0.3, s + 0.3), (y0, y1), (0, 0.55), STEEL)
                for y in (y0 + 2, y0 + 5) if k.lod == 0 else ():
                    k.box(f, (s - 0.36, s + 0.36), (y, y + 0.14), (0, 0.62), RUST)
                if y0 < 1:
                    k.solid(f, (s - 0.3, s + 0.3), (y0, y1), (0, 0.55), 'sheet')
    with k.piece('elevator', up.at(0.7, 30.9, -0.15)):
        k.box(up, (-0.35, 1.05), (24.2, 34.6), (0.1, 0.95), STEEL)
        k.box(up, (-0.55, 1.25), (34.4, 35.7), (-0.2, 1.15), PALE, taper=0.2)
    with k.piece('canopy', f.at(4.5, 5.2, -0.25)):
        q = [f.at(2.0, 5.3, 0), f.at(7.0, 5.3, 0), f.at(7.0, 4.9, 2.4), f.at(2.0, 4.9, 2.4)]
        k.sheet(q + [p + (0, 0.08, 0) for p in q], [[7, 6, 5, 4], [0, 1, 2, 3], [3, 2, 6, 7]], SHEET, smooth=5)
        for s in (2.2, 6.8) if k.lod < 2 else ():
            bar(k, f.at(s, 5.0, 2.2), f.at(s, 7.2, 0), 0.07, STEEL)
    for y0, y1 in ((2.4, 8.0), (8.0, 16.0), (16.0, 25.4)):
        with k.piece('ladder', f.at(7.9, (y0 + y1) / 2, -0.25)):
            ladder(k, f, 7.9, y0, y1, STEEL, 0.25)
            for i in range(round((y1 - y0) / 1.9)) if k.lod == 0 else ():
                y = y0 + 0.9 + i * 1.9
                hoop = [(7.55, 0.25), (7.5, 0.65), (7.9, 0.95), (8.3, 0.65), (8.25, 0.25)]
                for (a, c), (b, d) in zip(hoop, hoop[1:]):
                    bar(k, f.at(a, y, c), f.at(b, y, d), 0.045, STEEL)
    for s in (2.0, 7.2):
        with k.piece('lamp', f.at(s, 4.0, -0.25)):
            lamp(k, f, s, 4.3)


def head(k, w):
    """Spouts from the tower to the tubes, railing and mast on its roof."""
    n = k.n(7, 5, 3)
    for e, f in ((1, w[9]), (-1, w[11])):
        for i, z in enumerate((13.0, 6.5, 0.0)):
            s = 1.5 + i * 1.3 if e > 0 else 4.5 - i * 1.3
            with k.piece('spout', f.at(s, 29.3, -0.15)):
                p = f.at(s, 29.9 - i * 0.25, 0.0)
                k.tube([p, p + (e * 0.55, -0.1, 0), (e * 5.2, 25.4, z), (e * 5.2, 24.5, z)], 0.2, n, STEEL)
    if k.lod == 0:
        for f in w[8:12]:
            with k.piece('rail', f.at(3.0, 32.9, -0.15)):
                rail(k, [f.at(0, 33.4, -0.1), f.at(6, 33.4, -0.1)], 0.9, STEEL, 2.0)
    with k.piece('mast', w[10].at(4.8, 32.6, -0.15)):
        bar(k, (-2.2, 33.2, 10.6), (-2.2, 38.6, 10.6), 0.09, STEEL)
        if k.lod < 2:
            bar(k, (-2.9, 37.2, 10.6), (-1.5, 37.2, 10.6), 0.05, STEEL)


def sign(k, f):
    """MOLINO in steel letters on the roof of the gallery; the N has come loose."""
    g = f.sub(0, 29.7, -3.2)
    for i, c in enumerate('MOLINO'):
        s = 7.2 + i * 3.8
        with k.piece('sign', f.at(s + 1.2, 28.75, -2.4)):
            q = g.sub(s, 0).roll(-13).sub(0.1, -0.15) if c == 'N' else g.sub(s, 0)
            letter(k, q, c, 2.3, 2.9, 0.42, RED)
            if k.lod < 2:
                for y in (0.35, 2.4):
                    bar(k, g.at(s - 0.7, y, -0.32), g.at(s + 3.1, y, -0.32), 0.09, STEEL)
                for x in (0.2, 2.1):
                    bar(k, g.at(s + x, -0.75, -0.32), g.at(s + x, 2.7, -0.32), 0.09, STEEL)
                    bar(k, g.at(s + x, -0.85, -1.9), g.at(s + x, 2.2, -0.34), 0.07, STEEL)


def build(k):
    w = [k.wall(i) for i in range(12)]
    tubes(k)
    front(k, w[0], w[8])
    head(k, w)
    sign(k, w[5])


if __name__ == '__main__':
    Kit('silos', 'coast').finish(build)
