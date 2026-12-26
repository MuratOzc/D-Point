"""Three-ton lorry of about 1938. v0 canvas tilt, v1 flatbed with sawn timber, v3 fuel tanker, one cab and chassis for all; v2 (burnt) comes from art/props/wrecks.
tools/blender.ps1 -Do ' -b --factory-startup -P art/props/civil/lorry.py -- --sheet a', then without --sheet to put the kind together; look.py shows it."""
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import auto as A  # noqa: E402
import car as C  # noqa: E402
import lib as L  # noqa: E402
from lib import R, T, box, cut, groove, hexc, lathe, line, mix, move, rounded, slab, ss, sweep, tube  # noqa: E402

CAB, BLACK, IRON = 0x8b846b, 0x1b1c1d, 0x34312e
GREEN, OXIDE = (.52, .74, .70), (.90, .46, .36)
iron = lambda t: L.steel(t, IRON, .65, .4, .8, .75, .25)


def plain(m, x, y, z, sx, sy, sz, paint, bev=.006, **kw):
    """Box with worn edges on a box of 12 triangles."""
    kw.setdefault('role', 'rigid')
    return m.add(box(x, y, z, sx, sy, sz, bev, 2), paint, low=box(x, y, z, sx, sy, sz), **kw)


def chassis(m):
    plain(m, -.03, .42, .74, 6.02, .07, .16, iron, mirror=True, keep=2, dens=.35)
    plain(m, 0, 0, .74, .08, .80, .12, iron, at=[T(x, 0, 0) for x in (-2.95, -1.0, .30, 2.70)], keep=0, dens=.2)
    axle = [(-.86, .465), (-.20, .465), (.20, .465), (.86, .465)]
    m.add(L.join(tube([(-1.45, y, z) for y, z in axle], .055, 14), lathe([(0, -.17), (.10, -.15), (.17, -.05), (.17, .05), (.10, .15), (0, .17)], 20, 'x', (-1.45, 0, .465))), iron, low=L.join(tube([(-1.45, -.86, .465), (-1.45, .86, .465)], .06, 5, caps=False), lathe([(0, -.17), (.17, 0), (0, .17)], 8, 'x', (-1.45, 0, .465))), keep=0, dens=.25, role='rigid')
    m.add(sweep([(2.10, y, z) for y, z in ((-.80, .47), (-.62, .47), (-.5, .40), (.5, .40), (.62, .47), (.80, .47))], [(-.03, -.045), (.03, -.045), (.03, .045), (-.03, .045)]), iron, low=box(2.10, 0, .43, .06, 1.6, .09), keep=0, dens=.2, role='rigid')
    leaf = L.join(*[box(0, 0, -.018 * i, 1.0 - .13 * i, .065, .014, .002, 1) for i in range(6)])
    m.add(leaf, iron, low=box(0, 0, -.045, .86, .065, .10), at=[T(2.10, .42, .60), T(-1.45, .50, .60)], mirror=True, keep=0, dens=.35, role='rigid')
    m.add(tube([(1.2, 0, .70), (-1.3, 0, .52)], .04, 12), iron, low=tube([(1.2, 0, .70), (-1.3, 0, .52)], .045, 4, caps=False), keep=0, dens=.15, role='rigid')
    m.add(L.join(tube([(1.4, -.30, .62), (.2, -.30, .60), (-.55, -.30, .60)], .026, 8), lathe([(0, -.32), (.075, -.31), (.085, -.28), (.085, .28), (.075, .31), (0, .32)], 16, 'x', (-.35, -.30, .60)), tube([(-.6, -.30, .60), (-.9, -.42, .55), (-1.0, -.95, .52)], .026, 8)), iron,
          low=L.join(tube([(1.4, -.30, .62), (-.9, -.32, .59), (-1.0, -.95, .52)], .028, 4), lathe([(0, -.32), (.085, -.28), (.085, .28), (0, .32)], 6, 'x', (-.35, -.30, .60))), keep=0, dens=.2, role='rigid')
    tank = plain(m, -.22, .80, .72, .62, .36, .34, lambda t: L.enamel(t, BLACK, .6, .4, .5, .9, .7), .05, keep=1, dens=.5)
    tank.onto(L.join(*[box(x, .80, .72, .04, .375, .355, .05, 2) for x in (-.40, -.04)], lathe([(0, .07), (.045, .065), (.045, 0)], 16, 'z', (-.22, .92, .885))), iron)
    chest = plain(m, -.20, -.80, .71, .56, .34, .32, lambda t: L.wood(t, 0x7c6d57, 'planks', 1.5, 'x', .10, 'z', wear=.6), .008, keep=1, dens=.5)
    chest.onto(L.join(*[box(x, -.975, .80, .035, .012, .13, .003, 1) for x in (-.36, -.04)], box(-.20, -.978, .80, .06, .02, .07, .004, 1)), iron)
    plain(m, -2.03, .81, .68, .02, .44, .44, lambda t: L.dark(t, 0x232120), mirror=True, keep=0, dens=.3)


