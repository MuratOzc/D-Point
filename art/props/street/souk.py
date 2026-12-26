"""Desert things: clay jars, wares of the souk, hanging rugs, goat hair tent, palm fence, camel bones."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import *  # noqa: E402,F403
from market import CHEESE, ORANGES, SACKS, pile, tray  # noqa: E402
from sl import *  # noqa: E402,F403

CLAY = Mat('old_sandstone_02', 0.8, tint=0xb0754a, keep=0.15, edge=0.35, edge_w=0.008, dirt=0.6, streak=0.35, foot=0.10, foot_c=0xb09a72, spread=0.14, rough=(0.7, 0.95), bump=0.35)
PALE = CLAY.but(tint=0xcdb088)
PALM = Mat('palm_tree_bark', 0.7, turn=True, tint=0x8a7354, keep=0.5, edge=0.2, dirt=0.7)
FROND = Mat('reed_roof_03', 0.7, turn=True, tint=0xb59a66, keep=0.4, edge=0, dirt=0.3, spread=0.25, streak=0.2, alone=True)
GOAT = Mat('hessian_230', 0.6, tint=0x3a2e26, keep=0.0, contrast=0.5, edge=0, dirt=0.3, rough=(0.85, 1.0), spread=0.05, stripe=(0x57432f, 0.52, 1))
RUGS = [print_(f'rug{i}', edge=0, dirt=0.5, streak=0.25) for i in range(5)]
WOOL = [Mat('wool_boucle', 0.3, tint=c, keep=0.0, edge=0, dirt=0.6, rough=(0.85, 1.0), stripe=(d, 0.16, 0)) for c, d in ((0x8e2f22, 0xd8b070), (0x2f4a63, 0xa8442c), (0xb98235, 0x5a1f22))]


def jar(lod, kind, lying=False):
    """0 big amphora with two ears, 1 round water jar, 2 slim jug."""
    prof = [[(0.10, 0), (0.17, 0.05), (0.29, 0.30), (0.30, 0.46), (0.20, 0.68), (0.115, 0.76), (0.12, 0.82), (0.155, 0.86), (0.14, 0.86), (0.09, 0.78), (0, 0.70)],
            [(0.12, 0), (0.20, 0.06), (0.275, 0.24), (0.25, 0.40), (0.13, 0.52), (0.12, 0.57), (0.16, 0.61), (0.14, 0.61), (0.09, 0.54), (0, 0.50)],
            [(0.07, 0), (0.12, 0.05), (0.165, 0.20), (0.13, 0.34), (0.065, 0.42), (0.06, 0.48), (0.085, 0.51), (0.07, 0.51), (0.04, 0.46), (0, 0.42)]][kind]
    m = [CLAY, PALE, CLAY.but(tint=0x9a5c3a)][kind].but(relief=bands('u', [[0.62, 0.68], [0.40, 0.46], [0.30]][kind], 0.022, 0.005))
    n = pick(lod, [11, 10, 8][kind], [6, 5, 4][kind])
    if lod == 1:
        prof = [prof[i] for i in (0, 2, 3, 5, 7)] + [(0, prof[7][1] - 0.02)]
    if lod == 2:
        return lathe(f'jarfar{kind}', [(prof[1][0] * 0.9, 0), (prof[2][0] * 1.08, prof[3][1] * 0.85), (0, prof[7][1] * 1.08)], m, 4 if kind == 0 else 3, d=0.3)
    g = lathe(f'jar{kind}', prof, m, n)
    if lying:
        g += under('jarbase', prof[0][0], 0, m.but(relief=None), n)
    if lod == 0 and kind != 1:
        h = prof[5]
        for s in (-1, 1) if kind == 0 else (1,):
            r = prof[4]
            g += tube(f'ear{kind}', [(s * h[0], 0, h[1] + 0.02), (s * (r[0] + 0.05), 0, h[1] + 0.01), (s * (r[0] + 0.055), 0, r[1] - 0.04), (s * (r[0] + 0.02), 0, r[1] - 0.10)], 0.016, m.but(relief=None), 4, up=(0, 1, 0))
    return g


def shards(lod, m, n, seed, reach):
    g = Geo()
    for i in range(n):
        s = 0.16 + 0.16 * rnd(seed, i, 1)
        q = lambda a, b, s=s: ((a - 0.5) * s, (b - 0.5) * s * (0.6 + 0.5 * a), 0.02 + 0.09 * np.sin(np.clip(a, 0, 1) * math.pi) + 0.03 * np.sin(np.clip(b, 0, 1) * math.pi))
        g += grid('potsherd', pick(lod, 2, 1), pick(lod, 2, 1), q, 0.32, 0.32, m, gap=0.014).at(T(reach * (rnd(seed, i, 2) - 0.5) * 2, reach * 0.7 * (rnd(seed, i, 3) - 0.5) * 2, 0) @ R('Z', 360 * rnd(seed, i, 4)) @ R('X', 25 * (rnd(seed, i, 5) - 0.5)))
    return g


def jars(v, lod, x):
    at = [(-0.42, -0.05, 0), (0.16, 0.14, 1), (0.52, -0.16, 2), (-0.02, -0.28, 2)][:2 + v]
    g = Geo()
    for i, (a, b, q) in enumerate(at):
        m = [CLAY, PALE, CLAY][q]
        if x:
            if i == 0:
                bite = lambda p: np.c_[p[:, :2], np.minimum(p[:, 2], 0.30 + 0.12 * np.sin(2 * np.arctan2(p[:, 1], p[:, 0])) + 0.05 * np.sin(5 * np.arctan2(p[:, 1], p[:, 0])))]
                g += jar(max(lod, 1), 0).map(bite).at(a, b, 0)
            elif i == 1 and lod < 2:
                g += lay(jar(1, 1, True).at(R('X', 96) @ R('Z', 40))).at(T(0.55, 0.25, 0) @ R('Z', 40))
            continue
        if v == 2 and i == 2:
            g += lay(jar(lod, 1, True).at(R('X', 94))).at(T(0.45, 0.02, 0) @ R('Z', 55))
        else:
            g += jar(lod, q).at(T(a, b, 0) @ R('Z', 35 + 70 * i))
    if x:
        g += shards(lod, CLAY, pick(lod, 9, 5, 3), v, 0.75)
    return g


SPICE = [Mat('stone', 0.4, tint=c, keep=0.0, contrast=0.5, edge=0, dirt=0.15, rough=(0.8, 1.0), spread=0) for c in (0xd49a34, 0xa63a20, 0x6f7a34, 0xddc99a)]


def basket(lod, i, lying=False):
    r = 0.25
    n = pick(lod, 10, 6, 3)
    g = lathe('basket', [(r * 0.78, 0), (r, 0.30), (r * 1.05, 0.34), (r * 0.94, 0.32)] if lod == 0 else [(r * 0.78, 0), (r * 1.02, 0.34)], WICKER, n)
    return g + lathe(f'spice{i}', [(r * 0.94, 0.32), (r * 0.5, 0.38), (0, 0.45)] if lod == 0 else [(r * 1.02, 0.34), (0, 0.45)], SPICE[i], n) + (under('basketbase', r * 0.78, 0, WICKER, n) if lying else Geo())


def flour(lod, key='flour', m=SACKS):
    prof = [(0.20, 0.0), (0.27, 0.10), (0.26, 0.30), (0.13, 0.46), (0.085, 0.50), (0.14, 0.60), (0, 0.57)] if lod == 0 else [(0.21, 0), (0.27, 0.28), (0.10, 0.5), (0, 0.58)] if lod == 1 else [(0.25, 0), (0.25, 0.3), (0, 0.55)]
    return lathe(key, prof, m, pick(lod, 10, 6, 3), wave=lambda a, z: 0.06 * math.sin(3 * a + z * 7) + 0.03 * math.sin(5 * a))


def roll(lod, i, L=1.85):
    end = Mat('wool_boucle', 0.2, tint=0x8a6a4a, keep=0, edge=0, relief=heap(0.03, 0.004, order=0), rough=(0.9, 1.0))
    return bar(f'roll{i % 3}', (-L / 2, 0, 0), (L / 2, 0, 0), 0.135, WOOL[i % 3], pick(lod, 9, 6, 4), end if lod < 2 else None)


def wares(v, lod, x):
    g = Geo()
    if x:
        if v == 0:
            for i in range(pick(lod, 4, 4, 2)):
                m = lay(basket(max(lod, 1), i, True).at(R('X', 80 + 18 * i))) if i % 2 else basket(max(lod, 1), i).map(lambda p: p * (1.15, 1.1, 0.35))
                g += m.at(T(-0.85 + i * 0.6, 0.3 * (-1) ** i, 0) @ R('Z', 80 * i))
                if lod < 2:
                    g += grid(f'spice{i}', pick(lod, 6, 4), 1, lambda u, w: (0.42 * w * np.cos(u * math.tau) * (1 + 0.2 * np.sin(u * 19)), 0.32 * w * -np.sin(u * math.tau), 0.07 * (1 - w) ** 1.5 + 0.02), 0.5, 0.25, SPICE[i], back=False).at(-0.8 + i * 0.58, -0.45 + 0.2 * (i % 2), 0)
            return g
        if v == 1:
            for i in range(pick(lod, 4, 3, 2)):
                g += flour(max(lod, 1)).map(lambda p: p * (1.35, 1.2, 0.42)).at(T(-0.8 + i * 0.52, 0.25 * (-1) ** i, 0) @ R('Z', 100 * i))
            if lod < 2:
                g += grid('meal', 8, 1, lambda u, w: (0.9 * w * np.cos(u * math.tau) * (1 + 0.2 * np.sin(u * 19)), 0.6 * w * -np.sin(u * math.tau), 0.10 * (1 - w) ** 1.4 + 0.02), 0.8, 0.4, SPICE[3], back=False).at(0.1, -0.35, 0)
            return g
        if v == 2:
            for i in range(pick(lod, 4, 3, 2)):
                g += roll(lod, i).map(lambda p: p + np.c_[0 * p[:, 0], 0.16 * np.sin(p[:, 0] * 1.9), 0 * p[:, 0]]).at(T(0.2 * (i % 2), -0.65 + 0.42 * i, 0.12) @ R('Z', [12, -18, 30, -6][i]))
            if lod < 2:
                g += grid('open0', pick(lod, 6, 3), 1, lambda u, w: ((u - 0.5) * 1.5, (w - 0.5) * 1.3, 0.015 + 0.05 * np.sin(u * 14) ** 2 + 0.25 * np.clip(u - 0.85, 0, 1)), 1.0, 1.1, RUGS[0], back=False).at(T(-0.3, -0.6, 0) @ R('Z', -12))
            return g
        if lod == 2:
            return box('trayfar0', 0.60, 0.46, 0.22, ORANGES, skip='-z', d=0.3).at(-0.4, 0, 0.11) + box('trayfar1', 0.60, 0.46, 0.22, FIGS, skip='-z', d=0.3).at(T(0.4, 0.1, 0.11) @ R('Z', 40))
        for i in range(pick(lod, 3, 2)):
            g += lay(tray(max(lod, 1), [ORANGES, FIGS][i % 2], ['o', 'fig'][i % 2], base=True).at(R('X', [98, 10, 170][i]))).at(T(-0.6 + i * 0.6, 0.1, 0) @ R('Z', 50 * i))
        for i in range(pick(lod, 16, 6)):
            g += lathe('orange', [(0, 0), (0.042, 0.03), (0.034, 0.066), (0, 0.08)], Mat('stone', 0.5, tint=0xd27a22, keep=0, edge=0, dirt=0.3, rough=(0.3, 0.55)), 5).at(2.2 * (rnd(i, 1) - 0.5), 1.3 * (rnd(i, 2) - 0.5), 0)
        return g
    if v == 0:
        for i in range(4):
            g += basket(lod, i).at(T(-0.80 + i * 0.53, 0.14 * (-1) ** i, 0) @ R('X', 6))
        if lod == 0:
            g += lathe('scoop', [(0.05, 0), (0.06, 0.05), (0, 0.045)], BRASS, 6).at(T(-0.80, 0.10, 0.44) @ R('X', 70)) + basket(1, 0).at(T(0.02, -0.38, 0) @ S(0.7, 0.7, 0.8))
    elif v == 1:
        for i in range(5):
            a = -0.72 + (i % 3) * 0.6 + (0.3 if i > 2 else 0)
            if lod == 2:
                g += flour(2).at(a, 0.1, 0.36 if i > 2 else 0) if i != 1 else Geo()
            else:
                g += (flour(lod, f'flour{i % 2}', [SACKS, LINEN.but(tint=0xc9bb98)][i % 2])).at(T(a, 0.14 * (-1) ** i + (0.08 if i > 2 else 0), 0.38 if i > 2 else 0) @ R('Z', 77 * i) @ (R('X', 7) if i > 2 else R('X', 0)))
    elif v == 2 and lod == 2:
        for i in range(3):
            g += box(f'rollfar{i}', 1.85, 0.87 - 0.29 * i, 0.25, WOOL[i], skip='-z', d=0.3).at(0, 0, 0.125 + 0.24 * i)
    elif v == 2:
        for i in range(6):
            row = 0 if i < 3 else 1 if i < 5 else 2
            b = (i - 1 if i < 3 else i - 3.5 if i < 5 else 0) * 0.29
            g += roll(lod, i).at(T(0.06 * (rnd(i) - 0.5), b, 0.135 + row * 0.24) @ R('Z', (rnd(i, 2) - 0.5) * 5) @ R('X', 60 * i))
    else:
        for i in range(4):
            a, z = -0.70 + (i % 3) * 0.70, 0.19 if i == 3 else 0
            m, key = [(ORANGES, 'o'), (FIGS, 'fig'), (LIMES, 'lime'), (FIGS, 'fig')][i]
            if i == 3:
                a, z = -0.34, 0.20
            if lod == 2:
                g += box(f'trayfar{i % 3}', 0.60, 0.46, 0.22, m, skip='-z', d=0.3).at(a, 0, 0.11 + z)
                continue
            g += tray(lod, m, key).at(T(a, 0, z) @ R('Z', 90 + (rnd(i) - 0.5) * 8))
    return g


FIGS, LIMES = pile(0x5a3a46, 0.07), pile(0x8a9a38, 0.065)


def rug(v, lod, x):
    hx, H = 1.0, 2.2
    if x:
        f = lambda u, w: ((u - 0.5) * 2 * hx + 0.10 * np.sin(w * 6), -0.55 + 1.15 * w + 0.08 * np.sin(u * 8), 0.02 + 0.22 * abs(np.sin(w * 9 + u * 2)) ** 2 * (0.5 + 0.5 * np.sin(u * 7 + 1)) + 0.10 * np.exp(-((w - 0.7) / 0.12) ** 2))
        g = grid(f'rug{v}', pick(lod, 9, 5, 2), pick(lod, 12, 6, 3), f, 2 * hx, H, RUGS[v], gap=0.01)
        return g + bar('rod', (-1.0, 0.55, 0.03), (1.15, 0.35, 0.03), 0.022, PALM, pick(lod, 5, 3, 3))
    f = lambda u, w: ((u - 0.5) * 2 * hx, -0.035 - 0.022 * np.sin(u * 17 + v) * (1.15 - w) + 0.012 * np.sin(w * 7), 0.04 + (H - 0.04) * w - 0.02 * np.sin(u * math.pi * 3) ** 2)
    g = grid(f'rug{v}', pick(lod, 9, 4, 1), pick(lod, 5, 2, 1), f, 2 * hx, H, RUGS[v], gap=0.012)
    g += bar('rod', (-1.10, -0.03, H), (1.10, -0.03, H), 0.022, PALM, pick(lod, 6, 4, 3), PALM if lod == 0 else None)
    if lod == 0:
        n = 24
        fringe = lambda u, w: ((u - 0.5) * 2 * hx, -0.035 - 0.022 * np.sin(u * 17 + v) * 1.15, 0.045 - 0.055 * (1 - w) * (0.6 + 0.4 * np.sin(u * 190)))
        g += grid('fringe', n, 1, fringe, 2.0, 0.06, LINEN)
        for i in range(5):
            g += lathe('loop', [(0.032, -0.014), (0.032, 0.014)], LINEN, 6).at(T(-0.9 + 0.45 * i, -0.03, H) @ R('Y', 90))
    return g


def blacktent(v, lod, x):
    hx, H, hz = 5.2, 2.5, 2.7
    op = v == 1
    nx, ny = pick(lod, 12, 6, 2 if op else 3), pick(lod, 4, 2, 1)

    def ridge(a):
        t = (a / hx * 1.5 + 1.5) % 1.0
        q = np.minimum(t, 1 - t) * 2
        return H * (0.74 + 0.26 * (1 - q) ** 1.6) * (1 - 0.16 * (a / hx) ** 2)
    if x:
        f = lambda u, w: ((u - 0.5) * 2 * hx * 0.98 + 0.15 * np.sin(w * 8), (w - 0.5) * 2 * hz * 0.92, 0.05 + 0.55 * np.exp(-((u * 3 % 1 - 0.5) / 0.22) ** 2) * np.sin(np.clip(w, 0.02, 0.98) * math.pi) ** 1.5 + 0.16 * abs(np.sin(u * 23 + w * 9)) * np.sin(np.clip(w, 0.02, 0.98) * math.pi))
        g = grid('goat', nx, ny * pick(lod, 3, 2, 1), f, 2 * hx, 5.6, GOAT, back=False, d=0.5)
        if lod < 2:
            for i, (a, b, yaw) in enumerate(((-3.2, -1.9, 12), (0.6, -2.4, -20), (2.6, 1.6, 70), (3.9, -1.2, 40))):
                g += snapped('pole', [(-0.8, 0, 0.05), (0.8, 0, 0.10)], 0.045, PALM, RAW, pick(lod, 6, 4), 0.2, i).at(T(a, b, 0.03 if i != 2 else 0.35) @ R('Z', yaw))
            g += grid('rugfloor0', pick(lod, 6, 3), 2, lambda u, w: ((u - 0.5) * 2.0, (w - 0.5) * 1.3, 0.02 + 0.10 * np.sin(u * 9) ** 2), 2.0, 1.3, RUGS[0], back=False).at(T(-1.6, -2.55, 0) @ R('Z', 10))
        return g
    g = Geo()
    for s in (-1, 1):
        def roof(u, w, s=s):
            a = (u - 0.5) * 2 * hx
            low = (1.50 if op and s < 0 else 0.42) + 0.10 * np.sin(a * 2.1 + s)
            q = 1 - w
            return a, s * q * (hz - 0.25), low + (ridge(a) - low) * w ** 1.3
        g += grid('goat', nx, ny, (lambda u, w: roof(1 - u, w)) if s > 0 else roof, 2 * hx, 2.8, GOAT, back=lod == 0 or op, gap=0.02, d=0.5)
    def end(u, w, s):
        q = abs(2 * u - 1)
        low = np.where(op & ((2 * u - 1) * s < 0), 1.50, 0.42)
        return (u - 0.5) * 2 * (hz - 0.30), -hx + 0.08 - 0.25 * (1 - w) + 0.05 * np.sin(u * 17) * (1 - w), w * (low - 0.06 + (ridge(hx) - low) * (1 - q) ** 1.3)
    for s in (-1, 1):
        g += grid('gable', pick(lod, 4, 2, 2), 1, lambda u, w: end(u, w, s), 2 * hz, 2.0, GOAT.but(tint=0x4a3a2c), back=op, d=0.5).at(R('Z', 90 * s))
    skirt = [Mat('wool_boucle', 0.35, tint=c, keep=0, edge=0, dirt=0.6, stripe=(d, 0.5, 0), foot=0.1, foot_c=0xb09a72) for c, d in ((0x7a4a30, 0xb08a5a), (0x6a3026, 0xa8865c))]
    wall = lambda u, w: ((u - 0.5) * 2 * hx * 0.985, -hz + 0.30 + 0.07 * np.sin(u * 41) * (1 - w * 0.6), w * 0.62)
    for i, s in enumerate((0, 180)):
        if op and s == 0:
            continue
        g += grid(f'skirt{i}', pick(lod, 9, 3, 1), 1, wall, 2 * hx, 0.62, skirt[i], back=op, d=0.6).at(R('Z', s))
    if lod == 2:
        return g
    for a in (-hx, -hx / 3, hx / 3, hx):
        for s in (-1, 1):
            up = 1.50 if op and s < 0 else 0.44
            if lod == 0:
                g += bar('guy', (a, s * (hz - 0.27), up), (a * 1.03, s * (hz + 0.75), 0.02), 0.012, ROPE, 3)
                g += bar('peg', (a * 1.03, s * (hz + 0.80), -0.02), (a * 1.03, s * (hz + 0.70), 0.18), 0.025, PALM, 3)
            if op and s < 0:
                g += bar('pole', (a * 0.98, -hz + 0.27, 0), (a * 0.98, -hz + 0.27, 1.56), 0.045, PALM, pick(lod, 5, 3))
    for a in (-hx * 0.66, 0, hx * 0.66) if op and lod == 0 else ():
        g += bar('mast', (a, 0, 0), (a, 0, float(ridge(np.array(a))) - 0.03), 0.055, PALM, 5)
    if op:
        for i in range(3):
            g += grid(f'rugfloor{i}', pick(lod, 3, 1), 1, lambda u, w: ((u - 0.5) * 2.3, (w - 0.5) * 1.6, 0.03 + 0.015 * np.sin(u * 9)), 2.0, 1.3, RUGS[i], back=False).at(T(-3.1 + i * 2.9, -0.8, 0) @ R('Z', (i - 1) * 6))
        if lod == 0:
            for i in range(3):
                g += box(f'cushion{i % 3}', 0.62, 0.40, 0.18, WOOL[i % 3], skip='-z').at(T(-3.4 + 2.9 * i, 0.35, 0.12) @ R('Z', 20 * (rnd(i) - 0.5)))
            g += lathe('tray', [(0.30, 0), (0.33, 0.03), (0, 0.01)], BRASS, 9).at(-0.2, -0.9, 0.06) + lathe('pot', [(0.05, 0), (0.09, 0.05), (0.05, 0.14), (0.025, 0.17), (0, 0.22)], BRASS, 6).at(-0.2, -0.9, 0.08)
            g += jar(1, 0).at(3.9, 0.8, 0)
    return g


def palmfence(v, lod, x):
    """Fronds lashed side by side into a dense mat, with single ones sticking out of it."""
    hx, H = 1.6, 1.3
    low = [1.0, 0.92, 0.5][v]
    n, m = pick(lod, 16, 8, 3), pick(lod, 11, 4, 0)
    mat = FROND.but(relief=tiles('u', 0.075, 0.010, 0.012, other=1.3))
    edge = lambda u: H * low * (0.74 + 0.10 * np.sin(u * 9 + v * 2) + 0.13 * np.sin(u * 47 + v) * (1 if lod < 2 else 0))
    g = Geo()
    if x:
        f = lambda u, w: ((u - 0.5) * 2 * hx + 0.12 * np.sin(w * 7), (w - 0.5) * 1.1 + 0.08 * np.sin(u * 13), 0.03 + 0.10 * abs(np.sin(u * 8 + v)) * np.sin(w * math.pi) + 0.03 * np.sin(u * 31) ** 2)
        g += grid('mat', n // 2 + 1, pick(lod, 2, 1, 1), f, 2 * hx, H, mat, back=False)
    else:
        f = lambda u, w: ((u - 0.5) * 2 * hx, 0.035 * np.sin(u * 14 + v) + 0.03 * np.sin(u * 41) - 0.05 * w ** 2, edge(u) * w - 0.05 * (1 - w))
        g += grid('mat', n, 1, f, 2 * hx, H, mat, gap=0.03)
    for i in range(m):
        r = lambda q: rnd(v, i, q)
        a, t, w, lean = -hx + 2 * hx * (i + 0.5) / m, H * low * (0.85 + 0.35 * r(1)), 0.16, (r(2) - 0.5) * 0.5
        if x:
            q = lambda u, s: ((s - 0.5) * 1.2, (0.5 - u) * w * (1 - 0.6 * s), 0.10 + 0.04 * (i % 3) + 0.12 * np.sin(s * math.pi) * r(5))
            g += grid(f'frond{i % 4}', 1, pick(lod, 2, 1), q, 0.22, 1.3, FROND).at(T(a * 0.9, 1.1 * (r(6) - 0.5), 0) @ R('Z', 80 * (r(7) - 0.5) + 90 * (i % 2)))
            continue
        y = 0.075 * (-1) ** i
        q = lambda u, s: (a - (u - 0.5) * (-1) ** i * w * (1 - 0.6 * s) + lean * s ** 1.5, y - 0.12 * s ** 2 * (r(3) - 0.5) + 0.02 * (1 - abs(2 * u - 1)), t * s - 0.03)
        g += grid(f'frond{i % 4}', 1, pick(lod, 2, 1), q, 0.22, 1.3, FROND)
    if x or lod == 2 or v == 2:
        return g
    for z in (0.30, 0.72):
        for s in (-1, 1) if lod == 0 else (-1,):
            g += bar('lath', (-hx, s * 0.085, z), (hx, s * 0.085, z + 0.03), 0.018, PALM, 4 if lod == 0 else 3)
    return g


KINDS = (Kind('jars', (0.75, 0.45, 0.5), jars, 3, end=300), Kind('wares', (1.1, 0.45, 0.6), wares, 4, end=300), Kind('rug', (1.0, 1.1, 0.05), rug, 5, end=400), Kind('blacktent', (5.2, 1.25, 2.7), blacktent, 2, end=1400, gap=2, lift=10),
         Kind('palmfence', (1.6, 0.65, 0.12), palmfence, 3, end=400),)
if __name__ == '__main__':
    finish('souk', *KINDS)
