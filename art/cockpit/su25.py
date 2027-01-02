"""Cockpit of the Su-25SM. Arranged after a photograph of the instrument panel of a Su-25 on Wikimedia Commons; screens and head-up display as in the modernised aircraft."""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from kit import *  # noqa: E402,F403
from kit_rujets import *  # noqa: E402,F403

c = start()
add = c.add
HULL, WALL, PANEL, FRAME = S(PAINT, 0x617d83), S(PAINT, 0x5a7478), S(PAINT, 0x69848b), S(PAINT, 0x708a90)
TOP, FLOOR, INNER = .215, -.24, .262
j = Jet(c, 3.13, 4.92, [(3.1, .455, .89), (3.3, .455, .88), (3.6, .455, .85), (3.8, .462, .80), (4, .468, .722), (4.14, .468, .67), (4.3, .466, .622), (4.5, .455, .588), (4.7, .435, .565), (4.92, .40, .545)], FLOOR, TOP, INNER, HULL, WALL, PANEL, FRAME)
F, G, on, fine = j.F, j.G, j.on, j.fine

j.shell((3.88, 4.18))


def leant(a):
    q = G.ring(4.14, a, .008)
    for _ in range(16):
        q = G.ring(4.14 + .46 * (q[1] - .66), a, .008)
    return q


