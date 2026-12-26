import math

import numpy as np
from shop import *  # noqa: F403

HX, HY, H = 3.05, 1.22, 2.6
LOW, HIGH, POST, IN = .16, H - .11, .13, .022
PAINT = (0x9c3a28, 0x2f5f86, 0x4b6b45, 0xb9793a, 0x8b8d8a, 0x9c3a28, 0x6d3b2c)
CODE = ('DPZU 204117', 'KRSU 731806', 'DPZU 518442', 'TLMU 330295', 'KRSU 902663')


def coat(v):
    if v == 6:
        return steel(hexa(PAINT[6]), rust=.86, wear=.75, streak=.8, dusty=.2, dust=SALT)
    return steel(hexa(PAINT[v]), rust=.30 + .05 * (v % 3), wear=.30, streak=.75, dusty=.18, dust=SALT)


def wall(s, long, m, paint, share, lods=3):
    """Half of a corrugated wall from its middle to its corner; m puts X along the wall and -Y outwards."""
    prof = [(0, 0), (0, LOW), (IN, LOW), (IN, HIGH), (0, HIGH), (0, H)] if s.lod < 1 else [(0, 0), (0, H)]
    vs = [z / H for _, z in prof]
    if s.lod < 0:
        n = round(long / .28)
        waves = [[(x0 + q * long / n, IN + d) for q, d in ((0, -.018), (.36, -.018), (.5, .018), (.86, .018))] for x0 in np.arange(n) * long / n]
        pts = [p for w in waves for p in w] + [(long, IN - .018)]
        x = [p[0] for p in pts]
        for a, b in ((0, LOW), (HIGH, H)):
            s.put(sheet(lambda u, w: np.c_[u * long, 0 * u, a + (b - a) * w], 1, 1).at(m), paint, lods, share)
        s.put(total([Geo([(p[0], p[1], LOW), (q[0], q[1], LOW), (q[0], q[1], HIGH), (p[0], p[1], HIGH)], [(0, 1, 2, 3)], [[(0, 0), (1, 0), (1, 1), (0, 1)]], [0], [(.1, H)]) for p, q in zip(pts, pts[1:])]).at(m), paint, lods, share, angle=20)
        s.put(total([box(long / 2, IN, z, long, .05, .02) for z in (LOW - .005, HIGH + .005)]).at(m), paint, lods, share)
        return
    s.put(strip(prof, vs, long).at(m), paint, lods, share, angle=20)


def strip(prof, vs, long, tile=1):
    """Open profile (y, z) pulled along +X, seen from -Y."""
    v = [(long * i / tile, y, z) for i in range(tile + 1) for y, z in prof]
    n = len(prof)
    f, uv = [], []
    for i in range(tile):
        a, b = i % 2, 1 - i % 2
        for j in range(n - 1):
            f.append((i * n + j, (i + 1) * n + j, (i + 1) * n + j + 1, i * n + j + 1))
            uv.append([(a, vs[j]), (b, vs[j]), (b, vs[j + 1]), (a, vs[j + 1])])
    return Geo(v, f, uv, [0] * len(f), [(long / tile, sum(math.dist(p, q) for p, q in zip(prof, prof[1:])))])


def leaf(s, m, paint, share):
    """Door leaf: X from its hinge to the middle, -Y outwards."""
    w = HY - .10
    s.put(sheet(lambda u, q: np.c_[u * w, 0 * u, .13 + (H - .26) * q], 1, 1).at(m), paint, 2, share)
    s.detail(total([box(w / 2, .0, .13 + (H - .26) * f, w * .86, .02, .5) for f in (.18, .5, .82)]).at(m), paint)
    s.detail(total([box(.02, -.01, z, .10, .035, .16) for z in (.3, .95, 1.6, 2.25)]).at(m), paint)
    for f in (.30, .74):
        s.put(tube([(w * f, -.035, .06), (w * f, -.035, H - .06)], .018, 8 if s.lod < 0 else 3, caps=(False, False)).at(m), steel(hexa(0x8b8d8a), rust=.5, wear=.5), 1, 'bar')
        s.detail(total([box(w * f, -.012, z, .10, .03, .07) for z in (.18, .8, 1.5, 2.1, H - .18)]).at(m), iron_())
        s.detail(box(w * f + .14, -.04, 1.12, .30, .02, .045).at(m), iron_())


def iron_():
    return rusty(.7, dusty=.15, dust=SALT)


