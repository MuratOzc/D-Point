"""Cockpit of the F-16C Block 50. Arranged after photographs of an F-16D of the Greek air force and of the General Dynamics demonstrator on Wikimedia Commons."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from kit_usjets import *  # noqa: E402,F403

c = start()
F, G, eye = Body(c.shape['fuselage']), Body(c.shape['glass']), c.eye
add = c.add
fine = lambda *p, to='still': c.add(*p, to=f'{to}+')
turned = lambda p, side: p if side > 0 else p.mirror()
FLOOR, TOP, INNER = -.32, .300, .236
EDGE = .45 * math.pi / 2
FRONT, REAR = 5.10, 2.97

edge = jet_shell(c, F, G, EDGE, FRONT, REAR, 3.40, FLOOR, (4.86, 4.52, 4.18, 3.84, 3.50, 3.16), hooks=(3.62, 4.62), bow=(2.93, -.1, .085), deck=.470, rise=.16, span=(1.2, 6.8))

on_panel, flat = on_face(c)
FACE = S(PAINT, 0x303437)
S_ = ((-.207, -.005, .145, .145), (.207, -.005, .145, .145), (-.135, .135, .062, .062), (.138, .135, .080, .048))
right = [(.110, -.224), (.110, -.196), (.352, -.196), (.355, -.05), (.350, .066), (.296, .140), (.250, .182)]
shape = fillet([(-u, v) for u, v in right] + [(u, v) for u, v in right[::-1]], .010, 3)
holes = [ring(r * .96, -u, v, 20) for u, v, r in flat] + [rect(w * .97, h * .97, 0, -u, v) for u, v, w, h in S_]
add(on_panel(plate(shape, holes, .003, FACE, .0009, .018), 0, 0, -.0035))
add(on_panel(plate(rect(.66, .36, .02, 0, -.03), (), .002, S(PAINT, 0x141617), .0005, .08), 0, 0, -.05))
for i, (u, v, r) in enumerate(flat):
    add(on_panel(rim(r, square=i not in (2, 4)), u, v, -.0005))
for i, (u, v, w, h) in enumerate(S_):
    add(on_panel(crt(w, h, .0165, .013) if i < 2 else crt(w, h, .009, .009, keyed=False, rockers=False), u, v, -.0005))
for k in (1, -1):
    add(on_panel(upright(fillet([(-.222, 0), (-.215, .020), (-.03, .030), (.070, .034), (.070, 0)], [0, .01, .02, .01, 0], 3), .003, FACE, .0009), k * .1125, 0).move(k * .0015, 0, 0))
ufc = box(.112, .034, .104, S(BAKE, 0x2b2e30), .004, 2) + keys('icpkeys', 4, 3, .064, .048, .005).move(.008, .034, -.002) + keys('icptop', 6, 1, .098, .0155, .005, .84).move(0, .034, .038)
for k, q in ((.046, .020), (.046, -.022), (-.046, .020), (-.046, -.022)):
    ufc += lathe([(.0135, -.0045), (.0145, -.003), (.0145, .003), (.0135, .0045)], S(PAINT, 0x9b9f9d), 18, (0, 2)).turn('z', 90).move(k, .032, q)
ufc += bat(20).move(.014, .034, -.040) + bat(-20).move(-.012, .034, -.040) + lamp('lampyellow', .004).move(-.034, .034, -.042) + every([screw(.0030).move(x, .0338, z) for x in (-.050, .050) for z in (-.047, .047)])
add(on_panel(ufc, 0, .1265, .000))
for key, u, v, k in (('brow_l', -.262, .116, 1.0), ('brow_f', .256, .131, 1.05), ('brow_e', .256, .115, 1.05), ('aoa_l', -.092, .134, 1.0)):
    add(on_panel(label(key, .003, k), u, v, -.0005))
for i, (key, kind) in enumerate((('s_master', 'g'), ('s_laser', 't'), ('s_alt', 'b'))):
    v = .038 - .046 * i
    add(on_panel(legend(key, 1.1), -.324, v + .018, -.0005), on_panel(PICK[kind](i), -.324, v - .002, -.0005))
for u, v, kind in ((-.079, -.018, 'k'), (.079, -.018, 'k'), (-.084, -.142, 'r'), (.084, -.142, 'r'), (-.084, -.186, 'k'), (.084, -.186, 't'), (-.079, -.106, 'a'), (.079, -.106, 'l')):
    add(on_panel(PICK[kind](int(abs(u) * 900 + v * 300)), u, v, -.0005))
for u, v in ((-.343, .066), (.343, .066), (-.345, -.187), (.345, -.187), (-.292, .145), (.292, .145), (-.12, -.186), (.12, -.186), (-.205, -.186), (.205, -.186), (-.102, -.215), (.102, -.215), (.290, -.110), (-.290, -.110), (.128, -.106), (-.128, -.106)):
    add(on_panel(screw(.0042, True), u, v, -.0005))
add(on_panel(legend('smoke', .9), -.324, -.166, -.0005), on_panel(legend('tail_f', 1.), .207, .094, -.0005))

lip = [(.384, .420, 4.592), (.374, .56, 4.590), (.356, .655, 4.588), (.324, .727, 4.586), (.268, .776, 4.585), (.195, .800, 4.585), (.10, .807, 4.585), (0, .808, 4.585)]
lip += [(-x, y, z) for x, y, z in lip[-2::-1]]
front = [F.ring(FRONT + .02, a, .004) for a in np.linspace(EDGE, math.pi - EDGE, 40)]
add(shroud(lip, front, nu=44, nv=7))
add(hud_body(.176, 4.615, 4.960, .772, .868))

wide = lambda z: F.wall(z, TOP, 1, .030)
Z0, Z1 = 3.42, 4.375
for k in (1, -1):
    add(turned(console(INNER, wide, Z0, Z1, TOP, FLOOR + .02, SHELL, S(PAINT, 0x596165)), k))
    fine(turned(row(lambda: rivet(.0024), (INNER - .0025, TOP - .012, Z0 + .02), (INNER - .0025, TOP - .012, Z1 - .02), .032, (-1, 0, 0)), k))
    a, b = np.array((0, TOP + .004, Z1 - .002)), np.array((0, .418, 4.566))
    up = unit(np.cross((1, 0, 0), a - b))
    l = np.linalg.norm(b - a)
    xw = F.wall(4.47, .37, 1, .030)
    mid = lambda p, x, t, h=0.: p.on((a + (b - a) * t) * (0, 1, 1) + np.array((x, 0, 0)) + up * h, up, b - a)
    m = (INNER - .012 + xw) / 2
    add(turned(mid(plate(rect(xw - INNER + .012, l, .004), (), .005, BOARD, .001, .04), m, .5), k))
    add(turned(upright([(Z1 - .002, TOP), (4.566, .414), (4.60, .30), (4.60, FLOOR), (Z1 - .002, FLOOR)], .003, S(PAINT, 0x596165), .001, .08).move(INNER - .014, 0, 0), k))
    if k > 0:
        L_ = lambda p, x, t: add(mid(p, x, t, .005))
        L_(label('jett', .001, .95), .322, .80); L_(button(.0085, S(PAINT, 0x34383a), .005), .322, .80)
        L_(plate(rect(.018, .070, .008), (), .002, BLACK, .0007), .250, .66); L_(sweep(polyline([(0, 0, 0), (0, .050, .018)], .03), bar(.009, .006, .001), STEEL, up=(1, 0, 0)) + lathe([(.012, -.008), (.017, -.006), (.017, .006), (.012, .008), (0, .008)], S(BAKE, 0x9c2a20), 16, (0, 2)).turn('z', 90).move(0, .058, .021), .250, .60)
        for i in range(3):
            L_(lamp('lampgreen', .0052), .282 + .015 * (i - 1), .92 if i == 1 else .82)
        L_(legend('gearplate', 1.), .286, .70); L_(legend('s_anti', 1.08), .284, .40); L_(legend('wheels', .95), .326, .56); L_(lamp('lampred', .0048), .290, .56)
        for i in range(4):
            L_(PICK['tgtb'[i]](i), .322 - .0255 * i, .28)
        L_(legend('s_onoff3', 1.0), .284, .13)
        add(turned(every([mid(screw(.0040), x, t, .005) for x in (INNER - .003, xw - .010) for t in (.06, .94)]), k))
    else:
        R_ = lambda p, x, t: add(turned(mid(p.mirror(), x, t, .005), -1))
        R_(lights('f16lights', 1.22), .294, .64); R_(fixed('epu', .0165), .250, .22); R_(fixed('quant', .0165), .292, .22); R_(fixed('cabin', .0165), .334, .22)
        add(turned(every([mid(screw(.0040), x, t, .005) for x in (INNER - .003, xw - .010) for t in (.06, .94)]), k))

slot = .345
front_w = wide(4.2) - INNER - .004
add(plate(rect(front_w, .262, .0015), (), .006, BOARD, .0009, .05).move(INNER + .004 + front_w / 2, TOP, 4.243), plate(rect(.016, .200, .006), (), .0015, S(PAINT, 0x0c0d0d), .0004).move(slot, TOP + .006, 4.215))
add(legend('h_throttle', 1.25).move(INNER + .042, TOP + .006, 4.360))
for i, (q, s_) in enumerate((('K', 's_alt'), ('g', 's_arm'), ('K', 's_hook'), ('t', 's_brake'), ('r', 's_laser'))):
    add(legend(s_, 1.15).move(INNER + .036, TOP + .006, 4.342 - .047 * i), PICK[q](i).move(INNER + .036, TOP + .006, 4.322 - .047 * i))
fine(*(screw(.0040).move(x, TOP + .006, z) for x in (INNER + .012, .375) for z in (4.366, 4.120)))
boards(c, INNER, wide, TOP, 4.112, [
    (.088, 'h_flt', [('tttb', 's_flt')]), (.098, 'h_trim', [('KKK', 's_trim')]), (.090, 'h_fuel', [('gtrt', 's_fuel')]), (.090, 'h_ext', [('tktk', 's_ext')]), (.120, 'h_start', [('tgtt', 's_start'), ('altl', None)]), (.098, 'h_audio', [('kkkkkk', 's_audio')]), (.090, 'h_ecm', [('bbbbbr', 's_ecm')])])
add(plate(rect(wide(4.2) - INNER - .004, .224, .0015), (), .006, BOARD, .0009, .05).move(-(wide(4.2) + INNER) / 2, TOP, 4.262))
STICK = (-.350, TOP + .004, 4.205)
add(every([screw(.0042).move(-x, TOP + .006, z) for x in (INNER + .012, wide(4.2) - .014) for z in (4.165, 4.355)]))
add(legend('h_sensor', 1.2).move(-(INNER + .070), TOP + .006, 4.358), legend('s_sensor', 1.1).move(-(INNER + .070), TOP + .006, 4.340), *(PICK['tttt'[i]](i).move(-(INNER + .030 + .0265 * i), TOP + .006, 4.318) for i in range(4)))
boards(c, INNER, wide, TOP, 4.150, [
    (.110, 'h_hud', [('ttttkt', 's_hud'), ('tktk', None)]), (.104, 'h_int', [('KKKK', 's_int'), ('kkkt', 's_int2')]), (.090, 'h_air', [('Krt', 's_air')]), (.104, 'h_avionics', [('tttttt', 's_avionics'), ('..r..', 's_ins')]), (.102, 'h_uhf', [('kkkkkk', 's_uhf'), ('rktb', 's_uhf2')])], -1)
add((plate(rect(.150, .118, .004), (), .008, BOARD, .0014) + label('regul', .0012, 1.9).move(0, .008, 0) + every([bat(20 if i else -20).move((.5 - (.18, .5, .82)[i]) * .110, .009, -.028) for i in range(3)])).move(-(INNER + .080), TOP, 3.560))

for k in (1, -1):
    run = lambda y, i=.034, a=4.40, b=3.10, m=9: [(F.wall(z, y, 1, i) * k, y + .004 * math.sin(z * 9), z) for z in np.linspace(a, b, m)]
    add(cable(run(.372), .0062), tube(run(.390), .0042, S(METAL, 0x868b8a), 7, .06))
    for z in (4.34, 4.02, 3.68):
        fine(clip(.0062, STEEL).on((F.wall(z, .372, 1, .028) * k, .372, z), (-k, 0, 0), (0, 0, 1)))
w = F.wall(3.93, .385, 1, .040)
handle = plate(rect(.062, .046, .006), (), .004, S(METAL, 0x9a9f9f), .001) + box(.030, .016, .026, S(METAL, 0x9a9f9f), .004, 2).move(0, .004, 0) + sweep(spline([(0, .018, .0), (0, .026, -.03), (0, .026, -.105)], .02), bar(.014, .009, .002), S(METAL, 0x9a9f9f), up=(0, 1, 0)) + box(.017, .013, .060, BLACK, .004, 2).move(0, .0195, -.085) + label('lift', .0008, .9).move(.018, .004, .002)
add(handle.on((-w, .400, 4.02), (1, .15, 0), (0, 0, 1)))
add((box(.045, .020, .040, S(METAL, 0x9a9f9f), .004, 2) + tube([(0, .015, 0), (0, .050, .01), (0, .060, -.02)], .011, S(METAL, 0xa2a6a5), 12, .02) + lathe([(.020, 0), (.022, .010), (.022, .050), (.018, .056), (0, .057)], S(METAL, 0xb2b6b5), 16, (0, 3)).turn('x', -80).move(0, .066, -.01)).on((-F.wall(3.70, .37, 1, .036), .375, 3.70), (1, .3, 0), (0, 0, 1)))
add((label('canopy', .0012, 1.2) + every([screw(.0032).move(x, .001, 0) for x in (-.0165, .0165)])).on((F.wall(4.05, .385, 1, .038), .385, 4.06), (-1, .15, 0), (0, 1, 0)), (label('limits', .0012, 1.05)).on((F.wall(3.74, .375, 1, .038), .372, 3.76), (-1, .15, 0), (0, 1, 0)))
hose = [(-.300, TOP + .02, 3.52), (-.300, TOP + .07, 3.55), (-.268, TOP + .10, 3.66), (-.236, TOP + .06, 3.80), (-.222, .24, 3.90), (-.205, .20, 3.98)]
add(conduit(hose, .0165, 12, .012, HOSE), lathe([(.022, 0), (.022, .016), (.019, .020)], S(METAL, 0x8d9291), 16, (1,)).move(-.300, TOP + .004, 3.52))
for k in (1, -1):
    add(turned((box(.030, .022, .050, BLACK, .006, 2) + cap(lathe([(.012, 0), (.012, .006), (.010, .008)], S(PAINT, 0x3b4042), 14), .010, .007, 'lens', 14, .002).turn('x', 90).move(0, .011, .024)).on((F.wall(3.62, .40, 1, .040), .402, 3.52), (-1, .3, 0), (0, -.4, 1)), k))

for k, name in ((1, 'pedal_l'), (-1, 'pedal_r')):
    at = (k * .135, -.045, 4.905)
    add(jet_pedal().turn('x', -20), to=name, pivot=at)
    add(tube([(k * .235, -.045, 4.925), (k * .235, -.16, 4.99), (k * .235, -.30, 5.04)], .012, GREY, 10, .05))
add(box(.150, .30, .14, S(PAINT, 0x3c4144), .010, 2).move(0, FLOOR, 4.75), box(.090, .075, .060, PLASTIC, .006, 2).on((0, .345, 4.590), (0, .2, -1), (0, 1, 0)))
add(side_stick(), to='stick', pivot=STICK)
add(throttle_f16(.480), to='throttle', pivot=(slot, -.115, 4.215))
add(aces2(24, (0, .185, 4.045), 'centre', high=.885, fine=fine))

finish(c, 224)
