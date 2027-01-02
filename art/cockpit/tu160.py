"""Flight deck of the Tu-160. Arranged after photographs of the aircraft in Poltava and of the Russian air force on Wikimedia Commons (category Cockpit of Tupolev Tu-160)."""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from kit import *  # noqa: E402,F403
from kit_rujets import *  # noqa: E402,F403

c = start()
add = c.add
fine = lambda *p: c.add(*p, to='still+')
F = Body(c.shape['fuselage'])
WALL, RIB, HULL, PANEL = S(PAINT, 0xaab1ae), S(PAINT, 0x98a19f), S(PAINT, 0x73898d), S(PAINT, 0x70868b)
FLOORS, WHITE, LEVER = S(BAKE, 0x3a332e), S(PAINT, 0xd2d0c4), S(PAINT, 0xc9c6b6)
FLOOR, EX, TOP = .240, c.eye[0], .720
Z0, Z1 = 18.92, 21.36
both = lambda f: [add(f(1)), add(f(-1))]

K = 1.1
chart = lambda a, z: (a * K, z)


def on_skin(x, z):
    s = F.at(z)
    return math.acos(min(1, (x / s['w']) ** (s['n'] / 2)))


def on_flank(z, y):
    s = F.at(z)
    return math.asin(min(1, ((y - s['y']) / s['t']) ** (s['n'] / 2)))


top = lambda q: [chart(on_skin(x, z), z) for x, z in q]
side = lambda q: [chart(on_flank(z, y), z) for z, y in q]
W1 = top([(.20, 21.27), (.48, 21.30), (.77, 21.20), (.85, 20.90), (.88, 20.60), (.77, 20.46), (.63, 20.38), (.47, 20.36), (.30, 20.40)])
W2 = top([(.30, 20.22), (.52, 20.18), (.58, 19.88), (.35, 19.84)])
S1 = side([(20.39, 1.17), (20.24, 1.61), (19.85, 1.71), (19.81, 1.31)])
S2 = side([(19.76, 1.35), (19.76, 1.80), (19.61, 1.77), (19.29, 1.42)])
half = [(.17, 21.36), (.18, 20.90), (.20, 20.44)]
MID = top(half) + [(math.pi * K - u, z) for u, z in top(half[::-1])]
rounded = [fillet(q, r, 4) for q, r in ((W1, .045), (W2, .030), (S1, .040), (S2, .035))]
dense = lambda q: [tuple(p[:2]) for p in polyline([(*a, 0) for a in [*q, q[0]]], .09)[:-1]]
windows = [dense(fillet(MID, .04, 4))] + [dense(q) for q in rounded] + [dense([(math.pi * K - u, z) for u, z in q][::-1]) for q in rounded]
LOW = -.30 * K


def wrap(p, inset):
    """From the flat chart (u around the hull, height inwards, z) onto the hull."""
    out = P(p.v, p.f, p.uv, p.mat)
    out.v = np.array([F.ring(z, u / K, inset + h) for u, h, z in p.v])
    return out


sheet = lambda dice: plate([(LOW, Z0), (math.pi * K - LOW, Z0), (math.pi * K - LOW, Z1), (LOW, Z1)], windows, .026, WALL, .003, dice)
add(wrap(sheet(.064), .034))
c.shade(wrap(sheet(.16), .020))
for q in windows:
    path = [F.ring(z, u / K, .060) for u, z in q]
    ups = [unit(np.array((0, F.at(z)['y'] + .3, z)) - p) for p, (_, z) in zip(path, q)]
    mid = sum(path) / len(path)
    add(sweep(path, [(-.0125, 0), (-.0105, .006), (.0105, .006), (.0125, 0), (.010, -.012), (-.010, -.012)], [RUBBER, RIB, RUBBER, RUBBER, RUBBER, RUBBER], up=ups, closed=True))
    fine(along([*path, path[0]], [*ups, ups[0]], lambda: screw(.0034), .18 if mid[0] > 0 else .36, 0, .0062, .02))


