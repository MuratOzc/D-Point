"""Parts only German cockpits use. Same frame and rules as kit.py."""
from kit import *  # noqa: F403

RLM66 = S(PAINT, 0x545a5c)
CREAM = S(BAKE, 0xc9c2a8)


def leather_boot(r=.055, h=.16, r1=.026, s=S(LEATHER, 0x8a5a2c)):
    """Laced leather sleeve round the foot of a stick, folds and all."""
    def fn(u, v):
        a = u * TAU
        q = r + (r1 - r) * v ** .7
        fold = 1 + .10 * math.sin(a * 5 + v * 4) * math.sin(v * math.pi) + .05 * math.sin(a * 9 - v * 7) * (1 - v)
        return (math.cos(a) * q * fold, h * v, -math.sin(a) * q * fold)
    p = grid(fn, 30, 10, s)
    seam = [np.array(fn(.25, t)) * (1.02, 1, 1.02) for t in np.linspace(.02, .98, 10)]
    p += sweep(seam, circle(.0022, 5), S(LEATHER, 0x5d3a1c), up=(0, 0, -1))
    return p + lathe([(r1 * 1.12, h - .010), (r1 * 1.16, h - .006), (r1 * 1.16, h), (r1 * 1.05, h + .002)], S(LEATHER, 0x5d3a1c), 18) + lathe([(r * 1.25, 0), (r * 1.25, .003), (r * .95, .004)], BLACK, 24, (1,))


def strut(l=.34, r=.017):
    """Spring cylinder with its rod and two forked ends, lying along z."""
    body = lathe([(r * .55, 0), (r, .004), (r, l * .10), (r * 1.18, l * .105), (r * 1.18, l * .16), (r, l * .165), (r, l * .52), (r * 1.18, l * .525), (r * 1.18, l * .60), (r * .9, l * .61), (r * .42, l * .615), (r * .42, l)],
                 [ALU, S(METAL, 0x9a9d9c), S(METAL, 0x9a9d9c), STEEL, STEEL, STEEL, S(METAL, 0x9a9d9c), STEEL, STEEL, STEEL, S(METAL, 0xb4b7b6)], 18, (3, 7)).turn('x', 90).move(0, r * 1.2, -l / 2)
    fork = lambda z: box(r * 1.5, r * 1.6, r * 1.7, STEEL, .003, 2).move(0, r * .4, z) + lathe([(r * .4, -r * 1.1), (r * .4, r * 1.1), (r * .3, r * 1.15), (0, r * 1.15)], ALU, 10, (1,)).turn('z', 90).move(0, r * 1.2, z)
    return body + fork(-l / 2) + fork(l / 2)


def ball_lever(h=.10, knob=CREAM, r=.0135, bend=0.):
    """Steel rod with a round knob, hinge at the origin."""
    p = tube([(0, 0, 0), (bend * .3, h * .5, 0), (bend, h - r * .6, 0)], .0046, S(METAL, 0xa2a4a2), 9)
    ball = lathe([(r * .42, -r * .95), (r * .80, -r * .6), (r, 0), (r * .92, r * .42), (r * .68, r * .75), (r * .34, r * .95), (0, r)], knob, 16)
    return p + ball.move(bend, h, 0) + lathe([(.011, -.005), (.011, .005), (.008, .007), (0, .007)], STEEL, 12, (1,)).turn('z', 90)


def rocker_row(n, w=.05, step=.0185, s=BLACK, up=()):
    """Strip of breakers one behind the other along z; those in `up` are switched off."""
    p = plate(rect(w, step * n + .012, .004), (), .003, s, .0009)
    for i in range(n):
        z = (i - (n - 1) / 2) * step
        p += box(.015, .009, .0085, BAKELITE, .002, 2).turn('x', 15 if i in up else -15).move(w * .28, .0026, z)
    return p


def window_frame(path, up, w=.026, d=.007, s=RLM66, step=.045):
    """Flat bolted frame round a window, closed; `up` for each point is the way to the pilot."""
    x = w / 2
    p = sweep(path, [(-x, 0), (-x, d - .0015), (-x + .0015, d), (x - .0015, d), (x, d - .0015), (x, 0)], s, up=up, worn=(1, 3), closed=True)
    run = np.array(path + path[:1])
    ups = np.array([*up, up[0]])
    return p + along(run, ups, lambda: screw(.0036), step, 0, d, step / 2)


