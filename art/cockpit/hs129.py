"""Cockpit of the Hs 129 B-2: the armoured tub is a triangle that leaves no room at the shoulders. Arranged after the wartime photograph of its cabin with the hood off."""
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from kit_german import *  # noqa: E402,F403

c = start()
SET = np.array((0, -.08, .30))  # the numbers below count from a cabin that sits this much higher and further back than in the aircraft
for q in [c.shape['panel']['o'], *(d['p'] for d in c.shape['dials'])]:
    q[:] = np.array(q) - SET
eye = c.eye - SET
A, IN = .30 * math.pi, .022
ROOF, TOPS, WIDEST = .755, .165, -.32  # the steel box of hs129hull.ts: height and half width of its flat roof, its widest line
SLOPE = .333
FOOT, HEAD = (1.16, .415), (1.02, .755)
deck = lambda z: float(np.interp(z, (1.16, 1.45, 1.70, 1.95, 2.10, 2.20), (.415, .295, .18, .03, -.105, -.29)))
sill = lambda z: float(np.interp(z, (.78, FOOT[0]), (.23, .38))) if z <= FOOT[0] else deck(z) - .035
slope = lambda y: TOPS + (ROOF - y) * SLOPE


class Box:
    """One section of the steel box; `ring` turns from the widest line (0) over the sill (A) to the middle of the roof (a quarter turn) and round the floor."""
    def wall(self, z, y, side=1, inset=0.):
        x = slope(y) if z < 1.45 else slope(y) * float(np.interp(z, (1.45, 1.70, 1.95, 2.10, 2.20), (1, .90, .69, .44, .1)))
        return side * (x - inset)

    def ring(self, z, a, inset=0.):
        a %= TAU
        k = 1 if math.cos(a) >= 0 else -1
        if a > math.pi:
            q, w = a - math.pi, self.wall(z, WIDEST)
            return np.array((k * (w - inset) * abs(math.cos(q)) ** .6, WIDEST - (.17 - inset) * math.sin(q) ** .6, z))
        a, y0, top = min(a, math.pi - a), sill(z), ROOF if z <= HEAD[0] else float(np.interp(z, (HEAD[0], FOOT[0]), (ROOF, FOOT[1]))) if z < FOOT[0] else deck(z)
        if a <= A:
            y = WIDEST + (y0 - WIDEST) * a / A
            return np.array((k * self.wall(z, y, 1, inset), y, z))
        x = self.wall(z, top)
        run = (top - y0) * 1.05
        d = (a - A) / (math.pi / 2 - A) * (run + x)
        y = y0 + min(1, d / run) * (top - y0)
        return np.array((k * max(0, (self.wall(z, y) if d < run else x - (d - run)) - inset), y - inset * (d >= run), z))


F = G = Box()
add = c.add
fine = lambda *p, to='still': c.add(*p, to=f'{to}+')
WALL, PANEL, RIM = S(PAINT, 0x7a7e73), S(PAINT, 0x646a6d), S(PAINT, 0xa3a79d)
FLOOR, TOP, INNER = -.44, -.02, .212
Z0, Z1 = 1.60, .15


def turned(p, side):
    return p if side > 0 else p.mirror()


edge = lambda z, out=0.: F.ring(z, A, -out)
side_x = lambda z, y, _=1, inset=0.: min(F.wall(z, y, 1, inset), float(np.interp(y, (-.03, .03), (.342, .298))) + .024 - inset + .12 * min(1, max(0, (z - 1.42) / .1)))


def wall(u, v):
    z = Z0 + (Z1 - Z0) * u
    e = edge(z)
    y = e[1] + (FLOOR - .02 - e[1]) * v
    return (side_x(z, y, 1, .024 * min(1, v * 6)), y, z)


