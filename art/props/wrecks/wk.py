"""Wreck kit: geometry as numpy arrays, armour plates that tear and bend, one burnt material, one atlas per wreck. Frame: X forward, Z up, metres."""
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, geometry
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2] / 'tools' / 'blender'))
import dpkit as k  # noqa: E402

SRC, WALLS = HERE / '_src', HERE.parents[2] / 'public' / 'assets' / 'buildings'
TAU = math.tau


class Q:
    """Every wreck is built twice from one description: fine, to bake from, and `low`, which ships."""
    low = False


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
        w = np.prod(np.where(o, f, 1 - f), axis=-1)
        out = out + w * _hash(i + o, seed)
    return out * 2 - 1


def fbm(p, size=1.0, seed=0, octaves=3):
    return sum(noise(p, size / 2 ** o, seed + o * 17) / 2 ** o for o in range(octaves)) / 1.75


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def rng(seed):
    return np.random.default_rng(seed)


def T(x=0, y=0, z=0):
    return Matrix.Translation((x, y, z))


def R(axis, deg):
    return Matrix.Rotation(math.radians(deg), 4, axis)


def S(x, y, z):
    return Matrix.Diagonal((x, y, z, 1))


def move(m, p):
    a = np.array(m)
    return np.asarray(p, float) @ a[:3, :3].T + a[:3, 3]


class Geo:
    """Vertices, faces, the soot every vertex starts with and `q`, the place it had when its piece was made: pictures stick to that."""

    def __init__(self, v=(), f=(), s=0.0, q=None):
        self.v = np.asarray(v, float).reshape(-1, 3)
        self.f = [tuple(int(i) for i in q) for q in f]
        self.s = np.full(len(self.v), s, float) if np.isscalar(s) else np.asarray(s, float)
        self.q = self.v.copy() if q is None else q

    def __add__(self, o):
        n = len(self.v)
        return Geo(np.vstack([self.v, o.v]), self.f + [tuple(i + n for i in q) for q in o.f], np.concatenate([self.s, o.s]), np.vstack([self.q, o.q]))

    def at(self, *ms):
        v = self.v
        for m in reversed(ms):
            v = move(m, v)
        flip = np.prod([np.linalg.det(np.array(m)[:3, :3]) for m in ms]) < 0
        return Geo(v, [q[::-1] for q in self.f] if flip else self.f, self.s, self.q)

    def map(self, fn):
        return Geo(fn(self.v.copy()), self.f, self.s, self.q)

    def soot(self, s):
        return Geo(self.v, self.f, np.maximum(self.s, s), self.q)


def total(gs):
    out = Geo()
    for g in gs:
        out = out + g
    return out


def box(x, y, z, sx, sy, sz, top=1.0, s=0.0):
    v = [(a * sx / 2 * (top if c > 0 else 1) + x, b * sy / 2 * (top if c > 0 else 1) + y, c * sz / 2 + z) for c in (-1, 1) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    return Geo(v, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], s)


def lathe(prof, n=24, s=0.0, wave=None):
    """Turns [(height, radius), ...] about Z. Radius 0 closes; a profile that ends where it began is a ring."""
    prof = list(prof)
    if Q.low and not wave:
        n = max(8, round(n * 0.22) * 2)
    loop = prof[0] == prof[-1]
    if loop:
        prof = prof[:-1]
    v, f, rows = [], [], []
    for h, r in prof:
        if r <= 1e-6:
            rows.append([len(v)] * n)
            v.append((0, 0, h))
        else:
            rows.append(list(range(len(v), len(v) + n)))
            for i in range(n):
                q = r * (wave(i) if wave else 1)
                v.append((q * math.cos(i / n * TAU), q * math.sin(i / n * TAU), h))
    pairs = list(zip(rows, rows[1:])) + ([(rows[-1], rows[0])] if loop else [])
    for a, b in pairs:
        for i in range(n):
            j = (i + 1) % n
            q = [a[i], a[j], b[j], b[i]]
            q = [x for m, x in enumerate(q) if x not in q[:m]]
            if len(q) > 2:
                f.append(q)
    return Geo(v, f, s)


def pipe(path, radii, n=10, bore=0.0, s=0.0, cap=True):
    path = [Vector(p) for p in path]
    radii = [radii] * len(path) if np.isscalar(radii) else list(radii)
    if Q.low:
        n = max(5, round(n * 0.55))
        if len(path) > 4:
            path, radii = path[:-1:2] + [path[-1]], radii[:-1:2] + [radii[-1]]
    v, f, up = [], [], None
    for i, p in enumerate(path):
        d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        if up is None:
            up = d.orthogonal().normalized()
        up = (up - d * up.dot(d)).normalized()
        side = d.cross(up)
        v += [tuple(p + (up * math.cos(a) + side * math.sin(a)) * radii[i]) for a in (j / n * TAU for j in range(n))]
    m = len(path)
    for i in range(m - 1):
        f += [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for j in range(n)]
    if cap:
        f.append(tuple(range(n))[::-1])
        last = tuple(range((m - 1) * n, m * n))
        if bore:
            c, d = path[-1], (path[-1] - path[-2]).normalized()
            b = len(v)
            end = np.array(v[(m - 1) * n:m * n])
            v += [tuple(q) for q in np.array(c) + (end - np.array(c)) * bore]
            v += [tuple(q) for q in np.array(c - d * radii[-1] * 2.5) + (end - np.array(c)) * bore]
            f += [(last[j], last[(j + 1) % n], b + (j + 1) % n, b + j) for j in range(n)]
            f += [(b + j, b + (j + 1) % n, b + n + (j + 1) % n, b + n + j) for j in range(n)]
            f.append(tuple(range(b + n, b + 2 * n)))
        else:
            f.append(last)
    return Geo(v, f, s)


