"""Farm things on one shared sheet: tractor (v0 single cylinder on rubber, v1 row crop on steel wheels), implement (v0 plough, v1 harrow, v2 roller, v3 hay rake), cart (v0 empty, v1 hay, v2 broken down).
tools/blender.ps1 -Do ' -b --factory-startup -P art/props/civil/farm.py -- --sheet farm', then with --kind tractor|implement|cart to put a kind together; look.py shows it."""
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import auto as A  # noqa: E402
import car as C  # noqa: E402
import lib as L  # noqa: E402
from lib import R, T, box, cut, groove, hexc, lathe, line, mix, move, rounded, slab, ss, strut, sweep, tube  # noqa: E402

TURN = R('Z', 180)
rusted = lambda t: L.steel(t, 0x4a3a30, 1.05, .35, .7, .35, .25)
iron = lambda t: L.steel(t, 0x34312e, .7, .4, .7, .4, .35)
old = lambda long='x', tint=0x8f8371: lambda t: L.wood(t, tint, 'beam', 1.3, long, wear=.6, dust=.35, mud=.7, low=.45)
coat = lambda c, low=.7: lambda t: L.enamel(t, c, .62, .42, .55, .9, low, fade=.7)


def beam(m, p, q, w, h, paint, bev=.006, up=(0, 0, 1), over=0.0, **kw):
    kw.setdefault('role', 'rigid')
    return m.add(strut(p, q, w, h, bev, up, over), paint, low=strut(p, q, w, h, 0, up, over), **kw)


def rod(m, path, r, paint, n=8, low=3, **kw):
    kw.setdefault('role', 'rigid')
    return m.add(tube(path, r, n), paint, low=tube(path, r * 1.12, low, caps=False), **kw)


def spoked(m, places, r, w, spokes, paint, tyre=iron, felloe=.08, hub=.085, long=.15, n=16, thick=.045, lugs=0, mirror=True, keep=2, dens=.8, curve=None):
    """Wheel with real spokes around local Y, outside towards +Y; wood with an iron tyre, or iron with `lugs`."""
    ring = lambda k, a, b, y: lathe([(a, -y), (b, -y), (b, y), (a, y)], k, closed=True)
    arms = lambda k: L.join(*[strut((math.cos(a) * hub * .7, 0, math.sin(a) * hub * .7), (math.cos(a) * (r - felloe * .8), 0, math.sin(a) * (r - felloe * .8)), thick * (1 if k else 1.1), thick * .8, .008 if k else 0, (0, 1, 0)) for a in np.linspace(0, math.tau, spokes + 1)[:-1]])
    boss = [(0, -long), (hub * .75, -long), (hub, -long * .3), (hub, long * .3), (hub * .75, long), (hub * .5, long * 1.15), (0, long * 1.15)]
    cleats = lambda b: [strut((math.cos(a) * (r + .012), s * w * .24, math.sin(a) * (r + .012)), (math.cos(a) * (r + .05), s * w * .24, math.sin(a) * (r + .05)), w * .46, .03, b, (0, 1, 0)) for i, a in enumerate(np.linspace(0, math.tau, lugs + 1)[:-1]) for s in ((1, -1)[i % 2],)]
    low = L.join(ring(n, r - felloe, r, w / 2), arms(0), lathe([boss[i] for i in (0, 1, 4, 6)], 6), *cleats(0))
    host = m.add(ring(64, r - felloe, r - .004, w / 2), paint, low=low, at=places, mirror=mirror, keep=keep, dens=dens, role='rigid', angle=35, round='open')
    host.onto(L.join(arms(1), lathe(boss, 24)), paint, 35)
    host.onto(L.join(lathe([(r - .010, -w * .5), (r, -w * .5), (r, w * .5), (r - .010, w * .5)], 64, closed=True), lathe([(hub * 1.02, long * .5), (hub * .92, long * .75), (hub * .90, long * .5)], 24, closed=True), *(cleats(.004) if lugs else [])), tyre, 35)
    return host


def wheel_wood(t):
    ang, rad = np.arctan2(t.z, t.x), np.hypot(t.x, t.z)
    c, r, m, h = L.wood(t, 0x8f8371, 'beam', 1.2, 'y', wear=.6, dust=.3, mud=.0, low=0)
    c = mix(c, L.MUD, .55 * ss(.35, .65, t.n11 + .25 * ss(.3, .5, rad)))
    return c, r, m, h


def lug_tyre(r, w, n=17):
    def paint(t):
        rad, ang = np.hypot(t.x, t.z), np.arctan2(t.z, t.x)
        c, q, me, h = L.rubber(t, r, w, tread=False)
        v = t.y / (w / 2)
        z = (ang / math.tau * n + np.abs(v) * .75 + .5 * (v > 0)) % 1
        bar = ss(.30, .24, np.abs(z - .5)) * ss(.02, .06, np.abs(v)) * ss(r - .075, r - .05, rad)
        gap = ss(r - .075, r - .05, rad) * (1 - bar)
        soil = gap * ss(.25, .6, t.n11 + .15)
        return mix(c * (.7 + .5 * bar)[:, None], L.MUD, .8 * soil), q, me, h + .022 * bar
    return paint


