import math

import numpy as np
from oil import *  # noqa: F403

PIVOT, PY = .45, 5.26
CRANK = Vector((-2.9, 0, 1.75))
WELL = 4.1


def paint(oil=0.0):
    return steel(hexa(0x4f6f7a), rust=.38, wear=.36, streak=.65, dusty=.4, oil=oil)


def beam_(s, tilt, m, lods=3):
    """Walking beam with the horse head at +X, in its own frame around the bearing."""
    s.put(beam(ibeam(.34, .56, .03, s.lod), (-3.75, 0, .12), (3.3, 0, .12), tile=2 if s.lod < 2 else 1).at(m), paint(), lods, 'beam')
    n = (18, 7, 5, 3)[s.lod + 1]
    arc = [(3.0 + 1.0 * math.cos(a), -.1 + 1.5 * math.sin(a)) for a in np.linspace(-.80, 1.05, n + 1)]
    side = [(2.55, -.55), (3.1, -.95)] + arc + [(2.9, 1.0), (2.45, .42)]
    for y, flip in ((-.21, False), (.21, True)):
        p = [(x, y, z) for x, z in side]
        s.put(plate(p[::-1] if flip else p, .03, sides=False, two=False).at(m), paint(), lods, 'cheek')
    s.put(sheet(lambda u, w: np.c_[np.interp(u, np.linspace(0, 1, n + 1), [a[0] for a in arc]), (.5 - w) * .42, np.interp(u, np.linspace(0, 1, n + 1), [a[1] for a in arc])], n, 1).at(m), paint(), lods, 'face')
    under = [(2.45, .42), (2.55, -.55), (3.1, -.95), arc[0]]
    s.put(sheet(lambda u, w: np.c_[np.interp(u, np.linspace(0, 1, 4), [a[0] for a in under]), (w - .5) * .42 * -1, np.interp(u, np.linspace(0, 1, 4), [a[1] for a in under])], 3, 1).at(m), paint(), lods, 'under')
    s.put(sheet(lambda u, w: np.c_[np.interp(u, [0, .5, 1], [arc[-1][0], 2.9, 2.45]), (.5 - w) * .42, np.interp(u, [0, .5, 1], [arc[-1][1], 1.0, .42])], 2, 1).at(m), paint(), lods, 'crown')
    s.put(box(0, 0, -.18, .7, .5, .12).at(m), iron(), 2, 'saddle')
    s.put(tube([(0, -.42, -.12), (0, .42, -.12)], .13, s.seg(9, 5)).at(m), iron(), 2, 'bearing')
    s.put(box(-3.55, 0, -.22, .26, 1.5, .24).at(m), paint(), lods, 'equal')


def crank(s, a, y, m=Matrix()):
    r = m @ T(*CRANK) @ T(0, y, 0) @ R('Y', -math.degrees(a))
    s.put(box(-.18, 0, 0, 2.0, .15, .30).at(r), iron(), 2, 'crank')
    w = [(-1.35, -.62), (-.45, -.70), (-.15, -.32), (-.15, .32), (-.45, .70), (-1.35, .62)]
    for d in (-1, 1):
        s.put(plate([(x, d * .13, z) for x, z in (w if d < 0 else w[::-1])], .13, sides=s.lod < 2, two=s.lod > 1).at(r), steel(hexa(0x9a4326), rust=.35, wear=.4, streak=.5, dusty=.35), 3 if d * y > 0 else 2, 'weight')
    s.put(tube([(.72, -.12, 0), (.72, .12, 0)], .10, s.seg(8, 5)).at(r), iron(), 1, 'pin')


