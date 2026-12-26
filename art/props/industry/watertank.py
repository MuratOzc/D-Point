import math

import numpy as np
from oil import *  # noqa: F403

TALL, SQUAT = (6.05, 2.02, 10.1, 10.8), (1.75, 2.42, 4.75, 5.4)


def shellpaint(v):
    return steel(hexa(0xb9ab8c), rust=.46, wear=.30, streak=1.0, dusty=.35)


def tank(s, v, z0, r, z1, z2, sub=1):
    n = (56, 18, 12, 7)
    paint = shellpaint(v)
    drum(s, r, r, z0, z1, paint, 'wall', 1, sub, n=(56, 18, 12, 7), res=.8)
    s.put(lathe([(r + .05, z1 - .06), (r + .05, z1), (.38, z2 - .14), (.38, z2), (0, z2)] if s.lod < 1 else [(r + .05, z1 - .04), (r + .05, z1), (0, z2)], n[s.lod + 1]), paint, 3, 'roof', .55)
    s.put(lathe([(r, z0), (0, z0)], n[s.lod + 1]).back(), paint, 3, 'under', .4)
    h = z1 - z0
    for f in (.02, .34, .67, .97):
        hoop(s, r, z0 + h * f, paint, .035, .012)
    for f in (.34, .67):
        s.detail(studs([(math.cos(a) * r, math.sin(a) * r, z0 + h * f + q) for a in np.linspace(0, TAU, 73)[:-1] for q in (-.08, .08)], [(math.cos(a), math.sin(a), 0) for a in np.linspace(0, TAU, 73)[:-1] for q in (-.08, .08)], .016, .010), paint)
    for i in range(6):
        a = math.radians(30 + 60 * i)
        s.detail(box(r + .003, 0, z0 + h * (i % 3 + .5) / 3, .012, .05, h / 3).at(R('Z', math.degrees(a))), paint)


def stand(s, v, sub=1):
    z, r, *_ = SQUAT if v else TALL
    leg = steel(hexa(0x86705a), rust=.55, wear=.5, streak=.6, dusty=.4)
    half0, half1 = (1.50, 1.42) if not v else (1.78, 1.74)
    q = math.sqrt(2)
    at, _ = tower(s, 'leg', 4, half0 * q, half1 * q, .10, z - .30, 1 if v else 2, .18, .09, leg, .95, 1, sub, turn=PI / 4)
    for d in (-1, 1):
        s.put(beam(ibeam(.18, .30, .016, s.lod), (-r * .93, d * half1, z - .27), (r * .93, d * half1, z - .27), caps=(s.lod < 2, s.lod < 2)), leg, 3, 'girder')
    for i in range(5):
        x = (-.8 + .4 * i) * r
        w = math.sqrt(max(.2, r * r - x * x)) * .98
        s.put(beam(rect(.14, .12), (x, -w, z - .06), (x, w, z - .06), caps=(s.lod < 1, s.lod < 1)), wood((.24, .18, .12, 1), dusty=.4), 2, 'joist')
    return at


