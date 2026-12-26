"""Parts of Soviet and Russian jet cockpits, in the terms of kit.py: K-36DM seat, sticks, throttles, head-up displays, screens, key fields, and the shell of a single-seat cabin."""
import contextlib
import sys

import numpy as np

from kit import *  # noqa: F401,F403
from kit import _rng

LEAD, INK = S(PAINT, 0x8d9ca3), S(PAINT, 0x202324)
HOOD, HIDE_BLACK, STRAP = S(LEATHER, 0x26282a), S(LEATHER, 0x222324), S(TRIM, 0xa79f88)
MX = np.array([[0, 1, 0, 0], [0, 0, 1, 0], [1, 0, 0, 0], [0, 0, 0, 1.]])


@contextlib.contextmanager
def edges(q=.5):
    """Parts built inside get only this share of their edges: for what always lies far from the eye, or for a deck with two of everything."""
    k = sys.modules['kit']
    old = {n: getattr(k, n) for n in ('lathe', 'cap', 'fillet', 'tube', 'circle', 'cushion', 'screw', 'plate')}
    few = lambda n, least: max(least, round(n * q))
    new = dict(
        lathe=lambda prof, s=k.GREY, n=16, worn=(): old['lathe'](prof, s, few(n, 5), worn),
        cap=lambda p, r, y, key, n=16, dome=0., spin=0.: old['cap'](p, r, y, key, few(n, 5), dome, spin),
        fillet=lambda pts, r, n=4: old['fillet'](pts, r, few(n, 1)),
        tube=lambda pts, r, s=k.STEEL, n=8, step=.02, *a, **o: old['tube'](pts, r, s, n, step / q, *a, **o),
        circle=lambda r, n=8: old['circle'](r, few(n, 5)),
        cushion=lambda w, d, h, s=k.HIDE, nx=22, nz=22, *a, **o: old['cushion'](w, d, h, s, few(nx, 8), few(nz, 8), *a, **o),
        screw=lambda r=.0042, washer=False, key='screw': old['screw'](r, washer and q > .6, key),
        plate=lambda outline, holes=(), th=.0015, s=k.GREY, b=.0008, dice=0., seg=1: old['plate'](outline, holes, th, s, b, dice / q, 1))
    homes = [vars(m) for m in (k, sys.modules[__name__], sys.modules['__main__'])]
    try:
        for h in homes:
            h.update({n: f for n, f in new.items() if n in h})
        yield
    finally:
        for h in homes:
            h.update({n: f for n, f in old.items() if n in h})


def turned(p, side):
    return p if side > 0 else p.mirror()


def cheek(outline, th, s, b=.0012, holes=(), seg=1, dice=0.):
    """A plate that stands upright: outline in (z, y), `th` thick along x around x = 0."""
    return plate(outline, holes, th, s, b, dice, seg).map(MX).move(-th / 2, 0, 0)


def plain(p, u=.31, v=.62):
    """Takes the pattern off a part: glass, mirrors."""
    p.uv = [[(u + a * .04, v + b * .04) for a, b in q] for q in p.uv]
    return p


def calm(p, k=.25):
    """Keeps the paint on edges that are touched but not scraped."""
    p.mat = [S(m.layer, m.hex, min(m.wear, k)) for m in p.mat]
    return p


def tile(key, a0, b0, a1, b1, w, d, h=.004, edge=.0009, s=None):
    """A key whose top shows a part of a print, shares counted from its upper left corner."""
    l = LABELS[key]
    ua, ub = (l['u0'] + (l['u1'] - l['u0']) * a for a in (a0, a1))
    va, vb = (l['v1'] - (l['v1'] - l['v0']) * b for b in (b0, b1))
    x, z = w / 2, d / 2
    v = [(-x, 0, -z), (x, 0, -z), (x, 0, z), (-x, 0, z), (-x + edge, h, -z + edge), (x - edge, h, -z + edge), (x - edge, h, z - edge), (-x + edge, h, z - edge)]
    top = [(ub, vb), (ua, vb), (ua, va), (ub, va)]
    rim = [(ua + (ub - ua) * .04, va + (vb - va) * .06)] * 4
    return P(v, [(7, 6, 5, 4)] + [((i + 1) % 4, i, 4 + i, 4 + (i + 1) % 4) for i in range(4)], [top[::-1]] + [rim] * 4, [s or S(PRINT)] * 5)


def keyfield(key, nx, ny, size=1., h=.0045, s=INK, rim=.004):
    """A block of lettered keys cut from a print drawn with `caps`."""
    l = LABELS[key]
    w, d = l['w'] * size, l['h'] * size
    cw, cd = w / nx, d / ny
    p = plate(rect(w + rim * 2, d + rim * 2, .003), (), .003, s, .0008)
    return p + every([tile(key, (i + .07) / nx, (j + .09) / ny, (i + .93) / nx, (j + .91) / ny, cw * .84, cd * .82, h).move(w / 2 - (i + .5) * cw, .003, d / 2 - (j + .5) * cd) for i in range(nx) for j in range(ny)])


def flat_print(key, size=1.):
    return label(key, .0016, size)


def pin(lean=22, tip=S(PAINT, 0xc9c8bd), k=1.):
    """Small switch, cheap enough for whole rows."""
    foot = lathe([(.0066, 0), (.0066, .0022), (.0042, .003), (.0036, .006)], STEEL, 8)
    arm = lathe([(.0015, 0), (.0017, .009), (.0031, .012), (.0029, .0185), (0, .0195)], [STEEL, STEEL, tip, tip], 7).turn('x', lean).move(0, .005, 0)
    return (foot + arm).scale(k)


