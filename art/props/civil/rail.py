"""Railway and tram line things on one shared sheet: wagon (v0 open, v1 closed, v2 ore tipper, each on its piece of track), bufferstop, signal (v0 arm level, v1 arm up), mast (v0 bracket, v1 bracket and street lamp).
tools/blender.ps1 -Do ' -b --factory-startup -P art/props/civil/rail.py -- --sheet rail', then with --kind wagon|bufferstop|signal|mast to put a kind together; look.py shows it."""
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import auto as A  # noqa: E402
import lib as L  # noqa: E402
from farm import beam, iron, old, rod, rusted  # noqa: E402
from lib import R, S, T, box, cut, groove, hexc, lathe, line, mix, move, rounded, slab, ss, strut, sweep, tube  # noqa: E402

TURN, X = R('Z', 180), S(-1, 1, 1)
FOUR = [T(), L.MIRROR, X, TURN]
BOTH = [T(), TURN]


def rail_steel(t):
    c, r, m, h = L.steel(t, 0x4a3428, 1.1, .5, .3, .3, .2)
    run = ss(.8, .95, t.nz) * ss(.172, .18, t.z) * ss(.040, .030, np.abs(np.abs(t.y) - .7175))
    return mix(c, hexc(0x8d8780), .75 * run * ss(.3, .55, t.n4 + .15)), mix(r, .38, run), mix(m, .8, run), h


def track(m, half, sleepers):
    rail = [(-.065, .055), (.065, .055), (.062, .068), (.012, .082), (.010, .145), (.034, .156), (.034, .188), (-.034, .188), (-.034, .156), (-.010, .145), (-.012, .082), (-.062, .068)]
    path = lambda n: [(x, .7175, 0) for x in np.linspace(-half, half, n)]
    m.add(sweep(path(2), [(-a, b) for a, b in rail]), rail_steel, low=sweep(path(2), [(-.065, .055), (.065, .055), (.034, .15), (.034, .188), (-.034, .188), (-.034, .15)][::-1]), mirror=True, keep=2, dens=.5, role='rigid', share=.5)
    tie = lambda t: L.wood(t, 0x5e5044, 'beam', 1.3, 'y', wear=.5, dust=.5, mud=.5, low=.3)
    host = m.add(box(0, 0, 0, .24, 2.45, .16, .012, 2), tie, low=box(0, 0, 0, .24, 2.45, .16), at=[T(x, 0, 0) @ R('Z', math.sin(x * 9) * 1.2) for x in np.linspace(-half + .35, half - .35, sleepers)], keep=1, dens=.6, role='rigid')
    host.onto(L.join(*[box(0, s * (.7175 + q), .088, .11, .09, .02, .004, 1) for s in (1, -1) for q in (-.085, .085)], *[lathe([(.014, .08), (.014, .12), (0, .125)], 6, 'z', (0, s * (.7175 + q), 0)) for s in (1, -1) for q in (-.095, .095)]), rusted)


def disc_wheel(r):
    def paint(t):
        rad = np.hypot(t.x, t.z)
        c, q, m, h = L.steel(t, 0x3a332e, .9, .3, 0, 0, .3)
        run = ss(r - .012, r - .004, rad) * (np.abs(t.ny) < .6)
        grease = ss(.20, .08, rad)
        c, q = mix(c, hexc(0x17130f), .7 * grease), mix(q, .4, grease)
        return mix(c, hexc(0x8f8a84), run * .7), mix(q, .35, run), mix(m, .8, run), h - .004 * groove(rad - r * .82, .010)
    return paint


def gear(m, x, r=.44, z=.628):
    """Axle with two wheels, axle boxes, leaf springs and the plates that hold them, at x and -x."""
    prof = [(0, -.075), (r * .5, -.075), (r * .80, -.03), (r * .86, -.066), (r + .028, -.066), (r + .028, -.040), (r, -.028), (r - .008, .066), (r * .86, .066), (r * .80, .02), (r * .45, .045), (.10, .07), (0, .07)]
    m.add(lathe(prof, 48), disc_wheel(r), low=lathe([(0, -.06), (r + .028, -.062), (r, .066), (r * .82, .025), (0, .07)], 16), at=[q @ T(x, .72, z) if q in (FOUR[0], FOUR[3]) else L.MIRROR @ (TURN if q is X else T()) @ T(x, .72, z) for q in FOUR], keep=2, dens=.7, role='rigid', round=True)
    m.add(tube([(0, -.98, 0), (0, .98, 0)], .055, 14), iron, low=tube([(0, -.98, 0), (0, .98, 0)], .058, 5, caps=False), at=[T(q * x, 0, z) for q in (1, -1)], keep=0, dens=.15, role='rigid')
    w = [(x - .52, 1.0), (x + .52, 1.0), (x + .20, .56), (x + .14, .44), (x - .14, .44), (x - .20, .56)]
    host = m.add(slab(w, .955, .975, 'xz', .003, 1), iron, low=slab(w, .955, .975, 'xz'), at=FOUR, keep=1, dens=.4, role='rigid')
    host.onto(L.join(*[lathe([(.018, 0), (.018, .016), (0, .018)], 6, 'y', (x + a, .975, b)) for a, b in ((-.42, .95), (.42, .95), (-.24, .68), (.24, .68), (-.1, .95), (.1, .95))]), iron)
    leaf = [sweep([(x + u * (.52 - .055 * i), 1.03, .80 - .022 * i + .10 * u * u * (1 - .1 * i) ** 2) for u in np.linspace(-1, 1, 13)], [(-.045, -.009), (.045, -.009), (.045, .009), (-.045, .009)]) for i in range(7)]
    lo = sweep([(x + u * .52, 1.03, .735 + .14 * u * u) for u in (-1, -.4, .4, 1)], [(-.045, -.012), (.045, -.012), (.045, .05), (-.045, .05)], scale=[.5, 1, 1, .5])
    m.add(L.join(*leaf, box(x, 1.03, .74, .10, .11, .18, .01, 1)), iron, low=lo, at=FOUR, keep=1, dens=.6, role='rigid')
    m.add(L.join(box(x, 1.05, z, .24, .17, .26, .03, 3), box(x, 1.14, z - .01, .17, .02, .18, .01, 2)), iron, low=box(x, 1.055, z, .24, .19, .26), at=FOUR, keep=1, dens=.7, role='rigid')


