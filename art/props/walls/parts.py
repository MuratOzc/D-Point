"""Loose stones, bricks, tiles and lumps, modelled heavy and baked onto light ones that share the sheet mason_bits.
pwsh -NoProfile -File tools/blender.ps1 -Do ' -b --factory-startup --python art/props/walls/parts.py' """
import math
import sys
import time
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2] / 'tools' / 'blender'))
import dpkit as k  # noqa: E402

RAW = Path(__file__).resolve().parents[2] / '_work/walls/raw'
SHEET, SIZE = 'mason_bits', 1024
T0 = time.time()


def _hash(i, seed):
    n = (i[..., 0] * 73856093) ^ (i[..., 1] * 19349663) ^ (i[..., 2] * 83492791) ^ (seed * 2654435761 & 0x7FFFFFFF)
    n = (n ^ (n >> 13)) * 1274126177 & 0x7FFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFFFF) / 0xFFFFFF


def noise(p, size, seed=0):
    q = p / size
    i = np.floor(q).astype(np.int64)
    f = q - i
    f = f * f * (3 - 2 * f)
    out = 0
    for c in range(8):
        o = np.array([c & 1, c >> 1 & 1, c >> 2 & 1])
        out = out + np.prod(np.where(o, f, 1 - f), axis=-1) * _hash(i + o, seed)
    return out * 2 - 1


def fbm(p, size, seed=0, n=4):
    return sum(noise(p, size / 2 ** o, seed + o * 17) / 2 ** o for o in range(n)) / 1.8


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


bpy.ops.wm.read_factory_settings(use_empty=True)
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=6, radius=1)
_me = bpy.data.meshes.new('ico')
bm.to_mesh(_me)
bm.free()
DIRS = np.empty(len(_me.vertices) * 3, np.float32)
_me.vertices.foreach_get('co', DIRS)
DIRS = DIRS.reshape(-1, 3).astype(float)
TRIS = np.empty(len(_me.polygons) * 3, np.int32)
_me.loops.foreach_get('vertex_index', TRIS)
TRIS = TRIS.reshape(-1, 3)


def convex(half, planes, round_, seed):
    """Convex lump: a box of half extents with more planes cutting it, edges rounded over `round_` metres."""
    half = np.array(half, float)
    d = DIRS * half ** 0.65
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    N = [np.array(n, float) for n in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))]
    C = [half[0], half[0], half[1], half[1], half[2], half[2]]
    for n, c in planes:
        n = np.array(n, float)
        n /= np.linalg.norm(n)
        N.append(n)
        C.append(c)
    q = np.stack([np.maximum(d @ n, 1e-4) / c for n, c in zip(N, C)])
    p = 14 * float(half.min()) / max(round_, 1e-3) * 0.08
    p = np.clip(p, 6, 60)
    m = q.max(0)
    return d / (m * ((q / m) ** p).sum(0) ** (1 / p))[:, None]