def guard(open_=False, s=RED):
    """Switch under a red lid."""
    p = plate(rect(.019, .036, .002), (), .002, INK, .0006) + tube([(-.0085, .004, .015), (.0085, .004, .015)], .0022, STEEL, 7, smooth=False)
    c = lathe_rect(.016, .032, .004, [(0, 0), (.0004, .0085), (.002, .0105)], s, 2) + plate(rect(.0125, .0285, .002), (), .0008, s, .0002).move(0, .0100, 0)
    return p + (c.move(0, 0, -.016).turn('x', -72).move(0, .004, .015) if open_ else c.move(0, .0022, -.0005))


def push(key='lampyellow', w=.013, d=.010, s=None, h=.004):
    """Square lamp or lit button."""
    return lathe_rect(w * 1.3, d * 1.36, .0015, [(0, 0), (.0004, .0022), (.0012, .0028)], INK, 1) + box(w, h, d, s or S(BAKE, 0x3a3d3d), .001)


def drum(w=.017, d=.034):
    """Counter with a thumb wheel."""
    p = plate(rect(w, d, .002), (rect(w * .62, d * .72),), .003, INK, .0007)
    roll = lathe([(d * .33, -w * .28), (d * .33, w * .28)], S(TRIM, 0xa8aaa2), 16).turn('z', 90).move(0, -.0045, 0)
    return p + roll + box(w * .62, .0004, .0012, YELLOW, 0).move(0, .0062, 0)


def breakers(key, n=8, tip=S(PAINT, 0x5f93b5), size=1.):
    """A row of circuit breakers over its lettering."""
    l = LABELS[key]
    w = l['w'] * size
    p = plate(rect(w + .006, .036, .002), (), .002, INK, .0006) + label(key, size=size).move(0, .002, -.0115)
    for i in range(n):
        x = w / 2 - (i + .5) * w / n
        p += box(.0085, .0025, .015, S(BAKE, 0x17191a), .0008).move(x, .002, .0055) + pin(18 if (i * 5 + n) % 7 else -20, tip, .82).move(x, .0035, .0055)
    return p


def unit_box(w, d, h, parts=(), s=INK, handles=False):
    """Front of a black box in a console, its corner screws, and parts as (part, x, z)."""
    p = plate(rect(w, d, .004), (), h, s, .0012)
    p += every([screw(.0034, True).move(x * (w / 2 - .007), h, z * (d / 2 - .007)) for x in (-1, 1) for z in (-1, 1)])
    if handles:
        p += every([grab(d * .5, .016, .003, STEEL).move(x * (w / 2 - .011), h, 0) for x in (-1, 1)])
    return p + every([q.move(x, h, z) for q, x, z in parts])


def dome_lamp(r=.019):
    """Silver flood lamp on a joint; it shines along -y turned by the caller."""
    p = lathe([(.006, 0), (.006, .010), (r * .62, .014), (r * .98, .022), (r, .040), (r * 1.10, .0405), (r * 1.10, .046), (r * .9, .047)], [ALU, ALU, ALU, ALU, STEEL, STEEL, STEEL], 20, (4, 5))
    return cap(p, r * .9, .0445, 'lens', 18, -.003) + round_knob(.006, .009).on((r * .9, .026, 0), (1, 0, 0))


def screen_frame(w, h, keys=5, sides=True, depth=.016, s=INK, knobs=True):
    """Frame of a screen the game draws; the glass lies 3 mm above the foot. Keys run along the lower edge and, with `sides`, both sides."""
    m = .0175 if keys else .011
    out, hole = rect(w + 2 * m, h + 2 * m, .006), rect(w, h, .003)
    p = plate(out, (hole,), depth, s, .0014)
    p += lathe_rect(w + .001, h + .001, .003, [(0, depth - .001), (-.0002, .002)], S(BAKE, 0x101112), 3)
    p += every([screw(.0032).move(x * (w / 2 + m - .005), depth, z * (h / 2 + m - .005)) for x in (-1, 1) for z in (-1, 1)])
    if keys:
        for k in range(keys):
            at = (k - (keys - 1) / 2) / keys * .92
            p += box(w / keys * .50, .0045, .0085, S(BAKE, 0x3c4142), .0012).move(at * w, depth, -h / 2 - m * .5)
            if sides:
                p += every([box(.0085, .0045, h / keys * .50, S(BAKE, 0x3c4142), .0012).move(x * (w / 2 + m * .5), depth, at * h) for x in (-1, 1)])
        if knobs:
            p += round_knob(.0055, .010).move(w * .40, depth, h / 2 + m * .5) + round_knob(.0055, .010).move(-w * .40, depth, h / 2 + m * .5)
    return p