def cab(m):
    st = [(.36, .82, 1.48, 2.06, .84, .885, .05, 6), (.39, .80, 1.48, 2.13, .86, .905, .05, 6), (.55, .80, 1.48, 2.175, .87, .915, .055, 5.5), (.95, .80, 1.48, 2.19, .875, .92, .06, 5.2), (1.28, .80, 1.48, 2.165, .875, .92, .07, 5.0), (1.44, .80, 1.475, 2.09, .87, .91, .08, 4.6),
          (1.54, .81, 1.47, 1.90, .85, .89, .07, 4.0), (1.63, .82, 1.46, 1.63, .81, .85, .04, 3.4), (1.72, .84, 1.44, 1.545, .72, .76, .02, 2.8), (1.94, .87, 1.38, 1.505, .55, .61, 0, 2.5), (2.40, .89, 1.32, 1.47, .42, .475, 0, 2.4), (2.82, .91, 1.27, 1.43, .325, .375, 0, 2.4), (2.88, .92, 1.25, 1.41, .295, .345, 0, 2.4)]
    s = A.Skin(st, 5, 5, 15, caps=(True, True))
    side = rounded([(.60, 1.52), (1.47, 1.52), (1.36, 2.00), (.60, 2.00)], [.04, .05, .07, .06], 4)
    screen = rounded([(.035, 1.63), (.74, 1.63), (.69, 1.985), (.035, 1.995)], [.02, .06, .06, .02], 4)
    back = rounded([(-.33, 1.64), (.33, 1.64), (.33, 1.93), (-.33, 1.93)], .06, 4)
    cut(s.ob, slab(side, -1.4, 1.4), slab(screen, 1.25, 1.9, 'yz'), slab([(-y, z) for y, z in screen], 1.25, 1.9, 'yz'), slab(back, .2, .6, 'yz'))

    def lines(t):
        d = C.side_only(t, line(t, [(1.58, 1.52), (1.58, .84), (.50, .84), (.50, 2.06), (1.40, 2.06), (1.58, 1.52)]))
        d = np.minimum(d, np.where((t.x > 1.8) & (t.nz > -.2), np.abs(t.y) + .002, 9))
        d = np.minimum(d, np.where((t.x > 1.7) & (np.abs(t.ny) > .2), np.minimum(line(t, [(1.80, 1.31), (2.84, 1.19)]), line(t, [(1.78, .86), (1.82, 1.52)])), 9))
        return np.minimum(d, np.where(t.nx < -.6, np.abs(t.z - 1.47), 9))
    body = A.finish(m, s, C.body_paint(CAB, lines, lambda t: A.louvres(t, 1.98, 2.68, .98, 1.17, 12, tilt=.1), low=.95, wear=.6, fade=.7), C.lining(0x6b6552), share=2.2, dens=1.1)
    seal = lambda t: L.dark(t, 0x232323, .6)
    s.window(m, body, side, 'side', seal)
    s.window(m, body, screen, 'ahead', seal)
    s.window(m, body, back, 'back', seal, mirror=False)
    body.onto(L.join(*[tube([(.475, .925, z - .05), (.475, .925, z + .05)], .012, 8) for z in (.98, 1.38, 1.85)], box(1.56, .925, 1.62, .018, .018, .12, .003, 1)), lambda t: L.enamel(t, CAB, .6, .4, .4, 0, 0))
    A.handle(body, (.66, *s.cast((.66, 3, 1.40), (0, -1, 0))[0][1:]))
    body.onto(tube([s.cast((3, y, z), (-1, 0, 0))[0] + np.array([.012, 0, 0]) for y, z in ((.40, 1.64), (.26, 1.79), (.12, 1.93))], .006, 6), lambda t: L.dark(t, 0x111111))
    guard = A.guard([(2.80, .60), (2.765, .82), (2.56, 1.02), (2.18, 1.10), (1.84, 1.03), (1.60, .84), (1.42, .66), (1.32, .575)], .46, 1.04)
    A.add_guard(m, guard, lambda t: L.enamel(t, BLACK, .55, .32, .5, .95, .8), C.under_paint)
    C.step(m, .80, .905, .56, 1.06, .26)
    plain(m, .80, .74, .66, .95, .03, .20, lambda t: L.enamel(t, BLACK, .5, .5, .4, .9, .8), .006, mirror=True, keep=0, dens=.25)
    shield = [(.80, .19), (.88, .25), (1.05, .285), (1.22, .28), (1.33, .235), (1.40, .15), (1.425, .03)]
    outline = [(-w, z) for z, w in shield] + [(w, z) for z, w in shield[::-1]]
    grille = m.add(slab(rounded(outline, .02, 3), 2.84, 2.94, 'yz'), lambda t: L.dark(t, 0x100f0e), low=slab(L.curve(np.array(outline) * (1.05, 1), .15, True), 2.82, 2.965, 'yz'), keep=2, dens=1.1)
    grille.onto(sweep([(2.952, y, z) for y, z in L.curve(outline, .03, True)], [(-.022, -.03), (.022, -.03), (.018, .016), (-.018, .016)], (1, 0, 0), True), lambda t: L.enamel(t, CAB, .6, .35, .4, .6, .8))
    C.grille_bars(grille, 2.95, shield, 7)
    grille.onto(L.join(box(2.955, 0, 1.12, .02, .022, .58, .006, 2), box(2.962, 0, 1.33, .02, .16, .05, .012, 2)), C.chrome)
    A.lamp(m, 2.70, .66, 1.12, .105, CAB, .20, n=10)
    plain(m, 2.62, .66, .98, .03, .03, .12, iron, .006, mirror=True, keep=0, dens=.2)
    paint = lambda t: L.enamel(t, BLACK, .7, .45, .5, .9, .9)
    C.chrome_bumper(m, 3.14, None, .60, 1.0, .14, 0, paint, .05)
    plain(m, 3.0, .42, .66, .26, .06, .12, iron, .01, mirror=True, keep=0, dens=.2)
    A.plate(m, 3.165, .60, 'WR 20815', w=.5, h=.115, y=0)
    arm = L.join(tube([(1.50, .90, 1.60), (1.56, 1.10, 1.66), (1.56, 1.13, 1.74)], .008, 6), lathe([(0, -.014), (.075, -.012), (.082, 0), (.075, .008), (0, .008)], 20, 'x', (1.56, 1.13, 1.80)))
    m.add(arm, lambda t: L.enamel(t, BLACK, .4, .4), low=L.join(tube([(1.50, .90, 1.60), (1.56, 1.13, 1.74)], .010, 3), lathe([(0, -.012), (.08, 0), (0, .008)], 8, 'x', (1.56, 1.13, 1.80))), mirror=True, keep=0, dens=.4)
    A.seat(m, .72, 0, 1.50, 1.14, .56, .46, 0x4b3a2c, 10)
    plain(m, 1.50, 0, 1.44, .08, 1.50, .20, C.dashboard, .02, keep=0, dens=.3, role='soft')
    A.steering(m, 1.16, .40, 1.58, .22, 40, .42)
    m.add(slab([(.42, .80), (1.6, .80), (1.7, .45), (1.7, -.45), (1.6, -.80), (.42, -.80)], .84, .87, 'xy'), lambda t: L.dark(t, 0x211f1c), keep=0, dens=.08, role='rigid')


