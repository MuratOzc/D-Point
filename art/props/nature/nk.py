"""What the scripts for rocks, wood, hay, snow and ice share. Blender frame: +Z up, metres."""
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / 'tools' / 'blender'))
import dpkit as k  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent))
from grain import fbm, noise, smoothstep  # noqa: E402,F401

PROPS = Path(__file__).resolve().parents[3] / 'public/assets/props'


def coords(ob):
    p = np.empty(len(ob.data.vertices) * 3, np.float32)
    ob.data.vertices.foreach_get('co', p)
    return p.reshape(-1, 3)


def put(ob, p):
    ob.data.vertices.foreach_set('co', np.asarray(p, np.float32).ravel())
    ob.data.update()
    return ob


def scan(folder, name, parts=None):
    """Objects of a scan; `parts` = ends of the names wanted."""
    obs = k.load(Path(folder) / name / f'{name}.gltf')
    if parts:
        for o in [o for o in obs if not o.name.endswith(tuple(parts))]:
            obs.remove(o)
            bpy.data.objects.remove(o)
    return [k.apply(o, True) for o in obs]


def picture_of(mat, socket='Base Color'):
    """The picture that feeds a socket of an imported material."""
    todo = [link.from_node for link in next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs[socket].links]
    while todo:
        n = todo.pop()
        if n.type == 'TEX_IMAGE':
            return n
        todo += [link.from_node for i in n.inputs for link in i.links]
    raise ValueError(f'{mat.name}: no picture in {socket}')


def nodes(mat):
    t = mat.node_tree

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
    return t, next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'), add


def new_material(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    return (m, *nodes(m))


def mix(add, f, a, b, blend='MIX'):
    return add('ShaderNodeMix', {0: f, 6: a, 7: b}, data_type='RGBA', blend_type=blend).outputs[2]


def ramp(add, x, a, b):
    return add('ShaderNodeMapRange', {0: x, 1: a, 2: b}, interpolation_type='SMOOTHSTEP').outputs[0]


def math_(add, op, a, b=0.0):
    return add('ShaderNodeMath', {0: a, 1: b}, operation=op).outputs[0]


def mean_colour(im):
    a = k._pixels(im)[::8, ::8, :3].reshape(-1, 3)
    lin = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
    return lin[lin.sum(1) > 0.01].mean(0)


def grade(mat, bright, saturation=1.0, tint=(1, 1, 1)):
    """Brings the mean brightness (linear) of a scan to `bright` and calms its colour, so that rocks of different places stand together. Returns the socket with the graded colour."""
    t, b, add = nodes(mat)
    pic = picture_of(mat)
    m = mean_colour(pic.image)
    lum = float(m @ [0.2126, 0.7152, 0.0722])
    hsv = add('ShaderNodeHueSaturation', {'Color': pic.outputs[0], 'Saturation': saturation})
    col = mix(add, 1.0, hsv.outputs[0], tuple(c * bright / lum for c in tint) + (1,), 'MULTIPLY')
    t.links.new(col, b.inputs['Base Color'])
    return col


def fit(ob, box, tilts=(0,), most=9.0):
    """Turns, scales and sets an object down so that it fills x +-box[0], y +-box[1], z 0..2*box[2] with as little stretching as possible, and never more than `most`, even if it stays smaller then."""
    p, size, best = coords(ob), 2 * np.array(box), None
    q = p[:: max(1, len(p) // 6000)]
    for tx in tilts:
        for ty in tilts:
            for yaw in range(0, 360, 10):
                m = np.array((Euler((math.radians(tx), math.radians(ty), 0)).to_matrix()))
                a = math.radians(yaw)
                m = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]]) @ m
                s = size / np.ptp(q @ m.T, axis=0)
                cost = s.max() / s.min() + (abs(tx) + abs(ty)) * 0.002
                if best is None or cost < best[0] - 1e-6:
                    best = (cost, m, tx, ty, yaw, s.max() / s.min())
    r = p @ best[1].T
    scale = size / np.ptp(r, axis=0)
    r = (r - r.min(0)) * np.minimum(scale, scale.min() * most)
    r -= [*(r.max(0)[:2] / 2), 0]
    print(f'[fit] {ob.name}: stretch {best[5]:.2f}, tilt {best[2]} {best[3]}, yaw {best[4]}', flush=True)
    return put(ob, r)


