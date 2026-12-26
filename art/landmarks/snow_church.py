"""Snow, village church: buttresses, clocks, string courses, gabled portal, round-headed windows with bars, spire with gablets, corner turrets and a weathercock."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lib import Frame, Kit, M, arc
from low import CROWN, STONE, STRING, UP, around, band, bar, brackets, cross, gable, glazed, pinnacle, scaled, surround, weathercock, window
from parts import ogive, round_arch

WHITE, SNOW, SLATE = M('stucco', 0xd8e4ff, 2.3, 'wall'), M('stucco', 0xcfe0ff, 1.4), M('slate', slot='roof', k=0.8)


def cap(k, f, s, w, y0, y1, d, up=0.0):
    """A sloping snow-covered head of a buttress."""
    a, b = s - w / 2, s + w / 2
    k.sheet([f.at(a, y0, d), f.at(b, y0, d), f.at(b, y1, up), f.at(a, y1, up), f.at(a, y0, 0), f.at(b, y0, 0)], [[0, 1, 2, 3], [4, 0, 3], [1, 5, 2], [4, 5, 1, 0]], SNOW, smooth=10)


def nave(k):
    for i in (1, 3):
        f = k.wall(i)
        for o in f.openings:
            s = (o['s0'] + o['s1']) / 2
            path = round_arch(1.5, 2.65, k.n(8, 4, 2))
            with k.piece('pane', f.at(s, 3.2, -0.2)):
                glazed(k, f.sub(s, 1.7), 'round', path, 0.02, slot='wall')
            if k.lod < 2:
                with k.piece('frame', f.at(s + 1.1, 3.4, -0.2)):
                    surround(k, f.sub(s, 1.7), path, 0.14, 0.24)
                    k.box(f, (s - 1.05, s + 1.05), (1.48, 1.7), (0, 0.26), STONE)
                    k.box(f, (s - 1.0, s + 1.0), (1.7, 1.78), (0.02, 0.24), SNOW)
        for s in (0.75, 5.5, 10.0, 14.5, 19.25):
            with k.piece('buttress', f.at(s, 1.4, -0.2)):
                k.box(f, (s - 0.4, s + 0.4), (0, 2.7), (0, 0.6), WHITE, foot=False)
                if k.lod < 2:
                    cap(k, f, s, 0.92, 2.7, 3.3, 0.68, 0.34)
                k.solid(f, (s - 0.4, s + 0.4), (0, 3.0), (0, 0.6), 'plaster')
            if k.lod == 2:
                continue
            with k.piece('buttress', f.at(s, 4.4, -0.2)):
                k.box(f, (s - 0.32, s + 0.32), (2.9, 5.1), (0, 0.36), WHITE, foot=False)
                cap(k, f, s, 0.76, 5.1, 5.7, 0.44)
                k.solid(f, (s - 0.32, s + 0.32), (3.0, 5.4), (0, 0.36), 'plaster', rest=True)
        for j in range(4):
            with k.piece('eaves', f.at(j * 5 + 2.5, 6.3, -0.2)):
                band(k, f, j * 5, j * 5 + 5, 6.0, 'dentil', 0.07, 0.36, out=0.12)
        e = 1 if i == 1 else -1
        for z in (-0.5, -7.5) if k.lod < 2 else ():
            with k.piece('dormer', (e * 4.0, 9.2, z)):
                g = Frame((e * 4.6, 8.35, z), f.x, f.y, f.z)
                k.prism(g, [(-0.6, 0), (0.6, 0), (0.6, 0.7), (0, 1.6), (-0.6, 0.7)], (-1.7, 0), WHITE)
                glazed(k, g.sub(0, 0.15), 'louvre', ogive(0.7, 0.45, k.n(4, 2)), 0.02, (-0.85, 0, 1.7, 2.5), slot='none')
                k.mould(g, [(-0.85, 0.4), (0, 1.72), (0.85, 0.4)], [(0, -1.8), (0, 0.16), (0.16, 0.16), (0.16, -1.8)], SNOW)
    f = k.wall(2)
    gable(k, f, 6.5, 6.6, 7.0, STONE, 0.2, 0.3, 0.35, cap=SNOW)
    gable(k, k.wall(0), 6.5, 6.6, 7.0, STONE, 0.2, 0.3, 0.35, cap=SNOW)
    with k.piece('cross', f.at(6.5, 13.2, -0.2)):
        cross(k, f.sub(6.5, 13.9, -0.1), 1.6, STONE)
    with k.piece('rose', f.at(5.2, 8.6, -0.2)):
        g, r = f.sub(6.5, 9.0), 1.35
        ring = arc(0, 0, r, 360, 0, k.n(16, 10, 6))[:-1]
        glazed(k, g, 'rose', ring, 0.03, (-r, -r, 2 * r, 2 * r), slot='wall')
        if k.lod < 2:
            surround(k, g, ring + ring[:1], 0.18, 0.28)
    for o in f.openings:
        s = (o['s0'] + o['s1']) / 2
        path = round_arch(1.4, 2.3, k.n(8, 4, 2))
        with k.piece('pane', f.at(s, 3.2, -0.2)):
            glazed(k, f.sub(s, 2.0), 'round', path, 0.02, slot='wall')
        if k.lod < 2:
            with k.piece('frame', f.at(s + 1.1, 3.4, -0.2)):
                surround(k, f.sub(s, 2.0), path, 0.14, 0.24)


def portal(k, f):
    if k.lod == 2:
        return
    with k.piece('portal', f.at(1.5, 3.6, -0.2)):
        g, n = f.sub(3.45, 0), k.n(8, 5)
        k.mould(g, round_arch(2.0, 2.15, n), [(0, 0.05), (0.05, 0.3), (0.3, 0.34)], STONE, ends=False, smooth=50)
        a, side = round_arch(2.6, 2.15, n), 1.75
        k.sheet([g.at(x, y, 0.42) for x, y in [(-side, 0), *a, (side, 0), (side, 3.5), (0, 5.4), (-side, 3.5)]], [[*range(len(a) + 5)]], WHITE, smooth=5)
        for e in (-1, 1):
            k.box(g, (min(e * 1.3, e * side), max(e * 1.3, e * side)), (0, 3.5), (0, 0.42), WHITE, foot=False)
            k.box(g, (min(e * 1.35, e * 1.85), max(e * 1.35, e * 1.85)), (0, 0.5), (0, 0.52), STONE, foot=False)
        for m, d, t in ((STONE, 0.6, 0.0), (SNOW, 0.66, 0.2)):
            k.mould(g, [(-side - 0.25, 3.25 + t), (0, 5.45 + t), (side + 0.25, 3.25 + t)], [(-0.02, 0.0), (-0.02, d), (0.2, d), (0.2, 0)], m)
        cross(k, g.sub(0, 5.8, 0.4), 0.8, STONE)
        k.twins(g, (1.3, 1.8), (0, 3.5), (0, 0.46), 'plaster')


def tower(k, w):
    for i in (0, 1, 3):
        f, c = w[i], w[i].length / 2
        with k.piece('clock', f.at(c - 1.2, 11.3, -0.2)):
            g, r = f.sub(c, 11.15), 1.02
            ring = arc(0, 0, r, 360, 0, k.n(16, 10, 6))[:-1]
            glazed(k, g, 'clock', ring, 0.1, (-r, -r, 2 * r, 2 * r), slot='wall')
            if k.lod < 2:
                k.mould(g, ring, [(0, 0.1), (0.05, 0.2), (0.16, 0)], STONE, closed=True, smooth=50)
        for y in (7.7, 12.4):
            with k.piece('bells', f.at(c - 1.1, y + 0.8, -0.2)):
                window(k, f, c, y, 1.3, 2.3, 'louvre', 'round', 0.18, 0.2, segs=(8, 4, 2), d=0.06)
    if k.lod < 2:
        around(k, (w[0], w[1], w[3]), 6.3, scaled(STRING, 1.1), STONE, 'string')
    for f in w:
        m = f.length / 2
        for s0, s1, ends in ((0, m, ('mitre', 'flat')), (m, f.length, ('flat', 'mitre'))):
            with k.piece('eaves', f.at((s0 + s1) / 2, 15.3, -0.2)):
                brackets(k, f, s0, s1, 14.8, 0.4, 0.3, 0.16, 0.6, WHITE)
                k.cornice(f, s0, s1, 15.2, scaled(CROWN, 0.9) if k.lod == 0 else [(0.1, 0), (0.33, 0.4), (0, 0.5)], STONE, ends)
        with k.piece('turret', f.at(f.length - 0.3, 15.3, -0.3)):
            pinnacle(k, f.sub(f.length - 0.2, 15.6, -0.2), 3.2, 0.62, WHITE, crockets=0)
        with k.piece('gablet', f.at(m, 17.0, -0.6)):
            g = f.sub(m, 16.0, 0.12)
            k.prism(g, [(-0.8, 0), (0.8, 0), (0.8, 1.35), (0, 2.75), (-0.8, 1.35)], (-1.2, 0), WHITE)
            glazed(k, g.sub(0, 0.25), 'louvre', ogive(0.9, 0.95, k.n(4, 2)), 0.02, (-0.85, 0, 1.7, 2.5), slot='none')
            k.mould(g, [(-1.05, 0.98), (0, 2.9), (1.05, 0.98)], [(0, -1.2), (0, 0.18), (0.16, 0.18), (0.16, -1.2)][k.lod // 2:], SLATE)
    if k.lod < 2:
        for x in (-1, 1):
            for z in (-1, 1):
                for a, b in ((0.1, 0.36), (0.36, 0.64), (0.64, 0.95)):
                    p = [(x * 3.82 * (1 - t), 15.0 + 12.7 * t, 9.2 + z * 3.62 * (1 - t)) for t in (a, b)]
                    with k.piece('hip', ((p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2, (p[0][2] + p[1][2]) / 2)):
                        bar(k, *p, 0.17, STONE)
    with k.piece('cock', (0.2, 26.6, 9.3)):
        weathercock(k, Frame((0, 27.3, 9.2), *UP))


def build(k):
    w = [k.wall(i) for i in range(4, 8)]
    nave(k)
    portal(k, w[0])
    tower(k, w)


if __name__ == '__main__':
    Kit('snow_church', 'snow').finish(build)
