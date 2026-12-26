"""Four-axle tram of the 1930s, the same from both ends. v0 red, v1 green, v2 burnt out, v3 off the rails with its side torn open.
tools/blender.ps1 -Do ' -b --factory-startup -P art/props/civil/tram.py -- --sheet a', then without --sheet to put the kind together; look.py shows it."""
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import auto as A  # noqa: E402
import car as C  # noqa: E402
import lib as L  # noqa: E402
from lib import R, S, T, box, cut, groove, hexc, lathe, line, mix, move, rounded, slab, ss, sweep, tube  # noqa: E402

CREAM, RED, GREEN, BLACK, ROOF = 0xc9bb93, 0x7c2b24, 0x3b5743, 0x1c1c1d, 0x64655f
TURN, X = R('Z', 180), S(-1, 1, 1)
FOUR = [T(), L.MIRROR, X, TURN]
iron = lambda t: L.steel(t, 0x34312e, .7, .4, .8, .7, .3)

PLAN = L.curve([(0, 1.06, 0), (5.60, 1.06, 0), (6.05, .985, 0), (6.38, .78, 0), (6.58, .48, 0), (6.665, .20, 0), (6.68, 0, 0)], .01)[:, :2]
PLAN = np.vstack([[(0, 1.06), (5.55, 1.06)], PLAN[PLAN[:, 0] > 5.6]])
S_AT = np.r_[0, np.cumsum(np.hypot(*np.diff(PLAN, axis=0).T))]
END = S_AT[-1]
WIN = [(-.53, .53), (.77, 1.83), (2.07, 3.13), (3.37, 4.43)]
SILL, HEAD, FLOOR, EAVE = 1.60, 2.44, .70, 2.82
DOOR = (4.60, 5.50)
FRONT = [(5.86, 6.44), (6.60, END + .7)]


def wrap(ob):
    """From the flat drawing of the wall (metres along it, out of it, up) to its place."""
    def fn(v):
        s = np.clip(v[:, 0], 0, END)
        x, y = np.interp(s, S_AT, PLAN[:, 0]), np.interp(s, S_AT, PLAN[:, 1])
        e = .02
        tx, ty = np.interp(np.clip(s + e, 0, END), S_AT, PLAN[:, 0]) - np.interp(np.clip(s - e, 0, END), S_AT, PLAN[:, 0]), np.interp(np.clip(s + e, 0, END), S_AT, PLAN[:, 1]) - np.interp(np.clip(s - e, 0, END), S_AT, PLAN[:, 1])
        ty = np.where(s >= END - 1e-4, ty * 0 - np.hypot(tx, ty), ty)
        tx = np.where(s >= END - 1e-4, 0, tx)
        l = np.hypot(tx, ty)
        return np.c_[x - ty / l * v[:, 1] + (v[:, 0] - s) * 0, y + tx / l * v[:, 1], v[:, 2]]
    return L.bend(ob, fn)


quads = lambda *a: tuple(wrap(o) for o in L.cells(*a))


def lines_s(step, z0, z1):
    s = {0, 5.60, END, *DOOR}
    if z1 > SILL:
        s |= {q for w in WIN + FRONT for q in w if 0 < q < END}
    s = sorted(s)
    out = []
    for a, b in zip(s, s[1:]):
        n = max(1, math.ceil((b - a) / (step[0] if b <= 5.61 else step[1]) - 1e-6))
        out += list(np.linspace(a, b, n + 1)[:-1])
    return np.array(out + [END])


def wall(z0, z1, fine):
    """Outer and inner side of the wall between two heights, with its windows and doorways."""
    zs = sorted({z0, z1, *[z for z in (SILL, HEAD, 2.50) if z0 < z < z1]})
    if fine:
        zs = sorted({*zs, *np.linspace(z0, z1, 12)})
    hole = lambda s, z: (DOOR[0] < s < DOOR[1] and z < 2.50) or (SILL < z < HEAD and any(a < s < b for a, b in WIN + FRONT))
    return quads(lines_s((.12, .045) if fine else (9, .30), z0, z1), zs, lambda s, z: not hole(s, z), 0, -.055)


def flat(s0, s1, d0, d1, z0, z1, bev=.004, n=None):
    """Bar on the flat drawing, bent round the end where needed."""
    n = n or (1 if s1 <= 5.6 else max(2, math.ceil((s1 - max(s0, 5.6)) / .05)))
    ob = L.grid([[(s, d, z) for d, z in ((d0, z0), (d1 - bev, z0), (d1, z0 + bev), (d1, z1 - bev), (d1 - bev, z1), (d0, z1))] for s in np.linspace(s0, s1, n + 1)], False, True, True)
    return wrap(L.outward(ob))


