"""Field gun on a split trail, 4.6 m long: 0 light gun-howitzer with a tall shield, 1 low anti-tank gun; each has its destroyed state.
-- <out folder> look|bake      bake also exports, `join` only that"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from wk import *  # noqa: F403,E402


def tyre(r, w, rim, n=30):
    if Q.low:
        return lathe([(-w / 2, 0), (-w / 2, r * 0.90), (-w * 0.25, r), (w * 0.25, r), (w / 2, r * 0.90), (w / 2, rim), (w * 0.22, rim * 0.9), (w * 0.22, rim * 0.35), (w * 0.55, rim * 0.28), (w * 0.55, 0)], 14, wave=lambda i: 1)
    out = lathe([(-w * 0.42, rim * 0.9), (-w / 2, rim * 1.1), (-w / 2, r * 0.88), (-w * 0.40, r * 0.965), (-w * 0.26, r), (w * 0.26, r), (w * 0.40, r * 0.965), (w / 2, r * 0.88), (w / 2, rim * 1.1), (w * 0.42, rim * 0.9), (-w * 0.42, rim * 0.9)], n)
    for i in range(n):
        for s in (-1, 1):
            out = out + box(r * 0.985, 0, s * w * 0.26, 0.030, r * 0.135, w * 0.42, 0.8).at(R('Z', (i + (s > 0) * 0.5) * 360 / n), T(0, 0, 0), R('X', s * 16))
    return out


def hubcap(rim, w, holes=8):
    if Q.low:
        return Geo([(0, 0, -9)] * 0, [])
    out = lathe([(-w * 0.40, 0), (-w * 0.40, rim * 0.93), (w * 0.44, rim * 0.99), (w * 0.44, rim * 0.90), (w * 0.18, rim * 0.84), (w * 0.10, rim * 0.60), (w * 0.24, rim * 0.42), (w * 0.42, rim * 0.36), (w * 0.52, rim * 0.26), (w * 0.56, rim * 0.10), (w * 0.56, 0)], 36)
    return out + bolts([(math.cos(i / 6 * TAU) * rim * 0.45, math.sin(i / 6 * TAU) * rim * 0.45, w * 0.21) for i in range(6)], (0, 0, 1), 0.016, 0.016)


def leg(l, seed, kink=0.0, fold=14):
    """Box trail with its spade; origin at the hinge, running to -X."""
    n = 2 if Q.low else 10
    p = [Vector((-l * i / n, 0, 0)) for i in range(n + 1)]
    v = []
    for q in p:
        t = -q.x / l
        w, h = 0.062 - 0.012 * t, 0.085 - 0.022 * t
        off = kink * max(0, t - 0.4) ** 1.5
        v += [(q.x, a * w + off, b * h + off * 0.7) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    f = [(i * 4 + 4 + j, i * 4 + j, i * 4 + (j + 1) % 4, i * 4 + 4 + (j + 1) % 4) for i in range(n) for j in range(4)] + [(0, 1, 2, 3), (n * 4 + 3, n * 4 + 2, n * 4 + 1, n * 4)]
    out = Geo(v, f)
    off = kink * 0.6 ** 1.5
    end = T(-l, off, off * 0.7)
    out = out + (plate([(0, -0.20, -0.30), (0, 0.20, -0.30), (0, 0.17, 0.10), (0, -0.17, 0.10)], 0.022, seed=seed, step=0.2) + box(0.02, 0, 0.02, 0.14, 0.03, 0.20) + pipe([(0.12, -0.10, 0.10), (0.12, -0.10, 0.20), (0.12, 0.10, 0.20), (0.12, 0.10, 0.10)], 0.014, 6)).at(end, R('Y', -fold))
    out = out + pipe([(-l * 0.55, 0.07, 0.04), (-l * 0.55, 0.13, 0.06), (-l * 0.75, 0.13, 0.06), (-l * 0.75, 0.07, 0.04)], 0.013, 6)
    return out if Q.low else out + bolts([(-l * t, s * 0.062, 0.03) for t in (0.1, 0.2, 0.3) for s in (-1, 1)], (0, 1, 0), 0.013)


def tube(l, r0, r1, brake, seed=0):
    prof = [(-0.42, 0), (-0.42, r0 * 1.25), (0.05, r0 * 1.25), (0.07, r0), (l * 0.45, r0 * 0.80), (l * 0.46, r0 * 0.76), (l - 0.02, r1), (l - 0.02, r1 * 1.22), (l + 0.05, r1 * 1.22), (l + 0.05, r1 * 0.62), (l - 0.12, r1 * 0.60), (l - 0.12, 0)]
    if brake:
        prof = prof[:6] + [(l - 0.34, r1), (l - 0.33, r1 * 1.75), (l - 0.20, r1 * 1.75), (l - 0.19, r1 * 1.05), (l - 0.13, r1 * 1.05), (l - 0.12, r1 * 1.75), (l, r1 * 1.75), (l, r1 * 0.72), (l - 0.1, r1 * 0.70), (l - 0.1, 0)]
    return lathe(prof, 26).at(R('Y', 90))


def cradle(l, r):
    out = box(l * 0.36 - 0.1, 0, -0.13, l * 0.95, 0.15, 0.10, 0.9) + pipe([(-0.05, 0, 0.155), (l * 0.66, 0, 0.155)], r, 12) + box(-0.34, 0, 0, 0.34, 0.22, 0.27, 0.95)
    out = out + box(-0.43, 0.02, 0.02, 0.10, 0.10, 0.16) + pipe([(-0.36, -0.11, 0.05), (-0.42, -0.24, 0.12)], 0.013, 6)
    if not Q.low:
        out = out + lathe([(0, r * 1.18), (0.05, r * 1.18)], 16).at(T(l * 0.6, 0, 0.155), R('Y', 90)) + lathe([(0, r * 1.18), (0.05, r * 1.18)], 16).at(T(0.15, 0, 0.155), R('Y', 90)) + bolts(row((-0.25, -0.06, -0.075), (l * 0.75, -0.06, -0.075), 14), (0, -1, 0.3), 0.011)
    return out


def handwheel(r):
    if Q.low:
        return lathe([(-0.01, 0), (-0.01, r), (0.01, r), (0.01, 0)], 8, wave=lambda i: 1)
    out = lathe([(-0.012, r - 0.012), (0, r), (0.012, r - 0.012), (0, r - 0.022), (-0.012, r - 0.012)], 22)
    return out + total([pipe([(0, 0, 0), (r * math.cos(a), r * math.sin(a), 0)], 0.009, 5) for a in (0.3, 0.3 + TAU / 3, 0.3 + 2 * TAU / 3)]) + pipe([(r * 0.95, 0, 0), (r * 0.95, 0, 0.07)], 0.012, 6)


def shield(kind, dead):
    """Two plates with the notch for the gun; bent, holed and torn when `dead`."""
    out = Geo()
    for s in (-1, 1):
        if kind == 0:
            q = [(0.08, 0.38), (0.50, 0.40), (0.50, 0.89), (0.84, 0.94), (0.82, 1.12), (0.72, 1.42), (0.02, 1.48), (0.02, 1.20), (0.17, 1.10), (0.17, 0.62), (0.08, 0.56)]
            low = [(0.08, 0.14), (0.46, 0.14), (0.50, 0.39), (0.08, 0.37)]
        else:
            q = [(0.09, 0.30), (0.51, 0.32), (0.51, 0.79), (0.86, 0.83), (0.80, 0.90), (0.62, 0.98), (0.02, 1.02), (0.02, 0.92), (0.16, 0.85), (0.16, 0.46), (0.09, 0.42)]
            low = [(0.09, 0.09), (0.47, 0.09), (0.51, 0.31), (0.09, 0.29)]
        for pts, sd, t in ((q, 1, 0.007), (low, 2, 0.007)):
            pts = [(s * y, z) for y, z in pts][::s]
            holes = [star(s * (0.60 if kind == 0 else 0.34), 1.14 if kind == 0 else 0.56, 0.11, 7 + s, 13, 0.10, 0.3)] if dead and sd == 1 else []
            if sd == 1 and s > 0:
                holes = holes + [[(0.28, 1.02), (0.42, 1.02), (0.42, 1.12), (0.28, 1.12)] if kind == 0 else [(0.28, 0.72), (0.40, 0.72), (0.40, 0.80), (0.28, 0.80)]]
            g = sheet(pts, t, holes, step=0.11, torn={1: 0.10} if dead and s < 0 else {}, seed=sd + s)
            amp = 0.0 if not dead else 0.24 if s < 0 else 0.10
            g = g.map(lambda p, s=s, amp=amp: p + np.c_[np.zeros((len(p), 2)), -amp * smooth(0.25, 0.9, s * p[:, 0]) * smooth(0.2, 1.1, p[:, 1]) + 0.004 * fbm(p, 0.5, 3) + (0.03 * fbm(p, 0.4, 9) if dead else 0)])
            lean = 14 if kind == 0 else 24
            out = out + g.at(T(0.55, 0, 0.12), R('Y', -lean), R('Z', 90), R('X', 90))
    if not Q.low:
        out = out + total([bolts([(0.0, 0.0, 0.0)], (1, 0, 0), 0.012).at(T(0.565 - math.tan(math.radians(14 if kind == 0 else 24)) * (z - 0.12), y, z)) for y in (-0.45, -0.3, 0.3, 0.45) for z in ((0.62, 0.95, 1.30) if kind == 0 else (0.42, 0.70))])
    return out


def shells(n, seed):
    g, out = rng(seed), Geo()
    for i in range(n):
        c = lathe([(0, 0), (0, 0.052), (0.02, 0.052), (0.03, 0.046), (0.44, 0.043), (0.44, 0.036), (0.05, 0.036), (0.05, 0)], 14)
        out = out + c.at(T(-1.0 - g.uniform(0, 0.9), g.uniform(-0.30, 0.30), 0.045 + 0.05 * (i % 3 == 2)), R('Z', g.uniform(0, 360)), R('Y', 90))
    return out


def gun(kind):
    r, colour = (0.46, (0.088, 0.083, 0.050)) if kind == 0 else (0.40, (0.082, 0.094, 0.066))
    track, high, l = 0.62, 0.86 if kind == 0 else 0.68, 1.95 if kind == 0 else 1.90
    axle = pipe([(0, -0.66, 0), (0, 0.66, 0)], 0.045, 10) + box(0, 0, 0.02, 0.24, 0.62, 0.16, 0.9) + box(0.02, 0, 0.17, 0.22, 0.34, 0.20, 0.85) + total([box(-0.10, s * 0.24, 0.02, 0.16, 0.13, 0.20) for s in (-1, 1)])
    A = T(0.42, 0, r)
    lay = A @ T(-0.02, 0, high - r) @ R('Y', -2.5 if kind == 0 else -0.5)
    spread = 15 if kind == 0 else 17
    legs = [A @ T(-0.14, s * 0.24, 0.0) @ R('Z', -s * spread) @ R('Y', -math.degrees(math.atan((r - 0.12) / 2.35))) for s in (1, -1)]
    trunnion = total([sheet([(-0.20, 0), (0.16, 0), (0.08, high - r + 0.03), (-0.08, high - r + 0.03)], 0.018, step=0.2).at(T(0, s * 0.105, 0.06), R('X', 90)) for s in (-1, 1)])
    wheels = [A @ T(0, s * track, 0) @ R('X', -90 * s) for s in (1, -1)]
    seat = box(0, 0, 0, 0.28, 0.24, 0.02) + pipe([(0, 0, 0), (0.06, 0.02, -0.18), (0.20, 0.05, -0.26)], 0.014, 6)
    paint = lambda c, n, **o: (lambda: painted(c, n, **o))
    mats = {'paint': paint(colour, 'paint', wear=0.45, low=0.55), 'iron': paint((0.045, 0.043, 0.040), 'iron', wear=0.9, low=0.3), 'rubber': paint((0.030, 0.028, 0.026), 'rubber', wear=0.0, low=0.5), 'brass': paint((0.30, 0.19, 0.075), 'brass', wear=0.1, low=0.02)}
    parts = [
        Part('axle', axle, (90, 30, 6), A, mat='paint', dens=0.8), Part('trun', trunnion, (40, 12, 0), A, mat='paint', dens=0.8), Part('tube', tube(l, 0.072 if kind == 0 else 0.066, 0.052 if kind == 0 else 0.046, kind == 1), (300, 84, 20), lay, mat='paint', dens=1.2),
        Part('cradle', cradle(l, 0.050 if kind == 0 else 0.040), (150, 44, 10), lay, mat='paint', dens=1.0), Part('leg', leg(2.42, 3), (130, 40, 10), legs, mat='paint', dens=1.0),
        Part('shield', shield(kind, False), (260, 84, 20), T(0.12, 0, 0), mat='paint', dens=1.15), Part('tyre', tyre(r, 0.17 if kind == 0 else 0.15, r * 0.62), (400, 84, 24), wheels, high=hubcap(r * 0.62, 0.17), mat='rubber', dens=1.0),
        Part('hand', handwheel(0.12), (60, 0, 0), [lay @ T(-0.12, 0.27, -0.10) @ R('X', -90) @ R('Y', 12), lay @ T(-0.26, 0.30, 0.02) @ R('X', -90)], mat='iron', dens=0.8),
        Part('sight', box(-0.05, 0.19, 0.17, 0.08, 0.07, 0.20) + pipe([(-0.05, 0.19, 0.27), (-0.05, 0.19, 0.36), (0.02, 0.19, 0.38)], 0.02, 7) + pipe([(-0.05, 0.10, 0.05), (-0.05, 0.19, 0.10)], 0.02, 6), (50, 0, 0), lay, mat='iron', dens=1.0),
        Part('seat', seat, (40, 8, 0), [A @ T(-0.62, s * 0.34, 0.12) for s in (1, -1)], mat='paint', dens=0.7),
    ]
    w = Wreck(f'v{kind}', parts, (), ash=0.0, seed=41 + kind, mats=mats, cage=0.035)
    w.kind = kind
    return w


def dead(kind):
    """The same gun after a hit, or after a tank went over it: carriage broken, tube on the ground, shield flat, both wheels off, burnt. About 0.36 m high, as REMAINS in src/world says."""
    w = gun(kind)
    lean = 14 if kind == 0 else 24
    H = T(0.30, 0, 0.14) @ R('Z', 9) @ R('Y', -76)
    lay = T(0.16, -0.08, 0.20) @ R('Z', 13) @ R('Y', 1.5) @ R('X', 82)
    spots = {
        'axle': H, 'trun': H, 'tube': lay, 'cradle': lay, 'leg': [T(0.12, 0.26, 0.10) @ R('Z', -33) @ R('Y', -1), T(0.10, -0.22, 0.09) @ R('Z', 6) @ R('X', 24)],
        'shield': T(0.72, 0.20, 0.04) @ R('Z', -11) @ R('Y', 86 + lean) @ T(-0.55, 0, -0.12), 'tyre': [T(0.62, -1.10, 0.10) @ R('X', 5) @ R('Y', -4), T(-0.35, 1.12, 0.10) @ R('X', 183) @ R('Y', 6)],
        'hand': [T(-0.55, -0.72, 0.03) @ R('X', 8)], 'seat': [T(-1.0, 0.25, 0.06) @ R('X', 172) @ R('Z', 40)],
    }
    parts = []
    for p in w.parts:
        if p.name in spots:
            geo = shield(kind, True) if p.name == 'shield' else leg(2.42, 3, 0.35, 78) if p.name == 'leg' else p.geo
            parts.append(Part(p.name, geo, p.tris, spots[p.name], high=p.extra, dens=p.dens, mat='paint' if p.name == 'shield' else None, soot=0.5 if p.name == 'tyre' else 0.0))
    parts += [Part('case', shells(5, 7), (170, 40, 0), mat='brass', dens=0.9, soot=0.1), Part('bits', total([sheet(star(0, 0, 0.17, 90 + i, 9, 0.11, 0.4), 0.008, step=0.1, seed=90 + i).at(T(x, y, 0.03), R('Z', i * 67), R('X', 8)) for i, (x, y) in enumerate([(1.1, -0.75), (0.2, -0.95), (-0.9, 0.95), (1.7, -0.5)])]), (50, 12, 0), dens=0.7)]
    vents = [(0.35, -0.1, 0.25, 0.65, 0.9, 1.0), (0.62, -1.10, 0.1, 0.5, 0.5, 0.8), (-0.35, 1.12, 0.1, 0.45, 0.8, 0.9)]
    return Wreck(f'v{kind}x', parts, vents, ash=0.45, seed=51 + kind, mats=w.mats, cage=0.035)


def main():
    out, what = Path(k.argv()[0]), k.argv()[1:]
    k.reset()
    if what[0] != 'join':
        ws = [make(lambda f=f, i=i: f(i)) for i in (0, 1) for f in (gun, dead)]
        if what[0] == 'look':
            for w in ws:
                for o in draft(w, out / f'draft_{w.name}', views=((38, 13), (160, 24)), samples=24):
                    bpy.data.objects.remove(o)
            return
        levels = finish(ws, out, 'all')
        save(out)
        show(levels, out)
        k.reset()
    deliver(out, ['all'], 'fieldgun', 800)


main()
