"""Cockpit of the Ka-52, two seats side by side. Arranged after photographs on Wikimedia Commons (Russian Air Force Kamov Ka-52 cockpit, V. Kuzmin)."""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from kit import *  # noqa: E402,F403
from kit_rujets import *  # noqa: E402,F403

c = start()
add = c.add
fine = lambda *p, to='still': c.add(*p, to=f'{to}+')
F = Body(c.shape['fuselage'])
WALL, RIB, HULL, PANEL = S(PAINT, 0x2a2e30), S(PAINT, 0x24282a), S(PAINT, 0x2f3436), S(PAINT, 0x272b2d)
FLOORS, WHITE = S(BAKE, 0x25282a), S(PAINT, 0xd2d0c4)
EX, EY, EZ = c.eye
FLOOR, TOP, INNER = -.840, -.275, .690
Z0, Z1 = 1.60, 3.70

K = .92


def on_skin(x, z):
    s = F.at(z)
    return math.acos(min(1, (x / s['w']) ** (s['n'] / 2)))


def on_flank(z, y):
    s = F.at(z)
    return math.asin(min(1, max(0, (y - s['y']) / s['t']) ** (s['n'] / 2)))


skin, flank = lambda x, z: (on_skin(x, z) * K, z), lambda z, y: (on_flank(z, y) * K, z)
FRONT = [skin(.045, 3.53), skin(.590, 3.45), skin(.525, 2.96), skin(.045, 2.88)]
QUARTER = [flank(3.42, -.058), flank(2.9, .480), flank(2.802, .480), flank(2.792, -.058)]
DOOR = [flank(2.71, -.100), flank(2.76, .410), skin(.130, 2.77), skin(.130, 1.89), skin(.450, 1.71), flank(1.71, .410), flank(1.98, .040)]
rounded = [fillet(q, r, 4) for q, r in ((FRONT, .06), (QUARTER, .035), (DOOR, .07))]
dense = lambda q: [tuple(p[:2]) for p in polyline([(*a, 0) for a in [*q, q[0]]], .07)[:-1]]
windows = [dense(q) for q in rounded] + [dense([(math.pi * K - u, z) for u, z in q][::-1]) for q in rounded]
LOW = -.02


def wrap(p, inset):
    out = P(p.v, p.f, p.uv, p.mat)
    out.v = np.array([F.ring(z, u / K, inset + h) for u, h, z in p.v])
    return out


sheet = lambda dice: plate([(LOW, Z0), (math.pi * K - LOW, Z0), (math.pi * K - LOW, Z1), (LOW, Z1)], windows, .020, WALL, .003, dice)
add(wrap(sheet(.062), .030))
c.shade(wrap(sheet(.15), .016))
for q in windows:
    path = [F.ring(z, u / K, .052) for u, z in q]
    ups = [unit(np.array((0, F.at(z)['y'] + .1, z)) - p) for p, (_, z) in zip(path, q)]
    add(sweep(path, [(-.0160, 0), (-.0130, .008), (.0130, .008), (.0160, 0), (.012, -.012), (-.012, -.012)], [RUBBER, RIB, RUBBER, RUBBER, RUBBER, RUBBER], up=ups, closed=True))
    fine(along([*path, path[0]], [*ups, ups[0]], lambda: screw(.0034), .15 if sum(path)[0] > 0 else .24, 0, .0082, .02))


def rib(z, a, b, w=.050, d=.026, n=30):
    path = [F.ring(z, q, .050 + d) for q in np.linspace(a, b, n)]
    ups = [unit(np.array((0, F.at(z)['y'], z)) - q) for q in path]
    x = w / 2
    add(sweep(path, [(-x, -d), (-x, -.003), (-x + .004, 0), (x - .004, 0), (x, -.003), (x, -d)], RIB, up=ups, worn=(1, 3)))
    fine(along(path, ups, lambda: rivet(.0028, RIB), .070, .014, .0002, .02))


rib(2.755, .02, math.pi - .02, .040)
rib(1.66, .02, math.pi - .02, .060)
add(grid(lambda u, v: F.ring(Z0 + (Z1 - Z0) * v, math.pi * .995 + math.pi * 1.01 * u, .030), 40, 12, WALL, both=.002))
c.shade(grid(lambda u, v: F.ring(Z0 + (Z1 - Z0) * v, math.pi + math.pi * u, .008), 24, 5, WALL))
for z, d in ((Z0, 1), (Z1, -1)):
    mid = np.array((0, F.at(z)['y'], z))
    g = grid(lambda u, v: mid + (F.ring(z, u * TAU, .010) - mid) * (v, v, 1), 44, 9, WALL)
    add(g if newell(g.v[list(g.f[45])])[2] * d > 0 else P(g.v, [q[::-1] for q in g.f], [q[::-1] for q in g.uv], g.mat))
    c.shade(grid(lambda u, v: mid - (0, 0, .03 * d) + (F.ring(z, u * TAU, .0) - mid) * (v, v, 1), 28, 2, WALL))
