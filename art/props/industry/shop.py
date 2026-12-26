"""Workshop for industrial props. Blender frame: X = game x, Z = game y, -Y = game z, metres, foot at the origin."""
import json
import math
import struct
import subprocess
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2] / 'tools' / 'blender'))
import dpkit as k  # noqa: E402

SRC = HERE / '_src'
SCRATCH = Path(__file__).resolve().parents[2] / '_work/industry'
TAU = math.tau
PI = math.pi


def T(x=0, y=0, z=0):
    return Matrix.Translation((x, y, z))


def R(axis, deg):
    return Matrix.Rotation(math.radians(deg), 4, axis)


def S(x, y, z):
    return Matrix.Diagonal((x, y, z, 1))


def basis(p, x, up=(0, 0, 1)):
    """Frame at p whose X looks along x and whose Z leans to up."""
    x = Vector(x).normalized()
    z = Vector(up)
    z = z - x * z.dot(x)
    if z.length < 1e-4:
        z = Vector((1, 0, 0)) - x * x.x
        if z.length < 1e-4:
            z = Vector((0, 1, 0))
    z.normalize()
    m = Matrix((x, z.cross(x), z)).transposed().to_4x4()
    m.translation = Vector(p)
    return m


def facing(p, n, up=(0, 0, 1)):
    """Frame at p whose Z is the outward normal n and whose Y leans to up."""
    z = Vector(n).normalized()
    y = Vector(up)
    y = y - z * y.dot(z)
    if y.length < 1e-4:
        y = Vector((0, 1, 0)) - z * z.y
    y.normalize()
    m = Matrix((y.cross(z), y, z)).transposed().to_4x4()
    m.translation = Vector(p)
    return m


def rnd(*a):
    x = math.sin(sum((i + 1) * 12.9898 * float(v) + 78.233 * i for i, v in enumerate(a)) + 0.137) * 43758.5453
    return x - math.floor(x)


def lerp(a, b, t):
    return a + (b - a) * t


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def wave(p, size, seed=0):
    """Cheap smooth noise in -1..1 for an (n, 3) array."""
    p = np.asarray(p, float) / size
    out = np.zeros(len(p))
    for i in range(5):
        d = np.array([rnd(seed, i, 1) - .5, rnd(seed, i, 2) - .5, rnd(seed, i, 3) - .5]) * 2
        out += np.sin(p @ d * (3.1 + 1.7 * i) + 6.283 * rnd(seed, i, 4)) / (1 + .5 * i)
    return out / 2.6


class Geo:
    """Vertices, faces, and for every face its island and its corners in it (0..1)."""

    def __init__(self, v=(), f=(), uv=(), isl=(), size=()):
        self.v, self.f, self.uv, self.isl, self.size = np.asarray(v, float).reshape(-1, 3), list(f), list(uv), list(isl), list(size)

    def __add__(self, o):
        n, m = len(self.v), len(self.size)
        return Geo(np.vstack([self.v, o.v]), self.f + [tuple(i + n for i in q) for q in o.f], self.uv + o.uv, self.isl + [i + m for i in o.isl], self.size + o.size)

    def at(self, *ms):
        m = Matrix()
        for q in ms:
            m = m @ q
        a = np.array(m)
        v = self.v @ a[:3, :3].T + a[:3, 3]
        if np.linalg.det(a[:3, :3]) < 0:
            return Geo(v, [q[::-1] for q in self.f], [q[::-1] for q in self.uv], self.isl, self.size)
        return Geo(v, self.f, self.uv, self.isl, self.size)

    def map(self, fn):
        return Geo(fn(self.v.copy()), self.f, self.uv, self.isl, self.size)

    def back(self):
        return Geo(self.v, [q[::-1] for q in self.f], [q[::-1] for q in self.uv], self.isl, self.size)

    def merged(self):
        """All islands of equal size become one."""
        seen, to = [], []
        for s in self.size:
            q = tuple(round(x, 3) for x in s)
            if q not in seen:
                seen.append(q)
            to.append(seen.index(q))
        return Geo(self.v, self.f, self.uv, [to[i] for i in self.isl], [tuple(q) for q in seen])


def total(gs):
    out = Geo()
    v, f, uv, isl, size, n = [], [], [], [], [], 0
    for g in gs:
        v.append(g.v)
        f += [tuple(i + n for i in q) for q in g.f]
        uv += g.uv
        isl += [i + len(size) for i in g.isl]
        size += g.size
        n += len(g.v)
    return Geo(np.vstack(v), f, uv, isl, size) if v else out


def rect(w, h):
    p = 2 * (w + h)
    return [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], [0, w / p, (w + h) / p, (2 * w + h) / p, 1], p


def ell(w, t, lod=0):
    if lod >= 0:
        return [(0, 0), (w, 0), (0, w)], [0, .293, .707, 1.0], 3.414 * w
    return [(0, 0), (w, 0), (w, t), (t, t), (t, w), (0, w)], [0, .293, .30, .5, .70, .707, 1.0], 3.414 * w


def chan(w, h, t, lod=0):
    """Web along the profile's x = 0, flanges towards +x."""
    p = 2 * h + 4 * w
    if lod > 0:
        return [(0, -h / 2), (w, -h / 2), (w, h / 2), (0, h / 2)], [0, w / p, (w + h) / p, (2 * w + h) / p, (2 * w + 2 * h) / p], p
    a = [(0, -h / 2), (w, -h / 2), (w, -h / 2 + t), (t, -h / 2 + t), (t, h / 2 - t), (w, h / 2 - t), (w, h / 2), (0, h / 2)]
    s, q = [0], 0
    for i in range(8):
        q += math.dist(a[i], a[(i + 1) % 8])
        s.append(q)
    return a, [x / q for x in s], q


def ibeam(w, h, t, lod=0):
    if lod > 0:
        return rect(w, h)
    a = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, -h / 2 + t), (t / 2, -h / 2 + t), (t / 2, h / 2 - t), (w / 2, h / 2 - t), (w / 2, h / 2), (-w / 2, h / 2), (-w / 2, h / 2 - t), (-t / 2, h / 2 - t), (-t / 2, -h / 2 + t), (-w / 2, -h / 2 + t)]
    s, q = [0], 0
    for i in range(12):
        q += math.dist(a[i], a[(i + 1) % 12])
        s.append(q)
    return a, [x / q for x in s], q


def round_(r, n):
    return [(r * math.cos(i / n * TAU), r * math.sin(i / n * TAU)) for i in range(n)], [i / n for i in range(n + 1)], TAU * r


def fold(x):
    x = abs(x) % 2
    return 2 - x if x > 1 else x


def loft(rings, vs, perim, length, tile=1, caps=(True, True), skip=()):
    """Skin over rings of equal count. Pieces between rings share one strip, mirrored from piece to piece."""
    m, n = len(rings), len(rings[0])
    v = np.vstack(rings)
    f, uv, isl = [], [], []
    at = np.linspace(0, tile, m) if np.isscalar(length) or length is None else np.asarray(length) / max(length[-1], 1e-9) * tile
    span = (length if np.isscalar(length) else length[-1]) / tile
    for i in range(m - 1):
        lo = math.floor(at[i] + 1e-6)
        u0, u1 = at[i] - lo, at[i + 1] - lo
        if lo % 2:
            u0, u1 = 1 - u0, 1 - u1
        for j in range(n):
            if j in skip:
                continue
            q = (j + 1) % n
            f.append((i * n + j, i * n + q, (i + 1) * n + q, (i + 1) * n + j))
            uv.append([(u0, vs[j]), (u0, vs[j + 1]), (u1, vs[j + 1]), (u1, vs[j])])
            isl.append(0)
    size = [(span, perim)]
    g = Geo(v, f, uv, isl, size)
    for e, on in enumerate(caps):
        if not on:
            continue
        r = np.asarray(rings[0 if e == 0 else -1], float)
        c = r.mean(0)
        nrm = np.cross(r[1] - r[0], r[2] - r[1])
        ax = r[1] - r[0]
        ax = ax / (np.linalg.norm(ax) or 1)
        nrm = nrm / (np.linalg.norm(nrm) or 1)
        ay = np.cross(nrm, ax)
        q = np.c_[(r - c) @ ax, (r - c) @ ay]
        lo, hi = q.min(0), q.max(0)
        d = np.maximum(hi - lo, 1e-4)
        c2 = [tuple(x) for x in (q - lo) / d]
        ids = list(range(n))
        g = g + Geo(r, [tuple(ids[::-1] if e == 0 else ids)], [c2[::-1] if e == 0 else c2], [0], [tuple(d)])
    return g


def bar(prof, length, tile=1, sub=1, caps=(True, True), skip=()):
    """Profile (y, z) pulled along +X."""
    pts, vs, perim = prof
    n = tile * sub
    return loft([[(length * i / n, y, z) for y, z in pts] for i in range(n + 1)], vs, perim, length, tile, caps, skip)


def beam(prof, a, b, up=(0, 0, 1), tile=1, sub=1, caps=(True, True), roll=0, skip=()):
    a, b = Vector(a), Vector(b)
    return bar(prof, (b - a).length, tile, sub, caps, skip).at(basis(a, b - a, up), R('X', roll))


def box(x, y, z, sx, sy, sz, tile=1, sub=1, skip=''):
    """Box around (x, y, z). skip: any of xXyYzZ, small = the low side."""
    ax = max(range(3), key=lambda i: (sx, sy, sz)[i])
    if ax == 0:
        m, L, w, h, name = T(x - sx / 2, y, z), sx, sy, sz, ('x', 'X', 'z', 'Y', 'Z', 'y')
    elif ax == 1:
        m, L, w, h, name = T(x, y - sy / 2, z) @ R('Z', 90), sy, sx, sz, ('y', 'Y', 'z', 'x', 'Z', 'X')
    else:
        m, L, w, h, name = T(x, y, z - sz / 2) @ R('Y', -90), sz, sy, sx, ('z', 'Z', 'X', 'Y', 'x', 'y')
    return bar(rect(w, h), L, tile, sub, (name[0] not in skip, name[1] not in skip), [i for i in range(4) if name[2 + i] in skip]).at(m)


def tube(path, r, n=8, tile=1, wrap=1, caps=(True, True), up=(0, 0, 1), closed=False):
    """Round bar along a path, r a number or one per point."""
    p = [Vector(q) for q in path]
    rs = [r] * len(p) if np.isscalar(r) else list(r)
    along = [0]
    for a, b in zip(p, p[1:]):
        along.append(along[-1] + (b - a).length)
    part = along[-1] / tile
    along = [round(q / part) * part if abs(q / part - round(q / part)) < .12 else q for q in along]
    for i in range(1, tile):
        if min(abs(q - i * part) for q in along) > 1e-6:
            j = next(j for j, q in enumerate(along) if q > i * part)
            t = (i * part - along[j - 1]) / (along[j] - along[j - 1])
            p.insert(j, p[j - 1].lerp(p[j], t))
            rs.insert(j, rs[j - 1] + (rs[j] - rs[j - 1]) * t)
            along.insert(j, i * part)
    m, x = len(p), None
    rings, dist = [], list(along)
    for i in range(m):
        a, b = p[(i - 1) % m] if closed or i else p[0], p[(i + 1) % m] if closed or i < m - 1 else p[-1]
        t = (b - a).normalized()
        if x is None:
            x = Vector(up) - t * Vector(up).dot(t)
            if x.length < 1e-3:
                x = Vector((1, 0, 0)) - t * t.x
        x = (x - t * x.dot(t)).normalized()
        y = t.cross(x)
        inner = 1.0
        if 0 < i < m - 1:
            c = (p[i] - p[i - 1]).normalized().dot((p[i + 1] - p[i]).normalized())
            inner = min(1.6, 1 / max(0.35, math.sqrt(max(0, (1 + c) / 2))))
        rings.append([tuple(p[i] + (x * math.cos(j / n * TAU) + y * math.sin(j / n * TAU)) * rs[i] * (inner if inner > 1.02 else 1)) for j in range(n)])
    if closed:
        rings.append(rings[0])
        dist.append(dist[-1] + (p[0] - p[-1]).length)
        caps = (False, False)
    return loft(rings, [fold(j / n * wrap) if wrap > 1 else j / n for j in range(n + 1)], TAU * max(rs) / max(1, wrap), dist, tile, caps)


