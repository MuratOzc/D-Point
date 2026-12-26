"""Cars of the 1930s to 1950s. v0 small saloon, v1 ponton saloon, v2 delivery van, v3 open tourer; v4 and v5 (burnt) come from art/props/wrecks.
tools/blender.ps1 -Do ' -b --factory-startup -P art/props/civil/car.py -- --sheet a', then without --sheet to put the kind together; look.py shows it."""
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import auto as A  # noqa: E402
import lib as L  # noqa: E402
from lib import R, T, box, cut, groove, hexc, lathe, line, mix, move, rounded, slab, ss, sweep, tube  # noqa: E402

PAINT = [0x2b363c, 0x5c2523, 0x3d5245, 0x857c64]
BLACK, DOWN = 0x1b1c1d, (0, 0, -1)
under_paint = lambda t: L.dark(t, 0x211f1c)
chrome = lambda t: L.chrome(t, .5)
lining = lambda colour: (lambda t: L.cloth(t, colour, 0, .45, .5, .85))


def grille_bars(host, x, pts, count):
    """Upright bars inside a shield outline given as half width at heights: [(z, half width), ...]."""
    z, w = np.array([p[0] for p in pts]), np.array([p[1] for p in pts])
    zs = np.linspace(z[0], z[-1], 40)
    ws = np.interp(zs, z, w)
    bars = []
    for i in range(count):
        y = (i + .5) / count * w.max()
        ok = zs[ws > y + .004]
        if len(ok) < 2:
            continue
        a, b = ok[0], ok[-1]
        bars += [box(x, s * y, (a + b) / 2, .016, .007, b - a, .002, 1) for s in (1, -1)]
    host.onto(L.join(*bars), lambda t: L.chrome(t, .55))


def body_paint(colour, lines, slots=None, strips=(), low=.55, wear=.5, fade=.5, two=None):
    """`lines(t)` = distance to the nearest panel gap; `two` = (colour, mask) of a second paint."""
    def paint(t):
        g = groove(lines(t), .0045)
        if slots is not None:
            g = np.maximum(g, slots(t) * .8)
        c, r, me, h = L.enamel(t, colour, wear, .3, .5, .7, low, g, fade=fade)
        if two:
            c2, r2, m2, h2 = L.enamel(t, two[0], wear, .3, .5, .7, low, g, fade=fade)
            k = two[1](t)
            c, r, me, h = mix(c, c2, k), mix(r, r2, k), mix(me, m2, k), mix(h, h2, k)
        return c, r, me, h
    return paint


def side_only(t, d):
    return np.where(np.abs(t.ny) > .35, d, 9)


def top_only(t, d):
    return np.where(t.nz > .3, d, 9)