c.shade(grid(lambda u, v: F.ring(Z0 - 1.4 + 1.4 * v, u * TAU), 30, 3, WALL), grid(lambda u, v: F.ring(Z1 + 1.2 * v, u * TAU), 30, 3, WALL))
add(plate([(-.80, Z0), (.80, Z0), (.80, 3.62), (-.80, 3.62)], (), .003, FLOORS, .001, .09).move(0, FLOOR - .003, 0))
for k in (1, -1):
    for z in (2.55, 2.15):
        path = [np.array((F.wall(z, y, 1, .034) * k, y, z)) for y in np.linspace(-.13, FLOOR + .04, 12)]
        add(sweep(path, [(-.018, 0), (-.010, .001), (-.008, .016), (.008, .016), (.010, .001), (.018, 0)], RIB, up=(-k, 0, 0), worn=(1, 2, 3)))
    run = lambda y, i, a=3.40, b=1.78, m=14: [(F.wall(z, y, 1, i) * k, y + .003 * math.sin(z * 11), z) for z in np.linspace(a, b, m)]
    add(tube(run(-.160, .052), .0085, S(METAL, 0x777d7b), 8, .10), cable(run(-.185, .050), .0075, S(TRIM, 0x4d514c), 6, .08), cable(run(-.205, .048), .0055, None, 5, .08))
    grip = [np.array((F.wall(z, -.130, 1, .075) * k, -.130, z)) for z in np.linspace(2.78, 2.30, 7)]
    add(tube(grip, .0095, S(BAKE, 0x1c1f20), 10, .05))
    for q in (grip[0], grip[-1]):
        add(tube([q, q + np.array((k * .045, -.004, 0))], .008, STEEL, 8, .02))
    at = np.array((F.wall(1.78, .12, 1, .075) * k, .12, 1.78))
    add(lathe([(.022, 0), (.022, .012), (.016, .016), (0, .016)], INK, 18, (1,)).on(at, (-k, .1, 0)), sweep(polyline([at + (-k * .018, 0, 0), at + (-k * .024, -.03, .05), at + (-k * .024, -.045, .11)], .03), bar(.018, .008, .002), RED, up=(-k, 0, 0), worn=EDGES))
    for z in (2.72, 2.12):
        add(box(.050, .026, .085, RIB, .006, 2).move(k * .105, F.ring(z, on_skin(.105, z), .075)[1] - .010, z))
    post = F.ring(3.30, on_skin(.535, 3.30), .075)
    add(lathe([(.020, 0), (.026, .010), (.026, .030), (.018, .040), (.010, .044), (0, .044)], INK, 16, (2,)).on(post, unit((-k * .5, -.6, -.6))))

o, n = np.array(c.shape['panel']['o']), unit(c.shape['panel']['n'])
ahead = unit(np.array((0, 1, 0)) - n * n[1])


def on(p, u, v, h=0.):
    return p.map(basis((0, 0, 0), n, ahead)).move(*(o + np.array((-1, 0, 0)) * u + ahead * v + n * h))


edge_z = 2.885


def hood_at(u, v):
    t, z = 2 * u - 1, edge_z + (3.60 - edge_z) * v
    rise = .196 - .060 * smooth((abs(t) - .42) / .16)
    y = rise * (1 - v) + (F.at(3.60)['y'] + F.at(3.60)['t'] - .075) * v - (.02 + .05 * v) * abs(t) ** 6
    return (-t * F.wall(z, y, 1, .034), y, z)


smooth = lambda t: (lambda k: k * k * (3 - 2 * k))(min(1, max(0, t)))
HOODS = S(LEATHER, 0x17191a)
add(grid(hood_at, 40, 9, HOODS, both=.005))
rim = [np.array(hood_at(i / 64, 0)) for i in range(65)]
add(sweep(rim, circle(.0110, 9), S(BAKE, 0x1b1d1e), up=(0, 0, 1), round_=True))

