import math

import numpy as np
from hull import *  # noqa: F403

HX, HY, H = 5.6, 1.75, 2.7
X1, SH = HX * .68, H * .78


def craft(s, v):
    dead = v == 1
    tag = 'x' if dead else ''
    side = burnt(.55, .4) if dead else steel(hexa(0x7d8478), rust=.52, wear=.48, streak=.9, dusty=.15, dust=SALT, foot=.8)
    inn = burnt(.75, .3) if dead else steel(hexa(0x6b7266), rust=.60, wear=.5, streak=.8, dusty=.3, dust=SALT)
    floor = wood((.30, .26, .21, 1), boards=.17, dusty=.35, dust=SALT, char=.9 if dead else 0)
    n, q_ = (24, 10, 5, 3)[s.lod + 1], .55 if dead else 1.0
    top = lambda x: SH + .5 * smooth(0, X1, x) + (-.75 * np.exp(-((x + 1.2) / .9) ** 2) if dead else 0)
    at = lambda u: -HX + (X1 + HX) * u
    if dead:
        s.warp = crease(.05, 1.0, 3)
    both(s, sheet(lambda u, w: np.c_[at(u), 0 * u - HY, .62 + (top(at(u)) - .62) * w], n, 1, (X1 + HX, SH - .5)), side, 3, 'side' + tag, q_)
    both(s, sheet(lambda u, w: np.c_[at(u), -HY * (.74 + .26 * w), .62 * w - .02 * (1 - w)], n if s.lod < 1 else 1 if s.lod == 2 else 2, 1, (X1 + HX, .8)), side, 3, 'bilge' + tag, .6 * q_)
    both(s, sheet(lambda u, w: np.c_[at(u), np.interp(w, [.5, 1], [-HY + .13, -1.54]), np.where(w > .75, .34, np.interp(w, [0, .5], [1, 0]) * (top(at(u)) - .46) + .46)], n, 2, (X1 + HX, SH - .3)), inn, 3, 'in' + tag, .8 * q_)
    both(s, sheet(lambda u, w: np.c_[at(u), -HY + .15 * w, top(at(u))], n, 1, (X1 + HX, .22)), side, 3, 'cap' + tag)
    z = float(top(X1)) + .05
    both(s, box(X1 - .01, -HY + .055, z / 2, .07, .19, z, skip='z'), side, 3, 'post' + tag)
    if s.lod < 1:
        for x in np.arange(-HX + .5, X1, 1.2):
            z = float(top(x))
            both(s, box(x, -HY - .035, (.62 + z) / 2, .08, .08, z - .66, skip='zZY'), side, 1, 'rib' + tag)
            s.detail(box(x + .6, -HY + .15, (.4 + z) / 2, .06, .06, z - .5), inn)
            s.detail(box(x + .6, HY - .15, (.4 + z) / 2, .06, .06, z - .5), inn)
        both(s, beam(rect(.05, .10), (-HX, -HY - .02, .66), (X1, -HY - .02, .66), caps=(False, False)), side, 1, 'strake' + tag)
    s.put(sheet(lambda u, w: np.c_[at(u), (w - .5) * 2 * 1.55, 0 * u + .36], 1, 1), floor, 3, 'floor' + tag, .6 * q_)
    s.put(sheet(lambda u, w: np.c_[at(u), (.5 - w) * 2 * HY * .75, 0 * u - .02], 1, 1), side, 3, 'bottom' + tag, .2)
    s.put(sheet(lambda u, w: np.c_[0 * u - HX + .11, (u - .5) * 2 * (HY - .12), .3 + (SH - .3) * w], 1, 1), inn, 3, 'instern' + tag, .5)
    s.put(plate([(-HX, HY * .74, 0), (-HX, -HY * .74, 0), (-HX, -HY, .62), (-HX, -HY, SH), (-HX, HY, SH), (-HX, HY, .62)], .10, sides=s.lod < 1), side, 3, 'stern' + tag, .8 * q_)
    s.put(box(-HX + 1.55, 0, .95, 1.9, 1.5, 1.22, skip='z'), side, 3, 'engine' + tag, .7 * q_)
    s.detail(total([box(-HX + 1.2 + .22 * i, 0, 1.565, .08, 1.0, .02) for i in range(5)]), burnt(1, 0))
    s.warp = None
    if not dead:
        s.put(box(-HX + .72, 0, SH + .03, 1.36, 2 * HY - .1, .08), side, 2, 'aft', .7)
        for y in (-.85, .85):
            s.put(lathe([(.50, 0), (.50, .32)], s.seg(14, 6)).at(T(-HX + .72, y, SH + .06)), side, 2, 'tub')
            s.put(lathe([(.50, .32), (.45, .32), (.45, .01), (0, .01)], s.seg(14, 6)).at(T(-HX + .72, y, SH + .06)), burnt(.6, .1), 2, 'tubin', .8)
        s.put(tube([(-HX + 2.75, .9, .4), (-HX + 2.75, .9, 1.45)], .05, s.seg(6, 4)), iron_(), 1, 'post')
        handwheel(s, (-HX + 2.80, .9, 1.45), (1, 0, .35), .22, iron_())
    down = v != 2
    a = -13.75 if down else 77
    ln = H * .95
    m = T(X1, 0, .34) @ R('Y', -a) @ (R('X', 9) if dead else Matrix())
    s.put(box(ln / 2, 0, 0, ln, 2 * HY - .12, .10).at(m), side, 3, 'ramp' + tag, .7 * q_)
    for i in range(7):
        q = box(.3 + i * (ln - .4) / 6, 0, .075, .07, 2 * HY - .4, .06, skip='z').at(m)
        s.put(q, inn, 1, 'cleat' + tag)
    if not dead:
        for y in (-HY + .18, HY - .18):
            s.put(tube([(X1, y, float(top(X1))), m @ Vector((ln * .9, y, .05))], .02, 8 if s.lod < 0 else 3, caps=(False, False)), iron_(), 2, 'cable')
        for y, r_ in ((-HY - .01, 90), (HY + .01, 90)):
            q = T(X1 - 1.75, y, 1.40) @ (R('X', 90) if y < 0 else R('Z', 180) @ R('X', 90))
            panel(s, 'L-207' if v == 0 else 'L-114', '', q, 1.5, 0x7d8478, 0xd8d5c6, f'no{v}', .30, res=1.3, lods=1, rust=.4)
    n = (10, 6, 3, 2)[s.lod + 1]
    s.put(sheet(lambda u, w: np.c_[at(u * .7 + .22), (w - .5) * 2 * (HY - .14), .30 + (.34 if v == 2 else .14) * np.sin(PI * u) * (.6 + .5 * np.cos(w * 4 + v))], n, max(1, n // 2)), plain((.36, .30, .21, 1), .95, spread=.15, scale=14, bump=.7, dusty=0), 2, 'sand', .5, 70)


def build(s):
    s.kind('lander', end=1800, mid=32, far=130, res=1.0)
    for v in range(3):
        def fn(q, v=v):
            q.frame = (R('Y', -1.1) @ R('X', -2.9), R('Y', -1.1) @ R('X', 5.7), T(0, 0, .1) @ R('Y', 4.6) @ R('X', -11.5))[v]
            craft(q, v)
        s.make(f'v{v}', fn)
    s.wrecks(1, range(3))
