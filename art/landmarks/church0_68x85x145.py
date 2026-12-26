"""Valley, village church (site B): gabled portal, buttresses, church clock, bell windows, traceried lancets, stepped gables, spire with lucarnes and a weathercock."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lib import Frame, Kit, M, arc
from low import DARK, STONE, STRING, around, band, brackets, cross, glazed, pinnacle, scaled, surround, weathercock, window
from parts import ogive, round_arch

WALL, SLATE = M('ashlar', slot='wall'), M('slate', slot='roof', k=0.8)
UP = ((1, 0, 0), (0, 1, 0), (0, 0, 1))


def portal(k, f):
    if k.lod == 2:
        return
    with k.piece('portal', f.at(1.2, 2.6, -0.2)):
        g, n = f.sub(3.1, 0), k.n(8, 5)
        for i in range(2):
            k.mould(g, round_arch(1.9 + i * 0.5, 2.15, n), [(0, 0.05 + i * 0.2), (0.05, 0.22 + i * 0.2), (0.25, 0.26 + i * 0.2)], STONE if i else DARK, ends=False, smooth=50)
        a, side = round_arch(2.9, 2.15, n), 1.85
        k.sheet([g.at(x, y, 0.46) for x, y in [(-side, 0), *a, (side, 0), (side, 3.5), (0, 5.3), (-side, 3.5)]], [[*range(len(a) + 5)]], WALL, smooth=5)
        for e in (-1, 1):
            k.box(g, (min(e * 1.45, e * side), max(e * 1.45, e * side)), (0, 3.5), (0, 0.46), WALL, foot=False)
        k.mould(g, [(-side - 0.16, 3.36), (0, 5.36), (side + 0.16, 3.36)], [(-0.04, 0.4), (-0.04, 0.62), (0.16, 0.64), (0.2, 0)], STONE)
        cross(k, g.sub(0, 5.5, 0.5), 0.8, STONE)
        k.box(g, (-1.9, 1.9), (0, 0.14), (0, 1.1), DARK, foot=False)
        k.twins(g, (1.45, 1.85), (0, 3.5), (0, 0.5), 'stone')


def buttress(k, f, s):
    for y0, y1, d, up in ((0, 5.4, 0.48, 0.3), (5.4, 10.0, 0.3, 0)):
        with k.piece('buttress', f.at(s, (y0 + y1) / 2, -0.2)):
            k.box(f, (s - 0.36, s + 0.36), (y0, y1 - 0.5), (0, d), WALL, foot=False)
            k.sheet([f.at(s - 0.42, y1 - 0.5, d + 0.06), f.at(s + 0.42, y1 - 0.5, d + 0.06), f.at(s + 0.42, y1, up), f.at(s - 0.42, y1, up), f.at(s - 0.42, y1 - 0.5, 0), f.at(s + 0.42, y1 - 0.5, 0)], [[0, 1, 2, 3], [4, 0, 3], [1, 5, 2], [4, 5, 1, 0]], STONE, smooth=10)
            if not y0:
                k.solid(f, (s - 0.36, s + 0.36), (0, 5.1), (0, d), 'stone')


def tower(k, w):
    for i, f in enumerate(w):
        if k.lod < 2:
            for s in (0.42, 5.78):
                buttress(k, f, s)
        with k.piece('bells', f.at(1.4, 12.2, -0.2)):
            window(k, f, 3.1, 11.0, 1.7, 3.2, 'gothic2', 'gothic', 0.26, 0.26, segs=(8, 6, 4), d=0.14)
        if i != 2:
            with k.piece('clock', f.at(1.6, 8.4, -0.2)):
                g, r = f.sub(3.1, 8.1), 1.3
                ring = arc(0, 0, r, 360, 0, k.n(16, 10, 6))[:-1]
                glazed(k, g, 'clock', ring, 0.14, (-r, -r, 2 * r, 2 * r))
                if k.lod < 2:
                    k.mould(g, ring, [(0, 0.14), (0.05, 0.24), (0.14, 0)], STONE, closed=True, smooth=50)
        for s0, s1, ends in ((0, 3.1, ('mitre', 'flat')), (3.1, 6.2, ('flat', 'mitre'))):
            with k.piece('eaves', f.at((s0 + s1) / 2, 14.4, -0.2)):
                brackets(k, f, s0, s1, 14.0, 0.4, 0.26, 0.16, 0.52)
                k.cornice(f, s0, s1, 14.4, [(0.26, 0), (0.42, 0.2), (0, 0.3)], STONE, ends)
        with k.piece('pinnacle', f.at(6.0, 14.6, -0.2)):
            pinnacle(k, Frame(f.at(6.05, 14.5, -0.15), f.x, f.y, f.z), 3.3, 0.55, crockets=2, corbel=0.5)
        if k.lod < 2:
            with k.piece('lucarne', f.at(3.1, 17.0, -0.6)):
                y, d = 16.6, -0.59
                g = f.sub(3.1, y, d + 0.34)
                k.prism(g, [(-0.42, -0.3), (0.42, -0.3), (0.42, 0.95), (0, 1.75), (-0.42, 0.95)], (-0.8, 0), STONE)
                glazed(k, g, 'louvre', ogive(0.5, 0.75, k.n(4, 2)), 0.02, (-0.85, 0, 1.7, 2.5))
                k.mould(g, [(-0.6, 0.72), (0, 1.86), (0.6, 0.72)], [(0, -0.8), (0, 0.1), (0.12, 0.1), (0.12, -0.8)], SLATE)
    if k.lod < 2:
        for y in (5.46, 10.06):
            around(k, w, y, scaled(STRING, 0.9), STONE, 'string')
    with k.piece('cock', (0.2, 23.6, 11.6)):
        weathercock(k, Frame((0, 23.6, 11.3), *UP))


def nave(k):
    for i in (1, 3):
        f = k.wall(i)
        for o in f.openings:
            s, w = (o['s0'] + o['s1']) / 2, 1.0
            with k.piece('pane', f.at(s, 3.2, -0.2)):
                glazed(k, f.sub(s, 1.7), 'gothic2', ogive(w, 3.4 - w * 0.866, k.n(6, 4, 2)), 0.02)
            if k.lod < 2:
                with k.piece('lancet', f.at(s + 0.8, 3.4, -0.2)):
                    surround(k, f.sub(s, 1.7), ogive(w, 3.4 - w * 0.866, k.n(6, 4)), 0.16, 0.22)
                    k.box(f, (s - 0.8, s + 0.8), (1.5, 1.7), (0, 0.24), STONE)
        n = 4
        for j in range(n):
            a, b = f.length * j / n, f.length * (j + 1) / n
            with k.piece('eaves', f.at((a + b) / 2, 6.8, -0.2)):
                band(k, f, a, b, 6.42, 'dentil', 0.07, 0.34, out=0.1)
        for z in (-9.4, -3.3, 2.8) if k.lod < 2 else ():
            x = 6.35 if i == 1 else -6.35
            g = Frame((x + (0.45 if i == 1 else -0.45), 5.4, z), f.x, f.y, f.z)
            with k.piece('cap', (x, 4.6, z)):
                k.sheet([g.at(-0.5, 0, 0.1), g.at(0.5, 0, 0.1), g.at(0.5, 1.0, -0.9), g.at(-0.5, 1.0, -0.9), g.at(-0.5, 0, -0.9), g.at(0.5, 0, -0.9)], [[0, 1, 2, 3], [4, 0, 3], [1, 5, 2], [4, 5, 1, 0]], STONE, smooth=10)
    for i in (0, 2):
        f = k.wall(i)
        for a, b, on in (((-0.5, 6.75), (6, 14.62), (3.2, 10.2)), ((6, 14.62), (12.5, 6.75), (8.8, 10.2))):
            with k.piece('gable', f.at(*on, -0.2)):
                k.mould(f, [a, b], [(-0.12, 0.0), (-0.12, 0.16), (0.3, 0.16), (0.3, -0.5), (0.0, -0.5)], STONE)
        with k.piece('finial', f.at(5.6, 13.4, -0.2)):
            cross(k, f.sub(6, 14.8, -0.15), 1.5, STONE)
    f = k.wall(2)
    with k.piece('rose', f.at(4.4, 9.4, -0.2)):
        g, r = f.sub(6, 9.6), 1.55
        ring = arc(0, 0, r, 360, 0, k.n(16, 10, 6))[:-1]
        glazed(k, g, 'rose', ring, 0.03, (-r, -r, 2 * r, 2 * r))
        if k.lod < 2:
            surround(k, g, ring + ring[:1], 0.2, 0.3)
    for o in f.openings:
        s = (o['s0'] + o['s1']) / 2
        with k.piece('pane', f.at(s, 3.2, -0.2)):
            glazed(k, f.sub(s, 1.7), 'gothic2', ogive(1.0, 3.4 - 0.866, k.n(6, 4, 2)), 0.02)
        if k.lod < 2:
            with k.piece('lancet', f.at(s + 0.8, 3.4, -0.2)):
                surround(k, f.sub(s, 1.7), ogive(1.0, 3.4 - 0.866, k.n(6, 4)), 0.16, 0.22)


def build(k):
    w = [k.wall(i) for i in range(4, 8)]
    portal(k, w[0])
    tower(k, w)
    nave(k)


if __name__ == '__main__':
    Kit('church0_68x85x145', 'valley').finish(build)
