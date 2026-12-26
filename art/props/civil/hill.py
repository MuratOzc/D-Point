"""Mountain things on one shared sheet: loco (small tank engine with a snow plough), orecart (v0 empty with snow, v1 loaded, v2 tipped over), sledge (v0 empty, v1 logs, v2 sacks), trestle of the ropeway.
tools/blender.ps1 -Do ' -b --factory-startup -P art/props/civil/hill.py -- --sheet hill', then with --kind loco|orecart|sledge|trestle to put a kind together; look.py shows it."""
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import auto as A  # noqa: E402
import lib as L  # noqa: E402
import rail as W  # noqa: E402
from farm import beam, iron, old, rod, rusted, spoked  # noqa: E402
from lib import R, S, T, box, cut, groove, hexc, lathe, line, mix, move, rounded, slab, ss, strut, sweep, tube  # noqa: E402

BLACK, GREEN, RED, BRASS = 0x232527, 0x33493b, 0x7e2a21, 0xa3853f
BOTH = [T(), L.MIRROR]
black = lambda t: L.enamel(t, BLACK, .5, .42, .5, .6, .9, fade=.4)
red = lambda t: L.enamel(t, RED, .55, .4, .4, .8, 1.0, fade=.4)
gold = lambda t: (lambda c: (c[0], c[1], c[2] * .9, c[3]))(L.steel(t, 0x9a7c3c, .12, .25, 0, 0, .9))


def snow(t):
    c = np.broadcast_to(hexc(0xdfe6ec), (len(t), 3)) * (.90 + .10 * t.n4 + .05 * t.n36)[:, None]
    c = mix(c, hexc(0xa9b9c9), .5 * ss(.55, .1, t.ao))
    dirt = ss(.68, .80, t.n11 * .6 + t.chip * .45)
    return mix(c, hexc(0x6d6253), .35 * dirt), .72 + .15 * t.n36, np.zeros(len(t)), .010 * (t.n11 - .5) + .003 * (t.n120 - .5)


def drift(m, x, y, z, sx, sy, high, seed=0, n=(5, 4), keep=2, dens=.35, at=None):
    """Snow lying on a flat top, thin at the rim."""
    def top(nx, ny):
        P = []
        for u in np.linspace(-1, 1, nx + 1):
            P.append([(x + sx / 2 * u * (1 + .02 * math.sin(v * 9 + seed)), y + sy / 2 * v * (1 + .03 * math.sin(u * 7 + seed)), z + high * ((1 - abs(u) ** 5) * (1 - abs(v) ** 5)) ** .5 * (.75 + .25 * math.sin(u * 3 + v * 2 + seed)) - .02) for v in np.linspace(-1, 1, ny + 1)])
        g = L.grid(P)
        if sum(f.normal.z * f.area for f in g.data.polygons) < 0:
            L.flip(g)
        return g
    return m.add(top(36, 30), snow, low=top(*n), at=at, keep=keep, dens=dens, role='soft', angle=80)


AXLES, RAD, AXLE_Z = (1.55, .15, -1.25), .55, .738


def driving(m):
    """Coupled wheels with counterweights, rods, cylinders and the frame between them."""
    r = RAD
    tyre = [(r - .07, -.066), (r + .028, -.066), (r + .028, -.036), (r, -.028), (r - .008, .066), (r - .07, .066)]
    arm = lambda b, n: L.join(*[strut((math.cos(a) * .09, 0, math.sin(a) * .09), (math.cos(a) * (r - .06), 0, math.sin(a) * (r - .06)), .055, .045, b, (0, 1, 0)) for a in np.linspace(0, math.tau, n + 1)[:-1]])
    weight = [(math.cos(a) * (r - .06), math.sin(a) * (r - .06)) for a in np.linspace(math.pi * .72, math.pi * 1.28, 9)] + [(-.24, -.26), (-.20, 0), (-.24, .26)]
    boss = [(0, -.08), (.13, -.08), (.13, .075), (.075, .08), (.075, .12), (0, .125)]
    crank = lathe([(.085, -.05), (.085, .085), (.045, .09), (.045, .16), (0, .165)], 20, 'y', (.24, 0, 0))

    def paint(t):
        rad = np.hypot(t.x, t.z)
        c, q, me, h = red(t)
        s, sq, sm, _ = W.disc_wheel(r)(t)
        rim = ss(r - .062, r - .056, rad)
        soil = .55 * ss(.4, .7, t.n11)
        c, q = mix(c, L.MUD * .6, soil), mix(q, .9, soil)
        return mix(c, s, rim), mix(q, sq, rim), mix(me, sm, rim), h
    low = L.join(lathe([tyre[i] for i in (0, 1, 3, 5)], 18, closed=True), arm(0, 10), slab(weight[::2], -.03, .035, 'xz'), lathe([boss[i] for i in (0, 1, 2, 5)], 7), lathe([(.075, -.04), (.05, .16), (0, .165)], 6, 'y', (.24, 0, 0)))
    host = m.add(lathe(tyre, 64, closed=True), paint, low=low, at=[q @ T(x, .72, AXLE_Z) @ R('Y', 25) for q in BOTH for x in AXLES], keep=2, dens=.8, role='rigid', angle=35, round='open')
    host.onto(L.join(arm(.008, 10), slab(weight, -.03, .04, 'xz', .006, 1), lathe(boss, 28), crank), paint, 35)
    a = math.radians(-25)
    pin = lambda x: (x + .24 * math.cos(a), .845, AXLE_Z + .24 * math.sin(a))
    bright = lambda t: L.steel(t, 0x8b8882, .35, .25, .3, .5, .75)
    knob = lambda x, n, b: lathe([(.075, -.03), (.075, .03), (0, .034)], n, 'y', pin(x))
    m.add(L.join(strut(pin(AXLES[0]), pin(AXLES[2]), .045, .085, .006), *[knob(x, 18, 0) for x in AXLES]), bright, low=L.join(strut(pin(AXLES[0]), pin(AXLES[2]), .045, .085), *[knob(x, 6, 0) for x in AXLES]), mirror=True, keep=2, dens=.8, role='rigid')
    q = pin(AXLES[1])
    head = (1.98, .95, .80)
    m.add(L.join(strut((q[0], .92, q[2]), head, .04, .09, .006), lathe([(.085, -.03), (.085, .03), (0, .034)], 18, 'y', (q[0], .92, q[2]))), bright, low=strut((q[0] - .06, .92, q[2]), head, .04, .10), mirror=True, keep=1, dens=.8, role='rigid')
    m.add(L.join(box(1.98, .95, .80, .22, .10, .26, .012, 2), tube([(1.98, .95, .80), (2.30, .95, .80)], .026, 10), box(2.02, .95, .945, .75, .07, .035, .005, 1), box(2.02, .95, .655, .75, .07, .035, .005, 1)), bright, low=L.join(box(1.98, .95, .80, .22, .10, .24), box(2.02, .95, .945, .75, .07, .035), box(2.02, .95, .655, .75, .07, .035), tube([(1.98, .95, .80), (2.30, .95, .80)], .03, 3, caps=False)), mirror=True, keep=1, dens=.6, role='rigid')
    cyl = m.add(L.join(lathe([(0, 2.28), (.12, 2.28), (.24, 2.32), (.27, 2.34), (.27, 2.40), (.245, 2.42), (.245, 2.94), (.27, 2.96), (.27, 3.02), (.20, 3.06), (0, 3.08)], 36, 'x', (0, .95, .80)), box(2.68, .88, 1.10, .62, .30, .26, .02, 2)), black, low=L.join(lathe([(0, 2.28), (.26, 2.34), (.26, 3.02), (0, 3.08)], 12, 'x', (0, .95, .80)), box(2.68, .88, 1.10, .62, .30, .26)), mirror=True, keep=2, dens=.7, role='rigid')
    cyl.onto(L.join(*[lathe([(.016, 3.01), (.016, 3.045), (0, 3.05)], 6, 'x', (0, .95 + math.cos(b) * .225, .80 + math.sin(b) * .225)) for b in np.linspace(0, math.tau, 13)[:-1]]), iron)
    m.add(box(-.15, .56, .98, 7.6, .05, .44, .006, 1), red, low=box(-.15, .56, .98, 7.6, .05, .44), mirror=True, keep=1, dens=.35, role='rigid')
    small = lathe([(0, -.06), (.428, -.062), (.40, .066), (.33, .025), (0, .08)], 14)
    m.add(lathe([(0, -.075), (.2, -.075), (.32, -.03), (.35, -.066), (.428, -.066), (.428, -.04), (.40, -.028), (.392, .066), (.34, .066), (.31, .02), (.12, .045), (.10, .08), (0, .085)], 44), W.disc_wheel(.40), low=small, at=[q @ T(-2.95, .72, .588) for q in BOTH], keep=1, dens=.6, role='rigid', round=True)
    m.add(tube([(0, -.7, 0), (0, .7, 0)], .07, 12), iron, low=tube([(0, -.7, 0), (0, .7, 0)], .075, 5, caps=False), at=[T(x, 0, AXLE_Z) for x in AXLES], keep=0, dens=.12, role='rigid')
    m.add(L.join(box(.85, .74, .62, .05, .10, .42, .01, 1), box(-.55, .74, .62, .05, .10, .42, .01, 1), box(.15, .74, .42, 1.4, .05, .05)), iron, low=L.join(box(.85, .74, .62, .05, .10, .42), box(-.55, .74, .62, .05, .10, .42)), mirror=True, keep=0, dens=.3, role='rigid')


