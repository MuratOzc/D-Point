"""Cockpit of the Fw 190 A-8. Arranged after photographs of the Fw 190 F-8 and D-9 of the National Air and Space Museum."""
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from kit import *  # noqa: E402,F403

c = start()
F, G, eye = Body(c.shape['fuselage']), Body(c.shape['glass']), c.eye
add = c.add
fine = lambda *p, to='still': c.add(*p, to=f'{to}+')
both = lambda f: [add(f(1)), add(f(-1).mirror())]
WALL, SEAT = S(PAINT, 0x54595b), S(PAINT, 0x5f6568)
TOP, FLOOR, INNER = .17, -.40, .205
SILL = .47


def turned(p, side):
    return p if side > 0 else p.mirror()


Z0, Z1 = -.72, -2.34


def wall(u, v):
    z, y = Z0 + (Z1 - Z0) * u, SILL - .01 + (-.46 - SILL) * v
    return (F.wall(z, y, 1, .024), y, z)


half = grid(wall, 40, 18, WALL)
for z in (-1.30, -1.56, -1.82, -2.08):
    path = [np.array((F.wall(z, y, 1, .024), y, z)) for y in np.linspace(SILL - .02, -.40, 15)]
    ups = [(-1, 0, 0)] * len(path)
    half += sweep(path, [(-.020, 0), (-.012, .001), (-.010, .017), (.010, .017), (.012, .001), (.020, 0)], WALL, up=ups, worn=(1, 2, 3))
    fine(*(turned(along(path, ups, lambda: rivet(.0024, WALL), .034, x, .001), k) for x in (-.016, .016) for k in (1, -1)))
for y in (.335, -.02):
    path = [np.array((F.wall(z, y, 1, .024), y, z)) for z in np.linspace(Z1 + .02, Z0, 28)]
    ups = [(-1, 0, 0)] * len(path)
    half += sweep(path, [(-.013, 0), (-.013, .0015), (.0, .0015), (.0, .016), (.0015, .016), (.0015, 0)], WALL, up=ups, worn=(3,))
    fine(*(turned(along(path, ups, lambda: rivet(.0024, WALL), .032, -.007, .0015), k) for k in (1, -1)))
add(half, half.mirror())

floor = plate([(-.42, -2.3), (.42, -2.3), (.42, -.72), (-.42, -.72)], (), .003, S(PAINT, 0x3d4346), .001, .05)
add(floor.move(0, FLOOR - .003, 0))
for x in (.125, -.125):
    trough = [(-.062, .0), (-.050, .006), (-.044, .001), (.044, .001), (.050, .006), (.062, 0), (.062, -.001), (-.062, -.001)]
    add(sweep(polyline([(x, FLOOR, -1.32), (x, FLOOR, -.80)], .04), trough, S(PAINT, 0x5b6468), up=(0, 1, 0), worn=(1, 4)))
fine(*(row(lambda: rivet(.0028, WALL), (x, FLOOR, -1.4), (x, FLOOR, -.78), .034) for x in (-.21, -.045, .045, .21)))
front = grid(lambda u, v: ((2 * u - 1) * F.wall(-.76, .5 - .96 * v, 1, .02), .5 - .96 * v, -.76), 16, 16, S(PAINT, 0x3b4347))
add(front)
for x in (-.24, 0, .24):
    add(sweep(polyline([(x, FLOOR, -.761), (x, .42, -.761)], .05), [(-.02, 0), (-.012, .016), (.012, .016), (.02, 0)], WALL, up=(0, 0, -1), worn=(0, 1, 2)))
aft = grid(lambda u, v: ((2 * u - 1) * (G.wall(-1.94 - .62 * v, SILL, 1, .0) + .03), .445 + .012 * v, -1.94 - .62 * v), 14, 12, WALL)
add(aft)
add(grid(lambda u, v: ((1 - 2 * u) * F.wall(-1.94, .445 - .87 * v, 1, .02), .445 - .87 * v, -1.94), 14, 14, WALL))
for z in (-2.06, -2.20, -2.34):
    add(sweep(polyline([(-.29, .448, z), (.29, .448, z)], .04), [(-.014, 0), (-.009, .010), (.009, .010), (.014, 0)], WALL, up=(0, 1, 0), worn=(0, 1, 2)))
    fine(row(lambda: rivet(.0024, WALL), (-.28, .4485, z + .018), (.28, .4485, z + .018), .03))

for x, r, s in ((.028, .011, S(PAINT, 0x6b6a55)), (-.028, .011, S(PAINT, 0x6b6a55)), (.165, .006, S(METAL, 0x86795c)), (-.160, .005, S(PAINT, 0x7a5a24)), (-.175, .005, S(PAINT, 0x6d1f1a))):
    add(tube([(x, FLOOR + .022, z) for z in np.linspace(-1.45, -.78, 8)], r, s, 9, .09))
