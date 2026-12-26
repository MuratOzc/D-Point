"""Parts of American jets on top of kit.py: console boards, screen frames, seat ACES II, grips, throttles, head-up display."""
from kit import *  # noqa: F403

BOARD, SHELL, KNOB, MARK = S(PAINT, 0x26292a), S(PAINT, 0x2b2f31), S(PAINT, 0x8d9292), S(PAINT, 0xdddccf)
PLASTIC, GUNSHIP, SEATGREY, LOOP, MATT = S(BAKE, 0x2c3032), S(PAINT, 0x6e777d), S(PAINT, 0x596066), S(PAINT, 0xd9a318), S(LEATHER, 0x1f2122)
STRAP, LINER, FLEECE, HOSE = S(TRIM, 0x5a6c6e), S(CLOTH, 0x7d8371), S(CLOTH, 0x1d1e1f), S(TRIM, 0x3f5a46)
YZ = np.array([[0, 1, 0, 0], [0, 0, 1, 0], [1, 0, 0, 0], [0, 0, 0, 1.]])


def upright(outline, th, s, b=.001, dice=0., holes=(), seg=1):
    """Sheet standing along the aircraft: outline in (z, y), its thickness towards +x."""
    return plate(outline, holes, th, s, b, dice, seg).map(YZ)


def legend(key, size=1.):
    return label(key, .0004, size)


def frustum(w, d, h, s, top=.86, uv=None):
    """Key cap; `uv` is the cell of the print sheet on its top."""
    q = lambda a, b, y: [(-a / 2, y, -b / 2), (a / 2, y, -b / 2), (a / 2, y, b / 2), (-a / 2, y, b / 2)]
    v = q(w, d, 0) + q(w, d, h * .55) + q(w * top, d * top, h)
    f = [(r + i, r + 4 + i, r + 4 + (i + 1) % 4, r + (i + 1) % 4) for r in (0, 4) for i in range(4)] + [(11, 10, 9, 8)]
    p = P(v, f, [], [s] * 4 + [s.worn(.7)] * 4 + [S(PRINT) if uv else s]).project()
    if uv:
        a, b, c, e = uv
        p.uv[8] = [(b, e), (a, e), (a, c), (b, c)]
    return p


def keys(name, cols, rows, w, d, h=.004, gap=.86, s=S(PAINT, 0x9da19f)):
    """Block of push buttons whose legends are the cells of one print."""
    l, out = LABELS[name], []
    for i in range(cols * rows):
        c, r = i % cols, i // cols
        u = [l['u0'] + (l['u1'] - l['u0']) * (c + e) / cols for e in (.08, .92)]
        v = [l['v1'] - (l['v1'] - l['v0']) * (r + e) / rows for e in (.92, .08)]
        out.append(frustum(w / cols * gap, d / rows * gap, h, s, .9, (u[0], u[1], v[0], v[1])).move((.5 - (c + .5) / cols) * w, 0, (.5 - (r + .5) / rows) * d))
    return every(out)


def bat(lean=22, s=ALU):
    """Toggle switch with few faces."""
    return lathe([(.0062, 0), (.0062, .0022), (.0042, .003), (.0040, .0062), (0, .0066)], STEEL, 8, (1,)) + lathe([(.0017, 0), (.0021, .009), (.0033, .016), (.0028, .0195), (0, .0202)], s, 7).turn('x', lean).move(0, .004, 0)


def knob(r=.0082, h=.013, s=KNOB, spin=0):
    p = lathe([(r * 1.28, 0), (r * 1.28, .0014), (r * 1.04, .0024), (r, h - .0014), (r * .86, h), (0, h)], s, 14, (1, 3))
    return p + box(.0014, .0005, r * 1.1, MARK, 0).move(0, h, r * .3).turn('y', spin)


def selector(r=.0125, spin=0, s=KNOB):
    p = lathe([(r * 1.15, 0), (r * 1.15, .003), (r * .95, .005), (0, .005)], s, 16, (1,))
    grip = plate(fillet([(-r * .32, -r * .85), (r * .32, -r * .85), (r * .30, r * .7), (0, r * 1.1), (-r * .30, r * .7)], r * .12, 2), (), .010, s, .0014).move(0, .0045, 0)
    return p + (grip + box(.0014, .0004, r * .6, S(PAINT, 0x202223), 0).move(0, .0145, r * .5)).turn('y', spin)


def guard(s=RED):
    """Switch under a hinged cover."""
    return box(.016, .0045, .030, BLACK, .001) + box(.0125, .011, .025, s, .002, 2).turn('x', -9).move(0, .0045, .002) + lathe([(.0026, -.0075), (.0026, .0075), (0, .0075)], STEEL, 7).turn('z', 90).move(0, .007, -.0125)


