"""Paints and pipes that all things of the oil field share."""
import math

import numpy as np
from shop import *  # noqa: F403

CREAM, SILVER, GREY, RED, GREEN = hexa(0xcdbf9c), hexa(0xa9a79c), hexa(0x7d817c), hexa(0x8e2f1f), hexa(0x5d6a5a)


def iron():
    return rusty(.8, dusty=.45)


def conc():
    return concrete(dusty=.55)


def red():
    return steel(RED, rust=.36, wear=.42, dusty=.3)


def grey():
    return steel(GREY, rust=.45, wear=.42, streak=.5, dusty=.35)


def cream():
    return steel(CREAM, rust=.34, wear=.26, streak=.7, dusty=.45)


PAINT = {'C': cream, 'G': grey, 'R': red, 'I': iron}


def line(s, path, r, paint, n=10, lods=3, tile=None, **kw):
    """Pipe of a painted strip three metres long that every kind uses."""
    long = sum(math.dist(a, b) for a, b in zip(path, path[1:]))
    s.rod(path, r, PAINT[paint](), n, lods, '@line' + paint, 1 if s.lod == 2 else tile or max(1, round(long / 3)), **kw)


def joint(s, p, n, r, sides=12, back=True, lods=2, share='@joint', wide=1.55, t=.05):
    """Pair of flanges with bolts at p; n points out of the open side."""
    m = facing(p, n)
    s.put(lathe([(r * wide, -t), (r * wide, 0), (0, 0)] if s.lod < 1 else [(r, -t * 1.6), (r * wide, 0), (0, 0)], s.seg(sides, 5)).at(m), iron(), lods, share)
    if back:
        s.put(lathe([(r, -t * 1.6), (r * wide, -t)], s.seg(sides, 5)).at(m), iron(), min(lods, 1), share + 'b')
    b = 8 if r < .3 else 16
    s.detail(studs([(math.cos(a) * r * (wide + 1) / 2, math.sin(a) * r * (wide + 1) / 2, 0) for a in np.linspace(0, TAU, b + 1)[:-1]], (0, 0, 1), min(.026, r * .16), .03, hexed=True).at(m), iron())


def drum(s, r0, r1, z0, z1, paint, share, tile=1, sub=1, lods=3, res=1.0, n=(56, 18, 10, 8), angle=40):
    """Upright shell; its two halves are mirror pictures, and so is every piece above the last."""
    k_, tile = n[s.lod + 1], tile if s.lod < 2 else max(1, tile // 3)
    m = tile * sub
    ring = lambda t: [((r0 + (r1 - r0) * t) * math.cos(q), (r0 + (r1 - r0) * t) * math.sin(q), z0 + (z1 - z0) * t) for q in np.linspace(0, TAU, k_ + 1)[:-1]]
    s.put(loft([ring(i / m) for i in range(m + 1)], [fold(i / k_ * 2) for i in range(k_ + 1)], PI * max(r0, r1), z1 - z0, tile, caps=(False, False)), paint, lods, share, res, angle)


def hoop(s, r, z, paint, w=.05, h=.014):
    s.detail(lathe([(r - .01, z - w), (r + h, z - w * .6), (r + h, z + w * .6), (r - .01, z + w)], 60), paint)


def tower(s, share, corners, r0, r1, z0, z1, panels, leg, brace, mat, grow=1.0, far=None, sub=1, skip=(), turn=0.0, style='X'):
    """Straight tapered lattice. grow < 1 = panels get lower towards the top."""
    f = np.cumsum([0] + [grow ** i for i in range(panels)])
    levels = [z0 + (z1 - z0) * x / f[-1] for x in f]
    step = max(1, round(panels / far)) if far else 1
    fars = levels[::step] + ([levels[-1]] if (panels % step) else [])

    def at(i, z):
        r, a = r0 + (r1 - r0) * (z - z0) / (z1 - z0), TAU * i / corners + turn
        return (math.cos(a) * r, math.sin(a) * r, z)
    mast(s, at, corners, levels, leg, brace, mat, share, style, sub, far=fars, fat=1.5, skip=() if s.lod == 2 else skip)
    return at, levels