def pilot_seat(floor=-.40, paint=S(PAINT, 0x5f6568), pad=CANVAS, bacdensitypad=HIDE, head=S(PAINT, 0x666c6f), armour=True, height=.50, bacdensityh=.37, density=1.):
    """Seat, cushions, belts and head armour of the Fw 190 as one part; its origin is the pilot's eye."""
    AT = np.array((0, -.815, -.300))
    p = bucket_seat(.392, .40, height, 12, paint).move(*AT)
    p += cushion(.335, .325, .052, pad, round(18 * density), round(18 * density), 0, sag=.35, edge=S(CLOTH, 0x57553d)).move(0, AT[1] + .008, AT[2] + .185)
    tilt = math.radians(12)
    p += cushion(.300, bacdensityh, .040, bacdensitypad, round(16 * density), round(30 * density), 6, True, .12).map(basis((0, 0, 0), (0, math.sin(tilt), math.cos(tilt)), (0, 1, 0))).move(0, AT[1] + .285, AT[2] - .052)
    for k in (1, -1):
        sh = spline([(k * .062, -.220, -.455), (k * .064, -.235, -.405), (k * .070, -.310, -.358), (k * .085, -.480, -.318), (k * .100, -.650, -.275), (k * .108, -.728, -.225), (k * .098, -.742, -.12), (k * .075, -.740, -.02)], .014 / density)
        ups = [unit((0, max(.05, min(1, 1.5 - 4 * (y + .80))) if z > -.30 else .22 if y < -.28 else .9, .9 if y < -.28 else .3)) for _, y, z in sh]
        p += belt(sh, ups, .046) + buckle().turn('x', 12).move(k * .072, -.740, -.005)
        lap = spline([(k * .198, -.835, -.235), (k * .199, -.780, -.220), (k * .178, -.734, -.190), (k * .120, -.746, -.090), (k * .070, -.744, .000), (k * .055, -.752, .070), (k * .052, -.784, .108), (k * .054, -.840, .116)], .012)
        ups = [unit((-k * (1 if abs(x) > .19 else .25), .2 if y < -.78 and z > .09 else 1, 1 if z > .08 else 0)) for x, y, z in lap]
        p += belt([q + np.array((0, .006, 0)) for q in lap], ups, .048, S(TRIM, 0x8a7d5c))
        p += (harness_lock() if k > 0 else buckle(.058, .040)).turn('y', k * 24).move(k * .062, -.734, .022)
        p += belt([q + np.array((k * .004, .010, 0)) for q in lap[8:20]], ups[8:20], .046)
        p += tube([(k * .150, -.31, -.425), (k * .150, -.68, -.33), (k * .165, -.83, -.30), (k * .165, floor, -.28)], .0125, paint, round(12 * density), .04 / density)
    if not armour:
        return p
    hm = basis((0, -.275, -.445), unit((0, .13, 1)), (0, 1, 0))
    arm = plate(fillet([(-.215, -.150), (.215, -.150), (.150, .300), (.105, .335), (-.105, .335), (-.150, .300)], [.02, .02, .05, .03, .03, .05], 6), [ring(.013, -.115, .055, 16), ring(.013, .115, .055, 16)], .010, head, .0022, .03, 2)
    q = arm + every([screw(.0058, True, 'nut').move(x, .010, z) for x, z in ((-.165, .035), (.165, .035), (-.140, .150), (.140, .150), (-.120, .270), (.120, .270), (0, .020))])
    q += cushion(.205, .150, .056, bacdensitypad, round(20 * density), round(16 * density), 0, sag=.30).move(0, .010, .195)
    for x in (-.062, .062):
        q += (plate(rect(.066, .030, .006), [rect(.052, .011, .003)], .004, STEEL, .001) + every([screw(.0032).move(t, .004, 0) for t in (-.0295, .0295)])).move(x, .010, .052) + plate(rect(.054, .013, .003), (), .001, S(PAINT, 0x0a0b0b), .0003).move(x, .0095, .052)
        band = [np.array((x, .0125 + .0545 * max(0, 1 - abs((z - .195) / .084) ** 8) ** .4, z)) for z in np.linspace(.100, .290, 21)]
        q += sweep(band, bar(.020, .003, .0006), S(LEATHER, 0x3f2a1b), up=[unit((0, 1, (z - .195) * 12 * (abs(z - .195) > .066))) for _, _, z in band]) + buckle(.026, .020, .0016).move(x, .012, .104)
    return p + q.map(hm)