for z in (-1.02, -1.30):
    add(box(.40, .012, .030, WALL, .002).move(0, FLOOR, z), *(clip(.008, STEEL).move(x, FLOOR + .012, z) for x in (.10, -.10)))

for lo, hi, a0, a1 in ((-3.2, -2.36, 0, TAU), (-.69, .3, 0, TAU), (-2.36, -.69, math.pi, TAU)):
    c.shade(grid(lambda u, v: F.ring(lo + (hi - lo) * v, a0 + (a1 - a0) * u), 40, 8, WALL))
for k in (1, -1):
    c.shade(turned(grid(lambda u, v: (F.wall(-2.36 + 1.67 * u, .48 * v, 1, .004), .48 * v, -2.36 + 1.67 * u), 16, 6, WALL), k))
c.shade(grid(lambda u, v: F.ring(-3.2, u * TAU) * (v, v, 1), 24, 2, WALL), grid(lambda u, v: F.ring(.3, u * TAU) * (v, v, 1), 24, 2, WALL))

lean = lambda y: -1.165 - .06 * (y - SILL)
corner = fillet([(.318, .400), (.168, .976), (-.168, .976), (-.318, .400)], [0, .045, .045, 0], 9)
hoop = [np.array((x, y, lean(y))) for x, y in corner]
hoop = [q for a, b in zip(hoop, hoop[1:]) for q in polyline([a, b], .03)[:-1]] + [hoop[-1]]
face = unit((0, -.06, -1))
add(frame_channel(hoop, face, .040, .020, S(PAINT, 0x62686b)))
add(along(hoop, face, lambda: screw(.0044), .088, 0, .0002, .055))
for k in (1, -1):
    add(turned(lathe([(.0135, 0), (.0135, .0016), (.010, .0036), (.0085, .0010), (0, .0010)], ALU, 18, (1,)) + screw(.0062, True, 'nut'), k).on((k * .172, .935, lean(.935) - .0006), face))
    foot = box(.046, .040, .034, S(PAINT, 0x62686b), .008, 2)
    add(foot.on((k * .330, .404, -1.170), (0, 1, 0)))
add(box(.050, .016, .030, STEEL, .004, 2).on((0, .952, lean(.95) - .002), face), lathe([(.008, 0), (.008, .010), (.006, .012), (0, .012)], ALU, 14, (1,)).on((0, .957, lean(.95) - .018), face))

arch = polyline([(.300, .490, -1.150), (.158, .728, -.712), (-.158, .728, -.712), (-.300, .490, -1.150)], .03)
add(frame_channel(arch, (0, -.45, -1), .026, .014, S(PAINT, 0x4c5153), lip=.004))
fine(along(arch, (0, -.45, -1), lambda: rivet(.0026, WALL), .034, 0, .0002, .02))
for k in (1, -1):
    a, b = np.array((.154, .730, -.715)), np.array((.158, .955, -1.160))
    post = [a + (b - a) * t + np.array((.0, .002, 0)) * math.sin(math.pi * t) for t in np.linspace(0, 1, 14)]
    up = [unit(np.array((0, .72, -1.5)) - q) for q in post]
    add(turned(frame_channel(post, up, .021, .016, S(PAINT, 0x585d60), lip=.004), k))
    fine(turned(along(post, up, lambda: screw(.0026), .075, 0, .0001, .04), k))
rear = [G.ring(-2.33, a, .012) for a in np.linspace(0, math.pi, 40)]
add(frame_channel(rear, (0, 0, 1), .040, .018, S(PAINT, 0x5c6265)))
fine(along(rear, (0, 0, 1), lambda: rivet(.0028), .036, 0, .0002, .02))

zs = np.linspace(-2.33, -1.185, 26)
sill = [np.array((G.wall(z, SILL, 1, .0), SILL, z)) for z in zs]
rail = [(-.034, -.060), (-.034, -.004), (-.031, .000), (-.026, .000), (-.023, -.004), (-.023, -.020), (.004, -.020), (.004, .002), (.007, .006), (.016, .006), (.072, -.050), (.060, -.060)]
sides = [GREY, GREY, GREY, GREY, S(METAL, 0x6e7476), S(METAL, 0x5c6163), S(METAL, 0x6e7476), GREY, GREY, GREY, GREY, GREY]
for k in (1, -1):
    add(turned(sweep(sill, rail, sides, up=(0, 1, 0), worn=(1, 2, 3, 7, 8)), k))
    fine(turned(along(sill, (0, 1, 0), lambda: rivet(.0026), .032, .030, -.0055), k))
