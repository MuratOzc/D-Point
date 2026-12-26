import math

import numpy as np
from hull import *  # noqa: F403

H = Hull(6.4, 2.0, 2.5, .9, .75)
COLOURS = ((0x2d6b94, 0xe9e2cf, 0xb8462f), (0xe8e2d2, 0x2f7a72, 0x2d5f8a), (0xb5432e, 0xeadfc4, 0x33566e))
Y = 1.95
NU = (48, 22, 12, 8)


def coat(c, **kw):
    return wood((.30, .22, .15, 1), paint=hexa(c), peel=kw.pop('peel', .32), dusty=.1, dust=SALT, boards=.17, **kw)


def looks(v):
    if v == 3:
        f, w = burnt(.75, .4), wood((.12, .09, .07, 1), char=.9, boards=.17)
        return f, w, w, w, w
    a, b, c = COLOURS[v]
    keel = wood((.25, .18, .13, 1), paint=hexa(0x7a3128), peel=.38, boards=.17, wet=.75, dust=SALT)
    return steel(hexa(0x53605c), rust=.55, wear=.5, dust=SALT, oil=.2), keel, coat(a, wet=.95), coat(c), coat(b)


def boat(s, v):
    metal, keel, body, line_, house = looks(v)
    tag, dead = str(v), v == 3
    bands = [(0, .5, (12, 4, 2, 1), keel, 'keelx' if dead else 'keel', .35), (.5, .86, (6, 2, 1, 1), body, 'body' + tag, .9 if not dead else .5), (.86, 1, (2, 1, 1, 1), line_, 'line' + tag, .9 if not dead else .5)]
    shell(s, H, bands, NU, 1)
    transom(s, H, bands, 'trans' + tag)
    deck = wood((.36, .30, .22, 1), boards=.13, dusty=.2, dust=SALT, char=.85 if dead else 0)
    decking(s, H, .55, NU, 1, deck, house, 'd' if not dead else 'dx', res=(.55, .6) if not dead else (.35, .4), cap=.18, far=True)
    s.put(beam(rect(.12, .22), (-5.4, 0, -.02), (4.9, 0, -.02), caps=(False, True)), keel, 2, 'beamx' if dead else 'beam', .6)
    s.put(plate([(-6.0, .03, .15), (-5.2, .03, .15), (-5.35, .03, 1.5), (-6.15, .03, 1.5)], .06, sides=s.lod < 1), keel, 2, 'rudderx' if dead else 'rudder', .7)
    if not dead:
        s.put(lathe([(.06, -.10), (.07, .10), (0, .16)], s.seg(7, 4)).at(facing((-5.05, 0, .42), (-1, 0, 0))), steel(hexa(0x9a7a3a), rust=.3, wear=.3), 1, 'hub')
        for i in range(3):
            s.put(plate([(0, .05, 0), (.10, .20, .05), (.02, .33, .03), (-.08, .22, -.04)], .02).at(facing((-5.05, 0, .42), (-1, 0, 0)), R('Z', 120 * i)), steel(hexa(0x9a7a3a), rust=.3, wear=.3), 1, 'blade')
    cabin(s, v, house, line_, dead)
    rig(s, v, metal, house, dead)
    if s.lod < 1:
        for i, t in enumerate((.24, .44, .62)):
            for d in (1, -1):
                p = H.at(t, .84)
                tyre(s, (p.x, d * (p.y - .02), p.z - .08), (0, -d, .1))
    if not dead:
        for d in (1, -1):
            panel(s, f'DP {(14, 27, 31)[v]}', '', nameplace(d, .885, .74), .84, COLOURS[v][0], 0xeee9da if v != 1 else 0x2b2f33, f'no{v}{d}', .36, res=1.6, lods=1, rust=.15)


