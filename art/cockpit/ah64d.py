"""Rear cockpit of the AH-64D, the pilot's, after the drawing by R. Lubnin and V. Romanenko: two square screens, the up-front display over them, keyboard at the left knee, consoles low at the walls."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from kit_usjets import *  # noqa: E402,F403

c = start()
F, G, eye = Body(c.shape['fuselage']), Body(c.shape['glass']), c.eye
add = c.add
fine = lambda *p, to='still': c.add(*p, to=f'{to}+')
turned = lambda p, side: p if side > 0 else p.mirror()
EDGE = .36 * math.pi / 2
FLOOR, TOP, LEFT, RIGHT = -.45, .135, .400, .292
WALLS, FACE, SPAR, DECK = S(PAINT, 0x34393a), S(PAINT, 0x2c3031), S(PAINT, 0x2b2f30), S(PAINT, 0x303536)
ARMOUR = S(PAINT, 0x474d4c)

ROOF_Z = (1.17, 2.41, 3.48, 3.84)
roof_y = lambda z: float(np.interp(z, ROOF_Z, (1.13, 1.03, .69, .35)))
roof_x = lambda z: float(np.interp(z, ROOF_Z, (.29, .28, .35, .41)))
WINDOWS = (
    [(3.79, .06), (3.79, .31), (3.47, .64), (2.47, .96), (2.47, .44), (3.5, .06)],
    [(2.33, .99), (1.24, 1.07), (1.24, .93), (1.58, .4), (1.76, .31), (2.33, .25)],
)
edge = jet_shell(c, F, G, EDGE, 3.80, 1.20, 1.36, FLOOR, (1.72, 2.12, 2.72, 3.12, 3.5), hooks=(), bow=(1.23, 0, .090), deck=.52, rise=.14, span=(-.6, 4.55), wall=WALLS, ground=S(PAINT, 0x25292a), ahead_=S(PAINT, 0x232728), skin=S(PAINT, 0x43473a))


def flank(z, y, inset=0.):
    a, t = edge(z), roof_y(z)
    u = min(1, max(0, (y - a[1]) / max(.02, t - a[1])))
    return np.array((a[0] + (roof_x(z) - a[0]) * u + .06 * math.sin(math.pi * u) - inset, y, z))


def inward(z, y):
    p = flank(z, y)
    n = unit(np.cross(flank(z - .03, y) - p, flank(z, y - .03) - p))
    return n if n[0] < 0 else -n


def loop(poly, step=.07, r=.035):
    p = fillet(poly, r, 3)
    q = polyline([(z, y, 0) for z, y in p + [p[0]]], step)
    return [(float(a[0]), float(a[1])) for a in q[:-1]]


sill = [(z, edge(z)[1] + .004) for z in np.linspace(3.82, 1.20, 30)]
ridge = [(z, roof_y(z)) for z in (1.20, 1.8, 2.41, 2.95, 3.48, 3.66, 3.82)]
side = upright(sill + ridge, .004, SPAR, .001, .10, [loop(w) for w in WINDOWS])
side.v[:, 0] += np.array([flank(z, y, .024)[0] for _, y, z in side.v])
for k in (1, -1):
    add(turned(side, k))
    for w in WINDOWS:
        q = loop(w, .06)
        path, ups = [flank(z, y, .024) for z, y in q + q[:2]], [inward(z, y) for z, y in q + q[:2]]
        add(turned(frame_channel(path, ups, .052, .014, SPAR, lip=.005), k))
        if w is WINDOWS[1]:
            fine(turned(along(path[:-1], ups[:-1], lambda: screw(.0032), .070, .012, .0002), k))
for z, w in ((1.235, .12), (2.41, .15), (3.47, .075), (3.80, .06)):
    lean = unit((0, roof_y(z - .05) - roof_y(z + .05), .10))
    n = unit((0, -lean[2], lean[1]))
    x = roof_x(z)
    line = [np.array((x * t, roof_y(z) - .006, z)) for t in np.linspace(1, -1, 9)]
    add(frame_channel(line, n, w, .018, SPAR))
    fine(*(along(line, n, lambda: screw(.0034), .080, s, .0002, .03) for s in (w * .36, -w * .36)))
for z0, z1 in ((1.26, 2.38), (2.44, 3.46), (3.48, 3.80)):
    line = [np.array((roof_x(z) - .012, roof_y(z) - .010, z)) for z in np.linspace(z0, z1, 8)]
    for k in (1, -1):
        add(turned(frame_channel(line, (-.55, -.85, 0), .056, .016, SPAR, lip=.005), k))
for k in (1, -1):
    mirror = plate(rect(.056, .100, .012), (), .010, BLACK, .003, seg=2) + plate(rect(.046, .088, .009), (), .0012, S(METAL, 0xb9c4c8), .0004).move(0, .010, 0)
    add(mirror.on((k * .305, .905, 2.315), (-.45 * k, 0, -1), (0, 1, 0)), tube([(k * .305, .955, 2.325), (k * .300, 1.0, 2.36)], .005, BLACK, 7, .03))

wall_ = lambda z, y: flank(z, y, .026)[0] if y > edge(z)[1] else F.wall(z, y, 1, .026)
add(grid(lambda u, v: (lambda y: ((2 * u - 1) * wall_(2.455, y), y, 2.455))(.615 - (.615 - FLOOR) * v), 18, 16, S(PAINT, 0x2a2e2f)))
half = [flank(2.43, y, .034) for y in np.linspace(.60, .985, 7)]
arch = half + [np.array((x, 1.012, 2.43)) for x in np.linspace(.225, -.225, 7)] + [q * (-1, 1, 1) for q in half[::-1]]
add(frame_channel(arch, (0, 0, -1), .040, .022, SPAR))
fine(along(arch, (0, 0, -1), lambda: screw(.0034), .065, 0, .0002, .03))
back = fillet([(-.235, -.42), (.235, -.42), (.250, .10), (.225, .33), (.130, .40), (-.130, .40), (-.225, .33), (-.250, .10)], .05, 4)
stand = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1.]])
add(plate(back, (), .022, ARMOUR, .005, .10, 2).map(stand).turn('x', -9).move(0, .06, 2.70))
fine(every([screw(.0052, True).on((x, y + .06, 2.676 - (y * .158)), (0, -.16, -1)) for x in (-.19, .19) for y in (-.05, .10, .25)]))
add(box(.20, .11, .07, S(LEATHER, 0x222423), .02, 3).turn('x', -9).move(0, .43, 2.665))
for k in (1, -1):
    add(turned(sweep(polyline([(.10, .46, 2.655), (.11, .35, 2.68), (.12, .30, 2.70)], .04), [(-.022, .0013), (.022, .0013), (.022, -.0013), (-.022, -.0013)], STRAP, up=(0, .2, -1), strip='webbing', ends=False), k))
hood = [(.44, .20, 3.36), (.41, .30, 3.35), (.30, .345, 3.34), (.15, .36, 3.34), (0, .362, 3.34)]
hood += [(-x, y, z) for x, y, z in hood[-2::-1]]
add(shroud(hood, [np.array((x, .22 - abs(x) * .22, 3.76)) for x in np.linspace(.40, -.40, 37)], nu=36, nv=5, sag=.02))
add(plate(rect(.80, .40, .03), (), .006, FACE, .001, .10).map(stand).turn('x', 14).move(0, .15, 3.42))

on_panel, flat = on_face(c)
SCREENS = ((-.112, .016, .150, .150), (.112, .016, .150, .150), (.076, .156, .100, .052))
right = [(.400, -.205), (.440, -.190), (.452, -.02), (.436, .052), (.372, .092), (.292, .108), (.246, .142), (.226, .196)]
shape = fillet([(-u, v) for u, v in right] + [(u, v) for u, v in right[::-1]], .016, 4)
holes = [ring(r * .96, -u, v, 20) for u, v, r in flat] + [rect(w * .97, h * .97, 0, -u, v) for u, v, w, h in SCREENS]
add(on_panel(plate(shape, holes, .003, FACE, .0009, .020), 0, 0, -.0035))
add(on_panel(plate(rect(.80, .30, .03, 0, -.05), (), .002, S(PAINT, 0x14171a), .0005, .08), 0, 0, -.05))
for u, v, r in flat:
    add(on_panel(rim(r), u, v, .0004))
for i, (u, v, w, h) in enumerate(SCREENS):
    add(on_panel(crt(w, h, .0175, .015, 6) if i < 2 else crt(w, h, .008, .010, keyed=False, rockers=False), u, v, -.0005))
fire = plate(rect(.142, .072, .004, n=2), (), .007, BOARD, .0014) + label('fire64', .0014, 1.62).move(.010, .007, .002) + bat(18).move(-.058, .007, -.012) + every([screw(.0036).move(x, .007, z) for x in (-.065, .065) for z in (-.030, .030)])
add(on_panel(fire, -.106, .157, -.001))
add(on_panel(every([frustum(.013, .011, .004, S(PAINT, 0x8e9391)).move(0, .004, z) for z in (.014, -.006)]) + plate(rect(.024, .056, .003), (), .004, BOARD, .001), .008, .162, -.001))
add(on_panel(plate(rect(.034, .056, .003), (), .004, BOARD, .001) + knob(.0085, .012, spin=30).move(0, .004, .013) + button(.0055, S(PAINT, 0x9a9e9c)).move(0, .004, -.014), .152, .156, -.001))
for u, key in ((-.205, 'brow_c'), (.200, 'brow_w'), (.200, 'brow_l')):
    add(on_panel(label(key, .003, .9), u, .186 if key != 'brow_l' else .170, -.0005))
add(on_panel(every([frustum(.012, .012, .005, S(PAINT, 0x54595a)).move(0, .004, z) for z in (.018, 0, -.018)]) + plate(rect(.020, .062, .003), (), .004, BOARD, .001), .0, .060, -.001))
add(on_panel(knob(.0100, .013, spin=-20), 0, -.066, -.0005), on_panel(knob(.0100, .013, spin=60), .222, -.066, -.0005))
jett = plate(rect(.086, .058, .004), (), .006, BOARD, .0012) + every([frustum(.020, .015, .005, S(PAINT, 0x6d5a22)).move(x, .006, z) for x in (-.024, .001) for z in (-.013, .009)]) + label('stripes', .001, .80).move(0, .006, .0245) + button(.0070, RED).move(.029, .006, -.002)
add(on_panel(jett, -.352, .015, -.001))
arm = board(.150, .078, None, (('gtr', 's_ahcp'), ('kbt', 's_onoff3')))
add(on_panel(arm, -.300, -.060, -.002), on_panel(fixed('psi', .021), -.240, -.142, -.0005), on_panel(fixed('quant', .021), -.296, -.142, -.0005))
brake = lathe([(.011, 0), (.011, .010), (.006, .013), (.006, .050), (.015, .054), (.017, .062), (.013, .068), (0, .069)], [STEEL, STEEL, STEEL, STEEL, BLACK, BLACK, BLACK, BLACK], 16, (1,)) + legend('s_brake', .95).move(0, .0008, .025)
add(on_panel(brake, -.372, -.142, -.0005))
tail = board(.082, .062, None, (('bt', 's_onoff3'),))
add(on_panel(tail, .262, -.030, -.002), on_panel(label('compass', .0012, .95), .268, .050, -.0005), on_panel(label('tail_64', .0012, 1.05), .040, -.128, -.0005), on_panel(label('limits', .0012, .95), -.060, -.128, -.0005))
for u, v in ((-.420, .045), (.420, .045), (-.425, -.100), (.425, -.100), (-.405, -.190), (.405, -.190), (-.20, -.190), (.20, -.190), (-.265, .108), (.265, .108), (-.020, -.190), (.405, .062)):
    add(on_panel(screw(.0044, True), u, v, -.0005))

put = lambda u, v, h: on_panel(P([(0, 0, 0)], [], [], []), u, v, h).v[0]
rimline = [(.462, -.03), (.448, .068), (.380, .112), (.298, .130), (.262, .160), (.236, .214), (.12, .222), (0, .224)]
rimline = [(-u, v) for u, v in rimline] + [(u, v) for u, v in rimline[-2::-1]]
lip = [put(u, v, .062) for u, v in rimline]
front = [np.array((wall_(2.452, min(.60, .20 + .40 * math.sin(a))) * math.cos(a) if abs(math.cos(a)) < .999 else math.copysign(wall_(2.452, .24), math.cos(a)), .24 + .385 * math.sin(a) ** .6 if math.sin(a) > 0 else .24, 2.452)) for a in np.linspace(.0, math.pi, 57)]
add(shroud(lip, front, nu=56, nv=6, sag=-.004, edge=False))
add(pad_roll(lip, .0125, S(LEATHER, 0x1b1d1d), up=(0, 0, -1)))
crown = put(0, .228, .010)
add((box(.060, .058, .052, BLACK, .008, 2) + cap(lathe([(.024, 0), (.024, .004), (.021, .005)], S(PAINT, 0x3a3f41), 20), .021, .0035, 'quant', 20, .003).on((0, .030, -.026), (0, 0, -1), (0, 1, 0))).move(*(crown + (.115, .006, .004))))
add(tube([crown + (-.03, .002, 0), crown + (-.03, .022, -.004)], .006, STEEL, 8, .02), lathe([(.012, -.020), (.016, -.016), (.016, .016), (.012, .022), (0, .023)], BLACK, 16, (1,)).turn('x', -70).move(*(crown + (-.03, .030, -.004))))

up_, long_ = slope(2.235, -.30, 2.262, .262)
add(up_(plate(rect(.178, long_, .004), (), .004, BOARD, .001, .06), 0, .5, 0))
for k in (1, -1):
    add(turned(upright([(2.220, .262), (2.196, -.30), (2.40, FLOOR), (2.42, .262)], .003, FACE, .001, .08).move(.0890, 0, 0), k))
at = .985
for d, title, rows in ((.090, 'h_video', (('kkk', 's_video'),)), (.080, 'h_nvs', (('rtt', 's_nvs'),)), (.120, 'h_comm', (('bbbbbb', 's_nav'), ('kkkkkk', 's_uhf'))), (.105, 'h_rtr', (('rgt', 's_rtr'),)), (.110, 'h_iff', (('rtttr', 's_iff'),))):
    add(up_(board(.170, d - .002, title, rows), 0, at - d / long_ / 2, .004))
    at -= d / long_

Z0, Z1 = 1.40, 2.10
wide = lambda z: min(F.wall(z, TOP, 1, .034), .545)
for k, inner in ((1, LEFT), (-1, RIGHT)):
    add(turned(console(inner, wide, Z0, Z1, TOP, FLOOR + .02, WALLS, DECK), k))
    fine(turned(row(lambda: rivet(.0024), (inner - .0025, TOP - .012, Z0 + .02), (inner - .0025, TOP - .012, Z1 - .02), .036, (-1, 0, 0)), k))
    fine(turned(row(lambda: rivet(.0024), (inner - .0025, TOP - .20, Z0 + .02), (inner - .0025, TOP - .20, Z1 - .02), .045, (-1, 0, 0)), k))
    ledge = grid(lambda u, v: (lambda z: (wide(z) + (F.wall(z, TOP + .05, 1, .022) - wide(z)) * v, TOP + .06 * v, z))(Z0 + (Z1 - Z0) * u), 10, 2, WALLS)
    add(turned(ledge, k))
q, l = slope(Z1 - .002, TOP + .004, 2.236, .268)
mid = (RIGHT + wide(2.1)) / 2
add(q(plate(rect(wide(2.1) - RIGHT + .02, l, .004), (), .005, DECK, .001, .04), -mid, .5, 0))
add(q(board(.225, l * .46, 'h_audio', (('kkkkkk', 's_audio'),)), -mid, .74), q(board(.225, l * .46, 'h_uhf', (('rktb', 's_uhf2'),)), -mid, .25))
add(upright([(Z1 - .002, TOP), (2.234, .264), (2.30, .20), (2.30, FLOOR), (Z1 - .002, FLOOR)], .003, DECK, .001, .08).move(-RIGHT + .012, 0, 0))
boards(c, RIGHT, wide, TOP, 2.094, [(.140, 'h_comm', [('kkkkkk', 's_uhf'), ('KKKK', 's_int'), ('tttt', None)]), (.105, 'h_ice', [('ttt', 's_air'), ('kkt', None)]), (.100, 'h_env', [('KrtK', 's_env')]), (.100, 'h_int', [('KKKK', 's_int2')]), (.120, 'h_ecm', [('bbbbbr', 's_ecm'), ('altl', None)]), (.125, 'h_test', [('tttt', 's_test')])], -1)
slots = every([plate(rect(.013, .130, .005), (), .0015, S(PAINT, 0x0b0c0d), .0004).move(x, .006, 0) for x in (-.020, .020)])
quad = board(.128, .205, 'h_power', ()) + slots + legend('s_power', 1.05).turn('y', 90).move(-.046, .006, -.006)
boards(c, LEFT, wide, TOP, 2.094, [(.090, 'h_emerg', [('gggg', 's_emerg')]), (.205, quad), (.100, 'h_ext', [('tktk', 's_ext')]), (.120, 'h_start', [('tgtt', 's_start'), ('kkt', None)]), (.180, 'h_fuel', [('gtrt', 's_fuel'), ('tttt', 's_engine')])])
for x in (-.020, .020):
    at = np.array((LEFT + .004 + (wide(1.9) - LEFT - .008) / 2 + x, TOP + .006, 1.915))
    add(sweep(polyline([at - (0, .02, 0), at + (0, .060, .014)], .04), bar(.020, .007, .0014), STEEL, up=(1, 0, 0), worn=EDGES), box(.034, .030, .040, PLASTIC, .007, 2).move(*(at + (0, .058, .016))), label('up', .0006, .9).on(at + (0, .073, -.005), (0, .4, -1), (0, 1, 0)))

face = unit((-.42, .62, -.74))
stem = np.array((.415, .222, 2.155))
kb = box(.200, .034, .152, S(BAKE, 0x24282a), .008, 2) + keys('ku64', 9, 5, .176, .094, .005).move(0, .034, -.018) + (plate(rect(.176, .022, .003), (), .0015, S(PAINT, 0x0d1a14), .0004) + knob(.0070, .010).move(-.082, 0, 0)).move(0, .034, .054) + every([screw(.0034).move(x, .034, z) for x in (-.093, .093) for z in (-.069, .069)])
add(kb.on(stem, face, (0, 1, .3)))
add(tube([stem + (.01, -.01, .02), stem + (.03, -.10, .03)], .022, DECK, 10, .05))

for k in (1, -1):
    run = lambda y, i=.040, a=2.20, b=1.42, m=9: [(F.wall(z, y, 1, i) * k, y + .003 * math.sin(z * 9), z) for z in np.linspace(a, b, m)]
    add(cable(run(.02), .0068), tube(run(-.01), .0046, S(METAL, 0x868b8a), 7, .06))
    grip_z = 1.74
    add(turned(grab(.16, .034, .0065, LOOP).on((flank(grip_z, .30, .030)[0], .285, grip_z), (-1, .1, 0), (0, 0, 1)), k))
lamp_ = [(-.50, TOP + .01, 1.52), (-.505, TOP + .11, 1.54), (-.47, TOP + .20, 1.60), (-.42, TOP + .22, 1.67)]
add(conduit(lamp_, .0065, 9, .012, S(PAINT, 0x1d2021)), lathe([(.010, 0), (.014, .008), (.014, .046), (.018, .052), (.018, .060), (.012, .060)], BLACK, 14, (1, 4)).on(lamp_[-1], (.6, -.3, .6)))

for k, name in ((1, 'pedal_l'), (-1, 'pedal_r')):
    at = (k * .185, -.165, 2.385)
    add(jet_pedal(S(PAINT, 0x4c5254)).turn('x', -14), to=name, pivot=at)
    add(tube([(k * .270, -.165, 2.40), (k * .270, -.30, 2.42), (k * .270, FLOOR, 2.43)], .012, DECK, 8, .06))
HINGE = (0, -.395, 1.985)
add(centre_stick(.600), to='stick', pivot=HINGE)
add(boot(.070, .024, .085).move(0, FLOOR + .002, HINGE[2]))
ARM = (.345, -.200, 1.420)
hand = unit((0, .30, .56))
staff = tube([(0, 0, 0), (0, .06, .10), (0, .215, .415)], .0155, S(PAINT, 0x2d3233), 14, .06)
staff += lathe([(.0155, 0), (.0225, .004), (.0225, .060), (.0205, .064), (.0205, .070), (.0225, .074), (.0225, .125), (.018, .130)], [PLASTIC] * 7, 18, (1, 6)).on((0, .200, .388), hand)
head_ = box(.058, .046, .072, PLASTIC, .010, 3) + bat(20).move(-.014, .046, .018) + lathe([(.0085, 0), (.0085, .004), (.0064, .006), (.0075, .011), (0, .012)], KNOB, 12, (1,)).move(.013, .046, .016) + button(.0055, RED).move(.013, .046, -.012) + button(.0050, S(PAINT, 0x9a9e9c)).move(-.014, .046, -.012) + bat(-20).on((0, .020, -.036), (0, .2, -1))
staff += head_.on(np.array((0, .200, .388)) + hand * .128, hand, (0, 1, -.4))
add(staff, to='throttle', pivot=ARM)
add(boot(.045, .020, .06).turn('x', 40).move(*(np.array(ARM) - (0, .035, .02))), box(.06, .22, .10, DECK, .006).move(ARM[0], FLOOR, ARM[2] - .02))
MESH, WEBS = S(CLOTH, 0x3f4636), S(TRIM, 0x4b523f)
seat_ = np.array((0, .015, 1.560))
add(cushion(.420, .420, .062, MESH, 22, 22, 9, sag=.45, edge=S(CLOTH, 0x2b3026)).move(*(seat_ + (0, 0, .215))))
add(box(.450, .055, .430, ARMOUR, .006, 2).move(*(seat_ + (0, -.055, .215))), box(.30, .36, .30, DECK, .006).move(0, FLOOR, 1.76))
rear = seat_ + (0, .02, 0)
add(cushion(.400, .640, .050, MESH, 20, 22, 9, True, .12, edge=S(CLOTH, 0x2b3026)).turn('x', 90).turn('y', 180).turn('x', -9).move(*(rear + (0, .36, -.075))))
add(plate(rect(.460, .74, .05, 0, 0), (), .020, ARMOUR, .004, .12).map(stand).turn('x', -9).move(*(rear + (0, .36, -.095))))
add(box(.250, .150, .070, S(LEATHER, 0x232524), .022, 3).turn('x', -9).move(*(rear + (0, .74, -.150))))
for k in (1, -1):
    wing = fillet([(1.40, -.14), (1.83, -.14), (1.85, .02), (1.74, .10), (1.58, .15), (1.50, .44), (1.38, .50)], .035, 4)
    add(turned(upright(wing, .016, ARMOUR, .004, .10, seg=2).move(.232, 0, 0), k))
    fine(turned(every([screw(.0050, True).on((.231, y, z), (-1, 0, 0)) for z, y in ((1.80, -.06), (1.62, .06), (1.50, .24), (1.44, .42))]), k))
    line = spline([seat_ + p for p in ((k * .075, .600, -.105), (k * .085, .48, -.030), (k * .100, .30, -.002), (k * .115, .12, .030), (k * .130, .085, .10), (k * .135, .080, .17))], .02)
    ups = [unit((0, .15 + i / len(line), 1 - i / len(line))) for i in range(len(line))]
    add(belt(line, ups, .044, WEBS), buckle(.052, .036).on(line[len(line) // 2] + np.array((0, 0, .003)), (0, .2, 1), (0, 1, 0)))
    lap = spline([seat_ + p for p in ((k * .215, .02, .09), (k * .195, .085, .12), (k * .12, .090, .20), (k * .060, .088, .255))], .016)
    add(belt(lap, [unit((-k * (1 if i < 4 else .2), 1, 0)) for i in range(len(lap))], .046, WEBS))
add(harness_lock().move(*(seat_ + (0, .092, .275))))

finish(c, 224, .26)
