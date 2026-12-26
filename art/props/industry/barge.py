import math

import numpy as np
from hull import Hull, both, shell, slab, transom, tyre
from yard import *  # noqa: F403

H0, H1, HW, L, B = -5.6, 7.0, 1.68, 10.0, 2.3


class Lighter(Hull):
    def rail(self, t):
        return 2.35 + .35 * (2 * np.asarray(t, float) - 1) ** 4

    def wide(self, t):
        x = np.abs(2 * np.asarray(t, float) - 1)
        return self.B * (1 - .62 * np.maximum(0, (x - .68) / .32) ** 2.2)

    def skin(self, t, v):
        t, v = np.asarray(t, float), np.asarray(v, float)
        return np.c_[(2 * t - 1) * self.L * (.93 + .07 * v), -self.wide(t) * (.9 + .1 * np.minimum(1, v * 2.4)), v * self.rail(t)]


HULL = Lighter(L, B, 2.7, 0, 0)


def bow(s, bands, share):
    """Flat stem, as wide as the hull is there."""
    for i, (a, b, _, mat, _s, _r) in enumerate(bands):
        s.put(sheet(lambda u, w: (lambda p: np.c_[p[:, 0], p[:, 1] * (1 - 2 * u), p[:, 2]])(HULL.skin(0 * u + 1, a + (b - a) * w)), 1, 1), mat, 3, f'{share}{i}', .6, 50)