def rib(z, a, b, w=.038, d=.030, s=RIB, n=26):
    path = [F.ring(z, q, .058 + d) for q in np.linspace(a, b, n)]
    ups = [unit(np.array((0, F.at(z)['y'], z)) - q) for q in path]
    x = w / 2
    add(sweep(path, [(-x, -d), (-x, -.002), (-x + .003, 0), (x - .003, 0), (x, -.002), (x, -d)], s, up=ups, worn=(1, 3)))
    fine(along(path, ups, lambda: rivet(.0028, s), .085 if z > 19.5 else .20, 0, .0002, .02))


rib(19.785, .30, math.pi - .30, .034)
rib(19.245, -.25, math.pi + .25)
rib(19.08, -.25, math.pi + .25)
for z, d in ((Z0, 1), (Z1, -1)):
    mid = np.array((0, F.at(z)['y'], z))
    g = grid(lambda u, v: mid + (F.ring(z, u * TAU, .010) - mid) * (v, v, 1), 44, 9, WALL)
    add(g if newell(g.v[list(g.f[45])])[2] * d > 0 else P(g.v, [q[::-1] for q in g.f], [q[::-1] for q in g.uv], g.mat))
    c.shade(grid(lambda u, v: mid - (0, 0, .03 * d) + (F.ring(z, u * TAU, .0) - mid) * (v, v, 1), 28, 2, WALL))
c.shade(grid(lambda u, v: F.ring(Z0 + (Z1 - Z0) * v, math.pi * .95 + math.pi * 1.1 * u, .01), 24, 6, WALL))
c.shade(grid(lambda u, v: F.ring(Z0 - 1.5 + 1.5 * v, u * TAU), 30, 3, WALL), grid(lambda u, v: F.ring(Z1 + 1.5 * v, u * TAU), 30, 3, WALL))
add(plate([(-1.12, Z0), (1.12, Z0), (1.12, Z1), (-1.12, Z1)], (), .003, FLOORS, .001, .09).move(0, FLOOR - .003, 0))
for k in (1, -1):
    for z in (19.50, 19.74, 19.98):
        path = [np.array((F.wall(z, y, 1, .046) * k, y, z)) for y in np.linspace(1.02, FLOOR, 12)]
        add(sweep(path, [(-.020, 0), (-.012, .001), (-.010, .018), (.010, .018), (.012, .001), (.020, 0)], RIB, up=(-k, 0, 0), worn=(1, 2, 3)))
    add(tube([(F.wall(z, .98, 1, .062) * k, .98, z) for z in np.linspace(20.55, 19.0, 9)], .010, S(METAL, 0x8d9290), 8, .10), cable([(F.wall(z, .94, 1, .062) * k, .94 + .004 * math.sin(z * 11), z) for z in np.linspace(20.55, 19.0, 12)], .0085, S(TRIM, 0x8b8f8a), 6, .08), cable([(F.wall(z, .915, 1, .060) * k, .915 + .004 * math.sin(z * 13), z) for z in np.linspace(20.55, 19.0, 12)], .006, None, 5, .08))

Y0 = 1.238


def hood_at(u, v):
    t, z = 2 * u - 1, 20.355 + (Z1 - .01 - 20.355) * v
    y = Y0 + .022 * (1 - t * t) * (1 - v) - .16 * v - (.040 + .05 * v) * abs(t) ** 6
    return (-t * (F.wall(z, y, 1, .036)), y, z)


add(grid(hood_at, 40, 7, HOOD, both=.004))
rim = [np.array(hood_at(i / 48, 0)) for i in range(0, 49)]
add(sweep(rim, circle(.0125, 9), S(BAKE, 0x242627), up=(0, 0, 1), round_=True))

o, n = np.array(c.shape['panel']['o']), unit(c.shape['panel']['n'])
ahead = unit(np.array((0, 1, 0)) - n * n[1])


