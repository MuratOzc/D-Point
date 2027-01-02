"""Cockpit of the Su-27. Arranged after photographs of a Su-27P on Wikimedia Commons (category Cockpit of Sukhoi Su-27)."""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from kit import *  # noqa: E402,F403
from kit_rujets import *  # noqa: E402,F403

AHEAD = 1.5
c = start()
for q in c.shape['fuselage'] + c.shape['glass']:
    q['z'] -= AHEAD
for p in [c.shape['panel']['o']] + [d['p'] for d in c.shape['dials']]:
    p[2] -= AHEAD
c.eye[2] -= AHEAD
add = c.add
HULL, WALL, PANEL, FRAME = S(PAINT, 0x67858c), S(PAINT, 0x5a7a7d), S(PAINT, 0x6b878d), S(PAINT, 0x86a0ab)
SKY = S(PAINT, 0x3f8099)
TOP, FLOOR, INNER = .440, -.02, .300
j = Jet(c, 5.06, 7.24, [(5.05, .48, .986), (5.4, .466, .972), (5.7, .453, .956), (6.2, .434, .923), (6.7, .420, .861), (7.2, .406, .770), (7.3, .402, .750)], FLOOR, TOP, INNER, HULL, WALL, PANEL, FRAME)
F, G, on, fine = j.F, j.G, j.on, j.fine

j.shell((5.30, 5.68, 6.06, 6.42), (.52,))
bow, face = j.bow(6.64, .15, .046, .028)
j.bow(5.47, 0, .070, .030)
j.sill(5.07, 6.60)
hood = j.hood(6.675, .980, .655, .425, .040)
foot = []
for z in np.linspace(6.66, 7.93, 26):
    a = next((a for a in np.linspace(.0, 1.5, 300) if F.ring(z, a)[0] <= G.wall(z, max(F.ring(z, a)[1], G.at(z)['y']))), .6)
    foot.append(F.ring(z, a) + np.array((-.004, .004, 0)))
for k in (1, -1):
    add(turned(sweep(foot, [(-.016, -.004), (-.014, .003), (.012, .003), (.016, -.006)], FRAME, up=(-.45, .9, 0), worn=(1,)), k))
for k in (1, -1):
    for z in (5.45, 5.95, 6.38):
        q = j.rim(z)
        add(turned((box(.030, .010, .070, FRAME, .003) + box(.014, .020, .030, STEEL, .003).move(0, .008, 0)).move(q[0] - .044, q[1], q[2]), k))
    i = 7 if k > 0 else len(bow) - 8
    at, d = bow[i], unit(bow[i + 1] - bow[i - 1])
    add(grab(.115, .034, .0065, INK).map(basis(at, face, d)))
    mirror = plate(rect(.112, .044, .010), (), .012, INK, .003, seg=2) + plain(plate(rect(.102, .035, .007), (), .001, S(METAL, 0xdfe5e8), .0002)).move(0, .0118, 0)
    i = 18 if k > 0 else len(bow) - 19
    at, d = bow[i], unit(bow[i + 1] - bow[i - 1])
    add(mirror.map(basis(at + np.array(face) * .010 + np.array((-k * .010, -.018, 0)), unit((-k * .18, -.10, -1)), (0, 1, 0))))
    wire = [q + np.array(face) * .004 - unit(q - np.array((0, .5, q[2]))) * .031 for q in (bow[1:17] if k > 0 else bow[-2:-18:-1])]
    add(cable(wire, .0042, S(TRIM, 0x3c4a37)))

