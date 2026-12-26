"""Vehicle kit. Parts are Blender objects in the frame of the prop (X forward, Z up, metres); a sheet bakes masks once and is painted in numpy.

Part -> Model (one variant) -> Sheet (one atlas for several models) -> raw GLB -> merge(kind)."""
import math
import pickle
import subprocess
import sys
import time
from copy import copy
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

T0 = time.time()


def clock(what):
    print(f'{time.time() - T0:6.1f} s  {what}', flush=True)


ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / 'tools' / 'blender'))
import dpkit as k  # noqa: E402
from crush import Arr, cat, disc, divide, fall_flat, heap, knit, press  # noqa: E402

RAW, OUT, PHOTOS = ROOT / 'art' / 'props' / '_raw', ROOT / 'public' / 'assets' / 'props', ROOT / 'public' / 'assets' / 'buildings'
TAU = math.tau


def T(x=0, y=0, z=0):
    return Matrix.Translation((x, y, z))


def R(axis, deg):
    return Matrix.Rotation(math.radians(deg), 4, axis)


def S(x, y=None, z=None):
    return Matrix.Diagonal((x, x if y is None else y, x if z is None else z, 1))


MIRROR = S(1, -1, 1)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, f):
    f = np.asarray(f)
    if f.ndim == 1 and (np.ndim(a) == 2 or np.ndim(b) == 2 or (np.ndim(a) == 1 and np.shape(a) == (3,)) or (np.ndim(b) == 1 and np.shape(b) == (3,))):
        f = f[:, None]
    return a + (np.asarray(b) - a) * f


def hexc(h):
    return np.array([(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255], np.float32)


def pchip(y, u):
    """Monotone cubic through y[i] at i, evaluated at u (rows of y are stations)."""
    y = np.asarray(y, float)
    d = np.diff(y, axis=0)
    m = np.zeros_like(y)
    a, b = d[:-1], d[1:]
    with np.errstate(divide='ignore', invalid='ignore'):
        h = np.where(a * b > 0, 2 * a * b / (a + b), 0)
    m[1:-1] = h
    m[0], m[-1] = d[0], d[-1]
    i = np.clip(np.floor(u).astype(int), 0, len(y) - 2)
    t = (u - i)[:, None]
    return (2 * t ** 3 - 3 * t ** 2 + 1) * y[i] + (t ** 3 - 2 * t ** 2 + t) * m[i] + (-2 * t ** 3 + 3 * t ** 2) * y[i + 1] + (t ** 3 - t ** 2) * m[i + 1]


def curve(pts, step=0.06, closed=False):
    """Catmull-Rom through the points, evenly spaced."""
    p = np.asarray(pts, float)
    q = np.vstack([p[-1], p, p[:2]]) if closed else np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(q) - 2):
        a, b, c, d = q[i - 1:i + 3]
        t = np.arange(16)[:, None] / 16
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(q[-2][None])
    o = np.vstack(out)
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(o, axis=0), axis=1))]
    n = max(2, round(run[-1] / step))
    at = np.linspace(0, run[-1], n + 1)
    r = np.c_[tuple(np.interp(at, run, o[:, c]) for c in range(o.shape[1]))]
    return r[:-1] if closed else r


def rounded(poly, r, n=4):
    """Polygon with its corners rounded; r may be one radius or one per corner."""
    p = np.asarray(poly, float)
    r = [r] * len(p) if np.isscalar(r) else r
    out = []
    for i in range(len(p)):
        a, b, c = p[i - 1], p[i], p[(i + 1) % len(p)]
        u, v = a - b, c - b
        lu, lv = np.linalg.norm(u), np.linalg.norm(v)
        q = min(r[i], lu * 0.48, lv * 0.48)
        if q < 1e-4:
            out.append(b)
            continue
        s, e = b + u / lu * q, b + v / lv * q
        for j in range(n + 1):
            t = j / n
            out.append((1 - t) ** 2 * s + 2 * t * (1 - t) * b + t * t * e)
    return np.array(out)


def mesh(v, f, name='m'):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, p)) for p in v], [], [tuple(map(int, q)) for q in f])
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def outward(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def flip(ob):
    ob.data.flip_normals()
    return ob


def grid(P, close_u=False, close_v=False, caps=False):
    P = np.asarray(P, float)
    nu, nv = P.shape[:2]
    f = []
    for i in range(nu if close_u else nu - 1):
        for j in range(nv if close_v else nv - 1):
            a, b, c, d = i * nv + j, ((i + 1) % nu) * nv + j, ((i + 1) % nu) * nv + (j + 1) % nv, i * nv + (j + 1) % nv
            f.append((a, b, c, d))
    if caps:
        f += [tuple(range(nv)), tuple(range((nu - 1) * nv, nu * nv))[::-1]]
    return mesh(P.reshape(-1, 3), f)


def frames(path, up=(0, 0, 1), closed=False):
    p = np.asarray(path, float)
    d = np.roll(p, -1, 0) - np.roll(p, 1, 0)
    if not closed:
        d[0], d[-1] = p[1] - p[0], p[-1] - p[-2]
    d /= np.linalg.norm(d, axis=1)[:, None]
    out, u = [], np.asarray(up, float)
    for t in d:
        s = np.cross(u, t)
        if np.linalg.norm(s) < 1e-4:
            s = np.cross((1, 0.01, 0), t)
        s /= np.linalg.norm(s)
        w = np.cross(t, s)
        out.append((s, w))
        if up is None:
            u = w
    return p, out


def sweep(path, section, up=(0, 0, 1), closed=False, caps=True, scale=None):
    """Section points (side, up) carried along a path."""
    p, fr = frames(path, up, closed)
    sec = np.asarray(section, float)
    P = [[p[i] + (a * s + b * w) * (1 if scale is None else scale[i]) for a, b in sec] for i, (s, w) in enumerate(fr)]
    return outward(grid(P, closed, True, caps and not closed))


def tube(path, r, n=8, up=(0, 0, 1), closed=False, caps=True):
    path = np.asarray(path, float)
    sec = [(math.cos(i / n * TAU), math.sin(i / n * TAU)) for i in range(n)]
    return sweep(path, sec, up, closed, caps, [r] * len(path) if np.isscalar(r) else r)


def lathe(prof, n=24, axis='y', at=(0, 0, 0), closed=False):
    """Turns [(radius, along the axis), ...]. Radius 0 closes."""
    v, f, rows = [], [], []
    for r, h in prof:
        if r <= 1e-6:
            rows.append([len(v)] * n)
            v.append((0, 0, h))
        else:
            rows.append(list(range(len(v), len(v) + n)))
            v += [(r * math.cos(i / n * TAU), r * math.sin(i / n * TAU), h) for i in range(n)]
    for a, b in list(zip(rows, rows[1:])) + ([(rows[-1], rows[0])] if closed else []):
        for i in range(n):
            j = (i + 1) % n
            q = []
            for x in (a[i], a[j], b[j], b[i]):
                if x not in q:
                    q.append(x)
            if len(q) > 2:
                f.append(q)
    v = np.array(v)
    v = {'z': v, 'y': np.c_[v[:, 0], v[:, 2], v[:, 1]], 'x': np.c_[v[:, 2], v[:, 0], v[:, 1]]}[axis]
    return outward(mesh(v + np.asarray(at), f))


def slab(poly, a, b, plane='xz', bev=0.0, seg=2):
    """Polygon in a plane, extruded from a to b along the third axis."""
    p = np.asarray(poly, float)
    put = {'xz': lambda q, w: np.c_[q[:, 0], np.full(len(q), w), q[:, 1]], 'yz': lambda q, w: np.c_[np.full(len(q), w), q], 'xy': lambda q, w: np.c_[q, np.full(len(q), w)]}[plane]
    n = len(p)
    o = outward(mesh(np.vstack([put(p, a), put(p, b)]), [tuple(range(n)), tuple(range(n, 2 * n))[::-1]] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]))
    return bevel(o, bev, seg) if bev else o


def bevel(ob, w, seg=2, angle=35):
    return k.modifier(ob, 'BEVEL', width=w, segments=seg, limit_method='ANGLE', angle_limit=math.radians(angle), harden_normals=False)


