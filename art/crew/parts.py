"""What the crew wears over jacket and trousers, laid onto the dressed body of the reference man. Frame of the game, metres, hips at the origin."""
import math
import sys
from pathlib import Path

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'cockpit'))
from kit import BAKE, CLOTH, LEATHER, METAL, PAINT, TRIM, P, S, bar, basis, belt, box, buckle, circle, every, fillet, grid, lathe, spline, sweep, tube, unit  # noqa: E402

KNIT, HORN, STEEL, BRASS, RUBBER = S(CLOTH, 0x3c2d22), S(BAKE, 0x3a3026), S(METAL, 0x8d8f8e), S(METAL, 0x9a8156), S(BAKE, 0x23272a)


class Skin:
    """A surface to lay things on: nearest point, its outward normal, and what a ray meets."""
    def __init__(self, v, faces, soft=0):
        v = np.array(v, float)
        faces = [tuple(dict.fromkeys(int(i) for i in f)) for f in faces]
        if soft:
            e = np.unique(np.sort(np.array([(f[i], f[(i + 1) % len(f)]) for f in faces for i in range(len(f))]), 1), axis=0)
            n = np.maximum(np.bincount(e.ravel(), minlength=len(v)), 1)[:, None]
            for _ in range(soft):
                s = np.zeros_like(v)
                np.add.at(s, e[:, 0], v[e[:, 1]])
                np.add.at(s, e[:, 1], v[e[:, 0]])
                v = v * .5 + s / n * .5
        self.v, self.f, self.tree = v, faces, BVHTree.FromPolygons(v.tolist(), faces)

    def near(self, p):
        q, n, _, _ = self.tree.find_nearest(Vector(p))
        return np.array(q), np.array(n)

    def ray(self, a, d):
        q, n, _, _ = self.tree.ray_cast(Vector(a), Vector(unit(d)))
        return None if q is None else (np.array(q), np.array(n))


def drape(skin, path, wide, lift, s, nu=8, step=.02, up=None, ends=True, uv=None):
    """A strip of cloth along a line on the body: `wide(t)` its width, `lift(u, t)` its height over the surface, u from -1 to 1. Its rim goes down into the surface."""
    pts = [skin.near(p) for p in spline(path, step)]
    c, n = np.array([p for p, _ in pts]), np.array([q for _, q in pts])
    for _ in range(3):
        n[1:-1] = (n[:-2] + n[1:-1] * 2 + n[2:]) / 4
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    t = np.gradient(c, axis=0)
    side = np.cross(n, t)
    side /= np.linalg.norm(side, axis=1, keepdims=True)
    m = len(c)

    def at(u, v):
        i = min(m - 1, round(v * (m - 1)))
        k, q = u * 2 - 1, i / (m - 1)
        w = wide(q) / 2 if callable(wide) else wide / 2
        p, nn = skin.near(c[i] + side[i] * k * w + n[i] * .004)
        nn = unit(nn + n[i])
        rim = abs(k) > .999 or (ends and (i in (0, m - 1)))
        return p + nn * (-.004 if rim else lift(k, q) if callable(lift) else lift)
    return flip(grid(at, nu, m - 1, s, uv))


def over(skin, pts, up=.0015):
    """A line pressed onto the body, with the outward direction at every point."""
    q = [skin.near(p) for p in spline(pts, .016)]
    a, n = np.array([p for p, _ in q]), np.array([k for _, k in q])
    for _ in range(2):
        n[1:-1] = (n[:-2] + n[1:-1] * 2 + n[2:]) / 4
        a[1:-1] = (a[:-2] + a[1:-1] * 2 + a[2:]) / 4
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    return a + n * up, n


def web(skin, pts, s, w=.044, up=.003, th=.0026):
    a, n = over(skin, pts, up)
    return belt(list(a), list(n), w, s, th)


def on(skin, part, at, ahead=(0, 1, 0), up=0.):
    p, n = skin.near(at)
    return part.on(p + n * up, n, ahead)


def ring_round(skin, at, axis, wide, s, lift=.004, n=28, rows=5, ahead=(0, 0, 1), roll=.0, dip=.006):
    """A band round a limb or the waist: rays from its middle find the surface from inside, the band closes over it."""
    b = basis(at, axis, ahead)[:3, :3]
    r = np.zeros((rows, n))
    for j in range(rows):
        c = np.array(at) + b[:, 1] * wide * (j / (rows - 1) - .5) * .9
        for i in range(n):
            a = i / n * math.tau
            d = b[:, 0] * math.cos(a) + b[:, 2] * math.sin(a)
            best = 0
            q = c
            for _ in range(6):
                hit = skin.ray(q, d)
                if hit is None:
                    break
                best = np.linalg.norm(hit[0] - c)
                q = hit[0] + d * 1e-4
                if best > .3:
                    break
            r[j, i] = best
    r = np.where((r <= 0) | (r > np.median(r) * 2.2), np.median(r), r)
    r = np.repeat(np.median(r, 0)[None], rows, 0) * .6 + r * .4
    for _ in range(3):
        r = (np.roll(r, 1, 1) + r * 2 + np.roll(r, -1, 1)) / 4

    def fn(u, v):
        j, i = min(rows - 1, int(v * (rows - 1) + .5)), int(u * n + .5) % n
        a = i / n * math.tau
        k = lift + roll * math.sin(math.pi * v) - (dip if j in (0, rows - 1) else 0)
        return np.array(at) + b[:, 1] * wide * (v - .5) + (b[:, 0] * math.cos(a) + b[:, 2] * math.sin(a)) * (r[j, i] + k)
    p = grid(fn, n, rows - 1, s)
    return flip(p) if facing_in(p, at) else p


def facing_in(p, at):
    from kit import newell
    q = [newell(p.v[list(f)]) @ (p.v[list(f)].mean(0) - np.array(at)) for f in p.f]
    return sum(q) < 0


def flip(p):
    return P(p.v, [q[::-1] for q in p.f], [q[::-1] for q in p.uv], p.mat)


