"""Street furniture on one sheet: bench, lamp, sign, bicycle, dustbin."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import *  # noqa: E402,F403
from sl import *  # noqa: E402,F403

SLAT = paint(0x4d6148, cover=0.62, spread=0.2)


BL = 1.76
SLATS = SLAT.but(relief=dots([(0.22, 0.04), (BL - 0.22, 0.04)], 0.012, 0.004))


def bench_end(lod):
    """Cast end frame in the plane x = 0."""
    n = pick(lod, 4, 3)

    def line(key, pts, r, tol=0.0):
        return tube(key, [(0, y, z) for y, z in pts], r, IRON, n, tol=tol, flat=0.6, up=(1, 0, 0), turn=0.5)
    if lod:
        return line('front', [(-0.25, 0.0), (-0.18, 0.25), (-0.215, 0.405)], 0.026) + line('rear', [(0.255, 0.0), (0.17, 0.27), (0.285, 0.83)], 0.026) + line('arm', [(0.205, 0.6), (-0.225, 0.61), (-0.2, 0.41)], 0.022)
    g = line('front', [(-0.25, 0.0), (-0.235, 0.06), (-0.17, 0.2), (-0.185, 0.33), (-0.215, 0.405)], 0.026)
    g += line('rear', [(0.255, 0.0), (0.235, 0.06), (0.165, 0.2), (0.17, 0.36), (0.2, 0.5), (0.285, 0.83)], 0.026)
    g += line('seat', [(-0.215, 0.402), (0.17, 0.388)], 0.022)
    g += line('arm', [(0.205, 0.6), (0.06, 0.63), (-0.12, 0.625), (-0.235, 0.605), (-0.25, 0.57), (-0.2, 0.548)], 0.021) + line('stay', [(-0.2, 0.41), (-0.17, 0.5), (-0.185, 0.62)], 0.018)
    g += line('low', [(-0.17, 0.2), (-0.06, 0.265), (0.05, 0.265), (0.165, 0.2)], 0.019)
    for y in (-0.25, 0.255):
        g += box('foot', 0.075, 0.11, 0.018, IRON, skip='-z').at(0, y, 0.009)
    return g


def bench(v, lod, x):
    g = Geo()
    seat = [(-0.195 + i * 0.094, 0.417 - 0.016 * math.sin(i / 4 * math.pi)) for i in range(5)]
    back = [(0.198 + i * 0.042, 0.545 + i * 0.115) for i in range(3)]
    slat = lambda i, thick=0.034, snap=0.0: plank(f'slat{i % 3}', BL, 0.08, thick, SLATS, RAW, snap=snap, seed=i)
    if lod == 2:
        if x:
            return box('seatfar', 1.3, 0.3, 0.05, SLAT, d=0.2, skip='-z').at(T(-0.1, -0.1, 0.16) @ R('Y', 14)) + box('seatfar', 1.3, 0.3, 0.05, SLAT, d=0.2, skip='-z').at(T(0.3, 0.2, 0.03) @ R('Z', 24)) + card('endfar', 0.5, 0.8, IRON, 0.2).at(T(-0.72, 0.05, 0) @ R('Z', 90))
        g += box('seatfar', BL, 0.46, 0.034, SLAT, d=0.2).at(0, 0, 0.415) + box('backfar', BL, 0.33, 0.03, SLAT, d=0.2).at(T(0, 0.24, 0.66) @ R('X', 70))
        for e in (-0.66, 0.66):
            g += card('legfar', 0.045, 0.40, IRON, 0.3).at(T(e, -0.21, 0) @ R('Z', 45)) + card('legfar', 0.045, 0.40, IRON, 0.3).at(T(e, 0.21, 0) @ R('Z', 45))
        return g
    if not x:
        for e in (-0.66, 0.66):
            g += bench_end(lod).at(e, 0, 0)
        for i, (y, z) in enumerate(seat):
            g += slat(i).at(T(-BL / 2, y, z) @ R('X', (i - 2) * -3))
        for i, (y, z) in enumerate(back):
            g += slat(i + 1, 0.034).at(T(-BL / 2, y - 0.018, z) @ R('X', 70))
        return g
    g += bench_end(lod).at(T(-0.72, 0.05, 0) @ R('Y', -14) @ R('Z', 8))
    g += bench_end(lod).at(T(0.52, 0.1, 0.03) @ R('Z', 34) @ R('Y', 84) @ T(0, 0, -0.1))
    lie = [(-0.95, -0.16, 0.40, -3, 22, 0.75), (-0.3, -0.36, 0.02, -13, 0, 0.0), (-0.8, 0.26, 0.60, 6, 30, 0.62), (0.0, 0.05, 0.05, 9, 2, 0.9), (-0.9, -0.06, 0.38, 4, 26, 0.95), (0.05, -0.18, 0.02, 58, 0, 1.1), (-0.55, 0.42, 0.02, 24, 0, 0.35)]
    for i, (a, b, c, yaw, dip, snap) in enumerate(lie):
        g += (slat(i, snap=snap) if lod == 0 else box(f'slat{i % 3}', BL - snap, 0.08, 0.034, SLATS).at((BL - snap) / 2, 0, 0)).at(T(a, b, c) @ R('Z', yaw) @ R('Y', dip))
    return g


CASTING = IRON.but(paint=0x28332e, cover=0.9, rust=0.25, edge=0.6)
FLUTED = CASTING.but(relief=ribs('v', 2 * math.pi * 0.052 / 8, 0.006))
OPAL = GLASS.but(tint=0xd8d3b8, dirt=0.5, streak=0.3)
SHADE = enamel(0x2e3b34)


def shaft(lod, z0, z1):
    return lathe('shaft', [(0.055, z0), (0.049, (z0 + z1) / 2), (0.042, z1)], FLUTED, pick(lod, 8, 5), folds=2) if lod < 2 else lathe('shaftfar', [(0.06, z0), (0.048, z1)], CASTING, 3, d=0.15)


def lamp_foot(lod):
    if lod == 2:
        return box('footfar', 0.26, 0.26, 0.74, CASTING, d=0.25, skip='-z').at(0, 0, 0.37)
    prof = [(0.15, 0), (0.15, 0.05), (0.13, 0.07), (0.125, 0.42), (0.14, 0.45), (0.14, 0.49), (0.09, 0.55), (0.092, 0.66), (0.06, 0.78)]
    return lathe('lampfoot', prof, CASTING, pick(lod, 8, 6), tol=pick(lod, 0, 0.02))


def lantern(lod, broken=False):
    """Four panes in an iron frame, 0.8 m high."""
    lo, hi, h = 0.115, 0.185, 0.44
    corner = ((-1, -1), (1, -1), (1, 1), (-1, 1))
    g = Geo()
    for i in range(4):
        (ax, ay), (bx, by) = corner[i], corner[(i + 1) % 4]
        if broken and i in (0, 2) and lod < 2:
            continue
        P = np.array([(ax * lo, ay * lo, 0.03), (bx * lo, by * lo, 0.03), (bx * hi, by * hi, 0.05 + h), (ax * hi, ay * hi, 0.05 + h)])
        g += grid('pane', 1, 1, lambda u, w: [((1 - w) * ((1 - u) * P[0][c] + u * P[1][c]) + w * ((1 - u) * P[3][c] + u * P[2][c])) for c in range(3)], 0.37, h, OPAL, back=broken and lod < 2)
    if lod == 0:
        for sx, sy in corner:
            g += tube('rib', [(sx * lo, sy * lo, 0.02), (sx * hi, sy * hi, 0.06 + h)], 0.014, CASTING, 4, turn=0.5)
    roof = [(0.0, 0.48), (0.30, 0.48), (0.22, 0.565), (0.13, 0.62), (0.10, 0.70), (0.12, 0.705), (0.06, 0.755), (0, 0.83)]
    if lod:
        roof = [(0, 0.48), (0.30, 0.48), (0.11, 0.65), (0, 0.80)] if lod == 1 else [(0.30, 0.48), (0, 0.76)]
    g += lathe('roof', roof, CASTING.but(dirt=0.8, streak=0.5), 4).at(R('Z', 45))
    if lod < 2:
        g += lathe('cup', [(0.045, -0.08), (0.10, 0.0), (0.165, 0.03), (0, 0.03)], CASTING, 4).at(R('Z', 45))
    return g


def shade(lod):
    """Enamelled shade with its bulb, opening down, top at z = 0."""
    prof = [(0.05, -0.03), (0.255, -0.20), (0.24, -0.155), (0.11, -0.055), (0.06, 0.05), (0, 0.09)] if lod == 0 else [(0, -0.12), (0.255, -0.20), (0.09, 0.0), (0, 0.09)] if lod == 1 else [(0, -0.18), (0.26, -0.18), (0, 0.06)]
    g = lathe('hood' if lod < 2 else 'hoodfar', prof, SHADE, pick(lod, 12, 8, 4), d=pick(lod, 1, 1, 0.3))
    if lod == 0:
        g += lathe('bulb', [(0, -0.235), (0.055, -0.19), (0.035, -0.09), (0, -0.06)], OPAL, 6)
    return g


CORE = Mat('concrete', 0.5, tint=0xa8a498, keep=0.3, edge=0, contrast=1.3)


def lamp(v, lod, x):
    g = Geo()
    if v == 0:
        g += lamp_foot(lod)
        if not x:
            g += shaft(lod, 0.74, 4.2)
            if lod < 2:
                for z in (1.75, 3.9) if lod == 0 else ():
                    g += lathe('collar', [(0.05, -0.03), (0.075, 0), (0.05, 0.03)], CASTING, 8).at(0, 0, z)
                g += bar('rung', (-0.32, 0, 3.98), (0.32, 0, 3.98), 0.016, CASTING, 4)
            if lod == 0:
                for s in (-1, 1):
                    g += tube('curl', [(s * 0.05, 0, 3.72), (s * 0.16, 0, 3.78), (s * 0.20, 0, 3.88), (s * 0.14, 0, 3.97)], 0.011, CASTING, 4, up=(0, 1, 0))
            return g + lantern(lod).at(0, 0, 4.17)
        if lod < 2:
            g += snapped('shaft', [(0, 0, 0.74), (0.004, 0, 0.92)], 0.052, FLUTED, RUST, pick(lod, 8, 5), 0.05)
        bend = lambda p: np.c_[p[:, 2] - 0.35, p[:, 1] + 0.16 * ((p[:, 2] - 0.95) / 3.25) ** 2, 0.055 + 0.05 * np.clip(1 - (p[:, 2] - 0.95) / 1.5, 0, 1) ** 2 - p[:, 0]]
        g += (lathe('shaft', [(0.055, 0.95), (0.053, 1.6), (0.050, 2.575), (0.042, 4.2)], FLUTED, pick(lod, 8, 5), folds=2) if lod < 2 else shaft(2, 0.95, 4.2)).map(bend)
        g += lay(lantern(lod, True).map(lambda p: p + np.c_[0.10 * p[:, 2], 0.06 * noise(p, 0.2, 3), 0 * p[:, 2]]).at(R('Y', 78) @ R('Z', 20))).at(3.9, 0.16, -0.03)
        for i in range(pick(lod, 9, 3, 0)):
            g += prism('shiver', [(0, 0), (0.05 + 0.08 * rnd(i, 1), 0.01), (0.03, 0.05 + 0.06 * rnd(i, 2))], 0.005, OPAL, back=False).at(T(4.1 + 0.9 * (rnd(i, 3) - 0.3), 0.16 + 0.9 * (rnd(i, 4) - 0.5), 0.002) @ R('Z', 360 * rnd(i, 5)))
        return g
    arm = [(0, 0, 4.40), (0.02, 0, 4.72), (0.14, 0, 4.93), (0.40, 0, 5.02), (1.0, 0, 5.02)]
    post = lambda z0, z1: tube('post' if lod < 2 else 'postfar', [(0, 0, z0), (0, 0, z1)], [0.135 - 0.013 * z0, 0.135 - 0.013 * z1], CONCRETE, pick(lod, 8, 6, 3), None if lod == 2 else CONCRETE, folds=pick(lod, 2, 2, 1), ends='last', turn=0.5, d=pick(lod, 1, 1, 0.15))
    if not x:
        g += post(0, 4.55)
        if lod == 2:
            return g + tube('armfar', [(0, 0, 4.45), (0.14, 0, 4.95), (1.0, 0, 5.02)], 0.035, IRON, 3, d=0.2) + shade(2).at(1.0, 0, 4.93)
        g += tube('arm', arm, 0.03, IRON, pick(lod, 6, 4), tol=pick(lod, 0, 0.02))
        g += tube('cap', [(0, 0, 4.36), (0, 0, 4.60)], 0.09, IRON, pick(lod, 8, 5), IRON, ends='last')
        if lod == 0:
            g += box('door', 0.02, 0.13, 0.34, IRON, skip='+x').at(-0.120, 0, 0.85)
        return g + shade(lod).at(1.0, 0, 4.93)
    g += tube('post' if lod < 2 else 'postfar', [(0, 0, 0), (0.03, 0, 0.62)], [0.135, 0.122], CONCRETE, pick(lod, 8, 6, 3), None if lod < 2 else CONCRETE, turn=0.5, folds=1, ends='last')
    if lod < 2:
        g += chunk('core', 0.24, 0.24, 0.16, CORE, 1, n=pick(lod, 10, 7)).at(0.03, 0, 0.62)
        for i in range(pick(lod, 5, 2)):
            w = math.tau * i / 5
            g += tube('bars', [(0.03 + 0.07 * math.cos(w), 0.07 * math.sin(w), 0.55), (0.05 + 0.09 * math.cos(w), 0.09 * math.sin(w), 0.78), (0.40, 0.10 * math.sin(w), 0.42)], 0.009, RUST, 3)
    g += post(0.7, 4.55).at(T(0.36, 0, 0.31) @ R('Y', 93.4) @ T(0, 0, -0.7))
    if lod < 2:
        g += tube('arm', [(4.05, 0, 0.09), (4.45, 0.02, 0.08), (4.62, 0.10, 0.05), (4.74, 0.38, 0.05), (4.80, 0.86, 0.16)], 0.03, IRON, pick(lod, 6, 4))
    g += lay(shade(lod).map(lambda p: p * (1, 0.8, 1) + 0.03 * np.c_[noise(p, 0.15, 1), noise(p, 0.15, 2), noise(p, 0.15, 3)]).at(R('Y', 64) @ R('Z', 30))).at(4.85, 1.0, 0)
    for i in range(pick(lod, 8, 3, 0)):
        s = 0.05 + 0.10 * rnd(i, 7)
        g += chunk('core', s * 1.4, s, s, CORE, 3 + i, n=pick(lod, 8, 6)).at(T(0.2 + 0.9 * rnd(i, 8), 0.9 * (rnd(i, 9) - 0.5), s * 0.35) @ R('Z', 300 * rnd(i)))
    return g


POST = paint(0xd6cfbc, OLD, 0.75)
STEELPOST = STEEL.but(paint=0x8d8d86, cover=0.85, rust=0.3)
BOARD = SLAT.but(paint=0xd6cfbc)


def finger(i, lod):
    w, h = [1.0, 0.94, 0.86, 0.9][i], 0.18
    m = print_(f'finger{i}')
    if lod == 2:
        return card(f'fingerfar{i}', w, h, BOARD, 0.25).at(w / 2, 0, -h / 2)
    o = [(0.04, -h / 2), (w - 0.10, -h / 2), (w, 0), (w - 0.10, h / 2), (0.04, h / 2)]
    return prism(f'finger{i}', o, 0.024, m, BOARD, own='read').at(R('X', 90) @ T(0, 0, -0.012))


PLATES = {1: 'customs', 2: 'mines', 3: 'place0', 4: 'place1', 5: 'place2', 6: 'place3', 7: 'place4'}


def plate_mat(v):
    return print_(PLATES[v], rust=0.12 if v != 2 else 0)


def sign_plate(v, lod):
    w, h = (0.70, 0.42) if v == 2 else (1.2, 0.46)
    m = plate_mat(v)
    if v == 2:
        m = m.but(relief=dots([(w / 2 - 0.02, 0.30), (w / 2 + 0.02, 0.12)], 0.009, 0.003))
        o = [(-w / 2, -h / 2 + 0.01), (w / 2 - 0.02, -h / 2), (w / 2, h / 2 - 0.015), (-w / 2 + 0.015, h / 2)]
    else:
        o = [q for sx, sy, a in ((-1, -1, 180), (1, -1, 270), (1, 1, 0), (-1, 1, 90)) for q in arc2(sx * (w / 2 - 0.05), sy * (h / 2 - 0.05), 0.05, a, a + 90, pick(lod, 3, 1, 1))]
        if lod == 2:
            o = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    t = 0.022 if v == 2 else 0.016
    return prism(f'plate{v}', o, t, m, BOARD if v == 2 else STEELPOST, own='read' if v != 2 else True, d=0.8 if v > 2 else 1).at(R('X', 90) @ T(0, 0, -t / 2))


def sign(v, lod, x):
    g, n = Geo(), pick(lod, 7, 5, 3)
    if v == 0:
        cap = lambda: lathe('cap0', [(0.08, 0), (0.06, 0.05), (0.03, 0.08), (0, 0.12)], IRON, n, tol=pick(lod, 0, 0.02))
        long = lambda a, b: tube('post0', [(0, 0, a), (0, 0, b)], [0.068 - 0.005 * a, 0.068 - 0.005 * b], POST, n, folds=2)
        turns = (6, 98, 176, -78)
        if not x:
            g += long(-0.02, 2.40) if lod < 2 else tube('postfar0', [(0, 0, 0), (0, 0, 2.5)], 0.065, POST, 3, d=0.15)
            if lod < 2:
                g += cap().at(0, 0, 2.38)
            for i, a in enumerate(turns):
                g += finger(i, lod).at(T(0, 0, 2.24 - i * 0.215) @ R('Z', a) @ T(0.02, 0, 0) @ R('Y', (rnd(i, 3) - 0.5) * 5))
            return g
        g += snapped('post0', [(0, 0, -0.02), (0.02, 0, 0.42)], [0.068, 0.066], POST, RAW, n, 0.30)
        d = snapped('post0', [(0, 0, 2.40), (0, 0, 0.5)], [0.056, 0.064], POST, RAW, n, 0.26, 2, folds=pick(lod, 2, 2, 1)) + (cap().at(0, 0, 2.38) if lod < 2 else Geo())
        for i, a in ((0, 6), (2, 176)):
            d += finger(i, lod).at(T(0, 0, 2.24 - i * 0.215) @ R('Z', a) @ R('Y', 14 * (i - 1)))
        g += d.at(T(0.20, 0.05, 0.075) @ R('Y', 89) @ R('Z', 82) @ T(0, 0, -0.35))
        g += finger(1, lod).at(T(1.0, -0.75, 0.02) @ R('Z', 35) @ R('X', -88))
        return g + finger(3, lod).at(T(1.5, 0.62, 0.03) @ R('Z', -150) @ R('X', 86))
    if v == 2:
        m = 3 if lod == 2 else 4
        if not x:
            return tube('stake', [(0, 0, -0.02), (0.025, 0.005, 1.36)], 0.045, OLD, m, RAW, turn=0.5, ends='last') + sign_plate(2, lod).at(T(0.02, -0.046, 1.10) @ R('Y', 4))
        g += snapped('stake', [(0, 0, -0.02), (0.02, 0, 0.28)], 0.045, OLD, RAW, m, 0.2, turn=0.5)
        g += tube('stake', [(0.3, 0.05, 0.035), (1.34, 0.16, 0.035)], 0.045, OLD, m, RAW, turn=0.5)
        return g + sign_plate(2, lod).at(T(1.15, -0.02, 0.09) @ R('Z', 98) @ R('X', -84))
    r, m = 0.032, pick(lod, 6, 4, 3)
    if not x:
        for s in (-0.46, 0.46):
            g += tube('leg', [(s, 0, -0.02), (s, 0, 2.10)], r, STEELPOST, m, STEELPOST if lod < 2 else None, ends='last')
            if lod == 0:
                for z in (1.72, 1.98):
                    g += box('clamp', 0.09, 0.018, 0.035, STEELPOST, skip='+y').at(s, -0.029, z)
        return g + sign_plate(v, lod).at(0, -0.045, 1.85)
    for s, k1 in ((-0.46, 0.5), (0.46, 0.34)):
        q = np.array([(0, s, -0.02), (0.03, s, k1 * 0.6), (0.16, s, k1), (0.5, s * 0.96, k1 + 0.02), (1.1, s * 0.9, 0.20), (1.82, s * 0.88, 0.05)])
        g += tube('leg', q[[0, 2, 5]] if lod == 2 else q, r, STEELPOST, m, tol=pick(lod, 0, 0.05))
    nu, nv = pick(lod, 9, 5, 2), pick(lod, 4, 2, 1)
    return g + grid(f'plate{v}.t', nu, nv, lambda u, w: (1.58 + 0.23 * (2 * w - 1) + 0.02 * np.sin(u * 9), (0.5 - u) * 1.17, 0.15 + 0.10 * np.sin(u * 5.0 + 0.6) * (0.4 + w) - 0.08 * w + 0.02 * np.sin(u * 13 + w * 4)), 1.2, 0.46, plate_mat(v), d=0.8 if v > 2 else 1, gap=0.006)


FRAME = [enamel(0x1c1f21, 0.94, gloss=0.35), enamel(0x7a2a22, 0.88)]
CHROME = STEEL.but(tint=0xa5a6a3, rough=(0.25, 0.6), rust=0.35, streak=0)
TYRE = RUBBER.but(tint=0x2c2a26, foot=0)
FARWHEEL = TYRE.but(tint=0x55514a)


def wheel(lod):
    """28 inch wheel in the plane y = 0, hub at the origin."""
    if lod == 2:
        return lathe('wheelfar', [(0, -0.008), (0.345, 0), (0, 0.008)], FARWHEEL, 5, d=0.3).at(R('X', 90))
    a = pick(lod, 13, 7)
    g = lathe('tyre', [(0.318, -0.016), (0.354, 0), (0.318, 0.016)] if lod == 0 else [(0.312, 0), (0.352, -0.012), (0.352, 0.012), (0.312, 0)][:3], TYRE, a)
    if lod:
        return (g + lathe('tyre2', [(0.352, 0.012), (0.312, 0)], TYRE, a, d=0.6)).at(R('X', 90))
    g += lathe('rim', [(0.318, 0.016), (0.302, 0), (0.318, -0.016)], CHROME, a)
    g += lathe('hub', [(0, -0.05), (0.02, -0.04), (0.02, 0.04), (0, 0.05)], CHROME, 4)
    for i in range(7):
        w = math.tau * i / 7
        g += bar('spoke', (-0.31 * math.cos(w), -0.31 * math.sin(w), 0.002), (0.31 * math.cos(w), 0.31 * math.sin(w), -0.002), 0.0032, CHROME, 3, d=0.4)
    return g.at(R('X', 90))


def bicycle(v, lod, x):
    F = FRAME[v]
    rear, front, bb, low = (-0.53, 0, 0.354), (0.585, 0, 0.354), (-0.07, 0, 0.30), (0.375, 0, 0.74)
    top = [(-0.205, 0, 0.765), (0.348, 0, 0.845)] if v == 0 else [(-0.13, 0, 0.51), (0.06, 0, 0.55), (0.36, 0, 0.80)]
    n = pick(lod, 4, 3, 3)
    t = lambda key, pts, r, m=F, n=n, **kw: tube(f'{key}{v}', pts, r, m, n, **kw)
    body, fork = Geo(), Geo()
    if lod == 2:
        body = t('downf', [bb, low], 0.02, d=0.3) + t('seatf', [bb, (-0.225, 0, 0.88)], 0.02, d=0.3) + grid(f'topf{v}', 1, 1, lambda u, w: (rear[0] + 0.325 * u, 0 * u, rear[2] + 0.386 * u + 0.035 * w), 0.5, 0.035, F, d=0.3)
        fork = card('barfar', 0.55, 0.05, CHROME, 0.3).at(T(0.30, 0, 0.95) @ R('Z', 90) @ R('X', 60)) if not x else Geo()
        w2 = wheel(2)
        if not x:
            return body + fork + w2.at(*rear) + w2.at(*front)
        return lay(body.at(R('X', 86))).at(0, -0.35, 0) + lay(w2.at(R('X', 84))).at(-0.62, 0, 0) + lay(w2.at(R('X', 80))).at(0.85, 0.12, 0)
    body += t('down', [bb, low], 0.0165) + t('top', top, 0.0155, tol=pick(lod, 0, 0.05)) + t('seat', [bb, (-0.225, 0, 0.835)], 0.0155)
    for s in (-1, 1):
        body += t('stay', [(-0.09, s * 0.02, 0.30), (rear[0], s * 0.052, rear[2])], 0.01, n=3) + t('sstay', [(-0.205, s * 0.016, 0.765), (rear[0], s * 0.052, rear[2])], 0.009, n=3)
        fork += t('fork', [(0.378, 0, 0.72), (0.40, s * 0.05, 0.67), (0.49, s * 0.052, 0.42), (front[0], s * 0.052, front[2])] if lod == 0 else [(0.378, s * 0.03, 0.72), (front[0], s * 0.052, front[2])], 0.011, n=3)
        fork += t('barh', [(0.335, 0, 0.965), (0.375, s * 0.10, 0.985), (0.36, s * 0.23, 1.0), (0.12, s * 0.29, 0.975)] if lod == 0 else [(0.36, 0, 0.98), (0.36, s * 0.23, 1.0), (0.12, s * 0.29, 0.975)], 0.012, CHROME, n=3)
        if lod == 0:
            fork += tube('grip', [(0.24, s * 0.262, 0.988), (0.115, s * 0.292, 0.974)], 0.019, LEATHER.but(tint=0x2a221c), 4, LEATHER)
    fork += t('head', [(0.378, 0, 0.715), (0.334, 0, 0.975)], [0.021, 0.015])
    if lod == 0:
        for cx, a0, a1, part in ((rear[0], 205, 50, body), (front[0], 175, 55, fork)):
            q = np.radians(np.linspace(a0, a1, 7))
            part += grid(f'guard{v}', 6, 1, lambda u, w: (cx + 0.378 * np.cos(np.interp(u, np.linspace(0, 1, 7), q)), (0.5 - w) * 0.055, 0.354 + 0.378 * np.sin(np.interp(u, np.linspace(0, 1, 7), q))), 1.0, 0.055, F)
        body += prism(f'case{v}', arc2(-0.07, 0.30, 0.105, -90, 100, 5) + arc2(-0.53, 0.354, 0.05, 100, 262, 3), 0.014, F).at(T(0, -0.046, 0) @ R('X', 90))
        for s in (-1, 1):
            z = -0.155 if s > 0 else 0.155
            body += bar('crank', (-0.07, s * 0.055, 0.30), (-0.07 + z * 0.8, s * 0.075, 0.30 + z * 0.62), 0.010, CHROME, 3) + box('pedal', 0.075, 0.085, 0.022, RUBBER).at(-0.07 + z * 0.8, s * 0.125, 0.30 + z * 0.62)
            body += bar(f'rackc{v}', (-0.70, s * 0.055, 0.752), (rear[0], s * 0.055, rear[2]), 0.0055, F, 3)
        body += grid(f'rack{v}', 1, 1, lambda u, w: (-0.80 + 0.47 * u, (w - 0.5) * 0.12, 0.752 + 0 * u), 0.47, 0.12, F.but(relief=tiles('v', 0.06, 0.018, 0.004, 0.03, dark=0.92)))
        fork += lathe('lens', [(0, -0.036), (0.048, 0.026), (0.047, 0.040), (0, 0.052)], CHROME, 6).at(T(0.415, 0, 0.93) @ R('Y', 86))
    body += t('pin', [(-0.225, 0, 0.83), (-0.238, 0, 0.90)], 0.013, CHROME, n=3)
    seatf = lambda u, w: (-0.37 + 0.27 * u, (0.10 * (1 - u) ** 0.8 + 0.022) * np.cos(w * math.pi), 0.90 + 0.04 * np.sin(w * math.pi) + 0.018 * np.cos(u * math.pi * 1.4))
    body += grid('saddle', pick(lod, 4, 1), pick(lod, 4, 2), seatf, 0.27, 0.24, LEATHER, back=lod == 0, gap=0.004)
    if v == 1:
        p = [(0, 0), (0.15, 0), (0.20, 0.235), (0.18, 0.225), (0.14, 0.03), (0, 0.03)] if lod == 0 else [(0.15, 0), (0.20, 0.235), (0, 0.14)]
        basket = lathe('basket', p, WICKER, pick(lod, 8, 5)).map(lambda p: p * (0.8, 1.05, 1))
        if not x:
            fork += basket.at(0.58, 0, 0.80)
    if not x:
        for s in (-1, 1) if lod == 0 else ():
            body += bar('kick', (-0.53, s * 0.05, 0.34), (-0.60, s * 0.13, 0.0), 0.008, CHROME, 3)
        return body + fork + wheel(lod).at(*rear) + wheel(lod).at(T(*front) @ R('Y', 40))
    buckle = lambda p: p + np.c_[0 * p[:, 0], 0.075 * np.sin(p[:, 0] * 11) * np.cos(p[:, 2] * 8), -0.10 * np.exp(-((p[:, 0] + 0.1) / 0.18) ** 2) * (p[:, 2] > 0)]
    g = lay(body.map(lambda p: p + np.c_[0 * p[:, 0], 0.09 * np.exp(-((p[:, 0] - 0.1) / 0.22) ** 2) + 0.05 * p[:, 0], 0 * p[:, 0]]).at(R('X', 86))).at(0, -0.35, 0)
    g += lay(fork.at(R('X', 82) @ R('Y', 34))).at(0.02, -0.30, 0)
    g += lay(wheel(lod).map(buckle).at(R('X', 84))).at(-0.62, -0.02, 0)
    if v == 1:
        g += lay(basket.map(lambda p: p * (1.15, 1, 0.38) + np.c_[0 * p[:, 0], 0 * p[:, 0], 0.03 * np.sin(p[:, 0] * 14)])).at(0.62, -0.62, 0)
    return g + lay(wheel(lod).map(lambda p: buckle(p) * (1, 1, 0.82)).at(R('X', 80) @ R('Y', 70))).at(0.85, 0.12, 0)


GALV = STEEL.but(tint=0x7e8384, rust=0.34, foot=0.10, dirt=0.75)
BIN = GALV.but(relief=ribs('v', 2 * math.pi * 0.25 / 22, 0.010, 0.10, 0.60))
LID = GALV.but(relief=bands('u', [0.09, 0.17], 0.03, 0.006))
ASH = Mat('stone', 0.4, tint=0x5a5650, keep=0.2, edge=0, rough=(0.9, 1.0))


def can(lod):
    if lod == 2:
        return lathe('canfar', [(0.21, 0), (0.24, 0.66), (0, 0.62)], GALV, 6, d=0.3)
    g = lathe('can', [(0.205, 0), (0.212, 0.09), (0.238, 0.60), (0.238, 0.645), (0.252, 0.655), (0.250, 0.67), (0.226, 0.66), (0.20, 0.42), (0, 0.42)] if lod == 0 else [(0.205, 0), (0.238, 0.60), (0.25, 0.66), (0, 0.6)], BIN, pick(lod, 16, 9))
    for s in (-1, 1) if lod == 0 else ():
        g += tube('ear', [(s * 0.228, -0.065, 0.50), (s * 0.28, -0.04, 0.49), (s * 0.28, 0.04, 0.49), (s * 0.228, 0.065, 0.50)], 0.009, GALV, 4, up=(0, 0, 1))
    return g


def lid(lod):
    if lod == 2:
        return lathe('lidfar', [(0.26, 0), (0, 0.085)], GALV, 6, d=0.3)
    g = lathe('lid', [(0.0, 0.03), (0.255, -0.012), (0.260, 0.010), (0.19, 0.060), (0, 0.088)] if lod == 0 else [(0, 0.03), (0.26, 0), (0, 0.088)], LID, pick(lod, 16, 9))
    return g + (tube('grab', [(-0.055, 0, 0.078), (-0.045, 0, 0.13), (0.045, 0, 0.13), (0.055, 0, 0.078)], 0.009, GALV, 4, up=(0, 1, 0)) if lod == 0 else Geo())


def dustbin(v, lod, x):
    if x:
        flat = lambda p: np.c_[p[:, 0] * (1 + 0.45 * np.exp(-((p[:, 1] + 0.3) / 0.25) ** 2)), p[:, 1], (p[:, 2] + 0.25) * (0.34 + 0.12 * np.sin(p[:, 1] * 9)) + 0.03 * noise(p, 0.16, v)]
        g = lay((can(lod) + under('canbase', 0.205, 0, GALV, pick(lod, 16, 9, 6), d=0.6)).at(R('X', 90) @ R('Z', 25)).map(flat)).at(T(0, 0.3, 0) @ R('Z', 24 + 100 * v))
        g += lay(lid(lod).map(lambda p: p + np.c_[0 * p[:, 0], 0 * p[:, 0], 0.045 * np.sin(p[:, 0] * 11)])).at(T(0.48, -0.22, 0) @ R('Z', 40))
        for i in range(pick(lod, 9, 3, 0)):
            s = 0.05 + 0.08 * rnd(i, v)
            g += chunk('ash', s * 1.5, s, s * 0.8, ASH, i, n=pick(lod, 8, 6)).at(-0.1 + 0.7 * (rnd(i, 2) - 0.5), -0.38 + 0.5 * (rnd(i, 3) - 0.5), s * 0.25)
        return g
    if v == 0:
        return can(lod) + lid(lod).at(T(0, 0, 0.665) @ R('Z', 25))
    heap = lambda u, w: (0.225 * w * np.cos(u * math.tau), 0.225 * w * -np.sin(u * math.tau), 0.62 + 0.085 * (1 - w ** 2) + 0.02 * np.sin(u * 19 + w * 7))
    g = can(lod)
    if lod < 2:
        g += grid('heap', pick(lod, 9, 6), pick(lod, 2, 1), heap, 0.6, 0.21, ASH, back=False)
    if lod == 0:
        g += tube('bottle', [(0.02, -0.06, 0.62), (0.05, -0.08, 0.76), (0.058, -0.085, 0.79), (0.068, -0.092, 0.85)], [0.034, 0.034, 0.014, 0.013], GLASS.but(tint=0x3c4a2c), 6, GLASS)
        g += box('tin', 0.10, 0.075, 0.12, STEEL.but(rust=0.7)).at(T(-0.08, 0.05, 0.70) @ R('Y', 28) @ R('Z', 30))
    return g + (lid(lod) + (under('canbase', 0.26, 0, GALV, 6, d=0.6) if lod == 2 else Geo())).at(T(0.335, -0.05, 0.235) @ R('Y', 72))


KINDS = (Kind('bench', (0.9, 0.42, 0.3), bench, 1, end=300), Kind('lamp', (0.14, 2.5, 0.14), lamp, 2, end=800, topple=True), Kind('sign', (0.6, 1.25, 0.08), sign, 8, end=400, topple=True),
       Kind('bicycle', (0.9, 0.52, 0.3), off_wall(bicycle, 0.1, 0.1), 2, end=200), Kind('dustbin', (0.28, 0.4, 0.28), off_wall(dustbin, 0.06, 0.56), 2, end=260),)
if __name__ == '__main__':
    finish('park', *KINDS)