dials = [(np.array(d['p']), d['r']) for d in c.shape['dials']]
flat = [(-(p - j.o)[0], float((p - j.o) @ j.ahead), r) for p, r in dials]
half = [(.0, .176), (.372, .176), (.424, .120), (.452, .030), (.470, -.120), (.470, -.262), (.345, -.262), (.325, -.190), (.130, -.190), (.108, -.300), (0, -.300)]
line = half[1:-1] + [(-a, b) for a, b in half[-2:0:-1]]
rad = [.02, .06, .03, .02, .012, .03, .05, .05, .03]
line = fillet(line, rad + rad[::-1], 4)
SCREENS = ((.238, .075, .17, .17, 5, True), (.187, -.108, .108, .108, 4, False), (.330, -.105, .085, .085, 0, False))
holes = [ring(r * .97, -u, v, 20) for u, v, r in flat] + [rect(w, h, .002, -u, v) for u, v, w, h, *_ in SCREENS]
add(on(plate([(-a, b) for a, b in line], holes, .003, PANEL, .0010, .034), 0, 0, -.0035))
add(on(plate(rect(.88, .36, .03, 0, .01), (), .002, S(PAINT, 0x24292b), .0005, .06), 0, 0, -.055))
for u, v, r in flat:
    big = r > .045
    add(on(bezel(r, BLACK, True, 24), u, v, -.0005))
    if big:
        add(on(round_knob(.0052, .009), u + r * .88, v - r * .88, .003), on(lamp('lampred', .0042), u - r * .90, v - r * .90, .003))
for u, v, w, h, n, side in SCREENS:
    add(on(screen_frame(w, h, n, side, .017 if w > .15 else .012, knobs=w > .15), u, v))
add(on(flat_print('temp1', .96), -.418, .055), on(flat_print('gear', 1.02), -.152, -.094), on(flat_print('toptape', 1.0), .418, .010))
for u, v, h in ((-.418, .055, .112), (.418, .010, .116)):
    add(*(on(screen_frame(.032, h, 0, depth=.007, knobs=False), u, v) for _ in (0,)))
add(on(screen_frame(.052, .052, 0, depth=.007, knobs=False), -.152, -.094))
for i, t in enumerate(('kurs', 'dalni')):
    add(on(label(t), -.062, -.206 - .040 * i))
add(on(pin(20, YELLOW), -.062, -.224), on(pin(-20, YELLOW), -.075, -.262), on(pin(20, YELLOW), -.049, -.262))
for i in range(4):
    add(on(drum(), .028 + .0215 * i, -.216))
add(on(label('trim'), .058, -.247), on(pin(0), .040, -.268), on(round_knob(.0075, .011), .076, -.270))
add(on(label('parashut'), -.405, -.158), on(push('lampyellow'), -.422, -.176), on(push('lampgreen'), -.392, -.176))
for i, t in enumerate(('gromk', 'yarkost', 'sektor')):
    add(on(round_knob(.0125, .014), -.444 + .038 * i, -.213), on(label(t, size=.98), -.444 + .038 * i, -.236))
add(on(flat_print('ekran', 1.0), .412, -.205), on(screen_frame(.054, .048, 0, depth=.008, knobs=False), .412, -.205))
add(on(flat_print('peregruz', 1.1), .416, -.080), on(push(), .400, -.104), on(push(), .420, -.104), on(push(), .440, -.104), on(push(), .400, -.122), on(push(), .420, -.122), on(push(), .440, -.122))
for i in range(4):
    add(on(push(w=.017, d=.011, s=S(BAKE, 0xb9b8a9) if i in (1, 2) else None), .098 + .0245 * i, .164))
for u, v in ((-.440, -.150), (.455, -.150), (-.300, .160), (-.105, .150), (.115, .150), (-.300, -.045), (-.205, -.045), (-.300, -.160), (-.205, -.160), (.115, -.045), (.115, -.150), (.355, .165), (-.100, -.180), (.105, -.180), (-.09, -.285), (.09, -.285), (.280, -.165), (.345, -.250), (.46, -.250), (-.46, -.250), (.375, -.040), (-.115, .050), (.010, .030)):
    add(on(screw(.0042, True), u, v, -.0005))