flat = [(-(np.array(d['p']) - o)[0], float((np.array(d['p']) - o) @ ahead), d['r']) for d in c.shape['dials']]
half = [(.44, .200), (.50, .142), (.815, .130), (.822, .02), (.800, -.170), (.30, -.205)]
line = fillet(half + [(-a, b) for a, b in half[::-1]], .025, 4)
SCREENS = [(-.585, -.020), (-.265, -.010), (.030, -.010), (.350, -.035), (.635, -.035)]
W = .19
holes = [ring(r * .97, -u, v, 20) for u, v, r in flat] + [rect(W, W, .002, -u, v) for u, v in SCREENS]
add(on(plate([(-a, b) for a, b in line], holes, .003, PANEL, .0010, .040), 0, 0, -.0035))
add(on(plate(rect(1.60, .36, .03, 0, -.01), (), .002, S(PAINT, 0x101213), .0005, .10), 0, 0, -.055))
for u, v, r in flat:
    add(on(bezel(r, BLACK, True, 26), u, v, -.0005))
    if r > .038:
        add(on(plate(rect(r * 2.3, r * 2.35, .006), [ring(r * 1.05, 0, 0, 22)], .0025, INK, .0008), u, v, -.0002))
        fine(on(every([screw(.0030).move(x * r * 1.0, .0025, y * r * 1.02) for x in (-1, 1) for y in (-1, 1)]), u, v))
for u, v in SCREENS:
    add(on(screen_frame(W, W, 7, True, .015), u, v))
add(on(keyfield('tablo2', 3, 2, 1.02), .350, .092), on(keyfield('tablo2', 3, 2, .92), .640, .092))
add(on(unit_box(.062, .058, .007, [(label('ano', size=1.0), 0, .018), (pin(16), -.012, -.008), (pin(-16), .014, -.008)]), .168, .140))
add(on(label('fonar', size=1.0), -.500, .104), on(push('lampgreen'), -.545, .108), on(push('lampred'), -.565, .108))
for u, v, w, parts in (
    (-.300, -.166, .150, [(flat_print('chastota', 1.05), .030, .008), (round_knob(.0085, .011), -.026, .008), (round_knob(.0085, .011), -.052, .008), (label('kanal', size=.8), -.038, -.014), (pin(k=.8), .055, -.014), (pin(-18, k=.8), .035, -.014), (pin(k=.8), .015, -.014)]),
    (-.110, -.166, .160, [(flat_print('gear', .78), .044, .0), (guard(), .004, .002), (label('avshassi', size=.72), .004, -.018), (label('shassi', size=.9), -.048, .014), (pin(0, WHITE, 1.1), -.048, -.006)]),
    (.170, -.166, .160, [(flat_print('chastota', 1.05), .034, .008), (pointer_knob(.010, 30, False), -.024, .004), (pointer_knob(.010, -40, False), -.052, .004), (label('svyaz', size=.8), .034, -.014), (pin(k=.8), -.038, -.015)])):
    add(on(unit_box(w, .044, .007, parts), u, v))
for u, v in ((-.700, .110), (-.700, -.150), (-.470, .110), (-.440, -.160), (-.355, .175), (.145, .185), (-.410, .100), (.210, .092), (.495, .100), (.490, -.165), (.780, .110), (.775, -.150), (-.118, .085), (-.150, .090), (-.815 + .02, .110), (-.725, .02)):
    fine(on(screw(.0046, True), u, v, -.0005))
for i in range(3):
    add(on(plate(rect(.072, .074, .004), [ring(.0315, 0, 0, 22)], .002, INK, .0008), -.765, .05 - .075 * i, -.0002))

H = np.array((EX, .235, 3.02))
add((hud_body(.19, front=.070, long=.30) + hud_arms(.18, .19)).move(*H))
add(box(.170, .070, .085, INK, .020, 3).move(EX, .202, 2.905), unit_box(.165, .060, .012, [(round_knob(.0100, .013), .052, .010), (round_knob(.0100, .013), .018, .010), (round_knob(.0100, .013), -.016, .010), (label('yarkost', size=.95), .040, -.012), (label('test', size=.95), -.012, -.012), (pin(), -.052, .006), (label('den', size=.80), -.050, -.017)]).on((EX, .200, 2.862), unit((0, .20, -1)), (0, 1, 0)))
add(conduit([(EX - .085, .24, 2.93), (EX - .125, .225, 2.98), (EX - .15, .185, 3.06), (EX - .15, .13, 3.16)], .010, 12, .014, S(TRIM, 0x1c1f20)))
top = F.ring(3.10, math.pi / 2, .080)
add(box(.060, .050, .050, INK, .012, 3).move(0, top[1] - .040, 3.10), cap(lathe([(.021, 0), (.021, .004), (.018, .005)], S(PAINT, 0x3a3f41), 18), .018, .0035, 'volt', 18, .003).on((0, top[1] - .040, 3.074), (0, 0, -1), (0, 1, 0)))

