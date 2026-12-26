"""Yard and pavement life: washing line, ladder, dog house, cafe table with chairs, flower box, newspaper stand."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import *  # noqa: E402,F403
from market import CLOTH  # noqa: E402
from sl import *  # noqa: E402,F403

LINENS = [LINEN, LINEN.but(tint=0xb8c4cc), LINEN.but(tint=0xc9b48c), LINEN.but(stripe=(0x6a86a0, 0.09, 0))]
DENIM = Mat('denim_fabric', 0.3, tint=0x3f5068, keep=0.2, edge=0, dirt=0.3, rough=(0.85, 1.0))
SHIRTS = [LINEN.but(tint=0x9a4a3a), LINEN.but(tint=0xdcd6c4, stripe=(0x55606a, 0.05, 0))]
SHIRT = [(-0.17, 0.0), (0.17, 0.0), (0.17, 0.44), (0.34, 0.24), (0.42, 0.32), (0.23, 0.62), (0.08, 0.66), (-0.08, 0.66), (-0.23, 0.62), (-0.42, 0.32), (-0.34, 0.24), (-0.17, 0.44)]


def cloth(key, w, h, m, lod, seed, ny=3):
    """Hangs from z = 0 down to -h, w wide, moved a little by the wind."""
    p = rnd(key, seed) * 6
    f = lambda u, q: ((u - 0.5) * w, (0.10 * np.sin(u * 5 + p) + 0.05 * np.sin(u * 11 + p)) * (1 - q) ** 1.2 + 0.012 * np.sin(u * 25) * q, -h + h * q - 0.03 * np.sin(u * math.pi) * q + 0.02 * np.sin(u * 7 + p) * (1 - q))
    return grid(key, pick(lod, 6, 3, 1), pick(lod, ny, 1, 1), f, w, h, m, gap=0.006)


def shirt(i, lod):
    if lod == 2:
        return card(f'shirtfar{i}', 0.6, 0.6, SHIRTS[i], 0.4).at(0, 0, -0.62)
    g = prism(f'shirt{i}', SHIRT if lod == 0 else SHIRT[:3] + [SHIRT[4], SHIRT[5], SHIRT[8], SHIRT[9], SHIRT[11]], 0.02, SHIRTS[i])
    return g.at(R('X', 90)).map(lambda p: np.c_[p[:, 0], p[:, 1] + 0.01 + 0.06 * np.sin(p[:, 0] * 6 + i) * (0.66 - p[:, 2]), p[:, 2] - 0.66])


def laundry(v, lod, x):
    hx, H = 2.1, 2.0
    n = pick(lod, 6, 4, 3)
    g = Geo()
    rope = lambda a: H - 0.10 - 0.16 * (1 - (a / hx) ** 2)
    if v == 0:
        wash = [('sheet', -1.35, 1.10, 1.25, 0), ('shirt0', -0.42, 0, 0, 0), ('towel', 0.12, 0.42, 0.78, 3), ('shirt1', 0.72, 0, 0, 1), ('sheet2', 1.45, 0.85, 1.05, 1)]
    else:
        wash = [('trousers', -1.55, 0.40, 1.0, None), ('shirt1', -0.95, 0, 0, 1), ('sheet', 0.0, 1.10, 1.25, 0), ('shirt0', 0.92, 0, 0, 0), ('towel', 1.5, 0.42, 0.78, 3)]

    def item(name, w, h, m):
        if name.startswith('shirt'):
            return shirt(int(name[-1]), lod)
        if name == 'trousers':
            return cloth('leg', 0.19, h, DENIM, max(lod, 1), 1).at(-0.10, 0, 0) + cloth('leg', 0.19, h, DENIM, max(lod, 1), 2).at(0.10, 0.02, 0)
        return cloth(name, w, h, LINENS[m], lod, v)
    post = lambda: tube('post', [(0, 0, -0.05), (0, 0, H)], [0.055, 0.045], OLD, n, OLD if lod < 2 else None, ends='last')
    if not x:
        for s in (-1, 1):
            g += post().at(T(s * hx, 0, 0) @ R('Y', s * 2.5))
            if lod == 0:
                g += bar('tee', (s * hx * 1.04, -0.34, H - 0.10), (s * hx * 1.04, 0.34, H - 0.10), 0.026, OLD, 4, turn=0.5)
        if lod < 2:
            g += tube('line', [(a, 0, rope(a)) for a in np.linspace(-hx, hx, pick(lod, 9, 5))], 0.006, ROPE, 3)
        if lod == 0:
            g += tube('line', [(a, 0.30, rope(a) + 0.02) for a in np.linspace(-hx, hx, 7)], 0.006, ROPE, 3)
        for name, a, w, h, m in wash:
            g += item(name, w, h, m).at(a, 0, rope(a) - 0.005)
        if lod == 0:
            g += lathe('basket', [(0.20, 0), (0.27, 0.24), (0.29, 0.26), (0.25, 0.24), (0, 0.14)], WICKER, 10).at(T(0.35, -0.55, 0) @ S(1.25, 0.9, 1)) + grid('heapcloth', 3, 3, lambda u, q: ((u - 0.5) * 0.5, (q - 0.5) * 0.36, 0.17 + 0.13 * np.sin(u * math.pi) * np.sin(q * math.pi) + 0.03 * np.sin(u * 13)), 0.5, 0.4, LINENS[0], back=False).at(0.35, -0.55, 0)
        return g
    g += tube('post', [(hx, 0, -0.05), (hx - 1.75, 0.45, 0.62)], [0.055, 0.045], OLD, n)
    if lod < 2:
        g += snapped('post', [(-hx, 0, 0), (-hx - 0.02, 0, 0.5)], [0.055, 0.05], OLD, RAW, n, 0.2) + tube('post', [(-hx + 0.2, -0.15, 0.05), (-hx + 1.6, -0.55, 0.05)], [0.05, 0.045], OLD, n, RAW)
    for i, (name, a, w, h, m) in enumerate(wash):
        flat = lambda p, i=i: np.c_[p[:, 0] * 1.05, p[:, 2] + 0.4 + 0.1 * np.sin(p[:, 0] * 5 + i), 0.025 + 0.012 * i + 0.5 * np.maximum(0.18 - p[:, 1], 0) + 0.05 * np.sin(p[:, 2] * 9 + i) ** 2]
        g += item(name, w, h, m).map(flat).at(T(a * 0.95, 0.25 * (-1) ** i, 0) @ R('Z', 30 * (rnd(i, v) - 0.5)))
    return g


def ladder(v, lod, x):
    """Leans on what stands behind it, +Y. 0 straight, 1 fruit ladder standing on its own."""
    L, w = 3.3, 0.24
    wood = [OLD.but(tint=0x9a8568), OLD.but(paint=0x6f8278, cover=0.55)][v]

    def straight(length=L, taper=0.0, broken=0.0):
        g, n = Geo(), pick(lod, 11, 11, 0)
        for s in (-1, 1):
            a, b = (s * (w + taper), 0, 0), (s * w * (1 - 0.25 * bool(taper)), 0, length)
            if lod == 2:
                g += bar(f'stile{v}', a, b, 0.042, wood, 3, d=0.4)
            else:
                g += bar(f'stile{v}', a, b, 0.036, wood, 4, RAW if lod == 0 else None, turn=0.5)
        step = 0.28 if lod < 2 else 0.84
        for i in range(int((length - 0.2) / step)):
            z = 0.25 + i * step
            t = z / length
            r = (w + taper) * (1 - t) + w * (1 - 0.25 * bool(taper)) * t
            if broken and rnd(i, v) < broken:
                continue
            g += bar(f'rung{v}', (-r, 0, z), (r, 0, z), 0.018 if lod < 2 else 0.024, OAK, pick(lod, 5, 3, 3), d=pick(lod, 1, 1, 0.3))
        return g
    if v == 0:
        if not x:
            return straight().at(T(0, -0.42, 0) @ R('X', -14))
        g = straight(L * 0.55, 0, 0.35).at(T(-0.7, -0.3, 0.05) @ R('Z', 28) @ R('X', -88))
        return g + straight(L * 0.45, 0, 0.35).at(T(0.55, -0.15, 0.05) @ R('Z', -36) @ R('X', -89))
    if not x:
        g = straight(2.5, 0.10).at(T(0, -0.50, 0) @ R('X', -13))
        for s in (-1, 1) if lod < 2 else ():
            g += bar('prop', (s * 0.30, 0.52, 0), (s * 0.10, 0.09, 2.34), 0.028, wood, pick(lod, 4, 3), turn=0.5)
        if lod == 2:
            g += bar('prop', (0, 0.52, 0), (0, 0.09, 2.34), 0.035, wood, 3)
        if lod == 0:
            g += lathe('pail', [(0.09, 0), (0.125, 0.22), (0.12, 0.22), (0, 0.05)], ZINC, 9).at(0.45, -0.25, 0) + tube('pailbail', [(0.33, -0.25, 0.21), (0.36, -0.25, 0.33), (0.54, -0.25, 0.33), (0.57, -0.25, 0.21)], 0.006, RUST, 3)
        return g
    g = straight(2.5, 0.10, 0.3).at(T(-0.3, -1.1, 0.05) @ R('Z', 16) @ R('X', -88))
    return g + (bar('prop', (-0.6, -0.5, 0.04), (0.9, 0.5, 0.05), 0.028, wood, pick(lod, 4, 3), turn=0.5) + bar('prop', (0.7, -0.8, 0.04), (0.5, 1.0, 0.09), 0.028, wood, pick(lod, 4, 3), turn=0.5) if lod < 2 else Geo())


def doghouse(v, lod, x):
    paintv = [0x7a3a2c, 0x46604c][v]
    walls = OLD.but(paint=paintv, cover=0.6, relief=tiles('v', 0.135, 0.004, 0.007), foot=0.08, alone=True)
    roof = OLD.but(tint=0x5e564c, relief=tiles('v', 0.15, 0.004, 0.010, other=0.24), moss=0.3)
    w, d, h, top = 0.72, 0.95, 0.52, 0.86
    b = pick(lod, 0.006, 0)
    slab = lambda: box('kennelroof', 1.16, 0.56, 0.03, roof, b)
    slope = math.degrees(math.atan2(top - h, w / 2))
    pent = [(-w / 2, 0), (w / 2, 0), (w / 2, h), (0, top), (-w / 2, h)]
    front = lambda: prism(f'kennel{v}', pent, 0.025, walls).at(R('X', 90))
    hole = Mat('stone', 0.5, tint=0x120f0c, keep=0, edge=0, dirt=0)
    n = pick(lod, 6, 3)
    arch = [(-0.16, 0.0), (0.16, 0.0), (0.16, 0.24)] + [(0.16 * math.cos(math.pi * i / n), 0.24 + 0.16 * math.sin(math.pi * i / n)) for i in range(1, n)] + [(-0.16, 0.24)]
    g = Geo()
    if lod == 2 and not x:
        gable = lambda u, q: ((u - 0.5) * w, -d / 2 + 0 * u, 0.08 + q * (h + (top - h) * (1 - abs(2 * u - 1))))
        for s in (0, 180):
            g += grid('gablefar', 2, 1, gable, w, top, walls, back=False, d=0.4).at(R('Z', s))
            g += card('sidefar', d, h, walls, 0.4, back=False).at(T(0, 0, 0.08) @ R('Z', s + 90) @ T(0, -w / 2, 0))
            g += grid('rooffar', 1, 1, lambda u, q: ((u - 0.5) * 1.16, -0.44 + 0.44 * q, 0.10 + h - 0.06 + (top - h + 0.06) * q), 1.16, 0.56, roof, d=0.4).at(R('Z', s + 90))
        return (g + card('holefar', 0.30, 0.38, hole, 0.3, back=False).at(0, -d / 2 - 0.03, 0.14)).at(0, 0, -0.08)
    if not x:
        body = front().at(0, -d / 2, 0.08) + front().at(T(0, d / 2, 0.08))
        for s in (-1, 1):
            body += box(f'kennelside{v}', 0.025, d, h, walls, skip='-z +z').at(s * (w / 2 - 0.013), 0, 0.08 + h / 2)
            body += slab().at(T(s * 0.205, 0, 0.08 + (h + top) / 2 + 0.030) @ R('Y', s * slope) @ R('Z', 90))
        g += body
        g += prism('hole', arch, 0.004, hole, back=False).at(T(0, -d / 2 - 0.026, 0.14) @ R('X', 90))
        g += box('sill', 0.80, 1.02, 0.08, OLD, skip='-z').at(0, 0, 0.04)
        if lod == 0:
            g += lathe('dish', [(0.09, 0), (0.12, 0.05), (0.105, 0.05), (0, 0.02)], enamel(0xd6d0c0), 9).at(0.36, -0.78, 0)
            g += box('nameplate', 0.26, 0.012, 0.07, paint(0xd8d0b8), skip='+y').at(0, -d / 2 - 0.032, 0.64)
            g += tube('chain', [(-0.30, -0.50, 0.30), (-0.36, -0.62, 0.02), (-0.18, -0.85, 0.015), (0.05, -0.80, 0.015), (0.10, -0.98, 0.015)], 0.010, RUST, 3)
        return g
    fell = T(0, -0.75, 0.05) @ R('X', -86) @ T(0, 0, -0.4)
    g += front().at(fell) + (prism('hole', arch, 0.004, hole, back=False).at(fell @ T(0, -0.029, 0.06) @ R('X', 90)) if lod == 0 else Geo())
    g += slab().at(T(0.42, 0.10, 0.20) @ R('Z', 24) @ R('Y', 22) @ R('Z', 90)) + slab().at(T(-0.35, 0.25, 0.06) @ R('Z', -30) @ R('Y', -6) @ R('Z', 90))
    if lod < 2:
        g += box(f'kennelside{v}', 0.025, d, h, walls).at(T(-0.55, -0.1, 0.10) @ R('Y', 78)) + box('sill', 0.80, 1.02, 0.08, OLD, skip='-z').at(T(0, 0.1, 0.03) @ R('Z', 6))
        for i in range(pick(lod, 8, 3)):
            g += plank('slat', 0.72, 0.13, 0.02, walls.but(relief=None), RAW, snap=0.1 + 0.35 * rnd(i, 1), seed=i).at(T(1.8 * (rnd(i, 2) - 0.5), 1.6 * (rnd(i, 3) - 0.5), 0.02 + 0.02 * (i % 3)) @ R('Z', 360 * rnd(i, 4)))
    return g


PORCELAIN = Mat('zinc', 1.0, tint=0xe4e0d4, keep=0.0, contrast=0.2, rough=(0.12, 0.28), bump=0.1, edge=0, dirt=0.4, spread=0.02)
MARBLE = Mat('Marble012', 0.9, tint=0xcfcac0, keep=0.4, edge=0.3, dirt=0.5, rough=(0.2, 0.5))
CANE = Mat('Wicker004', 0.25, tint=0xb08850, keep=0.4, edge=0, dirt=0.6)


def chair(lod, seat, lying=False):
    """Bent iron and cane, facing -Y, seat 0.45 high."""
    g = Geo()
    n = pick(lod, 4, 3, 3)
    frame = IRON.but(paint=0x26302c, cover=0.9)
    if lod == 2:
        return grid('seatfar', 1, 1, lambda u, w: ((u - 0.5) * 0.40, (w - 0.5) * 0.4, 0.45 + 0 * u), 0.4, 0.4, seat, d=0.4) + grid('backfar', 1, 1, lambda u, w: ((u - 0.5) * 0.40, 0.18 + 0.1 * w, 0.9 * w), 0.4, 0.9, seat, d=0.3)
    g += lathe('seat', [(0.20, 0.43), (0.205, 0.45), (0, 0.455)] if lod == 0 else [(0.205, 0.44), (0, 0.45)], seat, pick(lod, 10, 6))
    if lying:
        g += under('seatunder', 0.20, 0.43, seat, pick(lod, 10, 6), d=0.7)
    for s in (-1, 1):
        g += tube('legf', [(s * 0.19, -0.20, 0), (s * 0.15, -0.14, 0.44)], 0.012, frame, n)
        g += tube('legb', [(s * 0.19, 0.24, 0), (s * 0.165, 0.15, 0.44)] + ([(s * 0.16, 0.21, 0.78), (s * 0.10, 0.235, 0.90), (0, 0.24, 0.93)] if lod == 0 else [(s * 0.02, 0.24, 0.92)]), 0.012, frame, n, up=(0, 1, 0))
    if lod == 0:
        g += tube('heart', [(-0.15, 0.165, 0.50), (-0.07, 0.19, 0.70), (0, 0.205, 0.60), (0.07, 0.19, 0.70), (0.15, 0.165, 0.50)], 0.009, frame, 3)
    return g


def cafe(v, lod, x):
    seat = [CANE, paint(0x8a3a2c, OLD, 0.8)][v]
    top = [MARBLE, enamel(0x4a6a5c)][v]
    n = pick(lod, 14, 7, 5)
    frame = IRON.but(paint=0x26302c, cover=0.9)

    def table(lying=False):
        if lod == 2:
            return lathe(f'top{v}', [(0.33, 0.74), (0, 0.745)], top, 5, d=0.8) + bar('stemfar', (0, 0, 0), (0, 0, 0.74), 0.03, frame, 3, d=0.3)
        g = lathe(f'top{v}', [(0.05, 0.705), (0.335, 0.715), (0.34, 0.74), (0, 0.745)] if lod == 0 else [(0.335, 0.72), (0.34, 0.74), (0, 0.745)], top, n)
        if lying and lod:
            g += under(f'topunder{v}', 0.335, 0.72, top, n, d=0.5)
        g += tube('stem', [(0, 0, 0.06), (0, 0, 0.72)], 0.024, frame, pick(lod, 6, 4))
        for i in range(3):
            w = math.tau * i / 3 + 0.4
            g += tube('foot', [(0, 0, 0.16), (0.14 * math.cos(w), 0.14 * math.sin(w), 0.12), (0.26 * math.cos(w), 0.26 * math.sin(w), 0.0)][::pick(lod, 1, 2)], 0.014, frame, pick(lod, 4, 3), flat=1.6)
        return g

    def things():
        g = lathe('cup', [(0.02, 0), (0.036, 0.055), (0, 0.045)], PORCELAIN, 6).at(0.13, -0.10, 0.75) + lathe('saucer', [(0.03, 0), (0.065, 0.012), (0, 0.008)], PORCELAIN, 7).at(0.13, -0.10, 0.746)
        g += lathe('bottle', [(0.035, 0), (0.035, 0.16), (0.012, 0.23), (0.013, 0.28), (0, 0.28)], GLASS.but(tint=0x2f4a34), 6).at(-0.10, 0.08, 0.745)
        return g + grid('paper', 1, 2, lambda u, w: ((u - 0.5) * 0.30, (w - 0.5) * 0.4, 0.755 + 0.03 * np.sin(w * math.pi)), 0.30, 0.40, print_('paper1'), back=False).at(R('Z', 30) @ T(-0.02, -0.16, 0))
    at = [(0.62, -0.10, 100), (-0.60, 0.12, -76), (0.02, 0.66, 178)][:3 if lod < 2 else 2]
    g = Geo()
    if not x:
        g += table()
        for a, b, yaw in at:
            g += chair(lod, seat).at(T(a, b, 0) @ R('Z', yaw + 180))
        return g + (things() if lod == 0 else Geo())
    g += lay(table(True).at(R('X', 82) @ R('Z', 30))).at(0.1, 0.35, 0)
    bent = lambda p: p + np.c_[0.10 * np.sin(p[:, 2] * 4), 0.08 * np.sin(p[:, 2] * 5 + 1), 0 * p[:, 0]]
    for i, (a, b, yaw) in enumerate(((0.75, -0.55, 40), (-0.75, -0.2, 200), (0.1, 0.95, 120))[:len(at)]):
        g += lay(chair(max(lod, i % 2), seat, True).map(bent).at(R('Z', 40 * i) @ R('X', [92, -84, 97][i]))).at(T(a, b, 0) @ R('Z', yaw))
    if lod == 0:
        for i in range(7):
            g += prism('sherd', [(0, 0), (0.06 + 0.08 * rnd(i, 1), 0.01), (0.04, 0.05 + 0.08 * rnd(i, 2))], 0.018, top, back=False).at(T(1.4 * (rnd(i, 3) - 0.5), 1.4 * (rnd(i, 4) - 0.5), 0) @ R('Z', 360 * rnd(i, 5)))
    return g


LEAF = Mat('stone', 0.35, alone=True, tint=0x55752f, keep=0.0, edge=0, dirt=0.75, dirt_d=0.05, rough=(0.6, 0.9), spread=0.25, relief=heap(0.055, 0.03, 1.4, 0.9, 0.8))
BLOOMS = [Mat('stone', 0.4, tint=c, keep=0, contrast=0.5, edge=0, dirt=0.3, rough=(0.6, 0.85), spread=0.1, relief=heap(0.022, 0.008, 1, 0.8, 0.55)) for c in (0xb8322a, 0xd9a638, 0xc46a94)]
TERRA = Mat('old_sandstone_02', 0.6, tint=0xa8613e, keep=0.1, edge=0.4, dirt=0.6, streak=0.5, streak_c=0xcfc4ae)


def flowerbox(v, lod, x):
    w, d, h = [(1.16, 0.34, 0.34), (0.98, 0.40, 0.40)][v]
    m = [OLD.but(paint=0x55705c, cover=0.6, relief=tiles('v', 0.11, 0.004, 0.008)), CONCRETE.but(moss=0.3, relief=bands('v', [0.36], 0.05, 0.01))][v]
    b = pick(lod, 0.012, 0)
    if lod == 2:
        return box(f'box{v}', w, d, h, m, skip='-z +z', d=0.4).at(0, 0, h / 2) + lathe('green', [(0.5, 0), (0.38, 0.22), (0, 0.32)], LEAF, 5, d=0.4).map(lambda p: p * (w, d * 1.1, 1)).at(0, 0, h - 0.02) if not x else box(f'box{v}', w, d, h, m, d=0.4).at(T(0, 0.1, 0.15) @ R('X', 80)) + lathe('green', [(0.5, 0), (0, 0.16)], LEAF, 5, d=0.4).at(0.2, -0.4, 0)
    bush = lambda i, r, lying=False: ((under('greenbase', 0.21, 0, LEAF, pick(lod, 7, 5)) if lying else Geo()) + lathe('green', [(0.20, -0.02), (0.25, 0.08), (0.17, 0.21), (0, 0.26)] if lod == 0 else [(0.24, 0), (0, 0.27)], LEAF, pick(lod, 7, 5), wave=lambda a, z: 0.16 * math.sin(3 * a + i) + 0.10 * math.sin(5 * a + 2 * i))).at(S(r))

    def bloom(i):
        return lathe(f'bloom{i % 3}', [(0.055, 0), (0.04, 0.035), (0, 0.045)], BLOOMS[i % 3], 5)
    g = Geo()
    if not x:
        g += box(f'box{v}', w, d, h, m, b, skip='-z +z').at(0, 0, h / 2) + grid('soil', 1, 1, lambda u, q: ((u - 0.5) * w, (q - 0.5) * d, h - 0.03 + 0 * u), 0.5, 0.3, EARTH, back=False, d=0.5)
        if v == 0 and lod == 0:
            for s in (-1, 1):
                g += box('footbar', 0.07, d + 0.03, 0.05, OLD, grain=1, skip='-z').at(s * 0.45, 0, 0.0) + box('strap', 0.05, d + 0.02, h * 0.92, RUST, skip='-z +z').at(s * 0.45, 0, h / 2)
        for i in range(4):
            g += bush(i, 0.9 + 0.3 * rnd(i, v)).at(T((i - 1.5) * w * 0.25, 0.03 * (-1) ** i, h) @ R('Z', 70 * i))
        for i in range(pick(lod, 20, 5)):
            a, q = rnd(i, v, 1), rnd(i, v, 2)
            g += bloom(i // 3 if v == 0 else i).at(T((a - 0.5) * w * 1.02, (q - 0.5) * d * 1.05, h + 0.12 + 0.13 * math.sin(math.pi * q) + 0.05 * rnd(i, 3)) @ R('X', 50 * (0.5 - q) * 1.3) @ R('Y', 30 * (rnd(i, 4) - 0.5)))
        return g
    if v == 0:
        for i, (a, c, yaw, tip) in enumerate(((0, -0.35, 8, 86), (0.1, 0.35, -14, 82))):
            g += plank('boxboard', w, h, 0.025, m, RAW, snap=0.1 + 0.2 * i, seed=i).at(T(a - w / 2, c, 0.03) @ R('Z', yaw))
        g += box('strap', 0.05, d, 0.02, RUST).at(T(0.5, 0.1, 0.02) @ R('Z', 40))
    else:
        for i in range(pick(lod, 7, 4)):
            g += chunk('lump', 0.36, 0.22, 0.14, m.but(relief=None), i, n=pick(lod, 10, 7)).at(T(1.2 * (rnd(i, 1) - 0.5), 0.8 * (rnd(i, 2) - 0.5), 0.06) @ R('Z', 360 * rnd(i, 3)))
    g += grid('soilheap', pick(lod, 7, 4), 1, lambda u, q: (0.62 * q * np.cos(u * math.tau) * (1 + 0.15 * np.sin(u * 19)), 0.30 * q * -np.sin(u * math.tau), 0.16 * (1 - q) ** 1.3 + 0.02), 0.6, 0.3, EARTH, back=False)
    for i in range(3):
        g += lay(bush(i, 0.8, True).at(R('X', 60 * (i - 1)))).at(-0.4 + 0.4 * i, -0.15 * (-1) ** i, 0.03)
    for i in range(pick(lod, 10, 1)):
        g += bloom(i).at(1.3 * (rnd(i, 4) - 0.5), 0.9 * (rnd(i, 5) - 0.5), 0.01)
    return g
STRIPED = [CLOTH.but(stripe=(c, 0.30, 0)) for c in (0x35624a, 0x9a3428)]


def newsstand(v, lod, x):
    """Sloping rack of papers under a little roof, front towards -Y."""
    green = paint(0x2c4a3a, OLD, 0.85)
    w, d, H = 1.30, 0.62, 1.85
    b = pick(lod, 0.008, 0)
    g = Geo()
    papers = [print_(f'paper{i}', edge=0.1, streak=0.1, dirt=0.35) for i in range(3)]
    tray_ = lambda i: T(0, -0.02 - 0.10 * (2 - i), 0.42 + 0.36 * i) @ R('X', -28)

    def row(i, count):
        r = Geo()
        for q in range(count):
            m = (q + i) % 3
            a = (q - (count - 1) / 2) * w / count
            if lod == 0:
                r += box(f'pack{m}', 0.27, 0.05, 0.36, papers[m], skip='+y -z', own=True, d=0.8).at(T(a, 0.0, 0.18) @ R('Z', 2 * (rnd(i, q) - 0.5)))
            else:
                r += card(f'pack{m}.1-', 0.27, 0.36, papers[m], 0.8, back=False).at(a, -0.02, 0)
        return r
    if not x:
        if lod == 2:
            g += box('hull', w, 0.30, H - 0.2, green, d=0.2, skip='-z').at(0, 0.14, (H - 0.2) / 2) + box('lid', w + 0.16, d + 0.14, 0.05, STRIPED[v], d=0.6).at(T(0, 0, H - 0.08) @ R('X', 9))
            for i in (0, 1, 2):
                g += card(f'pack{i}.1-', 0.55, 0.40, papers[i], 0.8, back=False).at(-0.3 + 0.3 * i, -0.03, 0.45 + 0.36 * i)
            return g
        for s in (-1, 1):
            g += box('cheek', 0.03, d, H - 0.12, green, b, grain=2, skip='-z').at(s * w / 2, 0.02, (H - 0.12) / 2)
        g += box('rear', w, 0.02, H - 0.2, green, skip='-z').at(0, d / 2, (H - 0.2) / 2 + 0.07)
        for i in range(3):
            g += box('shelf', w - 0.03, 0.12, 0.025, green, skip='-x +x').at(tray_(i) @ T(0, 0.02, -0.01)) + row(i, 4).at(tray_(i))
        g += box('lid', w + 0.18, d + 0.22, 0.035, STRIPED[v], b).at(T(0, -0.02, H - 0.06) @ R('X', 9))
        g += card('header', w, 0.20, print_('kiosk')).at(T(0, -d / 2 - 0.02, H - 0.32))
        if lod == 0:
            g += box('bundle', 0.42, 0.32, 0.24, LINEN.but(tint=0xbdb49c, relief=tiles('v', 0.02, 0.003, 0.004)), skip='-z').at(T(0.35, -0.55, 0.12) @ R('Z', 14)) + box('cordx', 0.43, 0.02, 0.25, ROPE, skip='-z').at(T(0.35, -0.55, 0.12) @ R('Z', 14))
            g += box('till', 0.20, 0.16, 0.12, RUST.but(paint=0x23292a, cover=0.8), 0.008).at(-0.45, 0.10, 1.60)
        return g
    if lod == 2:
        return box('hull', w, 0.30, H - 0.2, green, d=0.2).at(T(0, 0.2, 0.16) @ R('X', 86) @ T(0, 0, -0.8)) + box('lid', w + 0.16, d + 0.14, 0.05, STRIPED[v], d=0.6).at(T(0.5, -0.8, 0.10) @ R('Z', 30) @ R('X', 9))
    g += box('rear', w, 0.02, H - 0.2, green).at(T(0, 0.75, 0.05) @ R('Z', 5) @ R('X', 88) @ T(0, 0, -0.8)) + box('cheek', 0.03, d, H - 0.12, green, grain=2).at(T(-0.75, 0.25, 0.10) @ R('Z', 80) @ R('Y', 85)) + box('cheek', 0.03, d, H - 0.12, green, grain=2).at(T(0.35, 0.10, 0.20) @ R('Z', 100) @ R('Y', 78))
    g += box('lid', w + 0.18, d + 0.22, 0.035, STRIPED[v]).at(T(0.45, -0.75, 0.14) @ R('Z', 28) @ R('Y', 9) @ R('X', 8)) + card('header', w, 0.20, print_('kiosk')).at(T(-0.55, -0.85, 0.02) @ R('Z', -20) @ R('X', -86))
    for i in range(pick(lod, 16, 5)):
        m = i % 3
        g += grid(f'pack{m}.1-', pick(lod, 2, 1), 1, lambda u, q: ((u - 0.5) * 0.27, (q - 0.5) * 0.36, 0.015 + 0.004 * i + 0.05 * abs(u - 0.5) * (1 + i % 3)), 0.27, 0.36, papers[m], back=False, d=0.8).at(T(2.4 * (rnd(i, 1) - 0.5), -0.5 + 1.8 * (rnd(i, 2) - 0.5), 0) @ R('Z', 360 * rnd(i, 3)))
    return g



KINDS = (Kind('laundry', (2.1, 1.0, 0.35), laundry, 2, end=450, gap=0.8), Kind('ladder', (0.3, 1.6, 0.42), off_wall(ladder, 0.95, 0.88), 2, end=350, gap=0.8), Kind('doghouse', (0.5, 0.5, 0.55), doghouse, 2, end=300, gap=0.6),
         Kind('cafe', (0.85, 0.47, 0.8), off_wall(cafe, 1.02, 1.02), 2, end=300, gap=0.6), Kind('flowerbox', (0.6, 0.32, 0.22), off_wall(flowerbox, 0.24, 0.27), 2, end=250, gap=0.5), Kind('newsstand', (0.75, 0.95, 0.42), off_wall(newsstand, 1.95, 1.95), 2, end=400, gap=0.6))
if __name__ == '__main__':
    finish('yard', *KINDS)