def on(p, u, v, h=0.):
    return p.map(basis((0, 0, 0), n, ahead)).move(*(o + np.array((-1, 0, 0)) * u + ahead * v + n * h))


flat = [(-(np.array(d['p']) - o)[0], float((np.array(d['p']) - o) @ ahead), d['r']) for d in c.shape['dials']]
half = [(.945, .172), (.985, .080), (1.000, -.190), (.300, -.190), (.275, -.262)]
line = fillet(half + [(-a, b) for a, b in half[::-1]], [.05, .05, .02, .02, .02, .02, .02, .02, .05, .05], 4)
SCREENS = [(x, y, w, w, k, sd) for x in (-.18, .18) for y, w, k, sd in ((.045, .2, 5, True), (-.158, .13, 4, False))]
holes = [ring(r * .97, -u, v, 14) for u, v, r in flat] + [rect(w, h, .002, -u, v) for u, v, w, h, *_ in SCREENS]
add(on(plate([(-a, b) for a, b in line], holes, .003, PANEL, .0010, .11), 0, 0, -.0035))
panel_edges = edges(.6)
panel_edges.__enter__()
for u, v, r in flat:
    add(on(bezel(r, BLACK, False, 36 if u < 0 else 22), u, v, -.0005))
for u, v, w, h, k, side in SCREENS:
    add(on(screen_frame(w, h, k, side, .014 if w > .15 else .010, knobs=w > .15), u, v))
for k in (-1, 1):
    for key, u, v, w, h in (('obor1' if k < 0 else 'toptape', .350, .070, .032, .112), ('gear' if k < 0 else 'ekran', .350, -.055, .053, .051)):
        add(on(flat_print(key, 1.0), k * u, v), on(screen_frame(w, h, 0, depth=.007, knobs=False), k * u, v))
    at = -.89 if k < 0 else .442
    for i, g in ((3, 'gidro2'), (4, 'kabina')):
        add(on(small_gauge(g, .034), at + .112 * i, -.124))
    add(on(keyfield('tablo2', 3, 2, .92), k * .350, -.128), on(label('komandir' if k < 0 else 'pravy'), at + .224, .158))
    for i in range(6):
        add(on(push('lampyellow', w=.012, d=.008, s=S(PAINT, 0xb47a28) if i == 4 else None), k * (.955 if k < 0 else .945) + .0 * i, .045 - .017 * i) if k < 0 else on(push(w=.012, d=.008), .955, .045 - .017 * i))
    for i in range(-1 if k > 0 else 0, 5):
        for v in (.150, .044, -.068, -.176):
            add(on(screw(.0044), at + .056 + .112 * i, v, -.0005))
add(on(keyfield('tablo', 3, 4, 1.42).turn('y', 0), 0, .100), on(flat_print('temp1', .95), .0, -.012), on(flat_print('krylo', 1.0), 0, -.150), on(pointer_knob(.013, 40, False), 0, -.196), on(label('sektor'), 0, -.226))
for u in (-.028, .028):
    add(on(push('lampgreen'), u, -.196), on(screw(.0040, True), u * 1.4, -.086, -.0005))

panel_edges.__exit__(None, None, None)

def tier(p, u, w=0.):
    """On the lower tier: u to the right, w towards the pilot from its upper edge."""
    a, b = o + ahead * -.192 + n * .002, o + ahead * -.192 + np.array((0, -.075, -.115))
    d = unit(b - a)
    up = unit(np.cross((-1, 0, 0), d))
    up = up if up[1] > 0 else -up
    return p.map(basis(a + d * w, up, -d)).move(-u, 0, 0)


