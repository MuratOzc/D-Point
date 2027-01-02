"""Cockpit of the Bf 109 K-4 with the Erla hood. Arranged after the photograph of the Bf 109 G-6/R3 of the National Air and Space Museum."""
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from kit_german import *  # noqa: E402,F403

c = start()
# Everything below was built around a cabin 81 cm further ahead and 5 cm higher; it moves as one piece at the end.
OFF = np.array((0, .05, .81))
for q in (*c.shape['fuselage'], *c.shape['glass']):
    q['y'] += OFF[1]
    q['z'] += OFF[2]
for d in c.shape['dials']:
    d['p'] = (np.array(d['p']) + OFF).tolist()
c.shape['panel']['o'] = (np.array(c.shape['panel']['o']) + OFF).tolist()
c.eye = c.eye + OFF
F, G, eye = Body(c.shape['fuselage']), Body(c.shape['glass']), c.eye
add = c.add
fine = lambda *p, to='still': c.add(*p, to=f'{to}+')
WALL, PANEL, FRAME = S(PAINT, 0x4f5659), S(PAINT, 0x596063), S(PAINT, 0x666d70)
FLOOR, SILL, Z0, Z1 = -.158, .468, .62, -.91


def turned(p, side):
    return p if side > 0 else p.mirror()


def wall(u, v):
    z, y = Z0 + (Z1 - Z0) * u, SILL + (FLOOR - .02 - SILL) * v
    return (F.wall(z, y, 1, .024), y, z)


half = grid(wall, 40, 18, WALL)
for z in (.12, -.14, -.40, -.66):
    path = [np.array((F.wall(z, y, 1, .024), y, z)) for y in np.linspace(SILL - .02, FLOOR, 15)]
    ups = [(-1, 0, 0)] * len(path)
    half += sweep(path, [(-.018, 0), (-.011, .001), (-.009, .016), (.009, .016), (.011, .001), (.018, 0)], WALL, up=ups, worn=(1, 2, 3))
    fine(*(turned(along(path, ups, lambda: rivet(.0024, WALL), .034, x, .001), k) for x in (-.0145, .0145) for k in (1, -1)))
for y in (.255, .06):
    path = [np.array((F.wall(z, y, 1, .024), y, z)) for z in np.linspace(Z1 + .02, .40, 24)]
    ups = [(-1, 0, 0)] * len(path)
    half += sweep(path, [(-.012, 0), (-.012, .0015), (.0, .0015), (.0, .014), (.0015, .014), (.0015, 0)], WALL, up=ups, worn=(3,))
    fine(*(turned(along(path, ups, lambda: rivet(.0024, WALL), .032, -.006, .0015), k) for k in (1, -1)))
add(half, half.mirror())
add(plate([(-.42, Z1), (.42, Z1), (.42, Z0), (-.42, Z0)], (), .003, S(PAINT, 0x3d4346), .001, .05).move(0, FLOOR - .003, 0))
for x in (.145, -.145):
    trough = [(-.062, .0), (-.050, .006), (-.044, .001), (.044, .001), (.050, .006), (.062, 0), (.062, -.001), (-.062, -.001)]
    add(sweep(polyline([(x, FLOOR, -.22), (x, FLOOR, .46)], .04), trough, S(PAINT, 0x5b6468), up=(0, 1, 0), worn=(1, 4)))
fine(*(row(lambda: rivet(.0028, WALL), (x, FLOOR, -.30), (x, FLOOR, .50), .034) for x in (-.225, -.066, .066, .225)))
add(grid(lambda u, v: ((2 * u - 1) * F.wall(Z0 - .02, .47 - .89 * v, 1, .01), .47 - .89 * v, Z0 - .02), 14, 14, S(PAINT, 0x3b4347)))
rear = lambda y: F.wall(Z1 + .008, y, 1, .016)
add(grid(lambda u, v: ((1 - 2 * u) * rear(SILL - .888 * v), SILL - .888 * v, Z1 + .008), 16, 20, WALL))
for x in (.21, -.21):
    add(sweep(polyline([(x, .43, Z1 + .010), (x, FLOOR, Z1 + .010)], .06), [(-.018, 0), (-.010, .016), (.010, .016), (.018, 0)], WALL, up=(0, 0, 1), worn=(0, 1, 2)))