def curve(pts, step=0.1):
    """Catmull-Rom through the points, evenly spaced."""
    p = [Vector(q) for q in pts]
    p = [p[0] * 2 - p[1]] + p + [p[-1] * 2 - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        for j in range(24):
            t = j / 24
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(p[-2])
    run = [0.0]
    for a, b in zip(out, out[1:]):
        run.append(run[-1] + (b - a).length)
    n = max(1, round(run[-1] / step))
    at = np.linspace(0, run[-1], n + 1)
    arr = np.array([q[:] for q in out])
    return [Vector([np.interp(x, run, arr[:, c]) for c in range(3)]) for x in at]


def loft(secs, ring=24, s=0.0, sq=0.5):
    """Skin through superelliptic sections along X: (x, z0, z1, half width at the foot, half width at the top)."""
    v, f, e = [], [], 1 - sq * 0.8
    if Q.low:
        ring = max(8, round(ring * 0.2) * 2)
    for x, z0, z1, w0, w1 in secs:
        for j in range(ring):
            a = j / ring * TAU
            c, q = math.cos(a), math.sin(a)
            h = (math.copysign(abs(q) ** e, q) + 1) / 2
            v.append((x, math.copysign(abs(c) ** e, c) * (w0 + (w1 - w0) * h), z0 + (z1 - z0) * h))
    m = len(secs)
    for i in range(m - 1):
        f += [(i * ring + j, i * ring + (j + 1) % ring, (i + 1) * ring + (j + 1) % ring, (i + 1) * ring + j) for j in range(ring)]
    f += [tuple(range(ring))[::-1], tuple(range((m - 1) * ring, m * ring))]
    return Geo(v, f, s)


def star(cx, cy, r, seed=0, n=16, ry=None, rough=0.32):
    """Ragged hole in plate coordinates."""
    g = rng(seed)
    out = []
    for i in range(n):
        a = (i + g.uniform(-0.3, 0.3)) / n * TAU
        q = 1 + rough * (g.uniform(-1, 1) if i % 2 else g.uniform(0, 1))
        out.append((cx + math.cos(a) * r * q, cy + math.sin(a) * (ry or r) * q))
    return out


def _inside(p, poly):
    x, y = p[:, 0], p[:, 1]
    hit = np.zeros(len(p), bool)
    a = np.asarray(poly, float)
    for (x0, y0), (x1, y1) in zip(a, np.roll(a, -1, 0)):
        cross = (y0 > y) != (y1 > y)
        with np.errstate(divide='ignore', invalid='ignore'):
            hit ^= cross & (x < (x1 - x0) * (y - y0) / (y1 - y0) + x0)
    return hit


def _edge(a, b, step, torn, g):
    a, b = np.array(a[:2], float), np.array(b[:2], float)
    l = np.linalg.norm(b - a)
    n = max(1, round(l / (min(step, 0.24 if Q.low else 0.09) if torn else step)))
    d = np.array([-(b - a)[1], (b - a)[0]]) / max(l, 1e-9)
    out = [a + (b - a) * i / n for i in range(n)]
    if torn:
        for i in range(1, n):
            out[i] = out[i] + d * torn * (g.uniform(-0.25, 1) if i % 2 else g.uniform(-0.1, 0.35))
    return out


def sheet(outline, t, holes=(), step=0.16, torn=None, seed=0):
    """Plate in its own plane: outline and holes in (u, v), front at w = 0, back at w = -t. `torn` = {edge index: depth of the rags}."""
    g = rng(seed + 5)
    torn = torn or {}
    if Q.low:
        step = step * 3.2
    loops = [[q for i, (a, b) in enumerate(zip(outline, outline[1:] + outline[:1])) for q in _edge(a, b, step, torn.get(i, 0), g)]]
    for h in holes:
        loops.append([q for a, b in zip(h, h[1:] + h[:1]) for q in _edge(a, b, step, 0, g)])
    pts, edges = [], []
    for lp in loops:
        b = len(pts)
        pts += [tuple(q) for q in lp]
        edges += [(b + i, b + (i + 1) % len(lp)) for i in range(len(lp))]
    rim = np.array(pts)
    lo, hi = rim.min(0), rim.max(0)
    nx, ny = max(1, int((hi[0] - lo[0]) / step)), max(1, int((hi[1] - lo[1]) / step))
    q = np.array([(lo[0] + (i + 0.5) * (hi[0] - lo[0]) / nx, lo[1] + (j + 0.5) * (hi[1] - lo[1]) / ny) for i in range(nx) for j in range(ny)])
    q = q + g.uniform(-0.12, 0.12, q.shape) * step
    keep = _inside(q, loops[0])
    for lp in loops[1:]:
        keep &= ~_inside(q, lp)
    keep &= np.min(np.linalg.norm(q[:, None] - rim[None], axis=2), axis=1) > step * 0.45
    pts += [tuple(p) for p in q[keep]]
    vs, _, fs, *_ = geometry.delaunay_2d_cdt([Vector(p) for p in pts], edges, [], 1, 1e-5)
    v2 = np.array([p[:] for p in vs])
    fs = np.array([f for f in fs if len(f) == 3])
    mid = v2[fs].mean(1)
    ok = _inside(mid, loops[0])
    for lp in loops[1:]:
        ok &= ~_inside(mid, lp)
    fs = fs[ok]
    a, b, c = v2[fs[:, 0]], v2[fs[:, 1]], v2[fs[:, 2]]
    turn = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
    fs[turn < 0] = fs[turn < 0][:, ::-1]
    n = len(v2)
    use = {}
    for tri in fs:
        for i in range(3):
            use[(tri[i], tri[(i + 1) % 3])] = 1
    side = [(i, i + n, j + n, j) for (i, j) in use if (j, i) not in use]
    v = np.vstack([np.c_[v2, np.zeros(n)], np.c_[v2, np.full(n, -t)]])
    f = [tuple(x) for x in fs] + [(c + n, b + n, a + n) for a, b, c in fs] + side
    return Geo(v, f, np.concatenate([np.zeros(n), np.full(n, 0.55)]))


def petals(cx, cy, r, t, seed=0, n=6, curl=(70, 150), length=0.9, ry=None, keep=0.75):
    """Steel peeled outward round a hole, in plate coordinates."""
    g, out = rng(seed + 3), Geo()
    for i in range(n):
        if g.uniform() > keep:
            continue
        a0 = (i + 0.08) / n * TAU
        a1 = (i + 0.92) / n * TAU
        A = np.array([cx + math.cos(a0) * r * 1.04, cy + math.sin(a0) * (ry or r) * 1.04, 0])
        B = np.array([cx + math.cos(a1) * r * 1.04, cy + math.sin(a1) * (ry or r) * 1.04, 0])
        m = (A + B) / 2
        d = np.array([cx, cy, 0]) - m
        l = np.linalg.norm(d)
        d /= l
        l *= length * g.uniform(0.6, 1.1)
        th = math.radians(g.uniform(20, 45))
        end = math.radians(g.uniform(*curl))
        rows, p, skew, gj = 2 if Q.low else 6, m.copy(), g.uniform(-0.25, 0.25), rng(seed * 31 + i)
        va, vb = [], []
        for j in range(rows + 1):
            q = j / rows
            w = (1 - q) ** 0.75 * (1 + 0.15 * gj.uniform(-1, 1)) if 0 < j < rows else (1.0 if j == 0 else 0.06)
            an = th + (end - th) * q
            dirv = d * math.cos(an) + np.array([0, 0, 1]) * math.sin(an)
            nor = -d * math.sin(an) + np.array([0, 0, 1]) * math.cos(an)
            if j:
                p = p + dirv * l / rows
            off = (B - A) * skew * q
            va += [p + off + (A - m) * w, p + off + (B - m) * w]
            vb += [p + off + (A - m) * w - nor * t * 0.7, p + off + (B - m) * w - nor * t * 0.7]
        v = np.array(va + vb)
        k2 = 2 * (rows + 1)
        f = []
        for j in range(rows):
            a, b, c, e = 2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2
            f += [(a, b, c, e), (e + k2, c + k2, b + k2, a + k2), (a, e, e + k2, a + k2), (b, b + k2, c + k2, c)]
        f += [(0, k2, k2 + 1, 1), (k2 - 2, k2 - 1, 2 * k2 - 1, 2 * k2 - 2)]
        out = out + Geo(v, f, 0.35)
    return out


def plane(o, u, v):
    """Frame with origin o, first axis towards u and the front (u x v) outward."""
    o, u, v = Vector(o), Vector(u), Vector(v)
    x = (u - o).normalized()
    z = x.cross(v - o).normalized()
    y = z.cross(x)
    m = Matrix((x, y, z)).transposed().to_4x4()
    m.translation = o
    return m


def plate(corners, t, holes=(), step=0.16, torn=None, seed=0, warp=None, burst=(), dent=0.008):
    """Armour plate through 3D corners, counterclockwise seen from outside. Holes, `burst` = [(u, v, r, {...})] and `warp(uvw)` in plate coordinates: metres from the first corner, u along the first edge."""
    m = plane(corners[0], corners[1], corners[-1] if len(corners) > 3 else corners[2])
    inv = np.array(m.inverted())
    flat = [tuple(q[:2]) for q in move(inv, np.array(corners, float))]
    holes = list(holes)
    extra = Geo()
    for i, (u, v, r, o) in enumerate(burst):
        holes.append(star(u, v, r, seed + i * 7 + 1, o.get('n', 14), o.get('ry'), o.get('rough', 0.3)))
        if o.get('petals', 5):
            extra = extra + petals(u, v, r, t, seed + i * 7, o.get('petals', 5), o.get('curl', (60, 140)), o.get('length', 0.8), o.get('ry'), o.get('keep', 0.8))
    g = sheet(flat, t, holes, step, torn, seed) + extra
    if dent and not Q.low:
        g = g.map(lambda p: p + np.c_[np.zeros((len(p), 2)), dent * fbm(np.c_[p[:, :2], np.full(len(p), seed * 3.7)], 0.7, seed)])
    if warp:
        g = g.map(warp)
    return g.at(m)


def bolts(pts, normal, r=0.014, h=0.012, n=6):
    z = Vector(normal).normalized()
    q = z.to_track_quat('Z', 'X').to_matrix().to_4x4()
    b = lathe([(-0.004, r), (h, r * 0.9), (h, 0)], n)
    return total([b.at(T(*p), q) for p in pts])


def row(a, b, n):
    a, b = np.array(a, float), np.array(b, float)
    return [tuple(a + (b - a) * (i + 0.5) / n) for i in range(n)]


def weld(path, r=0.014):
    p = curve(path, 0.025) if len(path) > 2 else [Vector(path[0]).lerp(Vector(path[1]), i / max(1, round((Vector(path[1]) - Vector(path[0])).length / 0.025))) for i in range(max(1, round((Vector(path[1]) - Vector(path[0])).length / 0.025)) + 1)]
    g = rng(len(p))
    return pipe(p, [r * g.uniform(0.7, 1.15) for _ in p], 6)


def chain(path, pitch, up=(0, 0, 1), jitter=2.0, seed=0, flip=False):
    """Matrices of track links along a path; X of a link along it, Z away from the ground."""
    g, p, out = rng(seed), curve(path, pitch), []
    for a, b in zip(p, p[1:]):
        x = (b - a).normalized()
        z = Vector(up(0.5 * (a + b)) if callable(up) else up)
        z = (z - x * z.dot(x)).normalized()
        m = Matrix((x, z.cross(x), z)).transposed().to_4x4()
        m.translation = (a + b) / 2
        out.append(m @ R('X', g.normal(0, jitter)) @ R('Z', g.normal(0, jitter * 0.6)) @ (R('X', 180) if flip else Matrix()))
    return out


def mesh(name, g, wound=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in g.v], [], g.f)
    a = me.attributes.new('s0', 'FLOAT', 'POINT')
    a.data.foreach_set('value', g.s.astype(np.float32))
    me.attributes.new('loc', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', g.q.astype(np.float32).ravel())
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5)
    if not wound:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def refine(ob, size):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    for _ in range(7):
        long = [e for e in bm.edges if e.calc_length() > size]
        if not long:
            break
        bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=True)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def coords(me):
    a = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', a)
    return a.reshape(-1, 3).astype(float)