def side_plate(outline, s=GREY, th=.004, b=.0012, holes=(), dice=0., seg=1):
    """A plate standing along the fuselage: outline in (z, y), its face towards +x."""
    p = plate(outline, holes, th, s, b, dice, seg)
    return p.map(np.array([[0, 1, 0, 0], [0, 0, 1, 0], [1, 0, 0, 0], [0, 0, 0, 1.]]))


def throttle_drum(r=.082, w=.046, s=S(PAINT, 0x6b7275)):
    """Rounded housing of the Bf 109 throttle, hinge of the lever at the origin, open slot on top."""
    out = [(math.cos(a) * r, math.sin(a) * r) for a in np.linspace(-.15, math.pi + .15, 22)] + [(-r * .72, -r * .95), (-r * .30, -r * 1.25), (r * .30, -r * 1.25), (r * .72, -r * .95)]
    cheek = side_plate(fillet(out, .006, 2), s, w * .38, .004, seg=2)
    p = cheek.move(w * .12, 0, 0) + cheek.move(-w * .50, 0, 0) + lathe([(r * .93, -w * .14), (r * .93, w * .14), (0, w * .14)], S(PAINT, 0x202324), 36).turn('z', 90)
    p += lathe([(.014, w * .5), (.014, w * .5 + .004), (.010, w * .5 + .006), (0, w * .5 + .006)], STEEL, 16, (1,)).turn('z', 90) + lathe([(.014, w * .5), (.014, w * .5 + .004), (.010, w * .5 + .006), (0, w * .5 + .006)], STEEL, 16, (1,)).turn('z', -90)
    return p + every([screw(.0034).on((-w * .5, math.sin(a) * r * .72, math.cos(a) * r * .72), (-1, 0, 0)) for a in (.5, 1.57, 2.64, 4.2, 5.2)])


def flap_wheel(r=.150, s=S(PAINT, 0x23272a)):
    """Large hand wheel for flaps or trim, axis along x: dark rim with a bare metal tread and a red line."""
    ring_ = [np.array((0, math.sin(a) * r, math.cos(a) * r)) for a in np.linspace(0, TAU, 49)[:-1]]
    ups = [unit(q) for q in ring_]
    p = sweep(ring_, [(-.010, -.013), (-.012, -.002), (-.009, .003), (.009, .003), (.012, -.002), (.010, -.013)], [s, s, S(METAL, 0xa9acab), s, s, s], up=ups, closed=True, worn=(1, 3))
    p += sweep([q * .985 + np.array((-.0118, 0, 0)) for q in ring_], [(-.002, 0), (-.002, .0012), (.002, .0012), (.002, 0)], S(PAINT, 0x9c2219), up=(-1, 0, 0), closed=True)
    for a in np.linspace(.3, .3 + TAU, 5)[:-1]:
        d = np.array((0, math.sin(a), math.cos(a)))
        p += sweep(polyline([d * .018, d * (r - .010)], .05), bar(.020, .006, .0016), s, up=(-1, 0, 0), worn=EDGES)
    return p + lathe([(.026, -.010), (.026, .010), (.020, .014), (.009, .014), (.009, .020), (0, .020)], STEEL, 20, (1, 3)).turn('z', 90)


def regulator(r=.050):
    """Blue oxygen regulator with its valve wheel, foot at the origin."""
    blue = S(PAINT, 0x2c5a86)
    p = lathe([(r, 0), (r, .012), (r * 1.10, .014), (r * 1.10, .026), (r * .92, .034), (r * .55, .042), (0, .044)], blue, 28, (2, 3)) + every([screw(.004, True, 'nut').move(math.cos(a) * r * .98, .029, math.sin(a) * r * .98) for a in np.linspace(0, TAU, 9)[:-1]])
    p += star_knob(.018, blue, .010, 5).move(0, .040, 0)
    p += lathe([(.013, 0), (.013, .060), (.009, .064), (.009, .080)], blue, 14, (1,)).turn('x', 90).move(r * .55, .016, r * .75) + lathe([(.010, 0), (.010, .035), (.007, .038), (.007, .05)], blue, 12, (1,)).turn('z', 90).move(-r * .9, .016, -r * .3)
    return p