def shell(skin, middle, low, lift, s, nu=48, nv=14, top=math.pi / 2, soft=2, turn_in=.006, shape=None):
    """A cap over the head: rays from the middle of the skull, down to `low(az)` radians. az 0 is ahead, pi/2 the left ear."""
    r = np.zeros((nv + 1, nu))
    el = np.zeros((nv + 1, nu))
    d = np.zeros((nv + 1, nu, 3))
    for i in range(nu):
        az = i / nu * math.tau
        a = low(az)
        for j in range(nv + 1):
            e = a + (top - a) * (j / nv)
            el[j, i] = e
            d[j, i] = (math.sin(az) * math.cos(e), math.sin(e), math.cos(az) * math.cos(e))
            q, best = np.array(middle, float), .1
            hit = skin.ray(q, d[j, i])
            while hit is not None:
                best = np.linalg.norm(hit[0] - middle)
                hit = skin.ray(hit[0] + d[j, i] * 1e-4, d[j, i])
            r[j, i] = best
    for _ in range(soft):
        r = (np.roll(r, 1, 1) + 2 * r + np.roll(r, -1, 1)) / 4
        r[1:-1] = (r[:-2] + 2 * r[1:-1] + r[2:]) / 4
    r[-1] = r[-1].mean()

    def fn(u, v):
        i, j = int(u * nu + .5) % nu, int(v * nv + .5)
        k = lift(i / nu * math.tau, el[j, i]) if callable(lift) else lift
        q = np.array(middle) + d[j, i] * (r[j, i] + k)
        return shape(q, i / nu * math.tau, el[j, i]) if shape else q
    p = grid(fn, nu, nv, s)
    p = flip(p) if facing_in(p, middle) else p
    if turn_in:
        rim = [fn(i / nu, 0) for i in range(nu)]
        c = [q - np.array(d[0, i]) * turn_in for i, q in enumerate(rim)]
        e = P(rim + c, [(i, (i + 1) % nu, (i + 1) % nu + nu, i + nu) for i in range(nu)], [[(0, 0), (.02, 0), (.02, .02), (0, .02)]] * nu, [s] * nu)
        p += e if facing_in(e, middle) else flip(e)
        p += tube(rim + rim[:1], .0022, s, 5, .02, ends=False)
    return p


def step(x, a, b):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def side_of(az):
    """0 ahead, 1 at the ear, 2 behind."""
    a = abs((az + math.pi) % math.tau - math.pi)
    return a / (math.pi / 2)


def ear(head, k):
    """The ear on the side k (1 left): where a cup sits."""
    return np.array((k * .083, .715, .012)) + (0, head['dy'], 0)


def cups(head, hide, r=.036, h=.023):
    out = P()
    for k in (1, -1):
        out += lathe([(r * 1.08, -.012), (r * 1.12, .004), (r * .98, .012)], S(LEATHER, 0x2a1c12), 18).on(ear(head, k), (k, .06, 0)) + lathe([(r * .92, .008), (r * .92, h - .006), (r * .72, h), (r * .3, h + .001), (0, h + .001)], hide, 18, (2,)).on(ear(head, k), (k, .06, 0))
    return out


def leather_helmet(head):
    """American A-11: brown leather, cups at the ears, goggles on the brow, strap under the chin."""
    skin, m, hide = head['skin'], head['middle'], S(LEATHER, 0x523a2a)

    def low(az):
        a = side_of(az)
        return .33 - 1.34 * step(a, .40, .72) + .12 * step(a, 1.35, 2)
    p = shell(skin, m, low, lambda az, e: .0055 + .0015 * math.sin(e * 9) * math.cos(az * 3), hide, 52, 14, soft=3)
    p += cups(head, S(BAKE, 0x1d1c1b))
    for x in (0, .042, -.042):
        a, n = over(Skin(p.v, p.f), [(x, .80 + head['dy'], .115), (x, .86 + head['dy'], .05), (x, .87 + head['dy'], -.02), (x, .82 + head['dy'], -.09)], .0008)
        p += sweep(list(a), [(-.007, .001), (.007, .001), (.007, -.002), (-.007, -.002)], S(TRIM, 0x453023), up=list(n), strip='stitch', ends=False)
    q = Skin(p.v, p.f)
    for k in (1, -1):
        p += web(skin, [ear(head, k) + (0, -.045, .012), (k * .058, .635 + head['dy'], .045), (k * .02, .607 + head['dy'], .075), (0, .604 + head['dy'], .078)], S(TRIM, 0x453023), .016, .003, .002)
    p += goggles(head, q)
    return p


def goggles(head, shell_):
    dy = head['dy']
    out = P()
    frame, glass = S(METAL, 0x6d6a60), S(BAKE, 0x0c1418)
    for k in (1, -1):
        o = fillet([(-.031, -.019), (.026, -.023), (.033, .008), (.024, .022), (-.030, .021)], .012, 4)
        c, n = shell_.near((k * .036, .808 + dy, .12))
        n = unit(n + (0, .02, .12))
        rim = [np.array((x * k, 0, z)) for x, z in o]
        lens = P([(x, .004, z) for x, _, z in rim] + [(0, .009, 0)], [(i, (i + 1) % len(rim), len(rim)) for i in range(len(rim))], [], [glass] * len(rim)).project()
        lens = lens if (np.cross(lens.v[lens.f[0][1]] - lens.v[lens.f[0][0]], lens.v[lens.f[0][2]] - lens.v[lens.f[0][0]])[1] > 0) else flip(lens)
        pad = sweep(rim, circle(.0075, 7), S(LEATHER, 0x241a13), up=(0, 1, 0), closed=True, sizes=np.full(len(rim), 1.)).move(0, -.004, 0)
        out += (pad + sweep(rim, circle(.0032, 6), frame, up=(0, 1, 0), closed=True).move(0, .004, 0) + lens).on(c + n * .010, n, (0, 1, 0))
    out += tube([tuple(shell_.near((x, .810 + dy, .13))[0] + (0, .003, .012)) for x in (.010, 0, -.010)], .004, frame, 6)
    for k in (1, -1):
        out += web(shell_, [(k * .066, .792 + dy, .105), (k * .094, .785 + dy, .05), (k * .099, .775 + dy, -.02), (k * .075, .768 + dy, -.075), (k * .012, .765 + dy, -.105)], S(TRIM, 0x4d4a3e), .022, .002, .002)
    return out


