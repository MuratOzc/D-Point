import math

import numpy as np
from oil import *  # noqa: F403

HX, R0, Y, RIM = 4.6, 1.12, 2.05, 3.95


def pier(s, x, m=None):
    s.put((box(0, 0, 0, .52, 2.02, .98, skip='z' if m is None else '')).at(m or T(x, 0, .42)), conc(), 3, 'pier')


def whole(s, v):
    paint = steel(CREAM if v == 0 else SILVER, rust=.28 if v == 0 else .46, wear=.16 if v == 0 else .5, streak=.75, dusty=.4)
    bare, valve, pipe = iron(), red(), grey()
    turn = T(0, 0, Y) @ R('Y', 90)
    n = {-1: 60, 0: 20, 1: 12, 2: 8}[s.lod]
    for d in (-1, 1):
        s.put(loft([[(d * (RIM - q), -d * R0 * math.sin(a), Y - R0 * math.cos(a)) for a in np.linspace(0, TAU, n + 1)[:-1]] for q in (0, RIM)], [fold(i / n * 2) for i in range(n + 1)], PI * R0, RIM, caps=(False, False)), paint, 3, f'shell{v}')
    cap = [(R0 * math.cos(a), RIM + .60 * math.sin(a)) for a in np.linspace(0, PI / 2, (12, 6, 4, 3)[s.lod + 1])]
    for d in (1, -1):
        s.put(lathe(cap, n).at(turn, S(1, 1, d)), paint, 3, f'cap{v}', 1.0, 50)
    s.put(lathe([(R0 - .005, -.12), (R0 + .014, -.09), (R0 + .014, .09), (R0 - .005, .12)] if s.lod < 1 else [(R0 + .01, -.11), (R0 + .01, .11)], n).at(turn), bare, 2, 'strap')
    for x in (-RIM, -1.32, 1.32, RIM):
        s.detail(lathe([(R0 - .01, -.018), (R0 + .007, -.01), (R0 + .007, .01), (R0 - .01, .018)], 60).at(T(x, 0, Y), R('Y', 90)), paint)
    for x in (-2.55, 2.55):
        pier(s, x)
        s.put(box(x, 0, .93, .62, 2.1, .05, skip='z'), bare, 1, 'pad')
        a0, a1 = math.radians(-150), math.radians(-30)
        k_ = (16, 6, 3, 2)[s.lod + 1]
        band = [(math.cos(a) * (R0 + .03), Y + math.sin(a) * (R0 + .03)) for a in np.linspace(a0, a1, k_ + 1)]
        web = [(x - .012, y, z) for y, z in band] + [(x - .012, .92, .92), (x - .012, -.92, .92)]
        s.put(plate(web, .024, sides=s.lod < 0), bare, 3, 'web')
        s.put(sheet(lambda u, w: np.c_[x + (w - .5) * .44, -np.cos(a0 + (a1 - a0) * u + PI) * (R0 + .02), Y + np.sin(a0 + (a1 - a0) * u) * (R0 + .02)], k_, 1, thick=.02, rim=s.lod < 1), bare, 1, 'band')
        for y in (-.86, 0, .86):
            top = Y - math.sqrt(R0 ** 2 - y * y) - .02
            s.put(plate([(x - .19, y, .95), (x + .19, y, .95), (x + .19, y, top), (x - .19, y, top)], .018, sides=s.lod < 0), bare, 1, 'rib')
        s.detail(studs([(x + a, b, .957) for a in (-.24, .24) for b in (-.9, .9)], (0, 0, 1), .03, .05, hexed=True), bare)
    e = facing((HX - .02, 0, Y - .12), (1, 0, 0))
    s.put(lathe([(.30, -.20), (.30, -.03), (.40, -.03), (.40, .10), (.24, .13), (0, .15)] if s.lod < 1 else [(.40, -.12), (.40, .10), (0, .13)], s.seg(14)).at(e), valve, 2, 'lid')
    s.detail(studs([(math.cos(a) * .355, math.sin(a) * .355, .10) for a in np.linspace(0, TAU, 17)[:-1]], (0, 0, 1), .02, .03, hexed=True).at(e), bare)
    line(s, [(HX - .28, .50, Y + .2), (HX + .06, .50, Y + .2), (HX + .06, .50, Y + .40), (HX + .06, .02, Y + .40), (HX + .06, .02, Y + .1)], .024, 'I', 4, 1, 1, low=3, caps=(False, False))
    for i, (x, r, h) in enumerate(((1.0, .19, .34), (2.35, .11, .26), (-3.0, .11, .26))):
        line(s, [(x, 0, Y + R0 - .08), (x, 0, Y + R0 + h)], r, 'C', 9, 3 if r > .15 else 2, 1, caps=(False, False))
        joint(s, (x, 0, Y + R0 + h + .04), (0, 0, 1), r, 10, r > .15)
    s.put(lathe([(.09, 0), (.12, .12), (.12, .30), (.07, .36), (.07, .52), (0, .54)] if s.lod < 1 else [(.11, 0), (.12, .30), (0, .54)], s.seg(8)).at(T(2.35, 0, Y + R0 + .30)), valve, 2, 'relief')
    s.rod([(2.35, .1, Y + R0 + .47), (2.35, .34, Y + R0 + .47), (2.35, .34, Y + R0 + .78)], .045, valve, 6, 1, 'spout', caps=(False, True), low=3)
    top = Y + R0 + .40
    path = [(-1.4, 0, Y + R0 - .05), (-1.4, 0, top - .10), (-1.4, -.10, top), (-1.4, -1.18, top), (-1.4, -1.30, top - .12), (-1.4, -1.30, .10)]
    line(s, path if s.lod < 1 else [path[0], (-1.4, 0, top), (-1.4, -1.30, top), path[-1]], .105, 'G', 9, 3, 1 if s.lod == 2 else 3, caps=(False, False), low=3)
    for z in (2.5, .55):
        s.put(lathe([(.105, -.05), (.17, -.045), (.17, .045), (.105, .05)], s.seg(10)).at(T(-1.4, -1.30, z)), bare, 1, 'pair')
    s.put(lathe([(.10, -.17), (.17, -.12), (.19, 0), (.17, .12), (.10, .17)] if s.lod < 1 else [(.10, -.17), (.19, 0), (.10, .17)], s.seg(9)).at(T(-1.4, -1.30, 1.5)), valve, 2, 'ball')
    s.put(tube([(-1.4, -1.45, 1.5), (-1.4, -1.78, 1.5)], .03, 8 if s.lod < 0 else 4, caps=(False, False)), bare, 1, 'spin')
    handwheel(s, (-1.4, -1.78, 1.5), (0, -1, 0), .20, valve)
    line(s, [(1.4, .4, Y - R0 + .1), (1.4, .4, .5), (1.4, 1.38, .5)], .07, 'G', 7, 1, 1, low=3)
    for z in (Y - .55, Y + .55):
        s.rod([(3.0, -math.sqrt(R0 ** 2 - .55 ** 2) + .02, z), (3.0, -1.30, z)], .024, bare, 4, 1, 'lev', caps=(False, False), low=3)
    s.put(box(3.0, -1.30, Y, .09, .07, 1.25), pipe, 2, 'glass')
    s.detail(box(3.0, -1.334, Y, .045, .012, 1.05), pane())
    gauge(s, (.55, -1.23, Y + .35), (0, -1, 0), .11, bare)
    s.rod([(.55, -1.0, Y + .30), (.55, -1.20, Y + .30)], .016, bare, 4, 1, 'gs', caps=(False, False), low=3)
    s.ladder((-.45, 1.38, 0), (-.45, 1.38, Y + R0 + .9), bare, out=(0, 1, 0))
    for q in (-.21, .21):
        s.rod([(-.45 + q, 1.38, Y + .95), (-.45 + q, .5, Y + .95)], .014, bare, 4, 1, 'stay', caps=(False, False), low=3)
    for y in (.52, -.52):
        s.rail([(-2.6, y, Y + R0 - .13), (2.9, y, Y + R0 - .13)], bare, .98, share='top', kick=False)
    s.put(sheet(lambda u, w: np.c_[-2.7 + 5.7 * u, (w - .5) * .62, 0 * u + Y + R0 + .05], 1, 1, thick=.03, rim=s.lod < 1), grating(), 2, 'walk')
    panel(s, 'V-204' if v == 0 else 'V-117', '45 m3   16 BAR', (2.0, 0, Y), 1.5, 0xd2cab2, 0x23211e, f'name{v}', .40, 8, R0)
    panel(s, 'NO SMOKING', 'KEEP CLEAR', (-2.75, 0, Y), .95, 0x9c2a1a, 0xd8d2bd, 'warn', .42, 5, R0, lods=1)