def boiler(m):
    z, r = 1.98, .66

    def shell(t):
        bands = np.minimum.reduce([np.abs(t.x - q) for q in (-.30, .55, 1.40, 2.25)])
        c, q, me, h = L.enamel(t, BLACK, .45, .35, .5, 0, 0, groove(np.where(t.x > 2.47, 9, np.abs(bands - .028)), .004), fade=.4)
        hot = ss(2.40, 2.62, t.x)
        c = mix(c, hexc(0x3a302b) * (.7 + .5 * t.n4)[:, None], .7 * hot)
        riv = ss(.012, .008, np.hypot(np.minimum(np.abs(t.x - 2.52), np.abs(t.x - 3.26)), ((np.arctan2(t.y, t.z - z) / math.tau * 40) % 1 - .5) * math.tau * .69 / 40))
        return c, mix(q, .8, hot), me, h + .005 * riv + .004 * (bands < .028)
    m.add(lathe([(0, -1.2), (r, -1.2), (r, 2.46), (r + .03, 2.48), (r + .03, 3.30), (r - .02, 3.34), (0, 3.34)], 64, 'x', (0, 0, z)), shell, low=lathe([(0, -1.2), (r, -1.2), (r + .02, 2.47), (r + .03, 3.31), (0, 3.34)], 18, 'x', (0, 0, z)), keep=2, dens=.7, role='shell', angle=40)
    door = m.add(lathe([(.55, 0), (.55, .03), (.40, .09), (.20, .125), (0, .135)], 48, 'x', (3.33, 0, z)), lambda t: L.enamel(t, 0x2a2624, .8, .55, .4, 0, 0, fade=.4), low=lathe([(.55, 0), (.55, .03), (.30, .11), (0, .135)], 14, 'x', (3.33, 0, z)), keep=2, dens=.9)
    door.onto(L.join(lathe([(.05, .12), (.05, .17), (.03, .20), (0, .20)], 16, 'x', (3.33, 0, z)), strut((3.50, 0, z), (3.50, .10, z - .20), .025, .03, .005), *[strut((3.37, .56, z + q), (3.45, -.05, z + q), .05, .02, .005) for q in (-.22, .22)], *[lathe([(.02, 0), (.02, .03), (0, .034)], 6, 'x', (3.345, math.cos(a) * .60, z + math.sin(a) * .60)) for a in np.linspace(0, math.tau, 15)[:-1]]), iron)
    m.add(box(2.90, 0, 1.28, .86, .96, .34, .05, 3), black, low=box(2.90, 0, 1.28, .86, .96, .34), keep=1, dens=.4, role='rigid')
    stack = [(.34, 2.56), (.27, 2.64), (.20, 2.74), (.185, 2.80), (.175, 3.24), (.185, 3.30), (.25, 3.42), (.265, 3.46), (.265, 3.50), (.235, 3.51), (.17, 3.30), (.15, 2.9), (0, 2.9)]
    sooty = lambda t: (lambda c: (mix(c[0], np.array([.02, .02, .02]), .8 * ss(3.2, 3.5, t.z)), c[1], c[2], c[3]))(black(t))
    m.add(lathe(stack, 40, 'z', (2.90, 0, 0)), sooty, low=lathe([(.34, 2.54), (.19, 2.78), (.18, 3.27), (.265, 3.46), (.235, 3.51), (.15, 3.2), (0, 3.2)], 12, 'z', (2.90, 0, 0)), keep=2, dens=.8, role='rigid', angle=50)
    dome = [(.40, 2.56), (.33, 2.62), (.30, 2.68), (.30, 2.86), (.27, 2.95), (.18, 3.02), (.06, 3.05), (0, 3.05)]
    m.add(lathe(dome, 40, 'z', (1.15, 0, 0)), gold, low=lathe([(.40, 2.54), (.31, 2.66), (.30, 2.86), (.17, 3.02), (0, 3.05)], 12, 'z', (1.15, 0, 0)), keep=2, dens=.8, role='rigid', angle=60)
    m.add(L.join(lathe([(.22, 2.58), (.20, 2.64), (.20, 2.80), (.15, 2.86), (0, 2.88)], 28, 'z', (2.0, 0, 0)), tube([(2.0, .18, 2.62), (2.05, .60, 2.36), (2.0, .72, 1.9)], .02, 8), tube([(2.0, -.18, 2.62), (2.05, -.60, 2.36), (2.0, -.72, 1.9)], .02, 8)), black, low=L.join(lathe([(.22, 2.56), (.20, 2.80), (0, 2.88)], 10, 'z', (2.0, 0, 0)), *[tube([(2.0, s * .18, 2.62), (2.05, s * .60, 2.36), (2.0, s * .72, 1.9)], .024, 3, caps=False) for s in (1, -1)]), keep=1, dens=.6, role='rigid', angle=60)
    m.add(L.join(*[lathe([(.05, 2.60), (.05, 2.80), (.07, 2.82), (.07, 2.86), (.03, 2.90), (0, 2.90)], 18, 'z', (.05, s * .09, 0)) for s in (1, -1)], tube([(-.55, .20, 2.60), (-.55, .20, 2.88)], .022, 10), lathe([(.04, 2.86), (.045, 2.98), (0, 3.02)], 12, 'z', (-.55, .20, 0))), gold, low=L.join(*[lathe([(.05, 2.60), (.07, 2.84), (0, 2.90)], 6, 'z', (.05, s * .09, 0)) for s in (1, -1)], lathe([(.03, 2.60), (.045, 2.96), (0, 3.02)], 5, 'z', (-.55, .20, 0))), keep=0, dens=.8, role='rigid')
    hand = [(3.25, .50, 2.52), (3.05, .56, 2.50), (1.9, .58, 2.50), (1.88, .56, 2.42)]
    m.add(tube(hand, .014, 8), lambda t: L.steel(t, 0x8b8882, .3, .2, 0, 0, .75), low=tube(hand[1:3], .016, 3, caps=False), mirror=True, keep=0, dens=.4, role='rigid')