def frame(s, v, paint, tag):
    for x in (-1, 1):
        for y in (-1, 1):
            s.put(box(x * (HX - POST / 2), y * (HY - POST / 2), H / 2, POST, POST, H - .02, skip='zZ'), paint, 1, 'post' + tag, .8)
            for z in (.065, H - .065):
                s.put(box(x * (HX - .085), y * (HY - .078), z, .19, .17, .13, skip='z' if z < 1 else ''), iron_(), 1, 'cast')
                s.detail(tube([(x * (HX - .09), y * (HY + .001), z), (x * (HX - .09), y * (HY + .012), z)], .035, 8), burnt(1, 0))


def flip(x=1, y=1):
    """Mirror about the planes x = 0 and y = 0."""
    return S(x, y, 1)


def whole(s, v):
    tag, paint, c = str(0 if v == 5 else v), coat(v), .10 if s.lod < 1 else .02
    for y in (1, -1):
        for x in (1, -1):
            wall(s, HX - c, flip(x, y) @ T(0, -HY + .02, 0), paint, 'side' + tag)
    for y in (1, -1):
        wall(s, HY - c, flip(1, y) @ T(-HX + .02, 0, 0) @ R('Z', -90), paint, 'end' + tag)
    for x in (1, -1):
        s.put(sheet(lambda u, q: np.c_[u * (HX - .02), (q - .5) * 2 * (HY - .02), 0 * u + H], 1, 1).at(flip(x)), paint, 3, 'roof' + tag, .55)
    s.detail(total([box(i * .28, 0, H - .012, .12, 2 * HY - .3, .012) for i in range(-10, 11)]), paint)
    if s.lod < 1:
        frame(s, v, paint, tag)
    if v != 5:
        if s.lod < 1:
            for y in (1, -1):
                leaf(s, flip(1, y) @ T(HX - .02, -HY + .10, 0) @ R('Z', 90), paint, 'door' + tag)
        else:
            s.put(sheet(lambda u, q: np.c_[HX - .02 + 0 * u, (u - .5) * 2 * HY, H * q], 1, 1), paint, 3, 'door' + tag)
        s.put(box(HX - .05, 0, .07, .08, 2 * HY - .2, .13, skip='zx'), paint, 1, 'sill' + tag)
    s.put(box(HX - .05, 0, H - .065, .08, 2 * HY - .2, .13, skip='x'), paint, 2 if v == 5 else 1, 'head' + tag)
    if v == 5:
        for y, a in ((1, 109), (-1, 137)):
            leaf(s, flip(1, y) @ T(HX - .02, -HY + .06, 0) @ R('Z', 90 - a), paint, 'door0')
            leaf_back(s, flip(1, y) @ T(HX - .02, -HY + .06, 0) @ R('Z', 90 - a), paint)
        if s.lod == 2:
            s.put(sheet(lambda u, q: np.c_[HX - .02 + 0 * u, (u - .5) * 2 * HY, H * q], 1, 1), paint, 3, 'door0')
        inside(s)
    if v < 5 and s.lod < 1:
        for y in (1, -1):
            panel(s, CODE[v], '22G1    MAX 24000 KG', T(y * 2.0, -y * (HY - .005), H - .52) @ (R('X', 90) if y > 0 else R('Z', 180) @ R('X', 90)), 1.35, PAINT[v], 0xe9e6da, f'code{v}', .30, res=1.5, lods=1, rust=.25)


def leaf_back(s, m, paint):
    w = HY - .10
    s.put(sheet(lambda u, q: np.c_[0 * u + w, .045 * u, .13 + (H - .26) * q], 1, 1).at(m), paint, 1, 'leafedge')
    s.put(sheet(lambda u, q: np.c_[w * u, .045 * q, 0 * u + H - .13], 1, 1).at(m), paint, 1, 'leaftop')
    s.put(sheet(lambda u, q: np.c_[(1 - u) * w, 0 * u + .045, .13 + (H - .26) * q], 1, 1).at(m), burnt(.2, .2), 2, 'back', .5)