half = grid(wall, 40, 18, WALL)
for z in (1.36, 1.10, .84, .58, .32):
    path = [np.array(wall((z - Z0) / (Z1 - Z0), t)) for t in np.linspace(.06, .97, 14)]
    ups = [(-1, .35, 0)] * len(path)
    half += sweep(path, [(-.020, 0), (-.012, .001), (-.010, .015), (.010, .015), (.012, .001), (.020, 0)], WALL, up=ups, worn=(1, 2, 3))
    fine(*(turned(along(path, ups, lambda: rivet(.0024, WALL), .034, x, .001), k) for x in (-.016, .016) for k in (1, -1)))
add(half, half.mirror())
add(plate([(-.43, Z1), (.43, Z1), (.43, Z0), (-.43, Z0)], (), .003, S(PAINT, 0x3d4346), .001, .05).move(0, FLOOR - .003, 0))
for x in (.125, -.125):
    trough = [(-.062, .0), (-.050, .006), (-.044, .001), (.044, .001), (.050, .006), (.062, 0), (.062, -.001), (-.062, -.001)]
    add(sweep(polyline([(x, FLOOR, .94), (x, FLOOR, 1.50)], .04), trough, S(PAINT, 0x5b6468), up=(0, 1, 0), worn=(1, 4)))
fine(*(row(lambda: rivet(.0028, WALL), (x, FLOOR, .90), (x, FLOOR, 1.52), .034) for x in (-.21, -.045, .045, .21)))
add(grid(lambda u, v: ((2 * u - 1) * side_x(Z0 - .02, .195 - .655 * v, 1, .01), .195 - .655 * v, Z0 - .02), 14, 14, S(PAINT, 0x3b4347)))
wide_ = lambda y: G.wall(Z1 + .01, y, 1, .012) if y > .2 else side_x(Z1 + .01, y, 1, .012)
add(grid(lambda u, v: ((1 - 2 * u) * wide_(.745 - 1.20 * v), .745 - 1.20 * v, Z1 + .01), 16, 26, WALL))
for x in (.12, -.12):
    add(sweep(polyline([(x, .70, Z1 + .012), (x, FLOOR, Z1 + .012)], .06), [(-.018, 0), (-.010, .016), (.010, .016), (.018, 0)], WALL, up=(0, 0, 1), worn=(0, 1, 2)))
for x, r, s in ((.028, .011, S(PAINT, 0x6b6a55)), (-.028, .011, S(PAINT, 0x6b6a55)), (.165, .006, S(METAL, 0x86795c)), (-.160, .005, S(PAINT, 0x7a5a24))):
    add(tube([(x, FLOOR + .022, z) for z in np.linspace(.85, 1.52, 8)], r, s, 9, .09))
for z in (1.02, 1.30):
    add(box(.40, .012, .030, WALL, .002).move(0, FLOOR, z), *(clip(.008, STEEL).move(x, FLOOR + .012, z) for x in (.10, -.10)))

c.shade(grid(lambda u, v: F.ring(Z1 + (Z0 - Z1) * v, math.pi - A + (math.pi + 2 * A) * u, .003), 40, 8, WALL))
for lo, hi in ((-.9, Z1), (1.50, 2.5)):
    c.shade(grid(lambda u, v: F.ring(lo + (hi - lo) * v, u * TAU), 40, 5, WALL))
for z in (-.9, 2.5):
    c.shade(grid(lambda u, v: (F.ring(z, u * TAU) - (0, -.2, z)) * v + (0, -.2, z), 24, 2, WALL))

zs = np.linspace(FOOT[0], Z1 + .02, 30)
for k in (1, -1):
    line = [edge(z) + (-.004, -.002, 0) for z in zs]
    add(turned(sweep(line, bar(.015, .040, .0025), RIM, up=(-.35, 1, 0), worn=EDGES), k))
    fine(turned(along(line, (-.35, 1, 0), lambda: screw(.0050), .11, 0, .020, .06), k))

HOOD, RAIL = S(PAINT, 0x777b70), S(PAINT, 0x868a80)
on_side = lambda z, y, inset=IN: np.array((slope(y) - inset, y, z))
roof = lambda z, s: on_side(z, .23 + (ROOF - .23) * s / .75) if s < .75 else np.array((max(0, (TOPS - IN) * (1 - (s - .75) / .25)), ROOF - IN, z))
FRONT, WINDOW = 1.09, [(1.075, .435), (.985, .685), (.306, .685), (.372, .285), (.78, .285)]
side_up = [unit((-1, -.33, 0))]