def tanks(m):
    lined = lambda x0, x1, z0, z1, e=.10: lambda t: np.abs(np.maximum(np.abs(t.x - (x0 + x1) / 2) - (x1 - x0) / 2 + e, np.abs(t.z - (z0 + z1) / 2) - (z1 - z0) / 2 + e))

    def coat(x0, x1, z0, z1):
        d = lined(x0, x1, z0, z1)
        edge = lined(x0, x1, z0, z1, .03)

        def paint(t):
            side = np.abs(t.ny) > .6
            gold_ = (groove(d(t), .006) + .6 * groove(d(t) - .022, .003)) * side
            u = ((np.where(np.abs(np.abs(t.x - (x0 + x1) / 2) - (x1 - x0) / 2 + .03) < .012, t.z, t.x) / .055) % 1 - .5) * .055
            riv = ss(.010, .006, np.hypot(u, edge(t))) * side
            c, r, me, h = L.enamel(t, GREEN, .5, .32, .45, .2, 1.6, fade=.45)
            return mix(c, hexc(0xb89a4e), np.clip(gold_, 0, 1) * .85 * ss(.70, .55, t.chip)), r, me, h + .004 * riv
        return paint
    m.add(box(.46, 1.0, 1.745, 2.86, .56, .97, .03, 3), coat(-.97, 1.89, 1.26, 2.23), low=box(.46, 1.0, 1.745, 2.86, .56, .97, .02, 1), mirror=True, keep=2, dens=.9)
    m.add(L.join(lathe([(.13, 2.23), (.13, 2.29), (.15, 2.30), (.15, 2.33), (0, 2.35)], 24, 'z', (1.5, 1.0, 0)), box(1.34, 1.0, 2.32, .10, .05, .03)), black, low=lathe([(.13, 2.23), (.15, 2.32), (0, 2.35)], 8, 'z', (1.5, 1.0, 0)), mirror=True, keep=0, dens=.7)
    m.add(box(.35, 1.03, 1.235, 6.7, .52, .05, .008, 1), black, low=box(.35, 1.03, 1.235, 6.7, .52, .05), mirror=True, keep=2, dens=.3, role='rigid')
    m.add(L.join(*[box(x, 1.12, z, .34, .22, .025, .005, 1) for x, z in ((-2.72, .95), (-2.72, .60))], *[box(-2.72 + s * .17, 1.12, .92, .02, .20, .66, .004, 1) for s in (1, -1)]), black, low=L.join(*[box(x, 1.12, z, .34, .22, .03) for x, z in ((-2.72, .95), (-2.72, .60))], *[box(-2.72 + s * .17, 1.12, .92, .02, .20, .66) for s in (1, -1)]), mirror=True, keep=1, dens=.4, role='rigid')
    def plate(t):
        c, r, me, h = L.enamel(t, 0x6a1f19, .3, .4, .3, 0, 0, fade=.2)
        k = np.maximum(A.write(t.x, t.z, '98 412', 0, 0, .17), groove(np.maximum(np.abs(t.x) - .34, np.abs(t.z) - .13) + .014, .006)) * (np.abs(t.ny) > .5)
        g, q, gm, _ = gold(t)
        return mix(c, g, k), mix(r, q, k), mix(me, gm, k), h + .004 * k
    m.add(box(0, 0, 0, .68, .016, .26, .005, 1), plate, low=box(0, 0, 0, .68, .016, .26), at=[T(-1.76, -1.292, 1.80), T(-1.76, 1.292, 1.80) @ R('Z', 180)], keep=1, dens=1.4)
    return coat


