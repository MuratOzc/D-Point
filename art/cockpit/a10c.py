"""Cockpit of the A-10C. Arranged after photographs of the A-10A of the National Museum of the United States Air Force, with the two colour screens and the up-front controller of the C."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from kit_usjets import *  # noqa: E402,F403

c = start()
F, G, eye = Body(c.shape['fuselage']), Body(c.shape['glass']), c.eye
add = c.add
fine = lambda *p, to='still': c.add(*p, to=f'{to}+')
turned = lambda p, side: p if side > 0 else p.mirror()
FLOOR, TOP, INNER, SPLIT = -.42, .240, .268, .404
EDGE = .56 * math.pi / 2
FRONT, REAR = 5.38, 3.22
WALLS, FACE = S(PAINT, 0x5a6368), S(PAINT, 0x5d666b)

edge = jet_shell(c, F, G, EDGE, FRONT, REAR, 3.80, FLOOR, (5.16, 4.40, 3.96, 3.52), hooks=(4.10, 4.72), bow=(3.74, .10, .060), deck=.500, rise=.14, span=(1.4, 7.0), wall=WALLS, ground=S(PAINT, 0x5b6468), ahead_=S(PAINT, 0x444c50), skin=S(PAINT, 0x5f6b6f))


def lining(z0, z1):
    def at(u, v):
        z = z0 + (z1 - z0) * u
        y = TOP + .012 + (edge(z)[1] - .070 - TOP - .012) * v
        return (F.wall(z, y, 1, .034), y, z), (-1, 0, 0)
    return at


for z0, z1 in ((3.84, 4.37), (4.43, 5.04)):
    q = quilt(lining(z0, z1), 30, 8, S(CLOTH, 0x666f70), 6, 2, .012)
    for k in (1, -1):
        add(turned(q, -k))

SPAR = S(PAINT, 0x4c5458)
def leant(a):
    q = G.ring(4.99, a, .008)
    for _ in range(12):
        q = G.ring(4.99 + .29 * (q[1] - .487), a, .008)
    return q


arch = [leant(a) for a in np.linspace(.03, math.pi - .03, 46)]
face = unit((0, .29, -1))
add(frame_channel(arch, face, .046, .022, SPAR))
fine(along(arch, face, lambda: rivet(.0030, SPAR), .050, .011, .0002, .04), along(arch, face, lambda: rivet(.0030, SPAR), .050, -.011, .0002, .04))
for k in (1, -1):
    line = [np.array((.2, G.at(z)['y'] + (G.at(z)['t'] - .008) * (1 - min(.99, .2 / G.at(z)['w']) ** G.at(z)['n']) ** (1 / G.at(z)['n']), z)) for z in np.linspace(5.24, 6.1, 18)]
    ups = [unit(np.array((0, .55, 4.6)) - q) for q in line]
    add(turned(frame_channel(line, ups, .034, .018, SPAR, lip=.005), k))
    fine(turned(along(line, ups, lambda: screw(.0032), .090, 0, .0001, .05), k))
    add(turned(box(.052, .060, .050, SPAR, .008, 2).on(np.array((G.wall(5.0, .47, 1, .012), .462, 4.995))), k))
nose = [G.ring(6.14, a, .006) for a in np.linspace(.05, math.pi - .05, 30)]
add(frame_channel(nose, (0, 0, -1), .030, .014, SPAR, lip=.004))

on_panel, flat = on_face(c)
S_ = ((-.262, .045, .150, .150), (.262, .045, .150, .150), (-.112, .138, .062, .062), (.116, .138, .080, .048))
right = [(.135, -.202), (.150, -.214), (.405, -.214), (.408, -.02), (.402, .085), (.362, .150), (.288, .188)]
shape = fillet([(-u, v) for u, v in right] + [(u, v) for u, v in right[::-1]], .012, 3)
holes = [ring(r * .96, -u, v, 20) for u, v, r in flat] + [rect(w * .97, h * .97, 0, -u, v) for u, v, w, h in S_]
add(on_panel(plate(shape, holes, .003, FACE, .0009, .020), 0, 0, -.0035))
add(on_panel(plate(rect(.74, .36, .02, 0, -.03), (), .002, S(PAINT, 0x1b1e20), .0005, .08), 0, 0, -.05))
for u, v, w, h, own in ((0, -.038, .272, .272, flat[:9]), (.2615, -.126, .222, .150, flat[9:15]), (-.2615, -.090, .222, .076, flat[15:])):
    add(on_panel(plate(rect(w, h, .004, n=2), [ring(r * .97, -(a - u), b - v, 18) for a, b, r in own], .0014, BOARD, .0004, .04).move(0, 0, 0), u, v, -.0006))
for u, v, r in flat:
    add(on_panel(rim(r), u, v, .0004))
for i, (u, v, w, h) in enumerate(S_):
    add(on_panel(crt(w, h, .0165, .013) if i < 2 else crt(w, h, .009, .009, keyed=False, rockers=False), u, v, -.0005))
gear = board(.222, .074, None, ())
gear += label('jett', .001, .95).move(.086, .006, .016) + button(.0085, S(PAINT, 0x34383a), .005).move(.086, .0065, .016) + legend('gearplate', 1.05).move(.084, .006, -.024)
gear += plate(rect(.016, .058, .007), (), .002, BLACK, .0007).move(.046, .006, 0) + (sweep(polyline([(0, 0, 0), (0, .052, -.012)], .03), bar(.009, .006, .001), STEEL, up=(1, 0, 0)) + lathe([(.011, -.008), (.016, -.006), (.016, .006), (.011, .008), (0, .008)], S(BAKE, 0xa8aca8), 16, (0, 2)).turn('z', 90).move(0, .058, -.013)).move(.046, .006, .010)
gear += every([lamp('lampgreen', .0052).move(.018 - .015 * i, .006, .020 if i == 1 else .008) for i in range(3)]) + fixed('epu', .0165).move(-.040, .006, .010) + bat(20).move(-.080, .006, .012) + bat(-20).move(-.098, .006, .012) + knob(.0095, .012, spin=30).move(-.088, .006, -.018) + legend('s_brake', .95).move(-.088, .006, .030) + legend('s_hook', .8).move(-.036, .006, -.024) + legend('up', .9).move(.030, .006, .030) + legend('dn', .9).move(.030, .006, -.030)
add(on_panel(gear, -.2615, -.170, -.002))
for u, v, kind in ((-.388, .10, 'k'), (-.388, .06, 'k'), (-.388, .02, 't'), (.388, .10, 'k'), (.388, .06, 't'), (.388, .02, 'g'), (-.388, -.028, 'l'), (.388, -.028, 'a'), (.392, -.09, 'r'), (-.392, -.09, 't'), (.392, -.150, 'k')):
    add(on_panel(PICK[kind](int(abs(u) * 300 + abs(v) * 900)), u, v, -.0005))
for u, v in ((-.394, .078), (.394, .078), (-.392, -.200), (.392, -.200), (-.288, .172), (.288, .172), (-.148, -.200), (.148, -.200), (-.146, .10), (.146, .10), (-.146, -.02), (.146, -.02), (-.355, .150), (.355, .150)):
    add(on_panel(screw(.0044, True), u, v, -.0005))
for key, u, v, k in (('brow_l', -.262, .154, 1.), ('brow_f', .240, .154, 1.), ('brow_e', .285, .154, 1.), ('tail_a', .335, .154, .8)):
    add(on_panel(label(key, .003, k), u, v, -.0005))
ufc = box(.092, .030, .086, S(BAKE, 0x2b2e30), .004, 2) + keys('ufckeys', 4, 4, .066, .058, .005).move(0, .030, -.007) + every([knob(.0062, .010).move(x, .030, .033) for x in (-.030, .030)]) + legend('s_arm', .8).move(0, .0303, .034)
add(on_panel(ufc, .000, .143, .0))

lip = [(.440, .470, 5.100), (.436, .565, 5.096), (.418, .645, 5.090), (.378, .705, 5.086), (.312, .745, 5.085), (.22, .765, 5.085), (.11, .770, 5.085), (0, .771, 5.085)]
lip += [(-x, y, z) for x, y, z in lip[-2::-1]]
front = [F.ring(FRONT + .02, a, .004) for a in np.linspace(EDGE, math.pi - EDGE, 44)]
add(shroud(lip, front, nu=48, nv=7, sag=.07))
add(hud_body(.186, 5.120, 5.460, .745, .858))
for x, key in ((-.068, 'stripes'), (0, 'stripes'), (.068, 'stripes')):
    add((box(.056, .016, .018, LOOP, .003, 2) + label(key, .0006, 1.22).scale(1, 1, 1).on((0, .008, .0092), (0, 0, 1), (0, 1, 0))).turn('y', 180).move(x, .774, 5.100))
for x, key, k in ((-.128, 'aoa_l', 1.15), (.128, 'ready_l', 1.1)):
    add((box(.026, .046, .030, BLACK, .003, 2) + label(key, .001, k).on((0, .023, -.0155), (0, 0, -1), (0, 1, 0))).move(x, .765, 5.180))

up_, long_ = slope(5.075, -.20, 5.050, .345)
add(up_(plate(rect(.176, long_, .004), (), .004, GUNSHIP, .001, .06), 0, .5, 0))
for k in (1, -1):
    add(turned(upright(fillet([(5.022, .350), (5.034, -.21), (5.30, -.30), (5.30, .350)], [.010, .03, 0, 0], 4), .003, GUNSHIP, .001, .08).move(.0885, 0, 0), k))
at = .985
for d, title, rows in ((.150, 'h_ahcp', (('gtttkt', 's_ahcp'), ('ttt', 's_onoff3'))), (.110, 'h_nav', (('bbbbbb', 's_nav'), ('kttk', 's_lights4'))), (.095, 'h_ils', (('krk', 's_trim'),)), (.110, 'h_cmsp', (('tttbr', 's_cmsp'), ('bbbbb', None)))):
    add(up_(board(.168, d - .001, title, rows), 0, at - d / long_ / 2, .004))
    at -= d / long_

wide = lambda z: F.wall(z, TOP, 1, .034)
half_ = lambda z: SPLIT
Z0, Z1 = 3.82, 4.885
for k in (1, -1):
    add(turned(console(INNER, wide, Z0, Z1, TOP, FLOOR + .02, WALLS, GUNSHIP), k))
    fine(turned(row(lambda: rivet(.0024), (INNER - .0025, TOP - .012, Z0 + .02), (INNER - .0025, TOP - .012, Z1 - .02), .032, (-1, 0, 0)), k))
    fine(turned(row(lambda: rivet(.0024), (INNER - .0025, TOP - .16, Z0 + .02), (INNER - .0025, TOP - .16, Z1 - .02), .040, (-1, 0, 0)), k))
    mid, l = slope(Z1 - .002, TOP + .004, 5.016, .356)
    a, b = INNER - .012, F.wall(4.95, .30, 1, .034)
    add(turned(mid(plate(rect(b - a, l, .004), (), .005, GUNSHIP, .001, .04), (a + b) / 2, .5, 0), k))
    add(turned(upright([(Z1 - .002, TOP), (5.014, .352), (5.04, .24), (5.04, FLOOR), (Z1 - .002, FLOOR)], .003, GUNSHIP, .001, .08).move(INNER - .014, 0, 0), k))
    fine(turned(every([mid(screw(.0042, True), x, t) for x in (a + .010, b - .012) for t in (.07, .93)]), k))
    if k > 0:
        add(mid(board(.130, l * .82, 'h_emer', (('ggtt', 's_emer'), ('tkkt', 's_onoff3'))), .336, .5), mid(board(.118, l * .82, None, (('tttk', 's_lights4'), ('gtbt', 's_anti'))), .466, .5))
    else:
        add(turned(mid(lights('a10lights', 1.75).mirror(), .335, .5), -1), turned(mid(label('canopy', .0012, 1.5).mirror() + every([screw(.0036).move(x, .001, 0) for x in (-.021, .021)]), .462, .66), -1))
        add(turned(mid(box(.050, .018, .020, LOOP, .004, 2).move(0, .012, 0) + cyl(.007, .014, STEEL, 12), .462, .34), -1))

QUAD = .455
add(plate(rect(.126, .270, .0015), (), .006, BOARD, .0009, .05).move(.4725, TOP, 4.748), *(plate(rect(.012, .205, .005), (), .0015, S(PAINT, 0x0c0d0d), .0004).move(QUAD + x, TOP + .006, 4.735) for x in (-.0235, .0235)))
add(legend('h_throttle', 1.2).move(.470, TOP + .006, 4.872), legend('smoke', 1.2).move(.518, TOP + .006, 4.84), *(PICK['tkt'[i]](i).move(.520, TOP + .006, 4.80 - .05 * i) for i in range(3)))
boards(c, INNER, half_, TOP, 4.884, [(.106, 'h_sas', [('ttttb', 's_sas'), ('ggtt', 's_onoff5')]), (.100, 'h_engine', [('tttt', 's_engine'), ('kttk', 's_onoff3')]), (.130, 'h_fuel', [('gtrt', 's_fuel'), ('tttt', 's_engine'), ('ktkt', None)]), (.110, 'h_uhf', [('kkkkkk', 's_uhf'), ('rktb', 's_uhf2')]), (.110, 'h_audio', [('kkkkkk', 's_audio'), ('kkrk', None)]), (.100, 'h_iff', [('rtttr', 's_iff')]), (.100, 'h_ext', [('tktk', 's_ext')]), (.204, 'h_start', [('tgtt', 's_start')])])
boards(c, SPLIT, wide, TOP, 4.612, [(.120, 'h_comm', [('kkkkkk', 's_uhf'), ('rktb', 's_uhf2')]), (.110, 'h_sensor', [('tttt', 's_sensor'), ('kkkk', None)]), (.110, 'h_ecm', [('bbbbbr', 's_ecm'), ('altl', None)]), (.110, 'h_trim', [('KKK', 's_trim')]), (.100, 'h_mission', [('tttttg', 's_mission')]), (.250, 'h_flt', [('tttb', 's_flt')])])
cdu = board(.136, .150, None, ()) + (crt(.058, .046, .006, .005, keyed=False, rockers=False) + plate(rect(.058, .046, 0), (), .001, S(PAINT, 0x101c14), 0)).move(0, .006, .040) + keys('fmskeys', 7, 4, .112, .066, .004).move(0, .006, -.034) + every([frustum(.009, .008, .0035, KNOB).move(x, .006, z) for x in (-.046, .046) for z in (.024, .040, .056)])
boards(c, INNER, half_, TOP, 4.884, [(.150, cdu), (.110, 'h_cmsp', [('tttbr', 's_cmsp'), ('bbbbb', None)]), (.110, 'h_int', [('KKKK', 's_int'), ('kkkt', 's_int2')]), (.100, 'h_tacan', [('KkrK', 's_tacan')]), (.100, 'h_hud', [('ttttkt', 's_hud')]), (.120, 'h_avionics', [('tttttt', 's_avionics'), ('..r..', 's_ins')]), (.244, 'h_test', [('tttt', 's_test')])], -1)
oxy = plate(rect(wide(4.7) - SPLIT - .008, .140, .0015), (), .008, BOARD, .0012) + label('regul', .0012, 2.05).move(0, .008, 0) + every([bat(20 if i else -20).move((.5 - (.18, .5, .82)[i]) * .119, .009, -.030) for i in range(3)])
boards(c, SPLIT, wide, TOP, 4.884, [(.110, 'h_elec', [('ttttt', 's_onoff5'), ('gttg', 's_elec')]), (.140, oxy), (.120, 'h_env', [('KrtK', 's_env'), ('ttt', 's_onoff3')]), (.110, 'h_ice', [('ttt', 's_air')]), (.100, 'h_press', [('Kr', 's_onoff3')]), (.110, 'h_voice', [('tkt', 's_onoff3')]), (.240, 'h_comm', [('kkkkkk', 's_uhf')])], -1)

for k in (1, -1):
    run = lambda y, i=.036, a=4.98, b=3.84, m=11: [(F.wall(z, y, 1, i) * k, y + .004 * math.sin(z * 9), z) for z in np.linspace(a, b, m)]
    add(cable(run(.436), .0068), tube(run(.418), .0046, S(METAL, 0x868b8a), 7, .06), cable(run(.452), .0045, S(PAINT, 0x232627)))
    for z in (4.90, 4.40, 3.98):
        fine(clip(.0068, STEEL).on((F.wall(z, .436, 1, .030) * k, .436, z), (-k, 0, 0), (0, 0, 1)))
    add(turned((box(.060, .030, .080, BLACK, .006, 2) + every([box(.044, .003, .005, S(PAINT, 0x3b4042), .0008).move(0, .030, z) for z in (-.026, -.013, 0, .013, .026)])).on((F.wall(4.52, .40, 1, .040), .400, 4.56), (-1, .25, 0), (0, 0, 1)), k))
    add(turned(lathe([(.016, 0), (.018, .010), (.018, .050), (.014, .058), (0, .058)], S(PAINT, 0x1e2122), 16, (1, 3)).turn('x', 90).move(F.wall(4.2, .42, 1, .062), .415, 4.22) + cyl(.006, .03, STEEL, 10).on((F.wall(4.2, .42, 1, .036), .415, 4.25), (-1, 0, 0)), k))
add((label('limits', .0012, 1.15)).on((F.wall(4.08, .37, 1, .050), .365, 4.10), (-1, .2, 0), (0, 1, 0)), label('compass', .0012, 1.).turn('y', 0).on((-F.wall(4.08, .37, 1, .050), .365, 4.10), (1, .2, 0), (0, 1, 0)))
hose = [(-.500, TOP + .02, 3.98), (-.500, TOP + .07, 4.01), (-.470, TOP + .11, 4.10), (-.400, TOP + .09, 4.20), (-.310, TOP + .03, 4.25), (-.262, .20, 4.28), (-.240, .15, 4.36)]
add(conduit(hose, .0165, 12, .012, S(TRIM, 0x4a5546)), lathe([(.022, 0), (.022, .016), (.019, .020)], S(METAL, 0x8d9291), 16, (1,)).move(-.500, TOP + .006, 3.98))

for k, name in ((1, 'pedal_l'), (-1, 'pedal_r')):
    at = (k * .170, -.035, 5.235)
    add(jet_pedal().turn('x', -18), to=name, pivot=at)
    add(tube([(k * .250, -.035, 5.255), (k * .250, -.18, 5.30), (k * .250, -.40, 5.34)], .012, GREY, 10, .05))
HINGE = (0, -.360, 4.945)
add(centre_stick(.665), to='stick', pivot=HINGE)
add(boot(.075, .024, .085).move(0, FLOOR + .002, HINGE[2]))
add(throttle_pair(.480), to='throttle', pivot=(QUAD, -.160, 4.735))
add(aces2(17, (0, .150, 4.445), 'sides', back=S(CLOTH, 0x86695a), seat_pan=S(CLOTH, 0x4d5145), belts=S(TRIM, 0x7c8478), high=.875, fine=fine))

finish(c, 224)