def well(s):
    s.put(lathe([(.27, 0), (.27, .50), (.36, .52), (.36, .62), (.17, .66), (.17, 1.0), (.24, 1.02), (.24, 1.12), (.12, 1.16), (.12, 1.42), (0, 1.44)] if s.lod < 1 else [(.27, 0), (.32, .62), (.17, .7), (.20, 1.1), (0, 1.44)] if s.lod < 2 else [(.30, 0), (.18, 1.44)], s.seg(12, 5)).at(T(WELL, 0, 0)), red(), 3, 'head')
    line(s, [(WELL, 0, .84), (WELL, 1.25, .84)], .07, 'G', 7, 2, 1, low=4)
    line(s, [(WELL, -.1, .84), (WELL, -1.0, .84), (WELL, -1.2, .6), (WELL, -1.2, 0)], .06, 'I', 7, 2, 1, low=3)
    gate_valve(s, (WELL, .75, .84), (0, 1, 0), .07, iron(), red(), (0, 0, 1), 'gv', 1)
    gauge(s, (WELL - .3, -.1, 1.05), (-.3, -1, .1), .08, iron())


def bench(s):
    s.put(box(-.6, 0, .12, 7.4, 1.8, .50, skip='z'), conc(), 3, 'slab', .4)
    for y in (-.45, .45):
        s.put(beam(ibeam(.18, .30, .016, s.lod), (-4.2, y, .52), (2.1, y, .52), tile=2 if s.lod < 2 else 1), paint(), 3, 'skid')
    for x in (-4.0, -1.6, 0, 1.9):
        s.put(beam(rect(.14, .22), (x, -.45, .52), (x, .45, .52), caps=(False, False)), paint(), 1, 'cross')
        s.detail(studs([(x + .3, y, .37) for y in (-.62, .62)], (0, 0, 1), .04, .08, hexed=True), iron())


def post(s, m=Matrix()):
    top = PY - .22
    for d in (-1, 1):
        for x0, x1 in ((-.9, .33), (1.8, .57)):
            s.put(beam(ibeam(.16, .22, .014, s.lod), (x0, d * .82, .62), (x1, d * .20, top), (0, 1, 0), tile=2 if s.lod < 2 else 1, caps=(False, s.lod < 1)).at(m), paint(), 3, 'post')
        for f in (.30, .62):
            a = lambda x0, x1: (x0 + (x1 - x0) * f, d * (.82 - .62 * f), .62 + (top - .62) * f)
            s.strut(m @ Vector(a(-.9, .33)), m @ Vector(a(1.8, .57)), .09, paint(), 'tie', .01, (0, d, 0), 2, thin=True)
    for f in (.30, .62):
        s.strut(m @ Vector((-.9 + 1.23 * f, -.82 + .62 * f, .62 + (top - .62) * f)), m @ Vector((-.9 + 1.23 * f, .82 - .62 * f, .62 + (top - .62) * f)), .09, paint(), 'tie', .01, (-1, 0, 0), 2)
    s.put(box(PIVOT, 0, top + .04, .62, .60, .09).at(m), paint(), 2, 'cap')


def drive(s, wrecked=False):
    m = T(0, 0, 0) if not wrecked else T(-.2, .1, -.1) @ R('X', 4)
    s.put(box(-2.75, 0, 1.18, 1.5, .84, 1.24, skip='z').at(m), paint(.5), 3, 'gear')
    s.put(box(-2.75, 0, 1.84, 1.3, .66, .12, skip='z').at(m), paint(.5), 2, 'lid')
    s.put(tube([(-2.9, -.66, 1.75), (-2.9, .66, 1.75)], .13, s.seg(8, 5)).at(m), iron(), 1, 'shaft')
    for x in (-3.3, -2.2):
        s.put(box(x, 0, .60, .16, .9, .10).at(m), iron(), 1, 'foot')
    motor = m @ T(-4.05, -.05, 1.02)
    s.put(tube([(0, -.42, 0), (0, .38, 0)], .33, s.seg(12, 5)).at(motor), steel(GREEN, rust=.3, wear=.35, dusty=.4, oil=.2), 3, 'motor')
    s.detail(total([box(math.cos(a) * .335, -.02, math.sin(a) * .335, .02, .66, .02).at(Matrix()) for a in np.linspace(0, TAU, 25)[:-1]]).at(motor), steel(GREEN, rust=.3, wear=.35, dusty=.4, oil=.2))
    s.put(box(0, 0, -.38, .7, .8, .10).at(motor), iron(), 2, 'mount')
    guard = [(-4.40, .72), (-3.95, .60), (-2.75, 1.05), (-2.45, 1.45), (-2.62, 1.85), (-3.05, 1.92), (-4.25, 1.42)]
    s.put(plate([(x, .52, z) for x, z in guard][::-1], .10).at(m), steel(hexa(0xb98a30), rust=.4, wear=.4, dusty=.4), 2, 'guard')


