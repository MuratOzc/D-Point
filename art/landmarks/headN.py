"""City, both head buildings of the station: pilasters over two floors, pediments, bracketed cornice, iron and glass canopy, bracket clock, ridge turret. Pieces of the walls that are gone are left out by the game."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lib import COPPER, GLASS, IRON, Frame, Kit, M, arc
from low import DARK, STONE, band, bar, brackets, glazed, spike

EDGES = {34: (0, 4.8, 8.9, 12.95, 17.0, 21.05, 25.1, 29.2, 34), 15: (0, 5.2, 9.8, 15)}


def bay(k, f, a, b, last):
    n = f.length
    ends = ('mitre' if a == 0 else 'flat', 'mitre' if last else 'flat')
    m = (a + b) / 2
    for y0, y1, w, d, on in ((0.35, 5.1, 1.0, 0.26, 4.6), (5.75, 9.42, 0.76, 0.2, 7.5), (9.7, 12.95, 0.7, 0.17, 11.7)):
        with k.piece('pilaster', f.at(b - (0.95 if last else 0.3), on, -0.2)):
            g = f.sub(b if not last else b - w / 2, 0)
            if k.lod < 2:
                k.box(g, (-w / 2, w / 2), (y0, y1), (0, d), STONE, foot=False)
            if k.lod == 0 and y0 > 1:
                k.box(g.sub(0, y1 - 0.34).roll(180).sub(0, -0.34), (-w / 2 - 0.12, w / 2 + 0.12), (0, 0.34), (0, d + 0.12), STONE, taper=0.1)
    with k.piece('string', f.at(m, 4.9, -0.2)):
        if k.lod < 2:
            k.cornice(f, a, b, 5.1, [(0.26, 0), (0.44, 0.16), (0.44, 0.3), (0, 0.4)], STONE, ends)
    with k.piece('crown', f.at(m, 12.6, -0.2)):
        k.cornice(f, a, b, 13.0, [(0.18, 0), (0.24, 0.3), (0.66, 0.5), (0.72, 0.78), (0, 0.86)] if k.lod == 0 else [(0.18, 0), (0.72, 0.78), (0, 0.86)], STONE, ends)
        if k.lod < 2:
            band(k, f, a, b, 12.96, 'dentil', 0.25, 0.34)
    if k.lod == 2:
        return
    c = [(o['s0'] + o['s1']) / 2 for o in f.openings if a < o['s0'] and o['s1'] < b and o['y0'] > 5]
    for s in c[:1]:
        with k.piece('hood', f.at(s - 1.2, 9.1, -0.2)):
            k.cornice(f, s - 1.3, s + 1.3, 9.08, [(0.04, 0), (0.26, 0.12), (0.26, 0.2), (0, 0.22)], STONE)
        with k.piece('gable', f.at(s, 9.45, -0.2)):
            k.prism(f, [(s - 1.45, 9.3), (s + 1.45, 9.3), (s, 9.96)], (0, 0.2), STONE)
        with k.piece('hood', f.at(s - 1.2, 11.0, -0.2)):
            k.box(f, (s - 1.15, s + 1.15), (10.06, 10.26), (0, 0.24), STONE)
            if k.lod == 0:
                brackets(k, f, s - 1.1, s + 1.1, 9.78, 0.28, 0.2, 0.2, 1.8)


def canopy(k, f, edges):
    """Hangs over the way in, high enough for a tank below."""
    d = 2.4
    for a, b in zip(edges, edges[1:]):
        with k.piece('canopy', f.at((a + b) / 2, 4.6, -0.2)):
            y0, y1 = 4.55, 5.05
            q = [f.at(a, y0, d), f.at(b, y0, d), f.at(b, y1, 0.3), f.at(a, y1, 0.3)]
            k.sheet(q, [[0, 1, 2, 3]], M('zinc', 0x39464a, 0.6))
            if k.lod == 2:
                continue
            k.box(f, (a, b), (y0 - 0.2, y0 + 0.05), (d - 0.02, d + 0.08), IRON)
            band(k, f, a, b, y0 - 0.5, 'quatre', d + 0.09, 0.34, 'none', tint=0.35)
            for i in range(5 if k.lod == 0 else 2):
                s = a + (b - a) * i / (4 if k.lod == 0 else 1)
                bar(k, f.at(s, y1 - 0.02, 0.2), f.at(s, y0 - 0.02, d), 0.09, IRON)
            for s in (a, b):
                bar(k, f.at(s, 3.5, 0.26), f.at(s, y0 - 0.02, d * 0.7), 0.1, IRON)


def clock(k, f, s, y):
    r, d = 0.85, 1.5
    with k.piece('clock', f.at(s - 1.4, y, -0.2)):
        for e in (-1, 1):
            g = Frame(f.at(s + e * 0.17, y, d), -f.z * e, f.y, f.x * e)
            ring = arc(0, 0, r, 360, 0, k.n(14, 8, 6))[:-1]
            glazed(k, g, 'clock', ring, 0, (-r, -r, 2 * r, 2 * r), slot='none', tint=1.2)
            if k.lod < 2:
                k.mould(g, ring, [(0, 0), (0.0, 0.08), (0.12, 0.04), (0.12, -0.17)], IRON, closed=True, smooth=50)
        if k.lod < 2:
            bar(k, f.at(s, y + 0.9, 0), f.at(s, y + 1.0, d + 0.2), 0.12, IRON)
            bar(k, f.at(s, y - 0.4, 0.15), f.at(s, y + 0.95, d - 0.3), 0.08, IRON)


def turret(k):
    with k.piece('turret', (0.4, 16.4, -1.6)):
        g = Frame((0, 16.3, 0), (1, 0, 0), (0, 1, 0), (0, 0, 1))
        k.block(g, 2.6, 1.3, 2.6, M('zinc', 0x8a9094, 0.6))
        k.block(g.sub(0, 1.3), 2.1, 2.3, 2.1, STONE, foot=False)
        for q in range(4):
            h = g.sub(0, 0, 0, 90 * q)
            ring = arc(0, 0, 0.8, 360, 0, k.n(14, 8, 6))[:-1]
            glazed(k, h.sub(0, 2.45), 'clock', ring, 1.07, (-0.8, -0.8, 1.6, 1.6))
        k.box(g, (-1.35, 1.35), (3.6, 3.82), (-1.35, 1.35), STONE)
        k.lathe(g.sub(0, 3.82, 0, 45), [(1.78, 0), (1.3, 0.7), (0.62, 1.2), (0.3, 1.9), (0, 3.6)] if k.lod < 2 else [(1.78, 0), (0.62, 1.2), (0, 3.6)], 4, COPPER, lid=False, smooth=30)
        if k.lod < 2:
            spike(k, g.sub(0, 7.2), 0.05, 1.5, IRON, (4, 3, 3), 0.14)


def build(k):
    for i in range(4):
        f = k.wall(i)
        e = EDGES[round(f.length)]
        for a, b in zip(e, e[1:]):
            bay(k, f, a, b, b == e[-1])
    canopy(k, k.wall(0), (12.95, 17.0, 21.05, 25.1))
    clock(k, k.wall(0), 17.0, 7.4)
    turret(k)


if __name__ == '__main__':
    Kit('headN', 'city').finish(build)