def frame(m, hx=4.05):
    paint = lambda t: L.steel(t, 0x2c2a28, .75, .4, .7, .6, .2)
    chan = [(-.045, -.115), (.045, -.115), (.045, -.095), (-.03, -.095), (-.03, .095), (.045, .095), (.045, .115), (-.045, .115)]
    host = m.add(sweep([(-hx, 1.10, 1.02), (hx, 1.10, 1.02)], [(-a, b) for a, b in chan]), paint, low=box(0, 1.10, 1.02, 2 * hx, .09, .23), mirror=True, keep=2, dens=.5, role='rigid')
    host.onto(L.join(*[box(x, 1.12, 1.02, .02, .05, .20) for x in np.linspace(-3.6, 3.6, 13)]), paint)
    m.add(box(hx, 0, 1.02, .10, 2.45, .25, .010, 2), paint, low=box(hx, 0, 1.02, .10, 2.45, .25), at=BOTH, keep=2, dens=.6, role='rigid')
    buffer = [(.065, 0), (.115, 0), (.115, .03), (.085, .05), (.085, .17), (.06, .18), (.06, .26), (.19, .285), (.20, .30), (.19, .315), (.10, .33), (0, .335)]
    m.add(lathe(buffer, 32, 'x', (hx + .04, .86, 1.04)), iron, low=lathe([(.10, 0), (.085, .17), (.06, .26), (.20, .29), (.18, .325), (0, .335)], 9, 'x', (hx + .04, .86, 1.04)), at=FOUR, keep=2, dens=.7, role='rigid')
    link = [tube([(hx + .14 + .035 * math.cos(a), .018 * math.sin(a) if i % 2 else .045 * math.sin(a) * .4, .90 - i * .11 + .075 * math.sin(a)) for a in np.linspace(0, math.tau, 13)[:-1]], .012, 6, (0, 1, 0), True) for i in range(3)]
    m.add(L.join(tube([(hx + .04, 0, 1.03), (hx + .17, 0, 1.03), (hx + .20, 0, .98), (hx + .15, 0, .95)], .024, 8), *link), iron, low=L.join(tube([(hx + .04, 0, 1.03), (hx + .19, 0, 1.0)], .028, 4), tube([(hx + .14, 0, 1.0), (hx + .15, 0, .60)], .024, 4)), at=BOTH, keep=0, dens=.4, role='rigid')
    m.add(L.join(tube([(-1.2, .5, .72), (1.2, .5, .72)], .02, 8), tube([(0, -.9, .80), (0, 1.12, .80)], .03, 10), lathe([(0, -.32), (.14, -.30), (.15, -.28), (.15, .28), (.14, .30), (0, .32)], 24, 'x', (.9, -.35, .74)), strut((0, 1.13, .80), (1.55, 1.13, .52), .02, .05, .004), box(1.6, 1.13, .52, .28, .06, .03, .006, 1)), iron,
          low=L.join(lathe([(0, -.32), (.15, -.28), (.15, .28), (0, .32)], 7, 'x', (.9, -.35, .74)), strut((0, 1.13, .80), (1.72, 1.13, .50), .03, .05)), at=BOTH, keep=0, dens=.35, role='rigid')
    m.add(L.join(tube([(hx - .35, 1.16, .95), (hx - .35, 1.18, .50), (hx - .05, 1.18, .50), (hx - .05, 1.16, .95)], .014, 6), box(hx - .20, 1.18, .50, .30, .14, .02, .003, 1)), iron, low=box(hx - .20, 1.18, .50, .30, .14, .025), at=FOUR, keep=0, dens=.3, role='rigid')


def running(m):
    track(m, 4.5, 15)
    gear(m, 2.35)
    frame(m)
    return list(m.parts)


def planking(colour, long='x', across='z', width=.155):
    return lambda t: L.wood(t, 0x7d6f5e, 'planks', 1.7, long, width, across, paint=colour, wear=.5, dust=.45, mud=.35, low=1.5)


def lettering(m, y, items, colour):
    """Painted signs, turned round for the other side."""
    for x, z, w, h, words, size, font in items:
        def paint(t, words=words, w=w, h=h, size=size, font=font):
            c, r, me, hh = L.wood(t.off(-x, -y, -z), 0x7d6f5e, 'planks', 1.7, 'x', .155, 'z', paint=0x1d1c1b, wear=.35, dust=.35, mud=0, low=0)
            k = np.zeros(len(t))
            for i, row in enumerate(words):
                k = np.maximum(k, A.write(t.x, t.z, row, 0, ((len(words) - 1) / 2 - i) * size * 1.45, size, font))
            return mix(c, hexc(0xcfc8b4), k * (np.abs(t.ny) > .5) * ss(.70, .52, t.chip) * .9), r, me, hh
        m.add(box(0, 0, 0, w, .012, h, .003, 1), paint, low=box(0, 0, 0, w, .012, h), at=[q @ T(x, -y, z) for q in BOTH], keep=1, dens=1.0)


