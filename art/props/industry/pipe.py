import math

import numpy as np
from oil import *  # noqa: F403

R0, Y = .42, .79
XS = (-1.65, 1.65)


def sleeper(s, x, big=True, m=None, tag='sl', hide=''):
    m = m or T(x, 0, .13)
    skip = '' if tag == 'xsl' else 'z' if s.lod < 2 else 'zZ' + hide
    s.put(box(0, 0, 0, .40, 1.16, .50, skip=skip).at(m), conc(), 3, 'sl')
    if not big or tag == 'xsl':
        return
    h = m @ T(0, 0, -.13)
    if s.lod < 1:
        k_ = 10 if s.lod < 0 else 4
        s.put(sheet(lambda u, v: np.c_[(.5 - v) * .30, np.cos(np.radians(-150 + 120 * u)) * (R0 + .015), Y + np.sin(np.radians(-150 + 120 * u)) * (R0 + .015)], k_, 1, thick=.015, rim=s.lod < 0).at(h), iron(), 1, 'band')
    web = [(0, -.44, .38), (0, .44, .38), (0, .37, .60), (0, 0, .37), (0, -.37, .60)] if s.lod < 1 else [(0, -.42, .38), (0, .42, .38), (0, .36, .58), (0, -.36, .58)]
    s.put(plate(web, .02, sides=s.lod < 0).at(h), iron(), 2, 'web')
    s.detail(box(0, 0, .388, .36, 1.0, .02).at(h), iron())


def trunk(s, x0, x1):
    n = {-1: 40, 0: 14, 1: 8, 2: 5}[s.lod]
    a = [TAU * (i + (.5 if s.lod == 2 else 0)) / n for i in range(n + 1)]
    m = 2 if s.lod < 1 else 1
    s.put(loft([[(x, R0 * math.sin(q), Y - R0 * math.cos(q)) for q in a[:-1]] for x in np.linspace(x0, x1, m + 1)], [fold(i / n * 2) if s.lod < 2 else .2 + .2 * i for i in range(n + 1)], PI * R0, x1 - x0, m, caps=(False, False), skip=(n - 1,) if s.lod == 2 else ()), cream(), 3, 'trunk')


def rim(s, m, back=True, mid=8):
    """Flange at the frame m, Z out of the open end."""
    n = {-1: 40, 0: 12 if back else 10, 1: mid, 2: 6}[s.lod]
    prof = [(R0, -.055), (.555, -.055), (.555, 0), (.40, 0)] if s.lod < 1 and not back else [(.555, -.055), (.555, 0), (.40, 0)] if s.lod < 1 else [(R0, -.07), (.555, 0), (0, 0)]
    s.put(lathe(prof, n).at(m), iron(), 2, 'rim' if back else 'rimx')
    if back:
        s.put(lathe([(R0 - .01, -.10), (R0 + .02, -.09), (.555, -.055)], n).at(m), iron(), 1, 'rimb')
    s.detail(studs([(math.cos(a) * .49, math.sin(a) * .49, 0) for a in np.linspace(0, TAU, 17)[:-1]], (0, 0, 1), .024, .035, hexed=True).at(m), iron())


def whole(s, v):
    if v == 1:
        for x in XS:
            sleeper(s, x, False, hide='X' if x < 0 else 'x')
        for i, (y, r, c) in enumerate(((.36, .15, 'I'), (0, .19, 'G'), (-.38, .13, 'R'))):
            z = .38 + r
            if s.lod < 2:
                line(s, [(-3, y, z), (3, y, z)], r, c, 8, 2, 1, caps=(False, False), low=5)
                for d in (-1, 1) if s.lod < 1 or i != 1 else ():
                    s.put(lathe([(r, -.09), (r * 1.55, -.05), (r * 1.55, 0), (0, 0)] if s.lod < 1 else [(r, -.08), (r * 1.55, 0), (0, 0)], s.seg(8, 4)).at(facing((3 * d, y, z), (d, 0, 0))), iron(), 2, 'small')
            else:
                a = [(.9, 0), (.0, 1), (-.9, 0)] if i != 1 else [(1.2, .3), (-1.2, .3)]
                q = [(y + b * r, z + c_ * r) for b, c_ in a]
                s.put(total([sheet(lambda u, w, p=p, p2=p2: np.c_[-3 + 6 * u, p[0] + (p2[0] - p[0]) * w, p[1] + (p2[1] - p[1]) * w], 1, 1, (6, TAU * r)) for p2, p in zip(q, q[1:])]).merged(), PAINT[c](), 3, '@line' + c)
            for x in XS:
                s.detail(tube([(x, y - r - .02, .40), (x, y - r - .02, z), (x, y - r * .7, z + r * .74), (x, y, z + r + .02), (x, y + r * .7, z + r * .74), (x, y + r + .02, z), (x, y + r + .02, .40)], .014, 5), iron())
        return
    for x in XS:
        sleeper(s, x)
    trunk(s, -3, 3)
    for d in (-1, 1):
        rim(s, facing((3 * d, 0, Y), (d, 0, 0)))
        s.put(lathe([(R0, 0), (0, 0)], 8).at(facing((2.97 * d, 0, Y), (d, 0, 0))), burnt(1, 0), 1, 'dark', .4)
    s.detail(lathe([(R0 - .002, -.014), (R0 + .008, 0), (R0 - .002, .014)], 40).at(T(.35, 0, Y), R('Y', 90)), cream())