def hud_body(w=.20, y0=0., front=.075, long=.30, label_=True):
    """Black box of a head-up display. Origin in the middle of the foot of the nearer pane, z ahead; the front face looks at the pilot at z = -front."""
    prof = fillet([(-front, -.092), (-front, -.018), (-front + .022, .0), (long - front - .06, .0), (long - front, -.03), (long - front, -.092)], [.004, .008, .008, .02, .02, .004], 3)
    p = cheek(prof, w, INK, .003, seg=2)
    p += lathe([(w * .36, 0), (w * .36, .007), (w * .335, .009), (w * .325, .009), (w * .325, .004)], S(PAINT, 0x2f3334), 32, (1, 2)).move(0, 0, .055)
    p += cap(P(), w * .325, .004, 'lens', 30, .006).move(0, 0, .055)
    f = lambda q, x, y: q.on((x, y - .055, -front), (0, 0, -1), (0, 1, 0))
    p += f(plate(rect(w * .98, .062, .004), (), .003, S(PAINT, 0x2a2d2e), .001), 0, 0)
    p += f(round_knob(.0115, .016), w * .30, .004) + f(pointer_knob(.0105, 60, False).scale(.95), -w * .27, .002) + f(pin(15), w * .02, .006) + f(pin(-15), w * .13, .006)
    if label_:
        p += f(label('ils', size=1.1), w * .30, .023) + f(label('test', size=1.), w * .02, .023) + f(label('den', size=1.1), -w * .25, .023) + f(label('yarkost', size=1.), w * .29, -.020)
    p += every([f(screw(.0036, True), x * w * .44, y) for x in (-1, 1) for y in (-.021, .021)])
    return p


def hud_arms(w, h, lean=.5, top=False):
    """Side holders of the panes with their triangular holes, origin as in `hud_body`."""
    p = P()
    a = lambda y, z: (z, y)
    out = [a(-.03, -.045 + h * lean / 2), a(-.03, .125 + h * lean / 2), a(h * .50, .040), a(h * .56, .022), a(h * .56, .008), a(h * .10, h * lean / 2 - .020)]
    out = [a(-.03, .025), a(-.03, .150), a(h * .52, .072), a(h * .52, .050), a(h * .30, h * lean / 2 - h * .30 * lean + .010)]
    hole = [a(.002, .066), a(.002, .118), a(h * .36, .068)]
    for x in (-1, 1):
        p += cheek(fillet(out, .006, 3), .0035, INK, .0009, (fillet(hole, .005, 3),)).move(x * (w / 2 + .0035), 0, 0)
        p += every([screw(.0034).on((x * (w / 2 + .0055), y, z), (x, 0, 0)) for y, z in ((-.012, .045), (-.012, .13))])
    return p


def bellows(r0=.095, r1=.034, h=.15, n=8, d=None):
    """Rubber gaiter of the stick."""
    prof = [(r0 * 1.16, 0), (r0 * 1.16, .004), (r0 * 1.02, .005)]
    for i in range(n):
        t = i / n
        r = r0 + (r1 - r0) * t ** .85
        prof += [(r, .008 + (h - .014) * t), (r * .985, .008 + (h - .014) * (t + .42 / n)), (r * .985 - .012, .008 + (h - .014) * (t + .62 / n)), ]
    prof += [(r1 * .8, h)]
    p = lathe(prof, [INK, INK] + [S(BAKE, 0x1c1d1d)] * (len(prof) - 3), 24, (0,))
    return p if d is None else p.scale(1, 1, d)


def stick_su(h=.62, head=S(PAINT, 0x74848b), paint=S(PAINT, 0x74848b)):
    """Control stick of the Su-27 and Su-25: painted column and head, black ribbed grip, trim hat, red button. Hinge at the origin."""
    y0 = h - .215
    p = lathe([(.019, .0), (.019, y0 - .085), (.029, y0 - .078), (.030, y0 - .012), (.024, y0)], [paint, paint, paint, paint], 20, (1, 3))
    p += box(.016, .040, .012, S(PAINT, 0x6b777c), .002).move(0, y0 - .068, -.030) + screw(.004).on((.0295, y0 - .045, 0), (1, 0, 0))
    t = np.linspace(0, 1, 15)
    path = [np.array((0, y0 + .135 * q, -.012 * math.sin(q * math.pi) + .012 * q)) for q in t]
    k = np.arange(15)
    p += sweep(path, [(math.cos(a) * .0175, math.sin(a) * .0245) for a in np.linspace(0, TAU, 19)[:-1]], S(TRIM, 0x1f2021), up=(0, 0, 1), sizes=1 + .07 * np.sin(t * math.pi) + .035 * np.abs(np.sin(t * math.pi * 3)), round_=True, strip='ribs')
    p += box(.062, .008, .050, INK, .003, 2).move(-.010, y0 + .002, .002)
    top = y0 + .135
    neck = sweep([np.array((0, top - .012, .010)), np.array((0, top + .020, .008)), np.array((0, top + .040, .002))], fillet(rect(.040, .052), .014, 4), head, up=(0, 0, 1), sizes=[.92, 1.04, 1.02])
    side = fillet([(-.030, -.016), (-.016, -.030), (.022, -.026), (.034, -.004), (.030, .018), (.004, .026), (-.020, .012)], [.006, .010, .012, .012, .012, .010, .006], 4)
    p += calm(neck + cheek(side, .056, head, .011, seg=3).move(-.008, top + .028, .004) + cheek([(z * .80, y * .80) for z, y in side], .040, head, .009, seg=3).move(.026, top + .026, .004))
    face = unit((0, .52, -1))
    f = lambda q, x, y, l=.0: q.on(np.array((x, top + .044 + y, -.024 + .52 * y)) + np.array(face) * l, face)
    p += f(lathe([(.0150, 0), (.0150, .006), (.0125, .010), (.0125, .015), (.0085, .0165), (0, .0150)], [INK, INK, BAKELITE, BAKELITE, BAKELITE], 20, (1, 3)), .024, -.002)
    p += f(lathe([(.0105, 0), (.0105, .005), (.0085, .014), (.0070, .0165), (0, .017)], [ALU, ALU, RED, RED, RED], 18, (0,)), -.006, .012)
    p += f(lathe([(.0085, 0), (.0085, .009), (.0070, .011), (0, .011)], ALU, 16, (1,)), -.028, .006)
    p += f(plate(rect(.013, .034, .003), (), .003, ALU, .0008) + box(.006, .004, .018, S(BAKE, 0x7c2a22), .001).move(0, .002, 0), -.004, -.026)
    p += lathe([(.0165, 0), (.0165, .010), (.0135, .013), (0, .013)], INK, 18, (1,)).on((.044, top + .024, .004), (1, .1, 0)) + screw(.0036).on((-.0372, top + .020, .010), (-1, 0, 0))
    lever_ = spline([(0, top + .006, .032), (0, top - .020, .052), (0, top - .070, .056), (0, top - .115, .046)], .010)
    p += sweep(lever_, bar(.013, .0032, .0009), ALU, up=(0, 0, 1), worn=EDGES) + sweep(spline([(0, top + .036, .030), (0, top + .040, .048), (0, top + .010, .056)], .008), bar(.018, .004, .001), RED, up=(0, 0, 1), worn=EDGES)
    return p + conduit([(-.014, y0 - .02, .026), (-.020, y0 - .10, .034), (-.020, y0 - .20, .038)], .006)