bow, face = [leant(a) for a in np.linspace(.06, math.pi - .06, 44)], unit((0, .46, -1))
add(frame_channel(bow, face, .050, .030, FRAME, lip=.006))
fine(along(bow, face, lambda: rivet(.0030, FRAME), .100, .014, .0002, .03), along(bow, face, lambda: rivet(.0030, FRAME), .100, -.014, .0002, .05))
roof = grid(lambda u, v: G.ring(3.17 + .45 * v, u * math.pi, .014), 28, 4, WALL)
add(roof if newell(roof.v[list(roof.f[len(roof.f) // 2])])[1] < 0 else P(roof.v, [q[::-1] for q in roof.f], [q[::-1] for q in roof.uv], roof.mat))
j.bow(3.625, 0, .050, .026, step=.16, n=28)
j.arch(3.165, S(PAINT, 0x55666a))
j.sill(3.50, 4.52)
hood = j.hood(4.520, .718, .640, .385, .030)
j.foot(4.94, 5.30)
for k in (1, -1):
    post = [np.array((k * x, G.at(z)['y'] + (G.at(z)['t'] - .010) * (1 - (x / G.at(z)['w']) ** G.at(z)['n']) ** (1 / G.at(z)['n']), z)) for z, x in zip(np.linspace(4.42, 5.26, 14), np.linspace(.14, .2, 14))]
    up = [unit(c.eye - q) for q in post]
    add(frame_channel(post, up, .034, .022, FRAME, lip=.005))
    fine(along(post, up, lambda: rivet(.0028, FRAME), .045, .008, .0002, .03))
    for z in (3.45, 3.95, 4.32):
        q = j.rim(z)
        add(turned((box(.028, .010, .066, FRAME, .003) + box(.013, .020, .028, STEEL, .003).move(0, .008, 0)).move(q[0] - .030, q[1], q[2]), k))
    i = 7 if k > 0 else len(bow) - 8
    at, d = bow[i], unit(bow[i + 1] - bow[i - 1])
    add(grab(.105, .032, .0065, INK).map(basis(at, face, d)))
    wire = [q + np.array(face) * .004 - unit(q - np.array((0, .4, q[2]))) * .032 for q in (bow[1:16] if k > 0 else bow[-2:-17:-1])]
    add(cable(wire, .0040, S(TRIM, 0x33383a)))
top = G.at(4.25)['y'] + G.at(4.25)['t']
m = basis((0, top - .056, 4.235), unit((0, -.42, -1)), (0, 1, 0))
add((plate(rect(.190, .078, .014), (), .030, INK, .005, seg=2) + plain(plate(rect(.168, .058, .008), (), .001, S(METAL, 0xdfe5e8), .0002)).move(0, .0298, 0) + every([screw(.0036).move(x, .030, z) for x in (-.088, .088) for z in (-.026, .026)])).map(m))
add(box(.060, .035, .10, FRAME, .005, 2).move(0, top - .034, 4.275))

dials = [(np.array(d['p']), d['r']) for d in c.shape['dials']]
flat = [(-(p - j.o)[0], float((p - j.o) @ j.ahead), r) for p, r in dials]
half = [(.345, .166), (.388, .110), (.420, .020), (.428, -.110), (.428, -.236), (.312, -.236), (.294, -.172), (.128, -.172), (.106, -.268)]
line = half + [(-a, b) for a, b in half[::-1]]
rad = [.02, .06, .03, .02, .012, .03, .045, .045, .03]
line = fillet(line, rad + rad[::-1], 4)
SCREENS = ((.23, .07, .155, .155, 5, True), (.178, -.094, .1, .1, 4, False), (.31, -.088, .078, .078, 0, False))
holes = [ring(r * .97, -u, v, 20) for u, v, r in flat] + [rect(w, h, .002, -u, v) for u, v, w, h, *_ in SCREENS]
add(on(plate([(-a, b) for a, b in line], holes, .003, PANEL, .0010, .034), 0, 0, -.0035))
add(on(plate(rect(.80, .32, .03, 0, .01), (), .002, S(PAINT, 0x24292b), .0005, .06), 0, 0, -.055))
for u, v, r in flat:
    add(on(bezel(r, BLACK, True, 24), u, v, -.0005))
    if r > .045:
        add(on(round_knob(.0050, .009), u + r * .88, v - r * .88, .003), on(lamp('lampred', .0040), u - r * .90, v - r * .90, .003))
for u, v, w, h, n, side in SCREENS:
    add(on(screen_frame(w, h, n, side, .016 if w > .15 else .012, knobs=w > .15), u, v))
for key, u, v, w, h in (('temp1', -.385, .035, .032, .112), ('toptape', .380, .030, .032, .112), ('gear', -.137, -.089, .052, .052), ('ekran', .374, -.190, .054, .048)):
    add(on(flat_print(key, 1.0), u, v), on(screen_frame(w, h, 0, depth=.007, knobs=False), u, v))
add(on(label('kurs'), -.066, -.186), on(button(.0060, S(PAINT, 0xc9c8bd)), -.066, -.206), on(label('dalni'), -.064, -.228), on(pin(20, YELLOW), -.064, -.246))
for i in range(2):
    add(on(guard(), .024 + .030 * i, -.196))
add(on(label('ognet', size=1.05), .042, -.226), on(pin(0), .020, -.246), on(round_knob(.0070, .011), .062, -.248))
add(on(label('peregruz', size=1.05), -.372, -.150), on(label('avshassi', size=1.0), -.370, -.222))
for i, t in enumerate(('gromk', 'yarkost')):
    add(on(round_knob(.0118, .014), -.396 + .044 * i, -.182), on(label(t, size=.95), -.396 + .044 * i, -.205))
for i in range(4):
    add(on(push(w=.016, d=.0105, s=S(BAKE, 0xb9b8a9) if i in (1, 2) else None), .096 + .023 * i, .156))
for i in range(6):
    add(on(push('lampyellow', w=.013, d=.009, s=S(PAINT, 0xb47a28) if i == 3 else None), .366 + .0215 * (i % 2), -.052 - .017 * (i // 2)))
for u, v in ((-.270, .150), (-.090, .146), (.122, .144), (-.270, -.040), (-.182, -.040), (-.270, -.142), (-.182, -.142), (.118, -.040), (.118, -.140), (.338, .146), (-.096, -.160), (.100, -.160), (-.086, -.254), (.086, -.254), (.262, -.152), (.330, -.226), (-.330, -.226), (.244, -.030), (-.404, -.120), (.416, -.120)):
    add(on(screw(.0040, True), u, v, -.0005))
add(on(tube([(0, 0, 0), (0, .030, 0), (.004, .042, 0)], .0050, STEEL, 9, .012) + box(.015, .013, .056, RED, .004, 2).move(.006, .040, -.012), -.408, -.150))
for k in (1, -1):
    add(cable([(k * .30, .35, 4.48), (k * .24, .315, 4.50), (k * .15, .335, 4.49), (k * .06, .31, 4.48)], .009), cable([(k * .31, .335, 4.49), (k * .22, .29, 4.51), (k * .12, .315, 4.50)], .0055, S(TRIM, 0x6f4a22)))

H = np.array((0, .92 - .10, 4.62))
add((hud_body(.19, front=.080, long=.27) + hud_arms(.18, .20)).move(*H))
add(box(.120, .05, .050, INK, .010, 3).move(0, H[1] - .142, 4.585))
add(conduit([(-.085, H[1] - .035, 4.66), (-.140, H[1] - .040, 4.675), (-.180, H[1] - .090, 4.71), (-.186, H[1] - .160, 4.76)], .014, 12, .014, S(TRIM, 0x4a4b47)))
box_ = unit_box(.088, .054, .034, [(pointer_knob(.0125, 24, False), .018, .004), (pin(), -.012, .008), (pin(-18), -.030, .008), (label('sprut', size=1.0), .012, -.018)])
add(box_.on((.165, hood(.27, .10)[1] + .006, 4.560), unit((0, .35, -1)), (0, 1, 0)))

j.slant(1, small_gauge('gidro2', .025).move(.050, 0, .010) + small_gauge('kabina', .025).move(-.012, 0, .010) + lever(.050, S(PAINT, 0x3a3f41), .013).turn('x', 20).move(-.066, 0, -.014) + label('shassi').move(-.060, 0, -.044) + label('vypusk').move(.045, 0, -.038) + lamp('lampgreen').move(-.058, 0, .044) + lamp('lampred').move(-.080, 0, .040), .345, 4.420, 4.290, .052)
j.slant(-1, small_gauge('kislorod', .025).move(.030, 0, .010) + small_gauge('volt', .022).move(-.032, 0, .010) + label('kislorodn').move(.030, 0, -.038) + pointer_knob(.011, 40, False).move(.076, 0, -.004) + label('kondic').move(-.040, 0, -.034), .345, 4.420, 4.290, .052)
for (y0, z0), (y1, z1) in zip([(.285, 4.385), (.15, 4.45), (-.10, 4.56)], [(.15, 4.45), (-.10, 4.56), (FLOOR, 4.56)]):
    a, b = np.array((0, y0, z0)), np.array((0, y1, z1))
    add(plate(rect(.190, np.linalg.norm(b - a), .001), (), .003, PANEL, .0008, .03).on((a + b) / 2, unit(np.cross((1, 0, 0), a - b)), a - b))
for k in (1, -1):
    add(cheek([(4.385, .285), (4.45, .15), (4.56, -.10), (4.56, FLOOR), (4.72, FLOOR), (4.72, .285)], .003, PANEL, dice=.05).move(k * .0945, 0, 0))
add(unit_box(.116, .086, .010, [(push(s=S(BAKE, 0xb9b8a9)), .030, .020), (push(), .010, .020), (push(), -.010, .020), (push('lampred'), -.030, .020), (label('laser', size=1.1), 0, .0), (guard(), .026, -.022), (guard(), -.0, -.022), (pin(), -.026, -.020)]).map(basis((0, .218, 4.4125), unit((0, .47, -1)), (0, 1, 0))))

j.consoles(3.24, 4.290)
L, R = j.left, j.right
MID = .394
L(plate(rect(.118, .270, .008), (rect(.016, .210, .006, .024, 0), rect(.016, .210, .006, -.024, 0)), .006, INK, .0015, .05), .444, 4.120)
L(plate(rect(.095, .245, .006), (), .002, S(PAINT, 0x0d0e0e), .0004), .444, 4.120, -.012)
L(label('rud', size=1.2).turn('y', 90), .5085, 4.120, .001)
L(unit_box(.108, .110, .008, [(pointer_knob(.0140, 30, False), .026, .020), (label('zakrylki', size=1.05), .022, .044), (pin(), -.026, .026), (label('tormoz', size=1.0), -.024, .044), (guard(), .026, -.022), (guard(True), .000, -.022), (label('parashut', size=1.0), .012, -.046), (pin(-18, YELLOW), -.032, -.022)]), .327, 4.225)
L(unit_box(.108, .100, .008, [(button(.0085, S(PAINT, 0x2f6b3c)), .026, .018), (button(.0085, S(PAINT, 0x2f6b3c)), -.016, .018), (label('zapusk', size=1.15), .002, .039), (label('lev'), .026, -.003), (label('prav'), -.016, -.003), (pointer_knob(.0115, -30, False), .012, -.028), (pin(), -.030, -.028)]), .327, 4.112)
L(unit_box(.108, .058, .008, [(label('trim', size=1.2), .020, .016), (pin(0), .032, -.008), (pin(0), .008, -.008), (push('lampgreen'), -.026, -.006)]), .327, 4.026)
L(unit_box(.238, .100, .012, [(flat_print('chastota', 1.30), .062, .024), (label('svyaz', size=1.25), .062, -.002), (round_knob(.0110, .014), .092, -.028), (round_knob(.0110, .014), .060, -.028), (round_knob(.0110, .014), .028, -.028), (pointer_knob(.016, 45), -.034, .008), (label('kanal'), -.034, -.032), (round_knob(.0130, .015), -.086, .018), (label('gromk'), -.086, -.006), (pin(), -.078, -.028), (pin(-20), -.098, -.028)]), MID, 3.925)
L(unit_box(.238, .096, .010, [(pointer_knob(.0145, 60, False), .086, .012), (label('bomby', size=1.1), .086, -.016), (pointer_knob(.0145, 0, False), .036, .012), (label('nrs', size=1.05), .036, -.016), (guard(), -.010, .010), (label('pushka', size=1.0), -.012, -.018), (guard(True), -.042, .010), (push('lampgreen', w=.018, d=.012), -.076, .022), (push('lampred', w=.018, d=.012), -.100, .022), (push(w=.018, d=.012), -.076, .0), (push(w=.018, d=.012), -.100, .0), (label('sprut', size=1.1), -.086, -.026)]), MID, 3.816)
L(breakers('azs', size=1.92), MID, 3.735); L(breakers('azs2', size=1.92), MID, 3.680)
L(lid(.225, .140, HULL), MID, 3.572); L(lid(.225, .140, HULL), MID, 3.420)
R(unit_box(.244, .160, .004, [], S(PAINT, 0x3a5a62)), MID, 4.200)
R(keyfield('cifry', 3, 5, 1.42), .334, 4.200, .004); R(keyfield('punkty', 3, 5, 1.42), .453, 4.200, .004)
R(unit_box(.244, .060, .010, [(push('lampgreen', w=.022, d=.014, s=S(BAKE, 0xb9b8a9) if i % 3 == 0 else None), .098 - .0355 * i, .008) for i in range(5)] + [(pointer_knob(.0115, -20, False), -.098, .004), (label('sau', size=1.15), .060, -.018), (label('radar', size=1.0), -.040, -.018)]), MID, 4.082)
R(unit_box(.120, .100, .010, [(plate(ring(.030, n=8), (), .004, INK, .001) + small_gauge('trimmer', .019).move(0, .004, 0), .026, .012), (pointer_knob(.012, 20, False), -.032, .022), (label('kurs', size=1.05), .022, -.034), (label('pvd', size=.95), -.030, -.002), (pin(), -.042, -.026), (pin(-20), -.020, -.026)]), .332, 3.992)
R(unit_box(.120, .100, .010, [(flat_print('chastota', 1.2), 0, .028), (push('lampred'), .034, .004), (push(), .012, .004), (push('lampgreen'), -.010, .004), (round_knob(.0100, .014), -.038, .002), (label('ltc', size=1.1), .016, -.018), (pin(), .036, -.034), (pin(-20), .014, -.034), (guard(), -.030, -.028)]), .456, 3.992)
R(keyfield('tablo', 3, 4, 1.30), .324, 3.900); R(unit_box(.142, .076, .010, [(star_knob(.018, BLUE, .012, 5), .038, .0), (label('kislorodn', size=1.1), .010, .026), (pointer_knob(.012, 70, False), -.018, -.008), (pin(), -.048, .010), (label('kondic', size=.92), -.040, -.026)]), .448, 3.902)
R(breakers('azs2', size=1.92), MID, 3.822); R(breakers('azs', size=1.92), MID, 3.767)
R(lid(.225, .150, HULL), MID, 3.650); R(lid(.225, .150, HULL), MID, 3.485); R(label('bort25', size=1.4), .360, 3.562)
R(plug(), .300, 3.560)
add(conduit([(-.300, TOP + .010, 3.560), (-.300, TOP + .055, 3.575), (-.290, TOP + .085, 3.64), (-.258, TOP + .03, 3.74), (-.240, TOP - .05, 3.80)], .013, 11, .012, S(TRIM, 0x33352f)))

for k in (1, -1):
    with edges(.6):
        line_ = lambda dy, r, s, cloth=False: (cable if cloth else tube)([(F.wall(z, j.rim(z)[1] - dy, 1, .032) * k, j.rim(z)[1] - dy + .003 * math.sin(z * 11), z) for z in np.linspace(4.36, 3.20, 11)], r, s)
        add(line_(.050, .0060, STEEL), line_(.066, .0050, S(TRIM, 0x3c4a37), True), line_(.080, .0042, S(METAL, 0x86795c)))
wallbox = lambda k, z, dy, w, h, parts, s=HULL: j.on_wall(unit_box(w, h, .022, parts, s), z, TOP + dy, k, .036, .40)
wallbox(-1, 4.170, .070, .180, .090, [(pin(16 if i % 3 else -16, S(PAINT, 0x4f93bd), 1.05), .070 - .0200 * i, .016) for i in range(8)] + [(label('azs', size=1.32), 0, -.016)])
wallbox(-1, 3.965, .075, .180, .096, [(pointer_knob(.0135, 30, False), .062, .012), (pointer_knob(.0135, -60, False), .020, .012), (label('ltc', size=1.1), .040, -.024), (button(.0075, ALU), -.012, -.016), (button(.0075, ALU), -.034, -.016), (guard(), -.056, .006), (guard(True), -.076, .006)], INK)
wallbox(-1, 3.765, .080, .165, .092, [(guard(), .060, .012), (guard(), .036, .012), (label('ognet', size=1.0), .048, -.024), (small_gauge('volt', .017), -.006, .0), (small_gauge('volt', .017), -.048, .0)])
wallbox(1, 4.170, .070, .170, .090, [(pin(16, S(PAINT, 0x4f93bd), 1.05), .062 - .025 * i, .016) for i in range(6)] + [(label('azs2', size=1.25), 0, -.016)])
wallbox(1, 3.965, .075, .180, .094, [(label('fary', size=1.1), .066, .026), (pin(), .066, .004), (label('ano', size=1.1), .036, .026), (pin(-18), .036, .004), (pointer_knob(.0135, 40, False), -.008, .002), (label('podsvet'), -.008, -.030), (round_knob(.0095, .012), -.050, .004), (round_knob(.0095, .012), -.074, .004)], INK)
wallbox(1, 3.765, .080, .160, .092, [(small_gauge('kislorod', .022), .044, .0), (label('stremya'), -.024, .024), (pin(), -.024, .0), (label('fonar'), -.024, -.026), (push('lampred'), -.062, .010)])
q = j.rim(4.02)
add((box(.018, .022, .086, RED, .005, 2) + flat_print('sbros', .95).turn('y', 90).move(0, .0225, 0)).on((-(q[0] - .070), q[1] - .006, 4.035), unit((.75, 1, 0)), unit((0, .10, 1))))
add(tube([(-(q[0] - .070), q[1] - .004, 3.992), (-(q[0] - .085), q[1] - .065, 3.93), (-(q[0] - .11), TOP + .055, 3.87), (-.34, TOP + .014, 3.81)], .0042, S(PAINT, 0x9c5b34), 7, .02))
for k in (1, -1):
    q = j.rim(4.42)
    add(dome_lamp(.019).on((k * (q[0] - .055), q[1] + .012, 4.405), unit((-k * .7, -.25, -.55))), box(.020, .028, .028, FRAME, .004).on((k * (q[0] - .038), q[1] + .012, 4.425), (-k, 0, 0)))
L(flat_print('predel', 1.2), .400, 3.572, .0025)

HINGE = (0, -.190, 4.340)
add(stick_su(.625, S(PAINT, 0x6f97a3), S(PAINT, 0x6f97a3)), to='stick', pivot=HINGE)
add(bellows(.105, .040, .200).move(0, FLOOR + .002, HINGE[2]))
add(twin_throttle(.160, gap=.048), to='throttle', pivot=(.444, TOP - .055, 4.120))
for k, name in ((1, 'pedal_l'), (-1, 'pedal_r')):
    at = (k * .188, .170, 4.665)
    add(pedal_su(), to=name, pivot=at)
    add(tube([(k * .095, .159, 4.675), (k * .29, .159, 4.675)], .012, STEEL, 12, smooth=False), box(.10, .008, .40, S(PAINT, 0x4c5658), .002).move(k * .188, FLOOR + .002, 4.46))

SEAT = np.array((0, .150, 3.830))
add(k36().move(*SEAT), rails(1.05).move(0, FLOOR + .25, 3.575))
for k in (1, -1):
    path = [np.array((k * .30, y, 3.172)) for y in np.linspace(.40, .98, 9)]
    add(sweep(path, [(-.020, 0), (-.012, .001), (-.010, .020), (.010, .020), (.012, .001), (.020, 0)], S(PAINT, 0x55666a), up=(0, 0, 1), worn=(1, 2, 3)))
    add(cable([(k * .33, TOP, 3.30), (k * .35, .45, 3.24), (k * .345, .72, 3.20), (k * .24, .95, 3.20)], .007), cable([(k * .36, TOP, 3.28), (k * .375, .42, 3.22), (k * .36, .70, 3.20)], .005, S(TRIM, 0x6f4a22)))
arch_ = [G.ring(3.19, a, .055) + np.array((0, 0, -.016)) for a in np.linspace(.15, math.pi - .15, 24)]
add(tube(arch_, .009, STEEL, 9, .05))
add(switch_box(.15, .11, .05, S(PAINT, 0x3b4649)).on((.150, .90, 3.170), (0, 0, 1), (0, 1, 0)), switch_box(.12, .13, .06, S(PAINT, 0x4c5b5f)).on((-.165, .88, 3.170), (0, 0, 1), (0, 1, 0)))

finish(c, 224)