def nameplace(d, t, v):
    """Frame that lies on the bow and clears its curve. d = 1 starboard, -1 port."""
    at = lambda t, v: Vector(H.at(t, v)) if d > 0 else PORT @ Vector(H.at(t, v))
    p, right = at(t, v), ((at(t + .04, v) - at(t - .04, v)) * d).normalized()
    n = right.cross(at(t, v + .06) - at(t, v - .06)).normalized()
    lift = max((at(t + a, v + b) - p).dot(n) for a in (-.036, 0, .036) for b in (-.06, 0, .06))
    return basis(p + n * (lift + .02), right, n)


def cabin(s, v, house, line_, dead):
    tag = 'x' if dead else str(v)
    m = T(-2.3, 0, Y)
    glass = burnt(1, 0) if dead else pane()
    if dead:
        s.warp = chain(crumple(.10, 1.1, 3))
    for a, w, off, wins in ((0, 2.6, .95, (-.6, .6)), (180, 2.6, .95, (-.6, .6)), (90, 1.9, 1.3, (-.45, .45)), (-90, 1.9, 1.3, (.45,))):
        q = m @ R('Z', a) @ T(-w / 2, -off, 0)
        s.put(strip([(0, 0), (0, 2.1)], [0, 1], w).at(q), house, 3, f'cab{tag}{"s" if a in (0, 180) else a}', 1.0 if not dead else .6)
        for x in wins:
            s.detail(box(w / 2 + x, -.012, 1.42, .62, .05, .62).at(q), house)
            s.detail(box(w / 2 + x, -.02, 1.42, .50, .05, .50).at(q), glass, lone=False)
        if a == -90:
            s.detail(box(w / 2 - .45, -.012, .85, .62, .03, 1.6).at(q), house)
            s.detail(box(w / 2 - .22, -.035, .85, .04, .04, .14).at(q), iron_())
    s.frame, keep = s.frame @ m, s.frame
    slab(s, .1, 0, 2.22, 3.1, 2.3, .12, wood((.30, .22, .15, 1), paint=hexa(0xd8d2bd), peel=.42, boards=.17, dusty=.15, dust=SALT) if not dead else line_, 'roof' + ('x' if dead else ''), 3, .6, (1, 2), rim=line_)
    s.frame, s.warp = keep, None
    if dead:
        return
    s.put(box(-.5, .45, 2.45, .7, .5, .45, skip='z').at(m), house, 2, 'locker', .5)
    s.put(tube([(-1.0, -.5, 2.2), (-1.0, -.5, 3.1), (-1.12, -.5, 3.3)], .09, s.seg(8, 4)).at(m), burnt(.8, .1), 2, 'funnel')
    s.put(lathe([(.10, 0), (.13, .03), (.13, .16), (0, .22)], s.seg(8, 4)).at(m, T(1.25, 0, 2.2)), steel(hexa(0xd8d2bd), rust=.2, wear=.3), 1, 'lamp')
    s.rail([m @ Vector(p) for p in ((-1.3, -1.0, 2.2), (.9, -1.0, 2.2))], steel(hexa(0xe9e6da), rust=.4, wear=.3), .32, gap=1.1, lods=1, kick=False)
    s.put(lathe([(.18, -.05), (.30, -.05), (.30, .05), (.18, .05)], s.seg(12, 5)).at(m, facing((.6, -.99, .75), (0, -1, 0))), steel(hexa(0xc2562e), rust=.1, wear=.2), 1, 'buoy')


