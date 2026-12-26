"""Coast, cathedral on the square: dressed pilasters and entablatures, columned portal, statues, great window, raking cornice, columned drum, ribbed dome with lantern, bell storey with clocks."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lib import GILT, IRON, Frame, Kit, M, arc
from low import DARK, STONE, STRING, around, band, bar, brackets, column, corner, cross, glazed, scaled, surround, window
from parts import round_arch

UP = ((1, 0, 0), (0, 1, 0), (0, 0, 1))
RIB, BRONZE = M('trim', slot='trim', k=0.85), M('zinc', 0x8a6a3a, 0.7)
RAIL = [(0, 0), (0.12, 0.12), (0.34, 0.24), (0.4, 0.4), (0, 0.46)]


def urn(k, p, h):
    g = Frame(p, *UP)
    r = h * 0.24
    k.lathe(g, [(r * 0.9, 0), (r * 0.5, h * 0.2), (r * 1.25, h * 0.55), (r * 0.7, h * 0.75), (0, h)] if k.lod < 2 else [(r, 0), (r, h * 0.6), (0, h)], k.n(8, 5, 4), STONE, lid=False, smooth=60)


def saint(k, f, h):
    """A robed figure on a corbel under a small canopy."""
    n = k.n(8, 5)
    k.lathe(f.sub(0, -0.45, 0.28), [(0.04, 0), (0.34, 0.4), (0.34, 0.45)], n, STONE, smooth=30)
    k.lathe(f.sub(0, 0, 0.28), [(0.27, 0), (0.2, h * 0.45), (0.25, h * 0.74), (0.09, h * 0.84), (0.13, h * 0.92), (0, h)], n, STONE, lid=False, smooth=60)
    if k.lod == 0:
        for e in (-1, 1):
            bar(k, f.at(e * 0.22, h * 0.72, 0.3), f.at(e * 0.08, h * 0.5, 0.52), 0.12, STONE)


def front(k, f):
    c = 6.5
    for x in (-6.1, -3.4, 3.4, 6.1):
        with k.piece('pilaster', f.at(c + x, 4.6, 0.25)):
            g = f.sub(c + x, 0)
            if k.lod == 2:
                k.box(g, (-0.46, 0.46), (0, 9.28), (0, 0.54), STONE, foot=False)
                continue
            for y0, y1 in ((0.0, 4.98), (5.46, 9.28)):
                k.box(g, (-0.44, 0.44), (y0, y1), (0, 0.54), STONE, foot=False)
                k.box(g, (-0.52, 0.52), (y0, y0 + 0.45), (0, 0.64), DARK, taper=0.05, foot=False)
                k.box(g.sub(0, y1 - 0.5).roll(180).sub(0, -0.5), (-0.58, 0.58), (0, 0.5), (0, 0.68), STONE, taper=0.12)
    for y, h, out, on, half in ((4.96, 0.52, 0.7, 5.22, 6.62), (9.26, 0.56, 0.76, 9.55, 6.82)):
        for a, b, ends in ((c - half, c, ('back', 'flat')), (c, c + half, ('flat', 'back'))):
            with k.piece('entablature', f.at((a + b) / 2, on, 0.3)):
                k.cornice(f, a, b, y, [(0, 0), (out, 0), (out, h * 0.55), (out + 0.3, h), (out + 0.3, h + 0.12), (0, h + 0.2)], STONE, ends)
                if k.lod < 2:
                    band(k, f, a, b, y + 0.02, 'dentil', out + 0.01, 0.34)
                    e, s = (-1, a) if a < c else (1, b)
                    q = [f.at(s, y), *(f.at(s + e * o, y + v) for o, v in ((out, 0), (out, h * 0.55), (out + 0.3, h), (out + 0.3, h + 0.12))), f.at(s, y + h + 0.2)]
                    k.sheet(q, [[5, 4, 3, 2, 1, 0] if e > 0 else [0, 1, 2, 3, 4, 5]], STONE)
    with k.piece('window', f.at(5.2, 7.4, -0.2)):
        window(k, f, c, 5.95, 1.7, 2.75, 'round', 'round', 0.22, 0.32, segs=(10, 5, 3))
        if k.lod < 2:
            k.mould(f, [(c - 1.35, 8.72), (c, 9.2), (c + 1.35, 8.72)], [(0, 0), (0.0, 0.4), (0.14, 0.44), (0.18, 0)], STONE)
    for x in (-4.75, 4.75):
        with k.piece('saint', f.at(c + x * 0.98, 2.6, -0.2)):
            if k.lod < 2:
                g = f.sub(c + x, 1.55)
                surround(k, g, round_arch(1.1, 2.0, k.n(8, 5)), 0.1, 0.16, STONE)
                glazed(k, g, 'round', round_arch(1.1, 2.0, k.n(8, 5)), 0.02, (-9, -9, 180, 180), tint=0.3)
                saint(k, g, 1.95)
                k.solid(g, (-0.34, 0.34), (-0.45, 1.95), (0, 0.55), 'stone')
    portal(k, f.sub(c, 0.9))


def portal(k, f):
    if k.lod == 2:
        return
    with k.piece('portal', f.at(-1.6, 1.4, -0.2)):
        for e in (-1, 1):
            k.box(f, (e * 1.6 - 0.32, e * 1.6 + 0.32), (0, 0.7), (0, 0.66), DARK, foot=False)
            column(k, f.sub(e * 1.6, 0.7, 0.36), 1.95, 0.19)
        k.box(f, (-2.0, 2.0), (2.65, 2.95), (0, 0.66), STONE)
        k.cornice(f, -2.0, 2.0, 2.95, [(0, 0), (0.66, 0), (0.86, 0.14), (0.86, 0.24), (0, 0.28)], STONE)
        bow = arc(0, 1.55, 2.4, 146, 34, k.n(8, 5))
        k.prism(f, bow[::-1], (0, 0.5), STONE, smooth=60)
        k.mould(f, bow, [(-0.02, 0), (0, 0.78), (0.14, 0.82), (0.16, 0)], STONE, smooth=60)
        glazed(k, f.sub(0, 3.52), 'roundel', arc(0, 0, 0.3, 360, 0, 8)[:-1], 0.52)
        k.twins(f, (1.28, 1.92), (0, 2.95), (0, 0.66), 'stone')


def gable(k, f):
    c, top, foot = 6.5, 12.52, 9.72
    for e in (-1, 1):
        with k.piece('gable', f.at(c + e * 2.4, 10.4, -0.2)):
            q = [(c - 6.9, foot), (c, top + 0.1)] if e < 0 else [(c, top + 0.1), (c + 6.9, foot)]
            k.mould(f, q, [(-0.45, 0.0), (-0.3, 0.34), (0.0, 0.6), (0.14, 0.6), (0.2, -0.3), (-0.45, -0.3)] if k.lod == 0 else [(-0.45, 0), (0.0, 0.6), (0.14, 0.6), (0.2, -0.3), (-0.45, -0.3)], STONE)
        with k.piece('urn', f.at(c + e * 6.1, 9.6, 0.3)):
            urn(k, f.at(c + e * 6.25, 9.95, 0.25), 1.55)
    if k.lod < 2:
        with k.piece('oculus', f.at(c - 0.6, 10.6, -0.2)):
            ring = arc(0, 0, 0.62, 360, 0, k.n(12, 8))[:-1]
            g = f.sub(c, 10.75)
            glazed(k, g, 'roundel', ring, 0.03)
            k.mould(g, ring, [(0, 0), (0.05, 0.16), (0.26, 0.05)], STONE, closed=True, smooth=50)


def sides(k, frames):
    """Hoods over the windows and a toothed band below the eaves."""
    if k.lod == 2:
        return
    for f in frames:
        for a, b, y1 in [(o['s0'], o['s1'], o['y1']) for o in f.openings]:
            with k.piece('hood', f.at(a - 0.4, y1 + 0.2, -0.2)):
                m = (a + b) / 2
                k.cornice(f, m - 1.0, m + 1.0, y1 + 0.26, [(0.1, 0), (0.32, 0.14), (0.32, 0.22), (0, 0.27)], STONE)
                for s in (m - 0.85, m + 0.67) if k.lod == 0 else ():
                    brackets(k, f, s, s + 0.18, y1 - 0.14, 0.4, 0.26, 0.18, 1)
        n, top = f.length, f.levels[-1]
        for i in range(max(1, round(n / 6.5))):
            a, b = (n * j / max(1, round(n / 6.5)) for j in (i, i + 1))
            with k.piece('band', f.at((a + b) / 2, top - 0.6, -0.2)):
                band(k, f, a, b, top - 0.72, 'dentil', 0.1, 0.42)


def drum(k, frames):
    cx, cz = 0.0, -13.0
    for f in frames:
        with k.piece('drum', f.at(0.4, 13, -0.15)):
            if k.lod < 2:
                p = f.at(0, 11.1)
                g = Frame((cx + (p[0] - cx) * 1.0, 11.1, cz + (p[2] - cz) * 1.0), f.x, f.y, f.z)
                k.lathe(g, [(0.24, 0), (0.24, 0.3), (0.17, 0.4), (0.15, 2.75), (0.27, 3.05), (0.27, 3.2)] if k.lod == 0 else [(0.18, 0), (0.18, 3.2)], k.n(6, 4), STONE, lid=False, smooth=40)
            k.cornice(f, 0, f.length, 14.2, [(0.05, 0), (0.42, 0.26), (0.42, 0.42), (0, 0.5)], STONE, ('flat', 'flat'))
    rows = [(4.72, 14.66), (4.06, 17.16), (2.36, 19.0), (0.75, 19.5)]
    for i, f in enumerate(frames) if k.lod < 2 else ():
        a = math.atan2(f.o[0] - cx, f.o[2] - cz)
        for j, ((r0, y0), (r1, y1)) in enumerate(zip(rows, rows[1:]) if k.lod == 0 else ((rows[0], rows[1]), (rows[1], rows[3]))):
            with k.piece('rib', (cx + math.sin(a) * (r0 + r1) / 2, (y0 + y1) / 2, cz + math.cos(a) * (r0 + r1) / 2)):
                bar(k, (cx + math.sin(a) * r0, y0, cz + math.cos(a) * r0), (cx + math.sin(a) * r1, y1, cz + math.cos(a) * r1), 0.2, RIB)
    with k.piece('lantern', (cx + 0.5, 19.4, cz + 0.6)):
        lantern(k, Frame((cx, 19.35, cz), *UP), 1.0)


def lantern(k, g, s):
    n = k.n(8, 6, 4)
    k.lathe(g, [(1.0 * s, 0), (1.0 * s, 0.35 * s), (0.62 * s, 0.35 * s), (0.62 * s, 1.75 * s)], n, STONE, lid=False, smooth=20)
    if k.lod == 0:
        for i in range(8):
            glazed(k, g.sub(0, 0.45 * s, 0, i * 45 + 22.5), 'small', round_arch(0.32 * s, 1.0 * s, 3), 0.6 * s)
    k.lathe(g, [(0.6 * s, 1.72 * s), (0.85 * s, 1.75 * s), (0.85 * s, 1.95 * s), (0.6 * s, 2.45 * s), (0.12 * s, 2.85 * s), (0.0, 3.2 * s)] if k.lod < 2 else [(0.85 * s, 1.75 * s), (0, 3.2 * s)], n, STONE, lid=False, smooth=45)
    if k.lod < 2:
        k.lathe(g.sub(0, 3.2 * s), [(0, -0.16 * s), (0.17 * s, 0), (0, 0.17 * s)], k.n(6, 4), GILT, lid=False, smooth=80)
        cross(k, g.sub(0, 3.3 * s), 1.2 * s, IRON)


def tower(k, w):
    n = w[0].length
    for y in (5.8, 10.2, 14.6) if k.lod < 2 else ():
        around(k, w, y, STRING, STONE, 'string')
    around(k, w, 19.0, scaled(STRING, 1.4), STONE, 'string')
    around(k, w, 23.1, [(0.04, 0), (0.14, 0.16), (0.5, 0.34), (0.56, 0.58), (0, 0.66)], STONE, 'string', on=0.3)
    for i, f in enumerate(w):
        m = n / 2
        if k.lod < 2:
            corner(k, f, 19.4, 23.1, 0.8, 0.12, STONE, 'corner')
        with k.piece('clock', f.at(1.2, 17.0, -0.2)):
            g, r = f.sub(m - 0.05, 16.95), 1.2
            ring = arc(0, 0, r, 360, 0, k.n(16, 10, 6))[:-1]
            k.box(g, (-1.45, 1.45), (-1.55, 1.5), (0, 0.16), STONE)
            glazed(k, g, 'clock', ring, 0.18, (-r, -r, 2 * r, 2 * r))
            if k.lod < 2:
                k.mould(g, ring, [(0, 0.16), (0.06, 0.3), (0.2, 0.16)], STONE, closed=True, smooth=50)
        if k.lod < 2 and i:
            with k.piece('window', f.at(1.2, 2.2, -0.2)):
                window(k, f, 2.75, 0.8, 1.7, 2.7, 'lead', 'square', 0.14, 0.24, d=0.1)
        if k.lod < 2:
            with k.piece('balustrade', f.at(1.2, 20.6, -0.2)):
                band(k, f.sub(1.9, 0), 0, 1.7, 20.0, 'balus', -0.1, 0.85)
                k.box(f, (1.8, 3.7), (20.82, 20.96), (-0.2, 0.06), STONE)
            for s0, s1 in ((0.1, m), (m, n - 0.1)):
                with k.piece('band', f.at((s0 + s1) / 2, 23.2, -0.2)):
                    band(k, f, s0, s1, 22.78, 'dentil', 0.14, 0.34)
        with k.piece('urn', f.at(n - 0.6, 23.3, -0.3)):
            urn(k, f.at(n - 0.1, 23.7, -0.1), 1.5)
    with k.piece('lantern', (-9.4 + 0.4, 26.6, 8.6 + 0.5)):
        lantern(k, Frame((-9.4, 26.55, 8.6), *UP), 0.62)
    if k.lod == 0:
        with k.piece('bell', (-9.4, 23.5, 8.6)):
            k.lathe(Frame((-9.4, 20.9, 8.6), *UP), [(0.72, 0), (0.62, 0.2), (0.45, 0.6), (0.38, 1.0), (0.0, 1.2)], 10, BRONZE, lid=False, smooth=60)
            bar(k, (-9.4, 22.0, 8.6), (-9.4, 23.5, 8.6), 0.1, IRON)


def build(k):
    f = [k.wall(i) for i in range(23)]
    front(k, f[0])
    gable(k, f[0])
    sides(k, [f[1], f[3], f[4], f[5], f[6]])
    drum(k, f[7:19])
    tower(k, f[19:23])


if __name__ == '__main__':
    Kit('duomo', 'coast').finish(build)