def bed(m):
    deck = lambda t: L.wood(t, 0x9a8c74, 'planks', 1.7, 'x', .155, 'y', wear=.6, dust=.6, mud=.3, low=1.3)
    plain(m, -1.465, 0, 1.105, 3.37, 2.20, .05, deck, .006, keep=2, dens=.42)
    plain(m, 0, 0, 1.03, .09, 2.12, .10, lambda t: L.wood(t, 0x77695a, 'planks', 1.5, 'y'), .008, at=[T(x, 0, 0) for x in (-3.0, -2.25, -1.45, -.65, .10)], keep=0, dens=.3)
    plain(m, -1.465, .42, .90, 3.37, .09, .16, lambda t: L.wood(t, 0x77695a, 'planks', 1.5, 'x'), .008, mirror=True, keep=1, dens=.2)
    board = lambda t: L.wood(t, 0x9a8c74, 'planks', 1.7, 'x', .138, 'z', paint=0x6f6b56, wear=.62, mud=.5, low=1.4)
    side = plain(m, -1.465, 1.085, 1.345, 3.36, .032, .43, board, .005, mirror=True, keep=2, dens=.8)
    straps = [box(x, s, 1.33, .05, .012, .46, .003, 1) for x in (-2.85, -1.93, -1.0, -.08) for s in (1.106, 1.064)] + [lathe([(0, -.045), (.016, -.045), (.016, .045), (0, .045)], 10, 'x', (x, 1.112, 1.135)) for x in (-2.85, -1.93, -1.0, -.08)]
    side.onto(L.join(*straps), iron)
    end = lambda t: L.wood(t, 0x9a8c74, 'planks', 1.7, 'y', .138, 'z', paint=0x6f6b56, wear=.62, mud=.5, low=1.4)
    back = plain(m, -3.155, 0, 1.345, .032, 2.18, .43, end, .005, keep=2, dens=.8)
    back.onto(L.join(*[box(-3.176, y, 1.33, .012, .05, .46, .003, 1) for y in (-.8, 0, .8)]), iron)
    plain(m, .205, 0, 1.345, .032, 2.18, .43, end, .005, keep=2, dens=.4)
    A.plate(m, -3.20, 1.02, 'WR 20815', False, w=.5, h=.115, y=-.45)
    C.lights_rear(m, -3.17, .92, 1.02, .042)