def flat(a, b, d, e, nu, nv):
    """A sheet of the hood between four points (z, y) of its side."""
    a, b, d, e = (on_side(*q, IN - .006) for q in (a, b, d, e))
    p = grid(lambda u, v: (a + (b - a) * u) * (1 - v) + (e + (d - e) * u) * v, nu, nv, HOOD)
    add(p, p.mirror())


flat((1.03, .745), (Z1, .745), (Z1, .685), (.985, .685), 16, 2)
flat((1.032, .745), (.985, .685), (1.075, .435), (1.164, .415), 3, 8)
flat((1.164, .380), (1.075, .435), (.78, .285), (.78, .23), 2, 8)
flat((1.164, .415), (1.075, .435), (1.075, .435), (1.164, .380), 2, 2)
flat((.78, .285), (.372, .285), (.36, .23), (.78, .23), 10, 2)
flat((.306, .685), (Z1, .685), (Z1, .23), (.372, .23), 6, 12)
loop = [q for p, r in zip(WINDOW, WINDOW[1:] + WINDOW[:1]) for q in polyline([(*p, 0), (*r, 0)], .035)[:-1]]
rim = [on_side(z, y) for z, y, _ in loop]
frame = window_frame(rim, side_up * len(rim), .030, .008, RAIL) + sweep(rim, [(-.0022, -IN), (-.0022, .004), (.0022, .004), (.0022, -IN)], RUBBER, up=side_up * len(rim), closed=True)
add(frame, frame.mirror())
top_ = lambda x0, x1, z0, z1, nu, nv: grid(lambda u, v: (x0 + (x1 - x0) * u, ROOF - IN + .006, z0 + (z1 - z0) * v), nu, nv, HOOD)
LIGHT = (.37, .89)
add(top_(-.147, .147, LIGHT[1], 1.02, 8, 4), top_(-.147, .147, Z1, LIGHT[0], 8, 6), top_(.10, .147, *LIGHT, 2, 10), top_(-.147, -.10, *LIGHT, 2, 10))
hatch = [np.array((x, ROOF - IN, z)) for x, z, _ in (q for p, r in zip(((.10, .37), (.10, .89), (-.10, .89), (-.10, .37)), ((.10, .89), (-.10, .89), (-.10, .37), (.10, .37))) for q in polyline([(*p, 0), (*r, 0)], .035)[:-1])]
add(window_frame(hatch, [(0, -1, 0)] * len(hatch), .026, .007, RAIL), sweep(hatch, [(-.0022, -IN), (-.0022, .004), (.0022, .004), (.0022, -IN)], RUBBER, up=[(0, -1, 0)] * len(hatch), closed=True))
for k in (1, -1):
    line = [np.array((TOPS - IN - .004, ROOF - IN - .008, z)) for z in np.linspace(Z1 + .01, 1.0, 16)]
    add(turned(sweep(line, [(-.016, 0), (-.010, .010), (.010, .010), (.016, 0)], HOOD, up=(-1, -.8, 0), worn=(0, 1, 2)), k))
    seam_ = [on_side(z, y) for z, y in zip(np.linspace(.25, .18, 12), np.linspace(.25, .72, 12))]
    add(turned(sweep(seam_, [(-.020, 0), (-.012, .012), (.012, .012), (.020, 0)], HOOD, up=side_up * 12, worn=(0, 1, 2)), k))
add(cushion(.13, .17, .026, S(LEATHER, 0x45382c), 14, 14, 0, sag=.15).on((0, ROOF - IN - .002, .265), (0, -1, 0)), grab(.11, .030, .0055, S(PAINT, 0x2b2e2f)).turn('y', 90).on((0, ROOF - IN - .002, .955), (0, -1, 0)))
for k in (1, -1):
    n = unit((-1, -.33, 0))
    at = on_side(.90, .715)
    add(turned(plate(rect(.034, .060, .006), (), .004, STEEL, .001).on(at, n, (0, 1, 0)) + (ball_lever(.070, RED if k > 0 else BAKELITE, .0105)).on(at + n * .006, unit((-.55, -.85, -.15)), n), k))