def deck(m, z=1.155):
    m.add(box(0, 0, z, 8.1, 2.62, .05, .004, 1), lambda t: L.wood(t, 0x74675a, 'planks', 1.8, 'y', .17, 'x', dust=.7, mud=0, low=0), low=box(0, 0, z, 8.1, 2.62, .05), keep=2, dens=.3, role='rigid')


def open_wagon(m):
    deck(m)
    col = 0x5d3a2e
    side = m.add(box(2.45, 1.335, 1.73, 3.20, .055, 1.10, .005, 1), planking(col), low=box(2.45, 1.335, 1.73, 3.20, .055, 1.10), at=FOUR, keep=2, dens=.7)
    door = m.add(box(.425, 1.325, 1.71, .83, .045, 1.06, .005, 1), planking(col), low=box(.425, 1.325, 1.71, .84, .045, 1.06), at=FOUR, keep=2, dens=.7)
    post = lambda x, y: L.join(box(x, y, 1.62, .10, .012, 1.32, .003, 1), box(x, y + .03, 1.62, .012, .06, 1.32, .003, 1))
    side.onto(L.join(box(2.45, 1.366, 2.262, 3.2, .012, .07, .003, 1)), iron)
    m.add(L.join(*[post(x, 1.37) for x in (.90, 1.95, 3.0, 4.0)]), iron, low=L.join(*[box(x, 1.385, 1.62, .07, .07, 1.32) for x in (.90, 1.95, 3.0, 4.0)]), at=FOUR, keep=1, dens=.5)
    door.onto(L.join(*[box(.45, 1.352, z, .78, .012, .07, .003, 1) for z in (1.32, 2.08)], box(.10, 1.356, 1.70, .05, .02, .95, .004, 1), tube([(.10, 1.38, 1.62), (.10, 1.40, 1.70), (.26, 1.40, 1.70)], .014, 6)), iron)
    end = m.add(box(4.07, 0, 1.73, .055, 2.66, 1.10, .005, 1), planking(col, 'y'), low=box(4.07, 0, 1.73, .055, 2.66, 1.10), at=BOTH, keep=2, dens=.7)
    end.onto(box(4.10, 0, 2.262, .012, 2.7, .07, .003, 1), iron)
    m.add(L.join(*[box(4.125, y, 1.62, .06, .10, 1.30, .008, 1) for y in (-.62, .62)]), iron, low=L.join(*[box(4.125, y, 1.62, .06, .10, 1.30) for y in (-.62, .62)]), at=BOTH, keep=1, dens=.4)
    lettering(m, 1.37, [(3.45, 1.90, .72, .36, ('O 11', '32 806'), .125, 'arialbd.ttf')], col)


def closed_wagon(m):
    col, H = 0x64352a, 2.10
    top = 1.18 + H
    side = m.add(box(2.55, 1.335, 1.18 + H / 2, 3.02, .05, H, .005, 1), planking(col), low=box(2.55, 1.335, 1.18 + H / 2, 3.02, .05, H), at=FOUR, keep=2, dens=.7)
    side.onto(L.join(*[strut((x0, 1.367, z0), (x1, 1.367, z1), .012, .09, .003) for x0, z0, x1, z1 in ((1.10, 1.25, 2.02, 3.2), (3.95, 1.25, 3.06, 3.2))], box(2.55, 1.367, 1.235, 3.02, .012, .09, .003, 1)), iron)
    m.add(L.join(*[L.join(box(x, 1.366, top - H / 2, .10, .012, H, .003, 1), box(x, 1.39, top - H / 2, .012, .05, H, .003, 1)) for x in (1.06, 2.04, 3.02, 4.0)]), iron, low=L.join(*[box(x, 1.38, top - H / 2, .07, .05, H) for x in (1.06, 2.04, 3.02, 4.0)]), at=FOUR, keep=1, dens=.5)
    vent = m.add(box(3.53, 1.36, 2.98, .66, .03, .30, .006, 1), planking(col), low=box(3.53, 1.36, 2.98, .66, .03, .30), at=FOUR, keep=0, dens=.8)
    vent.onto(L.join(*[strut((3.24, 1.378, z), (3.82, 1.378, z), .02, .04, .004) for z in np.linspace(2.88, 3.08, 6)]), iron)
    door = m.add(box(.52, 1.40, 2.20, 1.08, .045, 2.02, .006, 1), planking(col, 'z', 'x'), low=box(.52, 1.40, 2.20, 1.08, .045, 2.02), at=FOUR, keep=2, dens=.7)
    door.onto(L.join(*[box(.52, 1.428, z, 1.04, .012, .10, .003, 1) for z in (1.30, 2.20, 3.10)], strut((.06, 1.43, 1.34), (1.0, 1.43, 2.16), .012, .09, .003), strut((.06, 1.43, 3.06), (1.0, 1.43, 2.24), .012, .09, .003), tube([(.06, 1.44, 1.95), (.06, 1.475, 1.98), (.06, 1.475, 2.22), (.06, 1.44, 2.25)], .013, 6)), iron)
    m.add(L.join(box(1.05, 1.425, 3.235, 2.2, .03, .05, .004, 1), box(1.05, 1.42, 1.17, 2.2, .06, .03, .004, 1)), iron, low=L.join(box(1.05, 1.425, 3.235, 2.2, .03, .05), box(1.05, 1.42, 1.17, 2.2, .06, .03)), at=FOUR, keep=0, dens=.4)
    arch = [(-1.36, top), (1.36, top), (1.0, top + .17), (.55, top + .27), (0, top + .31), (-.55, top + .27), (-1.0, top + .17)]
    wall = [(-1.36, 1.18), (1.36, 1.18), *arch[1:], (-1.36, top)]
    end = m.add(slab(wall, 4.035, 4.085, 'yz', .004, 1), planking(col, 'y'), low=slab(wall, 4.035, 4.085, 'yz'), at=BOTH, keep=2, dens=.7)
    m.add(L.join(*[box(4.115, y, 2.25, .06, .10, 2.15, .008, 1) for y in (-.70, .70)]), iron, low=L.join(*[box(4.115, y, 2.25, .06, .10, 2.15) for y in (-.70, .70)]), at=BOTH, keep=1, dens=.4)
    end.onto(L.join(*[box(4.09, 0, z, .012, 2.7, .08, .003, 1) for z in (1.24, 3.20)]), iron)

    def felt(t):
        c, r, me, h = L.cloth(t, 0x55534d, 0, .75, .4, .92)
        seam = groove(((t.x / .92 + .5) % 1 - .5) * .92, .012)
        patch = ss(.62, .64, t.n1 * .5 + t.chip * .55)
        return mix(c * (1 - .35 * seam)[:, None], hexc(0x6f4a38) * (.8 + .4 * t.n36)[:, None], .7 * patch), r, me, h + .002 * seam

    def roof(n, k, e=0.0):
        ys = np.linspace(1.44, 0, k + 1)
        o = L.outward(L.grid([[(x, y, top + .33 - .31 * (y / 1.36) ** 2.1 - .006 * math.sin(x * 5) * (n > 4)) for y in ys] for x in np.linspace(0, 4.20, n + 1)]))
        if sum(f.normal.z * f.area for f in o.data.polygons) < 0:
            L.flip(o)
        return o
    m.add(L.k.modifier(roof(40, 20), 'SOLIDIFY', thickness=.03, offset=-1), felt, low=L.k.modifier(roof(1, 5), 'SOLIDIFY', thickness=.035, offset=-1), at=FOUR, keep=2, dens=.45, angle=60)
    lettering(m, 1.37, [(2.50, 2.52, .80, .62, ('G 10', '24 817'), .19, 'arialbd.ttf'), (3.50, 1.62, .62, .24, ('Ladegewicht 15 t', 'Bodenfläche 21,3 m²'), .058, 'arial.ttf')], col)