HOOP = [(1.118, 1.40), (1.122, 1.62), (1.112, 2.10), (1.02, 2.40), (.78, 2.565), (.40, 2.645), (0, 2.67)]


def tilt(nu, nv, folds):
    """Half of the canvas: from the hem over a hoop to the ridge, hanging a little between the hoops."""
    prof = L.curve(np.c_[np.array(HOOP), np.zeros(len(HOOP))], .02)[:, :2]
    q = np.linspace(0, len(prof) - 1, nv + 1)
    prof = np.c_[np.interp(q, np.arange(len(prof)), prof[:, 0]), np.interp(q, np.arange(len(prof)), prof[:, 1])]
    d = np.gradient(prof, axis=0)
    out = np.c_[d[:, 1], -d[:, 0]]
    out /= np.linalg.norm(out, axis=1)[:, None]
    P = []
    for u in np.linspace(0, 1, nu + 1):
        x, bay = .205 - u * 3.40, abs(math.sin(u * math.pi * 4))
        w = ss(1.45, 1.75, prof[:, 1]) * ss(0, .25, prof[:, 0])
        dip = -.045 * bay ** .8 * ss(1.5, 2.2, prof[:, 1])
        if folds:
            f = (u * 4) % 1
            dip = dip + w * bay * (.010 * np.sin(prof[:, 1] * 9 + f * 15) + .007 * np.sin(prof[:, 1] * 16 - f * 22 + math.floor(u * 4) * 2)) + .012 * ss(1.7, 1.42, prof[:, 1]) * math.sin(u * 62) * np.ones(len(prof))
        P.append(np.c_[np.full(len(prof), x), prof + out * dip[:, None]])
    return L.outward(L.grid(np.array(P)))


def facing(ob, up=True):
    if (sum(f.normal.z * f.area for f in ob.data.polygons) < 0) == up:
        L.flip(ob)
    return ob


