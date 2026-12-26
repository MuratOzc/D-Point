"""City, clock tower (site D): plinth, portal, tall windows, four clocks, bracketed cornice, corner turrets, dormers and lantern."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lib import COPPER, GILT, IRON, Frame, Kit, M, arc
from low import CROWN, DARK, STONE, STRING, around, band, brackets, column, corner, glazed, scaled, spike, surround, window
from parts import round_arch

WALL = M('ashlar', slot='wall')
C = 4.25


def portal(k, f):
    if k.lod == 2:
        return
    with k.piece('portal', f.at(2.6, 2.6, -0.2)):
        g = f.sub(C, 0)
        surround(k, g, round_arch(1.9, 2.15, k.n(10, 6, 2)), 0.2, 0.4)
        for e in (-1, 1):
            k.box(g, (e * 1.72 - 0.42, e * 1.72 + 0.42), (0, 1.05), (0, 0.62), DARK, foot=False)
            column(k, g.sub(e * 1.72, 1.05, 0.36), 2.77, 0.2)
        k.box(g, (-2.2, 2.2), (3.82, 4.2), (0, 0.62), STONE)
        if k.lod < 2:
            band(k, g, -2.2, 2.2, 3.85, 'dentil', 0.63, 0.34)
        k.cornice(g, -2.2, 2.2, 4.2, [(0.62, 0), (0.86, 0.2), (0.86, 0.3), (0, 0.34)], STONE)
        k.prism(g, [(-2.35, 4.54), (2.35, 4.54), (0, 5.5)], (0, 0.55), STONE)
        k.mould(g, [(-2.7, 4.5), (0, 5.62), (2.7, 4.5)], [(0, 0), (0, 0.86), (0.16, 0.92), (0.2, 0)], STONE)
        for i, (w, d) in enumerate(((5.0, 1.5), (4.6, 1.2), (4.2, 0.9))):
            k.box(g, (-w / 2, w / 2), (0.12 * i, 0.12 * (i + 1)), (0, d), DARK, foot=False)
        k.twins(g, (1.35, 2.1), (0, 4.4), (0, 0.62), 'stone')


def belfry(k, f):
    y = 27.0
    with k.piece('clock', f.at(4.6, y + 1.6, -0.2)):
        g = f.sub(C, y + 2.62)
        r = 2.05
        circle = arc(0, 0, r, 360, 0, k.n(18, 12, 8))[:-1]
        glazed(k, g, 'clock', circle, 0.3, (-r, -r, 2 * r, 2 * r))
        if k.lod == 2:
            return
        k.mould(g, circle, [(0, 0.3), (0.14, 0.44), (0.3, 0)], STONE, closed=True, smooth=50)
        k.box(g, (-2.5, 2.5), (-2.35, -2.12), (0, 0.46), STONE)
        for e in (-1, 1) if k.lod == 0 else ():
            k.box(g, (e * 2.6 - 0.2, e * 2.6 + 0.2), (-2.35, 1.5), (0, 0.24), STONE, foot=False)
        k.mould(g, [(-2.8, 1.5), *[(x, 1.5 + v * 0.42) for x, v in arc(0, 0, 2.62, 180, 0, k.n(8, 4))[1:-1]], (2.8, 1.5)], [(-0.1, 0.0), (0.12, 0.5), (0.26, 0.5), (0.3, 0)], STONE)


def crown(k, a):
    """Corner turret with a copper cap at the right end of wall a."""
    n = a.length
    with k.piece('turret', a.at(n - 0.6, 32.0, -0.3)):
        g, s = Frame(a.at(n - 0.35, 0, -0.35), a.x, a.y, a.z), k.n(8, 5, 4)
        if k.lod == 2:
            k.lathe(g, [(0.1, 30.7), (1.0, 32.2), (1.0, 34.8)], s, STONE, smooth=20, lid=False)
            k.lathe(g, [(1.2, 34.8), (0.86, 35.7), (0.0, 38.5)], s, COPPER, smooth=45, lid=False)
            return
        k.lathe(g.sub(0, 30.7), [(0.1, 0), (1.05, 1.45), (1.05, 1.62)], s, STONE, smooth=30, lid=False)
        k.lathe(g.sub(0, 32.3), [(0.92, 0), (0.92, 2.1), (1.2, 2.5)], s, WALL, smooth=20, lid=False)
        for t in range(8 if k.lod == 0 else 0):
            glazed(k, g.sub(0, 32.85, 0, t * 45 + 22.5), 'louvre', round_arch(0.4, 1.0, 3), 0.86, (-0.4, 0, 0.8, 1.25))
        k.lathe(g.sub(0, 34.8), [(1.2, 0), (0.9, 0.85), (0.4, 1.6), (0.0, 3.7)] if k.lod else [(1.2, 0), (0.98, 0.3), (0.9, 0.85), (0.46, 1.5), (0.14, 2.2), (0.0, 3.7)], s, COPPER, smooth=45, lid=False)
        if k.lod == 0:
            k.lathe(g.sub(0, 37.5), [(0, -0.15), (0.15, 0), (0, 0.15)], 4, GILT, lid=False, smooth=80)


def dormer(k, f):
    """Copper dormer with a round window on the zinc spire."""
    y, d = 33.3, -0.85
    with k.piece('dormer', f.at(C, y + 0.6, d + 0.2)):
        g, m = f.sub(C, y, d + 0.55), k.n(6, 4, 2)
        arch = [(-0.85, -0.5), (-0.85, 1.1), *arc(0, 1.1, 0.85, 180, 0, m)[1:-1], (0.85, 1.1), (0.85, -0.5)]
        k.prism(g, arch[::-1], (-1.5, 0), COPPER.dim(0.9), smooth=50)
        if k.lod < 2:
            surround(k, g, [(x * 0.86, v) for x, v in arch], 0.16, 0.24, COPPER)
            glazed(k, g, 'roundel', arc(0, 0.95, 0.56, 360, 0, 10)[:-1], 0.04)


def spire(k):
    with k.piece('lantern', (0.3, 37.6, 0.6)):
        g = Frame((0, 36.6, 0), (1, 0, 0), (0, 1, 0), (0, 0, 1))
        s = k.n(8, 6, 4)
        k.lathe(g, [(1.8, 0), (1.5, 0.4), (1.5, 0.6)], s, COPPER, smooth=20)
        for t in range(s if k.lod < 2 else 0):
            q = g.sub(0, 0.6, 0, t * 360 / s)
            k.box(q, (-0.13, 0.13), (0, 1.75), (1.1, 1.36), COPPER, foot=False)
        if k.lod == 2:
            k.lathe(g, [(1.25, 0.6), (1.25, 2.4)], s, COPPER.dim(0.5), smooth=20, lid=False)
        k.lathe(g.sub(0, 2.3), [(1.6, 0.1), (1.1, 1.2), (0.05, 4.4)] if k.lod else [(1.42, 0), (1.6, 0.25), (1.24, 0.5), (1.1, 1.2), (0.5, 1.9), (0.18, 2.8), (0.05, 4.4)], s, COPPER, smooth=45)
        if k.lod == 2:
            return
        k.lathe(g.sub(0, 6.3), [(0, -0.28), (0.24, -0.1), (0.24, 0.1), (0, 0.28)], k.n(8, 5, 4), GILT, lid=False, smooth=80)
        k.beam(g.at(0, 6.4), g.at(0, 8.6), 0.07, 0.07, IRON)
        vane = g.sub(0, 7.6, 0, 28)
        k.prism(vane, [(-0.95, 0.24), (-0.6, 0.06), (-0.6, 0.18), (0, 0.18), (0.1, 0), (1.05, 0), (0.85, 0.24), (1.05, 0.48), (0.1, 0.48), (0, 0.3), (-0.6, 0.3), (-0.6, 0.42)], (-0.02, 0.02), GILT)


def build(k):
    w = [k.wall(i) for i in range(4)]
    n = w[0].length
    base = [(0.24, 0), (0.24, 0.85), (0.1, 1.05), (0, 1.1)]
    for i, f in enumerate(w) if k.lod < 2 else ():
        for s0, s1, ends in ([(0, 2.72, ('mitre', 'flat')), (5.78, n, ('flat', 'mitre'))] if i == 0 else [(0, C, ('mitre', 'flat')), (C, n, ('flat', 'mitre'))]):
            with k.piece('base', f.at(1.6 if s0 < 1 else 7, 0.6, -0.2)):
                k.cornice(f, s0, s1, 0, base if k.lod == 0 else base[:2] + base[3:], DARK, ends)
    portal(k, w[0])
    for f in w if k.lod < 2 else ():
        if k.lod == 0:
            corner(k, f, 1.1, 5.12, 1.0, 0.13, STONE, 'strip')
        for y in (5.6, 11.0, 16.4, 21.8) if k.lod == 0 else ():
            corner(k, f, y, y + 5.0, 0.86, 0.11, STONE, 'strip')
        corner(k, f, 27.3, 31.2, 0.9, 0.16, STONE, 'strip')
    if k.lod < 2:
        around(k, w, 5.12, scaled(STRING, 1.3), STONE, 'string')
        for y in (10.72, 16.12, 21.5):
            around(k, w, y, STRING, STONE, 'string')
    around(k, w, 26.7, scaled(CROWN, 1.1), STONE, 'string', on=0.4)
    for i, f in enumerate(w):
        for s in (2.55, 5.95):
            rows = ([(2.0, 1.1, 2.3, 'square')] if i else []) + [(6.6, 1.15, 3.3, 'round'), (12.0, 1.15, 3.3, 'round'), (17.4, 1.15, 3.3, 'round')]
            for y, wide, h, kind in rows:
                with k.piece('window', f.at(s, y + h * 0.4, -0.2)):
                    window(k, f, s, y, wide, h, 'round', kind, segs=(6, 2, 2))
        with k.piece('bells', f.at(4.6, 24, -0.2)):
            for x in range(5):
                window(k, f, C + (x - 2) * 1.14, 22.3, 0.74, 3.0, 'louvre', 'round', 0.2, 0.2, sill=False, segs=(5, 2, 2), box=(-0.85, 0, 1.7, 2.5 * 1.2))
            if k.lod < 2:
                k.box(f, (C - 3.0, C + 3.0), (22.02, 22.3), (0, 0.32), STONE)
        belfry(k, f)
        for s0, s1, ends in ((0.75, C, ('back', 'flat')), (C, n - 0.75, ('flat', 'back'))):
            with k.piece('eaves', f.at((s0 + s1) / 2, 31.8, -0.2)):
                brackets(k, f, s0, s1, 31.3, 0.5, 0.42, 0.2, 0.6)
                if k.lod < 2:
                    band(k, f, s0, s1, 31.8, 'dentil', 0.44, 0.36)
                k.cornice(f, s0, s1, 32.16, [(0.44, 0), (0.7, 0.14), (0.8, 0.34), (0.3, 0.42)], STONE, ends if k.lod < 2 else ('flat', 'flat'))
        dormer(k, f)
        crown(k, f)
    spire(k)


if __name__ == '__main__':
    Kit('clock', 'city').finish(build)