def tipper(m):
    col = 0x4a4d4a
    plate = lambda t: L.enamel(t, col, .85, .5, .6, .4, -1, groove(((t.x / 1.05 + .5) % 1 - .5) * 1.05, .006) * .6, fade=.6)
    inner = lambda t: L.steel(t, 0x5a4538, 1.1, .5, 0, 0, .3)
    prof = [(.42, 1.22), (.62, 1.30), (1.30, 2.06), (1.34, 2.52)]
    skin = lambda n: L.shell(outward_up(L.grid([[(x, y, z) for y, z in prof] for x in np.linspace(-3.72, 3.72, n)])), .02)
    a, b = L.split(skin(9))
    c, d = L.split(skin(2))
    m.add(a, plate, low=c, mirror=True, keep=2, dens=.7, angle=30)
    m.add(b, inner, low=d, mirror=True, keep=1, dens=.2, angle=30)
    end = [(-.42, 1.22), (.42, 1.22), (.62, 1.30), (1.30, 2.06), (1.34, 2.52), (-1.34, 2.52), (-1.30, 2.06), (-.62, 1.30)]
    m.add(slab(end, 3.70, 3.735, 'yz', .004, 1), plate, low=slab(end, 3.70, 3.735, 'yz'), at=BOTH, keep=2, dens=.6)
    rib = lambda bev: L.join(*[strut((0, y0 + .035, z0), (0, y1 + .035, z1), .07, .06, bev, (1, 0, 0)) for (y0, z0), (y1, z1) in zip(prof[1:], prof[2:])])
    m.add(rib(.006), iron, low=rib(0), at=[q @ T(x, 0, 0) for q in BOTH for x in (-3.15, -2.1, -1.05, 0, 1.05, 2.1, 3.15)], keep=1, dens=.5)
    rim = [(-3.76, -1.36, 2.53), (3.76, -1.36, 2.53), (3.76, 1.36, 2.53), (-3.76, 1.36, 2.53)]
    m.add(L.join(*[strut(rim[i], rim[(i + 1) % 4], .07, .06, .008, over=.035) for i in range(4)]), iron, low=L.join(*[strut(rim[i], rim[(i + 1) % 4], .07, .06, over=.035) for i in range(4)]), keep=2, dens=.5)
    m.add(box(0, 0, 1.15, 7.2, 1.2, .14, .01, 1), iron, low=box(0, 0, 1.15, 7.2, 1.2, .14), keep=1, dens=.15, role='rigid')
    m.add(L.join(strut((3.95, .5, 1.12), (3.74, .75, 2.3), .06, .06, .006), strut((3.95, -.5, 1.12), (3.74, -.75, 2.3), .06, .06, .006)), iron, low=L.join(strut((3.95, .5, 1.12), (3.74, .75, 2.3), .06, .06), strut((3.95, -.5, 1.12), (3.74, -.75, 2.3), .06, .06)), at=BOTH, keep=1, dens=.4)
    m.add(box(3.86, 0, 1.17, .40, 2.3, .03, .004, 1), iron, low=box(3.86, 0, 1.17, .40, 2.3, .03), at=BOTH, keep=1, dens=.3, role='rigid')
    ore(m, 3.68, 1.31, 2.34, .34, 7)
    lettering(m, 1.40, [(2.62, 2.29, .80, .30, ('Erz 40 118',), .15, 'arialbd.ttf')], col)


