"""Transport aircraft that came down in the desert: 0 fuselage (15.2 m), 1 wing with its engine, 2 tail.
-- <out folder> <variant> look      or      -- <out folder> bake      bake also exports, `join` only that"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from flat import *  # noqa: F403,E402

SIZES = [[7.6, 1.7, 1.7], [6.84, 0.85, 1.7], [4.56, 2.55, 1.7]]


def alu():
    """Old aluminium: panel joints and rivets, dull and scoured by sand, faded paint in patches, soot from the mask."""
    N = Nodes('alu')
    p, q = N.n('Attribute', 1, {'attribute_name': 'p0'}), N.n('Attribute', 1, {'attribute_name': 'loc'})
    soot, ash = (N.n('SeparateColor', i, Color=N.n('Attribute', 0, {'attribute_name': 'mask'})) for i in (0, 1))
    fine, mid, big = N.noise(p, 21, 0.7), N.noise(p, 3.1, 0.6), N.noise(p, 0.8, 0.6)
    pan = N.n('SeparateColor', Color=N.sheet(panels(), q, (1 / 2.4, 1 / 1.6, 1)))
    rivet = N.n('SeparateColor', 1, Color=N.sheet(panels(), q, (1 / 2.4, 1 / 1.6, 1)))
    tone = N.n('SeparateColor', 2, Color=N.sheet(panels(), q, (1 / 2.4, 1 / 1.6, 1)))
    base = N.mix((0.30, 0.30, 0.295, 1), (0.47, 0.465, 0.45, 1), N.math('ADD', N.math('MULTIPLY', tone, 0.6), N.math('MULTIPLY', N.step(mid, 0.4, 0.62), 0.4)))
    paint = N.step(N.math('ADD', N.math('MULTIPLY', big, 0.7), N.math('ADD', N.math('MULTIPLY', mid, 0.25), N.math('MULTIPLY', fine, 0.12))), 0.495, 0.545)
    base = N.mix(base, N.mix((0.24, 0.215, 0.145, 1), (0.36, 0.32, 0.23, 1), N.step(mid, 0.4, 0.6)), N.math('MULTIPLY', paint, 0.9))
    run = N.step(N.noise(N.n('Mapping', Vector=p, Scale=(8.0, 8.0, 0.7)), 1.0, 0.62), 0.53, 0.70)
    base = N.mix(base, (0.15, 0.115, 0.08, 1), N.math('MULTIPLY', run, 0.5))
    base = N.mix(base, (0.055, 0.050, 0.043, 1), N.math('MULTIPLY', pan, 0.8))
    base = N.mix(base, (0.12, 0.105, 0.085, 1), N.math('MULTIPLY', rivet, 0.55))
    up = N.n('SeparateXYZ', 2, Vector=N.n('NewGeometry', 1))
    z = N.n('SeparateXYZ', 2, Vector=p)
    sand = N.math('ADD', N.math('MULTIPLY', N.step(up, 0.35, 0.98), 0.45), N.step(z, 0.75, 0.0, 0, 0.85))
    sand = N.math('MULTIPLY', sand, N.step(N.math('ADD', N.math('MULTIPLY', mid, 0.6), N.math('MULTIPLY', fine, 0.4)), 0.38, 0.62))
    base = N.mix(base, N.mix((0.42, 0.30, 0.185, 1), (0.52, 0.39, 0.25, 1), fine), sand)
    lick = N.noise(N.n('Mapping', Vector=p, Scale=(4.5, 4.5, 1.0)), 1.0, 0.7)
    s = N.step(N.math('ADD', soot, N.math('ADD', N.math('MULTIPLY', N.math('SUBTRACT', lick, 0.5), 0.7), N.math('MULTIPLY', N.math('SUBTRACT', fine, 0.5), 0.3))), 0.22, 0.66)
    base = N.mix(base, N.mix((0.014, 0.013, 0.012, 1), (0.050, 0.043, 0.036, 1), N.step(fine, 0.45, 0.68)), N.math('MULTIPLY', s, 0.94))
    ao = N.n('AmbientOcclusion', 1, {'samples': 8}, Distance=0.16)
    base = N.mix(base, (0.022, 0.018, 0.014, 1), N.step(ao, 0.75, 0.25, 0, 0.7))
    bare = N.math('MULTIPLY', N.math('SUBTRACT', 1.0, paint), N.math('MULTIPLY', N.math('SUBTRACT', 1.0, s), N.math('SUBTRACT', 1.0, sand)))
    rough = N.math('ADD', N.math('ADD', 0.50, N.math('MULTIPLY', fine, 0.2)), N.math('SUBTRACT', 0.22, N.math('MULTIPLY', bare, 0.24)), True)
    h = N.math('SUBTRACT', N.math('ADD', N.math('MULTIPLY', fine, 0.12), N.math('MULTIPLY', rivet, 0.35)), N.math('MULTIPLY', pan, 0.6))
    return N.end(base, rough, N.math('MULTIPLY', bare, 0.55), N.n('Bump', Strength=0.5, Distance=0.006, Height=h, Normal=N.n('Bevel', props={'samples': 6}, Radius=0.008)))


_panels = []


def panels():
    """Tile of 2.4 x 1.6 m: red = joints between sheets, green = rivets, blue = tone of each sheet."""
    if not _panels:
        n = 1024
        y, x = np.mgrid[0:n, 0:n] / n
        x, y, g = x * 2.4, y * 1.6, rng(4)
        joint, dot, tone = np.zeros((n, n)), np.zeros((n, n)), np.zeros((n, n))
        rows = [0.0, 0.4, 0.8, 1.2]
        for j, y0 in enumerate(rows):
            band = (y >= y0) & (y < y0 + 0.4)
            joint = np.maximum(joint, smooth(0.007, 0.002, np.abs(y - y0)))
            cuts = [0.0 + 0.4 * (j % 2), 1.2 + 0.4 * (j % 2)]
            for c in cuts:
                d = np.abs((x - c + 1.2) % 2.4 - 1.2)
                joint = np.maximum(joint, smooth(0.007, 0.002, d) * band)
                for off in (-0.022, 0.022):
                    dot = np.maximum(dot, smooth(0.0060, 0.0030, np.hypot((x - c - off + 1.2) % 2.4 - 1.2, (y + 0.016) % 0.032 - 0.016)) * band)
                tone = np.where(band & (((x - c) % 2.4) < 1.2), g.uniform(0, 1), tone)
            for off in (-0.022, 0.022, 0.2):
                dot = np.maximum(dot, smooth(0.0060, 0.0030, np.hypot((x + 0.016) % 0.032 - 0.016, y - y0 - off)))
        _panels.append(image('panels', np.dstack([joint, dot, tone]), True))
    return _panels[0]


def body(x):
    """Fuselage of a twin-engined transport: (half width, foot, top) at x from the nose."""
    s = [0, 0.25, 0.8, 1.6, 2.6, 4.0, 11.0, 13.5, 16.5, 19.0]
    return (np.interp(x, s, [0.10, 0.48, 0.83, 1.08, 1.22, 1.27, 1.27, 1.08, 0.62, 0.12]), np.interp(x, s, [1.02, 0.66, 0.36, 0.16, 0.04, 0.0, 0.0, 0.26, 0.86, 1.42]), np.interp(x, s, [1.25, 1.62, 1.92, 2.32, 2.58, 2.62, 2.62, 2.50, 2.24, 1.80]))


def wrap(nose, dirn=-1, x_at=None, crumple=None):
    """Turns a flat sheet (u = metres from the nose, v = metres round the body from the keel) into the skin of the fuselage; w stays the depth."""
    def fn(p):
        w, z0, z1 = body(p[:, 0])
        a = p[:, 1] / 8.1 * TAU - math.pi / 2
        c, s = np.cos(a), np.sin(a)
        r = np.c_[np.sign(c) * np.abs(c) ** 0.92, np.sign(s) * np.abs(s) ** 0.92]
        out = np.c_[nose + dirn * p[:, 0], r[:, 0] * (w + p[:, 2]), (z0 + z1) / 2 + r[:, 1] * ((z1 - z0) / 2 + p[:, 2])]
        return crumple(out, p) if crumple else out
    return fn


def rounded(u, v, w, h, r=0.09, n=3):
    out = []
    for cx, cy, a0 in ((u + w / 2 - r, v + h / 2 - r, 0), (u - w / 2 + r, v + h / 2 - r, 90), (u - w / 2 + r, v - h / 2 + r, 180), (u + w / 2 - r, v - h / 2 + r, 270)):
        out += [(cx + r * math.cos(math.radians(a0 + 90 * i / n)), cy + r * math.sin(math.radians(a0 + 90 * i / n))) for i in range(n + 1)] if not Q.low else [(cx + r * 0.7 * math.cos(math.radians(a0 + 45)), cy + r * 0.7 * math.sin(math.radians(a0 + 45)))]
    return out


def ring(x, t, nose, crumple, a0=0.0, a1=8.1):
    """Frame of the fuselage, a flat hoop inside the skin."""
    n = 14 if Q.low else 48
    v = np.linspace(a0, a1, n + 1)
    pts = np.array([(x + dx, q, w) for q in v for dx, w in ((-0.02, -0.02), (0.02, -0.02), (0.02, -0.02 - t), (-0.02, -0.02 - t))])
    f = [(i * 4 + j, i * 4 + 4 + j, i * 4 + 4 + (j + 1) % 4, i * 4 + (j + 1) % 4) for i in range(n) for j in range(4)]
    return Geo(pts, f).map(wrap(nose, crumple=crumple))


def fuselage():
    nose = 7.45
    sink = lambda out, p: np.c_[out[:, 0], out[:, 1] * (1 + 0.10 * np.exp(-((out[:, 2]) / 0.7) ** 2)) + 0.05 * fbm(out, 1.6, 4), np.maximum(out[:, 2] * (1 - 0.05 * smooth(3, 9, p[:, 0])) - 0.34 - 0.18 * np.exp(-((p[:, 0] - 5.2) / 1.6) ** 2) * smooth(1.6, 2.6, out[:, 2]) + 0.03 * fbm(out, 0.9, 7), -0.12)]
    half = 8.1 / 2
    side_v = lambda z, s: half / 2 * (1 if s > 0 else 3) + s * z
    holes = []
    for s in (1, -1):
        holes += [rounded(5.0 + i * 1.05, side_v(0.34, s), 0.42, 0.34) for i in range(7) if not (s > 0 and i in (4, 5))]
        holes.append([(1.75, side_v(0.72, s)), (2.45, side_v(0.60, s)), (2.55, side_v(1.02, s)), (2.05, side_v(1.10, s))] if s > 0 else [(1.75, side_v(0.72, s)), (2.05, side_v(1.10, s)), (2.55, side_v(1.02, s)), (2.45, side_v(0.60, s))])
    holes.append(rounded(9.75, side_v(-0.10, 1), 1.45, 1.55, 0.12))
    holes += [star(6.7, half + 0.3, 1.25, 5, 22, 0.75, 0.30), star(11.9, half - 0.5, 0.75, 8, 16, 0.6, 0.35), star(3.6, side_v(-0.2, -1), 0.42, 9, 14, 0.32, 0.35), star(8.3, side_v(-0.55, -1), 0.6, 12, 16, 0.40, 0.4)]
    skin = sheet([(0.02, 0), (14.9, 0), (14.9, 8.1), (0.02, 8.1)], 0.012, holes, step=0.15, torn={1: 0.55}, seed=3).map(wrap(nose, crumple=sink))
    ribs = total([ring(x, 0.07, nose, sink) for x in (list(np.arange(3.2, 15.0, 0.62)) if not Q.low else [5.7, 6.3, 6.95, 7.6, 9.2, 10.5, 11.7, 12.3, 14.2, 14.85])])
    strings = total([box(0, 0, 0, 1, 1, 1).map(lambda p, v=v: np.c_[np.where(p[:, 0] > 0, 8.2, 5.3), v + p[:, 1] * 0.03, -0.04 + p[:, 2] * 0.05]).map(wrap(nose, crumple=sink)) for v in np.linspace(3.5, 5.0, 5)])
    floor = plate([(nose - 14.6, -1.05, 0.42), (nose - 3.0, -1.05, 0.42), (nose - 3.0, 1.05, 0.42), (nose - 14.6, 1.05, 0.42)], 0.03, step=0.4, torn={3: 0.3}, seed=6, dent=0.03)
    bulk = plate([(nose - 3.05, -1.0, 0.42), (nose - 3.05, 1.0, 0.42), (nose - 3.05, 0.75, 2.05), (nose - 3.05, -0.75, 2.05)], 0.02, holes=[[(0.72, 0.0 + 0.02), (1.28, 0.02), (1.28, 1.45), (0.72, 1.45)]], step=0.3)
    seats = total([box(nose - 2.5, y, 0.66, 0.42, 0.42, 0.10) + box(nose - 2.72, y, 1.0, 0.08, 0.42, 0.62) for y in (-0.45, 0.45)] + [box(nose - 1.75, 0, 0.92, 0.22, 1.5, 0.42)] + [box(nose - 6.6 - i * 0.9, s * 0.86, 0.66, 0.42, 0.40, 0.08) + box(nose - 6.78 - i * 0.9, s * 0.86, 0.95, 0.06, 0.40, 0.55) for i, s in ((0, 1), (1, 1), (1, -1), (3, -1), (4, 1), (5, -1))])
    stub = Geo()
    for s, l, sd in ((1, 1.15, 21), (-1, 0.55, 22)):
        stub = stub + airfoil(3.9, l, 0.62, 0.92, sd, torn=0.35).at(T(nose - 4.7, s * 1.12, 0.16), S(1, s, 1), R('X', 5))
        stub = stub + box(nose - 5.6, s * (1.1 + l * 0.65), 0.16, 0.10, l * 1.3, 0.34) + box(nose - 7.1, s * (1.1 + l * 0.6), 0.14, 0.08, l * 1.2, 0.24)
    door = sheet(rounded(0, 0, 0.72, 1.5, 0.10), 0.03, [rounded(0, 0.32, 0.34, 0.30)], step=0.2, seed=9).at(T(nose - 10.7, 1.52, 0.10), R('Z', 24), R('X', 12))
    aerial = pipe([(nose - 4.2, 0, 2.2), (nose - 4.35, 0.03, 2.62)], [0.03, 0.015], 6)
    scraps = total([sheet(star(0, 0, 0.42 + 0.1 * (i % 3), 40 + i, 11, 0.28, 0.4), 0.010, step=0.18, seed=i).map(lambda p, b=(i % 3 - 1) * 0.5: np.c_[p[:, :2], p[:, 2] + b * p[:, 0] ** 2]).at(T(x, y, 0.07), R('Z', i * 67), R('X', 9 - i * 3 % 18)) for i, (x, y) in enumerate([(-7.0, 1.2), (-6.4, -1.35), (-3.0, 1.55), (0.6, -1.55), (4.9, 1.45), (6.9, -0.9)])])
    parts = [
        Part('skin', skin, (2350, 620, 118), mat='alu', flat=0), Part('ribs', ribs, (820, 120, 0), mat='alu', dens=0.35, soot=0.15, flat=0), Part('strings', strings, (60, 0, 0), mat='alu', dens=0.35, soot=0.4),
        Part('floor', floor, (70, 20, 4), mat='alu', dens=0.35, soot=0.35), Part('bulk', bulk, (24, 12, 0), mat='alu', dens=0.4, soot=0.2), Part('seats', seats, (200, 0, 0), mat='alu', dens=0.35, soot=0.55),
        Part('stub', stub, (560, 160, 30), mat='alu', dens=0.9), Part('door', door, (40, 10, 0), mat='alu', dens=0.8), Part('aerial', aerial, (16, 0, 0), mat='alu', dens=0.8), Part('scraps', scraps, (110, 24, 0), mat='alu', dens=0.7),
    ]
    vents = [(0.75, 0.2, 2.1, 1.25, 1.2, 1.0), (-4.4, -0.4, 2.0, 0.7, 0.9, 0.8), (-7.4, 0, 1.3, 1.2, 1.4, 0.9), (-2.3, 1.2, 1.7, 0.7, 0.8, 0.7), (-0.8, -1.2, 1.3, 0.6, 1.0, 0.8)]
    return Wreck('v0', parts, vents, ash=0.1, seed=5, mats={'alu': alu}, cage=0.07)


def airfoil(chord, span, t0, t1, seed, torn=0.3, taper=1.0, holes=(), thick=0.010):
    """Wing skin from its root at y = 0 outward, leading edge towards +X, open at both ends. t0, t1 = share of the span where rags may start."""
    per = chord * 2.06

    def fn(p):
        c = (p[:, 0] / per) * 2 - 1
        up = c < 0
        q = np.abs(c)
        s = np.clip(p[:, 1] / span, 0, 1)
        ch = chord * (1 - (1 - taper) * s)
        x = 1 - (1 - q) ** 1.0
        th = 0.60 * (0.2969 * np.sqrt(np.clip(x, 0, 1)) - 0.126 * x - 0.3516 * x ** 2 + 0.2843 * x ** 3 - 0.1036 * x ** 4)
        z = np.where(up, th * 1.25, -th * 0.7) * ch + np.where(up, p[:, 2], -p[:, 2])
        return np.c_[(0.35 - x) * ch, p[:, 1], z]
    g = sheet([(0, 0), (per, 0), (per, span), (0, span)], thick, holes, step=0.15, torn={2: torn} if torn else {}, seed=seed).map(fn)
    return Geo(g.v, [f[::-1] for f in g.f], g.s, g.q)


def wing():
    chord, span = 3.0, 13.0
    place = T(6.55, 0.15, 0.16) @ R('Z', 90) @ R('Y', 4)
    per = chord * 2.06
    bend = lambda p: np.c_[p[:, 0], p[:, 1] + 0.03 * fbm(p, 1.4, 6), np.maximum(p[:, 2] + 0.38 * smooth(1.5, -6.6, p[:, 0]) ** 1.6 + 0.05 * fbm(p, 1.0, 8), -0.06)]
    holes = [star(per * 0.27, 6.2, 0.62, 5, 16, 0.85, 0.35), star(per * 0.18, 10.1, 0.28, 6, 12, 0.35, 0.35), rounded(per * 0.30, 1.9, 0.5, 0.42), star(per * 0.36, 3.3, 0.32, 7, 12, 0.24, 0.4)]
    skin = airfoil(chord, span, 0, 0, 3, torn=0, taper=0.42, holes=holes)
    skin = skin.at(place).map(bend)
    prof = [(0.93, 0.02), (0.80, 0.12), (0.45, 0.20), (0.0, 0.17), (-0.6, 0.11), (-1.5, 0.03), (-1.5, -0.02), (-0.6, -0.07), (0.0, -0.10), (0.45, -0.115), (0.80, -0.075), (0.93, -0.02)]
    ribs = Geo()
    for y in ([0.03, 5.6, 6.2, 6.8] if Q.low else [0.03, 0.7, 5.3, 5.65, 6.0, 6.35, 6.7, 7.05, 9.9, 10.3]):
        c = 1 - 0.58 * y / span
        ribs = ribs + sheet([(x * chord / 3 * c, z * chord / 1.2 * c) for x, z in prof[::-1]], 0.02, [[(0.42 * c + 0.13 * c * math.cos(a), 0.12 * c + 0.11 * c * math.sin(a)) for a in np.linspace(0, TAU, 9)[:-1]]] if not Q.low else [], step=0.3).at(place, T(0, y, 0), R('X', 90)).map(bend)
    spar = total([box(x, 3.4, 0.09, 0.05, 7.6, 0.30 - 0.1 * i).at(place).map(bend) for i, x in enumerate((0.55, -0.45))]) + pipe([place @ Vector((0.55, -0.42, 0.10)), place @ Vector((0.55, 0.3, 0.12))], 0.06, 8) + pipe([place @ Vector((-0.45, -0.25, 0.02)), place @ Vector((-0.45, 0.3, 0.06))], 0.05, 8)
    cowl = lathe([(-0.05, 0.60), (0.02, 0.66), (0.12, 0.69), (0.55, 0.70), (0.95, 0.66), (0.95, 0.63), (0.12, 0.65), (0.03, 0.62), (-0.05, 0.60)], 36)
    cowl = cowl.map(lambda p: np.c_[p[:, 0] * (1 + 0.05 * noise(p, 0.6, 3)), p[:, 1] * (1 - 0.18 * smooth(0.1, 0.7, p[:, 1])), p[:, 2]])
    nac = lathe([(-0.95, 0.60), (-0.1, 0.62), (0.7, 0.60), (1.4, 0.46), (2.1, 0.16), (2.1, 0)], 30).map(lambda p: p * (1, 1, 1) + 0.02 * np.c_[noise(p, 0.5, 1), noise(p, 0.5, 2), np.zeros(len(p))])
    core = lathe([(-0.02, 0.0), (-0.02, 0.16), (0.10, 0.24), (0.34, 0.26), (0.42, 0.42), (0.48, 0.42), (0.48, 0)], 20)
    cyl = Geo()
    if not Q.low:
        for i in range(14):
            row_ = i % 2
            cyl = cyl + total([box(0.40, 0, 0.09 + row_ * 0.17 + j * 0.022, 0.25 - 0.03 * (j % 2), 0.17, 0.011).at(R('Z', i * 360 / 14)) for j in range(6)])
            cyl = cyl + pipe([(math.cos(i / 14 * TAU + 0.1) * 0.24, math.sin(i / 14 * TAU + 0.1) * 0.24, 0.05), (math.cos(i / 14 * TAU + 0.1) * 0.52, math.sin(i / 14 * TAU + 0.1) * 0.52, 0.12)], 0.013, 5)
    else:
        cyl = lathe([(0.08, 0.20), (0.08, 0.52), (0.40, 0.52), (0.40, 0.20)], 14, wave=lambda i: 1 if i % 2 else 0.82)
    blade = lambda b: loft([(0.10, -0.05, 0.05, 0.05, 0.05), (0.45, -0.035, 0.035, 0.11, 0.11), (1.0, -0.022, 0.022, 0.135, 0.135), (1.45, -0.014, 0.014, 0.12, 0.12), (1.66, -0.006, 0.006, 0.05, 0.05)], 12, sq=0.2).map(lambda p: p + np.c_[-0.18 * abs(b) * smooth(0.5, 1.6, p[:, 0]), np.zeros(len(p)), b * smooth(0.45, 1.7, p[:, 0]) ** 1.5])
    prop = lathe([(-0.32, 0), (-0.30, 0.06), (-0.12, 0.13), (0.02, 0.13), (0.02, 0)], 14)
    for i, b in enumerate((0.75, 0.10, 0.62)):
        prop = prop + blade(b).at(T(0, 0, -0.08), R('Z', 100 + i * 120), R('X', 24))
    E = T(3.15, 0.55, 0.30) @ R('Z', 86) @ R('Y', -90) @ R('Z', 14)
    leg = pipe([(2.7, 0.2, -0.02), (2.55, 1.20, 0.18)], 0.055, 8) + pipe([(3.6, 0.2, -0.02), (3.4, 1.18, 0.16)], 0.055, 8)
    tyre = lathe([(-0.18, 0.22), (-0.20, 0.36), (-0.12, 0.49), (0.0, 0.52), (0.12, 0.49), (0.20, 0.36), (0.18, 0.22), (0.05, 0.18), (0.05, 0)], 26)
    flap = airfoil(0.72, 3.2, 0, 0, 14, torn=0, thick=0.008).at(T(0.6, -1.45, 0.06), R('Z', 82), R('Y', 6))
    scraps = total([sheet(star(0, 0, 0.36, 60 + i, 10, 0.24, 0.4), 0.010, step=0.18, seed=60 + i).at(T(x, y, 0.05), R('Z', i * 67), R('X', 7)) for i, (x, y) in enumerate([(6.3, -1.2), (5.0, 1.45), (0.4, 1.4), (-3.4, -1.0)])])
    parts = [
        Part('skin', skin, (1650, 460, 90), mat='alu', flat=0), Part('ribs', ribs, (420, 90, 0), mat='alu', dens=0.4, soot=0.2), Part('spar', spar, (56, 28, 4), mat='alu', dens=0.5, soot=0.2),
        Part('cowl', cowl, (300, 90, 24), E, mat='alu', dens=1.0), Part('nac', nac, (200, 70, 24), E @ T(0, 0, 0.95), mat='alu', dens=0.9), Part('core', core + cyl, (300, 50, 0), E, dens=0.9, soot=0.45),
        Part('prop', prop, (300, 90, 16), E @ T(0, 0, -0.10), mat='alu', dens=1.1), Part('leg', leg, (50, 16, 0), dens=0.7), Part('tyre', tyre, (150, 40, 8), T(3.0, 1.28, 0.24) @ R('Z', 10) @ R('X', 72), dens=0.9, soot=0.8),
        Part('flap', flap, (90, 24, 6), mat='alu', dens=0.8), Part('scraps', scraps, (60, 16, 0), mat='alu', dens=0.6),
    ]
    vents = [(3.0, -0.2, 0.5, 0.95, 1.0, 1.0), (0.3, 0.0, 0.5, 0.75, 0.8, 0.8), (6.5, 0.0, 0.3, 0.7, 0.8, 0.7)]
    return Wreck('v1', parts, vents, ash=0.1, seed=9, mats={'alu': alu}, cage=0.06)


def tail():
    nose = 15.0
    H = T(0, 0, -0.42) @ R('Y', -6.0) @ R('X', 5)
    sink = lambda out, p: np.c_[move(H, out)[:, :2], np.maximum(move(H, out)[:, 2] + 0.03 * fbm(out, 0.9, 7), -0.10)]
    half = 8.1 / 2
    holes = [star(13.0, half / 2 + 0.3, 0.42, 5, 14, 0.5, 0.35), star(14.9, half + 0.7, 0.5, 6, 14, 0.4, 0.4), rounded(12.3, half * 1.5 - 0.35, 0.40, 0.34)]
    skin = sheet([(11.0, 0), (18.9, 0), (18.9, 8.1), (11.0, 8.1)], 0.012, holes, step=0.15, torn={3: 0.55}, seed=13).map(wrap(nose, crumple=sink))
    skin = skin + lathe([(0.0, 0.17), (0.10, 0.12), (0.16, 0.0)], 14).at(T(nose - 18.88, 0, 1.60), R('Y', -90)).map(lambda p: sink(p, np.full((len(p), 3), 18.8)))
    ribs = total([ring(x, 0.07, nose, sink) for x in ([11.2, 11.8, 12.9, 14.6] if Q.low else np.arange(11.15, 17.5, 0.55))])
    fin_o = [(-0.95, 1.86), (1.55, 1.98), (0.55, 2.55), (-0.35, 4.55), (-0.85, 4.92), (-1.28, 4.85), (-1.22, 3.2)]
    lens = lambda m: (lambda p: m(np.c_[p[:, :2], p[:, 2] * (0.35 + 1.1 * np.clip(1 - ((p[:, 0] - 0.0) / 1.9) ** 2, 0, 1))]))
    up = lambda p: move(H @ T(-2.75, 0.07, 0), np.c_[p[:, 0], p[:, 2], p[:, 1]])
    fin = sheet(fin_o, 0.14, [star(-0.35, 3.35, 0.30, 9, 12, 0.42, 0.4)], step=0.14, seed=21).map(lens(up))
    fin = Geo(fin.v, [f[::-1] for f in fin.f], fin.s, fin.q)
    rud = Geo()
    rp = [(-0.08, 1.75), (-0.10, 4.62), (-0.62, 4.45), (-0.98, 3.5), (-0.92, 2.3), (-0.5, 1.70)]
    at_r = H @ T(-4.02, 0, 0) @ R('Z', 17)
    for i, z in enumerate(np.linspace(1.85, 4.45, 5 if Q.low else 9)):
        w = np.interp(z, [1.7, 2.3, 3.5, 4.45, 4.62], [0.5, 0.92, 0.98, 0.62, 0.1])
        rud = rud + box(-0.08 - w / 2, 0, z, w, 0.05, 0.022)
    rud = (rud + pipe([(-0.08, 0, 1.7), (-0.08, 0, 4.66)], 0.045, 7) + pipe([(x, 0, z) for x, z in curve2(rp[1:] + [rp[0]])], 0.022, 6)).at(at_r)
    rag = sheet([(-0.10, 1.8), (-0.10, 3.05), (-0.94, 2.85), (-0.9, 2.3), (-0.5, 1.75)], 0.03, step=0.12, torn={1: 0.22}, seed=23).map(lambda p: move(at_r, np.c_[p[:, 0], p[:, 2] + 0.015, p[:, 1]]))
    planes = Geo()
    for s, l, a, sd in ((1, 1.42, -9, 31), (-1, 1.38, 16, 33)):
        planes = planes + airfoil(1.75, l * 1.12, 0, 0, sd, torn=0.28, taper=0.80).at(H @ T(-2.75, s * 0.34, 1.86), S(1, s, 1), R('X', a))
        planes = planes + box(-2.55, s * (0.35 + l * 0.6), 1.92 + 0.0, 0.06, l * 1.25, 0.10).at(H)
    wheel = lathe([(-0.09, 0), (-0.09, 0.12), (-0.10, 0.20), (-0.05, 0.25), (0.05, 0.25), (0.10, 0.20), (0.09, 0.12), (0.09, 0)], 20)
    fork = pipe([(-2.9, 0, 0.95), (-3.15, 0.0, 0.42)], 0.05, 8)
    scraps = total([sheet(star(0, 0, 0.40, 80 + i, 10, 0.26, 0.4), 0.010, step=0.18, seed=80 + i).at(T(x, y, 0.05), R('Z', i * 67), R('X', 7)) for i, (x, y) in enumerate([(4.2, -1.3), (3.4, 1.45), (-1.4, 1.4), (-3.9, -0.9)])])
    parts = [
        Part('skin', skin, (1700, 480, 84), mat='alu', flat=0), Part('ribs', ribs, (420, 60, 0), mat='alu', dens=0.35, soot=0.15), Part('fin', fin, (420, 120, 40), mat='alu'), Part('rud', rud, (240, 60, 0), mat='alu', dens=0.6),
        Part('rag', rag, (60, 20, 12), mat='alu', dens=0.8), Part('planes', planes, (620, 170, 44), mat='alu', dens=0.95), Part('wheel', wheel, (90, 28, 6), T(-3.25, 0.05, 0.26) @ R('Z', 14) @ R('X', 84), dens=1.0, soot=0.75), Part('fork', fork, (16, 10, 0), dens=0.6),
        Part('scraps', scraps, (60, 16, 0), mat='alu', dens=0.6),
    ]
    vents = [(4.2, 0, 1.3, 1.1, 1.2, 0.7), (0.1, 0.2, 2.0, 0.6, 0.9, 0.6)]
    return Wreck('v2', parts, vents, ash=0.1, seed=15, mats={'alu': alu}, cage=0.06)


def curve2(pts):
    return [(q.x, q.y) for q in curve([(x, z, 0) for x, z in pts], 0.18 if not Q.low else 0.6)]


KINDS = {'0': fuselage, '1': wing, '2': tail}


def main():
    out, what = Path(k.argv()[0]), k.argv()[1:]
    k.reset()
    if what[0] in KINDS:
        draft(make(KINDS[what[0]]), out / f'draft{what[0]}', views=((38, 13), (-48, 13), (160, 24)), samples=24)
        return
    if what[0] == 'bake':
        levels = finish([make(KINDS[i]) for i in KINDS], out, 'all')
        save(out)
        show(levels, out)
        k.reset()
    deliver(out, ['all'], 'planewreck', 2200, size=SIZES, left=flattened('planewreck', 0.42))


main()