A, B_ = np.array((0, -.230, 2.835)), np.array((0, -.460, 2.560))
C_ = np.array((0, -.460, 1.960))
HALF = .150
up_s, up_f = unit(np.cross(A - B_, (1, 0, 0))), np.array((0., 1, 0))
up_s = up_s if up_s[1] > 0 else -up_s
add(plate(rect(HALF * 2, np.linalg.norm(A - B_), .004), (), .003, HULL, .001, .045).on((A + B_) / 2, up_s, A - B_), plate(rect(HALF * 2, B_[2] - C_[2], .002), (), .003, HULL, .001, .045).move(0, B_[1], (B_[2] + C_[2]) / 2))
for k in (1, -1):
    add(cheek([(A[2], A[1]), (B_[2], B_[1]), (C_[2], C_[1]), (C_[2], FLOOR), (2.93, FLOOR), (2.93, A[1])], .003, HULL, dice=.070).move(k * HALF, 0, 0))
add(plate(rect(HALF * 2, C_[1] - FLOOR, .002), (), .003, HULL, .001, .06).on((0, (C_[1] + FLOOR) / 2, C_[2]), (0, 0, -1), (0, 1, 0)))
slope = lambda p, x, w: add(p.move(0, .003, 0).map(basis(A + unit(B_ - A) * w, up_s, A - B_)).move(x, 0, 0))
level = lambda p, x, w: add(p.move(x, B_[1] + .003, B_[2] - w))
slope(unit_box(.284, .108, .008, [(push('lampred', w=.024, d=.020), .114, .024), (push('lampred', w=.024, d=.020), .086, .024), (push('lampred', w=.024, d=.020), .114, .000), (push('lampred', w=.024, d=.020), .086, .000), (label('ognet', size=1.15), .100, -.028), (guard(), .040, .012), (guard(s=INK), .012, .012), (label('sbros', size=.62), .026, -.026), (pin(), -.022, .020), (pin(-18), -.046, .020), (pointer_knob(.012, 40, False), -.092, .016), (label('podsvet', size=1.0), -.092, -.012), (label('ano', size=1.0), -.034, -.004), (pin(), -.034, -.030)]), 0, .066)
slope(unit_box(.284, .112, .008, [(guard(True), .118, .020), (guard(), .094, .020), (guard(s=INK), .070, .020), (guard(s=YELLOW), .046, .020), (label('stopkran', size=1.1), .084, -.012), (label('toplivo', size=1.05), -.040, .040)] + [(pin(18 if i % 3 else -18), .010 - .024 * i, .016) for i in range(5)] + [(label('nasosy', size=1.05), -.040, -.010), (label('zapusk', size=1.1), .070, -.036), (button(.0075, S(PAINT, 0x2f6b3c)), .020, -.036), (button(.0075, S(PAINT, 0x2f6b3c)), -.004, -.036), (pin(), -.040, -.034), (pin(-18), -.066, -.034), (pointer_knob(.0110, 20, False), -.104, -.030)]), 0, .184)
slope(breakers('azs', size=2.0), 0, .272)
slope(breakers('azs2', size=2.0), 0, .315)
level(keyfield('punkty', 3, 5, 1.5), .082, .090)
level(keyfield('cifry', 3, 5, 1.5), -.082, .090)
level(unit_box(.270, .080, .010, [(flat_print('chastota', 1.45), .080, .014), (round_knob(.0115, .014), .100, -.022), (round_knob(.0115, .014), .062, -.022), (pointer_knob(.0145, 30, False), .004, .0), (label('radar', size=1.1), -.066, .022), (pin(), -.040, -.008), (pin(-18), -.066, -.008), (pin(), -.092, -.008)]), 0, .222)
level(unit_box(.270, .076, .010, [(guard(), .108, .006), (guard(), .082, .006), (label('ltc', size=1.05), .094, -.024), (pointer_knob(.013, -40, False), .024, .004), (label('nrs', size=1.05), .024, -.022), (pointer_knob(.013, 20, False), -.030, .004), (label('pushka', size=1.05), -.030, -.022), (push('lampgreen', w=.018, d=.012), -.084, .012), (push('lampred', w=.018, d=.012), -.110, .012), (label('glav', size=1.0), -.096, -.018)]), 0, .306)
level(lid(.262, .110, HULL), 0, .408)
level(lid(.262, .110, HULL), 0, .528)