rollers = lathe([(.0052, 0), (.0062, .001), (.0062, .009), (.0052, .010), (0, .010)], S(METAL, 0x7d7a74), 8, (0, 2))
fine(along([p * (-1, 1, 1) for p in sill], (0, 1, 0), rollers, .020, .0095, -.0205, .02))
for k in (1, -1):
    ledge = [np.array((G.wall(z, SILL, 1, .0), SILL - .006, z)) for z in np.linspace(-1.172, -.70, 12)]
    add(turned(sweep(ledge, [(-.030, -.030), (-.030, -.002), (-.027, 0), (.05, 0), (.06, -.03)], S(PAINT, 0x3f484c), up=(0, 1, 0), worn=(1,)), k))
    fine(turned(along(ledge, (0, 1, 0), lambda: rivet(.0026, DARK), .032, -.018), k))

o, far, down = np.array(c.shape['panel']['o']), None, None
n = unit(c.shape['panel']['n'])
ahead = unit(np.array((0, 1, 0)) - n * n[1])
PANEL = S(PAINT, 0x5a6063)


def on_panel(p, u, v, h=0.):
    """u to the right of the pilot, v up."""
    m = basis((0, 0, 0), n, ahead)
    return p.map(m).move(*(o + np.array((-1, 0, 0)) * u + ahead * v + n * h))


dials = [(np.array(d['p']), d['r']) for d in c.shape['dials']]
flat = [(-(p - o)[0], float((p - o) @ ahead), r) for p, r in dials]
upper = fillet([(-.262, .108), (.262, .108), (.292, .062), (.292, -.082), (.268, -.104), (-.268, -.104), (-.292, -.082), (-.292, .062)], [.02, .02, .03, .03, .02, .02, .03, .03], 5)
add(on_panel(plate([(-a, b) for a, b in upper], [ring(r * .96, -u, v, 20) for u, v, r in flat if v > -.1], .003, PANEL, .0009, .030), 0, 0, -.0035))
lower = fillet([(-.20, -.092), (.20, -.092), (.20, -.170), (.165, -.198), (-.165, -.198), (-.20, -.170)], .014, 4)
add(on_panel(plate([(-a, b) for a, b in lower], (), .003, PANEL, .0009, .02), 0, 0, -.0095))
add(on_panel(plate(rect(.60, .32, .02, 0, -.045), (), .002, S(PAINT, 0x24292b), .0005, .05), 0, 0, -.06))
for u, v, r in flat:
    low = v < -.1
    big = r > .043
    s = S(BAKE, 0x3a241d) if big else BLACK if not low else BLACK
    add(on_panel(bezel(r, s), u, v, -.0065 if low else -.0005))
    if big:
        add(on_panel(every([screw(.0036).move(math.cos(a) * r * 1.10, .0068, math.sin(a) * r * 1.10) for a in np.linspace(0, TAU, 9)[:-1]]), u, v))
for u, v in ((-.275, .045), (.275, .045), (-.283, -.05), (.283, -.05), (-.052, .098), (.052, .098), (-.155, .098), (.155, .098), (-.19, -.096), (.19, -.096), (-.094, -.0985), (.094, -.0985), (0, -.0985)):
    add(on_panel(screw(.0042, True), u, v, -.0005))
for u, v in ((-.19, -.112), (.19, -.112), (-.19, -.165), (.19, -.165), (0, -.187), (-.14, -.187), (.14, -.187)):
    add(on_panel(screw(.0042, True), u, v, -.0065))
for k, u, v, h in (('kreisel', -.150, -.120, 0), ('warnung', .150, -.120, 0), ('drehzahl', .235, .000, 1), ('ein', -.265, .012, 1), ('hinten', .160, -.172, 0), ('vorn', .134, -.172, 0), ('zuendung', -.150, -.176, 0)):
    add(on_panel(label(k), u, v, -.0005 if h else -.0065))
add(on_panel(pointer_knob(.0125, 35, False).scale(.95), -.150, -.150, -.0085), on_panel(lamp('lampred', .0055), .137, -.146, -.0065), on_panel(lamp('lampgreen', .0055), .160, -.146, -.0065))
bundle = [(.17, .22, -.86), (.12, .185, -.885), (.04, .19, -.89), (-.05, .175, -.885), (-.14, .20, -.875), (-.22, .27, -.86)]
add(cable(bundle, .010), cable([(a, b + .012, d - .012) for a, b, d in bundle], .005, S(PAINT, 0xb98a1e)), cable([(a, b - .013, d + .002) for a, b, d in bundle], .006, S(PAINT, 0x6d1f1a)))

