"""Graves, wayside cross and milestone, rider on his plinth."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy  # noqa: E402
from common import *  # noqa: E402,F403
from sl import *  # noqa: E402,F403

SLABS = [STONE.but(moss=0.35), GRANITE, STONE.but(tint=0x857f72, moss=0.45, streak=0.5), Mat('lichen_rock', 0.9, tint=0x8b8a7c, keep=0.6, edge=0.3, dirt=0.7, moss=0.75, foot=0.2, bump=1.3)]
WORDS = [print_(f'epitaph{i}', edge=0.3, edge_c=0xb8b2a4, moss=0.35, streak=0.5, dirt=0.7) for i in range(3)]
SOIL = Mat('stone', 0.7, tint=0x4a4030, keep=0.25, edge=0, dirt=0.4, moss=0.8, rough=(0.9, 1.0))


def headstone(v, lod, base=True):
    """Standing stone, its foot at z = 0, front towards -Y."""
    m = SLABS[v]
    up = T(0, 0.06, 0) @ R('X', 90)
    if v == 1:
        b = pick(lod, 0.012, 0)
        g = box('shaft1', 0.13, 0.12, 1.02, m.but(alone=True), b, grain=2, skip='-z').at(0, 0, 0.61) + box('arms1', 0.60, 0.115, 0.13, m, b).at(0, 0, 0.80)
        if lod == 2:
            return g
        g += box('foot1', 0.50, 0.34, 0.22, m, b, skip='-z').at(0, 0, 0.11) + box('foot1b', 0.32, 0.24, 0.14, m, b, skip='-z').at(0, 0, 0.29)
        if lod == 0:
            g += lathe('wreath', [(0.145, -0.03), (0.175, 0.0), (0.145, 0.03), (0.115, 0.0), (0.145, -0.03)], Mat('hay', 0.2, tint=0x3f4a2c, keep=0.2, edge=0, dirt=0.8), 12).at(T(0, -0.09, 0.80) @ R('X', 90))
        return g
    if v == 3:
        g = chunk('boulder', 0.74, 0.24, 1.0, m, 2, n=pick(lod, 22, 13, 8)).at(T(0, 0, 0.42) @ R('Y', 4))
        return g
    w, n = 0.38, pick(lod, 10, 5, 2)
    if v == 0:
        head = [(w * math.cos(math.pi * i / n), 0.62 + w * math.sin(math.pi * i / n)) for i in range(n + 1)]
    else:
        half = n // 2
        side = [(w - 0.38 * (i / half) ** 1.7 * 1.0, 0.70 + 0.36 * math.sin(math.pi / 2 * i / half)) for i in range(half + 1)]
        head = side + [(-a, b) for a, b in side[-2::-1]]
    g = prism(f'slab{v}', [(-w, 0), (w, 0)] + head, 0.12, m.but(alone=True), bev=pick(lod, 0.012, 0)).at(up)
    if lod < 2 and base:
        g += box(f'plinth{v}', 0.90, 0.26, 0.14, m, pick(lod, 0.012, 0), skip='-z').at(0, 0, 0.07)
    if lod < 2:
        g += card(f'words{v}', 0.44, 0.44, WORDS[0 if v == 0 else 2], back=False).at(0, -0.064, 0.34)
    return g


def cover(v, lod):
    """What lies in front of the stone."""
    if v == 3:
        f = lambda a, b: ((a - 0.5) * 1.0, -0.12 - (1 - b) * 1.8, 0.16 * np.sin(a * math.pi) ** 0.7 * np.sin(np.clip(b, 0.02, 0.98) * math.pi) ** 0.5 + 0.015 * noise(np.c_[a * 1.0, b * 1.8, 0 * a], 0.25, 4) - 0.02)
        return grid('mound', pick(lod, 6, 3, 1), pick(lod, 7, 3, 2), f, 1.0, 1.8, SOIL, back=False)
    if lod == 2:
        return Geo() if v == 1 else box(f'ledger{v}', 0.86, 1.60, 0.12, SLABS[v], grain=1, skip='-z +y').at(0, -0.98, 0.06)
    g = box(f'ledger{v}', 0.86, 1.60, 0.10, SLABS[v], pick(lod, 0.014, 0), grain=1, skip='-z').at(T(0, -0.98, 0.09) @ R('Y', 1.5 * (v - 1)))
    g += box(f'kerb{v}', 0.98, 1.72, 0.06, SLABS[v], grain=1, skip='-z').at(0, -0.98, 0.03)
    if v == 1:
        g += card('words1', 0.44, 0.44, WORDS[1], back=False).at(T(0, -0.70, 0.142) @ R('X', -90) @ T(0, 0, -0.22))
    if lod == 0:
        g += lathe('vase', [(0.05, 0), (0.075, 0.09), (0.05, 0.15), (0.065, 0.17), (0.03, 0.15)], RUST, 7).at(0.28, -0.34, 0.14)
    return g


SAND = Mat('stone', 0.7, tint=0xa58a66, keep=0.3, edge=0, dirt=0.25, rough=(0.9, 1.0), bump=1.4)
FIELDSTONE = Mat('lichen_rock', 0.8, tint=0xae9272, keep=0.25, contrast=0.6, edge=0.3, edge_w=0.008, dirt=0.25, moss=0, rough=(0.8, 1.0), bump=0.9)
ADOBE = Mat('stone', 0.9, tint=0xc2ab86, keep=0.2, edge=0.45, edge_w=0.014, dirt=0.35, streak=0.3, rough=(0.88, 1.0), bump=1.2)


def upright(key, w, d, h, seed, lod):
    """Stone as it was found, set on end; a third of it more goes into the ground."""
    return chunk(key, w, d, h * 1.4, FIELDSTONE, seed, n=pick(lod, 24, 12, 7)).at(0, 0, h * 0.3)


def desert(v, lod, x):
    """0 mound of earth and pebbles inside a ring of stones, 1 kerb of mud brick filled with gravel, 2 heap of stones; an unhewn stone stands at the head and one at the feet."""
    high, half, long_ = ((0.20, 0.44, 0.96), (0.13, 0.42, 0.92), (0.24, 0.40, 0.88))[v]
    high *= 0.6 if x else 1
    bed = lambda a, b: ((a - 0.5) * 2 * half * (1 if v == 1 else np.sin(np.clip(b, 0.06, 0.94) * math.pi) ** 0.35), -1.0 + (b - 0.5) * -2 * long_, (0.05 if v == 1 else -0.05) + high * np.sin(np.clip(a, 0, 1) * math.pi) ** 0.8 * np.sin(np.clip(b, 0, 1) * math.pi) ** 0.5 + 0.02 * noise(np.c_[a * 1.0, b * 1.9, 0 * a], 0.22, 4 + v))
    g = grid(f'bed{v}', pick(lod, 6, 4, 2), pick(lod, 9, 5, 2), lambda a, b: bed(1 - a, b), 2 * half, 2 * long_, SAND, back=False)
    if v == 1 and lod == 2:
        g = box('adobefar', 1.10, 2.10, 0.24, ADOBE, skip='-z').at(0, -1.0, 0.05)
    elif v == 1:
        for i, (w, d, a, b) in enumerate(((0.17, 2.10, -0.47, -1.0), (0.17, 2.10, 0.47, -1.0), (0.80, 0.17, 0, -0.03), (0.80, 0.17, 0, -1.97))):
            if x and i == 1:
                continue
            g += box(f'adobe{i // 2}', w, d, 0.34, ADOBE, pick(lod, 0.045, 0), skip='-z').at(T(a, b, 0.0) @ R('Y', (1.5, -2, 0, 0)[i]) @ R('X', (0.8, -0.6, 2, -2)[i]))
    else:
        ring = pick(lod, 16, 7, 0) if v == 0 else pick(lod, 11, 4, 0)
        for i in range(ring):
            q = math.tau * (i + 0.5 * rnd(i, v, 8)) / ring
            s = 0.18 + 0.12 * rnd(i, v, 1)
            off = 1.0 + (0.5 * rnd(i, v, 9) if x and i % 3 == 0 else 0)
            g += chunk('ringstone', s * 1.35, s, s * 1.05, FIELDSTONE, i % 5, n=pick(lod, 13, 6)).at(T(math.cos(q) * half * 1.04 * off, -1.0 + math.sin(q) * long_ * 1.02 * off, s * 0.20) @ R('Z', math.degrees(q) + 90 + 40 * rnd(i, 3)))
    if v == 2:
        for i in range(pick(lod, 20, 4, 0)):
            a, b = rnd(i, 21), rnd(i, 22)
            s = 0.15 + 0.13 * rnd(i, 23)
            g += chunk('ringstone', s * 1.35, s, s * 0.9, FIELDSTONE, i % 5, n=pick(lod, 11, 6)).at(T((a - 0.5) * 1.35 * half, -1.0 + (b - 0.5) * 1.6 * long_, -0.01 + high * math.sin(math.pi * (0.16 + 0.68 * a)) ** 0.8 * math.sin(math.pi * (0.1 + 0.8 * b)) ** 0.5) @ R('Z', 360 * rnd(i, 24)))
    head = ((0.34, 0.11, 0.62), (0.28, 0.09, 0.50), (0.30, 0.15, 0.48))[v]
    feet = ((0.26, 0.10, 0.36), (0.24, 0.08, 0.34), (0.22, 0.12, 0.28))[v]
    y0, y1 = (-0.15, -1.85) if v == 1 else (-0.02, -1.98)
    if x:
        g += lay(upright('headrock', *head, 1 + v, max(lod, 1)).at(R('Y', 20) @ R('X', 84))).at(0.62, -0.35, 0.02)
    else:
        g += upright('headrock', *head, 1 + v, lod).at(T(0.03 * (v - 1), y0, 0) @ R('X', (3, -2, 5)[v]) @ R('Y', (-3, 2, 5)[v]))
    return g + upright('footrock', *feet, 4 + v, max(lod, 1)).at(T(0.04 * (1 - v), y1, 0) @ R('X', (-6, 3, -4)[v]) @ R('Y', (4, -3, -6)[v]))


def grave(v, lod, x):
    if v > 3:
        return desert(v - 4, lod, x)
    if not x:
        lean = R('Y', [1.5, 0, -2.5, 4][v]) @ R('X', [2, 0, -3, 5][v])
        return headstone(v, lod).at(lean) + cover(v, lod)
    m = SLABS[v]
    n = pick(lod, 8, 3, 1)
    cut = 0.26
    g = cover(v, lod) if lod < 2 else Geo()
    if v == 3:
        stump = chunk('boulder', 0.70, 0.24, 0.42, m, 1, n=pick(lod, 14, 9, 7)).at(0, 0, 0.12)
    else:
        stump = box(f'plinth{v}', 0.90, 0.26, 0.14, m, skip='-z').at(0, 0, 0.07) + chunk('stub', 0.66 if v != 1 else 0.2, 0.12, 0.30, m, v, n=pick(lod, 12, 8, 6)).at(0, 0, 0.2)
    if v == 1:
        g += stump + box('shaft1', 0.13, 0.12, 1.02, m.but(alone=True), grain=2, skip='-z' if lod == 2 else '').at(T(0.75, 0.05, 0.075) @ R('Z', 8) @ R('X', 86) @ R('Y', 90))
        g += box('arms1', 0.60, 0.115, 0.13, m).at(T(0.98, 0.10, 0.07) @ R('Z', 96)) if lod else box('arms1', 0.34, 0.115, 0.13, m).at(T(1.02, 0.28, 0.07) @ R('Z', 98)) + box('arms1', 0.24, 0.115, 0.13, m).at(T(1.15, -0.30, 0.065) @ R('Z', 62))
    else:
        g += stump + headstone(v, 2 if lod == 2 else 1, False).map(lambda p: np.c_[p[:, :2], np.maximum(p[:, 2], cut + 0.07 * np.sin(p[:, 0] * 9))]).at(T(0.02, 0.0, 0.07) @ R('Z', 6) @ R('Y', 84) @ T(0, 0, -0.10) @ R('Z', 82))
    for i in range(pick(lod, 9, 3, 0)):
        s = 0.07 + 0.12 * rnd(i, v, 1)
        g += chunk('crumb', s * 1.4, s, s * 0.8, STONE, i, n=pick(lod, 8, 6)).at(T(0.15 + 0.8 * rnd(i, v, 2), 0.8 * (rnd(i, v, 3) - 0.5), s * 0.3) @ R('Z', 360 * rnd(i, 4)))
    return g


ROAD = STONE.but(tint=0xb0a894, moss=0.3, streak=0.45)
CROSS = STONE.but(tint=0xa39a88, moss=0.35, streak=0.5)


def cross_top(lod, z0=1.38):
    """Shaft and arms above z0 with thickened ends."""
    b = pick(lod, 0.015, 0)
    g = box('rood', 0.14, 0.13, 2.60 - z0, CROSS.but(alone=True), b, grain=2, skip='-z').at(0, 0, (2.60 + z0) / 2)
    g += box('roodarm', 0.74, 0.125, 0.14, CROSS, b).at(0, 0, 2.21)
    if lod == 0:
        for s in (-1, 1):
            g += box('knop', 0.07, 0.17, 0.19, CROSS, 0.02).at(s * 0.37, 0, 2.21)
        g += box('knop', 0.07, 0.17, 0.19, CROSS, 0.02).at(T(0, 0, 2.57) @ R('Y', 90))
        g += lathe('halo', [(0.20, -0.025), (0.235, -0.025), (0.235, 0.025), (0.20, 0.025), (0.20, -0.025)], CROSS, 14).at(T(0, 0, 2.21) @ R('X', 90))
        g += tube('corpus', [(0, -0.085, 1.80), (0, -0.095, 2.0), (0, -0.085, 2.18), (0, -0.10, 2.30)], [0.018, 0.034, 0.042, 0.028], IRON.but(tint=0x4c5a50), 5)
        g += tube('corpusarm', [(-0.27, -0.085, 2.27), (0, -0.085, 2.19), (0.27, -0.085, 2.27)], 0.016, IRON.but(tint=0x4c5a50), 4)
    return g


def shrine(v, lod, x):
    b = pick(lod, 0.02, 0)
    if v == 0:
        g = Geo()
        for i in range(pick(lod, 3, 3, 1)):
            w = 0.95 - i * 0.2 if lod < 2 else 0.8
            h = 0.18 if lod < 2 else 0.5
            g += box(f'tread{i}' if lod < 2 else 'treadfar', w, w, h, ROAD, b if i < 2 else 0, skip='-z').at(T(0, 0, h / 2 + i * 0.18) @ R('Z', 90 * i))
        base = box('pier', 0.34, 0.34, 0.74, CROSS, b, grain=2, skip='-z +z')
        head = lambda: box('cap', 0.46, 0.46, 0.10, CROSS, pick(lod, 0.03, 0)).at(0, 0, 1.33)
        if not x:
            g += base.at(0, 0, 0.91) + cross_top(lod).at(0, 0, -0.1 if lod == 2 else 0)
            if lod < 2:
                g += head()
            if lod == 0:
                g += box('niche', 0.16, 0.02, 0.24, Mat('stone', 0.5, tint=0x1c1a17, keep=0.0, edge=0, dirt=0), skip='+y').at(0, -0.172, 0.98) + lathe('lamp', [(0.03, 0), (0.035, 0.07), (0.02, 0.09), (0, 0.10)], paint(0x8a2a20, GLASS, 0.9), 6).at(0, -0.19, 0.54)
            return g
        g += chunk('pierstub', 0.36, 0.36, 0.5, CROSS, 1, n=pick(lod, 14, 9, 5)).at(0, 0, 0.62)
        if lod < 2:
            g += head().at(T(0.98, 0.42, -0.02) @ R('Z', 30) @ R('Y', 72) @ T(0, 0, -1.33)).at(0, 0, 0.22)
        g += lay(cross_top(max(lod, 1)).at(R('X', 88) @ T(0, 0, -1.38))).at(T(0.85, 0.05, 0) @ R('Z', -82))
        for i in range(pick(lod, 12, 4, 0)):
            s = 0.10 + 0.16 * rnd(i, 1)
            g += chunk('crumb', s * 1.4, s, s * 0.8, STONE, i, n=pick(lod, 8, 6)).at(T(0.45 + 0.9 * rnd(i, 2), 1.3 * (rnd(i, 3) - 0.5), s * 0.32) @ R('Z', 360 * rnd(i, 4)))
        return g
    n = pick(lod, 9, 5, 3)
    out = [(-0.20, 0), (0.20, 0), (0.20, 0.60)] + [(0.20 * math.cos(math.pi * i / n), 0.60 + 0.24 * math.sin(math.pi * i / n)) for i in range(1, n)] + [(-0.20, 0.60)]
    red = ROAD.but(paint=0x9a3a2a, cover=0.8, gloss=0.6)
    body = prism('borne', [(-0.20, 0), (0.20, 0), (0.20, 0.52), (-0.20, 0.52)], 0.28, ROAD.but(paint=0xd6cfbc, cover=0.75, gloss=0.8, alone=True), bev=b * 0.7).at(T(0, 0.14, 0) @ R('X', 90))
    top = prism('bornetop', [(-0.20, 0.52), (0.20, 0.52)] + out[2:], 0.28, red, bev=b * 0.7).at(T(0, 0.14, 0) @ R('X', 90))
    if lod < 2:
        body += card('mile', 0.30, 0.30, print_('mile', edge=0.2), back=False).at(0, -0.143, 0.16)
    if not x:
        g = body + top
        return g + (box('bornefoot', 0.56, 0.44, 0.10, ROAD, b, skip='-z').at(0, 0, 0.05) if lod < 2 else Geo())
    g = (box('bornefoot', 0.56, 0.44, 0.10, ROAD, b, skip='-z').at(0, 0, 0.05) if lod < 2 else Geo()) + chunk('stub', 0.40, 0.28, 0.26, ROAD, 2, n=pick(lod, 12, 8, 6)).at(0, 0, 0.14)
    g += lay((body + top).at(R('Z', 78) @ R('X', 86))).at(0.30, 0.02, 0)
    for i in range(pick(lod, 6, 2, 0)):
        s = 0.07 + 0.10 * rnd(i, 1)
        g += chunk('crumb', s * 1.4, s, s * 0.8, STONE, i, n=pick(lod, 8, 6)).at(T(0.2 + 0.7 * rnd(i, 2), 0.8 * (rnd(i, 3) - 0.5), s * 0.3) @ R('Z', 360 * rnd(i, 4)))
    return g


BRONZE = Mat('Metal008', 0.8, tint=0x4f5a48, keep=0.15, metal=0.55, rough=(0.38, 0.72), edge=0.7, edge_c=0x8a7a4e, dirt=0.8, dirt_c=0x1c211a, streak=0.75, streak_c=0x7fa08c, moss=0.0, spread=0.0)


def rider():
    """Horse and rider out of one skin, 3.3 m high, looking along +X, hooves at z = 0."""
    parts = []

    def limb(pts, r, n=14, flat=1.0, up=(0, 1, 0), steps=5):
        p, r = np.asarray(pts, float), np.asarray(r, float)
        t, q = np.arange(len(p)), np.linspace(0, len(p) - 1, (len(p) - 1) * steps + 1)

        def fine(a):
            out = []
            for x in q:
                i = min(int(x), len(p) - 2)
                f = x - i
                a0, a1, a2, a3 = a[max(i - 1, 0)], a[i], a[i + 1], a[min(i + 2, len(p) - 1)]
                out.append(0.5 * (2 * a1 + (a2 - a0) * f + (2 * a0 - 5 * a1 + 4 * a2 - a3) * f * f + (3 * a1 - a0 - 3 * a2 + a3) * f ** 3))
            return np.array(out)
        parts.append(tube('x', fine(p), np.maximum(fine(r), 0.006), BRONZE, n, BRONZE, flat=flat, up=up))

    def ball(at, s, turn=0, axis='Y'):
        g = lathe('x', [(math.sin(math.pi * i / 8), -math.cos(math.pi * i / 8)) for i in range(9)], BRONZE, 14)
        parts.append(g.at(T(*at) @ R(axis, turn) @ S(*s)))
    side = (0, 0, 1)
    limb([(-1.06, 0, 1.44), (-0.90, 0, 1.44), (-0.55, 0, 1.38), (-0.10, 0, 1.34), (0.35, 0, 1.36), (0.68, 0, 1.44), (0.90, 0, 1.50)], [0.13, 0.30, 0.335, 0.33, 0.335, 0.31, 0.16], 20, 1.10, side)
    for s in (-1, 1):
        ball((-0.80, s * 0.15, 1.40), (0.30, 0.17, 0.33), 12)
        ball((0.62, s * 0.15, 1.38), (0.24, 0.15, 0.31), -14)
        ball((0.80, s * 0.09, 1.30), (0.13, 0.11, 0.17))
    limb([(0.60, 0, 1.60), (0.82, 0, 1.82), (1.02, 0, 2.10), (1.14, 0, 2.36), (1.20, 0, 2.48)], [0.30, 0.23, 0.165, 0.13, 0.10], 16, 0.62, (0, 1, 0))
    limb([(1.13, 0, 2.47), (1.26, 0, 2.42), (1.42, 0, 2.24), (1.58, 0, 2.03), (1.66, 0, 1.93)], [0.10, 0.135, 0.105, 0.075, 0.062], 14, 0.72, (0, 1, 0))
    ball((1.655, 0, 1.94), (0.065, 0.055, 0.07), 35)
    ball((1.25, 0, 2.31), (0.12, 0.075, 0.13), 20)
    for s in (-1, 1):
        limb([(1.13, s * 0.055, 2.50), (1.12, s * 0.075, 2.60), (1.15, s * 0.07, 2.70)], [0.032, 0.036, 0.008], 8)
        ball((1.33, s * 0.082, 2.38), (0.03, 0.016, 0.022), 35)
    for i in range(16):
        f = i / 15
        a = np.array([0.60 + 0.56 * f, 0, 1.92 + 0.62 * f - 0.10 * math.sin(f * math.pi)])
        limb([a, a + (-0.05, 0.10, 0.02), a + (-0.06 - 0.03 * (i % 2), 0.155 - 0.03 * f, -0.12), a + (-0.02, 0.17 - 0.05 * f, -0.26 - 0.05 * (i % 3))], [0.03, 0.045, 0.036, 0.008], 7)
    limb([(1.18, 0, 2.58), (1.27, 0.0, 2.53), (1.36, 0.02, 2.40)], [0.03, 0.035, 0.008], 7)

    def leg(s, pts, r):
        limb([(x, s * y, z) for x, y, z in pts], r, 12, 1.0, (0, 1, 0), 4)
        x, y, z = pts[-1]
        px, _, pz = pts[-2]
        a = math.degrees(math.atan2(px - x, pz - z))
        parts.append(lathe('x', [(0, -0.10), (0.098, -0.10), (0.090, -0.03), (0.066, 0.03), (0, 0.04)], BRONZE, 12).at(T(x + 0.02, s * y, z) @ R('Y', a * 0.8)))
    leg(1, [(0.62, 0.17, 1.30), (0.68, 0.19, 1.02), (0.70, 0.19, 0.74), (0.69, 0.19, 0.60), (0.70, 0.19, 0.36), (0.71, 0.19, 0.22), (0.76, 0.19, 0.10)], [0.17, 0.135, 0.082, 0.072, 0.050, 0.060, 0.058])
    leg(-1, [(0.66, 0.17, 1.30), (0.88, 0.19, 1.12), (1.10, 0.19, 1.02), (1.17, 0.19, 0.96), (1.06, 0.19, 0.74), (0.99, 0.19, 0.63), (0.93, 0.19, 0.57)], [0.17, 0.135, 0.085, 0.075, 0.050, 0.060, 0.056])
    leg(1, [(-0.78, 0.18, 1.28), (-0.66, 0.20, 1.00), (-0.80, 0.20, 0.72), (-0.90, 0.20, 0.60), (-0.84, 0.20, 0.36), (-0.82, 0.20, 0.22), (-0.77, 0.20, 0.10)], [0.23, 0.170, 0.085, 0.080, 0.052, 0.062, 0.060])
    leg(-1, [(-0.80, 0.18, 1.28), (-0.78, 0.20, 1.00), (-1.02, 0.20, 0.74), (-1.12, 0.20, 0.62), (-1.10, 0.20, 0.38), (-1.09, 0.20, 0.24), (-1.03, 0.20, 0.10)], [0.23, 0.170, 0.085, 0.080, 0.052, 0.062, 0.060])
    for i in range(7):
        a = (i - 3) / 3
        limb([(-1.06, 0, 1.60), (-1.22, 0.03 * a, 1.60), (-1.36, 0.10 * a, 1.36), (-1.38 + 0.03 * abs(a), 0.13 * a, 0.98), (-1.30 + 0.05 * a, 0.09 * a, 0.62 + 0.05 * (i % 2))], [0.05, 0.07, 0.065, 0.055, 0.010], 8)

    cloth = grid('x', 16, 20, lambda u, w: (-0.62 + 0.98 * u, 0.375 * np.sin((w - 0.5) * math.pi * 1.24) * (1 + 0.05 * np.sin(u * 9)), 1.37 + 0.40 * np.cos((w - 0.5) * math.pi * 1.24) + 0.015 * np.sin(u * 20 + w * 6)), 1, 1, BRONZE, gap=0.035)
    parts.append(cloth)
    limb([(-0.40, 0, 1.80), (-0.10, 0, 1.75), (0.18, 0, 1.80), (0.28, 0, 1.90)], [0.13, 0.17, 0.13, 0.05], 12, 0.6, (0, 1, 0))
    limb([(-0.08, 0, 1.74), (-0.09, 0, 1.92), (-0.06, 0, 2.12), (-0.03, 0, 2.34), (-0.02, 0, 2.47), (0.0, 0, 2.60)], [0.20, 0.185, 0.165, 0.205, 0.16, 0.065], 16, 0.76, (1, 0, 0))
    for i in range(6):
        ball((0.125 + 0.012 * i, 0.055, 1.96 + 0.08 * i), (0.015, 0.02, 0.02))
        ball((0.125 + 0.012 * i, -0.055, 1.96 + 0.08 * i), (0.015, 0.02, 0.02))
    limb([(0.10, 0.12, 2.42), (0.12, 0.0, 2.10), (0.05, -0.17, 1.92)], [0.03, 0.035, 0.03], 6, 0.4, (1, 0, 0))
    limb([(-0.17, 0, 1.93), (0.0, 0.16, 1.92), (0.13, 0, 1.91), (0.0, -0.16, 1.92), (-0.17, 0, 1.93)], [0.03] * 5, 6)
    limb([(0.0, 0, 2.56), (0.0, 0, 2.64)], [0.075, 0.07], 10)
    ball((0.02, 0, 2.76), (0.115, 0.092, 0.145))
    ball((0.065, 0, 2.69), (0.065, 0.062, 0.065))
    limb([(0.115, 0, 2.80), (0.155, 0, 2.74), (0.12, 0, 2.725)], [0.012, 0.022, 0.014], 7)
    limb([(0.12, 0.05, 2.70), (0.135, 0, 2.715), (0.12, -0.05, 2.70)], [0.010, 0.020, 0.010], 6)
    for s in (-1, 1):
        ball((0.0, s * 0.092, 2.75), (0.025, 0.014, 0.035))
        parts.append(lathe('x', [(0, 0.0), (0.105, 0.0), (0.10, 0.03), (0, 0.045)], BRONZE, 14).at(T(-0.02, s * 0.225, 2.47) @ R('X', -s * 14)))
        for i in range(9):
            w = math.tau * i / 9
            limb([(-0.02 + 0.095 * math.cos(w), s * 0.235 + 0.095 * math.sin(w), 2.47), (-0.02 + 0.105 * math.cos(w), s * 0.245 + 0.105 * math.sin(w), 2.39)], [0.014, 0.012], 5, steps=1)
    hat = grid('x', 24, 5, lambda u, w: ((0.10 + 0.14 * w + 0.03 * np.cos(2 * u * math.tau)) * 0.66 * np.cos(u * math.tau), (0.10 + 0.17 * w) * np.sin(u * math.tau), 2.86 + 0.20 * w * abs(np.cos(u * math.tau)) ** 0.8 - 0.015 * w), 1, 1, BRONZE, gap=0.03)
    parts.append(hat)
    ball((0.01, 0, 2.87), (0.115, 0.115, 0.10))
    for s in (-1, 1):
        limb([(-0.04, s * 0.10, 1.80), (0.16, s * 0.33, 1.72), (0.36, s * 0.42, 1.52), (0.32, s * 0.43, 1.30), (0.25, s * 0.42, 1.04), (0.26, s * 0.42, 0.94)], [0.15, 0.128, 0.098, 0.088, 0.062, 0.062], 12)
        limb([(0.33, s * 0.43, 1.42), (0.30, s * 0.43, 1.36)], [0.108, 0.106], 12, steps=1)
        limb([(0.20, s * 0.42, 0.92), (0.34, s * 0.43, 0.89), (0.46, s * 0.44, 0.90)], [0.056, 0.052, 0.030], 9)
        limb([(0.34, s * 0.48, 1.0), (0.35, s * 0.50, 0.84), (0.35, s * 0.38, 0.84), (0.34, s * 0.37, 1.0)], [0.012] * 4, 6, steps=2)
        limb([(0.14, s * 0.36, 1.64), (0.34, s * 0.49, 1.0)], [0.014, 0.014], 6, 0.5)
        limb([(1.60, s * 0.075, 2.0), (1.24, s * 0.115, 2.05), (0.80, s * 0.16, 2.08), (0.48, 0.10, 2.05)], [0.011] * 4, 6)
        limb([(1.60, s * 0.07, 2.0), (1.42, s * 0.105, 2.24), (1.24, s * 0.10, 2.50)], [0.012] * 3, 6)
    limb([(-0.02, 0.22, 2.42), (-0.02, 0.36, 2.18), (0.14, 0.34, 1.98), (0.42, 0.14, 2.03), (0.50, 0.10, 2.04)], [0.095, 0.074, 0.066, 0.050, 0.055], 11)
    limb([(-0.02, -0.22, 2.44), (0.14, -0.42, 2.44), (0.32, -0.50, 2.58), (0.52, -0.56, 2.78), (0.60, -0.58, 2.86)], [0.095, 0.078, 0.066, 0.048, 0.056], 11)
    limb([(0.52, -0.58, 2.83), (0.74, -0.60, 2.94), (1.10, -0.62, 3.14), (1.42, -0.62, 3.36)], [0.022, 0.026, 0.022, 0.008], 6, 0.5)
    limb([(0.56, -0.50, 2.80), (0.66, -0.57, 2.80), (0.70, -0.62, 2.92)], [0.014, 0.02, 0.014], 6)
    limb([(0.02, 0.24, 1.84), (-0.30, 0.44, 1.46), (-0.62, 0.50, 1.10), (-0.86, 0.50, 0.90)], [0.026, 0.028, 0.026, 0.020], 7)
    cape = grid('x', 14, 12, lambda u, w: (-0.10 - 0.78 * (1 - w) ** 0.8 - 0.06 * np.cos((u - 0.5) * 5) + 0.04 * np.sin(u * 30) * (1 - w), (u - 0.5) * (0.36 + 0.46 * (1 - w)), 2.50 - 0.78 * (1 - w) + 0.12 * np.sin((1 - w) * 5 + u) * (1 - w) + 0.028 * np.sin(u * 30 + 1.5) * (1 - w) - 0.35 * abs(u - 0.5) * (1 - w)), 1, 1, BRONZE, gap=0.04)
    parts.append(cape)
    parts.append(box('x', 2.60, 1.02, 0.09, BRONZE).at(0.0, 0, -0.035))
    geo = Geo([p for g in parts for p in g.p])
    V, F = [], []
    for p in geo.p:
        base = sum(len(a) for a in V)
        V.append(p.v)
        F += [[base + i for i in f] for f in p.f]
    for n in [n for n in CHARTS if n == 'x' or n.startswith('x.')]:
        del CHARTS[n]
    me = bpy.data.meshes.new('rider')
    me.from_pydata(np.concatenate(V).tolist(), [], F)
    ob = bpy.data.objects.new('rider', me)
    bpy.context.scene.collection.objects.link(ob)
    k.weld(ob, 0.0001)
    k.modifier(ob, 'REMESH', mode='VOXEL', voxel_size=0.0095, use_smooth_shade=True)
    k.modifier(ob, 'SMOOTH', factor=0.5, iterations=4)
    return ob


def farrider():
    """The same outline out of a few bars."""
    t = lambda pts, r, n=3: tube('farrider', pts, r, BRONZE, n, turn=0.5, d=0.15)
    g = t([(-1.08, 0, 1.44), (-0.80, 0, 1.42), (0.70, 0, 1.42), (0.96, 0, 1.62)], [0.10, 0.38, 0.38, 0.14], 4) + t([(0.62, 0, 1.55), (1.20, 0, 2.52), (1.66, 0, 1.93)], [0.32, 0.16, 0.07])
    for pts in ([(0.62, 0.17, 1.30), (0.70, 0.19, 0.70), (0.74, 0.19, 0)], [(0.66, -0.17, 1.30), (1.17, -0.19, 0.98), (0.95, -0.19, 0.52)], [(-0.78, 0.18, 1.28), (-0.88, 0.20, 0.62), (-0.77, 0.20, 0)], [(-0.80, -0.18, 1.28), (-1.12, -0.20, 0.62), (-1.03, -0.20, 0)]):
        g += t(pts, [0.20, 0.09, 0.07])
    g += t([(-1.05, 0, 1.62), (-1.36, 0, 0.66)], [0.10, 0.08]) + t([(-0.08, 0, 1.60), (-0.04, 0, 2.36), (0, 0, 2.62)], [0.22, 0.27, 0.08], 4)
    g += t([(0, 0, 2.60), (0.02, 0, 2.90), (0.02, 0, 3.04)], [0.10, 0.17, 0.02])
    for s in (-1, 1):
        g += t([(-0.04, s * 0.12, 1.78), (0.36, s * 0.42, 1.48), (0.27, s * 0.42, 0.90)], [0.14, 0.11, 0.07])
    return g + t([(-0.02, -0.20, 2.42), (0.56, -0.57, 2.82), (1.42, -0.62, 3.36)], [0.10, 0.06, 0.02])


PLINTH = STONE.but(tint=0xa8a090, streak=0.6, moss=0.15, relief=tiles('v', 0.62, 0.006, 0.010, other=1.1))
MOULD = STONE.but(tint=0xa8a090, streak=0.6, moss=0.2)
PLATE = BRONZE.but(streak=0.4)
FIELD = Mat('field_wall', 1.5, tint=0x9d9482, keep=0.6, edge=0.3, dirt=0.6, moss=0.15, bump=1.4)


def statue(v, lod, x):
    b, top = pick(lod, 0.03, 0), 2.85
    horse = lambda: farrider() if lod == 2 else soft('rider', rider, BRONZE, (2700, 700), lod)
    g = Geo()
    tiers = [(4.55, 2.86, 0.22, 0.11), (3.90, 2.20, 0.22, 0.33)] if lod < 2 else [(4.55, 2.86, 0.40, 0.20)]
    for i, (w, d, h, z) in enumerate(tiers):
        g += box(f'tier{i}', w, d, h, MOULD, b, skip='-z').at(0, 0, z)
    if not x:
        down = 0.22 if lod == 2 else 0
        g += box('dado', 3.30, 1.60, 1.86, PLINTH, 0 if lod else 0.02, skip='-z +z').at(0, 0, 1.55 - down)
        if lod == 2:
            g += box('cornice', 3.62, 1.90, 0.22, MOULD).at(0, 0, 2.62 - down)
        else:
            for key, w, d, h, z in (('base', 3.62, 1.92, 0.26, 0.57), ('base2', 3.44, 1.74, 0.12, 0.76), ('cornice2', 3.44, 1.74, 0.10, 2.43), ('cornice', 3.70, 1.96, 0.20, 2.58), ('cornice3', 3.40, 1.70, 0.12, 2.74)):
                g += box(key, w, d, h, MOULD, b).at(0, 0, z)
            for s in (-1, 1):
                g += box('tablet', 1.5, 0.05, 0.80, PLATE.but(relief=both(bands('v', [0.08, 0.72], 0.03, 0.006), heap(0.085, 0.010, 1.3, 0.2, 0.4))), pick(lod, 0.012, 0), skip='+y').at(T(0, s * 0.82, 1.60) @ R('Z', 0 if s < 0 else 180))
        if lod == 0:
            for sx in (-1, 1):
                for sy in (-1, 1):
                    g += lathe('bollard', [(0.13, 0), (0.12, 0.05), (0.085, 0.09), (0.075, 0.55), (0.10, 0.60), (0.095, 0.66), (0.05, 0.73), (0, 0.76)], IRON, 9).at(sx * 2.12, sy * 1.28, 0.20)
                g += tube('chain', [(sx * 2.12, -1.28 + 2.56 * i / 6, 0.78 - 0.20 * math.sin(math.pi * i / 6)) for i in range(7)], 0.022, IRON, 4)
            for sy in (-1, 1):
                g += tube('chain', [(-2.12 + 4.24 * i / 8, sy * 1.28, 0.78 - 0.26 * math.sin(math.pi * i / 8)) for i in range(9)], 0.022, IRON, 4)
        return g + horse().at(-0.10, 0, top + 0.03 - down)
    low = lambda p: np.c_[p[:, :2], np.where(p[:, 2] > 1.0, 0.72 + 0.24 * np.cos(p[:, 0] * 0.9 + 1.2) + 0.10 * np.sin(p[:, 0] * 5 + p[:, 1] * 3), np.minimum(p[:, 2], 0.44))]
    n = pick(lod, 9, 5, 2)
    for s in (-1, 1):
        g += grid('dado.1', n, 1, lambda u, w: ((u - 0.5) * 3.3, 0 * u - 0.8, 0.62 + 1.86 * w), 3.3, 1.86, PLINTH, back=False).map(low).at(R('Z', 0 if s < 0 else 180))
        g += grid('dado.0', 3 if lod < 2 else 1, 1, lambda u, w: ((u - 0.5) * 1.6, 0 * u - 1.65, 0.62 + 1.86 * w), 1.6, 1.86, PLINTH, back=False).map(low).at(R('Z', 90 * s))
    if lod < 2:
        g += grid('core', pick(lod, 10, 5), pick(lod, 5, 2), lambda u, w: ((u - 0.5) * 3.3, (w - 0.5) * 1.6, 2.0 + 0 * u), 3.3, 1.6, FIELD, back=False).map(lambda p: np.c_[p[:, :2], low(p)[:, 2] - 0.02 - 0.18 * np.clip(1 - abs(p[:, 1]) / 0.8, 0, 1) + 0.12 * noise(p, 0.5, 2) * (abs(p[:, 1]) < 0.79) * (abs(p[:, 0]) < 1.64)])
        g += box('base', 3.62, 1.92, 0.26, MOULD, b).at(0, 0, 0.57)
    g += lay(horse().at(R('Z', 28) @ R('X', 97) @ T(0, 0, -1.0))).at(0.4, -1.95, -0.02)
    for i in range(pick(lod, 26, 9, 2)):
        s = 0.22 + 0.42 * rnd(i, 1) ** 2
        a = math.tau * rnd(i, 2)
        g += chunk('block', s * 1.5, s, s * 0.8, MOULD, i, n=pick(lod, 11, 8, 6)).at(T(math.cos(a) * (1.4 + 1.3 * rnd(i, 3)), math.sin(a) * (1.0 + 0.9 * rnd(i, 4)), s * 0.32 + (0.22 if i % 3 == 0 else 0)) @ R('Z', 360 * rnd(i, 5)) @ R('X', 30 * (rnd(i, 6) - 0.5)))
    return g


KINDS = (Kind('grave', (0.42, 0.55, 0.12), grave, 7, end=350, topple=True), Kind('shrine', (0.45, 1.3, 0.45), shrine, 2, end=700, topple=True), Kind('statue', (2.1, 3.1, 1.25), statue, 1, end=1200, lift=8))
if __name__ == '__main__':
    finish('stones', *KINDS)
