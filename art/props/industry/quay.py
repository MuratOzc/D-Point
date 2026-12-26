"""What stands along the water: quay edge, tetrapods, bollard, buoy."""
import math

import numpy as np
from container import iron_, strip
from shop import *  # noqa: F403

FACE = 1.75


def ring(s, x, z, r=.50, t=.17):
    """Tyre that hangs on the wall."""
    prof = [(r - t, -.02), (r - t, .20), (r - .05, .33), (r + t * .6, .30), (r + t, .16), (r + t, -.02)] if s.lod < 0 else [(r - t, .02), (r - t * .5, .31), (r + t, .24), (r + t, -.02)]
    s.put(lathe(prof[::-1], 28 if s.lod < 0 else 9).at(facing((x, -FACE + .02, z), (0, -1, 0))), rubber(), 1, 'tyre', 1, 60, lone=True)
    if s.lod < 0:
        s.detail(tube([(x, -FACE - .12, z + r - .1), (x, -FACE + .02, z + 1.05)], .025, 6), iron_())


def quayside(s, v):
    pale = concrete((.42, .40, .35, 1), dusty=.25, dust=SALT, foot=0, bev=.03)
    deep = concrete((.30, .31, .26, 1), dusty=0, foot=0, wet=-2.4, stain=.9)
    t = (4, 4, 2, 1)[s.lod + 1]
    b = lambda prof: [i / (len(prof) - 1) for i in range(len(prof))]

    def run(prof, mat, share, res, lods=3):
        ln = np.r_[0, np.cumsum([math.dist(p, q) for p, q in zip(prof, prof[1:])])]
        s.put(strip(prof, [float(q) for q in ln / ln[-1]], 12.0, t).at(T(-6, 0, 0)), mat, lods, share, res, 30)
    run([(-FACE, -9), (-FACE + .10, -2.2)], deep, 'deep', .22)
    run([(-FACE + .10, -2.2), (-FACE + .02, -.40)], deep, 'face', .7)
    if v < 2:
        run([(-FACE - .15, -.40), (-FACE - .15, .03), (-1.60, .03), (-1.60, .27), (-1.18, .27), (-1.18, .03)] if s.lod < 1 else [(-FACE - .15, -.40), (-FACE - .15, .03), (-1.60, .27), (-1.18, .27), (-1.18, .03)] if s.lod < 2 else [(-FACE - .15, -.40), (-FACE - .15, .03), (-1.60, .27), (-1.18, .03)], pale, 'edge', 1.0)
        run([(-1.18, .03), (1.9, .03)], pale, 'top', .8)
        s.detail(total([box(x, -1.39, .15, .03, .46, .27) for x in np.arange(-6, 6.1, 1.5)]), burnt(.7, 0))
        s.detail(total([box(-6 + 3 * i, .36, .034, .02, 3.1, .012) for i in range(5)]), burnt(.7, 0))
        s.detail(box(0, -1.62, .22, 12, .012, .06), steel(hexa(0xc9a13a), rust=.3, wear=.7))
        for x in (-3.7, 3.7):
            ring(s, x, -1.45)
        if v == 1:
            m = T(0, -FACE - .13, 0)
            s.ladder((0, -FACE - .13, -3.4), (0, -FACE - .13, .50), iron_(), out=(0, -1, 0), step=.34, lods=2)
            for d in (-.21, .21):
                s.rod([(d, -FACE - .13, .45), (d, -FACE + .02, .72), (d, -1.45, .70), (d, -1.38, .27)], .024, iron_(), 5, 1, 'hoop', low=3, caps=(False, False))
        return
    lod = max(0, s.lod)
    nu, nv = ((16, 5), (8, 3), (4, 1))[lod]

    def bite(u, q):
        x = -6 + 12 * u
        d = .55 + .9 * np.abs(np.sin(x * .55 + 1)) * (.6 + .4 * np.sin(x * 2.3))
        y = 1.9 + q * (-FACE + d * .9 - 1.9)
        return np.c_[x, y, .03 - .30 * q ** 5 + .03 * np.sin(x * 5 + q * 7)]
    s.put(sheet(bite, nu, nv).back(), concrete((.38, .36, .32, 1), dusty=.4, dust=SALT, foot=0, wear=1), 3, 'broken', .3, 30)
    s.put(sheet(lambda u, q: np.r_['1', bite(u, 0 * u + 1)[:, :1], (bite(u, 0 * u + 1)[:, 1:2] * (1 - q[:, None]) + (-FACE + .02) * q[:, None]), (-.27 * (1 - q) - .62 * q)[:, None]], nu, 1).back(), concrete((.38, .36, .32, 1), dusty=.4, dust=SALT, foot=0, wear=1), 3, 'scar', .45, 30)
    for i in range(7 if s.lod < 1 else 4 if s.lod < 2 else 0):
        a, w = rnd(i, 3), .45 + .7 * rnd(i, 4)
        s.put(box(0, 0, 0, w, .42, .30).at(T(-5 + 10 * rnd(i, 1), -1.2 + 1.9 * rnd(i, 2), .02), R('Z', 360 * a), R('X', 40 * a - 10)), pale, 2, 'lump', .7)
    for i in range(5 if s.lod < 1 else 0):
        x = -5 + 2.3 * i
        s.put(tube([(x, -.9, -.18), (x + .05, -1.5, -.10), (x + .2, -1.9, -.3 + .3 * rnd(i, 5))], .016, 3, caps=(False, False)), iron_(), 1, 'bar2')