def small_saloon(m):
    col = PAINT[0]
    st = [(-1.945, .47, .60, .66, .22, .27, 0, 2.2), (-1.90, .42, .64, .80, .36, .42, 0, 2.2), (-1.72, .37, .72, 1.01, .47, .54, .02, 2.3), (-1.42, .33, .83, 1.25, .53, .62, .08, 2.6), (-1.02, .31, .91, 1.45, .56, .67, .14, 3.0),
          (-.52, .30, .95, 1.545, .58, .695, .18, 3.5), (-.02, .30, .955, 1.55, .58, .70, .185, 3.8), (.30, .30, .955, 1.515, .58, .69, .185, 3.8), (.42, .30, .95, 1.45, .575, .68, .17, 3.6),
          (.56, .31, .945, 1.22, .56, .66, .11, 3.2), (.68, .32, .935, 1.035, .53, .63, .05, 2.7), (.90, .34, .915, 1.005, .47, .565, .02, 2.4), (1.25, .39, .87, .975, .37, .455, 0, 2.3), (1.62, .43, .82, .94, .27, .34, 0, 2.3), (1.755, .45, .79, .915, .225, .275, 0, 2.3), (1.80, .47, .77, .90, .185, .225, 0, 2.4)]
    s = A.Skin(st, 3, 3, 9)
    front = rounded([(-.21, 1.0), (.50, 1.0), (.30, 1.40), (-.21, 1.41)], [.03, .04, .05, .04], 3)
    rear = rounded([(-1.02, 1.0), (-.31, 1.0), (-.31, 1.41), (-.80, 1.37)], [.05, .03, .04, .10], 3)
    screen = rounded([(.03, 1.075), (.50, 1.075), (.43, 1.405), (.03, 1.425)], [.02, .05, .05, .02], 3)
    back = rounded([(.03, 1.10), (.27, 1.10), (.25, 1.27), (.03, 1.28)], [.02, .05, .05, .02], 3)
    fl = lambda p: [(-y, z) for y, z in p]
    cut(s.ob, slab(front, -1.2, 1.2), slab(rear, -1.2, 1.2), *[slab(q, .25, .9, 'yz') for q in (screen, fl(screen))], *[slab(q, -1.9, -1.05, 'yz') for q in (back, fl(back))],
        slab([(1.35 + math.cos(a) * .1, .5 + math.sin(a) * .01) for a in (0, 2, 4)], 3, 4))
    seal = lambda t: L.dark(t, 0x232323, .6)
    door = lambda t: np.minimum.reduce([line(t, [(.60, 1.02), (.60, .60), (.52, .345), (-.27, .345), (-.27, 1.43)]), line(t, [(-.27, .345), (-.62, .345), (-.80, .62), (-1.07, .80), (-1.07, 1.02), (-.86, 1.40)]), line(t, [(-.80, 1.43), (.33, 1.43), (.60, 1.02)])])

    def lines(t):
        d = side_only(t, door(t))
        d = np.minimum(d, np.where(t.x > .7, line(t, [(.72, .5), (.74, .90)]), 9))
        d = np.minimum(d, np.where((t.x > .7) & (t.nz > -.2), np.abs(t.y) + .002, 9))
        d = np.minimum(d, np.where((t.x > .7) & (np.abs(t.ny) > .2), line(t, [(.74, .84), (1.76, .74)]), 9))
        return np.minimum(d, np.where((t.x < -1.2) & (np.abs(t.y) < .44), np.minimum(np.abs(np.abs(t.y) - .40), np.where(np.abs(t.y) < .4, np.minimum(np.abs(t.z - 1.02), np.abs(t.z - .56)), 9)), 9))
    slots = lambda t: A.louvres(t, .78, 1.10, .60, .82, 8, tilt=.1)
    body = A.finish(m, s, body_paint(col, lines, slots), lining(0x6d6450))
    for q, how in ((front, 'side'), (rear, 'side'), (screen, 'ahead'), (back, 'back')):
        s.window(m, body, q, how, seal)
    g = A.guard([(1.875, .40), (1.84, .58), (1.66, .755), (1.36, .815), (1.05, .765), (.80, .59), (.62, .40), (.55, .335)], .30, .735)
    A.add_guard(m, g, lambda t: L.enamel(t, BLACK, .5, .28, .5, .8, .5), under_paint)
    prof = ((0, .10), (.25, .03), (.5, 0), (.75, .015), (.92, .06), (1, .12), (.99, .19))
    g = A.guard([(-.68, .335), (-.76, .55), (-.92, .72), (-1.16, .80), (-1.42, .755), (-1.62, .61, .47, .73, .9), (-1.735, .45, .47, .69, .7)], .47, .74, prof)
    A.add_guard(m, g, lambda t: L.enamel(t, BLACK, .5, .28, .5, .8, .5), under_paint)
    step(m, -.06, .635, .325, 1.30, .22)
    m.add(box(1.70, 0, .40, .20, .62, .16, .03, 3), lambda t: L.enamel(t, BLACK, .5, .3, .5, .8, .5), low=box(1.70, 0, .40, .20, .62, .16), keep=1, dens=.4)
    shield = [(.47, .10), (.55, .165), (.68, .20), (.80, .20), (.88, .165), (.93, .10), (.945, .02)]
    outline = [(-w, z) for z, w in shield] + [(w, z) for z, w in shield[::-1]]
    grille = m.add(slab(L.rounded(outline, .02, 3), 1.70, 1.80, 'yz'), lambda t: L.dark(t, 0x101010), low=slab(L.curve(np.array(outline) * (1.05, 1), .11, True), 1.70, 1.818, 'yz'), keep=2, dens=1.0)
    grille.onto(sweep([(1.81, y, z) for y, z in L.curve(outline, .03, True)], [(-.014, -.02), (.014, -.02), (.012, .012), (-.012, .012)], (1, 0, 0), True), chrome)
    grille_bars(grille, 1.81, shield, 9)
    grille.onto(box(1.815, 0, .70, .02, .016, .46, .005, 2), chrome)
    A.lamp(m, 1.50, .455, .80, .092, BLACK, .24)
    chrome_bumper(m, 1.97, -1.99, .43, .70)
    lights_rear(m, s.behind(.40, .66)[0] - .035, .40, .66)
    A.handle(body, (-.17, *s.cast((-.17, 3, .93), (0, -1, 0))[0][1:]))
    A.handle(body, (-.98, *s.cast((-.95, 3, .93), (0, -1, 0))[0][1:]))
    A.plate(m, 1.99, .43, 'RD 4127')
    A.plate(m, -2.005, .52, 'RD 4127', False)
    cabin(m, .28, .54, 1.02, .34, .90, 0x5e4a35, rear_x=-.86)
    A.under(m, [(-1.8, .5), (-.6, .57), (.66, .57), (.8, .36), (1.6, .26), (1.6, -.26), (.8, -.36), (.66, -.57), (-.6, -.57), (-1.8, -.5)], .32, -1.85, 1.75, .30, (1.22, -1.16), .58)
    A.wheel(m, [T(1.22, .60, .33), T(-1.16, .60, .33)], .33, .135, .212, 0x6b332a)


def step(m, x, y, z, l, w):
    m.add(box(x, y, z, l, w, .035, .012, 3), ribbed, low=box(x, y, z, l, w, .035), mirror=True, keep=2, dens=.4)


def ribbed(t):
    c, r, m, h = L.enamel(t, 0x1f1f1f, .5, .7, .5, .8, .5)
    g = .5 + .5 * np.sin(t.y * 300)
    k = (t.nz > .5)
    return mix(c, c * .6, .6 * k * (1 - g)), r, m, h + .003 * g * k


def bar(xe, w, z, sag, sec, s, n):
    return sweep([(xe - s * sag * abs(y / w) ** 2.4, y, z) for y in np.linspace(-w, w, n)], [(a, b * -s) for a, b in sec], (s, 0, 0))