add(label('notabwurf').on(on_side(.80, .715) + n * .002, n, (0, 1, 0)))

PANE = S(PAINT, 0x74796f)
up_ = unit((0, -(FOOT[0] - HEAD[0]), -(HEAD[1] - FOOT[1])))
screen = lambda x, t: np.array((x * (.262 + (TOPS - .262) * t), FOOT[1] + (HEAD[1] - FOOT[1]) * t, FOOT[0] + (HEAD[0] - FOOT[0]) * t)) + up_ * .020
for k in (1, -1):
    post = [screen(.90, t) for t in np.linspace(.02, .98, 14)]
    add(turned(frame_channel(post, up_, .046, .022, PANE), k))
    add(turned(grid(lambda u, v: screen(.92, u) * (1 - v) + (on_side(FOOT[0] + (HEAD[0] - FOOT[0]) * u - .006, FOOT[1] + (HEAD[1] - FOOT[1]) * u, .016)) * v, 10, 2, PANE, both=.003), k))
    add(turned(along(post, up_, lambda: screw(.0038), .070, 0, .0002, .05), k))
for t in (.05, .955):
    bar_ = [screen(x, t) for x in np.linspace(.93, -.93, 16)]
    add(frame_channel(bar_, up_, .036, .022, PANE), along(bar_, up_, lambda: screw(.0038), .070, 0, .0002, .04))

SHIELD = S(LEATHER, 0x24272a)


def shield(u, v):
    k = 1 - 2 * u
    return np.array((k * (.268 + .042 * v), FOOT[1] + .004 + (.240 - FOOT[1] - .004) * v, FOOT[0] - .014 + (1.376 - FOOT[0] + .014) * v))


add(grid(shield, 26, 8, SHIELD, both=.004))
cheek = grid(lambda u, v: shield(0, u) * (1 - v) + np.array((.33, .12, 1.20 + .19 * u)) * v, 8, 5, SHIELD, both=.003)
add(cheek, cheek.mirror())
add(pad_roll([np.array(shield(t, 0)) + (0, -.002, -.004) for t in np.linspace(.02, .98, 15)], .0095, S(LEATHER, 0x2b2f30), up=(0, 0, 1), seam=False, n=10))

o = np.array(c.shape['panel']['o'])
n = unit(c.shape['panel']['n'])
ahead = unit(np.array((0, 1, 0)) - n * n[1])


def on_panel(p, u, v, h=0.):
    return p.map(basis((0, 0, 0), n, ahead)).move(*(o + np.array((-1, 0, 0)) * u + ahead * v + n * h))


dials = [(np.array(d['p']), d['r']) for d in c.shape['dials']]
flat = [(-(p - o)[0], float((p - o) @ ahead), r) for p, r in dials]


def room(v, want):
    q = o + ahead * v
    return min(want, side_x(q[2], q[1], 1, .032))


right = [(room(v, w), v) for v, w in ((.121, .30), (.100, .30), (.070, .30), (.030, .30), (-.030, .295), (-.068, .29))] + [(.162, -.074), (.158, -.160), (.112, -.248)]
outline = [(-a, b) for a, b in right] + [(a, b) for a, b in right[::-1]]
add(on_panel(plate(fillet([(-a, b) for a, b in outline], .012, 3), [ring(r * .96, -u, v, 20) for u, v, r in flat], .003, PANEL, .0009, .030), 0, 0, -.0035))
add(on_panel(plate(rect(.44, .24, .02, 0, 0), (), .002, S(PAINT, 0x24292b), .0005, .05), 0, 0, -.06), on_panel(plate(rect(.28, .13, .02, 0, -.17), (), .002, S(PAINT, 0x24292b), .0005, .05), 0, 0, -.06))
for u, v, r in flat:
    add(on_panel(bezel(r, S(BAKE, 0x3a241d) if r < .04 else BLACK), u, v, -.0005))