def tetrapod(s, v):
    dry = concrete((.44, .42, .37, 1), dusty=.1, dust=SALT, foot=0, stain=.6, wear=.7)
    wet = concrete((.33, .33, .28, 1), dusty=.05, dust=SALT, foot=0, wet=.75, wear=.7)
    n = (32, 10, 6, 4)[s.lod + 1]
    r, L, z = 1.5, 1.68, .972
    m = T(0, 0, z) @ R('Z', -math.degrees(v * 2.1)) @ R('X', 17 * v * .4) @ R('Y', -12.6 * (v - 1) * .7)
    prof = [(.64, 0), (.40, L * .93), (.33, L), (0, L)] if s.lod < 2 else [(.64, 0), (.36, L), (0, L)]
    if s.lod == 1:
        prof = [(.64, 0), (.38, L * .98), (0, L)]
    if s.lod < 0:
        prof = [(.66, 0), (.63, .2), (.405, L * .92), (.375, L * .97), (.31, L), (0, L)]
    for i, d in enumerate([(0, 0, 1)] + [(math.cos(a) * .943, -math.sin(a) * .943, -.333) for a in (0, TAU / 3, 2 * TAU / 3)]):
        s.put(lathe(prof, n).at(m, facing((0, 0, 0), d)), wet if i else dry, 3, 'arm' if not i else 'leg', 1.0, 45)
        if i == 0:
            s.detail(total([tube([(q * .16, 0, L - .01), (q * .16, 0, L + .02)], .03, 8) for q in (-1, 1)]).at(m), iron_())


def bollard(s, _v):
    cast = steel(hexa(0x2c2d2b), rust=.40, wear=.45, streak=.4, dusty=.1, dust=SALT)
    H = .64
    prof = [(.34, 0), (.34, .045), (.22, .075), (.175, .16), (.165, .38), (.27, .47), (.285, .54), (.22, .62), (0, H)] if s.lod < 1 else [(.34, 0), (.18, .1), (.165, .38), (.28, .52), (0, H)] if s.lod < 2 else [(.27, 0), (.17, .3), (.28, .54), (0, H)]
    s.put(lathe(prof, (40, 12, 7, 5)[s.lod + 1]), cast, 3, 'post', 1.0, 50)
    s.detail(studs([(math.cos(a) * .285, math.sin(a) * .285, .045) for a in np.linspace(0, TAU, 7)[:-1]], (0, 0, 1), .028, .025, hexed=True), iron_())
    if s.lod < 1:
        pts = [(math.cos(a) * (.215 + .004 * a), math.sin(a) * (.215 + .004 * a), .12 + .0165 * a) for a in np.linspace(0, TAU * 2.6, 60 if s.lod < 0 else 21)]
        s.put(tube(pts, .034, 8 if s.lod < 0 else 4), rope(), 1, 'coil', 1.2, 70)


def buoy(s, v):
    paint = steel(hexa(0x2f7a48 if v else 0xb03426), rust=.34, wear=.32, streak=.8, dusty=.15, dust=SALT, wet=.62)
    prof = [(.45, -.10), (.86, .0), (1.05, .22), (1.08, 1.10), (.95, 1.28), (0, 1.32)] if s.lod < 1 else [(.7, -.05), (1.05, .22), (1.07, 1.15), (0, 1.32)] if s.lod < 2 else [(1.0, 0), (1.05, 1.25), (0, 1.32)]
    n = (48, 14, 8, 4)[s.lod + 1]
    s.put(lathe(prof, n), paint, 3, f'float{v}', .65, 45)
    s.detail(lathe([(1.06, .62), (1.095, .66), (1.095, .74), (1.06, .78)], 48), rubber())
    top = 3.8
    for i in range(3):
        a = TAU * i / 3
        s.strut((math.cos(a) * .78, math.sin(a) * .78, 1.28), (math.cos(a) * .2, math.sin(a) * .2, top), .075, paint, f'leg{v}', up=(math.cos(a), math.sin(a), 0))
        if s.lod < 2:
            b = TAU * (i + 1) / 3
            for z, r in ((1.95, .625), (2.75, .44)):
                s.strut((math.cos(a) * r, math.sin(a) * r, z), (math.cos(b) * r, math.sin(b) * r, z), .05, paint, f'tie{v}', lods=2)
    for q in (0, 90):
        s.put(sheet(lambda u, w: np.c_[(u - .5) * .72, 0 * u, 2.2 + .95 * w], 1, 1, thick=.02, rim=False).at(R('Z', q)), paint, 3, f'vane{v}')
    s.put(lathe([(.24, 3.72), (.24, 3.80), (.13, 3.82), (.13, 4.02), (.05, 4.10), (0, 4.10)] if s.lod < 1 else [(.2, 3.75), (.14, 4.0), (0, 4.10)], (20, 9, 5, 4)[s.lod + 1]), steel(hexa(0xd8d2bd), rust=.2, wear=.3), 2, 'lamp')
    if s.lod < 1:
        for a in (30, 210):
            s.put(tube([tuple(R('Z', a) @ Vector(p)) for p in ((.55, -.13, 1.3), (.55, -.13, 1.46), (.55, .13, 1.46), (.55, .13, 1.3))], .025, 8 if s.lod < 0 else 3, caps=(False, False)), iron_(), 1, 'eye')


def build(s):
    s.kind('quayside', end=3000, mid=20, far=110)
    for v in range(3):
        s.make(f'v{v}', lambda q, v=v: quayside(q, v), ground=False)
    s.kind('tetrapod', end=2000, mid=16, far=70)
    for v in range(3):
        s.make(f'v{v}', lambda q, v=v: tetrapod(q, v))
    s.kind('bollard', end=350, mid=12, far=40, res=2.2)
    s.make('v0', lambda q: bollard(q, 0))
    s.kind('buoy', end=1500, mid=22, far=110)
    for v in (0, 1):
        s.make(f'v{v}', lambda q, v=v: buoy(q, v))