def cab(m, coat):
    x0, x1, zb, zt = -3.02, -1.0, 1.26, 3.06
    wall = lambda t: L.wood(t, 0x7f7258, 'planks', 1.6, 'z', .11, 'x', paint=0x8f8a70, wear=.4, dust=.3, mud=0, low=0)
    solid = lambda s, z: not ((-2.30 < s < -1.22 and 2.22 < z < 2.84) or (-2.88 < s < -2.42 and z > 1.42 and z < 2.90))
    out, inn = L.cells([x0, -2.88, -2.42, -2.30, -1.22, x1], [zb, 1.42, 2.22, 2.84, 2.90, zt], solid, 1.28, 1.235)
    side = m.add(out, coat(-2.40, x1, zb, 2.22), at=BOTH, keep=2, dens=.9)
    m.add(inn, wall, at=BOTH, keep=1, dens=.2)
    side.onto(L.join(*[box(x, 1.29, 2.53, .05, .02, .66, .004, 1) for x in (-2.32, -1.20)], box(-1.76, 1.30, 2.205, 1.16, .05, .035, .006, 1), box(-1.76, 1.29, 2.855, 1.16, .02, .03, .004, 1)), lambda t: L.wood(t, 0x5f3d28, 'planks', 1.5, 'x', dust=.3, mud=0, low=0))
    m.add(L.join(*[tube([(x, 1.30, 1.50), (x, 1.335, 1.54), (x, 1.335, 2.66), (x, 1.30, 2.70)], .014, 8) for x in (-2.90, -2.40)]), lambda t: L.steel(t, 0x8b8882, .3, .2, 0, 0, .75), low=L.join(*[tube([(x, 1.325, 1.50), (x, 1.325, 2.70)], .017, 3, caps=False) for x in (-2.90, -2.40)]), at=BOTH, keep=0, dens=.4, role='rigid')
    for x, turn, flat in ((x1, -90, 1), (x0, 90, 0)):
        hole = lambda s, z: .62 < abs(s) < 1.08 and 2.36 < z < 2.84
        o, i = L.cells([-1.28, -1.08, -.62, .62, 1.08, 1.28], [zb, 2.36, 2.84, zt], lambda s, z: not hole(s, z), 0, -.045)
        place = T(x, 0, 0) @ R('Z', turn)
        w = m.add(move(o, place), coat(-9, 9, -9, 9), keep=2, dens=.5)
        m.add(move(i, place), wall, keep=1, dens=.12)
        w.onto(move(L.join(*[box(s * .85, .01, z, .52, .03, .035, .005, 1) for s in (1, -1) for z in (2.35, 2.85)], *[box(s * (.85 + e * .245), .01, 2.60, .035, .03, .52, .005, 1) for s in (1, -1) for e in (1, -1)]), place), gold)
        m.add(move(L.join(*[facing(L.grid([[(s * .85 + a, -.02, z) for z in (2.36, 2.84)] for a in (-.23, .23)])) for s in (1, -1)]), place), L.pane, keep=1, dens=.03, role='glass', glass=True)
        arch = [(-1.28, zt - .002), (1.28, zt - .002), (.95, zt + .17), (.5, zt + .27), (0, zt + .30), (-.5, zt + .27), (-.95, zt + .17)]
        m.add(slab(arch, x - .045 * flat, x + .045 * (1 - flat), 'yz'), coat(-9, 9, -9, 9), low=slab(arch, x - .045 * flat, x + .045 * (1 - flat), 'yz'), keep=2, dens=.3)

    def roof(nx, ny):
        g = L.outward(L.grid([[(x, y, zt + .33 - .33 * (abs(y) / 1.33) ** 2.2) for y in np.linspace(-1.42, 1.42, ny + 1)] for x in np.linspace(x0 - .42, x1 + .16, nx + 1)]))
        if sum(f.normal.z * f.area for f in g.data.polygons) < 0:
            L.flip(g)
        return L.k.modifier(g, 'SOLIDIFY', thickness=.03, offset=-1)
    m.add(roof(16, 40), black, low=roof(1, 8), keep=2, dens=.5, angle=60)
    m.add(snow_roof(x0 - .40, x1 + .10, zt + .34, 30, 40), snow, low=snow_roof(x0 - .40, x1 + .10, zt + .34, 3, 7), keep=2, dens=.4, role='soft', angle=80)
    m.add(slab([(x0, -1.25), (x1, -1.25), (x1, 1.25), (x0, 1.25)], 1.26, 1.30, 'xy'), lambda t: L.wood(t, 0x6b5c4b, 'planks', 1.6, 'x', .14, 'y', dust=.5, mud=0, low=0), low=slab([(x0, -1.25), (x1, -1.25), (x1, 1.25), (x0, 1.25)], 1.26, 1.30, 'xy'), keep=0, dens=.12, role='rigid')
    back = m.add(lathe([(.62, 0), (.62, -.10), (0, -.10)], 32, 'x', (-1.06, 0, 1.98)), black, low=lathe([(.62, 0), (.62, -.10), (0, -.10)], 10, 'x', (-1.06, 0, 1.98)), keep=0, dens=.7)
    back.onto(L.join(*[lathe([(q, -.10), (q, -.14), (0, -.14)], 20, 'x', (-1.06, y, z)) for y, z, q in ((.25, 2.40, .09), (-.05, 2.44, .07), (-.30, 2.36, .06))], lathe([(.20, -.10), (.20, -.13), (0, -.13)], 24, 'x', (-1.06, 0, 1.62)), *[tube([(-1.17, s * .16, 1.92), (-1.17, s * .16, 2.22)], .014, 8) for s in (1, -1)], tube([(-1.17, -.35, 2.12), (-1.25, .35, 2.20)], .018, 8)), gold)
    m.add(box(-3.54, 0, 1.80, 1.02, 2.30, 1.08, .03, 2), coat(-4.05, -3.03, 1.26, 2.34), low=box(-3.54, 0, 1.80, 1.02, 2.30, 1.08), keep=2, dens=.7)
    rim = [(-4.02, -1.12, 2.40), (-3.05, -1.12, 2.40), (-3.05, 1.12, 2.40), (-4.02, 1.12, 2.40)]
    m.add(L.join(*[strut(rim[i], rim[(i + 1) % 4], .04, .14, .006, over=.02) for i in range(4)]), black, low=L.join(*[strut(rim[i], rim[(i + 1) % 4], .04, .14, over=.02) for i in range(4)]), keep=1, dens=.4)

    def coal(t):
        q = L.photo('rubble', t.x, t.y, .9)
        return q * hexc(0x34343a) * (.6 + .6 * t.n36)[:, None], .42 + .4 * t.n36, np.zeros(len(t)), .035 * (q.mean(1) - .35)
    heap = lambda a, b, k: up(L.grid([[(-3.54 + .47 * u, 1.08 * v, 2.36 + .24 * (1 - u * u) * (1 - v ** 4) + k * .05 * math.sin(u * 13 + v * 17) * math.cos(v * 23)) for v in np.linspace(-1, 1, b + 1)] for u in np.linspace(-1, 1, a + 1)]))
    m.add(heap(40, 80, 1), coal, low=heap(3, 6, 0), keep=1, dens=.5, role='soft', angle=50)
    m.add(up(L.grid([[(-3.54 + .47 * u, .15 + .90 * v, 2.38 + .27 * (1 - u * u) * (1 - v ** 2) - .06 * abs(math.sin(u * 5 + v * 3))) for v in np.linspace(-1, 1, 31)] for u in np.linspace(-1, 1, 21)])), snow, low=up(L.grid([[(-3.54 + .47 * u, .15 + .90 * v, 2.38 + .27 * (1 - u * u) * (1 - v ** 2) - .06 * abs(math.sin(u * 5 + v * 3))) for v in np.linspace(-1, 1, 6)] for u in np.linspace(-1, 1, 4)])), keep=2, dens=.3, role='soft', angle=80)


def up(g):
    if sum(f.normal.z * f.area for f in g.data.polygons) < 0:
        L.flip(g)
    return g


def snow_roof(x0, x1, z, nx, ny):
    def h(x, y):
        u, v = (x - x0) / (x1 - x0) * 2 - 1, y / 1.40
        return z - .33 * (abs(y) / 1.33) ** 2.2 + .15 * ((1 - abs(u) ** 6) * (1 - abs(v) ** 6)) ** .5 * (.8 + .2 * math.sin(x * 3 + y * 2)) - .02
    return up(L.grid([[(x, y, h(x, y)) for y in np.linspace(-1.40, 1.40, ny + 1)] for x in np.linspace(x0, x1, nx + 1)]))