def outward_up(g):
    """Side plate whose outside looks down and away from the middle."""
    if sum(f.normal.y * f.area for f in g.data.polygons) < 0:
        L.flip(g)
    return g


def lumps(t):
    q = L.photo('rubble', t.x, t.y, 1.5)
    c = q * hexc(0x9a7663) * 1.7 * (.75 + .4 * t.n4)[:, None]
    c = mix(c, hexc(0x4a3830), .35 * ss(.5, .7, t.n11))
    return c * (.5 + .5 * ss(.1, .7, t.ao))[:, None], np.full(len(t), .93), np.zeros(len(t)), .05 * (q.mean(1) - .35)


def ore(m, hx, hy, z, high, seed):
    def heap(nx, ny, rough):
        rng = np.random.default_rng(seed)
        P = []
        for u in np.linspace(-1, 1, nx + 1):
            P.append([(u * hx, v * hy, z + high * (1 - abs(u) ** 3) * (1 - v * v) + .06 * math.sin(u * 7 + v * 3 + seed) * (1 - abs(u) ** 8) + rough * (rng.random() - .5) * .10 * (1 - max(abs(u), abs(v)) ** 8)) for v in np.linspace(-1, 1, ny + 1)])
        g = L.grid(P)
        if sum(f.normal.z * f.area for f in g.data.polygons) < 0:
            L.flip(g)
        return g
    m.add(heap(110, 40, 1), lumps, low=heap(max(6, round(hx * 3.2)), 6, 0), keep=2, dens=.4, role='soft', angle=50)


def bufferstop(m):
    y, hx = 1.04, .70
    rail = [(-.045, -.055), (.045, -.055), (.045, -.035), (.010, -.025), (.010, .025), (.028, .035), (.028, .055), (-.028, .055), (-.028, .035), (-.010, .025), (-.010, -.025), (-.045, -.035)]
    for p in ([(-hx - .05, .72, -.05), (hx - .32, .72, y + .02)], [(hx, .72, -.05), (hx - .16, .72, y + .10)]):
        m.add(sweep(p, rail, (0, 1, 0)), rusted, low=strut(p[0], p[1], .09, .10, up=(0, 1, 0)), mirror=True, keep=2, dens=.7, role='rigid')
    wood = lambda t: L.wood(t, 0x83725d, 'beam', 1.3, 'y', wear=.6, dust=.45, mud=.3, low=.3)

    def red(t):
        c, r, me, h = L.wood(t, 0x83725d, 'beam', 1.3, 'y', paint=0xb9ae98, wear=.55, dust=.4, mud=0, low=0)
        c2, r2, _, _ = L.wood(t, 0x83725d, 'beam', 1.3, 'y', paint=0x9a3026, wear=.55, dust=.4, mud=0, low=0)
        k = ((np.abs(t.y) + .30) % .84 < .42).astype(np.float32) * (t.nx > .5)
        return mix(c, c2, k), mix(r, r2, k), me, h
    host = m.add(box(hx - .20, 0, y, .26, 2.6, .34, .016, 2), red, low=box(hx - .20, 0, y, .26, 2.6, .34), keep=2, dens=.9, role='rigid')
    host.onto(L.join(*[box(hx - .20, s * 1.2, y, .28, .06, .36, .005, 1) for s in (1, -1)], *[lathe([(.03, 0), (.03, .02), (0, .024)], 6, 'x', (hx - .07, s * .72, y + q)) for s in (1, -1) for q in (-.1, .1)]), iron)
    m.add(lathe([(.10, 0), (.13, 0), (.13, .03), (.095, .05), (.095, .17), (.21, .20), (.225, .22), (.21, .24), (0, .255)], 28, 'x', (hx - .08, .88, y)), iron, low=lathe([(.11, 0), (.095, .17), (.225, .20), (.20, .245), (0, .255)], 9, 'x', (hx - .08, .88, y)), mirror=True, keep=2, dens=.8, role='rigid')
    beam(m, (-.30, -1.05, .26), (-.30, 1.05, .26), .24, .26, wood, .02, keep=2, dens=.6)
    beam(m, (-.45, .72, .02), (.75, .72, .02), .13, .06, rusted, keep=1, dens=.4, mirror=True)
    beam(m, (-.55, -1.0, .03), (-.55, 1.0, .03), .24, .14, wood, .012, keep=1, dens=.4)
    beam(m, (.62, -1.0, .03), (.62, 1.0, .03), .24, .14, wood, .012, keep=1, dens=.4)
    post = m.add(lathe([(.17, -.012), (.17, .012), (0, .012)], 28, 'x', (hx - .20, 0, y + .42)), lambda t: disc(t, y + .42), low=lathe([(0, -.012), (.17, -.012), (.17, .012), (0, .012)], 12, 'x', (hx - .20, 0, y + .42)), keep=1, dens=1.0)
    post.onto(lathe([(0, -.012), (.17, -.012)], 28, 'x', (hx - .20, 0, y + .42)), lambda t: L.enamel(t, 0x2a2a2a, .6))
    beam(m, (hx - .22, 0, y + .15), (hx - .22, 0, y + .30), .03, .03, iron, keep=0, dens=.4)


def disc(t, z):
    rad = np.hypot(t.y, t.z - z)
    c, r, m, h = L.enamel(t, 0xb4ab98, .6, .4, .3, 0, 0)
    c2, r2, _, _ = L.enamel(t, 0x9a2c22, .6, .4, .3, 0, 0)
    return mix(c, c2, ss(.110, .105, rad)), r, m, h