for k in (1, -1):
    with edges(.75 if k > 0 else .34):
        outer = lambda z: F.wall(z, TOP, 1, .038)
        zs = np.linspace(1.86, 2.74, 6)
        add(turned(plate([(INNER, zs[0])] + [(outer(z), z) for z in zs] + [(INNER, zs[-1])], (), .003, HULL, .001, .06).move(0, TOP - .003, 0), k))
        m = np.array([[0, -1, 0, 0], [0, 0, 1, 0], [1, 0, 0, 0], [0, 0, 0, 1.]])
        add(turned(plate(rect(zs[-1] - zs[0], TOP - FLOOR, .002, (zs[0] + zs[-1]) / 2, (TOP + FLOOR) / 2), (), .002, WALL, .0008, .08).map(m).move(INNER + .002, 0, 0), k))
        add(turned(sweep(polyline([(INNER, TOP, zs[0]), (INNER, TOP, zs[-1])], .06), [(-.0025, -.024), (-.0025, -.002), (0, .0012), (.012, .0012), (.012, 0), (0, 0), (0, -.024)], HULL, up=(0, 1, 0), worn=(1,)), k))
        add(turned(plate(rect(.19, TOP - FLOOR, .002), (), .003, WALL, .001, .08).on((INNER + .09, (TOP + FLOOR) / 2, zs[-1] + .002), (0, 0, 1), (0, 1, 0)), k))
        mid = (INNER + .855) / 2
        R = lambda p, z: add(p.move(mid * k, TOP, z))
        R(unit_box(.146, .120, .010, [(pointer_knob(.0140, 30, False), .042, .030), (pointer_knob(.0140, -30, False), -.004, .030), (label('kondic', size=1.05), .020, .004), (star_knob(.016, BLUE, .010, 5), -.048, .026)] + [(pin(18 if i % 3 else -18), .054 - .0216 * i, -.018) for i in range(6)] + [(label('vozduh' if k > 0 else 'steklo', size=.9), 0, -.044)]), 2.665)
        R(unit_box(.146, .096, .010, [(flat_print('chastota', 1.3), .028, .026), (label('svyaz', size=1.0), .028, .002), (round_knob(.0105, .013), .050, -.026), (round_knob(.0105, .013), .018, -.026), (pointer_knob(.0140, 45, False), -.024, -.020), (label('gromk', size=1.05), -.048, .008), (round_knob(.0105, .013), -.054, .028)]), 2.550)
        R(keyfield('tablo', 3, 4, 1.42), 2.445)
        R(breakers('azs', size=1.15), 2.378)
        R(breakers('azs2', size=1.15), 2.340)
        R(lid(.140, .150, HULL), 2.250)
        R(lid(.140, .190, HULL), 2.060)
        wall = lambda p, z, y, out=.046: add(p.map(basis((0, 0, 0), unit((-k, .16, 0)), (0, 1, 0))).move(k * F.wall(z, y, 1, out), y, z))
        wall(unit_box(.150, .072, .016, [(small_gauge('gidro2', .023), .046, .004), (small_gauge('kabina', .023), -.006, .004), (pin(), -.044, .010), (pin(-18), -.060, .010), (label('test', size=.9), -.052, -.014)], HULL), 2.62, -.150, .050)
        lamp_ = [(k * .80, -.09, 1.90), (k * .80, .04, 1.93), (k * .765, .13, 2.00), (k * .715, .14, 2.07)]
        add(conduit(lamp_, .0065, 9, .012, S(PAINT, 0x1d2021)), lathe([(.010, 0), (.014, .008), (.014, .046), (.018, .052), (.018, .060), (.012, .060)], BLACK, 14, (1, 4)).on(lamp_[-1], unit((-k * .3, -.45, .7))))