def twin_throttle(l=.16, w=.040, gap=.050, n=2, s=S(PAINT, 0x3c464a), names=None):
    """Throttle levers side by side on arms of length l, hinge at the origin; the grips are shaped for the hand and carry thumb switches."""
    out = P()
    for i in range(n):
        x = (i - (n - 1) / 2) * gap
        p = sweep(polyline([(x, 0, 0), (x, l + .01, 0)], .05), bar(.022, .007, .0012), STEEL, up=(1, 0, 0), worn=EDGES)
        grip = [(-.030, l - .004), (.026, l - .008), (.040, l + .020), (.034, l + .052), (.008, l + .064), (-.026, l + .054), (-.040, l + .024)]
        p += cheek(fillet(grip, [.010, .010, .012, .014, .014, .014, .012], 4), w, s, .007, seg=3).move(x, 0, 0)
        p += push(w=.012, d=.009, s=S(BAKE, 0x8a2a20) if i else None).on((x, l + .0575, -.012), unit((0, 1, -.25)))
        if names:
            p += flat_print(names[i], .95).on((x, l + .062, .013), unit((0, 1, .28)))
        out += p
    e = (n - 1) / 2 * gap + w / 2
    if n == 2:
        side = lambda q, y, z: q.on((-e, l + y, z), (-1, 0, 0), (0, 1, 0))
        out += side(round_knob(.0085, .010), .040, .012) + side(pin(20, k=.9), .018, .014) + side(button(.0055, YELLOW), .036, -.016) + side(pin(-20, k=.9), .014, -.014)
    return out


def pedal_su(s=S(METAL, 0x6d767a)):
    """Rudder pedal hanging from its bracket: ribbed sole, raised rims, strap. Hinge at the origin, the sole faces -z."""
    out = fillet([(-.050, .10), (.050, .10), (.055, .28), (.040, .315), (-.040, .315), (-.055, .28)], .014, 4)
    m = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, -1, 0, 0], [0, 0, 0, 1.]])
    p = plate(out, [ring(.010, x, y, 12) for x in (-.028, 0, .028) for y in (.135, .285)], .005, s, .0015, .05).map(m)
    p += every([sweep([np.array((-.044, -y, -.006)), np.array((.044, -y, -.006))], [(-.004, 0), (-.0025, .005), (.0025, .005), (.004, 0)], S(BAKE, 0x232525), up=(0, 0, -1)) for y in np.linspace(.160, .262, 7)])
    p += every([cheek([(.0, -.02), (.018, -.02), (.020, -.27), (-.012, -.29), (-.012, -.10)], .004, s, .001).move(x, 0, 0) for x in (-.056, .056)])
    p += tube([(-.066, -.012, .008), (.066, -.012, .008)], .009, STEEL, 12, smooth=False)
    arc = [np.array((.056 * math.cos(a), -.185, -.010 - .072 * math.sin(a))) for a in np.linspace(0, math.pi, 17)]
    return p + belt(arc, [unit((math.cos(a), 0, -math.sin(a) - .001)) for a in np.linspace(0, math.pi, 17)], .028, S(TRIM, 0x3a3a36))


def eject_loops():
    """The two red loops of the ejection handle, foot at the origin, leaning to the pilot."""
    p = P()
    for k in (1, -1):
        path = spline([(k * .012, 0, 0), (k * .012, .036, 0), (k * .038, .062, 0), (k * .070, .084, 0), (k * .080, .112, 0), (k * .062, .136, 0), (k * .030, .134, 0), (k * .010, .108, 0), (k * .0075, .060, 0)], .009)
        p += sweep(path, [(math.cos(a) * .0058, math.sin(a) * .0088) for a in np.linspace(0, TAU, 11)[:-1]], RED, up=(0, 0, -1), round_=True)
        p += tile('katapult', .5 if k < 0 else 0, 0, 1 if k < 0 else .5, 1, .034, .011, .0008).on((k * .046, .1365, -.0085), (0, 0, -1), (0, 1, 0))
    return p.turn('x', -48) + box(.066, .030, .046, HIDE_BLACK, .008, 2).move(0, -.018, .004)