def chrome_bumper(m, xf, xr, z, w, h=.075, over=.30, paint=chrome, sag=.13):
    sec = [(-h / 2, -.012), (h / 2, -.012), (h / 2, .006), (h * .22, .018), (-h * .22, .018), (-h / 2, .006)]
    for x, s in ((xf, 1), (xr, -1)):
        if x is None:
            continue
        host = m.add(bar(x, w, z, sag, sec, s, 33), paint, low=bar(x, w, z, sag, [(-h / 2, -.012), (h / 2, -.012), (h / 2, .012), (-h / 2, .012)], s, 7), keep=2, dens=.35)
        if over:
            m.add(box(x + s * .015, over, z, .045, .05, h + .10, .016, 3), paint, low=box(x + s * .015, over, z, .04, .045, h + .10), mirror=True, keep=0, dens=.3)
        m.add(box(x - s * .12, over or .28, z - .01, .24, .035, .05), lambda t: L.steel(t, 0x2b2825, .7), low=box(x - s * .12, over or .28, z - .01, .24, .035, .05), mirror=True, keep=0, dens=.15, role='rigid')


def lights_rear(m, x, y, z, r=.038):
    red = lambda t: (np.broadcast_to(hexc(0x6e1512), (len(t), 3)) * (.8 + .4 * t.n11)[:, None], np.full(len(t), .25), np.zeros(len(t)), np.zeros(len(t)))
    host = m.add(lathe([(0, -.05), (r * .8, -.045), (r + .006, -.02), (r + .006, .0), (r, .004)], 24, 'x'), lambda t: L.enamel(t, BLACK, .5), low=lathe([(r * .8, -.045), (r + .006, 0), (0, .018)], 7, 'x'), at=T(x, y, z) @ R('Z', 180), mirror=True, keep=0, dens=.8)
    host.onto(lathe([(r, 0), (r * .8, .012), (0, .018)], 24, 'x'), red)


def cabin(m, y, w, dash_z, floor, wheel_z, colour, front_x=.0, rear_x=-.92, dash_x=.56, dash_w=1.12, rear=True):
    A.seat(m, front_x - .06, y, .50, floor + .20, .52, .46, colour, 14, mirror=True)
    if rear:
        A.seat(m, rear_x, 0, w * 1.96, floor + .22, .50, .44, colour, 20)
    m.add(box(dash_x, 0, dash_z - .10, .07, dash_w, .20, .02, 2), dashboard, low=box(dash_x, 0, dash_z - .10, .07, dash_w, .20), keep=0, dens=.2, role='soft')
    A.steering(m, dash_x - .24, y, wheel_z + .07, .185, 32, .42)


def dashboard(t):
    c, r, m, h = L.enamel(t, 0x4a3b2c, .3, .5, .6, 0, -1)
    dial = np.minimum(np.abs(np.hypot(t.y - .28, t.z - t.z.mean()) - .05), np.abs(np.hypot(t.y - .15, t.z - t.z.mean()) - .035))
    k = groove(dial, .005) * (t.nx < -.5)
    return mix(c, hexc(0xb0aea4), k), r, m, h