def whole(s, look):
    tilt, a = ((.20, 3.72), (-.10, 1.45))[look]
    bench(s)
    post(s)
    drive(s)
    m = T(PIVOT, 0, PY) @ R('Y', -math.degrees(tilt))
    beam_(s, tilt, m)
    tail = m @ Vector((-3.55, 0, -.22))
    for d in (-1, 1):
        crank(s, a, d * .62)
        pin = CRANK + Vector((.72 * math.cos(a), d * .74, .72 * math.sin(a)))
        s.put(beam(rect(.09, .13), pin, (tail.x, d * .66, tail.z), (0, 1, 0), caps=(False, False)), paint(), 3, 'pitman')
    top = m @ Vector((3.98, 0, -.1))
    rod = 2.25 + 1.1 * tilt
    for d in (-.1, .1):
        s.rod([(top.x + .02, d, top.z), (WELL, d, rod)], .018 if s.lod < 2 else .03, plain((.03, .028, .026, 1), .6, metal=.4), 3, 3 if d < 0 else 1, 'rope', low=3, caps=(False, False))
    s.put(box(WELL, 0, rod - .02, .22, .42, .12), iron(), 2, 'carrier')
    s.rod([(WELL, 0, rod), (WELL, 0, 1.4)], .03, steel((.35, .34, .32, 1), rust=.1, wear=.1, metal=.7, rough=.35), 6, 3, 'polish', low=3, caps=(False, False))
    well(s)
    s.ladder((-1.02, 0, .7), (.18, 0, PY - .4), iron(), out=(-1, 0, .25), step=.36, wide=.36)
    if s.lod < 1:
        pts = [(-4.5, -1.15, .1), (-1.7, -1.15, .1)]
        s.rail(pts, steel(hexa(0xb98a30), rust=.4, wear=.4), 1.05, gap=1.4, lods=1, share='guardrail', kick=False)
    panel(s, 'W-27', 'STARTS WITHOUT WARNING', T(-1.0, -.96, .14) @ R('X', 90), 1.0, 0xc9b98f, 0x8c2618, 'sign', .34, lods=1, res=1.6)


def fallen(s, _v):
    bench(s)
    drive(s, True)
    s.warp = chain(bend(1.0, 74, 'Y', 2.4, -8, (.45, 0)), crumple(.05, .9, 3), ground_out(-.03))
    post(s)
    s.warp = None
    m = T(3.4, .55, 1.02) @ R('Z', -9) @ R('Y', 9) @ R('X', 62)
    beam_(s, 0, m)
    for d in (-1, 1):
        crank(s, 4.4 if d < 0 else 5.3, d * .62, T(-.2, .1, -.1) @ R('X', 4))
    for i, p in enumerate((((-1.9, -1.2, .25), (.9, -1.9, .12)), ((-1.2, 1.5, .12), (1.7, 1.9, .2)))):
        s.put(beam(rect(.09, .13), *p, (0, 0, 1), sub=1), paint(), 2, 'pitman')
    s.put(lathe([(.27, 0), (.27, .50), (.36, .52), (.36, .62), (.14, .62), (.14, .3)], s.seg(12, 5)).at(T(WELL, -.3, 0), R('X', 14)), red(), 2, 'headx')


def build(s):
    s.kind('pumpjack', end=2600, mid=45, far=170, topple=True, more=', looks: [0, 0]')
    for v in (0, 1):
        s.make(f'v{v}', lambda q, v=v: whole(q, v))
    for v in (0, 1):
        s.make(f'v{v}x', lambda q, v=v: fallen(q, v))