def canvas(m):
    col = 0x7f7a5e

    def cloth(t):
        c, r, me, h = L.cloth(t, col, .0004, .55, .5, .93)
        seam = np.maximum(groove((((t.x - .205) / .85 + .5) % 1 - .5) * .85, .010), groove(t.z - 1.47, .012))
        damp = ss(.55, .75, t.streak + .25 * ss(1.9, 1.4, t.z)) * .35
        c = c * (1 - damp)[:, None] * (1 - .22 * seam)[:, None]
        return c, r, me, h + .0015 * seam
    top = m.add(facing(tilt(112, 72, True)), cloth, low=facing(tilt(8, 9, False)), mirror=True, keep=2, dens=.55, role='soft', angle=60)
    lace = []
    for i in range(12):
        x = .06 - i * .28
        lace += [tube([(x, 1.135, 1.44), (x - .14, 1.140, 1.30)], .006, 6), tube([(x - .14, 1.140, 1.30), (x - .28, 1.135, 1.44)], .006, 6), lathe([(.016, 0), (.012, .005), (.008, 0)], 12, 'y', (x, 1.133, 1.44))]
    top.onto(L.join(*lace), lambda t: L.cloth(t, 0x9a8c6c, 0, .3, .4))
    m.add(facing(tilt(8, 9, False), False), lambda t: L.cloth(t, 0x4c4836, 0, .1, .2, .95), low=facing(move(tilt(8, 9, False), T(0, -.010, -.012)), False), mirror=True, keep=1, dens=.12, role='soft', angle=60, behind=top)
    half = [(0, 1.40)] + HOOP
    m.add(slab(half, .198, .208, 'yz'), cloth, mirror=True, keep=2, dens=.4, role='soft', low=slab([half[i] for i in (0, 1, 3, 4, 5, 7)], .196, .208, 'yz'))
    flap = [(0, 2.34)] + [(1.06, 2.34), (1.02, 2.40), (.78, 2.565), (.40, 2.645), (0, 2.67)]
    host = m.add(slab(flap, -3.195, -3.205, 'yz'), cloth, mirror=True, keep=2, dens=.4, role='soft', low=slab(flap, -3.193, -3.206, 'yz'))
    host.onto(tube([(-3.205, 0, 2.355), (-3.205, 1.05, 2.355)], .045, 14), cloth)
    m.add(tube([(-3.18, y, z) for y, z in [(-a, b) for a, b in HOOP[1:]] + [(a, b) for a, b in HOOP[1:-1][::-1]]], .016, 8), iron, low=tube([(-3.18, y, z) for y, z in [(-a, b) for a, b in HOOP[1:]] + [(a, b) for a, b in HOOP[1:-1][::-1]]], .018, 3, caps=False), keep=0, dens=.3)
    plain(m, -1.45, .86, 1.50, 3.2, .34, .035, lambda t: L.wood(t, 0x8c7c62, 'planks', 1.5, 'x', .11, 'y'), .004, mirror=True, keep=0, dens=.3)


def timber(m):
    sawn = lambda t: L.wood(t, 0xb59c72, 'planks', 1.9, 'x', wear=.3, dust=.3, mud=0, low=0)
    rng = np.random.default_rng(5)
    at = []
    for row, count in enumerate((6, 6, 5)):
        for i in range(count):
            at.append(T(-1.72 + rng.uniform(-.07, .07), (i - (count - 1) / 2) * .285 + rng.uniform(-.008, .008), 1.215 + row * .185) @ R('Z', rng.uniform(-.5, .5)) @ R('X', 180 * int(rng.integers(2))) @ R('Z', 180 * int(rng.integers(2))))
    plain(m, 0, 0, 0, 2.75, .265, .165, sawn, .006, at=at, keep=2, dens=.8)
    plain(m, 0, 0, 0, .05, 1.76, .022, sawn, .003, at=[T(x, 0, z) for x in (-2.6, -.85) for z in (1.309, 1.494)], keep=0, dens=.2)
    for x in (-2.45, -1.0):
        loop = [(x, y, z) for y, z in ((-1.07, 1.50), (-.88, 1.64), (-.74, 1.685), (.74, 1.685), (.88, 1.64), (1.07, 1.50))]
        m.add(tube(L.curve(loop, .05), .012, 6), iron, low=tube(loop, .016, 3, caps=False), keep=0, dens=.25)
    crate = lambda t: L.wood(t, 0xa3906c, 'planks', 1.4, 'x', .115, 'z', wear=.5, dust=.5, mud=0, low=0)
    host = plain(m, 0, 0, .21, .40, .72, .42, crate, .006, at=[T(-.06, .55, 1.13), T(-.06, -.52, 1.13) @ R('Z', 180), T(-.05, .10, 1.55) @ R('Z', 4)], keep=1, dens=.8)
    host.onto(L.join(*[box(x, s * .365, .21, .05, .014, .42, .003, 1) for x in (-.17, .17) for s in (1, -1)], *[box(s * .205, y, .21, .014, .05, .42, .003, 1) for y in (-.33, .33) for s in (1, -1)]), crate)