def farm_wheel(m, places, r, w, rim, colour, n=18, paint=None, bolts=8, front=False):
    h, d = w / 2, r - rim
    prof = [(rim, -h * .7), (rim + .015, -h * .85), (rim + d * .45, -h), (r - .06, -h * .92), (r - .015, -h * .62), (r, 0), (r - .015, h * .62), (r - .06, h * .92), (rim + d * .45, h), (rim + .015, h * .85), (rim, h * .7)]
    dish = [(rim, h * .72), (rim - .02, h * .25), (rim * .55, h * .05), (rim * .42, h * .30), (rim * .22, h * .34), (rim * .18, h * .8), (0, h * .85)]
    low = lathe([(0, -h * .3), (rim, -h * .75), (rim + d * .45, -h), (r, -h * .55), (r, h * .55), (rim + d * .45, h), (rim, h * .72), (rim * .55, h * .05), (rim * .2, h * .5), (0, h * .7)], n)
    host = m.add(lathe(prof, 72, closed=True), paint or lug_tyre(r, w), low=low, at=places, mirror=True, keep=2, dens=.8, role='rigid', angle=35, round=True)

    def disc(t):
        c, q, me, hh = L.enamel(t, colour, .65, .45, 0, 0, 0, fade=.5)
        soil = np.clip(.6 * ss(.35, .62, t.n11) + .2 + .3 * ss(.3, .1, t.ao), 0, .85)
        return mix(c, L.MUD, soil), mix(q, .92, soil), me, hh
    host.onto(L.join(lathe([(rim + .014, -h * .8), (rim + .012, h * .84), (rim, h * .88), *dish], 72), *[lathe([(.014, h * .10), (.014, h * .42), (0, h * .44)], 6, 'y', (math.cos(a) * rim * .5, 0, math.sin(a) * rim * .5)) for a in np.linspace(0, math.tau, bolts + 1)[:-1]]), disc, 35)
    return host


def seat(m, x, z, colour):
    pan = L.k.modifier(L.outward(L.grid([[(x - .02 + (u - .5) * .38, (v - .5) * .46 * (1 - .25 * abs(u - .5)), z + .10 * abs(2 * v - 1) ** 2.2 + (.24 * max(0, .5 - u) ** 1.3 * 2)) for v in np.linspace(0, 1, 15)] for u in np.linspace(0, 1, 13)])), 'SOLIDIFY', thickness=.012, offset=-1)
    lo = L.k.modifier(L.outward(L.grid([[(x - .02 + (u - .5) * .38, (v - .5) * .46 * (1 - .25 * abs(u - .5)), z + .10 * abs(2 * v - 1) ** 2.2 + (.24 * max(0, .5 - u) ** 1.3 * 2)) for v in np.linspace(0, 1, 5)] for u in np.linspace(0, 1, 4)])), 'SOLIDIFY', thickness=.014, offset=-1)
    holes = lambda t: ss(.013, .010, np.hypot(((t.x / .06) % 1 - .5) * .06, ((t.y / .06) % 1 - .5) * .06)) * (np.abs(t.y) < .14)

    def paint(t):
        c, r, me, h = coat(colour)(t)
        k = holes(t)
        return mix(c, np.array([.02, .02, .02]), k), r, me, h - .004 * k
    m.add(pan, paint, low=lo, keep=1, dens=.8)
    m.add(sweep(L.curve([(x + .32, 0, z - .30), (x + .05, 0, z - .28), (x - .10, 0, z - .16), (x - .02, 0, z - .01)], .03), [(-.03, -.006), (.03, -.006), (.03, .006), (-.03, .006)], (0, 1, 0)), iron, low=sweep([(x + .32, 0, z - .30), (x, 0, z - .27), (x - .10, 0, z - .16), (x - .02, 0, z - .01)], [(-.03, -.006), (.03, -.006), (.03, .006), (-.03, .006)], (0, 1, 0)), keep=0, dens=.3)