PICK = dict(
    t=lambda i: bat(24 if i % 3 else -24), k=lambda i: knob(spin=-60 + 47 * i % 140), K=lambda i: knob(.0115, .016, spin=-40 + 63 * i % 120), r=lambda i: selector(spin=-50 + 41 * i % 110), g=lambda i: guard(),
    b=lambda i: button(.0052, S(PAINT, 0x3a3d3e), .005), w=lambda i: button(.0052, S(PAINT, 0xc9cbc6), .005), l=lambda i: lamp('lampgreen', .0042), a=lambda i: lamp('lampyellow', .0042), e=lambda i: lamp('lampred', .0042), y=lambda i: guard(YELLOW),
)


def board(w, d, head=None, rows=(), s=BOARD, size=None, corner=.0015):
    """Console board: plate, four quick fasteners, title and rows such as ('tktt', 's_fuel'), left to right as the pilot reads them."""
    p = plate(rect(w, d, corner, n=1), (), .006, s, .0009)
    p += every([screw(.0040).move(x * (w / 2 - .0075), .006, z * (d / 2 - .0075)) for x in (-1, 1) for z in (-1, 1)])
    at, top, i = [], d / 2, 0
    if head:
        k = min(1.25, (w - .036) / LABELS[head]['w'])
        p += legend(head, k).move(0, .006, d / 2 - .0065)
        top -= .011
    step = (top + d / 2 - .002) / max(1, len(rows))
    for j, (kinds, words) in enumerate(rows):
        z = top - step * (j + .5)
        room = w - (.008 if head or len(rows) > 1 else .03)
        if words:
            k = size or min(1.35, room / LABELS[words]['w'])
            p += legend(words, k).move(0, .006, z + step / 2 - .0035)
            room = LABELS[words]['w'] * k
            z -= .0028
        for n, c in enumerate(kinds):
            i += 1
            if c != '.':
                p += PICK[c](i + len(kinds) * 3).move((.5 - (n + .5) / len(kinds)) * room, .006, z)
    return p


def lights(name, size=1.1):
    """Panel of caution lights in its frame."""
    l = LABELS[name]
    w, h = l['w'] * size, l['h'] * size
    return plate(rect(w + .014, h + .014, .004, n=2), (), .008, BOARD, .0014) + label(name, .0012, size).move(0, .008, 0) + every([screw(.0032).move(x * (w / 2 + .0035), .0082, z * (h / 2 + .0035)) for x in (-1, 1) for z in (-1, 1)])


def crt(w, h, f=.017, th=.013, n=5, s=S(BAKE, 0x2b2e30), rockers=True, keyed=True):
    """Frame of a live screen of w by h metres, with its push buttons and corner rockers."""
    p = plate(rect(w + 2 * f, h + 2 * f, .008, n=3), [rect(w * .992, h * .992, .004, n=2)], th, s, .0018, seg=2)
    if keyed:
        one = frustum(.0098, .0082, .0036, S(PAINT, 0x8e9391))
        for i in range(n):
            q = (i - (n - 1) / 2) * w * .8 / (n - 1)
            for e in (-1, 1):
                p += one.move(q, th, e * (h / 2 + f * .54)) + one.turn('y', 90).move(e * (w / 2 + f * .54), th, q * h / w)
    if rockers:
        p += every([box(.0085, .005, .0150, S(PAINT, 0x4c5152), .0012).move(x * (w / 2 + f * .5), th, z * (h / 2 + f * .40)) for x in (-1, 1) for z in (-1, 1)])
    else:
        p += every([screw(.0034).move(x * (w / 2 + f * .5), th, z * (h / 2 + f * .5)) for x in (-1, 1) for z in (-1, 1)])
    return p


def rim(r, s=S(BAKE, 0x1c1e1f), square=True, n=18):
    """Case of a live round dial: square front with four screws, or a plain ring."""
    p = lathe([(r * 1.12, .001), (r * 1.12, .0062), (r * 1.04, .0072), (r * .985, .0052), (r * .985, .0006)], s, n, (1, 2))
    if square:
        w = r * 2.24
        p += plate(rect(w, w, r * .36, n=2), [ring(r * 1.08, n=n)], .0042, s, .0009) + every([screw(r * .055 + .0012).move(x * r * .93, .0042, z * r * .93) for x in (-1, 1) for z in (-1, 1)])
    return p


def fixed(key, r=.018):
    """Dial that only stands there."""
    return cap(rim(r, square=False, n=16), r * .99, .0014, key, 18)


