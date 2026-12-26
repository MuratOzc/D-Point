"""Coast, abbey church (site A): stepped round portal, rose, buttresses, corbel tables, twin arches in the bell tower, bells and crosses."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lib import GILT, IRON, Frame, Kit, M, arc
from low import DARK, STONE, STRING, around, bar, brackets, column, cross, glazed, scaled, surround, window
from parts import round_arch

RUBBLE, BRONZE = M('fieldstone', slot='wall', k=0.95), M('zinc', 0x8a6a3a, 0.7)
UP = ((1, 0, 0), (0, 1, 0), (0, 0, 1))


def table(k, f, a, b, y, on, n, ends=('back', 'back'), name='table'):
    """Row of corbels under a moulding."""
    for i in range(n):
        s0, s1 = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
        with k.piece(name, f.at((s0 + s1) / 2, on, -0.2)):
            brackets(k, f, s0, s1, y, 0.3, 0.2, 0.18, 0.55)
            k.cornice(f, s0, s1, y + 0.3, [(0, 0), (0.22, 0), (0.3, 0.2), (0, 0.26)], STONE, (ends[0] if i == 0 else 'flat', ends[1] if i == n - 1 else 'flat'))


def front(k, f):
    with k.piece('rose', f.at(3.4, 6.4, -0.2)):
        g, r = f.sub(5.0, 6.35), 1.25
        ring = arc(0, 0, r, 360, 0, k.n(18, 12, 8))[:-1]
        glazed(k, g, 'rose', ring, 0.04, (-r, -r, 2 * r, 2 * r))
        if k.lod < 2:
            k.mould(g, ring, [(0, 0), (0.06, 0.26), (0.24, 0.26), (0.4, 0.06)] if k.lod == 0 else [(0, 0), (0.06, 0.26), (0.4, 0.06)], STONE, closed=True, smooth=50)
    if k.lod == 2:
        return
    with k.piece('portal', f.at(5.4, 2.0, -0.2)):
        g, n = f.sub(7.05, 0), k.n(10, 6)
        surround(k, g, round_arch(1.9, 2.15, n), 0.2, 0.34, DARK)
        surround(k, g, round_arch(2.66, 2.15, n), 0.42, 0.42, STONE)
        for e in (-1, 1):
            column(k, g.sub(e * 1.14, 0, 0.3), 2.15, 0.13)
            if k.lod == 0:
                column(k, g.sub(e * 1.5, 0, 0.5), 2.15, 0.13)
        glazed(k, g.sub(0, 4.25), 'roundel', arc(0, 0, 0.34, 360, 0, 8)[:-1], 0.04)
        k.twins(g, (0.98, 1.72), (0, 2.7), (0, 0.6), 'stone')
    with k.piece('cross', f.at(5.4, 10.4, -0.2)):
        cross(k, Frame(f.at(5.0, 11.0, -0.1), f.x, f.y, f.z), 1.7, STONE, t=0.2)
        for e in (-1, 1):
            q = [(5 + e * 5.35, 8.35), (5 + e * 5.35, 8.6), (5, 11.2), (5, 10.9)]
            k.prism(f, q if e > 0 else q[::-1], (0, 0.37), STONE)


def side(k, f, posts):
    for s in posts:
        with k.piece('buttress', f.at(s, 3.0, -0.2)):
            w, h, d = 0.5, 6.0, 0.6
            k.box(f, (s - w, s + w), (0, h), (0, d), RUBBLE, foot=False)
            c = [(s - w - 0.06, h, 0), (s + w + 0.06, h, 0), (s + w + 0.06, h, d + 0.08), (s - w - 0.06, h, d + 0.08), (s - w - 0.06, h + 0.9, 0), (s + w + 0.06, h + 0.9, 0)]
            k.sheet([f.at(*p) for p in c], [[3, 2, 5, 4], [0, 3, 4], [2, 1, 5], [0, 1, 2, 3]], STONE, smooth=10)
            k.solid(f, (s - w, s + w), (0, h + 0.4), (0, d), 'stone')
    for o in f.openings if k.lod < 2 else ():
        s = (o['s0'] + o['s1']) / 2
        with k.piece('window', f.at(o['s0'] - 0.5, 3.0, -0.2)):
            window(k, f, s, o['y0'], 1.04, 3.05, 'round', 'round', 0.16, 0.26, segs=(8, 5, 3), box=(-0.52, -0.6, 1.04, 3.65), d=0.12)


def pair(k, g):
    """Two small arches on a slim column in an opening 1.4 m wide."""
    n = k.n(5, 3)
    big, a, b = arc(0, 1.9, 0.72, 0, 180, n + 3), arc(-0.39, 1.62, 0.32, 180, 0, n), arc(0.39, 1.62, 0.32, 180, 0, n)
    k.prism(g, [(0.72, 1.62), *big, (-0.72, 1.62), *a, *b], (-0.42, -0.2), STONE)
    column(k, g.sub(0, 0, -0.31), 1.62, 0.09, capital=0.2, base=0.14, sides=(6, 4, 4))


def tower(k, w):
    for y in (4.45, 9.05, 13.65) if k.lod < 2 else ():
        around(k, w, y, STRING, STONE, 'string')
    for f in w:
        table(k, f, 0, f.length, 17.75, 17.6, 2, ('mitre', 'mitre'), 'eaves')
        for y in (5.6, 10.2, 14.8) if k.lod < 2 else ():
            with k.piece('pair', f.at(1.2, y + 1.4, -0.2)):
                pair(k, f.sub(2.5, y))
        if k.lod < 2 and f.openings[0]['y0'] < 3:
            with k.piece('window', f.at(1.2, 2.4, -0.2)):
                window(k, f, 2.5, 1.0, 1.4, 2.6, 'lead', 'square', 0.14, 0.24, d=0.1)
    x, z = 7.2, 7.4
    with k.piece('cross', (x + 0.4, 20.0, z + 0.4)):
        g = Frame((x, 20.5, z), *UP)
        k.lathe(g, [(0.3, -0.2), (0.12, 0.2), (0.28, 0.42), (0, 0.66)], k.n(8, 5, 4), STONE, lid=False, smooth=60)
        cross(k, g.sub(0, 0.6), 1.5, IRON, t=0.08)
    if k.lod == 0:
        with k.piece('bell', (x, 18.3, z)):
            k.lathe(Frame((x, 15.6, z), *UP), [(0.62, 0), (0.54, 0.18), (0.4, 0.55), (0.33, 0.9), (0, 1.05)], 10, BRONZE, lid=False, smooth=60)
            bar(k, (x, 16.6, z), (x, 18.3, z), 0.1, IRON)


def build(k):
    w = [k.wall(i) for i in range(8)]
    front(k, w[0])
    side(k, w[1], (7.6, 14.3, 21.4))
    side(k, w[3], (0.6, 7.6, 14.3, 21.4))
    side(k, w[2], (0.6, 9.4))
    table(k, w[1], 6.2, 22, 7.9, 7.6, 4)
    table(k, w[3], 0, 22, 7.9, 7.6, 6)
    tower(k, w[4:8])


if __name__ == '__main__':
    Kit('abbey', 'coast').finish(build)
