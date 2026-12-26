import math

import numpy as np
from oil import *  # noqa: F403

H, FLOOR = 34.0, 1.65
FRAME = hexa(0xa8502c)


def frame():
    return steel(FRAME, rust=.40, wear=.42, streak=.6, dusty=.3, bump=.7)


def lattice(s, sub=1):
    return tower(s, 'mast', 4, 4.4, 1.0, FLOOR, H - 1.4, 10, .22, .12, frame(), .90, 5, sub, skip=((3, 0),), turn=PI / 4)


def crown(s):
    s.put(box(0, 0, H - 1.25, 1.9, 1.9, .26), frame(), 3, 'crown')
    for y in (-.32, .32):
        s.put(plate([(-.75, y, H - 1.12), (.75, y, H - 1.12), (.3, y, H - .1), (-.3, y, H - .1)], .06, sides=s.lod < 1), frame(), 2, 'cheek')
    s.put(lathe([(.10, -.26), (.42, -.26), (.42, .26), (.10, .26)], s.seg(12, 6)).at(T(0, 0, H - .62), R('X', 90)), iron(), 3, 'sheave')
    s.rail([(-.92, -.92, H - 1.12), (.92, -.92, H - 1.12), (.92, .92, H - 1.12), (-.92, .92, H - 1.12)], iron(), 1.0, True, 1.9)


def floor(s):
    s.put(box(0, 0, FLOOR - .08, 6.9, 6.9, .16), wood((.24, .19, .14, 1), dusty=.6, boards=.24), 3, 'floor', .34)
    for x in (-3.2, 0, 3.2):
        for y in (-3.2, 3.2):
            s.put(beam(ibeam(.28, .30, .02, s.lod), (x, y, 0), (x, y, FLOOR - .16), (0, 1, 0), caps=(False, False)), frame(), 3, 'stilt')
            s.put(box(x, y, .06, .62, .62, .22, skip='z'), concrete(dusty=.6), 1, 'pad')
    for d in (-3.3, 3.3):
        s.put(beam(ibeam(.18, .34, .02, s.lod), (-3.45, d, FLOOR - .34), (3.45, d, FLOOR - .34), tile=2 if s.lod < 2 else 1, caps=(s.lod < 1, s.lod < 1)), frame(), 3, 'sill')
        s.put(beam(ibeam(.18, .34, .02, s.lod), (d, -3.45, FLOOR - .34), (d, 3.45, FLOOR - .34), tile=2 if s.lod < 2 else 1, caps=(s.lod < 1, s.lod < 1)), frame(), 2, 'sill')
    for a, b in (((-3.2, -3.2), (0, -3.2)), ((0, 3.2), (3.2, 3.2))):
        s.strut((*a, .2), (*b, FLOOR - .5), .10, frame(), 'cross')