def grip_b8(s=PLASTIC):
    """Stick grip of the F-16 and A-10: foot at the origin, 0.14 m high, leans to the front at the top."""
    path = [np.array((0, y, z)) for y, z in ((0, 0), (.020, .002), (.045, .006), (.070, .007), (.090, .002), (.105, -.008))]
    p = sweep(spline(path, .009), [(math.cos(a) * .0165, math.sin(a) * .0215) for a in np.linspace(0, TAU, 15)[:-1]], s, up=(0, 0, 1), sizes=None, round_=True)
    p += plate(ring(.034, 0, -.004, 26), (), .007, s, .002, seg=2).move(0, .006, 0)
    p += box(.046, .046, .060, s, .010, 3, foot=False).turn('x', 24).move(0, .121, -.004)
    p += box(.028, .028, .022, s, .007, 2, foot=False).turn('x', 24).move(.018, .104, .010)
    face = unit((0, .42, -1))
    p += lathe([(.0088, 0), (.0088, .004), (.0068, .005), (.0068, .009), (.0078, .011), (0, .0118)], KNOB, 12, (1, 4)).on((-.008, .137, -.032), face)
    p += lathe([(.0060, 0), (.0060, .005), (0, .0062)], RED, 12).on((.013, .134, -.033), face)
    p += lathe([(.0070, 0), (.0070, .004), (.0050, .008), (0, .0084)], BLACK, 10).on((.002, .110, -.034), face)
    p += lathe([(.0062, 0), (.0062, .006), (0, .007)], KNOB, 12, (0,)).on((.022, .096, -.010), (1, .1, -.5))
    p += sweep(spline([(0, .100, .030), (0, .090, .040), (0, .074, .036), (0, .066, .028)], .008), bar(.010, .005, .0012), RED, up=(0, 0, 1))
    p += tube([(-.008, .020, .026), (-.012, .034, .044), (-.010, .050, .040)], .003, STEEL, 6, .012)
    return p + every([screw(.0032).on((x * .0165, y, .005), (x, 0, 0)) for x in (-1, 1) for y in (.040, .078)])


def side_stick():
    """Side stick of the F-16 on its bellows, hinge at the origin."""
    p = lathe([(.041, 0), (.041, .030), (.036, .034)] + [q for i in range(4) for q in ((.034, .036 + i * .010), (.0285, .041 + i * .010))] + [(.027, .078), (0, .078)], S(PAINT, 0x7c8385), 22, (1,))
    return p + grip_b8().scale(1.06).turn('y', 6).move(0, .074, 0)


def centre_stick(h):
    """Column between the knees with the same grip; h is the height of its top."""
    y0 = h - .150
    p = tube([(0, .03, 0), (0, y0 * .45, .012), (0, y0 * .86, .004), (0, y0, 0)], .0185, S(PAINT, 0x26292a), 14, .05)
    p += lathe([(.026, 0), (.026, .016), (.022, .020), (.022, .034), (.025, .038), (.025, .050), (.021, .054)], [STEEL, STEEL, S(PAINT, 0xc3c6c2), STEEL, S(METAL, 0x8a6a42), STEEL], 18, (1, 4)).move(0, y0 - .056, 0)
    p += lathe([(.030, .055), (.030, .078), (.024, .084)], S(PAINT, 0xc3c6c2), 18, (1,)).move(0, 0, .003)
    return p + grip_b8().scale(1.04).move(0, y0, 0) + cable([(.016, y0 - .02, .018), (.030, y0 * .7, .034), (.026, .16, .034), (.018, .06, .040)], .0042, S(PAINT, 0x1c1d1e), 6, .03)


def throttle_f16(l):
    """One big twist grip on an arm of l metres, turning about the origin far below its slot."""
    p = sweep(polyline([(0, l * .55, 0), (0, l, 0)], .06), bar(.034, .012, .002), S(PAINT, 0x50575a), up=(1, 0, 0), worn=EDGES)
    body = PLASTIC
    g = lathe([(.017, 0), (.0215, .004), (.0245, .014), (.0250, .050), (.0225, .058), (.0225, .064), (.0250, .072), (.0235, .092), (.017, .098), (0, .099)], [body, body, body, body, BLACK, body, body, body, body], 20, (1, 7)).scale(1, 1, 1.35)
    p += g.turn('z', 90).move(.052, l + .012, 0)
    p += lathe([(.0085, 0), (.0085, .004), (.0064, .006), (.0075, .011), (0, .012)], KNOB, 12, (1,)).on((-.018, l + .026, -.026), (0, .5, -1)) + bat(20).scale(.8).on((.010, l + .030, -.022), (0, .8, -1)) + button(.0052, S(PAINT, 0x9a9e9c)).on((.030, l + .034, -.016), (0, 1, -.7)) + button(.0048, RED).on((-.040, l + .024, -.024), (0, .5, -1))
    return p + knob(.010, .012, S(PAINT, 0x44494a)).turn('z', 90).move(-.044, l + .012, .004)


