import math

import numpy as np
from oil import *  # noqa: F403

HX, HZ, H, LEG = 6.5, 2.2, 1.9, 5.0
BENTS = (-HX + .4, .1)
PIPES = ((.22, -1.5, .22, 'C'), (.22, -.85, .16, 'I'), (.22, -.2, .28, 'G'), (.22, .55, .14, 'R'), (.22, 1.1, .20, 'I'), (1.13, -1.1, .26, 'I'), (1.13, .1, .18, 'C'), (1.13, .9, .24, 'G'), (1.92, -.6, .15, 'R'), (1.92, .4, .20, 'C'))
FAR = (0, 2, 4, 5, 7, 9)


def girder(s, a, b, w, h, share, tile, up=(0, 0, 1), sub=1, lods=3):
    s.put(beam(ibeam(w, h, .016, s.lod if s.lod < 1 else 1), a, b, up, tile if s.lod < 2 else 1, sub, caps=(s.lod < 1, s.lod < 1)), iron(), lods, share)


def feet(s, x, y):
    s.put(box(x, y, -LEG + .30, .72, .72, .70, skip='z'), conc(), 3, 'foot')
    s.detail(box(x, y, -LEG + .67, .50, .50, .03), iron())
    s.detail(studs([(x + a, y + b, -LEG + .685) for a in (-.19, .19) for b in (-.19, .19)], (0, 0, 1), .03, .05, hexed=True), iron())


def whole(s, _v):
    for x in BENTS:
        for d in (-1, 1):
            y = d * (HZ - .15)
            girder(s, (x, y, -LEG + .6), (x, y, H + .02), .26, .26, 'leg', 2, (0, 1, 0))
            feet(s, x, y)
            s.strut((x, y, -1.1), (x, y - d * 1.1, .02), .12, iron(), 'knee', .012, (1, 0, 0), 2)
        for z in (.10, 1.0, 1.80):
            girder(s, (x, -HZ, z), (x, HZ, z), .16, .22, 'cross', 1, lods=3 if z != 1.0 else 2)
    for d in (-1, 1):
        y = d * (HZ - .15)
        girder(s, (-HX, y, .10), (HX, y, .10), .14, .20, 'long', 3)
        s.strut((BENTS[0], y, .2), (BENTS[1], y, 1.72), .10, iron(), 'wind', .01, (0, d, 0), 3, thin=True, tile=2)
        s.strut((BENTS[1], y, 1.72), (HX, y, .2), .10, iron(), 'wind', .01, (0, d, 0), 3, thin=True, tile=2)
    for i, (z, y, r, c) in enumerate(PIPES):
        if s.lod == 2 and i not in FAR:
            continue
        line(s, [(-HX, -y, z + r), (HX, -y, z + r)], r, c, 9, 3, 1 if s.lod == 2 else 4, caps=(s.lod < 2, s.lod < 2), low=4)
        if r > .17 and i % 2 == 0:
            x = -3.6 + 1.15 * i
            s.put(lathe([(r, -.10), (r * 1.55, -.05), (r * 1.55, .05), (r, .10)], s.seg(10, 5)).at(facing((x, -y, z + r), (1, 0, 0))), iron(), 2, 'pair')
    line(s, [(2.9, -1.62, 1.35), (2.9, -1.95, .9), (2.9, -1.95, -LEG)], .12, 'G', 7, 3, 2, caps=(False, False), low=3)
    line(s, [(-1.9, 1.5, .4), (-1.9, 1.88, .1), (-1.9, 1.88, -LEG)], .10, 'I', 7, 2, 2, caps=(False, False), low=3)
    s.put(lathe([(.10, -.17), (.19, -.12), (.21, 0), (.19, .12), (.10, .17)], s.seg(9)).at(T(2.9, -1.95, -3.4)), red(), 2, 'ball')
    handwheel(s, (2.9, -2.42, -3.4), (0, -1, 0), .20, red())
    s.put(tube([(2.9, -2.1, -3.4), (2.9, -2.42, -3.4)], .025, 8 if s.lod < 0 else 4, caps=(False, False)), iron(), 1, 'spin')


def fallen(s, _v):
    """One pair of legs folded, the other torn out: the pipes hang from what stands and lie on the ground."""
    g = -LEG + .15
    sub = (4, 4, 3, 1)[s.lod + 1]
    for i, x in enumerate(BENTS):
        for d in (-1, 1):
            feet(s, x, d * (HZ - .15))
    s.warp = bend(-3.9, 58, 'Y', 1.4, 6, (BENTS[0], 0))
    for d in (-1, 1):
        girder(s, (BENTS[0], d * (HZ - .15), -LEG + .6), (BENTS[0], d * (HZ - .15), H), .26, .26, 'leg', 2, (0, 1, 0), sub)
    for z in (.1, 1.8):
        girder(s, (BENTS[0], -HZ, z), (BENTS[0], HZ, z), .16, .22, 'cross', 1, lods=2)
    s.warp = chain(bend(-4.3, 86, 'Y', .8, -10, (BENTS[1], 0)), ground_out(LEG - .1))
    for d in (-1, 1):
        girder(s, (BENTS[1], d * (HZ - .15), -LEG + .6), (BENTS[1], d * (HZ - .15), H), .26, .26, 'leg', 2, (0, 1, 0), sub)
    girder(s, (BENTS[1], -HZ, 1.0), (BENTS[1], HZ, 1.0), .16, .22, 'cross', 1, lods=2)
    s.warp = None
    for i, (z, y, r, c) in enumerate(PIPES):
        if s.lod == 2 and i not in FAR:
            continue
        a, b, h = rnd(i, 1), rnd(i, 2), g + r + .16 * (i % 3)
        path = [(-HX + .3 + 1.2 * a, -y * 1.1, h + .1), (-3.6 + a, -y - .2 * b, h + 1.0 * (i % 2) * a), (-.8 + b, -y * 1.3, h + .5 * b), (2.6 + a, -y * 1.4 + b - .5, h), (HX - 1.2 * b, -y * 1.6 + b - .5, h + .25 * a * (i % 2))]
        line(s, path if s.lod < 2 else [path[0], path[2], path[4]], r, c if i % 3 else 'I', 8, 3, 1 if s.lod == 2 else 4, low=3, caps=(s.lod < 1, s.lod < 1))
    s.warp = chain(crumple(.35, 2.4, 7), ground_out(LEG - .12))
    for d in (-1, 1):
        girder(s, (-3.5, d * 2.5, g + .3), (HX - 1, d * 2.1, g + .2), .14, .20, 'long', 3, (0, 0, 1), sub)
    s.warp = None


def build(s):
    s.kind('piperack', end=2600, mid=40, far=160)
    s.make('v0', lambda q: whole(q, 0), ground=False)
    s.make('v0x', lambda q: fallen(q, 0), ground=False)