def body(m):
    """Walls, doors and glass of a quarter. Returns the red and the green piece below the windows."""
    def coach(colour, gold):
        def paint(t):
            seam = np.where(np.abs(t.ny) > .5, np.minimum(np.abs((t.x / 1.30 + .5) % 1 - .5) * 1.30, np.abs(t.x - 5.56)), 9)
            c, r, me, h = L.enamel(t, colour, .55, .34, .45, .8, 1.05, groove(seam, .004) * (t.z < SILL), fade=.4)
            trim = groove(t.z - .80, .006) + groove(t.z - 1.42, .006) + groove(t.z - 1.40, .003) + groove(t.z - .82, .003)
            c = mix(c, hexc(gold), np.clip(trim, 0, 1) * .75 * ss(.70, .55, t.chip))
            spots = ss(.007, .004, np.hypot(((t.x / .13) % 1 - .5) * .13, np.minimum(np.abs(t.z - .745), np.abs(t.z - 1.50)))) * (np.abs(t.ny) > .5)
            return c, r, me, h + .0025 * spots
        return paint
    band = lambda c, z: lambda t: L.enamel(t, c, .5, .34, .4, .4, .3, groove(t.z - z, .004) * .6, fade=.4)
    low, lined = wall(FLOOR, 1.50, True)
    lo, li = wall(FLOOR, 1.50, False)
    both = []
    for colour, gold in ((RED, 0xb89a55), (GREEN, 0xc0a868)):
        both.append(L.Part(L.k.copy(low, 'low'), coach(colour, gold), low=L.k.copy(lo, 'lo'), at=FOUR, keep=2, dens=.85))
    up, ui = wall(1.50, EAVE, True)
    uo, ul = wall(1.50, EAVE, False)
    top = m.add(up, band(CREAM, 2.50), low=uo, at=FOUR, keep=2, dens=1.0)
    wood = lambda t: L.wood(t, 0x7a5a3c, 'planks', 1.6, 'z', .11, 'x', wear=.4, dust=.3, mud=0, low=0)
    m.add(lined, wood, low=li, at=FOUR, keep=0, dens=.16)
    m.add(ui, wood, low=ul, at=FOUR, keep=0, dens=.16)
    trim = lambda c: lambda t: L.enamel(t, c, .5, .3, .4, .2, .2)
    top.onto(flat(0, DOOR[0], 0, .035, 1.515, 1.56), trim(CREAM)).onto(flat(DOOR[1], END, 0, .035, 1.515, 1.56), trim(CREAM)).onto(flat(0, END, 0, .030, 2.775, 2.815), trim(CREAM))
    ledges = [flat(0, .56, 0, .045, SILL - .035, SILL - .005)] + [flat(a - .03, b + .03, 0, .045, SILL - .035, SILL - .005) for a, b in WIN[1:]] + [flat(5.83, 6.47, 0, .045, SILL - .035, SILL - .005), flat(6.57, END, 0, .045, SILL - .035, SILL - .005)]
    top.onto(L.join(*ledges), lambda t: L.wood(t, 0x6d4d33, 'planks', 1.5, 'x', dust=.4, mud=0, low=0))
    pane, frames_ = [], []
    for a, b in WIN + FRONT:
        a, b = max(a, 0), min(b, END)
        n = 1 if b < 5.6 else 3
        g = L.grid([[(s, -.030, z) for z in (SILL, HEAD)] for s in np.linspace(a, b, n + 1)])
        pane.append(wrap(facing(g)))
        for f in (flat(a, b, -.05, -.012, SILL, SILL + .045), flat(a, b, -.05, -.012, HEAD - .045, HEAD), flat(a, b, -.045, -.018, 2.20, 2.225)) + ((flat(a, a + .04, -.05, -.012, SILL, HEAD),) if a > 0 else ()) + ((flat(b - .04, b, -.05, -.012, SILL, HEAD),) if b < END else ()):
            frames_.append(f)
    m.add(L.join(*frames_), lambda t: L.wood(t, 0x6a4a31, 'planks', 1.5, 'z', wear=.4, dust=.3, mud=0, low=0), low=L.join(*[flat(max(a, 0), min(b, END), -.05, -.014, z0, z1, 0, 1 if b < 5.6 else 3) for a, b in WIN + FRONT for z0, z1 in ((SILL, SILL + .045), (HEAD - .045, HEAD))]), at=FOUR, keep=0, dens=.5)
    m.add(L.join(*pane), L.pane, at=FOUR, keep=2, dens=.02, role='glass', glass=True, angle=60)
    leaf(m)
    return both