AFT, END = -.644, -1.045
rim = lambda z: min(SILL + (AFT - z) * 1.058, .875)
skin = lambda z, t: np.array((F.wall(z, SILL + (rim(z) - SILL) * t, 1, .008), SILL + (rim(z) - SILL) * t, z))
LINING = S(PAINT, 0x555c5f)
back_ = grid(lambda u, v: skin(AFT + (END - AFT) * v, u), 10, 12, LINING, both=.002)
add(back_, back_.mirror())
add(grid(lambda u, v: ((1 - 2 * u) * F.wall(END, SILL + .41 * (1 - v), 1, .008), SILL + .41 * (1 - v), END), 16, 10, LINING))
add(grid(lambda u, v: ((1 - 2 * u) * F.wall(Z1 + (END - Z1) * v, SILL, 1, .004), SILL - .001, Z1 + .020 + (END - Z1 - .020) * v), 12, 4, S(PAINT, 0x4a5153), both=.002))
for x, r, s in ((.110, .010, S(PAINT, 0x6b6a55)), (-.110, .010, S(PAINT, 0x6b6a55)), (.215, .006, S(METAL, 0x86795c)), (-.215, .005, S(PAINT, 0x7a5a24)), (-.228, .005, S(PAINT, 0x6d1f1a))):
    add(tube([(x, FLOOR + .020, z) for z in np.linspace(-.32, .50, 8)], r, s, 8, .09))

c.shade(grid(lambda u, v: F.ring(Z1 + (Z0 - Z1) * v, .75 * math.pi + 1.5 * math.pi * u, .003), 40, 8, WALL))
for lo, hi in ((-2.0, END - .01), (.425, 1.6)):
    c.shade(grid(lambda u, v: F.ring(lo + (hi - lo) * v, u * TAU), 40, 5, WALL))
for z in (-2.0, 1.6):
    c.shade(grid(lambda u, v: F.ring(z, u * TAU) * (v, v, 1), 24, 2, WALL))

HOOP = .085
face = unit((0, .02, -1))
corner = fillet([(.287, .470), (.166, .846), (.136, .872), (-.136, .872), (-.166, .846), (-.287, .470)], [0, .012, .012, .012, .012, 0], 5)
hoop = [np.array((x, y, HOOP)) for x, y in corner]
hoop = [q for a, b in zip(hoop, hoop[1:]) for q in polyline([a, b], .03)[:-1]] + [hoop[-1]]
add(frame_channel(hoop, face, .032, .022, FRAME), along(hoop, face, lambda: screw(.0044), .088, 0, .0002, .05))
for k in (1, -1):
    foot = box(.050, .034, .040, FRAME, .008, 2)
    add(foot.on((k * .292, .472, HOOP + .004), (0, 1, 0)))
B, T, B2, T2 = (np.array(q) for q in ((.104, .652, .400), (.086, .868, .236), (.230, .640, .368), (.168, .836, .206)))
centre = np.array((0, .66, -.20))
flip = np.array((-1, 1, 1))
inward = lambda path: [unit(centre - q) for q in path]
LOW = polyline([(.287, .470, HOOP), tuple(B2), tuple(B)], .03)
for k in (1, -1):
    s_ = np.array((k, 1, 1))
    for lo, hi, w in ((B, T, .024), (B2, T2, .020)):
        post = polyline([lo * s_, hi * s_], .04)
        add(frame_channel(post, inward(post), w, .022, FRAME, lip=.005), along(post, inward(post), lambda: screw(.0036), .080, 0, .0002, .05))
    for path, w in (([T * s_, T2 * s_, (k * .163, .842, HOOP + .012)], .018), ([q * s_ for q in LOW], .026)):
        rail = polyline([tuple(q) for q in path], .03)
        add(frame_channel(rail, inward(rail), w, .014, FRAME, lip=.004))
    hem = polyline([(k * .296, .472, AFT + .02), (k * .182, .842, -1.005), (k * .136, .868, -1.015), (0, .870, -1.015)], .04)
    add(frame_channel(hem, inward(hem), .050, .016, FRAME))
    fine(along(hem, inward(hem), lambda: rivet(.0028), .040, 0, .0002, .02))
    eave = polyline([(k * .168, .846, HOOP), (k * .168, .846, -1.0)], .08)
    add(frame_channel(eave, inward(eave), .020, .012, FRAME))