def rig(s, v, metal, house, dead):
    spar = wood((.34, .24, .14, 1), dusty=.05, char=.9 if dead else 0)
    tag = 'x' if dead else ''
    top = (.4, 0, Y + 4.4) if not dead else (1.3, .5, Y + 1.9)
    s.put(tube([(.4, 0, Y - .1), top], [.10, .06 if not dead else .08], (12, 7, 5, 3)[s.lod + 1], 2 if s.lod < 1 else 1, caps=(False, s.lod < 1)), spar, 3, 'mast' + tag)
    boom = ((.4, 0, Y + 1.1), (3.4, -.2, Y + 3.1)) if not dead else ((1.0, .9, Y + .2), (4.0, .3, Y + .75))
    s.put(tube(boom, [.07, .05], (12, 6, 4, 3)[s.lod + 1], caps=(False, s.lod < 1)), spar, 3, 'mast' + tag)
    s.put(tube([(2.1, -.75, Y + .45), (2.1, .75, Y + .45)], .26, s.seg(9, 5)), rope() if not dead else metal, 2, 'reel' + tag)
    for y in (-.78, 0, .78):
        s.put(lathe([(0, -.03), (.36, -.03), (.36, .03), (0, .03)], s.seg(9, 5)).at(T(2.1, y, Y + .45), R('X', 90)), metal, 1, 'rim' + tag)
    s.put(box(2.1, 0, Y + .15, .8, 1.8, .32, skip='z'), metal, 2, 'winch' + tag)
    f = [(-5.0, -1.25, Y - .1), (-5.15, -1.15, Y + 2.0), (-5.15, 1.15, Y + 2.0), (-5.0, 1.25, Y - .1)]
    if dead:
        f = [(-5.0, -1.25, Y - .1), (-5.3, -1.1, Y + 1.2), (-5.7, .7, Y + .9), (-5.6, 1.5, Y + .1)]
    s.put(tube(f, .06, (12, 6, 4, 3)[s.lod + 1], caps=(False, False)), metal, 3, 'gallow' + tag)
    if dead:
        return
    dark = plain((.02, .02, .02, 1), .8)
    for p in ((6.0, 0, 3.1), (-6.0, 0, 2.75), (-1.2, -.95, 4.1), (-1.2, .95, 4.1)):
        s.put(tube([(.4, 0, Y + 4.2), p], .012 if s.lod < 1 else .018, 3, caps=(False, False)), dark, 2, 'stay')
    s.put(tube([(.42, 0, Y + 4.0), (3.35, -.2, Y + 3.15)], .012, 3, caps=(False, False)), dark, 1, 'stay')
    k_, n = ((20, 6), (9, 3), (6, 2), (4, 1))[s.lod + 1]
    s.put(sheet(lambda u, w: np.c_[4 + np.cos(TAU * u) * .95 * w, -np.sin(TAU * u) * .75 * w * -1, Y + .58 * (1 - w ** 2) + .05 * np.sin(TAU * u * 5 + w * 9)], k_, n, (1.9, 1.5), closed=True).back(), plain((.09, .20, .15, 1), .95, spread=.6, scale=24, bump=1, dusty=.1), 2, 'net', 1, 70)
    for i in range(6):
        c = (0xc2562e, 0xd8c84a, 0x9fb7bd)[(i + v) % 3]
        x, d = -.5 + (i // 2) * .52, 1 if i & 1 else -1
        s.put(box(x, d * 1.12, Y + .12 + .0 * i, .48, .36, .26, skip='z'), plain(hexa(c), .6, spread=.2, dusty=.2, dust=SALT), 1, f'crate{(i + v) % 3}', 1.2)
    e = [H.at(t, 1) for t in np.linspace(.70, .965, 4 if s.lod < 1 else 3)]
    white = steel(hexa(0xe9e6da), rust=.4, wear=.3, dust=SALT)
    s.rail([(p.x, p.y + .06, p.z) for p in e] + [(6.25, 0, e[-1].z + .02)] + [(p.x, -p.y - .06, p.z) for p in e[::-1]], white, .62, gap=1.6, kick=False)
    s.put(tube([(5.2, 0, 2.6), (5.2, 0, 3.05)], .10, s.seg(8, 4)), metal, 1, 'bitt')


def build(s):
    s.kind('trawler', end=2500, mid=38, far=150, res=1.0)
    for v in range(4):
        def fn(q, v=v):
            q.frame = R('Y', 0) if v != 3 else R('X', -8)
            boat(q, v)
        s.make(f'v{v}', fn)
    s.wrecks(3, range(4))