def facing(g):
    if g.data.polygons[0].normal.y < 0:
        L.flip(g)
    return g


def leaf(m):
    """Folding door in two leaves, set back, with the step below."""
    a, b, d = DOOR[0], DOOR[1], -.075

    def paint(t):
        c, r, me, h = L.enamel(t, RED, .6, .34, .45, .8, 1.05, np.maximum(groove(np.abs(t.x - 5.05), .006), groove(np.abs(np.maximum(np.abs(np.abs(t.x - 5.05) - .225) - .15, np.abs(t.z - 1.0) - .30)), .006) * .5))
        return c, r, me, h
    hole = lambda s, z: 1.36 < z < 2.34 and (4.68 < s < 4.99 or 5.11 < s < 5.42)
    door, _ = quads([a, 4.68, 4.99, 5.11, 5.42, b], [.60, 1.36, 2.34, 2.50], lambda s, z: not hole(s, z), d, d - .03)
    host = m.add(door, paint, at=FOUR, keep=2, dens=.9)
    host.onto(L.join(tube([(5.0, 1.06 + d + .03, 1.05), (5.0, 1.06 + d + .03, 1.30)], .010, 8), tube([(5.1, 1.06 + d + .03, 1.05), (5.1, 1.06 + d + .03, 1.30)], .010, 8)), lambda t: L.steel(t, 0x8f7a48, .2, .3, 0, 0, .8))
    m.add(L.join(*[wrap(facing(L.grid([[(s, d - .015, z) for z in (1.36, 2.34)] for s in q]))) for q in ((4.68, 4.99), (5.11, 5.42))]), L.pane, at=FOUR, keep=2, dens=.02, role='glass', glass=True, angle=60)
    m.add(L.box(5.05, 1.0, .395, .92, .30, .035, .006, 2), C.ribbed, low=box(5.05, 1.0, .395, .92, .30, .035), at=FOUR, keep=1, dens=.5)
    m.add(L.box(5.05, .88, .55, .92, .03, .30, .006, 1), iron, low=box(5.05, .88, .55, .92, .03, .30), at=FOUR, keep=0, dens=.2)
    grab = [tube([(x, 1.085, z0), (x, 1.115, z0 + .03), (x, 1.115, z1 - .03), (x, 1.085, z1)], .011, 8) for x, z0, z1 in ((4.54, .95, 1.65), (5.56, .95, 1.65))]
    m.add(L.join(*grab), lambda t: L.steel(t, 0x9a8550, .3, .2, 0, 0, .8), low=L.join(*[tube([(x, 1.08, .95), (x, 1.112, .98), (x, 1.112, 1.62), (x, 1.08, 1.65)], .013, 3, caps=False) for x in (4.54, 5.56)]), at=FOUR, keep=0, dens=.4)