def signal(m):
    H = 7.2
    w = lambda z: .17 - .075 * z / H
    paint = lambda t: L.enamel(t, 0x6f7670, .7, .5, .4, .4, .6, fade=.5)
    angle = [(-.022, -.022), (.022, -.022), (.022, -.015), (-.015, -.015), (-.015, .022), (-.022, .022)]
    m.add(sweep([(w(.25), w(.25), .25), (w(H), w(H), H)], angle, (0, 1, 0)), paint, low=strut((w(.25), w(.25), .25), (w(H), w(H), H), .042, .042), at=[R('Z', a) for a in (0, 90, 180, 270)], keep=2, dens=.5, role='rigid')
    n, zs = 11, np.linspace(.35, H - .15, 12)
    zig = lambda sec: L.join(*[sweep([((-1) ** i * w(zs[i]), w(zs[i]), zs[i]), ((-1) ** (i + 1) * w(zs[i + 1]), w(zs[i + 1]), zs[i + 1])], sec, (0, 1, 0), caps=False) for i in range(n)])
    m.add(zig([(-.018, -.004), (.018, -.004), (.018, .004), (-.018, .004)]), paint, low=zig([(-.020, -.006), (.020, -.006), (0, .010)]), at=[R('Z', a) for a in (0, 90, 180, 270)], keep=1, dens=.5, role='rigid')
    m.add(box(0, 0, .06, .72, .72, .70, .03, 2), lambda t: concrete(t), low=box(0, 0, .06, .72, .72, .70), keep=1, dens=.4, role='rigid')
    m.add(L.join(lathe([(.10, H), (.10, H + .02), (.03, H + .05), (.045, H + .10), (.03, H + .15), (0, H + .26)], 20, 'z')), paint, low=lathe([(.10, H), (.035, H + .06), (0, H + .24)], 5, 'z'), keep=1, dens=.5, role='rigid')
    z = H - .55

    def arm(t):
        c, r, me, h = L.enamel(t, 0x9c2a20, .5, .35, .3, 0, 0, fade=.3)
        w2, r2, _, _ = L.enamel(t, 0xc9c2af, .5, .35, .3, 0, 0, fade=.3)
        rad = np.hypot(t.x - 1.66, t.z)
        k = np.where(t.x > 1.42, ss(.155, .150, rad), ss(.055, .050, np.abs(t.z)) * (t.x > .12)) * (t.ny < -.5)
        back = (t.ny > .5) * 1.0
        c = mix(mix(c, w2, k), w2, back)
        return mix(c, hexc(0x1d1d1d), back * ss(.055, .050, np.abs(t.z)) * (t.x < 1.42)), r, me, h
    outline = [(-.26, -.09), (1.44, -.125), *[(1.66 + .23 * math.cos(a), .23 * math.sin(a)) for a in np.linspace(-2.55, 2.55, 14)], (1.44, .125), (-.26, .09)]
    small = [(-.26, -.09), (1.46, -.125), *[(1.66 + .23 * math.cos(a), .23 * math.sin(a)) for a in np.linspace(-2.4, 2.4, 7)], (1.46, .125), (-.26, .09)]
    m.add(slab(outline, -.012, .012, 'xz', .003, 1), arm, low=slab(small, -.012, .012, 'xz'), at=T(0, -.20, z), keep=2, dens=1.4)
    lamp = m.add(L.join(box(-.30, -.16, z, .20, .22, .30, .02, 2), lathe([(.06, 0), (.07, .05), (.03, .09), (0, .09)], 14, 'z', (-.30, -.16, z + .15))), lambda t: L.enamel(t, 0x1b1c1d, .4, .5), low=box(-.30, -.16, z, .20, .22, .32), keep=1, dens=.8)
    lamp.onto(lathe([(.075, 0), (.08, .03), (.06, .04), (0, .055)], 20, 'y', (-.30, -.27, z)), L.lamp)
    m.add(L.join(*[tube([(s * .15, .30, .30), (s * .15, .24, H - .9)], .012, 6) for s in (1, -1)]), paint, low=L.join(*[tube([(s * .15, .30, .30), (s * .15, .24, H - .9)], .015, 3, caps=False) for s in (1, -1)]), keep=1, dens=.3, role='rigid')
    m.add(tube([(-.15, 0, 0), (.15, 0, 0)], .010, 6), paint, low=tube([(-.15, 0, 0), (.15, 0, 0)], .013, 3, caps=False), at=[T(0, .30 - .06 * z1 / H, z1) for z1 in np.arange(.65, H - 1.0, .36)], keep=0, dens=.5, role='rigid')
    rod(m, [(.05, -.20, .9), (-.06, -.20, z)], .008, iron, keep=0, dens=.3)
    m.add(L.join(lathe([(.11, -.02), (.12, 0), (.11, .02), (.03, .02), (0, .025)], 24, 'y', (.02, -.20, .95)), strut((.02, -.20, .95), (.30, -.20, .72), .03, .04, .004), box(.30, -.20, .72, .16, .10, .16, .01, 1)), iron, low=L.join(lathe([(0, -.02), (.12, 0), (0, .025)], 7, 'y', (.02, -.20, .95)), box(.30, -.20, .72, .16, .10, .16)), keep=0, dens=.5, role='rigid')


def concrete(t):
    q = L.boxed('concrete', t, 1.5)
    c = q * (.75 + .35 * t.n4)[:, None]
    c, r = L.grime(t, c, .9, .5, .7, .4)
    return c, r, np.zeros(len(t)), .004 * (q.mean(1) - .4)