def burst(s, v):
    fire, bare = burnt(.45, .45, paint=CREAM), iron()
    lod = max(0, s.lod)
    nu, nv = ((18, 18), (12, 9), (7, 4))[lod]
    prof = [(-RIM - .56 * math.sin(a), R0 * math.cos(a)) for a in np.linspace(PI / 2, 0, 6)] + [(x, R0) for x in np.linspace(-RIM, RIM, 12)[1:]]
    beat = chain(crease(.05, 1.1, 5 + v), crumple(.05, 1.6, 9 + v))
    spread = lambda x: .92 * float(smooth(-2.6, .6, x)) + .05 * math.sin(x * 3)
    s.put(ripped(prof, spread, lambda x: .015 + .10 * float(smooth(-2.2, 1, x)) * (1 + .6 * math.sin(x * 2.3 + v) + .7 * math.sin(x * 5.1 + 1) + .35 * math.sin(x * 13.7)), nu, nv, .022, 14, 1.12, beat, rim=lod < 1).at(T(0, .1, 1.42), R('Y', 5)), fire, 3, 'burst', .4, 32)
    cap = [(R0 * math.cos(a), .60 * math.sin(a)) for a in np.linspace(0, PI / 2, (5, 4, 3)[lod])]
    lid = lathe(cap, (16, 10, 6)[lod])
    for flip in (0, 1):
        s.put((lid.back() if flip else lid).map(chain(crease(.05, .9, 2), crumple(.05, 1.0, 3))).at(T(4.35, -.95, .62), R('Z', -35), R('Y', 118), S(.985, .985, .97) if flip else Matrix()), fire, 3, 'xlid', .8, 32)
    pier(s, -2.55)
    pier(s, 2.9, T(2.9, .05, .34) @ R('Y', 4))
    for y in (-.86, .3, .86):
        s.put(plate([(-2.75, y, .92), (-2.36, y, .92), (-2.36, y + .05, 1.35), (-2.75, y - .05, 1.30)], .018, sides=s.lod < 0), bare, 1, 'rib')
    s.warp = crumple(.10, .9, 4, .02)
    s.ladder((-1.9, -1.55, .10), (1.2, -1.75, .16), bare, out=(0, .2, 1))
    s.rail([(-3.6, 1.55, .02), (-.6, 1.75, .02)], bare, .5, share='top', kick=False)
    s.warp = None
    line(s, [(2.2, -1.2, .10), (3.1, -1.5, .12), (3.5, -1.35, .5), (3.7, -1.3, 1.0)], .105, 'I', 7, 2, 1, low=3)
    for i in range(7):
        a, d = rnd(i, 1, v) * TAU, 1.25 + rnd(i, 2, v) * .5
        x, y, w = math.cos(a) * d * 2.1, math.copysign(min(1.6, abs(math.sin(a)) * d + .35), math.sin(a)), .2 + .35 * rnd(i, 3, v)
        pc = sheet(lambda u, q: np.c_[(u - .5) * w * 1.7, (q - .5) * w * 1.2, .12 * w * np.sin(u * 4 + i) + .1 * w * np.cos(q * 5)], 3, 2, thick=.02, rim=False, keep=lambda u, q: np.hypot(u - .5, q - .5) < .42 + .2 * np.sin(np.arctan2(q - .5, u - .5) * 3 + i))
        s.put(pc.at(T(x, y, .07 + .05 * rnd(i, 4)), R('Z', 360 * rnd(i, 5)), R('X', 25 * (rnd(i, 6) - .5))), fire, 1, 'scrap')


def build(s):
    s.kind('vessel', end=1800, mid=45, far=170)
    for v in (0, 1):
        s.make(f'v{v}', lambda q, v=v: whole(q, v))
    for v in (0, 1):
        s.make(f'v{v}x', lambda q, v=v: burst(q, v))