def throttle_pair(l, n=2, gap=.047):
    """Flat levers side by side with thumb switches, turning about the origin; n of them."""
    p = P()
    for i in range(n):
        x, e = (i - (n - 1) / 2) * gap, 1 if i >= n / 2 else -1
        p += sweep(polyline([(x, l * .55, 0), (x, l, 0)], .06), bar(.028, .009, .0016), S(PAINT, 0x555c5f), up=(1, 0, 0), worn=EDGES)
        side = fillet([(-.036, -.004), (.030, -.004), (.040, .020), (.030, .046), (-.022, .052), (-.042, .030)], .013, 3)
        p += upright(side, gap * .88, PLASTIC, .005, seg=2).move(x - gap * .44, l, 0)
        if n == 2:
            p += (bat(24) if e > 0 else lathe([(.0075, 0), (.0075, .004), (.006, .005), (.007, .010), (0, .011)], KNOB, 12, (1,))).on((x + .006 * e, l + .038, -.034), (0, .55, -1)) + box(.012, .007, .018, S(PAINT, 0x8f9491), .002).on((x - .004 * e, l + .046, -.006), (0, 1, -.1)) + button(.0044, RED if e > 0 else S(PAINT, 0x9a9e9c)).on((x + .012 * e, l + .020, -.041), (0, .2, -1))
            p += knob(.0085, .010, S(PAINT, 0x44494a)).on((x + e * gap * .44, l + .022, .004), (e, 0, 0))
        else:
            p += box(.010, .004, .024, MARK, .001).on((x, l + .049, .0), (0, 1, -.05)) + legend('up', .9).on((x, l + .024, -.0405), (0, .25, -1), (0, 1, 0))
    return p


def jet_pedal(s=S(PAINT, 0x8b9294)):
    """Rudder pedal of a jet: ribbed box plate, hinge at the origin above it; the sole faces -z."""
    out = fillet([(-.050, -.030), (.050, -.030), (.056, -.110), (.050, -.220), (-.050, -.220), (-.056, -.110)], .012, 3)
    m = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1.]])
    p = plate([(x, y) for x, y in out], (), .006, s, .0014).map(m)
    p += every([box(.082, .005, .007, S(PAINT, 0x5d6466), .0015).on((0, y, -.004), (0, 0, -1), (0, 1, 0)) for y in (-.060, -.090, -.120, -.150, -.180, -.205)])
    p += upright([(-.012, -.035), (.050, -.035), (.050, -.050), (.006, -.215), (-.012, -.215)], .004, s, .001).move(-.056, 0, 0) + upright([(-.012, -.035), (.050, -.035), (.050, -.050), (.006, -.215), (-.012, -.215)], .004, s, .001).move(.052, 0, 0)
    return p + tube([(-.075, 0, .02), (.075, 0, .02)], .010, STEEL, 10, smooth=False) + tube([(0, 0, .02), (0, -.05, .012)], .012, s, 10, smooth=False)


def ejection_loop(w=.085, h=.075, r=.0072):
    """Yellow ring to pull between the knees, foot at the origin."""
    q = [np.array((x, y, 0)) for x, y in fillet([(-w * .36, 0), (w * .36, 0), (w * .5, h * .7), (w * .30, h), (-w * .30, h), (-w * .5, h * .7)], .020, 5)]
    return sweep(q, circle(r, 9), LOOP, up=(0, 0, 1), closed=True) + tube([(0, .002, 0), (0, h - .002, 0)], r * .8, LOOP, 8, smooth=False) + box(.030, .026, .018, S(PAINT, 0x9aa0a0), .004, 2).move(0, -.024, 0) + legend('eject', .82).on((0, h * .30, -r - .0004), (0, 0, -1), (0, 1, 0))


def side_handle():
    """Yellow handle of the seats that are fired from the sides of the pan, foot at the origin, along z."""
    q = [np.array((0, y, z)) for z, y in fillet([(-.062, 0), (.030, 0), (.066, .062), (.050, .094), (.008, .094), (-.048, .030)], .020, 4)]
    p = sweep(q, bar(.016, .017, .004), LOOP, up=(1, 0, 0), closed=True)
    return p + legend('eject', .8).on((-.0088, .046, .028), (-1, 0, 0), (0, .85, -.5)) + legend('eject', .8).on((.0088, .046, .028), (1, 0, 0), (0, .85, -.5))


