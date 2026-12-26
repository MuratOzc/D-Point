"""Parts of the Soviet and American cockpits of the war, and the steps every single-seater shares. Same frame and habits as kit.py."""
from kit import *  # noqa: F401,F403

UP, BACK = (0, 1, 0), (0, 0, -1)
FLIP = np.array([[0, 1, 0, 0], [0, 0, 1, 0], [1, 0, 0, 0], [0, 0, 0, 1.]])
OLIVE, CORD, YELLOW_PIPE, RED_PIPE = S(PAINT, 0x5d6032), S(CLOTH, 0x8f7450), S(PAINT, 0xc99a1f), S(PAINT, 0x8a1f1a)


def turned(p, side):
    return p if side > 0 else p.mirror()


def arc_at(b, z, s, inset=0.):
    """Point of an outline at the share `s` of a quarter as in ringAngle of build.ts: 0 left, 1 top."""
    t = np.linspace(0, math.pi / 2, 25)
    p = np.array([b.ring(z, a) for a in t])
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    a = float(np.interp((s if s <= 1 else 2 - s) * run[-1], run, t))
    return b.ring(z, a if s <= 1 else math.pi - a, inset)


def sill_angle(b, z, y):
    """Angle of an outline at a height."""
    t = np.linspace(0, math.pi / 2, 200)
    return float(np.interp(y, [b.ring(z, a)[1] for a in t], t))


def shell(c, F, z0, z1, top, low, wall, ribs, strings, inset=.024, nu=36, nv=16):
    """Both side walls with frames and stringers."""
    x = lambda z, y: F.wall(z, y, 1, inset)
    half = grid(lambda u, v: (x(z0 + (z1 - z0) * u, top + (low - top) * v), top + (low - top) * v, z0 + (z1 - z0) * u), nu, nv, wall)
    ups, small = (-1, 0, 0), []
    for z in ribs:
        path = [np.array((x(z, y), y, z)) for y in np.linspace(top - .01, low + .03, 14)]
        half += sweep(path, [(-.020, 0), (-.012, .001), (-.010, .017), (.010, .017), (.012, .001), (.020, 0)], wall, up=ups, worn=(1, 2, 3))
        small += [along(path, ups, lambda: rivet(.0024, wall), .036, q, .001) for q in (-.016, .016)]
    for y in strings:
        path = [np.array((x(z, y), y, z)) for z in np.linspace(z1 + .02, z0 - .01, 24)]
        half += sweep(path, [(-.013, 0), (-.013, .0015), (.0, .0015), (.0, .016), (.0015, .016), (.0015, 0)], wall, up=ups, worn=(3,))
        small.append(along(path, ups, lambda: rivet(.0024, wall), .034, -.007, .0015))
    c.add(half, half.mirror())
    c.add(*(turned(p, k) for p in small for k in (1, -1)), to='still+')


