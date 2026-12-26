"""Flight deck of the B-29. Arranged after photographs of Enola Gay (Smithsonian), Bockscar (USAF), Doc and Fifi (Wikimedia Commons)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from kit_allies import *  # noqa: E402,F403

c = start()
F, eye = Body(c.shape['fuselage']), c.eye
add, fine = c.add, lambda *p: c.add(*p, to='still+')
WALL, PANEL, FLOORS, FRAME, SEAT = S(PAINT, 0x6b7358), S(PAINT, 0x292c2d), S(PAINT, 0x5c644c), S(PAINT, 0x747c62), S(PAINT, 0x565d47)
QUILT, SHELF = S(CLOTH, 0x71735a), S(PAINT, 0x656c54)
FLOOR, RING, AFT = -.52, 8.56, 6.55
P0, P1 = .62, -.62


def spot(s, z, inset=0.):
    """Point of the skin at a quarter share from -1 (bottom) over 0 (left) and 1 (top) to 3 (bottom again)."""
    if 0 <= s <= 2:
        return arc_at(F, z, s, inset)
    m = -s if s < 0 else s - 2
    t = np.linspace(0, math.pi / 2, 25)
    p = np.array([F.ring(z, -a) for a in t])
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    a = float(np.interp(m * run[-1], run, t))
    return F.ring(z, -a if s < 0 else math.pi + a, inset)


W0, W1, WB, WT = 8.40, 7.56, .11, .51
zs = [RING + .031, 8.553, 8.512, 8.428, W0, 8.19, 7.98, 7.77, W1, 7.30, 7.05, 6.80, AFT]
half_s = [-.42, -.28, -.15, -.05, .02, .07, WB, .24, .38, WT, .57, .66, .76, .88, 1.0]
IN = .028
pts = [[spot(s, z, IN) for s in half_s] for z in zs]
v = [p for r in pts for p in r]
m = len(half_s)
faces, mats = [], []
for i in range(len(zs) - 1):
    for j in range(m - 1):
        if W1 - .001 <= zs[i + 1] and zs[i] <= W0 + .001 and WB - .001 <= half_s[j] and half_s[j + 1] <= WT + .001:
            continue
        faces.append((i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j))
        mats.append(QUILT if half_s[j] >= .60 else WALL)
skin = P(v, faces, [], mats)
skin.uv = [[(v[k][2] / .30, k % m * .55) for k in q] for q in faces]
if newell(skin.v[list(faces[0])])[0] > 0:
    skin = P(skin.v, [q[::-1] for q in skin.f], [q[::-1] for q in skin.uv], skin.mat)
add(skin, skin.mirror())
to_axis = lambda path: [unit(np.array((-p[0], -p[1], 0))) for p in path]
for z in (8.46, 7.42, 7.06, 6.72):
    path = [spot(s, z, IN) for s in np.linspace(-.40, 2.40, 34)]
    add(sweep(path, [(-.026, 0), (-.016, .022), (.016, .022), (.026, 0)], FRAME, up=to_axis(path), worn=(0, 1, 2)))
    fine(along(path, to_axis(path), lambda: rivet(.0034, FRAME), .220, 0, .0222))
for z in (7.98,):
    for lo, hi in ((-.40, WB - .03), (WT + .03, 2 - WT - .03), (2 - WB + .03, 2.40)):
        path = [spot(s, z, IN) for s in np.linspace(lo, hi, max(6, int((hi - lo) * 18)))]
        add(sweep(path, [(-.026, 0), (-.016, .022), (.016, .022), (.026, 0)], FRAME, up=to_axis(path), worn=(0, 1, 2)))
for s in (.62, .81, 1.0, 1.19, 1.38, -.10, 2.10):
    path = [spot(s, z, IN) for z in np.linspace(RING - .03, AFT + .02, 12)]
    add(sweep(path, [(-.014, 0), (-.009, .012), (.009, .012), (.014, 0)], FRAME, up=to_axis(path), worn=(0, 1, 2)))
for k in (1, -1):
    loop = [turned(P([spot(s, z, IN - .006)]), k).v[0] for s, z in fillet([(WB, W1), (WT, W1), (WT, W0), (WB, W0)], .035, 5)]
    path = [q for a, b in zip(loop, loop[1:] + loop[:1]) for q in polyline([a, b], .06)[:-1]]
    ups = [unit(np.array((-p[0], -p[1] * .5, 0))) for p in path]
    add(sweep(path, [(-.030, -.004), (-.026, .012), (.024, .012), (.030, -.020)], FRAME, up=ups, closed=True, worn=(0, 2)))
    fine(along(path, ups, lambda: screw(.0046), .150, 0, .0122))
    mid = [turned(P([spot(s, 7.98, IN - .004)]), k).v[0] for s in np.linspace(WB, WT, 10)]
    add(sweep(mid, bar(.030, .016, .002), FRAME, up=[unit(np.array((-p[0], -p[1] * .5, 0))) for p in mid], worn=EDGES))
    q = turned(P([spot(.20, 7.94, IN + .016)]), k).v[0]
    add(grab(.12, .035, .006, ALU).on(q, (-k, 0, 0), (0, 0, 1)))

Z = lambda z, inset=.012: [spot(s, z, inset) for s in np.linspace(-.50, 2.50, 64)]
ring0 = Z(RING + .030, .022)
add(frame_channel(ring0, BACK, .042, .026, FRAME, lip=.006))
fine(along(ring0, BACK, lambda: screw(.0042), .150, .006, .0002), along(ring0, BACK, lambda: rivet(.0030, FRAME), .150, -.010, .0002))
for z, w, whole in ((9.18, .034, False), (9.72, .036, False), (10.14, .030, True), (10.42, .026, True)):
    path = [spot(s, z, w / 2 + .004) for s in np.linspace(-1, 3, 73)[:-1]] if whole else [spot(s, z, w / 2 + .004) for s in np.linspace(-.50, 2.50, 60)]
    ups = [unit(np.array((-p[0], -p[1] - .06, -.9 * math.hypot(p[0], p[1])))) for p in path]
    if whole:
        add(sweep(path, bar(w, .020, .003), FRAME, up=ups, closed=True, worn=EDGES))
    else:
        add(frame_channel(path, ups, w, .016, FRAME, seal=False, lip=.005))
        fine(along(path, ups, lambda: rivet(.0032, FRAME), .120, 0, .0002))
for i in range(12):
    s = i / 3
    s = s - 4 if s > 3.01 else s
    low = i in (8, 9, 10)
    line = np.linspace(9.72 if low else RING + .06, 10.54 if i % 3 == 0 else 10.41, 10 if low else 16)
    path = [spot(s, z, .012) for z in line]
    ups = [unit(np.array((-p[0], -p[1], -.35))) if math.hypot(p[0], p[1]) > .1 else np.array(BACK, float) for p in path]
    add(sweep(path, [(-.0135, -.014), (-.0135, -.002), (-.0095, 0), (.0095, 0), (.0135, -.002), (.0135, -.014)], FRAME, up=ups, worn=(1, 3)))
    if not low:
        fine(along(path[:-3], ups[:-3], lambda: rivet(.0030, FRAME), .170, 0, .0001, .05))
add(lathe([(.030, 0), (.030, .010), (.016, .016), (0, .016)], FRAME, 16, (1,)).on((0, F.at(10.55)['y'], 10.545), BACK))

deckf = grid(lambda u, v: ((2 * u - 1) * (abs(F.wall(9.72 + (AFT - 9.72) * v, FLOOR, 1, .02))), FLOOR, 9.72 + (AFT - 9.72) * v), 10, 18, FLOORS)
add(deckf)
for x in (-.98, -.30, .30, .98):
    fine(row(lambda: rivet(.0036, FLOORS), (x, FLOOR, 6.7), (x, FLOOR, 9.55), .160))
rim = [np.array((F.wall(z, FLOOR, 1, .012), FLOOR, z)) for z in np.linspace(9.70, RING, 14)]
edge_ = sweep(rim, [(-.05, .002), (-.05, .010), (.004, .010), (.010, .004), (.010, -.03), (-.004, -.03)], FRAME, up=UP, worn=(1, 2))
add(edge_, edge_.mirror(), sweep(polyline([(-.72, FLOOR, 9.715), (.72, FLOOR, 9.715)], .1), bar(.05, .020, .003), FRAME, up=UP, worn=EDGES))
add(box(.62, .035, .85, S(PAINT, 0x77714a), .004).move(0, FLOOR, 8.95))
fine(*(row(lambda: rivet(.0036, S(PAINT, 0x77714a)), (x, FLOOR + .035, 8.56), (x, FLOOR + .035, 9.34), .130) for x in (-.29, .29)))

for lo, hi, a0, a1 in ((5.6, AFT, 0, TAU), (AFT, RING, -math.pi, 0)):
    c.shade(grid(lambda u, v: F.ring(lo + (hi - lo) * v, a0 + (a1 - a0) * u), 40, 6, GREY))
c.shade(P(v, faces, [[(0, 0)] * 4] * len(faces), [GREY] * len(faces)), P(v, faces, [[(0, 0)] * 4] * len(faces), [GREY] * len(faces)).mirror(), grid(lambda u, v: F.ring(5.6, u * TAU) * (v, v, 1), 24, 2, GREY))
c.shade(plate([(-.9, RING), (.9, RING), (.75, 9.72), (-.75, 9.72)], (), .004, GREY, .001).move(0, FLOOR - .03, 0))

o, n_ = np.array(c.shape['panel']['o']), unit(c.shape['panel']['n'])
b = Board(c)
dials = [(u, v, r) for u, v, r in b.flat if abs(u) < .4]


def rim_plain(r):
    return lathe([(r * 1.15, 0), (r * 1.10, .0060), (r * .985, .0010)], BLACK, 10, (1,))


for x, mine in ((P0, True), (P1, False)):
    shift = np.array((x - P0, 0, 0))
    lay = lambda p, u, v, h=0.: b.on(p, u, v, h).move(*shift)
    out = fillet([(-a, q) for a, q in [(-.330, -.210), (.330, -.210), (.338, .110), (.285, .178), (-.285, .178), (-.338, .110)]], [.02, .02, .03, .03, .03, .03], 4)[::-1]
    add(lay(plate(out, [ring(q * .97, -u, w, 24 if mine else 10) for u, w, q in dials], .003, PANEL, .0009, .055 if mine else .10), 0, 0, -.007), lay(plate(rect(.66, .36, .02, 0, -.02), (), .002, S(PAINT, 0x15181a), .0005, .12), 0, 0, -.06))
    for u, w, r in dials:
        add(lay(gauge_rim(r, S(BAKE, 0x1b1b1b), True, 24) if mine else rim_plain(r), u, w, -.0045))
    add(*(lay(screw(.0046, mine), u, w, -.004) for u in (-.322, .322) for w in (-.195, -.05, .095)), *(lay(screw(.0046, mine), u, .166, -.004) for u in (-.17, 0, .17)))
    add(plate(fillet([(-.355, 8.845), (.355, 8.845), (.330, 9.090), (-.330, 9.090)], .03, 4), (), .010, S(PAINT, 0x33372a), .003, .06).move(x, .318, 0))
    add(pad_roll([(x + q, .324 - .012 * (abs(q) / .35) ** 3, 8.843) for q in np.linspace(-.350, .350, 9 if mine else 5)], .0125, S(LEATHER, 0x23241f), UP, seam=mine, n=12 if mine else 7))
    for k in (1, -1):
        cheek = [(8.866, .320), (9.080, .320), (9.080, -.120), (8.800, -.120), (8.795, -.085)]
        add(plate(cheek, (), .003, S(PAINT, 0x33372a), .0008, .10).map(FLIP).move(x + k * .345 - .0015, 0, 0))
        add(sweep(polyline([(x + k * .300, -.10, 8.90), (x + k * .300, FLOOR, 8.96)], .1), bar(.055, .030, .004), WALL, up=BACK, worn=EDGES))
    add(plate(rect(.60, .40, .02), [rect(.13, .17, .03, .15, -.02), rect(.13, .17, .03, -.15, -.02)], .004, WALL, .0012, .06).on((x, -.315, 8.985), BACK, UP))
    add(sweep(polyline([(x - .30, -.115, 8.835), (x + .30, -.115, 8.835)], .06), [(-.02, 0), (-.012, .014), (.012, .014), (.02, 0)], WALL, up=BACK, worn=(0, 1, 2)))
    k = -1 if mine else 1
    bent = [(x + k * .395, FLOOR, 8.76), (x + k * .395, -.05, 8.76), (x + k * .392, .16, 8.80), (x + k * .375, .235, 8.86), (x + k * .345, .255, 8.93)]
    add(tube(bent, .0145, S(PAINT, 0x8b8345), 12, .05), lathe([(.030, 0), (.030, .005), (.018, .010)], S(PAINT, 0x8b8345), 14, (1,)).move(x + k * .395, FLOOR, 8.76))
    for q in (1, -1):
        add(tube([(x + q * .15 - .07, -.245, 9.010), (x + q * .15 + .07, -.245, 9.010)], .008, STEEL, 10, smooth=False))
        if mine:
            add(cast_pedal(S(PAINT, 0x4e5633)).turn('x', -12), to='pedal_l' if q > 0 else 'pedal_r', pivot=(x + q * .15, -.245, 8.950))
        else:
            add(cast_pedal(S(PAINT, 0x4e5633)).turn('x', -12).move(x + q * .15, -.245, 8.950))
U = lambda p, u, v_, h=0.: add(b.on(p, u, v_, h - .004))
U(label('datab29').scale(.9), .255, -.186); U(label('command').scale(.85), -.250, -.186); U(lamp('lampred', .007), -.205, -.186); U(lamp('lampgreen', .007), .200, -.186)


def column(h):
    p = lathe([(.082, 0), (.082, .010), (.064, .020), (.060, .10), (.060, h - .13), (.066, h - .12), (.066, h - .06), (.050, h - .045), (.046, h)], [S(PAINT, 0x2f3428)] * 8, 24, (1, 5))
    return p + label('boeing', size=2.0).on((0, h - .20, -.0606), BACK, UP) + every([screw(.0048).on((.060 * math.sin(a), h - .09, -.066 * math.cos(a) * .92), (math.sin(a), 0, -math.cos(a))) for a in (-.6, .6)])


def yoke(r=.172):
    """Wheel of the B-29, open at the top, three spokes; axis along -z at the origin."""
    arc = [np.array((math.cos(a) * r, math.sin(a) * r * .92, -.012)) for a in np.linspace(math.radians(128), math.radians(412), 40)]
    k = np.linspace(0, 1, 40)
    p = sweep(arc, circle(.0150, 11), S(BAKE, 0x191a1a), up=BACK, sizes=1 + .22 * ((k < .16) | (k > .84)), round_=True)
    for a in (math.radians(-90), math.radians(178), math.radians(2)):
        e = np.array((math.cos(a) * r, math.sin(a) * r * .92, -.012))
        p += sweep([np.array((0, 0, -.018)) + (e - (0, 0, -.018)) * t for t in np.linspace(.10, 1, 6)], bar(.026, .012, .003), S(PAINT, 0x202223), up=BACK, worn=EDGES)
    p += lathe([(.040, -.020), (.040, .016), (.036, .022), (.020, .025), (0, .025)], S(PAINT, 0x202223), 24, (1, 2)).on((0, 0, 0), BACK) + cap(P(), .019, .0252, 'boeing', 18).on((0, 0, 0), BACK, UP)
    p += button(.0070, RED).on((-r * .74, r * .62, -.024), unit((.1, .2, -1))) + toggle(20).scale(.8).on((r * .74, r * .62, -.026), BACK, UP)
    return p


COL = .535
add(column(COL), to='stick', pivot=(P0, FLOOR, 8.640)); add(yoke(), to='wheel', pivot=(P0, FLOOR + COL - .020, 8.575))
add(tube([(P0, FLOOR + COL - .02, 8.59), (P0, FLOOR + COL - .02, 8.655)], .022, STEEL, 14, smooth=False), to='stick')
add(column(COL), to='stick_r', pivot=(P1, FLOOR, 8.640)); add(yoke(), to='wheel_r', pivot=(P1, FLOOR + COL - .020, 8.575))
add(tube([(P1, FLOOR + COL - .02, 8.59), (P1, FLOOR + COL - .02, 8.655)], .022, STEEL, 12, smooth=False), to='stick_r')

X0, TOP = .985, -.055
for k in (1, -1):
    mine = k > 0
    zz = np.linspace(8.52, 7.72, 7)
    topo = [(X0, 8.52), *((F.wall(z, TOP, 1, .040), z) for z in zz), (X0, 7.72)]
    add(turned(plate(topo[::-1], (), .004, SHELF, .0014, .035).move(0, TOP - .004, 0), k))
    m2 = np.array([[0, -1, 0, 0], [0, 0, 1, 0], [1, 0, 0, 0], [0, 0, 0, 1.]])
    add(turned(plate(rect(.80, TOP - FLOOR, .004, 8.12, (TOP + FLOOR) / 2), (), .003, SHELF, .0009, .08).map(m2).move(X0 + .003, 0, 0), k))
    add(turned(grid(lambda u, w: (X0 + (F.wall(8.52, TOP - (TOP - FLOOR) * w, 1, .04) - X0) * u, TOP - .003 - (TOP - FLOOR) * w, 8.519), 5, 6, SHELF, both=.003), k))
    add(turned(sweep(polyline([(X0, TOP, 7.72), (X0, TOP, 8.52)], .05), [(-.004, -.03), (-.004, -.002), (0, .002), (.024, .002), (.024, 0), (0, 0), (0, -.03)], SHELF, up=UP, worn=(1,)), k))
    fine(turned(row(lambda: rivet(.0030, SHELF), (X0 + .013, TOP + .002, 7.74), (X0 + .013, TOP + .002, 8.50), .078), k), turned(row(lambda: rivet(.0030, SHELF), (X0 - .004, TOP - .018, 7.74), (X0 - .004, TOP - .018, 8.50), .078, (-1, 0, 0)), k))
    disc_ = lathe([(.150, -.012), (.156, -.006), (.156, .010), (.150, .014), (.110, .010), (.060, .012), (.030, .020), (.030, .034), (0, .036)], [S(PAINT, 0x2b2e2d)] * 8, 40, (1, 2, 6)) + every([box(.006, .006, .070, S(PAINT, 0x363a38), .001).move(0, .010, .105).turn('y', a) for a in range(0, 360, 30)])
    add(turned(disc_.turn('z', 90).move(X0 - .014, -.215, 8.300), k), turned(lathe([(.008, .034), (.008, .050), (.012, .054), (.012, .080), (0, .084)], BLACK, 12, (3,)).turn('z', 90).move(X0 - .014, -.215 + .110, 8.300), k))
    add(turned(label('elevtrim', size=1.6).on((X0 - .0008, -.460, 8.300), (-1, 0, 0), UP), k) if mine else label('elevtrim', size=1.6).on((-X0 + .0008, -.460, 8.300), (1, 0, 0), UP))
L = lambda p, x, z, h=0.: add(p.move(x, TOP + h, z))
TX, TZ = 1.105, 8.345
L(drum_quadrant(.260, .150, .070, 4, S(PAINT, 0x2f3234)), TX, TZ)
grip4 = P()
for i in range(4):
    x = (1.5 - i) * .0335
    grip4 += sweep(polyline([(x, 0, 0), (x, .130, 0)], .05), bar(.008, .012, .001), S(PAINT, 0x596035), up=(0, 0, 1), worn=EDGES) + box(.029, .034, .030, S(BAKE, 0x1b1c1c), .006, 2).move(x, .118, 0) + label(f'num{i + 1}', size=1.7).move(x, .1522, 0)
add(grip4, to='throttle', pivot=(TX, TOP + .012, TZ))
L(label('throttleus', size=1.6).turn('y', 90), TX + .100, TZ); L(label('turbo', size=1.5), TX, TZ - .172)
L(plate(rect(.200, .200, .012), (), .008, PANEL, .002, .04, 2), 1.105, 8.040)
for i in range(4):
    L(round_knob(.0120, .016), 1.045 + .040 * i, 8.095, .008); L(label(f'num{i + 1}', size=1.1), 1.045 + .040 * i, 8.120, .008)
L(pointer_knob(.0210, 35), 1.060, 8.010, .008); L(pointer_knob(.0210, -50), 1.145, 8.010, .008); L(label('interph', size=1.4), 1.100, 7.965, .008)
L(small_gauge('oxy', .034), 1.065, 7.860); L(small_gauge('psi', .034), 1.160, 7.860); L(label('oxygen', size=1.5), 1.112, 7.805)
add(conduit([(1.17, TOP + .01, 7.90), (1.20, TOP + .05, 7.86), (1.22, TOP + .03, 7.75), (1.20, TOP - .12, 7.68), (1.10, -.36, 7.66), (.98, -.44, 7.70)], .0160, 11, .016, S(TRIM, 0x4a5436)))
R = lambda p, x, z, h=0.: add(p.move(-x, TOP + h, z))
R(plate(rect(.210, .260, .012), (), .008, PANEL, .002, .05, 2), 1.110, 8.330)
for i in range(4):
    for j in range(2):
        R(toggle(22 if (i + j) % 2 else -22), 1.050 + .040 * i, 8.390 - .070 * j, .008)
R(label('switchus', size=1.5), 1.110, 8.430, .008); R(label('turbo', size=1.4), 1.110, 8.270, .008)
R(disc_box(.19, .10, .24, BLACK), 1.120, 8.000)

A0, A1, AH = 8.330, 7.700, -.215
for k in (1, -1):
    add(plate([(A0, FLOOR), (A0, AH - .05), (A0 - .06, AH), (A1, AH), (A1, FLOOR)], (), .003, SHELF, .0009, .10).map(FLIP).move(k * .165 - .0015, 0, 0))
add(plate(rect(.330, A0 - A1 - .06, .004, 0, (A0 + A1 - .06) / 2), (), .004, SHELF, .0012, .05).move(0, AH - .002, 0), grid(lambda u, w: (.165 - .33 * u, AH - (AH - FLOOR) * w, A0 - .055 * (1 - min(1, w * 5))), 4, 7, SHELF, both=.003))
aisle = plate(rect(.300, .420, .012), (), .010, PANEL, .0025, .05, 2) + every([screw(.0050).move(x, .010, z) for x in (-.138, .138) for z in (-.198, 0, .198)])
aisle += label('autopilot', size=2.2).move(0, .010, .178) + label('feather', size=2.0).move(.0, .010, -.050) + label('propus', size=1.9).move(.0, .010, .030)
aisle += every([round_knob(.0125, .017).move(-.105 + .042 * i, .010, .142) for i in range(6)] + [lamp('lampgreen' if i % 2 else 'lampyellow', .0062).move(-.105 + .042 * i, .010, .108) for i in range(6)])
aisle += every([toggle(24 if i % 2 else -24).move(-.090 + .060 * i, .010, .070) for i in range(4)] + [toggle(-24).move(-.090 + .060 * i, .010, -.005) for i in range(4)])
aisle += every([lathe([(.020, 0), (.020, .006), (.0165, .008)], BLACK, 16, (1,)).move(-.090 + .060 * i, .010, -.092) + lathe([(.0150, 0), (.0150, .014), (.013, .017), (0, .016)], RED, 16, (1,)).move(-.090 + .060 * i, .014, -.092) for i in range(4)])
aisle += every([toggle(24 if i % 3 else -24).scale(.9).move(-.096 + .064 * i, .010, -.150) for i in range(4)])
add(aisle.move(0, AH + .002, 8.020))
handle = tube([(-.060, 0, 0), (-.060, .19, 0), (-.066, .25, .0), (-.050, .285, 0), (.050, .285, 0), (.066, .25, 0), (.060, .19, 0), (.060, 0, 0)], .0095, S(PAINT, 0x9c2219), 10, .025) + sweep(polyline([(-.048, .285, 0), (.048, .285, 0)], .03), circle(.0150, 12), S(BAKE, 0x1a1a1a), up=UP)
add(handle.turn('x', -10).move(0, AH, 8.300), label('emerbrake', size=1.9).move(0, AH + .003, 8.250))

add(box(.24, .060, .20, S(PAINT, 0x4d5535), .006).move(0, -.46, 9.93))
sight = box(.150, .120, .130, S(PAINT, 0x202324), .016, 3) + lathe([(.062, 0), (.062, .020), (.055, .028), (.055, .060), (.044, .070), (0, .070)], S(PAINT, 0x202324), 26, (1, 3)).move(0, .115, .010)
sight += lathe([(.024, 0), (.024, .060), (.030, .065), (.030, .092), (.022, .096), (.020, .090), (0, .090)], [BLACK, BLACK, RUBBER, RUBBER, RUBBER, S(PRINT)], 18, (1,)).on((.020, .175, -.030), unit((0, .8, -.6)))
sight += round_knob(.022, .020).on((-.075, .060, 0), (-1, 0, 0)) + round_knob(.018, .022).on((.075, .070, .02), (1, 0, 0)) + round_knob(.014, .018).on((.075, .035, -.03), (1, 0, 0)) + lathe([(.020, 0), (.020, .10), (.024, .102), (.024, .12), (0, .12)], S(METAL, 0x8d8f8e), 16, (1, 2)).on((-.03, .030, .060), (0, 0, 1))
add(sight.move(0, -.400, 9.920), cable([(.05, -.33, 9.99), (.12, -.38, 9.98), (.20, -.47, 9.90), (.26, FLOOR, 9.70)], .006))
bomb = plate(rect(.230, .260, .010), (), .010, PANEL, .0025, .05, 2) + label('bombus', size=2.2).move(0, .010, .108) + every([small_gauge(q, .034).move(x, .010, .045) for q, x in (('amps', .055), ('psi', -.055))]) + every([toggle(22 if i % 2 else -22).move(-.080 + .040 * i, .010, -.030) for i in range(5)] + [lamp('lampred' if i % 2 else 'lampgreen', .006).move(-.080 + .040 * i, .010, -.072) for i in range(5)]) + label('armus', size=1.8).move(0, .010, -.104)
at = spot(-.05, 9.42, .10)
add(bomb.on(at, unit((-.9, .25, -.45)), UP), box(.05, .20, .05, WALL, .004).on(at + (.03, -.12, .02), UP), sweep(polyline([at + (.03, -.02, .02), (at[0] - .06, FLOOR, at[2] - .05)], .1), bar(.04, .02, .003), WALL, up=(-1, 0, 0), worn=EDGES))
add(cushion(.36, .32, .07, S(LEATHER, 0x3b3a30), 14, 12, 0, sag=.3).move(0, FLOOR + .115, 9.330), box(.34, .115, .30, SHELF, .006).move(0, FLOOR, 9.330))

for x in (P0, P1):
    seat(c, (x, -.250, 7.900), SEAT, w=.46, floor=FLOOR, back_s=S(CLOTH, 0x59594a), web=S(TRIM, 0x8d8668), cushion_s=S(CLOTH, 0x5c5d4c), belts=x > 0, near=x > 0)
    hm = basis((x, -.18, 7.700), unit((0, .09, 1)), UP)
    add(head_plate(fillet([(-.250, 0), (.250, 0), (.255, .500), (.170, .840), (-.170, .840), (-.255, .500)], [.03, .03, .10, .12, .12, .10], 7), S(PAINT, 0x585f49), .012, [(k * q, z) for k in (1, -1) for q, z in ((.225, .15), (.225, .45), (.165, .72))], .06).map(hm))
    add(head_pad(.230, .175, .055, S(LEATHER, 0x34322a), straps=False).move(0, .012, .735).map(hm))
    back = plate(rect(.40, .50, .03, 0, .30), (), .02, S(CLOTH, 0x59594a), .006, .08).move(0, -.022, 0).map(hm)
    add(back)
    for k in (1, -1):
        add(sweep(polyline([(x + k * .235, -.02, 7.80), (x + k * .235, -.02, 8.10)], .05), bar(.040, .020, .004), S(LEATHER, 0x34322a), up=UP, worn=()), tube([(x + k * .235, -.03, 7.82), (x + k * .235, -.20, 7.78)], .010, SEAT, 10, smooth=False), tube([(x + k * .235, -.03, 8.06), (x + k * .235, -.20, 7.96)], .010, SEAT, 10, smooth=False))

bulk = end_disc(F, AFT, .03, WALL, n=48)
add(bulk)
for y, r, col in ((-.10, .345, S(PAINT, 0x555d38)), (.86, .300, S(PAINT, 0x0e1010))):
    add(lathe([(r + .060, 0), (r + .060, .014), (r + .010, .022), (r, .018), (r, .006)], FRAME, 44, (1, 2)).on((0, y, AFT), (0, 0, 1)), plate(ring(r, n=40), (), .004, col, .001, .10).on((0, y, AFT + .002), (0, 0, 1)))
    fine(*(rivet(.0050, ALU).on((math.cos(a) * (r + .042), y + math.sin(a) * (r + .042), AFT + .0185), (0, 0, 1)) for a in np.linspace(0, TAU, 17)[:-1]))
add(tube([(-.09, -.06, AFT + .03), (.09, -.14, AFT + .03)], .012, STEEL, 10, smooth=False), lathe([(.035, 0), (.035, .02), (.02, .03), (0, .03)], STEEL, 18, (1,)).on((0, -.10, AFT + .006), (0, 0, 1)))
for x in (-.75, .75):
    add(sweep([np.array((x, y, AFT + .002)) for y in np.linspace(FLOOR, .95, 10)], [(-.024, 0), (-.015, .020), (.015, .020), (.024, 0)], FRAME, up=(0, 0, 1), worn=(0, 1, 2)))
eng = plate(rect(.62, .74, .02), (), .004, PANEL, .0012, .06)
for i in range(4):
    for j in range(5):
        eng += cap(lathe([(.060, 0), (.055, .005), (.050, .002)], BLACK, 12, (1,)), .050, .002, ('psi', 'amps', 'oxy')[(i + j) % 3], 12).move(-.215 + .143 * i, .004, .28 - .125 * j)
eng += every([toggle(22 if i % 2 else -22).move(-.24 + .120 * i, .004, -.33) for i in range(5)])
add(eng.on((-1.00, .16, 7.13), unit((1, .0, -.45)), UP), box(.30, .05, .62, SHELF, .006).on((-.97, -.30, 7.12), UP, unit((.45, 0, 1))))
add(box(.42, .03, .62, SHELF, .004).move(1.06, -.02, 6.98), *(disc_box(.30, .19, .17, BLACK).move(1.08, .010, 6.80 + .19 * i) for i in range(3)), disc_box(.30, .16, .40, S(PAINT, 0x2f3236)).move(1.06, FLOOR, 6.95))
for i in range(3):
    add((pointer_knob(.020, 30 * i, False).move(-.045, 0, .02) + pointer_knob(.020, -40 * i, False).move(.045, 0, .02) + label(('command', 'liaison', 'interph')[i], size=1.6).move(0, .003, -.045)).on((.929, .105, 6.80 + .19 * i), (-1, 0, 0), UP))

yr = lambda z: F.at(z)['y'] + F.at(z)['t']
over = plate(rect(.52, .20, .012), (), .040, PANEL, .003, .06, 2) + every([toggle(22 if i % 2 else -22).move(-.200 + .100 * i, .040, .030) for i in range(5)] + [round_knob(.013, .016).move(-.180 + .120 * i, .040, -.045) for i in range(4)]) + label('switchus', size=2.6).move(0, .040, .072) + label('recog', size=1.8).move(-.12, .040, -.082) + label('alarmus', size=1.8).move(.14, .040, -.082)
add(over.on((0, yr(8.20) - .075, 8.200), unit((0, -1, -.25)), (0, 0, 1)))
for k in (1, -1):
    pipe = [spot(1 - k * .30, z, .085) for z in np.linspace(8.50, 6.60, 9)]
    add(tube(pipe, .020, S(METAL, 0x9b9d98), 9, .24), tube([spot(1 - k * .24, z, .070 + .006 * math.sin(z * 11)) for z in np.linspace(8.50, 6.60, 12)], .010, RUBBER, 6, .12), tube([spot(1 - k * .265, z, .066 + .005 * math.cos(z * 9)) for z in np.linspace(8.50, 6.60, 12)], .007, S(PAINT, 0x2a2d2c), 6, .12))
    for z in (8.36, 7.62, 6.90):
        q = spot(1 - k * .30, z, .060)
        add(clip(.020).on(q, unit((-q[0], -q[1], 0)), (0, 0, 1)))
    lamp_ = lathe([(.022, 0), (.022, .008), (.016, .012), (.016, .035), (.026, .050), (.026, .075), (.022, .078), (.020, .070), (0, .070)], [BLACK] * 7 + [S(PAINT, 0xc8c2a4)], 18, (1, 4))
    q = spot(1 - k * .52, 8.34, .050)
    add(lamp_.on(q, unit((-q[0], -q[1], .3))))
    wire = [(k * 1.26, .06, 8.50), (k * 1.27, .05, 8.2), (k * 1.31, .05, 7.8), (k * 1.34, .06, 7.4), (k * 1.36, .05, 6.7)]
    add(tube(wire, .012, RUBBER, 8, .10), tube([np.array(q) + (0, .030, 0) for q in wire], .009, S(METAL, 0x9b9d98), 7, .12))

finish(c, 224, .22)