def aces2(lean, at, handle='centre', back=LINER, seat_pan=FLEECE, belts=STRAP, high=.90, pad=S(CLOTH, 0x646957), fine=lambda *a: None, near=True, cells=((24, 22), (26, 22), (22, 18)), webbing=.016):
    """Ejection seat ACES II, with `near` False the plain one of another man. `at` is where cushion and back rest meet, `high` how far up the back rest the middle of the head lies."""
    a = math.radians(lean)
    U, N = np.array((0, math.cos(a), -math.sin(a))), np.array((0, math.sin(a), math.cos(a)))
    on = lambda p, x, t, h=0.: p.map(basis((0, 0, 0), N, U)).move(*(np.array((-x, 0, 0)) + U * t + N * h))
    p, box_t = P(), high + .015
    p += box(.405, .16, .400, SEATGREY, .008, 2).move(0, -.215, .215)
    p += cushion(.392, .385, .062, seat_pan, *(cells[0] if near else (8, 8)), 0, sag=.55, edge=S(CLOTH, 0x2a2b2b)).move(0, -.052, .215)
    side = fillet([(-.10, -.23), (.415, -.23), (.425, -.10), (.36, -.035), (.10, .035), (-.02, .16), (-.12, .19)], [.02, .03, .03, .05, .08, .06, .02], 4)
    for e in (1, -1):
        p += upright(side, .006, SEATGREY, .0014, .06).move(e * .214 - .003, 0, 0)
        rim_ = [np.array((e * .214, y, z)) for z, y in side[5:]]
        if near:
            p += sweep(rim_, circle(.0055, 7), SEATGREY.worn(.7), up=(1, 0, 0))
        fine(every([rivet(.0026, SEATGREY).on((e * .217, y, z), (e, 0, 0)) for z, y in ((.38, -.10), (.30, -.045), (.20, -.02), (.10, .012), (0, .09), (.38, -.18), (.28, -.18), (.18, -.18), (.08, -.18))]).move(*at))
    p += on(plate(rect(.420, .80, .018, 0, .36), (), .012, SEATGREY, .003, .08), 0, 0, -.045)
    p += on(cushion(.360, .64, .050, back, *(cells[1] if near else (14, 4)), 7, False, .10, edge=S(CLOTH, 0x5f6455)), 0, .345, -.034)
    for t in (.20, .47) if near else ():
        p += on(sweep(polyline([(-.178, .024, 0), (.178, .024, 0)], .03), [(-.004, .001), (.004, .001), (.004, -.002), (-.004, -.002)], S(TRIM, back.hex), up=(0, 1, 0), strip='stitch', ends=False), 0, t)
    p += on(box(.330, .200, .285, S(PAINT, 0x4e5558), .022, 3), 0, box_t, -.215)
    p += on(cushion(.275, .245, .046, pad, *(cells[2] if near else (10, 10)), 0, sag=.32, edge=pad), 0, box_t, -.020)
    p += on(box(.120, .010, .028, STEEL, .003, 2), 0, box_t - .152, .002) + on(plate(rect(.096, .012, .004), (), .002, S(PAINT, 0x0b0c0c), .0004), 0, box_t - .152, .0115)
    p += on(legend('danger', 1.1), .0, box_t + .150, -.075)
    for e in (1, -1):
        p += on(box(.052, .070, 1.12, S(PAINT, 0x474e52), .006, 2), e * .206, .52, -.170)
        p += on(box(.012, .072, 1.10, S(METAL, 0x7d8384), .002), e * .206, .52, -.169)
        p += on(lathe([(.0165, 0), (.0165, .030), (.0125, .040), (.0125, .100), (.016, .106), (.016, .150), (.010, .166), (0, .168)], [S(PAINT, 0x62696c)] * 4 + [S(PAINT, 0xb8bcb9)] * 3, 16, (1, 4)).turn('x', 90), e * .200, box_t + .030, -.070)
        p += on(plate(fillet([(-.026, -.13), (.026, -.13), (.026, .10), (0, .15), (-.026, .10)], .010, 3), [ring(.010, 0, .06, 12)], .005, S(PAINT, 0x5b6366), .0012), e * .184, box_t - .06, -.045)
        fine(on(every([screw(.0044, True).move(0, 0, z) for z in (-.40, -.26, -.12, .02, .16, .30, .44)]), e * .206, .52, -.099).move(*at))
        if handle == 'sides':
            p += (box(.030, .060, .10, SEATGREY, .006, 2).move(0, -.075, 0) + side_handle()).move(e * .236, -.010, .285)
        if not near:
            continue
        line = [U * t + N * h + np.array((e * x, 0, 0)) for x, t, h in ((.030, box_t - .152, .010), (.040, box_t - .19, .024), (.066, .58, .030), (.086, .42, .034), (.092, .26, .038), (.098, .12, .046), (.104, .045, .070), (.120, .030, .125), (.128, .026, .19))]
        line = spline(line, webbing)
        ups = [unit(N * max(0, 1 - i / len(line)) + np.array((0, .15 + i / len(line), 0))) for i in range(len(line))]
        p += belt(line, ups, .044, belts)
        k = len(line) // 2
        p += buckle(.052, .036).on(line[k] + N * .002, N, U) + (box(.030, .008, .046, STEEL, .003, 2) + box(.022, .005, .020, S(METAL, 0xb0b4b3), .002).move(0, .007, -.004)).on(line[-3], ups[-3], line[-1] - line[-3])
        lap = spline([(e * .212, -.03, .060), (e * .206, .020, .075), (e * .172, .040, .110), (e * .110, .028, .180), (e * .058, .030, .245), (e * .050, .020, .300)], .014)
        ups = [unit((-e * (1 if abs(q[0]) > .19 else .3), 1, 0)) for q in lap]
        p += belt(lap, ups, .046, belts)
        p += (box(.044, .010, .050, STEEL, .003, 2) + box(.030, .006, .026, S(PAINT, 0x2f7a45) if e < 0 else S(METAL, 0xb0b4b3), .002).move(0, .009, -.004)).on(lap[-5] + np.array((0, .004, 0)), (0, 1, 0), lap[-2] - lap[-6])
    if handle == 'centre':
        p += ejection_loop().turn('x', 52).move(0, .012, .400)
    if not near:
        return p.move(*at)
    p += on((lathe([(.030, -.12), (.036, -.105), (.036, .08), (.022, .105), (.010, .112), (.010, .135), (0, .136)], [S(PAINT, 0x34573b)] * 4 + [BRASS, BRASS], 18)).turn('x', 90), .262, .56, -.110)
    p += on(tube([(.262, -.10, .70), (.255, -.06, .72), (.232, -.05, .60), (.226, -.04, .40), (.22, -.03, .15)], .005, S(PAINT, 0x24302a), 7, .04), 0, 0)
    p += on(legend('acesdata', .95), .115, .735, -.031)
    p += (upright(fillet([(-.012, 0), (.012, 0), (.009, .085), (-.009, .085)], .008, 3), .006, RED, .0015) + legend('armed').on((.0066, .05, 0), (1, 0, 0), (0, 0, -1))).turn('x', -30).move(.224, -.05, .330)
    return p.move(*at)


