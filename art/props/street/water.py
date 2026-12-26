"""Wells and water on one sheet: well, trough, hand pump, milk churns."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import *  # noqa: E402,F403
from sl import *  # noqa: E402,F403

FIELD = Mat('field_wall', 1.5, tint=0x9d9482, keep=0.6, edge=0.3, dirt=0.6, moss=0.35, foot=0.15, bump=1.4)
COPING = STONE.but(relief=tiles('v', 0.42, 0.007, 0.012), moss=0.3)
WATER = Mat('zinc', 1.0, tint=0x1d2a26, keep=0.0, contrast=0.3, rough=(0.04, 0.10), bump=0.15, edge=0, dirt=0.2, spread=0.0)
SHINGLE = OLD.but(tint=0x6d6254, relief=tiles('v', 0.24, 0.006, 0.014, other=0.16), moss=0.3)
WOODEN = OAK.but(relief=tiles('v', 0.095, 0.004, 0.005))


def bucket(lod, lying=False):
    r = pick(lod, [(0.105, 0), (0.135, 0.24), (0.12, 0.24), (0.10, 0.06), (0, 0.06)], [(0.105, 0), (0.135, 0.24), (0, 0.18)])
    g = lathe('bucket', r, WOODEN.but(relief=both(tiles('v', 0.085, 0.003, 0.004), bands('u', [0.05, 0.19], 0.03, 0.004))), pick(lod, 9, 6))
    if lying:
        g += under('bucketbase', 0.105, 0, WOODEN.but(relief=None), 9)
    return g + (tube('bail', [(-0.13, 0, 0.23), (-0.09, 0, 0.36), (0.09, 0, 0.36), (0.13, 0, 0.23)], 0.007, RUST, 3) if lod == 0 else Geo())


def curb(lod, top=0.80, low=None):
    """Round stone wall with its coping; low(angle) = share of the height that still stands."""
    n = pick(lod, 16, 9, 6)
    if lod == 2 and not low:
        return lathe('curbfar', [(0.88, 0), (0.90, 0.9), (0, 0.8)], FIELD, 6, d=0.2)
    g = lathe('curb', [(0.86, 0), (0.83, top)], FIELD, n, folds=1)
    g += lathe('curbin', [(0.60, top), (0.60, 0.30)], FIELD, pick(lod, 10, 7, 5), d=0.6)
    if not low:
        g += lathe('coping', [(0.60, top - 0.02), (0.895, top - 0.02), (0.90, top + 0.09), (0.62, top + 0.11), (0.585, top + 0.07), (0.585, top - 0.02)][1:], COPING, n)
        if lod == 0:
            g += grid('deep', 8, 1, lambda u, v: (0.61 * v * np.cos(u * math.tau), 0.61 * v * -np.sin(u * math.tau), 0.31 + 0 * u), 0.5, 0.5, WATER, back=False, d=0.4)
        else:
            g += grid('deep', 6, 1, lambda u, v: (0.61 * v * np.cos(u * math.tau), 0.61 * v * -np.sin(u * math.tau), 0.31 + 0 * u), 0.5, 0.5, WATER, back=False, d=0.4)
        return g

    g += lathe('curbtop', [(0.83, top), (0.60, top)], FIELD, n, d=0.7)

    def cut(p):
        a = np.arctan2(p[:, 1], p[:, 0])
        return np.c_[p[:, :2], p[:, 2] * low(a)]
    return g.map(cut)


def roof_half(lod, side):
    w, h = 1.96, 1.05
    if lod == 2:
        return card('rooffar', w, h, SHINGLE, 0.25)
    n = pick(lod, 4, 1)
    sag = lambda u, v: ((u - 0.5) * w, 0.03 * np.sin(u * math.pi) * (1 - v) * side, v * h - 0.025 * np.sin(u * math.pi))
    return grid('roof', n, pick(lod, 2, 1), sag, w, h, SHINGLE, gap=0.035)


def well(v, lod, x):
    g = Geo()
    beam = lambda key, a, b, r=0.055: bar(key, a, b, r, OLD, pick(lod, 4, 4, 3), OLD if lod == 0 else None, turn=0.5)
    if not x:
        g += curb(lod)
        for s in (-1, 1):
            g += beam('stand', (s * 0.74, 0, 0.78), (s * 0.74, 0, 2.28))
            g += roof_half(lod, 1).at(T(0, s * 0.78, 1.72) @ R('Z', 0 if s < 0 else 180) @ R('X', -48))
        if lod == 2:
            return g
        g += beam('ridge', (-0.98, 0, 2.40), (0.98, 0, 2.40), 0.04)
        g += tube('drum', [(-0.70, 0, 1.52), (0.70, 0, 1.52)], 0.09, OAK.but(relief=ribs('u', 0.022, 0.007, 0.0, 1.0)), pick(lod, 8, 5))
        g += tube('crank', [(0.70, 0, 1.52), (0.96, 0, 1.52), (0.96, -0.10, 1.28), (1.10, -0.10, 1.28)], 0.014, RUST, pick(lod, 4, 3))
        if lod == 0:
            for s in (-1, 1):
                for q in (-1, 1):
                    g += beam('brace', (s * 0.74, 0, 1.78), (s * 0.74, q * 0.42, 2.06), 0.03)
        g += tube('rope', [(0.05, -0.085, 1.52), (0.05, -0.10, 1.26)], 0.011, ROPE, 3)
        return g + bucket(lod).at(0.05, -0.10, 0.92)
    low = lambda a: 0.40 + 0.26 * np.cos(a - 2.4) + 0.09 * np.sin(a * 5)
    if lod == 2:
        return lathe('curbfar', [(0.88, 0), (0.85, 0.5), (0.6, 0.5)], FIELD, 6, d=0.2).map(lambda p: np.c_[p[:, :2], p[:, 2] * (0.75 + 0.35 * np.cos(np.arctan2(p[:, 1], p[:, 0]) - 2.4))]) + roof_half(2, 1).at(T(0.7, -0.9, 0.12) @ R('Z', 30) @ R('X', -78))
    g += curb(lod, low=low)
    for i in range(pick(lod, 13, 4)):
        s = 0.16 + 0.20 * rnd(i, 1)
        a, r = -0.8 + 2.4 * (rnd(i, 2) - 0.5), 0.55 + 0.95 * rnd(i, 3)
        g += chunk('block', s * 1.4, s, s * 0.8, STONE, i, n=pick(lod, 9, 7)).at(T(r * math.cos(a), r * math.sin(a), s * 0.34) @ R('Z', 360 * rnd(i, 4)) @ R('X', 24 * (rnd(i, 5) - 0.5)))
    g += snapped('stand', [(-0.74, 0, 0.1), (-0.80, 0, 0.80)], 0.055, OLD, RAW, 4, 0.2, turn=0.5)
    g += bar('stand', (0.1, -1.0, 0.05), (1.45, -0.45, 0.30), 0.055, OLD, 4, OLD, turn=0.5)
    g += roof_half(lod, 1).at(T(0.55, -1.25, 0.10) @ R('Z', 24) @ R('X', -74)) + roof_half(lod, 1).at(T(-0.95, 0.62, 0.06) @ R('Z', 160) @ R('Y', 8) @ R('X', -60))
    g += tube('drum', [(-0.2, 0.3, 0.42), (1.05, 0.75, 0.15)], 0.09, OAK.but(relief=ribs('u', 0.022, 0.007, 0.0, 1.0)), pick(lod, 8, 5))
    return g + (lay(bucket(lod, True).at(R('X', 95) @ R('Z', 40))).at(1.35, 0.35, 0) if lod == 0 else Geo())


TS = STONE.but(moss=0.35, streak=0.5, foot=0.10)


def trough(v, lod, x):
    hx, hy, H, t = 1.1, 0.42, 0.68, 0.13
    if not x:
        if lod == 2:
            return box('troughfar', 2 * hx, 2 * hy, H, TS, d=0.3, skip='-z').at(0, 0, H / 2)
        b = pick(lod, 0.03, 0)
        g = Geo()
        for s in (-1, 1):
            g += box('long', 2 * hx, t, H, TS, b, own=True, skip='-z').at(T(0, s * (hy - t / 2), H / 2) @ R('Z', 0 if s < 0 else 180))
            g += box('short', t, 2 * hy - 2 * t + 0.08, H - 0.012, TS, 0, grain=1, skip='-z +y -y').at(s * (hx - t / 2 - 0.004), 0, H / 2 - 0.006)
        g += grid('water', 1, 1, lambda u, w: ((u - 0.5) * 2 * (hx - t), (w - 0.5) * 2 * (hy - t), H - 0.09 + 0 * u), 2 * (hx - t), 2 * (hy - t), WATER, back=False, d=0.6)
        if lod == 0:
            g += tube('spout', [(0, 0.40, H - 0.06), (0, 0.40, H + 0.33), (0, 0.33, H + 0.37), (0, 0.17, H + 0.36), (0, 0.14, H + 0.31)], [0.028, 0.026, 0.026, 0.022, 0.02], RUST, 5, up=(1, 0, 0))
        return g
    if lod == 2:
        return box('troughfar', 1.0, 0.7, 0.45, TS, d=0.3, skip='-z').at(T(-0.6, 0, 0.17) @ R('Y', 8)) + box('troughfar', 0.8, 0.6, 0.3, TS, d=0.3, skip='-z').at(T(0.55, 0.1, 0.12) @ R('Z', 20) @ R('Y', -9))
    g = box('long', 0.95, t, H, TS, own=True, skip='-z').at(T(-0.62, -0.36, 0.31) @ R('X', 6)) + box('short', t, 0.58, H - 0.01, TS, grain=1).at(T(-1.02, 0.0, 0.32) @ R('Y', -7))
    g += box('long', 1.15, t, H, TS, own=True).at(T(0.55, -0.62, 0.07) @ R('Z', -14) @ R('X', 86)) + box('long', 1.3, t, H, TS, own=True).at(T(0.35, 0.68, 0.08) @ R('Z', 187) @ R('X', 83))
    for i in range(pick(lod, 14, 4)):
        s = 0.12 + 0.20 * rnd(i, 1)
        g += chunk('lump', s * 1.5, s, s * 0.8, TS, i, n=pick(lod, 9, 7)).at(T(-0.7 + 1.9 * rnd(i, 2), 1.0 * (rnd(i, 3) - 0.5), s * 0.32) @ R('Z', 360 * rnd(i, 4)))
    return g


ROD = STEEL.but(tint=0x9a9b98, rust=0.4, streak=0)
PUMP = [enamel(0x2f4a38, 0.80, rust=0.3, foot=0.06), enamel(0x6a2c24, 0.72, rust=0.35, foot=0.06)]


def handpump(v, lod, x):
    m = PUMP[v]
    n = pick(lod, 9, 6, 4)
    if lod == 2:
        g = lathe(f'pumpfar{v}', [(0.09, 0), (0.085, 1.2), (0, 1.42)], m, 4, d=0.3) + tube(f'armfar{v}', [(0, 0, 1.3), (-0.25, 0, 1.38), (-0.62, 0, 0.80)], 0.02, m, 3, d=0.3) + tube(f'armfar{v}', [(0.06, 0, 0.92), (0.32, 0, 0.88)], 0.03, m, 3, d=0.3)
        return g if not x else lay(g.at(R('Y', 84))).at(0.1, 0, 0)
    up = lathe(f'pump{v}', [(0.17, 0), (0.17, 0.03), (0.085, 0.06), (0.07, 0.12), (0.066, 0.70), (0.09, 0.74), (0.105, 0.80), (0.105, 1.10), (0.13, 1.13), (0.12, 1.18), (0.05, 1.27), (0.03, 1.36), (0, 1.38)], m, n, tol=pick(lod, 0, 0.018))
    up += tube(f'spout{v}', [(0.08, 0, 0.94), (0.24, 0, 0.98), (0.33, 0, 0.95), (0.36, 0, 0.86)], [0.045, 0.036, 0.034, 0.036], m, pick(lod, 7, 4), m, ends='last', tol=pick(lod, 0, 0.03), up=(0, 1, 0))
    up += bar(f'rod{v}', (0, 0, 1.25), (0, 0, 1.52), 0.011, ROD, 3)
    arm = tube(f'arm{v}', [(0.04, 0, 1.51), (-0.12, 0, 1.50), (-0.30, 0, 1.40), (-0.52, 0, 1.08), (-0.62, 0, 0.74)], [0.018, 0.020, 0.018, 0.015, 0.018], m, pick(lod, 5, 3), m, tol=pick(lod, 0, 0.03), flat=1.4, up=(0, 1, 0))
    if lod == 0:
        up += box(f'fork{v}', 0.05, 0.07, 0.30, m, skip='-z').at(T(-0.115, 0, 1.33) @ R('Y', -8))
    base = box('slab', 1.0, 0.9, 0.12, STONE, pick(lod, 0.02, 0), skip='-z', d=0.8).at(0.10, 0, 0.06)
    if not x:
        g = base + (up + arm).at(0, 0, 0.12)
        if lod == 0:
            g += lathe('tub', [(0.16, 0), (0.20, 0.26), (0.185, 0.26), (0.155, 0.10), (0, 0.10)], WOODEN.but(relief=both(tiles('v', 0.09, 0.003, 0.004), bands('u', [0.05, 0.20], 0.03, 0.004))), 9).at(0.36, 0, 0.12)
        return g
    g = base + lathe(f'pump{v}', [(0.17, 0), (0.17, 0.03), (0.085, 0.06), (0.07, 0.12), (0.066, 0.30), (0, 0.24)], m, n, tol=pick(lod, 0, 0.018)).map(lambda p: p + np.c_[0.05 * (p[:, 2] > 0.2), 0 * p[:, 0], 0.05 * np.sin(7 * np.arctan2(p[:, 1], p[:, 0])) * (p[:, 2] > 0.2)]).at(0, 0, 0.12)
    g += lay((up + (under(f'pumpbase{v}', 0.17, 0.3, m, n) if lod == 0 else Geo())).map(lambda p: np.c_[p[:, 0], p[:, 1] + 0.10 * np.clip(p[:, 2] - 0.5, 0, 1) ** 2, np.maximum(p[:, 2], 0.32)]).at(R('Y', 82))).at(-0.05, 0.05, 0.02)
    return g + lay(arm.at(R('X', 88))).at(0.75, 0.75, 0)



TIN = Mat('sheet_galv', 0.7, tint=0xa9adab, keep=0.25, metal=0.8, rough=(0.30, 0.62), rust=0.10, edge=0.5, dirt=0.6, streak=0.2, foot=0.06, relief=bands('u', [0.06, 0.44], 0.03, 0.006))


def churn(lod, seed=0, dent=0.0, lying=False):
    prof = [(0.165, 0), (0.172, 0.02), (0.172, 0.46), (0.155, 0.50), (0.095, 0.585), (0.092, 0.625), (0.118, 0.635), (0.118, 0.675), (0.05, 0.70), (0, 0.70)]
    g = lathe('churn' if lod < 2 else 'churnfar', prof if lod < 2 else [(0.17, 0), (0.15, 0.56), (0, 0.70)], TIN, pick(lod, 12, 7, 4), tol=pick(lod, 0, 0.016), d=pick(lod, 1, 1, 0.25))
    if lod == 0:
        for s in (-1, 1):
            g += tube('lug', [(s * 0.15, 0, 0.50), (s * 0.20, 0, 0.56), (s * 0.18, 0, 0.62), (s * 0.10, 0, 0.61)], 0.010, TIN, 4, up=(0, 1, 0))
    if lying and lod < 2:
        g += under('churnbase', 0.165, 0, TIN.but(relief=None), pick(lod, 12, 7), d=0.6)
    if dent:
        g = g.map(lambda p: p * (1, 1, 1) - np.c_[p[:, 0] * dent * np.exp(-((p[:, 2] - 0.3) / 0.16) ** 2) * (1 + np.sin(3 * np.arctan2(p[:, 1], p[:, 0]) + seed)), p[:, 1] * dent * 1.3 * np.exp(-((p[:, 2] - 0.25) / 0.2) ** 2), 0 * p[:, 0]])
    return g


def churns(v, lod, x):
    at = [(-0.36, 0.05, 0), (0.0, -0.06, 40), (0.36, 0.06, 100)] if v == 0 else [(-0.22, 0.0, 10), (0.20, 0.10, 70)]
    g = Geo()
    if x:
        for i, (a, b, c) in enumerate(at):
            g += lay(churn(lod, i, 0.42, True).at(R('X', 90) @ R('Z', c))).at(T(a * 1.4, b + 0.35 * (-1) ** i, 0) @ R('Z', 60 * i - 40))
        return g
    for i, (a, b, c) in enumerate(at):
        g += churn(lod).at(T(a, b, 0) @ R('Z', c))
    if v == 1 and lod < 2:
        g += lay(churn(lod, lying=True).at(R('X', 90))).at(T(0.0, -0.42, 0) @ R('Z', 75))
    return g


KINDS = (Kind('well', (0.95, 1.25, 0.95), well, 1, end=600), Kind('trough', (1.1, 0.35, 0.42), trough, 1, end=400),
       Kind('handpump', (0.6, 0.8, 0.45), handpump, 2, end=300), Kind('churns', (0.55, 0.35, 0.3), off_wall(churns, 0.2, 0.1), 2, end=240),)
if __name__ == '__main__':
    finish('water', *KINDS)
