"""Front-line props: geometry with texture places, weathered materials, sheets shared by several kinds. Frame: X = game x, -Y = game front (+z), Z up, metres, foot at the origin."""
import contextlib
import io
import math
import re
import sys
import tempfile
import time
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2] / 'tools' / 'blender'))
import dpkit as k  # noqa: E402

LIB = Path(__file__).resolve().parents[2] / '_work/library/library/ph/textures'
TAU = math.tau
T0 = time.time()


def say(*a):
    print(f'[mil {time.time() - T0:5.0f}s]', *a, flush=True)


def _hash(i, seed):
    n = (i[..., 0] * 73856093) ^ (i[..., 1] * 19349663) ^ (i[..., 2] * 83492791) ^ (seed * 2654435761 & 0x7FFFFFFF)
    n = (n ^ (n >> 13)) * 1274126177 & 0x7FFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFFFF) / 0xFFFFFF


def noise(p, size=1.0, seed=0):
    """Smooth value noise, -1..1, for an (n, 3) array."""
    q = np.asarray(p, float) / size
    i = np.floor(q).astype(np.int64)
    f = q - i
    f = f * f * (3 - 2 * f)
    out = 0
    for c in range(8):
        o = np.array([c & 1, c >> 1 & 1, c >> 2 & 1])
        out = out + np.prod(np.where(o, f, 1 - f), axis=-1) * _hash(i + o, seed)
    return out * 2 - 1


def fbm(p, size=1.0, seed=0, octaves=3):
    return sum(noise(p, size / 2 ** o, seed + o * 17) / 2 ** o for o in range(octaves)) / 1.75


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def rnd(seed):
    return np.random.default_rng(int(abs(seed)) * 2 + (seed < 0))


def T(x=0, y=0, z=0):
    return Matrix.Translation((x, y, z))


def R(axis, deg):
    return Matrix.Rotation(math.radians(deg), 4, axis)


def S(x, y=None, z=None):
    return Matrix.Diagonal((x, x if y is None else y, x if z is None else z, 1))


def along(a, b, roll=0):
    """Frame at `a` whose X looks at `b`."""
    d = Vector(b) - Vector(a)
    return Matrix.Translation(a) @ d.to_track_quat('X', 'Z').to_matrix().to_4x4() @ R('X', roll)


class Geo:
    """Vertices, faces, one texture place per face corner, one sheet per face. `n`: normals per corner where the shading is known better than the faces tell. `c`: tint per face."""

    def __init__(self, v=(), f=(), uv=None, s=0, n=None, c=None):
        self.v = np.asarray(v, float).reshape(-1, 3)
        self.f = [tuple(int(i) for i in q) for q in f]
        self.uv = [np.zeros((len(q), 2)) for q in self.f] if uv is None else [np.asarray(q, float) for q in uv]
        self.s = [s] * len(self.f) if isinstance(s, int) else list(s)
        self.n = [None] * len(self.f) if n is None else list(n)
        self.c = [(1.0, 1.0, 1.0)] * len(self.f) if c is None else list(c)

    def __add__(self, o):
        return total([self, o])

    def at(self, *ms):
        m = Matrix.Identity(4)
        for q in ms:
            m = m @ q
        a = np.array(m)
        flip, turn = np.linalg.det(a[:3, :3]) < 0, np.linalg.inv(a[:3, :3])
        n = [None if q is None else unit(q @ turn) for q in self.n]
        g = Geo(self.v @ a[:3, :3].T + a[:3, 3], self.f, self.uv, self.s, n, self.c)
        return g.turned() if flip else g

    def map(self, fn):
        return Geo(fn(self.v.copy()), self.f, self.uv, self.s, None, self.c)

    def turned(self):
        """Same normals, other winding: after a mirror."""
        return Geo(self.v, [q[::-1] for q in self.f], [q[::-1] for q in self.uv], self.s, [None if q is None else q[::-1] for q in self.n], self.c)

    def flip(self):
        g = self.turned()
        g.n = [None if q is None else -q for q in g.n]
        return g

    def split(self):
        """Triangles only, so that a turned copy folds along the same lines."""
        f, uv, sh, n, c = [], [], [], [], []
        for q, t, i, m, k2 in zip(self.f, self.uv, self.s, self.n, self.c):
            for j in range(1, len(q) - 1):
                w = [0, j, j + 1]
                f.append(tuple(q[e] for e in w))
                uv.append(np.asarray(t)[w])
                sh.append(i)
                n.append(None if m is None else np.asarray(m)[w])
                c.append(k2)
        return Geo(self.v, f, uv, sh, n, c)

    def tint(self, r, g=None, b=None):
        q = (r, r if g is None else g, r if b is None else b)
        return Geo(self.v, self.f, self.uv, self.s, self.n, [tuple(x * y for x, y in zip(c, q)) for c in self.c])

    def pick(self, keep):
        """Only the faces whose number is in `keep`, and their vertices."""
        keep = list(keep)
        used = sorted({i for j in keep for i in self.f[j]})
        at = {q: i for i, q in enumerate(used)}
        return Geo(self.v[used], [tuple(at[i] for i in self.f[j]) for j in keep], [self.uv[j] for j in keep], [self.s[j] for j in keep], [self.n[j] for j in keep], [self.c[j] for j in keep])

    def tris(self):
        return sum(len(q) - 2 for q in self.f)


def unit(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)


def total(gs):
    gs = [g for g in gs if len(g.f)]
    if not gs:
        return Geo()
    off = np.cumsum([0] + [len(g.v) for g in gs])
    return Geo(np.vstack([g.v for g in gs]), [tuple(i + int(o) for i in q) for g, o in zip(gs, off) for q in g.f], *[[x for g in gs for x in getattr(g, a)] for a in ('uv', 's', 'n', 'c')])


def normals(g):
    n = np.zeros_like(g.v)
    for q in g.f:
        p = g.v[list(q)]
        c = np.zeros(3)
        for i in range(1, len(q) - 1):
            c += np.cross(p[i] - p[0], p[i + 1] - p[0])
        n[list(q)] += c
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


class Region:
    """A rectangle of a sheet in 0..1, v up, that stands for w by h metres."""

    def __init__(self, sheet, x0, y0, x1, y1, w, h):
        self.sheet, self.x0, self.y0, self.x1, self.y1, self.w, self.h = sheet, x0, y0, x1, y1, w, h

    def crop(self, a, b, w, h):
        x, y = (self.x1 - self.x0) / self.w, (self.y1 - self.y0) / self.h
        return Region(self.sheet, self.x0 + a * x, self.y0 + b * y, self.x0 + (a + w) * x, self.y0 + (b + h) * y, w, h)

    def uv(self, a, b):
        """Metres to texture places; the caller keeps them inside."""
        a, b = np.asarray(a, float) / self.w, np.asarray(b, float) / self.h
        return np.stack([self.x0 + a * (self.x1 - self.x0), self.y0 + b * (self.y1 - self.y0)], -1)


