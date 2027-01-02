"""Cockpit of the P-51D. Arranged after a wartime photograph of the K-14 cockpit, the right side of a flying P-51D-30 and an original instrument board (Wikimedia Commons)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from kit_allies import *  # noqa: E402,F403

c = start()
# Everything below was built around a cabin 35 cm further ahead; it moves back as one piece at the end.
BACK_BY = .35
for s in (*c.shape['fuselage'], *c.shape['glass']):
    s['z'] += BACK_BY
for d in c.shape['dials']:
    d['p'][2] += BACK_BY
c.shape['panel']['o'][2] += BACK_BY
c.eye[2] += BACK_BY
F, G, eye = Body(c.shape['fuselage']), Body(c.shape['glass']), c.eye
add, fine = c.add, lambda *p: c.add(*p, to='still+')
WALL, PANEL, WOOD, FRAME, SEAT = S(PAINT, 0x5b6450), S(PAINT, 0x2a2c2d), S(PAINT, 0x7b6a52), S(PAINT, 0x3a4036), S(PAINT, 0x626b55)
GREENTOP, CRINKLE = S(PAINT, 0x606954), S(RUBBER.layer, 0x2a2d2e)
SILL, FLOOR, FRONT, AFT = .436, -.148, .50, -1.19
BOW = -.08

shell(c, F, FRONT, AFT, SILL - .010, FLOOR - .04, WALL, (.22, -.10, -.42, -.74), (.28, .01), nu=40)
fine(*(turned(row(lambda: lathe([(.0075, 0), (.0068, .0020), (.004, .0036), (0, .0042)], WALL, 8), (F.wall(-.3, y, 1, .0245), y, .10), (F.wall(-.3, y, 1, .0245), y, -.80), .046, (-1, 0, 0)), k) for y in (.395, .345) for k in (1, -1)))
add(plate([(-.42, AFT), (.42, AFT), (.42, FRONT), (-.42, FRONT)], (), .003, WOOD, .001, .05).move(0, FLOOR - .003, 0))
for x in (-.20, -.07, .07, .20):
    add(box(.004, .0012, 1.0, S(PAINT, 0x3a2614), 0).move(x, FLOOR - .0004, -.10))
fine(*(row(lambda: screw(.0040), (x, FLOOR, -.5), (x, FLOOR, .42), .115) for x in (-.185, -.085, .085, .185)))
add(across(F, FRONT, .54, FLOOR - .02, S(PAINT, 0x424d33)))
darkness(c, F, .33, -1.2, 1.3, -2.6, SILL)
add(across(F, -.905, SILL - .012, FLOOR, WALL))
add(grid(lambda u, v: ((1 - 2 * u) * F.wall(-.90 - .29 * v, SILL - .012, 1, .010), SILL - .014, -.90 - .29 * v), 14, 7, WALL), end_disc(F, -1.195, .010, WALL))
add(disc_box(.30, .115, .19, S(PAINT, 0x25282a)).move(0, SILL - .012, -1.05), plug(.011).move(.09, SILL + .103, -1.00), cable([(.09, SILL + .14, -1.0), (.12, SILL + .15, -1.02), (.19, SILL + .04, -.98), (.24, SILL - .005, -.96)], .0055))
fine(row(lambda: rivet(.0026, WALL), (-.27, SILL - .013, -.925), (.27, SILL - .013, -.925), .03))

A0 = sill_angle(G, BOW, SILL)
lean = lambda y: BOW + .005 + .08 * (y - .42)
arch = [G.ring(BOW, a, .015) for a in np.linspace(A0, math.pi - A0, 46)]
arch = [np.array((p[0], p[1], lean(p[1]))) for p in arch]
add(frame_channel(arch, BACK, .034, .022, FRAME))
add(along(arch, BACK, lambda: screw(.0042), .058, 0, .0002, .05))
for k in (1, -1):
    post = [arc_at(G, z, .66, .010) for z in np.linspace(.315, BOW + .05, 14)]
    ups = [unit(np.array((0, .66, -.36)) - q) for q in post]
    add(turned(frame_channel(post, ups, .024, .018, FRAME, lip=.004), k))
    fine(turned(along(post, ups, lambda: screw(.0028), .060, 0, .0001, .04), k))
    x = G.wall(BOW, SILL, 1)
    add(turned(box(.036, .044, .040, FRAME, .007, 2).on((x - .012, SILL - .010, BOW), UP) + screw(.0050, True, 'nut').on((x - .012, SILL + .014, BOW - .0205), BACK), k))
low = [G.ring(.335, a, .008) for a in np.linspace(.35, math.pi - .35, 24)]
add(frame_channel(low, BACK, .022, .012, FRAME, lip=.004))
hood_rail(c, G, SILL, -1.17, .30, S(PAINT, 0x34373a), bright=S(METAL, 0x9a9d9c), out=.026, drop=.010)
add(box(.050, .022, .016, FRAME, .004, 2).on(arch[23] * (0, 1, 1) + (0, -.012, -.001), BACK, UP))

b = Board(c)
b.sheet([(-.318, -.212), (.318, -.212), (.338, -.130), (.334, .040), (.262, .165), (.225, .188), (-.225, .188), (-.262, .165), (-.334, .040), (-.338, -.130)], PANEL, -.004, r=[.05, .05, .04, .05, .03, .03, .03, .03, .05, .04])
b.sheet([(-.30, -.200), (.30, -.200), (.315, .03), (.235, .150), (.19, .170), (-.19, .170), (-.235, .150), (-.315, .03)], S(PAINT, 0x15181a), -.060, holes=False, th=.002, dice=.06)
b.sheet([(-.190, -.062), (.092, -.062), (.092, .076), (-.190, .076)], S(PAINT, 0x303334), .002, r=.006, th=.0055, inside=lambda u, v: -.18 < u < .09 and -.06 < v < .07)
b.bolts([(u, v) for u in (-.180, -.058, -.046, .082) for v in (-.052, .066)], .002, .0044)
for u, v, r in b.flat:
    mid = -.18 < u < .09 and -.06 < v < .07
    b.put(gauge_rim(r, S(BAKE, 0x1b1b1b), not mid), u, v, .0015 if mid else -.0045)
WHITE_LINE = S(PAINT, 0xd8d6c8)
for u0, v0, u1, v1 in ((-.206, -.086, -.206, .088), (-.206, .088, .118, .088), (.118, .088, .118, -.066), (.118, -.066, .098, -.086)):
    l = math.hypot(u1 - u0, v1 - v0)
    b.put(box(.0042, .0004, l + .003, WHITE_LINE, 0).turn('y', math.degrees(math.atan2(-(u1 - u0), v1 - v0))), (u0 + u1) / 2, (v0 + v1) / 2, -.0040)
b.put(round_knob(.0085, .012), -.119, -.050, .002); b.put(round_knob(.0075, .010), .072, -.048, .002)
b.bolts([(-.30, .075), (.30, .075), (-.326, -.052), (.326, -.052), (-.05, .170), (.05, .170), (-.20, -.200), (.20, -.200), (.095, -.200), (-.05, -.200)], -.004)
b.put(label('oilus').scale(.80), .178, -.0965, -.004)
b.put(lamp('lampgreen', .0060), -.045, .135, -.004); b.put(lamp('lampred', .0060), .045, .135, -.004)
low_n = unit((0, .30, -1))
LB = np.array((0, .205, .110))


def below(p, u, v, h=0.):
    m = basis((0, 0, 0), low_n, UP)
    return p.map(m).move(*(LB + np.array((-u, 0, 0)) + unit(np.array(UP) - low_n * low_n[1]) * v + low_n * h))


add(below(plate(fillet([(-.300, -.060), (.300, -.060), (.312, .058), (-.312, .058)][::1], [.03, .03, .008, .008], 4), (), .003, PANEL, .0009, .03), 0, 0))
add(below(pointer_knob(.0165, 35, False), -.262, .006, .001), below(label('ignition').scale(.9), -.262, .040, .003), below(label('primer').scale(.9), -.195, .040, .003), below(round_knob(.012, .020), -.195, .004, .003), below(label('starter').scale(.9), -.135, .040, .003), below(toggle(24), -.135, .010, .003))
add(below(label('fuelsel', size=1.05), .0, .036, .003), below(plate(ring(.028, n=30), (), .003, S(PAINT, 0x33383a), .0008), 0, -.022, .003), below(pointer_knob(.0190, 0, False), 0, -.022, .004))
for x, key in ((.100, 'eye'), (.158, 'oxy')):
    add(below(small_gauge(key, .0195), x, .006, .003))
add(below(label('oxygen').scale(.9), .130, .042, .003), below(label('armus').scale(.9), .215, .040, .003), below(toggle(-24), .205, .008, .003), below(toggle(24), .230, .008, .003), below(small_gauge('psi', .0195), .275, -.002, .003))
add(*(below(screw(.0040), x, y, .003) for x in (-.292, .292) for y in (-.044, .046)))
for d in ((0, 0, 0), (.012, -.012, .008), (-.010, .012, -.004)):
    loom = [(.26, .20, .18), (.14, .135, .20), (.02, .120, .21), (-.12, .13, .20), (-.26, .20, .18)]
    add(cable([np.array(p) + d for p in loom], .0075 if d == (0, 0, 0) else .0048, None if d[0] <= 0 else S(PAINT, 0x23282b)))

rim = [(.352, .428), (.350, .478), (.330, .530), (.285, .588), (.215, .636), (.12, .660), (0, .666)]
rim = spline([np.array((x, .428 + (y - .428) * .62, .205 + (y - .47) * .25)) for x, y in rim + [(-x, y) for x, y in rim[-2::-1]]], .02)
n = len(rim) - 1
A1 = sill_angle(F, .45, .428)


def deck(u, v):
    a = rim[min(n, int(round(u * n)))]
    q = F.ring(.45, A1 + (math.pi - 2 * A1) * u, .008)
    return a + (q - a) * v + np.array((0, .012 * math.sin(math.pi * v), 0))


add(grid(deck, n, 7, S(PAINT, 0x26292a), both=.003))
fine(*(along([deck(u, v) for u in np.linspace(.03, .97, 30)], UP, lambda: rivet(.0026, PANEL), .036) for v in (.30, .80)))
dash_roll(c, rim[1:-1:4], .0170, S(LEATHER, 0x1f2020))
add(k14().move(0, .606, .015), box(.050, .026, .200, S(PAINT, 0x202324), .004).move(0, .584, .140))
add(cable([(.030, .635, .095), (.05, .61, .13), (.11, .575, .20), (.17, .555, .25)], .0045))

INNER, TOP = .222, .085
box_console(c, F, 1, INNER, TOP, FLOOR, .020, -.62, GREENTOP)
L = lambda p, x, z, h=0.: add(p.move(x, TOP + h, z))
L(plate(rect(.180, .250, .014), (), .006, PANEL, .0016, .03, 2), .325, -.130)
L(hand_wheel(.036), .280, -.075, .008); L(label('ruddertrim').scale(.86), .288, -.128, .006)
L(star_knob(.022), .365, -.070, .006); L(label('ailtrim').scale(.86), .368, -.112, .006)
L(pointer_knob(.0145, 25, False), .280, -.180, .004); L(pointer_knob(.0145, -30, False), .365, -.180, .004); L(label('radious').scale(.9), .280, -.214, .006); L(label('recog').scale(.86), .356, -.214, .006)
add(hand_wheel(.066).turn('z', 90).move(INNER - .006, .000, -.050), label('elevtrim').on((INNER - .0008, .072, -.135), (-1, 0, 0), UP))
L(plate(rect(.085, .165, .008), (), .004, PANEL, .001, .03), .275, -.345); L(label('flapsus', size=1.25), .252, -.345, .004)
L(plate(rect(.010, .125, .004), (), .001, BLACK, .0004), .292, -.345, .004)
add(ball_lever(.105, .0130, S(PAINT, 0x20262a)).turn('x', 26).move(.292, TOP + .002, -.345))
L(lid(.17, .16, GREENTOP), .325, -.530)
L(label('datap51').scale(.9), .325, -.530, .0024)
gear = sweep(polyline([(0, 0, 0), (0, .13, 0)], .05), bar(.014, .007, .0014), STEEL, up=(1, 0, 0), worn=EDGES) + lathe([(.006, -.030), (.017, -.027), (.019, -.012), (.019, .012), (.017, .027), (.006, .030)], RED, 18, (1, 3)).turn('z', 90).move(0, .138, 0)
add(gear, to='gear', pivot=(.300, TOP - .010, .075))
add(box(.060, .040, .075, PANEL, .006, 2).move(.300, TOP - .050, .075), box(.030, .10, .030, WALL, .003).move(.300, FLOOR, .075), label('landgear').on((.300, TOP - .012, .034), (0, .8, -1), UP), tube([(.300, FLOOR + .10, .075), (.300, TOP - .05, .075)], .012, WALL, 10, smooth=False))
TX, TZ = .322, -.095
wx = lambda y, z, i=.024: F.wall(z, y, 1, i)
add(box(.110, .012, .30, GREENTOP, .003).move(.372, .222, TZ), *(box(.016, .09, .040, WALL, .003).move(.410, .135, TZ + q) for q in (.10, -.10)))
add(drum_quadrant(.200, .082, .058, 3, S(PAINT, 0x2f3233)).move(TX + .010, .233, TZ))
throttle = sweep(spline([(0, 0, 0), (0, .07, .004), (0, .125, .010)], .02), bar(.013, .007, .001), ALU, up=(1, 0, 0), worn=EDGES)
throttle += lathe([(.0165, 0), (.019, .003), (.0195, .010), (.0180, .014), (.0180, .048), (.0195, .052), (.0190, .062), (.012, .066), (0, .066)], S(BAKE, 0x1b1c1c), 22, (1, 4, 6)).turn('z', 90).move(.022, .132, .012) + button(.0060, RED).on((-.044, .134, .012), (-1, .2, 0))
add(throttle, to='throttle', pivot=(TX - .013, .240, TZ))
add(ball_lever(.095, .0120, RED).turn('x', 14).move(TX + .034, .240, TZ), ball_lever(.105, .0125, BLACK).turn('x', -8).move(TX + .010, .240, TZ))
add(label('throttleus', size=1.25).turn('y', 90).move(.416, .234, TZ), label('mixture').move(.372, .234, TZ - .118), label('propus').move(.372, .234, TZ - .134))
add(switch_box(.150, .062, .022, PANEL).on((wx(.33, -.42, .030), .330, -.42), (-1, .20, 0), UP), *(toggle(d).on((wx(.33, -.42, .053), .336, -.42 + x), (-1, .20, 0), UP) for x, d in ((-.045, 20), (0, -20), (.045, 20))), label('coolantus').scale(.85).on((wx(.33, -.42, .053), .313, -.375), (-1, .20, 0), UP), label('oilus').scale(.95).on((wx(.33, -.42, .053), .313, -.42), (-1, .20, 0), UP), label('autous').scale(.85).on((wx(.33, -.42, .053), .313, -.465), (-1, .20, 0), UP))
wall_lines(c, F, 1, .205, .42, -.86, (0, .0060, S(PAINT, 0x67784f)), (-.018, .0060, None), clips=(.12, -.62, -.82))
add(tube([(TX + .02, .245, TZ + .10), (TX + .05, .24, TZ + .16), (.40, .25, .20), (.41, .26, .38)], .0055, STEEL, 8), tube([(TX + .04, .235, TZ + .10), (TX + .07, .23, TZ + .16), (.415, .225, .20), (.42, .23, .38)], .0045, STEEL, 8))

RI, RT = .232, .060
box_console(c, F, -1, RI, RT, FLOOR, -.250, -.70, GREENTOP)
R = lambda p, x, z, h=0.: add(p.move(-x, RT + h, z))
up_n = unit((.72, 1, 0))
SIDE = np.array((-.352, .185, -.080))


def electric(p, a, d, h=0.):
    """a ahead, d down the slope to the pilot."""
    m = basis((0, 0, 0), up_n, (0, 0, 1))
    return p.map(m).move(*(SIDE + np.array((0, 0, 1)) * a + unit((1, -.72, 0)) * d + up_n * h))


add(electric(plate(rect(.170, .360, .012), (), .003, CRINKLE, .0009, .03), 0, 0), *(electric(screw(.0040), a, d, .003) for a in (-.165, 0, .165) for d in (-.072, .072)))
add(electric(small_gauge('amps', .026), .110, -.030, .003), electric(pointer_knob(.0170, 60, False), .125, .042, .001))
add(electric(plate(rect(.050, .170, .006), (), .010, BLACK, .002, .04, 2), -.010, .030, .003), *(electric(toggle(22 if i % 3 else -22).turn('y', 90), .058 - .027 * i, .030, .012) for i in range(6)))
add(electric(label('switchus', size=1.32).turn('y', -90), -.010, -.012, .003))
add(*(electric(fuse(), -.100, -.050 + .026 * i, .003) for i in range(3)), *(electric(fuse(), -.135, -.050 + .026 * i, .003) for i in range(3)))
add(electric(box(.020, .010, .030, RED, .003, 2), -.150, .058, .004), electric(label('recog').scale(.86).turn('y', -90), .045, -.056, .003))
add(tube([(-.285, .135, .06), (-.285, .02, .06), (-.285, FLOOR, .07)], .011, WALL, 10, .05), tube([(-.285, .135, -.22), (-.285, .02, -.22)], .011, WALL, 10, .05))
R(disc_box(.140, .100, .150, BLACK), .335, -.365)
add((label('radious').move(0, 0, .032) + every([button(.0055, RED if i == 0 else BLACK).move(.044 - .022 * i, 0, .004) for i in range(5)]) + toggle(20).scale(.8).move(-.030, 0, -.026) + pointer_knob(.0120, 30, False).move(.028, -.004, -.026)).on((-.265, RT + .050, -.365), (1, 0, 0), UP), *(lamp('lampgreen', .0045).move(-.300 - .018 * i, RT + .100, -.305) for i in range(4)))
R(lid(.14, .15, GREENTOP), .325, -.560); R(label('interph'), .325, -.470)
R(lathe([(.056, 0), (.056, .010), (.050, .014), (.050, .040), (.040, .050), (0, .052)], [BLACK, BLACK, S(PAINT, 0x2f3233), S(PAINT, 0x2f3233), S(PAINT, 0x2f3233)], 28, (1, 3)).on((0, 0, 0), UP), .325, -.560, .002)
hose = [(-.255, .195, .100), (-.225, .14, .045), (-.205, .05, -.03), (-.200, .015, -.15), (-.205, .02, -.30), (-.215, .05, -.42), (-.235, .10, -.50), (-.30, .11, -.555)]
add(conduit(hose, .0150, 12, .010, S(TRIM, 0x4d6140)), lathe([(.020, 0), (.020, .026), (.024, .028), (.024, .036), (.016, .040)], BLACK, 16, (1, 3)).on((-.262, .205, .112), unit((-.4, .6, .7))))
hub = np.array((-wx(.355, .015, .030), .352, .015))
disc = plate(ring(.045, n=32), [ring(.0065, math.cos(a) * .033, math.sin(a) * .033, 10) for a in np.linspace(.3, 2.9, 5)], .006, ALU, .0014)
arm = plate(fillet([(-.024, -.024), (.024, -.024), (.017, .112), (-.017, .112)], .017, 6), (), .014, S(PAINT, 0x66765a), .004, seg=2).move(0, .016, 0) + every([screw(.0070, False, 'nut').move(0, .030, 0), screw(.0050).move(0, .030, .055)])
grip = lathe([(.0150, 0), (.0170, .003), (.0170, .070), (.0200, .074), (.0200, .084), (.013, .088), (0, .088)], S(BAKE, 0x19191a), 20, (1, 3)).move(0, .028, .096)
add((disc + arm.turn('y', 24) + grip.turn('y', 24)).on(hub, unit((1, .12, 0)), UP))
add(tube([hub + (0, -.02, -.03), hub + (.004, -.05, -.10), hub + (.002, -.055, -.5), hub + (0, -.05, -.86)], .0055, S(PAINT, 0x6b7a72), 10, .05), lathe([(.010, 0), (.010, .022)], S(METAL, 0xa0a3a2), 14).turn('x', 90).move(*(hub + (.003, -.055, -.36))))
add(label('maneuver', size=1.15).on((-wx(.33, -.44, .0240), .330, -.44), (1, .10, 0), UP), label('listus', size=.95).on((-wx(.36, -.68, .0240), .345, -.68), (1, .10, 0), UP))
add(label('canopy', size=1.1).on((-wx(.37, .185, .0240), .345, .165), (1, .1, 0), UP), lever(.055, RED, .010, True).on((-wx(.38, .22, .030), .385, .245), (1, .3, 0), (0, 0, 1)))
wall_lines(c, F, -1, .255, .42, -.86, (0, .0060, None), (.020, .0045, S(PAINT, 0x67784f)), clips=(.30, -.50, -.80))

add(box(.13, .30, .05, S(PAINT, 0x4b583a), .006, 2).move(0, FLOOR, .420), lid(.10, .16, WALL).on((0, .02, .3945), BACK, UP))
for k, name in ((1, 'pedal_l'), (-1, 'pedal_r')):
    add(cast_pedal(S(PAINT, 0x5a6844)).turn('x', -14), to=name, pivot=(k * .135, .098, .300))
    add(tube([(k * .135 - .078, .098, .306), (k * .135 + .078, .098, .306)], .007, STEEL, 10, smooth=False), box(.016, .28, .030, WALL, .003).move(k * .135 + k * .085, FLOOR, .325))
HINGE = (0, FLOOR + .030, -.150)
add(grip_stick(.440, column=S(PAINT, 0x35382f), kind='us'), to='stick', pivot=HINGE)
add(boot(.066, .026, .070).move(0, FLOOR + .002, HINGE[2]), plate(rect(.18, .22, .02), (), .003, WALL, .001).move(0, FLOOR, HINGE[2]))
add(box(.11, .07, .10, BLACK, .006, 2).move(-.115, FLOOR, -.30), (plate(ring(.034, n=26), (), .003, S(PAINT, 0x2f3436), .001) + pointer_knob(.013, 30, False).move(0, .001, 0)).move(-.115, FLOOR + .070, -.30))

seat(c, (0, .010, -.700), SEAT, floor=FLOOR, back_s=S(CLOTH, 0x5b5a40), web=S(TRIM, 0x9a9074), cushion_s=S(CLOTH, 0x5d5c42))
HM = basis((0, .40, -.880), unit((0, .10, 1)), UP)
ARM = S(PAINT, 0x575f4c)
add(head_plate(fillet([(-.215, -.02), (.215, -.02), (.190, .270), (.135, .520), (.095, .560), (-.095, .560), (-.135, .520), (-.190, .270)], [.01, .01, .08, .05, .03, .03, .05, .08], 6), ARM, .010, [(k * x, z) for k in (1, -1) for x, z in ((.185, .10), (.165, .27), (.125, .46), (.075, .535))]).map(HM))
add(head_pad(.200, .165, .058, S(LEATHER, 0x3b2f26), straps=False).move(0, .010, .425).map(HM), every([screw(.0050, True, 'nut').move(x, .010, z) for x in (-.112, .112) for z in (.375, .475)]).map(HM))
for x in (-.062, .062):
    add((plate(rect(.066, .030, .006), [rect(.052, .011, .003)], .004, STEEL, .001) + every([screw(.0032).move(q, .004, 0) for q in (-.0295, .0295)])).move(x, .010, .215).map(HM), plate(rect(.054, .013, .003), (), .001, S(PAINT, 0x0a0b0b), .0003).move(x, .0095, .215).map(HM))
for k in (1, -1):
    add(tube([(k * .120, .80, -.93), (k * .16, .66, -1.02), (k * .20, SILL, -1.13)], .012, WALL, 12, .04), lathe([(.020, 0), (.020, .004), (.014, .008)], WALL, 14, (1,)).move(k * .20, SILL - .012, -1.13))

for parts in (*c.groups.values(), c.dark):
    parts[:] = [p.move(0, 0, -BACK_BY) for p in parts]
c.pivots = {k: (x, y, z - BACK_BY) for k, (x, y, z) in c.pivots.items()}
c.eye[2] -= BACK_BY
finish(c, 224)