for a in (T, B):
    line = polyline([a, a * flip], .04)
    add(frame_channel(line, inward(line), .024, .022, FRAME, lip=.005), along(line, inward(line), lambda: screw(.0040), .070, 0, .0002, .05))

zs = np.linspace(-.93, HOOP + .01, 30)
sill = [np.array((F.wall(z, SILL, 1, .0), SILL, z)) for z in zs]
section = [(-.050, -.040), (-.050, -.008), (-.046, .003), (-.036, .010), (-.016, .013), (.004, .012), (.004, .004), (.010, .004), (.010, .018), (.014, .020), (.020, .018), (.030, -.020), (.030, -.040)]
sides = [FRAME] * 5 + [S(METAL, 0x6e7476)] * 4 + [FRAME] * 4
for k in (1, -1):
    line = [q * (k, 1, 1) for q in sill]
    add(turned(sweep([q for q in sill], section, sides, up=(0, 1, 0), worn=(1, 2, 3, 6, 8, 9)), 1 if k > 0 else -1))
    fine(turned(along(sill, (0, 1, 0), lambda: rivet(.0026), .034, .026, .0118), k))
add(lever_latch(.115, S(PAINT, 0x3d4447)).turn('z', 28).move(.292, .481, -.33), lever_latch(.085, RED, S(PAINT, 0xc89a28)).turn('z', 24).move(.294, .480, -.09), label('kabine').scale(.9).turn('y', 90).turn('z', 38).move(.262, .453, -.185))

o = np.array(c.shape['panel']['o'])
n = unit(c.shape['panel']['n'])
ahead = unit(np.array((0, 1, 0)) - n * n[1])


def on_panel(p, u, v, h=0.):
    return p.map(basis((0, 0, 0), n, ahead)).move(*(o + np.array((-1, 0, 0)) * u + ahead * v + n * h))


dials = [(np.array(d['p']), d['r']) for d in c.shape['dials']]
flat = [(-(p - o)[0], float((p - o) @ ahead), r) for p, r in dials]
put = lambda p, u, v, h=0.: add(on_panel(p, u, v, h - .0005))
back = fillet([(-.222, .118), (.222, .118), (.292, .050), (.300, -.120), (.262, -.146), (-.262, -.146), (-.300, -.120), (-.292, .050)], .02, 4)
add(on_panel(plate(back, [ring(r * 1.02, -u, v, 18) for u, v, r in flat], .003, PANEL, .0009, .030), 0, 0, -.0075))
for q in (fillet([(-.216, .1265), (.216, .1265), (.216, -.041), (-.216, -.041)], .016, 5), fillet([(-.176, -.046), (.176, -.046), (.176, -.133), (-.176, -.133)], .014, 5)):
    lo, hi = min(b for _, b in q), max(b for _, b in q)
    add(on_panel(plate(q, [ring(r * .96, -u, v, 20) for u, v, r in flat if lo < v < hi], .0035, S(PAINT, 0x4a5053), .0011, .030), 0, 0, -.0040))
add(on_panel(plate(rect(.50, .24, .02, 0, -.02), (), .002, S(PAINT, 0x24292b), .0005, .05), 0, 0, -.06))
for i, (u, v, r) in enumerate(flat):
    big = i in (2, 3, 6, 8)
    put(bezel(r, S(BAKE, 0x4a2c20) if big else BLACK), u, v)