bow = [(.290, .400, -1.118), (.284, .460, -1.106), (.264, .523, -1.086), (.224, .574, -1.052), (.165, .595, -1.031), (.08, .600, -1.024), (0, .601, -1.023)]
bow += [(-x, y, z) for x, y, z in bow[-2::-1]]
add(pad_roll(bow, .0205))
for k in (1, -1):
    add(lathe([(.030, 0), (.030, .003), (.024, .005), (.0215, .016)], GREY, 18, (1,)).on((k * .291, .392, -1.120), (-k * .1, .98, .15)))
add(grid(lambda u, v: ((1 - 2 * u) * (.185 + .02 * v), .590 - .026 * abs(1 - 2 * u) ** 3 - .026 * v, -1.018 + .115 * v), 28, 8, S(LEATHER, 0x24272a), both=.004))

add(revi16().move(0, .582, -1.000))
add(cable([(.012, .60, -.915), (.03, .575, -.90), (.06, .55, -.905), (.10, .53, -.90)], .0045, S(PAINT, 0xb98a1e)))

for k in (1, -1):
    outer = F.wall(-1.0, .26, 1, .03)
    pts = [(INNER - .004, TOP + .006, -1.030), (outer, TOP + .006, -1.030), (F.wall(-.93, .355, 1, .03), .352, -.952), (INNER - .012, .352, -.952)]
    pts = [np.array(q) for q in pts]
    up = unit((-.10, .62, -1))
    ax = unit(np.cross(up, (0, 1, 0)))
    m = basis(sum(pts) / 4, up, (0, 1, 0))
    inv = np.linalg.inv(m)
    flat2 = [tuple((inv @ np.array((*q, 1)))[[0, 2]]) for q in pts]
    p = plate(fillet(flat2, .012, 4), (), .003, PANEL, .0009, .02)
    if k > 0:
        p += (small_gauge('scale', .019)).move(.045, .003, .042) + round_knob(.0095, .012).move(-.055, .003, .055) + label('brandhahn').move(-.052, .003, -.052) + label('auf').move(-.062, .003, .024) + label('zu').move(-.062, .003, -.022)
        p += quadrant(.066, .012, .018, BLACK).move(-.036, .003, .001) + lever(.044, RED, .010).turn('x', 28).move(-.0375, .003, .004)
        p += every([screw(.0042, True).move(x, .003, z) for x, z in ((.085, .075), (.085, -.075), (-.082, .075), (-.082, -.072), (.0, .078), (.02, -.075))]) + label('notleistung').scale(.86).move(.040, .003, -.030)
    p = turned(p, 1)
    if k < 0:
        p += small_gauge('druck', .020).mirror().move(.048, .003, .045) + (small_gauge('eye', .020)).mirror().move(.046, .003, -.012) + star_knob(.019, BLUE, .012, 5).move(-.040, .003, -.030) + label('atemluft').mirror().move(-.036, .003, -.060)
        p += lathe([(.021, 0), (.021, .003), (.016, .004), (.015, .001), (0, .001)], [BLACK, BLACK, BLACK, S(PAINT, 0x0c0d0e)], 20, (1,)).move(-.042, .003, .038)
        p += every([screw(.0042, True).move(x, .003, z) for x, z in ((.085, .075), (.085, -.075), (-.082, .075), (-.082, -.072), (0, .078), (.010, -.076))])
    add(turned(p.map(m), k))
    add(turned(sweep([np.array(q) for q in ((INNER - .010, .350, -.952), (INNER - .004, TOP + .012, -1.028), (INNER - .001, -.02, -1.040), (INNER, FLOOR, -1.045))], bar(.030, .005, .0015), PANEL, up=(-1, 0, 0), worn=EDGES), k))

cons = [(.258, -.972), (.10, -.985), (-.055, -1.035), (-.10, -1.045), (-.40, -1.045)]
for (y0, z0), (y1, z1) in zip(cons, cons[1:]):
    a, b = np.array((0, y0, z0)), np.array((0, y1, z1))
    l = np.linalg.norm(b - a)
    up = unit(np.cross((1, 0, 0), a - b))
    add(plate(rect(.158, l, .001), (), .003, PANEL, .0008, .022).on((a + b) / 2, up, a - b))
for k in (1, -1):
    prof = [(z, y) for y, z in cons] + [(-.86, -.40), (-.86, .258)]
    m = np.array([[0, 1, 0, 0], [0, 0, 1, 0], [1, 0, 0, 0], [0, 0, 0, 1.]])
    add(plate(prof, (), .002, PANEL, .0006, .04).map(m).move(k * .078 - .001, 0, 0))
