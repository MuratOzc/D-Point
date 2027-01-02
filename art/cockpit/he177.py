"""Cabin of the He 177 A-5: one round glass nose for all. Arranged after a wartime photograph of the pilot's seat of an He 177 A-3."""
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from kit_german import *  # noqa: E402,F403

c = start()
F, eye = Body(c.shape['fuselage']), c.eye
add = c.add
fine = lambda *p, to='still': c.add(*p, to=f'{to}+')
WALL, PANEL, RIB = S(PAINT, 0x596063), S(PAINT, 0x5f666a), S(PAINT, 0x656c6f)
FLOOR, REAR, FRONT, IN, X = -.50, 5.50, 7.03, .045, float(eye[0])
Q = math.pi / 2


def turned(p, side):
    return p if side > 0 else p.mirror()


skin = lambda z, s, i=IN: F.ring(z, s * Q, i)
to_middle = lambda q: unit((-q[0], .16 - q[1], 0))

LOW = -.36


def patch(z0, z1, s0, s1):
    z0, z1 = z0 - .003, z1 + .003
    rows_ = (0, .21, .5, .79, 1) if z1 - z0 < .1 else np.linspace(0, 1, max(2, round((z1 - z0) / .06)) + 1)
    return grid(lambda u, v: skin(z1 + (z0 - z1) * rows_[round(v * (len(rows_) - 1))], s0 + (s1 - s0) * u), max(2, round((s1 - s0) * 18)), len(rows_) - 1, WALL)


ROWS, COLUMNS = ((.34, .54), (.60, .86)), ((6.12, 6.46), (6.54, 6.88))
for z0, z1 in ((REAR, 6.12), (6.46, 6.54), (6.88, FRONT + .01)):
    add(patch(z0, z1, LOW, 2 - LOW))
for z0, z1 in COLUMNS:
    for a, b in ((LOW, .34), (.54, .60), (.86, 1.14), (1.40, 1.46), (1.66, 2 - LOW)):
        add(patch(z0, z1, a, b))
    for a, b in ROWS:
        k = 1.45
        corners = fillet([(z0 + .003, a * k + .003), (z1 - .003, a * k + .003), (z1 - .003, b * k - .003), (z0 + .003, b * k - .003)], .028, 3)
        loop = [q for p, r in zip(corners, corners[1:] + corners[:1]) for q in polyline([(*p, 0), (*r, 0)], .12)[:-1]]
        rim = [skin(z, s / k) for z, s, _ in loop]
        ups = [to_middle(q) for q in rim]
        frame = window_frame(rim, ups, .030, .008, RIB, .125) + sweep(rim, [(-.0025, -IN), (-.0025, .005), (.0025, .005), (.0025, -IN)], RUBBER, up=ups, closed=True)
        add(frame, frame.mirror())
for z in (5.72, 5.95, 6.50, 6.955):
    ring_ = [skin(z, s) for s in np.linspace(LOW, 2 - LOW, 38)]
    ups = [to_middle(q) for q in ring_]
    add(sweep(ring_, [(-.021, .0020), (-.013, .0030), (-.011, .020), (.011, .020), (.013, .0030), (.021, .0020)], RIB, up=ups, worn=(1, 2, 3)))
    fine(*(along(ring_, ups, lambda: rivet(.0032, WALL), .30, x, .001) for x in (-.0170, .0170)))
for s in (.10, .27, 1.0, 1.73, 1.90):
    line = [skin(z, s) for z in np.linspace(REAR + .02, 6.945, 16)]
    add(sweep(line, [(-.013, 0), (-.013, .0015), (0, .0015), (0, .015), (.0015, .015), (.0015, 0)], WALL, up=[to_middle(q) for q in line], worn=(3,)))