for u, v in ((-.207, .118), (.207, .118), (0, .119), (-.207, -.033), (.207, -.033), (-.168, -.125), (.168, -.125), (-.168, -.054), (.168, -.054)):
    put(screw(.0042, True), u, v)
for u, v in ((-.262, .066), (.262, .066), (-.284, -.10), (.284, -.10), (-.235, -.135), (.235, -.135)):
    put(screw(.0042, True), u, v, -.004)
put(button(.0085, RED), -.250, .018, -.004); put(label('zuendung').scale(.80), -.250, .044, -.004); put(pointer_knob(.0135, 30, False), -.252, -.022, -.006); put(label('aus').scale(.7), -.272, -.002, -.004)
put(lamp('lampgreen', .0055), -.232, -.066, -.004); put(lamp('lampgreen', .0055), -.254, -.066, -.004); put(lamp('lampred', .0055), -.276, -.066, -.004); put(label('fahrwerk').scale(.92), -.246, -.090, -.004); put(toggle(22), -.215, -.108, -.004); put(toggle(-22), -.240, -.112, -.004)
put(label('drehzahl').scale(.85), .250, .048, -.004); put(toggle(20), .240, .020, -.004); put(toggle(20), .264, .020, -.004); put(small_gauge('temp', .0175), .252, -.022, -.004); put(lamp('lampred', .0060), .236, -.072, -.004); put(lamp('lampyellow', .0055), .262, -.072, -.004); put(label('warnung').scale(.80), .240, -.108, -.004)

NOSE = lambda a: F.ring(.415, a, -.004)


def shield(u, v):
    k = 1 - 2 * u
    front = NOSE(.255 * math.pi + .49 * math.pi * u)
    rear_ = np.array((.292 * k, .566 - .020 * k * k - .085 * abs(k) ** 5, .098 + .020 * k * k))
    return rear_ + (front - rear_) * v + np.array((0, .012 * math.sin(math.pi * v), 0))


add(grid(shield, 28, 8, S(LEATHER, 0x24272a), both=.004))
for k in (1, -1):
    low = lambda t: LOW[min(len(LOW) - 1, int(t * (len(LOW) - 1) + .5))] * (k, 1, 1)
    add(grid(lambda u, v: low(v) + (shield(0 if k > 0 else 1, v) + (k * .004, -.004, 0) - low(v)) * u, 4, len(LOW) - 1, S(LEATHER, 0x24272a), both=.003))
add(pad_roll([np.array(shield(t, 0)) + (0, -.004, 0) for t in np.linspace(.01, .99, 17)], .0105, S(LEATHER, 0x2b2f30), up=(0, 0, 1), seam=False, n=10))
add(revi16().move(0, .570, .127), box(.070, .012, .090, STEEL, .002).move(0, .560, .135))
add(cable([(.012, .588, .212), (.035, .566, .225), (.07, .553, .22), (.11, .545, .20)], .0045, S(PAINT, 0xb98a1e)))
for i in range(3):
    add((box(.013, .046, .010, BLACK, .002) + box(.0055, .034, .003, S(PAINT, 0xd0cdbc), 0).move(0, .006, -.0055) + box(.0055, .012 + .006 * i, .0035, S(PAINT, 0xa83a22), 0).move(0, .006, -.0057)).turn('x', 16).move(.118 - .019 * i, .555, .150))
loom = [(.21, .30, .16), (.13, .265, .13), (.04, .262, .12), (-.05, .255, .125), (-.14, .27, .13), (-.22, .31, .17)]
add(cable(loom, .010), cable([(a, b - .012, d) for a, b, d in loom], .005, S(PAINT, 0xb98a1e)))