class Part:
    """One piece of geometry and where it lies. The first place is the one that is baked; the others share its picture."""

    def __init__(self, name, geo, tris, at=None, high=None, dens=1.0, flat=3, low=None, soot=0.0, ash=0.0, faces=None, stride=(1, 1), mat=None, wound=False, under=None):
        """wound = every face already looks the right way, as open shells need. under = (name of the part that covers this one, function that keeps a mesh below another).
        tris = triangles of one piece in the three levels. faces = keep only the first n faces of `low` in level 1 and 2; stride = (level 1, level 2): only every n-th piece, stretched n times along its X. mat = name in the `mats` of the wreck."""
        self.name, self.geo, self.tris, self.extra, self.dens, self.flat, self.low = name, geo, tris, high, dens, flat, low
        self.at = [Matrix()] if at is None else at if isinstance(at, list) else [at]
        self.soot, self.ash, self.faces, self.stride, self.mat, self.wound, self.under = soot, ash, faces, stride, mat, wound, under

    def places(self, level):
        n = self.stride[level - 1] if level else 1
        return [m @ S(n, 1, 1) for m in self.at[n // 2::n]] if n > 1 else self.at


class Wreck:
    def __init__(self, name, parts, vents=(), ash=0.5, seed=0, ground=True, mats=None, cage=0.05):
        """vents = [(x, y, z, radius, height, strength)]: openings the fire came out of, in the frame of the finished wreck."""
        self.name, self.parts, self.vents, self.ashes, self.seed, self.ground, self.mats, self.cage = name, [p for p in parts if p.at], vents, ash, seed, ground, mats or {}, cage

    def soot_at(self, p):
        out = np.zeros(len(p))
        for x, y, z, r, h, w in self.vents:
            dz = p[:, 2] - z
            side = np.hypot(p[:, 0] - x, p[:, 1] - y)
            wide = r * 1.25 + 0.30 * np.maximum(dz, 0)
            up = np.exp(-(side / wide) ** 2) * np.clip(1.15 - dz / h, 0, 1) ** 0.7
            down = np.exp(-(side ** 2 + (dz * 1.3) ** 2) / (r * 1.35) ** 2)
            out = np.maximum(out, w * np.where(dz > 0, up, down))
        return out

    def highs(self):
        out, made = [], {}
        for i, p in enumerate(self.parts):
            ob = mesh(f'{p.name}_high', p.geo + p.extra if p.extra else p.geo, p.wound)
            refine(ob, 0.07 if p.dens > 0.3 else 0.12)
            me = ob.data
            me.transform(p.at[0])
            v = coords(me)
            n = np.empty(len(v) * 3, np.float32)
            me.vertices.foreach_get('normal', n)
            n = n.reshape(-1, 3)
            s0 = np.empty(len(v), np.float32)
            me.attributes['s0'].data.foreach_get('value', s0)
            soot = np.clip(np.maximum(np.maximum(s0, p.soot), self.soot_at(v)) + 0.05 + 0.07 * fbm(v, 1.8, self.seed + 3), 0, 1)
            up = np.clip(n[:, 2] * 1.4 - 0.2, 0, 1)
            heat = np.clip(self.soot_at(v) * 5, 0, 1) * np.clip(1 - soot * 1.6, 0, 1)
            ash = np.clip(self.ashes * up * (0.55 + 0.8 * fbm(v, 0.9, self.seed + 9)) + p.ash + 0.45 * heat, 0, 1)
            tone = 0.5 + 0.5 * fbm(v, 1.6, self.seed + 21)
            mask = np.c_[soot, ash, tone, np.ones(len(v))].astype(np.float32)
            me.attributes.new('mask', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', mask.ravel())
            me.attributes.new('p0', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', v.astype(np.float32).ravel())
            if p.mat not in made:
                made[p.mat] = self.mats[p.mat]() if p.mat else burnt()
            me.materials.append(made[p.mat])
            k.smooth(ob, 38)
            out.append(ob)
        return out

    def lows(self):
        out = []
        for p in self.parts:
            ob = mesh(p.name, p.low, p.wound)
            k.decimate(ob, p.tris[0], p.flat, 38)
            ob.data.transform(p.at[0])
            out.append(ob)
        cover(self.parts, out)
        return out


def triangles(ob):
    return np.array([p.vertices[:] for p in k.modifier(ob, 'TRIANGULATE').data.polygons])


def tuck_under(ob, outer, tuck):
    a, b = triangles(ob), triangles(outer)
    ob.data.vertices.foreach_set('co', tuck(coords(ob.data), a, coords(outer.data), b).astype(np.float32).ravel())
    ob.data.update()


def cover(parts, obs):
    """Thinning moves skin and lining differently: puts every lining back below the part that covers it."""
    for p, ob in zip(parts, obs):
        outer = p.under and ob and next(o for q, o in zip(parts, obs) if q.name == p.under[0])
        if outer:
            tuck_under(ob, outer, p.under[1])


def make(build):
    """The wreck with a fine and a low model for every part. A part that gives its own `low` keeps it."""
    Q.low = False
    w = build()
    Q.low = True
    plain = {p.name: p for p in build().parts}
    Q.low = False
    for p in w.parts:
        p.low = p.low or plain[p.name].geo
    return w


class Nodes:
    def __init__(self, name):
        self.m = bpy.data.materials.new(name)
        self.m.use_nodes = True
        self.t = self.m.node_tree
        self.t.nodes.clear()

    def n(self, kind, out=0, props=None, **ins):
        x = self.t.nodes.new('ShaderNode' + kind)
        for a, b in (props or {}).items():
            setattr(x, a, b)
        for a, b in ins.items():
            key = int(a[1:]) if a[0] == 'i' and a[1:].isdigit() else a.replace('_', ' ')
            self.put(x.inputs[key], b)
        return x.outputs[out]

    def put(self, sock, v):
        if isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, sock)
        else:
            sock.default_value = v

    def math(self, op, a, b=0.0, clamp=False):
        return self.n('Math', props={'operation': op, 'use_clamp': clamp}, i0=a, i1=b)

    def step(self, x, lo, hi, a=0.0, b=1.0):
        return self.n('MapRange', props={'interpolation_type': 'SMOOTHSTEP'}, Value=x, From_Min=lo, From_Max=hi, To_Min=a, To_Max=b)

    def mix(self, a, b, f, kind='MIX'):
        x = self.t.nodes.new('ShaderNodeMix')
        x.data_type, x.blend_type = 'RGBA', kind
        x.inputs[0].default_value = 1
        self.put(x.inputs[0], f)
        self.put(x.inputs[6], a)
        self.put(x.inputs[7], b)
        return x.outputs[2]

    def noise(self, vec, scale, rough=0.55):
        """Noise from a tiling picture, 0..1 with mean 0.5, `scale` lumps a metre. The noise node loses its fine octaves when it is baked."""
        m = self.n('Mapping', Vector=vec, Scale=(scale / 16,) * 3)
        x = self.t.nodes.new('ShaderNodeTexImage')
        x.image, x.projection, x.projection_blend = tile(rough), 'BOX', 0.3
        self.t.links.new(m, x.inputs[0])
        return self.n('SeparateColor', Color=x.outputs[0])

    def end(self, col, rough, metal, normal):
        bs = self.t.nodes.new('ShaderNodeBsdfPrincipled')
        for key, v in (('Base Color', col), ('Roughness', rough), ('Metallic', metal), ('Normal', normal)):
            self.put(bs.inputs[key], v)
        self.t.links.new(bs.outputs[0], self.t.nodes.new('ShaderNodeOutputMaterial').inputs[0])
        return self.m

    def sheet(self, im, vec, scale):
        """A tiling picture laid flat on the first two coordinates."""
        x = self.t.nodes.new('ShaderNodeTexImage')
        x.image = im
        self.t.links.new(self.n('Mapping', Vector=vec, Scale=scale), x.inputs[0])
        return x.outputs[0]

    def img(self, file, vec, scale, data=False):
        m = self.n('Mapping', Vector=vec, Scale=(scale, scale, scale))
        x = self.t.nodes.new('ShaderNodeTexImage')
        x.image, x.projection, x.projection_blend = k.image(file if isinstance(file, Path) else SRC / file, data), 'BOX', 0.25
        self.t.links.new(m, x.inputs[0])
        return x.outputs[0]


_tiles = {}


def fresh():
    k.reset()
    _tiles.clear()


def tile(rough, n=1024, cells=16):
    if rough not in _tiles:
        g, out, at = rng(int(rough * 1000)), np.zeros((n, n)), np.arange(n) / n
        for o in range(6):
            c = cells * 2 ** o
            grid, q = g.uniform(-1, 1, (c, c)), at * c
            i = q.astype(int)
            f = q - i
            f = f * f * (3 - 2 * f)
            j = (i + 1) % c
            rows = grid[i] * (1 - f[:, None]) + grid[j] * f[:, None]
            out += (rows[:, i] * (1 - f) + rows[:, j] * f) * rough ** o
        out = np.clip(0.5 + 0.12 * (out - out.mean()) / out.std(), 0, 1)
        _tiles[rough] = image(f'noise{rough}', np.dstack([out] * 3), True)
    return _tiles[rough]


def burnt(name='burnt', bright=1.0):
    """Steel after a fire: orange scale, black soot from the mask, white ash on what looks up, bare edges."""
    N = Nodes(name)
    p = N.n('Attribute', 1, {'attribute_name': 'p0'})
    mk = N.n('Attribute', 0, {'attribute_name': 'mask'})
    sep = N.t.nodes.new('ShaderNodeSeparateColor')
    N.t.links.new(mk, sep.inputs[0])
    soot0, ash0, tone = sep.outputs[0], sep.outputs[1], sep.outputs[2]
    fine, mid = N.noise(p, 14, 0.65), N.noise(p, 3.1, 0.6)
    a, b = N.img('Rust005_Color.jpg', p, 0.75), N.img('Rust008_Color.jpg', p, 0.6)
    c, d = N.img('Rust003_Color.jpg', p, 0.8), N.img('Rust004_Color.jpg', p, 0.9)
    lum = N.n('RGBToBW', Color=N.img('rusty_metal_04_diff.jpg', p, 0.7))
    rust = N.mix(a, b, N.step(N.math('ADD', tone, N.math('MULTIPLY', mid, 0.5)), 0.55, 0.95))
    rust = N.mix(rust, c, N.step(N.math('ADD', N.math('MULTIPLY', mid, 0.6), N.math('MULTIPLY', fine, 0.4)), 0.50, 0.62, 0, 0.6))
    rust = N.mix(rust, d, N.step(fine, 0.50, 0.68, 0, 0.45))
    rust = N.n('HueSaturation', Hue=0.503, Saturation=0.92, Value=2.1 * bright, Fac=1.0, Color=rust)
    flow = N.n('Mapping', Vector=p, Scale=(9.0, 9.0, 0.55))
    streak = N.noise(flow, 1.0, 0.62)
    rust = N.mix(rust, (0.075, 0.030, 0.014, 1), N.step(streak, 0.53, 0.68, 0, 0.7))
    rust = N.mix(rust, (0.50, 0.22, 0.085, 1), N.step(streak, 0.45, 0.33, 0, 0.5))
    xyz = N.t.nodes.new('ShaderNodeSeparateXYZ')
    N.t.links.new(p, xyz.inputs[0])
    earth = N.math('ADD', N.step(xyz.outputs[2], 1.15, 0.1, 0, 0.75), N.math('MULTIPLY', N.math('SUBTRACT', mid, 0.5), 0.9))
    rust = N.mix(rust, N.mix((0.060, 0.034, 0.021, 1), (0.105, 0.066, 0.042, 1), fine), N.math('MULTIPLY', N.step(earth, 0.1, 0.75), 0.75))
    ash = N.math('MULTIPLY', N.step(N.math('ADD', ash0, N.math('MULTIPLY', N.math('SUBTRACT', lum, 0.35), 0.9)), 0.36, 0.72), 0.85)
    col = N.mix(rust, N.mix((0.50, 0.44, 0.38, 1), (0.30, 0.26, 0.235, 1), fine), ash)
    lick = N.noise(N.n('Mapping', Vector=p, Scale=(5.5, 5.5, 1.1)), 1.0, 0.7)
    s = N.math('ADD', soot0, N.math('ADD', N.math('MULTIPLY', N.math('SUBTRACT', lick, 0.5), 0.55), N.math('MULTIPLY', N.math('SUBTRACT', fine, 0.5), 0.35)))
    s = N.step(s, 0.12, 0.56)
    black = N.mix((0.011, 0.0105, 0.010, 1), (0.040, 0.033, 0.029, 1), N.step(fine, 0.45, 0.68))
    col = N.mix(col, black, N.math('MULTIPLY', s, 0.96))
    bev = N.n('Bevel', props={'samples': 6}, Radius=0.014)
    geo = N.n('NewGeometry', 1)
    turn = N.n('VectorMath', 1, {'operation': 'DOT_PRODUCT'}, i0=bev, i1=geo)
    edge = N.math('MULTIPLY', N.step(turn, 0.985, 0.86), N.step(fine, 0.40, 0.56))
    col = N.mix(col, (0.36, 0.17, 0.085, 1), N.math('MULTIPLY', edge, 0.65))
    ao = N.n('AmbientOcclusion', 1, {'samples': 8}, Distance=0.14)
    col = N.mix(col, (0.018, 0.013, 0.010, 1), N.step(ao, 0.75, 0.25, 0, 0.75))
    ro = N.math('ADD', N.math('MULTIPLY', N.n('RGBToBW', Color=N.img('Rust005_Roughness.jpg', p, 0.75, True)), 0.35), 0.58)
    ro = N.math('SUBTRACT', ro, N.math('MULTIPLY', edge, 0.22))
    ro = N.math('ADD', ro, N.math('MULTIPLY', s, 0.12), True)
    h = N.math('ADD', N.math('MULTIPLY', N.n('RGBToBW', Color=N.img('Rust005_Displacement.jpg', p, 0.75, True)), 0.8), N.math('MULTIPLY', fine, 0.55))
    h = N.math('ADD', h, N.math('MULTIPLY', ash, 0.35))
    return N.end(col, ro, N.math('MULTIPLY', edge, 0.35), N.n('Bump', Strength=0.55, Distance=0.012, Height=h, Normal=bev))


def painted(colour, name='painted', wear=0.5, low=0.9, size=1.0):
    """Painted steel in the field: chips to primer and bare metal on edges, rust runs, dust above and mud below `low` metres."""
    N = Nodes(name)
    p = N.n('Attribute', 1, {'attribute_name': 'p0'})
    soot = N.n('SeparateColor', Color=N.n('Attribute', 0, {'attribute_name': 'mask'}))
    fine, mid, big = N.noise(p, 17, 0.7), N.noise(p, 3.1, 0.6), N.noise(p, 0.9, 0.6)
    lum = N.n('RGBToBW', Color=N.img('rusty_metal_04_diff.jpg', p, 0.7))
    base = N.mix((*colour, 1), (*(c * 1.45 + 0.02 for c in colour), 1), N.step(N.math('ADD', N.math('MULTIPLY', big, 0.6), N.math('MULTIPLY', mid, 0.4)), 0.42, 0.62, 0, 0.55))
    streak = N.noise(N.n('Mapping', Vector=p, Scale=(11.0, 11.0, 0.8)), 1.0, 0.62)
    base = N.mix(base, (*(c * 0.45 for c in colour), 1), N.step(streak, 0.53, 0.68, 0, 0.6))
    bev = N.n('Bevel', props={'samples': 6}, Radius=0.007 * size)
    turn = N.n('VectorMath', 1, {'operation': 'DOT_PRODUCT'}, i0=bev, i1=N.n('NewGeometry', 1))
    edge = N.step(turn, 0.99, 0.80)
    chip = N.math('ADD', N.math('MULTIPLY', edge, 0.17 + 0.12 * wear), N.math('ADD', N.math('MULTIPLY', N.math('SUBTRACT', fine, 0.5), 0.9), N.math('MULTIPLY', N.math('SUBTRACT', mid, 0.5), 0.7)))
    rust = N.mix((0.085, 0.034, 0.016, 1), (0.21, 0.092, 0.036, 1), lum)
    worn, bare = N.step(chip, 0.155 - 0.05 * wear, 0.20 - 0.05 * wear), N.step(chip, 0.25 - 0.05 * wear, 0.29 - 0.05 * wear)
    col = N.mix(base, rust, worn)
    col = N.mix(col, (0.20, 0.185, 0.165, 1), N.math('MULTIPLY', bare, edge))
    xyz = N.t.nodes.new('ShaderNodeSeparateXYZ')
    N.t.links.new(p, xyz.inputs[0])
    up = N.n('SeparateXYZ', 2, Vector=N.n('NewGeometry', 1))
    dust = N.math('ADD', N.math('MULTIPLY', N.step(up, 0.3, 0.95), 0.55), N.step(xyz.outputs[2], low, 0.0, 0, 0.75))
    dust = N.math('MULTIPLY', dust, N.step(N.math('ADD', N.math('MULTIPLY', mid, 0.6), N.math('MULTIPLY', fine, 0.4)), 0.40, 0.62))
    col = N.mix(col, N.mix((0.155, 0.118, 0.080, 1), (0.235, 0.190, 0.135, 1), fine), dust)
    ao = N.n('AmbientOcclusion', 1, {'samples': 8}, Distance=0.10)
    col = N.mix(col, (0.022, 0.018, 0.014, 1), N.step(ao, 0.75, 0.25, 0, 0.75))
    col = N.mix(col, (0.018, 0.016, 0.015, 1), N.math('MULTIPLY', N.step(N.math('ADD', soot, N.math('MULTIPLY', N.math('SUBTRACT', mid, 0.5), 0.5)), 0.35, 0.75), 0.9))
    ro = N.math('ADD', N.math('MULTIPLY', worn, 0.18), N.math('ADD', N.math('MULTIPLY', dust, 0.25), N.math('ADD', N.math('MULTIPLY', fine, 0.2), 0.50)), True)
    h = N.math('SUBTRACT', N.math('MULTIPLY', fine, 0.35), N.math('MULTIPLY', worn, 0.35))
    return N.end(col, ro, N.math('MULTIPLY', N.math('MULTIPLY', bare, edge), 0.7), N.n('Bump', Strength=0.35, Distance=0.006, Height=h, Normal=bev))


def atlas(lows, dens, margin=0.0018):
    """One UV atlas over several objects; `dens` scales each part, faces that look down get half."""
    for ob in lows:
        while ob.data.uv_layers:
            ob.data.uv_layers.remove(ob.data.uv_layers[0])
        ob.data.uv_layers.new(name='UVMap')
    k.only(*lows)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(48), island_margin=0.0, area_weight=0.3, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    for ob, d in zip(lows, dens):
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        uv, s0 = bm.loops.layers.uv.active, bm.verts.layers.float['s0']
        world = sum(f.calc_area() for f in bm.faces)
        flat = sum(abs(geometry.area_tri(*(Vector((*q[uv].uv, 0)) for q in t))) for t in bm.calc_loop_triangles())
        full = math.sqrt(world / max(flat, 1e-12))
        seen = set()
        for f0 in bm.faces:
            if f0.index in seen:
                continue
            seen.add(f0.index)
            stack, isle = [f0], []
            while stack:
                f = stack.pop()
                isle.append(f)
                for l in f.loops:
                    o = l.link_loop_radial_next
                    if o is l or o.face.index in seen:
                        continue
                    if (l[uv].uv - o.link_loop_next[uv].uv).length < 1e-5 and (l.link_loop_next[uv].uv - o[uv].uv).length < 1e-5:
                        seen.add(o.face.index)
                        stack.append(o.face)
            area = sum(f.calc_area() for f in isle)
            down = sum(f.calc_area() * max(0, -f.normal.z) for f in isle) / max(area, 1e-12)
            inner = sum(sum(v[s0] for v in f.verts) / len(f.verts) * f.calc_area() for f in isle) / max(area, 1e-12)
            q = full * d * (0.3 if down > 0.8 else 1) * (0.33 if inner > 0.5 else 1)
            for f in isle:
                for l in f.loops:
                    l[uv].uv = l[uv].uv * q
        bm.to_mesh(ob.data)
        bm.free()
    k.only(*lows)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=margin, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    used, m2, best = 0.0, 0.0, []
    for ob in lows:
        u = ob.data.uv_layers[0].uv
        ob.data.calc_loop_triangles()
        a = np.empty(len(u) * 2, np.float32)
        u.foreach_get('vector', a)
        a = a.reshape(-1, 2)
        for t in ob.data.loop_triangles:
            p, q, r = (a[i] for i in t.loops)
            t_uv = abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / 2
            used += t_uv
            m2 += t.area
            best.append((t.area, math.sqrt(t_uv * 1024 ** 2 / max(t.area, 1e-9))))
    print(f'[atlas] {used * 100:.0f} % used, {m2:.0f} m2, {math.sqrt(used * 1024 ** 2 / m2):.0f} texels/m on average, {sorted(b for _, b in sorted(best)[-60:])[45]:.0f} on the big outer plates')


def bake(ws, lows, highs, size=1024, ss=1):
    """[colour, normal, roughness, metal, occlusion] as float arrays, for the parts of all wrecks in a row. Parts are pulled apart first so that none shades or hides another; occlusion is baked in place, wreck by wreck."""
    cage = max(w.cage for w in ws)
    s = k.cycles(8)
    px = size * ss
    s.render.bake.margin = 6 * ss
    s.render.bake.margin_type = 'EXTEND'
    mat = bpy.data.materials.new('bake')
    mat.use_nodes = True
    node = mat.node_tree.nodes.new('ShaderNodeTexImage')
    mat.node_tree.nodes.active = node
    n = len(lows)
    side = math.ceil(math.sqrt(n))
    off = [Vector((i % side * 14.0, i // side * 14.0, 0)) for i in range(n)]
    for ob, hi, o in zip(lows, highs, off):
        ob.data.materials.clear()
        ob.data.materials.append(mat)
        ob.location = hi.location = o

    def run(kind, samples, high=True, **kw):
        im = bpy.data.images.new(kind, px, px, alpha=False, float_buffer=True)
        im.colorspace_settings.name = 'Non-Color'
        node.image = im
        s.cycles.samples = samples
        k.only(*(lows + (highs if high else [])))
        bpy.context.view_layer.objects.active = lows[0]
        bpy.ops.object.bake(type=kind, use_selected_to_active=high, cage_extrusion=cage if high else 0, max_ray_distance=cage * 2.4 if high else 0, **kw)
        a = k._pixels(im)[..., :3].copy()
        bpy.data.images.remove(im)
        if ss > 1:
            a = a.reshape(size, ss, size, ss, 3).mean((1, 3))
        return a
    one = k.join([k.copy(o, o.name + '_b') for o in lows], 'bake_low')
    one.visible_shadow = False
    for ob in lows:
        ob.hide_render = True
    keep, lows = lows, [one]
    out = {}
    for key, sock in (('col', 'Base Color'), ('rough', 'Roughness'), ('metal', 'Metallic')):
        mats = {m for o in highs for m in o.data.materials if m}
        undo = [k._emit(m, sock) for m in mats]
        out[key] = run('EMIT', 6)
        for u in undo:
            u()
    out['nor'] = run('NORMAL', 8)
    bpy.data.objects.remove(one)
    for ob in keep:
        ob.location = (0, 0, 0)
    for ob in highs:
        ob.location = (0, 0, 0)
        ob.hide_render = True
    s.world = s.world or bpy.data.worlds.new('w')
    s.world.light_settings.distance = 1.6
    out['ao'], at = np.zeros((size, size)), 0
    for w in ws:
        own = keep[at:at + len(w.parts)]
        at += len(w.parts)
        lows, extra = [k.join([k.copy(o, o.name + '_b') for o in own], 'ao_low')], []
        lows[0].hide_render = False
        for p, ob in zip(w.parts, own):
            back = p.at[0].inverted()
            for m in p.at[1:]:
                c = k.copy(ob, 'inst')
                c.hide_render = False
                c.data.transform(m @ back)
                extra.append(c)
        if w.ground:
            bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, -0.01))
            extra.append(bpy.context.object)
        out['ao'] = np.maximum(out['ao'], run('AO', 64, False)[..., 0])
        for o in extra + lows:
            bpy.data.objects.remove(o)
    for ob in keep:
        ob.hide_render = False
    out['rough'], out['metal'] = out['rough'][..., 0], out['metal'][..., 0]
    return out


def mend(maps, steps=24):
    """Gives texels whose ray found nothing the look of their neighbours."""
    a = np.dstack([maps['col'], maps['nor'], maps['rough'], maps['metal'], maps['ao']])
    ok = maps['nor'].sum(2) > 0.3
    a[..., 3:6][~ok] = (0.5, 0.5, 1)
    for _ in range(steps):
        if ok.all():
            break
        tot, n = np.zeros_like(a), np.zeros(ok.shape)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            q = np.roll(ok, (dy, dx), (0, 1))
            tot += np.roll(a, (dy, dx), (0, 1)) * q[..., None]
            n += q
        new = ~ok & (n > 0)
        a[new] = tot[new] / n[new][:, None]
        ok |= new
    return {'col': a[..., :3], 'nor': a[..., 3:6], 'rough': a[..., 6], 'metal': a[..., 7], 'ao': a[..., 8]}


def soften(a):
    """3x3 median-like clean-up of few-sample occlusion."""
    p = np.pad(a, 1, mode='edge')
    return np.median(np.stack([p[1 + i:p.shape[0] - 1 + i, 1 + j:p.shape[1] - 1 + j] for i in (-1, 0, 1) for j in (-1, 0, 1)]), axis=0)


def srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)


def image(name, rgb, data):
    h, w = rgb.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=False)
    im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
    im.pixels.foreach_set(np.dstack([rgb, np.ones((h, w))]).astype(np.float32).ravel())
    im.update()
    return im


def finish(ws, out, name, size=1024, ss=1):
    """Bakes the wrecks on one sheet, saves <out>/<name>.npz and returns <wreck>_lod0..2 of each."""
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    highs, lows = [o for w in ws for o in w.highs()], [o for w in ws for o in w.lows()]
    atlas(lows, [p.dens for w in ws for p in w.parts])
    maps = bake(ws, lows, highs, size, ss)
    for o in highs:
        bpy.data.objects.remove(o)
    maps = mend(maps)
    ao = soften(maps['ao'])
    col = maps['col'] * (0.55 + 0.45 * ao[..., None])
    np.savez_compressed(out / f'{name}.npz', col=srgb(col).astype(np.float16), nor=maps['nor'].astype(np.float16), rough=maps['rough'].astype(np.float16), metal=maps['metal'].astype(np.float16), ao=ao.astype(np.float16))
    mat = baked(out, name)
    levels, at = [], 0
    for w in ws:
        own = lows[at:at + len(w.parts)]
        at += len(w.parts)
        made = levels_of(w, own, mat, w.name)
        print('[parts]', w.name, [(p.name, k.tris(o) * len(p.at)) for p, o in zip(w.parts, own)])
        print('[levels]', [(o.name, k.tris(o)) for o in made])
        levels += made
    for o in lows:
        bpy.data.objects.remove(o)
    return levels


def baked(out, name):
    """Material with the sheets in <out>/<name>.npz."""
    d, mat = np.load(Path(out) / f'{name}.npz'), bpy.data.materials.new(name)
    f = lambda key: d[key].astype(np.float32)
    k.surface(mat, image('c', f('col'), False), image('n', f('nor'), True), image('o', np.dstack([f('ao'), f('rough'), f('metal')]), True))
    return mat


def levels_of(w, lows, mat, name):
    steps = [lows]
    for i in (1, 2):
        nxt = []
        for p, ob in zip(w.parts, steps[-1]):
            if ob is None:
                nxt.append(None)
                continue
            o = k.copy(ob, f'{p.name}_{i}')
            if p.faces:
                bm = bmesh.new()
                bm.from_mesh(o.data)
                bm.faces.ensure_lookup_table()
                bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index >= p.faces[i - 1]], context='FACES')
                bm.to_mesh(o.data)
                bm.free()
            elif p.tris[i] < k.tris(o):
                if p.tris[i] <= 0:
                    bpy.data.objects.remove(o)
                    o = None
                else:
                    k.modifier(o, 'DECIMATE', ratio=max(p.tris[i], 1) / k.tris(o))
                    k.smooth(o, 38 if i == 1 else 60)
            nxt.append(o)
        cover(w.parts, nxt)
        steps.append(nxt)
    made = []
    for i, obs in enumerate(steps):
        all_ = []
        for p, ob in zip(w.parts, obs):
            if ob is None:
                continue
            back = p.at[0].inverted()
            for m in p.places(i):
                c = k.copy(ob, 'c')
                c.data.transform(m @ back)
                c.data.attributes.new('lining', 'INT', 'FACE').data.foreach_set('value', np.full(len(c.data.polygons), bool(p.under), np.int32))
                all_.append(c)
        o = k.join(all_, f'{name}_lod{i}')
        for a in [a.name for a in o.data.attributes if a.name in ('s0', 'mask', 'p0', 'loc')]:
            o.data.attributes.remove(o.data.attributes[a])
        o.data.materials.clear()
        o.data.materials.append(mat)
        k.smooth(o, 38 if i < 2 else 60)
        made.append(o)
    for obs in steps[1:]:
        for o in obs:
            if o:
                bpy.data.objects.remove(o)
    return made