def lever_latch(l=.12, s=S(PAINT, 0x4a5052), knob=BAKELITE):
    """Flat curved handle that locks a hood, hinge at the origin, lying along z."""
    path = spline([(0, .004, 0), (0, .010, l * .4), (0, .024, l * .8), (0, .026, l)], .012)
    return lathe([(.016, 0), (.016, .008), (.012, .011), (0, .011)], STEEL, 18, (1,)) + sweep(path, bar(.017, .005, .0014), s, up=(0, 1, 0), worn=EDGES) + lathe([(.008, 0), (.011, .004), (.011, .026), (.008, .030), (0, .030)], knob, 14, (2,)).move(0, .026, l)


def horn_yoke(w=.170):
    """Bar with two upright grips, as in the Heinkel bombers; the hub turns about the origin and faces -z."""
    pts = [(-w, .100, -.022), (-w * .985, .045, -.016), (-w * .86, .004, -.006), (-w * .45, -.010, 0), (0, -.012, 0)]
    pts += [(-x, y, z) for x, y, z in pts[-2::-1]]
    dark = S(PAINT, 0x3b4144)
    p = tube(pts, .0140, dark, 12, .014)
    for k in (1, -1):
        path = [np.array((k * w * (1 - .015 * t), .100 - .062 * t, -.022 + .007 * t)) for t in np.linspace(-.12, 1, 13)]
        i = np.arange(13)
        p += sweep(path, circle(.0185, 14), S(CLOTH, 0x24241f), up=(0, 0, -1), sizes=1 + .06 * np.sin(i / 12 * math.pi) + .02 * np.sin(i * 2.3), round_=True)
        p += lathe([(.0165, 0), (.0185, .003), (.0185, .012), (.0140, .017), (0, .018)], S(METAL, 0x6b6f72), 16, (1, 3)).on((k * w * 1.002, .107, -.0235), (0, 1, 0))
        p += button(.0062, RED if k > 0 else BAKELITE).on((k * w * 1.002, .1245, -.0235), (0, 1, -.1)) + toggle(18).scale(.8).on((k * w * .80, .010, -.0165), (0, 0, -1), (0, 1, 0))
    p += lathe([(.040, -.030), (.044, -.026), (.044, .014), (.036, .020), (.020, .022), (0, .022)], [dark, dark, STEEL, dark, S(METAL, 0x9a9d9c)], 26, (1, 3)).turn('x', -90)
    return p + every([screw(.0040).on((math.cos(a) * .030, math.sin(a) * .030, -.0205), (0, 0, -1)) for a in np.linspace(.4, .4 + TAU, 5)[:-1]])


def yoke_column(h=.57):
    """Column of the yoke, hinge at the origin; ends at the hub, `h` above it."""
    dark = S(PAINT, 0x4b5154)
    p = tube([(0, 0, .050), (0, h * .45, .052), (0, h * .85, .048), (0, h, .030)], .0235, dark, 16, .04)
    p += lathe([(.031, -.045), (.031, .045), (.026, .050), (0, .050)], STEEL, 18, (1,)).turn('z', 90).move(0, 0, .05)
    p += lathe([(.029, 0), (.029, .030), (.0255, .034)], STEEL, 18, (1,)).move(0, h * .42, .051) + box(.060, .064, .052, dark, .010, 2).move(0, h - .036, .030)
    return p + conduit([(-.026, h * .92, .045), (-.034, h * .6, .066), (-.033, h * .25, .070), (-.05, .01, .09)], .0065)