def roof(m):
    """Curved roof with a raised middle part, boards to walk on and the folded current collector."""
    prof = [(1.075, 2.80), (1.05, 2.87), (.96, 2.975), (.80, 3.06), (.60, 3.115), (.30, 3.15), (0, 3.16)]

    def skin(ns, nv, inside=0.0):
        p = L.curve(np.c_[np.array(prof), np.zeros(len(prof))], .02)[:, :2]
        q = np.linspace(0, len(p) - 1, nv + 1)
        p = np.c_[np.interp(q, np.arange(len(p)), p[:, 0]), np.interp(q, np.arange(len(p)), p[:, 1])]
        rows = []
        for s in np.r_[np.linspace(0, S_AT[1], ns[0] + 1), np.linspace(S_AT[1], END, ns[1] + 1)[1:]]:
            x, y = np.interp(s, S_AT, PLAN[:, 0]), np.interp(s, S_AT, PLAN[:, 1])
            c = min(x, 5.45)
            f = p[:, 0] / 1.06
            drop = .10 * ss(5.4, 6.7, x) * (1 - f)
            rows.append(np.c_[c + (x - c) * f * 1.015, y * f, p[:, 1] - drop - inside])
        g = L.grid(np.array(rows))
        if (sum(q.normal.z * q.area for q in g.data.polygons) < 0) == (inside == 0):
            L.flip(g)
        return g

    def tar(t):
        c, r, me, h = L.cloth(t, ROOF, 0, .7, .4, .9)
        seam = groove(((t.x / 1.05 + .5) % 1 - .5) * 1.05, .012)
        soot = ss(.55, .75, t.n4 * .6 + t.n11 * .4 + .12 * ss(3.0, 3.15, t.z))
        return mix(c, c * .55, np.maximum(.5 * seam, .6 * soot)), r, me, h + .002 * seam
    m.add(skin((60, 26), 26), tar, low=skin((1, 5), 5), at=FOUR, keep=2, dens=.5, angle=60)
    m.add(skin((8, 8), 8, .05), lambda t: L.enamel(t, 0xb7aa86, .3, .6, .3, 0, 0, groove(((t.x / 1.3 + .5) % 1 - .5) * 1.3, .008)), low=skin((1, 4), 3, .05), at=FOUR, keep=0, dens=.12, angle=60)
    mon = [(.56, 3.08), (.56, 3.27), (.50, 3.31), (.25, 3.345), (0, 3.35)]
    side = lambda q: L.outward(L.grid([[(x, y * w, z if j else z - .02) for j, (y, z) in enumerate([(y, z) for y, z in mon])] for x, w in q]))

    def lights(t):
        c, r, me, h = L.enamel(t, CREAM, .6, .4, .6, 0, 0)
        u = np.abs((t.x / .65) % 1 - .5) * .65
        hole = (np.abs(t.ny) > .6) * ss(.27, .26, u) * ss(3.125, 3.13, t.z) * ss(3.235, 3.23, t.z)
        top = ss(.3, .6, t.nz)
        ct, rt, _, _ = tar(t)
        c, r = mix(c, hexc(0x20282a), hole), mix(r, .2, hole)
        return mix(c, ct, top), mix(r, rt, top), me, h - .01 * hole
    m.add(facing_up(side([(x, 1) for x in np.linspace(0, 4.55, 30)] + [(4.75, .96), (4.80, .90)])), lights, low=facing_up(side([(0, 1), (4.78, 1)])), at=FOUR, keep=2, dens=.8, angle=40)
    m.add(slab([(0, 3.06), (.54, 3.06), (.54, 3.27), (.48, 3.31), (.24, 3.345), (0, 3.35)], 4.76, 4.79, 'yz'), lights, low=slab([(0, 3.06), (.56, 3.06), (.56, 3.28), (.25, 3.345), (0, 3.35)], 4.76, 4.785, 'yz'), at=FOUR, keep=1, dens=.6)
    board = lambda t: L.wood(t, 0x7d7263, 'planks', 1.5, 'x', .10, 'y', dust=.5, mud=0, low=0)
    m.add(L.join(*[box(-.2, s * .36 + q, 3.40, 3.4, .10, .022, .003, 1) for s in (1, -1) for q in (-.06, .06)], *[box(x, 0, 3.375, .05, .95, .03) for x in (-1.7, -.6, .5, 1.3)]), board, low=L.join(*[box(-.2, s * .36, 3.395, 3.4, .22, .04) for s in (1, -1)]), keep=1, dens=.35)
    arm = lambda n, r: L.join(*[tube(p, q * r, n) for s in (1, -1) for p, q in (([(-.75, s * .42, 3.47), (.62, s * .48, 3.60)], 1.0), ([(.62, s * .48, 3.60), (-.58, s * .56, 3.70)], .8), ([(.95, s * .42, 3.47), (-.40, s * .48, 3.58)], 1.0))],
                             tube([(-.58, -.78, 3.66), (-.58, -.66, 3.74), (-.58, .66, 3.74), (-.58, .78, 3.66)], 1.1 * r, n), tube([(-.75, -.45, 3.47), (-.75, .45, 3.47)], 1.3 * r, n), tube([(.95, -.45, 3.47), (.95, .45, 3.47)], 1.3 * r, n), tube([(.62, -.5, 3.60), (.62, .5, 3.60)], r, n))
    m.add(arm(8, .019), lambda t: L.steel(t, 0x4a3a34, .5, .3, 0, 0, .4), low=arm(3, .022), keep=1, dens=.5, role='rigid')
    pot = lathe([(.03, 0), (.055, .01), (.03, .03), (.055, .045), (.03, .065), (.045, .075), (0, .08)], 16, 'z')
    m.add(pot, lambda t: (np.broadcast_to(hexc(0x5a3222), (len(t), 3)) * (.8 + .4 * t.n11)[:, None], np.full(len(t), .3), np.zeros(len(t)), np.zeros(len(t))), low=lathe([(.045, 0), (.045, .07), (0, .08)], 5, 'z'), at=[T(x, s * .42, 3.395) for x in (-.75, .95) for s in (1, -1)], keep=0, dens=.6)


def facing_up(g):
    if sum(q.normal.z * q.area for q in g.data.polygons) < 0:
        L.flip(g)
    return g