def facing(g):
    if g.data.polygons[0].normal.y < 0:
        L.flip(g)
    return g


def ends(m):
    beam(m, (-4.13, -1.22, 1.05), (-4.13, 1.22, 1.05), .12, .42, red, keep=2, dens=.7)
    beam(m, (3.72, -1.22, 1.05), (3.72, 1.22, 1.05), .12, .42, red, keep=2, dens=.7)
    buffer = [(.075, 0), (.125, 0), (.125, .03), (.09, .05), (.09, .17), (.065, .18), (.065, .26), (.20, .285), (.21, .30), (.20, .315), (.10, .33), (0, .335)]
    m.add(lathe(buffer, 32, 'x'), iron, low=lathe([(.11, 0), (.09, .17), (.065, .26), (.21, .29), (.19, .325), (0, .335)], 10, 'x'), at=[q @ T(-4.18, .86, 1.05) @ R('Z', 180) for q in BOTH], keep=2, dens=.7, role='rigid')
    m.add(L.join(tube([(-4.18, 0, 1.05), (-4.36, 0, 1.05), (-4.39, 0, .98), (-4.33, 0, .94)], .028, 10), *[tube([(-4.33 + .035 * math.cos(a), (.018 if i % 2 else .045) * math.sin(a), .88 - i * .12 + .08 * math.sin(a)) for a in np.linspace(0, math.tau, 13)[:-1]], .013, 6, (0, 1, 0), True) for i in range(3)]), iron, low=L.join(tube([(-4.18, 0, 1.05), (-4.37, 0, 1.02)], .032, 4), tube([(-4.33, 0, 1.0), (-4.33, 0, .55)], .026, 4)), keep=0, dens=.4, role='rigid')

    def blade(nu, nv):
        P = []
        for v in np.linspace(0, 1, nv + 1):
            z = .24 + 1.22 * v
            curl = .34 * (2 * v - .9) ** 2
            P.append([(4.86 - .92 * u ** 1.05 - .22 * (1 - curl * 2.2) * (1 - .3 * u) + curl * .55, u * 1.46, z) for u in np.linspace(0, 1, nu + 1)])
        g = L.grid(P)
        if sum(f.normal.x * f.area for f in g.data.polygons) < 0:
            L.flip(g)
        return L.shell(g, .03)

    def steel(t):
        c, r, me, h = L.enamel(t, 0x6d2c21, .75, .5, .3, .3, .6, groove(np.abs(np.abs(t.y) - .80), .005), fade=.3)
        worn = ss(.75, .35, t.z + .25 * (t.n4 - .5)) * ss(.3, .55, t.n11 + .15)
        stripe = ss(.05, .045, np.abs(t.z - 1.30)) * ss(.6, .5, t.chip)
        c = mix(c, hexc(0xbdb6a2), .75 * stripe)
        return mix(c, hexc(0x8d8a86), .8 * worn), mix(r, .36, worn), .75 * worn, h
    a, b = L.split(blade(40, 30))
    c, d = L.split(blade(4, 5))
    m.add(a, steel, low=c, mirror=True, keep=2, dens=.8, angle=60)
    m.add(b, iron, low=d, mirror=True, keep=1, dens=.2, angle=60)
    m.add(L.join(*[strut((3.76, s * .50, z), (4.30, s * .55, z), .08, .08, .008) for s in (1, -1) for z in (.62, 1.12)], *[strut((3.76, s * 1.05, 1.10), (4.02, s * 1.18, 1.0), .07, .07, .008) for s in (1, -1)]), iron, low=L.join(*[strut((3.76, s * .50, z), (4.30, s * .55, z), .08, .08) for s in (1, -1) for z in (.62, 1.12)], *[strut((3.76, s * 1.05, 1.10), (4.02, s * 1.18, 1.0), .07, .07) for s in (1, -1)]), keep=1, dens=.3, role='rigid')
    for x, y, z, turn, places in ((3.70, .82, 1.50, 0, BOTH), (-4.10, .82, 2.02, 180, BOTH)):
        lamp = m.add(L.join(lathe([(.11, -.16), (.13, -.15), (.13, .02), (.15, .04), (.15, .06), (.12, .06)], 28, 'x'), lathe([(.05, .12), (.06, .18), (.03, .21), (0, .21)], 14, 'z', (-.06, 0, 0)), box(-.06, 0, -.17, .10, .10, .10)), black, low=L.join(lathe([(0, -.16), (.13, -.15), (.15, .06), (0, .07)], 9, 'x'), box(-.06, 0, -.16, .10, .10, .12)), at=[q @ T(x, y, z) @ R('Z', turn) for q in places], keep=1, dens=.8)
        lamp.onto(lathe([(.125, .055), (.07, .075), (0, .085)], 28, 'x'), L.lamp, 60)


def loco(m):
    W.track(m, 5.0, 16)
    driving(m)
    boiler(m)
    cab(m, tanks(m))
    ends(m)
    drift(m, .46, 1.0, 2.23, 2.7, .54, .09, 2, (6, 3), at=BOTH)
    return m


def cart_track(m):
    rail = [(-.04, .0), (.04, .0), (.008, .015), (.008, .05), (.022, .058), (.022, .072), (-.022, .072), (-.022, .058), (-.008, .05), (-.008, .015)]
    m.add(sweep([(-1.26, .31, 0), (1.26, .31, 0)], [(-a, b) for a, b in rail]), rusted, low=box(0, .31, .035, 2.52, .05, .072), mirror=True, keep=2, dens=.4, role='rigid')
    m.add(box(0, 0, -.01, .14, .98, .09, .012, 2), old('y', 0x6b5c4c), low=box(0, 0, -.01, .14, .98, .09), at=[T(x, 0, 0) for x in (-1.0, -.33, .36, 1.02)], keep=1, dens=.5, role='rigid')