for k in (-1, 1):
    with edges(.4 if k > 0 else .55):
        u0, u1 = .305, .985
        add(tier(plate(rect(u1 - u0, .137, .006), (), .003, PANEL, .001, .045), k * (u0 + u1) / 2, .0685))
        a = tier(P([(0, 0, 0)], [], [], []), 0, .137).v[0]
        add(plate(rect(u1 - u0, .055, .002), (), .003, PANEL, .0008, .05).on((-k * (u0 + u1) / 2, a[1] - .027, a[2] + .002), (0, 0, -1), (0, 1, 0)))
        s = 1 if k > 0 else 1
        base = -.965 if k < 0 else .325
        T = lambda p, u, w, h=.003: add(tier(p.move(0, h, 0), base + u, w))
        T(keyfield('belye', 6, 2, 1.55), .085, .038)
        T(unit_box(.150, .058, .008, [(drum(.022, .040), .054 - .027 * i, .0) for i in range(5)]), .270, .040)
        T(unit_box(.150, .058, .008, [(pin(20 if i % 3 else -20, k=1.1), .056 - .0225 * i, .006) for i in range(6)] + [(label('absu' if k < 0 else 'steklo', size=1.2), 0, -.018)]), .430, .040)
        T(breakers('azs2' if k < 0 else 'azs', size=1.30), .085, .104)
        T(label('intercept' if k < 0 else 'luki', size=1.2), .215, .082); T(guard(), .200, .108); T(guard(), .228, .108)
        T(round_knob(.0125, .015), .275, .106); T(round_knob(.0125, .015), .315, .106); T(push('lampgreen', w=.018, d=.012), .355, .100); T(push('lampred', w=.018, d=.012), .355, .118)
        T(pointer_knob(.0145, 30, False), .400, .108); T(label('podsvet', size=1.1), .450, .092); T(round_knob(.0100, .013), .440, .114); T(round_knob(.0100, .013), .468, .114)
        T(label('avshassi' if k < 0 else 'ognet', size=1.2), .560, .030); T(guard(), .545, .060); T(guard(), .573, .060); T(button(.0085, RED), .560, .104)

PED = [(.812, 20.262), (.700, 19.985), (.672, 19.300)]
W = .262
for (y0, z0), (y1, z1) in zip(PED, PED[1:]):
    a, b = np.array((0, y0, z0)), np.array((0, y1, z1))
    add(plate(rect(W * 2, np.linalg.norm(b - a), .002), (), .003, HULL, .001, .045).move(0, -.0016, 0).on((a + b) / 2, np.cross(a - b, (1, 0, 0)), a - b))
for k in (1, -1):
    add(cheek([(PED[0][1], PED[0][0]), (PED[1][1], PED[1][0]), (PED[2][1], PED[2][0]), (PED[2][1], FLOOR), (20.50, FLOOR), (20.50, .80)], .003, HULL, dice=.075).move(k * W, 0, 0))
    edge = polyline([(k * W, y + .001, z) for y, z in PED[::-1]], .04)
    add(sweep(edge, [(-.0025, -.02), (-.0025, .001), (.0025, .002), (.0025, -.02)], HULL, up=(0, 1, 0), worn=(1,)))
    fine(row(lambda: rivet(.0028, HULL), (k * (W + .001), .650, 19.32), (k * (W + .001), .675, 19.97), .045, (k, 0, 0)), row(lambda: rivet(.0028, HULL), (k * (W + .001), .30, 19.32), (k * (W + .001), .30, 20.0), .045, (k, 0, 0)))