def headset(head, cap, tint=0x1d1c1b):
    p = cups(head, S(BAKE, tint), .034, .022)
    dy = head['dy']
    for z in (.004, -.012):
        a, n = over(cap, [(k * x, y + dy, z) for k, x, y in ((1, .094, .745), (1, .092, .80), (1, .05, .86), (1, 0, .875), (-1, .05, .86), (-1, .092, .80), (-1, .094, .745))], .004)
        p += sweep(list(a), bar(.007, .0022, .0006), S(METAL, 0x55585a), up=list(n))
    p += tube([ear(head, 1) + (.016, -.03, -.006), (.105, .62 + dy, -.02), (.11, .54, .03), (.09, .46, .12)], .0032, S(BAKE, 0x191816), 6)
    return p


def field_cap(head, cloth=0x55594a):
    """German field cap with a peak, its flap buttoned up in front."""
    skin, m, s = head['skin'], head['middle'], S(CLOTH, cloth)
    dy = head['dy']

    def low(az):
        a = side_of(az)
        return .48 - .28 * step(a, .35, 1.0) - .05 * step(a, 1.2, 2)

    def shape(q, az, e):
        top = max(0, q[1] - (.838 + dy))
        q = q.copy()
        q[1] += .012 * step(q[1], .785 + dy, .83 + dy) - top * .30
        q[2] += .010 * step(q[1], .80 + dy, .86 + dy)
        q[:] = q + .0022 * math.sin(az * 5 + e * 3) * np.array((1, 0, 1))
        return q
    p = shell(skin, m, low, .010, s, 40, 9, soft=4, shape=shape)
    flap = shell(skin, m, lambda az: low(az) + .015, .0145, s, 40, 3, top=.86, soft=4, turn_in=0, shape=lambda q, az, e: q + np.array((0, .004 * step(side_of(az), 1.4, .6), 0)))
    p += flap

    def peak(u, v):
        az = (u - .5) * 1.75
        q = skin.ray(m, (math.sin(az) * math.cos(.52), math.sin(.52), math.cos(az) * math.cos(.52)))[0]
        out = unit((math.sin(az), 0, math.cos(az)))
        l = .058 * (1 - abs(2 * u - 1) ** 2.4) * v
        return q + out * (l + .009) + np.array((0, -.60 * l - 1.6 * l * l * (1 + abs(2 * u - 1)) + .004, 0))
    p += two_sided(grid(peak, 16, 4, s), .0035)
    q = Skin(p.v, p.f)
    for y in (.786, .806):
        p += on(q, lathe([(.0058, 0), (.0058, .002), (.0040, .0034), (0, .0034)], S(METAL, 0x6a6e66), 10), (0, y + dy, .16), up=.0005)
    return p


def two_sided(p, th):
    from kit import vertex_normals
    n = vertex_normals(p)
    up = n if n[:, 1].mean() > 0 else -n
    q = p if n[:, 1].mean() > 0 else flip(p)
    return P(q.v + up * th / 2, q.f, q.uv, q.mat) + P(q.v - up * th / 2, [f[::-1] for f in q.f], [u[::-1] for u in q.uv], q.mat)


def steel_helmet(head, paint=0x474c40):
    """German steel helmet: a deep bowl with a drawn-out rim over eyes, ears and neck."""
    dy, s = head['dy'], S(PAINT, paint)
    c = np.array((0, .768 + dy, .004))

    def bowl(u, v, grow=0.):
        az = u * math.tau
        a = side_of(az)
        drop = -.004 - .040 * step(a, .55, .95) - .012 * step(a, 1.4, 2)
        flare = .020 * step(a, .5, 0) + .012 * step(a, .7, 1.1) + .026 * step(a, 1.3, 2)
        e = (1 - v) * math.pi / 2
        r = np.array((.112 * math.sin(e), .106 * math.cos(e), .134 * math.sin(e)))
        q = c + np.array((math.sin(az) * r[0], r[1], math.cos(az) * r[2]))
        k = step(v, .28, 0)
        return q + np.array((math.sin(az) * flare * k * k, drop * k, math.cos(az) * flare * k * k)) - np.array((math.sin(az), .4, math.cos(az))) * grow
    out = grid(lambda u, v: bowl(u, v), 44, 12, s)
    out = flip(out) if facing_in(out, c) else out
    inn = grid(lambda u, v: bowl(u, v * .55, .004), 44, 4, S(LEATHER, 0x3a2a1c))
    out += inn if facing_in(inn, c) else flip(inn)
    out += tube([bowl(i / 44, 0, .001) for i in range(45)], .0026, s.worn(), 5, .03, ends=False)
    q = Skin(out.v, out.f)
    for x, z in ((.10, .06), (-.10, .06), (0, -.14)):
        out += on(q, lathe([(.006, 0), (.0045, .002), (0, .0026)], S(PAINT, paint), 8), (x, .80 + dy, z))
    for k in (1, -1):
        out += web(head['skin'], [(k * .088, .735 + dy, .03), (k * .076, .67 + dy, .045), (k * .045, .622 + dy, .066), (0, .606 + dy, .080)], S(TRIM, 0x3a2a1c), .015, .003, .002)
    return out