high = lambda y: abs(F.wall(REAR + .02, y, 1, IN - .01))
add(grid(lambda u, v: ((1 - 2 * u) * high(.985 - 1.50 * v), .985 - 1.50 * v, REAR + .02), 14, 14, WALL))
door = fillet([(-.27, -.42), (.27, -.42), (.27, .56), (.17, .74), (-.17, .74), (-.27, .56)], [.05, .05, .1, .1, .1, .1], 6)
back = basis((-.12, 0, REAR + .022), (0, 0, 1), (0, 1, 0))
add(plate([(-a, b) for a, b in door], (), .012, S(PAINT, 0x676e70), .002, .06, 2).map(back), sweep([np.array((-.12 + x * 1.09, .10 + (y - .10) * 1.06, REAR + .022)) for x, y in door], bar(.030, .020, .004), RIB, up=(0, 0, 1), closed=True, worn=EDGES))
add(lid(.36, .30, S(PAINT, 0x676e70)).on((-.12, .36, REAR + .034), (0, 0, 1), (0, 1, 0)), lid(.36, .36, S(PAINT, 0x676e70)).on((-.12, -.16, REAR + .034), (0, 0, 1), (0, 1, 0)))
add(lever_latch(.10).on((.09, .10, REAR + .036), (0, 0, 1), (-1, .15, 0)), *(lathe([(.012, -.04), (.012, .04), (.009, .042), (0, .042)], STEEL, 12, (1,)).move(-.405, y, REAR + .040) for y in (.45, -.25)))

deck = [(-.86, REAR), (.86, REAR), (.86, 6.40), (.80, 6.75), (.62, 7.03), (.12, 7.37), (-.12, 7.37), (-.62, 7.03), (-.80, 6.75), (-.86, 6.40)]
FL = S(PAINT, 0x444a4d)
add(plate(deck, (), .003, FL, .001, .16).move(0, FLOOR - .003, 0))
edge_ = [(.62, 7.03), (.12, 7.37), (-.12, 7.37), (-.62, 7.03)]
add(sweep(polyline([(x, FLOOR, z) for x, z in edge_], .05), bar(.018, .030, .003), RIB, up=(0, 1, 0), worn=EDGES))
for x in (X + .13, X - .13):
    add(sweep(polyline([(x, FLOOR, 6.58), (x, FLOOR, 7.02)], .04), [(-.062, .0), (-.050, .006), (-.044, .001), (.044, .001), (.050, .006), (.062, 0), (.062, -.001), (-.062, -.001)], S(PAINT, 0x5b6468), up=(0, 1, 0), worn=(1, 4)))
fine(*(row(lambda: rivet(.0030, FL), (x, FLOOR, 5.60), (x, FLOOR, 6.70), .14) for x in (-.72, -.15, .12, .72)), *(row(lambda: rivet(.0030, FL), (-.80, FLOOR, z), (.80, FLOOR, z), .14) for z in (5.90, 6.30)))
for x, r, s in ((.075, .012, S(PAINT, 0x6b6a55)), (.045, .012, S(PAINT, 0x6b6a55)), (.012, .006, S(METAL, 0x86795c))):
    add(tube([(x, FLOOR + .022, z) for z in np.linspace(5.6, 6.98, 9)], r, s, 7, .5))
for z in (5.9, 6.3, 6.7):
    add(box(.13, .012, .030, WALL, .002).move(.045, FLOOR, z))
c.shade(grid(lambda u, v: F.ring(REAR + (7.36 - REAR) * v, (2 - LOW + (2 + 2 * LOW) * u) * Q), 24, 8, WALL))
c.shade(grid(lambda u, v: F.ring(4.2 + (REAR - 4.2) * v, u * TAU), 40, 5, WALL), grid(lambda u, v: (F.ring(4.2, u * TAU) - (0, 0, 4.2)) * v + (0, 0, 4.2), 24, 2, WALL))

NOSE = S(PAINT, 0x5a6164)
mid = np.array((0, .16, 6.55))
inward = lambda path: [unit(mid - q) for q in path]
SILL, SOLID, TIP = 7.36, (2.64, 3.36), 7.785