def inside(s):
    dark = steel(hexa(0x6b6f68), rust=.5, wear=.4, streak=.6, dusty=.2, dust=SALT)
    x0, x1, y1 = -HX + .10, HX - .10, HY - .09
    for y in (1, -1):
        s.put(sheet(lambda u, q: np.c_[x1 + (x0 - x1) * u, 0 * u - y1, .14 + (H - .2) * q], 1, 1).at(flip(1, y)), dark, 2, 'in', .5)
    s.put(sheet(lambda u, q: np.c_[0 * u + x0, (u - .5) * 2 * y1, .14 + (H - .2) * q], 1, 1), dark, 2, 'inend', .5)
    s.put(sheet(lambda u, q: np.c_[x0 + (x1 + .06 - x0) * u, (q - .5) * 2 * y1, 0 * u + .15], 1, 1), wood((.24, .17, .11, 1), boards=.2, dusty=.4), 2, 'infloor', .5)
    s.put(sheet(lambda u, q: np.c_[x0 + (x1 - x0) * u, (.5 - q) * 2 * y1, 0 * u + H - .06], 1, 1), dark, 2, 'in', .5)
    for x, y, z, a in ((-2.1, -.35, .15, 4), (-2.0, .60, .15, -7), (-2.05, -.3, .87, 11)):
        s.put(box(0, 0, .35, 1.0, .8, .70, skip='z').at(T(x, y, z), R('Z', a)), wood((.42, .30, .18, 1), boards=.16), 1, 'case')


def crushed(s, v):
    """Pressed flat: the walls folded like an accordion, the roof on top of them."""
    tag, paint = str(0 if v == 5 else v), coat(v)
    lod = max(0, s.lod)
    n = (7, 4, 2)[lod]
    beat = chain(crease(.05, .8, v), crumple(.05, 1.4, v + 3), ground_out(-.01))
    fold_ = [(0, 0), (-.36, .24), (.18, .42), (-.30, .40)] if s.lod < 1 else [(0, 0), (-.36, .24), (-.05, .42)] if s.lod < 2 else [(-.3, 0), (-.05, .40)]
    ln = np.r_[0, np.cumsum([math.dist(a, b) for a, b in zip(fold_, fold_[1:])])]
    vs = [float(q) for q in ln / ln[-1]]
    s.warp = beat
    for y in (1, -1):
        for x in (1, -1):
            g = strip(fold_, vs, HX - .04, 1)
            v_ = [(HX * i / n * .99, a, b) for i in range(n + 1) for a, b in fold_]
            m = len(fold_)
            f, uv = [], []
            for i in range(n):
                for j in range(m - 1):
                    f.append((i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1))
                    uv.append([(i / n, vs[j]), ((i + 1) / n, vs[j]), ((i + 1) / n, vs[j + 1]), (i / n, vs[j + 1])])
            g = Geo(v_, f, uv, [0] * len(f), g.size).at(flip(x, y), T(0, -HY + .12, 0))
            s.put(g, paint, 3, 'side' + tag, angle=26)
            s.put(g.back(), paint, 1, 'side' + tag, angle=26)
    if s.lod < 2:
        for x in (1, -1):
            s.put(sheet(lambda u, q: np.c_[HX + .30 * np.sin(q * 3), (u - .5) * 2 * HY, .42 * q], (5, 5, 2)[lod], 2).at(flip(x)), paint, 2, ('door' if x > 0 else 'end') + tag, angle=26)
    s.warp = None

    def top(u, q):
        x = u * (HX + .10)
        p = np.c_[x, (q - .5) * 2 * (HY + .27), 0 * u]
        sag = .13 * np.cos(p[:, 1] * 2.1) * np.cos(x * 1.3 + v)
        return np.c_[p[:, :2], .43 - sag + .05 * wave(p, .7, v) - .11 * np.abs(2 * q - 1) ** 4]
    for x in (1, -1):
        s.put(sheet(top, n, (4, 2, 1)[lod], thick=.02 if s.lod < 2 else 0, rim=False).at(flip(x)), paint, 3, 'roof' + tag, .55, 26)
    if s.lod < 1:
        for x, y, a in ((HX + .25, .6, 40), (-HX - .15, -.9, 100), (.9, -HY - .42, 12)):
            s.put(tube([(-.9, 0, .06), (.1, .05, .10), (.95, 0, .05)], .02, 4).at(T(x * .8, y, 0), R('Z', a)), iron_(), 1, 'bar')


def build(s):
    s.kind('container', end=2200, mid=18, far=70)
    for v in range(7):
        s.make(f'v{v}', lambda q, v=v: whole(q, v))
    for v in range(7):
        s.make(f'v{v}x', lambda q, v=v: crushed(q, v))