def pot_helmet(head, paint=0x4d5038):
    """American M1: a round pot with a short brim, chin strap hooked under."""
    dy, s = head['dy'], S(PAINT, paint)
    c = np.array((0, .764 + dy, .004))

    def bowl(u, v, grow=0.):
        az, e = u * math.tau, (1 - v) * math.pi / 2
        k, f = step(v, .20, 0), step(side_of(az), .75, .1)
        low = -.022 + .010 * f - .008 * step(side_of(az), 1.3, 2)
        r = np.array((.124 * math.sin(e), .112 * math.cos(e), .147 * math.sin(e))) - np.array((1, .4, 1)) * grow
        return c + np.array((math.sin(az) * (r[0] + .005 * k * k), r[1] + low * k, math.cos(az) * (r[2] + (.005 + .017 * f) * k * k)))
    out = grid(lambda u, v: bowl(u, v), 40, 11, s)
    out = flip(out) if facing_in(out, c) else out
    inn = grid(lambda u, v: bowl(u, v * .55, .004), 40, 3, S(LEATHER, 0x3b3626))
    out += inn if facing_in(inn, c) else flip(inn)
    out += tube([bowl(i / 40, 0, .001) for i in range(41)], .0024, s.worn(), 5, .03, ends=False)
    for k in (1, -1):
        out += web(head['skin'], [(k * .088, .735 + dy, .025), (k * .077, .67 + dy, .045), (k * .045, .622 + dy, .066), (0, .606 + dy, .080)], S(TRIM, 0x6b6446), .016, .003, .002)
    return out


def padded_helmet(head):
    """Soviet tank helmet: black cloth with thick rolls over the crown and round ear cups."""
    skin, m, s, dy = head['skin'], head['middle'], S(CLOTH, 0x25241f), head['dy']

    def low(az):
        a = side_of(az)
        return .40 - 1.30 * step(a, .40, .75) + .20 * step(a, 1.35, 2)
    p = shell(skin, m, low, .010, s, 44, 11, soft=4)
    q = Skin(p.v, p.f)
    for x in (0, .045, -.045):
        a, n = over(q, [(x, .795 + dy, .125), (x, .86 + dy, .06), (x, .88 + dy, -.02), (x, .82 + dy, -.10)], .004)
        p += tube(list(a), .0155, s, 8, .02)
    a, n = over(q, [(.085, .79 + dy, .06), (.05, .795 + dy, .12), (0, .80 + dy, .14), (-.05, .795 + dy, .12), (-.085, .79 + dy, .06)], .003)
    p += tube(list(a), .0135, s, 8, .02)
    p += cups(head, S(LEATHER, 0x1d1a17), .038, .026)
    for k in (1, -1):
        p += web(skin, [ear(head, k) + (0, -.045, .012), (k * .058, .635 + dy, .045), (k * .02, .607 + dy, .075), (0, .604 + dy, .078)], S(LEATHER, 0x1d1a17), .018, .003, .002)
    return p


def hard_shell(head, paint, brow, lift=.021):
    skin, m, s = head['skin'], head['middle'], S(PAINT, paint)

    def low(az):
        a = side_of(az)
        return brow - (brow + .95) * step(a, .48, .80) + .10 * step(a, 1.4, 2)
    p = shell(skin, m, low, lambda az, e: lift + .006 * step(side_of(az), .7, 1) * step(e, .5, 0), s, 48, 13, soft=8, turn_in=.016)
    return p, low, s


def jet_helmet(head, paint=0xa9adab):
    """Hard helmet of the jets, dark visor down."""
    p, low, s = hard_shell(head, paint, .52)
    skin, m, dy = head['skin'], np.array(head['middle']), head['dy']

    def visor(u, v, grow=0.):
        az, e = (u - .5) * 2.5, -.30 + .74 * v
        e = e + .26 * (1 - v) * step(abs(az), .75, 0) * .9
        d = np.array((math.sin(az) * math.cos(e), math.sin(e), math.cos(az) * math.cos(e)))
        r = 1 / math.sqrt((d[0] / .118) ** 2 + (d[1] / .150) ** 2 + (d[2] / .147) ** 2)
        return m + d * (r + grow)
    glass = grid(visor, 22, 9, S(BAKE, 0x0b0e10))
    p += flip(glass) if facing_in(glass, m) else glass
    edge = [visor(i / 22, 0) for i in range(23)] + [visor(1, j / 9) for j in range(1, 10)] + [visor(1 - i / 22, 1) for i in range(1, 23)] + [visor(0, 1 - j / 9) for j in range(1, 9)]
    p += tube(edge, .0036, S(BAKE, 0x1a1c1d), 5, .02, ends=False)
    for k in (1, -1):
        p += lathe([(.020, -.004), (.020, .008), (.014, .012), (0, .012)], S(BAKE, 0x24282a), 14, (1,)).on(ear(head, k) + (k * .026, .055, .012), (k, 0, .1))
    q = Skin(p.v, p.f)
    a, n = over(q, [(0, .905 + dy, .07), (0, .915 + dy, .0), (0, .88 + dy, -.08)], .001)
    p += sweep(list(a), bar(.030, .0016, .0005), S(TRIM, 0x6d706c), up=list(n))
    return p


def jet_mask(head, tint=0x3a3f3d):
    """Rubber mask over nose and mouth, clipped to the helmet, hose down to the chest."""
    dy, s = head['dy'], S(BAKE, tint)
    rows = [(.728, .013, .128, .018), (.712, .024, .126, .030), (.690, .036, .120, .044), (.664, .043, .114, .053), (.640, .042, .108, .050), (.620, .033, .100, .040), (.606, .018, .094, .022)]
    full = spline([np.array(q) for q in rows], .010)

    def fn(u, v):
        y, w, z, d = full[round(v * (len(full) - 1))]
        a = u * math.tau
        return (math.cos(a) * w, y + dy, z + math.sin(a) * d * (1 if math.sin(a) > 0 else .9))
    p = grid(fn, 18, 12, s)
    p = flip(p) if facing_in(p, (0, .665 + dy, .115)) else p
    p += lathe([(.021, -.010), (.021, .010), (.016, .015), (0, .015)], S(BAKE, 0x1c1f1f), 16, (1,)).on((0, .652 + dy, .164), (0, -.35, 1))
    for k in (1, -1):
        p += tube([(k * .036, .672 + dy, .135), (k * .068, .680 + dy, .105), (k * .094, .690 + dy, .055)], .0052, S(TRIM, 0x2a2c2b), 6) + box(.010, .020, .026, S(METAL, 0x77797a)).move(k * .098, .682 + dy, .050)
    path = spline([(0, .640 + dy, .172), (.012, .585, .190), (.045, .52, .185), (.080, .44, .172), (.085, .36, .170)], .0085)
    size = np.where(np.arange(len(path)) % 2, 1.12, .92)
    p += sweep(path, circle(.0135, 9), s, sizes=size, round_=True, ends=False)
    p += lathe([(.016, -.012), (.016, .022), (.010, .028), (0, .028)], S(METAL, 0x55585a), 12).on(path[-1], (0, -1, 0))
    return p


