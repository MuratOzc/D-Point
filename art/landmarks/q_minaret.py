"""Desert, minaret of the market mosque (site B): carved lattice, lobed blind windows, tile bands, stepped teeth, ribbed cap with golden balls."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lib import Frame, Kit, M
from low import STUCCO, around, band, bar, horseshoe_frame, jamur, merlons, panel

GREEN = M('zinc', 0x2f7d62, 1.6)
N, C = 6.2, 3.1


def shaft(k, w):
    base = [(0.2, 0), (0.2, 1.2), (0.06, 1.5), (0, 1.55)]
    string = [(0.02, 0), (0.12, 0.1), (0.12, 0.24), (0, 0.32)]
    if k.lod < 2:
        for i, f in enumerate(w):
            for s0, s1, ends in ([(0, 2.45, ('mitre', 'flat')), (3.75, N, ('flat', 'mitre'))] if i == 0 else [(0, C, ('mitre', 'flat')), (C, N, ('flat', 'mitre'))]):
                with k.piece('base', f.at((s0 + s1) / 2, 0.7, -0.2)):
                    k.cornice(f, s0, s1, 0, base, STUCCO, ends)
        for y in (5.0, 13.0):
            around(k, w, y, string, STUCCO, 'string')
    for i, f in enumerate(w):
        if i:
            with k.piece('blind', f.at(1.5, 3, -0.2)):
                panel(k, f, C, 1.9, 1.35, 2.75, 'lobed')
        with k.piece('lobed', f.at(1.6, 7, -0.2)):
            for s in (1.75, 4.45):
                panel(k, f, s, 6.1, 1.8, 4.04, 'lobed', wide=0.14)
            if k.lod < 2:
                k.box(f, (0.6, N - 0.6), (5.72, 5.94), (0, 0.18), STUCCO)
        with k.piece('tiles', f.at(1.6, 11.6, -0.2)):
            band(k, f, 0.35, N - 0.35, 10.75, 'zellige', 0.04, 0.95, 'none')
            band(k, f, 0.35, N - 0.35, 11.95, 'knot', 0.06, 0.5, 'wall')
        with k.piece('sebka', f.at(1.6, 16.5, -0.2)):
            panel(k, f, C, 13.75, 4.9, 6.2, 'sebka', box=(-3.1 * 0.9, 0, 3.1 * 1.8, 6.2), d=0.02, out=0.16, wide=0.2)
        with k.piece('tiles', f.at(1.6, 21.5, -0.2)):
            band(k, f, 0.0, N, 21.0, 'zellige', 0.05, 1.15, 'none')
        for s0, s1, ends in ((0, C, ('mitre', 'flat')), (C, N, ('flat', 'mitre'))):
            with k.piece('crown', f.at((s0 + s1) / 2, 23, -0.2)):
                k.cornice(f, s0, s1, 22.4, [(0.02, 0), (0.14, 0.2), (0.14, 0.4), (0.34, 0.75), (0.34, 0.95), (0, 1.1)] if k.lod == 0 else [(0.02, 0), (0.34, 0.75), (0.34, 0.95), (0, 1.1)], STUCCO, ends)
                merlons(k, f.sub(0, 0, 0.1), s0, s1, 23.45, 1.5, 0.95, 0.42)
    f = w[0]
    if k.lod < 2:
        with k.piece('portal', f.at(1.9, 3.0, -0.2)):
            g = f.sub(C, 0)
            horseshoe_frame(k, g, 1.36, 2.2, 0.22, 0.34, k.n(10, 6))
            k.mould(g, [(-1.35, 0), (-1.35, 4.2), (1.35, 4.2), (1.35, 0)], [(-0.02, 0), (0.03, 0.2), (0.2, 0.2), (0.24, 0)], STUCCO, ends=False)
            band(k, g, -1.3, 1.3, 3.45, 'zellige', 0.05, 0.7, 'none')


def lantern(k):
    w = [k.wall(i) for i in range(4, 8)]
    for f in w:
        with k.piece('lantern', f.at(1.6, 25.4, -0.2)):
            panel(k, f, 1.6, 24.0, 1.2, 2.45, 'lobed', wide=0.12)
            band(k, f, 0, 3.2, 26.5, 'zellige', 0.04, 0.6, 'none')
            if k.lod < 2:
                k.cornice(f, 0, 3.2, 27.05, [(0.02, 0), (0.2, 0.2), (0, 0.3)], STUCCO, ('mitre', 'mitre'))
            merlons(k, f.sub(0, 0, 0.0), 0, 3.2, 27.25, 0.65, 0.5, 0.24)
    with k.piece('cap', (0.3, 28.9, 0.8)):
        g = Frame((0, 27.2, 0), (1, 0, 0), (0, 1, 0), (0, 0, 1))
        rib = [(1.62, 0), (1.42, 0.97), (0.84, 1.68), (0.0, 1.96)]
        for x, z in ((1, 1), (1, -1), (-1, -1), (-1, 1)) if k.lod < 2 else ():
            for (r0, y0), (r1, y1) in zip(rib, rib[1:]):
                bar(k, g.at(x * r0, y0, z * r0), g.at(x * r1, y1, z * r1), 0.16, GREEN)
        jamur(k, g.sub(0, 1.85), 0.62)


def build(k):
    shaft(k, [k.wall(i) for i in range(4)])
    lantern(k)


if __name__ == '__main__':
    Kit('q_minaret', 'desert').finish(build)