def k36(cover=CANVAS, shell=S(PAINT, 0x2f3538), strap=STRAP, harness=True, pan=.0):
    """K-36DM ejection seat. Origin: where back and seat meet, on the seat; the pilot's eye lies 0.80 above and about 0.03 ahead of it. Leans back by 14 degrees."""
    a = math.radians(14)
    up, ahead = np.array((0, math.cos(a), -math.sin(a))), np.array((0, math.sin(a), math.cos(a)))
    B = lambda p, x, y, z=0.: p.map(basis((0, 0, 0), up, ahead)).move(*(np.array((x, 0, 0)) + up * y + ahead * z))
    F = lambda p, x, y, z=0.: p.map(basis((0, 0, 0), ahead, up)).move(*(np.array((x, 0, 0)) + up * y + ahead * z))
    p = P()
    side = fillet([(-.10, -.20), (.36, -.20), (.44, -.10), (.44, .010), (.34, .060), (.10, .060), (.02, .13), (-.06, .13)], [.02, .03, .03, .02, .03, .03, .03, .02], 4)
    for k in (1, -1):
        p += cheek(side, .020, shell, .004, seg=2, dice=.06).move(k * .232, 0, 0)
        p += every([screw(.0042).on((k * .2425, y, z), (k, 0, 0)) for y, z in ((-.16, -.05), (-.16, .32), (.02, .38), (.03, .12))])
        p += pad_roll([(k * .232, .072, .10), (k * .232, .072, .20), (k * .232, .066, .32), (k * .232, .020, .435)], .013, HIDE_BLACK, (0, 1, 0), .03, 9, False)
        p += lathe([(.036, 0), (.036, .006), (.028, .012), (0, .012)], S(PAINT, 0x3b4144), 18, (1,)).on((k * .243, -.05, .30), (k, 0, 0))
    p += box(.445, .012, .52, shell, .002).move(0, -.06, .17) + box(.445, .11, .016, shell, .004, 2).move(0, -.13, .432)
    p += cushion(.43, .42, .070, cover, 18, 16, 0, sag=.20, edge=S(CLOTH, 0x57553d)).move(0, -.052, .215)
    for k in (1, -1):
        p += B(cheek(rect(.040, .62, .012, -.030, .32), .026, shell, .004, seg=2), k * .206, 0)
    p += F(plate(rect(.40, .60, .02, 0, .30), (), .012, shell, .003, .08), 0, 0, -.044)
    p += cushion(.375, .585, .046, HIDE_BLACK, 24, 30, 9, False, .06).map(basis((0, 0, 0), ahead, up)).move(*(up * .30 - ahead * .034))
    face = [(-.150, .640), (.150, .640), (.176, .700), (.176, .860), (.120, .925), (-.120, .925), (-.176, .860), (-.176, .700)]
    back = [(x * 1.16, .640 + (y - .640) * 1.02) for x, y in face]
    rim = [(-.040, .0), (-.050, .006), (.014, .0), (.150, .0)]
    rows = [[np.array((x * q, 0, 0)) + up * (.785 + (y - .785) * q) + ahead * z for x, y in fillet(o, r, 5)] for o, q, z, r in ((face, .72, .012, .05), (face, .90, .008, .045), (face, .99, -.008, .035), (face, 1.03, -.030, .03), (back, 1.0, -.10, .02), (back, 1.0, -.275, .02))]
    n = len(rows[0])
    v = [q for r in rows for q in r] + [up * .785 + ahead * .008]
    quads = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(rows) - 1) for i in range(n)] + [(i + 1, i, len(v) - 1) if i < n - 1 else (0, i, len(v) - 1) for i in range(n)]
    hull = P(v, [q[::-1] for q in quads], [], [HIDE_BLACK] * len(quads)).project()
    if (newell(hull.v[list(hull.f[-1])]) @ ahead) < 0:
        hull.f = [q[::-1] for q in hull.f]
        hull.uv = [q[::-1] for q in hull.uv]
    p += hull
    seam = [np.array((x * 1.035, 0, 0)) + up * (.785 + (y - .785) * 1.035) - ahead * .030 for x, y in fillet(face, .03, 5)]
    p += sweep(seam, circle(.0045, 6), HIDE_BLACK, up=tuple(ahead), closed=True)
    p += along([q for q in seam[len(seam) // 8:len(seam) // 2 + 6]], tuple(ahead), lambda: rivet(.0034, STEEL), .045, .010, .0)
    pad = cushion(.272, .232, .034, HIDE_BLACK, 26, 16, 7, False, .10)
    p += pad.map(basis((0, 0, 0), ahead, up)).move(*(up * .782 + ahead * .000))
    p += F(flat_print('zavod', .80), 0, .660, .004)
    for k in (1, -1):
        p += F(belt([np.array((k * .150, .004, z)) for z in np.linspace(-.075, .10, 9)], (0, 1, 0), .022, S(TRIM, 0x4b4d49)), 0, .775, -.012) + F(buckle(.028, .020, .0016), k * .150, .735, -.006)
        p += every([F(lathe([(.0052, 0), (.0052, .0014), (.003, .003), (0, .003)], STEEL, 10, (1,)), k * x, y, -.002) for x, y in ((.085, .908), (.030, .912), (.105, .662), (.145, .690))])
    for k in (1, -1):
        boom = lathe([(0, .001), (.030, 0), (.034, .004), (.036, .012), (.036, .055), (.0385, .058), (.0385, .082), (.036, .085), (.036, .30), (.030, .312), (0, .312)], [ALU, ALU, ALU, INK, INK, STEEL, INK, INK, INK, INK], 24, (2, 6))
        p += boom.map(basis((0, 0, 0), -ahead, up)).move(*(np.array((k * .232, 0, 0)) + up * .600 - ahead * .010))
        p += sweep([np.array((k * .232 + math.cos(q) * .0395, 0, 0)) + up * (.600 + math.sin(q) * .0395) - ahead * .165 for q in np.linspace(0, TAU, 21)[:-1]], bar(.024, .003, .0008), S(LEATHER, 0x6b4a33), up=[np.array((math.cos(q), 0, 0)) + up * math.sin(q) for q in np.linspace(0, TAU, 21)[:-1]], closed=True)
        p += B(cheek(rect(.10, .10, .02, -.06, .57), .012, shell, .003), k * .20, 0)
        p += conduit([np.array((k * .226, 0, 0)) + up * y + ahead * z for y, z in ((.56, -.03), (.42, -.015), (.24, -.02), (.10, -.05), (.0, -.09))], .0065)
        p += lathe([(.013, 0), (.013, .05), (.010, .058), (0, .058)], [S(PAINT, 0x3f5f7a), ALU, ALU], 14, (1,)).map(basis((0, 0, 0), up, ahead)).move(*(np.array((k * .232, 0, 0)) + up * .30 + ahead * -.012))
    p += eject_loops().move(0, .010, .425)
    if harness:
        for k in (1, -1):
            sh = spline([np.array((x * k, 0, 0)) + up * y + ahead * z for x, y, z in ((.070, .655, -.035), (.072, .628, .004), (.082, .52, .022), (.098, .36, .024), (.112, .20, .026), (.125, .10, .030), (.112, .045, .080), (.066, .040, .165), (.034, .040, .232))], .016)
            ups = [unit(ahead * (1 if (q @ up) > .09 else .35) + up * (0 if (q @ up) > .09 else 1)) for q in sh]
            p += belt(sh, ups, .044, strap)
            p += buckle().map(basis((0, 0, 0), ahead, up)).move(*(np.array((k * .101, 0, 0)) + up * .33 + ahead * .027))
            lap = spline([(k * .213, .000, .00), (k * .200, .036, .045), (k * .150, .044, .11), (k * .085, .040, .19), (k * .050, .036, .27), (k * .070, .010, .36)], .014)
            p += belt([q + np.array((0, .006, 0)) for q in lap], [unit((-k * (.10 + 1.6 * max(0, min(1, (abs(q[0]) - .13) / .08))), 1, 0)) for q in lap], .046, strap)
            cross_ = spline([np.array((k * .100, 0, 0)) + up * .36 + ahead * .030, up * .30 + ahead * .040 + np.array((k * .03, 0, 0)), up * .27 + ahead * .042], .014)
            p += belt(cross_, tuple(ahead), .036, strap)
        p += harness_lock().map(basis((0, 0, 0), ahead, up)).move(*(up * .27 + ahead * .046)) + harness_lock().move(0, .044, .245)
    return p


def rails(l=1.05, w=.22):
    """Guide rails the seat runs on, foot at the origin, the seat in front."""
    a = math.radians(14)
    up = np.array((0, math.cos(a), -math.sin(a)))
    p = P()
    for k in (1, -1):
        p += sweep([np.array((k * w / 2, 0, 0)) + up * y for y in np.linspace(0, l, 9)], [(-.022, 0), (-.022, .030), (-.012, .030), (-.012, .008), (.012, .008), (.012, .030), (.022, .030), (.022, 0)], S(PAINT, 0x56666b), up=(0, 0, 1), worn=(1, 5))
    return p


class Jet:
    """Shell of a single-seat cabin between z0 (rear) and z1 (front). `edge` lists (z, x, y) of the opening in the skin, from the rear to the front."""
    def __init__(self, c, z0, z1, edge, floor, top, inner, console, wall, panel, frame):
        self.c, self.F, self.G = c, Body(c.shape['fuselage']), Body(c.shape['glass'])
        self.z0, self.z1, self.edge, self.floor, self.top, self.inner, self.console = z0, z1, np.array(edge, float), floor, top, inner, console
        self.wall, self.panel, self.frame = wall, panel, frame
        self.o, self.n = np.array(c.shape['panel']['o']), unit(c.shape['panel']['n'])
        self.ahead = unit(np.array((0, 1, 0)) - self.n * self.n[1])

    def rim(self, z):
        e = self.edge
        return np.array((np.interp(z, e[:, 0], e[:, 1]), np.interp(z, e[:, 0], e[:, 2]), z))

    def on(self, p, u, v, h=0.):
        """On the instrument panel: u to the right of the pilot, v up."""
        return p.map(basis((0, 0, 0), self.n, self.ahead)).move(*(self.o + np.array((-1, 0, 0)) * u + self.ahead * v + self.n * h))

    def fine(self, *p):
        self.c.add(*p, to='still+')

    def shell(self, ribs, stringers=()):
        c, F, WALL = self.c, self.F, self.wall
        x_at = lambda z, y: F.wall(z, y, 1, .022)

        def side(u, v):
            z = self.z1 + (self.z0 - self.z1) * u
            y = self.rim(z)[1] + .004 + (self.floor - .05 - self.rim(z)[1]) * v
            return (x_at(z, y), y, z)
        half = grid(side, 34, 16, WALL)
        for z in ribs:
            path = [np.array((x_at(z, y), y, z)) for y in np.linspace(self.rim(z)[1] - .01, self.floor, 14)]
            half += sweep(path, [(-.020, 0), (-.012, .001), (-.010, .018), (.010, .018), (.012, .001), (.020, 0)], WALL, up=(-1, 0, 0), worn=(1, 2, 3))
            self.fine(*(turned(along(path, (-1, 0, 0), lambda: rivet(.0024, WALL), .036, x, .001), k) for x in (-.016, .016) for k in (1, -1)))
        for y in stringers:
            path = [np.array((x_at(z, y), y, z)) for z in np.linspace(self.z1 - .02, self.z0 + .02, 24)]
            half += sweep(path, [(-.013, 0), (-.013, .0015), (0, .0015), (0, .016), (.0015, .016), (.0015, 0)], WALL, up=(-1, 0, 0), worn=(3,))
            self.fine(*(turned(along(path, (-1, 0, 0), lambda: rivet(.0024, WALL), .034, -.007, .0015), k) for k in (1, -1)))
        c.add(half, half.mirror())
        w = x_at((self.z0 + self.z1) / 2, self.floor) + .06
        c.add(plate([(-w, self.z0), (w, self.z0), (w, self.z1), (-w, self.z1)], (), .003, S(PAINT, 0x3b4446), .001, .07).move(0, self.floor - .003, 0))
        mid = lambda z: np.array((0, F.at(z)['y'], z))
        for z, ahead in ((self.z0 + .006, 1), (self.z1 - .006, -1)):
            g = grid(lambda u, v: mid(z) + (F.ring(z, (u if ahead > 0 else 1 - u) * TAU, .012) - mid(z)) * (v, v, 1), 40, 7, WALL)
            c.add(g if newell(g.v[list(g.f[45])])[2] * ahead > 0 else P(g.v, [q[::-1] for q in g.f], [q[::-1] for q in g.uv], g.mat))
        for z in (self.z0 - .02, self.z1 + .02):
            c.shade(grid(lambda u, v: mid(z) + (F.ring(z, u * TAU) - mid(z)) * (v, v, 1), 24, 2, WALL))
        c.shade(grid(lambda u, v: F.ring(self.z0 - 1.6 + 1.6 * v, u * TAU), 40, 5, WALL), grid(lambda u, v: F.ring(self.z1 + 1.4 * v, u * TAU), 40, 5, WALL))
        c.shade(grid(lambda u, v: F.ring(self.z0 + (self.z1 - self.z0) * v, math.pi + math.pi * u), 24, 10, WALL))
        for k in (1, -1):
            c.shade(turned(grid(lambda u, v: (F.wall(self.z0 + (self.z1 - self.z0) * u, y := F.at(self.z0 + (self.z1 - self.z0) * u)['y'] * (1 - v) + self.rim(self.z0 + (self.z1 - self.z0) * u)[1] * v, 1, .0), y, self.z0 + (self.z1 - self.z0) * u), 16, 5, WALL), k))

    def bow(self, z, lean, w, d, s=None, a0=.06, step=.055, n=44, inset=.006):
        """A frame of the canopy; `lean` as in the model of the outside."""
        G = self.G
        line = []
        for a in np.linspace(a0, math.pi - a0, n):
            p = G.ring(z, a, inset)
            line.append(p + np.array((0, 0, lean * (p[1] - G.at(z)['y']))))
        face = unit((0, lean, -1 if z > self.c.eye[2] else 1))
        self.c.add(frame_channel(line, face, w, d, s or self.frame, lip=min(.006, w * .16)))
        self.fine(along(line, face, lambda: rivet(.0030, self.frame), step, w * .28, .0002, .03), along(line, face, lambda: rivet(.0030, self.frame), step, -w * .28, .0002, .05))
        return line, face

    def sill(self, a, b, w=.046, s=None, holes=True):
        """The rim the canopy lies on, from z = a to z = b, with its rubber seal and locks."""
        s = s or self.frame
        path = [self.rim(z) for z in np.linspace(a, b, 24)]
        sec = [(-w, -.055), (-w, -.006), (-w + .005, 0), (-.022, 0), (-.020, .012), (-.014, .016), (-.006, .016), (.0, .010), (.014, .006), (.014, -.03)]
        mats = [s, s, s, s, RUBBER, RUBBER, RUBBER, s, s, s]
        for k in (1, -1):
            self.c.add(turned(sweep(path, sec, mats, up=(0, 1, 0), worn=(1,)), k))
            self.fine(turned(along(path, (0, 1, 0), lambda: rivet(.0028, s), .036, -.030, .0004, .02), k), turned(along([q + np.array((-w, -.030, 0)) for q in path], (-1, 0, 0), lambda: rivet(.0026, s), .036, 0, 0, .02), k))

    def hood(self, z0, y0, y1, half, crown=.030, power=7, s=HOOD, roll=.012):
        """Cover over the instrument panel, from its rear rim at z0 down to the skin in front."""
        def at(u, v):
            t = 2 * u - 1
            z = z0 + (self.z1 - .004 - z0) * v
            e = self.rim(z)
            w = half + (e[0] - .010 - half) * min(1, v * 3)
            low = (y0 - .16) * (1 - min(1, v * 3)) + (e[1] + .012) * min(1, v * 3)
            top = y0 + (y1 - y0) * v ** 1.15 + crown * (1 - t * t) * (1 - v)
            return (-t * w, low + (top - low) * (1 - abs(t) ** power), z)
        g = grid(at, 56, 16, s, both=.004)
        self.c.add(g)
        line = [np.array(at(i / 60, 0)) for i in range(1, 60)]
        self.c.add(sweep(line, circle(roll, 9), S(BAKE, 0x242627), up=(0, 0, 1), round_=True))
        return at

    def consoles(self, z0, z1, apron=True):
        """Tops, inner sides and edges of both side consoles."""
        x1 = lambda z: self.F.wall(z, self.top, 1, .024)
        zs = np.linspace(z0, z1, 7)
        for k in (1, -1):
            out = [(self.inner, z0)] + [(x1(z), z) for z in zs] + [(self.inner, z1)]
            self.c.add(turned(plate(out, (), .003, self.console, .001, .05).move(0, self.top - .003, 0), k))
            m = np.array([[0, -1, 0, 0], [0, 0, 1, 0], [1, 0, 0, 0], [0, 0, 0, 1.]])
            self.c.add(turned(plate(rect(z1 - z0, self.top - self.floor, .002, (z0 + z1) / 2, (self.top + self.floor) / 2), (), .002, self.console, .0008, .06).map(m).move(self.inner + .002, 0, 0), k))
            edge = polyline([(self.inner, self.top, z0), (self.inner, self.top, z1)], .04)
            self.c.add(turned(sweep(edge, [(-.0025, -.024), (-.0025, -.002), (0, .0012), (.012, .0012), (.012, 0), (0, 0), (0, -.024)], self.console, up=(0, 1, 0), worn=(1,)), k))
            self.fine(turned(row(lambda: rivet(.0024, self.console), (self.inner - .0025, self.top - .013, z0 + .01), (self.inner - .0025, self.top - .013, z1 - .01), .032, (-1, 0, 0)), k))
            for y in (self.top - .16, self.top - .30):
                if y > self.floor + .05:
                    self.fine(turned(row(lambda: rivet(.0026, self.console), (self.inner - .0005, y, z0 + .01), (self.inner - .0005, y, z1 - .01), .036, (-1, 0, 0)), k))
            for z in np.linspace(z0, z1, 4)[1:-1]:
                self.c.add(turned(box(.003, .26, .030, self.console, .001).move(self.inner - .001, self.top - .33, z), k))

    def left(self, p, x, z, h=0.):
        self.c.add(p.move(x, self.top + h, z))

    def right(self, p, x, z, h=0.):
        self.c.add(p.move(-x, self.top + h, z))

    def on_wall(self, p, z, y, side, out=.03, lean=.30):
        """On the wall over a console: the part's +y looks to the pilot, its +z up."""
        at = np.array((side * self.F.wall(z, y, 1, out), y, z))
        self.c.add(p.map(basis((0, 0, 0), unit((-side, lean, 0)), (0, 1, 0))).move(*at))

    def slant(self, k, p, y1, z1, z0, x1=.062):
        """Leaning panel between a console and the instrument panel; `p` holds its parts, laid flat around the origin with +z up."""
        F, y0 = self.F, self.top + .004
        pts = [np.array(q) for q in ((self.inner + .004, y0, z0), (F.wall(z0, y0, 1, .028), y0, z0), (F.wall(z1, y1, 1, .040), y1, z1), (self.inner + x1, y1, z1))]
        up = unit(np.cross(pts[1] - pts[0], pts[3] - pts[0]))
        up = up if up[2] < 0 else -up
        m, mir = basis(sum(pts) / 4, up, (0, 1, 0)), np.diag((-1, 1, 1, 1.))
        inv = np.linalg.inv(m)
        flat = [tuple((inv @ np.array((*q, 1)))[[0, 2]]) for q in pts]
        base = plate(fillet(flat, .012, 4), (), .003, self.panel, .001, .03)
        self.c.add(turned(base.map(m), k), p.move(0, .003, 0).map(m if k > 0 else mir @ m @ mir))
        self.c.add(turned(tube([pts[0] + np.array((-.002, -.004, .004)), pts[1] + np.array((.012, -.004, .004))], .009, self.console, 8, smooth=False), k))
        self.c.add(turned(sweep([np.array(q) for q in ((self.inner + x1 - .007, y1 + .015, z1 + .007), (self.inner + .004, self.top + .02, z0 + .008), (self.inner + .001, (self.top + self.floor) / 2, z0 + .008), (self.inner, self.floor, z0 + .008))], bar(.030, .005, .0015), self.panel, up=(-1, 0, 0), worn=EDGES), k))
        return flat

    def arch(self, z, s, inset=.010, dice=9):
        """Closes the canopy behind the seat with a wall that looks ahead."""
        y = self.G.at(z)['y']
        g = grid(lambda u, v: np.array((0, y, z)) + (self.G.ring(z, u * math.pi, inset) - np.array((0, y, z))) * (v, v, 1), 40, dice, s)
        self.c.add(g if newell(g.v[list(g.f[45])])[2] > 0 else P(g.v, [q[::-1] for q in g.f], [q[::-1] for q in g.uv], g.mat))

    def foot(self, z0, z1, s=None):
        """Seam between the fixed windscreen and the skin."""
        path = []
        for z in np.linspace(z0, z1, 26):
            a = next((a for a in np.linspace(0, 1.5, 300) if self.F.ring(z, a)[0] <= self.G.wall(z, max(self.F.ring(z, a)[1], self.G.at(z)['y']))), .6)
            path.append(self.F.ring(z, a) + np.array((-.004, .004, 0)))
        for k in (1, -1):
            self.c.add(turned(sweep(path, [(-.016, -.004), (-.014, .003), (.012, .003), (.016, -.006)], s or self.frame, up=(-.45, .9, 0), worn=(1,)), k))