def tanker(m):
    x0, a, b, z0, red = -1.475, 1.05, .67, 1.72, 0x7f3127
    prof = [(0, -1.70), (.45, -1.68), (.78, -1.63), (.93, -1.57), (.99, -1.51), (1.0, -1.46), (1.0, 1.46), (.99, 1.51), (.93, 1.57), (.78, 1.63), (.45, 1.68), (0, 1.70)]
    oval = lambda ob: L.bend(ob, lambda v: np.c_[v[:, 0] + x0, v[:, 1] * a, v[:, 2] * b + z0])

    def paint(t):
        seam = np.minimum.reduce([np.abs(t.x - x0 - q) for q in (-1.46, -.50, .46, 1.46)])
        c, r, me, h = L.enamel(t, red, .55, .36, .6, .5, 1.5, groove(seam, .005) * .7, fade=.7)
        spill = ss(.34, .10, np.minimum(np.abs(t.x + 2.2), np.abs(t.x + .75)) + .10 * (t.n11 - .5)) * ss(z0 - .5, z0 + .35, t.z) * ss(.40, .62, t.streak + .2)
        return c * (1 - .5 * spill)[:, None], mix(r, .30, spill), me, h
    ring = [(1.0, -1.46), (1.0, 1.46)]
    tank = m.add(L.halves(oval(lathe(prof, 72, 'x'))), paint, low=L.halves(oval(lathe([(0, -1.70), (.72, -1.65), (1.004, -1.47), (1.004, 1.47), (.72, 1.65), (0, 1.70)], 20, 'x'))), mirror=True, keep=2, dens=.7, role='shell', angle=40)
    for x in (-2.42, -.53):
        tank.onto(L.halves(L.bend(lathe([(1.0, -.035), (1.008, -.035), (1.008, .035), (1.0, .035)], 72, 'x'), lambda v: np.c_[v[:, 0] + x, v[:, 1] * a, v[:, 2] * b + z0])), lambda t: L.enamel(t, BLACK, .6, .45, .4, .4, 1.2))

    def patch(nu, nv, e):
        return L.grid([[(x, -(a + e) * math.cos(q), (b + e) * math.sin(q)) for x in np.linspace(-1.25, 1.25, nu + 1)] for q in np.linspace(-.25, .33, nv + 1)])

    def band(t):
        c, r, me, h = L.enamel(t, 0xb8ab8a, .65, .45, .5, .3, -1, fade=.3)
        ink = np.maximum(A.write(t.x, t.z, 'MINERALÖL', 0, .065, .20, 'arialbd.ttf'), A.write(t.x, t.z, 'Feuergefährlich  ·  Rauchen verboten', 0, -.105, .062, 'arial.ttf'))
        ink = np.maximum(ink, groove(np.maximum(np.abs(t.x) - 1.25, np.abs(t.z - .025) - .19) + .02, .005))
        return mix(c, hexc(0x4f1c17), ink * ss(.72, .55, t.chip + .1 * (t.n4 - .5)) * .85), r, me, h
    sheet = lambda *q: (lambda o: L.flip(o) if o.data.polygons[0].normal.y > 0 else o)(patch(*q))
    m.add(sheet(8, 12, .006), band, low=sheet(1, 3, .008), at=[T(x0, 0, z0), T(x0, 0, z0) @ R('Z', 180)], keep=1, dens=1.0, angle=60)
    plank = lambda t: (lambda q: (q[0], q[1], q[2], q[3] + .002 * (np.sin((t.x + t.y) * 160) * np.sin((t.x - t.y) * 160) > .3) * (t.nz > .5)))(L.steel(t, 0x4a4742, .55, .6, .2, 0))
    walk = plain(m, x0, 0, 2.415, 2.7, .40, .035, plank, .004, keep=1, dens=.45)
    walk.onto(L.join(*[box(x0, s * .205, 2.425, 2.7, .02, .06, .004, 1) for s in (1, -1)]), iron)
    dome = [(.20, 0), (.20, .07), (.235, .07), (.235, .10), (.19, .115), (.06, .13), (.05, .16), (0, .16)]
    m.add(L.join(lathe(dome, 28, 'z'), *[box(math.cos(q) * .222, math.sin(q) * .222, .085, .05, .04, .05, .006, 1) for q in (0, math.tau / 3, -math.tau / 3)]), lambda t: L.enamel(t, red, .7, .45, .6, 0, 0), low=lathe([(.20, 0), (.235, .10), (.05, .15), (0, .16)], 9, 'z'), at=[T(-2.2, 0, 2.42), T(-.75, 0, 2.42)], keep=1, dens=.6)
    rail = lambda n, r: L.join(*[tube([(-3.21, s * .17, 1.02), (-3.21, s * .17, 2.28), (-3.02, s * .17, 2.50)], r, n) for s in (1, -1)], *[tube([(-3.21, -.17, z), (-3.21, .17, z)], r * .8, n) for z in np.linspace(1.15, 2.25, 5)])
    m.add(rail(8, .016), iron, low=rail(3, .019), keep=0, dens=.4)
    plain(m, 0, 0, .98, .12, 1.60, .34, iron, .02, at=[T(x, 0, 0) for x in (-2.75, -1.475, -.20)], keep=1, dens=.25)
    skirt = lambda t: L.enamel(t, BLACK, .6, .4, .6, .9, 1.2)
    plain(m, x0, .96, 1.10, 3.30, .22, .035, skirt, .008, mirror=True, keep=2, dens=.4)
    valve = plain(m, -2.72, .84, .86, .56, .34, .40, skirt, .02, mirror=True, keep=1, dens=.6)
    valve.onto(L.join(box(-2.72, 1.012, .86, .46, .012, .30, .004, 1), box(-2.72, 1.022, .97, .07, .02, .05, .005, 2)), lambda t: L.enamel(t, red, .6, .4, .5, .8, 1.2))
    g = A.guard([(-2.02, .62), (-1.97, .82), (-1.78, .985), (-1.45, 1.04), (-1.12, .985), (-.93, .82), (-.88, .62)], .60, 1.07, ((0, .02), (.35, .0), (.7, .015), (.92, .05), (1, .10), (.99, .15)))
    A.add_guard(m, g, skirt, C.under_paint)
    A.plate(m, -3.18, .92, 'WR 31772', False, w=.5, h=.115, y=-.45)
    plain(m, -3.12, 0, .92, .08, 2.0, .14, skirt, .01, keep=1, dens=.3)
    C.lights_rear(m, -3.17, .86, .92, .042)