add(plate(rect(W * 2, PED[2][0] - FLOOR, .002), (), .003, HULL, .001, .06).on((0, (PED[2][0] + FLOOR) / 2, PED[2][1]), (0, 0, -1), (0, 1, 0)))
sl0, sl1 = np.array((0, *PED[0])), np.array((0, *PED[1]))
fl0, fl1 = np.array((0, *PED[1])), np.array((0, *PED[2]))
up_s, up_f = unit(np.cross(sl0 - sl1, (1, 0, 0))), unit(np.cross(fl0 - fl1, (1, 0, 0)))
slope = lambda p, x, w, h=.0015: add(p.move(0, h, 0).map(basis(sl0 + unit(sl1 - sl0) * w, up_s, sl0 - sl1)).move(x, 0, 0))
flatp = lambda p, x, w, h=.0015: add(p.move(0, h, 0).map(basis(fl0 + unit(fl1 - fl0) * w, up_f, fl0 - fl1)).move(x, 0, 0))
detail = edges(.65)
detail.__enter__()
slope(plate(rect(.250, .262, .006), (), .004, INK, .0012, .06), 0, .146)
slope(keyfield('zheltoe', 2, 7, 1.95, .006), -.052, .140, .004)
slope(flat_print('temp1', 1.25), .100, .100, .0055); slope(flat_print('obor1', 1.25), .055, .100, .0055)
slope(label('perekach', size=1.3), .0, .262, .0055)
slope(push('lampgreen', w=.020, d=.013), .095, .205, .0055); slope(push('lampred', w=.020, d=.013), .060, .205, .0055); slope(guard(), .078, .234, .0055)
for k in (1, -1):
    slope(plate(rect(.052, .150, .006), (rect(.012, .118, .005),), .004, INK, .001) + box(.040, .001, .135, S(PAINT, 0x0b0c0c), 0).move(0, -.001, 0), k * .195, .095)
    lev = sweep(polyline([(0, -.02, 0), (0, .070, 0)], .05), bar(.016, .005, .001), STEEL, up=(1, 0, 0), worn=EDGES) + (lathe([(.0165, -.011), (.0195, -.007), (.0195, .007), (.0165, .011), (0, .011)], WHITE, 20, (1,)) + lathe([(.0165, .011), (0, .011)], WHITE, 20)).turn('z', 90).move(0, .078, 0) if k > 0 else twin_throttle(.055, .030, .05, 1, WHITE)
    slope(lev.turn('x', 14 * k), k * .195, .080 if k > 0 else .110)
    slope(label('shassi' if k > 0 else 'zakrylki', size=1.25), k * .195, .190); slope(push('lampgreen'), k * .182, .216); slope(push('lampred'), k * .208, .216); slope(guard(), k * .195, .250)
flatp(plate(rect(.200, .300, .008), [rect(.012, .230, .004, x, 0) for x in (-.063, -.021, .021, .063)], .005, INK, .0014, .06), -.130, .190)
flatp(box(.18, .001, .270, S(PAINT, 0x0b0c0c), 0), -.130, .190, .0)
flatp(label('rud', size=2.0), -.130, .356, .0015)
for i in range(4):
    flatp(pin(20, WHITE, 1.4), -.067 - .042 * i, .400); flatp(label('stopkran', size=.95) if i == 9 else push('lampred' if i % 2 else 'lampgreen', w=.016, d=.011), -.067 - .042 * i, .440)
flatp(label('stopkran', size=1.3), -.130, .470)
flatp(plate(rect(.110, .170, .010), (rect(.016, .120, .006),), .010, S(PAINT, 0x6b98a3), .002, .06, 2) + box(.05, .001, .14, S(PAINT, 0x0b0c0c), 0), .045, .125)
flatp((sweep(polyline([(0, -.02, 0), (0, .060, 0)], .05), bar(.018, .007, .001), STEEL, up=(1, 0, 0), worn=EDGES) + star_knob(.026, BAKELITE, .022, 5).move(0, .054, 0)).turn('x', -12), .045, .120, .004)
flatp(flat_print('krylo', 1.45), .045, .235)
flatp(unit_box(.115, .125, .010, [(trim_wheel(.040, .014).turn('z', 90).move(0, .004, 0), .022, .0), (label('trim', size=1.1), -.030, .040), (pin(), -.030, .010), (pin(-20), -.030, -.022), (label('kurs', size=.95), -.030, -.046)]), .045, .345)
flatp(unit_box(.112, .115, .010, [(flat_print('chastota', 1.45), .012, .032), (push(), -.040, .032), (round_knob(.0125, .015), .034, -.004), (round_knob(.0125, .015), .0, -.004), (round_knob(.0125, .015), -.034, -.004), (label('svyaz', size=1.3), 0, -.038)]), .185, .070)
flatp(unit_box(.112, .115, .010, [(flat_print('chastota', 1.45), .012, .032), (push('lampgreen'), -.040, .032), (pointer_knob(.0135, 40, False), .028, -.008), (pointer_knob(.0135, -40, False), -.022, -.008), (label('kanal', size=1.3), 0, -.042)]), .185, .195)
flatp(keyfield('punkty', 3, 5, 1.5), .185, .335)
flatp(unit_box(.112, .085, .010, [(pin(20 if i % 2 else -20, k=1.1), .040 - .0265 * i, .010) for i in range(4)] + [(label('radar', size=1.2), 0, -.022)]), .185, .468)
flatp(keyfield('pole', 6, 3, 1.75), 0, .580)