def grid(fn, nu, nv, reg, size, at=(0, 0), keep=None, normal=False):
    """Sheet from fn(u, v) -> (n, 3) over 0..1, on `size` metres of a region. `nu`, `nv`: how many steps, or the steps themselves. `normal`: shade as the exact shape."""
    us, vs = (np.linspace(0, 1, n + 1) if np.isscalar(n) else np.asarray(n, float) for n in (nu, nv))
    nu, nv = len(us) - 1, len(vs) - 1
    u, v = np.meshgrid(us, vs)
    p = np.asarray(fn(u.ravel(), v.ravel()), float)
    t = reg.uv(at[0] + u.ravel() * size[0], at[1] + v.ravel() * size[1])
    f = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i) for j in range(nv) for i in range(nu) if keep is None or keep(i, j)]
    n = None
    if normal:
        a, b, e = u.ravel(), v.ravel(), 1e-3
        du = fn(np.minimum(a + e, 1), b) - fn(np.maximum(a - e, 0), b)
        dv = fn(a, np.minimum(b + e, 1)) - fn(a, np.maximum(b - e, 0))
        n = unit(np.cross(du, dv))
    return Geo(p, f, [t[list(q)] for q in f], reg.sheet, n if n is None else [n[list(q)] for q in f])


def patch(reg, w, h, rng):
    """A random place for w by h metres inside a region."""
    return (rng.uniform(0, max(1e-6, reg.w - w)), rng.uniform(0, max(1e-6, reg.h - h)))


def box(size, reg, rng=None, chamfer=0.0, along_axis=0, foot=False):
    """Box around the origin (or standing on it), every side on its own patch; the grain runs along `along_axis`."""
    x, y, z = (q / 2 for q in size)
    rng = rng or rnd(1)
    c = min(chamfer, x * 0.9, y * 0.9, z * 0.9)
    out = []

    def side(o, a, b, la, lb):
        o, a, b = (np.array(q, float) for q in (o, a, b))
        if c:
            a, b = a * (la - c) / la, b * (lb - c) / lb
        p = [o - a - b, o + a - b, o + a + b, o - a + b]
        turn = np.argmax(np.abs(b)) == along_axis
        w, h = (2 * lb, 2 * la) if turn else (2 * la, 2 * lb)
        w, h = min(w, reg.w), min(h, reg.h)
        q = patch(reg, w, h, rng)
        uv = reg.uv([q[0], q[0] + w, q[0] + w, q[0]], [q[1], q[1], q[1] + h, q[1] + h])
        out.append(Geo(p, [(0, 1, 2, 3)], [np.roll(uv, 1, 0) if turn else uv], reg.sheet))
    for s in (1, -1):
        side((s * x, 0, 0), (0, s * y, 0), (0, 0, z), y, z)
        side((0, s * y, 0), (-s * x, 0, 0), (0, 0, z), x, z)
        side((0, 0, s * z), (s * x, 0, 0), (0, y, 0), x, y)
    if c:
        at = reg.uv([reg.w / 2] * 4, [reg.h / 2] * 4) + rng.uniform(-0.002, 0.002, (4, 2))
        for sx in (1, -1):
            for sy in (1, -1):
                for sz in (1, -1):
                    p = [(sx * x, sy * (y - c), sz * (z - c)), (sx * (x - c), sy * y, sz * (z - c)), (sx * (x - c), sy * (y - c), sz * z)]
                    out.append(Geo(p if sx * sy * sz > 0 else p[::-1], [(0, 1, 2)], [at[:3]], reg.sheet))
        for a in range(3):
            i, j = (a + 1) % 3, (a + 2) % 3
            H = (x, y, z)
            for si in (1, -1):
                for sj in (1, -1):
                    def pt(q, ci, cj):
                        o = [0, 0, 0]
                        o[a], o[i], o[j] = q * (H[a] - c), si * (H[i] - ci), sj * (H[j] - cj)
                        return o
                    p = [pt(-1, 0, c), pt(1, 0, c), pt(1, c, 0), pt(-1, c, 0)]
                    out.append(Geo(p[::-1] if si * sj > 0 else p, [(0, 1, 2, 3)], [reg.uv([0, min(reg.w, 2 * H[a]), min(reg.w, 2 * H[a]), 0], [0, 0, 0.02, 0.02]) + 0], reg.sheet))
    g = total(out)
    return g.at(T(0, 0, z)) if foot else g


def tube(path, radii, reg, n=8, cap=True, at=(0, 0), stretch=1.0):
    """Round bar along a path; u runs along it."""
    path = [Vector(p) for p in path]
    radii = [radii] * len(path) if np.isscalar(radii) else list(radii)
    v, uv, run, up = [], [], 0.0, None
    for i, p in enumerate(path):
        d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        if up is None:
            up = d.orthogonal().normalized()
        up = (up - d * up.dot(d)).normalized()
        w = d.cross(up)
        run += (p - path[i - 1]).length if i else 0
        for j in range(n + 1):
            a = j / n * TAU
            v.append(p + (up * math.cos(a) + w * math.sin(a)) * radii[i])
            uv.append((run * stretch, j / n * TAU * max(radii)))
    uv = np.array(uv)
    w = max(uv[:, 0].max(), 1e-6)
    uv[:, 0] *= min(1, (reg.w - at[0]) / w)
    uv[:, 1] *= min(1, (reg.h - at[1]) / max(uv[:, 1].max(), 1e-6))
    t = reg.uv(at[0] + uv[:, 0], at[1] + uv[:, 1])
    f = [(i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j) for i in range(len(path) - 1) for j in range(n)]
    g = Geo(v, f, [t[list(q)] for q in f], reg.sheet)
    if cap:
        for i, s in ((0, -1), (len(path) - 1, 1)):
            ring = [i * (n + 1) + j for j in range(n)]
            c = reg.uv([at[0] + radii[i] * (1 + math.cos(j / n * TAU)) for j in range(n)], [at[1] + radii[i] * (1 + math.sin(j / n * TAU)) for j in range(n)])
            g = g + Geo(g.v[ring], [tuple(range(n)) if s > 0 else tuple(range(n))[::-1]], [c if s > 0 else c[::-1]], reg.sheet)
    return weld(g)


def weld(g, d=1e-5):
    """Shares vertices that lie together so that shading runs across them."""
    key = np.round(g.v / d).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    f, uv, s, n, c = [], [], [], [], []
    for q, t, m, o, h in zip(g.f, g.uv, g.s, g.n, g.c):
        a = [int(inv[i]) for i in q]
        ok = [i for i in range(len(a)) if a[i] != a[i - 1]]
        if len({a[i] for i in ok}) > 2:
            f.append(tuple(a[i] for i in ok))
            uv.append(t[ok])
            s.append(m)
            n.append(None if o is None else o[ok])
            c.append(h)
    return Geo(g.v[first], f, uv, s, n, c)