def beneath(m):
    """Frame, bogies, gear boxes and the ends."""
    outline = [(-x, y) for x, y in PLAN[::-1][::6]] + [(x, y) for x, y in PLAN[::6]]
    outline = [(q[0], q[1] - .03) for q in outline if q[1] > .05]
    ring = outline + [(x, -y) for x, y in outline[::-1]]
    rough = [(5.6, 1.03), (6.35, .78), (6.62, .30)]
    small = [(-x, y) for x, y in rough[::-1]] + rough
    small = small + [(x, -y) for x, y in small[::-1]]
    m.add(slab(ring, .60, .72, 'xy'), lambda t: mix_floor(t), low=slab(small, .60, .72, 'xy'), keep=2, dens=.14, role='rigid')
    m.add(box(0, .62, .50, 11.0, .09, .20, .012, 2), iron, low=box(0, .62, .50, 11.0, .09, .20), mirror=True, keep=1, dens=.2, role='rigid')
    m.add(box(0, 0, .39, 2.3, 1.2, .56, .02, 2), iron, low=box(0, 0, .39, 2.3, 1.2, .56), at=[T(3.7, 0, 0), T(-3.7, 0, 0)], keep=2, dens=.2, share=1.6, role='rigid')
    for x, y, l, w, h, c in ((-.95, .70, 1.5, .55, .42, 0x2b2c2a), (1.05, .74, 1.1, .46, .36, 0x2b2c2a)):
        ob = m.add(box(x, y, .40, l, w, h, .02, 2), lambda t, c=c, l=l, x=x: L.enamel(t, c, .6, .5, .5, 1, .9, groove(((t.x - x) / .36 % 1 - .5) * .36, .006)), low=box(x, y, .40, l, w, h), at=[T(), TURN], keep=1, dens=.4, role='rigid')
        ob.onto(L.join(*[box(x + q, y + w / 2 + .01, .50, .05, .02, .07, .005, 1) for q in (-l * .3, l * .3)]), iron)
    r = .40
    frame = [(-1.22, .36), (-1.22, .50), (-.95, .58), (-.45, .52), (.45, .52), (.95, .58), (1.22, .50), (1.22, .36), (1.0, .30), (.62, .30), (.42, .22), (-.42, .22), (-.62, .30), (-1.0, .30)]
    side = m.add(slab(frame, .845, .885, 'xz', .006, 2), iron, low=slab([frame[i] for i in (0, 2, 3, 4, 5, 7, 10, 11)], .845, .885, 'xz'), at=[T(b, 0, 0) @ w for b in (3.7, -3.7) for w in (T(), L.MIRROR)], keep=1, dens=.5, role='rigid')
    coil = lambda x: tube([(x + .045 * math.cos(a), .93 + .045 * math.sin(a), .30 + a * .0085) for a in np.linspace(0, 8 * math.pi, 64)], .010, 6)
    side.onto(L.join(*[box(x, .90, .37, .24, .07, .22, .02, 2) for x in (-.8, .8)], *[lathe([(.075, .93), (.075, .95), (.05, .955), (0, .955)], 16, 'y', (x, 0, .37)) for x in (-.8, .8)], *[box(0, .92, .25 + .02 * i, .62 - .08 * i, .06, .014) for i in range(5)], box(0, .92, .40, .16, .09, .12, .01, 1)), iron)
    tyre = [(0, -.075), (r * .55, -.075), (r * .80, -.03), (r * .86, -.065), (r + .025, -.065), (r + .025, -.040), (r, -.030), (r - .008, .065), (r * .84, .065), (r * .78, .02), (r * .3, .05), (.07, .09), (0, .09)]
    m.add(lathe(tyre, 44), rail_wheel(r), low=lathe([(0, -.06), (r + .025, -.06), (r, .065), (r * .80, .03), (0, .08)], 14), at=[T(b + x, .74, r - .03) @ q for b in (3.7, -3.7) for x in (-.8, .8) for q in (T(), )] + [L.MIRROR @ T(b + x, .74, r - .03) for b in (3.7, -3.7) for x in (-.8, .8)], keep=1, dens=.7, role='rigid', round=True)
    m.add(tube([(0, -.7, 0), (0, .7, 0)], .06, 14), iron, low=tube([(0, -.7, 0), (0, .7, 0)], .06, 4, caps=False), at=[T(b + x, 0, r - .03) for b in (3.7, -3.7) for x in (-.8, .8)], keep=0, dens=.12, role='rigid')
    both = [T(), TURN]
    m.add(L.join(tube([(6.45, 0, .55), (6.92, 0, .55)], .045, 12), lathe([(0, 0), (.14, .0), (.16, .02), (.16, .05), (0, .06)], 20, 'x', (6.90, 0, .55)), box(6.62, 0, .55, .10, .34, .22, .02, 2)), iron, low=L.join(tube([(6.5, 0, .55), (6.92, 0, .55)], .05, 4), lathe([(0, 0), (.16, .02), (0, .06)], 8, 'x', (6.90, 0, .55))), at=both, keep=1, dens=.5, role='rigid')
    fender = lambda n, w: L.join(sweep([(6.52 - .30 * abs(y / .95) ** 2.5, y, .24) for y in np.linspace(-.95, .95, n)], [(-.02, -.07), (.02, -.07), (.02, .07), (-.02, .07)]), *[box(6.3, s * .55, .43, .05, .05, .38) for s in (1, -1)] if w else [])
    m.add(fender(25, True), lambda t: L.wood(t, 0x7a6a55, 'planks', 1.5, 'y', dust=.4, mud=.9, low=.5), low=fender(5, False), at=both, keep=1, dens=.4, role='rigid')
    lamp = [(0, -.02), (.10, -.02), (.125, .02), (.13, .06), (.12, .075)]
    host = m.add(lathe(lamp, 32, 'x'), lambda t: L.enamel(t, BLACK, .4, .4), low=lathe([(.12, -.02), (.13, .06), (0, .10)], 10, 'x'), at=[T(6.67, 0, 1.17), TURN @ T(6.67, 0, 1.17)], keep=1, dens=1.0)
    host.onto(lathe([(.118, .065), (.09, .085), (.05, .095), (0, .10)], 32, 'x'), L.lamp, 60)
    red = lambda t: (np.broadcast_to(hexc(0x6e1512), (len(t), 3)) * (.8 + .4 * t.n11)[:, None], np.full(len(t), .3), np.zeros(len(t)), np.zeros(len(t)))
    m.add(lathe([(.045, 0), (.05, .03), (.03, .045), (0, .05)], 18, 'x'), red, low=lathe([(.05, 0), (.045, .035), (0, .05)], 6, 'x'), at=[q @ T(6.42, s * .72, 1.12) @ R('Z', s * 40) for q in both for s in (1, -1)], keep=0, dens=.6)