add(box(.150, .40, .34, S(PAINT, 0x565d60), .022, 3).move(0, -.155, .43))
add(lid(.108, .18, S(PAINT, 0x5f666a), .004).on((0, -.050, .259), (0, 0, -1), (0, 1, 0)))
add(*(screw(.0050, True).on((x, y, .2595), (0, 0, -1)) for x in (-.064, .064) for y in (.200, .105, -.06, -.14)))
add(label('tank109').on((0, .078, .2585), (0, 0, -1), (0, 1, 0)))
add(conduit([(-.079, .14, .33), (-.105, .11, .30), (-.112, .02, .30), (-.105, -.10, .27), (-.20, -.135, .16)], .0075), cable([(.079, .10, .32), (.100, .04, .30), (.098, -.09, .28), (.18, -.138, .18)], .0055))

at = lambda z, y, off=.028: np.array((F.wall(z, y, 1, off), y, z))
drum = np.array((.318, .085, -.120))
add(throttle_drum(.080, .048).move(*drum), box(.060, .05, .10, PANEL, .004).move(.362, .02, -.12))
arm = sweep(spline([(0, .05, 0), (0, .100, 0), (-.004, .128, .003), (-.010, .142, .004)], .014), bar(.017, .006, .0014), STEEL, up=(1, 0, 0), worn=EDGES)
grip = lathe([(.0125, 0), (.0170, .003), (.0178, .012), (.0178, .046), (.0150, .050), (.0150, .056), (.0170, .058), (.0170, .070), (.013, .074), (0, .074)], [BAKELITE, BAKELITE, BAKELITE, BLACK, S(PAINT, 0xc89a28), RED, RED, RED, RED], 20, (1, 7)).turn('z', 90).move(.006, .146, .004)
add(arm + grip + button(.0052, RED).on((-.022, .1630, .004)), to='throttle', pivot=tuple(drum))
add(label('gas').scale(.80).on((.2945, .012, -.120), (-1, 0, 0), (0, 1, 0)))
for x, q in ((.352, .148), (.304, .152)):
    add(flap_wheel(q).move(x, -.045, -.500))
add(box(.10, .06, .07, PANEL, .008, 2).move(.352, -.090, -.500), label('landeklappen').on((.338, .120, -.345), (-.4, 1, 0), (1, 0, 0)), label('hoehentrimm').on((.338, .106, -.315), (-.4, 1, 0), (1, 0, 0)))
add(small_gauge('klappe', .019).on(at(-.33, .185) + (-.018, 0, 0), (-1, .35, 0), (0, 1, 0)), box(.062, .018, .062, BLACK, .004).on(at(-.33, .185), (-1, .35, 0), (0, 1, 0)))
m = basis((.318, .205, .055), unit((-.55, .28, -.80)), (0, 1, 0))
p = plate(rect(.110, .150, .012), (), .003, PANEL, .001, .03)
p += quadrant(.090, .014, .018, BLACK).move(-.026, .003, .004) + lever(.052, RED, .0105).turn('x', 22).move(-.0275, .003, .004) + label('brandhahn').scale(.80).move(.022, .003, .062) + label('hahn109').scale(.58).move(.026, .003, -.062)
p += button(.0080, S(PAINT, 0x2f6b3c)).move(.030, .003, .036) + button(.0080, S(PAINT, 0x9c2219)).move(.030, .003, .010) + pointer_knob(.0120, -30, False).move(.026, .000, -.030) + every([screw(.0040, True).move(x, .003, z) for x in (-.046, .046) for z in (-.066, .066)])
add(p.map(m), box(.05, .05, .05, PANEL, .004).move(.355, .17, .07))
add(label('mw50').on(at(.085, -.02, .040), (-1, .2, -.3), (0, 1, 0)), ball_lever(.085, S(PAINT, 0xc89a28), .0125).turn('z', 38).turn('x', -14).move(*at(.01, .075, .045)), ball_lever(.070, RED, .0115).turn('z', 52).turn('x', 10).move(*at(-.02, .010, .045)))
add(label('kuehler').on(at(-.02, .118, .040), (-1, .25, 0), (0, 1, 0)))
add(switch_box(.10, .060, .026, S(PAINT, 0x454e53)).on(at(-.70, .19), (-1, .1, 0), (0, 1, 0)), label('fug25').on(at(-.70, .19, .056), (-1, .1, 0), (0, 1, 0)))