def big_saloon(m):
    col, roof = PAINT[1], 0xa89d84
    st = [(-2.02, .50, .62, .70, .56, .60, 0, 3.4), (-1.99, .42, .64, .80, .66, .705, 0, 3.6), (-1.88, .36, .66, .875, .72, .765, .01, 3.8), (-1.55, .32, .68, .93, .755, .80, .02, 4.0), (-1.0, .30, .69, .965, .77, .815, .03, 4.2),
          (-.2, .29, .70, .975, .775, .82, .03, 4.4), (.6, .29, .70, .975, .77, .815, .03, 4.4), (1.1, .31, .69, .965, .76, .805, .02, 4.2), (1.6, .34, .68, .945, .745, .79, .01, 4.0), (1.87, .38, .66, .915, .73, .77, 0, 3.8), (1.975, .43, .64, .875, .70, .735, 0, 3.7), (2.01, .47, .62, .82, .66, .69, 0, 3.6), (2.025, .52, .62, .74, .60, .63, 0, 3.4)]
    s = A.Skin(st, 3, 3, 9, caps=(True, True))
    arch = lambda x, r, top: slab(L.curve([(x - r, .1), (x - r, .33), (x - r * .72, .33 + r * .70 * top), (x, .33 + r * top), (x + r * .72, .33 + r * .70 * top), (x + r, .33), (x + r, .1)], .07), .52, 1.2)
    both = lambda f, *a: [f(*a), move(f(*a), L.MIRROR)]
    mouth = rounded([(-.40, .56), (.40, .56), (.44, .70), (.34, .775), (-.34, .775), (-.44, .70)], .04, 3)
    cut(s.ob, *both(arch, 1.27, .385, 1.0), *both(arch, -1.18, .385, .90), slab(mouth, 1.8, 2.3, 'yz'))
    gaps = [[(.70, .95), (.70, .42), (.62, .34), (-.13, .34), (-.13, .97)], [(-.13, .34), (-.70, .34), (-.80, .62), (-.93, .80), (-.93, .97)]]

    def lines(t):
        d = side_only(t, np.minimum(line(t, gaps[0]), line(t, gaps[1])))
        ay = np.abs(t.y)
        d = np.minimum(d, top_only(t, np.minimum(line(Mir(t), [(.80, .60), (1.2, .59), (1.70, .54), (1.90, .44), (1.97, 0)], 'xy'), np.where(t.x > .8, 9, 9))))
        return np.minimum(d, np.where(t.nz > -.1, line(Mir(t), [(-1.17, .58), (-1.6, .56), (-1.90, .48), (-2.0, .42)], 'xy'), 9) + 0 * ay)
    body = A.finish(m, s, body_paint(col, lines, None, low=.5), lining(0x5d5648), share=1.9)
    gh = [(-1.30, .90, .95, .955, .50, .52, 0, 3.0), (-1.20, .90, .96, 1.07, .565, .585, .06, 3.2), (-.98, .90, .97, 1.30, .60, .635, .14, 3.4), (-.74, .90, .975, 1.455, .625, .66, .185, 3.8), (-.45, .90, .98, 1.525, .635, .675, .20, 4.0),
          (-.05, .90, .98, 1.545, .64, .68, .20, 4.2), (.20, .90, .98, 1.52, .64, .678, .20, 4.0), (.34, .90, .98, 1.455, .635, .67, .19, 3.8), (.52, .90, .975, 1.27, .62, .655, .14, 3.4), (.72, .90, .965, 1.06, .59, .63, .06, 3.2), (.82, .90, .95, .965, .55, .575, 0, 3.0)]
    g = A.Skin(gh, 3, 1, 9, .02)
    front = rounded([(-.09, 1.02), (.53, 1.02), (.21, 1.435), (-.09, 1.445)], [.02, .03, .05, .03], 3)
    rear = rounded([(-.95, 1.02), (-.18, 1.02), (-.18, 1.445), (-.62, 1.425)], [.04, .02, .03, .10], 3)
    screen = rounded([(-.535, 1.045), (.535, 1.045), (.425, 1.415), (-.425, 1.415)], .07, 4)
    back = rounded([(-.50, 1.06), (.50, 1.06), (.44, 1.38), (-.44, 1.38)], .08, 4)
    cut(g.ob, slab(front, -1.2, 1.2), slab(rear, -1.2, 1.2), slab(screen, .2, 1.0, 'yz'), slab(back, -1.4, -.55, 'yz'))
    shine = lambda t: L.chrome(t, .4)
    top = A.finish(m, g, body_paint(roof, lambda t: side_only(t, np.minimum(line(t, [(-.135, .9), (-.135, 1.47)]), line(t, [(.66, .98), (.33, 1.475), (-.60, 1.475), (-1.0, .98)]))), low=-.2), lining(0x8a8168), share=2.0)
    for q, how in ((front, 'side'), (rear, 'side'), (screen, 'ahead'), (back, 'back')):
        g.window(m, top, q, how, shine, mirror=how == 'side')
    body.onto(sweep([(x, s.cast((x, 3, .735), (0, -1, 0))[0][1] + .002, .735) for x in np.linspace(1.72, -1.78, 40)], [(-.004, -.013), (.008, -.009), (.008, .009), (-.004, .013)], (0, 0, 1)), chrome)
    grille = m.add(slab(mouth, 1.80, 1.96, 'yz'), lambda t: L.dark(t, 0x0e0e0e), low=slab(L.curve(np.array(mouth) * (1.03, 1), .13, True), 1.80, 2.0, 'yz'), keep=2, dens=1.0)
    for i, z in enumerate((.60, .645, .69, .735)):
        w = .385 + .035 * (1 - abs(i - 2) / 2)
        grille.onto(sweep([(2.00 - .04 * abs(y / w) ** 2, y, z) for y in np.linspace(-w, w, 15)], [(-.011, -.012), (.011, -.012), (.007, .010), (-.007, .010)], (1, 0, 0)), chrome)
    m.add(sweep([(2.022 - .05 * abs(y / .44) ** 2, y, z) for y, z in L.curve(mouth, .04, True)], [(-.016, -.03), (.016, -.03), (.012, .012), (-.012, .012)], (1, 0, 0), True), chrome, keep=2, dens=.35, share=1.4)
    A.lamp(m, 1.985, .575, .755, .092, col, .20)
    chrome_bumper(m, 2.10, -2.10, .43, .80, .09, .36)
    lights_rear(m, s.behind(.60, .70)[0] - .02, .60, .70, .042)
    for x in (-.02, -.78):
        A.handle(body, (x, *s.cast((x, 3, .85), (0, -1, 0))[0][1:]))
    A.plate(m, 2.125, .43, 'K 209 316')
    A.plate(m, -2.03, .60, 'K 209 316', False)
    wipe = lambda y, z: g.cast((4, y, z), (-1, 0, 0))[0] + (.012, 0, .006)
    m.add(L.join(*[tube([wipe(y, 1.0), wipe(y - .09, 1.09), wipe(y - .30, 1.17)], .006, 4) for y in (.38, -.10)]), lambda t: L.steel(t, 0x2a2a2a, .3), keep=0, dens=.2, share=2, role='rigid')
    m.add(box(1.80, 0, s.cast((1.80, 0, 3), DOWN)[0][2] + .012, .20, .022, .03, .01, 2), lambda t: L.chrome(t, .4), keep=0, dens=.5)
    cabin(m, .32, .56, 1.03, .34, .92, 0x6e2f28, front_x=.05, rear_x=-.80, dash_x=.62, dash_w=1.18)
    A.under(m, [(-1.9, .55), (-1.6, .52), (-.75, .52), (-.7, .74), (.8, .74), (.86, .52), (1.9, .52), (1.9, -.52), (.86, -.52), (.8, -.74), (-.7, -.74), (-.75, -.52), (-1.6, -.52), (-1.9, -.55)], .32, -1.9, 1.85, .36, (1.27, -1.18), .62)
    for x in (1.27, -1.18):
        m.add(L.grid([[(x + math.cos(a) * .395, y, .33 + math.sin(a) * .395) for y in (.50, .77)] for a in np.linspace(0, math.pi, 7)]), under_paint, mirror=True, keep=1, dens=.06, share=.4)
    A.wheel(m, [T(1.27, .665, .33), T(-1.18, .665, .33)], .33, .155, .205, 0xa89d84, cap=.115)


