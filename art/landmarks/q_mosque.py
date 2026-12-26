"""Desert, market mosque (site B): framed arches with columns, tiled base, canopy of green tiles, corner towers, bands round the domes and golden balls."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lib import Frame, Kit, M
from low import STUCCO, band, bar, brackets, column, horseshoe_frame, jamur, panel, surround
from parts import round_arch

GREEN, WOOD = M('tile', 0x5f9c7c, 1.1), M('timber', k=1.0)
UP = ((0, 0, 0), (1, 0, 0), (0, 1, 0), (0, 0, 1))


def canopy(k, f, s0, s1, y):
    """Green tiles on wooden brackets."""
    out, drop = 0.95, 0.42
    k.sheet([f.at(s0, y - drop, out), f.at(s1, y - drop, out), f.at(s1, y, 0), f.at(s0, y, 0)], [[0, 1, 2, 3]], GREEN)
    if k.lod == 2:
        return
    k.sheet([f.at(s0, y - drop - 0.1, out), f.at(s1, y - drop - 0.1, out), f.at(s1, y - 0.12, 0), f.at(s0, y - 0.12, 0), f.at(s0, y - drop, out), f.at(s1, y - drop, out)], [[3, 2, 1, 0], [0, 1, 5, 4]], WOOD)
    brackets(k, f, s0, s1, y - 0.95, 0.42, 0.8, 0.13, 0.75 if k.lod == 0 else 1.5, WOOD)


def front(k, f):
    ops = [(o['s0'], o['s1']) for o in f.openings]
    edges = [0.0, *[v for o in ops for v in o], f.length]
    for a, b in zip(edges[::2], edges[1::2]):
        m = (a + b) / 2
        with k.piece('pier', f.at(m + 0.3, 1.2, -0.3)):
            band(k, f, a + (0.38 if a else -0.05), b + (0.05 if b == f.length else -0.38), 0.1, 'zellige', 0.05, 1.15, 'none')
            for s, side in ((a, 1), (b, -1)):
                if 0 < s < f.length and k.lod < 2:
                    column(k, f.sub(s + side * 0.2, 0, 0.04), 2.75, 0.13, STUCCO)
    for i, (a, b) in enumerate(ops):
        with k.piece('arch', f.at((a + b) / 2 + 0.4, 4.6, -0.3)):
            g = f.sub((a + b) / 2, 0)
            path = [(x, y) for x, y in round_arch(b - a, 2.65, k.n(12, 8, 4))][1:-1]
            if k.lod < 2:
                surround(k, g, path, 0.2, 0.25, STUCCO)
                k.mould(g, [(-1.98, 2.75), (-1.98, 4.42), (1.98, 4.42), (1.98, 2.75)], [(-0.02, 0), (0.02, 0.14), (0.12, 0.14), (0.14, 0)], STUCCO)
    for i in range(4):
        with k.piece('canopy', f.at(6 * i + 3.4, 5.0, -0.3)):
            canopy(k, f, 6 * i - 0.3 * (i == 0), 6 * i + 6 + 0.3 * (i == 3), 5.42)


def side(k, f, i):
    doors = [o for o in f.openings if o['kind'] == 'portal']
    for o in f.openings:
        s, w, h = (o['s0'] + o['s1']) / 2, o['s1'] - o['s0'], o['y1'] - o['y0']
        with k.piece('opening', f.at(s + 1.2, o['y0'] + h * 0.6, -0.3)):
            g = f.sub(s, o['y0'])
            if o in doors:
                if k.lod < 2:
                    surround(k, g, round_arch(w, h - w / 2, k.n(10, 6)), 0.3, 0.25, STUCCO)
                    k.mould(g, [(-1.6, 0), (-1.6, 4.35), (1.6, 4.35), (1.6, 0)], [(-0.02, 0), (0.03, 0.24), (0.26, 0.24), (0.3, 0)], STUCCO)
                band(k, g, -1.6, 1.6, 3.65, 'zellige', 0.06, 0.62, 'none')
            elif k.lod < 2:
                surround(k, g, round_arch(w, h - w / 2, k.n(8, 5)), 0.14, 0.2, STUCCO)
                k.box(g, (-0.85, 0.85), (-0.22, -0.02), (0, 0.24), STUCCO)
    for j in range(2 if f.length < 20 else 4):
        w = 8.0 if f.length < 20 else 6.0
        with k.piece('band', f.at(w * j + 2.0, 1.0, -0.3)):
            a, b = w * j, w * j + w
            runs = [(a, b)]
            for o in doors:
                runs = [r for a0, b0 in runs for r in ((a0, min(b0, o['s0'] - 0.55)), (max(a0, o['s1'] + 0.55), b0)) if r[1] - r[0] > 0.2] if a < o['s1'] and b > o['s0'] else runs
            for r in runs:
                band(k, f, r[0] - 0.05 * (r[0] == 0), r[1] + 0.05 * (r[1] == f.length), 0.1, 'zellige', 0.05, 1.15, 'none')
        with k.piece('band', f.at(w * j + 2.0, 5.0, -0.3)):
            band(k, f, w * j - 0.05 * (j == 0), w * j + w + 0.05 * (w * j + w == f.length), 4.85, 'knot', 0.05, 0.55, 'wall')


def tower(k, x, z):
    """Corner pavilion with a roof of green tiles."""
    with k.piece('tower', (x * 11.5, 5.9, z * 7.5)):
        g = Frame((x * 11.45, 5.55, z * 7.45), *UP[1:])
        k.block(g, 1.5, 2.1, 1.5, STUCCO, foot=False)
        for t in range(4 if k.lod < 2 else 0):
            q = g.sub(0, 0, 0, 90 * t)
            panel(k, q.sub(0, 0, 0.75), 0, 0.72, 0.62, 1.2, 'lobed', wide=0)
        k.block(g.sub(0, 2.1), 1.74, 0.14, 1.74, STUCCO)
        k.lathe(g.sub(0, 2.24, 0, 45), [(1.0, 0), (1.34, 0.0), (0.0, 1.25)], 4, GREEN, lid=False, smooth=10)
        if k.lod < 2:
            jamur(k, g.sub(0, 3.4), 0.24)


def dome(k, walls, x, z, top, size, tall):
    for j, f in enumerate(walls):
        with k.piece('drum', f.at(f.length / 2, f.levels[-1] - 0.25, -0.15)):
            band(k, f, 0, f.length, f.levels[-1] - tall - 0.05, 'zellige', 0.04, tall, 'none')
    with k.piece('balls', (x + 0.3, top - 0.1, z + 0.5)):
        jamur(k, Frame((x, top - 0.1, z), *UP[1:]), size)


def build(k):
    front(k, k.wall(0))
    for i in (1, 2, 3):
        side(k, k.wall(i), i)
    for x, z in ((1, 1), (1, -1), (-1, -1), (-1, 1)):
        tower(k, x, z)
    dome(k, k.walls(wing=1), 0, -1.6, 12.1, 0.95, 0.48)
    for x, wing in ((-8.3, 2), (8.3, 3)):
        near = [p for p in k.shape['planes'] if abs(p['o'][0] - x) < 2.7]
        dome(k, k.walls(wing=wing), x, -1.6, max(p['o'][1] + p['rise'] for p in near), 0.5, 0.4)


if __name__ == '__main__':
    Kit('q_mosque', 'desert').finish(build)
