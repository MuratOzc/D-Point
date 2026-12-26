"""City, steeple of the ruined church (site B): stepped buttresses, gabled portal, traceried windows, bell stage, pierced gallery, pinnacles and a crocketed spire."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lib import GILT, IRON, Frame, Kit, M, arc
from low import CROWN, DARK, STONE, STRING, around, band, bud, column, cross, glazed, pinnacle, scaled, surround, window
from parts import ogive

WALL = M('ashlar', slot='wall', k=0.9)
C, N, TOP, APEX = 4.75, 9.5, 31.0, 44.0


def buttress(k, f, s):
    """Three stages, each with a sloping top."""
    w = 0.5
    for y0, y1, d0, d1 in ((0, 11.4, 0.62, 0.46), (11.4, 19.6, 0.46, 0.32), (19.6, 27.6, 0.32, 0.1)):
        cap = 0.7
        with k.piece('buttress', f.at(s, (y0 + y1) / 2, -0.2)):
            k.box(f, (s - w, s + w), (y0, y1 - cap), (0, d0), WALL, foot=False)
            k.sheet([f.at(s - w - 0.06, y1 - cap, d0 + 0.08), f.at(s + w + 0.06, y1 - cap, d0 + 0.08), f.at(s + w + 0.06, y1, d1 - 0.02), f.at(s - w - 0.06, y1, d1 - 0.02), f.at(s - w - 0.06, y1 - cap, 0), f.at(s + w + 0.06, y1 - cap, 0)],
                    [[0, 1, 2, 3], [4, 0, 3], [1, 5, 2], [4, 5, 1, 0]], STONE, smooth=10)
            if not y0:
                k.box(f, (s - w - 0.08, s + w + 0.08), (0, 1.0), (0, d0 + 0.08), DARK, foot=False)
                k.solids(f, [((s - w, s + w), y, (0, d0)) for y in ((0, 5.0), (5.0, 11.0))], 'stone', (5.0,), up=True)


def portal(k, f):
    with k.piece('portal', f.at(3.0, 2.6, -0.2)):
        g, n = f.sub(C, 0), k.n(8, 6, 4)
        for i in range(3 if k.lod == 0 else 2 if k.lod == 1 else 0):
            w = 1.9 + i * 0.52
            k.mould(g, ogive(w, 2.2 + i * 0.04, n), [(0, 0.12 + i * 0.22), (0.05, 0.3 + i * 0.22), (0.26, 0.34 + i * 0.22)], STONE if i % 2 == 0 else DARK, ends=False, smooth=50)
        a = ogive(3.46, 2.32, n)
        side = 2.35
        k.sheet([g.at(x, y, 0.78) for x, y in [(-side, 0), *a, (side, 0), (side, 5.3), (0, 8.4), (-side, 5.3)]], [[*range(len(a) + 5)]], WALL, smooth=5)
        for e in (-1, 1):
            k.box(g, (min(e * 1.73, e * side), max(e * 1.73, e * side)), (0, 5.3), (0, 0.78), WALL, foot=False)
            with_ = g.sub(e * 2.05, 5.0, 0.42)
            pinnacle(k, with_, 3.6, 0.6)
        k.mould(g, [(-side - 0.12, 5.2), (0, 8.45), (side + 0.12, 5.2)], [(-0.04, 0.78), (-0.04, 0.92), (0.24, 0.94), (0.26, 0)], STONE)
        if k.lod < 2:
            glazed(k, g, 'roundel', arc(0, 6.35, 0.62, 360, 0, 10)[:-1], 0.8)
            cross(k, g.sub(0, 8.55, 0.8), 1.1, STONE)
        for i in range(2):
            k.box(g, (-2.6 + i * 0.2, 2.6 - i * 0.2), (0.13 * i, 0.13 * (i + 1)), (0, 1.4 - 0.3 * i), DARK, foot=False)
        k.twins(g, (1.73, 2.35), (0, 5.3), (0, 0.8), 'stone')


def lucarne(k, f, y, w):
    """Gabled window on the spire."""
    d = -(y - TOP) / (APEX - TOP) * C
    h = w * 2.0
    with k.piece('lucarne', f.at(C, y + 0.6, d + 0.1)):
        g = f.sub(C, y, d + 0.42)
        k.prism(g, [(-w / 2 - 0.2, -0.4), (w / 2 + 0.2, -0.4), (w / 2 + 0.2, h), (0, h + w * 1.3), (-w / 2 - 0.2, h)], (-1.2, 0), STONE)
        if k.lod < 2:
            glazed(k, g, 'louvre', ogive(w, h - w * 0.5, k.n(4, 2)), 0.02, (-0.85, 0, 1.7, 2.5))
            k.mould(g, [(-w / 2 - 0.34, h - 0.2), (0, h + w * 1.36), (w / 2 + 0.34, h - 0.2)], [(0, -1.2), (0, 0.12), (0.16, 0.14), (0.16, -1.2)], M('slate', slot='roof', k=0.8))


def ridges(k):
    """Crockets on the four edges of the spire, and the cross."""
    for i, (x, z) in enumerate(((1, 1), (1, -1), (-1, -1), (-1, 1)) if k.lod < 2 else ()):
        steps = 12 if k.lod == 0 else 6
        for j in range(3):
            run = [t / steps for t in range(steps) if j / 3 <= t / steps < (j + 1) / 3 and t]
            r = C * (1 - (j + 0.5) / 3)
            with k.piece('crockets', (x * r * 0.9, TOP + (APEX - TOP) * (j + 0.5) / 3, z * r)):
                for t in run:
                    p = C * (1 - t) + 0.05
                    bud(k, Frame((x * p, TOP + (APEX - TOP) * t, z * p), (0.7071 * z, 0, -0.7071 * x), (0, 1, 0), (0.7071 * x, 0, 0.7071 * z)), 0.42 if k.lod == 0 else 0.55, STONE)
    with k.piece('cross', (0.2, APEX - 0.5, 0.4)):
        g = Frame((0, APEX - 0.7, 0), (1, 0, 0), (0, 1, 0), (0, 0, 1))
        k.lathe(g, [(0.34, 0), (0.62, 0.45), (0.2, 0.8), (0.42, 1.2), (0.0, 1.5)] if k.lod == 0 else [(0.34, 0), (0.62, 0.45), (0.0, 1.4)], k.n(8, 6, 4), STONE, lid=False)
        cross(k, g.sub(0, 1.3), 2.1, GILT, w=1.3, t=0.13)


def build(k):
    w = [k.wall(i) for i in range(4)]
    for f in w:
        for s in (0.62, N - 0.62):
            if k.lod < 2:
                buttress(k, f, s)
    portal(k, w[0])
    if k.lod < 2:
        for y in (11.2, 19.4):
            around(k, w, y, STRING, STONE, 'string')
    for i, f in enumerate(w):
        if i == 0:
            with k.piece('window', f.at(4.0, 13, -0.2)):
                window(k, f, C, 9.0, 2.7, 7.0, 'gothic3', 'gothic', 0.34, 0.42, segs=(8, 6, 4))
        else:
            for y in (3.2, 12.4):
                with k.piece('window', f.at(4.0, y + 2, -0.2)):
                    window(k, f, C, y, 1.9, 5.7, 'gothic2', 'gothic', 0.26, 0.32, segs=(8, 6, 4))
        for s in (3.35, 6.15):
            with k.piece('bells', f.at(s, 22.5, -0.2)):
                window(k, f, s, 20.2, 1.7, 5.6, 'louvre', 'gothic', 0.3, 0.34, segs=(6, 4, 4), box=(-0.85, 0, 1.7, 2.5 * 1.12))
        if k.lod < 2:
            with k.piece('roundels', f.at(4.0, 27.4, -0.2)):
                for s in (2.45, C, 7.05):
                    ring = arc(0, 0, 0.72, 360, 0, k.n(10, 8))[:-1]
                    glazed(k, f.sub(s, 27.7), 'roundel', ring, 0.03)
        for s0, s1, ends in ((0, C, ('mitre', 'flat')), (C, N, ('flat', 'mitre'))):
            with k.piece('gallery', f.at((s0 + s1) / 2, 29.6, -0.2)):
                k.cornice(f, s0, s1, 28.9, scaled(CROWN, 1.25), STONE, ends)
                if k.lod == 0:
                    band(k, f, s0, s1, 28.55, 'vine', 0.03, 0.42)
                a, b = (s0 - 0.46 if s0 == 0 else s0), (s1 + 0.46 if s1 == N else s1)
                g = f.sub(0, 0, 0.46)
                band(k, g, a, b, 29.55, 'quatre', 0.0, 1.35)
                if k.lod < 2:
                    k.sheet([f.at(s0, 28.9, 0.22), f.at(s1, 28.9, 0.22), f.at(s1, 30.9, 0.22), f.at(s0, 30.9, 0.22)], [[3, 2, 1, 0]], STONE)
                    k.box(g, (a, b), (30.9, 31.02), (-0.24, 0.06), STONE)
        with k.piece('pinnacle', f.at(N - 0.4, 29.4, -0.3)):
            pinnacle(k, Frame(f.at(N - 0.05, 28.2, -0.05), f.x, f.y, f.z), 9.6, 1.35, crockets=4, corbel=1.1)
        lucarne(k, f, 32.6, 1.3)
        if k.lod < 2:
            lucarne(k, f, 37.6, 0.7)
    ridges(k)


if __name__ == '__main__':
    Kit('steeple', 'city').finish(build)