def lathe(prof, reg, n=24, at=(0, 0), turns=1.0):
    """Turns [(height, radius), ...] about Z; u runs round it, v along the profile."""
    L = [0.0]
    for a, b in zip(prof, prof[1:]):
        L.append(L[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    r = max(q[1] for q in prof)
    w, h = min(reg.w - at[0], TAU * r / turns), min(reg.h - at[1], L[-1])
    v, t = [], []
    for (z, q), l in zip(prof, L):
        for j in range(n + 1):
            v.append((q * math.cos(j / n * TAU), q * math.sin(j / n * TAU), z))
            t.append((at[0] + abs((j / n * turns) % 2 - 1 if turns > 1 else j / n) * w, at[1] + l / L[-1] * h))
    t = reg.uv(np.array(t)[:, 0], np.array(t)[:, 1])
    f = [(i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j) for i in range(len(prof) - 1) for j in range(n)]
    return weld(Geo(v, f, [t[list(q)] for q in f], reg.sheet))


def chunk(size, reg, seed, cuts=5, rough=0.05):
    """A broken block: a box with corners knocked off and dented sides."""
    rng = rnd(seed)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    for _ in range(cuts):
        n = Vector(rng.normal(size=3)).normalized()
        r = sum(abs(n[i]) * size[i] / 2 for i in range(3))
        q = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=n * r * rng.uniform(0.62, 0.9), plane_no=n, clear_outer=True)
        bmesh.ops.holes_fill(bm, edges=[e for e in q['geom_cut'] if isinstance(e, bmesh.types.BMEdge)])
    for v in bm.verts:
        v.co += Vector(rng.uniform(-1, 1, 3)) * rough * min(size)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    g = from_bmesh(bm)
    bm.free()
    return planar(g, reg, rng)


def planar(g, reg, rng, only=None):
    """Projects every face straight onto a random patch of a region."""
    for i, q in enumerate(g.f):
        if only is not None and not only[i]:
            continue
        p = g.v[list(q)]
        n = np.cross(p[1] - p[0], p[2] - p[0])
        for j in range(3, len(q)):
            n = n + np.cross(p[j - 1] - p[0], p[j] - p[0])
        n = n / max(np.linalg.norm(n), 1e-9)
        a = np.cross((0, 0, 1), n) if abs(n[2]) < 0.9 else np.cross((0, 1, 0), n)
        a = a / np.linalg.norm(a)
        b = np.cross(n, a)
        t = np.stack([p @ a, p @ b], -1)
        t -= t.min(0)
        w, h = t.max(0)
        c = max(1, w / reg.w, h / reg.h)
        t /= c
        o = patch(reg, w / c, h / c, rng)
        g.uv[i] = reg.uv(t[:, 0] + o[0], t[:, 1] + o[1])
        g.s[i] = reg.sheet
    return g


def from_bmesh(bm):
    bm.verts.index_update()
    return Geo([v.co[:] for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces])


def from_object(ob, sheet=0):
    me = ob.data
    v = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', v)
    lay = me.uv_layers.active
    uv = np.zeros(len(me.loops) * 2)
    if lay:
        lay.data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    f = [tuple(p.vertices) for p in me.polygons]
    return Geo(v.reshape(-1, 3), f, [uv[p.loop_start:p.loop_start + p.loop_total] for p in me.polygons], sheet)


def to_object(g, name, mats=None, angle=40):
    me = bpy.data.meshes.new(name)
    me.from_pydata(g.v.tolist(), [], g.f)
    lay = me.uv_layers.new(name='UVMap')
    lay.data.foreach_set('uv', np.concatenate(g.uv).ravel() if g.uv else [])
    for m in mats or []:
        me.materials.append(m)
    if mats:
        me.polygons.foreach_set('material_index', np.array(g.s, np.int32))
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    me.update()
    me.set_sharp_from_angle(angle=math.radians(angle))
    if any(q is not None for q in g.n):
        n = np.empty(len(me.loops) * 3, np.float32)
        me.corner_normals.foreach_get('vector', n)
        n, i = n.reshape(-1, 3), 0
        for f, q in zip(g.f, g.n):
            if q is not None:
                n[i:i + len(f)] = q
            i += len(f)
        me.normals_split_custom_set(n.tolist())
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def rgb(h):
    """0xRRGGBB as seen on screen to linear."""
    c = [((h >> s) & 255) / 255 for s in (16, 8, 0)]
    return tuple(q / 12.92 if q <= 0.04045 else ((q + 0.055) / 1.055) ** 2.4 for q in c) + (1,)


class Net:
    """Small language for shader nodes. Values are sockets, numbers or colours."""

    def __init__(self, name):
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.t = self.mat.node_tree
        self.b = next(n for n in self.t.nodes if n.type == 'BSDF_PRINCIPLED')
        c = self.t.nodes.new('ShaderNodeTexCoord')
        self.p = c.outputs['Object']
        self.geo = self.t.nodes.new('ShaderNodeNewGeometry')

    def put(self, sock, v):
        if isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, sock)
        else:
            if sock.type == 'RGBA' and np.isscalar(v):
                v = (v, v, v, 1)
            sock.default_value = v

    def node(self, kind, out=0, **kw):
        n = self.t.nodes.new(kind)
        for a, v in kw.items():
            if a.startswith('i_'):
                self.put(n.inputs[int(a[2:]) if a[2:].isdigit() else a[2:].replace('_', ' ')], v)
            else:
                setattr(n, a, v)
        return n.outputs[out]

    def m(self, op, a, b=0.0, c=None):
        n = self.t.nodes.new('ShaderNodeMath')
        n.operation = op
        for i, v in enumerate((a, b, c)):
            if v is not None:
                self.put(n.inputs[i], v)
        return n.outputs[0]

    def mul(self, *a):
        r = a[0]
        for b in a[1:]:
            r = self.m('MULTIPLY', r, b)
        return r

    def add(self, a, b):
        return self.m('ADD', a, b)

    def inv(self, a):
        return self.m('SUBTRACT', 1.0, a)

    def step(self, x, lo, hi):
        return self.node('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP', i_0=x, i_1=lo, i_2=hi, i_3=0.0, i_4=1.0)

    def mix(self, a, b, f, mode='MIX'):
        n = self.t.nodes.new('ShaderNodeMix')
        n.data_type, n.blend_type = 'RGBA', mode
        self.put(n.inputs[0], f)
        self.put(n.inputs[6], a)
        self.put(n.inputs[7], b)
        return n.outputs[2]

    def blend(self, a, b, f):
        n = self.t.nodes.new('ShaderNodeMix')
        self.put(n.inputs[0], f)
        self.put(n.inputs[2], a)
        self.put(n.inputs[3], b)
        return n.outputs[0]

    def scaled(self, s, p=None, off=(0, 0, 0)):
        return self.node('ShaderNodeMapping', i_0=self.p if p is None else p, i_1=off, i_3=s if hasattr(s, '__len__') else (s, s, s))

    def xyz(self, p=None):
        n = self.t.nodes.new('ShaderNodeSeparateXYZ')
        self.put(n.inputs[0], self.p if p is None else p)
        return n.outputs

    def noise(self, scale, detail=5.0, rough=0.55, p=None, off=(0, 0, 0)):
        """About 0.2..0.8. `scale` in blobs a metre, a number or one per axis."""
        return self.node('ShaderNodeTexNoise', i_Vector=self.scaled(scale, p, off), i_Scale=1.0, i_Detail=detail, i_Roughness=rough)

    def cells(self, scale, out=0, feature='F1', p=None, random=1.0):
        return self.node('ShaderNodeTexVoronoi', out, feature=feature, i_Vector=self.scaled(scale, p), i_Scale=1.0, i_Randomness=random)

    def white(self, v):
        return self.node('ShaderNodeTexWhiteNoise', noise_dimensions='1D', i_W=v)

    def tex(self, name, kind='Diffuse', size=1.0, p=None, px=2048, turn=0):
        """A picture of the library laid on from three sides; `size` = metres one copy covers."""
        f = next(LIB.joinpath(name).glob(f'{kind}.*'))
        key = f'{name}_{kind}_{px}'
        im = bpy.data.images.get(key)
        if not im:
            im = bpy.data.images.load(str(f))
            im.name = key
            im.colorspace_settings.name = 'sRGB' if kind == 'Diffuse' else 'Non-Color'
            if im.size[0] > px:
                im.scale(px, px)
        n = self.t.nodes.new('ShaderNodeTexImage')
        n.image, n.projection, n.projection_blend = im, 'BOX', 0.3
        q = self.node('ShaderNodeMapping', i_0=self.p if p is None else p, i_2=(0, 0, math.radians(turn)), i_3=(1 / size,) * 3)
        self.t.links.new(q, n.inputs[0])
        return n.outputs[0]

    def decal(self, path, x, z, w, h, cx, cz, side):
        """Grey picture of w by h metres round (cx, cz); `side` -1 turns it for the back."""
        u = self.add(self.m('DIVIDE', self.mul(self.m('SUBTRACT', x, cx), side), w), 0.5)
        v = self.add(self.m('DIVIDE', self.m('SUBTRACT', z, cz), h), 0.5)
        n = self.t.nodes.new('ShaderNodeTexImage')
        n.image = bpy.data.images.load(str(path))
        n.image.colorspace_settings.name = 'Non-Color'
        n.extension = 'CLIP'
        self.t.links.new(self.node('ShaderNodeCombineXYZ', i_0=u, i_1=v), n.inputs[0])
        return n.outputs[0]

    def tone(self, c, sat=1.0, val=1.0, hue=0.5):
        return self.node('ShaderNodeHueSaturation', i_Hue=hue, i_Saturation=sat, i_Value=val, i_Color=c)

    def ao(self, dist=0.3, inside=False):
        return self.node('ShaderNodeAmbientOcclusion', 1, samples=12, inside=inside, only_local=True, i_Distance=dist)

    def edge(self, r=0.02, gain=6.0):
        """1 on convex and concave edges within about r metres."""
        bev = self.node('ShaderNodeBevel', samples=8, i_Radius=r)
        d = self.t.nodes.new('ShaderNodeVectorMath')
        d.operation = 'DOT_PRODUCT'
        self.put(d.inputs[0], bev)
        self.put(d.inputs[1], self.geo.outputs['Normal'])
        return self.m('MINIMUM', self.mul(self.inv(d.outputs['Value']), gain), 1.0)

    def up(self):
        return self.xyz(self.geo.outputs['Normal'])[2]

    def done(self, color, rough, metal=0.0, height=None, depth=0.004, bevel=0.0):
        """`height` 0..1 becomes relief of `depth` metres; `bevel` rounds edges in the normal picture."""
        self.put(self.b.inputs['Base Color'], color)
        self.put(self.b.inputs['Roughness'], self.node('ShaderNodeClamp', i_0=rough, i_1=0.05, i_2=1.0))
        self.put(self.b.inputs['Metallic'], metal)
        n = self.node('ShaderNodeBevel', samples=8, i_Radius=bevel) if bevel else None
        if height is not None:
            b = self.t.nodes.new('ShaderNodeBump')
            b.inputs['Strength'].default_value = 1.0
            b.inputs['Distance'].default_value = depth
            self.put(b.inputs['Height'], height)
            if n:
                self.t.links.new(n, b.inputs['Normal'])
            n = b.outputs[0]
        if n:
            self.t.links.new(n, self.b.inputs['Normal'])
        return self.mat