def normals(v, t):
    n = np.zeros_like(v)
    f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    for i in range(3):
        np.add.at(n, t[:, i], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


MATS = {}


def material(tex, scale):
    key = tex, scale
    if key in MATS:
        return MATS[key]
    m = bpy.data.materials.new(f'{tex}')
    m.use_nodes = True
    t = m.node_tree
    b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    a = t.nodes.new('ShaderNodeVertexColor')
    a.layer_name = 'c'
    mix = t.nodes.new('ShaderNodeMix')
    mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
    mix.inputs[0].default_value = 1
    im = k.image(k.ENV / '_textures' / tex / f'{tex}_BaseColor.jpg')
    px = np.empty(im.size[0] * im.size[1] * 4, np.float32)
    im.pixels.foreach_get(px)
    mean = px.reshape(-1, 4)[::97, :3]
    mean = np.where(mean <= 0.04045, mean / 12.92, ((mean + 0.055) / 1.055) ** 2.4).mean()
    c = t.nodes.new('ShaderNodeTexCoord')
    mp = t.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (scale,) * 3
    tx = t.nodes.new('ShaderNodeTexImage')
    tx.image, tx.projection, tx.projection_blend = im, 'BOX', 0.25
    gain = t.nodes.new('ShaderNodeVectorMath')
    gain.operation = 'SCALE'
    gain.inputs['Scale'].default_value = 1 / mean
    t.links.new(c.outputs['Object'], mp.inputs[0])
    t.links.new(mp.outputs[0], tx.inputs[0])
    t.links.new(tx.outputs[0], gain.inputs[0])
    t.links.new(gain.outputs[0], mix.inputs[6])
    t.links.new(a.outputs[0], mix.inputs[7])
    t.links.new(mix.outputs[2], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.9
    MATS[key] = m
    return m


def mesh(name, v, t, col, tex, scale):
    me = bpy.data.meshes.new(name)
    me.from_pydata(v.tolist(), [], t.tolist())
    a = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
    a.data.foreach_set('color', np.column_stack([np.clip(col, 0, 1), np.ones(len(v))]).astype(np.float32).ravel())
    me.materials.append(material(tex, scale))
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def weather(v, t, base, seed, edge=0.35, moss=0.0, dirt=0.25, sat=0.1):
    n = normals(v, t)
    g = np.random.default_rng(seed)
    col = np.array(base) * (1 + 0.16 * fbm(v, 0.05, seed + 1) + 0.12 * fbm(v, 0.16, seed + 2))[:, None]
    col = col * (1 + sat * fbm(v, 0.12, seed + 3)[:, None] * np.array([1, 0.1, -1.2]))
    lap = np.zeros(len(v))
    cnt = np.zeros(len(v))
    for i, j in ((0, 1), (1, 2), (2, 0)):
        e = ((v[t[:, i]] - v[t[:, j]]) * n[t[:, i]]).sum(1) / np.maximum(np.linalg.norm(v[t[:, i]] - v[t[:, j]], axis=1), 1e-9)
        np.add.at(lap, t[:, i], e)
        np.add.at(cnt, t[:, i], 1)
    lap = np.clip(lap / cnt * 3.5, -1, 1)
    col = col * (1 + edge * np.clip(lap, 0, 1) - 0.4 * np.clip(-lap, 0, 1))[:, None]
    col = col * (1 - dirt * smooth(-0.1, 0.8, fbm(v, 0.09, seed + 5)))[:, None]
    if moss:
        w = smooth(0.1, 0.9, n[:, 2] * 0.7 + fbm(v, 0.10, seed + 6) * 1.1 - 0.75 + moss)[:, None]
        col = col * (1 - w) + np.array([0.075, 0.088, 0.026]) * (1 + 0.5 * fbm(v, 0.014, seed + 7))[:, None] * w
    return col


PIECES = []


def add(name, high, tris, weight=1.0):
    PIECES.append((name, high, tris, weight))


def stone(name, half, seed, tris, base, chips=7, round_=0.018, rough=0.010, moss=0.0, tex='stone', scale=1.1, weight=1.0, flat_top=False):
    g = np.random.default_rng(seed)
    planes = []
    for _ in range(chips):
        d = g.normal(size=3)
        if flat_top:
            d[2] = d[2] * 0.35
        d /= np.linalg.norm(d)
        planes.append((d, (np.abs(d) * np.array(half)).sum() * g.uniform(0.62, 0.92)))
    v = convex(half, planes, round_, seed)
    n = normals(v, TRIS)
    v = v + n * (rough * fbm(v, 0.13, seed, 5) + rough * 0.4 * fbm(v, 0.02, seed + 9, 3))[:, None]
    add(name, [mesh(name, v, TRIS, weather(v, TRIS, base, seed, moss=moss), tex, scale)], tris, weight)


def brick(seed, half=(0.125, 0.06, 0.0325), chips=5, cut=None, at=None):
    g = np.random.default_rng(seed)
    planes = []
    for _ in range(chips):
        s = g.choice([-1, 1], 3)
        d = s * g.uniform(0.35, 1, 3)
        d /= np.linalg.norm(d)
        planes.append((d, float((np.abs(d) * np.array(half)).sum() * g.uniform(0.80, 0.94))))
    if cut is not None:
        d = np.array([1, g.uniform(-0.35, 0.35), g.uniform(-0.35, 0.35)])
        planes.append((d / np.linalg.norm(d), cut))
    v = convex(half, planes, 0.002, seed)
    n = normals(v, TRIS)
    broken = np.zeros(len(v))
    for d, c in planes:
        broken = np.maximum(broken, smooth(0.985, 0.999, (v @ d) / c))
    v = v + n * (0.0013 * fbm(v, 0.03, seed, 4) + broken * 0.0045 * fbm(v, 0.022, seed + 3, 4))[:, None]
    tone = np.array([[0.205, 0.084, 0.055], [0.175, 0.072, 0.050], [0.235, 0.105, 0.066], [0.115, 0.058, 0.047], [0.255, 0.132, 0.084]][g.integers(5)])
    col = weather(v, TRIS, tone, seed, dirt=0.2)
    fresh = np.array([0.32, 0.145, 0.082]) * (1 + 0.25 * fbm(v, 0.012, seed + 8))[:, None]
    col = col * (1 - 0.8 * broken[:, None]) + fresh * 0.8 * broken[:, None]
    lime = smooth(0.05, 0.6, fbm(v, 0.045, seed + 11) + 0.5 * (np.abs(n[:, 2]) - 0.6))
    lime = lime * g.uniform(0.35, 0.95)
    v = v + n * (lime * 0.003)[:, None]
    col = col * (1 - lime[:, None]) + np.array([0.30, 0.275, 0.225]) * lime[:, None]
    if at is not None:
        v = v @ np.array(at)[:3, :3].T + np.array(at)[:3, 3]
    return v, col


def one_brick(name, seed, tris, cut=None):
    v, col = brick(seed, cut=cut)
    add(name, [mesh(name, v, TRIS, col, 'stone', 1.6)], tris, 1.35)


def clump(name, seed, cells, tris):
    """Bricks still held by their mortar."""
    obs = []
    lo, hi = np.full(3, 9.0), np.full(3, -9.0)
    for i, (x, y, z, r) in enumerate(cells):
        m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(r), 4, 'Z')
        v, col = brick(seed + i, chips=4, at=m)
        lo, hi = np.minimum(lo, v.min(0)), np.maximum(hi, v.max(0))
        obs.append(mesh(f'{name}{i}', v, TRIS, col, 'stone', 1.6))
    half = (hi - lo) / 2 - 0.007
    v = convex(half, [], 0.01, seed) + (hi + lo) / 2
    n = normals(v, TRIS)
    v = v + n * (0.004 * fbm(v, 0.03, seed + 40, 4))[:, None]
    obs.append(mesh(f'{name}m', v, TRIS, np.array([0.27, 0.245, 0.20]) * (1 + 0.2 * fbm(v, 0.02, seed + 41))[:, None], 'stone', 1.6))
    add(name, obs, tris)


def tile(name, seed, tris, cut=None):
    """Hollow roof tile, 0.42 m long."""
    g = np.random.default_rng(seed)
    nu, nv = 60, 100
    a, y = np.meshgrid(np.linspace(-1.35, 1.35, nu), np.linspace(-0.21, 0.21, nv))
    r = 0.092 - 0.014 * (y / 0.21)
    top = np.stack([np.sin(a) * r, y, np.cos(a) * r - 0.055], -1).reshape(-1, 3)
    r2 = r - 0.013
    low = np.stack([np.sin(a) * r2, y, np.cos(a) * r2 - 0.055], -1).reshape(-1, 3)
    q = lambda i, j: i * nu + j
    f, b = [], nu * nv
    for i in range(nv - 1):
        for j in range(nu - 1):
            f += [(q(i, j), q(i, j + 1), q(i + 1, j + 1)), (q(i, j), q(i + 1, j + 1), q(i + 1, j))]
            f += [(b + q(i, j), b + q(i + 1, j + 1), b + q(i, j + 1)), (b + q(i, j), b + q(i + 1, j), b + q(i + 1, j + 1))]
    rim = [q(0, j) for j in range(nu)] + [q(i, nu - 1) for i in range(1, nv)] + [q(nv - 1, j) for j in range(nu - 2, -1, -1)] + [q(i, 0) for i in range(nv - 2, 0, -1)]
    for i, c in enumerate(rim):
        d = rim[(i + 1) % len(rim)]
        f += [(c, b + c, b + d), (c, b + d, d)]
    v, t = np.concatenate([top, low]), np.array(f)
    if cut is not None:
        edge = cut + 0.018 * noise(v * [1, 0, 1], 0.03, seed) + 0.03 * noise(v * [1, 0, 1], 0.09, seed + 1) + v[:, 0] * g.uniform(-0.5, 0.5)
        v[:, 1] = np.minimum(v[:, 1], edge)
    n = normals(v, t)
    v = v + n * (0.0014 * fbm(v, 0.03, seed + 2, 4))[:, None]
    col = weather(v, t, [0.285, 0.128, 0.070], seed, moss=0.05, dirt=0.4, sat=0.2)
    lich = smooth(0.35, 0.7, fbm(v, 0.05, seed + 20))[:, None] * 0.55
    col = col * (1 - lich) + np.array([0.24, 0.215, 0.165]) * lich
    add(name, [mesh(name, v, t, col, 'tile', 0.7)], tris, 1.1)


def flake(name, seed, r, thick, tris):
    """Slab of plaster fallen off a wall: painted side up."""
    g = np.random.default_rng(seed)
    planes = [((math.cos(a), math.sin(a), g.uniform(-0.2, 0.2)), r * g.uniform(0.55, 1)) for a in np.sort(g.uniform(0, math.tau, 8))]
    v = convex((r, r * 0.8, thick / 2), planes, 0.002, seed)
    n = normals(v, TRIS)
    v = v + n * (0.0016 * fbm(v, 0.03, seed, 4) * (1 + 2 * (n[:, 2] < 0.3)))[:, None]
    face = smooth(0.75, 0.95, n[:, 2])[:, None]
    col = np.array([0.30, 0.262, 0.205]) * (1 + 0.25 * fbm(v, 0.02, seed + 5))[:, None] * (1 - face) + np.array([0.52, 0.49, 0.43]) * (1 + 0.1 * fbm(v, 0.06, seed + 6))[:, None] * face
    add(name, [mesh(name, v, TRIS, col, 'stone', 1.3)], tris, 0.9)


GREY = (0.245, 0.228, 0.195)
for i, (a, b, c) in enumerate(((0.26, 0.24, 0.062), (0.20, 0.25, 0.075), (0.30, 0.235, 0.052), (0.17, 0.23, 0.085))):
    stone(f'cope{i}', (a, b, c), 100 + i, 14, np.array(GREY) * (1.05, 0.9, 1.15, 0.95)[i], chips=7, round_=0.012, rough=0.010, moss=0.18, weight=0.85, flat_top=True)
for i, (a, b, c) in enumerate(((0.16, 0.11, 0.085), (0.20, 0.13, 0.075), (0.12, 0.10, 0.09), (0.15, 0.13, 0.055), (0.095, 0.075, 0.06))):
    stone(f'stone{i}', (a, b, c), 200 + i, (18, 18, 16, 14, 12)[i], np.array(GREY) * (1, 0.8, 1.2, 0.95, 1.1)[i], chips=8, round_=0.010, rough=0.010)
for i in range(4):
    one_brick(f'brick{i}', 300 + i, 12)
for i in range(3):
    one_brick(f'half{i}', 320 + i, 12, cut=(0.03, 0.06, 0.012)[i])
clump('clump0', 340, [(-0.13, 0, 0, 0), (0.13, 0.004, 0, 0), (0, 0, 0.077, 0), (0.24, 0.06, 0.077, 90), (0.0, 0.13, 0, 0)], 32)
clump('clump1', 350, [(0, 0, 0, 0), (0.0, 0.125, 0, 0), (-0.06, 0.06, 0.077, 90), (0.07, 0.06, 0.077, 90)], 24)
tile('tile0', 400, 24)
tile('tile1', 401, 24)
tile('tileb', 402, 22, cut=0.02)
for i in range(3):
    flake(f'flake{i}', 420 + i, (0.17, 0.12, 0.08)[i], 0.022, (12, 10, 10)[i])
for i, (a, b, c) in enumerate(((0.34, 0.26, 0.09), (0.24, 0.20, 0.10), (0.15, 0.12, 0.085))):
    stone(f'lump{i}', (a, b, c), 440 + i, (24, 20, 16)[i], np.array([0.27, 0.262, 0.245]), chips=9, round_=0.004, rough=0.014, tex='concrete', scale=0.5, weight=0.85)

lows, highs = [], []
print('modelled', time.time() - T0, flush=True)
for i, (name, high, tris, weight) in enumerate(PIECES):
    low = k.join([k.copy(o, f'{name}_c{j}') for j, o in enumerate(high)], f'low_{name}')
    if len(high) > 1:
        k.modifier(low, 'REMESH', mode='VOXEL', voxel_size=0.009)
    k.decimate(low, tris, angle=80)
    while low.data.color_attributes:
        low.data.color_attributes.remove(low.data.color_attributes[0])
    k.unwrap(low, 0.01, 75)
    uv = low.data.uv_layers[0].data
    a = np.empty(len(uv) * 2, np.float32)
    uv.foreach_get('uv', a)
    uv.foreach_set('uv', a * weight)
    at = ((i % 6) * 1.6, (i // 6) * 1.6, 0)
    for o in high + [low]:
        o.location = at
    lows.append(low)
    highs += high
index = {}
for o in lows:
    g = o.vertex_groups.new(name=o.name)
    g.add(range(len(o.data.vertices)), 1, 'REPLACE')
for o in lows:
    k.apply(o, True)
low = k.join(lows, SHEET)
k.only(low)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.average_islands_scale()
bpy.ops.uv.pack_islands(margin=0.004, rotate=True, scale=True)
bpy.ops.object.mode_set(mode='OBJECT')

k.modifier(low, 'TRIANGULATE', keep_custom_normals=True)
me = low.data
uv = np.empty(len(me.loops) * 2, np.float32)
me.uv_layers[0].data.foreach_get('uv', uv)
uv = uv.reshape(-1, 2)
co = np.empty(len(me.vertices) * 3, np.float32)
me.vertices.foreach_get('co', co)
co = co.reshape(-1, 3)
me.calc_loop_triangles()
lt = np.empty(len(me.loop_triangles) * 3, np.int32)
me.loop_triangles.foreach_get('loops', lt)
vi = np.empty(len(me.loops), np.int32)
me.loops.foreach_get('vertex_index', vi)
nr = np.empty(len(me.loops) * 3, np.float32)
me.corner_normals.foreach_get('vector', nr)
nr = nr.reshape(-1, 3)
me.calc_tangents()
tg, sg = np.empty(len(me.loops) * 3, np.float32), np.empty(len(me.loops), np.float32)
me.loops.foreach_get('tangent', tg)
me.loops.foreach_get('bitangent_sign', sg)
tg = tg.reshape(-1, 3)
own = np.array([v.groups[0].group for v in me.vertices])
names = [g.name for g in low.vertex_groups]
game = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1)
(RAW / 'parts').mkdir(parents=True, exist_ok=True)
lt = lt.reshape(-1, 3)
for i, (name, *_r) in enumerate(PIECES):
    m = np.array([names[own[vi[t[0]]]] == f'low_{name}' for t in lt])
    t = lt[m]
    at = np.array([(i % 6) * 1.6, (i // 6) * 1.6, 0])
    np.savez(RAW / 'parts' / f'{name}_0.npz', p=game(co[vi[t]] - at), n=game(nr[t]), t=uv[t], g=np.concatenate([game(tg[t]), sg[t][..., None]], -1), s=SHEET)
    print(name, len(t))

print('unwrapped', time.time() - T0, flush=True)
k.cycles(4).cycles.device = 'CPU'
bpy.context.scene.render.bake.margin = 8
mat = bpy.data.materials.new(SHEET)
mat.use_nodes = True
low.data.materials.clear()
low.data.materials.append(mat)
node = mat.node_tree.nodes.new('ShaderNodeTexImage')
mat.node_tree.nodes.active = node
undo = [k._emit(m, 'Base Color') for m in MATS.values()]
out = {}
for kind, data in (('EMIT', False), ('NORMAL', True)):
    im = bpy.data.images.new(kind, SIZE, SIZE, alpha=False, float_buffer=True)
    im.colorspace_settings.name = 'Non-Color' if data else 'Linear Rec.709'
    node.image = im
    if data:
        for u in undo:
            u()
    k.only(low, *highs)
    bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=0.035, max_ray_distance=0.07)
    out[kind] = k._pixels(im)[::-1, :, :3]
    print(kind, time.time() - T0, flush=True)
np.savez(RAW / f'{SHEET}.npz', **out)