def apache_helmet(head):
    """Helicopter helmet: open face, visor housing on the brow, eyepiece before the right eye, microphone on a boom."""
    p, low, s = hard_shell(head, 0x4d5140, .42, .019)
    m, dy = np.array(head['middle']), head['dy']

    def hood(u, v):
        az, e = (u - .5) * 2.1, .30 + .80 * v
        d = np.array((math.sin(az) * math.cos(e), math.sin(e), math.cos(az) * math.cos(e)))
        r = 1 / math.sqrt((d[0] / .116) ** 2 + (d[1] / .146) ** 2 + (d[2] / .143) ** 2)
        return m + d * (r * (1 - .20 * v ** 1.5) + .009 * min(1, v / .10) ** .5 * (1 - v) * math.sin(math.pi * u) ** .3)
    g = grid(hood, 18, 6, s)
    p += flip(g) if facing_in(g, m) else g
    dark = S(BAKE, 0x1b1d1d)
    p += lathe([(.009, -.016), (.009, .008), (.0125, .010), (.0125, .016), (0, .016)], dark, 14, (1,)).on((-.034, .720 + dy, .152), (0, 0, -1))
    p += tube([(-.036, .720 + dy, .165), (-.066, .712 + dy, .150), (-.098, .705 + dy, .095), (-.106, .705 + dy, .040)], .0075, dark, 7)
    p += tube([(.104, .690 + dy, .045), (.085, .650 + dy, .095), (.045, .640 + dy, .128), (.014, .642 + dy, .136)], .0032, dark, 6) + box(.022, .012, .012, dark).move(.010, .642 + dy, .137)
    for k in (1, -1):
        p += web(head['skin'], [(k * .080, .67 + dy, .040), (k * .045, .622 + dy, .066), (0, .606 + dy, .080)], S(TRIM, 0x3b3f31), .017, .003, .002)
    return p


def oxygen_mask(head, chest):
    """A-14 rubber mask that hangs from its left hook beside the chin, with its ribbed hose."""
    dy, s = head['dy'], S(BAKE, 0x2b302e)
    rows = [(.006, .010, -.004, .008), (.008, .026, -.004, .016), (.022, .037, .0, .025), (.042, .043, .004, .033), (.060, .044, .006, .036), (.078, .039, .010, .032), (.092, .029, .015, .024), (.100, .018, .018, .017)]

    full = spline([np.array(q) for q in rows], .0045)

    def fn(u, v):
        y, w, z, d = full[round(v * (len(full) - 1))]
        a = u * math.tau
        return (math.cos(a) * w, -y, z + math.sin(a) * d * (1.15 if math.sin(a) > 0 else .55))
    p = grid(fn, 18, 14, s)
    p = flip(p) if facing_in(p, (0, -.055, .006)) else p
    p += lathe([(.013, 0), (.013, .008), (.009, .011), (0, .011)], S(BAKE, 0x1a1c1b), 12).on((0, -.045, .044), (0, -.1, 1))
    at = np.array((.084, .645 + dy, .100))
    p = p.turn('x', -8).turn('y', 24).turn('z', 10).move(*at)
    p += web(head['skin'], [ear(head, 1) + (.004, -.02, .045), (.079, .67 + dy, .075)], S(TRIM, 0x5d5a48), .013, .005, .002) + tube([(.079, .675 + dy, .083), at + (0, .0, .006)], .0026, STEEL, 6)
    foot = p.v[14 * 19:15 * 19].mean(0)
    path = spline([foot + (0, .012, -.002), foot + (.002, -.05, .012), (.088, .43, .165), (.062, .36, .172), (.075, .29, .165)], .0085)
    size = np.where(np.arange(len(path)) % 2, 1.12, .92)
    p += sweep(path, circle(.0125, 9), s, sizes=size, round_=True, ends=False)
    p += lathe([(.013, -.012), (.013, .02), (.009, .026), (0, .026)], S(METAL, 0x77797a), 12).on(path[-1], (0, -1, 0))
    return p


def scarf(body, s, low=.566, high=.592, r=.0135):
    """Two loose turns of cloth between collar and chin."""
    out = P()
    for y, k, q in ((low, 1.0, .4), (high, .96, 2.1)):
        pts = []
        for i in range(20):
            a = i / 20 * math.tau
            c = np.array((0, y + .020 * -math.cos(a) + .004 * math.sin(a * 3 + q), .006))
            hit = body.ray(c + np.array((math.sin(a), 0, math.cos(a))) * .3, (-math.sin(a), 0, -math.cos(a)))
            pts.append(hit[0] + np.array((math.sin(a), 0, math.cos(a))) * r * .45 * k)
        line = spline(pts, .012, closed=True)
        size = 1 + .13 * np.sin(np.arange(len(line)) * .9 + q) * np.sin(np.arange(len(line)) * .37)
        out += sweep(line, [(math.cos(a) * r * 1.55, math.sin(a) * r * .8) for a in np.linspace(0, math.tau, 9)[:-1]], s, up=[unit(p - (0, p[1], .006)) for p in line], closed=True, sizes=size, round_=True)
    return out


def collar(body, coat, s, spread=.32, stand=.030, fall=.062, tip=.030, drop=.070):
    """A turned-down collar, open in front by `spread` radians to each side."""
    base = []
    n = 34
    for i in range(n + 1):
        a = spread + (math.tau - 2 * spread) * i / n
        d = np.array((math.sin(a), 0, math.cos(a)))
        y = .560 - .030 * math.cos(a)
        hit = body.ray(np.array((0, y, -.005)) + d * .3, -d)
        base.append((hit[0] + d * .010, d, a, i / n))

    def fn(u, v):
        q, d, a, t = base[int(u * n + .5)]
        front = step(min(t, 1 - t), .16, 0)
        if v < .34:
            k = v / .34
            return q + np.array((0, stand * k * (1 - .55 * front), 0)) + d * .003 * k
        k = (v - .34) / .66
        edge = q + np.array((0, stand * (1 - .55 * front), 0))
        out = edge + d * (.010 + (fall + tip * front) * .80 * k) + np.array((0, -.022 * k - drop * k * k, 0))
        if k > .12:
            p, m = coat.near(out)
            if (out - p) @ m < .007 or k > .55:
                out = p + m * (.008 + .004 * (1 - k))
        return out
    p = grid(fn, n, 9, s)
    return flip(p) if vertical(p) < 0 else p


