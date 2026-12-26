"""Pieces that every road vehicle shares: bodies from stations, mudguards, windows, wheels, lamps, seats."""
import math
import subprocess

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import lib as L
from lib import R, T, box, cut, groove, hexc, lathe, line, mix, move, outward, rounded, slab, ss, sweep, tube


def stations(st, per=4, nl=4, nt=11):
    """st rows = x, sill z, belt z, top z, sill half width, belt half width, lean of the upper part, squareness. Rings from sill over the top to the other sill."""
    st = np.asarray(st, float)
    rows = L.pchip(st, np.linspace(0, len(st) - 1, (len(st) - 1) * per + 1))
    out = []
    a = np.linspace(0, math.pi / 2, 160)
    for x, zb, zw, zt, ws, wb, lean, n in rows:
        s = np.linspace(0, 1, nl + 1)[:-1]
        low = np.c_[ws + (wb - ws) * np.sin(s * math.pi / 2) ** 0.9, zb + (zw - zb) * s]
        h = np.sin(a) ** (2 / n)
        y, z = wb * np.cos(a) ** (2 / n) * (1 - lean * h), zw + (zt - zw) * h
        d = np.r_[0, np.cumsum(np.hypot(np.diff(y), np.diff(z)))]
        turn = np.abs(np.gradient(np.unwrap(np.arctan2(np.gradient(z), np.gradient(y)))))
        w = d / d[-1] + 0.55 * np.cumsum(turn) / max(turn.sum(), 1e-9)
        q = np.linspace(0, w[-1], nt + 1)
        up = np.c_[np.interp(q, w, y), np.interp(q, w, z)]
        up[-1, 0] = 0
        half = np.vstack([low, up])
        ring = np.vstack([half, (half * (-1, 1))[-2::-1]])
        out.append(np.c_[np.full(len(ring), x), ring])
    return np.array(out)


class Skin:
    """A sheet metal body: thick shell, the smooth surface it follows, and rays onto it."""

    def __init__(self, st, per=5, nl=5, nt=15, thick=0.022, caps=(True, False)):
        self.ref = outward(L.grid(self._closed(stations(st, per * 3, nl * 3, nt * 3), caps)))
        self.tree = BVHTree.FromObject(self.ref, bpy.context.evaluated_depsgraph_get())
        self.ob = L.shell(outward(L.grid(self._closed(stations(st, per, nl, nt), caps))), thick)

    @staticmethod
    def _closed(P, caps):
        """Closes the tail and the nose with a wall down to the middle of the sill."""
        end = lambda ring, dx: np.repeat([[ring[0, 0] + dx, 0, ring[0, 2]]], len(ring), 0)[None]
        return np.concatenate([end(P[0], -.002)] * caps[0] + [P] + [end(P[-1], .002)] * caps[1])

    def cast(self, p, d):
        h = self.tree.ray_cast(Vector(p), Vector(d))
        return (np.array(h[0]), np.array(h[1])) if h[0] is not None else (None, None)

    def side(self, pts):
        return [self.cast((x, 3, z), (0, -1, 0)) for x, z in pts]

    def ahead(self, pts, x=4, back=False):
        return [self.cast((-x if back else x, y, z), (1 if back else -1, 0, 0)) for y, z in pts]

    def above(self, pts):
        return [self.cast((x, y, 4), (0, 0, -1)) for x, y in pts]

    def behind(self, y, z, back=True):
        return self.cast((-4 if back else 4, y, z), (1 if back else -1, 0, 0))[0]

    def window(self, model, host, poly, how, paint_frame, frame=0.011, mirror=True, inset=0.012, x=4):
        """Cuts nothing; bakes the seal round an opening into `host` and adds the pane in it."""
        hit = [h for h in (self.side(poly) if how == 'side' else self.ahead(poly, x, how == 'back')) if h[0] is not None]
        p, n = np.array([h[0] for h in hit]), np.array([h[1] for h in hit])
        ring = []
        for i in range(len(p)):
            t = p[(i + 1) % len(p)] - p[i - 1]
            t /= np.linalg.norm(t)
            s = np.cross(n[i], t)
            ring.append([p[i] + s * a * frame + n[i] * b * frame for a, b in ((-0.9, -1.2), (-0.9, 0.5), (0.9, 0.35), (0.9, -1.2))])
        fr = outward(L.grid(np.array(ring), True, True))
        host.onto(fr, paint_frame, 60)
        q = (p - n * inset)[::2]
        gl = L.mesh(q, [tuple(range(len(q)))])
        if gl.data.polygons[0].normal.dot(Vector(n.mean(0))) < 0:
            L.flip(gl)
        model.add(gl, L.pane, mirror=mirror, keep=2, dens=0.12, share=.5, role='glass', glass=True, angle=60)
        return p