def across(F, z, top, low, s, inset=.02, n=14):
    """A bulkhead that fills the fuselage at one place, seen from both sides."""
    one = grid(lambda u, v: ((2 * u - 1) * F.wall(z, top + (low - top) * v, 1, inset), top + (low - top) * v, z), n, n, s)
    if newell(one.v[list(one.f[len(one.f) // 2])])[2] > 0:
        one = P(one.v, [q[::-1] for q in one.f], [q[::-1] for q in one.uv], one.mat)
    return one.move(0, 0, -.001) + P(one.v, [q[::-1] for q in one.f], [q[::-1] for q in one.uv], one.mat).move(0, 0, .001)


def wells(floor, z0, z1, x, s, w=.13):
    """Pressed foot wells in the floor, one for each foot."""
    out = []
    for k in (1, -1):
        for j in range(2):
            a, b = z0 + (z1 - z0) * j / 2 + .015, z0 + (z1 - z0) * (j + 1) / 2 - .015
            loop = [np.array((k * x + p, floor + .0004, q)) for p, q in fillet(rect(w, abs(b - a), 0, 0, (a + b) / 2), w * .42, 6)]
            out.append(sweep(loop, [(-.007, 0), (-.003, .004), (.003, .004), (.007, 0)], s, up=UP, worn=(1,), closed=True))
    return every(out)


def darkness(c, F, z0, z1, a, b, sill):
    """The skin that keeps the light out: closed before z1 and behind z0, open above between them."""
    s = GREY
    for lo, hi, a0, a1 in ((a, z0, 0, TAU), (z1, b, 0, TAU), (z0, z1, math.pi, TAU)):
        c.shade(grid(lambda u, v: F.ring(lo + (hi - lo) * v, a0 + (a1 - a0) * u), 40, 8, s))
    for k in (1, -1):
        c.shade(turned(grid(lambda u, v: (F.wall(z0 + (z1 - z0) * u, sill * v, 1, .004), sill * v, z0 + (z1 - z0) * u), 16, 6, s), k))
    for z in (a, b):
        c.shade(grid(lambda u, v: F.ring(z, u * TAU) * (v, v, 1), 24, 2, s))


def hood_rail(c, G, sill, z0, z1, s, bright=S(METAL, 0x6e7476), out=.072, drop=.05, roll=False):
    """Sill with the rail the hood slides in; `out` and `drop` reach over the edge of the opening."""
    path = [np.array((G.wall(z, sill, 1), sill, z)) for z in np.linspace(z0, z1, 26)]
    sec = [(-.034, -.060), (-.034, -.004), (-.031, .000), (-.026, .000), (-.023, -.004), (-.023, -.014), (.002, -.014), (.002, .002), (.005, .006), (.014, .006), (out, -drop), (out - .010, -drop - .012)]
    kinds = [s, s, s, s, bright, S(METAL, 0x5c6163), bright, s, s, s, s, s]
    for k in (1, -1):
        c.add(turned(sweep(path, sec, kinds, up=UP, worn=(1, 2, 3, 7, 8)), k))
        c.add(turned(along(path, UP, lambda: rivet(.0026, s), .034, (.014 + out) / 2, (.006 - drop) / 2 - .0004), k), turned(along(path, UP, lambda: rivet(.0024, s), .040, -.0338, -.030), k), to='still+')


def skirt(c, F, G, s, sill, z0, z1, open_=.5, mat=GREY, n=24):
    """Sheet between the foot of a narrow canopy and the edge of the opening in the fuselage at the quarter share `open_`."""
    def at(u, v):
        z = z0 + (z1 - z0) * u
        e = arc_at(F, z, open_ - .012)
        a = np.array((min(G.wall(z, sill, 1) - .012, e[0] - .01), sill - .004, z))
        return a + (e - a) * v + np.array((0, .010 * math.sin(math.pi * v), 0))
    p = grid(at, n, 5, mat, both=.002)
    c.add(turned(p, s))
    line = [at(u, .55) for u in np.linspace(.02, .98, 24)]
    c.add(turned(along(line, UP, lambda: rivet(.0026, mat), .036, 0, .0004), s), to='still+')


def end_disc(F, z, inset, s, low=-math.pi / 2, n=40):
    """Round bulkhead that fills the whole fuselage, seen from ahead."""
    m = np.array((0, F.at(z)['y'], z))
    p = grid(lambda u, v: m + (F.ring(z, low + u * TAU, inset) - m) * v, n, 5, s)
    return p if newell(p.v[list(p.f[-1])])[2] > 0 else P(p.v, [q[::-1] for q in p.f], [q[::-1] for q in p.uv], p.mat)


class Board:
    """Instrument panel: lays parts out in u (to the right of the pilot) and v (up) on the plane the game draws its dials on."""
    def __init__(self, c):
        self.c, o = c, c.shape['panel']
        self.o, self.n = np.array(o['o']), unit(o['n'])
        self.up = unit(np.array(UP) - self.n * self.n[1])
        dials = [(np.array(d['p']), d['r']) for d in c.shape['dials']]
        self.flat = [(-(p - self.o)[0], float((p - self.o) @ self.up), r) for p, r in dials]

    def on(self, p, u, v, h=0.):
        return p.map(basis((0, 0, 0), self.n, self.up)).move(*(self.o + np.array((-1, 0, 0)) * u + self.up * v + self.n * h))

    def put(self, p, u, v, h=0., to='still'):
        self.c.add(self.on(p, u, v, h), to=to)

    def sheet(self, outline, s, h=0., holes=True, r=.012, th=.003, dice=.03, inside=None):
        """Sheet of the panel, outline in (u, v), its face at height h; dials that lie on it get holes."""
        ps = fillet([(-a, b) for a, b in outline], r, 5)[::-1]
        cut = [ring(q * .97, -u, v, 20) for u, v, q in self.flat if holes and (inside is None or inside(u, v))]
        self.put(plate(ps, cut, th, s, .0009, dice), 0, 0, h - th)

    def bolts(self, at, h=0., r=.0042, key='screw'):
        self.c.add(*(self.on(screw(r, True, key), u, v, h) for u, v in at))


def gauge_rim(r, s=BLACK, square=False, n=26):
    """Rim of a dial the game draws. Square: American flange with a screw in each corner."""
    if not square:
        return bezel(r, s)
    p = lathe([(r * 1.09, .003), (r * 1.09, .0062), (r * 1.05, .0074), (r * 1.0, .0072), (r * .985, .0056), (r * .985, .0005)], s, n, (1, 2))
    w = r * 2.26
    p += plate(rect(w, w, r * .30, n=4), (ring(r * 1.05, n=n),), .0042, s, .0009)
    return p + every([screw(r * .085 + .0008).move(x * w * .41, .0042, z * w * .41) for x in (-1, 1) for z in (-1, 1)])


def dash_roll(c, pts, r, s, up=BACK):
    c.add(pad_roll(pts, r, s, up))


def harness(c, at, web=WEB, wide=.046, lean=12, top=.50, back=.052):
    """Seat belts of a seat whose pan starts at `at`: over the back rest, down the cushion, lap belts across the pan, ends on the cushion."""
    x0, y0, z0 = at
    for k in (1, -1):
        sh = spline([np.array((x0, y0, z0)) + q for q in ((k * .062, top + .085, -.155), (k * .064, top + .07, -.105), (k * .070, .505, -.058), (k * .085, .335, -.018), (k * .100, .165, .025), (k * .108, .087, .075), (k * .098, .073, .18), (k * .075, .075, .28))], .014)
        ups = [unit((0, max(.05, min(1, 1.5 - 4 * (y - y0 - .015))) if z > z0 else .22 if y < y0 + .535 else .9, .9 if y < y0 + .535 else .3)) for _, y, z in sh]
        c.add(belt(sh, ups, wide, web), buckle().turn('x', 12).move(x0 + k * .072, y0 + .075, z0 + .295))
        lap = spline([np.array((x0, y0, z0)) + q for q in ((k * .198, -.020, .065), (k * .199, .035, .080), (k * .178, .081, .110), (k * .120, .069, .210), (k * .070, .071, .300), (k * .055, .063, .370), (k * .052, .031, .408), (k * .054, -.025, .416))], .012)
        ups = [unit((-k * (1 if abs(x - x0) > .19 else .25), .2 if y < y0 + .035 and z > z0 + .39 else 1, 1 if z > z0 + .38 else 0)) for x, y, z in lap]
        c.add(belt([p + np.array((0, .006, 0)) for p in lap], ups, wide + .002, S(TRIM, web.hex)))
        c.add((harness_lock() if k > 0 else buckle(.058, .040)).turn('y', k * 24).move(x0 + k * .062, y0 + .081, z0 + .322))


def seat(c, at, s, w=.392, cushion_s=CANVAS, back_s=None, floor=-.4, web=WEB, belts=True, h=.50, near=True):
    """Pressed seat with cushions, belts and the tubes it stands on."""
    x, y, z = at
    c.add(bucket_seat(w, .40, h, 12, s).move(*at))
    c.add(cushion(w * .855, .325, .052, cushion_s, 18 if near else 7, 18 if near else 7, 0, sag=.35, edge=S(cushion_s.layer, 0x57553d)).move(x, y + .008, z + .185))
    if back_s:
        a = math.radians(12)
        c.add(cushion(.300, h * .74, .040, back_s, 16 if near else 6, 28 if near else 10, 6 if near else 0, True, .12).map(basis((0, 0, 0), (0, math.sin(a), math.cos(a)), UP)).move(x, y + h * .57, z - .052))
    if belts:
        harness(c, at, web)
    for k in (1, -1):
        c.add(tube([(x + k * .150, y + h, z - .125), (x + k * .150, y + .135, z - .03), (x + k * .165, y - .015, z), (x + k * .165, floor, z + .02)], .0125, s, 12, .04))


def box_console(c, F, side, inner, top, floor, z0, z1, s, inset=.026, dice=.024):
    """Side console: top sheet, side sheet, folded edge with rivets. z0 is its front, z1 its rear end."""
    wide = lambda z: F.wall(z, top, 1, inset)
    zs = np.linspace(z0, z1, 5)
    c.add(turned(plate([(inner, z0), *((wide(z), z) for z in zs), (inner, z1)][::-1], (), .003, s, .0012, dice).move(0, top - .003, 0), side))
    m = np.array([[0, -1, 0, 0], [0, 0, 1, 0], [1, 0, 0, 0], [0, 0, 0, 1.]])
    h = top - floor
    c.add(turned(plate(rect(abs(z1 - z0), h, .004, (z0 + z1) / 2, floor + h / 2), (), .002, s, .0008, .055).map(m).move(inner + .002, 0, 0), side))
    c.add(turned(sweep(polyline([(inner, top, z1), (inner, top, z0)], .03), [(-.0025, -.022), (-.0025, -.002), (0, .0012), (.018, .0012), (.018, 0), (0, 0), (0, -.022)], s, up=UP, worn=(1,)), side))
    c.add(turned(sweep(polyline([(inner, top - .001, z0), (wide(z0), top - .001, z0)], .04), bar(.004, .03, .0008), s, up=UP), side))
    c.add(turned(grid(lambda u, v: (inner + (F.wall(z0, top - h * v, 1, inset) - inner) * u, top - .002 - h * v, z0 - .001), 6, 8, s, both=.002), side))
    rows = [row(lambda: rivet(.0024, s), (inner + .011, top + .0012, z1 + .01), (inner + .011, top + .0012, z0 - .01), .032), row(lambda: rivet(.0024, s), (inner - .0025, top - .013, z1 + .01), (inner - .0025, top - .013, z0 - .01), .032, (-1, 0, 0))]
    c.add(*(turned(p, side) for p in rows), to='still+')


def wall_lines(c, F, side, y, z0, z1, *lines, inset=.036, clips=()):
    """Pipes and cables along a wall: lines = (dy, radius, S or None for a braided loom)."""
    for i, (dy, r, s) in enumerate(lines):
        pts = [(F.wall(z, y + dy, 1, inset) * side, y + dy + .004 * math.sin(z * 9 + i), z) for z in np.linspace(z0, z1, 9)]
        c.add(cable(pts, r) if s is None else tube(pts, r, s, 8, .05))
    for z in clips:
        dy, r, _ = lines[0]
        c.add(clip(r).on((F.wall(z, y + dy, 1, inset - r) * side, y + dy, z), (-side, 0, 0), (0, 0, 1)))


def loop_stick(h=.62, s=OLIVE, w=.150, tall=.190):
    """Soviet stick of the Il-2: flat olive column, corded loop with two firing buttons and the brake lever. Hinge at the origin."""
    y0 = h - tall
    p = sweep(polyline([(0, .10, 0), (0, y0 * .55, 0), (0, y0 + .035, -.004)], .04), bar(.046, .034, .004), s, up=BACK, worn=EDGES)
    p += lathe([(.028, .0), (.028, .035), (.020, .05), (.020, .11), (.026, .115), (.026, .125)], [STEEL, STEEL, ALU, ALU, STEEL], 16, (1, 3))
    p += every([screw(.0042).on((0, y, -.0172), BACK, UP) for y in np.linspace(.15, y0 + .015, 6)])
    half = [(0, y0 + .020), (w * .24, y0 + .040), (w * .47, y0 + tall * .42), (w * .50, y0 + tall * .72), (w * .40, y0 + tall * .95), (w * .20, h), (0, h)]
    loop = [(x, y, -.006 - .10 * (y - y0)) for x, y in half] + [(-x, y, -.006 - .10 * (y - y0)) for x, y in half[-2:0:-1]]
    line = spline(loop, .0075, True)
    n = len(line)
    p += sweep(line, circle(.0115, 9), CORD, up=BACK, closed=True, sizes=[1 + (.075 if i % 2 else -.03) for i in range(n)], round_=True)
    for k in (1, -1):
        at = np.array((k * w * .22, h + .004, -.006 - .10 * tall))
        p += (lathe([(.0165, 0), (.0165, .006), (.0150, .008), (.0150, .020), (.0125, .0225)], BAKELITE, 18, (1, 3)) + lathe([(.0085, .0215), (.0085, .027), (.0070, .0285), (0, .0282)], RED if k > 0 else BLACK, 14, (1,))).on(at + (0, -.006, -.004), unit((0, .55, -1)))
        p += box(.026, .014, .026, BAKELITE, .004, 2).move(at[0], h - .006, at[2] + .006)
    p += box(.036, .046, .006, S(TRIM, 0x77736a), .002).on((0, y0 + tall * .55, -.016), BACK, UP) + box(.010, tall * .55, .006, STEEL, .002).move(0, y0 + .02, -.014)
    p += lathe([(.0085, 0), (.0085, .012), (.0065, .020), (0, .021)], RED, 12, (1,)).on((0, y0 + .036, -.018), unit((0, .9, -.4)))
    for x, s2 in ((.012, S(METAL, 0x9a8156)), (-.012, S(METAL, 0x9a8156)), (.027, None), (-.028, None)):
        p += tube([(x, y0 + .01, -.021 if s2 else .01), (x * 1.1, y0 * .6, -.023 if s2 else .012), (x * 1.7, .12, -.03), (x * 2.2, .03, -.05)], .0022 if s2 else .0045, s2 or S(TRIM, 0x7d7360), 6, .04, None if s2 else 'braid')
    return p


def grip_stick(h=.56, s=BAKELITE, column=S(PAINT, 0x5b6a70), kind='su', wrap=None):
    """Stick with an upright grip. 'su': two buttons and brake lever; 'us': pistol grip with trigger and bomb button. Hinge at the origin."""
    y0 = h - .150
    p = lathe([(.024, .0), (.024, .05), (.0165, .06), (.0165, y0 * .55), (.020, y0 * .56), (.020, y0 * .62), (.0165, y0 * .63), (.0155, y0 - .012), (.021, y0 - .010), (.021, y0 + .004)], [STEEL, STEEL, column, column, STEEL, STEEL, column, STEEL, STEEL], 18, (0, 4, 7))
    t = np.linspace(0, 1, 17)
    path = [np.array((0, y0 + .118 * a, -.016 * math.sin(a * math.pi * .8) + .012 * a)) for a in t]
    sec = [(math.cos(a) * .0165, math.sin(a) * .0205 + (.0022 * math.cos(3 * a))) for a in np.linspace(0, TAU, 19)[:-1]]
    bumps = .035 * np.abs(np.sin(t * math.pi * 4)) if kind == 'us' else .02 * np.sin(np.arange(17) * 2.2)
    p += sweep(path, sec, wrap or s, up=(0, 0, 1), sizes=.96 + .10 * np.sin(t * math.pi) + bumps, round_=True)
    top = y0 + .118
    p += box(.040, .036, .050, s, .011, 3).turn('x', -16).move(0, top - .008, .008)
    p += (lathe([(.0095, 0), (.0095, .004), (.008, .0056), (0, .0052)], RED, 16, (1,))).on((.009 if kind == 'su' else 0, top + .027, .000), (0, 1, -.45))
    if kind == 'su':
        p += lathe([(.0095, 0), (.0095, .004), (.008, .0056), (0, .0052)], BLACK, 16, (1,)).on((-.010, top + .027, .000), (0, 1, -.45))
        p += sweep(spline([(0, y0 - .004, .030), (0, y0 + .03, .048), (0, top - .02, .052), (0, top + .004, .045)], .008), bar(.012, .004, .001), ALU, up=(0, 0, 1), worn=EDGES)
    else:
        p += sweep(spline([(0, top + .006, .034), (0, top - .010, .045), (0, top - .030, .041), (0, top - .040, .031)], .005), bar(.011, .005, .0015), S(METAL, 0x6a6c6c), up=(0, 0, 1), worn=EDGES)
        p += button(.006, BLACK).on((-.0205, top + .010, .004), (-1, .1, 0))
    p += screw(.0032).on((-.0205, top + .004, .014), (-1, 0, 0)) + screw(.0032).on((.0205, top + .004, .014), (1, 0, 0))
    p += conduit([(-.013, y0 - .01, .020), (-.018, y0 * .7, .030), (-.020, y0 * .35, .034), (-.024, .05, .05), (-.03, .0, .06)], .0055)
    return p


def bar_pedal(w=.115, d=.080, s=S(METAL, 0x6f7a7e), strap=S(TRIM, 0x8a7b4c)):
    """Soviet pedal: a ribbed foot plate on an arm, with a strap. Hinge at the origin on the floor, the foot plate 0.115 m above."""
    y = .115
    p = plate(rect(w, d, .010), (), .010, s, .002).turn('x', -24).move(0, y, 0)
    ribs = every([box(w * .88, .006, .009, S(BAKE, 0x3c3f40), .002).move(0, .010, z) for z in np.linspace(-d * .36, d * .36, 5)])
    p += ribs.turn('x', -24).move(0, y, 0)
    p += box(w * .9, .030, .006, s, .002).move(0, y + .012, d * .45)
    arc = [np.array((w * .47 * math.cos(a), y + .012 + .050 * math.sin(a), .012 + .008 * math.sin(a))) for a in np.linspace(0, math.pi, 15)]
    p += belt(arc, [unit((math.cos(a), math.sin(a) + .05, 0)) for a in np.linspace(0, math.pi, 15)], .024, strap)
    p += buckle(.030, .022, .0018).on((w * .30, y + .052, .018), unit((.7, 1, 0)))
    for k in (1, -1):
        p += sweep(polyline([(k * .030, 0, 0), (k * .034, y, .004)], .06), bar(.016, .006, .001), s, up=(1, 0, 0), worn=EDGES)
    return p + tube([(-.045, 0, 0), (.045, 0, 0)], .010, STEEL, 10, smooth=False)


def cast_pedal(s=S(PAINT, 0x6b7340)):
    """American pedal: a cast plate with ribs that leans to the pilot, brake hinge at the foot. Hinge at the origin (top), it hangs 0.24 m down."""
    out = fillet([(-.050, -.020), (.050, -.020), (.054, -.150), (.040, -.225), (-.040, -.225), (-.054, -.150)], .014, 4)
    m = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1.]])
    p = plate([(x, y) for x, y in out], (fillet([(-.028, -.128), (.028, -.128), (.026, -.060), (-.026, -.060)], .008, 3),), .007, s, .0018, .05)
    p += every([box(.082, .005, .007, S(METAL, 0x8b8d86), .0016).move(0, .007, z) for z in (-.036, -.048, -.140, -.156, -.172, -.188, -.204)])
    p = p.on((0, 0, 0), BACK, UP)
    p += tube([(-.066, 0, .006), (.066, 0, .006)], .010, STEEL, 12, smooth=False)
    for k in (1, -1):
        p += sweep(polyline([(k * .060, .0, .008), (k * .060, -.225, .022)], .08), bar(.018, .006, .001), s, up=(1, 0, 0), worn=EDGES)
    return p


def ball_lever(l=.13, r=.0145, s=BAKELITE, arm=STEEL, bend=.0):
    p = sweep(spline([(0, 0, 0), (0, l * .5, bend * .3), (0, l, bend)], .02), bar(.011, .006, .001), arm, up=(1, 0, 0), worn=EDGES)
    return p + lathe([(.005, -.012), (r * .6, -.011), (r * .93, -.005), (r, .002), (r * .92, .008), (r * .6, .0135), (0, .015)], s, 16, (3,)).turn('x', 8).move(0, l + .004, bend)


def drum_quadrant(l=.20, w=.075, r=.085, slots=2, s=S(METAL, 0x6d7371), plates=()):
    """Rounded housing with slots its levers move in, axis along x at the origin, 0.8 r high."""
    out = []
    a0, a1 = math.radians(28), math.radians(152)
    prof = [(math.cos(a) * l * .5 / math.cos(a0), (math.sin(a) - math.sin(a0)) * r / (1 - math.sin(a0))) for a in np.linspace(a0, a1, 15)]
    outline = [(l / 2 + .006, -.004), *prof, (-l / 2 - .006, -.004)]
    n = slots * 2 + 1
    widths = [.42 if i % 2 else 1.0 for i in range(n)]
    x, k = -w / 2, w / sum(widths)
    for i, q in enumerate(widths):
        ww = q * k
        if i % 2:
            inner = [(z * .93, y * .90) for z, y in outline]
            out.append(plate(inner, (), ww + .001, BLACK, .0004).map(FLIP).move(x, 0, 0))
        else:
            out.append(plate(outline, (), ww, s, .0014).map(FLIP).move(x, 0, 0))
        x += ww
    return every(out) + every([screw(.0036).on((k2 * (w / 2 + .0002), r * .32, z), (k2, 0, 0)) for k2 in (1, -1) for z in (-l * .33, l * .33)])


def hand_wheel(r=.055, s=BAKELITE):
    return trim_wheel(r, .014, s)


def valve(r=.020, s=BLUE, body=BRASS, n=5):
    """Star handle on a brass valve with two pipe unions."""
    return lathe([(.013, 0), (.013, .014), (.009, .017), (.009, .026)], body, 14, (1,)) + star_knob(r, s, .012, n).move(0, .020, 0) + lathe([(.007, 0), (.007, .022), (.0095, .023), (.0095, .032), (.006, .034)], body, 10, (2,)).turn('z', 90).move(-.008, .008, 0) + lathe([(.007, 0), (.007, .022), (.0095, .023), (.0095, .032), (.006, .034)], body, 10, (2,)).turn('z', -90).move(.008, .008, 0)


def cylinder(l=.13, r=.022, s=S(PAINT, 0x9aa6a8)):
    """Standing pneumatic cylinder with its unions."""
    return lathe([(r * 1.18, 0), (r * 1.18, .010), (r, .012), (r, l * .62), (r * 1.12, l * .63), (r * 1.12, l * .72), (r * .8, l * .74), (r * .8, l * .90), (r * .45, l * .92), (r * .45, l), (0, l)], [s, s, s, s, STEEL, STEEL, s, s, STEEL, STEEL], 16, (1, 5))


def winch(s=S(PAINT, 0x3a5a40)):
    """Green gear box of the emergency undercarriage winch: standing drum with bolts, its foot at the origin, long crank to the pilot."""
    p = lathe([(.062, 0), (.062, .010), (.054, .013), (.052, .070), (.058, .074), (.058, .088), (.050, .094), (.026, .098), (.026, .112), (0, .113)], s, 26, (1, 4, 5))
    p += every([lathe([(.0052, 0), (.0052, .005), (0, .0052)], STEEL, 6).move(math.cos(a) * .054, .088, math.sin(a) * .054) for a in np.linspace(0, TAU, 9)[:-1]])
    p += lathe([(.030, 0), (.030, .030), (.022, .036), (.022, .050)], s, 18, (1,)).turn('z', 90).move(-.040, .045, 0)
    return p + label('avar', size=.95).on((-.010, .040, -.0545), BACK, UP)


def crank_arm(l=.26, s=S(METAL, 0x8d8b85)):
    """Flat steel crank with a wooden grip; axis along y at the origin."""
    p = plate(fillet([(-.017, -.022), (.017, -.022), (.013, l + .012), (-.013, l + .012)], .012, 5), (), .010, s, .002).move(0, .012, 0)
    p += lathe([(.017, 0), (.017, .026), (.012, .029), (0, .029)], STEEL, 14, (1,))
    return p + lathe([(.007, .020), (.007, .030), (.013, .034), (.0165, .055), (.0155, .085), (.011, .096), (0, .098)], [STEEL] + [S(PAINT, 0x5e4327)] * 5, 16, (3,)).move(0, 0, l)


def pbp(s=S(PAINT, 0x2b2e2f), rise=.150):
    """Reflector sight PBP-1: round lens barrel in a clamp, lamp house to the pilot, two cheeks that hold the glass. Foot at the origin; the pane stands `rise` higher and is drawn by the game."""
    p = box(.052, .010, .070, STEEL, .002).move(0, 0, .010) + box(.022, rise - .085, .022, s, .003).move(0, .008, .012)
    y = rise - .100
    p += lathe([(.030, 0), (.034, .006), (.034, .030), (.0385, .034), (.0385, .062), (.036, .066), (.033, .066), (.031, .061)], s, 28, (1, 3, 4)).move(0, y, .012)
    p += cap(P(), .031, .061, 'lens', 26, .003).move(0, y, .012)
    p += sweep([np.array((math.cos(a) * .0355, y + .018, .012 + math.sin(a) * .0355)) for a in np.linspace(0, TAU, 25)[:-1]], bar(.012, .0025, .0006), STEEL, up=UP, closed=True)
    p += lathe([(.017, 0), (.017, .010), (.014, .014), (.014, .030), (.011, .033), (0, .033)], [s, s, BAKELITE, BAKELITE, BAKELITE], 16, (3,)).on((0, y + .020, -.018), BACK)
    for x in (-1, 1):
        cheek = plate(fillet([(.050, .000), (.060, .022), (.014, .090), (.002, .086), (-.014, .000)], [.004, .006, .005, .005, .004], 3), (), .0028, s, .0008).map(FLIP)
        p += cheek.move(x * .0500 - .0014, y + .050, 0) + box(.014, .012, .030, s, .002).move(x * .0440, y + .044, .014)
        p += screw(.0036).on((x * .0518, y + .062, .020), (x, 0, 0)) + screw(.0036).on((x * .0518, y + .110, .012), (x, 0, 0))
    return p + round_knob(.011, .012).on((.034, y + .014, .012), (1, 0, 0)) + plug(.007).on((-.034, y + .016, .020), (-1, 0, .3))


def k14(s=S(PAINT, 0x25282a)):
    """Gyro sight K-14 of late Mustangs: square body with side knobs, padded brow to the pilot, lens under the flat pane. Foot at the origin."""
    p = box(.070, .012, .090, s, .003).move(0, 0, .010) + box(.112, .066, .105, s, .009, 3).move(0, .010, .018)
    p += lathe([(.030, 0), (.030, .008), (.027, .0105), (.0255, .006)], S(PAINT, 0x1c1e1f), 26, (1, 2)).move(.0, .075, .030) + cap(P(), .0255, .006, 'lens', 24, .003).move(0, .075, .030)
    brow = grid(lambda u, v: ((2 * u - 1) * (.058 - .006 * v), .040 + .040 * math.sin(math.pi * min(1, .12 + v * .75)) * (1 - .35 * abs(2 * u - 1) ** 3) - .014 * v, -.044 - .030 * math.cos(v * math.pi * .55) * (1 - .25 * abs(2 * u - 1) ** 3)), 18, 9, S(LEATHER, 0x26282a), both=.004)
    p += brow
    p += box(.098, .032, .006, S(METAL, 0x6d7070), .002).on((0, .026, -.0355), BACK, UP) + every([screw(.0032).on((x, .026, -.0418), BACK) for x in (-.038, .038)])
    for k in (1, -1):
        p += lathe([(.026, 0), (.026, .004), (.022, .006), (.022, .016), (.019, .019), (0, .019)], [s, s, BAKELITE, BAKELITE, BAKELITE], 22, (1, 3)).on((k * .056, .046, .012), (k, 0, 0))
        cheek = plate(fillet([(.066, .000), (.072, .016), (.020, .086), (.008, .084), (-.004, .000)], .004, 3), (), .0026, s, .0008).map(FLIP)
        p += cheek.move(k * .0505 - .0013, .074, 0) + screw(.0032).on((k * .052, .086, .030), (k, 0, 0))
    return p + plug(.009).on((-.030, .030, .072), (0, 0, 1))


def lamp_bar(n=6, w=.17, s=S(PAINT, 0x3f4648), keys=('lampred', 'lampgreen', 'lampgreen', 'lampred', 'lampred', 'lampgreen')):
    """Strip of signal lamps that faces the pilot; foot at the origin."""
    p = plate(rect(w, .028, .006), (), .014, s, .003, seg=2)
    return p + every([lamp(keys[i % len(keys)], .0058).move((i - (n - 1) / 2) * w * .155, .014, 0) for i in range(n)]) + every([screw(.003).move(x * (w / 2 - .007), .014, 0) for x in (-1, 1)])


def head_plate(outline, s, th=.010, bolts=(), dice=.035):
    """Armour behind the pilot, standing up along +z of its own frame."""
    return plate(outline, (), th, s, .0022, dice, 2) + every([screw(.0060, True, 'nut').move(x, th, z) for x, z in bolts])


def head_pad(w=.21, h=.16, d=.055, s=HIDE, straps=True):
    p = cushion(w, h, d, s, 20, 16, 0, sag=.30)
    if straps:
        for x in (-w * .3, w * .3):
            line = [np.array((x, .002 + (d + .001) * max(0, 1 - abs(z / (h * .56)) ** 8) ** .4, z)) for z in np.linspace(-h * .63, h * .63, 21)]
            p += sweep(line, bar(.020, .003, .0006), S(LEATHER, 0x3f2a1b), up=[unit((0, 1, z * 12 * (abs(z) > h * .44))) for _, _, z in line])
    return p


def bottle(l=.26, r=.042, s=S(PAINT, 0x3a6a92)):
    """Oxygen or air bottle lying along z, with two straps."""
    p = lathe([(0, 0), (r * .55, .004), (r * .92, .022), (r, .045), (r, l - .045), (r * .92, l - .022), (r * .40, l), (r * .40, l + .018), (0, l + .018)], [s] * 6 + [BRASS, BRASS], 20).turn('x', 90)
    return p + every([sweep([np.array((math.cos(a) * (r + .001), math.sin(a) * (r + .001), z)) for a in np.linspace(0, TAU, 25)[:-1]], bar(.016, .0024, .0005), STEEL, up=(0, 0, 1), closed=True) for z in (l * .28, l * .72)])


def disc_box(w, h, d, s=BLACK, lid_s=None):
    """Radio or junction box with rounded edges, cover screws and cooling slots on its top."""
    p = box(w, h, d, s, .006, 2)
    p += every([screw(.003).move(x * (w / 2 - .010), h, z * (d / 2 - .010)) for x in (-1, 1) for z in (-1, 1)])
    return p + every([box(w * .45, .0016, .0035, S(PAINT, 0x0e0f0f), 0).move(0, h - .0006, z) for z in np.linspace(-d * .25, d * .25, 6)])