def whole(s, _v):
    bare, dark = iron(), plain((.02, .02, .02, 1), .7)
    floor(s)
    at, levels = lattice(s)
    crown(s)
    e = 3.38
    s.rail([(-1.4, -e, FLOOR), (-e, -e, FLOOR), (-e, e, FLOOR), (e, e, FLOOR), (e, -e, FLOOR), (1.4, -e, FLOOR)], bare, 1.05, gap=2.2)
    s.put(sheet(lambda u, w: np.c_[(u - .5) * 1.7, -3.4 - 2.9 * (1 - w), FLOOR * w + .02], 1, 1, thick=.10, rim=s.lod < 1), bare, 3, 'ramp', .6)
    z = H * .60
    s.put(sheet(lambda u, w: np.c_[(u - .5) * 3.4, .7 + w * 1.7, 0 * u + z], 1, 1, thick=.06, rim=s.lod < 1), grating(), 3, 'board')
    s.rail([(-1.7, .7, z), (-1.7, 2.4, z), (1.7, 2.4, z), (1.7, .7, z)], bare, 1.05, gap=1.8, share='@rail')
    for x in (-1.5, 1.5):
        s.strut((x, 2.3, z - .06), (x, 1.2, z - 1.6), .09, bare, 'prop', lods=2)
    for i in range(12):
        if s.lod == 2 and i % 4:
            continue
        a, b = i % 4, i // 4
        s.rod([(-2.2 + a * .24, 1.5 + b * .26, FLOOR), (-1.35 + a * .18, 1.0 + b * .24, z + .7)], .065 if s.lod < 2 else .16, bare, 5, 3, 'stand', low=3, tile=1, caps=(False, s.lod < 1))
    for x, y in ((-.22, -.12), (.22, -.12), (-.22, .12), (.22, .12)):
        s.rod([(x, y, H - 1.4), (x * .8, y * .8, 9.4)], .022, dark, 3, 2, 'cable', low=3, tile=1, caps=(False, False))
    s.put(lathe([(.06, -.75), (.46, -.45), (.46, .45), (.12, .8)] if s.lod < 2 else [(.4, -.7), (.4, .7)], s.seg(9, 4)).at(T(0, 0, 8.7), S(1, .55, 1)), steel(hexa(0xb0892c), rust=.3, wear=.5, oil=.3), 3, 'block')
    s.put(lathe([(.05, -.5), (.20, -.35), (.22, .1), (.10, .5)], s.seg(8, 4)).at(T(0, 0, 7.4)), bare, 2, 'swivel')
    s.rod([(0, 0, 6.95), (0, 0, FLOOR)], .085, bare, 6, 3, 'kelly', low=3, tile=1, caps=(False, False))
    s.rod([(.18, 0, 7.5), (.9, -.2, 7.9), (1.6, -.6, 6.4), (1.9, -1.4, 9.5), (2.35, -2.2, 10.4)], .06, rubber(), 6, 2, 'hose', low=3, tile=1, caps=(False, False))
    line(s, [(2.62, -2.62, FLOOR), (2.2, -2.2, 10.4)], .06, 'G', 6, 2, 3, low=3, caps=(False, False))
    s.put(lathe([(.62, 0), (.62, .20), (.30, .26), (0, .26)], s.seg(14, 6)).at(T(0, 0, FLOOR)), steel(hexa(0x5b3a2c), oil=.8, dusty=.3), 2, 'table')
    dw = steel(hexa(0x4e6a72), rust=.36, wear=.45, streak=.5, dusty=.4, oil=.25)
    for x in (-2.75, -1.05):
        s.put(plate([(x, -1.9, FLOOR), (x, -.5, FLOOR), (x, -.55, FLOOR + 1.1), (x, -.95, FLOOR + 1.35), (x, -1.85, FLOOR + 1.0)][::1 if x < -2 else -1], .14), dw, 2, 'cheek2')
    s.put(lathe([(.30, -.75), (.30, .75)], s.seg(12, 6)).at(T(-1.9, -1.2, FLOOR + .72), R('Y', 90)), dark, 2, 'drum')
    s.put(box(-1.9, -1.2, FLOOR + .55, 1.9, 1.5, 1.1), dw, 3, 'works') if s.lod == 2 else s.put(box(-1.9, -1.62, FLOOR + .45, 1.55, .5, .9, skip='z'), dw, 3, 'works')
    s.put(box(2.1, 2.0, FLOOR + 1.1, 2.0, 1.9, 2.2, skip='z'), steel(GREEN, rust=.36, wear=.32, streak=.7, dusty=.35), 3, 'shed', .6)
    s.put(sheet(lambda u, w: np.c_[2.1 + (u - .5) * 2.3, 2.0 + (w - .5) * 2.2, FLOOR + 2.32 - .22 * w], 1, 1, thick=.05), bare, 3, 'roof', .6)
    s.detail(box(1.09, 2.0, FLOOR + .98, .03, .8, 1.9), steel(hexa(0x4a5548), rust=.45))
    s.detail(box(2.1, 1.04, FLOOR + 1.45, .8, .03, .6), pane())
    s.ladder((3.0, 3.0 + .3, FLOOR), (1.5, 1.5 + .3, z + 1), bare, out=(.7, .7, .1), step=.36, cage=False)
    s.ladder((1.45, 1.45 + .3, z), (.75, .75 + .3, H - 1), bare, out=(.7, .7, .1), step=.36, cage=False)
    for i in range(1, 4):
        a, h_ = Vector(at(i, levels[1])), levels[1]
        s.put(lathe([(.05, -.12), (.17, .08), (0, .08)], s.seg(8, 5)).at(facing(a * 1.03, (-a.x, -a.y, -4))), dw, 1, 'lamp')
    panel(s, 'RIG 14', '', T(0, -3.46, FLOOR - .34) @ R('X', 90), 1.6, 0xc9b98f, 0x23211e, 'sign', .19, lods=2)


def fallen(s, _v):
    bare = iron()
    s.warp = crumple(.10, 1.3, 2)
    floor(s)
    s.warp = chain(bend(FLOOR + .6, 96.5, 'Y', 4.4, 5), crumple(.30, 2.6, 6), ground_out(-.05))
    lattice(s, (2, 2, 2, 1)[s.lod + 1])
    crown(s)
    z = H * .60
    s.put(sheet(lambda u, w: np.c_[(u - .5) * 3.4, .7 + w * 1.7, 0 * u + z], 2, 2, thick=.06, rim=False), grating(), 2, 'board')
    s.warp = ground_out(-.05)
    for i in range(9):
        if s.lod == 2 and i % 4:
            continue
        a, b = rnd(i, 1), rnd(i, 2)
        s.rod([(2.5 + 3 * a, -2.6 + 5 * b, 1.4 - a), (8 + 4 * a, -2.2 + 4.4 * rnd(i, 3), .12), (13 + 5 * b, -3.4 + 6 * rnd(i, 4), .12)] if s.lod < 2 else [(3, -2 + b, .8), (15, 2 * b, .12)], .065 if s.lod < 2 else .14, bare, 5, 3, 'stand', low=3, tile=1, caps=(False, False))
    s.warp = crumple(.14, .9, 8)
    s.put(box(2.1, 2.4, FLOOR + .6, 2.2, 1.9, 1.2, sub=(3, 3, 1, 1)[s.lod + 1]), steel(GREEN, rust=.36, wear=.32, streak=.7, dusty=.35), 3, 'shed', .6)
    s.put(box(-1.9, -1.4, FLOOR + .45, 1.55, .9, .9), steel(hexa(0x4e6a72), rust=.36, wear=.45, streak=.5, dusty=.4, oil=.25), 3, 'works')
    s.warp = None
    s.put(lathe([(.06, -.75), (.46, -.45), (.46, .45), (.12, .8)], s.seg(9, 4)).at(T(9.5, -1.2, .4), R('Y', 75), S(1, .55, 1)), steel(hexa(0xb0892c), rust=.3, wear=.5, oil=.3), 2, 'block')


def build(s):
    s.kind('derrick', end=6000, mid=60, far=280, topple=True)
    s.make('v0', lambda q: whole(q, 0))
    s.make('v0x', lambda q: fallen(q, 0))