S0, S1 = np.array((0, F.ring(2.74, math.pi / 2, .072)[1], 2.74)), np.array((0, F.ring(2.20, math.pi / 2, .072)[1], 2.20))
up_o = np.cross(S1 - S0, (1, 0, 0))
up_o = unit(up_o if up_o[1] < 0 else -up_o)
head = lambda p, x, w: add(p.map(basis(S0 + unit(S1 - S0) * w, up_o, S1 - S0)).move(x, 0, 0))
head(plate(rect(.150, .500, .014), (), .024, HULL, .003, .05, 2).move(0, -.004, 0), 0, .270)
for i in range(4):
    for w in (.070, .150, .230):
        head(pin(18 if (i + int(w * 100)) % 3 else -18, k=1.1).move(0, .020, 0), .050 - .033 * i, w)
for w, key in ((.110, 'fary'), (.190, 'ano'), (.270, 'steklo')):
    head(label(key, size=1.25).move(0, .0203, 0), 0, w)
for x in (-.045, 0, .045):
    head(guard(s=RED if x else YELLOW).move(0, .020, 0), x, .330)
head(label('sbros', size=1.1).move(0, .0203, 0), 0, .372)
for x in (-.040, .040):
    head(dome_lamp(.017).move(0, .020, 0), x, .440)

SHAFT, PLASTIC, KNOB = S(PAINT, 0x24292b), S(BAKE, 0x2c3032), S(PAINT, 0x8d9292)


def collective():
    hand = unit((0, .34, .62))
    p = tube([(0, 0, 0), (0, .07, .12), (0, .200, .370)], .0165, SHAFT, 14, .06)
    p += lathe([(.0165, 0), (.0225, .004), (.0225, .060), (.0205, .064), (.0205, .070), (.0225, .074), (.0225, .125), (.018, .130)], [PLASTIC] * 7, 18, (1, 6)).on((0, .186, .346), hand)
    h = box(.066, .046, .076, PLASTIC, .012, 3) + pin(20).move(-.016, .046, .020) + pin(-20).move(.016, .046, .020) + lathe([(.0085, 0), (.0085, .004), (.0064, .006), (.0075, .011), (0, .012)], KNOB, 12, (1,)).move(.014, .046, -.006) + button(.0055, RED).move(-.014, .046, -.004) + button(.0050, S(PAINT, 0x9a9e9c)).move(0, .046, -.024)
    return p + h.on(np.array((0, .186, .346)) + hand * .128, hand, (0, 1, -.4))


for k, i in ((1, ''), (-1, '2')):
    with edges(.6 if k > 0 else .36):
        x = k * EX
        HINGE = (x, -.680, 2.665)
        add(box(.130, .130, .150, WALL, .010, 2).move(x, FLOOR, 2.665), bellows(.080, .034, .190, 9).move(x, FLOOR + .126, 2.665))
        add(stick_su(.520, S(PAINT, 0x1f2324), S(PAINT, 0x2c3133)), to='stick' + i, pivot=HINGE)
        ARM = (x + .247, -.510, 2.060)
        add(collective(), to='throttle' + i, pivot=ARM)
        add(boot(.040, .020, .055).turn('x', 40).move(ARM[0], ARM[1] - .035, ARM[2] - .02), box(.056, ARM[1] - FLOOR, .10, HULL, .006).move(ARM[0], FLOOR, ARM[2] - .02))
        for s, name in ((1, 'pedal_l'), (-1, 'pedal_r')):
            add(pedal_su(), to=name + i, pivot=(x + s * .125, -.500, 3.120))
            add(box(.095, .009, .40, S(PAINT, 0x3a4042), .002).move(x + s * .125, FLOOR + .002, 2.95))
        add(tube([(x - .21, -.511, 3.130), (x + .21, -.511, 3.130)], .012, STEEL, 12, smooth=False))
        add(k36(CANVAS if k > 0 else S(CLOTH, 0x3d4138), harness=k > 0).move(x, -.430, 2.250), rails(1.02).move(x, FLOOR + .22, 2.020))

add(plate(rect(1.40, 1.10, .10), (), .020, S(PAINT, 0x303537), .006, .09, 2).on((0, -.02, Z0 + .012), (0, 0, 1), (0, 1, 0)))
with edges(.4):
    add(unit_box(.24, .40, .07, [(breakers('azs', size=1.9), 0, .12), (breakers('azs2', size=1.9), 0, .05), (lid(.20, .12, HULL), 0, -.08)], HULL).on((0, .10, Z0 + .034), (0, 0, 1), (0, 1, 0)))
    for k in (1, -1):
        add(cable([(k * .17, -.30, Z0 + .05), (k * .19, .05, Z0 + .055), (k * .16, .40, Z0 + .05), (k * .08, .62, Z0 + .07)], .012, None, 6, .06))

finish(c, 224, .3)