detail.__exit__(None, None, None)

for k in (1, -1):
    with edges(.4 if k < 0 else .52):
        outer = lambda z: F.wall(z, TOP, 1, .050)
        zs = np.linspace(19.15, 20.30, 6)
        add(turned(plate([(.835, zs[0])] + [(outer(z), z) for z in zs] + [(.835, zs[-1])], (), .003, HULL, .001, .06).move(0, TOP - .003, 0), k))
        m = np.array([[0, -1, 0, 0], [0, 0, 1, 0], [1, 0, 0, 0], [0, 0, 0, 1.]])
        add(turned(plate(rect(1.15, TOP - FLOOR, .002, 19.725, (TOP + FLOOR) / 2), (), .002, WALL, .0008, .08).map(m).move(.837, 0, 0), k))
        add(turned(sweep(polyline([(.835, TOP, 19.15), (.835, TOP, 20.30)], .06), [(-.0025, -.024), (-.0025, -.002), (0, .0012), (.012, .0012), (.012, 0), (0, 0), (0, -.024)], HULL, up=(0, 1, 0), worn=(1,)), k))
        add(turned(plate(rect(.29, TOP - FLOOR, .002), (), .003, WALL, .001, .08).on((.98, (TOP + FLOOR) / 2, 20.302), (0, 0, 1), (0, 1, 0)), k))
        C = lambda p, x, z, h=0.: add(p.move(x * k, TOP + h, z))
        C(unit_box(.235, .150, .010, [(pointer_knob(.0165, 30, False), .080, .030), (pointer_knob(.0165, -30, False), .030, .030), (label('kislorodn', size=1.4), .055, -.004), (star_knob(.021, BLUE, .012, 5), -.045, .024), (small_gauge('volt', .020), -.092, .026)] + [(pin(18 if i % 3 else -18, k=1.1), .090 - .026 * i, -.034) for i in range(8)] + [(label('vozduh' if k > 0 else 'klin', size=1.4), 0, -.060)], HULL), .985, 20.205)
        C(keyfield('pole', 6, 3, 2.05), .985, 20.060); C(breakers('azs', size=1.90), .985, 19.965); C(breakers('azs2', size=1.90), .985, 19.908)
        C(unit_box(.235, .115, .012, [(flat_print('chastota', 1.6), .060, .026), (label('svyaz', size=1.4), .060, -.006), (round_knob(.0125, .015), .090, -.034), (round_knob(.0125, .015), .050, -.034), (pointer_knob(.018, 45), -.030, .010), (round_knob(.0145, .015), -.086, .018), (label('gromk', size=1.2), -.086, -.010), (pin(), -.076, -.034), (pin(-20), -.098, -.034)]), .985, 19.800)
        C(lid(.225, .180, HULL), .985, 19.630); C(lid(.225, .180, HULL), .985, 19.420); C(label('bort160', size=1.6), .985, 19.525)
        j_ = lambda p, z, y, out=.075, lean=.25: add(p.map(basis((0, 0, 0), unit((-k, lean, 0)), (0, 1, 0))).move(k * F.wall(z, y, 1, out), y, z))
        j_(unit_box(.180, .110, .020, [(pin(16 if (i + k) % 3 else -16, S(PAINT, 0x4f93bd), 1.1), .066 - .022 * i, .026) for i in range(7)] + [(label('azs2', size=1.35), 0, -.002), (pointer_knob(.0125, 20, False), .056, -.032), (round_knob(.0110, .013), .010, -.032), (round_knob(.0110, .013), -.028, -.032), (push('lampgreen'), -.064, -.032)], HULL), 20.245, .855)
        j_(unit_box(.150, .090, .020, [(small_gauge('kislorod', .024), .040, .004), (label('kondic', size=1.2), -.028, .024), (pointer_knob(.013, -40, False), -.028, -.004)], HULL), 19.62, .835)
        j_(dome_lamp(.022), 20.02, 1.02, .070, -.1)
        add(conduit([(k * F.wall(19.30, y, 1, .080), y, 19.30 + .02 * math.sin(y * 9)) for y in np.linspace(.74, 1.30, 7)], .015, 11, .012, S(TRIM, 0x5a5c58)))