m = basis((-.318, .205, .055), unit((.55, .28, -.80)), (0, 1, 0))
p = plate(rect(.110, .150, .012), (), .003, PANEL, .001, .03) + small_gauge('druck', .0205).move(.014, .003, .040) + small_gauge('eye', .0205).move(.014, .003, -.014) + label('atemluft').scale(.86).move(0, .003, -.050) + round_knob(.0085, .012).move(-.034, .003, .046) + round_knob(.0085, .012).move(-.034, .003, .016) + lamp('lampred', .0055).move(-.034, .003, -.012)
p += every([screw(.0040, True).move(x, .003, z) for x in (-.046, .046) for z in (-.066, .066)])
add(p.map(m), box(.05, .05, .05, PANEL, .004).move(-.355, .17, .07))
q = at(-.205, .150, .024) * (-1, 1, 1)
n2 = unit((1, .16, 0))
m = basis(q, n2, (0, 1, 0))
p = plate(rect(.330, .230, .035, n=6), (), .046, S(PAINT, 0x3d4447), .010, .05, 3)
p += plate(rect(.285, .188, .014), (), .003, S(PAINT, 0x23282a), .0009, .04).move(0, .046, 0)
p += label('sicherungen').move(-.118, .049, .008) + label('schalter109').scale(1.02).move(.060, .049, .010)
for i in range(6):
    z = .078 - .0228 * i - .010 + .004
    p += box(.015, .010, .009, BAKELITE, .002, 2).turn('x', -15 if i != 5 else 15).move(.026, .048, z)
for i in range(5):
    p += fuse().scale(.86).move(-.072, .049, .062 - .031 * i)
for i in range(4):
    p += fuse().scale(.86).move(-.030, .049, .062 - .031 * i)
p += every([lamp(('lampgreen', 'lampred', 'lampyellow', 'lampgreen', 'lampred')[i], .0048).move(.112, .049, .066 - .030 * i) for i in range(5)])
p += every([screw(.0042, True).move(x, .049, z) for x in (-.134, .134) for z in (-.084, .084)])
add(p.map(m))
q = at(-.10, -.075, .026) * (-1, 1, 1)
add((switch_box(.190, .110, .055, S(PAINT, 0x2e3335)) + pointer_knob(.0165, 40).move(-.050, .055, .006) + pointer_knob(.0165, -20).move(.012, .055, .006) + label('fernbeding').move(-.020, .055, -.040) + toggle(18).move(.062, .055, .020) + lamp('lampgreen', .0055).move(.062, .055, -.014)).map(basis(q, unit((1, .30, 0)), (0, 1, 0))))
q = at(-.415, -.045, .028) * (-1, 1, 1)
add(regulator(.052).map(basis(q, unit((1, .42, .10)), (0, 1, 0))))
BL = S(PAINT, 0x2c5a86)
for a, b_ in ((-.0, .0045), (.018, .0035)):
    add(tube([q + (.055, -.045 - a, -.030), q + (.07, -.10 - a, -.05), q + (.03, -.17, -.10 - a), q + (-.005, -.22, -.18)], b_, BL, 8))