def vertical(p):
    from kit import vertex_normals
    return vertex_normals(p)[:, 1].sum()


def patch(coat, at, w, h, s, down=(0, -1, 0), lift=.0042, flap=0., button=None):
    """A pocket sewn onto the coat, with its flap."""
    c, n = coat.near(at)
    y = unit(np.array(down, float) - n * (n @ np.array(down, float)))
    p = drape(coat, [c - y * h / 2, c, c + y * h / 2], w, lambda u, t: lift * (.55 + .45 * (1 - u ** 4) * math.sin(math.pi * min(1, .15 + t))), s, 6, h / 5)
    if flap:
        p += drape(coat, [c - y * (h / 2 + .006), c - y * (h / 2 - flap / 2), c - y * (h / 2 - flap)], lambda t: w * 1.06, lambda u, t: lift + .0035, s, 6, flap / 3)
        if button:
            q, m = coat.near(c - y * (h / 2 - flap * .7))
            p += button.on(q + m * (lift + .0032), m)
    return p


def button(s=HORN, r=.0072):
    return lathe([(r, 0), (r, .0022), (r * .8, .0034), (r * .5, .0026), (0, .0026)], s, 10)


def shoulder_straps(coat, s, b, w=.040):
    p = P()
    for k in (1, -1):
        p += drape(coat, [(k * .180, .52, -.020), (k * .135, .56, -.022), (k * .088, .59, -.025)], lambda t: w * (1 - .15 * t), lambda u, t: .0046, s, 4, .018)
        p += on(coat, b, (k * .095, .60, -.024), up=.0046)
    return p


def flying_jacket(body, coat, wrists):
    """Leather jacket of the American flyers: turned collar, zip, two pockets, knitted cuffs and waistband."""
    hide = S(LEATHER, 0x49362a)
    p = collar(body, coat, hide)
    p += shoulder_straps(coat, hide, button(S(METAL, 0x4a4238), .006))
    for k in (1, -1):
        p += patch(coat, (k * .085, .27, .2), .125, .135, hide, flap=.045, button=button(S(METAL, 0x5a5246), .0055))
        at, ax = wrists[k]
        p += ring_round(coat, at - ax * .032, ax, .062, KNIT, .0085, 22, 4, roll=.005, dip=.001)
    a, n = over(coat, [(0, .545, .2), (0, .45, .2), (0, .30, .2), (0, .17, .2)], .003)
    p += sweep(list(a), [(-.012, .0012), (.012, .0012), (.012, -.003), (-.012, -.003)], S(TRIM, 0x49362a), up=list(n), strip='stitch', ends=False)
    p += sweep(list(a + n * .0012), bar(.0055, .0022, .0006), S(METAL, 0x8a7a52), up=list(n))
    p += box(.006, .0025, .026, S(METAL, 0x8a7a52)).on(a[3] + n[3] * .003, n[3], (0, -1, 0))
    return p


def waistband(coat, s, y=.085, wide=.062, lift=.006):
    return ring_round(coat, (0, y, -.012), (0, 1, -.10), wide, s, lift, 40, 4, roll=.004)


def life_vest(coat):
    """Yellow B-4 vest, not blown up: two flat lobes that meet behind the neck, tapes at the waist, gas bottle and mouth tube."""
    s, tape = S(CLOTH, 0xc2932a), S(TRIM, 0xa58b58)
    p = P()
    for k in (1, -1):
        path = [(k * .004, .600, -.105), (k * .060, .605, -.080), (k * .100, .592, -.015), (k * .112, .545, .055), (k * .106, .46, .14), (k * .100, .34, .16), (k * .100, .200, .15)]

        def lift(u, t, k=k):
            seam = 1 - .45 * math.exp(-((u + .1 * k) / .10) ** 2)
            return .014 + .020 * (1 - abs(u) ** 3) * seam * (.75 + .25 * math.sin(t * 31 + u * 3 + k)) * min(1, t * 6 + .3)
        p += drape(coat, path, lambda t: .074 + .092 * step(t, .10, .50), lift, s, 12, .019)
        for y in (.44, .24):
            p += on(coat, box(.018, .002, .050, tape), (k * .038, y, .2), (1, 0, 0), .010)
    q = Skin(p.v, p.f)
    for y in (.43, .23):
        p += tube([(.045, y, coat.near((.045, y, .2))[0][2] + .018), (.0, y - .012, coat.near((0, y, .2))[0][2] + .020), (-.045, y, coat.near((-.045, y, .2))[0][2] + .018)], .0028, S(BAKE, 0xb8a67a), 6)
    p += on(q, lathe([(.011, 0), (.011, .056), (.007, .064), (.005, .072), (0, .072)], S(METAL, 0x77797a), 12).turn('x', 90).move(0, .012, -.03), (-.085, .235, .2), (0, 1, 0))
    a, n = over(q, [(.118, .50, .13), (.120, .45, .15), (.112, .40, .165)], .006)
    p += tube(list(a), .0052, S(BAKE, 0x23272a), 7) + lathe([(.007, 0), (.0075, .014), (.004, .020), (0, .020)], BRASS, 9).on(a[0], (0, 1, .1))
    p += ring_round(coat, (0, .175, -.012), (0, 1, -.1), .036, S(CLOTH, 0xb99c62), .013, 40, 3)
    return p