def mast(m, lamp):
    H = 7.8
    paint = lambda t: L.enamel(t, 0x3a4a41, .6, .45, .35, .5, 1.0, fade=.5)
    pole = [(.19, -.5), (.19, .04), (.165, .07), (.15, .12), (.15, .86), (.17, .90), (.17, .95), (.12, 1.0), (.115, 1.04), (.105, 3.02), (.125, 3.05), (.125, 3.13), (.095, 3.16), (.085, 6.26), (.11, 6.29), (.11, 6.42), (.078, 6.45), (.070, 7.42), (.10, 7.46), (.11, 7.52), (.06, 7.58), (.045, 7.66), (.02, 7.74), (0, 7.8)]
    host = m.add(lathe(pole, 32, 'z'), paint, low=lathe([(.19, -.5), (.17, .10), (.155, .92), (.11, 1.02), (.075, 7.42), (.105, 7.50), (0, 7.8)], 9, 'z'), keep=2, dens=1.1, role='rigid')
    host.onto(L.join(*[sweep([(math.cos(a) * .15, math.sin(a) * .15, .16), (math.cos(a) * .15, math.sin(a) * .15, .82)], [(-.012, -.008), (.012, -.008), (.008, .010), (-.008, .010)], (0, 0, 1)) for a in np.linspace(0, math.tau, 13)[:-1]]), paint)
    m.add(tube([(0, 0, 6.35), (4.7, 0, 6.45)], .032, 14), paint, low=tube([(0, 0, 6.35), (4.7, 0, 6.45)], .035, 5), keep=2, dens=.6, role='rigid')
    m.add(tube([(0, 0, H - .42), (4.4, 0, 6.47)], .010, 6), iron, low=tube([(0, 0, H - .42), (4.4, 0, 6.47)], .012, 3, caps=False), keep=1, dens=.4, role='rigid')
    curl = L.curve([(.10, 0, 5.55), (.22, 0, 5.75), (.62, 0, 6.05), (.95, 0, 6.35)], .05)
    ring = [(.36 + .15 * math.cos(a) * (1 - i / 40), 0, 6.16 + .15 * math.sin(a) * (1 - i / 40)) for i, a in enumerate(np.linspace(.3, .3 + math.pi * 2.6, 27))]
    flat = [(-.020, -.006), (.020, -.006), (.020, .006), (-.020, .006)]
    m.add(L.join(sweep(curl, flat, (0, 1, 0)), sweep(ring, flat, (0, 1, 0))), paint, low=L.join(sweep([(.10, 0, 5.55), (.62, 0, 6.05), (.95, 0, 6.35)], flat, (0, 1, 0)), sweep(ring[::5], flat, (0, 1, 0))), keep=1, dens=.7, role='rigid')
    pot = [(.012, 6.45), (.012, 6.36), (.035, 6.34), (.038, 6.29), (.018, 6.27), (.038, 6.24), (.038, 6.19), (.014, 6.17), (.012, 6.10), (.022, 6.08), (.022, 6.04), (0, 6.04)]
    m.add(lathe(pot, 18, 'z', (4.5, 0, 0)), lambda t: (np.broadcast_to(hexc(0x5e3524), (len(t), 3)) * (.75 + .5 * t.n11)[:, None], np.full(len(t), .28), np.zeros(len(t)), np.zeros(len(t))), low=lathe([(.014, 6.45), (.038, 6.32), (.038, 6.19), (.014, 6.12), (0, 6.04)], 6, 'z', (4.5, 0, 0)), keep=1, dens=1.2, role='rigid')
    m.add(L.join(lathe([(.03, 6.33), (.055, 6.34), (.055, 6.42), (.03, 6.44)], 16, 'z', (4.7, 0, 0)), lathe([(0, -.04), (.05, 0), (0, .04)], 14, 'x', (4.74, 0, 6.45))), paint, low=lathe([(0, -.04), (.05, 0), (0, .04)], 5, 'x', (4.74, 0, 6.45)), keep=0, dens=.6, role='rigid')
    plate = lambda t: L.enamel(t, 0xb8b29e, .5, .4, .3, 0, 0, np.maximum(A.write(t.x, t.z, '47', 0, 2.1, .10), groove(np.maximum(np.abs(t.x) - .08, np.abs(t.z - 2.1) - .07) + .008, .003)))
    m.add(box(0, -.122, 2.1, .16, .01, .14, .002, 1), plate, low=box(0, -.122, 2.1, .16, .012, .14), keep=0, dens=1.4)
    if lamp:
        m.add(L.join(tube([(0, 0, 6.35), (-.45, 0, 6.46), (-.88, 0, 6.42), (-.90, 0, 6.28)], .026, 12), tube([(-.08, 0, 5.95), (-.50, 0, 6.42)], .012, 6)), paint, low=L.join(tube([(0, 0, 6.35), (-.45, 0, 6.46), (-.88, 0, 6.42), (-.90, 0, 6.28)], .028, 4), tube([(-.08, 0, 5.95), (-.50, 0, 6.42)], .014, 3, caps=False)), keep=2, dens=.6, role='rigid')
        shade = m.add(lathe([(.035, 6.32), (.05, 6.26), (.09, 6.20), (.21, 6.05), (.215, 6.00), (.20, 6.01), (.09, 6.17), (0, 6.18)], 32, 'z', (-.90, 0, 0)), lambda t: L.enamel(t, 0x2f3c36, .5, .35, .3, 0, 0), low=lathe([(.04, 6.32), (.09, 6.20), (.215, 6.02), (0, 6.03)], 10, 'z', (-.90, 0, 0)), keep=2, dens=1.0, role='rigid')
        shade.onto(lathe([(.20, 6.03), (0, 6.03)], 32, 'z', (-.90, 0, 0)), lambda t: L.enamel(t, 0xb7b3a2, .3, .3, .2, 0, 0))
        m.add(lathe([(.13, 6.04), (.125, 5.96), (.08, 5.88), (0, 5.85)], 24, 'z', (-.90, 0, 0)), lambda t: (np.broadcast_to(hexc(0xcfc9b2), (len(t), 3)) * (.85 + .2 * t.n11)[:, None], np.full(len(t), .25), np.zeros(len(t)), np.zeros(len(t))), low=lathe([(.13, 6.04), (.08, 5.88), (0, 5.85)], 8, 'z', (-.90, 0, 0)), keep=1, dens=1.0, role='rigid')