MUD = 0x5a4a35


def soiled(n, col, rough, dirt=0.6, mud=0.0, mud_h=0.35, dist=0.25, tone=MUD):
    """Dirt in corners, mud splashed up from the ground."""
    if dirt:
        d = n.mul(n.step(n.ao(dist), 0.95, 0.35), n.step(n.noise(5), 0.25, 0.6), dirt)
        col, rough = n.mix(col, rgb(tone), d), n.blend(rough, 0.95, d)
    if mud:
        z = n.add(n.xyz()[2], n.mul(n.m('SUBTRACT', n.noise(4), 0.5), mud_h))
        s = n.mul(n.step(z, mud_h, 0.0), mud)
        col, rough = n.mix(col, rgb(tone), s), n.blend(rough, 0.97, s)
    return col, rough


def paint(name, color, rust=0.35, wear=0.7, dirt=0.6, mud=0.0, mud_h=0.35, rough=0.62, metal_edge=True, fade=0.35, blotch=None, bevel=0.004, streak=0.4):
    """Old military paint on steel: faded, scratched on edges, rust that runs."""
    n = Net(name)
    c = n.mix(rgb(color), n.tone(rgb(color), 0.72, 1.35), n.mul(n.step(n.noise(1.7), 0.35, 0.7), fade))
    if blotch:
        for i, (h, share) in enumerate(blotch):
            c = n.mix(c, rgb(h), n.step(n.noise(1.5, 2, off=(i * 7.3, 3, 1)), 0.62 - share, 0.64 - share))
    c = n.mix(c, 0.0, n.mul(n.step(n.noise(42, 3), 0.5, 0.75), 0.18))
    r = n.blend(rough, min(1, rough + 0.2), n.noise(9))
    rusty = n.mix(rgb(0x6b3a20), rgb(0x3d2418), n.noise(22, 4))
    rusty = n.mix(rusty, n.tex('rusty_metal_02', size=0.7), 0.5)
    spots = n.mul(n.step(n.noise(7, 8, 0.68), 0.72 - rust * 0.32, 0.78 - rust * 0.26), 1.0)
    if streak:
        spots = n.m('MAXIMUM', spots, n.mul(n.step(n.noise((26, 26, 1.3), 4), 0.62, 0.8), n.step(n.noise(2.2), 0.45, 0.65), streak))
    c, r, m = n.mix(c, rusty, spots), n.blend(r, 0.9, spots), 0.0
    e = n.mul(n.edge(0.006), n.step(n.noise(16, 6, 0.7), 0.42, 0.6), wear)
    bare = n.mix(rgb(0x6f6a64), rusty, n.step(n.noise(30), 0.45, 0.6)) if metal_edge else rusty
    c, r = n.mix(c, bare, e), n.blend(r, 0.5, e)
    m = n.mul(e, 0.7)
    c, r = soiled(n, c, r, dirt, mud, mud_h, 0.12)
    h = n.add(n.mul(n.noise(60, 3), 0.15), n.mul(n.inv(spots), 0.5))
    return n.done(c, r, m, h, 0.0015, bevel)


