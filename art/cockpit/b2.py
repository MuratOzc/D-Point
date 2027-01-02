"""Flight deck of the B-2A. Arranged after the one free photograph of it on Wikimedia Commons (White House, 2006); what that does not show follows the seat ACES II and the boards of the other American jets."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from kit_usjets import *  # noqa: E402,F403

c = start()
eye, roof = c.eye, c.shape['roof']
add = c.add
fine = lambda *p, to='still': c.add(*p, to=f'{to}+')
turned = lambda p, side: p if side > 0 else p.mirror()
EX = eye[0]
FLOOR, TOP, INNER, WALL, SIDE_Y = .08, .560, .985, 1.390, .800
AFT, FRONT = 4.98, 7.62
DECKWALL, LINING, SPAR = S(PAINT, 0x565d61), S(PAINT, 0x6b7377), S(PAINT, 0x2b2f31)

RX, RZ, RY = np.array(roof['x']), np.array(roof['z']), np.array(roof['y'])


def sky(x, z):
    """Height of the skin."""
    x = min(abs(x), RX[-1] - 1e-6)
    z = min(max(z, RZ[0]), RZ[-1] - 1e-6)
    i, j = int((x - RX[0]) / .1), int((z - RZ[0]) / .1)
    i, j = min(i, len(RX) - 2), min(j, len(RZ) - 2)
    a, b = (x - RX[i]) / (RX[i + 1] - RX[i]), (z - RZ[j]) / (RZ[j + 1] - RZ[j])
    return float((RY[j][i] * (1 - a) + RY[j][i + 1] * a) * (1 - b) + (RY[j + 1][i] * (1 - a) + RY[j + 1][i + 1] * a) * b)


def inward(x, z, e=.06):
    return unit((sky(x + e, z) - sky(x - e, z), -2 * e, sky(x, z + e) - sky(x, z - e)))


def under(x, z, d):
    return np.array((x, sky(x, z), z)) + inward(x, z) * d


def grow(p, k):
    m = np.mean(p, 0)
    return [tuple(np.array(q) + unit(np.array(q) - m) * k) for q in p]


panes = [fillet(p, .055, 4) for p in roof['panes']]
holes = [grow(p, .006) for p in panes]
holes += [[(-x, z) for x, z in p][::-1] for p in holes]
skin = plate([(-2.36, AFT - .02), (2.36, AFT - .02), (2.36, 8.74), (-2.36, 8.74)], holes, .002, LINING, 0, .16)
low = skin.v[:, 1] < .001
skin.v = np.array([under(x, z, .052 if q else .046) for (x, _, z), q in zip(skin.v, low)])
add(skin.project())
c.shade(skin)
for p in panes:
    ring_ = [np.array(q) for q in polyline([(*q, 0) for q in p] + [(*p[0], 0)], .15)]
    path = [under(q[0], q[1], .066) for q in ring_[:-1]]
    ups = [inward(q[0], q[1]) for q in ring_[:-1]]
    sec = [(-.030, -.020), (-.030, -.004), (-.026, .000), (.016, .000), (.020, -.004), (.020, -.052), (.012, -.052), (.012, -.020)]
    for k in (1, -1):
        add(turned(sweep(path, sec, SPAR, up=ups, closed=True, worn=(1, 3)), k))
        fine(turned(along(path, ups, lambda: screw(.0040), .150, -.004, .0002, .03), k))
beam = [under(0, z, .058) for z in np.linspace(8.40, 7.30, 16)]
add(sweep(beam, bar(.060, .050, .006), SPAR, up=[inward(0, z) for z in np.linspace(8.40, 7.30, 16)], worn=EDGES))
rib = [(-.026, -.004), (-.018, .002), (-.014, .034), (.014, .034), (.018, .002), (.026, -.004)]
for z in (5.92, 5.44):
    xs = np.linspace(-2.2, 2.2, 32)
    if z > 5.7:
        xs = np.linspace(-.62, .62, 14)
    add(sweep([under(x, z, .054) for x in xs], rib, LINING, up=[inward(x, z) for x in xs], worn=(1, 2, 3)))
for x, z in ((.62, 5.92), (1.18, 5.44)):
    zs = np.linspace(z, AFT, 10)
    for k in (1, -1):
        add(turned(sweep([under(x, z, .054) for z in zs], rib, LINING, up=[inward(x, z) for z in zs], worn=(1, 2, 3)), k))
for k in (1, -1):
    pipe = [under(k * .36, z, .072) for z in np.linspace(6.16, AFT, 10)]
    add(cable(pipe, .0085, None, 7, .1), cable([q + np.array((k * .022, .004, 0)) for q in pipe], .0055, S(PAINT, 0x8a8f8d), 6, .1))
o_ = under(0, 6.02, .060)
over = box(.40, .026, .22, S(PAINT, 0x2c3032), .004, 2) + board(.190, .205, 'h_int', [('KKKK', 's_int'), ('kkkt', 's_int2'), ('tttt', None)]).move(.098, .026, 0) + board(.190, .205, 'h_ext', [('tktk', 's_ext'), ('tttt', 's_lights4'), ('gg', 's_onoff3')]).move(-.098, .026, 0)
add(over.on(o_, inward(0, 6.02), (0, .3, 1)))
for k in (1, -1):
    add(turned((lathe([(.030, 0), (.030, .010), (.024, .016)], BLACK, 20, (1,)) + cap(P(), .024, .013, 'lens', 20, .004)).on(under(.62, 5.68, .06), inward(.62, 5.68)), k))

add(plate([(-1.46, AFT - .02), (1.46, AFT - .02), (1.46, FRONT), (-1.46, FRONT)], (), .003, S(PAINT, 0x34393b), .001, .16).move(0, FLOOR - .003, 0))
for k in (1, -1):
    side = grid(lambda u, v: (WALL + .03 * math.sin(math.pi * v), SIDE_Y - (SIDE_Y - FLOOR + .02) * v, 7.30 + (AFT - 7.30) * u), 18, 6, DECKWALL)
    side += grid(lambda u, v: (lambda z: (WALL + (2.10 - WALL) * (1 - v), SIDE_Y + (max(SIDE_Y - .03, min(1.5, sky(2.10, z) - .045)) - SIDE_Y) * (1 - v) ** 1.6, z))(7.42 + (AFT - 7.42) * u), 18, 7, MATT)
    for z in (6.95, 6.35, 5.75, 5.25):
        path = [np.array((WALL + .03 * math.sin(math.pi * v), SIDE_Y - (SIDE_Y - FLOOR) * v, z)) for v in np.linspace(0, 1, 6)]
        side += sweep(path, [(-.018, 0), (-.011, .001), (-.009, .016), (.009, .016), (.011, .001), (.018, 0)], DECKWALL, up=(-1, 0, 0), worn=(1, 2, 3))
    side += sweep(polyline([(WALL - .002, SIDE_Y, AFT), (WALL - .002, SIDE_Y, 7.20)], .20), [(-.014, -.030), (-.014, .002), (-.010, .008), (.020, .008), (.030, .0), (.030, -.030)], SPAR, up=(0, 1, 0), worn=(1, 2))
    add(turned(side, k))
    add(turned(cable([(WALL - .012, .700 + .008 * math.sin(z * 7), z) for z in np.linspace(7.0, AFT + .04, 12)], .008, None, 6, .2), k), turned(tube([(WALL - .010, .670, z) for z in np.linspace(7.0, AFT + .04, 8)], .006, S(METAL, 0x868b8a), 6, .4), k))
    add(turned(quilt(lambda u, v: ((WALL + .03 * math.sin(math.pi * (.14 + .3 * v)) - .004, .690 - .09 * v - .02, 6.86 - 1.8 * u), (-1, 0, 0)), 30, 4, S(CLOTH, 0x5b6163), 10, 1, .010), k))
back_ = lambda u, v: ((2 * u - 1) * 2.2, FLOOR + (sky((2 * u - 1) * 2.2, AFT) - .03 - FLOOR) * v, AFT)
add(grid(back_, 26, 8, S(PAINT, 0x6b7377)))
DOOR = np.array((0, FLOOR + .02, AFT + .004))
add(plate(rect(.62, 1.50, .06, 0, .76), (), .010, S(PAINT, 0x4a5053), .003, .08).on(DOOR, (0, 0, 1), (0, 1, 0)), sweep([np.array((x, y + FLOOR + .02, AFT + .008)) for x, y in rect(.68, 1.56, .08, 0, .77)], [(-.018, 0), (-.012, .014), (.012, .014), (.018, 0)], SPAR, up=(0, 0, 1), closed=True, worn=(0, 1, 2)))
add(grab(.16, .05, .009, STEEL).turn('x', -90).on((-.22, .95, AFT + .014), (0, 0, 1), (0, 1, 0)), label('danger', .001, 1.6).on((.06, 1.30, AFT + .0145), (0, 0, 1), (0, 1, 0)))
for k in (1, -1):
    for i, (x, y, w, h, d) in enumerate(((.62, .12, .42, .30, .24), (1.10, .12, .46, .30, .26), (.62, .46, .42, .22, .20), (1.10, .46, .46, .26, .22), (.62, .72, .42, .34, .10), (1.10, .76, .46, .30, .12), (.60, 1.10, .36, .26, .08), (1.04, 1.10, .40, .24, .09))):
        q = box(w - .02, d, h - .02, S(PAINT, (0x555c60, 0x646c70, 0x4a5054)[i % 3]), .006)
        if i > 3:
            q += every([every([screw(.0040).move((a - 2.5) * .056, d, (b - 1) * .062) for a in (.5, 2.5, 4.5)]) for b in (0, 2)]) + legend(('fuselims', 'h_elec')[i % 2], 1.6).move(0, d, h / 2 - .022)
        else:
            q += every([sweep([(0, 0, -.045), (0, .030, -.040), (0, .030, .040), (0, 0, .045)], bar(.009, .006, .001), STEEL, up=(1, 0, 0)).turn('y', 90).move(x_, d, 0) for x_ in (-w * .28, w * .28)]) + legend(('h_comm', 'h_mission', 'h_ecm', 'h_nav')[i], 1.6).move(0, d, h / 2 - .035)
        add(turned(q.on((k * x, y + h / 2, AFT + .002), (0, 0, 1), (0, 1, 0)), 1))
    add(tube([(k * .87, FLOOR, AFT + .13), (k * .87, .70, AFT + .13), (k * .85, 1.40, AFT + .06)], .014, SPAR, 10, .10))

Y0 = -.20
c.shade(grid(lambda u, v: (-2.4 + 4.8 * u, Y0, 4.8 + 4.1 * v), 12, 12, LINING), *(grid(lambda u, v: (k * 2.36, Y0 + (sky(2.36, 4.9 + 3.9 * v) - Y0) * u, 4.9 + 3.9 * v), 4, 12, LINING) for k in (1, -1)))
c.shade(*(grid(lambda u, v: (-2.4 + 4.8 * u, Y0 + (sky(-2.4 + 4.8 * u, z) - Y0) * v, z), 16, 4, LINING) for z in (4.92, 8.74)))

on_panel, flat = on_face(c)
MATE = 2 * EX
S_ = [((i - 1.5) * .222 + m, .060, .172, .172) for m in (0, MATE) for i in range(4)]
FACE = S(PAINT, 0x3a4043)
for m, dice in ((0, .055), (MATE, .30)):
    own = [f for f in flat if abs(f[0] - m) < .4]
    add(on_panel(plate(rect(.900, .386, .006, -m, -.012), [ring(r * .96, -u, v, 18 if m == 0 else 12) for u, v, r in own] + [rect(w * .97, h * .97, 0, -u, v) for u, v, w, h in S_ if abs(u - m) < .45], .003, FACE, .0009, dice), 0, 0, -.0035))
    for u, v in ((-.436, .172), (.436, .172), (-.436, -.194), (.436, -.194), (-.436, -.05), (.436, -.05), (-.15, -.194), (.15, -.194), (0, -.054), (-.222, -.054), (.222, -.054)):
        if not m:
            add(on_panel(screw(.0044, True), u + m, v, -.0005))
    for i, (u, kind) in enumerate(((-.340, 'k'), (.340, 'k'), (-.390, 't'), (.390, 't'), (-.420, 'l'), (.420, 'a'))):
        if not m:
            add(on_panel(PICK[kind](i), u + m, -.112, -.0005))
for u, v, r in flat:
    add(on_panel(rim(r, n=14) if u < 1 else rim(r, square=False, n=10), u, v, .0))
for u, v, w, h in S_:
    add(on_panel(crt(w, h, .0165, .014, n=5 if u < 1 else 3, rockers=u < 1, keyed=u < 1), u, v, -.0005))
add(on_panel(plate(rect(2.80, .36, .02, -EX, -.030), (), .002, S(PAINT, 0x141617), .0005, .12), 0, 0, -.055))
mid_ = plate(rect(.336, .386, .004), (), .008, BOARD, .0016, .04)
mid_ += (keys('ufckeys', 4, 4, .098, .098, .005)).move(-.096, .008, .108) + label('b2lights', .0015, 2.6).move(.078, .008, .124) + legend('h_bay', 1.8).move(-.090, .008, .036) + legend('s_bay', 1.35).move(-.090, .008, .018)
mid_ += every([PICK['ggtty'[i]](i).move(-.041 - .0245 * i, .008, -.006) for i in range(5)])
mid_ += legend('gearplate', 1.6).move(.080, .008, .052) + plate(rect(.020, .088, .009), (), .002, BLACK, .0007).move(.110, .008, -.010) + (sweep(polyline([(0, 0, 0), (0, .056, .014)], .03), bar(.010, .007, .001), STEEL, up=(1, 0, 0)) + lathe([(.014, -.010), (.020, -.008), (.020, .008), (.014, .010), (0, .010)], S(BAKE, 0xa8aca8), 18, (0, 2)).turn('z', 90).move(0, .064, .016)).move(.110, .008, .008)
mid_ += every([lamp('lampgreen', .0058).move(.052 + .018 * a, .008, .012 - .018 * b) for a, b in ((0, 0), (-1, 1), (1, 1))]) + legend('up', 1.2).move(.136, .008, .030) + legend('dn', 1.2).move(.136, .008, -.050)
mid_ += (board(.158, .098, 'h_sweep', [('tkt', 's_onoff3'), ('kk', None)])).move(-.084, .006, -.110) + (board(.158, .098, 'h_hyd', [('tttt', 's_engine'), ('llll', None)])).move(.084, .006, -.110)
add(on_panel(mid_, EX, -.012, -.004))
for k in (1, -1):
    m = 0 if k > 0 else MATE
    x = -.5885 * k
    q = plate(rect(.270, .386, .004), (), .006, FACE, .0012, .05) + (plate(rect(.128, .100, .004), (), .007, BOARD, .0012) + label('regul', .0012, 2.).move(0, .007, 0) + every([bat(20 if i else -20).move((.5 - (.18, .5, .82)[i]) * .116, .008, -.029) for i in range(3 if k > 0 else 0)])).move(-.052 * k, .005, .118)
    q += board(.128, .110, 'h_comm', [('kkkk', 's_uhf2'), ('rttr', None)] if k > 0 else [('kk', 's_uhf2')]).move(-.052 * k, .004, -.002) + board(.128, .090, 'h_audio', [('kkkkkk', 's_audio')] if k > 0 else []).move(-.052 * k, .004, -.116) + fixed('cabin', .023).move(.062 * k, .006, .110)
    if k > 0:
        q += fixed('quant', .023).move(.062 * k, .006, .044) + every([screw(.0044, True).move(a * .125, .006, b * .182) for a in (-1, 1) for b in (-1, 1)])
    add(on_panel(q, x + m, -.012, -.0055))

LIP = 1.050
lip = [(1.405, .700, 6.862), (1.400, .860, 6.856), (1.375, .970, 6.848), (1.310, 1.030, 6.842), (1.21, LIP, 6.840), (.90, LIP + .004, 6.838), (.45, LIP + .005, 6.836), (0, LIP + .005, 6.835)]
lip += [(-x, y, z) for x, y, z in lip[-2::-1]]
front = [(1.46, .760, 7.10), (1.44, .800, 7.12), (1.36, None, 6.98), (1.27, None, 7.12), (1.16, None, 7.40), (1., None, 7.69), (.80, None, 7.95), (.55, None, 8.19), (.30, None, 8.35), (.05, None, 8.41), (0, None, 8.42)]
front = [(x, sky(x, z) - .075 if y is None else y, z) for x, y, z in front]
front += [(-x, y, z) for x, y, z in front[-2::-1]]
add(shroud(lip, front, nu=56, nv=6))
for k in (1, -1):
    add(turned(box(.050, .070, .060, S(BAKE, 0x2b2e30), .008, 2).move(.205, LIP - .008, 6.96) + label('ready_l', .001, 1.5).on((.205, LIP + .030, 6.9292), (0, 0, -1), (0, 1, 0)), k))
add(box(.120, .040, .070, S(BAKE, 0x2b2e30), .008, 2).move(0, LIP - .008, 6.90), label('brow_l', .001, 1.7).on((.022, LIP + .013, 6.8644), (0, 0, -1), (0, 1, 0)), label('brow_f', .001, 1.4).on((-.034, LIP + .013, 6.8644), (0, 0, -1), (0, 1, 0)))

CW, C0, C1 = .240, 5.62, 6.62
add(plate(rect(2 * CW, C1 - C0, .004, 0, (C0 + C1) / 2), (), .003, SHELL, .001, .06).move(0, TOP - .003, 0))
for k in (1, -1):
    add(turned(upright([(C0, FLOOR), (C0, TOP), (C1, TOP), (6.79, .660), (6.86, .55), (6.86, FLOOR)], .003, S(PAINT, 0x4a5155), .001, .08).move(CW - .003, 0, 0), k))
    add(turned(sweep(polyline([(CW, TOP, C0), (CW, TOP, C1)], .05), [(-.004, -.020), (-.004, .006), (0, .0085), (.004, .006), (.004, -.020)], S(PAINT, 0x4a5155), up=(0, 1, 0), worn=(1, 2)), k))
add(plate(rect(2 * CW, TOP - FLOOR, .004, 0, (TOP + FLOOR) / 2), (), .003, S(PAINT, 0x4a5155), .001, .08).on((0, 0, C0), (0, 0, -1), (0, 1, 0)))
rise, l = slope(C1, TOP, 6.785, .655)
add(rise(plate(rect(2 * CW, l, .002), (), .003, SHELL, .001, .06), 0, .5, 0))
cdu = lambda: board(.150, l - .012, None, ()) + (crt(.076, .054, .007, .006, keyed=False, rockers=False) + plate(rect(.076, .054, 0), (), .001, S(PAINT, 0x101c14), 0)).move(0, .006, .052) + keys('fmskeys', 7, 4, .124, .074, .004).move(0, .006, -.038) + every([frustum(.010, .009, .0035, KNOB).move(x, .006, z) for x in (-.056, .056) for z in (.034, .052, .070)])
for k in (1, -1):
    add(rise(cdu(), .152 * k, .5, .003))
add(rise(board(.146, l - .012, 'h_mission', [('tttttg', 's_mission'), ('KkrK', 's_tacan'), ('bbbbb', None)]), 0, .5, .003))
QZ = 6.43
add(plate(rect(.236, .300, .0015), (), .006, BOARD, .0009, .06).move(0, TOP, QZ + .035), *(plate(rect(.011, .220, .005), (), .0015, S(PAINT, 0x0c0d0d), .0004).move((i - 1.5) * .047, TOP + .006, QZ) for i in range(4)))
add(legend('h_throttle', 1.6).move(0, TOP + .006, QZ + .170), *(legend('s_throt', 1.).turn('y', 90).move(x, TOP + .006, QZ) for x in (.106, -.106)))
for k in (1, -1):
    z = C1
    for d, title, rows in ((.150, 'h_engine', (('tttt', 's_engine'), ('gggg', 's_start'))), (.150, 'h_elec', (('tttt', 's_elec'), ('ttttt', 's_onoff5')))) if k > 0 else ((.150, 'h_fuel', (('gtrt', 's_fuel'), ('kttk', 's_engine'))), (.150, 'h_ecm', (('bbbbbr', 's_ecm'), ('ll', None)))):
        add(board(.116, d - .001, title, rows).move(k * .178, TOP, z - d / 2))
        z -= d
for x, z, title, rows in ((.119, 6.245, 'h_uhf', (('kkkkkk', 's_uhf'), ('rktb', 's_uhf2'))), (-.119, 6.245, 'h_iff', (('rtttr', 's_iff'), ('bbbbb', None))), (.119, 6.110, 'h_cmsp', (('tttbr', 's_cmsp'), ('kk', None))), (-.119, 6.110, 'h_env', (('KrtK', 's_env'), ('ttt', 's_onoff3'))), (.119, 5.975, 'h_test', ()), (-.119, 5.975, 'h_avionics', ())):
    add(board(.234, .133, title, rows).move(x, TOP, z))
add(plate(rect(.150, .215, .010), (), .022, S(PAINT, 0xd8b21c), .003, seg=2).turn('y', 8).move(-.095, TOP + .001, 5.780), plate(rect(.142, .205, .004), (), .018, S(CLOTH, 0xdedbd0), .001).turn('y', 8).move(-.098, TOP + .0025, 5.780), legend('tail_b', 1.9).turn('y', 188).move(-.095, TOP + .0232, 5.80), *(lathe([(.0060, -.009), (.0060, .009)], STEEL, 8).turn('x', 90).turn('y', 8).move(-.028 - .004 * i, TOP + .022, 5.72 + .055 * i) for i in range(3)))

wide = lambda z: WALL - .006
Z0, Z1 = 5.56, 6.62
for k in (1, -1):
    add(turned(console(INNER, wide, Z0, Z1, TOP, FLOOR, SHELL, S(PAINT, 0x4a5155), 2.2), k))
    up_, l2 = slope(Z1, TOP, 6.785, .655)
    add(turned(up_(plate(rect(wide(0) - INNER, l2, .002), (), .003, SHELL, .001, .06), (wide(0) + INNER) / 2, .5, 0), k), turned(upright([(Z1, FLOOR), (Z1, TOP), (6.785, .655), (6.86, .55), (6.86, FLOOR)], .003, S(PAINT, 0x4a5155), .001, .1).move(INNER, 0, 0), k))
half_ = lambda z: 1.186
M_ = [(.116, 'h_int', [('KKKK', 's_int'), ('kkkt', 's_int2')]), (.110, 'h_nav', [('bbbbbb', 's_nav'), ('kttk', None)]), (.116, 'h_uhf', [('kkkkkk', 's_uhf')]), (.110, 'h_tacan', [('KkrK', 's_tacan')]), (.150, 'h_ext', [('tktk', 's_ext')]), (.200, 'h_test', [])]
N_ = [(.110, 'h_sensor', [('tttt', 's_sensor'), ('gt', None)]), (.116, 'h_iff', [('rtttr', 's_iff'), ('bbbbb', None)]), (.110, 'h_air', [('Krt', 's_air')]), (.116, 'h_hud', [('ttttkt', 's_hud')]), (.150, 'h_ice', [('ttt', 's_onoff3')]), (.200, 'h_voice', [])]
for k in (1, -1):
    if k > 0:
        boards(c, INNER, half_, TOP, Z1 - .002, M_, k)
        boards(c, 1.182, wide, TOP, Z1 - .002, N_, k)
    else:
        boards(c, INNER, wide, TOP, Z1 - .002, [(.200, 'h_int', [('kKKk', 's_int')]), (.200, 'h_uhf', [('kr', 's_uhf')]), (.300, 'h_nav', [])], k)
    q = board(.190, l2 - .010, 'h_flt', [('tttb', 's_flt'), ('KKK', 's_trim')] if k > 0 else [('KK', 's_trim')])
    r = board(.190, l2 - .010, 'h_emer', [('ggtt', 's_emer')] if k > 0 else [('gt', 's_emer')])
    add(turned(up_(q if k > 0 else q.mirror(), 1.083, .5, .003), k), turned(up_(r if k > 0 else r.mirror(), 1.284, .5, .003), k))
hose = [(1.31, TOP + .03, 5.70), (1.30, TOP + .09, 5.72), (1.24, TOP + .13, 5.80), (1.10, TOP + .10, 5.90), (.98, TOP + .02, 5.95), (.90, .52, 6.00), (.86, .47, 6.06)]
add(conduit(hose, .0165, 11, .020, HOSE), lathe([(.022, 0), (.022, .02), (.019, .024)], S(METAL, 0x8d9291), 16, (1,)).move(1.31, TOP + .006, 5.70))

for k, name in ((1, 'pedal_l'), (-1, 'pedal_r')):
    at = (EX + k * .155, .400, 7.140)
    add(jet_pedal().turn('x', -18), to=name, pivot=at)
    add(tube([(EX + k * .235, .400, 7.16), (EX + k * .235, .24, 7.22), (EX + k * .235, .08, 7.26)], .012, GREY, 10, .06))
for x, name in ((EX, 'stick'), (-EX, 'stick_r')):
    add(centre_stick(.575), to=name, pivot=(x, .140, 6.700))
    add(boot(.075, .024, .085).move(x, FLOOR + .002, 6.700))
add(throttle_pair(.480, 4), to='throttle', pivot=(0, TOP - .405, QZ))
for x in (EX, -EX):
    seat = aces2(15, (x, .455, 6.190), 'sides', back=S(CLOTH, 0x55594c), seat_pan=S(CLOTH, 0x3f433a), belts=S(TRIM, 0x7c8478), high=.850, fine=fine if x > 0 else (lambda *a: None), near=x > 0, cells=((14, 12), (14, 10), (14, 10)), webbing=.026)
    add(seat, box(.34, .165, .42, S(PAINT, 0x3b4144), .010, 2).move(x, FLOOR, 6.38))
    k = 1 if x > 0 else -1
    for e in (1, -1):
        add(upright(fillet([(-.10, -.02), (.05, -.02), (-.06, .50), (-.21, .50)], .02, 3), .004, S(PAINT, 0x596066), .001).move(x + e * .2365, .66, 6.00), legend('pilot' if x > 0 else 'copilot', 2.4 if x > 0 else 1.9).on((x + e * .2392, .90, 5.945), (e, 0, 0), unit((0, .05, e * 1.)) if 0 else (0, .97, -.22)))

finish(c, 224, .30)