def mix_floor(t):
    c, r, m, h = L.wood(t, 0x7a6650, 'planks', 1.6, 'x', .12, 'y', dust=.6, mud=.0, low=0)
    d, q, _, _ = L.dark(t, 0x211f1c)
    k = (t.nz > .5).astype(np.float32)
    return mix(d, c, k), mix(q, r, k), m, h * k


def rail_wheel(r):
    def paint(t):
        rad = np.hypot(t.x, t.z)
        c, q, m, h = L.steel(t, 0x3a3633, .8, .3, 0, 0, .3)
        run = ss(r - .012, r - .004, rad) * (np.abs(t.ny) < .6)
        spokes = groove(rad - r * .80, .01)
        c, q = mix(c, L.MUD * .8, .45 * ss(.4, .7, t.n11)), mix(q, .92, .4 * ss(.4, .7, t.n11))
        return mix(mix(c, hexc(0x9a9590), run * .8), c * .3, .7 * spokes), mix(q, .32, run), mix(m, .8, run), h
    return paint


def inside(m):
    slats = lambda t: L.wood(t, 0x9a6d3f, 'planks', 1.5, 'y', .065, 'x', wear=.4, dust=.3, mud=0, low=0)
    back = lambda t: L.wood(t, 0x9a6d3f, 'planks', 1.5, 'y', .075, 'z', wear=.4, dust=.3, mud=0, low=0)
    at = [T(-3.9 + 1.3 * i, s * .60, 0) for i in range(7) for s in (1, -1)]
    m.add(box(0, 0, 1.13, .44, .82, .045, .012, 2), slats, low=box(0, 0, 1.13, .44, .82, .045), at=at, keep=0, dens=.5, role='soft')
    m.add(box(-.21, 0, 1.42, .045, .82, .55, .012, 2, R('Y', -8)), back, low=box(-.21, 0, 1.42, .045, .82, .55, rot=R('Y', -8)), at=at, keep=0, dens=.5, role='soft')
    m.add(box(0, .1, .91, .06, .06, .40), iron, low=box(0, .1, .91, .06, .05, .40), at=at, keep=0, dens=.15)
    stand = L.join(lathe([(.16, .72), (.16, 1.45), (.19, 1.47), (.19, 1.52), (0, 1.54)], 20, 'z', (6.15, .0, 0)), box(6.22, 0, 1.57, .22, .04, .03, .01, 1))
    m.add(stand, lambda t: L.enamel(t, 0x2c3230, .4, .4), low=lathe([(.17, .72), (.19, 1.50), (0, 1.55)], 7, 'z', (6.15, 0, 0)), at=[T(), TURN], keep=0, dens=.35)