def fallen(path, turn=90, high=.10):
    """Bends a standing pole along `path` = (forward, up) by its height: the stump stays, the rest lies towards +X; what pointed to +X lies sideways."""
    p = L.curve(np.c_[np.array(path, float), np.zeros(len(path))], .05)[:, :2]
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]

    def fn(a, roles):
        w = np.array(R('Z', turn))[:3, :3]
        q = a.p.reshape(-1, 3) @ w.T
        z = np.clip(q[:, 2], 0, s[-1])
        px, pz = np.interp(z, s, p[:, 0]), np.interp(z, s, p[:, 1])
        dx, dz = np.interp(z + .05, s, p[:, 0]) - np.interp(z - .05, s, p[:, 0]), np.interp(z + .05, s, p[:, 1]) - np.interp(z - .05, s, p[:, 1])
        l = np.maximum(np.hypot(dx, dz), 1e-9)
        dx, dz = dx / l, dz / l
        extra = q[:, 2] - z
        out = np.c_[px + q[:, 0] * dz + extra * dx, q[:, 1], pz - q[:, 0] * dx + extra * dz]
        out[:, 2] += .05 * np.sin(out[:, 0] * 1.3) * ss(1.0, 3.0, out[:, 0])
        out[:, 2] = np.where(q[:, 2] > .2, np.maximum(out[:, 2], .015 + .02 * np.abs(np.sin(out[:, 1] * 3 + out[:, 0]))), out[:, 2])
        a.p = out.reshape(-1, 3, 3)
        return a
    return fn


def flat(v, top):
    def height(x, y):
        return top * (.78 + .10 * np.sin(x * 2.3 + v) + .08 * np.sin(x * 6.1 + y * 5 + v * 2) + .08 * np.sin(y * 6 + v))
    return height


def build():
    wagons = [L.Model(f'wagon{i}') for i in range(3)]
    base = running(wagons[0])
    for m, make in zip(wagons, (open_wagon, closed_wagon, tipper)):
        m.parts = list(base)
        make(m)
    stop, s0, m0, m1 = (L.Model(n) for n in ('stop', 'signal', 'mast0', 'mast1'))
    bufferstop(stop)
    signal(s0)
    mast(m0, False)
    mast(m1, True)
    m1.parts = m0.parts + m1.parts[len(m0.parts):]
    return wagons + [stop, s0, m0, m1]


def main():
    L.k.reset()
    kind = L.flag('--kind')
    if kind:
        end, more = {'wagon': (1600, {}), 'bufferstop': (600, {}), 'signal': (1200, dict(topple=True)), 'mast': (900, dict(topple=True))}[kind]
        L.merge(kind, end, share=['rail'], **more)
        return
    sheet = L.baked('rail', 'rail', build, ao_reach=.8, budget={**{f'wagon{i}': 'machine' for i in range(3)}, **dict.fromkeys(('stop', 'signal', 'mast0', 'mast1'), 'small')})
    wagons, (stop, s0, m0, m1) = sheet.models[:3], sheet.models[3:]
    arm = next(p for p in s0.parts if p.dens == 1.4)
    name = lambda obs, v: [rename(o, f'{v}_lod{j}') for j, o in enumerate(obs)]
    out = []
    for i, m in enumerate(wagons):
        out += name(sheet.levels(m), f'v{i}') + L.crushed(sheet, m, flat(i, .45), i, .2, f'v{i}x', floor=.80, wheel=.4)
    L.write_raw('wagon', 'civil', out)
    L.write_raw('bufferstop', 'civil', name(sheet.levels(stop), 'v0') + L.crushed(sheet, stop, flat(0, .34), 0, .12, 'v0x', floor=.1))
    out = []
    spin = next(i for i, (_, p) in enumerate(sheet.parts) if p is arm)

    def lift(a, roles):
        k = a.pid == spin
        return L.cat([a.pick(~k), a.pick(k).at(T(0, 0, 6.65) @ R('Y', -42) @ T(0, 0, -6.65))])
    out += name(sheet.levels(s0), 'v0') + L.changed(sheet, s0, 'v1', lift, 99)
    bent = fallen([(0, 0), (.02, .30), (.16, .52), (.55, .42), (1.0, .24), (2.5, .22), (7.4, .16)])
    out += L.changed(sheet, s0, 'v0x', bent, .5) + L.changed(sheet, s0, 'v1x', lambda a, r: bent(lift(a, r), r), .5)
    L.write_raw('signal', 'civil', out)
    out = []
    bent = fallen([(0, 0), (.02, .50), (.20, .82), (.70, .62), (1.3, .20), (3.0, .13), (8.2, .10)])
    for i, m in enumerate((m0, m1)):
        out += name(sheet.levels(m), f'v{i}') + L.changed(sheet, m, f'v{i}x', bent, .5)
    L.write_raw('mast', 'civil', out)


def rename(o, name):
    o.name = o.data.name = name
    return o


if __name__ == '__main__':
    main()