def shroud(lip, front, s=MATT, nu=36, nv=8, sag=0., edge=True):
    """Glare shield: from the rim before the pilot (points left to right) down to the hull. `front` has as many points."""
    a, b = polyline_even(spline(lip, .02), nu + 1), polyline_even(front, nu + 1)
    p = grid(lambda u, v: a[round(u * nu)] * (1 - v) + b[round(u * nu)] * v - np.array((0, sag * math.sin(math.pi * v), 0)), nu, nv, s, both=.005)
    return p + (sweep(a, circle(.0095, 8), S(BAKE, 0x1a1b1c), up=(0, 0, 1)) if edge else P())


def polyline_even(pts, n):
    p = np.array(pts, float)
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    t = np.linspace(0, run[-1], n)
    return np.stack([np.interp(t, run, p[:, k]) for k in range(3)], 1)


def hud_body(w, front, back, low, high, s=S(PAINT, 0x232628)):
    """Housing of the head-up display with its lens and the two cheeks that hold the glass; `front` is the end at the pilot."""
    m, d = (front + back) / 2, back - front
    p = plate(fillet([(-w / 2, -d / 2), (w / 2, -d / 2), (w * .44, d / 2), (-w * .44, d / 2)], .010, 3), [ring(w * .33, 0, d * .06, 28)], high - low, s, .004, seg=2).move(0, low, m)
    p += cap(lathe([(w * .345, high + .003), (w * .325, high + .003), (w * .325, high - .012)], S(PAINT, 0x17191a), 28, (0,)), w * .33, high - .010, 'lens', 28, .004).move(0, 0, m + d * .06)
    for e in (1, -1):
        cheek = fillet([(back - .02, high - .030), (back - .045, high + .045), (m + .02, high + .098), (m - .028, high + .098), (m - .030, high + .045), (front + .01, high - .004), (front + .01, high - .030)], [.004, .02, .012, .008, .03, .006, .004], 4)
        p += upright(cheek, .0045, s, .0012).move(e * (w / 2 + .003) - .00225, 0, 0)
        p += every([screw(.0040).on((e * (w / 2 + .0055), y, z), (e, 0, 0)) for y, z in ((high - .018, m - .02), (high - .018, m + .06), (high + .05, m + .01))])
    return p


