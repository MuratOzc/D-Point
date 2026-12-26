"""Desert, citadel of the fort (site A): sloping foot, tiled gate between two piers, square corner towers, beams in the mud wall, framed windows, carved keep."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lib import IRON, Frame, Kit, M, arc
from low import STUCCO, band, bar, glazed, jamur, merlons, panel, surround
from parts import round_arch

MUD, ROCK, WOOD = M('adobe', slot='wall'), M('fieldstone', slot='wall', k=0.9), M('timber', 0xa08060, 0.9)


def halves(n, step):
    c = max(1, round(n / step))
    return [(n * i / c, n * (i + 1) / c) for i in range(c)]


def foot(k, f, holes=()):
    n = f.length
    for a, b in holes or halves(n, n / 2):
        with k.piece('foot', f.at((a + b) / 2, 0.9, -0.3)):
            k.cornice(f, a, b, 0, [(0.24, 0), (0.06, 1.5), (0, 1.56)], ROCK, ('mitre' if a == 0 else 'back', 'mitre' if b == n else 'back'))


def beams(k, f, y, step=1.9, a=1.6, b=1.6):
    """Ends of the floor beams, as the builders left them for the next plastering."""
    for s0, s1 in halves(f.length, 6.6) if k.lod < 2 else ():
        with k.piece('beams', f.at((s0 + s1) / 2, y, -0.3)):
            c = round((s1 - s0) / step)
            for i in range(c):
                s = s0 + (s1 - s0) * (i + 0.5) / c
                if a < s < f.length - b:
                    k.box(f, (s - 0.09, s + 0.09), (y - 0.09, y + 0.09), (0, 0.55), WOOD, foot=True)


def gate(k, f):
    if k.lod == 2:
        with k.piece('gate', f.at(10.0, 4.0, -0.3)):
            band(k, f, 10.9, 15.1, 4.3, 'zellige', 0.36, 0.7, 'none')
        return
    g = f.sub(13, 0)
    for e in (-1, 1):
        with k.piece('gate', f.at(13 + e * 2.6, 2.5, -0.3)):
            k.box(g, (e * 2.75 - 0.75, e * 2.75 + 0.75), (0, 4.0), (0, 0.16), MUD, foot=False)
            k.box(g, (e * 2.75 - 0.82, e * 2.75 + 0.82), (4.0, 5.05), (0, 0.6), MUD, taper=0.05)
            k.box(g, (e * 2.75 - 0.82, e * 2.75 + 0.82), (0, 0.9), (0, 0.24), ROCK, taper=0.06, foot=False)
            panel(k, g.sub(0, 0, 0.15), e * 2.75, 1.5, 0.9, 2.3, 'lobed', out=0.08, wide=0.1)
            merlons(k, g.sub(e * 2.75, 0, 0.3), -0.75, 0.75, 5.0, 0.7, 0.55, 0.3)
    with k.piece('gate', f.at(13, 4.2, -0.3)):
        n = k.n(12, 8)
        bow = arc(0, 1.9, 2.2, 218, -38, n)
        bow = [(max(-2.0, min(2.0, x)), y) for x, y in bow]
        k.mould(g, bow, [(-0.18, 0), (-0.16, 0.2), (0.0, 0.26), (0.02, 0)], STUCCO, ends=False, smooth=50)
        top = [(-1.7, 3.32), *[p for p in arc(0, 1.9, 2.08, 180, 0, n) if p[1] > 3.32], (1.7, 3.32)]
        glazed(k, g, 'star', top, 0.05, (-2.0, 1.6, 4.0, 7.0), slot='none')
        k.box(g, (-1.95, 1.95), (3.2, 3.34), (0, 0.16), WOOD)
        band(k, g, -2.0, 2.0, 4.22, 'zellige', 0.1, 0.62, 'none')
        k.cornice(g, -2.0, 2.0, 4.84, [(0, 0), (0.3, 0), (0.42, 0.2), (0, 0.26)], STUCCO, ('flat', 'flat'))


def windows(k, f):
    for o in f.openings:
        if o['kind'] != 'arch':
            continue
        m = (o['s0'] + o['s1']) / 2
        with k.piece('window', f.at(o['s0'] - 0.4, o['y0'] + 0.6, -0.3)):
            g = f.sub(m, o['y0'])
            if k.lod < 2:
                surround(k, g, [(-0.62, 0), *arc(0, 1.0, 0.66, 200, -20, k.n(8, 5)), (0.62, 0)], 0.14, 0.2, STUCCO)
                k.mould(g, [(-1.0, -0.1), (-1.0, 2.0), (1.0, 2.0), (1.0, -0.1), (-1.0, -0.1)], [(-0.02, 0), (0.0, 0.1), (0.1, 0.1), (0.12, 0)], STUCCO, ends=False)
            band(k, g, -1.0, 1.0, -0.62, 'zellige', 0.05, 0.42, 'none')


def turret(k, a, y0, y1, w, mat=MUD):
    """Square tower on the corner at the right end of wall a, a little wider than the wall below."""
    n, o = a.length, 0.3
    with k.piece('turret', a.at(n - 0.6, (y0 + y1) / 2 - 0.9, -0.5)):
        g = Frame(a.at(n - w / 2 + o, 0, o - w / 2), a.x, a.y, a.z)
        if k.lod < 2:
            k.box(g.sub(0, y0).roll(180), (-w / 2, w / 2), (0, 0.55), (-w / 2, w / 2), mat, taper=o)
        k.box(g, (-w / 2, w / 2), (y0, y1), (-w / 2, w / 2), mat, foot=False, taper=0.06)
        for q in range(4):
            h = g.sub(0, 0, 0, q * 90)
            merlons(k, h.sub(0, 0, w / 2 - 0.22), -w / 2 + 0.05, w / 2 - 0.05, y1 - 0.02, 0.95, w * 0.36, 0.32, mat, step=w * 0.48, point=True)
            if k.lod < 2:
                band(k, h, -w / 2, w / 2, y1 - 0.75, 'knot', w / 2 + 0.01, 0.42, 'wall')
            if k.lod == 0:
                glazed(k, h.sub(0, y1 - 2.35), 'lobed', round_arch(0.62, 1.2, 5), w / 2 + 0.005, slot='wall')


def keep(k, w):
    for f in w:
        n = f.length
        for s in (1.6, 6.4):
            with k.piece('panel', f.at(s, 14, -0.3)):
                panel(k, f, s, 13.05, 1.0, 1.85, 'lobed')
        with k.piece('panel', f.at(4.0, 14, -0.3)):
            panel(k, f, 4.0, 13.05, 2.2, 1.85, 'sebka', box=(-1.1, 0, 2.2, 4.4), d=0.02, out=0.14, wide=0.16)
        for a, b in ((0, n / 2), (n / 2, n)):
            with k.piece('frieze', f.at((a + b) / 2, 15.6, -0.3)):
                band(k, f, a, b, 15.2, 'zellige', 0.05, 0.75, 'none')
                if k.lod < 2:
                    k.cornice(f, a, b, 15.0, [(0.02, 0), (0.16, 0.08), (0.16, 0.18), (0, 0.2)], STUCCO, ('mitre' if a == 0 else 'flat', 'mitre' if b == n else 'flat'))
        beams(k, f, 11.6, 1.6, 0.6, 0.6)
        turret(k, f, 15.6, 18.6, 2.0)


def build(k):
    w = [k.wall(i) for i in range(8)]
    foot(k, w[0], ((0, 9.35), (16.65, 26)))
    for f in w[1:4]:
        foot(k, f)
    gate(k, w[0])
    windows(k, w[0])
    for i, f in enumerate(w[:4]):
        beams(k, f, 8.35)
        turret(k, f, 8.2, 11.6, 3.0) if i != 2 else None
        for a, b in halves(f.length, 6.6) if k.lod < 2 else ():
            with k.piece('band', f.at((a + b) / 2, 5.2, -0.3)):
                band(k, f, a, b, 4.98 if i else 5.08, 'knot', 0.04, 0.42, 'wall')
    keep(k, w[4:])
    with k.piece('pole', (-10, 15.9, -6.5)):
        g = Frame((-10, 16.4, -7), (1, 0, 0), (0, 1, 0), (0, 0, 1))
        bar(k, g.at(0, 0), g.at(0, 7.5), 0.12, IRON)
        jamur(k, g.sub(0, 7.4), 0.3)


if __name__ == '__main__':
    Kit('q_citadel', 'desert').finish(build)
