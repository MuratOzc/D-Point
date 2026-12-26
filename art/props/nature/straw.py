"""Hay: `haystack` (v0) and `hay` (v0 small bales, v1 a round bale), with what is left when something drives through. All straw is modelled blade by blade, baked, and lies on one sheet, `straw`.

pwsh -NoProfile -File tools/blender.ps1 -Do ' -b --factory-startup --python art/props/nature/straw.py -- <folder for previews>'
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import nk  # noqa: E402
from nk import k  # noqa: E402

STACK, SMALL, ROUND = (2.2, 2.2, 1.7), (0.8, 0.7, 0.75), (0.8, 0.7, 0.75)
BALE = (0.88, 0.45, 0.42)


def straw(dark, light, seed):
    """One colour for each blade, darker where little light comes in."""
    m, t, b, add = nk.new_material('blades')
    r = add('ShaderNodeNewGeometry').outputs['Random Per Island']
    hue = add('ShaderNodeTexNoise', {'Vector': add('ShaderNodeTexCoord').outputs[3], 'Scale': 1.3, 'Detail': 3.0}).outputs[0]
    c = nk.mix(add, r, dark, light)
    c = nk.mix(add, nk.math_(add, 'MULTIPLY', nk.ramp(add, hue, 0.45, 0.72), 0.45), c, (0.2, 0.165, 0.105, 1))
    occ = add('ShaderNodeAmbientOcclusion', {'Distance': 0.12}, samples=8).outputs[1]
    t.links.new(nk.mix(add, nk.ramp(add, occ, 0.15, 0.85), (0.045, 0.03, 0.013, 1), c), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.72
    return m


def fibres(name, at, out, along, seed, length=(0.12, 0.3), width=0.006, lift=0.02, mess=0.35):
    """Blades that lie on a surface: `at` where, `out` its normals, `along` the way they run."""
    g, n = np.random.default_rng(seed), len(at)
    unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=1), 1e-9)[:, None]
    side = unit(np.cross(out, along))
    a = g.normal(0, mess, n)[:, None]
    d = unit(along * np.cos(a) + side * np.sin(a) + out * g.normal(0.03, 0.09, n)[:, None])
    side = unit(np.cross(out, d))
    l, w = g.uniform(*length, n)[:, None] / 2, width * g.uniform(0.6, 1.4, n)[:, None] / 2
    c = at + out * g.uniform(0, lift, n)[:, None]
    bend = out * (l * g.uniform(-0.06, 0.16, n)[:, None])
    v = np.stack([c - d * l - side * w, c - d * l + side * w, c + bend - side * w, c + bend + side * w, c + d * l - side * w * 0.6, c + d * l + side * w * 0.6], 1).reshape(-1, 3)
    i = np.arange(n)[:, None, None] * 6
    f = (i + np.array([[0, 2, 3, 1], [2, 4, 5, 3]])).reshape(-1, 4)
    return nk.mesh(name, v, f)


def on(ob, n, seed):
    """Random places on a mesh with its smooth normals."""
    me, g = ob.data, np.random.default_rng(seed)
    me.calc_loop_triangles()
    p, idx = nk.coords(ob), np.array([t.vertices[:] for t in me.loop_triangles])
    nor = np.array([v.normal[:] for v in me.vertices])
    q = p[idx]
    area = np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1)
    t = g.choice(len(idx), n, p=area / area.sum())
    u, v = g.random((2, n))
    u, v = np.where(u + v > 1, 1 - u, u)[:, None], np.where(u + v > 1, 1 - v, v)[:, None]
    mix = lambda a: a[idx[t, 0]] * (1 - u - v) + a[idx[t, 1]] * u + a[idx[t, 2]] * v
    m = mix(nor)
    return mix(p), m / np.linalg.norm(m, axis=1)[:, None]


def skin(core, count, seed, way, **how):
    """A body with straw all over; `way(at, out)` gives the direction of the blades."""
    at, out = on(core, count, seed)
    return k.join([core, fibres(core.name + '_f', at, out, way(at, out), seed, **how)], core.name)


def grid(name, f, nu, nv, closed=True):
    """A surface from f(u, v) with u round and v up."""
    v = [f(i / nu, j / nv) for j in range(nv + 1) for i in range(nu)]
    faces = [(j * nu + i, j * nu + (i + 1) % nu, (j + 1) * nu + (i + 1) % nu, (j + 1) * nu + i) for j in range(nv) for i in range(nu if closed else nu - 1)]
    return nk.soft(nk.mesh(name, v, faces))


def wave(a, s):
    return math.sin(a * 3 + s) * 0.5 + math.sin(a * 5 + s * 2.3) * 0.3 + math.sin(a * 9 + s * 4.1) * 0.2


def stack(name, nu, nv, s=1.0):
    """Hay put up round a pole: bulging sides, pulled in at the foot, a rounded top."""
    hx, hy, hz = STACK

    def f(u, v):
        a, t = u * math.tau, v
        t = math.sin(v * math.pi / 2) ** 0.92
        r = (0.88 + 0.12 * min(1, t / 0.3)) * math.sqrt(max(0.0, 1 - max(0, (t - 0.25) / 0.75) ** 1.7)) if v < 1 else 0.02
        w = 1 - 0.035 + 0.035 * wave(a, s + t * 2)
        return (math.cos(a) * hx * r * w, math.sin(a) * hy * r * w, 2 * hz * 0.965 * t + 0.03 * wave(a * 2, s))
    return grid(name, f, nu, nv)


def pole(name, n):
    a = [(math.cos(i / n * math.tau) * 0.045, math.sin(i / n * math.tau) * 0.045) for i in range(n)]
    v = [(x, y, z) for z in (2 * STACK[2] - 0.3, 2 * STACK[2] + 0.32) for x, y in a]
    return nk.mesh(name, v, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n, 2 * n))])


def spread(name, half, high, n, seed):
    """What is left: hay trodden flat, thick in the middle, torn at the edge."""
    g = np.random.default_rng(seed)

    def f(u, v):
        a, r = u * math.tau, v
        e = 1 + 0.16 * wave(a, seed) + 0.06 * math.sin(a * 13 + seed)
        z = high * (1 - r * r) ** 0.8 * (0.78 + 0.34 * wave(a + r * 4, seed * 1.7)) if v < 1 else -0.03
        return (math.cos(a) * half[0] * 1.35 * r * e, math.sin(a) * half[1] * 1.35 * r * e, z)
    o = grid(name, lambda u, v: f(u, 1 - v), n[0], n[1])
    return o


def box_bale(name, cut):
    """A pressed bale: soft edges, two strings that bite in."""
    lx, ly, lz = (v / 2 for v in BALE)
    n = 26 if cut else 1
    verts, faces = [], []
    sides = [((1, 0, 0), (0, 1, 0), (0, 0, 1)), ((-1, 0, 0), (0, -1, 0), (0, 0, 1)), ((0, 1, 0), (-1, 0, 0), (0, 0, 1)), ((0, -1, 0), (1, 0, 0), (0, 0, 1)), ((0, 0, 1), (1, 0, 0), (0, 1, 0)), ((0, 0, -1), (-1, 0, 0), (0, 1, 0))]
    for o, a, b in sides:
        o, a, b = map(np.array, (o, a, b))
        first = len(verts)
        for j in range(n + 1):
            for i in range(n + 1):
                q = o + a * (i / n * 2 - 1) + b * (j / n * 2 - 1)
                if cut:
                    m = np.abs(q)
                    q = q * (1 - 0.05 * np.prod(np.sort(m)[1:]) ** 6)
                    q = q * [1, *(1 - 0.045 * sum(math.exp(-((q[0] - s) / 0.05) ** 2) for s in (-0.42, 0.42)),) * 2]
                verts.append(q * [lx, ly, lz])
        faces += [(first + j * (n + 1) + i, first + j * (n + 1) + i + 1, first + (j + 1) * (n + 1) + i + 1, first + (j + 1) * (n + 1) + i) for j in range(n) for i in range(n)]
    o = nk.mesh(name, verts, faces)
    k.weld(o, 0.002)
    return nk.soft(o)


def strings(name):
    lx, ly, lz = (v / 2 for v in BALE)
    out = []
    for s in (-0.42, 0.42):
        ring = [(ly * 0.965, lz * 0.965), (-ly * 0.965, lz * 0.965), (-ly * 0.965, -lz * 0.965), (ly * 0.965, -lz * 0.965)]
        v = [(s * lx + e, y * (1 + d), z * (1 + d)) for y, z in ring for e, d in ((-0.006, 0), (0.006, 0), (0, 0.02))]
        out.append(nk.mesh(name, v, [(i * 3 + a, i * 3 + b, (i * 3 + 3) % 12 + b, (i * 3 + 3) % 12 + a) for i in range(4) for a, b in ((0, 2), (2, 1))]))
    return k.join(out, name)


def round_bale(name, n, rows, caps):
    """Rolled hay, 1.5 m high, lying on its side and flattened a little by its weight."""
    hx, hz = ROUND[0], ROUND[2]

    def f(u, v):
        a, x = u * math.tau, (v * 2 - 1) * hx
        r = hz * (1 - 0.035 * abs(v * 2 - 1) ** 7 + 0.008 * wave(a, v * 3))
        return (x, math.cos(a) * r * 0.985, max(0.0, hz * 0.99 + math.sin(a) * r))
    body = grid(name, f, n, rows)
    ends = []
    for s in (-1, 1):
        ring = lambda u, v: (s * hx * (1 - 0.03 * v ** 6 - (0.02 * math.sin(v * 40) if caps > 2 else 0)), math.cos(u * math.tau) * hz * 0.985 * v, max(0.0, hz * 0.99 + math.sin(u * math.tau) * hz * v))
        ends.append(grid(f'{name}e{s}', (lambda u, v: ring(u, 1 - v * 0.999)) if s > 0 else (lambda u, v: ring(-u, 1 - v * 0.999)), n, caps))
    return k.join([body, *ends], name)


def drum(name, n=24):
    """The round bale as a prism: `n` sides, then the two ends."""
    at = [(math.cos(i / n * math.tau) * ROUND[2] * 0.975, max(0.0, ROUND[2] * 0.99 * (1 + math.sin(i / n * math.tau)))) for i in range(n)]
    body = nk.soft(nk.mesh(name, [(x, *p) for x in (-ROUND[0], ROUND[0]) for p in at], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]))
    ends = [nk.mesh(f'{name}{s}', [(s * ROUND[0] * 0.985, *p) for p in at], [tuple(range(n))[::s]]) for s in (-1, 1)]
    return k.join([body, *ends], name)


def coarser(low, name, n=24, step=3):
    """Every third edge of a drum, with the pictures of the sides that stay."""
    me = low.data
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers[0].uv.foreach_get('vector', uv)
    uv, verts, faces, uvs = uv.reshape(-1, 2), [], [], []
    for f in me.polygons:
        if f.index < n:
            if f.index % step:
                continue
            keep = [*zip((f.index, (f.index + step) % n, n + (f.index + step) % n, n + f.index), f.loop_indices)]
        else:
            keep = [*zip(f.vertices, f.loop_indices)][::step]
        faces.append(tuple(range(len(verts), len(verts) + len(keep))))
        verts += [me.vertices[v].co[:] for v, _ in keep]
        uvs += [uv[l] for _, l in keep]
    o = nk.mesh(name, verts, faces, uvs)
    nk.normals_from(low, o)
    return o


def turn_to(ob, x, y, z, yaw):
    ob.location, ob.rotation_euler = (x, y, z), (0, 0, yaw)
    return k.apply(ob, True)


def pile(name, bale):
    """Seven bales as they are thrown together by hand."""
    out = []
    for i, (x, y, z, a) in enumerate(((-0.42, -0.35, 0, 0.03), (0.43, -0.34, 0, 3.10), (-0.41, 0.36, 0, 3.16), (0.44, 0.35, 0, 0.05), (-0.36, -0.02, 1, 1.55), (0.36, 0.03, 1, 4.76), (0.02, 0.02, 2, 0.1))):
        out.append(turn_to(k.copy(bale, f'{name}{i}'), x * 0.8, y * 0.9, BALE[2] * (z + 0.5) * 1.03, a))
    return k.join(out, name)


def steps(name, makers):
    out = []
    for n, make in enumerate(makers):
        o = make()
        o.name = o.data.name = f'{name}_step{n}'
        out.append(o)
    return out


def cut_to(ob, name, n):
    o = k.copy(ob, name)
    if k.tris(o) > n:
        k.modifier(o, 'DECIMATE', ratio=n / k.tris(o))
        nk.normals_from(ob, o)
    return o


k.reset()
work = Path(k.argv()[0])
work.mkdir(parents=True, exist_ok=True)
old, new = straw((0.13, 0.086, 0.032, 1), (0.47, 0.345, 0.15, 1), 1), straw((0.17, 0.115, 0.042, 1), (0.56, 0.42, 0.18, 1), 2)
wood, _, wb, _ = nk.new_material('pole')
wb.inputs['Base Color'].default_value = (0.13, 0.1, 0.075, 1)
twine, _, tb, _ = nk.new_material('twine')
tb.inputs['Base Color'].default_value = (0.32, 0.12, 0.05, 1)

down = lambda p, n: np.cross(np.cross(n, [0, 0, 1.0] + 0 * n), n) + n[:, [1, 0, 2]] * [0.15, -0.15, 0]
round_x = lambda p, n: np.where(np.abs(n[:, :1]) > 0.7, np.cross(p - [0, 0, ROUND[2]], [1.0, 0, 0]), np.cross(n, [1.0, 0, 0]))
long_x = lambda p, n: np.where(np.abs(n[:, :1]) > 0.7, [[0, 0.3, 1.0]], [[1.0, 0.0, 0.0]] + 0 * n)
wild = lambda p, n: np.cross(n, np.random.default_rng(7).normal(size=n.shape))

high = {
    'stack': skin(stack('H_stack', 90, 40), 70000, 1, down, length=(0.2, 0.5), width=0.012, lift=0.05, mess=0.5),
    'round': skin(round_bale('H_round', 90, 24, 14), 42000, 2, round_x, length=(0.12, 0.34), width=0.008, lift=0.018, mess=0.28),
    'bale': skin(box_bale('H_bale', True), 14000, 3, long_x, length=(0.05, 0.2), width=0.006, lift=0.012, mess=0.6),
    'left': skin(spread('H_left', (1, 1), 0.42, (70, 18), 3), 42000, 4, wild, length=(0.15, 0.42), width=0.01, lift=0.05, mess=1.0),
}
for n, o in high.items():
    o.data.materials.append(old if n == 'stack' else new)
low = {'stack': stack('L_stack', 16, 8), 'round': drum('L_round'), 'bale': box_bale('L_bale', False), 'left': spread('L_left', (1, 1), 0.42, (18, 4), 3), 'pole': pole('L_pole', 6)}
cords, mast = strings('H_cords'), pole('H_pole', 12)
cords.data.materials.append(twine)
mast.data.materials.append(wood)
nk.charts(low['stack'], ((1, 1, 0.35), (-1, 1, 0.35), (-1, -1, 0.35), (1, -1, 0.35)))
nk.charts(low['round'], ((1, 0, 0), (-1, 0, 0), (0, 1, 0.6), (0, -1, 0.6), (0, 0, -1)))
nk.charts(low['bale'])
nk.charts(low['left'], ((0, 0, 1),))
nk.charts(low['pole'], ((0, 1, 0), (0, -1, 0), (0, 0, 1)), small=0)
order = ['stack', 'round', 'bale', 'left', 'pole']
nk.pack([low[n] for n in order], weights=(1, 1.35, 2.1, 1.1, 0.8))
got = nk.bake([([high[n]] + ([cords] if n == 'bale' else []) if n != 'pole' else [mast], low[n]) for n in order], 0.32, 0.5, samples=32)
k.sheets('straw', **got)

flat = lambda name, half, high_, n=None: nk.put(k.copy(low['left'], name), nk.coords(low['left']) * [half[0], half[1], high_ / 0.42])
models = {
    'haystack': {'v0': [k.join([k.copy(low['stack'], 's0'), k.copy(low['pole'], 'p0')], 'a0'), k.join([cut_to(low['stack'], 's1', 184), k.copy(low['pole'], 'p1')], 'a1'), cut_to(low['stack'], 'a2', 40)],
                 'v0x': [k.join([flat('f0', STACK, 0.62), nk.put(flat('g0', (0.9, 0.8), 0.55), nk.coords(flat('t', (0.9, 0.8), 0.55)) + [0.7, -0.5, 0.18])], 'b0'), cut_to(flat('f1', STACK, 0.62), 'b1', 110), cut_to(flat('f2', STACK, 0.62), 'b2', 36)]},
    'hay': {'v0': [pile('c0', low['bale']), pile('c1', low['bale']), None], 'v1': [k.copy(low['round'], 'd0'), k.copy(low['round'], 'd1'), coarser(low['round'], 'd2')],
            'v0x': None, 'v1x': None},
}
blocks = []
for i, (z, size) in enumerate(((0.5, (1.8, 3.0, 1)), (1.52, (1.35, 1.95, 1)), (2.55, (1, 1, 1)))):
    o = nk.put(k.copy(low['bale'], f'far{i}'), nk.coords(low['bale']) * size + [0, 0, z * BALE[2]])
    o.data.materials.clear()
    blocks.append(nk.drop_bottom(o, -1, -0.9) if i == 0 else o)
models['hay']['v0'][2] = k.join(blocks, 'c2')
for i, s in (('v0x', 0.4), ('v1x', 1.1)):
    base = [flat(f'{i}{n}', SMALL, 0.34) for n in range(3)]
    if i == 'v0x':
        for n, o in enumerate(base[:2]):
            whole = [turn_to(k.copy(low['bale'], f'{i}w{n}{j}'), *at) for j, at in enumerate(((-0.45, 0.4, 0.17, 0.7), (0.5, -0.35, 0.15, 2.4)))]
            base[n] = k.join([o, *whole], f'{i}j{n}')
    models['hay'][i] = [base[0], cut_to(base[1], f'{i}m', 150), cut_to(base[2], f'{i}f', 36)]
every = [o for kind in models.values() for s in kind.values() for o in s]
print('[steps]', {f'{kind} {v}': [k.tris(o) for o in s] for kind, of in models.items() for v, s in of.items()}, flush=True)
nk.show(got, *every)
for n in range(3):
    line, x = [], 0
    for kind in models.values():
        for s in kind.values():
            w = float(np.ptp(nk.coords(s[n])[:, 0]))
            s[n].location = (x + w / 2, 0, 0)
            x += w + 0.5
            line.append(s[n])
    bpy.context.view_layer.update()
    nk.look(work / f'straw{n}', line, ((0, 8),), (1900, 420), 85, 24, fit_=1.15)
    for o in line:
        o.location = (0, 0, 0)
sheet = bpy.data.materials.new('straw')
for o in every:
    o.data.materials.clear()
    o.data.materials.append(sheet)
for kind, of in models.items():
    k.prop(kind, {v: tuple(s) for v, s in of.items()}, end=1600 if kind == 'haystack' else 900)