def look(path, obs, views=((35, 14), (150, 14), (-60, 30)), size=(900, 560), lens=50, samples=32, fit=1.0, ground=(0.30, 0.27, 0.20), far=None):
    """Renders the objects on open ground from several sides into <path>_<i>.png. far = (metres, field of view) for a gun sight."""
    s = k.cycles(samples)
    s.cycles.use_denoising = True
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.render.resolution_x, s.render.resolution_y = size
    w = s.world or bpy.data.worlds.new('w')
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.45, 0.58, 0.78, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
    gm = bpy.data.materials.new('ground')
    gm.use_nodes = True
    b = next(n for n in gm.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value, b.inputs['Roughness'].default_value = (*ground, 1), 1
    bpy.ops.mesh.primitive_plane_add(size=4000)
    floor = bpy.context.object
    floor.data.materials.append(gm)
    pts = np.concatenate([move(o.matrix_world, coords(o.data)) for o in obs])
    lo, hi = pts.min(0), pts.max(0)
    mid, r = (lo + hi) / 2, float(np.linalg.norm(hi - lo)) / 2 * fit
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.data.angle, sun.data.color = 4.2, 0.01, (1, 0.93, 0.82)
    for o in (cam, sun):
        s.collection.objects.link(o)
    s.camera = cam
    cam.data.clip_end = 5000
    for i, (turn, lift) in enumerate(views):
        a, e = math.radians(turn), math.radians(lift)
        cam.data.lens = lens
        d = r / math.sin(cam.data.angle / 2) * 0.86
        if far:
            d, cam.data.angle = far[0], math.radians(far[1])
        cam.location = (mid[0] + d * math.cos(a) * math.cos(e), mid[1] + d * math.sin(a) * math.cos(e), mid[2] + d * math.sin(e))
        cam.rotation_euler = (Vector(mid) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sun.rotation_euler = (math.radians(50), 0, a + math.radians(90 - 55))
        s.render.filepath = f'{path}_{i}.png'
        bpy.ops.render.render(write_still=True)
    for o in (cam, sun, floor):
        bpy.data.objects.remove(o)


def draft(w, path, **kw):
    """Quick look at the unbaked wreck with all its pieces."""
    highs = w.highs()
    obs = list(highs)
    for p, ob in zip(w.parts, highs):
        back = p.at[0].inverted()
        for m in p.at[1:]:
            c = ob.copy()
            c.matrix_world = m @ back
            bpy.context.scene.collection.objects.link(c)
            obs.append(c)
    bpy.context.view_layer.update()
    look(path, obs, **kw)
    return obs


def save(out):
    """Keeps the baked models as <out>/all.blend for `collect`."""
    bpy.ops.wm.save_as_mainfile(filepath=str(out / 'all.blend'), compress=True)


def show(levels, out, views=((38, 14), (160, 24))):
    """Takes pictures of each nearest step."""
    for o in levels:
        o.hide_render = True
    for o in levels:
        if o.name.endswith('_lod0'):
            o.hide_render = False
            look(out / o.name, [o], views=views)
            o.hide_render = True


def shrink(ob, limit):
    """Brings a step under its limit: collapses edges, then leaves out the smallest loose pieces, never the biggest."""
    while (n := k.tris(ob)) > limit:
        k.modifier(ob, 'DECIMATE', ratio=limit * 0.96 / n)
        over = k.tris(ob) - limit
        if over <= 0:
            break
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        left, pieces = set(bm.faces), []
        while left:
            todo, piece = [left.pop()], []
            while todo:
                f = todo.pop()
                piece.append(f)
                near = {g for v in f.verts for g in v.link_faces if g in left}
                left -= near
                todo += near
            pieces.append(piece)
        gone = []
        for piece in sorted(pieces, key=lambda q: sum(f.calc_area() for f in q))[:-1]:
            if over <= 0:
                break
            gone += piece
            over -= sum(len(f.verts) - 2 for f in piece)
        bmesh.ops.delete(bm, geom=gone, context='FACES')
        bm.to_mesh(ob.data)
        bm.free()
        if not gone:
            break
    return ob


def open_faces(ob, res=150):
    """{face: m2} of every face whose back is the first thing one sees, from the directions of tests/view/baked.test.ts."""
    v, tri = coords(ob.data), triangles(ob)
    tree, worst = BVHTree.FromPolygons(v.tolist(), tri.tolist()), {}
    turns = [((i + 0.31 + j * 0.37) / 6 * TAU, math.radians(e)) for j, e in enumerate((5, 35)) for i in range(6)]
    for d in [Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), -math.sin(e))) for a, e in turns] + [Vector((0.03, -0.02, -1)).normalized()]:
        r = d.cross((0, 1, 0) if d.z < -0.98 else (0, 0, 1)).normalized()
        u = r.cross(d)
        x, y, start = v @ np.array(r), v @ np.array(u), float((v @ np.array(d)).min()) - 1
        step, seen = max(np.ptp(x), np.ptp(y)) / res, {}
        for a in np.arange(x.min() + step / 2, x.max(), step):
            for b in np.arange(y.min() + step / 2, y.max(), step):
                at, n, i, _ = tree.ray_cast(r * a + u * b + d * start, d)
                if at is None or at.z < 0.02 or n.dot(d) < 0.02:
                    continue
                behind = tree.ray_cast(at + d * 1e-4, d, 0.012)
                if behind[0] is None or behind[1].dot(d) > 0:
                    seen[i] = seen.get(i, 0) + step * step
        for i, m2 in seen.items():
            worst[i] = max(worst.get(i, 0), m2)
    return worst


