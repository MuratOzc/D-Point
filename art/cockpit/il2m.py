"""Cockpit of the Il-2M3. Arranged after the photograph of the Il-2 of the National Air and Space Museum."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from kit_allies import *  # noqa: E402,F403

c = start()
SET = .42  # the numbers below count from a cabin that sits this much further forward than in the aircraft
for z in c.shape['fuselage'] + c.shape['glass']:
    z['z'] += SET
for q in [c.shape['panel']['o'], *(d['p'] for d in c.shape['dials'])]:
    q[2] += SET
c.eye = c.eye + np.array((0, 0, SET))
F, G, eye = Body(c.shape['fuselage']), Body(c.shape['glass']), c.eye
add, fine = c.add, lambda *p: c.add(*p, to='still+')
WALL, PANEL, FLOORS, FRAME, SEAT = S(PAINT, 0x6b8187), S(PAINT, 0x8b9b9d), S(PAINT, 0x456070), S(PAINT, 0x66808a), S(PAINT, 0x74888d)
SILL, FLOOR, FRONT, AFT, ARCH = .455, -.140, .60, -.655, -.010

shell(c, F, FRONT, AFT, SILL - .01, FLOOR - .05, WALL, (.36, .06, -.24, -.52), (.30, .02))
add(plate([(-.50, AFT), (.50, AFT), (.50, FRONT), (-.50, FRONT)], (), .003, FLOORS, .001, .05).move(0, FLOOR - .003, 0))
add(wells(FLOOR, -.12, .56, .135, FLOORS))
add(across(F, FRONT, .56, FLOOR - .02, S(PAINT, 0x4b5f67)))
for x in (-.24, 0, .24):
    add(sweep(polyline([(x, FLOOR, FRONT - .001), (x, .42, FRONT - .001)], .06), [(-.02, 0), (-.012, .016), (.012, .016), (.02, 0)], WALL, up=BACK, worn=(0, 1, 2)))
fine(*(row(lambda: rivet(.0028, WALL), (x, FLOOR, -.3), (x, FLOOR, .56), .036) for x in (-.225, -.045, .045, .225)))
darkness(c, F, .48, -2.08, 1.5, -3.0, SILL)
aft = grid(lambda u, v: (F.wall(AFT - 1.42 * u, SILL - .01 - .75 * v, 1, .02), SILL - .01 - .75 * v, AFT - 1.42 * u), 12, 7, WALL)
add(aft, aft.mirror(), across(F, -2.07, SILL - .01, FLOOR, WALL, n=10), across(F, AFT, SILL - .02, FLOOR, WALL))
for z in (-1.0, -1.4):
    path = [np.array((F.wall(z, y, 1, .02), y, z)) for y in np.linspace(SILL - .02, -.2, 9)]
    rib = sweep(path, [(-.02, 0), (-.012, .016), (.012, .016), (.02, 0)], WALL, up=(-1, 0, 0), worn=(0, 1, 2))
    add(rib, rib.mirror())
gun = [np.array((G.wall(-1.5, SILL, 1) * .96 * math.cos(a), SILL + .012, -1.45 + .32 * math.sin(a))) for a in np.linspace(0, TAU, 33)[:-1]]
add(sweep(gun, bar(.034, .018, .003), S(METAL, 0x5f6769), up=UP, closed=True, worn=EDGES))

A0 = sill_angle(G, ARCH, SILL)
arch = [G.ring(ARCH, a, .017) for a in np.linspace(A0, math.pi - A0, 46)]
add(frame_channel(arch, BACK, .028, .020, FRAME))
add(along(arch, BACK, lambda: screw(.0036, True, 'nut'), .062, 0, .0002, .05))
post = [np.array((.190, y, z)) for y, z in zip(np.linspace(.715, 1.030, 10), np.linspace(.448, .212, 10))]
foot = spline([np.array(q) for q in ((.190, .706, .455), (.318, .676, .350), (.420, .632, .195), (G.wall(ARCH, .62, 1) - .018, .620, ARCH + .02))], .03)
brow = arc_at(G, ARCH, .8, .024) + np.array((0, 0, .012))
crown = [post[-1] * (1 - u) + brow * u for u in np.linspace(0, 1, 7)]
for path in (post, foot, crown):
    ups = [unit(np.array((0, .80, -.10)) - q) for q in path]
    for k in (1, -1):
        add(turned(frame_channel(path, ups, .030, .014, FRAME, lip=.004), k))
        fine(turned(along(path, ups, lambda: screw(.0028), .070, 0, .0001, .04), k))
for a in (post[0], post[-1]):
    bar_ = [a * (x, 1, 1) for x in np.linspace(-1, 1, 9)]
    add(frame_channel(bar_, BACK, .026, .014, FRAME, lip=.004))
cheek = grid(lambda u, v: foot[min(len(foot) - 1, int(round(u * (len(foot) - 1))))] * (1 - v) + np.array((F.wall(.455 - .445 * u, SILL - .012, 1, .02), SILL - .012, .455 - .445 * u)) * v, len(foot) - 1, 6, WALL, both=.003)
roof = grid(lambda u, v: crown[int(round(u * 6))] * (1 - v, 1, 1) + np.array((0, .006 * v, 0)), 6, 4, FRAME, both=.003)
add(cheek, cheek.mirror(), roof, roof.mirror())
for k in (1, -1):
    x = G.wall(ARCH, SILL, 1)
    add(turned(box(.040, .052, .036, FRAME, .007, 2).on((x - .012, SILL - .012, ARCH - .005), UP) + screw(.0052, True, 'nut').on((x - .012, SILL + .014, ARCH - .0235), BACK), k))
rear = [G.ring(-.605, a, .020) for a in np.linspace(sill_angle(G, -.6, SILL), math.pi - sill_angle(G, -.6, SILL), 40)]
add(frame_channel(rear, (0, 0, 1), .042, .018, FRAME))
fine(along(rear, (0, 0, 1), lambda: rivet(.0030, STEEL), .040, 0, .0002, .02))
beam = [arc_at(G, z, 1, .012) for z in np.linspace(ARCH, -.590, 20)]
add(frame_channel(beam, (0, -1, 0), .034, .018, FRAME))
fine(along(beam, (0, -1, 0), lambda: rivet(.0028, STEEL), .050, 0, .0002, .03))
for z in (-1.18, -1.71):
    far = [G.ring(z, a, .015) for a in np.linspace(sill_angle(G, z, SILL), math.pi - sill_angle(G, z, SILL), 28)]
    add(frame_channel(far, (0, 0, 1), .040, .016, FRAME, seal=False))
hood_rail(c, G, SILL, -.60, ARCH, FRAME, out=.040, drop=.013)
hood_rail(c, G, SILL, -1.71, -.60, FRAME, out=.040, drop=.013)
add(box(.036, .026, .020, FRAME, .004, 2).on(arch[23] * (0, 1, 1) + (0, -.016, -.001), BACK, UP), sweep(spline([(0, arch[23][1] - .030, ARCH - .023), (0, arch[23][1] - .045, ARCH - .040), (0, arch[23][1] - .075, ARCH - .040)], .01), bar(.014, .005, .001), STEEL, up=(0, 0, -1), worn=EDGES))

b = Board(c)
edge = [(-.335, -.158), (.335, -.158), (.348, -.03), (.336, .070), (.268, .142), (.165, .180), (-.165, .180), (-.268, .142), (-.336, .070), (-.348, -.03)]
b.sheet(edge, PANEL, -.004, r=[.02, .02, .05, .05, .06, .03, .03, .06, .05, .05])
b.sheet([(-.32, -.15), (.32, -.15), (.32, .05), (.24, .125), (.15, .160), (-.15, .160), (-.24, .125), (-.32, .05)], S(PAINT, 0x20272a), -.060, holes=False, th=.002, dice=.06)
inner = [(-.158, -.050), (.158, -.050), (.158, .172), (-.158, .172)]
b.sheet(inner, S(PAINT, 0x96a5a7), .003, r=.012, th=.007, inside=lambda u, v: abs(u) < .15 and v > -.05)
b.bolts([(x, y) for x in (-.147, .147) for y in (-.038, .062, .160)], .003)
for u, v, r in b.flat:
    raised = abs(u) < .15 and v > -.05
    b.put(gauge_rim(r, S(BAKE, 0x211f1e) if raised else BLACK), u, v, .0025 if raised else -.0045)
b.bolts([(-.325, .055), (-.262, .128), (-.180, .160), (-.180, -.055), (-.255, -.058), (-.325, -.062), (-.330, -.145), (-.175, -.148), (-.092, -.148), (-.01, -.148), (.180, .160), (.262, .128), (.325, .060), (.180, -.036)], -.004)
b.sheet([(.168, -.046), (.338, -.046), (.336, .062), (.262, .130), (.168, .160)], S(PAINT, 0x90a0a2), -.0015, r=[.008, .02, .05, .05, .02], th=.0025, inside=lambda u, v: u > .2)
b.c.add(*(b.on(round_knob(.0085, .012), .215 + .030 * i, -.026, -.0015) for i in range(4)))
b.sheet([(-.008, -.152), (.150, -.152), (.150, -.060), (-.008, -.060)], S(PAINT, 0x93a3a5), .002, holes=False, r=.006, th=.005)
b.sheet([(.156, -.152), (.330, -.152), (.338, -.060), (.156, -.060)], S(PAINT, 0x93a3a5), .002, holes=False, r=.006, th=.005)
for j, v in enumerate((-.086, -.118)):
    for i in range(4):
        b.put(toggle(24 if (i + j) % 3 else -24).scale(.78), .012 + .035 * i + .008, v, .002)
b.put(label('bomby').scale(.8), .038, -.069, .002); b.put(label('rs').scale(.8), .078, -.069, .002); b.put(label('pushki').scale(.8), .118, -.069, .002)
b.put(label('ogon').scale(.8), .040, -.139, .002); b.put(label('magneto').scale(.8), .110, -.139, .002)
b.put(label('predohr', size=1.12), .218, -.080, .002)
b.put(label('radiator').scale(.8), .302, -.074, .002); b.put(label('zapusk').scale(.8), .302, -.090, .002)
for i in range(5):
    for j in range(2):
        b.put(lathe([(.0085, 0), (.0085, .007), (.0070, .009), (.0070, .014), (0, .015)], [BAKELITE, BAKELITE, S(METAL, 0xb4b7b6), S(METAL, 0xb4b7b6)], 12, (1,)), .222 + .0225 * i, -.112 - .022 * j, .002)
for i in range(2):
    b.put(toggle(20 - 44 * i).scale(.8), .172 + .022 * i, -.122, .002)
b.bolts([(.163, -.145), (.323, -.145), (.330, -.068), (.144, -.145), (-.001, -.145), (-.001, -.068)], .002, .0034)
for key, u, v in (('vysotn', -.205, .024), ('benzin', -.300, -.062), ('maslorad', -.217, -.062)):
    b.put(label(key).scale(.72), u, v, -.004)
b.put(lamp('lampgreen', .0055), -.287, .084, -.004); b.put(lamp('lampred', .0055), -.285, .060, -.004)
for d in ((0, 0, 0), (.012, -.012, .006), (-.010, .014, -.006)):
    loom = [(.24, .33, .33), (.14, .275, .35), (.02, .262, .36), (-.12, .268, .35), (-.25, .33, .33)]
    add(cable([np.array(p) + d for p in loom], .0075 if d == (0, 0, 0) else .0045, None if d[0] <= 0 else YELLOW_PIPE))

rim = [(.372, .452), (.366, .505), (.345, .555), (.292, .606), (.225, .640), (.12, .658), (0, .662)]
rim = spline([np.array((x, y, .372 + (y - .48) * .18)) for x, y in rim + [(-x, y) for x, y in rim[-2::-1]]], .02)
n = len(rim) - 1


def deck(u, v):
    a = rim[min(n, int(round(u * n)))]
    t = A1 + (math.pi - 2 * A1) * u
    q = F.ring(.56, t, .008)
    return a + (q - a) * v + np.array((0, .010 * math.sin(math.pi * v), 0))


A1 = sill_angle(F, .56, .452)
add(grid(deck, n, 7, S(PAINT, 0x5a737b), both=.003))
fine(*(along([deck(u, v) for u in np.linspace(.03, .97, 30)], (0, 1, 0), lambda: rivet(.0026, FRAME), .036) for v in (.30, .80)))
dash_roll(c, rim[1:-1:4], .0125, S(LEATHER, 0x4a2e25))
add(lamp_bar().on((0, .664, .341), unit((0, .55, -1)), UP))
add(pbp(rise=.170).move(0, .660, .330))

INNER, TOP = .225, .150
box_console(c, F, 1, INNER, TOP, FLOOR, .200, -.60, S(PAINT, 0x83959a))
L = lambda p, x, z, h=0.: add(p.move(x, TOP + h, z))
L(small_gauge('atm', .026), .300, .108); L(small_gauge('bar', .026), .378, .108)
L(label('vozduh'), .300, .066); L(label('kislorod'), .378, .066)
L(drum_quadrant(.225, .115, .082, 2, S(PAINT, 0x5b676a)), .355, -.105)
add(ball_lever(.135).turn('x', 26).move(.332, TOP + .020, -.105))
add(ball_lever(.135), to='gear', pivot=(.378, TOP + .020, -.105))
L(label('shassi').turn('y', 0), .388, .024); L(label('shitki'), .318, .024)
L(label('ubrano').scale(.9).turn('y', 90), .432, -.060); L(label('vypusch').scale(.9).turn('y', 90), .432, -.140)
L(plate(rect(.17, .11, .008), (), .003, PANEL, .0009, .03), .340, -.300)
L(valve(.024, RED), .300, -.300, .003); L(label('pozhar').scale(.85), .378, -.282, .003); L(label('otkr'), .362, -.318, .003); L(label('zakr'), .398, -.318, .003)
L(lid(.17, .17, S(PAINT, 0x83959a)), .345, -.465); L(label('tabil').scale(.9), .345, -.465, .0024)
for i in range(3):
    L(toggle(22 if i % 2 else -22), .262, -.17 - .030 * i)
L(label('stopor').turn('y', 90).scale(.85), .240, -.200)
add(hand_wheel(.062).turn('z', 90).move(INNER - .004, .075, .125), label('trimmer').on((INNER - .001, .000, .125), (-1, 0, 0), UP))
add(label('spisok', size=.95).on((INNER - .0008, .02, -.10), (-1, 0, 0), UP))

wx = lambda y, z, i=.024: F.wall(z, y, 1, i)
TX = .318
add(box(.150, .010, .27, PANEL, .003).move(.392, .262, -.02), box(.020, .10, .040, PANEL, .003).move(.440, .165, .070), box(.020, .10, .040, PANEL, .003).move(.440, .165, -.110))
add(drum_quadrant(.150, .050, .040, 2, S(PAINT, 0x5b676a)).move(TX, .272, -.02))
add(ball_lever(.135, .0165, S(BAKE, 0x3a1f18), S(METAL, 0xa08a4e), .010), to='throttle', pivot=(TX - .010, .276, -.02))
add(ball_lever(.100, .0125, BLACK, S(METAL, 0xa08a4e)).turn('x', -12).move(TX + .010, .276, -.02))
add(label('gaz').move(.385, .272, .045), label('vint').move(.385, .272, -.030), small_gauge('bar', .020).move(.385, .272, -.100))
add(tube([(TX + .02, .285, .055), (TX + .06, .28, .12), (.44, .30, .22), (.43, .33, .40)], .0045, S(METAL, 0xa08a4e), 8))
wall_lines(c, F, 1, .375, .52, -.60, (0, .0062, S(METAL, 0x7f8584)), (-.018, .0034, YELLOW_PIPE), (-.032, .0034, YELLOW_PIPE), (-.046, .0060, None), clips=(.32, -.30, -.50))
wall_lines(c, F, 1, .215, .52, -.60, (0, .0055, None), (-.016, .0032, S(PAINT, 0x23282b)), clips=(.30, -.35))
turn_ = lathe([(.022, -.03), (.022, .03), (.018, .034), (.010, .034)], S(METAL, 0x9a9d9b), 18, (1,)).turn('x', 90)
add(turn_.move(wx(.33, .24) - .050, .335, .240), tube([(wx(.33, .24) - .05, .335, .27), (wx(.33, .24) - .07, .33, .32), (.33, .33, .36)], .005, S(METAL, 0xa08a4e), 8))
add(switch_box(.10, .060, .026, S(PAINT, 0x3d464a)).on((wx(.36, -.36, .034), .350, -.36), (-1, .25, 0), UP), plug(.009).on((wx(.36, -.36, .05), .345, -.305), (0, 0, 1)))
add(*(toggle(d).on((wx(.36, -.36, .062), .356, -.36 + x), (-1, .25, 0), UP) for x, d in ((-.028, 20), (0, -20), (.028, 20))))

RI, RT = .262, .100
box_console(c, F, -1, RI, RT, FLOOR, .180, -.60, S(PAINT, 0x6b8187))
R = lambda p, x, z, h=0.: add(p.move(-x, RT + h, z))
desk = plate(rect(.200, .105, .012), (), .012, BLACK, .003, .03, 2) + every([lathe([(.0062, 0), (.0062, .020), (.0050, .022), (0, .022)], [BRASS, BRASS, S(PAINT, 0x20262a)], 10, (1,)).move(-.060 + .024 * i, .012, .018) for i in range(5)])
desk += pointer_knob(.0145, 30, False).move(.068, .010, -.022) + pointer_knob(.0145, -40, False).move(.020, .010, -.026) + label('radio').move(-.045, .012, -.030) + every([screw(.0036).move(x, .012, z) for x in (-.090, .090) for z in (-.043, .043)])
add(desk.on((-.375, .185, .285), unit((.25, .75, -1)), UP), tube([(-.30, .12, .33), (-.30, .0, .36), (-.30, FLOOR, .37)], .010, WALL, 10, .05), tube([(-.42, .13, .33), (-.43, .02, .37)], .010, WALL, 10, .05))
R(winch(), .385, .020)
crank = crank_arm(.255)
add(crank.turn('y', 172).on((-.302, RT + .050, .020), unit((1, .22, 0)), (0, .35, 1)))
R(cylinder(.150, .021), .300, .140); R(cylinder(.120, .018, S(PAINT, 0x77898e)), .345, .125)
add(conduit([(-.300, RT + .150, .140), (-.300, RT + .185, .135), (-.320, RT + .195, .110), (-.348, RT + .165, .120), (-.345, RT + .118, .125)], .0065, 9, .010, S(TRIM, 0xc99a1f)))
R(valve(.022, BLACK), .305, -.115); R(valve(.020, BLUE), .370, -.125); R(label('kislorod'), .372, -.170); R(label('vozduh'), .305, -.158)
R(small_gauge('atm', .024), .440, -.115)
R(disc_box(.150, .120, .19, S(PAINT, 0x30383b)), .375, -.320)
face = label('radio').move(0, .0, .040) + pointer_knob(.016, 20, False).move(-.040, -.004, -.012) + pointer_knob(.016, -50, False).move(.040, -.004, -.012) + lamp('lampgreen', .005).move(0, 0, .015)
add(face.on((-.300, RT + .062, -.320), (1, 0, 0), UP).move(.0002, 0, 0))
R(bottle(.20, .036), .345, -.590, .040)
wall_lines(c, F, -1, .375, .52, -.60, (0, .0070, RED_PIPE), (-.020, .0045, YELLOW_PIPE), (-.036, .0060, None), clips=(.30, -.10, -.44))
wall_lines(c, F, -1, .235, .52, -.60, (0, .0050, S(METAL, 0x86795c)), (-.016, .0055, None), clips=(.10, -.36))
add(label('fonar').on((-wx(.42, -.02, .036), .414, -.04), (1, .15, 0), UP), lever(.050, RED, .010).turn('z', 0).on((-wx(.40, .05, .040), .405, .045), (1, .5, 0), (0, 0, 1)))
add(switch_box(.13, .070, .022, S(PAINT, 0x3d464a)).on((-wx(.31, -.20, .030), .305, -.20), (1, .1, 0), UP), label('tumblery', size=.95).on((-wx(.31, -.20, .053), .327, -.20), (1, .1, 0), UP))
add(*(toggle(20 if i % 2 else -20).scale(.8).on((-wx(.31, -.20, .052), .302, -.20 + .019 * (i - 2.5)), (1, .1, 0), UP) for i in range(6)))

add(box(.110, .36, .050, WALL, .006, 2).move(0, FLOOR, .470), box(.075, .075, .040, S(PAINT, 0x30363a), .006, 2).move(0, .160, .410), label('zhaluzi').on((0, .225, .3895), BACK, UP), lathe([(.018, 0), (.018, .010), (.012, .014), (.012, .040)], S(PAINT, 0xa34a1e), 14, (1,)).on((.018, .180, .390), BACK), conduit([(.018, .180, .352), (.03, .12, .33), (.05, .0, .36), (.06, FLOOR + .01, .42)], .0075))
add(sweep(polyline([(-.115, FLOOR + .012, .30), (.115, FLOOR + .012, .30)], .05), bar(.05, .024, .003), WALL, up=UP, worn=EDGES))
for k, name in ((1, 'pedal_l'), (-1, 'pedal_r')):
    add(bar_pedal(), to=name, pivot=(k * .135, FLOOR + .012, .400))
    add(box(.022, .030, .040, STEEL, .003).move(k * .135 + .056, FLOOR, .400), box(.022, .030, .040, STEEL, .003).move(k * .135 - .056, FLOOR, .400))
for x, r, s in ((.028, .010, OLIVE), (-.028, .010, OLIVE), (.205, .005, YELLOW_PIPE), (-.205, .005, RED_PIPE)):
    add(tube([(x, FLOOR + .020, z) for z in np.linspace(-.35, .56, 8)], r, s, 9, .10))
HINGE = (0, FLOOR + .035, .020)
add(loop_stick(.470), to='stick', pivot=HINGE)
add(box(.080, .050, .110, OLIVE, .006, 2).move(0, FLOOR, .020), tube([(-.215, FLOOR + .030, -.04), (.215, FLOOR + .030, -.04)], .015, S(PAINT, 0x6f6a55), 12, smooth=False), conduit([(-.040, FLOOR + .06, .02), (-.08, FLOOR + .03, .07), (-.12, FLOOR + .015, .10), (-.22, FLOOR + .02, .11)], .0055))

seat(c, (0, .040, -.520), SEAT, floor=FLOOR, back_s=S(LEATHER, 0x3a3128), web=S(TRIM, 0x74715d), cushion_s=S(CLOTH, 0x55573f))
HM = basis((0, .30, -.640), unit((0, .054, 1)), UP)
ARM = S(PAINT, 0x6d8086)
add(head_plate(fillet([(-.428, -.02), (.428, -.02), (.418, .230), (.335, .610), (.285, .672), (.190, .712), (-.190, .712), (-.285, .672), (-.335, .610), (-.418, .230)], [.01, .01, .10, .04, .05, .08, .08, .05, .04, .10], 6), ARM, .012, [(k * x, z) for k in (1, -1) for x, z in ((.385, .19), (.360, .34), (.325, .50), (.285, .615), (.10, .675), (.10, .30))]).map(HM))
add(head_pad(.235, .195, .060, S(LEATHER, 0x4b3324)).move(0, .012, .575).map(HM))
for x in (-.062, .062):
    add((plate(rect(.066, .030, .006), [rect(.052, .011, .003)], .004, STEEL, .001) + every([screw(.0032).move(q, .004, 0) for q in (-.0295, .0295)])).move(x, .012, .355).map(HM), plate(rect(.054, .013, .003), (), .001, S(PAINT, 0x0a0b0b), .0003).move(x, .0115, .355).map(HM))
add(sweep([np.array((x, .014, .315)) for x in np.linspace(-.24, .24, 12)], [(-.02, 0), (-.012, .010), (.012, .010), (.02, 0)], ARM, up=UP, worn=(0, 1, 2)).map(HM), label('tabil').scale(.8).move(-.215, .012, .400).map(HM))

for name, parts in c.groups.items():
    if name not in c.pivots:
        c.groups[name] = [p.move(0, 0, -SET) for p in parts]
c.pivots = {k: (x, y, z - SET) for k, (x, y, z) in c.pivots.items()}
c.dark = [p.move(0, 0, -SET) for p in c.dark]
c.eye = c.eye - np.array((0, 0, SET))
finish(c, 224)