mid = lambda p, x, y: p.on((x, y, np.interp(-y, [-.258, -.10, .055, .10, .40], [-.972, -.985, -1.035, -1.045, -1.045]) - .003), unit((0, .08, -1)) if y > .10 else unit((0, .32, -1)) if y > -.055 else (0, 0, -1), (0, 1, 0))
zsk = switch_box(.128, .046, .010, S(PAINT, 0x6a4a34))
for i in range(3):
    for j in range(2):
        zsk += lathe([(.0085, 0), (.0085, .004), (.007, .006), (.0055, .005), (0, .005)], STEEL, 14, (1,)).move(-.010 - .019 * i, .010, -.010 + .020 * j)
zsk += every([toggle(20 - 40 * i).scale(.8).move(.045 - .022 * i, .010, 0) for i in range(2)])
add(mid(zsk, 0, .215), mid(label('rumpflast'), 0, .176))
low = plate(rect(.136, .120, .006), (), .0024, S(PAINT, 0x666c6f), .0008, .03)
low += pointer_knob(.0145, 40, False).move(.036, .0015, .022) + pointer_knob(.0145, -20, False).move(-.030, .0015, .022) + label('sturz').move(.036, .0024, .050) + label('wagerecht').move(-.034, .0024, .050) + label('mv').move(-.004, .0024, .030) + label('ov').move(-.004, .0024, .010)
low += lathe([(.010, 0), (.010, .003), (.0075, .004), (.004, .0025), (0, .0025)], STEEL, 16, (1,)).move(-.030, .0024, -.026) + every([screw(.0036).move(x, .0024, z) for x in (-.060, .060) for z in (-.052, .052)]) + label('ein').scale(.8).move(.036, .0024, -.018) + toggle(-15).move(.036, .0024, -.036)
add(mid(low, 0, .075))
for y in (.13, -.075, -.15, -.24, -.33):
    add(*(mid(screw(.004), x, y) for x in (-.069, .069)))
add(mid(lid(.10, .14, PANEL), 0, -.23))

wide = lambda z: F.wall(z, TOP, 1, .026)
for k in (1, -1):
    top = [(INNER, -1.030), (wide(-1.03), -1.030), (wide(-1.4), -1.40), (wide(-1.8), -1.80), (wide(-1.95), -1.95), (INNER, -1.95)]
    add(turned(plate(top[::-1], (), .003, PANEL, .0012, .021).move(0, TOP - .003, 0), k))
    side = plate(rect(.92, .57, .004, -1.49, -.115), (), .002, PANEL, .0008, .052)
    m = np.array([[0, -1, 0, 0], [0, 0, 1, 0], [1, 0, 0, 0], [0, 0, 0, 1.]])
    add(turned(side.map(m).move(INNER + .002, 0, 0), k))
    edge = polyline([(INNER, TOP, -1.95), (INNER, TOP, -1.030)], .03)
    add(turned(sweep(edge, [(-.0025, -.022), (-.0025, -.002), (0, .0012), (.018, .0012), (.018, 0), (0, 0), (0, -.022)], PANEL, up=(0, 1, 0), worn=(1,)), k))
    fine(turned(row(lambda: rivet(.0024), (INNER + .011, TOP + .0012, -1.94), (INNER + .011, TOP + .0012, -1.04), .030), k), turned(row(lambda: rivet(.0024), (INNER - .0025, TOP - .013, -1.94), (INNER - .0025, TOP - .013, -1.04), .030, (-1, 0, 0)), k))
    fine(turned(row(lambda: rivet(.0024), (wide(-1.5) - .016, TOP, -1.94), (wide(-1.5) - .010, TOP, -1.04), .034), k))
    add(turned(box(.004, .10, .16, PANEL, .0015).move(INNER - .002, -.16, -1.72) + every([rivet().on((INNER - .004, y, z), (-1, 0, 0)) for y in (-.15, -.11, -.07) for z in (-1.79, -1.65)]), k))

L = lambda p, x, z, h=0.: add(p.move(x, TOP + h, z))
R = lambda p, x, z, h=0.: add(p.move(-x, TOP + h, z))
L(quadrant(.215, .020, .034, DARK), .352, -1.215)
L(label('gas').turn('y', 90), .384, -1.212)
L(round_knob(.0125, .014), .262, -1.070)
L(label('zuendung'), .262, -1.094)
L(plate(fillet([(-.026, 0), (-.012, -.013), (.012, -.013), (.026, 0), (.012, .013), (-.012, .013)], .007, 3), (), .003, BLACK, .0009) + button(.0065, S(PAINT, 0xb23a1c)).move(0, .003, 0) + screw(.0028).move(-.019, .003, 0) + screw(.0028).move(.019, .003, 0), .235, -1.130)
L(small_gauge('trimm', .021), .252, -1.215)
L(label('kopflastig'), .300, -1.270); L(label('schwanzlastig'), .300, -1.302)
L(plate(rect(.020, .040, .004), (), .003, BLACK, .0009) + toggle(28).move(0, .003, 0), .264, -1.286)
L(flap_box(), .247, -1.352); L(label('fahrwerk'), .247, -1.386)
L(flap_box(), .328, -1.352); L(label('landeklappen'), .328, -1.386)
for i, q in enumerate(('lampgreen', 'lampgreen', 'lampred', 'lampred')):
    L(lamp(q, .0052), .385, -1.330 - .0155 * i)