def frame(path, w, d=.018, big=False):
    ups = inward(path)
    add(frame_channel(path, ups, w, d, NOSE, False, .005 if big else .004))
    (add if big else fine)(along(path, ups, lambda: screw(.0040 if big else .0032), .10 if big else .085, 0, .0002, .04))


def high(x, z, up):
    q = F.at(z)
    n, h = (q['n'], q['t']) if up > 0 else (q['m'], q['b'])
    return q['y'] + up * ((h - .012) * max(0, 1 - min(1, abs(x) / (q['w'] - .012)) ** n) ** (1 / n))


def front(closed):
    a, e = FRONT, TIP
    for _ in range(24):
        m = (a + e) / 2
        a, e = (a, m) if closed(m) else (m, e)
    return a


ease = lambda z0, z1, n: z0 + (z1 - z0) * np.sin(np.linspace(0, Q, n + 1))
frame([F.ring(7.060, a * Q, .012) for a in np.linspace(-.52, 2.52, 44)], .058, .022, True)
frame([F.ring(SILL, a * Q, .012) for a in np.linspace(SOLID[0] - .04, SOLID[1] + .04, 16)], .034)
for s in SOLID:
    frame([F.ring(z, s * Q, .012) for z in np.linspace(7.06, SILL, 6)], .034)
for y, w in ((.68, .024), (.30, .034), (-.13, .024), (-.45, .024)):
    zs_ = ease(7.075, front(lambda z: F.wall(z, y, 1, .012) < .002), 9)
    half = [np.array((F.wall(z, y, 1, .012), y, z)) for z in zs_]
    frame(half + [q * (-1, 1, 1) for q in half[-2::-1]], w)
for k, foot in ((.20, SILL), (.52, 7.075)):
    across = lambda z: k * (z - FRONT + 1)
    z1 = front(lambda z: across(z) >= F.at(z)['w'] - .012)
    half = lambda z0, up: [np.array((across(z), high(across(z), z, up), z)) for z in ease(z0, z1, 9)]
    path = half(7.075, 1) + half(foot, -1)[-2::-1]
    frame(path, .024)
    frame([q * (-1, 1, 1) for q in path], .024)
frame([np.array((0, high(0, z, 1), z)) for z in ease(front(lambda z: high(0, z, 1) < .30), TIP, 4)] + [np.array((0, high(0, z, -1), z)) for z in ease(SILL, TIP, 8)[-2::-1]], .020)

o = np.array(c.shape['panel']['o'])
n = unit(c.shape['panel']['n'])
ahead = unit(np.array((0, 1, 0)) - n * n[1])


def on_panel(p, u, v, h=0.):
    return p.map(basis((0, 0, 0), n, ahead)).move(*(o + np.array((-1, 0, 0)) * u + ahead * v + n * h))


dials = [(np.array(d['p']), d['r']) for d in c.shape['dials']]
flat = [(-(p - o)[0], float((p - o) @ ahead), r) for p, r in dials]
put = lambda p, u, v, h=0.: add(on_panel(p, u, v, h - .0005))
board = fillet([(-.255, .158), (.255, .158), (.318, .095), (.318, -.188), (-.318, -.188), (-.318, .095)], .022, 5)
add(on_panel(plate(board, [ring(r * .96, -u, v, 16) for u, v, r in flat], .004, S(PAINT, 0x474d50), .0012, .07), 0, 0, -.0045))
add(on_panel(sweep([np.array((x, -.018, z)) for x, z in board], bar(.004, .032, .001), PANEL, up=(0, 1, 0), closed=True, worn=EDGES), 0, 0, 0))
add(on_panel(plate(rect(.56, .30, .03, 0, -.02), (), .002, S(PAINT, 0x24292b), .0005, .06), 0, 0, -.070))
for i, (u, v, r) in enumerate(flat):
    put(bezel(r, S(BAKE, 0x4a2c20) if i in (2, 5) else BLACK, i != 2 and i < 4, 20), u, v)
for u, v in ((-.243, .143), (.243, .143), (0, .150), (-.300, .085), (.300, .085), (-.305, -.05), (.305, -.05), (-.305, -.176), (.305, -.176), (0, -.180), (-.168, -.180), (.168, -.180)):
    put(screw(.0046, True), u, v)