def lathe(prof, n=24, wrap=1, tile=1, arc=1.0, start=0.0):
    """Turns [(r, z), ...] about Z, from the bottom outside upwards. Flat stretches get a picture seen from above, steep ones a strip."""
    m = n if arc >= 1 else n + 1
    ang = [start + TAU * arc * i / n for i in range(m)]
    prof = [(max(0, r), z) for r, z in prof]
    groups = []
    for i in range(len(prof) - 1):
        (r0, z0), (r1, z1) = prof[i], prof[i + 1]
        flat = abs(z1 - z0) < abs(r1 - r0) * 0.9
        if groups and groups[-1][0] == flat and (not flat or groups[-1][2] == (r1 < r0)):
            groups[-1][1].append(i + 1)
        else:
            groups.append([flat, [i, i + 1], r1 < r0])
    v, idx = [], {}
    for i, (r, z) in enumerate(prof):
        idx[i] = len(v)
        v += [(r * math.cos(a), r * math.sin(a), z) for a in ang] if r > 1e-6 else [(0, 0, z)]
    f, uv, isl, size = [], [], [], []
    for flat, ids, _ in groups:
        s = len(size)
        rm = max(prof[i][0] for i in ids)
        acc = [0]
        for a, b in zip(ids, ids[1:]):
            acc.append(acc[-1] + math.dist(prof[a], prof[b]))
        size.append((2 * rm, 2 * rm) if flat else (TAU * rm * arc / wrap, acc[-1] / tile))
        for q, (a, b) in enumerate(zip(ids, ids[1:])):
            lo = math.floor(acc[q] / acc[-1] * tile + 1e-6)
            t0, t1 = (fold(acc[q] / acc[-1] * tile), fold(acc[q + 1] / acc[-1] * tile)) if tile > 1 else (acc[q] / acc[-1], acc[q + 1] / acc[-1])
            if tile > 1 and lo % 2 == 0 and abs(acc[q + 1] / acc[-1] * tile - lo - 1) < 1e-6:
                t1 = 1.0
            if flat and m == n and abs(prof[a][1] - prof[b][1]) < 1e-6 and min(prof[a][0], prof[b][0]) <= 1e-6:
                e, ring = (b, range(n - 1, -1, -1)) if prof[a][0] <= 1e-6 else (a, range(n))
                f.append(tuple(idx[e] + j for j in ring))
                uv.append([(.5 + prof[e][0] / rm / 2 * math.cos(ang[j]), .5 + prof[e][0] / rm / 2 * math.sin(ang[j])) for j in ring])
                isl.append(s)
                continue
            for j in range(n):
                j1 = (j + 1) % m
                one, two = prof[a][0] <= 1e-6, prof[b][0] <= 1e-6
                if one and two:
                    continue
                if flat:
                    c = lambda i, jj: (.5 + prof[i][0] / rm / 2 * math.cos(ang[jj]), .5 + prof[i][0] / rm / 2 * math.sin(ang[jj]))
                else:
                    c = lambda i, jj, aa=a: (fold(jj / n * wrap) if wrap > 1 else jj / n, t0 if i == aa else t1)
                j2 = j1 if flat else j + 1
                if one:
                    f.append((idx[a], idx[b] + j1, idx[b] + j))
                    uv.append([c(a, j), c(b, j2), c(b, j)] if flat else [((c(a, j)[0] + c(a, j2)[0]) / 2, t0), c(b, j2), c(b, j)])
                elif two:
                    f.append((idx[a] + j, idx[a] + j1, idx[b]))
                    uv.append([c(a, j), c(a, j2), c(b, j)] if flat else [c(a, j), c(a, j2), ((c(a, j)[0] + c(a, j2)[0]) / 2, t1)])
                else:
                    f.append((idx[a] + j, idx[a] + j1, idx[b] + j1, idx[b] + j))
                    uv.append([c(a, j), c(a, j2), c(b, j2), c(b, j)])
                isl.append(s)
    return clean(Geo(np.array(v), f, uv, isl, size))


def sheet(fn, nu, nv, size=None, thick=0.0, keep=None, tile=(1, 1), rim=True, closed=False):
    """Surface fn(u, v) -> (n, 3) seen from the side u x v. thick gives it a back and edges, keep(u, v) -> bool tears cells out."""
    U, V = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1), indexing='ij')
    P = np.asarray(fn(U.ravel(), V.ravel()), float).reshape(nu + 1, nv + 1, 3)
    if closed:
        P[-1] = P[0]
    if size is None:
        size = (np.linalg.norm(np.diff(P, axis=0), axis=2).sum(0).max(), np.linalg.norm(np.diff(P, axis=1), axis=2).sum(1).max())
    du, dv = np.gradient(P, axis=0), np.gradient(P, axis=1)
    if closed:
        du[0] = du[-1] = (P[1] - P[-2]) / 2
    N = np.cross(du, dv)
    N /= np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-9)
    w = nv + 1
    wrapu = (lambda i: i % nu) if closed else (lambda i: i)
    cell = np.ones((nu, nv), bool)
    if keep is not None:
        cu, cv = np.meshgrid((np.arange(nu) + .5) / nu, (np.arange(nv) + .5) / nv, indexing='ij')
        cell = np.asarray(keep(cu.ravel(), cv.ravel()), bool).reshape(nu, nv)
    a = P.reshape(-1, 3)
    f, uv, isl = [], [], []

    def cuv(i, j, tu, tv):
        x, y = i / nu * tile[0] - tu, j / nv * tile[1] - tv
        return (1 - x if tu % 2 else x, 1 - y if tv % 2 else y)
    for i in range(nu):
        for j in range(nv):
            if not cell[i, j]:
                continue
            tu, tv = math.floor(i / nu * tile[0] + 1e-6), math.floor(j / nv * tile[1] + 1e-6)
            q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            f.append(tuple(wrapu(x) * w + y for x, y in q))
            uv.append([cuv(x, y, tu, tv) for x, y in q])
            isl.append(0)
    g = Geo(a, f, uv, isl, [(size[0] / tile[0], size[1] / tile[1])])
    if thick:
        n = len(a)
        b = a - N.reshape(-1, 3) * thick
        cut = [([q[i] for i in t], [w[i] for i in t]) for q, w in zip(f, uv) for t in Shop._split(a, q)]
        f, uv, isl = [tuple(q) for q, _ in cut], [w for _, w in cut], [0] * len(cut)
        bf = [tuple(i + n for i in q[::-1]) for q in f]
        buv = [q[::-1] for q in uv]
        ef, euv = [], []
        if rim:
            for i in range(nu):
                for j in range(nv):
                    if not cell[i, j]:
                        continue
                    for (di, dj), (p, q) in (((0, -1), ((i, j), (i + 1, j))), ((1, 0), ((i + 1, j), (i + 1, j + 1))), ((0, 1), ((i + 1, j + 1), (i, j + 1))), ((-1, 0), ((i, j + 1), (i, j)))):
                        x, y = i + di, j + dj
                        if closed:
                            x %= nu
                        if 0 <= x < nu and 0 <= y < nv and cell[x, y]:
                            continue
                        s, e = wrapu(p[0]) * w + p[1], wrapu(q[0]) * w + q[1]
                        ef.append((e, s, s + n, e + n))
                        euv.append([(1, 0), (0, 0), (0, 1), (1, 1)])
        g = Geo(np.vstack([a, b]), f + bf + ef, uv + buv + euv, isl + [0] * len(bf) + [1] * len(ef), g.size + ([(max(size) / max(nu, nv), max(thick, .02))] if ef else []))
    return clean(g)


def clean(g):
    used = sorted({i for q in g.f for i in q})
    to = {o: n for n, o in enumerate(used)}
    return Geo(g.v[used], [tuple(to[i] for i in q) for q in g.f], g.uv, g.isl, g.size)


def plate(pts, t, sides=True, two=True):
    """Flat piece with the corners pts (3D, counterclockwise from its front), t thick towards the back."""
    p = np.asarray(pts, float)
    n = np.zeros(3)
    for i in range(len(p)):
        n += np.cross(p[i], p[(i + 1) % len(p)])
    n /= np.linalg.norm(n)
    ax = p[1] - p[0]
    ax = ax / np.linalg.norm(ax)
    ay = np.cross(n, ax)
    q = np.c_[(p - p[0]) @ ax, (p - p[0]) @ ay]
    lo, hi = q.min(0), q.max(0)
    d = np.maximum(hi - lo, 1e-4)
    c = [tuple(x) for x in (q - lo) / d]
    m = len(p)
    f, uv, isl, size = [tuple(range(m))], [c], [0], [tuple(d)]
    if two:
        f.append(tuple(range(2 * m - 1, m - 1, -1)))
        uv.append(c[::-1])
        isl.append(0)
    if sides:
        per = sum(math.dist(p[i], p[(i + 1) % m]) for i in range(m))
        s = 0
        size.append((per / 2, max(t, .01)))
        for i in range(m):
            j, e = (i + 1) % m, math.dist(p[i], p[(i + 1) % m])
            f.append((j, i, i + m, j + m))
            a, b = fold(2 * s / per), fold(2 * (s + e) / per)
            uv.append([(b, 1), (a, 1), (a, 0), (b, 0)])
            isl.append(1)
            s += e
    return Geo(np.vstack([p, p - n * t]), f, uv, isl, size)


def disc(r, t, n=16):
    return lathe([(0, -t), (r, -t), (r, 0), (0, 0)], n)


def text(body, size, mono=False, bold=0.012, cut=0.0):
    """Letters in the XY plane, centred, seen from +Z."""
    cu = bpy.data.curves.new('t', 'FONT')
    cu.body, cu.size, cu.align_x, cu.align_y, cu.offset, cu.resolution_u = body, size, 'CENTER', 'CENTER', bold * size, 3
    font = Path(bpy.utils.resource_path('LOCAL')) / 'datafiles' / 'fonts' / ('DejaVuSansMono.woff2' if mono else 'Inter.woff2')
    cu.font = bpy.data.fonts.load(str(font), check_existing=True)
    ob = bpy.data.objects.new('t', cu)
    bpy.context.scene.collection.objects.link(ob)
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    if cut:
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(me)
        xs = [v.co.x for v in bm.verts]
        ys = [v.co.y for v in bm.verts]
        for axis, lo, hi in ((0, min(xs), max(xs)), (1, min(ys), max(ys))):
            q = lo + cut
            while q < hi:
                n = Vector((axis == 0, axis == 1, 0))
                bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=n * q, plane_no=n)
                q += cut
        bm.to_mesh(me)
        bm.free()
    v = np.array([p.co[:] for p in me.vertices]) if len(me.vertices) else np.zeros((0, 3))
    f = [tuple(p.vertices) for p in me.polygons]
    up = [me.polygons[i].normal.z > 0 for i in range(len(f))]
    f = [q if u else q[::-1] for q, u in zip(f, up)]
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    g = Geo(v, f, [[(0, 0)] * len(q) for q in f], [0] * len(f), [(1, 1)])
    return g