def box(x, y, z, sx, sy, sz, bev=0.0, seg=2, rot=None):
    """Centre and full sizes."""
    v = [(a * sx / 2, b * sy / 2, c * sz / 2) for c in (-1, 1) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    o = mesh(v, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
    if bev:
        bevel(o, bev, seg)
    o.data.transform(T(x, y, z) @ (rot or Matrix()))
    return o


def strut(p, q, w, h, bev=0.0, up=(0, 0, 1), over=0.0):
    """Straight beam from p to q, `w` wide and `h` high, `over` longer at both ends."""
    p, q, up = Vector(p), Vector(q), Vector(up)
    d = q - p
    x = d.normalized()
    y = (up if abs(x.dot(up)) < .99 else Vector((1, 0, 0))).cross(x).normalized()
    m = Matrix((x, y, x.cross(y))).transposed().to_4x4()
    m.translation = (p + q) / 2
    return move(box(0, 0, 0, d.length + 2 * over, w, h, bev, 2), m)


def move(ob, *ms):
    m = Matrix()
    for q in ms:
        m = m @ q
    ob.data.transform(m)
    if m.determinant() < 0:
        ob.data.flip_normals()
    return ob


def bend(ob, fn):
    v = verts(ob)
    ob.data.vertices.foreach_set('co', np.asarray(fn(v), np.float32).ravel())
    ob.data.update()
    return ob


def verts(ob):
    a = np.empty(len(ob.data.vertices) * 3, np.float32)
    ob.data.vertices.foreach_get('co', a)
    return a.reshape(-1, 3).astype(float)


def cut(ob, *cutters, op='DIFFERENCE'):
    for c in cutters:
        m = ob.modifiers.new('b', 'BOOLEAN')
        m.operation, m.solver, m.object = op, 'EXACT', c
        k.only(ob)
        bpy.ops.object.modifier_apply(modifier=m.name)
        bpy.data.objects.remove(c)
    return ob


def shell(ob, t, offset=-1):
    """Gives a sheet a thickness. Returns the outer side with its rim and the inner side."""
    ob.data.materials.clear()
    for n in ('outer', 'inner'):
        ob.data.materials.append(bpy.data.materials.get(n) or bpy.data.materials.new(n))
    n = len(ob.data.polygons)
    k.modifier(ob, 'SOLIDIFY', thickness=t, offset=offset, use_even_offset=False)
    side = np.zeros(len(ob.data.polygons), np.int32)
    side[n:2 * n] = 1
    ob.data.polygons.foreach_set('material_index', side)
    return ob


def halves(ob, side=1):
    """Keeps one side of the middle plane."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-5, plane_co=(0, 0, 0), plane_no=(0, -side, 0), clear_outer=True)
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def split(ob):
    """Splits off the faces with material 1."""
    o = k.copy(ob, 'inner')
    for q, keep in ((ob, 0), (o, 1)):
        bm = bmesh.new()
        bm.from_mesh(q.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index != keep], context='FACES')
        for f in bm.faces:
            f.material_index = 0
        bm.to_mesh(q.data)
        bm.free()
        if not q.data.polygons:
            raise ValueError(f'the {"inner" if keep else "outer"} side of a shell is empty')
    return ob, o


def join(*obs):
    return k.join([o for o in obs if o], 'j')


def subsurf(ob, levels=1):
    return k.modifier(ob, 'SUBSURF', levels=levels, render_levels=levels)


def cells(ss_, zs, solid, d0, d1):
    """Wall in x and z of cells between the lines `ss_` and `zs` where `solid(s, z)`: outside at depth d0 with the reveals, and inside at d1."""
    v, out, inn = [], [], []

    def q(to, *p):
        v.extend(p)
        to.append(tuple(range(len(v) - 4, len(v))))
    filled = {(i, j): solid((ss_[i] + ss_[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2) for i in range(len(ss_) - 1) for j in range(len(zs) - 1)}
    for (i, j), on in filled.items():
        if not on:
            continue
        a, b, c, d = ss_[i], ss_[i + 1], zs[j], zs[j + 1]
        q(out, (b, d0, c), (a, d0, c), (a, d0, d), (b, d0, d))
        q(inn, (a, d1, c), (b, d1, c), (b, d1, d), (a, d1, d))
        for di, dj, p in ((-1, 0, [(a, d1, c), (a, d1, d), (a, d0, d), (a, d0, c)]), (1, 0, [(b, d0, c), (b, d0, d), (b, d1, d), (b, d1, c)]), (0, -1, [(a, d0, c), (b, d0, c), (b, d1, c), (a, d1, c)]), (0, 1, [(b, d0, d), (a, d0, d), (a, d1, d), (b, d1, d)])):
            if filled.get((i + di, j + dj)) is False:
                q(out, *p)
    make = lambda f: weld(mesh(v, f))
    return make(out), make(inn)


def weld(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.delete(bm, geom=[q for q in bm.verts if not q.link_faces], context='VERTS')
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def corner_normals(ob, angle=38, ref=None, reach=0.02):
    """Shading normals as a corner attribute; from the smooth surface `ref` where a face lies on it."""
    me = ob.data
    if me.has_custom_normals:
        k.only(ob)
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    me.set_sharp_from_angle(angle=math.radians(angle))
    me.update()
    n = np.empty(len(me.loops) * 3, np.float32)
    me.corner_normals.foreach_get('vector', n)
    n = n.reshape(-1, 3)
    if ref:
        tree = BVHTree.FromObject(ref, bpy.context.evaluated_depsgraph_get())
        for p in me.polygons:
            hit = tree.find_nearest(p.center)
            if hit[0] is None or hit[3] > reach * 2 or hit[1].dot(p.normal) < 0.8:
                continue
            for i in p.loop_indices:
                q = tree.find_nearest(me.vertices[me.loops[i].vertex_index].co)
                if q[1].dot(p.normal) > 0.6:
                    n[i] = q[1]
    a = me.attributes.get('cn') or me.attributes.new('cn', 'FLOAT_VECTOR', 'CORNER')
    a.data.foreach_set('vector', n.ravel())
    return ob


class Part:
    """A light piece that ships and the detailed pieces it is baked from. `at` = its places, the first one is baked; `keep` = last level it is drawn in; `dens` = share of the texture; `share` = share of the triangles.
    `role`: shell bends, rigid stays stiff, glass breaks, soft sinks. `round` = a wheel, falls over instead of being squeezed; 'open' if one sees through it. `behind` = the part whose inner side this one is."""

    def __init__(self, high, paint, low=None, at=None, mirror=False, keep=0, dens=1.0, share=1.0, role='shell', angle=40, ref=None, glass=False, round=False, behind=None):
        self.high, self.low, self.keep, self.dens, self.share, self.role, self.glass, self.angle, self.ref, self.round, self.behind = [], low, keep, dens, share, role, glass, angle, ref, round, behind
        at = [Matrix()] if at is None else at if isinstance(at, list) else [at]
        self.at = at + [MIRROR @ m for m in at] if mirror else at
        self.onto(high, paint, angle, ref)

    def onto(self, high, paint, angle=40, ref=None):
        """Detail that lives only in the pictures of this part."""
        corner_normals(high, angle, ref)
        high.data.attributes.new('loc', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', verts(high).astype(np.float32).ravel())
        self.high.append((high, paint))
        return self


class Model:
    def __init__(self, name):
        self.name, self.parts, self.tints = name, [], []

    def add(self, high, paint, onto=None, **kw):
        if onto:
            return onto.onto(high, paint, kw.get('angle', 40), kw.get('ref'))
        self.parts.append(Part(high, paint, **kw))
        return self.parts[-1]

    def share(self, other, tint=None, but=()):
        """Takes over the pieces of another model with their place on the sheet; `tint` = {piece: linear colour that multiplies it}."""
        self.parts += [p for p in other.parts if p not in but]
        self.tints += list((tint or {}).items())


def read(ob):
    me = ob.data
    n = len(me.loops)
    get = lambda src, key, w: (lambda a: (src.foreach_get(key, a), a)[1])(np.empty(n * w, np.float32)).reshape(-1, 3, w)
    vi = np.empty(n, np.int32)
    me.loops.foreach_get('vertex_index', vi)
    pid = np.empty(len(me.polygons), np.float32)
    me.attributes['pid'].data.foreach_get('value', pid)
    return Arr(verts(ob)[vi].reshape(-1, 3, 3), get(me.attributes['cn'].data, 'vector', 3).astype(float), get(me.uv_layers[0].data, 'uv', 2), np.round(pid).astype(int))


def plain(ob, pid):
    """Triangles of an object that has only UVs left."""
    me = ob.data
    n = len(me.loops)
    vi, uv = np.empty(n, np.int32), np.empty(n * 2, np.float32)
    me.loops.foreach_get('vertex_index', vi)
    me.uv_layers[0].data.foreach_get('uv', uv)
    p = verts(ob)[vi].reshape(-1, 3, 3)
    c = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    c /= np.maximum(np.linalg.norm(c, axis=1, keepdims=True), 1e-12)
    return Arr(p, np.repeat(c[:, None], 3, 1), uv.reshape(-1, 3, 2), np.full(len(p), pid))


def to_object(arr, name, mats, slot, normals=True, weld=2e-4, tint=None):
    """Mesh with welded corners. `slot` = material index per triangle."""
    p = arr.p.reshape(-1, 3)
    _, first, inv = np.unique(np.round(p / weld).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    tri = inv.reshape(-1, 3)
    ok = (tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])
    key = np.sort(tri, 1)
    _, uniq = np.unique(key @ np.array([1, 1 << 21, 1 << 42], np.int64), return_index=True)
    one = np.zeros(len(tri), bool)
    one[uniq] = True
    ok &= one
    tri = tri[ok]
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(first))
    me.vertices.foreach_set('co', p[first].astype(np.float32).ravel())
    me.loops.add(len(tri) * 3)
    me.loops.foreach_set('vertex_index', tri.astype(np.int32).ravel())
    me.polygons.add(len(tri))
    me.polygons.foreach_set('loop_start', np.arange(0, len(tri) * 3, 3, dtype=np.int32))
    for m in mats:
        me.materials.append(m)
    me.polygons.foreach_set('material_index', np.asarray(slot)[ok].astype(np.int32))
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', arr.uv[ok].astype(np.float32).ravel())
    me.attributes.new('pid', 'FLOAT', 'FACE').data.foreach_set('value', arr.pid[ok].astype(np.float32))
    if tint is not None:
        c = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
        w = np.broadcast_to(tint[:, None] if tint.ndim == 2 else tint, (len(ok), 3, 3))[ok].reshape(-1, 3)
        c.data.foreach_set('color', np.c_[w, np.ones(len(w))].astype(np.float32).ravel())
        me.color_attributes.active_color = c
    me.update(calc_edges=True)
    me.polygons.foreach_set('use_smooth', np.ones(len(tri), bool))
    if normals:
        me.normals_split_custom_set([tuple(q) for q in arr.n[ok].reshape(-1, 3)])
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _probe():
    """One material whose glow is switched between masks."""
    m = bpy.data.materials.new('probe')
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    new = lambda kind, **p: (lambda n: ([setattr(n, a, b) for a, b in p.items()], n)[1])(t.nodes.new('ShaderNode' + kind))
    out, em, dif, img = new('OutputMaterial'), new('Emission'), new('BsdfDiffuse'), new('TexImage')
    t.nodes.active = img
    loc, pid, geo, bev = new('Attribute', attribute_name='loc'), new('Attribute', attribute_name='pid'), new('NewGeometry'), new('Bevel', samples=6)
    bev.inputs['Radius'].default_value = 0.006
    t.links.new(bev.outputs[0], dif.inputs['Normal'])
    link = t.links.new

    def vmath(op, a, b):
        n = new('VectorMath', operation=op)
        link(a, n.inputs[0])
        if isinstance(b, bpy.types.NodeSocket):
            link(b, n.inputs[1])
        else:
            n.inputs[1].default_value = b
        return n
    shift = new('CombineXYZ')
    link(pid.outputs['Fac'], shift.inputs[0])
    scaled = vmath('MULTIPLY', shift.outputs[0], (7.31, 0, 0))
    p = vmath('ADD', loc.outputs['Vector'], scaled.outputs[0]).outputs[0]

    def noise(scale, detail=5.0, rough=0.55, stretch=None):
        n = new('TexNoise')
        n.inputs['Scale'].default_value, n.inputs['Detail'].default_value, n.inputs['Roughness'].default_value = scale, detail, rough
        link(vmath('MULTIPLY', p, stretch).outputs[0] if stretch else p, n.inputs['Vector'])
        return n.outputs[0]

    def pack(*socks):
        c = new('CombineColor')
        for i, s in enumerate(socks):
            link(s, c.inputs[i])
        return c.outputs[0]
    dot = new('VectorMath', operation='DOT_PRODUCT')
    link(bev.outputs[0], dot.inputs[0])
    link(geo.outputs['Normal'], dot.inputs[1])
    spot = new('TexVoronoi')
    spot.inputs['Scale'].default_value = 42
    link(p, spot.inputs['Vector'])
    sources = {
        'loc': vmath('MULTIPLY_ADD', loc.outputs['Vector'], (1 / 32,) * 3), 'nor': vmath('MULTIPLY_ADD', geo.outputs['Normal'], (0.5,) * 3),
        'edge': pack(dot.outputs['Value'], pid.outputs['Fac']),
        'na': pack(noise(1.1), noise(3.7), noise(11)), 'nb': pack(noise(36), noise(120, 3), noise(1, 5, 0.6, (8, 8, 0.55))), 'nc': pack(noise(19, 9, 0.72), spot.outputs['Distance'], noise(1, 4, 0.6, (1.2, 24, 24))),
    }
    for q in ('loc', 'nor'):
        sources[q].inputs[2].default_value = (0.5,) * 3
        sources[q] = sources[q].outputs[0]
    return m, img, em, out, dif, sources


def _pix(im):
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32)
    im.pixels.foreach_get(a)
    return a.reshape(im.size[1], im.size[0], 4)


class Texels:
    """Everything known about the covered texels of one part. x, y, z are in its own frame, nx, ny, nz in that of the prop, `own` = the normals in its own frame."""

    def __init__(self, d):
        self.__dict__.update(d)

    def sub(self, m):
        return Texels({a: b[m] if isinstance(b, np.ndarray) else b for a, b in self.__dict__.items()})

    def off(self, x=0, y=0, z=0):
        """The same texels seen from another origin."""
        return Texels({**self.__dict__, 'x': self.x - x, 'y': self.y - y, 'z': self.z - z})

    def __len__(self):
        return len(self.x)


BUDGET = {'machine': (5000, 1200, 200), 'big': (12000, 3000, 500), 'small': (800, 200, 40)}


def area(ob):
    return sum(p.area for p in ob.data.polygons)


def deal(need, have, places, total, least):
    """Triangles for every piece: in proportion to `need`, never more than it has."""
    lo, hi = 0.0, 1e7
    for _ in range(70):
        c = (lo + hi) / 2
        lo, hi = (c, hi) if (np.clip(np.floor(c * need), least, have) * places).sum() <= total else (lo, c)
    return np.clip(np.floor(lo * need), least, have).astype(int)


def reduce(ob, tris):
    """Collapses to `tris`; a corner that the collapse throws off the surface goes back to it."""
    if k.tris(ob) > tris:
        tree = BVHTree.FromPolygons([tuple(v.co) for v in ob.data.vertices], [tuple(f.vertices) for f in ob.data.polygons])
        k.modifier(ob, 'DECIMATE', ratio=tris / k.tris(ob), use_collapse_triangulate=True)
        for v in ob.data.vertices:
            at, _, _, off = tree.find_nearest(v.co)
            if off > .08:
                v.co = at
    return ob


class Sheet:
    """One atlas for several models. `size` = pixels of the finished picture; masks are baked at twice that."""

    def __init__(self, name, letter, models, size=1024, ao_reach=0.7, ground=True, margin=0.0014, cage=0.02, budget='machine'):
        self.name, self.letter, self.models, self.size, self.ao, self.ground, self.margin, self.cage = name, letter, models, size, ao_reach, ground, margin, cage
        self.budget = {m.name: BUDGET[budget if isinstance(budget, str) else budget[m.name]] for m in models}
        first = {p: m for m in models[::-1] for p in m.parts}
        self.parts = [(m, p) for m in models for p in m.parts if first[p] is m]

    def _lows(self):
        """Light versions of the pieces that have none, as many triangles as the budget of their model leaves."""
        for m in self.models:
            free = [p for p in m.parts if p.low is None]
            most = self.budget[m.name][0]
            left = most - sum(k.tris(p.low) * len(p.at) for p in m.parts if p.low)
            base = [k.modifier(k.copy(p.high[0][0], 'low'), 'TRIANGULATE') for p in free]
            need, have, places = np.array([area(o) ** .5 * p.share for p, o in zip(free, base)]), np.array([k.tris(o) for o in base]), np.array([len(p.at) for p in free])
            for part in (.99, .92, .84, .75):
                for p, o, q in zip(free, base, deal(need, have, places, left * part, 8)):
                    p.low = reduce(k.copy(o, 'low'), q)
                if sum(k.tris(p.low) * len(p.at) for p in m.parts) <= most:
                    break
            for o in base:
                bpy.data.objects.remove(o)
        for _, p in self.parts:
            if p.behind:
                k.modifier(p.low, 'TRIANGULATE')
                k.modifier(p.behind.low, 'TRIANGULATE')
                tri = lambda o: np.array([q.vertices for q in o.data.polygons])
                p.low.data.vertices.foreach_set('co', tuck(verts(p.low), tri(p.low), verts(p.behind.low), tri(p.behind.low)).astype(np.float32).ravel())
                p.low.data.update()
        for _, p in self.parts:
            corner_normals(p.low, p.angle, p.ref, .03)

    def unwrap(self):
        self._lows()
        obs = []
        for i, (m, p) in enumerate(self.parts):
            o = p.low
            o.data.materials.clear()
            for a in [a.name for a in o.data.uv_layers]:
                o.data.uv_layers.remove(o.data.uv_layers[a])
            o.data.uv_layers.new(name='UVMap')
            self._place(o, i, T(self.models.index(m) * 14, 0, 0) @ p.at[0])
            obs.append(o)
        u = join(*obs)
        k.modifier(u, 'TRIANGULATE', quad_method='BEAUTY', ngon_method='BEAUTY')
        k.only(u)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0, area_weight=0.6)
        bpy.ops.uv.select_all(action='SELECT')
        bpy.ops.uv.average_islands_scale()
        bpy.ops.object.mode_set(mode='OBJECT')
        uv, pid = np.empty(len(u.data.loops) * 2, np.float32), np.empty(len(u.data.polygons), np.float32)
        u.data.uv_layers[0].data.foreach_get('uv', uv)
        u.data.attributes['pid'].data.foreach_get('value', pid)
        f = np.array([math.sqrt(p.dens) for _, p in self.parts])[np.round(pid).astype(int)]
        u.data.uv_layers[0].data.foreach_set('uv', (self._faces(u, uv.reshape(-1, 3, 2), pid) * f[:, None, None]).astype(np.float32).ravel())
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.uv.select_all(action='SELECT')
        bpy.ops.uv.pack_islands(rotate=True, rotate_method='ANY', scale=True, margin_method='FRACTION', margin=self.margin, shape_method='CONCAVE')
        bpy.ops.object.mode_set(mode='OBJECT')
        self._shade(u)
        self.u, self.arr = u, read(u)
        p = self.arr.p
        px = np.abs(np.cross(self.arr.uv[:, 1] - self.arr.uv[:, 0], self.arr.uv[:, 2] - self.arr.uv[:, 0])).sum() / 2
        clock(f'unwrapped {len(p)} triangles, {px:.0%} of the sheet used, {self.size * (px / (np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1).sum() / 2)) ** .5:.0f} texels a metre')
        return self

    def _faces(self, u, uv, pid):
        """Outer face of every closed wheel in one piece, seen along its axle."""
        vi = np.empty(len(u.data.loops), np.int32)
        u.data.loops.foreach_get('vertex_index', vi)
        p = verts(u)[vi].reshape(-1, 3, 3)
        area2 = lambda a, b: np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum()
        scale = (area2(uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]) / np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1).sum()) ** .5
        for i, (m, part) in enumerate(self.parts):
            if part.round is True:
                own = np.linalg.inv(np.array(T(self.models.index(m) * 14, 0, 0) @ part.at[0]))
                k_ = np.flatnonzero(np.round(pid) == i)
                q = p[k_] @ own[:3, :3].T + own[:3, 3]
                n = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
                out = np.abs(n[:, 1]) > .15 * np.linalg.norm(n, axis=1)
                out &= (n[:, 1] > 0) == (np.linalg.det(own[:3, :3]) > 0)
                uv[k_[out]] = q[out][..., [0, 2]] * (-scale, scale)
        return uv

    @staticmethod
    def _place(o, pid, mm):
        me = o.data
        me.attributes.new('pid', 'FLOAT', 'FACE').data.foreach_set('value', np.full(len(me.polygons), pid, np.float32))
        nm = np.empty(len(me.loops) * 3, np.float32)
        me.attributes['cn'].data.foreach_get('vector', nm)
        nm = nm.reshape(-1, 3) @ np.linalg.inv(np.array(mm)[:3, :3])
        nm /= np.maximum(np.linalg.norm(nm, axis=1, keepdims=True), 1e-9)
        me.transform(mm)
        me.attributes['cn'].data.foreach_set('vector', nm.astype(np.float32).ravel())

    @staticmethod
    def _shade(u):
        cn = np.empty(len(u.data.loops) * 3, np.float32)
        u.data.attributes['cn'].data.foreach_get('vector', cn)
        u.data.polygons.foreach_set('use_smooth', np.ones(len(u.data.polygons), bool))
        u.data.normals_split_custom_set([tuple(q) for q in cn.reshape(-1, 3)])

    def model_arr(self, m, level=0):
        """All pieces of one model at a level, in the frame of the prop."""
        out = []
        for i, (q, p) in enumerate(self.parts):
            if p in m.parts and p.keep >= level:
                a, back = self.arr.pick(self.arr.pid == i), p.at[0].inverted() @ T(self.models.index(q) * -14, 0, 0)
                out += [a.at(w @ back) for w in p.at]
        return cat(out)

    def bake(self):
        n, u = self.size * 2, self.u
        s = k.cycles(1)
        b = s.render.bake
        b.margin, b.use_clear, b.cage_extrusion, b.max_ray_distance = 0, True, self.cage, self.cage * 3.2
        mat, img, em, out, dif, src = _probe()
        blank = bpy.data.materials.new('target')
        blank.use_nodes = True
        node = blank.node_tree.nodes.new('ShaderNodeTexImage')
        blank.node_tree.nodes.active = node
        u.data.materials.clear()
        u.data.materials.append(blank)
        got = {}

        def run(name, kind, samples, high=None):
            im = bpy.data.images.new(name, n, n, alpha=False, float_buffer=True)
            im.colorspace_settings.name = 'Non-Color'
            node.image, s.cycles.samples = im, samples
            k.only(u, *([high] if high else []))
            bpy.ops.object.bake(type=kind, margin=0, use_selected_to_active=bool(high))
            a = _pix(im)[..., :3].copy()
            bpy.data.images.remove(im)
            return a
        extra = [cat([self.arr.pick(self.arr.pid == i).at(T(self.models.index(m) * 14, 0, 0) @ w @ p.at[0].inverted() @ T(self.models.index(m) * -14, 0, 0)) for w in p.at[1:]]) for i, (m, p) in enumerate(self.parts) if len(p.at) > 1 and not p.glass]
        shade = [to_object(cat(extra), 'copies', [], np.zeros(sum(len(e.p) for e in extra)), False)] if extra else []
        if self.ground:
            w = 14 * len(self.models)
            shade.append(mesh([(-12, -9, -0.004), (w, -9, -0.004), (w, 9, -0.004), (-12, 9, -0.004)], [(0, 1, 2, 3)]))
        for o in bpy.context.scene.objects:
            o.hide_render = o is not u and o not in shade
        s.world = s.world or bpy.data.worlds.new('w')
        s.world.light_settings.distance = self.ao
        got['ao'] = run('ao', 'AO', 48)
        for o in shade:
            bpy.data.objects.remove(o)
        away = lambda i: np.array([0, 9.0 * (i + 1), 0])
        self.paints, self.turns, highs = [], [], []
        for i, (m, p) in enumerate(self.parts):
            for ob, paint in p.high:
                self._place(ob, len(self.paints), T(*away(i)) @ T(self.models.index(m) * 14, 0, 0) @ p.at[0])
                self.paints.append(paint)
                self.turns.append(np.array(p.at[0], np.float32)[:3, :3])
                highs.append(ob)
        high = join(*highs)
        high.hide_render = False
        self._shade(high)
        high.data.materials.clear()
        high.data.materials.append(mat)
        vi, face = np.empty(len(u.data.loops), np.int32), np.repeat(self.arr.pid, 3)
        u.data.loops.foreach_get('vertex_index', vi)
        host = np.zeros(len(u.data.vertices), int)
        host[vi] = face
        v = verts(u) + np.array([away(i) for i in range(len(self.parts))])[host]
        u.data.vertices.foreach_set('co', v.astype(np.float32).ravel())
        u.data.update()
        t = mat.node_tree
        t.links.new(em.outputs[0], out.inputs[0])
        for name, sock in src.items():
            t.links.new(sock, em.inputs[0])
            got[name] = run(name, 'EMIT', 24 if name == 'edge' else 1, high)
        t.links.new(dif.outputs[0], out.inputs[0])
        got['tan'] = run('tan', 'NORMAL', 24, high)
        bpy.data.objects.remove(high)
        bpy.data.objects.remove(u)
        self._masks(got, n)
        clock('baked')
        return self

    def _masks(self, g, n):
        loc = (g['loc'] - 0.5) * 32
        cov = np.abs(g['loc']).sum(2) > 1e-6
        self.cov, self.n = cov, n
        nor = g['nor'] * 2 - 1
        d = dict(x=loc[..., 0], y=loc[..., 1], z=loc[..., 2], nx=nor[..., 0], ny=nor[..., 1], nz=nor[..., 2], ao=g['ao'][..., 0], edge=np.clip((1 - g['edge'][..., 0]) * 6, 0, 1), pid=g['edge'][..., 1],
                 n1=g['na'][..., 0], n4=g['na'][..., 1], n11=g['na'][..., 2], n36=g['nb'][..., 0], n120=g['nb'][..., 1], streak=g['nb'][..., 2], chip=g['nc'][..., 0], spot=g['nc'][..., 1], along=g['nc'][..., 2])
        self.t = Texels({a: b[cov].astype(np.float32) for a, b in d.items()})
        self.tan = g['tan'] * 2 - 1
        self.loc = loc.astype(np.float32)

    def paint(self):
        """Runs every part's painter: painter(texels) -> colour (n, 3) sRGB, roughness, metalness, height in metres."""
        t, n, cov = self.t, self.n, self.cov
        pid = np.round(t.pid).astype(int)
        col, orm, h = np.zeros((len(t), 3), np.float32), np.zeros((len(t), 3), np.float32), np.zeros(len(t), np.float32)
        for i, painter in enumerate(self.paints):
            m = pid == i
            if not m.any():
                continue
            q = t.sub(m)
            q.own = np.c_[q.nx, q.ny, q.nz] @ self.turns[i]
            c, r, me, hh = painter(q)
            col[m], h[m] = np.clip(c, 0, 1), hh
            orm[m] = np.stack([np.broadcast_to(q.ao, r.shape if np.ndim(r) else q.ao.shape), np.broadcast_to(r, q.ao.shape), np.broadcast_to(me, q.ao.shape)], 1)
        full = lambda a, w: (lambda o: (o.__setitem__(cov, a), o)[1])(np.zeros((n, n, w) if w > 1 else (n, n), np.float32))
        C, O, H = full(col, 3), full(orm, 3), full(h, 1)
        tan = self.tan / np.maximum(np.abs(self.tan[..., 2:3]), 0.2)
        gx, gy = self._slope(H, 1), self._slope(H, 0)
        N = np.stack([tan[..., 0] - gx, tan[..., 1] - gy, np.ones_like(H)], 2)
        N /= np.linalg.norm(N, axis=2, keepdims=True)
        w = cov.astype(np.float32)
        half = lambda a: sum(a[i::2, j::2] * (w[i::2, j::2, None] if a.ndim == 3 else w[i::2, j::2]) for i in (0, 1) for j in (0, 1))
        ww = sum(w[i::2, j::2] for i in (0, 1) for j in (0, 1))
        div = np.maximum(ww, 1e-6)[..., None]
        C, O, N = half(C) / div, half(O) / div, half(N) / div
        got = ww > 0
        a = np.concatenate([C, O, N], 2)
        for _ in range(20):
            if got.all():
                break
            s, c = np.zeros_like(a), np.zeros(got.shape, np.float32)
            for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
                g = np.roll(got, (dy, dx), (0, 1))
                s += np.roll(a, (dy, dx), (0, 1)) * g[..., None]
                c += g
            new = ~got & (c > 0)
            a[new] = s[new] / c[new][:, None]
            got = got | new
        a[~got] = np.array([0.3, 0.3, 0.3, 1, 0.8, 0, 0, 0, 1], np.float32)
        C, O, N = a[..., :3], a[..., 3:6], a[..., 6:]
        N /= np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-6)
        self.color = np.concatenate([C, np.clip(O[..., 1:2], 0.04, 1)], 2)
        self.normal = np.concatenate([N[..., :2] * 0.5 + 0.5, O[..., 2:3], np.clip(O[..., 0:1], 0.02, 1)], 2)
        clock('painted')
        return self

    def _slope(self, H, axis):
        """Rise per metre along one axis of the picture, kept inside its island."""
        out = np.zeros_like(H)
        cnt = np.zeros_like(H)
        for s in (1, -1):
            q = np.roll(H, -s, axis)
            d = np.linalg.norm(np.roll(self.loc, -s, axis) - self.loc, axis=2)
            ok = self.cov & np.roll(self.cov, -s, axis) & (d < 0.03) & (d > 1e-7)
            out[ok] += (s * (q - H) / np.maximum(d, 1e-7))[ok]
            cnt[ok] += 1
        return np.clip(out / np.maximum(cnt, 1), -2.5, 2.5)

    def files(self):
        name = self.name if len(self.letter) > 1 or self.letter == 'a' else f'{self.name}_{self.letter}'
        return name, f'{name}_n'

    def save(self, quality=80):
        OUT.mkdir(parents=True, exist_ok=True)
        RAW.mkdir(parents=True, exist_ok=True)
        for name, a in zip(self.files(), (self.color, self.normal)):
            raw = RAW / f'{name}.npy'
            np.save(raw, (np.clip(a[::-1], 0, 1) * 255 + 0.5).astype(np.uint8))
            code = 'import sys,numpy as np;from PIL import Image;Image.fromarray(np.load(sys.argv[1])).save(sys.argv[2],quality=int(sys.argv[3]),alpha_quality=70,method=6,exact=True)'
            subprocess.run(['python', '-c', code, str(raw), str(OUT / f'{name}.webp'), str(quality)], check=True, creationflags=0x08000000)
            raw.unlink()
        self._store()
        clock('saved')
        return self

    def _store(self):
        parts = [p for _, p in self.parts]
        kept = [dict(keep=p.keep, dens=p.dens, share=p.share, role=p.role, glass=p.glass, round=p.round, at=[tuple(map(tuple, m)) for m in p.at], behind=parts.index(p.behind) if p.behind else None) for p in parts]
        models = [(m.name, [parts.index(p) for p in m.parts], [(parts.index(p), tuple(c)) for p, c in m.tints]) for m in self.models]
        small = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
        with open(RAW / f'{self.files()[0]}.pkl', 'wb') as f:
            pickle.dump((dict(name=self.name, letter=self.letter, size=self.size, budget=self.budget, color=small(self.color), normal=small(self.normal), arr=self.arr), [self.models.index(m) for m, _ in self.parts], kept, models), f)

    @classmethod
    def stored(cls, name, letter='a'):
        """The sheet of the last bake, with models that hold only what the steps and wrecks need."""
        s = cls.__new__(cls)
        s.name, s.letter = name, letter
        with open(RAW / f'{s.files()[0]}.pkl', 'rb') as f:
            own, of, kept, models = pickle.load(f)
        s.__dict__.update(own)
        s.color, s.normal = s.color / np.float32(255), s.normal / np.float32(255)
        parts = [Part.__new__(Part) for _ in kept]
        for p, d in zip(parts, kept):
            p.__dict__.update(d)
            p.at, p.behind = [Matrix(m) for m in p.at], None if p.behind is None else parts[p.behind]
        s.models = [Model(n) for n, _, _ in models]
        for m, (_, own, tints) in zip(s.models, models):
            m.parts, m.tints = [parts[i] for i in own], [(parts[i], c) for i, c in tints]
        s.parts = [(s.models[i], p) for i, p in zip(of, parts)]
        return s

    def material(self):
        if not getattr(self, 'mat', None):
            self.mat = sheet_material(self.letter, self.color, self.normal)
        return self.mat

    def level(self, m, level, name=None):
        if level == 0:
            a = self.model_arr(m)
        else:
            for part in (1, .88, .76, .64, .5):
                a = self._thinned(m, level, self.budget[m.name][level] * part)
                if len(a.p) <= self.budget[m.name][level]:
                    break
        glass = np.array([p.glass for _, p in self.parts])[a.pid] & (level < 2)
        return to_object(a, name or f'{m.name}_lod{level}', [self.material(), glass_material()], glass.astype(int), tint=self.tint(m, a))

    def tint(self, m, a):
        """Vertex colour of every triangle, None for a model in the colours of the sheet."""
        if not m.tints:
            return None
        c = np.ones((len(self.parts), 3))
        for p, colour in m.tints:
            c[[q for _, q in self.parts].index(p)] = colour
        return c[a.pid]

    def _thinned(self, m, level, total):
        """Every piece loses triangles on its own, by its size, so that small ones do not tear the big ones; copies stay alike and keep the shading of the near step."""
        ids = [i for i, (_, p) in enumerate(self.parts) if p in m.parts and p.keep >= level]
        base = [self.arr.pick(self.arr.pid == i) for i in ids]
        places = np.array([len(self.parts[i][1].at) for i in ids])
        need = np.array([spread(a) ** .5 * self.parts[i][1].share for i, a in zip(ids, base)])
        thinned = {i: disc(a, *((12, 12), (8, 4))[level - 1]) for i, a in zip(ids, base) if self.parts[i][1].round is True and all(abs(w.translation.y) > .2 for w in self.parts[i][1].at)}
        total -= sum(len(a.p) * len(self.parts[i][1].at) for i, a in thinned.items())
        free = [j for j, i in enumerate(ids) if i not in thinned]
        ids, base, places, need = [ids[j] for j in free], [base[j] for j in free], places[free], need[free]
        for i, a, want in zip(ids, base, deal(need, np.array([len(a.p) for a in base]), places, total, (0, 8, 2)[level])):
            q, p = self.parts[i]
            o = reduce(to_object(a, 'thin', [], np.zeros(len(a.p), int), False), want)
            k.modifier(o, 'TRIANGULATE')
            thinned[i] = borrow(plain(o, i), a)
            bpy.data.objects.remove(o)
        out = []
        for i, thin in thinned.items():
            q, p = self.parts[i]
            outer = next((b for j, b in thinned.items() if self.parts[j][1] is p.behind), None)
            if outer:
                v, tri = np.unique(np.round(thin.p.reshape(-1, 3), 4), axis=0, return_inverse=True)
                thin.p = tuck(v, tri.reshape(-1, 3), outer.p.reshape(-1, 3), np.arange(len(outer.p) * 3).reshape(-1, 3))[tri].reshape(-1, 3, 3)
            back = p.at[0].inverted() @ T(self.models.index(q) * -14, 0, 0)
            out += [thin.at(w @ back) for w in p.at]
        return cat(out)

    def levels(self, m):
        out = [self.level(m, i) for i in range(3)]
        out = [islands(o, n) if k.tris(o) > n else o for o, n in zip(out, self.budget[m.name])]
        clock(f'{m.name} {[k.tris(o) for o in out]}')
        return out


def spread(a):
    return np.linalg.norm(np.cross(a.p[:, 1] - a.p[:, 0], a.p[:, 2] - a.p[:, 0]), axis=1).sum() / 2


def tuck(v, tri, over, over_tri, gap=.009, reach=.07):
    """Moves a lining back until every place on it lies `gap` below the outer skin."""
    tree = BVHTree.FromPolygons([tuple(q) for q in over], [tuple(map(int, t)) for t in over_tri])
    w = np.array([(1, 0, 0), (0, 1, 0), (0, 0, 1), (.5, .5, 0), (0, .5, .5), (.5, 0, .5), (.34, .33, .33), (.66, .17, .17), (.17, .66, .17), (.17, .17, .66)])
    for _ in range(12):
        most, far = np.zeros_like(v), np.zeros(len(v))
        for t in tri:
            for q in w:
                p = Vector(q @ v[t])
                hit, n, _, d = tree.find_nearest(p, reach)
                if hit is None:
                    continue
                push = (p - hit).dot(n) + gap
                for i, share in zip(t, q):
                    if push * share > far[i]:
                        far[i], most[i] = push * share, -push * np.array(n)
        if far.max() < .0005:
            break
        v = v + most
    return v


def borrow(a, src):
    """Shading normals of the nearest place on `src`, where the two surfaces look the same way."""
    tree = BVHTree.FromPolygons([tuple(q) for q in src.p.reshape(-1, 3)], [(3 * i, 3 * i + 1, 3 * i + 2) for i in range(len(src.p))])
    for i in range(len(a.p)):
        mid, n = Vector(a.p[i].mean(0)), Vector(a.n[i, 0])
        for j in range(3):
            q = Vector(a.p[i, j]).lerp(mid, .02)
            hit = tree.find_nearest(q)
            if hit[0] is None:
                continue
            w = barycentric(np.array(hit[0]), src.p[hit[2]])
            m = Vector(w @ src.n[hit[2]]).normalized()
            if m.dot(n) > .35:
                a.n[i, j] = m
    return a


def barycentric(p, t):
    a, b, c = t[1] - t[0], t[2] - t[0], p - t[0]
    aa, ab, bb, ca, cb = a @ a, a @ b, b @ b, c @ a, c @ b
    d = aa * bb - ab * ab
    if d < 1e-16:
        return np.array([1., 0, 0])
    v, w = (bb * ca - ab * cb) / d, (aa * cb - ab * ca) / d
    return np.clip([1 - v - w, v, w], 0, 1)


def sheet_material(name, color, normal):
    """Material from the two pictures of a sheet as arrays, bottom row first."""
    m, n = bpy.data.materials.new(name), color.shape[0]
    xy = normal[..., :2] * 2 - 1
    one = np.ones_like(xy[..., :1])
    nor = np.concatenate([normal[..., :2], np.sqrt(np.clip(1 - (xy ** 2).sum(2, keepdims=True), 0, 1)) * 0.5 + 0.5, one], 2)
    ims = []
    for key, a in (('c', np.concatenate([color[..., :3] * (0.45 + 0.55 * normal[..., 3:4]), one], 2)), ('n', nor), ('orm', np.concatenate([normal[..., 3:4], color[..., 3:4], normal[..., 2:3], one], 2))):
        im = bpy.data.images.new(name + key, n, n, alpha=False)
        im.colorspace_settings.name = 'sRGB' if key == 'c' else 'Non-Color'
        im.pixels.foreach_set(a.astype(np.float32).ravel())
        im.update()
        ims.append(im)
    k.surface(m, *ims)
    m.use_backface_culling = True
    return m


def glass_material():
    m = bpy.data.materials.get('glass')
    if m:
        return m
    m = bpy.data.materials.new('glass')
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value, b.inputs['Roughness'].default_value, b.inputs['Alpha'].default_value = (0.02, 0.028, 0.026, 1), 0.06, 0.38
    m.use_backface_culling = True
    return m


_photo = {}


def photo(name, u, v, scale=1.0, blur=0):
    """Colour of a tiling picture from public/assets/buildings at metres (u, v); `scale` = metres one tile covers."""
    key = (name, blur)
    if key not in _photo:
        im = bpy.data.images.load(str(PHOTOS / f'{name}.webp') if '/' not in name else name, check_existing=True)
        a = _pix(im)[..., :3].copy()
        for _ in range(blur):
            a = (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
        _photo[key] = a
    a = _photo[key]
    h, w = a.shape[:2]
    return a[(np.floor(v / scale * h).astype(int)) % h, (np.floor(u / scale * w).astype(int)) % w]


def boxed(name, t, scale=1.0, blur=0, long='x'):
    """The same, projected along the main direction of the surface; `long` = axis the grain follows."""
    ax = np.stack([np.abs(t.nx), np.abs(t.ny), np.abs(t.nz)], 1).argmax(1)
    c = {'x': t.x, 'y': t.y, 'z': t.z}
    rest = [a for a in 'xyz' if a != long]
    across = np.where(ax == 'xyz'.index(rest[0]), c[rest[1]], c[rest[0]])
    end = ax == 'xyz'.index(long)
    along = np.where(end, c[rest[1]], c[long])
    return photo(name, along + t.pid * 0.37, across + t.pid * 0.21, scale, blur)


def line(t, pts, plane='xz', closed=False):
    """Distance in metres to a polyline seen along the third axis."""
    a, b = {'xz': (t.x, t.z), 'xy': (t.x, t.y), 'yz': (t.y, t.z)}[plane]
    p = np.asarray(pts, np.float32)
    if closed:
        p = np.vstack([p, p[:1]])
    d = np.full(len(a), 1e9, np.float32)
    for (x0, y0), (x1, y1) in zip(p, p[1:]):
        dx, dy = x1 - x0, y1 - y0
        l2 = max(dx * dx + dy * dy, 1e-12)
        s = np.clip(((a - x0) * dx + (b - y0) * dy) / l2, 0, 1)
        d = np.minimum(d, np.hypot(a - x0 - s * dx, b - y0 - s * dy))
    return d


def groove(d, width=0.004):
    return np.exp(-(d / width) ** 2)


RUST_D, RUST_L, DUST, MUD = hexc(0x3a261d), hexc(0x6f4530), hexc(0x9a8d74), hexc(0x5b4c39)


def rusty(t):
    """Colour of bare rusted steel."""
    c = mix(RUST_D, RUST_L, ss(0.35, 0.68, t.n11 * 0.6 + t.n36 * 0.5 - 0.05))
    return mix(c, hexc(0x9a5b30), 0.4 * ss(0.58, 0.75, t.chip)) * (0.85 + 0.3 * t.n120)[:, None]


def grime(t, c, r, dust=0.5, mud=0.6, low=0.55):
    """Dust on what looks up and in corners, dried mud thrown up from the road below `low` metres."""
    up = ss(0.25, 0.95, t.nz)
    d = dust * np.clip(up * (0.6 + 0.35 * ss(0.3, 0.7, t.n4)) + 0.5 * ss(0.34, 0.12, t.ao), 0, 1)
    c, r = mix(c, DUST * (0.9 + 0.2 * t.n36)[:, None], 0.72 * d), mix(r, 0.93, 0.9 * d)
    m = mud * ss(low, low * 0.25, t.z + (t.n4 - 0.5) * low * 0.9) * ss(0.36, 0.62, t.n11 * 0.7 + t.n36 * 0.4 - 0.03) if low > 0 else np.zeros(len(t))
    return mix(c, MUD * (0.8 + 0.4 * t.n36)[:, None], 0.88 * m), mix(r, 0.96, m)


def enamel(t, colour, wear=0.5, gloss=0.32, dust=0.5, mud=0.6, low=0.55, lines=None, primer=0x6b4a3a, fade=0.5, extra=None):
    """Old car paint. `lines` = groove depth 0..1 where panels meet; rust starts there, on edges and low down."""
    base = hexc(colour)
    c = np.broadcast_to(base, (len(t), 3)) * (0.96 + 0.08 * t.n1 + 0.05 * (t.n36 - 0.5))[:, None]
    grey = c.mean(1, keepdims=True) * 0.5 + 0.19
    c = mix(c, grey * (0.6 + 0.4 * base / max(base.max(), 0.05)), fade * 0.42 * ss(0.1, 0.95, t.nz) * (0.75 + 0.3 * t.n4))
    r = gloss + 0.18 * ss(0.4, 0.7, t.n4) + 0.22 * fade * ss(0.2, 0.9, t.nz)
    m, h = np.zeros(len(t)), np.zeros(len(t))
    g = np.zeros(len(t)) if lines is None else lines
    c = c * (1 - 0.16 * ss(0.5, 0.72, t.streak) * ss(0.6, 0.1, np.abs(t.nz)))[:, None]
    seed = np.maximum(t.edge * 0.9 * ss(0.35, 0.8, t.ao), 0.55 * ss(0.05, 0.6, g))
    if low > 0:
        seed = np.maximum(seed, 0.6 * ss(low * 0.9, low * 0.35, t.z))
    chip = ss(0.625 - 0.02, 0.625 + 0.03, t.chip + 0.27 * seed * (0.6 + wear) + 0.06 * (wear - 0.5) + 0.05 * (t.n4 - 0.5))
    halo = ss(0.53, 0.64, t.chip + 0.27 * seed * (0.6 + wear) + 0.06 * (wear - 0.5) + 0.05 * (t.n4 - 0.5))
    c = mix(c, hexc(primer), 0.42 * halo * wear * 2 * (1 - chip) * 0.6)
    c, r = mix(c, rusty(t), chip), mix(r, 0.88, chip)
    h -= 0.0006 * chip
    drip = wear * ss(0.55, 0.74, t.streak) * (ss(low * 2.1, low * 0.8, t.z) if low > 0 else 0.15) * ss(0.75, 0.2, np.abs(t.nz))
    c = mix(c, RUST_L * 0.9, 0.35 * drip)
    if extra:
        c, r, m, h = extra(t, c, r, m, h)
    c, r = mix(c, np.array([0.035, 0.03, 0.028]), 0.9 * ss(0.12, 0.75, g)), mix(r, 0.9, g)
    h -= 0.004 * g
    c, r = grime(t, c, r, dust, mud, low)
    return c, r, m, h


def chrome(t, wear=0.5, dust=0.35):
    c = np.broadcast_to(hexc(0xb9bab6), (len(t), 3)) * (0.92 + 0.12 * t.n4)[:, None]
    r = 0.16 + 0.16 * ss(0.4, 0.7, t.n11)
    p = ss(0.60, 0.66, t.chip + 0.18 * (wear - 0.5) + 0.12 * t.edge)
    pits = ss(0.16, 0.08, t.spot) * ss(0.5, 0.65, t.n4 + 0.2 * (wear - 0.5))
    p = np.maximum(p, pits)
    c, r = mix(c, rusty(t), p), mix(r, 0.85, p)
    c, r = grime(t, c, r, dust, 0.35, 0.5)
    dull = np.clip(p + ss(0.4, 0.95, r), 0, 1)
    return c, r, 0.95 * (1 - dull), -0.0004 * p


def steel(t, colour=0x3a3734, rust=0.6, dust=0.4, mud=0.5, low=0.5, metal=0.35):
    c = np.broadcast_to(hexc(colour), (len(t), 3)) * (0.85 + 0.3 * t.n11)[:, None]
    f = ss(0.62 - 0.3 * rust, 0.86 - 0.3 * rust, t.n4 * 0.45 + t.chip * 0.65)
    c, r = mix(c, rusty(t), f), 0.62 + 0.25 * f
    bare = ss(0.35, 0.8, t.edge) * ss(0.45, 0.6, t.n36)
    c, r = mix(c, hexc(0x8a8680), 0.55 * bare), mix(r, 0.4, bare)
    c, r = grime(t, c, r, dust, mud, low)
    return c, r, metal * (1 - f) * ss(0.95, 0.6, r), 0.0005 * (t.n120 - 0.5) * f


def dark(t, colour=0x1c1b1a, rough=0.9):
    c = np.broadcast_to(hexc(colour), (len(t), 3)) * (0.7 + 0.6 * t.n11)[:, None]
    c, r = grime(t, c, np.full(len(t), rough), 0.45, 0.5, 0.4)
    return c, r, np.zeros(len(t)), np.zeros(len(t))


def rubber(t, r_out, width, blocks=46, mud=0.6, tread=True):
    """Tyre around local Y: ribs and blocks on the tread, rings and dust on the wall."""
    rad, ang = np.hypot(t.x, t.z), np.arctan2(t.z, t.x)
    c = np.broadcast_to(hexc(0x2b2a29), (len(t), 3)) * (0.85 + 0.3 * t.n36)[:, None]
    r, h = 0.86 - 0.08 * t.n11, np.zeros(len(t))
    face = ss(0.93, 0.97, rad / r_out)
    v = t.y / (width / 2)
    if tread:
        z = ang / TAU * blocks + 0.35 * np.abs(((v * 1.5) % 1) - 0.5)
        gap = np.maximum(groove(((v * 2 + 0.5) % 1) - 0.5, 0.09), ss(0.36, 0.44, np.abs((z % 1) - 0.5)) * ss(0.25, 0.4, np.abs(v)))
        h -= 0.007 * gap * face
        c = mix(c, hexc(0x5a5042), 0.65 * gap * face * mud)
    wall = 1 - face
    h += 0.0016 * wall * (np.sin(rad * 420) > 0.55) * ss(0.7, 0.75, rad / r_out)
    d = 0.32 * wall * ss(0.35, 0.7, t.n4) + 0.35 * face * mud * ss(0.3, 0.6, t.n11)
    c, r = mix(c, DUST * 0.8, d), mix(r, 0.96, d)
    crack = wall * ss(0.62, 0.7, t.chip) * 0.4
    return c * (1 - crack)[:, None], r, np.zeros(len(t)), h


def wood(t, tint=0x8a7a63, photo_name='planks', scale=1.6, long='x', plank=0.0, across='y', paint=None, wear=0.5, dust=0.4, mud=0.4, low=0.4):
    """Weathered timber; `plank` = width of the boards along `across`, 0 = one piece. `paint` = colour that is flaking off."""
    ph = boxed(photo_name, t, scale, 0, long)
    l = ph.mean(1, keepdims=True)
    c = mix(ph, l * hexc(tint) / 0.42, 0.72)
    r, h = 0.86 + 0.08 * t.n36, 0.0016 * (l[:, 0] - 0.4)
    q = {'x': t.x, 'y': t.y, 'z': t.z}
    if paint is not None:
        off = ss(0.50, 0.58, t.chip + 0.22 * t.edge + 0.25 * (wear - 0.5) + 0.12 * (t.along - 0.5))
        pc = np.broadcast_to(hexc(paint), (len(t), 3)) * (0.82 + 0.3 * t.n4 + 0.2 * (l[:, 0] - 0.4))[:, None]
        c, r, h = mix(pc, c, off), mix(0.62 + 0.2 * t.n11, r, off), h - 0.0007 * off
    if plank:
        w = q[across] / plank
        i = np.floor(w)
        tone = np.modf(np.abs(np.sin(i * 12.9898 + t.pid * 3.1)) * 43758.5)[0]
        c = c * (0.80 + 0.36 * tone)[:, None]
        g = groove((np.abs((w % 1) - 0.5) - 0.5) * plank, 0.005)
        c, h = c * (1 - 0.8 * g)[:, None], h - 0.006 * g
        nail = 0
        c = c * (1 - 0.5 * nail)
    c = c * (0.55 + 0.45 * ss(0.05, 0.75, t.ao))[:, None]
    c, r = grime(t, c, r, dust, mud, low)
    return c, r, np.zeros(len(t)), h


def cloth(t, colour, weave=0.0, dust=0.5, wear=0.5, rough=0.92):
    """Canvas or worn leather."""
    c = np.broadcast_to(hexc(colour), (len(t), 3)) * (0.78 + 0.28 * t.n4 + 0.18 * t.n36)[:, None]
    c = mix(c, c * 0.6 + 0.02, 0.6 * ss(0.52, 0.72, t.streak) * ss(0.7, 0.2, np.abs(t.nz)))
    c = mix(c, np.clip(c * 1.35 + 0.05, 0, 1), 0.5 * wear * np.maximum(t.edge, ss(0.6, 0.72, t.chip)))
    h = 0.0012 * (t.n36 - 0.5) + (weave * np.sin(t.x * 900) * np.sin(t.z * 900 + t.y * 900) if weave else 0)
    c, r = grime(t, c, np.full(len(t), rough, np.float32), dust, 0.35, 0.5)
    return c, r, np.zeros(len(t)), h


def pane(t):
    c = np.broadcast_to(hexc(0x1b2322), (len(t), 3)) * (0.8 + 0.5 * t.n4)[:, None]
    c = mix(c, DUST * 0.8, 0.25 * ss(0.45, 0.75, t.n11))
    return c, 0.12 + 0.35 * ss(0.4, 0.7, t.n4), np.zeros(len(t)), np.zeros(len(t))


def lamp(t, colour=0xcfcfc4):
    """Reflector behind fluted glass, around local X or as it lies."""
    c = np.broadcast_to(hexc(colour), (len(t), 3)) * (0.75 + 0.3 * t.n11)[:, None]
    flute = np.sin(t.y * 520)
    c = c * (0.85 + 0.15 * flute)[:, None]
    c, r = grime(t, c, np.full(len(t), 0.14, np.float32), 0.3, 0.3, 0.5)
    return c, r, np.full(len(t), 0.25), 0.0008 * flute


def write_raw(kind, job, obs):
    RAW.mkdir(parents=True, exist_ok=True)
    path = RAW / f'{kind}.{job}.glb'
    k.export(path, obs, pictures=False)
    return path


def loaded(ob):
    """Triangles of an object with its own normals, material index and vertex colour (None without)."""
    me, a = ob.data, plain(ob, 0)
    n = np.empty(len(me.loops) * 3, np.float32)
    me.corner_normals.foreach_get('vector', n)
    a.n = n.reshape(-1, 3, 3).astype(float)
    a.pid = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('material_index', a.pid)
    paint = me.color_attributes.active_color
    if not paint:
        return a, None
    c = np.empty(len(paint.data) * 4, np.float32)
    paint.data.foreach_get('color', c)
    c = c.reshape(-1, 4)[:, :3]
    if paint.domain == 'POINT':
        vi = np.empty(len(me.loops), np.int32)
        me.loops.foreach_get('vertex_index', vi)
        c = c[vi]
    return a, c.reshape(-1, 3, 3)


def far_wreck(src, name, most, sheet):
    """Far step of a wreck: `heap` over its near step."""
    a, tint = loaded(src)
    pic = bpy.data.images.load(str(k.PROPS / f'{sheet}.webp'), check_existing=True)
    w, h = pic.size
    px = np.empty(w * h * 4, np.float32)
    pic.pixels.foreach_get(px)
    spots = np.stack([a.uv.mean(1), *(a.uv.mean(1) * .4 + a.uv[:, j] * .6 for j in range(3))])
    at = np.clip((spots * (w, h)).astype(int), 0, (w - 1, h - 1))
    colour = px.reshape(h, w, 4)[at[..., 1], at[..., 0], :3].mean(0)
    if tint is not None:
        colour = colour * tint.mean(1) ** .45
    skin, tint = heap(a, min(int(5 + src.dimensions.x * .8), most // 8 + 1), colour, tint)
    return to_object(skin, name, [src.data.materials[0]], np.zeros(len(skin.p), int), tint=tint)


def turned(a, clear, wreck):
    """What to do with every triangle, since the game draws front sides only: 0 stay, 1 turn round because one sees its back, 2 leave out because it lies unseen just above the skin; and which ones one sees from both sides."""
    solid = np.flatnonzero(~clear)
    p = a.p[solid]
    n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    tree = BVHTree.FromPolygons([tuple(q) for q in p.reshape(-1, 3)], [(3 * i, 3 * i + 1, 3 * i + 2) for i in range(len(p))])
    ways = [(math.cos(b) * math.cos(t), math.sin(b) * math.cos(t), math.sin(t)) for t in (.09, .61) for b in np.arange(8) * math.tau / 8 + t] + [(0, 0, 1)]
    spots = np.einsum('sk,tkc->tsc', np.array([(.34, .33, .33), (.7, .15, .15), (.15, .7, .15), (.15, .15, .7)]), p)
    front, bare, over, top = np.zeros(len(p)), np.zeros(len(p)), np.zeros(len(p)), np.zeros(len(p), bool)
    for w in ways:
        d, side = Vector(w).normalized(), n @ (np.array(w) / np.linalg.norm(w))
        for i in np.flatnonzero(np.abs(side) > (.01 if w[2] == 1 else .05)):
            for q in spots[i]:
                q = Vector(q)
                if tree.ray_cast(q + d * .001, d)[0] is not None:
                    continue
                if side[i] > 0:
                    front[i] += side[i]
                    continue
                _, _, j, _ = tree.ray_cast(q - d * .001, -d, .07)
                if j is not None and side[j] > 0:
                    over[i] -= side[i]
                else:
                    bare[i] -= side[i]
                    top[i] |= w[2] == 1
    do = np.zeros(len(a.p), int)
    do[solid] = np.where((over > bare) & (front < .1 * over), 2, np.where(bare > front, 1, 0))
    size = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1) / 2
    both = np.zeros(len(a.p), bool)
    both[solid] = (do[solid] != 2) & ((np.minimum(bare, front) > .8) | (top | (over > 0) & wreck) & (front > 0)) & (size > .0008)
    return do, both


def settle(ob, step):
    """Last touch before the game file: no open backs, and corners that look nearly the same way become one point."""
    a, tint = loaded(ob)
    mats, wreck = list(ob.data.materials), 'x_' in ob.name
    glass = [i for i, m in enumerate(mats) if m.name == 'glass']
    for last in (False, True):
        do, both = turned(a, np.isin(a.pid, glass), wreck)
        flip, keep = do == 1, do != 2
        for v in (a.p, a.uv, a.n) + (() if tint is None else (tint,)):
            v[flip] = v[flip][:, ::-1]
        a.n[flip] *= -1
        back = a.pick(both & last)
        n = np.cross(back.p[:, 1] - back.p[:, 0], back.p[:, 2] - back.p[:, 0])
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
        back = Arr((back.p - n[:, None] * .001)[:, ::-1], -back.n[:, ::-1], back.uv[:, ::-1], back.pid)
        tint = None if tint is None else np.concatenate([tint[keep], tint[both & last][:, ::-1]])
        a = cat([a.pick(keep), back])
        print(f'{ob.name}: {flip.sum()} turned, {(~keep).sum()} left out, {len(back.p)} with a second side')
    if step:
        a.n, a.uv = knit(a.p, a.n, a.uv, *((.8, .0005), (.5, .004))[step - 1])
    return to_object(a, ob.name, mats, a.pid, tint=tint)


def merge(kind, end, share=None, **o):
    """Makes public/assets/props/<kind>.glb from the raw files of every job. `share` = names of sheets that several kinds use."""
    obs = [q for f in sorted(RAW.glob(f'{kind}.*.glb')) for q in k.load(f)]
    names, models = {}, {}
    for q in obs:
        for s in q.material_slots:
            s.material = names.setdefault(s.material.name.split('.')[0], s.material)
        v, step = q.name.split('.')[0].rsplit('_lod', 1)
        models.setdefault(v, [None] * 3)[int(step)] = q
    if not share and len(names.keys() - {'glass'}) > 1:
        share = sorted(kind if n == 'a' else f'{kind}_{n}' for n in names if n != 'glass')
        names = {n if n == 'glass' else kind if n == 'a' else f'{kind}_{n}': m for n, m in names.items()}
    for n, m in names.items():
        m.name = n
    for v, steps in models.items():
        if v.endswith('x'):
            own = steps[0].data.materials[0].name
            steps[2] = far_wreck(steps[0], f'{v}_lod2', k.budget(kind)[2], kind if own == 'a' else own)
        steps[:] = [settle(o, i) for i, o in enumerate(steps)]
    key = lambda v: (int(v.strip('vx')), v.endswith('x'))
    k.prop(kind, {v: tuple(models[v]) for v in sorted(models, key=key)}, end=end, sheets=list(share) if share else 1, **o)


def look(path, obs, turn=35, lift=14, size=(1500, 850), lens=55, spp=48, spread=None, sun=(48, 55)):
    """Lit picture on a ground, back faces invisible as in the game."""
    s = k.cycles(spp)
    s.cycles.use_denoising = True
    s.render.resolution_x, s.render.resolution_y = size
    s.view_settings.view_transform = 'AgX'
    w = s.world or bpy.data.worlds.new('w')
    s.world = w
    w.use_nodes = True
    t = w.node_tree
    t.nodes.clear()
    out, bg, sky = t.nodes.new('ShaderNodeOutputWorld'), t.nodes.new('ShaderNodeBackground'), t.nodes.new('ShaderNodeValToRGB')
    geo, sep = t.nodes.new('ShaderNodeTexCoord'), t.nodes.new('ShaderNodeSeparateXYZ')
    sky.color_ramp.elements[0].position, sky.color_ramp.elements[0].color = 0.46, (0.12, 0.11, 0.09, 1)
    sky.color_ramp.elements[1].position, sky.color_ramp.elements[1].color = 1.0, (0.16, 0.30, 0.62, 1)
    e = sky.color_ramp.elements.new(0.52)
    e.color = (0.75, 0.80, 0.86, 1)
    m = t.nodes.new('ShaderNodeMapRange')
    m.inputs[1].default_value, m.inputs[2].default_value = -1, 1
    t.links.new(geo.outputs['Generated'], sep.inputs[0])
    t.links.new(sep.outputs[2], m.inputs[0])
    t.links.new(m.outputs[0], sky.inputs[0])
    t.links.new(sky.outputs[0], bg.inputs[0])
    t.links.new(bg.outputs[0], out.inputs[0])
    bg.inputs[1].default_value = 0.85
    pts = np.concatenate([(np.c_[verts(o), np.ones(len(o.data.vertices))] @ np.array(o.matrix_world).T)[:, :3] for o in obs])
    lo, hi = pts.min(0), pts.max(0)
    mid, a, e = (lo + hi) / 2, math.radians(turn), math.radians(lift)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.lens = lens
    d = np.array([math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)])
    right, up = np.array([math.cos(a), math.sin(a), 0]), np.cross(d, [math.cos(a), math.sin(a), 0])
    q = pts - mid
    th, tv = math.tan(cam.data.angle / 2), math.tan(cam.data.angle / 2) * size[1] / size[0]
    dist = max((np.abs(q @ right) / th + q @ d).max(), (np.abs(q @ up) / tv + q @ d).max()) * 1.04
    cam.location = mid + d * dist
    cam.rotation_euler = (math.pi / 2 - e, 0, a)
    sn = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sn.data.energy, sn.data.angle, sn.rotation_euler = 4.2, 0.02, (math.radians(sun[0]), 0, math.radians(turn + sun[1]))
    gm = bpy.data.materials.new('ground')
    gm.use_nodes = True
    next(n for n in gm.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (0.17, 0.15, 0.115, 1)
    fl = mesh([(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [(0, 1, 2, 3)], 'floor')
    fl.data.materials.append(gm)
    for m in bpy.data.materials:
        if m.use_backface_culling and m.node_tree and not m.node_tree.nodes.get('cull'):
            _cull(m)
    for o in (cam, sn):
        s.collection.objects.link(o)
    others = [o for o in bpy.data.objects if o.type == 'MESH' and o not in obs and o is not fl]
    for o in others:
        o.hide_render = True
    for o in obs:
        o.hide_render = False
    s.camera = cam
    s.render.image_settings.file_format = 'JPEG' if str(path).endswith('jpg') else 'PNG'
    s.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    for o in (cam, sn, fl):
        bpy.data.objects.remove(o)
    for o in others:
        o.hide_render = False


def _cull(m):
    t = m.node_tree
    out = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL')
    src = out.inputs[0].links[0].from_socket
    g, tr, mx = t.nodes.new('ShaderNodeNewGeometry'), t.nodes.new('ShaderNodeBsdfTransparent'), t.nodes.new('ShaderNodeMixShader')
    mx.name = 'cull'
    t.links.new(g.outputs['Backfacing'], mx.inputs[0])
    t.links.new(src, mx.inputs[1])
    t.links.new(tr.outputs[0], mx.inputs[2])
    t.links.new(mx.outputs[0], out.inputs[0])


def side_by_side(obs, gap):
    for i, o in enumerate(obs):
        o.location = ((i - (len(obs) - 1) / 2) * gap[0], (i - (len(obs) - 1) / 2) * gap[1], 0)
    bpy.context.view_layer.update()


def flag(name):
    a = k.argv()
    return a[a.index(name) + 1] if name in a else None


def baked(name, letter, build, **o):
    """The sheet of the models from `build()`; with `--again` that of the last bake."""
    if '--again' in k.argv():
        return Sheet.stored(name, letter)
    return Sheet(name, letter, build(), 512 if '--draft' in k.argv() else 1024, **o).unwrap().bake().paint().save()


def crushed(sheet, m, height, seed=0, size=.15, name=None, drop=('glass',), floor=.30, wheel=.42, shade=None):
    """The near levels of a model after a tank: pressed down to `height(x, y)`, with its wheels lying beside it, none higher than `wheel`."""
    gone, loose = [], []
    for i, (q, p) in enumerate(sheet.parts):
        if p in m.parts and p.round and all(abs(w.translation.y) > .2 for w in p.at):
            a, back = sheet.arr.pick(sheet.arr.pid == i), p.at[0].inverted() @ T(sheet.models.index(q) * -14, 0, 0)
            gone.append(i)
            loose += [fall_flat(a.at(w @ back), seed * 31 + len(loose) + j, wheel) for j, w in enumerate(p.at)]

    def fn(a, roles):
        a = a.pick(~np.isin(a.pid, gone))
        return cat([press(a, roles[a.pid], height, seed, floor), *loose])
    return changed(sheet, m, name or m.name + 'x', fn, size, drop, (.55, .8, .8), shade=shade)


def changed(sheet, m, name, fn, size=.25, drop=(), share=(1, 1, 1), angle=34, shade=None):
    """The levels of a model after `fn(arr, roles)`, without the far one for a wreck, which `merge` makes; `shade(points)` = grey or colour that multiplies the sheet there, by vertex colour."""
    roles = np.array([p.role for _, p in sheet.parts])
    a = sheet.model_arr(m, 0)
    a = fn(divide(a.pick(~np.isin(roles[a.pid], drop)), size), roles)
    glass = np.array([p.glass for _, p in sheet.parts])[a.pid]
    tint = sheet.tint(m, a)
    if shade:
        tint = (np.ones((len(a.p), 3)) if tint is None else tint)[:, None] * shade(a.p.reshape(-1, 3)).reshape(len(a.p), 3, -1)
    first = to_object(a, 'press', [sheet.material(), glass_material()], glass.astype(int), False, tint=tint)
    most = [int(n * q) for n, q in zip(sheet.budget[m.name], share)]
    if name.endswith('x'):
        most[0] = min(most[0], max(500, int(len(sheet.model_arr(m, 0).p) * 1.2)))
        most[1] = min(most[1], most[0] // 2)
    first.name = f'{name}_lod0'
    out = [reduce(first, most[0])]
    for i in (1,) if name.endswith('x') else (1, 2):
        out.append(islands(k.copy(out[-1], f'{name}_lod{i}'), most[i]))
    for o, q in zip(out, (angle, 50, 50)):
        k.smooth(o, q)
    clock(f'{name} {[k.tris(o) for o in out]}')
    return out


def islands(ob, tris):
    """Drops the smallest loose pieces until a collapse can reach the count, then collapses."""
    for share in (0, .002, .006, .015, .04, .1):
        o = k.copy(ob, 'try')
        if share:
            bm = bmesh.new()
            bm.from_mesh(o.data)
            left, total = set(bm.faces), sum(f.calc_area() for f in bm.faces)
            while left:
                run, bag = [left.pop()], []
                while run:
                    f = run.pop()
                    bag.append(f)
                    for e in f.edges:
                        for g in e.link_faces:
                            if g in left:
                                left.remove(g)
                                run.append(g)
                if sum(f.calc_area() for f in bag) < share * total:
                    bmesh.ops.delete(bm, geom=bag, context='FACES')
            bm.to_mesh(o.data)
            bm.free()
        for _ in range(3):
            reduce(o, tris)
        if k.tris(o) <= tris:
            name = ob.name
            bpy.data.objects.remove(ob)
            o.name = o.data.name = name
            return o
        bpy.data.objects.remove(o)
    raise ValueError(f'{ob.name} cannot be brought to {tris} triangles')