def finish(model, skin, paint, lining, mirror=True, keep=2, dens=1.0, share=2.6, inner=1):
    """Halves the cut shell and files outer and inner side as parts; `inner` = last step the inner side is drawn in. Returns the outer one."""
    if mirror:
        L.halves(skin.ob)
    a, b = L.split(skin.ob)
    outer = model.add(a, paint, mirror=mirror, keep=keep, dens=dens, share=share, ref=skin.ref)
    model.add(b, lining, mirror=mirror, keep=inner, dens=.06, share=.5, behind=outer)
    return outer


GUARD = ((0, .20), (.18, .11), (.42, .025), (.64, 0), (.82, .018), (.94, .06), (1, .115), (.995, .17))


def guard(path, yin, yout, prof=GUARD, step=0.13, thick=0.014, depth=1.0):
    """Pressed mudguard: profile (share of the width, drop below the crown) carried over a path of (x, z[, yin, yout, depth])."""
    p = np.array([list(q) + [yin, yout, depth][len(q) - 2:] for q in path], float)

    def make(step, prof):
        c = L.curve(p, step)
        d = np.gradient(c[:, :2], axis=0)
        d /= np.linalg.norm(d, axis=1)[:, None]
        n = np.c_[d[:, 1], -d[:, 0]]
        if n[len(n) // 2, 1] < 0:
            n = -n
        return np.array([[(c[i, 0] - n[i, 0] * h * c[i, 4], c[i, 2] + (c[i, 3] - c[i, 2]) * f, c[i, 1] - n[i, 1] * h * c[i, 4]) for f, h in prof] for i in range(len(c))])
    fine = L.curve(np.c_[np.array(prof), np.zeros(len(prof))], 0.03)[:, :2]
    ref = outward(L.grid(make(step / 4, fine)))
    ob = outward(L.grid(make(step / 2, L.curve(np.c_[np.array(prof), np.zeros(len(prof))], .08)[:, :2])))
    for q in (ref, ob):
        v = sum((f.normal.z * f.area for f in q.data.polygons))
        if v < 0:
            L.flip(q)
    return L.shell(ob, thick), ref


def add_guard(model, g, paint, under, keep=2, dens=1.0):
    ob, ref = g
    a, b = L.split(ob)
    outer = model.add(a, paint, mirror=True, keep=keep, dens=dens, share=1.1, ref=ref)
    model.add(b, under, mirror=True, keep=1, dens=.05, share=.45, behind=outer)
    return outer


def tyre_profile(r, h, rim, y=0):
    d = r - rim
    return [(a, b + y) for a, b in ((rim, -h * .72), (rim + .012, -h * .9), (rim + d * .25, -h * .99), (rim + d * .5, -h), (r - .03, -h * .92), (r - .008, -h * .72), (r, -h * .4), (r + .002, 0), (r, h * .4), (r - .008, h * .72), (r - .03, h * .92), (rim + d * .5, h), (rim + d * .25, h * .99), (rim + .012, h * .9), (rim, h * .72))]


def truck_wheel(model, places, r, w, rim, colour, twin=0.0, nuts=6, blocks=34, n=16, dens=1.0, hub=.115, mirror=True):
    """Pressed steel wheel with a loose rim, outside towards +Y; `twin` = distance to a second tyre behind it, whose disc is then dished inwards."""
    h, N, mid = w / 2, 72, rim + (r - rim) * .55
    one = lambda y: [(mid, y - h * .98), (r, y - h * .58), (r, y + h * .58), (mid, y + h * .98)]
    disc = [(rim * .86, h * .20), (rim * .80, -h * .75), (hub + .05, -h * .70), (hub, -h * .55), (hub * .92, h * .15), (hub * .5, h * .30), (0, h * .32)] if twin else [(rim * .86, h * .25), (rim * .78, h * .05), (rim * .62, h * .42), (hub + .05, h * .62), (hub, h * .66), (hub * .92, h * .98), (hub * .5, h * 1.1), (0, h * 1.12)]
    low = lathe([(0, -twin - h * .5), (rim, -twin - h * .8), *(one(-twin) if twin else []), *one(0), (rim, h * .84), *[disc[i] for i in ((1, 3, 6) if twin else (1, 4, 7))]], n)
    host = model.add(lathe(tyre_profile(r, h, rim), N, closed=True), lambda t: L.rubber(t, r, w, blocks), low=low, at=places, mirror=mirror, keep=2, dens=dens, role='rigid', angle=30, round=True)
    if twin:
        host.onto(lathe(tyre_profile(r, h, rim, -twin), N, closed=True), lambda t: L.rubber(t.off(y=-twin), r, w, blocks), 30)

    def paint(t):
        rad, ang = np.hypot(t.x, t.z), np.arctan2(t.z, t.x)
        near = lambda count, at, turn=0.0: np.hypot(rad - at, ((ang / math.tau * count + turn) % 1 - .5) * math.tau / count * at)
        hole = ss(.030, .025, near(8, rim * .74)) * (t.y > -h)
        c, q, m, d = L.enamel(t, colour, .55, .5, 0, 0, 0, np.maximum(groove(rad - rim * .90, .004), groove(rad - hub, .004)))
        soil = np.clip(.62 * ss(.32, .62, t.n11) + .22 + .3 * ss(.30, .10, t.ao), 0, .9)
        c, q = mix(c, L.MUD, soil), mix(q, .92, soil)
        return mix(c, np.array([.02, .02, .02]), hole), mix(q, .95, hole), m * (1 - hole), d - .006 * hole
    host.onto(lathe([(rim * .8, -h * .8), (rim + .004, -h * .85), (rim + .012, h * .86), (rim + .004, h * .94), (rim - .014, h * .84), (rim * .90, h * .22), *disc], N), paint, 32)
    y = -h * .62 if twin else h * .60
    bolts = [lathe([(.015, y - .02), (.015, y + .016), (.007, y + .018), (.007, y + .03), (0, y + .03)], 6, 'y', (math.cos(a) * (hub + .028), 0, math.sin(a) * (hub + .028))) for a in np.linspace(0, math.tau, nuts + 1)[:-1]]
    host.onto(L.join(*bolts), lambda t: L.steel(t, 0x3a3734, .8), 30)
    return host


def wheel(model, places, r, w, rim, colour, style='disc', chrome=True, blocks=46, tread=True, dens=1.0, mirror=True, cap=0.105, n=18):
    """Around local Y with the outside towards +Y. `rim` = radius of the bead."""
    h, N = w / 2, 72
    tyre = tyre_profile(r, h, rim)
    face = [(rim + .004, h * .86), (rim * .72, h * .30), (cap, h * .66), (0, h * 1.08)] if style == 'disc' else [(rim, h * .8), (rim - .012, h * .2), (.06, h * .75), (0, h * 1.3)]
    low = lathe([(0, -h * .5), (rim, -h * .8), (rim + (r - rim) * .55, -h * .98), (r, -h * .60), (r, h * .60), (rim + (r - rim) * .55, h * .98), *face], n)
    host = model.add(lathe(tyre, N, closed=True), lambda t: L.rubber(t, r, w, blocks, tread=tread), low=low, at=places, mirror=mirror, keep=2, dens=dens, role='rigid', angle=30, round=True)
    if style == 'disc':
        prof = [(rim * .8, -h * .1), (rim * .9, -h * .7), (rim + .006, -h * .8), (rim + .012, h * .86), (rim + .002, h * .92), (rim - .012, h * .80), (rim - .022, h * .42), (rim * .74, h * .32), (rim * .62, h * .55), (cap + .012, h * .60), (cap, h * .78), (cap * .9, h * .90), (cap * .75, h * .98), (cap * .35, h * 1.08), (0, h * 1.1)]

        def paint(t):
            rad, ang = np.hypot(t.x, t.z), np.arctan2(t.z, t.x)
            hole = ss(.017, .013, np.hypot(rad - rim * .80, ((ang / math.tau * 10) % 1 - .5) * math.tau / 10 * rim * .80)) * (t.y > 0)
            c, q, m, d = L.enamel(t, colour, .45, .4, 0, 0, 0, groove(rad - (cap + .012), .003))
            soil = .55 * ss(.35, .65, t.n11) + .25
            c, q = mix(c, L.MUD, soil * .7), mix(q, .92, soil * .7)
            if chrome:
                cc, cq, cm, _ = L.chrome(t, .55, .4)
                f = (rad < cap + .004) & (t.y > 0)
                c, q, m = np.where(f[:, None], cc, c), np.where(f, cq, q), np.where(f, cm, m)
            return mix(c, np.array([.02, .02, .02]), hole), mix(q, .95, hole), m * (1 - hole), d - .008 * hole
        host.onto(lathe(prof, N), paint, 32)
    else:
        spokes = []
        for i in range(40):
            a = i / 40 * math.tau
            b = a + (.38 if i % 4 < 2 else -.38)
            spokes.append(tube([(math.cos(b) * .045, h * (.85 if i % 2 else .3), math.sin(b) * .045), (math.cos(a) * (rim - .008), h * (.12 if i % 2 else 0), math.sin(a) * (rim - .008))], .0042, 5, caps=False))
        hub = [(.05, -h * .2), (.034, h * .5), (.055, h * .95), (.06, h * 1.15), (.045, h * 1.35), (0, h * 1.4)]
        host.onto(L.join(*spokes, lathe(hub, 24), lathe([(rim + .012, -h * .85), (rim + .002, -h * .9), (rim - .014, -h * .3), (rim - .014, h * .3), (rim + .002, h * .9), (rim + .012, h * .85)], N, closed=True)), lambda t: L.enamel(t, colour, .5, .4, .45, 0, 0), 32)
        host.onto(lathe([(rim - .012, -h * .12), (0, -h * .12)], 24), lambda t: L.dark(t, 0x0d0c0b))
    return host


def lamp(model, x, y, z, r, colour, length=.2, lens=.35, mirror=True, chrome_shell=False, n=10):
    """Headlamp looking along +X."""
    m = T(x, y, z)
    bowl = [(0, -length), (r * .35, -length * .93), (r * .68, -length * .68), (r * .90, -length * .34), (r, -.012), (r, 0)]
    low = lathe([(0, -length), (r * .68, -length * .68), (r + .006, 0), (r - .006, .014), (0, .010 + r * lens)], n, 'x')
    host = model.add(lathe(bowl, 40, 'x'), (lambda t: L.chrome(t, .5)) if chrome_shell else (lambda t: L.enamel(t, colour, .4, .35, .4, 0, 0)), low=low, at=m, mirror=mirror, keep=1, dens=.8, angle=50)
    host.onto(lathe([(r, -.004), (r + .009, .004), (r + .006, .016), (r - .010, .014)], 40, 'x'), lambda t: L.chrome(t, .5), 50)
    host.onto(lathe([(r - .008, .010), (r * .7, .010 + r * lens * .45), (r * .35, .010 + r * lens * .85), (0, .010 + r * lens)], 40, 'x'), L.lamp, 60)
    return host


def seat(model, x, y, w, z, back=.5, depth=.48, colour=0x5a3d2a, tilt=12, mirror=False, dens=.16):
    paint = lambda t: leather(t, colour)
    model.add(box(x, y, z, depth, w, .16, .045, 3), paint, low=box(x, y, z, depth, w, .16, .035, 1), mirror=mirror, keep=0, dens=dens, role='soft', angle=60)
    turn = T(x - depth / 2 - .02, y, z - .02) @ R('Y', -tilt)
    model.add(move(box(0, 0, back / 2, .13, w, back, .05, 3), turn), paint, low=move(box(0, 0, back / 2, .13, w, back, .04, 1), turn), mirror=mirror, keep=0, dens=dens, role='soft', angle=60)


def leather(t, colour):
    c, r, m, h = L.cloth(t, colour, 0, .35, .7, .62)
    g = groove(((t.y / .085) % 1 - .5) * .085, .006)
    return c * (1 - .55 * g)[:, None], r, m, h - .006 * g


def blade(y0, x0, sag, sec, z, n=9):
    """Curved bumper bar across the car; ends swept back by `sag`."""
    ys = np.linspace(-y0, y0, n)
    return sweep([(x0 - sag * abs(y / y0) ** 2.6, y, z) for y in ys], sec)


def handle(host, p):
    chrome = lambda t: L.chrome(t, .4, .2)
    host.onto(box(p[0], p[1] + .018, p[2], .13, .016, .02, .006, 2), chrome)
    host.onto(box(p[0] + .045, p[1] + .004, p[2], .03, .03, .026, .006, 2), chrome)


def louvres(t, x0, x1, z0, z1, n, side=True, tilt=0.0):
    """Row of pressed slots as depth 0..1."""
    u = (t.x + tilt * (t.z - z0) - x0) / (x1 - x0) * n
    inside = (u > 0) & (u < n) & (t.z > z0) & (t.z < z1) & (np.abs(t.ny) > .4 if side else True)
    return inside * ss(.30, .16, np.abs((u % 1) - .5)) * ss(0, .02, t.z - z0) * ss(0, .02, z1 - t.z)


_text = {}


def letters(text, font='arialbd.ttf', size=160):
    """Mask of a line of text, rows from the bottom."""
    key = (text, font)
    if key not in _text:
        f = L.RAW / '_text.npy'
        L.RAW.mkdir(parents=True, exist_ok=True)
        code = ("import sys,numpy as np;from PIL import Image,ImageDraw,ImageFont as F;f=F.truetype(sys.argv[2],int(sys.argv[3]));b=f.getbbox(sys.argv[1]);"
                "i=Image.new('L',(b[2]-b[0]+16,b[3]-b[1]+16));ImageDraw.Draw(i).text((8-b[0],8-b[1]),sys.argv[1],255,f);np.save(sys.argv[4],np.array(i)[::-1])")
        subprocess.run(['python', '-c', code, text, font, str(size), str(f)], check=True, creationflags=0x08000000)
        _text[key] = np.load(f).astype(np.float32) / 255
        f.unlink()
    return _text[key]


def write(u, v, text, cx, cy, height, font='arialbd.ttf'):
    """Coverage of a text centred at (cx, cy) in the plane (u, v), metres."""
    a = letters(text, font)
    h, w = a.shape
    k = h / height
    i, j = np.floor((v - cy) * k + h / 2).astype(int), np.floor((u - cx) * k + w / 2).astype(int)
    ok = (i >= 0) & (i < h) & (j >= 0) & (j < w)
    out = np.zeros(len(u), np.float32)
    out[ok] = a[i[ok], j[ok]]
    return out


def plate(model, x, z, text, front=True, w=.46, h=.11, y=0, tilt=0):
    """Number plate; reads from the front or from behind."""
    ob = box(0, 0, 0, .008, w, h, .003, 1)

    def paint(t):
        c = np.broadcast_to(hexc(0xc9c5b6), (len(t), 3)) * (.85 + .25 * t.n4)[:, None]
        k = np.maximum(write(t.y, t.z, text, 0, 0, h * .66), groove(np.maximum(np.abs(t.y) - w / 2, np.abs(t.z) - h / 2) + .006, .003))
        c = mix(c, np.array([.05, .05, .05]), k * (t.own[:, 0] > .5) * .9)
        rust = ss(.6, .68, t.chip + .15 * t.edge)
        c, r = L.grime(t, mix(c, L.rusty(t), rust), .5 + .3 * rust, .5, .6, .02)
        return c, r, np.zeros(len(t)), .001 * k
    model.add(ob, paint, low=box(0, 0, 0, .008, w, h), at=T(x, y, z) @ R('Z', 0 if front else 180) @ R('Y', tilt), keep=0, dens=1.0)


def steering(model, x, y, z, r=.2, rake=35, column=.6):
    m = T(x, y, z) @ R('Y', rake)
    rim = tube([(0, math.cos(a) * r, math.sin(a) * r) for a in np.linspace(0, math.tau, 19)[:-1]], .013, 5, (1, 0, 0), True)
    sp = [tube([(.02, 0, 0), (0, math.cos(a) * r, math.sin(a) * r)], .008, 4) for a in (math.pi * .5, math.pi * 7 / 6, math.pi * 11 / 6)]
    light = L.join(tube([(0, math.cos(a) * r, math.sin(a) * r) for a in np.linspace(0, math.tau, 11)[:-1]], .016, 3, (1, 0, 0), True), *[tube([(.02, 0, 0), (0, math.cos(a) * r, math.sin(a) * r)], .010, 3, caps=False) for a in (math.pi * .5, math.pi * 7 / 6, math.pi * 11 / 6)], tube([(.02, 0, 0), (column, 0, 0)], .02, 3, caps=False))
    model.add(L.join(rim, *sp, tube([(.02, 0, 0), (column, 0, 0)], .018, 5)), lambda t: L.dark(t, 0x191715, .5), low=light, at=m, keep=0, dens=.3, role='rigid')


def under(model, plan, z, x0, x1, y=.33, axles=(), track=.6, r=.33):
    """Floor with chassis rails, springs, axles and exhaust below it. `plan` = outline of the floor from above."""
    p = lambda t: L.steel(t, 0x2b2825, .7, .3, .9, .6, .2)
    floor = slab(plan, z, z + .025, 'xy')
    host = model.add(floor, lambda t: L.dark(t, 0x211f1c), keep=1, dens=.08, share=.3, role='rigid')
    model.add(box((x0 + x1) / 2, y, z - .05, x1 - x0, .06, .10, .008, 1), p, low=box((x0 + x1) / 2, y, z - .05, x1 - x0, .06, .10), mirror=True, keep=0, dens=.12, role='rigid')
    for x in axles:
        host = model.add(tube([(x, -track, r), (x, track, r)], .032, 12), p, low=tube([(x, -track, r), (x, track, r)], .04, 4, caps=False), keep=0, dens=.12, role='rigid')
    model.add(tube([(x1 - .5, -.2, z - .06), (.1, -.24, z - .08), (x0 + .4, -.24, z - .07), (x0 - .06, -.26, z - .05)], .022, 8), p, low=tube([(x1 - .5, -.2, z - .06), (x0 - .06, -.26, z - .05)], .024, 4), keep=0, dens=.12, role='rigid')
    return host
