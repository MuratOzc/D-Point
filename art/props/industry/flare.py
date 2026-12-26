import math

import numpy as np
from oil import *  # noqa: F403

H, TOP = 52.0, 48.0


def lattice(s, sub=1):
    s.put(tube([(0, 0, .4), (0, 0, 25), (0, 0, H - 5)] if sub == 1 or s.lod == 2 else [(0, 0, z) for z in np.linspace(.4, H - 5, 14)], .36, (24, 10, 7, 5)[s.lod + 1], 1 if s.lod == 2 else 12, caps=(False, False)), PAINT['I'](), 3, 'riser')
    s.put(tube([(0, 0, H - 5), (0, 0, H - 2.4), (0, 0, H - .9), (0, 0, H - .5)], [.36, .40, .58, .62], (24, 12, 8, 5)[s.lod + 1], caps=(False, True)), burnt(.95, .3), 3, 'tip', .5)
    return tower(s, 'leg', 3, 2.1, .7, .5, TOP, 15, .17, .10, steel(hexa(0x9a5a42), rust=.55, wear=.5, streak=.6, dusty=.25, bump=.7), .96, 7, sub, turn=PI / 3)


def base(s):
    s.put(box(0, 0, .22, 4, 4, .56, skip='z'), concrete(dusty=.6), 3, 'pad', .35)


def whole(s, _v):
    bare = iron()
    base(s)
    at, levels = lattice(s)
    for i in range(3):
        x, y, _ = at(i, .5)
        s.put(box(x * .97, y * .97, .53, .5, .5, .06, skip='z'), bare, 1, 'shoe')
    for z in levels[2::3]:
        for i in range(3):
            p = Vector(at(i, z))
            s.strut((p.x * .2, p.y * .2, z), p * 1, .07, bare, 'guide', lods=1)
    line(s, [(0, 0, 1.1), (3.4, 0, 1.1)], .3, 'I', 10, 3, 1, caps=(False, False), low=4)
    joint(s, (3.42, 0, 1.1), (1, 0, 0), .3, 12)
    s.put(box(2.6, 0, .42, .3, .8, .9, skip='zZ'), concrete(dusty=.6), 2, 'post')
    lad = lambda a, b: s.ladder((-.62, 0, a), (-.62, 0, b), bare, out=(-1, 0, 0), step=.42, cage=False)
    lad(.6, 22.2), lad(22, 44.2)
    for z, r1 in ((22.0, 1.95), (43.8, 1.75)):
        platform(s, .45, r1, z, 0, 360, bare, n=9)
    for a in (40, 160, 280):
        m = R('Z', a)
        s.rod([tuple(m @ Vector(p)) for p in ((.7, 0, 43.9), (.72, 0, H - 1.6), (.55, 0, H - .8))], .035, bare, 5, 2, 'pilot', low=3, caps=(False, False))
    panel(s, 'FLARE 2', 'KEEP OUT', T(0, -2.02, 1.5) @ R('X', 90), 1.1, 0xc9b98f, 0x8c2618, 'sign', .42, lods=1)


def fallen(s, _v):
    base(s)
    s.warp = chain(bend(1.6, 91.4, 'Y', 2.6), lambda v: v + np.c_[0 * v[:, 0], .8 * np.sin(v[:, 0] * .13), 0 * v[:, 0]], crumple(.16, 2.2, 5), ground_out(-.04))
    at, _ = lattice(s, (2, 2, 1, 1)[s.lod + 1])
    s.ladder((-.62, 0, 6), (-.62, 0, 20), iron(), out=(-1, 0, 0), step=.42)
    for z, r1 in ((22.0, 1.95), (43.8, 1.75)):
        platform(s, .45, r1, z, 0, 360, iron(), n=8, bracket=False, rail=False)
    s.warp = None
    line(s, [(2.9, .3, .3), (3.5, .2, .32)], .3, 'I', 9, 2, 1, low=4)


def build(s):
    s.kind('flare', end=7000, mid=70, far=320, topple=True)
    s.make('v0', lambda q: whole(q, 0))
    s.make('v0x', lambda q: fallen(q, 0))