put(lamp('lampred', .006), -.268, .108); put(lamp('lampgreen', .006), .268, .108)
hood = [on_panel(P([(0, 0, 0)]), u, v, .006).v[0] for u, v in ((.322, .060), (.312, .110), (.266, .157), (.20, .170), (0, .172), (-.20, .170), (-.266, .157), (-.312, .110), (-.322, .060))]
add(pad_roll(hood, .0165, S(LEATHER, 0x2b2f30), up=(0, 0, 1), seam=False, n=10))
top = lambda u, v: on_panel(P([(0, 0, 0)]), .27 - .54 * u, .170 - .012 * abs(2 * u - 1) ** 4, .010 - .085 * v).v[0]
add(grid(top, 16, 4, S(LEATHER, 0x24272a), both=.004))
low = o + ahead * -.186
for k in (1, -1):
    add(sweep(polyline([(X + k * .235, low[1], low[2] + .015), (X + k * .235, FLOOR, 7.02)], .06), bar(.036, .014, .003), RIB, up=(0, 0, -1), worn=EDGES))
add(cable([(X + .20, low[1] + .05, 7.10), (X + .10, low[1] - .01, 7.09), (X - .02, low[1] + .005, 7.10), (X - .14, low[1] - .01, 7.09), (X - .24, low[1] + .04, 7.09)], .012), cable([(X + .15, low[1] + .02, 7.08), (X + .04, low[1] - .035, 7.07), (X - .10, low[1] - .03, 7.07), (X - .20, low[1] + .02, 7.08)], .006, S(PAINT, 0xb98a1e)))