def torn(s, v):
    if v == 1:
        sleeper(s, -1.65, False, hide='X')
        if s.lod < 1:
            sleeper(s, 0, False, T(1.7, .25, .12) @ R('Z', 24) @ R('X', 18), 'xsl')
        for i, (y, r, y1) in enumerate(((.36, .15, .95), (0, .19, .30), (-.38, .13, -1.0))):
            z = .38 + r
            m = 2 if s.lod == 2 else 3
            path = [(-3, y, z), (-1.0, y, z + .02), (-.1, y * 1.3, z + .12 - i * .05)]
            line(s, path if m == 3 else [path[0], path[2]], r, 'I', 7, 3 if i != 1 else 2, 1, low=3, caps=(s.lod < 1, s.lod < 2))
            q = [(.35 + .2 * i, y1 * .6, r + .30 * (i == 1)), (1.2, y1 * .8, r), (2.9 - .3 * i, y1 * 1.1, r)]
            line(s, q if m == 3 else [q[0], q[2]], r, 'I', 7, 3 if i == 1 else 2, 1, low=3, caps=(s.lod < 2, s.lod < 1))
        return
    fire = burnt(.45, .3, paint=CREAM)
    sleeper(s, -1.65, s.lod < 1)
    if s.lod < 1:
        sleeper(s, 0, True, T(1.75, .1, .10) @ R('Z', 14) @ R('Y', 16), 'xsl')
    lod = max(0, s.lod)
    nu, nv = ((9, 4), (6, 2), (2, 1))[lod]
    spread = lambda x: 1.0 * float(smooth(-1.6, .1, x))
    gap = lambda x: .02 + .22 * float(smooth(-1.4, .2, x)) * (1 + .5 * math.sin(x * 7 + v) + .4 * math.sin(x * 17))
    s.put(ripped([(x, R0) for x in np.linspace(-3, .25, nv + 1)], spread, gap, nu, nv, .014, 20, 1.25, crease(.02, .5, 3) if lod < 2 else None, rim=False).at(T(0, 0, Y)), fire, 3, 'left', .6, 32)
    rim(s, facing((-3, 0, Y), (-1, 0, 0)), False, 6)
    m = T(1.95, -.15, .46) @ R('Z', -13) @ R('Y', 4 if v == 0 else -5)
    nu, nv = ((7, 3), (6, 1), (2, 1))[lod]
    s.put(ripped([(x, R0 - .08 * float(smooth(-.2, -1.0, x))) for x in np.linspace(-1.05, 1.05, nv + 1)], lambda x: 1.0 * float(smooth(.4, -1.0, x)), lambda x: .015 + .20 * float(smooth(.2, -1.0, x)) * (1 + .5 * math.sin(x * 9 + v)), nu, nv, .014, -60 + 90 * v, 1.25, crease(.02, .5, 8) if lod < 2 else None, rim=False).at(m), fire, 3, 'right', .6, 32)
    rim(s, m @ facing((1.05, 0, 0), (1, 0, 0)), False, 6)


def build(s):
    s.kind('pipe', end=1500, mid=22, far=100, res=1.3)
    for v in (0, 1):
        s.make(f'v{v}', lambda q, v=v: whole(q, v))
    s.make('v2', lambda q: torn(q, 0))
    s.make('v0x', lambda q: torn(q, 0))
    s.make('v1x', lambda q: torn(q, 1))
    s.make('v2x', lambda q: torn(q, 2))
