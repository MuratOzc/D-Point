"""Stacked wood: `logstack`, `boards`, `woodpile` with what is left when something drives through. Two sheets: `timber` (bark, cut ends, split wood, snow) and `sawn` (stacked boards).

pwsh -NoProfile -File tools/blender.ps1 -Do ' -b --factory-startup --python art/props/nature/timber.py -- sheet <timber|sawn>'
pwsh -NoProfile -File tools/blender.ps1 -Do ' -b --factory-startup --python art/props/nature/timber.py -- models <folder for previews>'
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import nk  # noqa: E402
from nk import k  # noqa: E402

PICTURES = Path(__file__).resolve().parents[3] / 'public' / 'assets'
SIZE, LONG = 1024, 3.0
PITCH, ROW = LONG / 8, 1.3 / 4
BOARD, LAYER = 1.86 / 6, 1.3 / 10
TIMBER = {'ends': (0, 574, 1024, 450, LONG, 1.3), 'bark': (0, 414, 1024, 160, LONG, 0.6), 'pale': (0, 254, 1024, 160, LONG, 0.6), 'split': (0, 0, 578, 254, 1.7, 0.75), 'snow': (586, 0, 300, 246, 1.5, 1.2), 'beam': (894, 0, 130, 246, 0.4, 1.2)}
SAWN = {'side': (0, 574, 1024, 450, LONG, 1.3), 'end': (0, 116, 640, 450, 1.86, 1.3), 'board': (0, 0, 1024, 108, LONG, 0.3), 'old': (650, 116, 374, 450, 1.1, 1.3)}


def field(table, name):
    """(u, v) in the sheet for shares of a field."""
    x, y, w, h, _, _ = table[name]
    return lambda a, b: ((x + 1 + (w - 2) * a) / SIZE if w < SIZE else a, (y + 1 + (h - 2) * b) / SIZE)


def metres(table, name):
    f, (_, _, _, _, w, h) = field(table, name), table[name]
    return lambda a, b: f(a / w, b / h)


def logs_of_ends(seed=5):
    """The cut ends in the field `ends`: (across, up, radius, sticks out)."""
    g = np.random.default_rng(seed)
    return [((i + 0.5 * (j & 1) + 0.25) * PITCH + g.normal(0, 0.006), (j + 0.5) * ROW + g.normal(0, 0.006), g.uniform(0.152, 0.186), g.normal(0, 0.05)) for j in range(4) for i in range(8)]


def picture_material(name, file, scale, bright, tint=(1, 1, 1), saturation=1.0, turn=False):
    """A tiling picture of the game with its relief, laid by UV in metres."""
    m, t, b, add = nk.new_material(name)
    uv = add('ShaderNodeMapping', {'Vector': add('ShaderNodeUVMap').outputs[0], 'Rotation': (0, 0, math.pi / 2 if turn else 0), 'Scale': (*scale, 1)}).outputs[0]
    col = add('ShaderNodeTexImage', {'Vector': uv}, image=k.image(PICTURES / f'{file}.webp'))
    nor = add('ShaderNodeTexImage', {'Vector': uv}, image=k.image(PICTURES / f'{file}_n.webp', True))
    mean = nk.mean_colour(col.image)
    lum = float(mean @ [0.2126, 0.7152, 0.0722])
    c = nk.mix(add, 1.0, add('ShaderNodeHueSaturation', {'Color': col.outputs[0], 'Saturation': saturation}).outputs[0], tuple(v * bright / lum for v in tint) + (1,), 'MULTIPLY')
    t.links.new(c, b.inputs['Base Color'])
    x, y, _ = add('ShaderNodeSeparateColor', {0: nor.outputs[0]}).outputs
    full = add('ShaderNodeCombineColor', {0: y if turn else x, 1: x if turn else y, 2: 1.0}).outputs[0]
    t.links.new(add('ShaderNodeNormalMap', {'Strength': 1.2, 'Color': full}).outputs[0], b.inputs['Normal'])
    b.inputs['Roughness'].default_value = 0.88
    return m, t, b, add, c


def end_grain(light=(0.42, 0.29, 0.155), dark=(0.21, 0.135, 0.07)):
    """Sawn across: rings round the UV origin, cracks from the middle, grey and dirt from weather. UV in metres."""
    m, t, b, add = nk.new_material('end')
    uv, geo = add('ShaderNodeUVMap').outputs[0], add('ShaderNodeNewGeometry')
    luck = geo.outputs['Random Per Island']
    x, y, _ = add('ShaderNodeSeparateXYZ', {0: uv}).outputs
    wob = add('ShaderNodeTexNoise', {'Vector': add('ShaderNodeCombineXYZ', {0: x, 1: y, 2: nk.math_(add, 'MULTIPLY', luck, 40.0)}).outputs[0], 'Scale': 9.0, 'Detail': 3.0}).outputs[0]
    r = nk.math_(add, 'SQRT', nk.math_(add, 'ADD', nk.math_(add, 'MULTIPLY', x, x), nk.math_(add, 'MULTIPLY', y, y)))
    ring = nk.math_(add, 'SINE', nk.math_(add, 'MULTIPLY', nk.math_(add, 'ADD', r, nk.math_(add, 'MULTIPLY', wob, 0.02)), 620.0))
    a = nk.math_(add, 'ARCTAN2', y, x)
    rays = add('ShaderNodeTexNoise', {'Vector': add('ShaderNodeCombineXYZ', {0: nk.math_(add, 'COSINE', a), 1: nk.math_(add, 'SINE', a), 2: nk.math_(add, 'MULTIPLY', luck, 31.0)}).outputs[0], 'Scale': 1.5, 'Detail': 1.0}).outputs[0]
    crack = nk.math_(add, 'MULTIPLY', nk.math_(add, 'GREATER_THAN', nk.ramp(add, nk.math_(add, 'ABSOLUTE', nk.math_(add, 'SUBTRACT', rays, 0.5)), 0.005, 0.0), 0.35), nk.ramp(add, r, 0.02, 0.05))
    c = nk.mix(add, nk.ramp(add, ring, -0.6, 0.9), (*dark, 1), (*light, 1))
    c = nk.mix(add, 0.28, c, tuple((p + q) / 2 for p, q in zip(light, dark)) + (1,))
    c = nk.mix(add, nk.math_(add, 'MULTIPLY', luck, 0.85), c, (0.15, 0.125, 0.1, 1))
    grime = add('ShaderNodeTexNoise', {'Vector': geo.outputs['Position'], 'Scale': 7.0, 'Detail': 6.0, 'Roughness': 0.7}).outputs[0]
    c = nk.mix(add, nk.math_(add, 'MULTIPLY', nk.ramp(add, grime, 0.48, 0.75), 0.6), c, (0.085, 0.066, 0.046, 1))
    t.links.new(nk.mix(add, crack, c, (0.022, 0.015, 0.01, 1)), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.85
    h = nk.math_(add, 'SUBTRACT', nk.math_(add, 'MULTIPLY', ring, 0.12), crack)
    t.links.new(add('ShaderNodeBump', {'Strength': 0.5, 'Distance': 0.006, 'Height': h}).outputs[0], b.inputs['Normal'])
    return m


def plain(name, c, rough=0.9):
    m, _, b, _ = nk.new_material(name)
    b.inputs['Base Color'].default_value, b.inputs['Roughness'].default_value = (*c, 1), rough
    return m


def solid(name, parts, mats):
    """High parts as [(points, faces, uvs, material index)], one island each."""
    v, f, uv, mi = [], [], [], []
    for p, fs, u, m in parts:
        first = len(v)
        v += [tuple(q) for q in p]
        uv += [tuple(q) for q in u]
        f += [tuple(first + i for i in q) for q in fs]
        mi += [m] * len(fs)
    o = nk.mesh(name, v, f, uv)
    for m in mats:
        o.data.materials.append(m)
    o.data.polygons.foreach_set('material_index', mi)
    return k.smooth(o, 40)


def log(x, z, r, out, seed, n=30):
    """A log that looks at -y: its cut face with a worn edge, then bark."""
    g = np.random.default_rng(seed)
    a = np.linspace(0, math.tau, n, endpoint=False)
    e = 1 + 0.025 * np.sin(a * 2 + g.uniform(0, 6)) + 0.018 * np.sin(a * 5 + g.uniform(0, 6)) + g.normal(0, 0.006, n)
    ring = lambda q, y: np.stack([x + np.cos(a) * r * e * q, np.full(n, y), z + np.sin(a) * r * e * q], 1)
    face = np.concatenate([ring(0.925, -out), ring(0.94, -out + 0.004)])
    disc = [tuple(range(n))[::1], *((i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n))]
    bark = np.concatenate([ring(0.95, -out + 0.006), ring(0.985, -out + 0.002), ring(1.0, -out + 0.012), ring(1.0, 0.45)])
    wrap = [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for j in range(3) for i in range(n)]
    off = g.uniform(0, 3)
    return [(face, disc, np.c_[face[:, 0] - x + g.normal(0, 0.012), face[:, 2] - z + g.normal(0, 0.012)], 0), (bark, wrap, np.c_[np.tile(a * r, 4) + off, bark[:, 1] * 1.0 + off], 1)]


def wedge(cx, cz, w, h, up, out, seed):
    """Split firewood seen from its end: two split sides and a rounded one with bark."""
    g = np.random.default_rng(seed)
    s = 1 if up else -1
    arc = [(math.cos(t) * w / 2 * 1.05, -h * 0.36 - math.sin(t) * h * 0.18) for t in np.linspace(math.pi, 0, 7)]
    p = np.array([*arc, (w * 0.06 + g.normal(0, 0.006), h * 0.52), (-w * 0.06, h * 0.52)]) * [1, s] * g.uniform(0.82, 0.94)
    t = g.normal(0, 0.09)
    p = p @ np.array([[math.cos(t), math.sin(t)], [-math.sin(t), math.cos(t)]])
    if s < 0:
        p = p[::-1]
    n = len(p)
    ring = lambda q, y: np.stack([cx + p[:, 0] * q, np.full(n, y), cz + p[:, 1] * q], 1)
    tip = np.array([0, h * 0.5 * s])
    face = np.concatenate([ring(0.9, -out), ring(0.96, -out + 0.004), ring(1.0, -out + 0.012), ring(1.0, 0.4)])
    uv = np.c_[face[:, 0] - cx - tip[0], face[:, 2] - cz - tip[1]]
    skin = [i for i in range(n) if (i < 6 if s > 0 else i >= n - 7 and i < n - 1)]
    side = lambda i: [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for j in range(3)]
    return [(face, [tuple(range(n)), *(q for i in range(n) if i not in skin for q in side(i))], uv, 0), (face, [q for i in skin for q in side(i)], uv, 1)]


def panel(name, w, h, y, mat, n=(2, 2), f=None):
    """A flat or wavy field that looks at -y, UV in metres."""
    v = [(w * i / n[0], (f(w * i / n[0], h * j / n[1]) if f else 0) + y, h * j / n[1]) for j in range(n[1] + 1) for i in range(n[0] + 1)]
    faces = [(q, q + 1, q + n[0] + 2, q + n[0] + 1) for j in range(n[1]) for i in range(n[0]) for q in [j * (n[0] + 1) + i]]
    o = nk.mesh(name, v, faces, [(p[0], p[2]) for p in v])
    o.data.materials.append(mat)
    return nk.soft(o)


def bake_fields(sheet, table, high):
    """`high` = objects of each field, standing at x 0..w, z 0..h and looking at -y."""
    low = nk.Soup('low')
    for i, (name, (x, y, w, h, mw, mh)) in enumerate(table.items()):
        for o in high[name]:
            o.location.z += i * 4
            k.apply(o, True)
        low.quad([(0, -0.1, i * 4), (mw, -0.1, i * 4), (mw, -0.1, i * 4 + mh), (0, -0.1, i * 4 + mh)], [((x + a * w) / SIZE, (y + b * h) / SIZE) for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))])
    flat = low.build()
    k.sheets(sheet, **k.bake_sheet([([o for of in high.values() for o in of], flat)], SIZE, 0.35, 0.16, 48))


def sheet_timber():
    end = end_grain()
    spruce, pale = picture_material('spruce', 'foliage/bark_spruce', (0.667, 0.8), 0.075, (1, 0.9, 0.8), 0.7, True)[0], picture_material('oakbark', 'foliage/bark_oak', (0.667, 0.8), 0.095, (1, 0.93, 0.84), 0.8, True)[0]
    night = plain('night', (0.012, 0.01, 0.008))
    ends = []
    for i, (x, z, r, out) in enumerate(logs_of_ends()):
        for dx in (-LONG, 0, LONG):
            for dz in (-1.3, 0, 1.3):
                if -0.3 < x + dx < LONG + 0.3 and -0.3 < z + dz < 1.6:
                    ends += log(x + dx, z + dz, r, out, i)
    g, split, i = np.random.default_rng(9), [], 0
    for j in range(7):
        x, h = 0.0, 0.75 / 7
        row = []
        while x < 1.7 - 0.05:
            w = min(g.uniform(0.1, 0.15), 1.7 - x)
            row.append((x + w / 2, w, g.random()))
            x += w * 0.62
        for q, (cx, w, luck) in enumerate(row):
            for dx in (-1.7, 0, 1.7):
                if -0.2 < cx + dx < 1.9:
                    split += wedge(cx + dx, (j + 0.5) * h, w, h * 1.08, q % 2 == 0, abs(g.normal(0, 0.02)) if dx == 0 else 0.01, i * 7 + q) if luck < 0.86 else log(cx + dx, (j + 0.5) * h, h * 0.5, 0.01, i * 7 + q, 16)
        i += 1
    knots = [(0.4, 0.2, 0.05), (1.25, 0.45, 0.035), (1.9, 0.12, 0.045), (2.6, 0.38, 0.04)]
    lump = lambda x, z: -sum(r * 0.9 * math.exp(-((x - a) ** 2 + (z - b) ** 2) / r ** 2) for a, b, r in knots) - 0.008 * math.sin(x * math.tau / LONG * 5 + z * 9)
    flakes = lambda x, z: -0.03 * float(nk.fbm(np.array([[x, 0, z]]), 0.5, 3, 5)[0])
    bake_fields('timber', TIMBER, {
        'ends': [solid('ends', ends, [end, spruce]), panel('dark', LONG, 1.3, 0.2, night)],
        'bark': [panel('bark', LONG, 0.6, 0, spruce, (150, 30), lump)],
        'pale': [panel('pale', LONG, 0.6, 0, pale, (150, 30), lump)],
        'split': [solid('split', split, [end, pale]), panel('dark2', 1.7, 0.75, 0.2, night)],
        'snow': [panel('snow', 1.5, 1.2, 0, plain('snow', (0.655, 0.70, 0.76), 0.78), (120, 96), flakes)],
        'beam': [panel('beam', 0.4, 1.2, 0, picture_material('beam', 'buildings/beam', (0.6, 0.6), 0.085, (1, 0.94, 0.86))[0])],
    })


def plank(x0, x1, z, h, y, uv0, seed):
    """One board seen from its long side or its end: a box with worn edges that looks at -y."""
    b = min(0.004, h * 0.2)
    v = [(x0, y + b, z), (x1, y + b, z), (x1, y + b, z + h), (x0, y + b, z + h), (x0 + b, y, z + b), (x1 - b, y, z + b), (x1 - b, y, z + h - b), (x0 + b, y, z + h - b), (x0, y + 0.6, z), (x1, y + 0.6, z), (x1, y + 0.6, z + h), (x0, y + 0.6, z + h)]
    f = [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (8, 9, 1, 0), (9, 10, 2, 1), (10, 11, 3, 2), (11, 8, 0, 3)]
    return (v, f, [(p[0] - x0 + uv0[0], p[2] - z + uv0[1]) for p in v], seed)


def sheet_sawn():
    g = np.random.default_rng(4)
    fresh = picture_material('fresh', 'buildings/beam', (0.5, 0.5), 0.25, (1, 0.77, 0.5), 0.9, True)
    m, t, b, add, c = fresh
    luck = add('ShaderNodeNewGeometry').outputs['Random Per Island']
    t.links.new(nk.mix(add, nk.math_(add, 'MULTIPLY', luck, 0.65), c, nk.mix(add, 0.5, c, (0.12, 0.1, 0.08, 1))), b.inputs['Base Color'])
    grey = picture_material('grey', 'buildings/beam', (0.5, 0.5), 0.12, (1, 0.93, 0.84), 1.0, True)[0]
    end = end_grain((0.44, 0.31, 0.17), (0.25, 0.165, 0.09))
    night = plain('night', (0.012, 0.01, 0.008))
    side, ends = [], []
    for j in range(10):
        z = j * LAYER
        cut = g.uniform(0.6, 2.4)
        for x0, x1 in ((-0.4, cut), (cut + 0.012, LONG + 0.4)):
            side.append(plank(x0, x1, z + 0.045, LAYER - 0.045, g.uniform(-0.012, 0.018), (g.uniform(0, 2), g.uniform(0, 2)), 0))
        for x in (0.375, 1.125, 1.875, 2.625):
            side.append(plank(x - 0.03, x + 0.03, z, 0.045, g.uniform(-0.05, 0.02), (g.uniform(0, 2), g.uniform(0, 2)), 1))
        ends.append(plank(-0.2, 2.1, z, 0.045, 0.16, (0, 0), 2))
        for i in range(6):
            x = i * BOARD + g.normal(0, 0.006)
            v, f, uv, _ = plank(x + 0.01, x + BOARD - 0.01, z + 0.045, LAYER - 0.045, g.normal(0, 0.03), (0, 0), 0)
            o = g.uniform(-0.1, 0.4), g.uniform(-0.35, -0.12)
            ends.append((v, f, [(a + o[0] - BOARD / 2, d + o[1]) for a, d in uv], 0))
    boards = [plank(-0.4, LONG + 0.4, i * 0.15 + 0.002, 0.146, g.uniform(-0.003, 0.003), (0, g.uniform(0, 2)), 0) for i in range(2)]
    old = [plank(i * 0.22 + 0.002, i * 0.22 + 0.216, -0.1, 1.5, g.uniform(-0.004, 0.004), (g.uniform(0, 2), 0), 0) for i in range(5)]
    bake_fields('sawn', SAWN, {'side': [solid('side', side, [m, grey]), panel('dark', LONG, 1.3, 0.2, night)], 'end': [solid('end', ends, [end, m, grey]), panel('dark2', 1.86, 1.3, 0.2, night)], 'board': [solid('board', boards, [m])],
                               'old': [solid('old', old, [picture_material('greyup', 'buildings/beam', (0.5, 0.5), 0.12, (1, 0.93, 0.84))[0]])]})


BARK, PALE, SNOW, BEAM, ENDS, SPLIT = field(TIMBER, 'bark'), field(TIMBER, 'pale'), field(TIMBER, 'snow'), field(TIMBER, 'beam'), field(TIMBER, 'ends'), field(TIMBER, 'split')
SIDE, END, NEW, OLD = metres(SAWN, 'side'), metres(SAWN, 'end'), metres(SAWN, 'board'), metres(SAWN, 'old')
round_ = lambda f: lambda along, q: f(along / LONG, q)
beam = lambda along, across: BEAM(min(1, across / 0.4), (along / 1.2) % 1.0001)
CUTS = [(ENDS(x / LONG, z / 1.3), (r / LONG * 0.97, r / 1.3 * 450 / SIZE * 0.97)) for x, z, r, _ in logs_of_ends() if r < x < LONG - r]


def snow_on(s, x, y, z, w, d, t, seed, nu, nv, mat=0):
    """A blanket of snow with round edges that hang over a little."""
    def f(u, v):
        a, b = u * 2 - 1, v * 2 - 1
        e = max(abs(a), abs(b))
        n = float(nk.noise(np.array([[x + a * w / 2, y + b * d / 2, seed * 3.1]]), 0.8, seed)[0])
        return (x + a * w / 2 * (1 + 0.02 * n), y + b * d / 2 * (1 + 0.03 * n), z - (0.05 if e > 0.99 else 0) + (t * (0.85 + 0.35 * n) if e < 0.99 else 0))
    s.sheet(f, nu, nv, lambda u, v: SNOW(u * min(1, w / 1.5), v * min(1, d / 1.2)), 1.0, mat)


def logstack(variant, step):
    g, s = np.random.default_rng(variant * 7 + 1), nk.Soup('logs')
    hx, hy, top = 3.6, 2.7, 3.0
    drop = (0, 2, 1)[variant]
    rows, l = 8, hx - 0.2
    many = [13 - (j & 1) - (3 * (j - rows + 1 + drop) if j > rows - 1 - drop else 0) for j in range(rows)]
    at = lambda j, i: ((i - (many[j] - 1) / 2) * PITCH, 0.1 + (j + 0.5) * ROW)
    wide = lambda j: many[j] * PITCH / 2
    if step < 2:
        for j in range(rows):
            y, z0, z1 = wide(j), 0.1 + j * ROW, 0.1 + (j + 1) * ROW
            for e in (1, -1):
                p = [(e * l, -e * y, z0), (e * l, e * y, z0), (e * l, e * y, z1), (e * l, -e * y, z1)]
                u = variant * 0.13 + (many[j] - 13) * PITCH / 2 / LONG
                s.quad(p, [ENDS((a * PITCH * many[j]) / LONG - u - 0.25 * PITCH / LONG * 0, (j % 4 + b) / 4) for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))], 1 if j else 0.7)
    if step == 0:
        for j in range(rows):
            for i in range(many[j]):
                above = many[j + 1] if j + 1 < rows else 0
                covered = abs(at(j, i)[0]) < above * PITCH / 2
                y, z = at(j, i)
                r = g.uniform(0.165, 0.19)
                if i in (0, many[j] - 1) or not covered:
                    d = g.normal(0, 0.07)
                    n = 6 if j else 5
                    c = [CUTS[g.integers(len(CUTS))] for _ in range(2)]
                    s.tube((-l - 0.05 + d, y, z), (l + 0.05 + d, y, z + g.normal(0, 0.012)), r, r * 0.9, n, round_(BARK if g.random() < 0.8 else PALE), c, 1 if j else 0.72, g.uniform(0, 1), g.uniform(0, 3))
        for e in (1, -1):
            for q in range(2):
                j = int(g.integers(1, rows - 1))
                y, z = at(j, int(g.integers(1, many[j] - 1)))
                s.tube((e * (l - 0.05), y, z), (e * (l + g.uniform(0.1, 0.24)), y, z), 0.175, 0.17, 6, round_(BARK), [((0, 0), (0, 0)), CUTS[g.integers(len(CUTS))]][:0], 1, 0, g.uniform(0, 3))
                c, size = CUTS[g.integers(len(CUTS))]
                w = [i / 6 * math.tau for i in range(6)]
                w = w if e < 0 else w[::-1]
    levels = {0: (), 1: range(rows), 2: (0, 4)}[step]
    for j in levels:
        y, z0, z1 = wide(j), 0.1 + j * ROW, 0.1 + (j + (1 if step == 1 else 4)) * ROW
        n = wide(min(rows - 1, j + (1 if step == 1 else 4)))
        for e in (1, -1):
            if step == 1:
                m = (z0 + z1) / 2
                for a, b, ya, yb, va, vb in ((z0, m, y - 0.07, y, 0.9, 0.5), (m, z1, y, y - 0.07, 0.5, 0.1)):
                    s.quad([(-e * l, -e * ya, a), (e * l, -e * ya, a), (e * l, -e * yb, b), (-e * l, -e * yb, b)], [BARK(q + j * 0.31, v) for q, v in ((0, va), (2.3, va), (2.3, vb), (0, vb))], 0.8 if j else 0.6)
            else:
                s.quad([(-e * l, -e * y, z0), (e * l, -e * y, z0), (e * l, -e * n, z1), (-e * l, -e * n, z1)], [BARK(q, v) for q, v in ((0, 0), (2.3, 0), (2.3, 1), (0, 1))], 0.72)
                s.quad([(e * l, -e * y, z0), (e * l, e * y, z0), (e * l, e * n, z1), (e * l, -e * n, z1)], [ENDS(q, v) for q, v in ((0, 0), (1.6, 0), (1.6, 1), (0, 1))])
    hz = 0.1 + rows * ROW
    for j in range(rows) if step < 2 else (rows - 1,):
        z, y, n = 0.1 + (j + 1) * ROW - 0.03, wide(j), wide(j + 1) if j < rows - 1 else 0
        for e in (1, -1) if step == 0 else ():
            s.quad([(-e * l, -e * (y - 0.12), z - ROW), (e * l, -e * (y - 0.12), z - ROW), (e * l, -e * (y - 0.12), z), (-e * l, -e * (y - 0.12), z)], [BARK(q, v) for q, v in ((0, 0.4), (2.3, 0.4), (2.3, 0.6), (0, 0.6))], 0.4)
        for e in (1, -1) if y > n + 0.01 else ():
            s.quad([(-e * l, -e * y, z), (e * l, -e * y, z), (e * l, -e * n, z), (-e * l, -e * n, z)], [BARK(q, v) for q, v in ((0, 0.4), (2.3, 0.4), (2.3, 0.6), (0, 0.6))], 0.6)
    if step < 2:
        for x in (-hx * 0.62, hx * 0.62):
            for e in (1, -1):
                s.tube((x, e * (hy - 0.1), -0.05), (x + 0.05, e * (hy - 0.03), top + (0.12 if e > 0 else 0.0)), 0.08, 0.075, 4 if step else 5, lambda a, q: BEAM(q, (a / 1.2) % 1.0001), (), 1, 0.4)
        s.box((0, 0, 0.05), (0.01, 0.01, 0.01), beam, skip='xXyYzZ')
    snow_on(s, 0, 0, hz - 0.06, hx * 2 - 0.42, wide(rows - 1) * 2 + 0.05, top - hz + 0.02, variant + 3, (12, 6, 2)[step], (4, 2, 2)[step])
    return s.build()


def rolled(variant, step):
    """The stack after a tank: logs that rolled apart, some broken."""
    g, s = np.random.default_rng(variant * 13 + 40), nk.Soup('rolled')
    for i in range((30, 14, 5)[step]):
        r, l = g.uniform(0.15, 0.185), 3.4 * g.uniform(0.4, 0.98)
        x, y = g.uniform(-1, 1) * 3.4 * (1 - l / 3.6), g.uniform(-1, 1) * 3.0
        a, lift = g.normal(0, 0.16 if i % 3 else 0.6), (0, 0, 0.27)[i % 3] * max(0, 1 - abs(y) / 2.6)
        d = np.array([math.cos(a), math.sin(a), g.normal(0, 0.012)]) * l
        c = np.array([x, y, r * 0.86 + lift])
        caps = [CUTS[g.integers(len(CUTS))] for _ in range(2)] if step < 2 else ()
        s.tube(c - d, c + d, r, r * 0.9, (6, 4, 3)[step], round_(BARK if g.random() < 0.8 else PALE), caps, 1, g.uniform(0, 1), g.uniform(0, 3))
    return s.build()


def boards(variant, step):
    g, s = np.random.default_rng(variant * 5 + 2), nk.Soup('boards')
    hx, hy, top = 2.2, 1.0, 2.3
    l, w, z0 = 2.12, 0.93, 0.24
    layers = 14
    high = layers * LAYER
    old = variant == 2
    tone = 0.62 if old else 1.0
    for x in (-1.5, 0, 1.5) if step < 2 else ():
        s.box((x, 0, 0.1), (0.18, hy * 1.94, 0.28), lambda a, b: OLD(b % 1.1, a % 1.3), 0.7, skip='zZ')
    cuts = np.linspace(0, layers, (4, 2, 2)[step] + 0, dtype=int) if step == 0 else (0, layers)
    for a, b in zip(cuts, cuts[1:]):
        dx, dy = (g.normal(0, 0.02), g.normal(0, 0.012)) if step == 0 else (0, 0)
        za, zb = z0 + a * LAYER, z0 + b * LAYER
        for lo, hi in ((a, min(b, 10)), (max(a, 10), b)) if a < 10 < b else ((a, b),):
            p, q, f = z0 + lo * LAYER, z0 + hi * LAYER, lo % 10
            for e in (1, -1):
                s.quad([(-e * l + dx, -e * w + dy, p), (e * l + dx, -e * w + dy, p), (e * l + dx, -e * w + dy, q), (-e * l + dx, -e * w + dy, q)], [SIDE(u + variant * 0.75, v * LAYER) for u, v in ((-0.62, f), (3.62, f), (3.62, f + hi - lo), (-0.62, f + hi - lo))], tone)
                s.quad([(e * l + dx, -e * w + dy, p), (e * l + dx, e * w + dy, p), (e * l + dx, e * w + dy, q), (e * l + dx, -e * w + dy, q)], [END(u * 1.86, v * LAYER) for u, v in ((0, f), (1, f), (1, f + hi - lo), (0, f + hi - lo))], tone)
    if step == 0:
        for i in range(16):
            e, j, n = (1, -1)[i % 2], int(g.integers(1, layers)), int(g.integers(0, 6))
            d = g.uniform(0.05, 0.16)
            c = (e * (l + d / 2), (n - 2.5) * BOARD, z0 + (j + 0.67) * LAYER)
            s.box(c, (d, BOARD - 0.02, LAYER - 0.045), NEW, tone, skip='x' if e > 0 else 'X', shift=g.uniform(0, 2))
    zt = z0 + high
    if step < 2:
        for i in range(5 if step == 0 else 1):
            wide = 0.36 if step == 0 else 1.96
            s.box((g.normal(0, 0.05) if step == 0 else 0, (i - 2) * 0.41 if step == 0 else 0, zt + 0.03 + (0.02 * (i % 2) if step == 0 else 0)), (hx * 2 - 0.04, wide, 0.035), lambda a, b: OLD(b % 1.1, (a * 0.3) % 1.3), 0.9, g.normal(0, 0.012) if step == 0 else 0, skip='z')
    snow_on(s, 0, 0, zt + 0.05, hx * 1.96, hy * 1.95, 0.17, variant + 9, (9, 5, 2)[step], (4, 2, 2)[step], 1)
    return s.build()


def scattered(variant, step):
    g, s = np.random.default_rng(variant + 70), nk.Soup('scattered')
    for i in range((34, 14, 10)[step]):
        l, a = g.uniform(1.4, 4.2), g.normal(0, 0.22 if i % 4 else 0.9)
        x, y = g.uniform(-1, 1) * (2.5 - l * 0.45), g.uniform(-1, 1) * 1.25
        z = 0.05 + max(0, 1 - abs(y) / 1.3) * g.uniform(0, 0.3)
        s.box((x, y, z), (l, BOARD * 0.93 * (1 if step < 2 else 1.6), 0.05), NEW, (0.62 if variant == 2 else 1) * g.uniform(0.8, 1), a, g.normal(0, 0.035), 'zxX' if step == 0 else 'zxXyY', shift=g.uniform(0, 3))
    return s.build()


def woodpile(variant, step):
    g, s = np.random.default_rng(variant + 20), nk.Soup('pile')
    hx, hy, top = 1.7, 0.55, 1.5
    if variant == 1:
        for r in range(4):
            for i in range(4 - r):
                y, z, d = (i - (3 - r) / 2) * 0.29, 0.148 + r * 0.26, g.uniform(-0.09, 0.09)
                q = 0.146 if step == 0 else 0.15
                caps = [CUTS[g.integers(len(CUTS))] for _ in range(2)]
                if step < 2:
                    s.tube((-hx + 0.1 + d, y, z), (hx - 0.1 + d, y, z), q, q * 0.92, (9, 5)[step], round_(PALE if (i + r) % 3 else BARK), caps, 0.8 if r == 0 else 1, g.uniform(0, 1), g.uniform(0, 3))
        if step == 0:
            for x in (-1.0, 1.05):
                for e in (1, -1):
                    s.box((x, e * 0.52, 0.09), (0.3, 0.16, 0.18), beam, 0.8, 1.57 + g.normal(0, 0.1), skip='z')
        if step == 2:
            for e in (1, -1):
                s.quad([(-e * 1.6, -e * 0.56, 0), (e * 1.6, -e * 0.56, 0), (e * 1.6, -e * 0.1, 1.08), (-e * 1.6, -e * 0.1, 1.08)], [PALE(u, v) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1))], 0.8)
                s.quad([(e * 1.6, -e * 0.56, 0), (e * 1.6, e * 0.56, 0), (e * 1.6, e * 0.1, 1.08), (e * 1.6, -e * 0.1, 1.08)], [ENDS(u, v) for u, v in ((0, 0), (0.37, 0), (0.25, 0.9), (0.13, 0.9))])
            s.quad([(-1.6, -0.1, 1.08), (1.6, -0.1, 1.08), (1.6, 0.1, 1.08), (-1.6, 0.1, 1.08)], [PALE(u, v) for u, v in ((0, 0), (1, 0), (1, 0.4), (0, 0.4))])
        return s.build()
    l, d, n = hx - 0.1, hy - 0.07, (8, 4, 2)[step]
    line = [1.36 + 0.05 * math.sin(i * 2.1 + variant) + g.normal(0, 0.03) for i in range(n + 1)]
    for e in (1, -1):
        for i in range(n):
            x0, x1 = -l + 2 * l * i / n, -l + 2 * l * (i + 1) / n
            for z0, z1, v0 in ((0.02, 0.75, 0), (0.75, None, 0.0)):
                a, b = (z1, z1) if z1 else (line[i], line[i + 1])
                p = [(x0, -d * e, z0), (x1, -d * e, z0), (x1, -d * e, b), (x0, -d * e, a)]
                off = 0.37 if z1 is None else 0
                u = lambda x: ((x + l) * 0.999 / 1.7 + 0) if off == 0 else ((x + l) / 1.7)
                lap = min(int(u((x0 + x1) / 2)), 1)
                uv = [SPLIT(min(1, max(0, u(x) - lap)), (z - z0) / 0.75) for x, _, z in p]
                s.quad(p if e > 0 else p[::-1], uv if e > 0 else uv[::-1], 0.85 if z1 else 1)
    many = (15, 8, 3)[step]
    for i in range(many):
        w = 2 * l / many
        x, z = -l + w * (i + 0.5), float(np.interp(-l + w * (i + 0.5), np.linspace(-l, l, n + 1), line)) - 0.03
        o, h = g.normal(0, 0.03) if step == 0 else 0, 0.1 * g.uniform(0.7, 1.4) if step < 2 else 0.06
        q = [(x - w * 0.55, z), (x + w * 0.1 * g.normal(), z + h), (x + w * 0.55, z)]
        for a, b in zip(q, q[1:]):
            s.quad([(a[0], -d + o, a[1]), (b[0], -d + o, b[1]), (b[0], d + o, b[1]), (a[0], d + o, a[1])], [PALE(u, v) for u, v in ((0, 0.2), (0, 0.6), (0.36, 0.6), (0.36, 0.2))], 0.95)
        if step < 2:
            for e in (1, -1):
                t = [(a, -d * e + o, c) for a, c in (q if e < 0 else q[::-1])]
                s.quad(t, [SPLIT(0.3 + 0.05 * u, 0.4 + 0.12 * v) for u, v in ((0, 0), (0.5, 1), (1, 0))])
    if step == 0:
        for i in range(12):
            e, x, z = (1, -1)[i % 2], g.uniform(-l + 0.1, l - 0.1), g.uniform(0.15, 1.2)
            s.tube((x, -e * (d - 0.02), z), (x, -e * (d + g.uniform(0.03, 0.07)), z), 0.055, 0.052, 4, lambda a, q: PALE(a, q), (((0, 0), (0, 0)), ((SPLIT(0.2 + 0.05 * (i % 9), 0.5)), (0.018, 0.018)))[1:] * 2, 1, 0.3 * i)
    for e in (1, -1):
        p = [(e * l, -e * d, 0), (e * l, e * d, 0), (e * l, e * d, line[-1 if e > 0 else 0]), (e * l, -e * d, line[-1 if e > 0 else 0])]
        s.quad(p, [PALE(v, u) for u, v in ((0, 0), (1, 0), (1, 0.45), (0, 0.45))], 0.8)
        if step < 2:
            for f in (1, -1):
                s.box((e * (hx - 0.05), f * 0.3, 0.76), (1.5, 0.09, 0.09), beam, 1, 0, math.pi / 2, 'x')
    return s.build()


def spilled(variant, step):
    g, s = np.random.default_rng(variant + 90), nk.Soup('spilled')
    for i in range((40, 18, 6)[step]):
        a, r = g.uniform(0, math.tau), math.sqrt(g.random())
        x, y = math.cos(a) * r * 2.0, math.sin(a) * r * 0.95
        z, l = 0.045 + max(0, 0.26 * (1 - r)) * g.random(), 0.5 if variant == 0 else g.uniform(0.6, 1.5)
        q = 0.06 if variant == 0 else 0.13
        t = g.uniform(0, math.pi) if variant == 0 else g.normal(0, 0.5)
        c, v = np.array([x * (1 - l * 0.15), y, max(z, q * 0.7)]), np.array([math.cos(t), math.sin(t), g.normal(0, 0.12)]) * l
        cap = (SPLIT(0.2 + 0.07 * (i % 9), 0.4), (0.02, 0.02)) if variant == 0 else CUTS[g.integers(len(CUTS))]
        s.tube(c - v / 2, c + v / 2, q, q, 3 if variant == 0 or step == 2 else (6, 4)[min(step, 1)], round_(PALE), (cap, cap) if step == 0 else (), 1, g.uniform(0, 6), g.uniform(0, 3))
    return s.build()


def models(work):
    sheets = {n: bpy.data.materials.new(n) for n in ('timber', 'sawn')}
    pics = {n: nk.seen(n) for n in sheets}
    plans = {'logstack': (3, logstack, rolled, ('timber',), 1800), 'boards': (3, boards, scattered, ('sawn', 'timber'), 1200), 'woodpile': (2, woodpile, spilled, ('timber',), 700)}
    for kind, (many, whole, broken, uses, end) in plans.items():
        made = {f'v{v}{x}': [f(v, i) for i in range(3)] for v in range(many) for x, f in (('', whole), ('x', broken))}
        print('[steps]', kind, {n: [k.tris(o) for o in s] for n, s in made.items()}, flush=True)
        every = [o for s in made.values() for o in s]
        for o in every:
            for u in uses:
                o.data.materials.append(pics[u])
        for turn, step in ((25, 0), (205, 0), (25, 1), (25, 2)):
            line, x = [], 0
            for s in made.values():
                w = 2 * max(np.abs(nk.coords(s[step])[:, :2]).max(0) @ np.array([[0.95, 0.4], [0.4, 0.95]]))
                s[step].location, s[step].rotation_euler = (x + w / 2, 0, 0), (0, 0, math.radians(turn))
                x += w * 0.92
                line.append(s[step])
            bpy.context.view_layer.update()
            nk.look(work / f'{kind}{step}{"b" if turn > 180 else ""}', line, ((0, 10),), (1900, 380), 85, 20)
            for o in line:
                o.location, o.rotation_euler = (0, 0, 0), (0, 0, 0)
        for o in every:
            for i, u in enumerate(uses):
                o.data.materials[i] = sheets[u]
        k.prop(kind, {n: tuple(s) for n, s in made.items()}, end=end)


if __name__ == '__main__':
    k.reset()
    job, *rest = k.argv()
    if job == 'sheet':
        {'timber': sheet_timber, 'sawn': sheet_sawn}[rest[0]]()
    else:
        Path(rest[0]).mkdir(parents=True, exist_ok=True)
        models(Path(rest[0]))
