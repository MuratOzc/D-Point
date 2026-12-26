"""Valley, water mill (site B): hoist house in the gable with chain and sacks, loading doors, flour chute, dormers, roof cowl, iron ties, framed gate."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lib import IRON, Frame, Kit, M, arc
from low import bar, brace

BEAM, PLANK, SHINGLE, SACK = M('timber', 0xd8c4a4, 0.95), M('boards', 0xc8b08c, 0.9), M('slate', 0xb09a80, 0.85), M('stucco', 0xb9a57c, 0.75)
UP = ((1, 0, 0), (0, 1, 0), (0, 0, 1))


def lid(k, g, half, y0, rise, d0, d1, t=0.1):
    """A little saddle roof whose ridge runs along z of the frame."""
    for e in (-1, 1):
        q = [(e * half, y0), (e * half, y0 + t), (0, y0 + rise + t), (0, y0 + rise)]
        k.prism(g, q if e > 0 else q[::-1], (d0, d1), SHINGLE)


def hoist(k, f):
    """Hangs over the yard on the gable side, above every tank."""
    c = f.length / 2
    with k.piece('hoist', f.at(c - 1.0, 9.2, -0.1)):
        g = f.sub(c, 0)
        k.box(g, (-1.1, 1.1), (7.7, 10.2), (0, 1.7), PLANK, foot=False)
        k.box(g, (-1.2, 1.2), (7.5, 7.7), (0, 1.8), BEAM)
        k.prism(g, [(-1.1, 10.2), (1.1, 10.2), (0, 11.3)], (0, 1.68), PLANK)
        lid(k, g, 1.45, 9.9, 1.6, 0, 2.05)
        if k.lod == 2:
            return
        for e in (-1, 1):
            bar(k, g.at(e, 5.9, 0.03), g.at(e, 7.55, 1.6), 0.18, BEAM)
            k.box(g, (e * 1.02 - 0.1, e * 1.02 + 0.1), (7.7, 10.2), (1.68, 1.76), BEAM, foot=False)
        k.box(g, (-0.55, 0.55), (7.75, 9.5), (1.7, 1.75), M('timber', 0x5a4a3a, 0.6))
        k.beam(g.at(0, 10.0, 0), g.at(0, 10.0, 2.7), 0.2, 0.2, BEAM)
        bar(k, g.at(0, 5.1, 2.5), g.at(0, 9.95, 2.5), 0.05, IRON)
        n = k.n(7, 5)
        k.lathe(g.sub(0, 4.2, 2.5), [(0.2, 0), (0.33, 0.12), (0.34, 0.6), (0.12, 0.85), (0.16, 0.98)], n, SACK, smooth=60)


def loading(k, f, s, levels):
    if k.lod == 2:
        return
    for y in levels:
        with k.piece('loading', f.at(s - 1.0, y + 1.3, -0.1)):
            k.box(f, (s - 0.62, s + 0.62), (y, y + 2.0), (0, 0.07), PLANK, foot=False)
            for x in (-0.68, 0.68):
                k.box(f, (s + x - 0.09, s + x + 0.09), (y - 0.1, y + 2.1), (0, 0.13), BEAM, foot=False)
            k.box(f, (s - 0.95, s + 0.95), (y + 2.0, y + 2.2), (0, 0.17), BEAM)
            k.box(f, (s - 0.9, s + 0.9), (y - 0.18, y), (0, 0.25), BEAM)


def frame(k, f, skip=()):
    """Posts and girts over the planks of the upper floors."""
    if k.lod == 2:
        return
    n = f.length
    for a, b in ((0, n / 2), (n / 2, n)):
        for y0, y1 in ((2.75, 5.2), (5.2, 7.75)):
            with k.piece('frame', f.at((a + b) / 2, y0 + 2.2, -0.1)):
                k.box(f, (a, b), (y0 - 0.12, y0 + 0.1), (0, 0.14), BEAM)
                if a == 0 or not any(o['s0'] < a + 0.11 and o['s1'] > a - 0.11 and o['y0'] < y1 and o['y1'] > y0 for o in f.openings):
                    k.box(f, (a if a == 0 else a - 0.11, a + 0.22 if a == 0 else a + 0.11), (y0 + 0.1, y1 - 0.12), (0, 0.12), BEAM, foot=False)
                if b == n:
                    k.box(f, (n - 0.22, n), (y0 + 0.1, y1 - 0.12), (0, 0.12), BEAM, foot=False)
                if k.lod == 0:
                    s = 0.25 if a == 0 else n - 0.25
                    brace(k, f, min(s, s + (1.5 if a == 0 else -1.5)), max(s, s + (1.5 if a == 0 else -1.5)), y0 + 0.12, y1 - 0.14, BEAM, 0.16, 0.08, both=False) if a == 0 else bar(k, f.at(s, y1 - 0.2, 0.05), f.at(s - 1.5, y0 + 0.15, 0.05), 0.12, BEAM)


def gate(k, f):
    if k.lod == 2:
        return
    with k.piece('gate', f.at(3.7, 2.2, -0.2)):
        for s in (4.12, 7.88):
            k.box(f, (s - 0.18, s + 0.18), (0, 3.4), (0, 0.2), BEAM, foot=False)
            bar(k, f.at(s, 2.6, 0.12), f.at(s, 3.62, 1.25), 0.16, BEAM)
        c = [f.at(3.7, 3.55, 1.6), f.at(8.3, 3.55, 1.6), f.at(8.3, 4.35, 0), f.at(3.7, 4.35, 0)]
        t = [p + (0, 0.1, 0) for p in c]
        k.sheet(t + c, [[0, 1, 2, 3], [4, 5, 1, 0], [5, 6, 2, 1], [7, 4, 0, 3], [7, 6, 5, 4]], SHINGLE)
    for s in (1.2, 10.8):
        with k.piece('tie', f.at(s, 1.9, -0.2)):
            k.box(f, (s - 0.04, s + 0.04), (1.8, 2.45), (0, 0.06), IRON, foot=False)
            k.box(f, (s - 0.1, s + 0.1), (2.06, 2.2), (0, 0.08), IRON, foot=False)


def dormer(k, side, x):
    """On the slope: x along the ridge, `side` 1 = front."""
    z, y = side * 3.2, 9.3
    with k.piece('dormer', (x, y + 0.1, z)):
        g = Frame((x, y, side * 4.0), (side, 0, 0), (0, 1, 0), (0, 0, side))
        k.prism(g, [(-0.6, -0.3), (0.6, -0.3), (0.6, 0.75), (0, 1.35), (-0.6, 0.75)], (-1.9, 0), PLANK)
        lid(k, g, 0.85, 0.55, 0.9, -2.1, 0.25, 0.08)
        if k.lod < 2:
            k.box(g, (-0.34, 0.34), (0.0, 0.7), (0, 0.04), M('zinc', 0x46535d, 0.7))
            k.box(g, (-0.03, 0.03), (0.0, 0.7), (0, 0.07), BEAM, foot=False)
            k.box(g, (-0.42, 0.42), (-0.1, 0.0), (0, 0.1), BEAM)


def cowl(k):
    with k.piece('cowl', (0.5, 12.2, 0.8)):
        g = Frame((0, 12.3, 0), *UP)
        k.block(g, 2.0, 1.2, 1.2, PLANK, foot=False)
        if k.lod < 2:
            for e in (-1, 1):
                for i in range(3):
                    k.box(g, (-0.85, 0.85), (0.35 + i * 0.27, 0.45 + i * 0.27), (e * 0.6 - 0.07, e * 0.6 + 0.07), BEAM)
        lid(k, Frame(g.o, g.z, g.y, g.x), 0.95, 1.05, 0.75, -1.3, 1.3)


def chute(k, f):
    if k.lod == 2:
        return
    with k.piece('chute', f.at(8.4, 5.6, -0.1)):
        a, b = f.at(8.6, 6.3, 0.05), f.at(8.6, 4.4, 1.3)
        k.beam(a, b, 0.5, 0.5, PLANK)
        k.box(f, (8.25, 8.95), (5.7, 6.35), (0, 0.5), PLANK)
        bar(k, f.at(8.6, 3.7, 0.03), f.at(8.6, 4.7, 0.9), 0.14, BEAM)


def build(k):
    w = [k.wall(i) for i in range(4)]
    for f in w:
        frame(k, f)
    hoist(k, w[1])
    loading(k, w[1], 5.0, (2.8, 5.4))
    loading(k, w[3], 5.0, (2.8, 5.4))
    gate(k, w[0])
    chute(k, w[2])
    for side in (1, -1):
        for x in (-3.0, 3.0):
            dormer(k, side, x)
    cowl(k)


if __name__ == '__main__':
    Kit('house7_60x49x50', 'valley').finish(build)