add(on(tube([(0, 0, 0), (0, .030, 0), (.004, .044, 0)], .0050, STEEL, 9, .012) + box(.016, .013, .060, RED, .004, 2).move(.006, .042, -.012) + flat_print('avshassi', .92).turn('y', 90).move(.006, .055, -.012), -.402, .142))
for k in (1, -1):
    add(cable([(k * .33, .60, 6.70), (k * .26, .56, 6.72), (k * .16, .58, 6.71), (k * .06, .55, 6.70)], .010), cable([(k * .34, .585, 6.71), (k * .24, .535, 6.73), (k * .12, .56, 6.72)], .006, S(TRIM, 0x6f4a22)))
arm = plate(fillet([(-.10, -.030), (.10, -.030), (.10, .034), (.02, .030), (-.10, .005)], .006, 3), (), .004, INK, .0011)

H = np.array((0, 1.17 - .105, 6.86))
add((hud_body(.20) + hud_arms(.19, .21)).move(*H))
add(box(.135, .058, .060, INK, .010, 3).move(0, H[1] - .150, 6.815))
add(conduit([(.085, H[1] - .030, 6.90), (.150, H[1] - .032, 6.915), (.205, H[1] - .085, 6.96), (.215, H[1] - .170, 7.02)], .016, 12, .014, S(TRIM, 0x4a4b47)))
cam = box(.052, .060, .070, INK, .006, 2) + lathe([(.017, 0), (.017, .012), (.014, .014), (.013, .008), (0, .008)], INK, 18, (1,)).on((0, .032, .035), (0, 0, 1))
add(cam.move(.150, hood(.38, .30)[1] - .010, 6.90))

for k in (1, -1):
    y0, z0, y1, z1 = TOP + .004, 6.492, .585, 6.618
    pts = [np.array(q) for q in ((INNER + .004, y0, z0), (F.wall(z0, y0, 1, .028), y0, z0), (F.wall(z1, y1, 1, .040), y1, z1), (INNER + .062, y1, z1))]
    up = unit(np.cross(pts[1] - pts[0], pts[3] - pts[0]))
    up = up if up[2] < 0 else -up
    m = basis(sum(pts) / 4, up, (0, 1, 0))
    inv = np.linalg.inv(m)
    p = plate(fillet([tuple((inv @ np.array((*q, 1)))[[0, 2]]) for q in pts], .012, 4), (), .003, PANEL, .001, .03)
    if k > 0:
        p += small_gauge('gidro2', .026).move(.070, .003, .008) + small_gauge('kabina', .026).move(.002, .003, .008) + lever(.050, S(PAINT, 0x3a3f41), .013).turn('x', 20).move(-.066, .003, -.020) + label('shassi').move(-.066, .003, -.052) + lamp('lampgreen').move(-.054, .003, .040) + lamp('lampred').move(-.078, .003, .040)
    else:
        p += (small_gauge('kislorod', .026).move(.062, .003, .008) + small_gauge('volt', .023).move(-.002, .003, .008) + label('kislorodn').move(.062, .003, -.040) + pointer_knob(.012, 40, False).move(-.062, .003, .010) + label('kondic').move(-.060, .003, -.036))
    p += every([screw(.0042, True).move(x, .003, z) for x, z in ((.105, .055), (.105, -.060), (-.100, .058), (-.112, -.060), (.030, -.062))])
    mir = np.diag((-1, 1, 1, 1.))
    add(p.map(m) if k > 0 else p.map(mir @ m @ mir))
    add(turned(tube([pts[0] + np.array((-.002, -.004, .004)), pts[1] + np.array((.012, -.004, .004))], .009, HULL, 8, smooth=False), k))
    add(turned(sweep([np.array(q) for q in ((INNER + .055, .60, 6.625), (INNER + .004, TOP + .02, 6.500), (INNER + .001, .20, 6.50), (INNER, FLOOR, 6.50))], bar(.030, .005, .0015), PANEL, up=(-1, 0, 0), worn=EDGES), k))

for (y0, z0), (y1, z1) in zip([(.515, 6.60), (.36, 6.66), (.10, 6.80)], [(.36, 6.66), (.10, 6.80), (FLOOR, 6.80)]):
    a, b = np.array((0, y0, z0)), np.array((0, y1, z1))
    add(plate(rect(.200, np.linalg.norm(b - a), .001), (), .003, PANEL, .0008, .03).on((a + b) / 2, unit(np.cross((1, 0, 0), a - b)), a - b))