def lighter(s, v, dead=False):
    tag = 'x' if dead else ''
    s.row['res'] = .7 if dead else 1.0
    paint = coat(0x2f3436, rust=.5, wear=.4, streak=1.0) if not dead else rusty(1.0, dusty=.1, dust=DUST)
    low = coat(0x6d2e24, rust=.6, wear=.45, dusty=0, foot=0, wet=.6)
    trim, deck = (coat(0xc9b98f, rust=.4, wear=.4, streak=.8) if not dead else charred()), wood((.30, .25, .19, 1), boards=.16, dusty=.25, dust=DUST, char=.8 if dead else 0)
    bands = [(0, .40, (6, 2, 1, 1), low, 'low' + tag, .55), (.40, .93, (8, 1, 1, 1), paint, 'side' + tag, .9), (.93, 1, (2, 1, 1, 1), trim, 'top' + tag, .8)]
    if s.lod == 2:
        bands = [bands[0], (.40, 1, (1, 1, 1, 1), paint, 'side' + tag, .9)]
    nu = (60, 20, 10, 6)
    shell(s, HULL, bands, nu, 2 if s.lod < 2 else 1)
    transom(s, HULL, [(a, b, (2, 2, 2, 2), m, k_, r) for a, b, _, m, k_, r in bands], 'stern' + tag)
    bow(s, bands, 'bow' + tag)
    k_ = nu[s.lod + 1]
    if s.lod < 2:
        both(s, sheet(lambda u, w: HULL.skin(u, 0 * u + .93) + np.c_[0 * u, -.09 * np.sin(PI * w), .10 * (w - .5)], k_, 2, (2 * L, .2), tile=(4 if s.lod < 1 else 2, 1)), iron(), 2, '@rub')
    edge = lambda x: (HULL.skin((x / L + 1) / 2, 0 * x + 1))
    for name, x0, x1, n in (('aft', -L, H0, (12, 6, 3, 2)), ('fore', H1, L, (12, 5, 3, 2))):
        both(s, sheet(lambda u, w: (lambda x: np.c_[x, edge(x)[:, 1] * (1 - w), edge(x)[:, 2] - .02])(x0 + (x1 - x0) * u), n[s.lod + 1], 1), deck, 3, name + tag, .6)
    both(s, sheet(lambda u, w: (lambda x: np.c_[x, edge(x)[:, 1] + (-HW - edge(x)[:, 1]) * w, edge(x)[:, 2] - .02])(H0 + (H1 - H0) * u), (12, 2, 2, 2)[s.lod + 1], 1, (H1 - H0, .62), tile=(2, 1)), deck, 3, 'gang' + tag, .6)
    y0, y1, mid, long = 2.30, 2.76, (H0 + H1) / 2, H1 - H0
    for turn, a, off in ((0, long, HW), (180, long, HW), (90, 2 * HW, long / 2), (-90, 2 * HW, long / 2)):
        n = 3 if a > 5 and s.lod < 2 else 1
        m = T(mid, 0, 0) @ R('Z', turn) @ T(-a / 2, -off, 0)
        s.put(strip([(0, y0), (0, y1), (.10, y1)], [0, .82, 1], a, n).at(m), paint, 3, 'coam' + tag, .9)
        s.put(strip([(0, .3), (0, y1)], [0, 1], a, n).at(m @ T(a, .10, 0) @ R('Z', 180)), rusty(1.0, dusty=.2, dust=DUST), 3, '@hold', .35)
    if s.lod < 1:
        s.put(total([box(x, d * (HW + .06), 2.52, .07, .12, .44, skip='zy' if d > 0 else 'zY') for x in np.linspace(H0 + .6, H1 - .6, 8) for d in (-1, 1)]).merged(), paint, 1, 'stay' + tag, .8)
    if v == 1 and not dead:
        heap(s, mid, 0, 2.28, long - .2, 2 * HW - .2, .95, n=((60, 20), (16, 5), (8, 2), (4, 2)), seed=2.0)
    else:
        s.put(sheet(lambda u, w: np.c_[H0 + long * u, (w - .5) * 2 * HW, 0 * u + .32], 1, 1, tile=(1, 1)), rusty(1.0, dusty=.5, dust=DUST), 3, '@bottom', .22)
    if dead:
        s.put(sheet(lambda u, w: HULL.skin(u, 0 * u) * np.c_[1 + 0 * u, 1 - 2 * w, 0 * u + 1], k_, 1).back(), low, 3, 'under', .2)
        heap(s, 1.0, .5, .3, 6.5, 2.4, .8, n=((60, 20), (7, 3), (4, 2), (2, 2)), seed=4.0)
    boards = wood((.36, .30, .22, 1), boards=.0, dusty=.3, dust=DUST)
    for i in range(13):
        if rnd(i, 4) > (.62 if not dead else .25) or v == 1:
            continue
        m = T(H0 + .5 + i * .967, (rnd(i, 24) - .5) * .4, y1 + .04) @ R('Z', (rnd(i, 9) - .5) * (4 if not dead else 40)) @ R('X', 0 if not dead else 18 * (rnd(i, 7) - .5))
        s.put(box(0, 0, 0, .93, 2 * HW + .25, .07).at(m), boards, 3, '@hatch', .8)
    if s.lod < 0:
        s.detail(studs([tuple(HULL.at(t, q) + Vector((0, 0, 0))) for t in np.linspace(.01, .99, 90) for q in (.44, .90)], (0, -1, 0), .016, .010), paint)
    z = 2.36
    m = T(-7.35, 0, z)
    if dead:
        s.warp = crumple(.14, 1.0, 3)
    green = coat(0x5d7268, rust=.32, wear=.36, streak=.8) if not dead else charred(0x5d7268)
    q = cabin(s, m, 2.5, 2.6, 1.85, [green] * 4, ['cs' + tag, 'cs' + tag, 'cf' + tag, 'cb' + tag], res=1.2)
    frame, glass = (coat(0xd8d0b8, rust=.2) if not dead else charred()), (pane() if not dead else burnt(1, 0))
    windows(s, q[0], ((.62, 1.2), (1.85, 1.2)), .62, .62, frame, glass)
    windows(s, q[2], ((.62, 1.2), (1.98, 1.2)), .70, .62, frame, glass)
    windows(s, q[3], ((.55, 1.2),), .5, .55, frame, glass)
    s.detail(box(1.75, -.01, .84, .78, .05, 1.62).at(q[3]), wood((.3, .2, .12, 1), boards=.2, char=.8 if dead else 0))
    slab(s, -7.35, 0, z + 1.93, 2.95, 3.05, .08, coat(0x4c4a44, rust=.45) if not dead else charred(), 'croof' + tag, 3, .55, (1, 1), rim=trim, far=True)
    s.warp = None
    s.rod([(-6.7, .85, z + 1.9), (-6.7, .85, z + 2.55), (-6.6, .85, z + 2.7)] if s.lod < 1 else [(-6.7, .85, z + 1.9), (-6.7, .85, z + 2.7)], .075, iron(), 7, 2, '@flue')
    top = (7.9, 0, 5.9) if not dead else (6.4, -1.9, 4.6)
    s.rod([(7.9, 0, 2.3), top], [.09, .055], wood((.34, .25, .15, 1), dusty=.1, char=.6 if dead else 0), 7, 3, '@mastpole', low=3)
    for e in ((9.4, 0, 2.6), (6.9, 1.7, 2.8), (6.9, -1.7, 2.8)) if not dead else ((9.4, 0, 2.6),):
        s.rod([tuple(Vector(top) - Vector((0, 0, .1))), e], .014, dark(), 3, 2, '@stay', caps=(False, False), low=3)
    s.rod([(9.0, -.55, 2.72), (9.0, .55, 2.72)], .17, iron(), 8, 2, '@winch')
    s.put(box(9.0, 0, 2.52, .5, .9, .28, skip='z'), iron(), 2, '@winchb')
    for x in (-9.2, 8.3):
        for d in (1, -1):
            w = float(HULL.wide((x / L + 1) / 2)) * .72
            for e in (-.16, .16):
                s.put(lathe([(.075, 0), (.075, .30), (.11, .34), (0, .37)] if s.lod < 1 else [(.085, 0), (0, .36)], s.seg(7, 4)).at(T(x + e, d * w, 2.42)), iron(), 2 if e > 0 else 1, '@bitt')
    s.put(plate([(-10.35, .035, .25), (-9.75, .035, .25), (-9.98, .035, 2.95), (-10.2, .035, 2.95)], .07), wood((.27, .21, .15, 1), boards=.2, wet=.6, dust=DUST), 3, '@rudder', .8)
    s.rod([(-10.1, 0, 2.9), (-8.75, .1, 3.25)], .05, wood((.4, .3, .18, 1), dusty=.1), 5, 2, '@tiller', low=3)
    for x in (-3.6, .4, 4.4):
        for d in (1, -1):
            tyre(s, (x, d * 2.32, 1.95), (0, d, 0), share='@tyre')
    if dead:
        for x, z_, d, r in ((2.6, 1.5, -1, .42), (3.5, 1.9, -1, .22), (-1.8, 1.7, 1, .34), (-4.4, 1.3, -1, .20)):
            hole(s, (x, d * 2.31, z_), (0, d, 0), r, 60 * x)
    else:
        for d in (1, -1):
            panel(s, ('MARTHA', 'ELISE')[v], '', T(-7.9, d * 2.285, 1.82) @ R('Z', 0 if d < 0 else 180) @ R('X', 90), 1.7, 0x2f3436, 0xd8cda8, f'name{v}', .20, res=1.2, lods=1, rust=.25)


def build(s):
    s.kind('barge', end=2000, mid=45, far=190)
    for v in (0, 1):
        s.make(f'v{v}', lambda q, v=v: lighter(q, v), ground=False)

    def listing(q, v):
        q.frame = T(0, 0, -.35) @ R('Y', 3) @ R('X', -17)
        lighter(q, v, True)
    for v in (0, 1):
        s.make(f'v{v}x', lambda q, v=v: listing(q, v), ground=False)
