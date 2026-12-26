"""Snow, railway station: clock turret on the ridge, framed windows with little gables, carved gable boards, hoods over the doors, platform roof with a toothed edge, name boards, lamps and a telegraph arm."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lib import IRON, Frame, Kit, M, arc
from low import UP, bar, brackets, gable, glazed, hood, lamp, letter, spike

SNOW, TRIM, WHITE, SLATE = M('stucco', 0xcfe0ff, 1.4), M('paint', slot='trim', k=1.1), M('paint', 0xe8e2d2, 1.0), M('slate', k=0.8)
NAME = 'FJELL'


def casing(k, f, o):
    a, b, y0, y1 = o['s0'], o['s1'], o['y0'], o['y1']
    c = (a + b) / 2
    with k.piece('casing', f.at(a - 0.35, (y0 + y1) / 2, -0.05)):
        k.mould(f, [(a, y0 - 0.02), (a, y1), (b, y1), (b, y0 - 0.02)], [(0, 0.09), (0.16, 0.09), (0.16, 0)] if k.lod == 0 else [(0, 0.07), (0.16, 0.07)], WHITE, ends=False)
        k.prism(f, [(a - 0.28, y1 + 0.14), (b + 0.28, y1 + 0.14), (c, y1 + 0.46)], (0, 0.16), TRIM)
        k.box(f, (a - 0.2, b + 0.2), (y0 - 0.14, y0), (0, 0.16), WHITE)


def board(k, f, s, y):
    """The name of the place on a white board."""
    with k.piece('board', f.at(s, y + 0.3, -0.05)):
        k.box(f, (s - 1.55, s + 1.55), (y, y + 0.68), (0, 0.08), WHITE)
        for i, c in enumerate(NAME if k.lod < 2 else ''):
            letter(k, f.sub(s - 1.22 + i * 0.52, y + 0.13, 0.1), c, 0.34, 0.42, 0.075, TRIM, False)


def turret(k):
    with k.piece('turret', (0.5, 9.1, 0.5)):
        g = Frame((0, 8.6, 0), *UP)
        k.block(g, 1.9, 2.7, 1.9, TRIM, foot=False)
        for a in (0, 90, 180, 270):
            q = g.sub(0, 1.85, 0, a).sub(0, 0, 0.95)
            if a % 180 == 0:
                ring = arc(0, 0, 0.66, 360, 0, k.n(14, 9, 6))[:-1]
                glazed(k, q, 'clock', ring, 0.05, (-0.66, -0.66, 1.32, 1.32), slot='none')
                if k.lod < 2:
                    k.mould(q, ring, [(0, 0.05), (0.04, 0.13), (0.13, 0)], WHITE, closed=True, smooth=50)
            elif k.lod < 2:
                glazed(k, q.sub(0, -0.6), 'louvre', [(-0.5, 0), (-0.5, 1.1), (0.5, 1.1), (0.5, 0)], 0.04, slot='none')
        k.lathe(g.sub(0, 2.7, 0, 45), [(1.2, 0), (1.75, 0), (1.75, 0.16), (0.42, 1.5), (0.0, 2.6)], 4, SNOW, lid=False, smooth=10)
        spike(k, g.sub(0, 4.9), 0.07, 1.3, IRON, knob=0.12)


def ends(k, f):
    gable(k, f, 4.2, 6.1, 3.3, TRIM, 0.2, 0.32, 0.9, cap=SNOW)
    with k.piece('collar', f.at(4.2, 7.3, -0.05)):
        k.box(f, (1.9, 6.5), (7.55, 7.75), (0.02, 0.2), TRIM)
        bar(k, f.at(4.2, 7.6, 0.12), f.at(4.2, 9.5, 0.12), 0.18, TRIM)
        if k.lod == 0:
            for e in (-1, 1):
                bar(k, f.at(4.2 + e * 1.9, 7.6, 0.12), f.at(4.2 + e * 0.05, 8.5, 0.12), 0.13, TRIM)
                bar(k, f.at(4.2 + e * 0.95, 7.6, 0.12), f.at(4.2 + e * 0.95, 8.5, 0.12), 0.11, TRIM)
    if k.lod < 2:
        for a, b in ((0, 4.2), (4.2, 8.4)):
            with k.piece('belt', f.at((a + b) / 2, 3.6, -0.05)):
                k.box(f, (a, b), (2.98, 3.16), (0, 0.12), TRIM)
    board(k, f, 4.2, 3.35)


def sides(k, f):
    n = 6
    for i in range(n) if k.lod < 2 else ():
        a, b = 3.5 * i, 3.5 * (i + 1)
        with k.piece('eaves', f.at((a + b) / 2, 5.98, -0.05)):
            brackets(k, f, a, b, 5.3, 0.62, 0.72, 0.13, 1.75, TRIM)
            k.box(f, (a, b), (5.86, 6.04), (0, 0.12), TRIM)
    for s in (0.1, 20.9) if k.lod < 2 else ():
        for y0, y1 in ((0.5, 3.4), (3.4, 5.9)):
            with k.piece('corner', f.at(min(max(s, 0.3), 20.7), (y0 + y1) / 2, -0.05)):
                k.box(f, (s - 0.14, s + 0.14), (y0, y1), (0, 0.1), WHITE, foot=False)


def platform(k):
    """Toothed edge and lamps of the roof over the platform."""
    f = Frame((10.5, 0, -7.6), (-1, 0, 0), (0, 1, 0), (0, 0, -1))
    n = k.n(42, 21, 1)
    for i in range(3):
        with k.piece('edge', (7 - 7 * i, 3.2, -5.9)):
            k.box(f, (7 * i, 7 * i + 7), (3.05, 3.42), (0, 0.08), TRIM)
            m = n // 3
            for j in range(m):
                a, c = 7 * i + 7 * j / m, 7 / m
                k.sheet([f.at(a, 3.06, 0.04), f.at(a + c * 0.9, 3.06, 0.04), f.at(a + c * 0.9, 2.94, 0.04), f.at(a + c * 0.45, 2.76, 0.04), f.at(a, 2.94, 0.04)], [[4, 3, 2, 1, 0]], WHITE)
            if k.lod == 0:
                for x in (7 * i + 0.9, 7 * i + 6.1):
                    bar(k, f.at(x, 3.05, -0.3), f.at(x, 2.7, -0.3), 0.04, IRON)
                    k.lathe(f.sub(x, 2.52, -0.3), [(0.26, 0), (0.05, 0.22)], 8, IRON, smooth=60)


def build(k):
    w = [k.wall(i) for i in range(4)]
    for f in w:
        for o in f.openings if k.lod < 2 else ():
            if o['kind'] in ('tall', 'casement'):
                casing(k, f, o)
    sides(k, w[0])
    sides(k, w[2])
    ends(k, w[1])
    ends(k, w[3])
    for a, b in ((9.7, 11.3), (3.9, 5.6)):
        hood(k, w[0], a, b, 2.7, SNOW, TRIM, 1.1)
    board(k, w[0], 15.8, 3.0)
    turret(k)
    platform(k)
    for s in (8.7, 12.4):
        with k.piece('lamp', w[0].at(s, 2.75, -0.05)):
            lamp(k, w[0], s, 2.85, 0.6)
    if k.lod < 2:
        with k.piece('telegraph', w[1].at(4.2, 5.9, -0.05)):
            f = w[1]
            for y in (6.3, 6.65):
                bar(k, f.at(3.3, y, 0.28), f.at(5.1, y, 0.28), 0.08, TRIM)
            bar(k, f.at(4.2, 5.9, 0.14), f.at(4.2, 6.9, 0.14), 0.12, TRIM)
            for s in (3.4, 3.8, 4.6, 5.0) if k.lod == 0 else ():
                for y in (6.34, 6.69):
                    k.lathe(f.sub(s, y, 0.28), [(0.06, 0), (0.06, 0.1), (0.0, 0.16)], 5, WHITE, lid=False)


if __name__ == '__main__':
    Kit('snow_station', 'snow').finish(build)