m = basis((.005, .045, 7.035), unit((.40, .62, -.62)), (0, 1, .4))
p = plate(rect(.235, .225, .020, n=6), (), .034, S(PAINT, 0x4b5154), .006, .04, 2)
for i, q in enumerate(('temp', 'druck', 'druck', 'temp', 'volt', 'klappe')):
    p += small_gauge(q, .0245).move(.071 - .071 * (i % 3), .034, .062 - .066 * (i // 3))
p += label('motoren').scale(.92).move(0, .034, -.046)
for i in range(4):
    p += toggle(20 if i != 2 else -20).move(.066 - .044 * i, .034, -.073) + lamp('lampgreen' if i != 2 else 'lampred', .0052).move(.066 - .044 * i, .034, -.095)
add(p.map(m), box(.10, .47, .09, S(PAINT, 0x4b5154), .010, 2).move(-.02, FLOOR, 7.085), plug(.012).move(-.075, .03, 7.10))
add(label('brand177').on((-.02, -.115, 7.0395), (0, 0, -1), (0, 1, 0)), *(button(.0085, RED).on((-.02 + .034 - .0227 * i, -.150, 7.0395), (0, 0, -1)) for i in range(4)))

TOP, INNER = .010, .665
wide = lambda z: F.wall(z, TOP, 1, IN + .002)
zs = np.linspace(6.02, 6.98, 9)
line = [(INNER, 6.98)] + [(wide(z), z) for z in zs[::-1]] + [(INNER, 6.02)]
add(plate(line[::-1], (), .003, PANEL, .0012, .03).move(0, TOP - .003, 0))
add(side_plate(rect(.96, TOP - FLOOR, .004, 6.50, (TOP + FLOOR) / 2), PANEL, .002, .0008, dice=.07).move(INNER, 0, 0))
add(sweep(polyline([(INNER, TOP, 6.02), (INNER, TOP, 6.98)], .05), [(-.0025, -.026), (-.0025, -.002), (0, .0012), (.020, .0012), (.020, 0), (0, 0), (0, -.026)], PANEL, up=(0, 1, 0), worn=(1,)))
fine(row(lambda: rivet(.0026), (INNER + .012, TOP + .0012, 6.03), (INNER + .012, TOP + .0012, 6.97), .035), row(lambda: rivet(.0026), (INNER - .0025, TOP - .015, 6.03), (INNER - .0025, TOP - .015, 6.97), .035, (-1, 0, 0)))
for z in (6.02, 6.98):
    add(plate(rect(.20, TOP - FLOOR, .004), (), .002, PANEL, .0008, .06).on((INNER + .095, (TOP + FLOOR) / 2, z), (0, 0, 1 if z > 6.5 else -1), (0, 1, 0)))
add(box(.022, .11, .20, S(PAINT, 0x676e70), .003).move(INNER - .006, -.33, 6.35), grab(.08, .022).on((INNER - .017, -.20, 6.35), (-1, 0, 0)))
L = lambda p, x, z, h=0.: add(p.move(x, TOP + h, z))
for i in range(2):
    L(quadrant(.230, .024, .036, GREY), .715 + .066 * i, 6.735)
L(label('gas').turn('y', 90).scale(.95), .832, 6.735)
L(label('motoren').scale(.80), .745, 6.590); L(label('luftschraube'), .725, 6.900)
for i in range(4):
    L(plate(rect(.020, .034, .004), (), .003, BLACK, .0009) + toggle(22 if i % 2 else -22).move(0, .003, 0), .700 + .032 * i, 6.868)
L(plate(rect(.170, .140, .010), (), .012, BLACK, .003, .035, 2), .768, 6.475)
for i in range(4):
    L(ball_lever(.058, (RED, RED, YELLOW, YELLOW)[i], .0115).turn('x', 20 if i % 2 else -16), .710 + .038 * i, 6.490, .010)
L(label('gemisch'), .735, 6.425, .012); L(label('brandhahn').scale(.9), .803, 6.425, .012)
L(plate(ring(.040, n=32), (), .002, BLACK, .0007) + star_knob(.030), .735, 6.345); L(label('seitentrimm'), .735, 6.292); L(small_gauge('trimm', .0205), .815, 6.345); L(label('hoehentrimm'), .825, 6.305)
L(plate(rect(.170, .120, .008), (), .003, S(PAINT, 0x64757f), .0009, .03) + small_gauge('druck', .0220).move(.040, .003, .014) + small_gauge('eye', .0220).move(-.030, .003, .014) + label('atemluft').move(0, .003, -.040), .768, 6.200)
L(label('typ177'), .765, 6.090)
add(plug(.012).on((.845, TOP, 6.62)), cable([(.845, TOP + .035, 6.62), (.862, .10, 6.58), (.872, .16, 6.50), (.872, .19, 6.36), (.870, .20, 6.1), (.868, .20, 5.8)], .0065))

for k in (1, -1):
    run = lambda s, i=IN + .014, a=6.94, b=5.56, m=9: [skin(z, s, i) * (k, 1, 1) for z in np.linspace(a, b, m)]
    for s, r, col in ((.215, .0080, S(METAL, 0x7f8584)), (.198, .0055, S(PAINT, 0x7c5a22)), (.183, .0055, S(PAINT, 0x7d2620))):
        add(tube(run(s), r, col, 7, .2))
    add(cable(run(.075, IN + .013), .0095, None, 6, .05), cable(run(.060, IN + .012), .0060, S(PAINT, 0x23282b), 5, .08))
    for z in (6.80, 6.30, 5.84):
        q = skin(z, .215, IN + .002)
        add(clip(.008).on(q * (k, 1, 1), to_middle(q) * (k, 1, 1), (0, 0, 1)))
def box_on(p, z, s, k=1):
    q = skin(z, s, IN - .004) * (k, 1, 1)
    u = to_middle(skin(z, s)) * (k, 1, 1)
    add(p.on(q, u, (0, 1, 0)))
box_on(switch_box(.115, .150, .045, S(PAINT, 0x3f474b)) + pointer_knob(.0165, 25).move(-.024, .045, .032) + toggle(20).move(.030, .045, .035) + label('eigenv').move(0, .045, -.030) + lamp('lampgreen', .0055).move(.030, .045, .006), 6.725, .150)
box_on(switch_box(.110, .110, .040, S(PAINT, 0x3f474b)) + label('enteisung').move(0, .040, -.028) + toggle(20).move(-.020, .040, .014) + toggle(-20).move(.020, .040, .014), 6.225, .150)
R_ = lambda p, x, y, z: add(p.move(-x, y, z))
R_(plate(rect(.34, .62, .015), (), .010, S(PAINT, 0x5a5445), .002, .05), .700, -.020, 6.10)
R_(plate(rect(.25, .34, .002), (), .0008, S(CLOTH, 0xb9b196), .0002, .05).turn('y', 6), .690, -.0095, 6.12)
R_(tube([(0, 0, 0), (0, -.24, -.02), (0, -.47, 0)], .013, STEEL, 12, .06), .55, -.02, 6.36); R_(tube([(0, 0, 0), (0, -.47, 0)], .013, STEEL, 12, .06), .55, -.02, 5.84)
R_(tube([(-.06, .003, .04), (.05, .003, .08)], .0035, S(PAINT, 0xb0902a), 7, smooth=False), .66, -.008, 6.20)
box_on(switch_box(.150, .190, .060, S(PAINT, 0x343a3c)) + pointer_knob(.020, -30).move(.030, .060, .040) + small_gauge('volt', .021).move(-.032, .060, .040) + label('bombenwahl').scale(.92).move(0, .060, -.010) + label('bombenklappe').scale(.85).move(0, .060, -.045) + every([toggle(20 if i else -20).scale(.9).move(.036 - .036 * i, .060, -.072) for i in range(3)]), 6.725, .150, -1)
for i in range(2):
    add(lathe([(.030, 0), (.047, .014), (.050, .035), (.050, .280), (.046, .305), (.020, .325), (.012, .327), (.012, .345), (0, .345)], [S(PAINT, 0x2c5a86)] * 5 + [BRASS] * 3, 14, (4,)).turn('x', 90).move(-.790 + .022 * i, -.30 - .105 * i, 5.62), sweep([np.array((-.790 + .022 * i + math.cos(a) * .0525, -.30 - .105 * i + math.sin(a) * .0525, 5.80)) for a in np.linspace(0, TAU, 15)[:-1]], bar(.020, .003, .0008), STEEL, up=(0, 0, 1), closed=True))
sets = lambda flip: [small_gauge('scale', .032).move(.060 * flip, .003, .040), pointer_knob(.021, 30).move(-.050 * flip, .003, .044), round_knob(.012, .014).move(-.080 * flip, .003, -.020), round_knob(.012, .014).move(-.030 * flip, .003, -.020), label('fernbeding' if flip > 0 else 'fug25').move(.055 * flip, .003, -.030), lamp('lampgreen', .006).move(0, .003, -.055), lamp('lampred', .006).move(.03, .003, -.055)]
for y, flip in ((-.02, 1), (.205, -1)):
    add(rack(.27, .205, .20, sets(flip)).turn('y', 180).move(.655, y, 5.635))
add(box(.32, .020, .24, RIB, .003).move(.655, -.045, 5.64), *(tube([(.655 + x, -.04, 5.74), (.655 + x, FLOOR, 5.74)], .012, STEEL, 10, .1) for x in (-.13, .13)))
add(rack(.24, .17, .16, sets(-1)).turn('y', 180).move(-.640, .30, 5.620), box(.28, .018, .19, RIB, .003).move(-.640, .282, 5.62))

s0 = skin(6.71, 1.0, IN + .001)
p = plate(rect(.200, .330, .012), (), .030, S(PAINT, 0x3d4447), .005, .04, 2) + label('schalter177').scale(1.12).move(.040, .030, .045)
for i in range(8):
    p += (toggle(22 if i not in (3, 5) else -22)).scale(.9).move(-.012, .030, .045 + (3.5 - i) * .0219)
for i in range(4):
    p += fuse().scale(.86).move(-.058, .030, .105 - .040 * i)
p += label('bola').move(.045, .030, -.075) + pointer_knob(.0170, 20).move(.045, .030, -.110) + label('enteisung').scale(.9).move(-.005, .030, -.150)
p += every([screw(.0046, True).move(x * .088, .030, z * .152) for x in (-1, 1) for z in (-1, 1)])
add(p.on(s0, (0, -1, 0), (0, 0, 1)))
add(conduit([s0 + (.04, -.018, -.165), s0 + (.045, -.012, -.30), s0 + (.03, -.010, -.6), s0 + (.03, -.010, -1.1)], .010), lathe([(.030, 0), (.030, .006), (.024, .010), (.022, .030), (.016, .036), (0, .038)], [BLACK, BLACK, BLACK, S(PRINT), S(PRINT)], 20, (1,)).tint(BLACK).on(skin(6.30, 1.0, IN), (0, -1, 0)))

add(mg81().move(-.300, .520, 7.505))
add(lotfe().move(-.275, FLOOR + .02, 7.090), box(.24, .022, .26, RIB, .004).move(-.275, FLOOR, 7.075))
add(cable([(-.36, .47, 7.33), (-.45, .40, 7.22), (-.58, .30, 7.10), (-.72, .22, 7.0)], .010))

for k, name in ((1, 'pedal_l'), (-1, 'pedal_r')):
    at = (X + k * .130, -.180, 7.000)
    add(pedal().turn('x', -14), to=name, pivot=at)
    add(tube([(X + k * .130 - .055, -.178, 7.0), (X + k * .130 + .055, -.178, 7.0)], .009, STEEL, 12, smooth=False), pedal_arm(.10).move(X + k * .188, -.22, 7.01), sweep(polyline([(X + k * .188, -.18, 7.0), (X + k * .188, FLOOR, 7.0)], .08), bar(.024, .010, .002), RIB, up=(0, 0, -1), worn=EDGES))
HINGE = (X, FLOOR + .05, 6.820)
add(yoke_column(.525), to='stick', pivot=HINGE)
add(horn_yoke(), to='wheel', pivot=(X, HINGE[1] + .525, 6.845))
add(box(.16, .07, .13, S(PAINT, 0x565d60), .010, 2).move(X, FLOOR, 6.875))
for i in range(2):
    add(ball_lever(.150, S(BAKE, 0xc9c2a8), .0165, .004).move(-.0145 + .066 * i - .033, 0, 0), ball_lever(.150, S(BAKE, 0x7e2a20), .0165, -.004).move(.0175 + .066 * i - .033, -.002, -.004), to='throttle', pivot=(.748, TOP - .012, 6.735))
add(pilot_seat(FLOOR - eye[1], S(PAINT, 0x596063), CANVAS, S(LEATHER, 0x54402c), density=.52).move(*eye))
B = np.array((-.42, FLOOR + .045, 6.500))
add(bucket_seat(.38, .36, .42, 10, S(PAINT, 0x596063)).move(*B), cushion(.33, .30, .045, CANVAS, 7, 7, 0, sag=.3, edge=S(CLOTH, 0x57553d)).move(*(B + (0, .008, .175))))
add(cushion(.29, .30, .036, S(LEATHER, 0x54402c), 8, 15, 5, True, .12).map(basis((0, 0, 0), (0, math.sin(.17), math.cos(.17)), (0, 1, 0))).move(*(B + (0, .235, -.040))))
for k in (1, -1):
    add(sweep(polyline([(B[0] + k * .15, FLOOR, 6.42), (B[0] + k * .15, FLOOR, 6.90)], .08), bar(.030, .020, .003), STEEL, up=(0, 1, 0), worn=EDGES))
    lap = spline([B + (k * .185, .02, .06), B + (k * .19, .07, .09), B + (k * .14, .085, .16), B + (k * .12, .055, .28), B + (k * .13, -.02, .345)], .014)
    add(belt([np.array(q) for q in lap], [unit((k * .3, 1, .4))] * len(lap), .044))

finish(c, 224, .30)
