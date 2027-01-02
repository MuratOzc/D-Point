"""Cockpit of the La-7. No photograph of an original was to be had, so it is arranged as the La-5FN and La-7 are described: dark board, blue-grey walls, armoured glass behind the head."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from kit_allies import *  # noqa: E402,F403

c = start()
F, G, eye = Body(c.shape['fuselage']), Body(c.shape['glass']), c.eye
add, fine = c.add, lambda *p: c.add(*p, to='still+')
WALL, PANEL, FLOORS, FRAME, SEAT = S(PAINT, 0x5f717a), S(PAINT, 0x34393b), S(PAINT, 0x44525a), S(PAINT, 0x5a6c75), S(PAINT, 0x66777e)
TOPS = S(PAINT, 0x6a7b83)
SILL, FLOOR, FRONT, AFT = .475, -.225, -.22, -2.235

shell(c, F, FRONT, AFT, SILL - .012, FLOOR - .04, WALL, (-.42, -.74, -1.06, -1.38, -1.66), (.29, -.02), nu=40)
add(plate([(-.47, AFT), (.47, AFT), (.47, FRONT), (-.47, FRONT)], (), .003, FLOORS, .001, .05).move(0, FLOOR - .003, 0))
add(wells(FLOOR, -.92, -.26, .135, FLOORS))
add(across(F, FRONT, .60, FLOOR - .02, S(PAINT, 0x424f56)))
for x in (-.24, 0, .24):
    add(sweep(polyline([(x, FLOOR, FRONT - .001), (x, .48, FRONT - .001)], .06), [(-.02, 0), (-.012, .016), (.012, .016), (.02, 0)], WALL, up=BACK, worn=(0, 1, 2)))
fine(*(row(lambda: rivet(.0028, WALL), (x, FLOOR, -1.1), (x, FLOOR, -.26), .036) for x in (-.215, -.045, .045, .215)))
darkness(c, F, -.42, -2.25, .5, -3.0, SILL)
add(*(box(.330, .060, .380, WALL, .012, 2).move(k * .385, FLOOR - .002, -.415) + every([screw(.0040).move(k * .305 + x, FLOOR + .058, z) for x in (-.065, .065) for z in (-.55, -.41, -.27)]) for k in (1, -1)))
add(across(F, -1.475, SILL - .015, FLOOR, WALL))
add(grid(lambda u, v: ((1 - 2 * u) * F.wall(-1.47 - .765 * v, SILL - .012, 1, .012), SILL - .014, -1.47 - .765 * v), 14, 9, TOPS))
add(end_disc(F, -2.24, .012, WALL))
for z in (-1.60, -1.76):
    add(sweep(polyline([(-.33, SILL - .012, z), (.33, SILL - .012, z)], .05), [(-.014, 0), (-.009, .010), (.009, .010), (.014, 0)], WALL, up=UP, worn=(0, 1, 2)))
add(disc_box(.23, .15, .17, S(PAINT, 0x30383b)).move(.055, SILL - .012, -1.68), bottle(.24, .040, S(PAINT, 0x2f2f2d)).move(-.165, SILL + .035, -1.80))
add(plug(.010).move(.00, SILL + .138, -1.64), cable([(.00, SILL + .175, -1.64), (-.03, SILL + .19, -1.66), (-.09, SILL + .08, -1.62), (-.14, SILL, -1.56), (-.25, SILL - .005, -1.54)], .005))

A0 = sill_angle(G, -.715, SILL)
arch = [G.ring(-.717, a, .008) for a in np.linspace(A0, math.pi - A0, 44)]
add(frame_channel(arch, BACK, .022, .018, FRAME))
add(along(arch, BACK, lambda: screw(.0036, True, 'nut'), .064, 0, .0002, .05))
for k in (1, -1):
    post = [arc_at(G, z, .62, .010) for z in np.linspace(-.30, -.701, 12)]
    ups = [unit(np.array((0, .62, -.845)) - q) for q in post]
    add(turned(frame_channel(post, ups, .022, .015, FRAME, lip=.004), k))
    fine(turned(along(post, ups, lambda: screw(.0028), .070, 0, .0001, .04), k))
    q = arc_at(G, -.717, .62, .022)
    add(turned(plate(fillet([(-.013, -.015), (.013, -.015), (.011, .016), (-.011, .016)], .004, 4), (), .003, FRAME, .001).on(q + (0, .010, -.0012), BACK, unit((q[0], .5, 0))), k), turned(every([screw(.0044, True, 'nut').on(q + np.array((x, y, -.0042)), BACK) for x, y in ((0, .010),)]), k))
    x = G.wall(-.717, SILL + .02, 1)
    add(turned(box(.040, .050, .034, FRAME, .007, 2).on((x - .012, SILL - .010, -.721), UP) + screw(.0052, True, 'nut').on((x - .012, SILL + .016, -.7385), BACK), k))
    slide = [arc_at(G, z, .56, .012) for z in np.linspace(-.719, -1.375, 14)]
    ups = [unit(np.array((0, .60, -1.05)) - q) for q in slide]
    add(turned(frame_channel(slide, ups, .024, .014, FRAME, lip=.004), k))
    fine(turned(along(slide, ups, lambda: rivet(.0026, STEEL), .050, 0, .0001, .03), k))
    skirt(c, F, G, k, SILL, -.405, -2.23, .5, TOPS)
front = [G.ring(-.29, a, .008) for a in np.linspace(.30, math.pi - .30, 24)]
add(frame_channel(front, BACK, .022, .012, FRAME, lip=.004))
for z, w in ((-1.378, .040), (-1.835, .028)):
    a0 = sill_angle(G, z, SILL)
    hoop = [G.ring(z, a, w / 2) for a in np.linspace(a0, math.pi - a0, 38)]
    add(frame_channel(hoop, (0, 0, 1), w, .018, FRAME))
    fine(along(hoop, (0, 0, 1), lambda: rivet(.0028, STEEL), .040, 0, .0002, .02))
hood_rail(c, G, SILL, -1.80, -.56, FRAME, out=.024, drop=.012)
for k in (1, -1):
    foot = [np.array((G.wall(z, SILL, 1) - .004, SILL + .004, z)) for z in np.linspace(-.56, -.405, 9)]
    add(turned(sweep(foot, bar(.018, .014, .003), FRAME, up=UP, worn=EDGES), k))
top = arch[22] * (0, 1, 1)
add(box(.034, .024, .018, FRAME, .004, 2).on(top + (0, -.012, -.001), BACK, UP), sweep(spline([(0, top[1] - .026, -.740), (0, top[1] - .040, -.757), (0, top[1] - .066, -.757)], .01), bar(.013, .005, .001), STEEL, up=BACK, worn=EDGES))

b = Board(c)
add(across(F, -.404, .625, .18, S(PAINT, 0x44525a), inset=.008))
b.sheet([(-.335, -.165), (.335, -.165), (.345, -.02), (.330, .062), (.255, .128), (.150, .150), (-.150, .150), (-.255, .128), (-.330, .062), (-.345, -.02)], TOPS, -.004, r=[.02, .02, .05, .05, .05, .03, .03, .05, .05, .05])
b.sheet([(-.160, -.070), (.160, -.070), (.160, .138), (-.160, .138)], PANEL, .003, r=.012, th=.007, inside=lambda u, v: abs(u) < .16 and v > -.07)
for k in (1, -1):
    b.sheet([(k * .168, -.090), (k * .336, -.090), (k * .338, -.01), (k * .322, .058), (k * .250, .118), (k * .168, .136)][::k], PANEL, -.001, r=[.008, .02, .05, .05, .04, .02][::k], th=.0025, inside=lambda u, v, k=k: u * k > .17 and v > -.09)
b.sheet([(-.320, -.158), (.320, -.158), (.326, -.096), (-.326, -.096)], PANEL, .000, r=.010, th=.0035, inside=lambda u, v: v < -.09)
for u, v, r in b.flat:
    mid = abs(u) < .16 and v > -.07
    b.put(gauge_rim(r, S(BAKE, 0x211f1e) if mid else BLACK), u, v, .0025 if mid else -.0005 if v < -.09 else -.0015)
b.bolts([(x, y) for x in (-.150, .150) for y in (-.060, .034, .128)], .003)
b.bolts([(k * x, y) for k in (1, -1) for x, y in ((.178, .126), (.256, .108), (.322, .040), (.328, -.078), (.178, -.080))], -.001)
b.bolts([(-.312, -.150), (.312, -.150), (-.318, -.104), (.318, -.104), (0, -.152), (0, -.102)], 0, .0036)
for i, q in enumerate(('lampgreen', 'lampgreen', 'lampred', 'lampred')):
    b.put(lamp(q, .0050), .225 + .024 * (i % 2), -.118 - .022 * (i // 2), 0)
b.put(label('shassi').scale(.8), .290, -.112, 0); b.put(label('vypusch').scale(.8), .290, -.126, 0); b.put(label('ubrano').scale(.8), .290, -.140, 0)
b.put(toggle(22).scale(.8), -.240, -.128, 0); b.put(toggle(-22).scale(.8), -.268, -.128, 0); b.put(label('pushki').scale(.8), -.254, -.106, 0); b.put(pointer_knob(.0125, 40, False), -.300, -.130, -.002)
b.put(label('magneto').scale(.75), -.298, -.106, 0)
b.put(round_knob(.0085, .012), .300, .010, -.001); b.put(round_knob(.0085, .012), -.302, .010, -.001); b.put(label('zapusk').scale(.75), -.302, -.012, -.001); b.put(label('ogon').scale(.75), .302, -.012, -.001)
for key, u, v in (('benzin', -.155, -.0835), ('vozduh', .155, -.0835)):
    b.put(label(key).scale(.72), u, v, -.0035)
for d in ((0, 0, 0), (.012, -.012, .006), (-.010, .014, -.006)):
    loom = [(.25, .22, -.50), (.14, .165, -.48), (.02, .152, -.47), (-.12, .158, -.48), (-.26, .22, -.50)]
    add(cable([np.array(p) + d for p in loom], .0075 if d == (0, 0, 0) else .0045, None if d[0] <= 0 else YELLOW_PIPE))

LIP = .553
A1 = sill_angle(F, -.480, .432)


def lip(u):
    q = F.ring(-.480, A1 + (math.pi - 2 * A1) * u, .010)
    t = max(0, min(1, (q[1] - .43) / .19))
    y = .43 + (LIP - .43) * (1 - (1 - t) ** 1.9)
    return np.array((q[0] * (1 - .10 * (1 - t)), y, -.505 + .04 * t))


def deck(u, v):
    a, q = lip(u), F.ring(-.395, A1 + (math.pi - 2 * A1) * u, .010)
    return a + (q - a) * v ** 1.15


add(grid(deck, 44, 7, S(PAINT, 0x2f3639), both=.003))
rim = [lip(u) for u in np.linspace(.03, .97, 15)]
dash_roll(c, rim, .0135, S(LEATHER, 0x2e2a27))
add(pbp(rise=.180).move(0, LIP + .012, -.480), lamp_bar(4, .12).on((-.105, LIP + .006, -.500), unit((0, .55, -1)), UP))

INNER, TOP = .222, .080
box_console(c, F, 1, INNER, TOP, FLOOR, -.580, -1.36, TOPS)
L = lambda p, x, z, h=0.: add(p.move(x, TOP + h, z))
L(plate(rect(.20, .13, .010), (), .004, PANEL, .001, .03), .345, -.670)
for i, key in enumerate(('shassi', 'shitki', 'zhaluzi')):
    x = .275 + .062 * i
    L(plate(rect(.012, .070, .005), (), .001, BLACK, .0004), x, -.668, .004); L(label(key).scale(.78), x, -.616, .004)
    if i:
        add(ball_lever(.070, .0115, (BLACK, YELLOW)[i - 1]).turn('x', -24 + 40 * (i - 1)).move(x, TOP + .002, -.668))
add(ball_lever(.080, .0130, RED), to='gear', pivot=(.275, TOP + .002, -.668))
L(small_gauge('atm', .024), .290, -.785); L(small_gauge('bar', .024), .368, -.785); L(label('vozduh'), .290, -.828); L(label('maslorad'), .368, -.828)
add(hand_wheel(.058).turn('z', 90).move(INNER - .004, -.020, -.700), label('trimmer').on((INNER - .001, -.095, -.700), (-1, 0, 0), UP))
L(plate(rect(.18, .11, .008), (), .003, PANEL, .0009, .03), .340, -.915)
L(valve(.022, RED), .300, -.915, .003); L(label('pozhar').scale(.85), .372, -.898, .003); L(label('otkr'), .358, -.934, .003); L(label('zakr'), .394, -.934, .003)
L(hand_wheel(.040), .300, -1.030, .012); L(label('radiator'), .300, -1.088); L(hand_wheel(.040), .392, -1.030, .012); L(label('maslorad'), .392, -1.088)
L(lid(.17, .15, TOPS), .335, -1.200); L(label('tabla').scale(.9), .335, -1.200, .0024)
add(label('spisok', size=.95).on((INNER - .0008, -.085, -.93), (-1, 0, 0), UP))
TX, TZ = .325, -.800
add(box(.150, .010, .27, PANEL, .003).move(.395, .258, TZ), box(.020, .10, .040, PANEL, .003).move(.440, .165, TZ + .09), box(.020, .10, .040, PANEL, .003).move(.440, .165, TZ - .09))
add(drum_quadrant(.150, .064, .042, 2, S(PAINT, 0x4c585e)).move(TX, .268, TZ))
add(ball_lever(.125, .0165, S(BAKE, 0x17181a), STEEL, .010) + button(.0055, RED).on((0, .144, .012), UP), to='throttle', pivot=(TX - .013, .272, TZ))
add(ball_lever(.105, .0125, S(PAINT, 0x9c7a20)).turn('x', -14).move(TX + .013, .272, TZ))
add(label('gaz').move(.392, .268, TZ + .055), label('vint').move(.392, .268, TZ - .005), label('nagnet').scale(.8).move(.392, .268, TZ - .040), toggle(24).move(.392, .268, TZ - .068))
add(tube([(TX + .02, .28, TZ + .07), (TX + .06, .275, TZ + .13), (.44, .29, -.58), (.44, .31, -.40)], .0045, STEEL, 8))
wall_lines(c, F, 1, .355, -.30, -1.44, (0, .0060, S(METAL, 0x7f8584)), (-.018, .0036, YELLOW_PIPE), (-.034, .0060, None), clips=(-.52, -1.10, -1.34))
wall_lines(c, F, 1, .180, -.30, -1.44, (0, .0055, None), (-.016, .0032, S(PAINT, 0x23282b)), clips=(-.50, -1.00))
wx = lambda y, z, i=.024: F.wall(z, y, 1, i)
add(switch_box(.10, .060, .026, S(PAINT, 0x30383b)).on((wx(.34, -1.14, .034), .330, -1.14), (-1, .25, 0), UP), plug(.009).on((wx(.34, -1.14, .05), .325, -1.085), (0, 0, 1)), *(toggle(d).on((wx(.34, -1.14, .062), .336, -1.14 + x), (-1, .25, 0), UP) for x, d in ((-.028, 20), (0, -20), (.028, 20))))

box_console(c, F, -1, INNER, TOP, FLOOR, -.580, -1.36, TOPS)
R = lambda p, x, z, h=0.: add(p.move(-x, TOP + h, z))
desk = plate(rect(.185, .120, .010), (), .010, PANEL, .0025, .03, 2) + label('predohr', size=1.3).move(0, .010, .036) + label('tumblery', size=1.18).move(0, .010, -.044)
desk += every([toggle(20 if i % 2 else -20).scale(.85).move(-.0655 + .0262 * i, .010, -.020) for i in range(6)] + [lathe([(.0070, 0), (.0070, .008), (.0058, .010), (0, .010)], [BAKELITE, BAKELITE, STEEL], 12, (1,)).move(-.050 + .025 * i, .010, .006) for i in range(5)])
add(desk.on((-.338, TOP + .055, -.640), unit((.10, 1, -.62)), (0, .3, 1)), box(.16, .05, .05, TOPS, .004).move(-.338, TOP, -.625))
R(disc_box(.150, .105, .150, S(PAINT, 0x2f3639)), .345, -.815)
add((label('radio').move(0, 0, .034) + pointer_knob(.015, 20, False).move(-.038, -.004, -.010) + pointer_knob(.015, -50, False).move(.038, -.004, -.010) + lamp('lampgreen', .005).move(0, 0, .010)).on((-.270, TOP + .053, -.815), (1, 0, 0), UP))
R(plug(.009), .390, -.775, .105); add(cable([(-.390, TOP + .140, -.775), (-.40, TOP + .165, -.76), (-.435, .25, -.70), (-.45, .28, -.60)], .0050))
R(lathe([(.050, 0), (.050, .018), (.044, .024), (.044, .034), (.030, .040), (0, .040)], [S(PAINT, 0x2f5f86)] * 5, 28, (1, 3)), .300, -.985); R(small_gauge('atm', .022), .300, -.985, .038)
R(valve(.020, BLUE), .390, -.965); R(label('kislorod'), .388, -1.010)
add(conduit([(-.300, TOP + .02, -1.035), (-.31, TOP + .035, -1.08), (-.26, TOP + .055, -1.14), (-.20, TOP + .03, -1.20), (-.16, TOP - .06, -1.26)], .0125, 11, .012, S(TRIM, 0x4a4b42)))
R(lid(.10, .20, TOPS), .395, -1.170); R(grab(.10, .034), .270, -1.300)
pump = lathe([(.018, 0), (.018, .070), (.022, .072), (.022, .090), (.010, .094), (.010, .125)], [STEEL, STEEL, STEEL, STEEL, STEEL], 16, (1, 3)) + lathe([(.008, .125), (.014, .130), (.016, .150), (.012, .165), (0, .167)], S(PAINT, 0x5e4327), 14, (2,))
add(pump.turn('x', 24).move(-.245, TOP, -.700))
wall_lines(c, F, -1, .355, -.30, -1.44, (0, .0066, RED_PIPE), (-.020, .0042, YELLOW_PIPE), (-.036, .0060, None), clips=(-.52, -.98, -1.34))
wall_lines(c, F, -1, .200, -.30, -1.44, (0, .0050, S(METAL, 0x86795c)), (-.016, .0055, None), clips=(-.50, -1.10))
add(label('fonar').on((-wx(.40, -.99, .036), .398, -.99), (1, .15, 0), UP), lever(.050, RED, .010).on((-wx(.39, -.92, .040), .390, -.92), (1, .5, 0), (0, 0, 1)))
add(small_gauge('bar', .022).on((-wx(.32, -.68, .034), .315, -.68), (1, .2, 0), UP), label('vozduh').on((-wx(.32, -.68, .034), .280, -.68), (1, .2, 0), UP))

add(box(.100, .30, .050, WALL, .006, 2).move(0, FLOOR, -.360), lathe([(.018, 0), (.018, .010), (.012, .014), (.012, .040)], S(PAINT, 0xa34a1e), 14, (1,)).on((.018, .040, -.386), BACK), conduit([(.018, .040, -.425), (.03, .0, -.44), (.045, -.10, -.42), (.05, FLOOR + .01, -.37)], .0070))
for k, name in ((1, 'pedal_l'), (-1, 'pedal_r')):
    add(bar_pedal(), to=name, pivot=(k * .135, FLOOR + .012, -.420))
    add(box(.022, .030, .040, STEEL, .003).move(k * .135 + .056, FLOOR, -.420), box(.022, .030, .040, STEEL, .003).move(k * .135 - .056, FLOOR, -.420))
for x, r, s in ((.028, .010, OLIVE), (-.028, .010, OLIVE), (.200, .005, YELLOW_PIPE), (-.200, .005, RED_PIPE)):
    add(tube([(x, FLOOR + .020, z) for z in np.linspace(-1.15, -.24, 8)], r, s, 9, .10))
HINGE = (0, FLOOR + .035, -.760)
add(grip_stick(.450, column=S(PAINT, 0x55656d)), to='stick', pivot=HINGE)
add(boot(.060, .024, .065).move(0, FLOOR + .002, HINGE[2]), tube([(-.215, FLOOR + .030, -.83), (.215, FLOOR + .030, -.83)], .015, S(PAINT, 0x6f6a55), 12, smooth=False))

seat(c, (0, -.055, -1.300), SEAT, floor=FLOOR, back_s=S(LEATHER, 0x35302a), web=S(TRIM, 0x7d7862), cushion_s=S(CLOTH, 0x5a5842))
HM = basis((0, .20, -1.462), unit((0, .06, 1)), UP)
ARM = S(PAINT, 0x5d6f78)
add(head_plate(fillet([(-.33, .0), (.33, .0), (.315, .235), (.235, .350), (-.235, .350), (-.315, .235)], [.01, .01, .05, .03, .03, .05], 6), ARM, .009, [(k * x, z) for k in (1, -1) for x, z in ((.295, .22), (.215, .33), (.10, .335))]).map(HM))
glass = [np.array((x, y, -1.476)) for x, y in fillet([(-.180, .540), (.180, .540), (.130, .845), (-.130, .845)], .035, 6)]
add(sweep(glass, bar(.022, .052, .003), FRAME, up=(0, 0, 1), closed=True, worn=EDGES), sweep([q + (0, 0, .0262) for q in glass], circle(.0045, 7), RUBBER, up=(0, 0, 1), closed=True))
add(along(glass, (0, 0, 1), lambda: screw(.0040, True, 'nut'), .070, 0, .0262, .0))
for k in (1, -1):
    add(tube([(k * .200, .70, -1.49), (k * .255, .60, -1.60), (k * .285, SILL, -1.72)], .010, FRAME, 12, .04))
add(head_pad(.205, .090, .040, S(LEATHER, 0x3f2d22), straps=False).on((0, .492, -1.434), unit((0, .06, 1)), UP))

finish(c, 224)