class Mir:
    """Texels folded onto the left side."""

    def __init__(self, t):
        self.x, self.y, self.z = t.x, np.abs(t.y), t.z


def van(m):
    col = PAINT[2]
    st = [(.44, .30, .955, 1.60, .60, .70, .10, 4.4), (.52, .30, .95, 1.50, .59, .69, .10, 4.0), (.60, .31, .945, 1.26, .57, .67, .08, 3.4), (.69, .32, .935, 1.045, .54, .64, .04, 2.8), (.90, .34, .915, 1.01, .47, .57, .02, 2.4), (1.25, .39, .87, .98, .37, .46, 0, 2.3), (1.62, .43, .82, .945, .275, .345, 0, 2.3), (1.755, .45, .79, .92, .23, .28, 0, 2.3), (1.80, .47, .77, .905, .19, .23, 0, 2.4)]
    st = [(-.22, .30, .955, 1.67, .60, .70, .05, 5.0), (.10, .30, .955, 1.665, .60, .70, .06, 4.8), (.32, .30, .955, 1.64, .60, .70, .08, 4.6)] + st
    s = A.Skin(st, 3, 3, 9, caps=(False, False))
    front = rounded([(-.14, 1.0), (.52, 1.0), (.42, 1.47), (-.14, 1.47)], [.03, .04, .06, .04], 3)
    screen = rounded([(-.52, 1.08), (.52, 1.08), (.48, 1.47), (-.48, 1.47)], .06, 4)
    cut(s.ob, slab(front, -1.2, 1.2), slab(screen, .40, .9, 'yz'))
    seal = lambda t: L.dark(t, 0x232323, .6)

    def lines(t):
        d = side_only(t, line(t, [(.62, 1.02), (.62, .60), (.54, .345), (-.20, .345), (-.20, 1.52), (.44, 1.52), (.62, 1.02)]))
        d = np.minimum(d, np.where((t.x > .7) & (t.nz > -.2), np.abs(t.y) + .002, 9))
        return np.minimum(d, np.where((t.x > .7) & (np.abs(t.ny) > .2), np.minimum(line(t, [(.74, .84), (1.76, .74)]), line(t, [(.72, .5), (.74, .90)])), 9))
    cab = A.finish(m, s, body_paint(col, lines, lambda t: A.louvres(t, .78, 1.10, .60, .82, 8, tilt=.1)), lining(0x5e5a4c), share=2.0)
    s.window(m, cab, front, 'side', seal)
    s.window(m, cab, screen, 'ahead', seal, mirror=False)
    bx = [(-1.99, .40, .95, 1.60, .66, .745, .03, 7), (-1.965, .385, .95, 1.665, .675, .76, .03, 7), (-1.90, .37, .95, 1.70, .685, .77, .03, 7), (-1.0, .36, .95, 1.72, .69, .775, .03, 7), (-.30, .36, .95, 1.715, .69, .775, .03, 7), (-.22, .36, .95, 1.70, .685, .77, .03, 7), (-.18, .37, .95, 1.665, .67, .755, .03, 7)]
    b = A.Skin(bx, 3, 5, 14, caps=(True, True))
    arch = slab(L.curve([(-1.55, .1), (-1.55, .33), (-1.43, .60), (-1.16, .72), (-.89, .60), (-.77, .33), (-.77, .1)], .08), .50, 1.2)
    arch2 = move(slab(L.curve([(-1.55, .1), (-1.55, .33), (-1.43, .60), (-1.16, .72), (-.89, .60), (-.77, .33), (-.77, .1)], .08), .50, 1.2), L.MIRROR)
    cut(b.ob, arch, arch2)
    ribs = lambda t: np.minimum.reduce([np.abs(t.x + .62), np.abs(t.x + 1.70)]) + np.where(np.abs(t.ny) > .5, 0, 9)
    A.finish(m, b, body_paint(col, lambda t: np.minimum(ribs(t), side_only(t, np.abs(t.z - .955)))), lining(0x7a7460), share=1.6)
    leaf = [(-.72, .40), (.72, .40), (.73, 1.2), (.68, 1.62), (-.68, 1.62), (-.73, 1.2)]
    doors = m.add(slab(rounded(leaf, .10, 5), -1.985, -2.015, 'yz', .01, 2), rear_doors(col), low=slab(rounded(leaf, .10, 1), -1.985, -2.017, 'yz'), keep=2, dens=.9)
    for y in (.33, -.33):
        doors.onto(slab(rounded([(y - .18, 1.13), (y + .18, 1.13), (y + .18, 1.40), (y - .18, 1.40)], .05, 4), -2.012, -2.022, 'yz'), L.pane)
    doors.onto(L.join(*[box(-2.03, y, z, .02, .10, .03, .004, 2) for y in (.60, -.60) for z in (.62, 1.0, 1.45)], tube([(-2.035, .04, .72), (-2.045, .04, 1.05)], .009, 8)), lambda t: L.steel(t, 0x33302c, .5))
    sign(m, -1.16, 1.30, 1.36, .42)
    g = A.guard([(1.875, .40), (1.84, .58), (1.66, .755), (1.36, .815), (1.05, .765), (.80, .59), (.62, .40), (.55, .335)], .30, .745)
    A.add_guard(m, g, lambda t: L.enamel(t, BLACK, .55, .28, .55, .85, .5), under_paint)
    prof = ((0, .02), (.35, .0), (.7, .015), (.92, .05), (1, .10), (.99, .15))
    g = A.guard([(-.72, .335), (-.78, .55), (-.93, .71), (-1.16, .78), (-1.39, .71), (-1.54, .55), (-1.60, .35)], .70, .845, prof)
    A.add_guard(m, g, lambda t: L.enamel(t, BLACK, .55, .28, .55, .85, .5), under_paint)
    step(m, -.06, .65, .325, 1.30, .22)
    m.add(box(1.70, 0, .40, .20, .62, .16, .03, 3), lambda t: L.enamel(t, BLACK, .5, .3, .5, .8, .5), low=box(1.70, 0, .40, .20, .62, .16), keep=1, dens=.4)
    shield = [(.47, .13), (.55, .185), (.68, .21), (.80, .205), (.88, .175), (.93, .12), (.945, .04)]
    outline = [(-w, z) for z, w in shield] + [(w, z) for z, w in shield[::-1]]
    grille = m.add(slab(rounded(outline, .02, 3), 1.70, 1.80, 'yz'), lambda t: L.dark(t, 0x101010), low=slab(L.curve(np.array(outline) * (1.05, 1), .11, True), 1.70, 1.818, 'yz'), keep=2, dens=1.0)
    grille.onto(sweep([(1.81, y, z) for y, z in L.curve(outline, .03, True)], [(-.016, -.02), (.016, -.02), (.014, .012), (-.014, .012)], (1, 0, 0), True), lambda t: L.enamel(t, col, .5))
    grille.onto(L.join(*[box(1.807, 0, z, .014, 2 * np.interp(z, [q[0] for q in shield], [q[1] for q in shield]) - .01, .012, .003, 1) for z in np.linspace(.50, .91, 11)]), lambda t: L.steel(t, 0x77736a, .5))
    A.lamp(m, 1.50, .455, .80, .092, BLACK, .24)
    chrome_bumper(m, 1.985, None, .43, .72, .07, 0, lambda t: L.enamel(t, BLACK, .7, .4, .5, .8, .5), .11)
    lights_rear(m, -2.0, .60, .52)
    A.handle(cab, (-.09, *s.cast((-.09, 3, .93), (0, -1, 0))[0][1:]))
    A.plate(m, 2.01, .43, 'HB 7731')
    A.plate(m, -2.03, .50, 'HB 7731', False, y=0)
    cabin(m, .28, .54, 1.03, .34, .92, 0x3c332b, front_x=.12, dash_x=.58, rear=False)
    A.under(m, [(-1.95, .66), (-1.56, .66), (-1.55, .5), (-.77, .5), (-.76, .60), (.66, .57), (.8, .36), (1.6, .26), (1.6, -.26), (.8, -.36), (.66, -.57), (-.76, -.60), (-.77, -.5), (-1.55, -.5), (-1.56, -.66), (-1.95, -.66)], .36, -1.9, 1.75, .32, (1.22, -1.16), .60)
    A.wheel(m, [T(1.22, .60, .33), T(-1.16, .665, .33)], .33, .14, .212, col)