L(label('nieamboden'), .398, -1.402)
L(plate(rect(.200, .092, .010), (), .015, PANEL, .003, .03, 2), .325, -1.470)
L(pointer_knob(.0225, 12), .375, -1.470, .015); L(pointer_knob(.0225, -48), .280, -1.470, .015)
L(label('fern'), .328, -1.448, .015); L(label('nah'), .328, -1.490, .015)
L(label('frequenz'), .325, -1.532)
L(plate(ring(.034, n=30), (), .002, BLACK, .0007) + star_knob(.023), .395, -1.592); L(label('fernbedienung'), .395, -1.638)
L(switch_box(.080, .110, .004, S(PAINT, 0x434c51)), .285, -1.600)
L(lathe([(.020, 0), (.020, .003), (.015, .005), (.0145, .015), (.013, .017), (0, .017)], [BLACK, BLACK, BAKELITE, BAKELITE, S(PAINT, 0x47211c)], 24, (1, 3)), .290, -1.578, .004); L(label('ft'), .262, -1.602, .004)
L(pointer_knob(.0115, 80, False), .290, -1.630, .004); L(label('abst'), .260, -1.640, .004)
L(lid(.17, .16, PANEL), .330, -1.755)
add(plug().on((.430, TOP, -1.540)), cable([(.430, TOP + .038, -1.540), (.436, TOP + .070, -1.560), (.455, .275, -1.64), (.463, .29, -1.80), (.45, .28, -1.92)], .0055))
add(plug(.010).on((.425, TOP, -1.690)), cable([(.425, TOP + .03, -1.690), (.44, TOP + .06, -1.71), (.460, .262, -1.80), (.45, .255, -1.92)], .0045, S(PAINT, 0xb98a1e)))
for i in range(5):
    fine(lathe([(.0034, 0), (.0034, .010), (.0024, .0115), (0, .0115)], S(PAINT, 0x8a2019 if i % 2 else 0x20262a), 9).move(.214 + 0 * i, TOP + .0012, -1.690 - i * .013))

R(plate(rect(.105, .215, .010), (), .0022, PANEL, .0008, .03), .275, -1.180)
fine(*(rivet().move(-x, TOP + .0022, z) for x in (.229, .321) for z in np.linspace(-1.275, -1.085, 7)))
R(label('sicherungen'), .283, -1.190, .0022)
for i in range(5):
    R(plate(rect(.026, .0145, .002), (), .003, BLACK, .0008) + box(.012, .009, .0075, BAKELITE, .0016).turn('x', -14 if i != 3 else 16).move(0, .0025, 0), .248, -1.142 - .0245 * i, .0022)
R(lathe([(.024, 0), (.024, .002), (.021, .003), (.020, -.001), (0, -.001)], [PANEL, PANEL, PANEL, DARK], 24, (1,)), .345, -1.085)
R(switch_box(.066, .040, .020, BLACK), .348, -1.345); R(label('gurt').scale(.95), .348, -1.345, .020)
R(plate(rect(.124, .084, .004), (), .003, BLACK, .0009), .345, -1.462)
R(label('pumpen', size=1.14), .345, -1.482, .003)
for i in range(5):
    R(fuse(), .345 - .0474 + .0237 * i, -1.4455, .0030)
R(plate(fillet([(-.011, -.030), (.011, -.030), (.011, .030), (-.011, .030)], .0108, 6), (), .002, BLACK, .0006) + box(.016, .008, .020, RED, .003, 2).move(0, .001, -.014), .252, -1.400)
R(lid(.092, .205, PANEL), .262, -1.560); R(lid(.130, .120, PANEL), .375, -1.640)
R(label('leucht'), .375, -1.560)
R(grab(.10, .034), .285, -1.770); R(label('typ'), .385, -1.765)
R(lamp('uvlamp', .009), .420, -1.420)
crank = np.array((-.402, .268, -1.150))
add(box(.09, .06, .09, WALL, .006).on(crank + np.array((-.050, -.028, 0)), (1, .55, 0)), hand_crank(.068).turn('y', 215).on(crank, (1, .55, 0)))
bracket = plate(rect(.066, .056, .006), (), .0025, PANEL, .0009) + label('haube', size=1.05).move(0, .0025, 0) + every([screw(.0042).move(x, .0033, z) for x, z in ((-.024, .017), (-.024, -.017))])
add(bracket.on((-.368, .245, -1.372), unit((.55, 1, -.25)), (0, .25, 1)))