def rust(name, dark=1.0, mud=0.0, bevel=0.004):
    n = Net(name)
    c = n.mix(n.tex('rusty_metal_02', size=0.8), rgb(0x55331f), 0.74)
    c = n.mix(c, rgb(0x2b2019), n.mul(n.step(n.noise(6, 6), 0.42, 0.7), 0.8))
    c = n.mix(c, rgb(0x7d4a29), n.mul(n.step(n.noise(13, 6), 0.55, 0.72), 0.5))
    c = n.tone(c, 0.95, dark)
    e = n.mul(n.edge(0.006), n.step(n.noise(14, 5), 0.45, 0.62))
    c = n.mix(c, rgb(0x7d736a), n.mul(e, 0.55))
    r = n.blend(0.86, 0.6, e)
    c, r = soiled(n, c, r, 0.55, mud, 0.3, 0.12)
    return n.done(c, r, n.mul(e, 0.6), n.noise(38, 6, 0.65), 0.0025, bevel)


def gunmetal(name):
    n = Net(name)
    c = n.mix(rgb(0x24262a), rgb(0x34363a), n.noise(8))
    e = n.mul(n.edge(0.004), n.step(n.noise(20, 5), 0.4, 0.6))
    c = n.mix(c, rgb(0x8d8f92), e)
    r = n.blend(0.42, 0.62, n.noise(15))
    c, r = soiled(n, c, r, 0.4, 0, 0.2, 0.08)
    return n.done(c, r, n.blend(0.65, 0.9, e), n.noise(70, 2), 0.0004, 0.003)


def concrete(name, boards=True, streaks=1.0, moss=0.5, dirt=0.6, top=2.6, chips=0.6, dark=1.0, mud=0.8, inside=False):
    """Cast concrete. `boards` leaves the marks of the formwork: planks 17 cm high, seams, grain; rain runs down from `top`."""
    n = Net(name)
    z = n.xyz()[2]
    a = n.tex('concrete_layers_02', size=2.6)
    c = n.tone(n.mix(a, rgb(0x8f8a7e), 0.45), 0.8, 1.02 * dark)
    h = n.mul(n.noise(24, 7, 0.65), 0.35)
    if boards:
        q = n.add(n.m('DIVIDE', z, 0.17), n.mul(n.noise((0.35, 0.35, 0.2), 2), 0.12))
        idx, fr = n.m('FLOOR', q), n.m('FRACT', q)
        rnd = n.white(idx)
        c = n.mix(c, n.tone(c, 0.9, 1.35), n.mul(n.step(rnd, 0.55, 1.0), 0.55))
        c = n.mix(c, n.tone(c, 1.1, 0.66), n.mul(n.step(rnd, 0.42, 0.0), 0.6))
        seam = n.m('MAXIMUM', n.step(fr, 0.055, 0.0), n.step(fr, 0.945, 1.0))
        broken = n.step(n.noise((5, 5, 9), 4), 0.38, 0.52)
        c = n.mix(c, n.tone(c, 1.0, 0.55), n.mul(seam, broken, 0.75))
        grain = n.noise((3, 3, 85), 5, 0.6)
        c = n.mix(c, n.tone(c, 1.0, 0.8), n.mul(n.step(grain, 0.5, 0.72), 0.5))
        h = n.add(n.add(n.mul(rnd, 0.9), n.mul(grain, 0.3)), n.add(h, n.mul(seam, broken, 0.7)))
    air = n.mul(n.step(n.cells(34), 0.24, 0.14), n.step(n.white(n.cells(34, 1)), 0.78, 0.8))
    c, h = n.mix(c, n.tone(c, 1.0, 0.45), n.mul(air, 0.8)), n.m('SUBTRACT', h, n.mul(air, 0.8))
    if chips:
        wob = n.node('ShaderNodeVectorMath', operation='ADD', i_0=n.p, i_1=n.node('ShaderNodeTexNoise', 1, i_Scale=9.0, i_Detail=4.0))
        cell = n.cells(1.7, p=wob)
        keep = n.step(n.white(n.cells(1.7, 1, p=wob)), 1 - chips * 0.5, 1 - chips * 0.5 + 0.02)
        pit, rim = n.mul(n.step(cell, 0.17, 0.1), keep), n.mul(n.step(cell, 0.3, 0.13), keep)
        raw = n.mix(n.tex('concrete_debris', size=1.2), rgb(0xb0a797), 0.55)
        c = n.mix(n.mix(c, n.tone(c, 0.8, 1.35), n.mul(rim, 0.45)), raw, pit)
        h = n.m('SUBTRACT', h, n.mul(pit, 4.0))
    e = n.mul(n.edge(0.035, 5), n.step(n.noise(7, 6, 0.65), 0.4, 0.55))
    c, h = n.mix(c, n.mix(n.tex('concrete_debris', size=1.2), rgb(0xaca392), 0.6), n.mul(e, 0.85)), n.m('SUBTRACT', h, n.mul(e, 1.6))
    r = n.blend(0.8, 0.95, n.noise(6))
    if streaks:
        run = n.step(n.noise((7, 7, 0.35), 5), 0.47, 0.68)
        high = n.step(z, top * 0.25, top * 1.02)
        s = n.mul(run, high, streaks)
        c, r = n.mix(c, n.mix(c, rgb(0x2b2a24), 0.72), n.mul(s, 0.8)), n.blend(r, 0.7, n.mul(s, 0.5))
        lime = n.mul(n.step(n.noise((11, 11, 0.5), 4, off=(4, 7, 0)), 0.6, 0.76), high, 0.35)
        c = n.mix(c, rgb(0xc6c0b0), lime)
    if moss:
        g = n.mul(n.step(n.noise(2.1, 8, 0.65), 0.5, 0.66), n.m('MAXIMUM', n.step(z, 0.9, 0.0), n.step(n.up(), 0.3, 0.9)), moss)
        c, r = n.mix(c, n.mix(rgb(0x4b5230), rgb(0x2f3520), n.noise(17)), n.mul(g, 0.85)), n.blend(r, 0.98, g)
    if inside:
        c = n.mix(c, rgb(0x14130f), 0.55)
    c, r = soiled(n, c, r, dirt, mud, 0.45, 0.4)
    return n.done(c, r, 0.0, h, 0.0065, 0.018)