def rear_doors(colour):
    def paint(t):
        d = np.minimum(np.abs(t.y), np.maximum(np.abs(t.y) - .66, np.abs(t.z - 1.0) - .56) * 9 + 9 * 0)
        d = np.minimum(np.abs(t.y), np.abs(np.maximum(np.abs(t.y) - .665, np.abs(t.z - 1.005) - .565)))
        press_ = groove(np.abs(np.maximum(np.abs(np.abs(t.y) - .33) - .24, np.abs(t.z - .78) - .24)), .012) * .25
        return L.enamel(t, colour, .55, .3, .5, .9, .6, np.maximum(groove(d, .0045), press_))
    return paint


def sign(m, x, z, w, h):
    """Painted board on both sides of the van; turned, not mirrored, so that it reads right."""
    ob = box(0, 0, 0, w, .012, h, .004, 1)

    def paint(t):
        c, r, me, hh = L.enamel(t, 0xb9ab86, .7, .45, .5, .3, -.05, fade=.8)
        ink = np.maximum(A.write(t.x, t.z, 'Milch & Butter', 0, .055, .15, 'georgiab.ttf'), A.write(t.x, t.z, 'frisch vom Hof  ·  frei Haus', 0, -.115, .062, 'georgiai.ttf'))
        ink = np.maximum(ink, groove(np.maximum(np.abs(t.x) - w / 2, np.abs(t.z) - h / 2) + .025, .005))
        keep = ss(.70, .52, t.chip + .1 * (t.n4 - .5)) * .82
        return mix(c, hexc(0x5a1f1b), ink * keep), r, me, hh
    m.add(ob, paint, low=box(0, 0, 0, w, .012, h), at=[T(x, -.783, z), T(x, .783, z) @ R('Z', 180)], keep=1, dens=1.1)