def console(inner, wide, z0, z1, top, low, s=SHELL, flange=GREY, coarse=1.):
    """Box along the left wall: top plate, side to the seat, folded edge. `wide(z)` is the x of the wall."""
    zs = np.linspace(z0, z1, 7)
    p = plate([(inner, z0)] + [(inner, z1)] + [(wide(z), z) for z in zs[::-1]], (), .003, s, .001, .05 * coarse).move(0, top - .003, 0)
    m = np.array([[0, -1, 0, 0], [0, 0, 1, 0], [1, 0, 0, 0], [0, 0, 0, 1.]])
    p += plate(rect(z1 - z0, top - low, .004, (z0 + z1) / 2, (top + low) / 2), (), .002, flange, .0008, .06 * coarse).map(m).move(inner + .002, 0, 0)
    p += sweep(polyline([(inner, top, z0), (inner, top, z1)], .05 * coarse), [(-.0025, -.020), (-.0025, .004), (0, .0065), (.004, .0065), (.004, 0), (0, 0), (0, -.020)], flange, up=(0, 1, 0), worn=(1, 2))
    return p + plate(rect(wide(z1) - inner, top - low, .002, (wide(z1) + inner) / 2, 0), (), .003, flange, .001, .06 * coarse).map(np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, 1, 0, 0], [0, 0, 0, 1.]])).move(0, (top + low) / 2, z1 - .002)


def boards(cabin, x, wide, top, z, items, side=1, to='still'):
    """Lays boards on a console from the front to the back: (depth, title, rows) or (depth, part)."""
    for it in items:
        d, m = it[0], z - it[0] / 2
        w = wide(m) - x - .008
        if len(it) > 2 or it[1] is None or isinstance(it[1], str):
            p = board(w, d, it[1], it[2] if len(it) > 2 else ())
        else:
            p = it[1]
        cabin.add(p.move(side * (x + .004 + w / 2), top, m), to=to)
        z -= d
    return z


def jet_shell(c, F, G, turn, front, rear, back, floor, frames, hooks, bow, deck, rise, span, wall=SHELL, ground=S(PAINT, 0x4a5053), ahead_=S(PAINT, 0x3a3f42), skin=S(PAINT, 0x6b757c)):
    """Tub of a single-seat jet: walls, floor, ends, the rail of the canopy, the bow behind the seat and the deck under it. `turn` is the angle of the hull at which its opening begins; returns the rim as a function of z."""
    edge = lambda z: F.ring(z, turn)
    fine = lambda *p: c.add(*p, to='still+')
    turned = lambda p, side: p if side > 0 else p.mirror()
    half = grid(lambda u, v: (lambda z, e: (F.wall(z, e[1] - .012 - (e[1] - floor + .08) * v, 1, .026), e[1] - .012 - (e[1] - floor + .08) * v, z))(front + (rear - front) * u, edge(front + (rear - front) * u)), 40, 14, wall)
    for z in frames:
        ys = np.linspace(edge(z)[1] - .02, floor - .02, 14)
        path = [np.array((F.wall(z, y, 1, .026), y, z)) for y in ys]
        ups = [(-1, 0, 0)] * len(path)
        half += sweep(path, [(-.018, 0), (-.011, .001), (-.009, .014), (.009, .014), (.011, .001), (.018, 0)], wall, up=ups, worn=(1, 2, 3))
        fine(*(turned(along(path, ups, lambda: rivet(.0024, wall), .036, x, .001), k) for x in (-.0145, .0145) for k in (1, -1)))
    c.add(half, half.mirror())
    w = F.wall(front, floor, 1, 0) + .1
    c.add(plate([(-w, rear), (w, rear), (w, front), (-w, front)], (), .003, ground, .001, .06).move(0, floor - .003, 0))
    top = edge(front)[1] + .06
    c.add(grid(lambda u, v: ((2 * u - 1) * F.wall(front, top - (top - floor + .08) * v, 1, .015), top - (top - floor + .08) * v, front), 14, 14, ahead_))
    for x in (-.13, .13):
        c.add(sweep(polyline([(x, floor, front - .80), (x, floor, front - .04)], .05), [(-.055, 0), (-.045, .006), (-.040, .001), (.040, .001), (.045, .006), (.055, 0), (.055, -.001), (-.055, -.001)], S(PAINT, 0x6a7174), up=(0, 1, 0), worn=(1, 4)))
    rail = [np.array((edge(z)[0], edge(z)[1], z)) for z in np.linspace(rear - .02, front + .02, 34)]
    sec = [(-.040, -.060), (-.040, -.006), (-.036, .000), (-.012, .002), (-.010, .012), (-.006, .016), (.012, .018), (.016, .014), (.018, -.004), (.040, -.028), (.040, -.045), (.010, -.060)]
    for k in (1, -1):
        c.add(turned(sweep(rail, sec, [wall, wall, wall, RUBBER, RUBBER, wall, wall, RUBBER, skin, skin, wall, wall], up=(0, 1, 0), worn=(1, 6)), k))
        fine(turned(along(rail, (0, 1, 0), lambda: screw(.0036), .085, -.026, .0008, .03), k), turned(along(rail, (0, 1, 0), lambda: rivet(.0022, wall), .030, -.0402, -.026, .02), k))
        for z in hooks:
            e = edge(z)
            c.add(turned(box(.030, .026, .070, STEEL, .004, 2).move(e[0] - .050, e[1] - .030, z) + lathe([(.0075, -.045), (.0075, .045), (0, .045)], ALU, 12, (0,)).turn('x', 90).move(e[0] - .050, e[1] + .002, z) + every([lathe([(.012, -.006), (.012, .006), (0, .006)], STEEL, 12).turn('x', 90).move(e[0] - .050, e[1] + .002, z + q) for q in (-.028, .028)]), k))
    z, lean, width = bow
    arch = [G.ring(z, a, .012) for a in np.linspace(.0, math.pi, 44)]
    arch = [np.array((q[0], q[1], q[2] + lean * (q[1] - arch[0][1]))) for q in arch]
    c.add(frame_channel(arch, (0, 0, 1), width, .030, wall))
    fine(*(along(arch, (0, 0, 1), lambda: screw(.0040), .062, x, .0002, .03) for x in (width * .33, -width * .33)))
    end = rear - .06
    c.add(grid(lambda u, v: ((2 * u - 1) * (F.wall(back - (back - end) * v, deck + .015, 1, .02)), deck + rise * v ** 1.5, back - (back - end) * v), 16, 10, wall))
    c.add(grid(lambda u, v: ((1 - 2 * u) * F.wall(back, deck - (deck - floor + .08) * v, 1, .02), deck - (deck - floor + .08) * v, back), 16, 14, wall))
    c.add(grid(lambda u, v: (lambda q: q * (1, 1, 0) * (1 - .5 * v) + np.array((0, .5 * v * (deck + .05), rear - .05)))(F.ring(rear - .05, turn + (math.pi - 2 * turn) * (1 - u), .004)), 24, 3, wall))
    m, d = back - .22, deck + .015
    c.add(box(.24, .085, .20, S(PAINT, 0x33383b), .008, 2).move(0, d, m), box(.10, .06, .15, S(PAINT, 0x454c50), .006, 2).move(.21, d, m + .02), box(.09, .05, .13, S(PAINT, 0x454c50), .006, 2).move(-.21, d, m))
    c.add(*(plug(.010).move(x, d + .08, m + .04) for x in (-.06, .06)), cable([(.06, d + .115, m + .04), (.09, d + .135, m + .02), (.18, d + .115, m - .04), (.27, d + .065, m - .13)], .005), cable([(-.06, d + .115, m + .04), (-.10, d + .135, m + .01), (-.19, d + .105, m - .05), (-.28, d + .065, m - .13)], .005, S(PAINT, 0x7c5a22)))
    for lo, hi, a0, a1 in ((span[0], rear - .03, 0, TAU), (front + .02, span[1], 0, TAU), (rear - .03, front + .02, math.pi - turn, TAU + turn)):
        c.shade(grid(lambda u, v: F.ring(lo + (hi - lo) * v, a0 + (a1 - a0) * u), 40, 8, wall))
    c.shade(*(grid(lambda u, v: F.ring(z, u * TAU) * (v, v, 1), 24, 2, wall) for z in span))
    return edge