for u, v in ((-.196, .108), (.196, .108), (0, .118), (-.10, .119), (.10, .119), (-.245, .030), (.245, .030), (-.272, -.055), (.272, -.055), (-.148, -.092), (.148, -.092), (-.108, -.234), (.108, -.234), (0, -.234)):
    add(on_panel(screw(.0042, True), u, v, -.0005))
for i, (q, u, v) in enumerate((('lampred', -.222, -.004), ('lampgreen', -.222, -.024), ('lampred', .222, -.004), ('lampgreen', .222, -.024))):
    add(on_panel(lamp(q, .0052), u, v, -.0005))
put = lambda p, u, v: add(on_panel(p, u, v, -.0005))
put(label('links').scale(.8), -.246, -.014); put(label('rechts').scale(.8), .246, -.014); put(label('zuendung'), .235, -.052); put(label('fahrwerk'), -.235, -.052)
put(label('kanone'), 0, -.170); put(pointer_knob(.0125, 40, False), -.052, -.205); put(toggle(25), -.012, -.208); put(toggle(-25), .012, -.208); put(lamp('lampyellow', .0055), .040, -.203); put(lamp('lampred', .0055), .064, -.203)
put(plate(rect(.026, .054, .004), (), .003, BLACK, .0009) + box(.006, .010, .016, RED, .002).move(0, .002, .012), -.104, -.190); put(label('aus').scale(.8), -.128, -.176)
put(round_knob(.0105, .013), .104, -.188); put(label('verdunkler').scale(.72), .104, -.166)
loom = [(.20, .16, 1.42), (.12, .105, 1.40), (.04, .10, 1.39), (-.05, .09, 1.40), (-.13, .115, 1.39), (-.21, .17, 1.42)]
add(cable(loom, .010), cable([(a, b + .012, d - .010) for a, b, d in loom], .005, S(PAINT, 0xb98a1e)))
low, foot_z = o + ahead * -.245, 1.30
for k in (1, -1):
    add(sweep(polyline([(k * .085, low[1], low[2] + .012), (k * .085, FLOOR, foot_z)], .06), bar(.028, .010, .002), PANEL, up=(0, 0, -1), worn=EDGES))
post_n = unit(np.cross((1, 0, 0), np.array((0, FLOOR, foot_z)) - (0, low[1], low[2] + .012)))
add(plate(rect(.165, float(low[1] - FLOOR), .002), (), .002, S(PAINT, 0x4c5254), .0006, .04).on((0, (low[1] + FLOOR) / 2, (low[2] + .012 + foot_z) / 2 + .008), -post_n if post_n[2] > 0 else post_n, (0, 1, 0)))

add(revi16(S(PAINT, 0x3b4037)).move(0, .345, 1.327))

wide = lambda z: side_x(z, TOP, 1, .026)
BACK, AHEAD = .40, 1.225
for k in (1, -1):
    top = [(INNER, AHEAD), (wide(AHEAD), AHEAD), (wide(.8), .80), (wide(BACK), BACK), (INNER, BACK)]
    add(turned(plate(top[::-1], (), .003, PANEL, .0012, .021).move(0, TOP - .003, 0), k))
    side = plate(rect(AHEAD - BACK, TOP - FLOOR, .004, (AHEAD + BACK) / 2, (TOP + FLOOR) / 2), (), .002, PANEL, .0008, .052)
    add(turned(side.map(np.array([[0, -1, 0, 0], [0, 0, 1, 0], [1, 0, 0, 0], [0, 0, 0, 1.]])).move(INNER + .002, 0, 0), k))
    line = polyline([(INNER, TOP, BACK), (INNER, TOP, AHEAD)], .03)
    add(turned(sweep(line, [(-.0025, -.022), (-.0025, -.002), (0, .0012), (.018, .0012), (.018, 0), (0, 0), (0, -.022)], PANEL, up=(0, 1, 0), worn=(1,)), k))
    fine(turned(row(lambda: rivet(.0024), (INNER + .011, TOP + .0012, BACK), (INNER + .011, TOP + .0012, AHEAD), .030), k), turned(row(lambda: rivet(.0024), (INNER - .0025, TOP - .013, BACK), (INNER - .0025, TOP - .013, AHEAD), .030, (-1, 0, 0)), k))
    add(turned(plate(rect(.17, TOP - FLOOR + .02, .004), (), .003, PANEL, .0009, .05).on(((INNER + wide(AHEAD)) / 2, (TOP + FLOOR) / 2, AHEAD), (0, 0, 1), (0, 1, 0)), k))