def harness(coat):
    """Straps of the parachute over shoulders and thighs."""
    w = S(TRIM, 0xa39a7c)
    p = P()
    q = coat
    for k in (1, -1):
        p += web(q, [(k * .050, .17, -.16), (k * .062, .32, -.17), (k * .105, .50, -.14), (k * .132, .585, -.045), (k * .150, .55, .05), (k * .152, .45, .13), (k * .150, .32, .14), (k * .160, .20, .10)], w, .042, .010)
        p += on(q, buckle(.052, .036), (k * .151, .43, .25), (0, 1, 0), .009)
    p += web(q, [(k * .150, .375, .20) for k in (1,)] + [(.075, .372, .25), (0, .37, .25), (-.075, .372, .25), (-.150, .375, .20)], w, .040, .016)
    p += on(q, buckle(.056, .040).scale(1.05), (.0, .37, .25), (1, 0, 0), .016)
    return p


def wrap_jacket(body, coat, wrists):
    """Short field-grey jacket of the German armoured troops, crossed over to the right, with a leather belt."""
    s, dark = S(CLOTH, 0x5b6154), S(CLOTH, 0x3a4038)
    p = collar(body, coat, dark, .40, .022, .058, .034)
    for k in (1, -1):
        p += drape(coat, [(k * .062, .555, .09), (k * .075, .50, .13), (k * .062, .43, .17), (k * .026, .365, .19)], lambda t: .030 + .062 * math.sin(math.pi * min(1, .25 + t * .75)) ** .8, lambda u, t: .0055 + .002 * u * k, s, 6, .018)
        at, ax = wrists[k]
        p += ring_round(coat, at - ax * .030, ax, .070, s, .0085, 22, 4, roll=.003, dip=.001)
        for y in (.33, .26, .19):
            p += on(coat, button(S(BAKE, 0x2c2b26), .0095), (-.018 + k * .060, y, .2), up=.004)
    p += shoulder_straps(coat, dark, button(S(METAL, 0x6a6e66), .0068), .044)
    a, n = over(coat, [(-.092, .40, .2), (-.090, .30, .2), (-.088, .20, .2), (-.086, .12, .2)], .004)
    p += sweep(list(a), [(-.009, .001), (.009, .001), (.009, -.004), (-.009, -.004)], S(TRIM, 0x5b6154), up=list(n), strip='stitch', ends=False)
    leather = S(LEATHER, 0x1d1916)
    p += ring_round(coat, (0, .110, -.012), (0, 1, -.10), .046, leather, .010, 44, 4)
    q = Skin(p.v, p.f)
    p += on(q, box(.062, .004, .046, S(METAL, 0x6d7168), .0015) + lathe([(.017, .004), (.017, .0052), (.012, .0062), (0, .0062)], S(METAL, 0x7d8178), 18), (0, .110, .2), (0, 1, 0), .001)
    return p


def front_zip(coat, s, teeth=0x6d6a5c, low=.15):
    a, n = over(coat, [(0, .545, .2), (0, .45, .2), (0, .30, .2), (0, low, .2)], .003)
    return sweep(list(a), [(-.012, .0012), (.012, .0012), (.012, -.003), (-.012, -.003)], s, up=list(n), strip='stitch', ends=False) + sweep(list(a + n * .0012), bar(.0055, .0022, .0006), S(METAL, teeth), up=list(n))


def cuffs(coat, wrists, s, wide=.058, lift=.0085):
    p = P()
    for k in (1, -1):
        at, ax = wrists[k]
        p += ring_round(coat, at - ax * .030, ax, wide, s, lift, 22, 4, roll=.003, dip=.001)
    return p


def tanker_jacket(body, coat, wrists):
    """American tanker jacket: knitted collar, cuffs and waist, zip, slanted pockets."""
    s, knit = S(CLOTH, 0x5b6154), S(CLOTH, 0x474b41)
    p = collar(body, coat, knit, .22, .034, .016, .0, .006) + front_zip(coat, S(TRIM, 0x5b6154)) + cuffs(coat, wrists, knit) + waistband(coat, knit, lift=.008)
    for k in (1, -1):
        p += patch(coat, (k * .085, .24, .2), .105, .125, s, down=(k * .25, -1, 0))
    return p


def padded_jacket(body, coat, wrists):
    """Soviet padded jacket: low standing collar, buttoned front, leather belt."""
    s = S(CLOTH, 0x5b6154)
    p = collar(body, coat, s, .16, .036, .012, .0, .004) + cuffs(coat, wrists, s, .05)
    p += drape(coat, [(-.012, .54, .2), (-.012, .42, .2), (-.012, .28, .2), (-.012, .15, .2)], .062, .0065, s, 4, .025)
    for y in (.50, .41, .32, .23):
        p += on(coat, button(S(BAKE, 0x2a2620), .0095), (-.004, y, .2), up=.0075)
    leather = S(LEATHER, 0x3a2a1c)
    p += ring_round(coat, (0, .120, -.012), (0, 1, -.10), .044, leather, .012, 40, 4)
    p += on(Skin(p.v, p.f), box(.056, .004, .042, S(METAL, 0x8a7a52), .0015), (0, .120, .2), (0, 1, 0), .001)
    return p


def flight_suit(body, coat, wrists):
    """Overall of thin cloth: turned collar, long zip, slanted chest pockets, pen pocket on the sleeve."""
    s = S(CLOTH, 0x5b6154)
    p = collar(body, coat, s, .30, .020, .050, .024) + front_zip(coat, S(TRIM, 0x5b6154)) + cuffs(coat, wrists, s, .046, .007)
    for k in (1, -1):
        p += patch(coat, (k * .080, .36, .2), .110, .120, s, down=(k * .35, -1, 0))
    return p


