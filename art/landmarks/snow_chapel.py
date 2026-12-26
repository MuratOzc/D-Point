"""Snow, stave chapel by the wood: carved portal, gallery roofs on posts, dragon heads on every gable, crossed braces, shingle skirts and a turret on the spire."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np

from lib import GILT, IRON, Frame, Kit, M, arc
from low import bar, brace, cross
from parts import round_arch

SNOW = M('stucco', 0xcfe0ff, 1.4)
TAR, POST, SHINGLE = M('timber', 0x8a6a4c, 0.8), M('timber', 0xb08a60, 0.95), M('slate', 0x8a7460, 0.8)
UP = ((1, 0, 0), (0, 1, 0), (0, 0, 1))
PITCH = math.atan2(4.4, 3.2)


def dragon(k, f, s, mat=POST):
    """A carved head on a curved neck, looking along the x axis of the frame."""
    w = 0.07 * s
    neck = [(0, 0), (0.26, 0.1), (0.5, 0.42), (0.56, 0.82), (0.72, 1.08), (1.16, 1.06), (1.2, 0.98), (0.92, 0.9), (1.12, 0.8), (0.86, 0.72), (0.72, 0.36), (0.42, -0.1), (0.1, -0.24)]
    if k.lod:
        neck = [(0, 0), (0.5, 0.42), (0.66, 1.08), (1.18, 1.02), (0.86, 0.72), (0.42, -0.1)]
    k.prism(f, [(x * s, y * s) for x, y in neck[::-1]], (-w, w), mat, smooth=50)
    if k.lod == 0:
        k.prism(f, [(0.66 * s, 1.04 * s), (0.86 * s, 1.06 * s), (0.6 * s, 1.36 * s)], (-w * 0.7, w * 0.7), mat)


def ridge(k, z0, z1):
    """Bargeboards, crest and dragons of the nave."""
    top, eave = 7.86, 3.4 - 0.5 * math.sin(PITCH)
    half = 3.2 + 0.5 * math.cos(PITCH)
    for z, e, on in ((z0, -1, -6.0),):
        for x in (-1, 1):
            with k.piece('barge', (x * 1.4, 5.0, on)):
                f = Frame((0, 0, z + e * 0.5), *UP)
                q = [(x * half, eave), (x * half, eave + 0.36), (0, top + 0.34), (0, top - 0.06)]
                k.prism(f, q if x > 0 else q[::-1], (-0.06, 0.06), POST)
        with k.piece('dragon', (0.3, 6.6, on)):
            dragon(k, Frame((0, top + 0.1, z), (0, 0, e), (0, 1, 0), (-e, 0, 0)), 1.25)
    if k.lod < 2:
        n = 5
        for i in range(n):
            a, b = z0 + (z1 - z0) * i / n, z0 + (z1 - z0) * (i + 1) / n
            with k.piece('crest', (0.5, 7.0, (a + b) / 2)):
                k.box(Frame((0, top, 0), *UP), (-0.06, 0.06), (0, 0.26), (a, b), POST, foot=False)
                for j in range(3 if k.lod == 0 else 0):
                    z = a + (b - a) * (j + 0.5) / 3
                    k.prism(Frame((0, top + 0.26, z), (0, 0, 1), (0, 1, 0), (-1, 0, 0)), [(-0.16, 0), (0.16, 0), (0.07, 0.14), (0, 0.32), (-0.07, 0.14)], (-0.04, 0.04), POST)


def gallery(k, f, spans):
    """The low roof round a stave church: a shingle skirt on short posts against the wall."""
    y, d = 3.2, 0.62
    for a, b in spans:
        with k.piece('skirt', f.at((a + b) / 2, 2.95, -0.1)):
            c = [f.at(a, y + 0.35, 0), f.at(b, y + 0.35, 0), f.at(b, y - 0.5, d + 0.2), f.at(a, y - 0.5, d + 0.2)]
            t = [p + (0, 0.16, 0) for p in c]
            k.sheet(t + c, [[3, 2, 1, 0], [7, 6, 2, 3], [6, 5, 1, 2], [4, 7, 3, 0]], SNOW, smooth=60)
            k.sheet(c, [[0, 1, 2, 3]], SHINGLE)
            k.box(f, (a, b), (y - 0.62, y - 0.44), (d - 0.12, d + 0.06), POST)
            n = max(1, round((b - a) / 1.2))
            for i in range(n + 1) if k.lod < 2 else ():
                s = a + 0.1 + (b - a - 0.2) * i / n
                bar(k, f.at(s, y - 1.25, 0.02), f.at(s, y - 0.52, d - 0.03), 0.13, POST)
            k.solid(f, (a, b), (y - 0.62, y + 0.2), (0, d + 0.1), 'timber')


def bay(k, f, a, b, y0, y1):
    """Upright staves, plates and crossed braces on a piece of wall."""
    if k.lod == 2:
        return
    with k.piece('staves', f.at((a + b) / 2, (y0 + y1) / 2, -0.1)):
        for s in (a, b):
            k.lathe(f.sub(s, 0), [(0.15, y0), (0.13, y1)], k.n(6, 4), POST, lid=k.lod == 0 and y0 > 1, smooth=70)
        k.box(f, (a, b), (y1 - 0.2, y1), (0, 0.12), POST)
        if k.lod == 0:
            brace(k, f, a + 0.14, b - 0.14, y0 + 0.1, y1 - 0.22, TAR, 0.13, 0.095)


def portal(k, f, c):
    """Carved door case with a steep gable, a dragon on its top."""
    with k.piece('portal', f.at(c - 0.8, 1.6, -0.1)):
        g = f.sub(c, 0)
        for e in (-1, 1):
            k.lathe(g.sub(e * 0.72, 0, 0.16), [(0.2, 0), (0.2, 0.3), (0.13, 0.36), (0.12, 2.0), (0.2, 2.16), (0.2, 2.34)] if k.lod == 0 else [(0.15, 0), (0.15, 2.34)], k.n(8, 5, 4), POST, lid=False, smooth=40)
        if k.lod < 2:
            k.mould(g, round_arch(1.04, 1.7, k.n(8, 5)), [(0, 0), (0.02, 0.1), (0.14, 0.1), (0.16, 0)], POST, ends=False)
        k.twins(g, (0.5, 0.94), (0, 2.3), (0, 0.38), 'timber')
    with k.piece('gable', f.at(c - 0.8, 1.6, -0.1)):
        k.prism(g, [(-0.95, 2.3), (0.95, 2.3), (0, 3.55)], (0, 0.2), TAR)
        for x in (-1, 1):
            q = [(x * 1.3, 2.05), (x * 1.3, 2.25), (0, 3.95), (0, 3.7)]
            k.prism(g, q if x > 0 else q[::-1], (0, 0.75), SNOW if k.lod == 2 else SHINGLE)
            if k.lod < 2:
                k.prism(g, [(p[0], p[1] + 0.2) for p in (q if x > 0 else q[::-1])], (0, 0.78), SNOW)
                bar(k, g.at(x * 1.0, 1.4, 0.02), g.at(x * 0.9, 2.6, 0.6), 0.12, POST)
        if k.lod < 2:
            dragon(k, Frame(g.at(0, 3.85, 0.4), g.z, g.y, -g.x), 0.55)
        k.solid(g, (-1.2, 1.2), (2.3, 3.5), (0, 0.76), 'timber')


def tower(k, w):
    f, r, l = w
    for i, g in enumerate(w):
        n = g.length
        for y0, y1 in ((3.1, 5.8), (5.95, 8.6)):
            if i:
                bay(k, g, 0.0 if i == 2 else 0.1, n - (0.1 if i == 2 else 0.0), y0, y1)
            elif k.lod < 2:
                with k.piece('staves', g.at(0.5, (y0 + y1) / 2, -0.1)):
                    for s in (0.0, n):
                        k.lathe(g.sub(s, 0), [(0.15, y0), (0.13, y1)], k.n(6, 4), POST, lid=k.lod == 0 and y0 > 1, smooth=70)
                    k.box(g, (0, n), (y1 - 0.2, y1), (0, 0.12), POST)
        with k.piece('skirt', g.at(0.5, 5.6, -0.1)):
            a, b, o = 0.0, n, 0.5
            c = [g.at(a, 6.1, 0), g.at(b, 6.1, 0), g.at(b + (o if i != 1 else 0), 5.6, o), g.at(a - (o if i != 2 else 0), 5.6, o)]
            t = [p + (0, 0.13, 0) for p in c]
            k.sheet(t + c, [[3, 2, 1, 0], [7, 6, 2, 3]], SNOW, smooth=60)
            k.sheet(c, [[0, 1, 2, 3]], SHINGLE)
        with k.piece('gablet', g.at(n / 2, 9.2, -0.5)):
            h = g.sub(n / 2, 8.55, 0.12)
            k.prism(h, [(-0.75, 0), (0.75, 0), (0, 1.55)], (-0.9, 0), TAR)
            for x in (-1, 1):
                q = [(x * 0.95, -0.15), (x * 0.95, 0.05), (0, 1.86), (0, 1.6)]
                k.prism(h, q if x > 0 else q[::-1], (-0.9, 0.24), SNOW)
            if k.lod < 2:
                dragon(k, Frame(h.at(0, 1.74, -0.1), h.z, h.y, -h.x), 0.6)
    with k.piece('vane', (0.3, 13.0, 5.1)):
        g = Frame((0, 13.75, 4.8), *UP)
        k.lathe(g, [(0.12, -0.3), (0.2, 0), (0.05, 0.25), (0.05, 0.5)], k.n(6, 4), POST, lid=False, smooth=60)
        if k.lod < 2:
            cross(k, g.sub(0, 0.45), 1.25, IRON)
            k.lathe(g.sub(0, 0.5), [(0, -0.13), (0.13, 0), (0, 0.13)], 6, GILT, lid=False, smooth=80)


def build(k):
    w = [k.wall(i) for i in range(7)]
    ridge(k, -6.1, 3.4)
    for f in (w[1], w[3]):
        gallery(k, f, ((0.0, 3.2), (3.2, 6.4), (6.4, 9.6)))
        for a, b in ((0.1, 2.0), (3.3, 6.3), (7.6, 9.5)):
            bay(k, f, a, b, 0.4, 2.55)
    gallery(k, w[2], ((0.0, 3.2), (3.2, 6.4)))
    for a, b in ((0.1, 2.6), (3.9, 6.3)):
        bay(k, w[2], a, b, 0.4, 2.55)
    bay(k, w[2], 1.3, 5.1, 3.6, 4.75)
    portal(k, w[4], 1.5)
    tower(k, w[4:7])


if __name__ == '__main__':
    Kit('snow_chapel', 'snow').finish(build)