across = lambda x: INNER + (x - .235) * .743
L = lambda p, x, z, h=0.: add(p.move(across(x), TOP + h, z))
R = lambda p, x, z, h=0.: add(p.move(-across(x), TOP + h, z))
L(pointer_knob(.0150, 25, False), .275, 1.180, -.002); L(pointer_knob(.0150, 25, False), .335, 1.180, -.002); L(label('zuendung'), .305, 1.150)
for i in (0, 1):
    L(quadrant(.195, .020, .026, GREY), .282 + .051 * i, 1.030)
add(label('gas').on((side_x(1.03, .03, 1, .026), .012, 1.030), (-1, .1, 0), (0, 1, 0)))
L(label('luftschraube'), .310, .908)
for i in (0, 1):
    L(plate(rect(.020, .036, .004), (), .003, BLACK, .0009) + toggle(24 - 48 * i).move(0, .003, 0), .285 + .045 * i, .878)
L(plate(rect(.118, .070, .008), (), .010, BLACK, .002), .315, .812)
L(ball_lever(.075, RED, .0135).turn('x', 16), .285, .812, .008); L(ball_lever(.062, YELLOW, .0135).turn('x', -18), .345, .812, .008)
L(label('fahrwerk').scale(.92), .282, .768); L(label('landeklappen').scale(.92), .348, .768)
L(plate(ring(.030, n=28), (), .002, BLACK, .0007) + star_knob(.021), .285, .718); L(label('hoehentrimm'), .345, .735); L(small_gauge('trimm', .0165), .345, .704)
L(rocker_row(6, .046, .0232, BLACK, (2,)), .288, .595); L(label('netz129'), .338, .595)
L(lid(.116, .085, PANEL), .310, .465)
for i in range(4):
    L(lamp(('lampgreen', 'lampgreen', 'lampred', 'lampred')[i], .0050), .398, .868 - .016 * i)
add(plug(.009).on((.327, TOP, .748)), cable([(.327, TOP + .026, .748), (.306, .045, .72), (.285, .10, .60), (.285, .16, .48), (.27, .20, .34)], .0055))

R(plate(rect(.115, .100, .008), (), .004, S(PAINT, 0x747a7b), .0012, .03) + pointer_knob(.0200, -35).move(0, .003, .008) + label('frequenz').move(0, .004, -.036), .310, 1.155)
R(plate(rect(.118, .150, .008), (), .024, BLACK, .003, .03, 2), .310, 1.005)
R(ball_lever(.060, CREAM, .0135).turn('x', -22), .280, 1.030, .022); R(star_knob(.017, BAKELITE, .011, 5), .340, 1.035, .022); R(label('bombenwahl'), .310, .972, .024); R(toggle(20), .285, .950, .024); R(lamp('lampred', .0055), .312, .950, .024); R(lamp('lampgreen', .0055), .336, .950, .024)
R(plate(fillet([(-.014, -.030), (.014, -.030), (.014, .030), (-.014, .030)], .012, 5), (), .002, YELLOW, .0006) + grab(.050, .022, .0048, RED).move(0, .001, 0), .262, .880); R(label('kuehler'), .330, .895); R(small_gauge('klappe', .018), .345, .855)
R(plate(rect(.118, .090, .008), (), .003, S(PAINT, 0x64757f), .0009, .03) + small_gauge('druck', .0180).move(.028, .003, .012) + small_gauge('eye', .0180).move(-.028, .003, .012) + label('atemluft').move(0, .003, -.030), .312, .775); R(star_knob(.019, BLUE, .012, 5), .295, .690); R(label('auf').scale(.85), .335, .700); R(label('zu').scale(.85), .335, .682)
R(label('typ129'), .310, .610); R(lid(.116, .120, PANEL), .312, .500)
for k, y0 in ((-1, 0), (1, 0)):
    for y, r, s in ((.180, .0060, S(METAL, 0x7f8584)), (.163, .0042, S(PAINT, 0x7c5a22)), (.118, .0070, None), (.102, .0050, S(PAINT, 0x23282b))):
        path = [(k * side_x(z, y, 1, .036), y + .004 * math.sin(z * 9), z) for z in np.linspace(1.36, .20, 11)]
        add(cable(path, r) if s is None else tube(path, r, s, 8, .06))
    for z in (1.22, .97, .71, .45):
        for y, r in ((.180, .006), (.118, .007)):
            add(clip(r).on((k * side_x(z, y, 1, .028), y, z), (-k, .45, 0), (0, 0, 1)))
