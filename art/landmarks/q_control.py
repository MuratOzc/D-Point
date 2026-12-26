"""Desert, office of the refinery and the airfield: sun shades, entrance canopy, painted band, coolers, roof tank, lattice mast with dishes, floodlights and a caged ladder."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lib import IRON, Frame, Kit, M, arc
from low import PALE, PANE, STEEL, UP, bar, ladder, rail

SLAB, RED, RUST = M('concrete', slot='wall'), M('stucco', 0xa8482a, 0.95), M('corrugated_rust', k=0.9)


def shades(k, f, rows, bays, fins):
    """Slabs over the windows and upright fins between them."""
    for lv, y in rows[-1:] if k.lod == 2 else rows:
        for a, b in zip(bays, bays[1:]):
            with k.piece('shade', f.at(a + 0.2, y - 0.2, -0.1)):
                k.box(f, (a, b), (y, y + 0.12), (0, 0.75), SLAB)
                if k.lod < 2 and lv:
                    k.box(f, (a, b), (y - 1.95, y - 1.83), (0, 0.45), SLAB)
    for s in bays if k.lod < 2 else ():
        with k.piece('fin', f.at(min(max(s, 0.3), f.length - 0.3), 4.6, -0.1)):
            k.box(f, (s - 0.07, s + 0.07), (3.75, 6.05), (0, fins), SLAB)


def cooler(k, f, s, y):
    with k.piece('cooler', f.at(s, y + 0.2, -0.1)):
        k.box(f, (s - 0.45, s + 0.45), (y, y + 0.6), (0, 0.24), PALE)
        if k.lod == 0:
            k.prism(f.sub(s - 0.1, y + 0.3), arc(0, 0, 0.23, 0, 360, 10)[:-1], (0.24, 0.26), PANE)
            bar(k, f.at(s + 0.3, y, 0.12), f.at(s + 0.3, y - 1.0, 0.05), 0.04, STEEL)


def mast(k):
    """Lattice mast in the back corner, two dishes, stays."""
    x, z, r = 6.4, -2.9, 0.34
    with k.piece('mast', (x, 6.1, z)):
        legs = [(x + r * math.cos(a), z + r * math.sin(a)) for a in (math.radians(90 + 120 * i) for i in range(3))]
        top = 15.2
        if k.lod == 2:
            bar(k, (x, 6.2, z), (x, top, z), 0.3, STEEL)
        else:
            for a, b in legs:
                bar(k, (a, 6.2, b), (x + (a - x) * 0.4, top, z + (b - z) * 0.4), 0.07, STEEL)
            n = 12 if k.lod == 0 else 6
            for i in range(n):
                t0, t1 = i / n, (i + 1) / n
                for j in range(3):
                    (a, b), (c, d) = legs[j], legs[(j + (1 if i % 2 else 2)) % 3]
                    q0, q1 = 1 - 0.6 * t0, 1 - 0.6 * t1
                    bar(k, (x + (a - x) * q0, 6.2 + 9 * t0, z + (b - z) * q0), (x + (c - x) * q1, 6.2 + 9 * t1, z + (d - z) * q1), 0.04, STEEL)
            bar(k, (x, top, z), (x, top + 2.0, z), 0.04, STEEL)
        for y, turn, d in ((11.6, 30, 0.75), (9.4, -50, 0.55)):
            g = Frame((x, y, z), *UP).sub(0, 0, 0, turn).sub(0, 0, 0.35)
            k.lathe(Frame(g.o, g.x, g.z, -g.y), [(d * 0.2, 0), (d * 0.75, 0.1), (d, 0.32)], k.n(12, 8, 5), PALE, smooth=60)
            k.lathe(Frame(g.o, g.x, g.z, -g.y), [(d, 0.32), (0.0, 0.12)], k.n(12, 8, 5), PALE, lid=False, smooth=60)
    if k.lod == 0:
        for q in ((7.7, 4.2), (-1.5, -4.2), (7.7, -4.2)):
            with k.piece('stay', (q[0], 6.4, q[1])):
                bar(k, (q[0], 6.7, q[1]), (x, 13.0, z), 0.025, IRON)


def roof(k):
    with k.piece('tank', (-5.4, 6.1, -2.2)):
        g = Frame((-5.4, 6.2, -2.2), *UP)
        axis = Frame(g.at(-1.1, 1.35, 0), (0, 0, -1), (1, 0, 0), (0, -1, 0))
        k.lathe(axis, [(0.45, 0), (0.72, 0.12), (0.72, 2.08), (0.45, 2.2)], k.n(14, 8, 6), RUST, smooth=40)
        for e in (-0.7, 0.7) if k.lod < 2 else ():
            for z in (-0.5, 0.5):
                bar(k, g.at(e, 0, z), g.at(e, 1.0, z), 0.1, STEEL)
            bar(k, g.at(e, 0.72, -0.6), g.at(e, 0.72, 0.6), 0.1, STEEL)
    for x, z in ((-1.4, -1.6), (1.4, -1.6)):
        with k.piece('unit', (x, 6.1, z)):
            g = Frame((x, 6.2, z), *UP)
            k.block(g, 1.7, 0.85, 1.1, PALE, foot=False)
            for e in (-0.4, 0.4) if k.lod < 2 else ():
                k.lathe(g.sub(e, 0.85), [(0.36, 0), (0.36, 0.1), (0.3, 0.1)], k.n(10, 6), PANE)
    if k.lod < 2:
        with k.piece('duct', (0, 6.1, 0.4)):
            bar(k, (-1.4, 6.55, -1.0), (-1.4, 6.55, 1.2), 0.4, PALE)
            bar(k, (-1.4, 6.55, 1.0), (2.4, 6.55, 1.0), 0.4, PALE)


def front(k, f):
    with k.piece('canopy', f.at(7.6, 2.9, -0.1)):
        k.box(f, (4.5, 7.8), (3.32, 3.52), (0, 1.9), SLAB)
        k.box(f, (4.45, 7.85), (3.5, 3.65), (0.2, 1.95), RED)
        for s in (4.8, 7.5) if k.lod < 2 else ():
            bar(k, f.at(s, 3.55, 1.7), f.at(s, 4.22, 0.0), 0.05, STEEL)
    if k.lod < 2:
        with k.piece('step', f.at(4.9, 0.4, -0.1)):
            k.box(f, (5.0, 7.3), (0, 0.12), (0, 0.9), SLAB, foot=False)
        for a, b in ((0.2, 5.2), (5.2, 10.6), (10.6, 15.8)):
            with k.piece('rail', f.at((a + b) / 2, 6.45, -0.1)):
                rail(k, [f.at(a, 6.7, -0.15), f.at(b, 6.7, -0.15)], 0.8, STEEL)


def build(k):
    w = [k.wall(i) for i in range(4)]
    long, short = [0.75, 4.25, 8.0, 11.75, 15.25], [0.75, 4.5, 8.25]
    for i, f in enumerate(w):
        bays = short if i % 2 else long
        shades(k, f, ((1, 5.75),) if i == 0 else ((0, 2.65), (1, 5.75)), bays, 0.7)
        for a, b in zip([0, *bays[1:-1]], [*bays[1:-1], f.length]):
            with k.piece('band', f.at((a + b) / 2, 3.3, -0.1)):
                if k.lod < 2:
                    k.box(f, (a, b), (3.14, 3.5), (0, 0.05), RED)
                else:
                    k.sheet([f.at(a, 3.14, 0.05), f.at(b, 3.14, 0.05), f.at(b, 3.5, 0.05), f.at(a, 3.5, 0.05)], [[0, 1, 2, 3]], RED)
        for s in {0: (2.4, 13.6), 1: (6.5,), 2: (6.1, 9.9, 13.6), 3: (2.5,)}[i] if k.lod < 2 else ():
            cooler(k, f, s, 0.32)
        for s in (0.35, f.length - 0.35) if k.lod == 0 else ():
            with k.piece('flood', f.at(s, 6.45, -0.1)):
                g = f.sub(s, 6.75, 0.0, 0, -35)
                bar(k, f.at(s, 6.6, 0), f.at(s, 7.0, 0.05), 0.06, STEEL)
                k.box(g.sub(0, 0.3), (-0.25, 0.25), (0, 0.34), (-0.01, 0.16), STEEL)
                k.box(g.sub(0, 0.3), (-0.2, 0.2), (0.04, 0.3), (0.16, 0.17), PALE)
    front(k, w[0])
    with k.piece('ladder', w[1].at(4.5, 5.0, -0.1)):
        f = w[1].sub(0, 0, 0.75)
        ladder(k, f, 4.5, 2.2, 7.4, STEEL, 0.15)
        for y in (3.6, 4.6, 5.6, 6.6) if k.lod == 0 else ():
            ring = [(4.15, 0.15), (4.05, 0.55), (4.5, 0.85), (4.95, 0.55), (4.85, 0.15)]
            for (a, c), (b, d) in zip(ring, ring[1:]):
                bar(k, f.at(a, y, c), f.at(b, y, d), 0.04, STEEL)
    with k.piece('pipes', w[3].at(4.5, 4.8, -0.1)):
        for s in (4.3, 4.55) if k.lod < 2 else ():
            bar(k, w[3].at(s, 0.2, 0.12), w[3].at(s, 6.6, 0.12), 0.1, RUST)
    mast(k)
    roof(k)


if __name__ == '__main__':
    Kit('q_control', 'desert').finish(build)