A, B_ = np.array((0, 1.622, 20.315)), np.array((0, 1.752, 19.985))
up_o = unit(np.cross(B_ - A, (1, 0, 0)))
up_o = up_o if up_o[1] < 0 else -up_o
head = lambda p, x, w, h=.0: add(p.move(0, h, 0).map(basis(A + unit(B_ - A) * w, up_o, B_ - A)).move(x, 0, 0))
head(plate(rect(.500, .350, .020), (), .030, HULL, .004, .05, 2), 0, .177, -.030)
for i in range(9):
    head(pin(18 if i % 4 else -18, k=1.25), .200 - .050 * i, .120)
    head(pin(18 if i % 3 else -18, k=1.25), .200 - .050 * i, .205)
head(label('klin', size=2.1), .115, .160); head(label('steklo', size=2.0), -.135, .160); head(label('vozduh', size=2.1), .120, .083); head(label('fary', size=1.8), -.080, .083); head(label('ano', size=1.8), -.160, .083)
for i in range(4):
    head(push('lampgreen', w=.036, d=.024, s=S(PAINT, 0x2f7a5c), h=.007), .072 - .048 * i, .045)
for x in (.200, .160, -.170, -.210):
    head(guard(s=S(PAINT, 0x8a2a24)), x, .262)
head(pointer_knob(.017, 30, False), .090, .262); head(pointer_knob(.017, -30, False), -.090, .262); head(label('podsvet', size=1.7), .0, .262)
head(label('komandir', size=1.7), .120, .310); head(label('pravy', size=1.7), -.120, .310)
for x in (-.235, .235):
    for w in (.018, .177, .335):
        head(screw(.0046, True), x, w)
    head(cheek(rect(.33, .10, .03, 0, -.030), .012, RIB, .003), x * 1.10, .177)


def fan(r=.058):
    """Cabin fan with rubber blades, foot at the origin, blowing along +y."""
    p = lathe([(.012, 0), (.012, .03), (.024, .040), (.026, .085), (.018, .095), (0, .096)], INK, 18, (3,))
    for i in range(3):
        a0 = i * TAU / 3
        g = grid(lambda u, v: (math.cos(a0 + (u - .5) * (1.0 + .5 * math.sin(v * math.pi))) * (.010 + r * v), .108 + .012 * (u - .5) * 2, math.sin(a0 + (u - .5) * (1.0 + .5 * math.sin(v * math.pi))) * (.010 + r * v)), 7, 7, S(BAKE, 0x3a3c3c), both=.003)
        p += g
    return p + lathe([(.012, .092), (.012, .114), (.008, .120), (0, .120)], INK, 14, (1,))