def close(ob, limit):
    """Brings a step under its limit, or near it where thin pieces do not get simpler, and gives the faces whose back shows a second side: thin plates lose one when they are thinned, and only fronts are drawn."""
    name = ob.name
    for share in (1, 0.9, 0.8, 0.7, 0.6):
        o = shrink(k.copy(ob, 'closed'), int(limit * share))
        seen = open_faces(o)
        want, room = sorted((i for i in seen if seen[i] > 0.0015), key=lambda i: -seen[i]), max(0, (limit if share > 0.6 else limit * 2) - k.tris(o))
        if len(want) <= room or share == 0.6:
            break
        bpy.data.objects.remove(o)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.faces.ensure_lookup_table()
    if want:
        new = bmesh.ops.duplicate(bm, geom=[bm.faces[i] for i in want[:room]])['geom']
        bmesh.ops.reverse_faces(bm, faces=[f for f in new if isinstance(f, bmesh.types.BMFace)])
    bm.to_mesh(o.data)
    bm.free()
    print('[closed]', name, k.tris(o), 'triangles,', len(want[:room]), 'backs of', len(want), f'at {share}')
    bpy.data.objects.remove(ob)
    o.name = o.data.name = name
    return o


def collect(out, names, kind, letters='abc', out_dir=None, most=None):
    """{model: its three steps} from the .blend and .npz files `finish` left, brought under the limits, and their sheets written: every file is one sheet and holds one or more wrecks."""
    out, models = Path(out), {}
    for name, letter in zip(names, letters):
        d = np.load(out / f'{name}.npz')
        f = lambda key: d[key].astype(np.float32)
        k.sheets(kind, image('c', f('col'), False), image('n', f('nor'), True), f('rough'), f('metal'), f('ao'), letter, 84, out_dir)
        with bpy.data.libraries.load(str(out / f'{name}.blend')) as (src, dst):
            dst.objects = [o for o in src.objects if '_lod' in o]
        mat = bpy.data.materials.new(letter)
        for o in dst.objects:
            bpy.context.scene.collection.objects.link(o)
            o.hide_render = False
            o.data.materials.clear()
            o.data.materials.append(mat)
            model, i = o.name.split('_lod')
            models.setdefault(model, [None] * 3)[int(i)] = close(o, (most or k.budget(kind))[int(i)])
    return {m: models[m] for m in sorted(models, key=lambda n: (len(n), n))}


def deliver(out, names, kind, end, out_dir=None, left=None, most=None, **more):
    """Writes the finished kind into the game. most = triangles of the three steps, if not those of the budget. left(models) = the models of what stays when it is broken."""
    models = collect(out, names, kind, out_dir=out_dir, most=most)
    if left:
        models.update(left(models))
    for i, steps in enumerate(models.values()):
        for j, o in enumerate(steps):
            o.name = f'src{i}_{j}'
    k.prop(kind, models, end=end, sheets=len(names), out=out_dir, **more)