for k in (1, -1):
    add(cheek([(6.60, .515), (6.66, .36), (6.80, .10), (6.80, FLOOR), (6.98, FLOOR), (6.98, .515)], .003, PANEL, dice=.05).move(k * .0995, 0, 0))
m = basis((0, .437, 6.628), unit((0, .36, -1)), (0, 1, 0))
add((unit_box(.120, .086, .010, [(push(s=S(BAKE, 0xb9b8a9)), .030, .020), (push(), .010, .020), (push(), -.010, .020), (push('lampred'), -.030, .020), (label('oruzhie', size=1.1), 0, .0), (guard(), .026, -.022), (guard(), -.0, -.022), (pin(), -.026, -.020)])).map(m))

j.consoles(5.20, 6.492)
L, R = j.left, j.right
L(plate(rect(.130, .300, .008), (rect(.016, .235, .006, .025, 0), rect(.016, .235, .006, -.025, 0)), .006, INK, .0015, .05), .492, 6.300)
L(plate(rect(.105, .275, .006), (), .002, S(PAINT, 0x0d0e0e), .0004), .492, 6.300, -.012)
L(label('rud', size=1.3).turn('y', 90), .5665, 6.300, .001)
L(unit_box(.088, .150, .008, [(round_knob(.0145, .013), .018, .038), (label('zakrylki', size=1.1), .008, .062), (pin(), -.024, .040), (label('tormoz', size=1.1), .010, .008), (guard(), .020, -.018), (guard(True), -.008, -.018), (label('parashut', size=1.05), .006, -.048)]), .366, 6.375)
L(unit_box(.092, .110, .008, [(button(.0085, S(PAINT, 0x2f6b3c)), .022, .020), (button(.0085, S(PAINT, 0x2f6b3c)), -.018, .020), (label('zapusk', size=1.15), 0, .043), (label('lev'), .022, -.002), (label('prav'), -.018, -.002), (round_knob(.0115, .013), .0, -.030)]), .366, 6.225)
L(unit_box(.265, .108, .012, [(flat_print('chastota', 1.35), .070, .026), (label('svyaz', size=1.3), .070, -.002), (round_knob(.0115, .014), .100, -.030), (round_knob(.0115, .014), .066, -.030), (round_knob(.0115, .014), .032, -.030), (pointer_knob(.017, 45), -.040, .008), (label('kanal'), -.040, -.034), (round_knob(.0135, .015), -.098, .018), (label('gromk'), -.098, -.006), (pin(), -.090, -.030), (pin(-20), -.110, -.030)], handles=False), .462, 6.070)
L(unit_box(.265, .100, .010, [(push('lampgreen', w=.020, d=.014, s=S(BAKE, 0xb9b8a9) if i % 3 == 1 else None), .100 - .032 * (i % 5), .024 - .028 * (i // 5)) for i in range(10)] + [(label('sau', size=1.3), .092, -.034), (label('peregruz', size=1.1), .020, -.034), (round_knob(.0140, .013), -.085, .016), (label('radar', size=1.1), -.085, -.018), (guard(), -.058, -.026)]), .462, 5.956)
L(breakers('azs', size=2.10), .462, 5.860); L(lid(.250, .050, HULL), .462, 5.800)
L(lid(.250, .150, HULL), .462, 5.690); L(lid(.250, .150, HULL), .462, 5.520); L(grab(.090, .030, .0055, HULL), .345, 5.600)
R(plate(rect(.282, .176, .006), (), .003, SKY, .001, .04), .462, 6.385)
R(keyfield('cifry', 3, 5, 1.62), .390, 6.385, .003); R(keyfield('punkty', 3, 5, 1.62), .532, 6.385, .003)
R(plate(rect(.282, .066, .005), (), .003, SKY, .001), .462, 6.252)
R(keyfield('tablo2', 3, 2, 1.0), .372, 6.252, .003)
for i in range(6):
    R(lathe_rect(.024, .046, .003, [(0, 0), (.001, .005), (.004, .003)], INK, 2) + box(.015, .0032, .037, S(BAKE, 0x0c0d0e), .001), .432 + .0275 * i, 6.252, .003)
R(unit_box(.140, .105, .010, [(plate(ring(.031, n=8), (), .004, INK, .001) + small_gauge('trimmer', .020).move(0, .004, 0), .034, .012), (round_knob(.013, .013), -.032, .022), (label('kurs', size=1.1), .030, -.034), (label('pvd', size=1.05), -.030, -.004), (pin(), -.045, -.028), (pin(-20), -.020, -.028)]), .390, 6.152)
R(unit_box(.138, .105, .010, [(flat_print('chastota', 1.25), 0, .030), (push('lampred'), .034, .004), (push(), .010, .004), (push('lampgreen'), -.014, .004), (round_knob(.0105, .014), -.044, .004), (label('ltc', size=1.2), .022, -.018), (pin(), .042, -.036), (pin(-20), .020, -.036), (pin(), -.002, -.036), (guard(), -.040, -.028)]), .533, 6.152)
R(keyfield('tablo2', 3, 2, 1.0), .378, 6.054, .003); R(unit_box(.170, .080, .010, [(star_knob(.019, BLUE, .012, 5), .050, .0), (label('kislorodn', size=1.2), .010, .026), (round_knob(.013, .013), -.020, -.008), (pin(), -.056, .012), (label('kondic', size=1.0), -.054, -.014)]), .512, 6.054)
R(lid(.250, .100, HULL), .462, 5.940)
R(lid(.250, .170, HULL), .462, 5.780); R(lid(.250, .150, HULL), .462, 5.600); R(label('bort27', size=1.4), .420, 5.678)
R(plug().move(0, 0, 0), .345, 5.705)
hose = [(-.350, TOP + .010, 5.975 - .27), (-.350, TOP + .060, 5.70), (-.325, TOP + .090, 5.78), (-.262, TOP + .030, 5.90), (-.235, TOP - .06, 5.98)]
add(conduit(hose, .013, 11, .012, S(TRIM, 0x33352f)))

for k in (1, -1):
    run = lambda dy, i=.034: [(F.wall(z, j.rim(z)[1] - dy, 1, i) * k, j.rim(z)[1] - dy, z) for z in np.linspace(6.52, 5.12, 8)]
    add(tube(run(.072), .0062, STEEL, 7, .06), cable(run(.090), .0052, S(TRIM, 0x3c4a37)))
wallbox = lambda k, z, dy, w, h, parts, s=HULL: j.on_wall(unit_box(w, h, .020, parts, s), z, TOP + dy, k, .040, .42)
wallbox(-1, 6.345, .052, .190, .072, [(pin(16 if i % 3 else -16, S(PAINT, 0x4f93bd), 1.05), .075 - .0215 * i, .010) for i in range(8)] + [(label('azs', size=1.40), 0, -.018)])
wallbox(-1, 6.120, .062, .210, .084, [(round_knob(.0135, .013), .075, .010), (round_knob(.0135, .013), .030, .010), (label('ltc', size=1.1), .050, -.022), (button(.0075, ALU), .000, -.016), (button(.0075, ALU), -.022, -.016), (guard(), -.052, .0), (guard(True), -.080, .0)], INK)
wallbox(-1, 5.885, .070, .190, .084, [(guard(), .070, .012), (guard(), .045, .012), (label('ognet', size=1.0), .058, -.022), (round_knob(.0140, .013), .0, .0), (small_gauge('volt', .017), -.040, .0), (small_gauge('volt', .017), -.076, .0)])
wallbox(1, 6.345, .052, .170, .072, [(pin(16, S(PAINT, 0x4f93bd), 1.05), .062 - .025 * i, .010) for i in range(6)] + [(label('azs2', size=1.25), 0, -.018)])
wallbox(1, 6.130, .060, .190, .082, [(label('fary', size=1.1), .070, .022), (pin(), .070, .0), (label('ano', size=1.1), .038, .022), (pin(-18), .038, .0), (round_knob(.0135, .013), -.008, .0), (label('podsvet'), -.008, -.028), (round_knob(.0095, .012), -.052, .004), (round_knob(.0095, .012), -.078, .004)])
wallbox(1, 5.890, .070, .180, .082, [(small_gauge('kislorod', .024), .050, .0), (star_knob(.018, S(PAINT, 0x3a3f41), .010, 6), -.012, .0), (label('vypusk'), -.060, .020), (pin(), -.060, .0), (label('uborka'), -.060, -.022)])
q = j.rim(6.20)
add((box(.018, .022, .086, RED, .005, 2) + flat_print('sbros', .95).turn('y', 90).move(0, .0225, 0)).on((-(q[0] - .085), q[1] - .006, 6.215), unit((.75, 1, 0)), unit((0, .10, 1))))
add(tube([(-(q[0] - .085), q[1] - .004, 6.172), (-(q[0] - .10), q[1] - .055, 6.11), (-(q[0] - .13), TOP + .035, 6.03), (-.40, TOP + .014, 5.96)], .0042, S(PAINT, 0x9c5b34), 7, .02))
for k in (1, -1):
    q = j.rim(6.56)
    add(dome_lamp(.021).on((k * (q[0] - .062), q[1] + .012, 6.555), unit((-k * .7, -.25, -.55))), box(.020, .030, .030, FRAME, .004).on((k * (q[0] - .045), q[1] + .012, 6.575), (-k, 0, 0)))
    add(dome_lamp(.016).on((k * (j.rim(5.76)[0] - .050), j.rim(5.76)[1] - .040, 5.76), unit((-k * .7, -.5, .35))))
L(flat_print('predel', 1.3), .470, 5.690, .0025)

HINGE = (0, .030, 6.505)
add(stick_su(.660), to='stick', pivot=HINGE)
add(bellows(.115, .040, .205).move(0, FLOOR + .002, HINGE[2]))
add(twin_throttle(.165), to='throttle', pivot=(.492, TOP - .055, 6.300))
for k, name in ((1, 'pedal_l'), (-1, 'pedal_r')):
    at = (k * .205, .385, 6.895)
    add(pedal_su(), to=name, pivot=at)
    add(tube([(k * .10, .374, 6.905), (k * .31, .374, 6.905)], .012, STEEL, 12, smooth=False), box(.10, .008, .40, S(PAINT, 0x4c5658), .002).move(k * .205, FLOOR + .002, 6.72))

SEAT = np.array((0, .420, 6.030))
add(k36().move(*SEAT), rails(1.10).move(0, FLOOR + .30, 5.815))
for k in (1, -1):
    add(tube([(k * .30, FLOOR, 5.55), (k * .30, .62, 5.40), (k * .33, .80, 5.10)], .014, HULL, 12, .05))
    add(cable([(k * .36, TOP, 5.28), (k * .38, .60, 5.22), (k * .34, .74, 5.10)], .008), cable([(k * .40, TOP, 5.26), (k * .42, .56, 5.20), (k * .40, .72, 5.10)], .005, S(TRIM, 0x6f4a22)))
add(switch_box(.24, .13, .09, S(PAINT, 0x4c5b5f)).on((.12, .74, 5.07), (0, 0, 1), (0, 1, 0)), switch_box(.16, .13, .07, S(PAINT, 0x394346)).on((-.17, .74, 5.07), (0, 0, 1), (0, 1, 0)))
add(plate(rect(.72, .40, .02), (), .002, WALL, .0006, .06).move(0, .52, 5.27))

c.groups = {k: [q.move(0, 0, 0 if k in c.pivots else AHEAD) for q in v] for k, v in c.groups.items()}
c.pivots = {k: (x, y, z + AHEAD) for k, (x, y, z) in c.pivots.items()}
c.dark = [q.move(0, 0, AHEAD) for q in c.dark]
c.eye[2] += AHEAD
finish(c, 224)