def tub(m):
    H, a0, a1, b0, b1, z0 = 1.34, .86, 1.03, .37, .61, .48
    r = .18
    m.add(lathe([(0, -.05), (r * .8, -.03), (r + .022, -.035), (r + .022, -.018), (r, -.012), (r - .006, .035), (r * .7, .02), (.05, .05), (0, .055)], 36), W.disc_wheel(r), low=lathe([(0, -.03), (r + .02, -.032), (r, .035), (0, .05)], 12), at=[q @ T(x, .325, .072 + r) for q in BOTH for x in (.42, -.42)], keep=2, dens=.9, role='rigid', round=True)
    m.add(tube([(0, -.36, 0), (0, .36, 0)], .028, 10), iron, low=tube([(0, -.36, 0), (0, .36, 0)], .03, 4, caps=False), at=[T(x, 0, .072 + r) for x in (.42, -.42)], keep=0, dens=.3, role='rigid')
    beam(m, (-.98, .16, .40), (.98, .16, .40), .09, .13, old('x', 0x6b5c4c), .010, keep=1, dens=.5, mirror=True)
    m.add(L.join(tube([(.98, 0, .40), (1.09, 0, .40), (1.11, .0, .35), (1.07, 0, .32)], .016, 8), tube([(1.10 + .03 * math.cos(a), .02 * math.sin(a), .27 + .06 * math.sin(a)) for a in np.linspace(0, math.tau, 11)[:-1]], .010, 6, (0, 1, 0), True), box(1.0, 0, .40, .03, .44, .15, .006, 1)), iron, low=L.join(box(1.0, 0, .40, .03, .44, .15), tube([(1.0, 0, .40), (1.10, 0, .39), (1.09, 0, .24)], .018, 3, caps=False)), at=[T(), R('Z', 180)], keep=1, dens=.5, role='rigid')

    def bucket(n):
        lv = np.linspace(0, 1, n + 1)
        ring = lambda f: [(s * (a0 + (a1 - a0) * f), t * (b0 + (b1 - b0) * f), z0 + (H - z0) * f) for s, t in ((1, -1), (1, 1), (-1, 1), (-1, -1))]
        v = [q for f in lv for q in ring(f)]
        f = [(3, 2, 1, 0)] + [(4 * i + j, 4 * i + (j + 1) % 4, 4 * i + 4 + (j + 1) % 4, 4 * i + 4 + j) for i in range(n) for j in range(4)]
        g = L.mesh(v, f)
        if g.data.polygons[0].normal.z > 0:
            L.flip(g)
        return L.k.modifier(L.shell(g, .03), 'TRIANGULATE')
    a, b = L.split(bucket(1))
    c, d = L.split(bucket(1))
    skin = lambda t: L.steel(t, 0x54402f, 1.15, .5, .5, .45, .25)
    host = m.add(a, skin, low=c, keep=2, dens=.9)
    m.add(b, lambda t: L.steel(t, 0x4a3a2e, 1.1, .4, 0, 0, .25), low=d, keep=2, dens=.35)
    seams = [strut((s * a0, t * b0, z0), (s * a1, t * b1, H), .06, .06, .006) for s in (1, -1) for t in (1, -1)]
    plates = [strut((x, s * (b0 + .006), z0), (x * 1.05, s * (b1 + .006), H), .08, .014, .003, (0, 1, 0)) for x in (-.42, .42) for s in (1, -1)]
    host.onto(L.join(*seams, *plates), iron)
    rim = [(a1, b1, H), (-a1, b1, H), (-a1, -b1, H), (a1, -b1, H)]
    m.add(L.join(*[strut(rim[i], rim[(i + 1) % 4], .06, .07, .012, over=.03) for i in range(4)]), iron, low=L.join(*[strut(rim[i], rim[(i + 1) % 4], .06, .07, over=.03) for i in range(4)]), keep=2, dens=.6)
    m.add(tube([(0, .60, 1.06), (0, .67, 1.02), (0, .67, .86), (0, .55, .82)], .016, 8), iron, low=tube([(0, .60, 1.06), (0, .67, 1.02), (0, .67, .86), (0, .55, .82)], .018, 3, caps=False), mirror=True, keep=0, dens=.5)


def tipped(a, roles):
    """Lies on its side beside where it stood."""
    a = a.at(T(0, .10, .56) @ R('X', 101) @ R('Y', 4) @ T(0, 0, -.62))
    a.p[..., 2] -= a.p[..., 2].min() + .03
    return a


def sledge(m):
    wood, grey = old('x', 0x84786a), old('y', 0x84786a)
    path = L.curve([(-1.72, .47, .085), (-.6, .47, .085), (.85, .47, .085), (1.30, .47, .16), (1.58, .47, .33), (1.70, .47, .50)], .06)
    small = [(-1.72, .47, .085), (.85, .47, .085), (1.30, .47, .16), (1.58, .47, .33), (1.70, .47, .50)]
    sec = [(-.04, -.05), (.04, -.05), (.04, .05), (-.04, .05)]
    host = m.add(sweep(path, sec), wood, low=sweep(small, sec), mirror=True, keep=2, dens=.9, role='rigid')
    host.onto(sweep([(x, y, z - .052) for x, y, z in path], [(-.036, -.008), (.036, -.008), (.036, .004), (-.036, .004)]), iron)
    m.add(box(0, .47, .24, .10, .085, .24, .010, 2), old('z', 0x84786a), low=box(0, .47, .24, .10, .085, .24), at=[q @ T(x, 0, 0) for q in BOTH for x in (-1.20, -.10, .95)], keep=2, dens=.7, role='rigid')
    m.add(box(0, 0, .385, .13, 1.26, .08, .012, 2), grey, low=box(0, 0, .385, .13, 1.26, .08), at=[T(x, 0, 0) for x in (-1.20, -.10, .95)], keep=2, dens=.7, role='rigid')
    m.add(tube([(1.68, -.50, .47), (1.68, .50, .47)], .035, 12), grey, low=tube([(1.68, -.50, .47), (1.68, .50, .47)], .04, 5), keep=2, dens=.6, role='rigid')
    lash = lambda x, y, z: L.join(*[tube([(x + .075 * a, y + .055 * b + .012 * i, z + .06 * c) for a, b, c in ((1, -1, -1), (1, 1, 1), (-1, 1, 1), (-1, -1, -1))], .008, 5, (0, 1, 0), True) for i in range(-1, 2)])
    host.onto(L.join(*[lash(x, .47, .33) for x in (-1.20, -.10, .95)]), lambda t: L.cloth(t, 0x9a8c6c, 0, .3, .4))
    m.add(tube(L.curve([(1.70, .42, .47), (1.95, .26, .20), (2.15, .05, .05), (2.05, -.25, .03), (1.85, -.32, .10), (1.70, -.42, .47)], .05), .013, 6), lambda t: L.cloth(t, 0x9a8c6c, 0, .3, .4), low=tube([(1.70, .42, .47), (1.95, .26, .20), (2.15, .05, .05), (1.95, -.30, .06), (1.70, -.42, .47)], .014, 3, caps=False), keep=0, dens=.4)
    return list(m.parts)


def boards_(m):
    m.add(box(-.12, 0, .445, 2.72, 1.18, .04, .006, 1), lambda t: L.wood(t, 0x93866f, 'planks', 1.6, 'x', .236, 'y', wear=.6, dust=.3, mud=0, low=0), low=box(-.12, 0, .445, 2.72, 1.18, .04), keep=2, dens=.8, role='rigid')


