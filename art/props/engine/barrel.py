"""Barrels: v0 to v2 steel drums, v3 a wooden cask, v<n>x what a tank leaves of them. Copy this file for a kind of your own.

pwsh -NoProfile -File tools/blender.ps1 -Do ' -b --factory-startup --python art/props/engine/barrel.py -- <folder for previews>'
"""
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / 'tools' / 'blender'))
import dpkit as k  # noqa: E402

R, H = 0.292, 0.88
LOOK = Path(k.argv()[0]) if k.argv() else None


def lathe(name, prof, n):
    """Turns (radius, height) points about Z."""
    bm = bmesh.new()
    rings = [[bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for a in np.linspace(0, math.tau, n, endpoint=False)] if r > 1e-4 else [bm.verts.new((0, 0, z))] for r, z in prof]
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            q = [a[i % len(a)], a[(i + 1) % len(a)], b[(i + 1) % len(b)], b[i % len(b)]]
            bm.faces.new(list(dict.fromkeys(q)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return k.smooth(o, 35)


def round_bead(z, r, out, w, m):
    return [(r + out * math.sin(math.pi * t), z - w / 2 + w * t) for t in np.linspace(0, 1, m)]


def drum(name, n, m):
    """200 litre drum: rolled rims, two rolling hoops, three shallow ribs, sunken lid with two bungs."""
    p = [(0, 0.022), (R - 0.018, 0.022), (R - 0.014, 0.004), (R - 0.006, 0), (R + 0.004, 0.004), (R + 0.006, 0.012), (R, 0.022)]
    for z, out, w in ((H * 0.17, 0.004, 0.03), (H * 0.34, 0.012, 0.045), (H * 0.5, 0.004, 0.03), (H * 0.66, 0.012, 0.045), (H * 0.83, 0.004, 0.03)):
        p += round_bead(z, R, out, w, m)
    p += [(R, H - 0.022), (R + 0.006, H - 0.012), (R + 0.004, H - 0.004), (R - 0.006, H), (R - 0.014, H - 0.004), (R - 0.018, H - 0.022), (R * 0.72, H - 0.02), (R * 0.7, H - 0.024), (0, H - 0.024)]
    return k.join([lathe(name, p, n), *bungs(name, max(6, n // 6))], name)


def bungs(name, n):
    out = []
    for x, y, r in ((0.19, 0.03, 0.036), (-0.2, -0.05, 0.02)):
        b = lathe(name + 'b', [(0, H - 0.03), (r * 1.25, H - 0.03), (r * 1.25, H - 0.02), (r, H - 0.016), (r, H - 0.008), (r * 0.6, H - 0.006), (0, H - 0.01)], n)
        b.location = (x, y, 0)
        out.append(k.apply(b, True))
    return out


def drum_low(name, n=22):
    """Outline of the drum only: rims and the two rolling hoops. Everything else is in the normal picture."""
    p = [(0, 0.022), (R - 0.016, 0.022), (R - 0.012, 0), (R + 0.004, 0.002), (R, 0.024)]
    for z in (H * 0.34, H * 0.66):
        p += [(R, z - 0.022), (R + 0.012, z), (R, z + 0.022)]
    return lathe(name, p + [(R, H - 0.024), (R + 0.004, H - 0.002), (R - 0.012, H), (R - 0.016, H - 0.022), (0, H - 0.024)], n)


def bulge(z):
    return 0.232 + 0.062 * math.sin(math.pi * (0.12 + 0.76 * z / H)) ** 1.2


def cask_low(name, n=22):
    p = [(0, 0.045), (bulge(0) - 0.026, 0.045), (bulge(0) - 0.022, 0), (bulge(0), 0)]
    for z, w in ((0.07, 0.045), (0.25, 0.04), (H - 0.25, 0.04), (H - 0.07, 0.045)):
        p += [(bulge(z - w / 2) + 0.004, z - w / 2), (bulge(z + w / 2) + 0.004, z + w / 2)]
    return lathe(name, p + [(bulge(H), H), (bulge(H) - 0.022, H), (bulge(H) - 0.026, H - 0.045), (0, H - 0.045)], n)


def cask(name, n, m):
    """Oak cask: bulged staves with grooves, four iron hoops, sunken head."""
    p = [(0, 0.045), (bulge(0) - 0.03, 0.045), (bulge(0) - 0.024, 0), (bulge(0) - 0.004, 0)] + [(bulge(z), z) for z in np.linspace(0.01, H - 0.01, m * 4)] + [(bulge(H) - 0.004, H), (bulge(H) - 0.024, H), (bulge(H) - 0.03, H - 0.045), (0, H - 0.045)]
    body = lathe(name, p, n)
    if n > 100:
        for v in body.data.vertices:
            x, y, z = v.co
            r, a = math.hypot(x, y), math.atan2(y, x)
            if r > bulge(z) - 0.012:
                s = abs(((a / math.tau * 20) % 1) - 0.5) * 2
                f = 1 - 0.011 / r * max(0, (s - 0.9) / 0.1)
                v.co.x, v.co.y = x * f, y * f
    hoops = []
    for z, w in ((0.07, 0.045), (0.25, 0.04), (H - 0.25, 0.04), (H - 0.07, 0.045)):
        a, b = bulge(z - w / 2), bulge(z + w / 2)
        hoops.append(lathe(name + 'h', [(a - 0.01, z - w / 2), (a + 0.005, z - w / 2), (b + 0.005, z + w / 2), (b - 0.01, z + w / 2)], n))
    for h in hoops:
        h.data.materials.append(STEEL_BARE)
    body.data.materials.append(OAK)
    return k.join([body, *hoops], name)


def nodes(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')

    def add(kind, ins=(), **props):
        n = t.nodes.new(kind)
        for a, v in props.items():
            setattr(n, a, v)
        for i, v in dict(ins).items():
            if hasattr(v, 'links'):
                t.links.new(v, n.inputs[i])
            else:
                n.inputs[i].default_value = v
        return n
    return m, t, b, add


def ramp(add, x, a, b):
    return add('ShaderNodeMapRange', {0: x, 1: a, 2: b}, interpolation_type='SMOOTHSTEP').outputs[0]


def mix(add, f, a, b):
    n = add('ShaderNodeMix', data_type='RGBA')
    for i, v in ((0, f), (6, a), (7, b)):
        if hasattr(v, 'links'):
            n.id_data.links.new(v, n.inputs[i])
        else:
            n.inputs[i].default_value = v
    return n.outputs[2]


def painted(name, paint, rusty, seed):
    """Paint that is chipped to rust on edges and in spots, dirt in the corners, runs from the ribs."""
    m, t, b, add = nodes(name)
    pos = add('ShaderNodeTexCoord').outputs[3]
    shift = add('ShaderNodeVectorMath', {0: pos, 1: (seed * 3.7, seed * 1.3, 0)}).outputs[0]
    tall = add('ShaderNodeVectorMath', {0: shift, 1: (1, 1, 0.14)}, operation='MULTIPLY').outputs[0]
    noise = lambda v, s, d=6.0: add('ShaderNodeTexNoise', {'Vector': v, 'Scale': s, 'Detail': d, 'Roughness': 0.62}).outputs[0]
    edge = ramp(add, add('ShaderNodeNewGeometry').outputs['Pointiness'], 0.503, 0.545)
    big, fine, runs = noise(shift, 3.2), noise(shift, 26.0), noise(tall, 17.0)
    patch = ramp(add, add('ShaderNodeMath', {0: big, 1: add('ShaderNodeMath', {0: fine, 1: 0.45}, operation='MULTIPLY').outputs[0]}).outputs[0], 0.93 - rusty, 0.99 - rusty)
    chip = add('ShaderNodeMath', {0: patch, 1: add('ShaderNodeMath', {0: edge, 1: ramp(add, fine, 0.42, 0.56)}, operation='MULTIPLY').outputs[0]}, operation='MAXIMUM').outputs[0]
    occ = add('ShaderNodeAmbientOcclusion', {'Distance': 0.06}, samples=12).outputs[1]
    dirt = ramp(add, occ, 0.95, 0.45)
    rust = mix(add, fine, (0.028, 0.011, 0.006, 1), (0.235, 0.078, 0.022, 1))
    faded = mix(add, ramp(add, big, 0.3, 0.75), paint, tuple(c * 0.72 + 0.05 for c in paint[:3]) + (1,))
    streaked = mix(add, add('ShaderNodeMath', {0: ramp(add, runs, 0.54, 0.74), 1: 0.55}, operation='MULTIPLY').outputs[0], faded, (0.1, 0.045, 0.02, 1))
    col = mix(add, dirt, mix(add, chip, streaked, rust), (0.032, 0.026, 0.02, 1))
    rough = add('ShaderNodeMapRange', {0: add('ShaderNodeMath', {0: chip, 1: dirt}, operation='MAXIMUM').outputs[0], 3: 0.46, 4: 0.9}).outputs[0]
    t.links.new(col, b.inputs['Base Color'])
    t.links.new(rough, b.inputs['Roughness'])
    height = add('ShaderNodeMath', {0: add('ShaderNodeMath', {0: chip, 1: -0.6}, operation='MULTIPLY').outputs[0], 1: add('ShaderNodeMath', {0: fine, 1: chip}, operation='MULTIPLY').outputs[0]}).outputs[0]
    t.links.new(add('ShaderNodeBump', {'Strength': 0.55, 'Distance': 0.004, 'Height': height}).outputs[0], b.inputs['Normal'])
    return m


def bare_steel():
    m, t, b, add = nodes('hoop')
    n = add('ShaderNodeTexNoise', {'Vector': add('ShaderNodeTexCoord').outputs[3], 'Scale': 22.0, 'Detail': 6.0}).outputs[0]
    t.links.new(mix(add, ramp(add, n, 0.4, 0.62), (0.05, 0.045, 0.04, 1), (0.16, 0.06, 0.022, 1)), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.78
    b.inputs['Metallic'].default_value = 0.35
    return m


def oak():
    m, t, b, add = nodes('oak')
    pos = add('ShaderNodeTexCoord').outputs[3]
    grain = add('ShaderNodeTexNoise', {'Vector': add('ShaderNodeVectorMath', {0: pos, 1: (34, 34, 1.6)}, operation='MULTIPLY').outputs[0], 'Scale': 2.2, 'Detail': 8.0}).outputs[0]
    big = add('ShaderNodeTexNoise', {'Vector': pos, 'Scale': 4.0, 'Detail': 4.0}).outputs[0]
    dirt = ramp(add, add('ShaderNodeAmbientOcclusion', {'Distance': 0.05}, samples=12).outputs[1], 0.95, 0.5)
    wood = mix(add, ramp(add, grain, 0.32, 0.68), (0.072, 0.044, 0.026, 1), (0.235, 0.165, 0.105, 1))
    t.links.new(mix(add, dirt, mix(add, ramp(add, big, 0.5, 0.75), wood, (0.13, 0.115, 0.1, 1)), (0.02, 0.015, 0.011, 1)), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.84
    t.links.new(add('ShaderNodeBump', {'Strength': 0.45, 'Distance': 0.003, 'Height': grain}).outputs[0], b.inputs['Normal'])
    return m


def crease(t):
    """1 on the line of a fold, 0 beside it; one fold per unit."""
    return max(0.0, 1 - 7 * abs((t % 1) - 0.5))


def press(o, seed):
    """Drum that a track went over: flat steel with sharp folds, the stiff rims still stand up a little."""
    a, b, c = np.random.default_rng(seed).uniform(0, 1, 3)
    for v in o.data.vertices:
        x, y, z = v.co
        l, side, up = z - H / 2, x * 1.3, (y + R) / (2 * R)
        end = (abs(l) / (H / 2)) ** 8
        h = 0.075 + 0.03 * math.sin(l * 5 + a * 6) + end * (0.085 + 0.05 * math.sin(side * 9 + c * 6)) - 0.034 * crease(l * 2.6 + side * 1.5 + a) - 0.028 * crease(l * 1.9 - side * 2.3 + b) - 0.03 * crease(side * 2.1 + 0.4 * l + c)
        v.co = (l * (1.03 - 0.05 * abs(math.sin(side * 7 + a * 6))), side * (1 + 0.05 * math.sin(l * 11 + b * 6)), max(0.0, up * max(0.03, h)))
    o.data.update()
    return k.smooth(o, 28)


def drum_flat(name, seed):
    p = [(0, 0.022), (R - 0.016, 0.022), (R - 0.012, 0), (R + 0.004, 0.002)] + [(R, z) for z in np.linspace(0.03, H - 0.03, 9)] + [(R + 0.004, H - 0.002), (R - 0.012, H), (R - 0.016, H - 0.022), (0, H - 0.024)]
    return press(lathe(name, p, 24), seed)


def slab(name, size, segs, bend, twist, split):
    """Board along X, bent up in the middle, with a ragged end when `split`."""
    lx, ly, lz = size
    bm = bmesh.new()
    rows = []
    for i in range(segs + 1):
        t = i / segs * 2 - 1
        z, tw = bend * (1 - t * t), twist * t
        cut = split and i == segs
        rows.append([bm.verts.new((lx * t / 2 - (0.05 * (j % 3 > 0) if cut else 0), y, z + q + y * tw)) for j, (y, q) in enumerate(((-ly / 2, 0), (ly / 2, 0), (ly / 2, lz), (-ly / 2, lz)))])
    for p, q in zip(rows, rows[1:]):
        for j in range(4):
            bm.faces.new((p[j], p[(j + 1) % 4], q[(j + 1) % 4], q[j]))
    bm.faces.new(rows[0][::-1])
    bm.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return k.smooth(o, 30)


def cask_flat(name, fine):
    """Cask that a track went over: staves in a heap, two bent hoops, the head in two halves."""
    rng, parts = np.random.default_rng(8), []

    def lay(o, x, y, z, yaw, mat, row):
        for key, of in (('part', lambda v: len(parts)), ('row', row)):
            o.data.attributes.new(key, 'INT', 'POINT').data.foreach_set('value', [of(v) for v in range(len(o.data.vertices))])
        o.location, o.rotation_euler = (x, y, z), (0, 0, yaw)
        o.data.materials.append(mat)
        parts.append(k.apply(o, True))
    for i in range(13):
        short = i % 4 == 3
        o = slab(f'{name}s{i}', (H * (rng.uniform(0.45, 0.6) if short else 0.98), rng.uniform(0.066, 0.086), 0.02), 12 if fine else 3, 0.035 if i % 3 else 0.012, rng.uniform(-0.12, 0.12), short)
        lay(o, rng.uniform(-0.05, 0.05), (i % 7 - 3) * 0.088, (i // 7) * 0.05, rng.uniform(-0.1, 0.1) + (i // 7) * rng.uniform(-0.5, 0.5), OAK, lambda v: v // 4)
    for i, (x, y) in enumerate(((-0.16, 0.03), (0.2, -0.05))):
        n = 64 if fine else 15
        o = lathe(f'{name}h{i}', [(0.262, 0), (0.268, 0), (0.268, 0.036), (0.262, 0.036), (0.262, 0)], n)
        for v in o.data.vertices:
            a = math.atan2(v.co.y, v.co.x)
            v.co = (v.co.x * 0.72 + 0.03 * math.sin(3 * a + i), v.co.y * 1.18, v.co.z + 0.03 * math.sin(2 * a + 1.3 * i))
        lay(o, x, y, 0.105, 0.4 * i, STEEL_BARE, lambda v: v % n)
    return k.join(parts, name)


def coarser(low, name, rows, wider=None):
    """Copy of a crushed cask with the parts in `rows` only, each cut down to the cross sections named there, so that every stave stays closed."""
    o = k.copy(low, name)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    part, row = bm.verts.layers.int['part'], bm.verts.layers.int['row']
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v[part] not in rows], context='VERTS')
    bmesh.ops.dissolve_edges(bm, edges=[e for e in bm.edges if e.verts[0][row] == e.verts[1][row] not in rows[e.verts[0][part]]], use_verts=True)
    for n, by in (wider or {}).items():
        vs = [v for v in bm.verts if v[part] == n]
        mid = sum(v.co.y for v in vs) / len(vs)
        for v in vs:
            v.co.y = mid + (v.co.y - mid) * by
    bm.to_mesh(o.data)
    bm.free()
    return k.smooth(o, 30)


k.reset()
STEEL_BARE, OAK = bare_steel(), oak()
paints = [painted('green', (0.052, 0.066, 0.034, 1), 0.02, 1), painted('red', (0.19, 0.03, 0.018, 1), 0.06, 2), painted('blue', (0.03, 0.062, 0.095, 1), 0.12, 3)]
pairs, models = [], {}
for i in range(4):
    for state in ('', 'x'):
        if state:
            high, low = (cask_flat(f'high{i}x', True), cask_flat(f'v{i}x', False)) if i == 3 else (press(drum(f'high{i}x', 180, 24), i), drum_flat(f'v{i}x', i))
        else:
            high, low = (cask if i == 3 else drum)(f'high{i}', 180, 9), (cask_low if i == 3 else drum_low)(f'v{i}')
        if i < 3:
            high.data.materials.append(paints[i])
        low.data.materials.clear()
        pairs.append(([high], low))
        models[f'v{i}{state}'] = low
k.atlas([low for _, low in pairs])
k.sheets('barrel', **k.bake_sheet(pairs, cage=0.012, occ_m=0.3))
heap, ends = models['v3x'], (0, 3)
models['v3x'] = (heap, coarser(heap, 'heap1', {**{i: ends for i in range(13) if i % 4 != 3}, 13: range(0, 15, 3), 14: range(0, 15, 3)}), coarser(heap, 'heap2', {1: ends, 5: ends, 9: ends}, {1: 3.4, 5: 3.4, 9: 2}))
k.prop('barrel', models, end=350)
if LOOK:
    LOOK.mkdir(parents=True, exist_ok=True)
    for n, (high, _) in enumerate(pairs):
        high[0].location = ((n // 2) * 1.0, -1.2 if n % 2 else 0, 0)
    k.preview(LOOK / 'barrel_high.png', [h[0] for h, _ in pairs], 1100, 20, 24)