def broken_concrete(name, dark=1.0):
    """The rough inside of a block: grey paste full of pebbles."""
    n = Net(name)
    c = n.tone(n.mix(n.tex('concrete_debris', size=1.3), rgb(0xa39a8b), 0.6), 0.75, dark)
    d, col = n.cells(26), n.white(n.cells(26, 1))
    stone = n.mul(n.step(d, 0.42, 0.3), n.step(col, 0.45, 0.47))
    c = n.mix(c, n.mix(rgb(0x6f675c), rgb(0xb7a78f), col), n.mul(stone, 0.8))
    c = n.mix(c, 0.0, n.mul(n.step(n.noise(4, 6), 0.5, 0.75), 0.35))
    c = n.mix(c, rgb(0x7a5136), n.mul(n.step(n.noise(3.1, 5, off=(3, 3, 3)), 0.68, 0.78), 0.5))
    return n.done(c, 0.95, 0.0, n.add(n.mul(stone, 0.8), n.mul(n.noise(11, 8, 0.7), 1.6)), 0.02)


class Stock:
    """Sheets shared by several kinds: regions baked from sample surfaces, and single parts with their own place."""

    def __init__(self, names, size=1024):
        k.reset()
        self.names, self.size = names, size
        self.reg, self.parts, self.jobs = {}, {}, []
        self.free = [None] * len(names)
        self.quick = '--quick' in sys.argv

    def region(self, key, px, metres, mat, sheet=0, wrap=False, fn=None, high=None, cage=0.03, detail=(8, 8)):
        """Rectangle (x, y, w, h) in pixels from the top left. `wrap`: seamless from left to right. `fn(u, v)`: the surface it lies on, `high`: objects whose look is baked onto it."""
        x, y, w, h = px
        n, m = self.size, 1.5
        reg = Region(sheet, (x + m) / n, 1 - (y + h - m) / n, (x + w - m) / n, 1 - (y + m) / n, *metres)
        W, H = metres
        if wrap:
            r = W / TAU
            g = weld(grid(lambda u, v: np.stack([r * np.cos(u * TAU), r * np.sin(u * TAU), v * H], -1), 64, 8, reg, metres))
        elif fn:
            g = grid(fn, *detail, reg, metres, normal=True)
        else:
            g = grid(lambda u, v: np.stack([(u - 0.5) * W, 0 * u, v * H], -1), *detail, reg, metres)
        self.jobs.append(dict(g=g, mat=mat, sheet=sheet, high=high, cage=cage))
        self.reg[key] = reg
        return reg

    def rest(self, sheet, px):
        """Where the single parts of a sheet are packed: (x, y, w, h) in pixels from the top left."""
        self.free[sheet] = px

    def part(self, key, geo, mat, sheet=0, high=None, cage=0.02, density=1.0, steps=(0.35, 0.1), angle=40, seams=66):
        """One shape with its own place in the picture. `steps`: share of its triangles in the middle and far step, or finished shapes made by `fn(geo)`."""
        self.parts[key] = dict(ob=to_object(geo, key, angle=angle), mat=mat, sheet=sheet, high=high, cage=cage, density=density, steps=steps, angle=angle, seams=seams)

    def _pack(self, sheet):
        ps = [p for p in self.parts.values() if p['sheet'] == sheet]
        if not ps:
            return
        x, y, w, h = self.free[sheet] or (0, 0, self.size, self.size)
        obs = [p['ob'] for p in ps]
        for p in ps:
            k.unwrap(p['ob'], 0.0, p['seams'])

        def edit(*ops):
            k.only(*obs)
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.uv.select_all(action='SELECT')
            for op in ops:
                op()
            bpy.ops.object.mode_set(mode='OBJECT')

        def move(fn):
            for p in ps:
                lay = p['ob'].data.uv_layers.active.data
                a = np.empty(len(lay) * 2)
                lay.foreach_get('uv', a)
                lay.foreach_set('uv', fn(a.reshape(-1, 2), p).ravel())
        n, q = self.size, max(w, h)
        edit(bpy.ops.uv.average_islands_scale)
        move(lambda a, p: a * p['density'])
        edit(lambda: bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=4 / q, shape_method='CONCAVE') if w == h else None)
        if w != h:
            self._shelves(ps, w, h)
        move(lambda a, p: a * ((q / n, q / n) if w == h else (1 / n, 1 / n)) + (x / n, 1 - (y + h) / n))

    def _shelves(self, ps, w, h, gap=4):
        """Packs islands into a rectangle of w by h pixels, largest first, at one scale."""
        isles = []
        for p in ps:
            me = p['ob'].data
            lay = me.uv_layers.active.data
            a = np.empty(len(lay) * 2)
            lay.foreach_get('uv', a)
            a = a.reshape(-1, 2)
            root = list(range(len(me.polygons)))

            def find(i):
                while root[i] != i:
                    root[i] = root[root[i]]
                    i = root[i]
                return i
            at = {}
            for f in me.polygons:
                for li in f.loop_indices:
                    key = (me.loops[li].vertex_index, *np.round(a[li], 5))
                    if key in at:
                        root[find(f.index)] = find(at[key])
                    at[key] = f.index
            groups = {}
            for f in me.polygons:
                groups.setdefault(find(f.index), []).extend(f.loop_indices)
            for ls in groups.values():
                q = a[ls]
                best = min((math.radians(d) for d in range(0, 90, 3)), key=lambda t: np.prod(np.ptp(q @ np.array([[math.cos(t), -math.sin(t)], [math.sin(t), math.cos(t)]]), axis=0)))
                q = q @ np.array([[math.cos(best), -math.sin(best)], [math.sin(best), math.cos(best)]])
                if np.ptp(q[:, 1]) > np.ptp(q[:, 0]):
                    q = q @ np.array([[0, 1], [-1, 0]])
                isles.append([lay, ls, q - q.min(0)])
        isles.sort(key=lambda i: -np.ptp(i[2][:, 1]))

        def lay_out(s):
            x, y, row, out = gap, gap, 0, []
            for _, _, q in isles:
                a, b = q.max(0) * s
                if x + a + gap > w:
                    x, y, row = gap, y + row + gap, 0
                if x + a + gap > w or y + b + gap > h:
                    return None
                out.append((x, y))
                x, row = x + a + gap, max(row, b)
            return out
        lo, hi = 1e-3, 1e5
        for _ in range(60):
            mid = math.sqrt(lo * hi)
            lo, hi = (mid, hi) if lay_out(mid) else (lo, mid)
        for (lay, ls, q), o in zip(isles, lay_out(lo)):
            for li, t in zip(ls, q * lo + o):
                lay[li].uv = t

    def bake(self):
        """Fills the sheets. `--reuse` takes the last bake, for work on shapes alone."""
        n = 512 if self.quick else self.size
        s = k.cycles(8)
        s.render.bake.margin = 0
        for sheet in range(len(self.names)):
            self._pack(sheet)
        maps = [{q: self._image(f'{name}_{q}', n, q == 'color') for q in MAPS + ('mask',)} for name in self.names]
        cache = Path(tempfile.gettempdir()) / 'dp_military' / f'{self.names[0]}_{n}.npz'
        if '--reuse' in sys.argv:
            data = np.load(cache)
            for i, m in enumerate(maps):
                for q in MAPS:
                    m[q].pixels.foreach_set(data[f'{i}{q}'].astype(np.float32).ravel() / 255)
                    m[q].update()
            return self._ready(maps)
        jobs = [dict(j, ob=to_object(j['g'], f'reg{i}')) for i, j in enumerate(self.jobs)]
        jobs += [dict(ob=k.copy(p['ob'], f'bake_{key}'), mat=p['mat'], sheet=p['sheet'], high=p['high'], cage=p['cage']) for key, p in self.parts.items()]
        for i, j in enumerate(jobs):
            for o in (j['ob'], j['high']):
                if o:
                    o.location.x = (i + 1) * 25.0
        for sheet in range(len(self.names)):
            for direct in (True, False):
                todo = [j for j in jobs if j['sheet'] == sheet and (j['high'] is None) == direct]
                if todo:
                    self._run(todo, maps[sheet], direct)
        for j in jobs:
            for o in (j['ob'], j['high']):
                if o:
                    bpy.data.objects.remove(o)
        for m in maps:
            mask = k._pixels(m['mask'])[..., 0] > 0.5
            for q in MAPS:
                a = k._pixels(m[q])
                a[..., :3] = spread(a[..., :3], mask)
                m[q].pixels.foreach_set(a.ravel())
                m[q].update()
        cache.parent.mkdir(exist_ok=True)
        np.savez(cache, **{f'{i}{q}': (k._pixels(m[q]) * 255 + 0.5).astype(np.uint8) for i, m in enumerate(maps) for q in MAPS})
        self._ready(maps)

    def _ready(self, maps):
        self.maps = maps
        self.mats = [self._final(name, m) for name, m in zip(self.names, maps)]
        for key, p in self.parts.items():
            p['geo'] = self._steps(key, p)
        say('baked')

    def _image(self, name, n, color):
        im = bpy.data.images.new(name, n, n, alpha=False)
        im.colorspace_settings.name = 'sRGB' if color else 'Non-Color'
        im.generated_color = (0, 0, 0, 1)
        return im

    def _run(self, todo, maps, direct):
        s = bpy.context.scene
        obs = [j['ob'] for j in todo]
        for j in todo:
            j['ob'].data.materials.clear()
            for m in [j['mat']] if direct else [self._blank()]:
                j['ob'].data.materials.append(m)
            if not direct and j['mat'] is not None:
                j['high'].data.materials.clear()
                j['high'].data.materials.append(j['mat'])
        mats = {m for j in todo for m in (j['ob'] if direct else j['high']).data.materials if m}
        nodes = []
        for m in {m for o in obs for m in o.data.materials}:
            t = m.node_tree.nodes.new('ShaderNodeTexImage')
            for q in m.node_tree.nodes:
                q.select = False
            t.select = True
            m.node_tree.nodes.active = t
            nodes.append((m, t))

        def run(kind, im, samples):
            for _, t in nodes:
                t.image = im
            s.cycles.samples = samples
            if direct:
                k.only(*obs)
                bpy.ops.object.bake(type=kind, use_clear=False)
            else:
                for j in todo:
                    k.only(j['ob'], j['high'])
                    bpy.ops.object.bake(type=kind, use_clear=False, use_selected_to_active=True, cage_extrusion=j['cage'], max_ray_distance=0)

        def glow(socket, im, samples):
            undo = [k._emit(m, socket) for m in mats]
            run('EMIT', im, samples)
            for u in undo:
                u()
        few = 4 if self.quick else 16
        glow('Base Color', maps['color'], few)
        glow('Roughness', maps['rough'], few // 2)
        glow('Metallic', maps['metal'], few // 2)
        run('NORMAL', maps['normal'], few)
        s.world = s.world or bpy.data.worlds.new('w')
        s.world.light_settings.distance = 0.3
        run('AO', maps['occ'], few * 4)
        white = []
        for m in mats:
            t = m.node_tree
            e = t.nodes.new('ShaderNodeEmission')
            o = next(q for q in t.nodes if q.type == 'OUTPUT_MATERIAL')
            was = o.inputs[0].links[0].from_socket
            t.links.new(e.outputs[0], o.inputs[0])
            white.append((t, e, o, was))
        run('EMIT', maps['mask'], 1)
        for t, e, o, was in white:
            t.links.new(was, o.inputs[0])
            t.nodes.remove(e)
        for m, t in nodes:
            m.node_tree.nodes.remove(t)
        say('sheet', maps['color'].name, 'direct' if direct else 'from high', len(todo), 'surfaces')

    def _blank(self):
        m = bpy.data.materials.new('blank')
        m.use_nodes = True
        return m

    def _final(self, name, maps):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        t = m.node_tree
        b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')

        def tex(im):
            n = t.nodes.new('ShaderNodeTexImage')
            n.image = im
            return n.outputs[0]
        ca = t.nodes.new('ShaderNodeVertexColor')
        ca.layer_name = 'Col'
        mix = t.nodes.new('ShaderNodeMix')
        mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
        mix.inputs[0].default_value = 1
        t.links.new(tex(maps['color']), mix.inputs[6])
        t.links.new(ca.outputs[0], mix.inputs[7])
        t.links.new(mix.outputs[2], b.inputs['Base Color'])
        t.links.new(tex(maps['rough']), b.inputs['Roughness'])
        t.links.new(tex(maps['metal']), b.inputs['Metallic'])
        nm = t.nodes.new('ShaderNodeNormalMap')
        t.links.new(tex(maps['normal']), nm.inputs['Color'])
        t.links.new(nm.outputs[0], b.inputs['Normal'])
        return m

    def _steps(self, key, p):
        out = [from_object(p['ob'], p['sheet'])]
        for r in p['steps']:
            if callable(r):
                out.append(r(out[0]))
                continue
            o = k.copy(p['ob'], f'{key}_s')
            if r < 1:
                k.modifier(o, 'DECIMATE', ratio=max(r, 4 / k.tris(o)))
            out.append(from_object(o, p['sheet']))
            bpy.data.objects.remove(o)
        return out

    def use(self, key, lod=0):
        return self.parts[key]['geo'][lod]

    def save(self):
        for name, m in zip(self.names, self.maps):
            k.sheets(name, **{q: m[q] for q in MAPS})


MAPS = ('color', 'normal', 'rough', 'metal', 'occ')
CAPS = {'small': (800, 200, 40), 'row': (400, 120, 24), 'machine': (5000, 1200, 200)}


class Kind:
    """The looks of one kind, put together from the stock."""

    def __init__(self, stock, name, size='small'):
        self.stock, self.name, self.caps = stock, name, CAPS[size]
        self.models = {}

    def variant(self, name, make, angle=40, ground=True, reach=0.7, floor=0.45):
        """`make(lod)` returns the Geo of one step."""
        obs = []
        for lod in range(3):
            g = make(lod)
            ob = to_object(g, f'{self.name}_{name}_{lod}', self.stock.mats, angle)
            shade(ob, g.c, ground, reach, floor)
            if k.tris(ob) > self.caps[lod]:
                was = k.tris(ob)
                k.modifier(ob, 'DECIMATE', ratio=self.caps[lod] / was * 0.99)
                say(f'  {name}_lod{lod}: {was} cut to {k.tris(ob)}')
            used = sorted({p.material_index for p in ob.data.polygons})
            idx = np.array([used.index(p.material_index) for p in ob.data.polygons], np.int32)
            ob.data.materials.clear()
            for i in used:
                ob.data.materials.append(self.stock.mats[i])
            ob.data.polygons.foreach_set('material_index', idx)
            obs.append(ob)
        self.models[name] = tuple(obs)
        v = np.concatenate([[c.co[:] for c in o.data.vertices] for o in obs])
        say(self.name, name, 'tris', [k.tris(o) for o in obs], 'box', np.round(v.min(0), 2), np.round(v.max(0), 2))

    def save(self, end, mid, far, **row):
        """`mid` and `far` by eye: the measured ones count ropes and posts that nobody sees from there."""
        text = io.StringIO()
        with contextlib.redirect_stdout(text):
            k.prop(self.name, self.models, end=end, sheets=1, **row)
        print(re.sub(r'mid: \d+, far: \d+', f'mid: {mid}, far: {far}', text.getvalue()), flush=True)

    def look(self, folder, turns=(30,), lift=12, lods=(0,), size=900, near=None):
        """Lit pictures of all looks side by side, whole and broken."""
        folder = Path(folder)
        folder.mkdir(parents=True, exist_ok=True)
        s = studio(size)
        names = list(self.models)
        for lod in lods:
            for turn in turns:
                files = []
                for name in names:
                    f = folder / f'_{self.name}_{name}.png'
                    snap(s, [self.models[name][lod]], f, turn, lift, near)
                    files.append(str(f))
                sheet = folder / f'{self.name}_lod{lod}_{turn}.png'
                k._run('python', '-c', "import sys;from PIL import Image;p=[Image.open(f) for f in sys.argv[2:]];c=min(len(p),max(2,round(len(p)**.5)));w,h=p[0].size;o=Image.new('RGB',(w*c,h*-(-len(p)//c)));[o.paste(q,(i%c*w,i//c*h)) for i,q in enumerate(p)];o.save(sys.argv[1])", sheet, *files)
                for f in files:
                    Path(f).unlink()
                say('look', sheet)


def studio(size):
    s = k.cycles(40)
    s.cycles.use_denoising = True
    s.view_settings.view_transform = 'AgX'
    s.render.film_transparent = False
    s.render.resolution_x, s.render.resolution_y = size, round(size * 0.66)
    if 'cam' in bpy.data.objects:
        return s
    s.world = s.world or bpy.data.worlds.new('w')
    s.world.use_nodes = True
    s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.45, 0.56, 0.72, 1)
    s.world.node_tree.nodes['Background'].inputs[1].default_value = 0.9
    fl = bpy.data.materials.new('floor')
    fl.use_nodes = True
    fb = next(n for n in fl.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    fb.inputs['Base Color'].default_value, fb.inputs['Roughness'].default_value = rgb(0x6a6a4a), 1
    bpy.ops.mesh.primitive_plane_add(size=400)
    floor = bpy.context.active_object
    floor.name = 'floor'
    floor.data.materials.append(fl)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.data.angle = 4.2, 0.01
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.lens = 50
    for o in (sun, cam):
        s.collection.objects.link(o)
    s.camera = cam
    return s


def snap(s, obs, path, turn, lift, near=None):
    cam, sun = bpy.data.objects['cam'], bpy.data.objects['sun']
    for o in bpy.data.objects:
        if o.type == 'MESH':
            o.hide_render = o not in obs and o.name != 'floor'
    v = np.concatenate([[(o.matrix_world @ c.co)[:] for c in o.data.vertices] for o in obs])
    lo, hi = v.min(0), v.max(0)
    mid, r = (lo + hi) / 2, float(np.linalg.norm(hi - lo)) / 2
    a, e = math.radians(turn), math.radians(lift)
    d = near or r / math.sin(cam.data.angle / 2) * 0.86
    cam.location = (mid[0] + d * math.sin(a) * math.cos(e), mid[1] - d * math.cos(a) * math.cos(e), mid[2] + d * math.sin(e))
    cam.rotation_euler = (math.pi / 2 - e, 0, a)
    sun.rotation_euler = (math.radians(50), 0, a + math.radians(-55))
    s.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def spread(a, mask):
    """Fills the unused parts of a picture from their surroundings, so that small copies of it stay clean."""
    levels, w = [], mask[..., None].astype(np.float32)
    c = a * w
    while c.shape[0] > 1:
        levels.append((c, w))
        c, w = (sum(q[i::2, j::2] for i in (0, 1) for j in (0, 1)) for q in (c, w))
        f = np.minimum(1, 1 / np.maximum(w, 1e-9)) * (w > 0)
        c, w = c * f, np.minimum(w, 1)
    c = c / np.maximum(w, 1e-9)
    for lc, lw in reversed(levels):
        up = c.repeat(2, 0).repeat(2, 1)
        c = lc + up * (1 - lw)
    return c


def fold(x, span):
    """Runs back and forth inside 0..span."""
    q = np.mod(x, 2 * span)
    return np.where(q > span, 2 * span - q, q)


def shade(ob, tint, ground=True, reach=0.7, floor=0.45, rays=28):
    """Tint per face times the occlusion between the pieces of the finished thing."""
    me = ob.data
    tree = BVHTree.FromPolygons([v.co[:] for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
    rng = rnd(7)
    a = rng.uniform(0, TAU, rays)
    z = np.sqrt((np.arange(rays) + 0.5) / rays)
    dirs = [Vector((math.cos(q) * math.sqrt(1 - h * h), math.sin(q) * math.sqrt(1 - h * h), h)) for q, h in zip(a, z)]
    seen, out = {}, np.ones((len(me.loops), 4), np.float32)
    for p, c in zip(me.polygons, tint):
        mid = p.center
        for li in p.loop_indices:
            vi, n = me.loops[li].vertex_index, me.corner_normals[li].vector
            key = (vi, *(round(q, 1) for q in n))
            if key not in seen:
                co = me.vertices[vi].co
                o = co + (mid - co) * 0.12 + n * 0.012
                turn, s = n.to_track_quat('Z', 'X'), 0.0
                for d in dirs:
                    w = turn @ d
                    hit = tree.ray_cast(o, w, reach)[3]
                    h = hit if hit is not None else reach
                    if ground and w.z < -0.02 and o.z > 0:
                        h = min(h, -o.z / w.z)
                    s += min(1.0, h / reach)
                seen[key] = floor + (1 - floor) * (s / rays) ** 0.8
            out[li, :3] = [min(1.0, seen[key] * q) for q in c]
    ca = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
    ca.data.foreach_set('color', out.ravel())
    me.color_attributes.active_color = ca