def lower(ob, name, target):
    """A light copy of a scan, whole and welded."""
    o = k.copy(ob, name)
    k.weld(o, 0.0008)
    n = k.tris(o)
    if n > target:
        k.modifier(o, 'DECIMATE', ratio=target / n)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-4, edges=bm.edges)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    return soft(o)


def soft(o):
    if o.data.has_custom_normals:
        k.only(o)
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))
    if 'sharp_edge' in o.data.attributes:
        o.data.attributes.remove(o.data.attributes['sharp_edge'])
    o.data.update()
    return o


def drop_bottom(ob, z, down=-0.35):
    """Takes away what lies in the ground and looks down."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if max(v.co.z for v in f.verts) < z or (f.calc_center_median().z < z and f.normal.z < down)], context='FACES')
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def normals_from(src, *obs):
    """Lets coarser steps shade like the finest one."""
    for o in obs:
        m = o.modifiers.new('n', 'DATA_TRANSFER')
        m.object, m.use_loop_data, m.data_types_loops, m.loop_mapping = src, True, {'CUSTOM_NORMAL'}, 'POLYINTERP_NEAREST'
        k.only(o)
        bpy.ops.object.modifier_apply(modifier=m.name)


def charts(ob, sides=None, rounds=8, small=0.02):
    """Cuts a lump into a few large pieces, one for each side it faces, and lays them flat. Few seams keep the coarse steps clean."""
    me = ob.data
    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])
    me.uv_layers.new(name='UVMap')
    n = len(me.polygons)
    nor, area = np.empty(n * 3, np.float32), np.empty(n, np.float32)
    me.polygons.foreach_get('normal', nor)
    me.polygons.foreach_get('area', area)
    nor = nor.reshape(-1, 3)
    by = {}
    for f in me.polygons:
        for e in f.edge_keys:
            by.setdefault(e, []).append(f.index)
    link = np.array([v for v in by.values() if len(v) == 2]).reshape(-1, 2)
    d = np.array(sides if sides is not None else [(0, 0, 1), (1, 0, 0.1), (-1, 0, 0.1), (0, 1, 0.1), (0, -1, 0.1), (0, 0, -1)], float)
    d /= np.linalg.norm(d, axis=1)[:, None]
    s = nor * area[:, None]
    for _ in range(rounds):
        a = s.copy()
        np.add.at(a, link[:, 0], s[link[:, 1]] * 0.5)
        np.add.at(a, link[:, 1], s[link[:, 0]] * 0.5)
        s = a / 2
    face = (s @ d.T).argmax(1)
    for _ in range(12):
        group = np.arange(n)
        while True:
            same = link[face[link[:, 0]] == face[link[:, 1]]]
            low = group.copy()
            np.minimum.at(low, same[:, 0], group[same[:, 1]])
            np.minimum.at(low, same[:, 1], group[same[:, 0]])
            if (low == group).all():
                break
            group = low
        size = np.bincount(group, area, n)
        tiny = size[group] < area.sum() * small
        if not tiny.any():
            break
        votes = np.zeros((n, len(d)))
        for a, b in ((0, 1), (1, 0)):
            m = tiny[link[:, a]] & ~tiny[link[:, b]]
            np.add.at(votes, (group[link[m, a]], face[link[m, b]]), 1)
        turn = tiny & (votes[group].sum(1) > 0)
        if not turn.any():
            break
        face[turn] = votes[group[turn]].argmax(1)
    cut = {tuple(sorted(e)) for e, f in by.items() if len(f) != 2 or face[f[0]] != face[f[1]]}
    for e in me.edges:
        e.use_seam = tuple(sorted(e.vertices)) in cut
    k.only(ob)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=0)
    bpy.ops.object.mode_set(mode='OBJECT')
    return ob


def pack(lows, margin=0.006, weights=None):
    """Packs the pieces of several objects that already have UVs into one picture, all equally sharp or by `weights`."""
    k.only(*lows)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    for o, w in zip(lows, weights or ()):
        uv = np.empty(len(o.data.loops) * 2, np.float32)
        o.data.uv_layers[0].uv.foreach_get('vector', uv)
        o.data.uv_layers[0].uv.foreach_set('vector', uv * w)
    k.only(*lows)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=margin, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    used = area = 0
    for o in lows:
        o.data.calc_loop_triangles()
        uv = np.empty(len(o.data.loops) * 2, np.float32)
        o.data.uv_layers[0].uv.foreach_get('vector', uv)
        t = uv.reshape(-1, 2)[np.array([t.loops[:] for t in o.data.loop_triangles])]
        a, b = t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]
        used += np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum() / 2
        area += sum(t.area for t in o.data.loop_triangles)
    print(f'[pack] {used * 100:.0f} % used, {area:.0f} m2, {math.sqrt(used / area) * 1024:.0f} texels/m', flush=True)


def swatch(name, w, h, mat):
    """A flat patch in the picture that small things take their colour from. Bake it with itself as the high model."""
    bm = bmesh.new()
    v = [bm.verts.new(c) for c in ((-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, 0, h), (-w / 2, 0, h))]
    f = bm.faces.new(v)
    uv = bm.loops.layers.uv.new('UVMap')
    for l, c in zip(f.loops, ((0, 0), (w, 0), (w, h), (0, h))):
        l[uv].uv = c
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o.location = (0, 40, 0)
    k.apply(o, True)
    high = k.copy(o, name + '_high')
    high.data.materials.append(mat)
    return high, o


def frame_of(sw):
    """Maps (0..1, 0..1) of a packed swatch to the picture: origin, along its width, along its height."""
    me = sw.data
    at = {me.loops[i].vertex_index: np.array(me.uv_layers[0].uv[i].vector) for i in me.polygons[0].loop_indices}
    a, b, _, d = (at[i] for i in range(4))
    return a, b - a, d - a


def bake(pairs, cage=0.05, occ_m=0.7, size=1024, samples=48):
    """dpkit.bake_sheet with the empty parts of the pictures filled, so that coarse steps never show black."""
    got = k.bake_sheet(pairs, size, cage, occ_m, samples)
    for name in ('color', 'normal', 'rough', 'occ'):
        a = k._pixels(got[name]).copy()
        hole = np.ones(a.shape[:2], bool)
        for _, low in pairs:
            uv = np.empty(len(low.data.loops) * 2, np.float32)
            low.data.uv_layers[0].uv.foreach_get('vector', uv)
            uv = uv.reshape(-1, 2)
            low.data.calc_loop_triangles()
            for t in low.data.loop_triangles:
                q = uv[list(t.loops)] * size
                lo, hi = np.floor(q.min(0)).astype(int).clip(0, size - 1), np.ceil(q.max(0)).astype(int).clip(0, size - 1)
                y, x = np.mgrid[lo[1]:hi[1] + 1, lo[0]:hi[0] + 1]
                c = np.stack([x + 0.5, y + 0.5], -1)
                e = [(q[(i + 1) % 3, 0] - q[i, 0]) * (c[..., 1] - q[i, 1]) - (q[(i + 1) % 3, 1] - q[i, 1]) * (c[..., 0] - q[i, 0]) for i in range(3)]
                s = np.sign((q[1, 0] - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[1, 1] - q[0, 1]) * (q[2, 0] - q[0, 0]))
                hole[lo[1]:hi[1] + 1, lo[0]:hi[0] + 1] &= ~((e[0] * s >= 0) & (e[1] * s >= 0) & (e[2] * s >= 0))
        a = _fill(a, ~hole)
        got[name].pixels.foreach_set(a.ravel())
        got[name].update()
    return got


def _fill(a, known):
    """Spreads the known pixels into the unknown ones, from coarse to fine."""
    w = known.astype(np.float32)
    levels = [(a * w[..., None], w)]
    while levels[-1][1].shape[0] > 1:
        c, v = levels[-1]
        h = v.shape[0] // 2
        levels.append((c.reshape(h, 2, h, 2, 4).sum((1, 3)), v.reshape(h, 2, h, 2).sum((1, 3))))
    c, v = levels[-1]
    out = c / np.maximum(v, 1e-6)[..., None]
    for c, v in reversed(levels[:-1]):
        up = out.repeat(2, 0).repeat(2, 1)
        out = np.where((v > 0)[..., None], c / np.maximum(v, 1e-6)[..., None], up)
    return np.where(known[..., None], a, out).astype(np.float32)


def mesh(name, verts, faces, uvs=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    if uvs is not None:
        me.uv_layers.new(name='UVMap').uv.foreach_set('vector', np.asarray(uvs, np.float32)[[i for f in faces for i in f]].ravel())
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    me.update()
    return o


def blades(name, roots, frame, seed, height=(0.2, 0.5), width=0.014, steps=2, lean=0.5):
    """Grass from (x, y, z, outward angle) roots, drawn from both sides, coloured from a swatch whose height runs from root to tip."""
    g, (o, du, dv) = np.random.default_rng(seed), frame
    verts, faces, uvs = [], [], []
    for x, y, z, out in roots:
        h, a, w = g.uniform(*height), out + g.normal(0, 0.9), width * g.uniform(0.7, 1.3)
        bend, turn, u = lean * g.uniform(0.3, 1.5), g.uniform(0, math.tau), g.uniform(0.05, 0.9)
        first = len(verts)
        for i in range(steps + 1):
            t = i / steps
            r = h * bend * t * t
            c = np.array([x + math.cos(a) * r, y + math.sin(a) * r, z + h * t * (1 - 0.25 * bend * t)])
            half = w * (1 - t) ** 0.7
            side = np.array([math.cos(turn), math.sin(turn), 0]) * half
            for e in ((-1, 1) if i < steps else (0,)):
                verts.append(c + side * e)
                uvs.append(o + du * (u + 0.04 * e) + dv * (0.03 + 0.94 * t))
        for i in range(steps):
            q = first + i * 2
            f = (q, q + 1, q + 3, q + 2) if i < steps - 1 else (q, q + 1, q + 2)
            faces += [f, f[::-1]]
    return mesh(name, verts, faces, uvs)


def foot(ob, z, angles):
    """Distance from the axis at which an object leaves the height z, for each angle; None where nothing is there."""
    me = ob.data
    tree = BVHTree.FromPolygons([v.co[:] for v in me.vertices], [p.vertices[:] for p in me.polygons])
    out = []
    for a in angles:
        d = Vector((math.cos(a), math.sin(a), 0))
        hit = tree.ray_cast(d * 9 + Vector((0, 0, z)), -d, 9)
        out.append(9 - hit[3] if hit[3] is not None else None)
    return out


def _under(p, tris, step):
    """Lowest points of a surface by direction and distance from the axis."""
    low = {}
    for t in tris:
        a, b, c = p[list(t)]
        n = max(1, math.ceil(max(np.linalg.norm(a - b), np.linalg.norm(b - c), np.linalg.norm(c - a)) / step))
        i, j = np.meshgrid(np.arange(n + 1), np.arange(n + 1))
        i, j = i[i + j <= n], j[i + j <= n]
        q = (np.outer(i, a) + np.outer(j, b) + np.outer(n - i - j, c)) / n
        for key, v in zip(zip((np.arctan2(q[:, 1], q[:, 0]) * 24 / math.pi).astype(int), (np.hypot(q[:, 0], q[:, 1]) / step).astype(int)), q):
            if key not in low or low[key][2] > v[2]:
                low[key] = v
    return np.array(list(low.values()))


def _level(q, steep):
    """Height above its lowest point up to which a body must stand in the ground, so that no side rises over it flatter than 1 : `steep`."""
    side, r, z = ((np.arctan2(q[:, 1], q[:, 0]) / math.pi + 1) * 8).astype(int) % 16, np.hypot(q[:, 0], q[:, 1]), q[:, 2] - q[:, 2].min()
    level = 0
    for s in range(16):
        a, h = r[side == s], z[side == s]
        while len(a) and np.any((h - level > 0.02) & (a - np.max(a[h <= level], initial=0) > (h - level) * steep)):
            level += 0.015
    return level


def seat(steps, box, ground, steep=1.2, most=0.6):
    """Turns a stone onto its flattest side and lets it down until nothing hangs over the ground, for all steps alike; grass blades follow its foot."""
    def blades_of(o):
        me = o.data
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.verts.ensure_lookup_table()
        seen, loose = set(), []
        for v in bm.verts:
            if v.index in seen:
                continue
            group, todo = [], [v]
            seen.add(v.index)
            while todo:
                w = todo.pop()
                group.append(w.index)
                for e in w.link_edges:
                    n = e.other_vert(w)
                    if n.index not in seen:
                        seen.add(n.index)
                        todo.append(n)
            if len(group) < 4:
                loose.append(group)
        bm.free()
        return loose
    fine = steps[0]
    p, loose = coords(fine), blades_of(fine)
    grass = {i for g in loose for i in g}
    fine.data.calc_loop_triangles()
    low = _under(p, [t.vertices[:] for t in fine.data.loop_triangles if t.vertices[0] not in grass], 0.05)
    best = (_level(low, steep), np.eye(3))
    for i in range(1, 9):
        for j in range(24):
            a, d = i / 8 * most, j / 24 * math.tau
            m = np.array(Matrix.Rotation(a, 3, Vector((math.cos(d), math.sin(d), 0))))
            h = _level(low @ m.T, steep) + 0.12 * a
            if h < best[0]:
                best = (h, m)
    m = best[1]
    q = low @ m.T
    level, body = _level(q, steep), np.array([i for i in range(len(p)) if i not in grass])
    now = p[body] @ m.T
    fit_ = np.array(box[:2]) / np.abs(now[:, :2]).max(0)
    down = q[:, 2].min() + max(0, level - (ground - 0.03))
    up = min(1.45, max(1, (2 * box[2] - ground) / (now[:, 2].max() - down - ground)))

    def placed(v):
        w = v @ m.T * [*fit_, 1] - [0, 0, down]
        w[:, 2] = np.where(w[:, 2] > ground, ground + (w[:, 2] - ground) * up, w[:, 2])
        return w

    def closed(v, tris):
        """Draws lips just over the ground down into it."""
        for _ in range(3):
            n = np.cross(v[tris[:, 1]] - v[tris[:, 0]], v[tris[:, 2]] - v[tris[:, 0]])
            edges, uses = np.unique(np.sort(np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]]), axis=1), axis=0, return_counts=True)
            i = np.unique(np.concatenate([tris[n[:, 2] < -0.5 * np.linalg.norm(n, axis=1)].ravel(), edges[uses == 1].ravel()]))
            i = i[(v[i, 2] > ground - 0.03) & (v[i, 2] < ground + 0.3)]
            v[i, 2] = ground - 0.03
        return v

    def solid_(o, still):
        o.data.calc_loop_triangles()
        return np.array([t.vertices[:] for t in o.data.loop_triangles if t.vertices[0] not in still])
    stone = mesh('foot', closed(placed(p), solid_(fine, grass)), solid_(fine, grass).tolist()) if loose else None
    for o in steps:
        v, blades_, n = coords(o), blades_of(o), np.array([c.vector[:] for c in o.data.corner_normals])
        still = {i for g in blades_ for i in g}
        whole = np.array([i not in still for i in range(len(v))])
        old = v.copy()
        v[whole] = placed(v[whole])
        v = closed(v, solid_(o, still))
        on = np.array([whole[l.vertex_index] for l in o.data.loops])
        n[on] = n[on] @ m.T / [*fit_, up]
        for g in blades_:
            root = old[g][np.argsort(old[g][:, 2])[:2]].mean(0)
            t = math.atan2(root[1], root[0])
            r, = foot(stone, ground + 0.02, [t])
            if r:
                v[g] = old[g] + np.array([math.cos(t), math.sin(t), 0]) * (r + 0.01 - np.hypot(*root[:2]))
        put(o, v)
        o.data.normals_split_custom_set([tuple(c) for c in n / np.linalg.norm(n, axis=1)[:, None]])
    if stone:
        bpy.data.objects.remove(stone)
    print('[seat]', fine.name, f'tilt {math.degrees(math.acos(min(1, (np.trace(m) - 1) / 2))):.0f} deg, level {level:.2f}, down {down:.2f}, stretched {up:.2f}', flush=True)


def straight(ob, sunk):
    """Bends a trunk along x until its underside is level."""
    p = coords(ob)
    x = np.linspace(p[:, 0].min(), p[:, 0].max(), 13)
    ob.data.calc_loop_triangles()
    q = _under(p, [t.vertices[:] for t in ob.data.loop_triangles], 0.05)
    w = x[1] - x[0]
    low = np.polyfit(x, [q[np.abs(q[:, 0] - v) <= w][:, 2].min() for v in x], 4)
    return put(ob, p - np.c_[np.zeros((len(p), 2)), np.polyval(low, p[:, 0]) + sunk])


def break_up(ob, frame, seed, pieces=12, patch=1.4):
    """Cuts a closed lump into pieces with fresh faces. `frame` = the swatch for them, `patch` = its size in metres."""
    g, parts = np.random.default_rng(seed), []
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    parts.append(bm)
    o, du, dv = frame
    while len(parts) < pieces:
        big = max(range(len(parts)), key=lambda i: parts[i].calc_volume(signed=False))
        src = parts.pop(big)
        p = np.array([v.co[:] for v in src.verts])
        mid, (_, _, ax) = p.mean(0), np.linalg.svd(p - p.mean(0), full_matrices=False)
        n = Vector(ax[0] + g.normal(0, 0.33, 3)).normalized()
        at = Vector(mid + ax[0] * g.normal(0, 0.1) * np.ptp(p @ ax[0]))
        for side in (True, False):
            b = src.copy()
            r = bmesh.ops.bisect_plane(b, geom=[*b.verts, *b.edges, *b.faces], plane_co=at, plane_no=n, clear_inner=side, clear_outer=not side)
            edges = [e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge) and e.is_boundary]
            new = bmesh.ops.holes_fill(b, edges=edges, sides=0)['faces']
            uv = b.loops.layers.uv.active
            t = n.orthogonal().normalized()
            s = n.cross(t)
            for f in new:
                f.smooth = False
                for l in f.loops:
                    d = l.vert.co - at
                    l[uv].uv = o + du * min(0.98, max(0.02, 0.5 + d.dot(t) / patch * 0.62)) + dv * min(0.98, max(0.02, 0.5 + d.dot(s) / patch * 0.62))
                for e in f.edges:
                    e.smooth = False
            bmesh.ops.triangulate(b, faces=new)
            bmesh.ops.recalc_face_normals(b, faces=b.faces)
            if len(b.faces) > 3:
                parts.append(b)
            else:
                b.free()
        src.free()
    out = []
    for i, b in enumerate(parts):
        me = bpy.data.meshes.new(f'{ob.name}_p{i}')
        b.to_mesh(me)
        b.free()
        p = bpy.data.objects.new(me.name, me)
        bpy.context.scene.collection.objects.link(p)
        out.append(p)
    return out


def lie(ob, x, y, ground, yaw, sunk=0.25, tilt=0.0, scale=1.0):
    """Lays a piece on its broadest side at (x, y)."""
    p = coords(ob)
    p = (p - p.mean(0)) * scale
    _, _, ax = np.linalg.svd(p, full_matrices=False)
    if np.linalg.det(ax) < 0:
        ax[2] *= -1
    m = np.array((Matrix.Rotation(yaw, 3, 'Z') @ Matrix.Rotation(tilt, 3, 'X')))
    p = p @ ax.T @ m.T
    h = np.ptp(p[:, 2])
    return put(ob, p + [x, y, ground - p[:, 2].min() - h * sunk])


class Soup:
    """A light mesh put together from flat pieces that take their picture from fields of a sheet; `shade` darkens what lies deep."""
    def __init__(self, name):
        self.name, self.v, self.f, self.uv, self.c, self.m = name, [], [], [], [], []

    def quad(self, points, uvs, shade=1.0, mat=0):
        first = len(self.v)
        self.v += [tuple(p) for p in points]
        self.f.append(tuple(range(first, first + len(points))))
        self.uv += [tuple(u) for u in uvs]
        self.c += [shade] * len(points) if np.isscalar(shade) else list(shade)
        self.m.append(mat)

    def tube(self, a, b, ra, rb, n, field, caps=(), shade=1.0, turn=0.0, shift=0.0, mat=0, only=None):
        """A log from a to b. `field(along, round)` gives the picture for 0..1 along metres and 0..1 round; it is mirrored at half a turn. `caps` = pictures (centre, radius) for its ends."""
        a, b = np.array(a, float), np.array(b, float)
        d = (b - a) / np.linalg.norm(b - a)
        s = np.cross(d, [0, 0, 1.0]) if abs(d[2]) < 0.9 else np.cross(d, [1.0, 0, 0])
        s /= np.linalg.norm(s)
        t, long = np.cross(s, d), float(np.linalg.norm(b - a))
        first = len(self.v)
        ring = [turn + i / n * math.tau for i in range(n)]
        for c, r, l in ((a, ra, 0.0), (b, rb, long)):
            for i, w in enumerate(ring):
                self.v.append(tuple(c + (s * math.cos(w) + t * math.sin(w)) * r))
                q = i / n * 2
                self.uv.append(tuple(field(l + shift, q if q <= 1 else 2 - q)))
                self.c.append(shade)
        for i in range(n):
            if only is None or i in only:
                j = (i + 1) % n
                self.f.append((first + i, first + n + i, first + n + j, first + j))
                self.m.append(mat)
        for (centre, size), c, r, back in zip(caps, (a, b), (ra, rb), (True, False)):
            order = ring if back else ring[::-1]
            self.quad([c + (s * math.cos(w) + t * math.sin(w)) * r for w in order], [np.array(centre) + np.array(size) * [math.cos(w) * 0.94, math.sin(w) * 0.94] for w in order], shade, mat)

    def box(self, c, size, field, shade=1.0, turn=0.0, tip=0.0, skip='', mat=0, shift=0.0):
        """A board or beam that lies along x; `field(along, across)` in metres. skip: sides to leave out, of xXyYzZ (small letter = low side)."""
        h = np.array(size) / 2
        m = np.array(Euler((0, tip, turn)).to_matrix())
        at = lambda p: np.array(c) + m @ (np.array(p) * h)
        l, w, t = size
        for name, pts, uv in (('Z', ((-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)), ((0, 0), (l, 0), (l, w), (0, w))), ('z', ((-1, 1, -1), (1, 1, -1), (1, -1, -1), (-1, -1, -1)), ((0, 0), (l, 0), (l, w), (0, w))),
                              ('y', ((-1, -1, -1), (1, -1, -1), (1, -1, 1), (-1, -1, 1)), ((0, 0), (l, 0), (l, t), (0, t))), ('Y', ((1, 1, -1), (-1, 1, -1), (-1, 1, 1), (1, 1, 1)), ((0, 0), (l, 0), (l, t), (0, t))),
                              ('X', ((1, -1, -1), (1, 1, -1), (1, 1, 1), (1, -1, 1)), ((0, 0), (0, w), (t, w), (t, 0))), ('x', ((-1, 1, -1), (-1, -1, -1), (-1, -1, 1), (-1, 1, 1)), ((0, 0), (0, w), (t, w), (t, 0)))):
            if name not in skip:
                self.quad([at(p) for p in pts], [field(a + shift, b) for a, b in uv], shade, mat)

    def sheet(self, f, nu, nv, field, shade=1.0, mat=0):
        """An open surface with f(u, v) -> point and field(u, v) -> picture."""
        first = len(self.v)
        for j in range(nv + 1):
            for i in range(nu + 1):
                self.v.append(tuple(f(i / nu, j / nv)))
                self.uv.append(tuple(field(i / nu, j / nv)))
                self.c.append(shade)
        for j in range(nv):
            for i in range(nu):
                q = first + j * (nu + 1) + i
                self.f.append((q, q + 1, q + nu + 2, q + nu + 1))
                self.m.append(mat)

    def build(self, angle=65):
        o = mesh(self.name, self.v, self.f, self.uv)
        o.data.polygons.foreach_set('material_index', self.m)
        c = o.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        c.data.foreach_set('color', np.repeat(np.c_[np.array(self.c, np.float32)[:, None].repeat(3, 1), np.ones((len(self.c), 1), np.float32)], 1, 0).ravel())
        return k.smooth(o, angle)


def seen(name):
    """The landed sheet `name` as a material to look at."""
    m, t, b, add = new_material(f'{name}_seen')
    a, q = add('ShaderNodeTexImage', image=k.image(PROPS / f'{name}.webp')), add('ShaderNodeTexImage', image=k.image(PROPS / f'{name}_n.webp', True))
    x, y, _ = add('ShaderNodeSeparateColor', {0: q.outputs[0]}).outputs
    t.links.new(mix(add, 1.0, a.outputs[0], add('ShaderNodeVertexColor', layer_name='Color').outputs[0], 'MULTIPLY'), b.inputs['Base Color'])
    t.links.new(add('ShaderNodeNormalMap', {'Color': add('ShaderNodeCombineColor', {0: x, 1: y, 2: 1.0}).outputs[0]}).outputs[0], b.inputs['Normal'])
    t.links.new(a.outputs[1], b.inputs['Roughness'])
    return m


def show(got, *obs):
    """Dresses the light models in their baked pictures."""
    size = got['color'].size[0]
    a = np.ones((size, size, 4), np.float32)
    for i, n in enumerate(('occ', 'rough', 'metal')):
        a[..., i] = k._pixels(got[n])[..., 0]
    im = bpy.data.images.new('orm', size, size, alpha=False)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(a.ravel())
    im.update()
    m = k.surface(bpy.data.materials.new('seen'), got['color'], got['normal'], im)
    for o in obs:
        o.data.materials.clear()
        o.data.materials.append(m)


def look(path, obs, views=((30, 12), (200, 12)), size=(1200, 640), lens=50, samples=40, ground=(0.17, 0.16, 0.11), z=0.0, fit_=1.0):
    """Renders objects on open ground from the height of a man."""
    s = k.cycles(samples)
    s.cycles.use_denoising = True
    s.view_settings.view_transform = 'AgX'
    s.render.resolution_x, s.render.resolution_y = size
    s.world = s.world or bpy.data.worlds.new('w')
    s.world.use_nodes = True
    bg = s.world.node_tree.nodes['Background']
    bg.inputs[0].default_value, bg.inputs[1].default_value = (0.45, 0.58, 0.78, 1), 0.8
    m, _, b, _ = new_material('ground')
    b.inputs['Base Color'].default_value, b.inputs['Roughness'].default_value = (*ground, 1), 1
    bpy.ops.mesh.primitive_plane_add(size=600, location=(0, 0, z))
    floor = bpy.context.object
    floor.data.materials.append(m)
    others = [o for o in bpy.data.objects if o.type == 'MESH' and o not in obs and o is not floor and not o.hide_render]
    for o in others:
        o.hide_render = True
    p = np.concatenate([(np.c_[coords(o), np.ones(len(o.data.vertices))] @ np.array(o.matrix_world).T)[:, :3] for o in obs])
    lo, hi = p.min(0), p.max(0)
    mid, r = (lo + hi) / 2, float(np.linalg.norm(hi - lo)) / 2 * fit_
    cam, sun = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')), bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.data.angle, sun.data.color = 4.2, 0.01, (1, 0.93, 0.82)
    for o in (cam, sun):
        s.collection.objects.link(o)
    s.camera, cam.data.lens = cam, lens
    for i, (turn, lift) in enumerate(views):
        a, e = math.radians(turn - 90), math.radians(lift)
        d = r / math.sin(cam.data.angle / 2) * 0.9
        cam.location = (mid[0] + d * math.cos(a) * math.cos(e), mid[1] + d * math.sin(a) * math.cos(e), mid[2] + d * math.sin(e))
        cam.rotation_euler = (Vector(mid) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sun.rotation_euler = (math.radians(50), 0, a + math.radians(35))
        s.render.filepath = f'{path}_{i}.png'
        bpy.ops.render.render(write_still=True)
    for o in (cam, sun, floor):
        bpy.data.objects.remove(o)
    for o in others:
        o.hide_render = False