def tourer(m):
    col = PAINT[3]
    st = [(-1.62, .44, .70, .955, .40, .44, 0, 3.4), (-1.585, .40, .72, 1.0, .48, .53, .01, 3.4), (-1.45, .37, .74, 1.02, .53, .585, .02, 3.6), (-1.0, .35, .76, 1.03, .56, .625, .03, 3.8), (-.3, .34, .77, 1.03, .575, .645, .03, 4.0), (.35, .34, .77, 1.035, .575, .64, .03, 4.0), (.62, .35, .77, 1.05, .55, .61, .03, 3.6), (.72, .36, .77, 1.045, .52, .575, .02, 3.2), (1.1, .39, .78, 1.02, .41, .46, .01, 2.7), (1.55, .43, .78, .985, .285, .325, 0, 2.5), (1.60, .44, .78, .98, .275, .315, 0, 2.5)]
    s = A.Skin(st, 3, 3, 9)
    tub = rounded([(-1.44, .50), (-1.44, -.50), (-.40, -.555), (.42, -.545), (.42, .545), (-.40, .555)], [.16, .16, .1, .12, .12, .1], 4)
    dip = lambda: slab(L.curve([(.36, 1.2), (.34, .97), (.12, .895), (-.16, .905), (-.32, .99), (-.36, 1.2)], .06), -1.2, 1.2)
    cut(s.ob, slab(tub, .80, 1.3, 'xy'), dip())

    def lines(t):
        d = side_only(t, np.minimum(line(t, [(.40, 1.0), (.40, .40), (-.34, .40), (-.34, 1.0)]), line(t, [(-.52, 1.0), (-.52, .40), (-.80, .40), (-1.02, .62), (-1.10, 1.0)])))
        d = np.minimum(d, np.where((t.x > .66) & (t.nz > -.2), np.abs(t.y) + .002, 9))
        return np.minimum(d, np.where(t.x > .5, np.minimum(line(t, [(.70, .4), (.70, 1.1)]), np.where(np.abs(t.ny) > .2, line(t, [(.70, .82), (1.6, .80)]), 9)), 9))
    body = A.finish(m, s, body_paint(col, lines, lambda t: A.louvres(t, .80, 1.30, .58, .78, 13, tilt=.1), wear=.6, fade=.6), lining(0x4a3526), inner=2)
    rim = L.curve(tub, .09, True)
    edge = lambda x, y: min(s.cast((x, y, 3), DOWN)[0][2], np.interp(x, [-.37, -.32, -.16, .12, .34, .375], [1.1, .985, .90, .89, .965, 1.1]))
    m.add(tube([(x, y, edge(x, y * .97) + .004) for x, y in rim * (1.02, 1.045)], .018, 6, closed=True), lambda t: A.leather(t, 0x4a3324), keep=1, dens=.3, share=.8)
    black = lambda t: L.enamel(t, BLACK, .6, .3, .55, .85, .5)
    prof = ((0, .10), (.2, .04), (.45, 0), (.7, .01), (.9, .045), (1, .10), (.99, .14))
    g = A.guard([(1.93, .47), (1.86, .63), (1.66, .765), (1.38, .80), (1.10, .74), (.88, .58), (.66, .42), (.46, .355), (.30, .345)], .30, .745, prof)
    A.add_guard(m, g, black, under_paint)
    g = A.guard([(-.52, .345), (-.72, .40), (-.84, .60), (-1.02, .755), (-1.27, .805), (-1.52, .745), (-1.70, .62, .46, .735, .9), (-1.80, .47, .46, .70, .7)], .46, .745, prof)
    A.add_guard(m, g, black, under_paint)
    step(m, -.11, .635, .335, .92, .21)
    shell = [(.42, .235), (.60, .245), (.80, .245), (.93, .235), (1.0, .19), (1.045, .09), (1.05, .0)]
    out = [(-w, z) for z, w in shell] + [(w, z) for z, w in shell[-2::-1]]
    grille = m.add(slab(rounded(out, .03, 4), 1.585, 1.68, 'yz', .016, 3), chrome, low=slab(rounded(out, .03, 1), 1.585, 1.684, 'yz'), keep=2, dens=1.1)
    inner = [(-w * .84, z) for z, w in [(.47, .235), (.60, .245), (.80, .245), (.90, .235), (.96, .18), (.985, .05)]] + [(w * .84, z) for z, w in [(.985, .05), (.96, .18), (.90, .235), (.80, .245), (.60, .245), (.47, .235)]]
    grille.onto(slab(inner, 1.678, 1.686, 'yz'), honeycomb)
    m.add(lathe([(.036, 0), (.036, .02), (.022, .035), (.02, .055), (0, .062)], 12, 'z', (1.63, 0, 1.045)), lambda t: L.chrome(t, .4), low=lathe([(.036, 0), (.02, .05), (0, .062)], 6, 'z', (1.63, 0, 1.045)), keep=1, dens=.5)
    A.lamp(m, 1.80, .36, .80, .115, BLACK, .20, .3, chrome_shell=True)
    m.add(L.join(tube([(1.72, -.52, .72), (1.74, 0, .705), (1.72, .52, .72)], .014, 6), *[tube([(1.735, y, .71), (1.76, y, .74)], .016, 6) for y in (.36, -.36)]), lambda t: L.chrome(t, .5), keep=1, dens=.4)
    frame = [(.565, -.52, 1.04), (.47, -.51, 1.39), (.46, -.47, 1.425), (.46, .47, 1.425), (.47, .51, 1.39), (.565, .52, 1.04)]
    m.add(L.join(sweep(frame, [(-.012, -.010), (.012, -.010), (.012, .010), (-.012, .010)], (1, 0, .01)), box(.565, 0, 1.05, .03, 1.04, .026, .006, 1)), chrome, keep=1, dens=.5, share=1.3)
    gl = [(.558, -.505, 1.06), (.558, .505, 1.06), (.466, .485, 1.412), (.466, -.485, 1.412)]
    m.add(L.mesh([(x + d, y, z) for d in (0, -.006) for x, y, z in gl], [(0, 1, 2, 3), (7, 6, 5, 4)]), L.pane, keep=2, dens=.2, role='glass', glass=True)
    hood(m)
    A.seat(m, -.02, .27, .50, .60, .46, .46, 0x55301f, 14, True, .5)
    A.seat(m, -1.05, 0, 1.02, .62, .44, .46, 0x55301f, 12, False, .5)
    m.add(box(.50, 0, .93, .05, 1.06, .17, .015, 2), dashboard, low=box(.50, 0, .93, .05, 1.06, .17), keep=0, dens=.4, role='soft')
    A.steering(m, .24, .27, 1.04, .20, 34, .40)
    A.under(m, [(-1.55, .46), (-.6, .56), (.62, .56), (.75, .40), (1.55, .24), (1.55, -.24), (.75, -.40), (.62, -.56), (-.6, -.56), (-1.55, -.46)], .36, -1.75, 1.75, .30, (1.36, -1.26), .60, .35)
    A.wheel(m, [T(1.36, .635, .35), T(-1.26, .635, .35)], .35, .12, .245, 0x7e3328, 'wire')
    spare = T(-1.80, 0, .80) @ R('Y', -8) @ R('Z', 90)
    A.wheel(m, [spare], .35, .12, .245, 0x7e3328, 'wire', mirror=False, dens=.35)
    m.add(tube([(-1.55, 0, .70), (-1.80, 0, .79)], .03, 7), lambda t: L.steel(t), keep=0, dens=.1, role='rigid')
    chrome_bumper(m, 2.0, None, .45, .74, .06, 0, lambda t: L.chrome(t, .6), .08)
    lights_rear(m, s.behind(.40, .62)[0] - .035, .40, .62)
    A.plate(m, 2.01, .45, 'IA 38-204')
    A.plate(m, -1.90, .42, 'IA 38-204', False)
    for x in (.30, -.62):
        A.handle(body, (x, *s.cast((x, 3, .88), (0, -1, 0))[0][1:]))