def logs(m):
    def bark(t):
        rad = np.hypot(t.y, t.z)
        end = np.abs(t.nx) > .7
        q = L.photo('beam', t.x, np.arctan2(t.z, t.y) * .16, .9)
        c = q * hexc(0x6b5a48) * 1.5 * (.7 + .5 * t.n11)[:, None]
        c = mix(c, hexc(0x3a2f27), .5 * ss(.5, .65, t.n36))
        ring = .5 + .5 * np.sin(rad * 420 + 3 * t.n11)
        cut_ = np.broadcast_to(hexc(0xb7955f), (len(t), 3)) * (.78 + .22 * ring)[:, None] * (.8 + .3 * t.n4)[:, None]
        cut_ = mix(cut_, hexc(0x4a3a2c), ss(.135, .15, rad))
        return mix(c, cut_, end), np.where(end, .8, .95), np.zeros(len(t)), np.where(end, 0, .012 * (q.mean(1) - .4) + .008 * (t.n36 - .5))
    rng = np.random.default_rng(4)
    at = [T(-.18 + rng.uniform(-.10, .10), y, z) @ R('X', rng.uniform(0, 360)) @ R('Z', 180 * int(rng.integers(2))) for y, z in ((-.35, .59), (0, .60), (.34, .59), (-.18, .87), (.17, .88))]
    trunk = lambda n, k: L.bend(lathe([(0, -1.62), (.165, -1.62), *[(.165 - .02 * q / k + .004 * math.sin(q * 5), -1.62 + 3.24 * q / k) for q in range(1, k)], (.145, 1.62), (0, 1.62)], n, 'x'), lambda v: v + np.c_[np.zeros(len(v)), .012 * np.sin(v[:, 0] * 1.7), .010 * np.cos(v[:, 0] * 2.1)])
    m.add(trunk(28, 24), bark, low=trunk(9, 3), at=at, keep=2, dens=.9, role='rigid', angle=60)
    for x in (-.95, .60):
        p = [(x, y, z) for y, z in ((-.56, .45), (-.54, .66), (-.30, 1.0), (.02, 1.06), (.32, 1.0), (.53, .66), (.56, .45))]
        m.add(tube(L.curve(p, .05), .012, 6), iron, low=tube(p, .015, 3, caps=False), keep=0, dens=.4)
    m.add(up(L.grid([[(-.18 + 1.45 * u, .42 * v, 1.0 + .06 * (1 - v * v) - .10 * v * v + .05 * ((1 - abs(u) ** 6) * (1 - abs(v) ** 6)) ** .5) for v in np.linspace(-1, 1, 25)] for u in np.linspace(-1, 1, 41)])), snow, low=up(L.grid([[(-.18 + 1.45 * u, .42 * v, 1.0 + .06 * (1 - v * v) - .10 * v * v + .05 * ((1 - abs(u) ** 6) * (1 - abs(v) ** 6)) ** .5) for v in np.linspace(-1, 1, 5)] for u in np.linspace(-1, 1, 6)])), keep=1, dens=.4, role='soft', angle=80)


def sacks(m):
    boards_(m)

    def bag(nu, nv, fold):
        P = []
        for u in np.linspace(-1, 1, nu + 1):
            q = max(0, 1 - abs(u) ** 3.5) ** .5
            q = max(q, .30 if u > .5 else .02)
            P.append([(.42 * u, math.cos(a) * .27 * q * (1 + fold * .04 * math.sin(u * 9 + a * 3)), .17 + math.sin(a) * (.17 if math.sin(a) > 0 else .15) * q * (1 + fold * .06 * math.sin(a * 5 + u * 7))) for a in np.linspace(0, math.tau, nv + 1)[:-1]])
        return L.outward(L.grid(P, False, True, True))

    def jute(t):
        c, r, me, h = L.cloth(t, 0x9c8862, .0004, .3, .4, .95)
        stripe = ss(.018, .012, np.abs(np.abs(t.y) - .06)) * .5 * (t.nz > .3)
        return mix(c, hexc(0x5f3a30), stripe), r, me, h + .0006 * np.sin(t.x * 700) + .003 * (t.n11 - .5)
    at = [T(-.95, -.28, .465) @ R('Z', 8), T(-.95, .29, .465) @ R('Z', 183), T(-.10, -.29, .465) @ R('Z', 176), T(-.08, .28, .465) @ R('Z', -6), T(.72, -.02, .465) @ R('Z', 95), T(-.55, -.02, .76) @ R('Z', 91) @ R('Y', 3), T(.22, .02, .75) @ R('Z', 12) @ R('Y', -5)]
    m.add(bag(36, 36, 1), jute, low=bag(5, 8, 0), at=at, keep=2, dens=1.0, role='soft', angle=70)


def trestle(m):
    hx, hz, H = 1.7, 1.9, 14.0
    at = lambda z, s, e: (s * hx * (1 - .62 * z / H), e * hz * (1 - .62 * z / H), z)
    wood = lambda long: lambda t: L.wood(t, 0x857868, 'beam', 1.6, long, wear=.5, dust=.35, mud=.5, low=.8)
    m.add(strut(at(-.8, 1, 1), at(H - .3, 1, 1), .27, .27, .022, (0, 1, 0)), wood('z'), low=strut(at(-.8, 1, 1), at(H - .3, 1, 1), .27, .27, 0, (0, 1, 0)), at=W.FOUR, keep=2, dens=.55, role='rigid')

    def stone(t):
        q = L.boxed('fieldstone', t, 1.6)
        c, r = L.grime(t, q * (.8 + .3 * t.n4)[:, None], .9, .4, .6, .5)
        return c, r, np.zeros(len(t)), .03 * (q.mean(1) - .4)
    m.add(L.bend(box(hx, hz, 0, .86, .86, .74, .07, 3), lambda v: v + .02 * np.sin(v[:, [1, 2, 0]] * 9)), stone, low=box(hx, hz, 0, .86, .86, .74, .06, 1), at=W.FOUR, keep=1, dens=.5, role='rigid')
    levels = [.5 + (H - 1.2) * i / 5 for i in range(6)]
    for side in (0, 1):
        ends_ = (lambda z, s: at(z, s, 1)) if side == 0 else (lambda z, s: at(z, 1, s))
        long, off, up_ = 'xy'[side], (0, .15, 0) if side == 0 else (.15, 0, 0), (0, 0, 1)
        shift = lambda p, k=1: tuple(np.array(p) + np.array(off) * k)
        rails = lambda b: L.join(*[strut(shift(ends_(z, -1), .55), shift(ends_(z, 1), .55), .13, .19, b, up_, .16) for z in levels[1:]])
        cross = lambda b: L.join(*[strut(shift(ends_(z0, (-1) ** i)), shift(ends_(z1, -(-1) ** i)), .09, .15, b, (0, 1, 0) if side == 0 else (1, 0, 0), .10) for i, (z0, z1) in enumerate(zip(levels, levels[1:]))])
        host = m.add(rails(.014), wood(long), low=rails(0), at=[T(), R('Z', 180)], keep=2, dens=.45, role='rigid')
        host.onto(L.join(*[lathe([(.035, 0), (.035, .02), (.02, .03), (0, .034)], 6, 'yx'[side], tuple(np.array(ends_(z, s)) + np.array(off) * .98)) for z in levels[1:] for s in (1, -1)]), iron)
        m.add(cross(.012), wood(long), low=cross(0), at=[T(), R('Z', 180)], keep=2 if side == 0 else 1, dens=.4, role='rigid')
    m.add(box(0, 0, H - .18, .36, 4.1, .36, .025, 2), wood('y'), low=box(0, 0, H - .18, .36, 4.1, .36), keep=2, dens=.7, role='rigid')
    beam(m, (0, 1.88, H - .32), (0, hz * .42, H - 1.75), .14, .17, wood('y'), .014, keep=2, dens=.5, mirror=True)
    sheave = [(.05, -.09), (.05, -.05), (.20, -.05), (.21, -.03), (.165, 0), (.21, .03), (.20, .05), (.05, .05), (.05, .09), (0, .09)]
    m.add(L.join(lathe(sheave, 32, 'y', (0, 1.5, H + .02)), *[box(0, 1.5 + s * .085, H + .02, .62, .02, .12, .004, 1) for s in (1, -1)]), iron, low=L.join(lathe([(.0, -.07), (.21, -.04), (.21, .04), (0, .07)], 9, 'y', (0, 1.5, H + .02)), *[box(0, 1.5 + s * .085, H + .02, .62, .02, .12) for s in (1, -1)]), mirror=True, keep=1, dens=.8, role='rigid')
    shoe = L.curve([(-.62, 1.5, H - .02), (-.3, 1.5, H + .06), (0, 1.5, H + .10), (.3, 1.5, H + .06), (.62, 1.5, H - .02)], .08)
    m.add(sweep(shoe, [(-.05, -.02), (.05, -.02), (.05, .015), (0, .0), (-.05, .015)]), iron, low=sweep([(-.62, 1.5, H - .02), (0, 1.5, H + .10), (.62, 1.5, H - .02)], [(-.05, -.02), (.05, -.02), (.05, .01), (-.05, .01)]), mirror=True, keep=1, dens=.6, role='rigid')
    rung = lambda n, r: tube([(0, -.24, 0), (0, .24, 0)], r, n, caps=n > 4)
    m.add(rung(8, .022), wood('y'), low=rung(3, .026), at=[T(*(np.array(at(z, -1, 0)) + (-.20, 0, 0))) for z in np.arange(.5, H - .7, .42)], keep=0, dens=.6, role='rigid')
    side = lambda b: L.join(*[strut(tuple(np.array(at(.1, -1, 0)) + (-.18, s * .24, 0)), tuple(np.array(at(H - .5, -1, 0)) + (-.18, s * .24, 0)), .05, .07, b) for s in (1, -1)])
    m.add(side(.006), wood('z'), low=side(0), keep=1, dens=.3, role='rigid')
    drift(m, 0, 0, H + .0, .36, 4.1, .16, 3, (3, 8), dens=.4)