def boards(m):
    """Lettering: turned round for the other side, never mirrored."""
    def text(ink, ground, words, w, h, size, font='arialbd.ttf', wear=.5):
        def paint(t):
            c, r, me, hh = L.enamel(t, ground, wear, .4, .35, 0, 0, fade=.3)
            k = A.write(t.x, t.z, words, 0, 0, size, font)
            k = np.maximum(k, groove(np.maximum(np.abs(t.x) - w / 2, np.abs(t.z) - h / 2) + .022, .005))
            return mix(c, hexc(ink), k * (np.abs(t.own[:, 1]) > .5) * ss(.72, .55, t.chip) * .88), r, me, hh
        return paint
    def put(x, y, z, w, h, d, paint, at, keep=1, dens=.9):
        m.add(box(0, 0, 0, w, d, h, .003, 1), paint, low=box(0, 0, 0, w, d, h), at=[q @ T(x, y, z) for q in at], keep=keep, dens=dens)
    put(0, -1.03, 2.985, 3.6, .30, .03, text(0x6d2019, 0xc4b487, 'Kaffee Hansen  ·  täglich frisch geröstet', 3.6, .30, .15, 'georgiab.ttf'), [T(), TURN], 2)
    put(0, -1.066, 1.10, .52, .24, .008, text(0xd2c38f, 0x35211c, '214', .52, .24, .19), [T(), TURN])
    put(0, 0, 0, 1.0, .24, .10, text(0xe0dac4, 0x15161a, '5  Hauptbahnhof', 1.0, .24, .135), [T(6.10, 0, 3.17) @ R('Z', 90), TURN @ T(6.10, 0, 3.17) @ R('Z', 90)])
    put(0, 0, 0, .22, .17, .008, text(0xd2c38f, 0x35211c, '214', .22, .17, .11), [T(6.60, -.42, 1.17) @ R('Z', 66), TURN @ T(6.60, -.42, 1.17) @ R('Z', 66)], 0, 1.0)


def bows(m):
    """Roof ribs that show once the fire has eaten the boards."""
    arc = [(1.04, 2.82), (.93, 2.95), (.78, 3.03), (.58, 3.085), (0, 3.11)]
    path = [(-y, z) for y, z in arc] + [(y, z) for y, z in arc[:-1][::-1]]
    m.add(tube([(0, y, z) for y, z in path], .024, 8), iron, low=tube([(0, y, z) for y, z in path], .028, 3, caps=False), at=[T(x, 0, 0) for x in np.arange(-5.2, 5.3, 1.3)], keep=1, dens=.4, role='rib')


def noise2(x, y, s):
    return .5 + .25 * np.sin(x * 1.7 + s + 1.3 * np.sin(y * 2.3 + s)) + .15 * np.sin(x * 4.1 - y * 3.7 + s * 1.7) + .10 * np.sin(x * 9.3 + y * 7.1 + s * 2.9)


def gutted(a, roles):
    """Burnt out: glass and benches gone, holes in the roof between the ribs, everything a little buckled."""
    mid = a.p.mean(1)
    lost = (mid[:, 2] > 2.93) & (np.abs(mid[:, 1]) < .98) & (noise2(mid[:, 0], mid[:, 1], 3) + .10 * np.sin(mid[:, 0] * 23) > .47) & (roles[a.pid] == 'shell')
    a = a.pick(~lost)
    p = a.p.reshape(-1, 3)
    up = ss(.9, 2.6, p[:, 2])
    bump = np.c_[.02 * np.sin(p[:, 2] * 5 + p[:, 0]), .035 * np.sin(p[:, 0] * 2.1 + 1) * np.sin(p[:, 2] * 3) + .012 * np.sin(p[:, 0] * 7), -.10 * ss(2.7, 3.2, p[:, 2]) * noise2(p[:, 0], p[:, 1], 5) * 1.4]
    a.p = (p + bump * up[:, None]).reshape(-1, 3, 3)
    a.p[..., 2] -= .05
    return a


HOLE = (-1.55, 1.75)