for k in (1, -1):
    run = lambda y, i=.040, a=-1.02, b=-1.92, m=9: [(F.wall(z, y, 1, i) * k, y + .004 * math.sin(z * 9), z) for z in np.linspace(a, b, m)]
    add(tube(run(.390), .0060, S(METAL, 0x7f8584), 9, .05), tube(run(.374), .0042, S(PAINT, 0x7c5a22), 7, .05), cable(run(.292, .036), .0070), cable(run(.275, .034), .0050, S(PAINT, 0x23282b)))
    for z in (-1.10, -1.44, -1.70):
        add(clip(.0060, STEEL).on((F.wall(z, .390, 1, .034) * k, .390, z), (-k, 0, 0), (0, 0, 1)), clip(.0070, STEEL).on((F.wall(z, .292, 1, .028) * k, .292, z), (-k, 0, 0), (0, 0, 1)))
    fine(tube([(F.wall(z, .245, 1, .034) * k, .245 + .003 * math.sin(z * 23), z) for z in np.linspace(-1.02, -1.92, 14)], .0032, S(PAINT, 0x7d2620 if k > 0 else 0xb98a1e), 6, .05))
hose = [(-.33, .215, -1.045), (-.345, .235, -1.10), (-.425, .225, -1.16), (-.44, .205, -1.30), (-.435, .20, -1.48), (-.445, .24, -1.62), (-.42, .30, -1.78), (-.33, .36, -1.90)]
add(conduit(hose, .0125, 11, .012, S(TRIM, 0x33342f)))
box_l = switch_box(.10, .060, .030, S(PAINT, 0x454e53)) + toggle(20).move(-.028, .030, 0) + toggle(-20).move(0, .030, 0) + round_knob(.009, .012).move(.028, .030, 0)
add(box_l.on((F.wall(-1.55, .39, 1, .030), .345, -1.560), (-1, .25, 0), (0, 1, 0)), plug(.009).on((F.wall(-1.55, .3, 1, .045), .340, -1.505), (0, 0, 1)))
for i in range(6):
    fine(lathe([(.0145, 0), (.0145, .004), (.0135, .005), (.0135, .030), (0, .030)], [BRASS, BRASS, S(PAINT, (0x8f2a20, 0x2f6b3c, 0xb99a3a)[i % 3])] + [S(PAINT, 0x8b8674)], 14, (1,)).on((-F.wall(-1.7, .33, 1, .036), .332, -1.560 - .032 * i), (1, .2, 0)))
add(box(.036, .014, .20, STEEL, .002).on((-F.wall(-1.7, .33, 1, .030), .332, -1.640), (1, .2, 0)))

pv = {}
for k, name in ((1, 'pedal_l'), (-1, 'pedal_r')):
    at = (k * .132, .060, -.865)
    add(pedal().turn('x', -14), to=name, pivot=at)
    add(tube([(k * .132 - .05, .062, -.865), (k * .132 + .05, .062, -.865)], .009, STEEL, 12, smooth=False), pedal_arm(.10).move(k * .185, .02, -.855), box(.018, .06, .03, GREY, .003).move(k * .185, .03, -.865))
HINGE = (0, -.335, -1.170)
add(stick_kg13(.560), to='stick', pivot=HINGE)
add(boot().move(0, FLOOR + .002, HINGE[2]), tube([(0, -.32, HINGE[2]), (0, -.345, HINGE[2])], .030, STEEL, 14, smooth=False), tube([(-.20, -.345, -1.27), (.20, -.345, -1.27)], .019, S(PAINT, 0x6f6a55), 14, smooth=False), conduit([(-.030, -.335, -1.14), (-.06, -.37, -1.10), (-.11, -.385, -1.07), (-.20, -.38, -1.06)], .0055))
add(throttle_fw(.150, .082), to='throttle', pivot=(.352, .150, -1.215))