yellow = [(-.315, .300, .040), (-.300, .322, .000), (-.296, .325, -.08), (-.300, .318, -.20), (-.306, .300, -.34), (-.318, .262, -.47), (-.335, .200, -.60), (-.352, .130, -.72), (-.36, .08, -.88)]
add(tube(yellow, .0105, S(PAINT, 0xd0a21c), 12, .02), *(clip(.0105).on(np.array(yellow[i]) + (-.012, -.010, 0), unit((1, .5, 0)), (0, 0, 1)) for i in (2, 4, 6)), lathe([(.017, 0), (.017, .010), (.0145, .012), (.0145, .030), (.012, .034)], ALU, 18, (1, 3)).on((-.314, .296, .046), (0, -.4, 1)))
add(lathe([(.016, 0), (.016, .055), (.013, .058), (.0045, .058), (.0045, .085)], [ALU, ALU, STEEL, STEEL, STEEL], 16, (1,)).on((-.318, .335, .042), (0, 1, -.35)), lathe([(.012, 0), (.014, .004), (.014, .012), (0, .015)], BAKELITE, 16, (1,)).on((-.318, .414, .014), (0, 1, -.35)))
add(label('typ109').on(at(-.67, .165, .040) * (-1, 1, 1), (1, .1, 0), (0, 1, 0)), label('leucht').on(at(-.58, .000, .040) * (-1, 1, 1), (1, .2, 0), (0, 1, 0)))
for i in range(5):
    fine(lathe([(.0145, 0), (.0145, .004), (.0135, .005), (.0135, .030), (0, .030)], [BRASS, BRASS, S(PAINT, (0x8f2a20, 0x2f6b3c, 0xb99a3a)[i % 3])] + [S(PAINT, 0x8b8674)], 14, (1,)).on(at(-.56 - .032 * i, .050, .034) * (-1, 1, 1), (1, .3, 0)))
add(box(.036, .010, .170, STEEL, .002).on(at(-.624, .050, .028) * (-1, 1, 1), (1, .3, 0)))
for k in (1, -1):
    run = lambda y, i=.036, a=.36, b=-.86, m=11: [(F.wall(z, y, 1, i) * k, y + .004 * math.sin(z * 9), z) for z in np.linspace(a, b, m)]
    add(tube(run(.305), .0060, S(METAL, 0x7f8584), 8, .06), tube(run(.290), .0042, S(PAINT, 0x7c5a22), 7, .06), cable(run(-.020, .036), .0075), cable(run(-.040, .034), .0050, S(PAINT, 0x23282b)), tube(run(-.085, .034), .0055, S(PAINT, 0x7d2620 if k > 0 else 0xb98a1e), 7, .06))
    for z in (.02, -.27, -.55, -.80):
        add(clip(.0060).on((F.wall(z, .305, 1, .030) * k, .305, z), (-k, 0, 0), (0, 0, 1)), clip(.0075).on((F.wall(z, -.020, 1, .028) * k, -.020, z), (-k, 0, 0), (0, 0, 1)))

for k, name in ((1, 'pedal_l'), (-1, 'pedal_r')):
    at_ = (k * .165, .118, .300)
    add(pedal().turn('x', -14), to=name, pivot=at_)
    add(tube([(k * .165 - .055, .120, .300), (k * .165 + .055, .120, .300)], .009, STEEL, 12, smooth=False), pedal_arm(.10).move(k * .220, .078, .310), box(.018, .06, .03, GREY, .003).move(k * .220, .088, .300))
HINGE = (0, -.118, -.060)
add(stick_kg13(.330), to='stick', pivot=HINGE)
add(leather_boot(.066, .115, .028, S(LEATHER, 0x96602c)).move(0, FLOOR + .002, HINGE[2]))
add(tube([(-.20, -.130, -.15), (.20, -.130, -.15)], .014, S(PAINT, 0x6f6a55), 14, smooth=False))
add(pilot_seat(FLOOR - eye[1], S(PAINT, 0x4e5659), S(LEATHER, 0x2f3436), S(LEATHER, 0x3a3f41)).move(*eye))
for k in (1, -1):
    add(tube([(k * .125, .72, -.866), (k * .17, .60, -.93), (k * .21, .475, -1.0)], .0115, GREY, 12, .04))
add(switch_box(.13, .10, .055, S(PAINT, 0x3f474b)).move(-.03, .518, -.975), plug(.011).move(-.05, .573, -.975), cable([(-.05, .611, -.975), (-.06, .623, -.995), (.02, .57, -1.015), (.08, .490, -1.02)], .005))

for parts in (*c.groups.values(), c.dark):
    parts[:] = [q.move(*-OFF) for q in parts]
c.pivots = {k: tuple(np.array(v) - OFF) for k, v in c.pivots.items()}
c.eye = c.eye - OFF
finish(c, 224, .15)