def whole(s, v):
    z, r, z1, z2 = SQUAT if v else TALL
    bare = iron()
    at = stand(s, v)
    for i in range(4):
        x, y, _ = at(i, .1)
        s.put(box(x, y, .06, .62, .62, .30, skip='z'), conc(), 3 if not v else 2, 'pad')
    tank(s, v, z, r, z1, z2)
    s.ladder((r + .22, 0, 0), (r + .22, 0, z1 + .1), bare, out=(1, 0, 0), step=.34)
    for h in (z + .5, z1 - .3):
        for d in (-.21, .21):
            s.rod([(r + .22, d, h), (r - .03, d, h)], .014, bare, 4, 1, 'stay', low=3, caps=(False, False))
    line(s, [(0, 0, z + .02), (0, 0, 1.1), (.18, 0, .9), (r + .3, 0, .9)] if not v else [(r - .5, -.8, z), (r - .5, -.8, 1.0), (r - .3, -.8, .85), (r + .5, -.8, .85)], .10, 'I', 8, 3 if not v else 2, None, low=4)
    e = (r + .3, 0, .9) if not v else (r + .5, -.8, .85)
    s.put(lathe([(.09, -.12), (.15, -.08), (.15, .08), (.09, .12)], s.seg(9, 5)).at(facing((e[0] - .35, e[1], e[2]), (1, 0, 0))), red(), 1, 'cock')
    handwheel(s, (e[0] - .35, e[1], e[2] + .32), (0, 0, 1), .14, red())
    s.rod([(e[0] + .02, e[1], e[2]), (e[0] + .16, e[1], e[2] - .1), (e[0] + .18, e[1], e[2] - .5)], .07, rubber(), 6, 1, 'spout', low=3)
    line(s, [(-r * .7, .5, 0), (-r * .7, .5, z + .1)] if not v else [(-r - .14, .5, 0), (-r - .14, .5, z1 + .16), (-r + .2, .5, z1 + .3)], .05, 'G', 6, 2, None, low=3, caps=(False, False))
    s.put(box(0, -r - .03, (z + z1) / 2 + .1, .10, .025, (z1 - z) * .82), steel(hexa(0xd8d2bd), rust=.2, wear=.4, streak=.8), 1, 'scale')
    s.put(box(0, -r - .06, z + (z1 - z) * .42, .22, .03, .10), red(), 1, 'mark')
    panel(s, 'WATER' if not v else 'WELL 3', 'NOT FOR DRINKING' if not v else 'DRINKING WATER', (0, 0, (z + z1) / 2 + .25), 1.8, 0xb9ab8c, 0x23211e, f'name{v}', .42, -132, r, 'Z', 1, res=1.2, rust=.42)


def fallen(s, v):
    """The legs have folded, the tank lies burst on its side."""
    z, r, z1, z2 = SQUAT if v else TALL
    bare = iron()
    for i in range(4):
        a = PI / 4 + i * PI / 2
        q = (1.50 if not v else 1.78) * math.sqrt(2)
        s.put(box(math.cos(a) * q, math.sin(a) * q, .06, .62, .62, .30, skip='z'), conc(), 2, 'pad')
    s.warp = chain(bend(.35, 93, 'Y', 1.7 if not v else .8, 9), crumple(.10, 1.2, 4), ground_out(-.04))
    stand(s, v, (3, 3, 2, 1)[s.lod + 1])
    s.warp = None
    x0 = z + .3
    s.frame = T(x0, .25, r * .72) @ R('Z', 11) @ R('Y', 90)

    def hit(p):
        x, y, q = p[:, 0], p[:, 1], p[:, 2]
        f = .24 + .20 * np.exp(-((x - x0 - 1.5) / 1.1) ** 2)
        up = q > r * .72
        q = q - np.where(up, (q - r * .72) * f * 1.4, 0)
        return crease(.10, 1.2, 6 + v)(np.c_[x, y * (1 + .25 * f), np.maximum(q, -.04)])
    s.warp = hit
    tank(s, v, 0, r, z1 - z, z2 - z, (3, 3, 2, 1)[s.lod + 1])
    s.frame, s.warp = Matrix(), None
    s.warp = crumple(.09, .8, 5, .03)
    s.ladder((1.4, -r - .4, .1), (min(8.2, z1 - 1), -r - .8, .1), bare, out=(0, 0, 1), step=.34)
    s.warp = None
    line(s, [(.3, .2, .5), (1.6, .5, .2), (z * .8, 1.9, .14), (z + .6, 2.8, .14)], .10, 'I', 7, 2, None, low=3)


def build(s):
    s.kind('watertank', end=2200, mid=50, far=190, topple=True, more=f', size: {[[2.1, 5.4, 2.1], [2.52, 2.7, 2.52]]}')
    for v in (0, 1):
        s.make(f'v{v}', lambda q, v=v: whole(q, v))
    for v in (0, 1):
        s.make(f'v{v}x', lambda q, v=v: fallen(q, v))