AT = np.array((0, -.035, -1.800))
add(bucket_seat(.392, .40, .50, 12, SEAT).move(*AT))
add(cushion(.335, .325, .052, CANVAS, 18, 18, 0, sag=.35, edge=S(CLOTH, 0x57553d)).move(0, AT[1] + .008, AT[2] + .185))
tilt = math.radians(12)
back = cushion(.300, .37, .040, HIDE, 16, 32, 6, True, .12)
add(back.map(basis((0, 0, 0), (0, math.sin(tilt), math.cos(tilt)), (0, 1, 0))).move(0, AT[1] + .285, AT[2] - .052))
for k in (1, -1):
    sh = spline([(k * .062, .560, -1.955), (k * .064, .545, -1.905), (k * .070, .470, -1.858), (k * .085, .300, -1.818), (k * .100, .130, -1.775), (k * .108, .052, -1.725), (k * .098, .038, -1.62), (k * .075, .040, -1.52)], .014)
    ups = [unit((0, max(.05, min(1, 1.5 - 4 * (y + .02))) if z > -1.80 else .22 if y < .5 else .9, .9 if y < .5 else .3)) for _, y, z in sh]
    add(belt(sh, ups, .046))
    add(buckle().turn('x', 12).move(k * .072, .040, -1.505))
    lap = spline([(k * .198, -.055, -1.735), (k * .199, .000, -1.720), (k * .178, .046, -1.690), (k * .120, .034, -1.590), (k * .070, .036, -1.500), (k * .055, .028, -1.430), (k * .052, -.004, -1.392), (k * .054, -.060, -1.384)], .012)
    ups = [unit((-k * (1 if abs(x) > .19 else .25), .2 if y < 0 and z > -1.41 else 1, 1 if z > -1.42 else 0)) for x, y, z in lap]
    add(belt([p + np.array((0, .006, 0)) for p in lap], ups, .048, S(TRIM, 0x8a7d5c)))
    add((harness_lock() if k > 0 else buckle(.058, .040)).turn('y', k * 24).move(k * .062, .046, -1.478))
    add(belt([p + np.array((k * .004, .010, 0)) for p in lap[8:20]], ups[8:20], .046, S(TRIM, 0x968866)))
    add(tube([(k * .150, .47, -1.925), (k * .150, .10, -1.83), (k * .165, -.05, -1.80), (k * .165, FLOOR, -1.78)], .0125, SEAT, 12, .04))
arm = plate(fillet([(-.215, -.150), (.215, -.150), (.150, .300), (.105, .335), (-.105, .335), (-.150, .300)], [.02, .02, .05, .03, .03, .05], 6), [ring(.013, -.115, .055, 16), ring(.013, .115, .055, 16)], .010, S(PAINT, 0x666c6f), .0022, .03, 2)
hm = basis((0, .505, -1.945), unit((0, .13, 1)), (0, 1, 0))
add(arm.map(hm), every([screw(.0058, True, 'nut').move(x, .010, z) for x, z in ((-.165, .035), (.165, .035), (-.140, .150), (.140, .150), (-.120, .270), (.120, .270), (0, .020))]).map(hm))
for x in (-.062, .062):
    add((plate(rect(.066, .030, .006), [rect(.052, .011, .003)], .004, STEEL, .001) + every([screw(.0032).move(q, .004, 0) for q in (-.0295, .0295)])).move(x, .010, .052).map(hm), plate(rect(.054, .013, .003), (), .001, S(PAINT, 0x0a0b0b), .0003).move(x, .0095, .052).map(hm))
pad = cushion(.205, .150, .056, HIDE, 20, 16, 0, sag=.30)
add(pad.move(0, .010, .195).map(hm))
for x in (-.062, .062):
    strap = [np.array((x, .0125 + .0545 * max(0, 1 - abs((z - .195) / .084) ** 8) ** .4, z)) for z in np.linspace(.100, .290, 21)]
    ups = [unit((0, 1, (z - .195) * 12 * (abs(z - .195) > .066))) for _, _, z in strap]
    add(sweep(strap, bar(.020, .003, .0006), S(LEATHER, 0x3f2a1b), up=ups).map(hm), buckle(.026, .020, .0016).move(x, .012, .104).map(hm))
for k in (1, -1):
    add(tube([(k * .135, .74, -1.985), (k * .20, .62, -2.14), (k * .262, .47, -2.31)], .0115, GREY, 12, .04), lathe([(.020, 0), (.020, .004), (.014, .008)], GREY, 14, (1,)).on((k * .262, .455, -2.312)))
    add(turned(plate(rect(.050, .10, .008), [ring(.010, 0, .02, 14)], .004, GREY, .0012).on((k * .150, .725, -1.978), (0, .13, -1), (0, 1, 0)), 1))
add(switch_box(.11, .08, .05, S(PAINT, 0x3f474b)).move(.10, .457, -2.13), plug(.011).move(.10, .507, -2.13), cable([(.10, .545, -2.13), (.08, .575, -2.16), (.02, .52, -2.22), (-.06, .465, -2.24), (-.20, .462, -2.27)], .005))
add(lathe([(.040, 0), (.040, .008), (.034, .012), (.034, .060), (.028, .066), (0, .066)], [STEEL, STEEL, S(PAINT, 0x2d5f96), STEEL, STEEL], 22, (1, 3)).move(-.11, .457, -2.12), tube([(-.11, .52, -2.12), (-.11, .545, -2.14), (-.15, .52, -2.20), (-.24, .465, -2.24)], .004, BRASS, 7))

finish(c, 224)