def lotfe(s=S(PAINT, 0x33383a)):
    """Bomb sight Lotfernrohr 7 on its stand, foot at the origin, eyepiece towards -z."""
    p = box(.150, .045, .170, S(PAINT, 0x4d5356), .006, 2) + lathe([(.076, .045), (.076, .060), (.068, .066), (.068, .200), (.074, .205), (.074, .245), (.062, .258), (.040, .262), (0, .262)], [STEEL, STEEL, s, STEEL, s, s, s, s], 32, (1, 3, 5))
    p += box(.105, .110, .085, s, .010, 2).move(.055, .085, -.045) + box(.070, .080, .075, s, .008, 2).move(-.070, .100, -.010)
    p += lathe([(.019, 0), (.019, .055), (.024, .060), (.024, .080), (.016, .084), (0, .078)], [s, s, RUBBER, RUBBER, S(PAINT, 0x0c0d0e)], 20, (1, 3)).on((.012, .225, -.055), (0, .55, -1))
    for at, up, r in (((.108, .155, -.050), (1, 0, 0), .021), ((.108, .110, -.030), (1, 0, 0), .016), ((-.106, .145, -.010), (-1, 0, 0), .020), ((.050, .196, -.050), (0, 1, 0), .017)):
        p += round_knob(r, .018).on(at, up)
    return p + small_gauge('scale', .020).on((.040, .140, -.088), (0, 0, -1), (0, 1, 0)) + label('links').scale(.8).on((.076, .178, -.0885), (0, 0, -1), (0, 1, 0)) + cable([(-.07, .10, .05), (-.11, .06, .08), (-.13, .01, .05), (-.14, .0, -.05)], .0055)


def mg81(s=S(METAL, 0x4a4d4f)):
    """Machine gun MG 81 in its ball mount: muzzle towards +z, middle of the ball at the origin; belt bag at its side."""
    p = lathe([(.064, -.014), (.092, -.012), (.096, 0), (.092, .010), (.064, .012)], S(PAINT, 0x4d5356), 30, (1, 2)).turn('x', 90)
    p += every([screw(.0046, True).on((math.cos(a) * .083, math.sin(a) * .083, -.012), (0, 0, -1)) for a in np.linspace(0, TAU, 9)[:-1]])
    p += lathe([(.027, -.03), (.027, .085), (.023, .090)], s, 18, (1,)).turn('x', -90)
    p += box(.044, .058, .300, s, .005, 2).move(0, -.034, -.235) + box(.052, .020, .150, s, .004).move(0, .018, -.220)
    p += lathe([(.019, 0), (.019, .045), (.015, .050), (0, .050)], s, 16, (1,)).on((0, -.006, -.383), (0, 0, -1)) + box(.030, .092, .034, BAKELITE, .009, 2).turn('x', 14).move(0, -.122, -.330)
    p += sweep(spline([(0, -.034, -.285), (0, -.068, -.290), (0, -.072, -.318)], .008), bar(.010, .003, .0008), s, up=(1, 0, 0)) + tube([(.024, .008, -.300), (.048, .008, -.300)], .0052, ALU, 9, smooth=False)
    p += cushion(.085, .150, .060, S(CLOTH, 0x55583f), 12, 12, 0, sag=.1).on((-.026, -.030, -.190), (-1, 0, 0), (0, 1, 0))
    return p + tube([(0, .038, -.12), (0, .066, -.12)], .0030, s, 7, smooth=False) + sweep([np.array((math.cos(a) * .020, .084 + math.sin(a) * .020, -.12)) for a in np.linspace(0, TAU, 21)[:-1]], circle(.0022, 6), s, up=(0, 0, 1), closed=True)


def rack(w, h, d, faces, s=S(PAINT, 0x2f3436)):
    """Case of a radio set with its front towards -z; foot at the origin. `faces` are parts for the front, drawn flat with +y towards the crew."""
    p = box(w, h, d, s, .006, 2) + (plate(rect(w * .92, h * .90, .008), (), .003, S(PAINT, 0x3f4649), .0009, .04) + every([screw(.0040, True).move(x * w * .42, .003, z * h * .40) for x in (-1, 1) for z in (-1, 1)]) + every(faces)).on((0, h / 2, -d / 2), (0, 0, -1), (0, 1, 0))
    return p + every([sweep(polyline([(x * w * .46, h * .2, -d / 2 - .003), (x * w * .46, h * .2, -d / 2 - .026), (x * w * .46, h * .8, -d / 2 - .026), (x * w * .46, h * .8, -d / 2 - .003)], .05), circle(.0045, 8), STEEL) for x in (-1, 1)])