def studs(pts, normal, r=0.014, h=0.010, n=8, hexed=False):
    """Rivet or bolt heads."""
    b = lathe([(r, 0), (r, h), (0, h)], 6) if hexed else lathe([(r, 0), (r * .85, h * .6), (r * .45, h), (0, h * 1.1)], n)
    ns = normal if not np.isscalar(normal[0]) else [normal] * len(pts)
    return total([b.at(facing(p, q)) for p, q in zip(pts, ns)])


def rows(a, b, n, ends=True):
    a, b = np.array(a, float), np.array(b, float)
    return [tuple(a + (b - a) * (i / (n - 1) if ends else (i + .5) / n)) for i in range(n)]


def twins(path, names):
    """Adds nodes to a packed model that show the meshes of others: {'v0x': 'v3'}."""
    b = path.read_bytes()
    n = struct.unpack_from('<I', b, 12)[0]
    doc = json.loads(b[20:20 + n])
    by = {q['name']: q for q in doc['nodes']}
    for new, old in names.items():
        for i in range(3):
            if f'{new}_lod{i}' not in by:
                doc['scenes'][0]['nodes'].append(len(doc['nodes']))
                doc['nodes'].append({**by[f'{old}_lod{i}'], 'name': f'{new}_lod{i}'})
    j = json.dumps(doc, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    rest = b[20 + n:]
    path.write_bytes(struct.pack('<4sIIII', b'glTF', 2, 20 + len(j) + len(rest), len(j), 0x4E4F534A) + j + rest)


class Shop:
    def __init__(self, kind, sheets=1, size=1024):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.name_, self.sheets, self.size, self.specs, self.mats, self.kinds = kind, sheets, size, [], [], {}
        self.isles, self.quick, self.over = {}, '--quick' in k.argv(), False

    def wrecks(self, made, whole):
        """Once destroyed, the variants `whole` of this kind look like its variant `made`."""
        self.row['twins'] = {f'v{v}x': f'v{made}' for v in whole}

    def seg(self, n, low=5):
        return max(2 * n, 16) if self.lod < 0 else n if self.lod == 0 else max(low + 1, round(n * .55)) if self.lod == 1 else max(low, round(n * .3))

    def kind(self, kind, end, mid=None, far=None, topple=False, size=None, res=1.0, more=''):
        """What `make` builds from now on belongs to this kind. mid, far, end = metres; res = share of the sheet."""
        self.row = self.kinds[kind] = {'kind': kind, 'end': end, 'mid': mid, 'far': far, 'topple': topple, 'size': size, 'res': res, 'more': more, 'most': k.budget(kind)}

    def make(self, name, fn, ground=True):
        """fn(shop) is called for the source (step -1) and each of the three steps; it must call put in the same order every time."""
        spec = {'name': name, 'kind': self.row['kind'], 'lods': [], 'detail': [], 'ground': ground}
        for self.lod in (-1, 0, 1, 2):
            self.now, self.count, self.name, self.spec, self.warp, self.frame, self.sheet = [], 0, f"{spec['kind']}:{name}", spec, None, Matrix(), 0
            fn(self)
            if self.lod < 0:
                spec['high'] = self.now
            else:
                spec['lods'].append(self.now)
        self.specs.append(spec)
        count = [sum(len(q) - 2 for p in l for q in p['g'].f) for l in spec['lods']]
        bad = any(a > b for a, b in zip(count, self.row['most']))
        self.over |= bad
        print(f'[{self.name}]', count, f"OVER {self.row['most']}" if bad else '', flush=True)
        if bad or '--parts' in k.argv():
            for i, l in enumerate(spec['lods']):
                by = {}
                for p in l:
                    by[p['key']] = by.get(p['key'], 0) + sum(len(q) - 2 for q in p['g'].f)
                print(f'   step {i}:', ', '.join(f'{a.split(":")[-1]} {n}' for a, n in sorted(by.items(), key=lambda q: -q[1])[:14]), flush=True)

    def _place(self, g):
        if self.frame != Matrix():
            g = g.at(self.frame)
        return g.map(self.warp) if self.warp else g

    def put(self, g, mat, lods=3, share=None, res=1.0, angle=40, sheet=None, lone=False):
        """lone = baked on its own, so that it does not show in the picture of what lies under it."""
        self.count += 1
        if self.lod >= lods or not g.f:
            return
        g = self._place(g)
        sheet = self.sheet if sheet is None else sheet
        key = f'{self.name}#{self.count}' if not share else share if share[0] == '@' else f"{self.row['kind']}:{share}"
        first, res = [], res * self.row['res']
        for i, (a, b) in enumerate(g.size if self.lod >= 0 else ()):
            if (key, i) not in self.isles:
                if self.lod:
                    raise SystemExit(f'{key} island {i} appears only in step {self.lod}')
                self.isles[(key, i)] = [sheet, max(a, .004) * res, max(b, .004) * res, None]
                first.append(i)
        self.now.append({'g': g, 'mat': mat, 'key': key, 'first': set(first), 'angle': angle if self.lod < 2 else max(angle, 62), 'tone': rnd(self.count, len(self.specs), 7), 'lone': lone})

    def detail(self, g, mat, angle=40, lone=False):
        """Only in the picture, never in the model."""
        if self.lod < 0 and g.f:
            self.spec['detail'].append({'g': self._place(g), 'mat': mat, 'angle': angle, 'tone': rnd(len(self.spec['detail']), 3), 'lone': lone})

    def strut(self, a, b, w, mat, share, t=0.012, up=(0, 0, 1), lods=3, roll=0, tile=1, fat=1.25, sub=1, res=1.0, thin=False):
        """Angle iron between two points. thin = in the far step a ribbon that looks along `up`."""
        f = fat if self.lod == 2 else 1
        if thin and self.lod == 2:
            a, b = Vector(a), Vector(b)
            m = basis(a, b - a, up)
            L, n = (b - a).length, max(1, sub // 2)
            return self.put(sheet(lambda u, v: np.c_[u * L, (v - .5) * w * f, 0 * u], n, 1, (L, 3.414 * w), thick=.004, rim=False).at(m), mat, lods, share, res)
        self.put(beam(ell(w * f, t, self.lod), a, b, up, tile, sub if self.lod < 2 else max(1, sub // 2), (False, False), roll), mat, lods, share, res)

    def rod(self, path, r, mat, n=8, lods=3, share=None, tile=1, wrap=1, caps=(True, True), res=1.0, angle=62, low=4, closed=False):
        self.put(tube(path, r, self.seg(n, min(low, n)), tile, wrap, caps, closed=closed), mat, lods, share, res, angle)

    def ladder(self, a, b, mat, wide=.42, out=(1, 0, 0), step=.3, cage=False, lods=2, share='@ladder', hoop=1.1):
        """Ladder from a up to b; `out` points to the climber. A cage starts at 2.3 m."""
        a, b, o = Vector(a), Vector(b), Vector(out).normalized()
        L = (b - a).length
        d = (b - a).normalized()
        s = d.cross(o).normalized()
        k2 = max(1, round(L / 3))
        for q in (1, -1):
            self.put(beam(rect(.012, .055), a + s * q * wide / 2, b + s * q * wide / 2, o, k2, 1, (False, False)), mat, lods, share + 'r')
        n = max(1, int(L / step))
        if self.lod < 1:
            rung = [tube([a + d * (i + .5) * L / n + s * wide / 2, a + d * (i + .5) * L / n - s * wide / 2], .012, 8 if self.lod < 0 else 3, caps=(False, False)) for i in range(n)]
        else:
            rung = [sheet(lambda u, v: np.c_[(u - .5) * wide, (v - .5) * .05, 0 * u], 1, 1, (wide, .075), thick=.004, rim=False).at(facing(a + d * (i + 1) * L / n, o, d)) for i in range(0, n - 1, 2)]
        self.put(self._one(rung), mat, lods, share + 's')
        if cage:
            m = max(1, round((L - 2.3) / hoop / (1 if self.lod < 1 else 2)))
            hoops = []
            for i in range(m + 1):
                c = a + d * (2.3 + (L - 2.3) * i / m)
                hoops.append(tube([c + s * (wide / 2 + .09) * math.cos(t) * 1.0 + o * (.02 + .66 * math.sin(t)) for t in np.linspace(0, PI, 6 if self.lod < 1 else 4)], .018, 3, caps=(False, False)))
            self.put(total(hoops).merged(), mat, lods, share + 'h')
            for t in (.18, .5, .82):
                p = s * (wide / 2 + .09) * math.cos(t * PI) + o * (.02 + .66 * math.sin(t * PI))
                self.put(beam(rect(.035, .008), a + d * 2.3 + p, b + p, p, max(1, round((L - 2.3) / 3)), 1, (False, False)), mat, lods, share + 'c')

    def rail(self, pts, mat, high=1.05, closed=False, gap=1.5, lods=2, share='@rail', kick=True, r=.021, post=True):
        """Handrail with a knee bar, posts and a toe board along pts."""
        p = [Vector(q) for q in pts]
        seg = list(zip(p, p[1:] + ([p[0]] if closed else []))) if closed else list(zip(p, p[1:]))
        n = 8 if self.lod < 0 else 3
        top, posts, toe = [], [], []
        for a, b in seg:
            L = (b - a).length
            for h in (high, high * .53):
                top.append(tube([a + Vector((0, 0, h)), b + Vector((0, 0, h))], r, n, caps=(False, False)))
            m = max(1, round(L / gap / (1 if self.lod < 1 else 2)))
            for i in range(m):
                q = a.lerp(b, i / m)
                posts.append(tube([q, q + Vector((0, 0, high))], r, n, caps=(False, False)))
            if kick:
                toe.append(beam(rect(.006, .1), a + Vector((0, 0, .06)), b + Vector((0, 0, .06)), (0, 0, 1), 1, 1, (False, False)))
        if not closed:
            posts.append(tube([p[-1], p[-1] + Vector((0, 0, high))], r, n, caps=(False, False)))
        self.put(self._one(top), mat, lods, share + 't')
        self.put(self._one(posts) if post else Geo(), mat, lods, share + 'p')
        self.put(self._one(toe), mat, 1 if lods < 3 else 2, share + 'k')

    @staticmethod
    def _one(gs):
        """All pieces on the strip of the first one."""
        g = total(gs)
        return Geo(g.v, g.f, g.uv, [0] * len(g.f), g.size[:1])

    def pack(self):
        self.density = []
        for sh in range(self.sheets):
            items = [(key, i) for key, i in self.isles.items() if i[0] == sh]
            if not items:
                raise SystemExit(f'sheet {sh} is empty')
            lo, hi, best = 4.0, 2400.0, None
            for _ in range(15):
                d = math.sqrt(lo * hi)
                got = self._try(items, d)
                if got:
                    best, lo = (d, got), d
                else:
                    hi = d
            d, got = best
            self.density.append(d)
            area = sum((r[2] * r[3]) for r in got.values())
            big = sorted(items, key=lambda q: -q[1][1] * q[1][2])[:14]
            print('[largest] ' + ', '.join(f'{key[0]}.{key[1]} {got[key][2] * got[key][3] / self.size ** 2 * 100:.1f}%' for key, _ in big), flush=True)
            print(f'[atlas {sh}] {len(items)} islands, {d:.0f} texels/m, {area / self.size ** 2 * 100:.0f} % used', flush=True)
            for key, i in items:
                i[3] = got[key]

    def _try(self, items, d):
        n, gut = self.size, 4
        rects = []
        for key, i in items:
            w, h = min(n - gut, max(3, i[1] * d)), min(n - gut, max(3, i[2] * d))
            turn = h > w
            if turn:
                w, h = h, w
            rects.append((math.ceil(h) + gut, math.ceil(w) + gut, w, h, turn, key))
        rects.sort(key=lambda r: (-r[0], -r[1]))
        if sum(r[0] * r[1] for r in rects) > n * n:
            return None
        sky, out = [(0, 0, n)], {}
        for H, W, w, h, turn, key in rects:
            best = None
            for i, (x, y, _) in enumerate(sky):
                if x + W > n:
                    break
                top, j, left = y, i, W
                while left > 0:
                    top = max(top, sky[j][1])
                    left -= sky[j][2]
                    j += 1
                if top + H <= n and (best is None or top + H < best[0]):
                    best = (top + H, x, top)
            if best is None:
                return None
            _, x, y = best
            new = []
            for a, b, c in sky:
                if a + c <= x or a >= x + W:
                    new.append((a, b, c))
                    continue
                if a < x:
                    new.append((a, b, x - a))
                if a + c > x + W:
                    new.append((x + W, b, a + c - x - W))
            new.append((x, y + H, W))
            new.sort()
            sky = [new[0]]
            for a, b, c in new[1:]:
                if sky[-1][1] == b:
                    sky[-1] = (sky[-1][0], b, sky[-1][2] + c)
                else:
                    sky.append((a, b, c))
            out[key] = (x + gut / 2, y + gut / 2, w, h, turn)
        return out

    @staticmethod
    def _split(v, q):
        """Twisted quads become the same two triangles in the source and in the model, or the rays start inside the sheet."""
        if len(q) != 4:
            return [range(len(q))]
        a, b, c, d = v[list(q)]
        n = np.cross(c - a, d - b)
        if abs(n @ (b - a)) < 1e-3 * (np.linalg.norm(n) or 1):
            return [range(4)]
        return [(0, 1, 2), (0, 2, 3)] if np.linalg.norm(c - a) <= np.linalg.norm(d - b) + 1e-4 else [(0, 1, 3), (1, 2, 3)]

    def mesh(self, name, parts, pick=None, high=False, only=None, off=(0, 0, 0)):
        v, f, uv, mi, sharp, tone, muv = [], [], [], [], {}, [], []
        n = 0
        for p in parts:
            g = p['g']
            keep = range(len(g.f)) if pick is None else [i for i in range(len(g.f)) if g.isl[i] in p['first']]
            if pick:
                seen, once_ = set(), []
                for i in keep:
                    c = (g.isl[i], *(round(sum(q) / len(g.uv[i]), 3) for q in zip(*g.uv[i])))
                    if c not in seen:
                        seen.add(c)
                        once_.append(i)
                keep = once_
            if only is not None and not high:
                keep = [i for i in keep if self.isles[(p['key'], g.isl[i])][0] == only]
            if not len(keep):
                continue
            nor = {}
            edges = {}
            for i in keep:
                q = g.f[i]
                a = g.v[list(q)]
                c = np.cross(a - np.roll(a, 1, 0), np.roll(a, -1, 0) - a).sum(0)
                nor[i] = c / (np.linalg.norm(c) or 1)
                for x, y in zip(q, q[1:] + q[:1]):
                    edges.setdefault((x, y) if x < y else (y, x), []).append(i)
            lim = math.cos(math.radians(p['angle']))
            for e, fs in edges.items():
                if len(fs) != 2 or nor[fs[0]] @ nor[fs[1]] < lim:
                    sharp[(e[0] + n, e[1] + n)] = True
            v.append(g.v + np.array(off) + ((0, 0, 300) if p['lone'] and (high or pick) else (0, 0, 0)))
            o = rnd(n, 5) * 7
            for i in keep:
                for c in self._split(g.v, g.f[i]):
                    f.append(tuple(g.f[i][j] + n for j in c))
                    m = [g.uv[i][j] for j in c]
                    if high:
                        mi.append(self.mats.index(p['mat']))
                        w, h = g.size[g.isl[i]]
                        uv.append([(0, 0)] * len(c))
                        muv.append([(a * w + o, b * h + o) for a, b in m])
                        tone.append(p['tone'])
                    else:
                        sh, _, _, (x, y, w, h, turn) = self.isles[(p['key'], g.isl[i])]
                        mi.append(sh)
                        uv.append([((x + (b if turn else a) * w) / self.size, (y + ((1 - a) if turn else b) * h) / self.size) for a, b in m])
            n += len(g.v)
        me = bpy.data.meshes.new(name)
        me.from_pydata(np.vstack(v).tolist(), [], f)
        lay = me.uv_layers.new(name='UVMap')
        lay.data.foreach_set('uv', np.array([c for q in uv for c in q], np.float32).ravel())
        if high:
            m = me.uv_layers.new(name='metre')
            m.data.foreach_set('uv', np.array([c for q in muv for c in q], np.float32).ravel())
            me.attributes.new('tone', 'FLOAT', 'FACE').data.foreach_set('value', np.array(tone, np.float32))
        me.polygons.foreach_set('material_index', np.array(mi, np.int32))
        me.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
        at = me.attributes.new('sharp_edge', 'BOOLEAN', 'EDGE')
        ev = np.empty(len(me.edges) * 2, np.int64)
        me.edges.foreach_get('vertices', ev)
        at.data.foreach_set('value', np.array([(min(a, b), max(a, b)) in sharp for a, b in ev.reshape(-1, 2).tolist()], bool))
        me.update()
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob

    def _offsets(self):
        side = math.ceil(math.sqrt(len(self.specs)))
        r = max(float(np.abs(p['g'].v).max()) for s in self.specs for p in s['lods'][0]) * 2.2 + 4
        return [(i % side * r, i // side * r, 0) for i in range(len(self.specs))]

    def bake(self):
        """Per sheet: colour, tangent normal, roughness, metal, occlusion."""
        ss = 1 if self.quick else 2
        px, sc = self.size * ss, k.cycles(8)
        sc.render.bake.margin, sc.render.bake.margin_type = 4 * ss, 'EXTEND'
        self.mats = list({id(p['mat']): p['mat'] for s in self.specs for p in s['high'] + s['detail']}.values())
        offs, highs = self._offsets(), []
        for s, o in zip(self.specs, offs):
            hi = self.mesh('high', s['high'] + s['detail'], high=True, off=o)
            for m in self.mats:
                hi.data.materials.append(m)
            highs.append(hi)
            if s['ground']:
                bpy.ops.mesh.primitive_plane_add(size=1, location=(o[0], o[1], -.004))
                r = max(float(np.abs(p['g'].v[:, :2]).max()) for p in s['lods'][0]) * 2 + 4
                bpy.context.object.scale = (r, r, 1)
        self.maps = []
        for sh in range(self.sheets):
            lows = []
            for s, o in zip(self.specs, offs):
                if any(self.isles[(p['key'], i)][0] == sh for p in s['lods'][0] for i in p['first']):
                    lows.append(self.mesh('low', s['lods'][0], pick=True, only=sh, off=o))
            low = k.join(lows, 'low')
            mat = bpy.data.materials.new('bake')
            mat.use_nodes = True
            node = mat.node_tree.nodes.new('ShaderNodeTexImage')
            mat.node_tree.nodes.active = node
            low.data.materials.clear()
            low.data.materials.append(mat)
            low.data.polygons.foreach_set('material_index', np.zeros(len(low.data.polygons), np.int32))
            low.hide_render = False

            def run(kind, samples, **kw):
                im = bpy.data.images.new(kind, px, px, alpha=False, float_buffer=True)
                im.colorspace_settings.name = 'Non-Color'
                node.image = im
                k.only(low, *highs)
                for cage, ray, few in ((.14, .30, 4), (.02, .16, 1)):
                    sc.cycles.samples = max(2, samples // few)
                    bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=cage, max_ray_distance=ray, use_clear=False, **kw)
                a = k._pixels(im)[..., :3].copy()
                bpy.data.images.remove(im)
                return a.reshape(self.size, ss, self.size, ss, 3).mean((1, 3)) if ss > 1 else a
            show(self.mats, 'col')
            col = run('EMIT', 8)
            show(self.mats, 'orm')
            orm = run('EMIT', 24 if ss > 1 else 48)
            show(self.mats, 'bsdf')
            nor = run('NORMAL', 8)
            bpy.data.objects.remove(low)
            self.maps.append((col, nor, orm))
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o)

    def grade(self, sh, col, ao):
        """Pale paint keeps its colour in the sun, contact shadow never turns black, and pieces that stand in many places carry hardly any."""
        lum = col @ np.array((.2126, .7152, .0722))
        col = col * (np.where(lum > .22, .22 + (lum - .22) * .5, lum) / np.maximum(lum, 1e-4))[..., None]
        ao = .3 + .7 * np.clip(ao, 0, 1)
        times = self._times()
        for key, (s, _, _, (x, y, w, h, _)) in self.isles.items():
            low = .7 if key[0][0] == '@' else .4 if times.get(key, 0) > 1.3 else 0
            if s == sh and low:
                at = slice(max(0, int(y) - 1), math.ceil(y + h) + 2), slice(max(0, int(x) - 1), math.ceil(x + w) + 2)
                ao[at] = low + (1 - low) * ao[at]
        return col, ao

    def _times(self):
        """How often one model lays its faces over each piece of the sheet."""
        most = {}
        for s in self.specs:
            here = {}
            for p in s['lods'][0]:
                for i, uv in zip(p['g'].isl, p['g'].uv):
                    u = np.asarray(uv, float)
                    v = np.roll(u, -1, 0)
                    here[p['key'], i] = here.get((p['key'], i), 0) + abs(float((u[:, 0] * v[:, 1] - v[:, 0] * u[:, 1]).sum())) / 2
            for k_, a in here.items():
                most[k_] = max(most.get(k_, 0), a)
        return most

    def finish(self, views=((35, 12), (215, 16)), zoom=()):
        argv = k.argv()
        if '--count' in argv or self.over:
            self.pack()
            return
        self.pack()
        self.bake()
        out = SCRATCH / 'out' / self.name_
        out.mkdir(parents=True, exist_ok=True)
        names = [self.name_ + ('' if i == 0 else '_' + 'abc'[i]) for i in range(self.sheets)]
        mats = []
        for i, (name, (col, nor, orm)) in enumerate(zip(names, self.maps)):
            col, ao = self.grade(i, col, orm[..., 2])
            srgb = np.where(col <= .0031308, col * 12.92, 1.055 * np.clip(col, 1e-6, 1) ** (1 / 2.4) - .055)
            a = np.dstack([srgb, orm[..., 0]])
            b = np.dstack([nor[..., 0], nor[..., 1], orm[..., 1], ao])
            np.save(out / f'{name}.npy', (np.clip(a, 0, 1)[::-1] * 255 + .5).astype(np.uint8))
            np.save(out / f'{name}_n.npy', (np.clip(b, 0, 1)[::-1] * 255 + .5).astype(np.uint8))
            m = bpy.data.materials.new('abc'[i])
            shaded = srgb * (.35 + .65 * ao[..., None])
            k.surface(m, self._image('c', shaded, False), self._image('n', nor, True), self._image('o', np.dstack([ao, orm[..., 0], orm[..., 1]]), True))
            mats.append(m)
        land = k.ASSETS / 'props' if '--land' in argv else out
        land.mkdir(parents=True, exist_ok=True)
        for kind, row in self.kinds.items():
            models = {}
            for s in self.specs:
                if s['kind'] != kind:
                    continue
                s['obs'] = []
                for l in range(3):
                    ob = self.mesh(f"{kind}_{s['name']}_{l}", s['lods'][l])
                    for m in mats:
                        ob.data.materials.append(m)
                    ob.data.validate()
                    s['obs'].append(ob)
                models[s['name']] = tuple(s['obs'])
            k.prop(kind, models, end=row['end'], out=land)
            if 'twins' in row:
                twins(land / f'{kind}.glb', row['twins'])
            looks, more = sum(not n.endswith('x') for n in models), row['more'] + (', topple: true' if row['topple'] else '')
            own = self.name_ == kind and self.sheets == 1
            print(f"LAND {kind}: {{ variants: {looks}, mid: {row['mid']}, far: {row['far']}, end: {row['end']}{'' if own else f', sheets: {names}'}{more} }},", flush=True)
        print(subprocess.run(['python', str(HERE / 'pictures.py'), 'sheets', str(out), str(land), *names], capture_output=True, text=True))
        if '--dark' not in argv:
            self.look(views, zoom, argv[argv.index('--only') + 1].split(',') if '--only' in argv else list(self.kinds))

    @staticmethod
    def _image(name, rgb, data):
        h, w = rgb.shape[:2]
        im = bpy.data.images.new(name, w, h, alpha=False)
        im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
        im.pixels.foreach_set(np.dstack([rgb, np.ones((h, w))]).astype(np.float32).ravel())
        im.update()
        return im

    def look(self, views, zoom, kinds):
        obs = [o for s in self.specs for o in s['obs']]
        """Every variant from `views`, then the three steps side by side, one sheet of pictures."""
        s = k.cycles(20)
        s.cycles.use_denoising = True
        s.render.use_persistent_data = True
        s.render.resolution_x, s.render.resolution_y = 800, 600
        s.view_settings.view_transform = 'AgX'
        s.view_settings.look = 'AgX - Medium High Contrast'
        s.world = bpy.data.worlds.new('w')
        s.world.use_nodes = True
        s.world.node_tree.nodes['Background'].inputs[0].default_value = (.36, .46, .62, 1)
        s.world.node_tree.nodes['Background'].inputs[1].default_value = .9
        g = bpy.data.materials.new('ground')
        g.use_nodes = True
        g.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.20, .165, .12, 1)
        g.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1
        bpy.ops.mesh.primitive_plane_add(size=900, location=(0, 0, 0))
        floor = bpy.context.object
        floor.data.materials.append(g)
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
        sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
        sun.data.energy, sun.data.angle = 4.2, .01
        for o in (cam, sun):
            s.collection.objects.link(o)
        s.camera = cam
        shots = []

        def shoot(show_, turn, lift, near=1.0, aim=None):
            for o in obs:
                o.hide_render = o not in show_
            pts = np.concatenate([np.array([(o.matrix_world @ v.co)[:] for v in o.data.vertices]) for o in show_])
            lo, hi = pts.min(0), pts.max(0)
            a, e = math.radians(turn), math.radians(lift)
            mid, r = (lo + hi) / 2, float(np.linalg.norm(hi - lo)) / 2
            cam.data.lens = 50
            if aim:
                mid, d = np.array(aim[:3], float), aim[3]
            else:
                f = np.array([math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)])
                rt = np.array([math.cos(a), math.sin(a), 0])
                upv = np.cross(f, rt)
                q = pts - mid
                tx, ty = cam.data.sensor_width / 2 / 50, cam.data.sensor_width / 2 / 50 * .744
                d = max(float((np.abs(q @ rt) / tx + q @ f).max()), float((np.abs(q @ upv) / ty + q @ f).max())) * 1.04 * near
            cam.data.clip_end = 4000
            cam.location = (mid[0] + d * math.sin(a) * math.cos(e), mid[1] - d * math.cos(a) * math.cos(e), max(.3, mid[2] + d * math.sin(e)))
            cam.rotation_euler = (math.pi / 2 - e, 0, a)
            sun.rotation_euler = (math.radians(50), 0, math.radians(turn + 52))
            s.render.filepath = str(SCRATCH / 'look' / f'{kind}_{len(shots):02d}.png')
            shots.append(s.render.filepath)
            bpy.ops.render.render(write_still=True)
        for kind in kinds:
            shots, own = [], [s for s in self.specs if s['kind'] == kind]
            for sp in own:
                floor.hide_render = not sp['ground']
                for t, l in views if sp is own[0] else views[:2] if sp['name'].endswith('x') else views[:1]:
                    shoot([sp['obs'][0]], t, l)
            floor.hide_render = not own[0]['ground']
            for z in zoom:
                if z[0].split(':')[0] == kind:
                    shoot([next(s for s in own if s['name'] == z[0].split(':')[1])['obs'][0]], z[1], z[2], aim=z[3:7])
            for sp in [own[0]] + [s for s in own if s['name'].endswith('x')][:1]:
                floor.hide_render = not sp['ground']
                for l in (1, 2):
                    shoot([sp['obs'][l]], *views[0])
            print(subprocess.run(['python', str(HERE / 'pictures.py'), 'sheet', str(SCRATCH / 'look' / f'{kind}.jpg'), *shots], capture_output=True, text=True))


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
            self.put(x.inputs[int(a[1:]) if a[0] == 'i' and a[1:].isdigit() else a.replace('_', ' ')], b)
        return x.outputs[out]

    def put(self, sock, v):
        if isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, sock)
        else:
            sock.default_value = v

    def math(self, op, a, b=0.0, clamp=False):
        return self.n('Math', props={'operation': op, 'use_clamp': clamp}, i0=a, i1=b)

    def add(self, *a):
        r = a[0]
        for b in a[1:]:
            r = self.math('ADD', r, b)
        return r

    def mul(self, *a):
        r = a[0]
        for b in a[1:]:
            r = self.math('MULTIPLY', r, b)
        return r

    def top(self, *a):
        r = a[0]
        for b in a[1:]:
            r = self.math('MAXIMUM', r, b)
        return r

    def inv(self, a):
        return self.math('SUBTRACT', 1.0, a)

    def step(self, x, lo, hi, a=0.0, b=1.0):
        return self.n('MapRange', props={'interpolation_type': 'SMOOTHSTEP'}, Value=x, From_Min=lo, From_Max=hi, To_Min=a, To_Max=b)

    def mix(self, a, b, f, kind='MIX'):
        x = self.t.nodes.new('ShaderNodeMix')
        x.data_type, x.blend_type = 'RGBA', kind
        self.put(x.inputs[0], f)
        self.put(x.inputs[6], a)
        self.put(x.inputs[7], b)
        return x.outputs[2]

    def flat(self, a, b, f):
        x = self.t.nodes.new('ShaderNodeMix')
        x.data_type = 'FLOAT'
        self.put(x.inputs[0], f)
        self.put(x.inputs[2], a)
        self.put(x.inputs[3], b)
        return x.outputs[0]

    def scaled(self, vec, x, y, z, turn=0.0):
        return self.n('Mapping', Vector=vec, Scale=(x, y, z), Rotation=(0, 0, turn))

    def noise(self, vec, scale, detail=4.0, rough=0.55):
        return self.n('TexNoise', props={'normalize': True}, Vector=vec, Scale=scale, Detail=detail, Roughness=rough)

    def img(self, file, vec, scale, data=False, flat=False):
        x = self.t.nodes.new('ShaderNodeTexImage')
        x.image = k.image(SRC / file, data)
        if not flat:
            x.projection, x.projection_blend = 'BOX', .25
        self.t.links.new(self.scaled(vec, scale, scale, scale), x.inputs[0])
        return x.outputs[0]

    def grey(self, c):
        return self.n('RGBToBW', Color=c)

    def out(self, col, rough, metal, normal):
        """Three endings; `show` picks one of them."""
        o = self.t.nodes.new('ShaderNodeOutputMaterial')
        b = self.t.nodes.new('ShaderNodeBsdfPrincipled')
        for key, v in (('Base Color', col), ('Roughness', rough), ('Metallic', metal), ('Normal', normal)):
            self.put(b.inputs[key], v)
        b.name = 'bsdf'
        e = self.t.nodes.new('ShaderNodeEmission')
        e.name = 'col'
        self.put(e.inputs[0], col)
        c = self.t.nodes.new('ShaderNodeCombineColor')
        self.put(c.inputs[0], rough)
        self.put(c.inputs[1], metal)
        near = self.n('AmbientOcclusion', 1, {'samples': 6}, Distance=.35)
        wide = self.n('AmbientOcclusion', 1, {'samples': 6}, Distance=2.2)
        self.put(c.inputs[2], self.add(self.mul(near, .45), self.mul(wide, .55)))
        e2 = self.t.nodes.new('ShaderNodeEmission')
        e2.name = 'orm'
        self.t.links.new(c.outputs[0], e2.inputs[0])
        self.t.links.new(b.outputs[0], o.inputs[0])
        return self.m


def show(mats, end):
    for m in mats:
        t = m.node_tree
        o = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL')
        t.links.new(t.nodes[end].outputs[0], o.inputs[0])


def hexa(h):
    c = [(h >> s & 255) / 255 for s in (16, 8, 0)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c) + (1.0,)


_made = {}


def once(fn):
    def get(*a, **kw):
        key = (fn.__name__, repr(a), repr(sorted(kw.items())))
        if key not in _made or _made[key].name not in bpy.data.materials:
            _made[key] = fn(*a, **kw)
        return _made[key]
    return get


SAND, MUD, SALT = (.42, .29, .17, 1), (.10, .082, .055, 1), (.36, .35, .31, 1)


def _rust(N, P, tone, dark=1.0):
    """Colour of old rust: photographs mixed by noise."""
    a, b, c = N.img('Rust004_Color.jpg', P, .8), N.img('Rust003_Color.jpg', P, .7), N.img('Rust005_Color.jpg', P, .9)
    m, f = N.noise(P, 1.9, 5, .6), N.noise(P, 11, 5, .65)
    r = N.mix(a, b, N.step(m, .46, .62))
    r = N.mix(r, c, N.step(f, .5, .66, 0, .7))
    r = N.mix(r, (.028, .016, .011, 1), N.step(N.noise(P, 5.3, 6, .7), .56, .74, 0, .65))
    return N.n('HueSaturation', Hue=.503, Saturation=.88, Value=1.30 * dark, Fac=1.0, Color=r)


@once
def steel(color, rust=.35, wear=.4, streak=.5, dusty=.3, dust=SAND, rough=.5, foot=.5, letter=None, metal=0.0, bump=1.0, wet=None, bev=.009, oil=0.0):
    """Painted steel. rust, wear, streak, dusty, foot 0..1; letter = colour of a stencil on it; wet = height under which weed grows; oil = black grease."""
    N = Nodes('steel')
    P, G = N.n('NewGeometry', 0), N.n('NewGeometry', 1)
    tone = N.n('Attribute', 2, {'attribute_name': 'tone'})
    sep = N.t.nodes.new('ShaderNodeSeparateXYZ')
    N.t.links.new(G, sep.inputs[0])
    pos = N.t.nodes.new('ShaderNodeSeparateXYZ')
    N.t.links.new(P, pos.inputs[0])
    up, side, z = N.step(sep.outputs[2], .25, .85), N.inv(N.math('ABSOLUTE', sep.outputs[2])), pos.outputs[2]
    big, mid, fine = N.noise(P, .55, 3, .5), N.noise(P, 2.3, 5, .6), N.noise(P, 21, 5, .65)
    lum = N.grey(N.img('paint.jpg', P, .62, True))
    where = N.add(N.mul(big, .55), N.mul(mid, .45))
    paint = N.mix(color, tuple(min(1, x * 1.16 + .03) for x in color[:3]) + (1,), N.step(where, .35, .68))
    paint = N.mix(paint, tuple(x * .72 for x in color[:3]) + (1,), N.step(mid, .58, .8, 0, .55))
    paint = N.n('HueSaturation', Hue=.5, Saturation=.93, Fac=1.0, Color=paint, Value=N.add(.74, N.mul(lum, .42), N.mul(tone, .10)))
    paint = N.mix(paint, tuple(x * .55 + .16 for x in color[:3]) + (1,), N.mul(up, .32))
    if letter:
        paint = N.mix(paint, N.mix(letter, paint, .18), N.step(N.add(N.mul(lum, .7), N.mul(mid, .6)), .92, .72))
    spots, flake = N.grey(N.img('spots.jpg', P, .52, True)), N.grey(N.img('flake.jpg', P, .42, True))
    limit = N.math('SUBTRACT', 1.12, N.mul(N.add(rust, N.mul(N.math('SUBTRACT', where, .5), 1.7)), 1.0))
    r1 = N.step(N.math('SUBTRACT', spots, limit), -.05, .12)
    lim2 = N.math('SUBTRACT', 1.18, N.mul(N.add(wear, N.mul(N.math('SUBTRACT', where, .5), 2.2)), 1.0))
    r2 = N.step(N.math('SUBTRACT', flake, lim2), -.03, .07)
    bevn = N.n('Bevel', props={'samples': 6}, Radius=bev)
    turn = N.n('VectorMath', 1, {'operation': 'DOT_PRODUCT'}, i0=bevn, i1=G)
    edge = N.step(turn, .985, .84)
    chip = N.mul(edge, N.step(N.add(N.mul(mid, .55), N.mul(fine, .45)), .62 - .26 * wear, .70 - .26 * wear))
    ao = N.n('AmbientOcclusion', 1, {'samples': 8}, Distance=.16)
    cav = N.mul(N.step(ao, .62, .22), min(1, rust * 1.7), N.step(mid, .3, .55))
    low = N.mul(N.step(N.add(z, N.mul(mid, .9)), .95, .45), foot, N.step(fine, .38, .6))
    red = N.top(r1, r2, N.mul(chip, .95), N.mul(cav, .8), low)
    rc = _rust(N, P, tone)
    flow = N.add(N.mul(N.noise(N.scaled(P, 9, 9, .42), 1, 4, .6), .72), N.mul(N.noise(N.scaled(P, 26, 26, .8), 1, 3, .6), .28))
    s = N.mul(N.step(flow, .50, .72), side, streak, N.step(where, .36, .60, .25, 1))
    paint = N.mix(paint, N.mix((.13, .055, .022, 1), (.045, .032, .022, 1), N.step(fine, .4, .6)), N.mul(s, .78))
    paint = N.mix(paint, tuple(x * .35 for x in color[:3]) + (1,), N.mul(N.step(ao, .8, .3), .55))
    halo = N.mul(N.step(N.math('SUBTRACT', spots, limit), -.24, 0), N.inv(red), .45)
    paint = N.mix(paint, (.22, .10, .04, 1), halo)
    col = N.mix(paint, rc, red)
    bare = N.mul(chip, N.step(fine, .52, .62), wear)
    col = N.mix(col, (.30, .275, .25, 1), N.mul(bare, .8))
    d = N.mul(N.add(N.mul(up, .75), N.mul(N.step(ao, .75, .3), .35), N.mul(N.step(z, .9, .0), .35 if foot else 0), .12), dusty, N.step(N.noise(P, 1.4, 5, .6), .32, .66, .35, 1.25))
    d = N.math('MINIMUM', d, .92)
    col = N.mix(col, dust, d)
    ro = N.flat(N.add(rough - .06, N.mul(lum, .16)), N.add(.78, N.mul(fine, .2)), N.top(red, d))
    me = N.top(N.mul(bare, .85), N.mul(N.inv(N.top(red, d)), metal))
    if oil:
        q = N.mul(N.step(N.add(N.noise(N.scaled(P, 3, 3, 1.1), 1, 5, .6), N.mul(N.inv(ao), .25)), .66 - .3 * oil, .74 - .2 * oil), min(1, oil * 1.6))
        col = N.mix(col, (.012, .010, .009, 1), N.mul(q, .92))
        ro = N.flat(ro, .30, N.mul(q, .85))
    if wet is not None:
        q = N.step(N.add(z, N.mul(N.math('SUBTRACT', mid, .5), .5)), wet + .16, wet - .12)
        weed = N.mix((.020, .026, .010, 1), (.075, .078, .040, 1), fine)
        col = N.mix(col, weed, N.mul(q, .9))
        ro = N.flat(ro, .55, q)
        shell = N.mul(N.step(N.noise(P, 34, 2, .5), .60, .66), q)
        col = N.mix(col, (.36, .34, .28, 1), N.mul(shell, .75))
    h = N.add(N.mul(N.inv(red), .55), N.mul(N.grey(N.img('Rust005_Displacement.jpg', P, .9, True)), N.mul(red, .9)), N.mul(fine, .14), N.mul(lum, .10))
    nrm = N.n('Bump', Strength=min(1, .5 * bump), Distance=.006, Height=h, Normal=bevn)
    nrm = N.n('Bump', Strength=.35 * bump, Distance=.05, Height=N.mul(mid, .5), Normal=nrm)
    return N.out(col, N.math('ADD', ro, 0, True), me, nrm)


def rusty(rust=1.0, dusty=.25, dust=SAND, **kw):
    """Steel whose paint is gone."""
    return steel((.10, .065, .045, 1), rust=.62 + .5 * rust, wear=.9, streak=.6, dusty=dusty, dust=dust, rough=.7, **kw)


@once
def burnt(soot=.5, ash=.35, bev=.009, paint=None):
    """Steel after a fire: scale, soot, pale ash on what looks up."""
    N = Nodes('burnt')
    P, G = N.n('NewGeometry', 0), N.n('NewGeometry', 1)
    tone = N.n('Attribute', 2, {'attribute_name': 'tone'})
    sep = N.t.nodes.new('ShaderNodeSeparateXYZ')
    N.t.links.new(G, sep.inputs[0])
    up = N.step(sep.outputs[2], .2, .9)
    big, mid, fine = N.noise(P, .7, 4, .55), N.noise(P, 2.9, 5, .62), N.noise(P, 17, 6, .66)
    r = N.n('HueSaturation', Hue=.507, Saturation=.92, Value=1.45, Fac=1.0, Color=_rust(N, P, tone))
    r = N.mix(r, (.33, .135, .045, 1), N.step(N.add(N.mul(mid, .6), N.mul(fine, .4)), .50, .64, 0, .75))
    if paint:
        keep = N.mul(N.step(N.add(N.mul(big, .7), N.mul(mid, .3)), .52, .60), N.step(N.grey(N.img('flake.jpg', P, .42, True)), .62, .40))
        r = N.mix(r, N.mix(paint, tuple(x * .45 for x in paint[:3]) + (1,), N.step(mid, .4, .65)), N.mul(keep, .85))
    s = N.step(N.add(N.mul(N.noise(P, 1.1, 5, .6), .75), N.mul(fine, .25), N.mul(tone, .06)), .74 - .5 * soot, .84 - .5 * soot)
    col = N.mix(r, N.mix((.012, .011, .010, 1), (.045, .038, .033, 1), fine), N.mul(s, .93))
    a = N.mul(N.step(N.add(mid, N.mul(fine, .4)), .56, .86), N.add(.25, N.mul(up, .9)), ash)
    col = N.mix(col, (.33, .29, .25, 1), a)
    bevn = N.n('Bevel', props={'samples': 6}, Radius=bev)
    turn = N.n('VectorMath', 1, {'operation': 'DOT_PRODUCT'}, i0=bevn, i1=G)
    edge = N.mul(N.step(turn, .985, .84), N.step(fine, .4, .56))
    col = N.mix(col, (.34, .16, .075, 1), N.mul(edge, .6))
    ao = N.n('AmbientOcclusion', 1, {'samples': 8}, Distance=.2)
    col = N.mix(col, (.014, .011, .009, 1), N.step(ao, .75, .2, 0, .7))
    h = N.add(N.mul(N.grey(N.img('Rust005_Displacement.jpg', P, .8, True)), .9), N.mul(fine, .5))
    nrm = N.n('Bump', Strength=.5, Distance=.009, Height=h, Normal=bevn)
    return N.out(col, N.math('ADD', N.add(.74, N.mul(fine, .22)), 0, True), N.mul(edge, .3), nrm)


@once
def concrete(color=(.36, .34, .30, 1), dusty=.3, dust=SAND, foot=.5, wet=None, bev=.02, wear=.5, stain=.4):
    N = Nodes('concrete')
    P, G = N.n('NewGeometry', 0), N.n('NewGeometry', 1)
    sep = N.t.nodes.new('ShaderNodeSeparateXYZ')
    N.t.links.new(G, sep.inputs[0])
    pos = N.t.nodes.new('ShaderNodeSeparateXYZ')
    N.t.links.new(P, pos.inputs[0])
    up, side, z = N.step(sep.outputs[2], .25, .85), N.inv(N.math('ABSOLUTE', sep.outputs[2])), pos.outputs[2]
    mid, fine, big = N.noise(P, 1.7, 5, .6), N.noise(P, 16, 6, .7), N.noise(P, .5, 3, .5)
    photo = N.grey(N.img('concrete.jpg', P, .42))
    lum = N.step(photo, .16, .42)
    col = N.mix(tuple(x * .72 for x in color[:3]) + (1,), tuple(min(1, x * 1.22) for x in color[:3]) + (1,), N.add(N.mul(lum, .7), N.mul(fine, .35)))
    col = N.mix(col, tuple(x * .55 for x in color[:3]) + (1,), N.step(mid, .55, .78, 0, .6))
    bevn = N.n('Bevel', props={'samples': 6}, Radius=bev)
    turn = N.n('VectorMath', 1, {'operation': 'DOT_PRODUCT'}, i0=bevn, i1=G)
    chip = N.mul(N.step(turn, .985, .80), N.step(N.add(N.mul(mid, .5), N.mul(fine, .5)), .60 - .2 * wear, .66 - .2 * wear))
    pit = N.step(N.noise(P, 42, 2, .5), .68, .74)
    col = N.mix(col, tuple(min(1, x * 1.35 + .03) for x in color[:3]) + (1,), N.mul(chip, .8))
    col = N.mix(col, (.06, .055, .045, 1), N.mul(pit, .55))
    flow = N.noise(N.scaled(P, 7, 7, .4), 1, 5, .6)
    col = N.mix(col, (.085, .07, .05, 1), N.mul(N.step(flow, .5, .72), side, stain, .9))
    ao = N.n('AmbientOcclusion', 1, {'samples': 8}, Distance=.25)
    col = N.mix(col, (.06, .05, .038, 1), N.step(ao, .7, .2, 0, .6))
    d = N.math('MINIMUM', N.mul(N.add(N.mul(up, .7), N.mul(N.step(z, .5, .0), foot), .1), dusty, N.step(mid, .3, .65, .4, 1.3)), .9)
    col = N.mix(col, dust, d)
    ro = N.add(.80, N.mul(fine, .18))
    if wet is not None:
        q = N.step(N.add(z, N.mul(N.math('SUBTRACT', big, .5), .9), N.mul(N.math('SUBTRACT', fine, .5), .2)), wet + .3, wet - .3)
        weed = N.mix((.018, .024, .009, 1), (.070, .080, .030, 1), N.noise(P, 9, 5, .7))
        col = N.mix(col, weed, N.mul(q, .85))
        ro = N.flat(ro, .5, q)
        shell = N.mul(N.step(N.noise(P, 30, 2, .5), .58, .66), q)
        col = N.mix(col, (.33, .31, .25, 1), N.mul(shell, .7))
    h = N.add(N.mul(lum, .5), N.mul(fine, .5), N.mul(pit, -.8), N.mul(chip, -1.1))
    nrm = N.n('Bump', Strength=.55, Distance=.009, Height=h, Normal=bevn)
    return N.out(col, N.math('ADD', ro, 0, True), 0.0, nrm)


@once
def wood(color=(.30, .22, .14, 1), paint=None, peel=.4, dusty=.2, dust=MUD, boards=0.0, char=0.0, wet=None, bev=.006, grain=1.0):
    """Timber with its grain along the strip. boards = width of planks laid across the strip; paint peels off by `peel`; char = burnt."""
    N = Nodes('wood')
    P, G = N.n('NewGeometry', 0), N.n('NewGeometry', 1)
    uv = N.n('UVMap', props={'uv_map': 'metre'})
    tone = N.n('Attribute', 2, {'attribute_name': 'tone'})
    sep = N.t.nodes.new('ShaderNodeSeparateXYZ')
    N.t.links.new(uv, sep.inputs[0])
    if boards:
        q = N.math('DIVIDE', sep.outputs[1], boards)
        cell, fr = N.math('FLOOR', q), N.math('FRACT', q)
        tone = N.n('TexWhiteNoise', 0, {'noise_dimensions': '1D'}, W=cell)
        joint = N.step(N.math('ABSOLUTE', N.math('SUBTRACT', fr, .5)), .5 - .006 / boards, .5 - .001 / boards)
        c = N.t.nodes.new('ShaderNodeCombineXYZ')
        N.put(c.inputs[0], N.add(sep.outputs[0], N.mul(tone, 9.7)))
        N.put(c.inputs[1], N.add(sep.outputs[1], N.mul(tone, 3.1)))
        uv = c.outputs[0]
    else:
        joint = 0.0
    g1 = N.noise(N.scaled(uv, 1.6 * grain, 34 * grain, 1), 1, 6, .62)
    g2 = N.noise(N.scaled(uv, 5 * grain, 120 * grain, 1), 1, 4, .6)
    photo = N.grey(N.img('wood.jpg', N.scaled(uv, 1, 1, 1, PI / 2), .8, flat=True))
    lum = N.add(N.mul(N.step(photo, .05, .34), .5), N.mul(g1, .5))
    col = N.mix(tuple(x * .42 for x in color[:3]) + (1,), tuple(min(1, x * 1.35) for x in color[:3]) + (1,), N.step(lum, .22, .78))
    col = N.n('HueSaturation', Hue=.5, Saturation=N.add(.6, N.mul(tone, .5)), Value=N.add(.75, N.mul(tone, .5)), Fac=1.0, Color=col)
    mid, fine = N.noise(P, 2.6, 5, .6), N.noise(P, 19, 5, .65)
    crack = N.step(g1, .33, .26)
    left = 0.0
    if paint:
        keep = N.add(N.mul(mid, .5), N.mul(N.inv(crack), .2), N.mul(g2, .3), N.mul(tone, .12))
        left = N.step(keep, .30 + .42 * peel, .36 + .42 * peel)
        pc = N.mix(tuple(x * .7 for x in paint[:3]) + (1,), tuple(min(1, x * 1.12 + .02) for x in paint[:3]) + (1,), N.add(N.mul(mid, .7), N.mul(tone, .4)))
        col = N.mix(col, pc, left)
    sg = N.t.nodes.new('ShaderNodeSeparateXYZ')
    N.t.links.new(G, sg.inputs[0])
    pz = N.t.nodes.new('ShaderNodeSeparateXYZ')
    N.t.links.new(P, pz.inputs[0])
    side = N.inv(N.math('ABSOLUTE', sg.outputs[2]))
    flow = N.noise(N.scaled(P, 9, 9, .5), 1, 4, .6)
    col = N.mix(col, (.05, .033, .02, 1), N.mul(N.step(flow, .52, .74), side, .55))
    ao = N.n('AmbientOcclusion', 1, {'samples': 8}, Distance=.14)
    col = N.mix(col, (.025, .019, .013, 1), N.top(N.step(ao, .75, .2, 0, .75), N.mul(joint, .9)))
    col = N.mix(col, dust, N.math('MINIMUM', N.mul(N.add(N.mul(N.step(sg.outputs[2], .3, .9), .6), .15), dusty, N.step(mid, .35, .65, .3, 1.3)), .9))
    ro = N.flat(N.add(.76, N.mul(g1, .2)), .55, N.mul(left, .7) if paint else 0.0)
    if char:
        q = N.step(N.add(mid, N.mul(g1, .3)), .95 - .8 * char, 1.05 - .8 * char)
        col = N.mix(col, N.mix((.010, .009, .008, 1), (.05, .045, .042, 1), N.step(g2, .5, .7)), N.mul(q, .96))
    if wet is not None:
        q = N.step(N.add(pz.outputs[2], N.mul(N.math('SUBTRACT', mid, .5), .4)), wet + .14, wet - .10)
        col = N.mix(col, N.mix((.018, .024, .010, 1), (.07, .075, .035, 1), fine), N.mul(q, .9))
        ro = N.flat(ro, .5, q)
    bevn = N.n('Bevel', props={'samples': 6}, Radius=bev)
    h = N.add(N.mul(g1, .6), N.mul(g2, .25), N.mul(crack, -.7), N.mul(joint, -2.2), N.mul(left, .3) if paint else 0.0)
    return N.out(col, N.math('ADD', ro, 0, True), 0.0, N.n('Bump', Strength=.6, Distance=.005, Height=h, Normal=bevn))


@once
def plain(color, rough=.85, metal=0.0, spread=.35, scale=9.0, bump=.4, dusty=.15, dust=SAND, bev=.006, weave=0.0):
    """Rubber, rope, canvas, glass, coal: one colour with noise."""
    N = Nodes('plain')
    P, G = N.n('NewGeometry', 0), N.n('NewGeometry', 1)
    sep = N.t.nodes.new('ShaderNodeSeparateXYZ')
    N.t.links.new(G, sep.inputs[0])
    a, b = N.noise(P, scale, 5, .65), N.noise(P, scale * .18, 4, .55)
    f = N.add(N.mul(a, .5), N.mul(b, .5))
    col = N.mix(tuple(x * (1 - spread) for x in color[:3]) + (1,), tuple(min(1, x * (1 + spread)) for x in color[:3]) + (1,), N.step(f, .32, .68))
    ao = N.n('AmbientOcclusion', 1, {'samples': 8}, Distance=.12)
    col = N.mix(col, tuple(x * .3 for x in color[:3]) + (1,), N.step(ao, .7, .2, 0, .7))
    d = N.mul(N.add(N.mul(N.step(sep.outputs[2], .3, .9), .7), .12), dusty, N.step(b, .3, .7, .3, 1.3))
    col = N.mix(col, dust, N.math('MINIMUM', d, .9))
    h = a
    if weave:
        uv = N.n('UVMap', props={'uv_map': 'metre'})
        w = N.n('TexWave', 1, {'bands_direction': 'DIAGONAL'}, Vector=uv, Scale=weave, Distortion=0.0)
        h = N.add(N.mul(a, .3), w)
        col = N.mix(col, tuple(x * .45 for x in color[:3]) + (1,), N.step(w, .45, .1, 0, .7))
    bevn = N.n('Bevel', props={'samples': 6}, Radius=bev)
    return N.out(col, N.flat(rough, .92, N.math('MINIMUM', d, 1)), metal, N.n('Bump', Strength=bump, Distance=.006, Height=h, Normal=bevn))


def rubber(**kw):
    return plain((.018, .018, .019, 1), .86, dusty=.35, **kw)


def rope(**kw):
    return plain((.30, .23, .14, 1), .95, scale=30, weave=26, bump=.8, **kw)


def pane():
    return plain((.020, .026, .028, 1), .16, spread=.5, scale=2.5, bump=.05, dusty=.5)


def grating(mat_color=(.12, .10, .085, 1)):
    """Walkway of steel bars, drawn as slots."""
    return _grating(mat_color)


@once
def _grating(color):
    N = Nodes('grating')
    P = N.n('NewGeometry', 0)
    uv = N.n('UVMap', props={'uv_map': 'metre'})
    sep = N.t.nodes.new('ShaderNodeSeparateXYZ')
    N.t.links.new(uv, sep.inputs[0])

    def slot(x, pitch, wide):
        return N.step(N.math('ABSOLUTE', N.math('SUBTRACT', N.math('FRACT', N.math('DIVIDE', x, pitch)), .5)), .5 - wide, .5 - wide * .6)
    b = N.top(slot(sep.outputs[0], .034, .13), slot(sep.outputs[1], .10, .05))
    rc = _rust(N, P, 0.0)
    f = N.noise(P, 4, 5, .6)
    col = N.mix((.010, .009, .008, 1), N.mix(color, rc, N.step(f, .42, .58)), b)
    return N.out(col, .8, 0.0, N.n('Bump', Strength=.8, Distance=.01, Height=b))


def flange(s, p, n, r, mat, share='@flange', lods=2, t=.045, bolts=8):
    m = facing(p, n)
    s.put(lathe([(0, -t), (r * 1.75, -t), (r * 1.75, t), (0, t)], s.seg(16)).at(m), mat, lods, share)
    ring = [(math.cos(a) * r * 1.42, math.sin(a) * r * 1.42) for a in np.linspace(0, TAU, bolts + 1)[:-1]]
    s.detail(studs([(x, y, t) for x, y in ring], (0, 0, 1), min(.03, r * .2), .03, hexed=True).at(m), mat)


def handwheel(s, p, n, r, mat, share='@wheel', lods=2):
    m = facing(p, n)
    k_ = (28, 10, 6, 6)[s.lod + 1]
    s.put(tube([(math.cos(a) * r, math.sin(a) * r, 0) for a in np.linspace(0, TAU, k_ + 1)[:-1]], r * .08, 8 if s.lod < 0 else 3, closed=True).at(m), mat, lods, share)
    s.put(s._one([tube([(0, 0, 0), (math.cos(a) * r, math.sin(a) * r, 0)], r * .055, 8 if s.lod < 0 else 3, caps=(False, False)) for a in (0, TAU / 3, TAU * 2 / 3)]).at(m), mat, 1, share + 's')


def gauge(s, p, n, r, mat, share='@gauge'):
    m, ink = facing(p, n), plain((.01, .01, .01, 1), .5)
    s.put(lathe([(0, -.04), (r, -.04), (r, .035), (r * .86, .035), (r * .86, .028), (0, .028)] if s.lod < 0 else [(0, -.04), (r, -.04), (r, .035), (0, .035)], s.seg(10)).at(m), mat, 2, share, 1.5)
    s.detail(disc(r * .86, .004, 20).at(m, T(0, 0, .033)), plain(hexa(0xd8d2bd), .5, spread=.1))
    s.detail(box(0, r * .30, .036, r * .07, r * .62, .003).at(m, R('Z', -50)), ink)
    s.detail(total([box(r * .7, 0, .036, r * .16, r * .035, .003).at(R('Z', math.degrees(a))) for a in np.linspace(-.7, PI + .7, 9)]).merged().at(m), ink)


def gate_valve(s, p, axis, r, iron, red, turn=(0, 0, 1), share='@gv', lods=2, stem=.62):
    """Gate valve on a pipe of radius r that runs along `axis`; the wheel looks along `turn`."""
    m = basis(p, axis, turn)
    L = r * 2.6
    if s.lod == 2 and lods == 3:
        s.put(tube([m @ Vector((-L, 0, 0)), m @ Vector((L, 0, 0))], r * 1.55, 4, caps=(False, False)), red, 3, share + 'b')
        return s.put(tube([m @ Vector((0, 0, r)), m @ Vector((0, 0, r * 2.7)), m @ Vector((0, 0, r * 4.4))], [r * 1.3, r * 1.3, r * .3], 4, caps=(False, False)), red, 3, share + 'n')
    s.put(lathe([(r * 1.7, -L), (r * 1.7, -L + r * .35), (r * 1.15, -L + r * .5), (r * 1.45, 0), (r * 1.15, L - r * .5), (r * 1.7, L - r * .35), (r * 1.7, L)] if s.lod < 1 else [(r * 1.7, -L), (r * 1.4, 0), (r * 1.7, L)], s.seg(11)).at(m, R('Y', 90)), red, lods, share + 'b')
    s.put(total([lathe([(r * 1.7, 0), (0, 0)], s.seg(11)).at(m, R('Y', 90 * d), T(0, 0, L)) for d in (1, -1)]).merged(), red, lods, share + 'e')
    s.put(lathe([(r * 1.05, 0), (r * 1.0, r * 2.1), (r * 1.45, r * 2.1), (r * 1.45, r * 2.6), (r * .5, r * 2.8), (r * .42, r * 3.6), (0, r * 3.6)] if s.lod < 1 else [(r * 1.05, 0), (r * 1.45, r * 2.6), (r * .42, r * 3.6), (0, r * 3.6)], s.seg(10)).at(m), red, lods, share + 'n')
    s.put(tube([m @ Vector((0, 0, r * 3.4)), m @ Vector((0, 0, r * 3.4 + stem * r * 4))], r * .16, s.seg(6, 3)), iron, lods, share + 's')
    handwheel(s, m @ Vector((0, 0, r * 3.6 + stem * r * 2.2)), m.to_3x3() @ Vector((0, 0, 1)), r * 1.7, red, share + 'w', lods)


def panel(s, body, small, where, wide, base, ink, share, high=.42, turn=0.0, r=None, axis='X', lods=2, res=2.0, rust=.35, lay=None):
    """Painted sign with stencilled words, flat at the frame `where` or bent round a drum (`where` = centre, `turn` = angle)."""
    on = steel(hexa(base), rust=rust, wear=rust, streak=.5, dusty=.3)
    print_ = steel(hexa(base), rust=rust, wear=rust, streak=.5, dusty=.3, letter=hexa(ink))
    at = (lambda g, z: g.map(on_cylinder(r, axis, where, turn, .006 + z))) if r else (lambda g, z: g.at(where, T(0, 0, .006 + z)))
    n = (s.seg(5, 1), 1) if r and axis == 'Z' else (1, s.seg(5, 1)) if r else (1, 1)
    s.put(at(sheet(lambda a, b: np.c_[(a - .5) * wide, (b - .5) * wide * high, 0 * a], *n, thick=.01), 0), on, lods, share, res, lone=True)
    if s.lod < 0:
        t = text(body, 1, cut=0)
        w = np.ptp(t.v[:, 0])
        size = min(wide * .84 / w, wide * high * (.62 if small else .8))
        s.detail(at(text(body, size, cut=wide / 24, bold=.018).at(T(0, wide * high * (.12 if small else 0), 0)), .004), print_, lone=True)
        if small:
            s.detail(at(text(small, wide * high * .17, cut=wide / 24).at(T(0, -wide * high * .34, 0)), .004), print_, lone=True)


def mast(s, at, n, levels, leg, brace, mat, share='@mast', style='X', sub=1, horiz=True, lods=3, fat=1.3, joints=(), far=None, skip=()):
    """Lattice with n corner posts. at(i, f) = corner i at height f, levels = heights of the panel points, joints = heights where the posts bend."""
    if s.lod == 2 and far:
        levels = far
    c = lambda i, f: Vector(at(i % n, f))
    mid = lambda f: sum((c(q, f) for q in range(n)), Vector()) / n
    ends = [levels[0], *joints, levels[-1]] if s.lod == 2 and sub == 1 else levels
    for j, (f, g) in enumerate(zip(ends, ends[1:])):
        for i in range(n):
            a, b = c(i, f), c(i, g)
            x = (b - a).normalized()
            d1, d2 = (c(i + 1, f) - a).normalized(), (c(i - 1, f) - a).normalized()
            up = d1 if (d1 - x * d1.dot(x)).cross(x).dot(d2) > 0 else d2
            s.strut(a, b, leg, mat, f'{share}L{j % 2}', leg * .12, up, lods, sub=sub, fat=fat)
    for j, (f, g) in enumerate(zip(levels, levels[1:])):
        for i in range(n):
            if (i, j) in skip:
                continue
            a, b = c(i, f), c(i, g)
            out = (a + c(i + 1, f)) / 2 - mid(f)
            if horiz:
                s.strut(b, c(i + 1, g), brace, mat, f'{share}H', brace * .13, out, lods, sub=sub, fat=fat, thin=True)
            if style == 'X' or (j + i) % 2:
                s.strut(a, c(i + 1, g), brace, mat, f'{share}A', brace * .13, out, lods, sub=sub, fat=fat, thin=True)
            if style == 'X' or not (j + i) % 2:
                s.strut(c(i + 1, f), b, brace, mat, f'{share}B', brace * .13, out, lods, sub=sub, fat=fat, thin=True)


def platform(s, r0, r1, z, a0, a1, mat, share='@plat', n=16, bracket=True, rail=True, lods=3, centre=(0, 0)):
    """Ring walk between two angles (degrees) with brackets under it and a handrail."""
    k_ = s.seg(n, 5)
    A = np.radians(np.linspace(a0, a1, k_ + 1))
    cx, cy = centre
    s.put(sheet(lambda u, v: np.c_[cx + np.cos(np.radians(a0 + (a1 - a0) * u)) * (r1 + (r0 - r1) * v), cy + np.sin(np.radians(a0 + (a1 - a0) * u)) * (r1 + (r0 - r1) * v), 0 * u + z], k_, 1, thick=.05, rim=s.lod < 1), grating(), lods, share)
    edge = [(cx + math.cos(a) * r1, cy + math.sin(a) * r1, z) for a in A]
    s.put(sheet(lambda u, v: np.c_[cx + np.cos(np.radians(a0 + (a1 - a0) * u)) * (r1 + .01), cy + np.sin(np.radians(a0 + (a1 - a0) * u)) * (r1 + .01), z - .10 + .14 * v], k_, 1), mat, 2, share + 'e')
    if bracket:
        m = max(2, round(abs(a1 - a0) / 60))
        for i in range(m + 1):
            a = math.radians(a0 + (a1 - a0) * (i + .02) / (m + .04))
            f = lambda r, h: (cx + math.cos(a) * r, cy + math.sin(a) * r, z + h)
            s.strut(f(r0 - .03, -.09), f(r1 - .02, -.09), .07, mat, share + 'b', lods=2)
            s.strut(f(r0 - .03, -.80), f(r1 - .12, -.10), .07, mat, share + 'c', lods=2)
    if rail:
        full = abs(a1 - a0) > 359
        s.rail(edge[:-1] if full else edge, mat, closed=full, share=share + 'r', gap=1.2)


def on_cylinder(r, axis='X', centre=(0, 0, 0), turn=0.0, lift=.004):
    """Lays a flat piece (x along, y up, z off) on a cylinder. axis X: y runs around it, starting at `turn` degrees above -Y. axis Z: x runs around it, starting at `turn` degrees from +X."""
    def fn(v):
        q = np.empty_like(v)
        if axis == 'X':
            a = math.radians(turn) + v[:, 1] / r
            q[:, 0] = v[:, 0]
            q[:, 1] = -np.cos(a) * (r + v[:, 2] + lift)
            q[:, 2] = np.sin(a) * (r + v[:, 2] + lift)
        else:
            a = math.radians(turn) + v[:, 0] / r
            q[:, 0] = np.cos(a) * (r + v[:, 2] + lift)
            q[:, 1] = np.sin(a) * (r + v[:, 2] + lift)
            q[:, 2] = v[:, 1]
        return q + np.array(centre)
    return fn


def bend(z0, angle, axis='Y', length=6.0, twist=0.0, at=(0, 0)):
    """Buckles what is above z0: the axis turns by `angle` degrees over `length` metres and then goes on straight."""
    A = math.radians(angle)

    def fn(v):
        x, y, z = v[:, 0] - at[0], v[:, 1] - at[1], v[:, 2]
        if axis == 'X':
            x, y = y, -x
        t = np.clip((z - z0) / length, 0, 1)
        a = A * t
        over = np.maximum(z - z0 - length, 0)
        rad = length / A if abs(A) > 1e-4 else 1e9
        cx = np.where(z > z0, rad * (1 - np.cos(a)) + np.sin(A) * over, 0)
        cz = np.where(z > z0, z0 + rad * np.sin(a) + np.cos(A) * over, z)
        tw = math.radians(twist) * t
        x, y = x * np.cos(tw) - y * np.sin(tw), x * np.sin(tw) + y * np.cos(tw)
        nx, nz = cx + x * np.cos(a), cz - x * np.sin(a)
        if axis == 'X':
            nx, y = -y, nx
        return np.c_[nx + at[0], y + at[1], nz]
    return fn


def chain(*fns):
    def fn(v):
        for f in fns:
            v = f(v)
        return v
    return fn


def crumple(amount, size=.8, seed=0, floor=None):
    def fn(v):
        q = v + amount * np.c_[wave(v, size, seed), wave(v, size, seed + 1), wave(v, size, seed + 2)]
        if floor is not None:
            q[:, 2] = np.maximum(q[:, 2], floor)
        return q
    return fn


def crease(amount, size=.8, seed=0):
    """Sharp folds of beaten sheet metal."""
    def fn(v):
        f = lambda i: 1 - 2.4 * np.abs(wave(v, size, seed + i))
        return v + amount * np.c_[f(0), f(1), f(2)]
    return fn


def ripped(prof, opening, cut, nu, nv, thick, turn=0.0, lean=1.15, dent=None, rim=True):
    """A drum along X slit open at its top and spread like a sheet. prof = [(x, r), ...]; opening(x) 0..1; cut(x) = part of the girth that is missing."""
    prof = np.array(prof, float)
    ln = np.r_[0, np.cumsum(np.hypot(*np.diff(prof, axis=0).T))]

    def fn(u, v):
        U, V = u.reshape(nu + 1, nv + 1), v.reshape(nu + 1, nv + 1)
        out = np.zeros((nu + 1, nv + 1, 3))
        for j in range(nv + 1):
            d = V[0, j] * ln[-1]
            x, r = np.interp(d, ln, prof[:, 0]), max(.02, np.interp(d, ln, prof[:, 1]))
            o, c = float(opening(x)), float(cut(x))
            s = (U[:, j] - .5) * (1 - c) * TAU * r
            q = np.linspace(-PI * r, PI * r, 241)
            bow = (1 - o * lean * smooth(.12, .8, np.abs(q) / (PI * r))) / r
            head = np.r_[0, np.cumsum((bow[1:] + bow[:-1]) / 2 * np.diff(q))]
            head -= head[120]
            y, z = np.r_[0, np.cumsum(np.cos((head[1:] + head[:-1]) / 2) * np.diff(q))], np.r_[0, np.cumsum(np.sin((head[1:] + head[:-1]) / 2) * np.diff(q))]
            y, z = y - y[120], z - z[120] - r
            out[:, j] = np.c_[np.full(nu + 1, x), np.interp(s, q, y), np.interp(s, q, z)]
        p = out.reshape(-1, 3)
        return dent(p) if dent else p
    return sheet(fn, nu, nv, thick=thick, rim=rim).at(R('X', turn))


def ground_out(sink=0.0):
    """Nothing below the ground."""
    def fn(v):
        v[:, 2] = np.maximum(v[:, 2], -sink)
        return v
    return fn
