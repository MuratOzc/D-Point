"""Snow, headframe of the mine (site A): braced timber tower, sheave hall with two wheels, ropes to the winding house, stairs outside, gate canopy."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np

from lib import Frame, Kit, M
from low import bar, brace, climb, flight, rail, wheel

SNOW, BEAM, RUST, STEEL, DECK = M('stucco', 0xcfe0ff, 1.4), M('timber', k=1.15), M('corrugated_rust', slot='roof'), M('zinc', 0x6b5248, 0.6), M('boards', k=0.75)
WINDING = (39.0, 4.6, -11.0)
AXLE, R = 23.6, 2.15


def tower(k, f, i):
    n, lv = f.length, f.levels
    t = 0.34
    for j, (y0, y1) in enumerate(zip(lv, lv[1:])):
        with k.piece('frame', f.at(1.5, (y0 + y1) / 2, -0.05)):
            k.box(f, (-0.14, t), (y0, y1), (0, 0.16), BEAM, foot=False)
            k.box(f, (n - t, n + 0.14), (y0, y1), (0, 0.16), BEAM, foot=False)
            k.box(f, (-0.14, n + 0.14), (y1 - 0.16, y1 + 0.16), (0, 0.2), BEAM)
            if j and k.lod < 2:
                for s0, s1 in ((t, 3.3), (5.1, n - t)):
                    brace(k, f, s0, s1, y0 + 0.2, y1 - 0.2, BEAM, 0.24, 0.11)
            if j and k.lod == 0:
                for s in (3.4, 5.0):
                    k.box(f, (s - 0.11, s + 0.11), (y0 + 0.16, y1 - 0.16), (0, 0.13), BEAM, foot=False)


def knees(k, f, reach):
    """Timbers that carry the wider head house."""
    with k.piece('knees', f.at(4.2, 19.5, -0.05)):
        for s in (0.3, 2.9, 5.5, 8.1):
            bar(k, f.at(s, 21 - reach * 1.5, 0.05), f.at(s, 20.95, reach), 0.24, BEAM)


def canopy(k, f):
    if k.lod == 2:
        return
    with k.piece('canopy', f.at(2.0, 4.1, -0.05)):
        k.sheet([f.at(s, y + 0.2, d) for s, y, d in ((1.7, 4.0, 1.7), (6.7, 4.0, 1.7), (6.7, 4.9, 0), (1.7, 4.9, 0))] + [f.at(1.7, 4.0, 1.7), f.at(6.7, 4.0, 1.7), f.at(6.7, 4.9, 0), f.at(1.7, 4.9, 0)], [[0, 1, 2, 3], [4, 5, 1, 0], [5, 6, 2, 1], [7, 4, 0, 3]], SNOW, smooth=60)
        k.sheet([f.at(1.7, 4.0, 1.7), f.at(6.7, 4.0, 1.7), f.at(6.7, 4.9, 0), f.at(1.7, 4.9, 0)], [[3, 2, 1, 0]], RUST)
        for s in (2.0, 6.4):
            bar(k, f.at(s, 3.0, 0.05), f.at(s, 4.0, 1.5), 0.16, BEAM)
        bar(k, f.at(1.7, 3.98, 1.6), f.at(6.7, 3.98, 1.6), 0.16, BEAM)


def sheaves(k):
    y = 21.0
    for z in (-2.8, 2.8):
        for a, b, on in ((0, 7, 1.8), (7, 14, 8.8), (14, 21, 15.8)):
            with k.piece('leg', (11.4, on, z)):
                k.box(Frame((11.4, 0, z), (1, 0, 0), (0, 1, 0), (0, 0, 1)), (-0.36, 0.36), (a, b), (-0.36, 0.36), BEAM, foot=False)
                bar(k, (11.4, b - 0.3, z), (4.2, b - 0.3, z), 0.3, BEAM)
                low = a + 0.3 if a else 4.2
                if k.lod < 2:
                    bar(k, (11.4, low, z), (4.2, b - 0.6, z), 0.2, BEAM)
                if z < 0:
                    bar(k, (11.4, b - 0.3, -2.8), (11.4, b - 0.3, 2.8), 0.3, BEAM)
                    if k.lod < 2:
                        bar(k, (11.4, low, -2.8), (11.4, b - 0.6, 2.8), 0.2, BEAM)
                        bar(k, (11.4, low, 2.8), (11.4, b - 0.6, -2.8), 0.2, BEAM)
    with k.piece('deck', (11.4, 19.6, -2.8)):
        g = Frame((0, 0, 0), (1, 0, 0), (0, 1, 0), (0, 0, 1))
        for z0, z1 in ((-3.9, -1.75), (-0.75, 0.75), (1.75, 3.9)):
            k.box(g, (5.6, 12.6), (y, y + 0.14), (z0, z1), DECK)
        for x in (6.0, 12.2) if k.lod < 2 else ():
            k.box(g, (x - 0.16, x + 0.16), (y - 0.3, y), (-3.9, 3.9), BEAM)
        for x in (6.9, 10.7) if k.lod < 2 else ():
            for z in (-1.9, -0.6, 0.6, 1.9):
                bar(k, (x, y, z), (8.8 + (x - 8.8) * 0.15, AXLE, z), 0.2, STEEL)
        rail(k, [(5.7, y + 0.14, 3.8), (12.5, y + 0.14, 3.8), (12.5, y + 0.14, -3.8), (5.7, y + 0.14, -3.8)], 1.1, BEAM, 1.7, 0.08)
    for z in (-1.25, 1.25):
        with k.piece('wheel', (11.4, 20.4, 2.8 * np.sign(z))):
            f = Frame((8.8, AXLE, z), (1, 0, 0), (0, 1, 0), (0, 0, 1))
            wheel(k, f, R, STEEL, sides=(20, 10, 8))
            bar(k, f.at(0, 0, -0.75), f.at(0, 0, 0.75), 0.2, STEEL)
            bar(k, (6.65, AXLE, z), (5.5, AXLE - 0.2, z), 0.05, STEEL)
            to = np.array(WINDING) + (0, 0, z * 0.5)
            slope = math.atan2(AXLE - to[1], to[0] - 8.8)
            bar(k, (8.8 + R * math.sin(slope), AXLE + R * math.cos(slope), z), to, 0.05, STEEL)


def hall(k):
    """The roof goes on over the wheels, on posts."""
    with k.piece('roof', (5.5, 24.8, 2.0)):
        x0, x1, eave, top, half = 5.6, 12.9, 26.0, 28.75, 4.7
        for e in (-1, 1):
            q = [(x0, eave, e * half), (x1, eave, e * half), (x1, top, 0), (x0, top, 0)]
            up = [np.array(p) + (0, 0.42, 0) for p in q]
            face = [[0, 1, 2, 3], [4, 5, 1, 0], [5, 6, 2, 1]]
            k.sheet(up + q, face if e > 0 else [f[::-1] for f in face], SNOW, smooth=60)
            k.sheet(q, [[3, 2, 1, 0]] if e > 0 else [[0, 1, 2, 3]], DECK)
            for a, b in ((0, 1), (1, 2)) if k.lod < 2 else ():
                bar(k, np.array(q[a]) + (0, 0.05, 0), np.array(q[b]) + (0, 0.05, 0), 0.24, BEAM)
            for x in (8.0, 12.4)[k.lod // 2:]:
                bar(k, (x, 21.1, e * 3.95), (x, eave + 0.4, e * 3.95), 0.26, BEAM)
                if k.lod < 2:
                    bar(k, (x, eave - 1.6, e * 3.95), (x, eave + 0.9, e * 2.6), 0.16, BEAM)
            bar(k, (x0, eave + 0.36, e * 3.95), (x1 - 0.3, eave + 0.36, e * 3.95), 0.24, BEAM)
        bar(k, (12.4, eave + 0.36, -3.95), (12.4, eave + 0.36, 3.95), 0.24, BEAM)
        if k.lod < 2:
            bar(k, (12.4, eave + 0.36, 0), (12.4, top, 0), 0.2, BEAM)


def ventilator(k):
    with k.piece('ventilator', (-1.0, 27.6, 0.6)):
        for x in (-3.0, 1.6):
            g = Frame((x, 28.2, 0), (1, 0, 0), (0, 1, 0), (0, 0, 1))
            k.lathe(g, [(0.42, 0), (0.42, 1.3), (0.78, 1.35), (0.0, 1.9)], k.n(8, 6, 4), STEEL, lid=False, smooth=30)


def outside(k, f):
    """Stairs in the open on the side away from the ropes."""
    lv, d, w = f.levels, 1.0, 1.0
    if k.lod == 2:
        return
    s = [1.2, 7.2]
    for j, (y0, y1) in enumerate(zip(lv, lv[1:])):
        a, b = (s[0], s[1]) if j % 2 == 0 else (s[1], s[0])
        with k.piece('stairs', f.at(4.6, (y0 + y1) / 2, -0.05)):
            flight(k, f.at(a, y0 + (0.0 if j == 0 else 0.1), d), f.at(b, y1, d), w, f.z, BEAM, 0.32 if j < 3 else 0.5)
            e = 1 if b > a else -1
            x0, x1 = sorted((b, b + e * 1.4))
            k.box(f, (x0, x1), (y1 - 0.06, y1 + 0.08), (0.1, 1.6), DECK)
            bar(k, f.at((x0 + x1) / 2, y1 - 1.4, 0.05), f.at((x0 + x1) / 2, y1 - 0.05, 1.5), 0.16, BEAM)
            rail(k, [f.at(b, y1, 1.55), f.at(b + e * 1.4, y1, 1.55), f.at(b + e * 1.4, y1, 0.1)], 1.05, BEAM, 1.5, 0.07)
            if not j:
                climb(k, f, (a, y0), (b, y1), d, w, 'timber', 3)


def build(k):
    w = [k.wall(i) for i in range(4)]
    for i, f in enumerate(w) if k.lod < 2 else ():
        tower(k, f, i)
        knees(k, f, 1.4 if i % 2 else 0.6)
    canopy(k, w[0])
    canopy(k, w[2])
    outside(k, w[3])
    sheaves(k)
    hall(k)
    if k.lod < 2:
        ventilator(k)
    for i in (4, 6):
        f = k.wall(i)
        if k.lod < 2:
            with k.piece('trim', f.at(4.0, 23, -0.05)):
                k.box(f, (0, f.length), (21, 21.4), (0, 0.1), BEAM)
                for s in (0.15, 3.9, 7.3, f.length - 0.15):
                    k.box(f, (s - 0.15, s + 0.15), (21.4, 25.3), (0, 0.1), BEAM, foot=False)


if __name__ == '__main__':
    Kit('snow_headframe', 'snow').finish(build)
