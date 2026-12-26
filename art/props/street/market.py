"""Market stalls with their goods; crates and drums, military and civil."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import *  # noqa: E402,F403
from sl import *  # noqa: E402,F403

BOARDS = Mat('planks', 1.3, tint=0x9a8466, keep=0.5, edge=0.6, edge_w=0.005, dirt=0.7, spread=0.16, streak=0.25)
PINE = Mat('RawWood', 0.8, tint=0xb89a6c, keep=0.5, edge=0.5, edge_w=0.005, dirt=0.7, spread=0.16, streak=0.2)
OLIVE = PINE.but(paint=0x5a6040, cover=0.86, gloss=0.65)
CLOTH = Mat('terlenka', 0.5, tint=0xe2dac4, keep=0.05, edge=0, dirt=0.4, streak=0.45, rough=(0.8, 0.98), spread=0.04)
AWNING = [CLOTH.but(stripe=(c, 0.30, 0)) for c in (0x9a3428, 0x35624a, 0x35537a)]
GREEN = Mat('stone', 0.5, tint=0x5f7a30, keep=0.1, edge=0, dirt=0.3, rough=(0.35, 0.6), spread=0.1)


def pile(hexa, size, long=1.0, order=0.45, **kw):
    return Mat('stone', 0.5, tint=hexa, keep=0.0, contrast=0.4, edge=0, dirt=0.3, rough=(0.30, 0.55), spread=0.06, bump=0.3, relief=heap(size, size * 0.45, long, order), **kw)


APPLES, ORANGES, TOMATO = pile(0xa8481f, 0.075), pile(0xd27a22, 0.08), pile(0xb02a1a, 0.07)
CABBAGE = pile(0x86a04e, 0.17, order=0.3).but(rough=(0.5, 0.8), contrast=1.2)
POTATO = pile(0xa08254, 0.075, 1.4, 0.8).but(rough=(0.7, 0.95))
LOAVES = pile(0xb8763a, 0.13, 2.1, 0.25).but(rough=(0.6, 0.85), contrast=0.9)
FISH = pile(0x9fb0b4, 0.075, 3.2, 0.5).but(metal=0.35, rough=(0.18, 0.4))
ICE = pile(0xcfdde0, 0.05, 1.0, 1.0).but(rough=(0.1, 0.3))
CHEESE = Mat('concrete', 0.6, tint=0xd2a83e, keep=0.0, contrast=0.5, edge=0.4, dirt=0.4, rough=(0.45, 0.7))
SACKS = CANVAS.but(tint=0xa88e62)


def tray(lod, goods, key, w=0.46, d=0.60, h=0.17, base=False):
    """Fruit crate, its goods heaped above the rim."""
    slats = PINE.but(relief=tiles('v', 0.058, 0.006, 0.006))
    f = lambda a, b: ((a - 0.5) * (w - 0.02), (b - 0.5) * (d - 0.02), h * 0.72 + 0.085 * np.sin(np.clip(a, 0.01, 0.99) * math.pi) ** 0.6 * np.sin(np.clip(b, 0.01, 0.99) * math.pi) ** 0.6 + 0.012 * noise(np.c_[a, b, 0 * a], 0.2, len(key)))
    g = grid(f'pile_{key}', pick(lod, 5, 2), pick(lod, 6, 2), f, w, d, goods, back=False, d=1.1)
    if base:
        g += grid('traybase', 1, 1, lambda a, b: ((0.5 - a) * w, (b - 0.5) * d, 0.01 + 0 * a), w, d, slats, back=False)
    if lod == 0:
        for s in (-1, 1):
            g += box('traylong', 0.014, d, h, slats, skip='-z').at(s * w / 2, 0, h / 2) + box('trayend', w, 0.018, h, slats, skip='-z').at(0, s * d / 2, h / 2)
    else:
        g += box('traylong', w, d, h * 0.8, slats, skip='-z +z').at(0, 0, h * 0.4)
    return g


def sack(lod, key='sack', full=True):
    r = [(0.0, 0), (0.19, 0.0), (0.235, 0.10), (0.225, 0.32), (0.18, 0.46), (0.21, 0.54), (0.17, 0.50), (0, 0.47)] if lod == 0 else [(0.20, 0.0), (0.23, 0.3), (0.20, 0.52), (0, 0.47)]
    return lathe(key, r, SACKS, pick(lod, 10, 6), wave=lambda a, z: 0.06 * math.sin(3 * a + z * 7) + 0.03 * math.sin(5 * a))


def goods(v, lod):
    """What lies on the table, z = 0 at its top, front towards -Y."""
    g = Geo()
    tilt = R('X', 11)
    if lod == 2:
        heaps = [[('a', APPLES), ('cab', CABBAGE), ('o', ORANGES), ('pot', POTATO), ('t', TOMATO)], [('loaf', LOAVES)] * 4, [('fish', FISH)] * 4][v]
        w = 2.6 / len(heaps)
        for i, (key, m) in enumerate(heaps):
            g += grid(f'pile_{key}', 1, 1, lambda a, b: ((a - 0.5) * w * 0.92, (b - 0.5) * 0.9, 0.12 + 0.14 * b), 0.46, 0.60, m, back=False).at((i - (len(heaps) - 1) / 2) * w, 0, 0)
        return g
    if v == 0:
        for i, (key, m) in enumerate((('a', APPLES), ('cab', CABBAGE), ('o', ORANGES), ('pot', POTATO), ('t', TOMATO))):
            g += tray(lod, m, key).at(T(-1.08 + i * 0.54, -0.18, 0.02) @ R('Z', (rnd(i) - 0.5) * 6) @ tilt)
        if lod == 0:
            g += lathe('bowl', [(0.05, 0), (0.17, 0.09), (0.16, 0.09), (0, 0.03)], BRASS, 9).at(0.95, 0.42, 0.22) + bar('scale', (0.95, 0.42, 0), (0.95, 0.42, 0.22), 0.05, IRON, 6)
    elif v == 1:
        for i in range(2):
            g += tray(lod, LOAVES, 'loaf', 0.62, 0.62, 0.14).at(T(-0.95 + i * 0.72, -0.16, 0.02) @ tilt)
        for i in range(pick(lod, 5, 2)):
            a, b, z = ((0.50, -0.25, 0), (0.92, -0.20, 0), (0.70, -0.22, 0.13), (0.55, 0.28, 0), (0.98, 0.24, 0))[i]
            g += lathe('cheese', [(0.18, 0), (0.19, 0.02), (0.19, 0.11), (0.18, 0.13), (0, 0.13)] if lod == 0 else [(0.19, 0), (0.19, 0.13), (0, 0.13)], CHEESE, pick(lod, 12, 6)).at(T(a, b, z) @ R('Z', 50 * i))
        if lod == 0:
            for i in range(4):
                g += lathe('jug', [(0.06, 0), (0.085, 0.08), (0.05, 0.18), (0.055, 0.22), (0, 0.20)], paint([0x7a4a2a, 0x3a4f5a][i % 2], STONE, 0.95, gloss=0.25), 8).at(-1.15 + i * 0.26, 0.36, 0)
    else:
        g += grid('pile_ice', pick(lod, 6, 2), pick(lod, 4, 1), lambda a, b: ((a - 0.5) * 2.55, (b - 0.5) * 0.86, 0.05 + 0.10 * b + 0.03 * np.sin(a * 9) * np.sin(b * 3)), 1.2, 0.5, ICE, back=False)
        for i in range(3):
            g += grid('pile_fish', pick(lod, 5, 2), pick(lod, 4, 1), lambda a, b: ((a - 0.5) * 0.66, (b - 0.5) * 0.56, 0.12 + 0.09 * b + 0.05 * np.sin(np.clip(a, 0, 1) * math.pi) * np.sin(np.clip(b, 0, 1) * math.pi)), 0.70, 0.56, FISH, back=False).at(-0.84 + i * 0.84, -0.03, 0)
        g += box('sill', 2.62, 0.02, 0.14, ZINC).at(0, -0.46, 0.05)
    return g


def awning(v, lod, sag=0.05):
    nx, ny = pick(lod, 10, 5, 1), pick(lod, 3, 2, 1)
    w, d = 3.16, 2.45
    top = lambda a, b: ((a - 0.5) * w, -1.28 + d * b, 2.14 + 0.42 * b - sag * np.sin(b * math.pi) * (1 + 0.6 * np.sin(a * math.pi * 3) ** 2) - 0.03 * np.sin(a * math.pi) ** 2)
    g = grid(f'awning{v}' if lod < 2 else f'awning{v}', nx, ny, top, w, d, AWNING[v], gap=0.008)
    if lod < 2:
        n = pick(lod, 21, 10)
        hem = lambda a, b: ((a - 0.5) * w, -1.285 - 0.03 * np.sin(a * 31) * (1 - b), 2.14 - 0.03 * np.sin(a * math.pi) ** 2 - 0.20 * (1 - b) * (0.62 + 0.38 * abs(np.sin(a * math.pi * 21 / 2))))
        g += grid(f'hem{v}', n * pick(lod, 1, 1), 1, hem, w, 0.20, AWNING[v], gap=0.005)
    return g


def stall(v, lod, x):
    g = Geo()
    n = pick(lod, 4, 4, 3)
    post = lambda a, b: bar('post' if lod < 2 else 'postfar', a, b, 0.045, OLD, n, turn=0.5, d=pick(lod, 1, 1, 0.3))
    top = BOARDS.but(relief=tiles('v', 0.20, 0.005, 0.006))
    front = BOARDS.but(relief=tiles('v', 0.155, 0.005, 0.008), paint=[0x7a3a2c, 0x46604c, 0x48607a][v], cover=0.55)
    skirt = box(f'front{v}', 2.84, 0.03, 0.74, front, skip='-z')
    table = box('table', 2.92, 1.06, 0.05, top, pick(lod, 0.008, 0))
    if not x:
        for s in (-1, 1):
            g += post((s * 1.42, -1.22, 0), (s * 1.42, -1.22, 2.14)) + post((s * 1.42, 1.06, 0), (s * 1.42, 1.06, 2.54))
        g += table.at(0, -0.25, 0.83) + skirt.at(0, -0.74, 0.44) + goods(v, lod).at(0, -0.25, 0.86) + awning(v, lod)
        if lod < 2:
            for y, z in ((-1.22, 2.10), (1.06, 2.50)):
                g += bar('rail', (-1.5, y, z), (1.5, y, z), 0.032, OLD, 4, turn=0.5)
            for s in (-1, 1):
                g += bar('spar', (s * 1.42, -1.22, 2.08), (s * 1.42, 1.06, 2.48), 0.030, OLD, pick(lod, 4, 3), turn=0.5) + box('side', 0.03, 0.96, 0.74, BOARDS, skip='-z').at(s * 1.40, -0.25, 0.44)
        if lod == 0:
            g += tray(0, [APPLES, POTATO, FISH][v], ['a', 'pot', 'fish2'][v]).at(T(-1.02, -1.02, 0.0) @ R('Z', 8)) + sack(0).at(1.12, -0.98, 0) + sack(0).at(T(0.98, 0.62, 0) @ R('Z', 70))
            g += tray(0, [CABBAGE, LOAVES, FISH][v], ['cab', 'loaf2', 'fish2'][v]).at(T(-0.7, 0.72, 0) @ R('Z', 94))
            g += card('slate', 0.28, 0.36, print_('menu'), back=False).at(T(0.55, -0.765, 0.36))
            for i in range(3):
                g += tube('cord', [(-0.9 + i * 0.7, -1.22, 2.10), (-0.9 + i * 0.7, -1.22, 1.82)], 0.006, ROPE, 3) + lathe('ham' if v < 2 else 'net', [(0, -0.30), (0.055, -0.24), (0.075, -0.13), (0.03, 0), (0, 0.01)], [pile(0xb9a070, 0.05), LEATHER.but(tint=0x7a3a24), pile(0x9fb0b4, 0.04)][v], 7).at(-0.9 + i * 0.7, -1.22, 1.82)
        elif lod == 1:
            g += sack(1).at(1.12, -0.98, 0)
        return g
    if lod == 2:
        g += grid(f'awning{v}', 1, 2, lambda a, b: ((a - 0.5) * 2.9, -1.1 + 2.2 * b, 0.10 + 0.42 * np.sin(b * math.pi)), 3.16, 2.45, AWNING[v])
        return g + box('table', 2.0, 0.9, 0.05, top).at(T(0.7, -0.9, 0.18) @ R('Y', 12) @ R('X', 14))
    drape = lambda a, b: ((a - 0.5) * 2.9 + 0.12 * np.sin(b * 7), -0.9 + 2.0 * b + 0.10 * np.sin(a * 9), 0.05 + 0.44 * np.exp(-((b - 0.35) / 0.25) ** 2) * (0.65 + 0.35 * np.sin(a * 8 + 1)) * np.clip(6 * a, 0, 1) * np.clip(6 * (1 - a), 0, 1) + 0.05 * abs(np.sin(a * 21 + b * 6)))
    g += grid(f'awning{v}', pick(lod, 16, 7), pick(lod, 9, 4), drape, 3.16, 2.45, AWNING[v], gap=0.01)
    for i, (px, py, s, yaw, dip) in enumerate(((-1.42, -1.22, 0.45, 0, 0), (1.42, 1.06, 0.7, 0, 0))):
        g += snapped('post', [(px, py, 0), (px + 0.05, py, s)], 0.045, OLD, RAW, 4, 0.25, i, turn=0.5)
    for i, (a, b) in enumerate((((-1.0, -1.35, 0.05), (0.9, -1.55, 0.06)), ((1.5, -1.0, 0.05), (1.9, 0.9, 0.05)), ((-1.5, 0.9, 0.05), (0.5, 1.25, 0.32)))[:pick(lod, 3, 2)]):
        g += snapped('post', [a, b], 0.045, OLD, RAW, 4, 0.25, 3 + i, turn=0.5)
    t1 = plank('table~', 1.7, 1.06, 0.05, top, RAW, snap=0.25, seed=v) if lod == 0 else box('table', 1.4, 1.06, 0.05, top).at(0.7, 0, 0)
    g += t1.at(T(-1.5, -0.95, 0.04) @ R('Z', -8) @ R('Y', -9)) + skirt.at(T(1.0, -1.35, 0.06) @ R('Z', 15) @ R('X', 84) @ T(0, 0, -0.37))
    spill = [APPLES, CHEESE, FISH][v]
    for i in range(pick(lod, 18, 3)):
        r = 0.04 + 0.012 * rnd(i, 9)
        a, b = 2.6 * (rnd(i, 1) - 0.35), -1.0 - 0.9 * rnd(i, 2)
        g += (lathe('cheese', [(0.18, 0), (0.19, 0.02), (0.19, 0.11), (0.18, 0.13), (0, 0.13)], CHEESE, 9).at(R('X', 25 * (i % 2))) if v == 1 and i < 4 else lathe(f'ball{v}', [(0, 0), (r, r * 0.6), (r * 0.8, r * 1.6), (0, r * 1.9)], Mat('stone', 0.5, tint=[0xa8481f, 0xb8763a, 0x9fb0b4][v], keep=0, edge=0, dirt=0.3, rough=(0.3, 0.55)), 5).at(S(1 if v == 0 else 2.6, 1, 1))).at(T(a, b, 0) @ R('Z', 360 * rnd(i, 3)))
    g += lay(tray(lod, spill if v != 1 else LOAVES, ['a', 'loaf', 'fish2'][v], base=True).at(R('X', 100))).at(T(0.35, -1.75, 0) @ R('Z', 24))
    return g + lay(sack(lod).at(R('X', 82))).at(T(1.35, -0.75, 0) @ R('Z', -30))


CARGO = PINE.but(relief=tiles('v', 0.245, 0.006, 0.010, 0.0), stamp=('stencil1', 0.62, 0.86, 0.72, 0.24, 0x201c18))
FRUITBOX = PINE.but(tint=0xa8885c, relief=tiles('v', 0.215, 0.006, 0.010), stamp=('stencil3', 0.62, 0.42, 0.66, 0.22, 0x201c18))
SMALLBOX = PINE.but(tint=0xbf9f70, relief=tiles('v', 0.20, 0.006, 0.010), stamp=('stencil2', 0.42, 0.32, 0.56, 0.18, 0x7a1c14))
AMMO = OLIVE.but(relief=tiles('v', 0.30, 0.004, 0.008), stamp=('stencil0', 0.60, 0.20, 0.60, 0.20, 0xd8cfa8))
BATTEN = PINE.but(tint=0x9a7e54)
AMMOBAT = OLIVE.but(paint=0x4e5438)
DRUM = [IRON.but(tint=0x4a3c32, paint=c, cover=0.86, rust=0.36, streak=0.4, foot=0.06, relief=bands('u', [0.03, 0.51, 1.0, 1.47], 0.055, 0.016)) for c in (0x4e5c40, 0x7a2e22, 0x3c5060, 0x4e5c40)]
DRUMTOP = IRON.but(tint=0x4a3c32, paint=0x4a5246, cover=0.7, rust=0.45, dirt=0.8)


def case(lod, key, w, d, h, m, bat, belts=(), x0=0.05):
    """Boarded box with battens round its edges; z = 0 at its foot."""
    g = box(key, w - 0.05, d - 0.05, h - 0.03, m, pick(lod, 0, 0), skip='-z').at(0, 0, (h - 0.03) / 2)
    if lod == 0:
        for s in (-1, 1):
            for a in (-1, 1):
                g += box(f'{key}up', 0.10, 0.035, h - 0.2, bat, grain=2, skip='-z +z ' + ('+y' if s < 0 else '-y')).at(a * (w / 2 - 0.055), s * (d / 2 - 0.018), h / 2)
            for z in (0.05, h - 0.05):
                g += box(f'{key}rim', w, 0.035, 0.10, bat, skip='+y' if s < 0 else '-y').at(0, s * (d / 2 - 0.018), z)
                g += box(f'{key}rib', 0.035, d - 0.07, 0.10, bat, grain=1, skip='-y +y ' + ('+x' if s < 0 else '-x')).at(s * (w / 2 - 0.018), 0, z)
    elif lod == 1:
        for z in (0.05, h - 0.05):
            for s in (-1, 1):
                g += box(f'{key}rim', w, 0.035, 0.10, bat, skip=('+y' if s < 0 else '-y') + ' -x +x -z').at(0, s * (d / 2 - 0.018), z)
    return g


def drum(lod, i):
    if lod == 2:
        return box(f'drumfar{i}', 0.88, 0.88, 1.52, DRUM[i], skip='-z', d=0.3).at(0, 0, 0.76)
    prof = [(0.485, 0), (0.485, 1.52)]
    g = lathe(f'drum{i}', prof, DRUM[i], pick(lod, 14, 8), folds=1)
    if lod == 0:
        g += lathe('drumtop', [(0.485, 1.52), (0.455, 1.52), (0.455, 1.485), (0, 1.485)], DRUMTOP, 14, d=0.8) + lathe('bung', [(0.05, 0), (0.045, 0.03), (0, 0.03)], BRASS, 6).at(0.28, 0.1, 1.485)
    else:
        g += lathe('drumtop', [(0.485, 1.52), (0, 1.52)], DRUMTOP, 8, d=0.8)
    return g


def crate(v, lod, x):
    g = Geo()
    if not x:
        if v == 0:
            g += case(lod, 'cargo', 2.0, 2.0, 2.0, CARGO, BATTEN)
            if lod == 0:
                for s in (-1, 1):
                    g += box('cross', 2.42, 0.03, 0.12, BATTEN, skip='-x +x ' + ('+y' if s < 0 else '-y')).at(T(0, s * 0.988, 1.0) @ R('Y', s * 45))
            return g
        if v == 1:
            for l in range(3):
                for s in (-1, 1):
                    a = T((rnd(l, s) - 0.5) * 0.08, s * 0.5, l * 0.655) @ R('Z', (rnd(l, s, 2) - 0.5) * 5)
                    b = box('ammo', 1.86, 0.90, 0.635, AMMO, pick(lod, 0.012, 0) if l == 2 else 0).at(0, 0, 0.32)
                    if lod == 0:
                        for e in (-0.62, 0.62):
                            b += box('ammobat', 0.10, 0.94, 0.655, AMMOBAT, grain=2, skip='-z' if l else '-z').at(e, 0, 0.328)
                        for e in (-1, 1):
                            b += tube('grip', [(e * 0.93, -0.16, 0.42), (e * 0.97, -0.09, 0.33), (e * 0.97, 0.09, 0.33), (e * 0.93, 0.16, 0.42)], 0.014, ROPE, 3)
                    if lod == 2 and l < 2:
                        continue
                    g += b.at(a) if lod < 2 else box('ammofar', 1.88, 0.92, 1.96, AMMO, d=0.3, skip='-z').at(T(0, s * 0.5, 0.98))
            return g
        if v == 2:
            for i, (a, b) in enumerate(((-0.5, -0.5), (0.5, -0.48), (-0.48, 0.5), (0.5, 0.5))):
                g += drum(lod, i).at(T(a, b, 0) @ R('Z', 70 * i))
            return g
        return case(lod, 'fruit', 1.95, 1.95, 1.10, FRUITBOX, BATTEN) + case(lod, 'small', 1.40, 1.30, 0.85, SMALLBOX, BATTEN).at(T(0.10, 0.10, 1.09) @ R('Z', 17))
    if v == 2:
        for i, (a, b, yaw, flat) in enumerate(((-0.55, -0.35, 20, 0.55), (0.65, -0.75, 100, 0.7), (0.35, 0.75, -35, 0.45))):
            crush = lambda p, f=flat, i=i: p * (1, 1, 1) + np.c_[-0.38 * p[:, 0] * np.exp(-((p[:, 2] - 0.75) / 0.4) ** 2) * (1 + 0.5 * np.sin(4 * np.arctan2(p[:, 1], p[:, 0]) + i)), 0 * p[:, 0], 0 * p[:, 0]]
            if lod == 2:
                d = tube(f'drum{i}', [(0, 0, 0), (0, 0, 1.52)], 0.485, DRUM[i], 4, DRUMTOP)
            else:
                d = lathe(f'drum{i}', [(0.485, 0), (0.485, 0.38), (0.485, 0.75), (0.485, 1.12), (0.485, 1.52)] if lod == 0 else [(0.485, 0), (0.485, 0.75), (0.485, 1.52)], DRUM[i], pick(lod, 12, 7)).map(crush)
                d += lathe('drumtop', [(0.485, 1.52), (0, 1.48)], DRUMTOP, pick(lod, 12, 7), d=0.8) + lathe('drumtop', [(0, 0.04), (0.485, 0)], DRUMTOP, pick(lod, 12, 7), d=0.8)
            g += lay(d.at(R('Z', yaw) @ R('Y', 90)).map(lambda p, f=flat: p * (1, 1, f))).at(a - 0.7 * math.cos(math.radians(yaw)), b - 0.7 * math.sin(math.radians(yaw)), 0)
        if lod < 2:
            g += grid('spill', 8, 1, lambda u, w: (1.35 * w * np.cos(u * math.tau) * (1 + 0.2 * np.sin(u * 19)), 1.1 * w * -np.sin(u * math.tau) * (1 + 0.2 * np.cos(u * 13)), 0.03 + 0 * u), 1.0, 1.0, RUBBER.but(rough=(0.08, 0.22), tint=0x14110d), back=False, d=0.3)
        return g
    key, m, bat, w, h = [('cargo', CARGO, BATTEN, 1.95, 1.97), ('ammo', AMMO, AMMOBAT, 1.86, 0.635), None, ('fruit', FRUITBOX, BATTEN, 1.90, 1.07)][v]
    count = pick(lod, 13, 5, 2)
    for i in range(count):
        L, W = 0.9 + 0.9 * rnd(i, v, 1), 0.2 if i % 4 else 0.10
        if lod == 2:
            L, W = 1.7, 1.3
        at = T(2.3 * (rnd(i, v, 2) - 0.5), 2.3 * (rnd(i, v, 3) - 0.5), 0.03 + 0.045 * (i % 6)) @ R('Z', 360 * rnd(i, v, 4)) @ R('Y', 7 * (rnd(i, v, 5) - 0.5) * (i % 6))
        mm = m.but(relief=None, stamp=None) if i % 4 else bat
        g += (plank(f'stave{v}{i % 4}', L + 0.2, W, 0.03, mm, RAW, snap=0.2, seed=i) if lod == 0 else box(f'stave{v}{i % 4}' if lod < 2 else f'stavefar{v}', L, W, 0.03, mm, d=pick(lod, 1, 1, 0.3), skip='-z').at(L / 2, 0, 0)).at(at @ T(-L / 2, 0, 0))
    if lod < 2:
        g += box(key, w, w if v != 1 else 0.90, 0.02, m, skip='-z -x +x -y +y').at(T(0.1, -0.1, 0.035) @ R('Z', 12))
        side = box(f'{key}', w, 0.03, h, m, skip='-z' if v else '').at(0, 0, h / 2)
        g += side.at(T(0.25, 0.70, 0.32) @ R('Z', -14) @ R('X', -(98.5, 114, 0, 105)[v]))
    if v == 1 and lod == 0:
        for i in range(5):
            shell = lathe('shell', [(0.044, 0), (0.044, 0.52), (0.036, 0.56), (0.036, 0.60), (0.030, 0.74), (0, 0.86)], BRASS, 7)
            g += lay(shell.at(R('Y', 90))).at(T(-0.8 + 0.35 * i, -0.9 + 0.5 * rnd(i, 7), 0.02) @ R('Z', 70 * rnd(i, 8)))
    if v in (0, 3) and lod < 2:
        g += grid('straw', pick(lod, 6, 3), pick(lod, 5, 2), lambda a, b: ((a - 0.5) * 1.7, (b - 0.5) * 1.5, 0.02 + 0.30 * np.sin(a * math.pi) * np.sin(b * math.pi) * (0.8 + 0.3 * noise(np.c_[a, b, 0 * a], 0.2, 3))), 1.2, 1.1, STRAW, back=False)
    return g


KINDS = (Kind('stall', (1.5, 1.3, 1.1), stall, 3, end=600, gap=1.0), Kind('crate', (1.0, 1.0, 1.0), crate, 4, end=500, size=[[1, 1, 1]], gap=1.0))
if __name__ == '__main__':
    finish('market', *KINDS)