def running(m):
    chassis(m)
    cab(m)
    A.truck_wheel(m, [T(2.10, .845, .475)], .475, .19, .262, 0x6e6a58)
    A.truck_wheel(m, [T(-1.45, .945, .475)], .475, .185, .262, 0x6e6a58, twin=.225, nuts=8)


def make(m, v):
    """One whole variant with pieces of its own, as wrecks needs it."""
    running(m)
    if v < 3:
        bed(m)
    (canvas, timber, None, tanker)[v](m)


def flat(v):
    def height(x, y):
        h = .44 + .05 * np.sin(x * 3.1 + v) + .035 * np.sin(x * 8.3 + y * 5 + v * 2) + .04 * np.sin(y * 6 + v)
        h = h + .16 * ss(1.7, 2.0, x) * ss(2.95, 2.75, x) * ss(.45, .2, np.abs(y))
        return h + (.10 * ss(-3.0, -2.6, x) * ss(-.1, -.5, x) if v == 1 else 0)
    return height


def build():
    v0, v1, v3 = L.Model('v0'), L.Model('v1'), L.Model('v3')
    running(v0)
    base = list(v0.parts)
    body = next(p for p in base if p.share == 2.2)
    bed(v0)
    v1.share(v0, {body: GREEN})
    v3.share(v0, {body: OXIDE}, v0.parts[len(base):])
    canvas(v0)
    timber(v1)
    tanker(v3)
    return [v0, v1, v3]


def main():
    L.k.reset()
    if not L.flag('--sheet'):
        L.merge('lorry', 1100)
        return
    sheet, out = L.baked('lorry', 'a', build, ao_reach=.9), []
    for v, m in zip((0, 1, 3), sheet.models):
        out += sheet.levels(m) + L.crushed(sheet, m, flat(v), v, .17, floor=.75, wheel=.36)
    L.write_raw('lorry', 'civil', out)


if __name__ == '__main__':
    main()