def ripped(a, roles):
    """A shell has opened one side; the car leans off the rails."""
    p = a.p.reshape(-1, 3)
    edge = lambda x, z: np.hypot((x - HOLE[0]) / HOLE[1], (z - 1.75) / 1.25) + .16 * np.sin(x * 7 + z * 5) + .10 * np.sin(z * 17 - x * 9)
    mid = a.p.mean(1)
    side = (mid[:, 1] < -.80) & (mid[:, 2] > .66)
    near = (mid[:, 1] < -.15) & (np.abs(mid[:, 0] - HOLE[0]) < .9) & (roles[a.pid] == 'soft')
    panes = (roles[a.pid] == 'glass') & (np.abs(mid[:, 0] - HOLE[0] + .2 * np.sin(mid[:, 2] * 9)) < 1.9)
    a = a.pick(~((side & (edge(mid[:, 0], mid[:, 2]) < .95)) | near | panes))
    p = a.p.reshape(-1, 3)
    d = edge(p[:, 0], p[:, 2])
    lip = ss(1.35, .95, d) * ss(-.70, -.95, p[:, 1]) * ss(.66, .9, p[:, 2])
    p = p + np.c_[(p[:, 0] - HOLE[0]) * .06 * lip, -(.10 + .22 * np.abs(np.sin(p[:, 0] * 5 + p[:, 2] * 4))) * lip, .05 * lip * np.sin(p[:, 0] * 11)]
    sag = np.exp(-((p[:, 0] - HOLE[0]) / 1.2) ** 2) * ss(2.6, 3.0, p[:, 2]) * ss(.5, -1.0, p[:, 1])
    p = p - np.c_[np.zeros(len(p)), np.zeros(len(p)), .22 * sag]
    w = np.array(T(0, 0, -.10) @ R('X', 7) @ R('Y', -2))
    a.p = (p @ w[:3, :3].T + w[:3, 3]).reshape(-1, 3, 3)
    return a


def blackened(p):
    d = np.hypot((p[:, 0] - HOLE[0]) / 1.9, (p[:, 2] - 1.9) / 1.4)
    return 1 - .82 * ss(1.35, .75, d + .12 * np.sin(p[:, 0] * 6 + p[:, 2] * 8)) * ss(.6, -.5, p[:, 1])


def charred(p):
    """Rust and soot of a car that has burnt out."""
    rust, ash = np.array([.27, .15, .09]), np.array([.26, .23, .20])
    c = mix(rust, ash, .8 * ss(.50, .72, noise2(p[:, 0] * 1.3, p[:, 1] + p[:, 2] * 1.7, 11)))
    return c * (1 - .85 * ss(.36, .60, noise2(p[:, 0] * .8 + 5, p[:, 2] * 1.1 + p[:, 1], 17) + .10 * ss(2.0, 2.9, p[:, 2])))[:, None]


def squashed(v):
    def height(x, y):
        h = .50 + .05 * np.sin(x * 2.1 + v) + .035 * np.sin(x * 6.3 + y * 5 + v * 2) + .04 * np.sin(y * 6 + v)
        return h + .10 * (ss(1.5, 1.0, np.abs(np.abs(x) - 3.7)))
    return height


def crushed(sheet, m, v, drop=('glass',), shade=None):
    return L.crushed(sheet, m, squashed(v), v, .22, drop=drop, floor=.55, wheel=.5, shade=shade)


def build():
    v0, v1, v2, v3 = (L.Model(f'v{i}') for i in range(4))
    red, green = body(v0)
    for make in (roof, beneath, inside):
        make(v0)
    bare = list(v0.parts)
    boards(v0)
    shared = list(v0.parts)
    v1.parts = shared + [green]
    v0.parts, v3.parts = shared + [red], shared + [red]
    v2.parts, v2.tints = bare + [green], [(green, (1, .45, .5))]
    bows(v2)
    return [v0, v1, v2, v3]


def main():
    L.k.reset()
    if not L.flag('--sheet'):
        L.merge('tram', 1600)
        return
    sheet = L.baked('tram', 'a', build, ao_reach=1.0, budget='big')
    (v0, v1, v2, v3), out = sheet.models, []
    for i, m in enumerate((v0, v1)):
        out += sheet.levels(m) + crushed(sheet, m, i)
    out += L.changed(sheet, v2, 'v2', gutted, .30, ('glass', 'soft'), (.8, .9, 1), shade=charred) + crushed(sheet, v2, 2, ('glass', 'soft'), charred)
    out += L.changed(sheet, v3, 'v3', ripped, .22, (), (.9, 1, 1), shade=blackened) + crushed(sheet, v3, 3, shade=blackened)
    L.write_raw('tram', 'civil', out)


if __name__ == '__main__':
    main()