hose = [(-.320, TOP + .02, .735), (-.300, .04, .70), (-.280, .085, .62), (-.275, .12, .52), (-.27, .12, .44), (-.215, .13, .36)]
add(plug(.012).on((-.320, TOP, .735)), conduit(hose, .0115, 11, .012, S(TRIM, 0x33342f)))
for k, z, key in ((1, 1.13, 'temp'), (1, 1.055, 'volt'), (-1, 1.13, 'druck')):
    n2 = unit((-.75, .62, -.45))
    at = np.array((side_x(z, .150, 1, .030), .150, z)) + n2 * .004
    add(turned(switch_box(.062, .062, .024, BLACK).on(at, n2, (0, 1, .4)), k), (small_gauge(key, .021) if k > 0 else small_gauge(key, .021).mirror().mirror()).on(at * (k, 1, 1) + n2 * (k, 1, 1) * .024, n2 * (k, 1, 1), (0, 1, .4)))
for i in range(6):
    fine(lathe([(.0145, 0), (.0145, .004), (.0135, .005), (.0135, .030), (0, .030)], [BRASS, BRASS, S(PAINT, (0x8f2a20, 0x2f6b3c, 0xb99a3a)[i % 3])] + [S(PAINT, 0x8b8674)], 14, (1,)).on((-side_x(.86 - .032 * i, .16, 1, .036), .160, .86 - .032 * i), (1, .5, 0)))
add(box(.036, .012, .20, STEEL, .002).on((-side_x(.78, .16, 1, .030), .160, .780), (1, .5, 0)))

for k, name in ((1, 'pedal_l'), (-1, 'pedal_r')):
    at = (k * .185, -.120, 1.440)
    add(pedal().turn('x', -14), to=name, pivot=at)
    add(tube([(k * .185 - .05, -.118, 1.440), (k * .185 + .05, -.118, 1.440)], .009, STEEL, 12, smooth=False), pedal_arm(.10).move(k * .238, -.16, 1.450), box(.018, .06, .03, GREY, .003).move(k * .238, -.15, 1.440))
HINGE = (0, -.385, 1.100)
add(stick_kg13(.470), to='stick', pivot=HINGE)
add(leather_boot(.062, .17, .028).move(0, FLOOR + .002, HINGE[2]))
add(ball_lever(.135, CREAM, .0155, .004).move(-.019, 0, 0), ball_lever(.135, CREAM, .0155, -.004).move(.019, 0, 0), to='throttle', pivot=(.266, TOP - .014, 1.030))
add(pilot_seat(FLOOR - eye[1], S(PAINT, 0x596063), CANVAS, S(LEATHER, 0x4d3826)).move(*eye))

for parts in [*(g for name, g in c.groups.items() if name not in c.pivots), c.dark]:
    parts[:] = [p.move(*SET) for p in parts]
for name, at in c.pivots.items():
    c.pivots[name] = tuple(np.array(at) + SET)
finish(c, 224, .36)