def honeycomb(t):
    u, v = t.y / .011, t.z / .011
    a = np.cos(u * math.tau) + np.cos((u * .5 + v * .866) * math.tau) + np.cos((u * .5 - v * .866) * math.tau)
    k = ss(-.6, .9, a)
    c = mix(hexc(0x8b8578), np.array([.03, .03, .03]), k)
    c, r = L.grime(t, c, np.full(len(t), .6), .5, .5, .55)
    return c, r, .3 * (1 - k), -.002 * k


def hood(m):
    """Folded canvas hood with its bows, lying behind the rear seat."""
    sec = [(-.115, -.045), (-.10, .035), (-.05, .06), (-.02, .045), (.02, .075), (.06, .055), (.10, .06), (.12, .0), (.09, -.05), (0, -.06)]
    path = L.curve([(-.98, .66, 1.05), (-1.25, .655, 1.09), (-1.46, .57, 1.105), (-1.56, .36, 1.11), (-1.585, 0, 1.115), (-1.56, -.36, 1.11), (-1.46, -.57, 1.105), (-1.25, -.655, 1.09), (-1.02, -.66, 1.07)], .13)
    ob = sweep(path, sec)
    ob = L.bend(ob, lambda v: v + np.c_[np.zeros(len(v)), np.zeros(len(v)), .012 * np.sin(v[:, 1] * 17) + .009 * np.sin(v[:, 0] * 31)])
    m.add(ob, lambda t: L.cloth(t, 0x5b523f, .0002, .6, .6), keep=2, dens=.7, share=1.7, role='soft', angle=70)
    bows = [tube([(-1.02 - i * .05, s * .665, 1.06 - i * .012), (-1.25, s * .69, 1.13 - i * .022), (-1.5, s * .60, 1.14 - i * .02)], .009, 5) for i in range(2) for s in (1, -1)]
    m.add(L.join(*bows), lambda t: L.steel(t, 0x4a4844, .5), keep=0, dens=.3, share=1.5, role='rigid')


CARS = small_saloon, big_saloon, van, tourer


def flat(v):
    """Height that is left under a tank, by place."""
    engine = {0: (.95, 1.6), 1: (.9, 1.7), 2: (.95, 1.6), 3: (.75, 1.55)}[v]

    def height(x, y):
        h = .34 + .05 * np.sin(x * 2.3 + v) + .04 * np.sin(y * 4 + v)
        return h + .13 * ss(engine[0] - .3, engine[0], x) * ss(engine[1] + .25, engine[1], x) * ss(.5, .2, np.abs(y))
    return height


def build():
    models = [L.Model(f'v{v}') for v in range(4)]
    for m, make in zip(models, CARS):
        make(m)
    return models


def main():
    L.k.reset()
    if not L.flag('--sheet'):
        L.merge('car', 900)
        return
    sheet, out = L.baked('car', 'a', build), []
    for v, m in enumerate(sheet.models):
        out += sheet.levels(m) + L.crushed(sheet, m, flat(v), v)
    L.write_raw('car', 'civil', out)


if __name__ == '__main__':
    main()