for k in (1, -1):
    z = 20.06
    add(fan().on((k * .345, F.ring(z, on_skin(.345, z), .075)[1], z), unit((k * .25, -.62, -.75))))
    path = spline([(k * .300, 1.735, 20.10), (k * .315, 1.700, 20.03), (k * .345, 1.690, 19.93), (k * .372, 1.705, 19.84), (k * .385, 1.750, 19.78)], .014)
    add(sweep(path, bar(.030, .009, .003), S(PAINT, 0xd4632a), up=(0, -1, 0), worn=()))
    add(label('nazhat', size=1.6).on((k * .345, 1.6845, 19.935), (0, -1, 0), (0, 0, -1)))

for k, i in ((1, ''), (-1, '2')):
    with edges(.4 if k < 0 else .52):
        x = k * EX
        HINGE = (x, .410, 20.185)
        add(box(.150, .180, .170, WALL, .012, 2).move(x, FLOOR, 20.185))
        add(bellows(.092, .036, .235, 9).move(x, FLOOR + .178, 20.185))
        add(stick_su(.560, S(PAINT, 0x2c3133), S(PAINT, 0x3a4144)), to='stick' + i, pivot=HINGE)
        for s, name in ((1, 'pedal_l'), (-1, 'pedal_r')):
            at = (x + s * .135, .640, 20.640)
            add(pedal_su(), to=name + i, pivot=at)
        add(tube([(x - .23, .629, 20.650), (x + .23, .629, 20.650)], .013, STEEL, 12, smooth=False))
        for s in (1, -1):
            add(box(.105, .009, .46, S(PAINT, 0x59615f), .002).move(x + s * .135, FLOOR + .002, 20.42))
        add(k36(CANVAS if k > 0 else S(CLOTH, 0x4b4d45), harness=k > 0).move(x, .660, 19.700), rails(1.02).move(x, FLOOR + .22, 19.470))
lev = P()
for i in range(4):
    x = (1.5 - i) * .042
    lev += sweep(polyline([(x, 0, 0), (x, .190, 0)], .06), bar(.017, .006, .0012), LEVER, up=(1, 0, 0), worn=EDGES) + calm(cheek(fillet([(-.020, .180), (.018, .180), (.024, .218), (.010, .236), (-.022, .230)], .007, 3), .034, WHITE, .005, seg=2).move(x, 0, 0)) + flat_print(f'dv{i + 1}', 1.55).on((x, .2085, -.0225), (0, .06, -1), (0, 1, 0))
add(lev, to='throttle', pivot=(-.130, .640, 19.795))

add(plate(rect(.62, 1.36, .10), (), .030, S(PAINT, 0x98a2a1), .006, .08, 2).on((0, .96, Z0 + .010), (0, 0, 1), (0, 1, 0)))
add(grab(.15, .045, .009, STEEL).on((.23, .98, Z0 + .042), (0, 0, 1), (0, 1, 0)), lathe([(.090, 0), (.090, .008), (.076, .012), (.074, .004), (0, .004)], [RIB, RIB, RIB, S(PAINT, 0x20282a)], 28, (1,)).on((0, 1.34, Z0 + .042), (0, 0, 1)))
for k in (1, -1):
    with edges(.4):
        add(unit_box(.38, .62, .10, [(keyfield('pole', 6, 3, 2.3), .040, .20), (small_gauge('gidro2', .034), .12, .06), (small_gauge('kislorod', .034), .03, .06), (small_gauge('volt', .034), -.06, .06), (breakers('azs', size=2.6), 0, -.05), (lid(.30, .12, HULL), 0, -.23)], HULL).on((k * .72, 1.02, Z0 + .010), (0, 0, 1), (0, 1, 0)))
        add(cable([(k * .50, .72, Z0 + .03), (k * .47, 1.05, Z0 + .035), (k * .45, 1.40, Z0 + .03), (k * .30, 1.75, Z0 + .03)], .014, None, 6, .06), cable([(k * .53, .72, Z0 + .03), (k * .50, 1.10, Z0 + .03), (k * .48, 1.45, Z0 + .03), (k * .33, 1.78, Z0 + .03)], .009, S(TRIM, 0x8b8f8a), 5, .06))

finish(c, 224, .3)