def helm(m, p, q, r):
    """Steering wheel at q on a rod from p."""
    d = np.array(q, float) - np.array(p, float)
    d /= np.linalg.norm(d)
    u = np.cross(d, (0, 1, 0))
    ring = lambda n: [tuple(np.array(q) + r * (math.cos(a) * np.array((0, 1, 0)) + math.sin(a) * u)) for a in np.linspace(0, math.tau, n + 1)[:-1]]
    make = lambda n, k: L.join(tube(ring(n), .013, k, tuple(d), True), *[tube([q, ring(n)[i]], .009, k, tuple(d)) for i in (0, n // 3, 2 * n // 3)], tube([p, q], .016, k))
    m.add(make(24, 8), iron, low=make(9, 3), keep=0, dens=.45, role='rigid')


def bulldog(m):
    """Single-cylinder hot-bulb tractor."""
    col, rim = 0x4c5a55, 0x7c3226
    st = [(-.42, .62, .95, 1.17, .23, .26, 0, 4), (-.38, .58, .95, 1.22, .25, .285, 0, 4), (.30, .56, .95, 1.27, .26, .30, 0, 4), (.92, .56, .95, 1.27, .26, .30, 0, 4), (1.10, .58, .95, 1.25, .255, .295, 0, 3.6), (1.18, .62, .95, 1.21, .235, .27, 0, 3.4)]
    s = A.Skin(st, 5, 4, 12, thick=.012, caps=(True, True))
    ribs = lambda t: groove(((t.x / .045) % 1 - .5) * .045, .010) * ((t.x > .34) & (t.x < .86) & (t.z > .66) & (t.z < 1.08) & (np.abs(t.ny) > .5))
    gaps = lambda t: np.minimum.reduce([np.abs(t.x - .27), np.where(np.abs(t.ny) > .3, np.abs(t.z - 1.13), 9), np.where((t.x > .27) & (np.abs(t.ny) > .5), np.abs(np.maximum(np.abs(t.x - .60) - .29, np.abs(t.z - .87) - .24)), 9)])
    body = A.finish(m, s, lambda t: L.enamel(t, col, .62, .4, .55, .8, .8, np.maximum(groove(gaps(t), .005), ribs(t) * .9), fade=.7), C.lining(0x222222), share=1.6)
    body.onto(lathe([(.20, 0), (.20, .03), (.12, .045), (.06, .05), (.05, .09), (0, .095)], 32, 'x', (1.17, 0, .92)), iron, 40)
    drum = m.add(L.join(lathe([(.17, 0), (.18, .02), (.18, .20), (.15, .25), (.06, .27), (0, .27)], 32, 'x', (1.16, 0, .74)), *[lathe([(.018, .20), (.018, .285), (0, .29)], 6, 'x', (1.16, math.cos(a) * .12, .74 + math.sin(a) * .12)) for a in np.linspace(0, math.tau, 7)[:-1]]), rusted, low=lathe([(.18, 0), (.18, .20), (.06, .27), (0, .27)], 10, 'x', (1.16, 0, .74)), keep=1, dens=.7)
    drum.onto(tube([(1.42, 0, .74), (1.47, 0, .74), (1.48, 0, .80)], .014, 6), rusted)
    m.add(L.join(lathe([(.05, 1.22), (.055, 1.32), (.085, 1.40), (.10, 1.60), (.085, 1.80), (.055, 1.88), (.045, 1.93), (.045, 2.12), (.036, 2.12), (.036, 2.0)], 28, 'z', (.86, .10, 0))), rusted, low=lathe([(.055, 1.22), (.10, 1.44), (.10, 1.74), (.048, 1.90), (.048, 2.12), (0, 2.09)], 9, 'z', (.86, .10, 0)), keep=2, dens=.7, role='rigid')
    m.add(lathe([(.035, 1.24), (.035, 1.42), (.10, 1.43), (.11, 1.47), (.11, 1.56), (.07, 1.60), (0, 1.61)], 28, 'z', (.55, -.12, 0)), coat(col), low=lathe([(.035, 1.24), (.035, 1.42), (.11, 1.45), (.11, 1.57), (0, 1.61)], 9, 'z', (.55, -.12, 0)), keep=1, dens=.6, role='rigid')
    fly = lambda y, sgn: lathe([(.0, y), (.10, y), (.12, y + sgn * .02), (.25, y + sgn * .02), (.27, y), (.31, y), (.315, y + sgn * .01), (.315, y - sgn * .10), (0, y - sgn * .10)], 48, 'y', (.12, 0, .86))
    for y, sgn in ((.43, 1), (-.43, -1)):
        m.add(fly(y, sgn), coat(rim if sgn > 0 else 0x35383a), low=lathe([(0, y), (.12, y), (.25, y + sgn * .01), (.315, y), (.315, y - sgn * .10), (0, y - sgn * .10)], 14, 'y', (.12, 0, .86)), keep=1, dens=.7, role='rigid')
    m.add(L.join(box(-.72, 0, .72, .62, .44, .40, .06, 3), box(-.35, 0, .68, .3, .40, .34, .04, 2)), coat(0x3a3d3b), low=box(-.62, 0, .71, .84, .44, .40), keep=2, dens=.45, role='rigid')
    m.add(L.join(tube([(-.85, -.62, .66), (-.85, .62, .66)], .085, 18), *[lathe([(.17, -.02), (.17, .03), (.12, .06), (.085, .10)], 24, 'y', (-.85, y, .66)) for y in (.24,)]), coat(0x3a3d3b), low=tube([(-.85, -.62, .66), (-.85, .62, .66)], .09, 6), keep=1, dens=.3, role='rigid')
    m.add(sweep([(1.10, y, z) for y, z in ((-.62, .40), (-.4, .47), (0, .52), (.4, .47), (.62, .40))], [(-.035, -.05), (.035, -.05), (.035, .05), (-.035, .05)]), coat(0x3a3d3b), low=sweep([(1.10, y, z) for y, z in ((-.62, .40), (0, .52), (.62, .40))], [(-.035, -.05), (.035, -.05), (.035, .05), (-.035, .05)]), keep=1, dens=.3, role='rigid')
    farm_wheel(m, [T(-.85, .74, .70)], .70, .30, .40, rim)
    farm_wheel(m, [T(1.10, .62, .40)], .40, .17, .235, rim, 16, lambda t: L.rubber(t, .40, .17, 22, tread=True), 5)
    g = A.guard([(-.22, .98), (-.30, 1.22), (-.52, 1.43), (-.85, 1.505), (-1.16, 1.44), (-1.40, 1.24)], .30, .93, ((0, .012), (.03, .0), (.5, -.01), (.97, .0), (1, .03)), .2)
    A.add_guard(m, g, coat(col), C.under_paint)
    m.add(slab([(-.24, 1.0), (-.32, 1.22), (-.54, 1.42), (-.85, 1.49), (-1.15, 1.425), (-1.38, 1.235), (-1.30, 1.10), (-1.0, .98)], .295, .31, 'xz'), coat(col), low=slab([(-.24, 1.0), (-.54, 1.42), (-.85, 1.49), (-1.15, 1.425), (-1.38, 1.235), (-1.0, .98)], .295, .31, 'xz'), mirror=True, keep=1, dens=.4)
    beam(m, (-.95, 0, .60), (-.28, 0, .60), .62, .03, iron, keep=0, dens=.3)
    beam(m, (-1.20, 0, .52), (-1.52, 0, .46), .10, .05, iron, keep=1, dens=.4)
    seat(m, -.88, 1.20, col)
    helm(m, (-.30, .0, 1.02), (-.52, 0, 1.50), .21)
    A.lamp(m, 1.02, .37, 1.12, .085, 0x1b1c1d, .14, n=8)
    rod(m, [(-.42, -.20, .80), (-.46, -.20, 1.28)], .012, iron, keep=0, dens=.3)
    rod(m, [(-.36, .20, .80), (-.34, .20, 1.18)], .012, iron, keep=0, dens=.3)


def rowcrop(m):
    """Slim four-cylinder tractor of the thirties on lugged steel wheels."""
    col, rim = 0x7d3024, 0xa59a78
    st = [(-.22, 1.00, 1.13, 1.30, .16, .20, 0, 2.6), (-.18, .98, 1.13, 1.36, .19, .225, 0, 2.6), (.4, .98, 1.13, 1.39, .20, .235, 0, 2.5), (1.05, .98, 1.13, 1.38, .20, .235, 0, 2.5), (1.14, .98, 1.13, 1.37, .195, .23, 0, 2.6)]
    s = A.Skin(st, 4, 4, 14, thick=.012, caps=(True, True))
    body = A.finish(m, s, lambda t: L.enamel(t, col, .62, .4, .6, .3, -1, np.maximum(groove(np.abs(t.x - .62), .004), groove(np.where(np.abs(t.ny) > .3, np.abs(t.z - 1.13), 9), .004)), fade=.8), C.lining(0x222222), share=1.3)
    body.onto(L.join(*[lathe([(.045, 0), (.05, .02), (.035, .045), (0, .05)], 20, 'z', (x, 0, 1.38)) for x in (.05, .85)]), iron)
    core = m.add(box(1.22, 0, 1.0, .13, .48, .74, .03, 3), coat(col), low=box(1.22, 0, 1.0, .13, .48, .74), keep=2, dens=.9)
    core.onto(L.join(*[box(1.288, y, .97, .012, .012, .56) for y in np.linspace(-.19, .19, 14)], *[box(1.286, 0, z, .008, .40, .008) for z in np.linspace(.72, 1.22, 9)]), iron)
    core.onto(box(1.281, 0, .97, .006, .42, .58), lambda t: L.dark(t, 0x100f0e))
    core.onto(L.join(lathe([(.045, 0), (.05, .03), (.03, .05), (0, .055)], 20, 'z', (1.22, 0, 1.37)), box(1.29, 0, 1.31, .01, .30, .07, .003, 1)), iron)
    engine = m.add(L.join(box(.48, 0, .80, .92, .26, .36, .02, 2), box(.48, 0, .60, .98, .34, .16, .04, 2), *[box(.16 + .21 * i, .15, .86, .14, .06, .20, .02, 2) for i in range(4)], tube([(.12, -.18, .90), (.82, -.18, .90)], .045, 14), *[tube([(.16 + .21 * i, -.10, .90), (.16 + .21 * i, -.18, .90)], .03, 10) for i in range(4)], lathe([(.07, 0), (.075, .14), (.05, .17), (0, .17)], 20, 'z', (.75, .22, .70)), box(.30, .20, .72, .16, .10, .16, .02, 2)), iron,
                   low=L.join(box(.48, 0, .80, .92, .30, .36), box(.48, 0, .60, .98, .34, .14), tube([(.12, -.18, .90), (.82, -.18, .90)], .05, 5), lathe([(.075, 0), (.07, .16), (0, .17)], 6, 'z', (.75, .22, .70))), keep=2, dens=.7, role='rigid')
    m.add(L.join(box(-.45, 0, .74, .95, .34, .36, .05, 3), box(-.86, 0, .72, .34, .56, .44, .08, 3)), coat(col), low=L.join(box(-.42, 0, .74, .90, .34, .36), box(-.86, 0, .72, .34, .56, .44)), keep=2, dens=.5, role='rigid')
    m.add(tube([(-.85, -.70, .70), (-.85, .70, .70)], .075, 18), coat(col), low=tube([(-.85, -.70, .70), (-.85, .70, .70)], .08, 6), keep=1, dens=.3, role='rigid')
    m.add(L.join(tube(L.curve([(.45, -.18, .92), (.45, -.25, 1.05), (.45, -.25, 1.50), (.45, -.25, 1.98)], .05), .028, 12), tube([(.45, -.25, 1.22), (.45, -.25, 1.66)], .052, 16)), rusted, low=L.join(tube([(.45, -.18, .92), (.45, -.25, 1.05), (.45, -.25, 1.98)], .032, 5), tube([(.45, -.25, 1.22), (.45, -.25, 1.66)], .054, 6)), keep=2, dens=.5, role='rigid')
    m.add(L.join(tube([(.20, .25, .95), (.20, .27, 1.55)], .022, 10), lathe([(.06, 1.52), (.075, 1.56), (.075, 1.66), (.05, 1.70), (0, 1.71)], 20, 'z', (.20, .27, 0))), iron, low=L.join(tube([(.20, .25, .95), (.20, .27, 1.55)], .024, 4), lathe([(.075, 1.53), (.075, 1.66), (0, 1.71)], 7, 'z', (.20, .27, 0))), keep=1, dens=.4, role='rigid')
    steel = lambda t: L.enamel(t, rim, .8, .5, .3, .9, .9, fade=.4)
    spoked(m, [T(-.85, .76, .74)], .69, .25, 12, steel, rusted, .035, .10, .14, 20, .035, 20, dens=.7)
    spoked(m, [T(1.12, .56, .38)], .38, .11, 8, steel, rusted, .03, .07, .09, 14, .03, dens=.6)
    m.add(sweep([(1.12, y, z) for y, z in ((-.52, .38), (-.36, .52), (0, .56), (.36, .52), (.52, .38))], [(-.03, -.045), (.03, -.045), (.03, .045), (-.03, .045)]), coat(col), low=sweep([(1.12, y, z) for y, z in ((-.52, .38), (-.36, .52), (.36, .52), (.52, .38))], [(-.03, -.045), (.03, -.045), (.03, .045), (-.03, .045)]), keep=1, dens=.3, role='rigid')
    g = A.guard([(-.42, 1.30), (-.62, 1.47), (-.90, 1.52), (-1.18, 1.43), (-1.38, 1.22)], .56, .92, ((0, .012), (.03, .0), (.5, -.01), (.97, .0), (1, .03)), .2)
    A.add_guard(m, g, coat(col), C.under_paint)
    beam(m, (-1.0, 0, .56), (-.35, 0, .56), .66, .03, iron, keep=0, dens=.3)
    beam(m, (-1.0, 0, .46), (-1.52, 0, .42), .12, .04, iron, keep=1, dens=.4)
    seat(m, -1.02, 1.18, col)
    helm(m, (-.10, 0, 1.16), (-.62, 0, 1.36), .20)
    for y in (.13, -.13):
        rod(m, [(-.50, y, .86), (-.54, y, 1.22)], .011, iron, keep=0, dens=.3)


def share_blade(x, y, fine):
    """Mouldboard of a plough, twisted over its length."""
    nu, nv = (24, 14) if fine else (5, 3)
    P = [[(x + .34 - u * .74, y - .06 + (.02 + .34 * u ** 1.8) * (.35 + .75 * v), .015 + v * (.30 + .10 * math.sin(u * 2.2)) + .05 * u * u) for v in np.linspace(0, 1, nv + 1)] for u in np.linspace(0, 1, nu + 1)]
    g = L.grid(P)
    return L.k.modifier(g, 'SOLIDIFY', thickness=.012, offset=0)


def plough(m):
    red = coat(0x7a3326, .5)
    worn = lambda t: (lambda q, k: (mix(q[0], hexc(0x8f8a84), k), mix(q[1], .35, k), mix(q[2], .8, k), q[3]))(L.steel(t, 0x4a3a30, .9, .2, .8, .5, .3), ss(.45, .62, t.n4 + .15) * .75)
    m.add(sweep(L.curve([(1.28, 0, .42), (.95, 0, .52), (.3, 0, .60), (-.5, 0, .62), (-1.2, 0, .58)], .08), [(-.03, -.045), (.03, -.045), (.03, .045), (-.03, .045)]), red, low=sweep([(1.28, 0, .42), (.95, 0, .52), (.3, 0, .60), (-1.2, 0, .58)], [(-.03, -.045), (.03, -.045), (.03, .045), (-.03, .045)]), keep=2, dens=.6, role='rigid')
    for x, y in ((.05, .10), (-.62, -.16)):
        beam(m, (x + .05, 0, .60), (x + .10, y, .12), .05, .11, red, keep=2, dens=.5)
        m.add(share_blade(x, y, True), worn, low=share_blade(x, y, False), keep=2, dens=1.0, angle=50)
        m.add(slab([(x + .52, .0), (x + .20, .0), (x + .16, .12), (x + .30, .10)], y - .075, y - .05, 'xz'), worn, keep=1, dens=.5, low=slab([(x + .52, .0), (x + .20, .0), (x + .16, .12), (x + .30, .10)], y - .075, y - .05, 'xz'))
        beam(m, (x + .15, y - .06, .05), (x - .55, y - .06, .05), .02, .10, worn, keep=1, dens=.4)
    m.add(L.join(strut((.72, 0, .54), (.74, 0, .02), .012, .07, .003), ), worn, low=strut((.72, 0, .54), (.74, 0, .02), .014, .07), keep=1, dens=.4)
    for s in (1, -1):
        m.add(L.join(sweep(L.curve([(-.95, 0, .60), (-1.10, s * .10, .72), (-1.24, s * .22, .92), (-1.40, s * .27, .985)], .04), [(-.018, -.012), (.018, -.012), (.018, .012), (-.018, .012)]), tube([(-1.32, s * .255, .965), (-1.50, s * .29, 1.0)], .022, 10)), old(), low=sweep([(-.95, 0, .60), (-1.10, s * .10, .72), (-1.24, s * .22, .92), (-1.50, s * .29, 1.0)], [(-.018, -.014), (.018, -.014), (.018, .014), (-.018, .014)]), keep=2, dens=.6, role='rigid')
    beam(m, (-1.12, -.12, .74), (-1.12, .12, .74), .02, .03, iron, keep=0, dens=.4)
    spoked(m, [T(.62, .30, .28)], .28, .045, 7, rusted, rusted, .03, .05, .06, 14, .022, mirror=False, dens=.6)
    spoked(m, [T(.62, -.34, .20)], .20, .045, 6, rusted, rusted, .028, .045, .06, 12, .022, mirror=False, dens=.5)
    beam(m, (.62, .30, .28), (.62, .30, .72), .03, .03, iron, keep=1, dens=.4)
    beam(m, (.62, -.34, .20), (.62, -.34, .72), .03, .03, iron, keep=1, dens=.4)
    beam(m, (.62, -.38, .60), (.62, .34, .60), .04, .035, iron, keep=1, dens=.4)
    rod(m, [(1.28, 0, .42), (1.42, .03, .30), (1.50, .05, .12)], .014, iron, keep=0, dens=.4)


def harrow(m):
    red = coat(0x6b3a2a, .4)
    zig = lambda y0: [(-1.05 + .35 * i, y0 + (.07 if i % 2 else -.07), .24) for i in range(7)]
    flat = [(-.022, -.012), (.022, -.012), (.022, .012), (-.022, .012)]
    ys = [-.78, -.47, -.16, .16, .47, .78]
    m.add(sweep(zig(0), flat), red, low=sweep(zig(0), flat), at=[T(0, y, 0) for y in ys], keep=2, dens=.7, role='rigid')
    for x in (-.70, 0, .70):
        beam(m, (x, -.92, .262), (x, .92, .262), .045, .02, red, .003, keep=2, dens=.6)
    tooth = lambda b: strut((0, 0, .30), (-.03, 0, .0), .022, .022, b)
    m.add(tooth(.003), rusted, low=tube([(0, 0, .30), (-.03, 0, 0)], [.018, .010], 3, caps=False), at=[T(x, y + dy, 0) for y in ys for x, dy, _ in zig(0)], keep=1, dens=.8, role='rigid')
    beam(m, (1.18, -.70, .30), (1.18, .70, .30), .07, .07, old('y'), keep=2, dens=.6)
    for y in (-.62, 0, .62):
        rod(m, [(1.05, y, .25), (1.12, y, .30), (1.18, y, .345)], .010, iron, keep=0, dens=.4)
    rod(m, L.curve([(1.18, 0, .345), (1.26, 0, .34), (1.34, .02, .24), (1.38, .03, .05)], .05), .012, iron, 8, 3, keep=0, dens=.4)


def roller(m):
    def stone(t):
        q = L.photo('concrete', np.arctan2(t.z - .36, t.x) * .36, t.y, 1.4)
        c = q * (.72 + .35 * t.n4)[:, None]
        c = mix(c, hexc(0x5d6248), .45 * ss(.52, .7, t.n11) * ss(.2, .6, t.z))
        c, r = L.grime(t, c, .9, .4, .9, .55)
        return c, r, np.zeros(len(t)), .004 * (q.mean(1) - .4) - .010 * ss(.68, .74, t.chip + .2 * t.edge)
    m.add(lathe([(0, -.92), (.06, -.92), (.31, -.92), (.345, -.90), (.36, -.87), (.36, .87), (.345, .90), (.31, .92), (.06, .92), (0, .92)], 56, 'y', (0, 0, .36)), stone, low=lathe([(0, -.92), (.32, -.92), (.36, -.87), (.36, .87), (.32, .92), (0, .92)], 20, 'y', (0, 0, .36)), keep=2, dens=.7, role='rigid', angle=35)
    rod(m, [(0, -1.02, .36), (0, 1.02, .36)], .028, iron, 12, 5, keep=1, dens=.4)
    wood = old('x')
    for s in (1, -1):
        beam(m, (-.50, s * .99, .37), (.62, s * .99, .40), .075, .11, wood, keep=2, dens=.7)
        beam(m, (.50, s * .99, .42), (1.30, s * .24, .50), .07, .09, wood, keep=2, dens=.6)
    beam(m, (-.46, -1.05, .38), (-.46, 1.05, .38), .09, .09, old('y'), keep=2, dens=.6)
    beam(m, (.56, -1.08, .41), (.56, 1.08, .41), .09, .10, old('y'), keep=2, dens=.6)
    beam(m, (1.24, -.34, .505), (1.24, .34, .505), .06, .08, old('y'), keep=1, dens=.6)
    m.add(box(0, 0, 0, .16, .015, .16, .003, 1), iron, low=box(0, 0, 0, .16, .015, .16), at=[T(0, s * 1.032, .37) for s in (1, -1)], keep=0, dens=.5)


def rake(m):
    red = coat(0x6d3427, .6)
    spoked(m, [T(-.20, .93, .60)], .60, .055, 12, red, rusted, .035, .07, .09, 18, .022, dens=.6)
    beam(m, (-.20, -.93, .60), (-.20, .93, .60), .055, .055, red, keep=2, dens=.5)
    beam(m, (-.34, -.86, .74), (-.34, .86, .74), .05, .05, old('y'), keep=2, dens=.5)
    arc = L.curve([(-.34, 0, .76), (-.70, 0, .82), (-1.02, 0, .66), (-1.16, 0, .38), (-1.08, 0, .14), (-.92, 0, .03)], .06)
    m.add(tube(arc, .009, 6, (0, 1, 0)), rusted, low=tube([(-.34, 0, .76), (-.70, 0, .82), (-1.02, 0, .66), (-1.16, 0, .38), (-.92, 0, .03)], .012, 3, (0, 1, 0), caps=False), at=[T(0, y, 0) for y in np.linspace(-.80, .80, 17)], keep=2, dens=1.0, role='rigid')
    for s in (1, -1):
        beam(m, (-.30, s * .40, .70), (1.30, s * .22, .52), .055, .075, old('x'), keep=2, dens=.6)
    beam(m, (.95, -.30, .57), (.95, .30, .57), .06, .06, old('y'), keep=1, dens=.5)
    seat(m, .02, 1.02, 0x6d3427)
    rod(m, [(-.36, .22, .78), (-.18, .22, 1.18), (-.14, .22, 1.24)], .013, iron, keep=0, dens=.4)


def ladder_wagon(m):
    wood, plank = old('x'), lambda t: L.wood(t, 0x93866f, 'planks', 1.6, 'x', .20, 'y', wear=.6, dust=.5, mud=.3, low=.9)
    spoked(m, [T(-.95, .82, .55) @ R('X', -3)], .55, .07, 12, wheel_wood, iron, .085, .095, .17, 18, .045, dens=.8)
    spoked(m, [T(.95, .82, .46) @ R('X', -3)], .46, .07, 10, wheel_wood, iron, .08, .095, .17, 16, .045, dens=.8)
    for x, r in ((-.95, .55), (.95, .46)):
        beam(m, (x, -.74, r), (x, .74, r), .10, .12, old('y'), .012, keep=1, dens=.4)
        beam(m, (x, -.58, r + .13), (x, .58, r + .13), .10, .10 if r < .5 else .06, old('y'), .012, keep=1, dens=.4)
    beam(m, (-1.72, 0, .62), (1.35, 0, .56), .09, .11, wood, .010, keep=1, dens=.4)
    m.add(box(0, 0, .755, 3.4, 1.08, .045, .006, 2), plank, low=box(0, 0, .755, 3.4, 1.08, .045), keep=2, dens=.7, role='rigid')
    for y, z in ((.60, .84), (.72, 1.10), (.87, 1.40)):
        m.add(tube([(x, y + .008 * math.sin(x * 3), z + .012 * math.sin(x * 2.3 + z * 5)) for x in np.linspace(-1.80, 1.80, 19)], .034, 10), wood, low=tube([(-1.80, y, z), (0, y, z + .008), (1.80, y, z)], .038, 5), mirror=True, keep=2, dens=.7, role='rigid')
    m.add(strut((0, .57, .76), (0, .89, 1.45), .035, .05, .008), old('z'), low=strut((0, .57, .76), (0, .89, 1.45), .04, .05), at=[T(x, 0, 0) for x in np.linspace(-1.64, 1.64, 11)], mirror=True, keep=1, dens=.5, role='rigid')
    m.add(strut((0, .80, .60), (0, .93, 1.30), .05, .06, .008), old('z'), low=strut((0, .80, .60), (0, .93, 1.30), .05, .06), at=[T(x, 0, 0) for x in (-1.30, 1.36)], mirror=True, keep=1, dens=.4, role='rigid')
    beam(m, (-1.74, -.60, 1.08), (-1.74, .60, 1.08), .04, .05, old('y'), keep=1, dens=.4)
    return m.parts


def shafts(m):
    m.add(tube(L.curve([(1.10, .20, .60), (1.6, .25, .52), (2.4, .31, .32), (3.0, .30, .13)], .1), .036, 10), old('x'), low=tube([(1.10, .20, .60), (1.7, .26, .50), (3.0, .30, .13)], .040, 5), mirror=True, keep=2, dens=.5, role='rigid')
    beam(m, (1.42, -.36, .55), (1.42, .36, .55), .06, .07, old('y'), keep=1, dens=.4)


def hay(m):
    def load(nu, nv, rough):
        P = []
        for u in np.linspace(-1, 1, nu + 1):
            row = []
            for a in np.linspace(0, math.pi, nv + 1):
                w = 1 - .30 * abs(u) ** 5
                b = rough * (.045 * math.sin(u * 9 + a * 4) + .035 * math.sin(u * 17 - a * 7 + 1) + .010 * math.sin(u * 31 + a * 19))
                y, z = math.cos(a), math.sin(a) ** .62
                over = .10 * math.sin(math.pi * min(1, z * 1.1)) ** 2
                row.append((u * 1.86, y * ((.80 + over) * w + b), .82 + z * (1.14 * w + b) + .05 * math.sin(u * 5)))
            P.append(row)
        g = L.grid(P, caps=True)
        return L.outward(g)

    def straw(t):
        flat = np.abs(t.nz) > .6
        q = L.photo('hay', np.where(np.abs(t.nx) > .7, t.y, t.x), np.where(flat, t.y, t.z), 1.5)
        c = q * (.78 + .42 * t.n4)[:, None] * (.62 + .38 * ss(.1, .7, t.ao))[:, None]
        c = mix(c, c * hexc(0xb7ab92) * 1.5, .5 * ss(.2, .9, t.nz))
        return c, np.full(len(t), .95), np.zeros(len(t)), .035 * (q.mean(1) - .45) + .012 * (t.n36 - .5)
    m.add(load(90, 60, 1), straw, low=load(20, 12, 1), keep=2, dens=.55, role='soft', angle=80)
    beam(m, (-1.95, .02, 2.00), (1.95, .02, 1.98), .09, .09, old('x'), .02, keep=2, dens=.5)
    for x, s in ((-1.86, 1), (1.86, -1)):
        rod(m, [(x, .02, 2.0), (x * .97, s * .22, 1.4), (x * .95, s * .3, .80)], .012, lambda t: L.cloth(t, 0x9a8c6c, 0, .3, .4), keep=0, dens=.3)


def broken(sheet, m):
    """One fore wheel lies beside the cart, which rests on that axle end."""
    wheel = [i for i, (_, p) in enumerate(sheet.parts) if p in m.parts and p.role == 'rigid' and abs(p.at[0].translation.x - .95) < 1e-3 and abs(p.at[0].translation.z - .46) < 1e-3][0]

    def fn(a, roles):
        off = (a.pid == wheel) & (a.p.mean(1)[:, 1] < 0)
        put = lambda q, w: q.at(w)
        fallen = put(a.pick(off), T(1.28, -1.42, .075) @ R('X', 86) @ R('Z', 25) @ T(-.95, .82, -.46))
        lean = T(.95, -.80, .06) @ R('X', 14.5) @ R('Y', 5.0) @ T(-.95, .80, -.37)
        rest = put(a.pick(~off), lean)
        low = rest.p[..., 2].min()
        rest.p[..., 2] -= min(low, 0)
        return L.cat([rest, fallen])
    return fn


def flat(v, top):
    def height(x, y):
        return top * (.72 + .16 * np.sin(x * 4.3 + v) + .10 * np.sin(x * 9.1 + y * 6 + v * 2) + .12 * np.sin(y * 7 + v))
    return height


KINDS = {'tractor': ([bulldog, rowcrop], 800, .42), 'implement': ([plough, harrow, roller, rake], 450, .26), 'cart': ([ladder_wagon, hay], 700, .26)}


def build():
    tr, im = [L.Model(f'tractor{i}') for i in range(2)], [L.Model(f'implement{i}') for i in range(4)]
    for m, make in zip(tr + im, KINDS['tractor'][0] + KINDS['implement'][0]):
        make(m)
    c0, c1 = L.Model('cart0'), L.Model('cart1')
    base = list(ladder_wagon(c0))
    c1.parts += base
    shafts(c0)
    hay(c1)
    return tr + im + [c0, c1]


def main():
    L.k.reset()
    kind = L.flag('--kind')
    if kind:
        L.merge(kind, KINDS[kind][1], share=['farm'])
        return
    sheet = L.baked('farm', 'farm', build, ao_reach=.6)
    tr, im, (c0, c1) = sheet.models[:2], sheet.models[2:6], sheet.models[6:]
    for kind, group in (('tractor', tr), ('implement', im), ('cart', [c0, c1])):
        out, top = [], KINDS[kind][2]
        for i, m in enumerate(group):
            out += [rename(o, f'v{i}_lod{j}') for j, o in enumerate(sheet.levels(m))] + L.crushed(sheet, m, flat(i, top), i, .16, f'v{i}x', floor=.2, wheel=top)
        if kind == 'cart':
            out += L.changed(sheet, c0, 'v2', broken(sheet, c0), 9) + L.crushed(sheet, c0, flat(2, top), 2, .16, 'v2x', floor=.2, wheel=top)
        L.write_raw(kind, 'civil', out)


def rename(o, name):
    o.name = o.data.name = name
    return o


if __name__ == '__main__':
    main()