def toppled(a, roles):
    """The tower after its fall towards +X: lying on one side, the frame squashed."""
    p = a.p.reshape(-1, 3)
    z = p[:, 2]
    k = ss(.2, 1.5, z)
    x, y = p[:, 0], p[:, 1]
    deep = 1.25 + x * .72 + .10 * np.sin(z * 1.9) + .06 * np.sin(z * 5 + y * 3)
    lie = np.c_[z + 1.2 + .15 * np.sin(y * 2 + z), y * (1 + .10 * np.sin(z * .9)) + .25 * np.sin(z * .55), np.maximum(1.25 + .62 * (1.7 * (1 - .62 * z / 14.0) * .62 - 1.25 + (deep - 1.25)), .03) * (1 - .35 * ss(6, 13, z))]
    stump = p + np.c_[.35 * ss(.1, .9, z), np.zeros(len(p)), np.zeros(len(p))]
    a.p = (stump * (1 - k)[:, None] + lie * k[:, None]).reshape(-1, 3, 3)
    a.p[..., 2] = np.where(p[:, 2].reshape(-1, 3) < 0, p[:, 2].reshape(-1, 3), np.maximum(a.p[..., 2], .02))
    return a


def flat(v, top):
    def height(x, y):
        return top * (.76 + .12 * np.sin(x * 2.9 + v) + .08 * np.sin(x * 7.1 + y * 5 + v * 2) + .08 * np.sin(y * 6 + v))
    return height


KINDS = {'loco': (1800, {}), 'orecart': (600, {}), 'sledge': (500, {}), 'trestle': (4000, dict(topple=True))}


def build():
    engine, tower = loco(L.Model('loco')), L.Model('tower')
    trestle(tower)
    c0, c1, c2 = (L.Model(f'cart{i}') for i in range(3))
    tub(c0)
    body = list(c0.parts)
    cart_track(c0)
    c1.parts, c2.parts = list(c0.parts), body
    drift(c0, 0, 0, .74, 1.70, .78, .13, 1)
    W.ore(c1, .93, .52, 1.20, .30, 3)
    s0, s1, s2 = (L.Model(f'sledge{i}') for i in range(3))
    base = sledge(s0)
    s1.parts, s2.parts = list(base), list(base)
    boards_(s0)
    drift(s0, -.12, 0, .465, 2.6, 1.08, .12, 4)
    logs(s1)
    sacks(s2)
    return [engine, tower, c0, c1, c2, s0, s1, s2]


def main():
    L.k.reset()
    kind = L.flag('--kind')
    if kind:
        end, more = KINDS[kind]
        L.merge(kind, end, share=['hill'], **more)
        return
    sheet = L.baked('hill', 'hill', build, ao_reach=.8, budget={**dict.fromkeys(('loco', 'tower'), 'big'), **{f'{n}{i}': 'machine' for n in ('cart', 'sledge') for i in range(3)}})
    engine, tower, c0, c1, c2, s0, s1, s2 = sheet.models
    name = lambda obs, v: [W.rename(o, f'{v}_lod{j}') for j, o in enumerate(obs)]
    L.write_raw('loco', 'civil', name(sheet.levels(engine), 'v0') + L.crushed(sheet, engine, lambda x, y: flat(0, .55)(x, y) + .30 * ss(.75, .45, np.abs(y)) * ss(-3.8, -3.2, x) * ss(3.6, 3.0, x), 0, .24, 'v0x', floor=.7, wheel=.55))
    L.write_raw('trestle', 'civil', name(sheet.levels(tower), 'v0') + L.changed(sheet, tower, 'v0x', toppled, .8))
    out = []
    for i, m in enumerate((c0, c1)):
        out += name(sheet.levels(m), f'v{i}') + L.crushed(sheet, m, flat(i, .38), i, .14, f'v{i}x', floor=.25, wheel=.36)
    out += L.changed(sheet, c2, 'v2', tipped, 99) + L.crushed(sheet, c2, flat(2, .38), 2, .14, 'v2x', floor=.15, wheel=.36)
    L.write_raw('orecart', 'civil', out)
    out = []
    for i, m in enumerate((s0, s1, s2)):
        out += name(sheet.levels(m), f'v{i}') + L.crushed(sheet, m, flat(i, .24), i, .14, f'v{i}x', floor=.15)
    L.write_raw('sledge', 'civil', out)


if __name__ == '__main__':
    main()