def on_face(c):
    """Returns the function that puts a part on the instrument panel, u to the right of the pilot and v up, and the live dials as (u, v, r)."""
    o, n = np.array(c.shape['panel']['o']), unit(c.shape['panel']['n'])
    ahead = unit(np.array((0, 1, 0)) - n * n[1])
    put = lambda p, u, v, h=0.: p.map(basis((0, 0, 0), n, ahead)).move(*(o + np.array((-1, 0, 0)) * u + ahead * v + n * h))
    return put, [(-(np.array(d['p']) - o)[0], float((np.array(d['p']) - o) @ ahead), d['r']) for d in c.shape['dials']]


def slope(z0, y0, z1, y1):
    """Returns the function that puts a part on a panel rising from (z0, y0) to (z1, y1): x, share of the way up, height."""
    a, b = np.array((0, y0, z0)), np.array((0, y1, z1))
    up = unit(np.cross((1, 0, 0), a - b))
    return (lambda p, x, t, h=.005: p.on(a + (b - a) * t + np.array((x, 0, 0)) + up * h, up, b - a)), float(np.linalg.norm(b - a))


def quilt(fn, nu, nv, s, cu, cv, depth=.008):
    """Padded lining sewn in diamonds over the surface fn(u, v) -> (point, direction into the cabin)."""
    def at(u, v):
        p, n = fn(u, v)
        a, b = math.pi * (u * cu + v * cv), math.pi * (u * cu - v * cv)
        return np.array(p) + np.array(n) * depth * (abs(math.sin(a)) * abs(math.sin(b))) ** .5
    return grid(at, nu, nv, s)
