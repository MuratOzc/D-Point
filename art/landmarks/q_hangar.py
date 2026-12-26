"""Desert, hangar of the airfield: steel frames outside, door rail with rollers, glass band over the doors, roof vents and lights, wind sock, tank and ladder."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lib import IRON, Frame, Kit, M
from low import bar

STEEL, RUST, GLASS, PALE, ORANGE = M('zinc', 0x7c868b, 0.8), M('corrugated_rust', k=0.9), M('zinc', 0x46535d, 0.7), M('zinc', 0xb9bcb4, 0.9), M('stucco', 0xc2541c, 1.0)
UP = ((1, 0, 0), (0, 1, 0), (0, 0, 1))
ARCH = [(16.0, 5.6), (13.86, 8.6), (8.0, 10.8), (0.0, 11.6), (-8.0, 10.8), (-13.86, 8.6), (-16.0, 5.6)]


def ribs(k):
    """Steel arches over the sheet, each piece on the roof plate it lies on."""
    for z in (-12.7, -4.3, 4.3, 12.7) if k.lod < 2 else (-12.7, 12.7):
        inner = -0.4 if z > 0 else 0.4
        for (x0, y0), (x1, y1) in zip(ARCH, ARCH[1:]):
            with k.piece('rib', ((x0 + x1) / 2, (y0 + y1) / 2 - 0.05, z + inner)):
                bar(k, (x0, y0 + 0.12, z), (x1, y1 + 0.12, z), 0.24, STEEL)
        for e in (-1, 1) if k.lod < 2 else ():
            with k.piece('post', (e * 15.95, 2.8, z + inner)):
                k.box(Frame((e * 16, 0, z), *UP), (-0.2, 0.2), (0, 5.7), (-0.14, 0.14), STEEL, foot=False)
                k.box(Frame((e * 16, 0, z), *UP), (-0.24, 0.24), (0, 0.4), (-0.3, 0.3), M('concrete', k=0.8), foot=False)


def front(k, f):
    if k.lod < 2:
        for a, b in ((2, 9.3), (9.3, 16), (16, 22.7), (22.7, 30)):
            with k.piece('rail', f.at((a + b) / 2, 5.7, -0.04)):
                k.box(f, (a, b), (5.24, 5.5), (0, 0.42), STEEL)
        for i in range(6):
            s = 6 + 20 / 6 * (i + 0.5)
            with k.piece('leaf', f.at(s, 2.6, 0)):
                for y in (0.15, 2.5, 4.9):
                    k.box(f, (s - 1.6, s + 1.6), (y, y + 0.16), (0, 0.12), STEEL)
                for x in (-1.6, 1.44):
                    k.box(f, (s + x, s + x + 0.16), (0.15, 5.06), (0, 0.12), STEEL, foot=False)
                if k.lod == 0:
                    bar(k, f.at(s - 1.45, 0.3, 0.05), f.at(s + 1.45, 2.5, 0.05), 0.1, STEEL)
                    bar(k, f.at(s - 1.45, 4.9, 0.05), f.at(s + 1.45, 2.65, 0.05), 0.1, STEEL)
    for a, b in ((7.6, 13.0), (13.4, 18.6), (19.0, 24.4)):
        with k.piece('light', f.at((a + b) / 2, 7.3, -0.04)):
            k.box(f, (a, b), (6.4, 8.1), (0, 0.1), GLASS)
            for i in range(round((b - a) / 0.9) + 1 if k.lod == 0 else 2 if k.lod == 1 else 0):
                s = a + (b - a) * i / (round((b - a) / 0.9) if k.lod == 0 else 1)
                k.box(f, (s - 0.05, s + 0.05), (6.3, 8.2), (0, 0.16), PALE, foot=False)
            if k.lod < 2:
                for y in (6.3, 7.2, 8.1):
                    k.box(f, (a, b), (y, y + 0.1), (0, 0.16), PALE)


def roof(k):
    for z in (-8.5, 0.0, 8.5):
        with k.piece('vent', (0.5, 11.3, z)):
            g = Frame((0, 11.3, z), *UP)
            k.lathe(g, [(0.55, 0), (0.55, 1.1), (0.95, 1.15), (0.0, 1.8)], k.n(10, 7, 4), STEEL, lid=False, smooth=40)
        for e in (-1, 1) if k.lod < 2 else ():
            with k.piece('skylight', (e * 11, 9.6, z)):
                a, b = (e * 13.2, 8.85, z), (e * 9.0, 10.42, z)
                f = Frame(a, (0, 0, -e), ((b[0] - a[0]) / 4.484, (b[1] - a[1]) / 4.484, 0), (e * (b[1] - a[1]) / 4.484, abs(b[0] - a[0]) / 4.484, 0))
                k.box(f, (-1.2, 1.2), (0, 4.4), (0.02, 0.14), PALE)
                k.box(f, (-1.05, 1.05), (0.15, 4.25), (0.1, 0.17), GLASS)
    with k.piece('mast', (12.5, 9.0, 12.0)):
        bar(k, (12.6, 8.8, 12.4), (12.6, 13.6, 12.4), 0.1, IRON)
        g = Frame((12.6, 13.3, 12.4), (0, 1, 0), (0.94, -0.2, 0.28), (0.28, 0, -0.94))
        n = k.n(8, 6, 4)
        for i, (r0, r1, y0, y1) in enumerate(((0.42, 0.37, 0.1, 0.8), (0.37, 0.32, 0.8, 1.5), (0.32, 0.27, 1.5, 2.2), (0.27, 0.22, 2.2, 2.9))):
            k.lathe(g, [(r0, y0), (r1, y1)], n, PALE if i % 2 else ORANGE, lid=False, smooth=60)


def side(k, f):
    """Water tank on brackets, pipes and a ladder on the right side."""
    if k.lod == 2:
        return
    with k.piece('pipes', f.at(5.0, 3.0, -0.04)):
        for y in (3.9, 4.15):
            bar(k, f.at(1.0, y, 0.2), f.at(11.2, y, 0.2), 0.12, RUST)
        for s in (2.6, 5.2, 7.8):
            k.box(f, (s - 0.06, s + 0.06), (3.7, 4.35), (0, 0.3), STEEL)
    with k.piece('ladder', f.at(19.0, 3.0, -0.04)):
        for e in (-0.24, 0.24):
            bar(k, f.at(19 + e, 0.4, 0.22), f.at(19 + e, 6.4, 0.22), 0.06, STEEL)
        for i in range(17 if k.lod == 0 else 0):
            bar(k, f.at(18.76, 0.7 + i * 0.34, 0.22), f.at(19.24, 0.7 + i * 0.34, 0.22), 0.035, STEEL)
    with k.piece('window', f.at(13.0, 4.3, -0.04)):
        k.box(f, (11.5, 14.5), (4.0, 4.12), (0, 0.5), STEEL)


def build(k):
    ribs(k)
    front(k, k.wall(0))
    roof(k)
    side(k, k.wall(1))
    side(k, k.wall(3))


if __name__ == '__main__':
    Kit('q_hangar', 'desert').finish(build)