def survival_vest(coat):
    """Net vest with pouches over the overall, harness and collar float on top."""
    s, w = S(CLOTH, 0x4f5540), S(TRIM, 0x5d6250)
    p = P()
    for k in (1, -1):
        p += drape(coat, [(k * .080, .585, -.085), (k * .108, .598, -.030), (k * .118, .55, .06), (k * .104, .46, .14), (k * .098, .34, .16), (k * .098, .20, .15)], lambda t: .060 + .090 * step(t, .25, .55), lambda u, t: .013, s, 8, .024)
        p += drape(coat, [(k * .012, .590, -.105), (k * .055, .600, -.085), (k * .084, .588, -.015), (k * .084, .540, .065), (k * .066, .47, .12)], .046, lambda u, t: .016 + .014 * (1 - abs(u) ** 3), S(CLOTH, 0x3f4436), 8, .020)
    p += ring_round(coat, (0, .200, -.012), (0, 1, -.1), .060, s, .013, 36, 3)
    q = raised_by(coat, p)
    for k in (1, -1):
        for y, hh in ((.375, .085), (.255, .095)):
            p += pouch(q, (k * .108, y, .2), .078, hh, s)
        p += web(q, [(k * .050, .22, -.17), (k * .075, .42, -.17), (k * .125, .575, -.08), (k * .140, .57, .03), (k * .140, .46, .13), (k * .152, .30, .14), (k * .160, .19, .10)], w, .042, .006)
        p += on(q, buckle(.052, .036), (k * .140, .47, .2), (0, 1, 0), .010)
    p += web(q, [(.140, .325, .2), (.07, .32, .24), (0, .318, .24), (-.07, .32, .24), (-.140, .325, .2)], w, .040, .020)
    p += on(q, buckle(.054, .040), (0, .318, .25), (1, 0, 0), .024)
    return p


def pouch(coat, at, w, h, s, deep=.022):
    c, n = coat.near(at)
    y = unit(np.array((0, 1., 0)) - n * n[1])
    return box(w, deep, h, s, .005).on(c + n * .001, n, y) + box(w * 1.04, .005, h * .36, s, .0015).on(c + n * (deep + .001) + y * h * .33, n, y)


def raised_by(coat, worn, most=.055):
    """The surface of the coat lifted to the top of what is worn over it, for the next layer."""
    n = np.zeros_like(coat.v)
    for f in coat.f:
        q = coat.v[list(f)]
        n[list(f)] += np.cross(q[1] - q[0], q[-1] - q[0]) + np.cross(q[2] - q[1], q[0] - q[1])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    top, up = Skin(worn.v, worn.f), np.zeros(len(n))
    for i, (p, m) in enumerate(zip(coat.v, n)):
        hit = top.ray(p + m * most, -m)
        up[i] = np.clip(most - np.linalg.norm(hit[0] - p - m * most), 0, most) if hit else 0
    e = np.unique(np.sort(np.array([(f[i], f[(i + 1) % len(f)]) for f in coat.f for i in range(len(f))]), 1), axis=0)
    count = np.maximum(np.bincount(e.ravel(), minlength=len(n)), 1)
    full = up
    for _ in range(4):
        s = np.bincount(e[:, 0], up[e[:, 1]], len(n)) + np.bincount(e[:, 1], up[e[:, 0]], len(n))
        up = np.maximum(up * .4 + s / count * .6, full * .9)
    return Skin(coat.v + n * up[:, None], coat.f, 1)


def boots(shaft=.20, s=S(LEATHER, 0x35271d), sole=S(BAKE, 0x1c1917), ankle=None, knee=None, laces=True, r=.054):
    """A pair of boots, soles flat; `ankle` is the joint of the left foot."""
    out = P()
    prof = [(-.078, .020, .030), (-.070, .034, .050), (-.045, .040, .078), (-.010, .040, .104), (.030, .040, .100), (.070, .044, .078), (.110, .050, .062), (.150, .049, .054), (.180, .040, .046), (.198, .024, .034), (.204, .006, .024)]
    lowest = -.085

    def foot(u, v):
        i = min(len(prof) - 1, round(v * (len(prof) - 1)))
        z, w, hh = prof[i]
        a = math.pi * u
        return (math.cos(a) * w * (1 + .10 * math.sin(a)), lowest + .020 + hh * math.sin(a) ** .62, z)
    upper = grid(foot, 14, len(prof) - 1, s)
    c = (0, lowest + .02, .05)
    upper = flip(upper) if facing_in(upper, c) else upper

    def leg(u, v):
        a, y = u * math.tau, -.022 + v * (shaft + .022)
        crease = .0035 * math.sin(v * 21 + math.cos(a) * 1.4) * step(v, .75, .15)
        rr = r * (.90 + .24 * step(v, .15, 1)) + crease
        return (math.sin(a) * rr * .94, y, math.cos(a) * rr * 1.10 - .008 - .010 * v)
    top = grid(leg, 18, 9, s)
    top = flip(top) if facing_in(top, (0, .08, 0)) else top
    outline = [(x * 1.07, z + .002) for z, w, _ in prof for x in (w,)] + [(-x * 1.07, z + .002) for z, w, _ in prof[::-1] for x in (w,)]
    rim = np.array([(x, 0, z) for x, z in outline])
    n = len(rim)
    heel = lambda z: 0
    v = [(x, lowest + .024, z) for x, _, z in rim] + [(x, lowest, z) for x, _, z in rim]
    slab = P(v, [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)] + [tuple(range(n, 2 * n))], [], [sole] * (n + 1)).project()
    slab = flip(slab) if facing_in(slab, (0, lowest + .012, .05)) else slab
    one = upper + top + slab + tube([(math.sin(i / 18 * math.tau) * r * 1.07, shaft, math.cos(i / 18 * math.tau) * r * 1.25 - .018) for i in range(19)], .004, s, 6, .03, ends=False)
    if laces:
        for i in range(6):
            v = (.037 + i * .024) / (shaft + .022)
            at = [np.array(leg(a / math.tau, v)) + (math.sin(a) * .0008, 0, math.cos(a) * .0008) for a in (-.42, -.2, 0, .2, .42)]
            one += tube(at, .0021, S(BAKE, 0x2a2018), 5, .02)
    lean = (knee - ankle) / (knee[1] - ankle[1])
    up = np.maximum(one.v[:, 1:2], 0)
    one.v = one.v + up * (lean * (1, 0, 1)) * .92
    for k in (1, -1):
        out += (one if k > 0 else one.mirror()).turn('y', 6 * k).move(ankle[0] * k, ankle[1], ankle[2])
    return out
