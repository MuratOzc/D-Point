"""Parts of cockpits, modelled in Blender. Frame of the game: x left, y up, z ahead, metres.

A part is a `P`: its origin is its foot, +y points away from the surface it is screwed to. Place it with `.on(point, normal, ahead)`,
or with `.move()`, `.turn()`. `Cabin` collects parts, bakes the light and writes the file; see fw190a8.py for a whole aircraft.
"""
import collections
import json
import math
import subprocess
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
LABELS = json.loads((Path(__file__).parent / 'labels.json').read_text())
PAINT, METAL, LEATHER, CLOTH, BAKE, TRIM, PRINT = range(7)
REPEAT = {PAINT: .42, METAL: .22, LEATHER: .16, CLOTH: .14, BAKE: .16}
TAU = math.tau
_rng = np.random.default_rng(190)


def srgb(h):
    c = np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255
    return tuple(np.where(c < .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4))


class S:
    """What a face is made of: layer of the sheets, tint, and whether its paint is worn."""
    def __init__(self, layer, tint=0xffffff, wear=0.0):
        self.layer, self.hex, self.tint, self.wear = layer, tint, srgb(tint), wear

    def worn(self, k=1.0):
        return S(self.layer, self.hex, k)


GREY, DARK, BLACK = S(PAINT, 0x5b6063), S(PAINT, 0x3e4244), S(PAINT, 0x27292a)
STEEL, ALU, BRASS = S(METAL, 0x8d8f8e), S(METAL, 0xb4b7b6), S(METAL, 0x9a8156)
BAKELITE, RUBBER = S(BAKE, 0x1d1c1b), S(BAKE, 0x232323)
RED, YELLOW, BLUE = S(PAINT, 0x9c2219), S(PAINT, 0xc89a28), S(PAINT, 0x2d5f96)
HIDE, PADDING, CANVAS, WEB = S(LEATHER, 0x5d3f29), S(LEATHER, 0x59604f), S(CLOTH, 0x6c6a4f), S(TRIM, 0x968866)


class P:
    def __init__(self, v=(), f=(), uv=(), mat=()):
        self.v, self.f, self.uv, self.mat = np.array(v, float).reshape(-1, 3), [tuple(q) for q in f], list(uv), list(mat)

    def __add__(self, o):
        n = len(self.v)
        return P(np.vstack([self.v, o.v]), self.f + [tuple(i + n for i in q) for q in o.f], self.uv + o.uv, self.mat + o.mat)

    def map(self, m):
        a = np.array(m)
        out = P(self.v @ a[:3, :3].T + a[:3, 3], self.f, self.uv, self.mat)
        if np.linalg.det(a[:3, :3]) < 0:
            out.f = [q[::-1] for q in out.f]
            out.uv = [u[::-1] for u in out.uv]
        return out

    def move(self, x=0., y=0., z=0.):
        return self.map(Matrix.Translation((x, y, z)))

    def turn(self, axis, deg):
        return self.map(Matrix.Rotation(math.radians(deg), 4, axis.upper()))

    def scale(self, x, y=None, z=None):
        return self.map(Matrix.Diagonal((x, x if y is None else y, x if z is None else z, 1)))

    def mirror(self):
        return self.map(Matrix.Diagonal((-1, 1, 1, 1)))

    def on(self, at, up=(0, 1, 0), ahead=(0, 0, 1)):
        return self.map(basis(at, up, ahead))

    def tint(self, s):
        self.mat = [S(s.layer, s.hex, m.wear) for m in self.mat]
        return self

    def project(self):
        """Flat texture coordinates by the main direction of each face, in metres of the part."""
        off = _rng.random(2)
        self.uv = []
        for q, m in zip(self.f, self.mat):
            p = self.v[list(q)]
            n = np.abs(newell(p))
            a = int(n.argmax())
            i, j = ((2, 1), (0, 2), (0, 1))[a]
            r = REPEAT.get(m.layer, .3)
            self.uv.append([(p[k, i] / r + off[0], p[k, j] / r + off[1]) for k in range(len(q))])
        return self


def newell(p):
    n = np.zeros(3)
    for a, b in zip(p, np.roll(p, -1, 0)):
        n += np.cross(a, b)
    return n / (np.linalg.norm(n) or 1)


def unit(a):
    a = np.array(a, float)
    return a / (np.linalg.norm(a) or 1)


def basis(at, up, ahead=(0, 0, 1)):
    """Matrix whose y axis is `up` and whose z axis leans to `ahead`."""
    y = unit(up)
    x = np.cross(y, np.array(ahead, float))
    x = unit(x if np.linalg.norm(x) > 1e-5 else np.cross(y, (1, 0, 0)))
    z = np.cross(x, y)
    m = np.eye(4)
    m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, y, z, at
    return m


def every(parts):
    out = P()
    parts = [p for p in parts if len(p.v)]
    n, vs = 0, []
    for p in parts:
        vs.append(p.v)
        out.f += [tuple(i + n for i in q) for q in p.f]
        out.uv += p.uv
        out.mat += p.mat
        n += len(p.v)
    if vs:
        out.v = np.vstack(vs)
    return out


def box(w, h, d, s=GREY, b=.0015, seg=1, foot=True):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Diagonal((w, h, d, 1)))
    b = min(b, w * .3, h * .3, d * .3)
    new = set()
    if b > 0:
        new = set(bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=seg, profile=.5, affect='EDGES')['faces'])
    p = from_bm(bm, lambda f: s.worn() if f in new else s)
    return (p.move(0, h / 2, 0) if foot else p).project()


def from_bm(bm, mat):
    bm.verts.ensure_lookup_table()
    bm.verts.index_update()
    p = P([v.co[:] for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], [], [mat(f) for f in bm.faces])
    bm.free()
    return p


def lathe(prof, s=GREY, n=16, worn=()):
    """Turned about y; prof = [(radius, height), ...] from the foot outside up to the middle. `worn` names the bands whose paint is off, `s` may be a list, one for each band."""
    v, f, mat, rings = [], [], [], []
    for r, y in prof:
        if r < 1e-6:
            rings.append([len(v)])
            v.append((0, y, 0))
        else:
            rings.append(list(range(len(v), len(v) + n)))
            v += [(math.cos(i / n * TAU) * r, y, math.sin(i / n * TAU) * r) for i in range(n)]
    for k in range(len(prof) - 1):
        a, b = rings[k], rings[k + 1]
        m = s[k] if isinstance(s, (list, tuple)) else s
        if k in worn:
            m = m.worn()
        for i in range(n):
            j = (i + 1) % n
            q = (a[i % len(a)], b[i % len(b)], b[j % len(b)], a[j % len(a)])
            q = tuple(dict.fromkeys(q))
            if len(q) > 2:
                f.append(q)
                mat.append(m)
    return P(v, f, [], mat).project()


def cyl(r, h, s=GREY, n=16, b=.001):
    b = min(b, r * .4, h * .4)
    return lathe([(r, 0), (r, h - b), (r - b, h), (0, h)], s, n, (1,))


def cap(p, r, y, key, n=16, dome=0., spin=0.):
    """A round print on top of a turned part."""
    l = LABELS[key]
    v, uv = [(0, y + dome, 0)], [((l['u0'] + l['u1']) / 2, (l['v0'] + l['v1']) / 2)]
    for i in range(n):
        a = i / n * TAU
        v.append((math.cos(a) * r, y, math.sin(a) * r))
        q = a + spin
        uv.append((uv[0][0] - math.cos(q) * (l['u1'] - l['u0']) / 2 * .97, uv[0][1] + math.sin(q) * (l['v1'] - l['v0']) / 2 * .97))
    f = [(0, 1 + (i + 1) % n, 1 + i) for i in range(n)]
    return p + P(v, f, [[uv[i] for i in q] for q in f], [S(PRINT)] * n)


def fillet(pts, r, n=4):
    """Rounds the corners of a closed outline; r is one radius or one for each point."""
    out, k = [], len(pts)
    for i, p in enumerate(pts):
        p, a, b = np.array(p, float), np.array(pts[i - 1], float), np.array(pts[(i + 1) % k], float)
        q = r[i] if isinstance(r, (list, tuple)) else r
        u, w = unit(a - p), unit(b - p)
        ang = math.acos(max(-1, min(1, float(u @ w))))
        if q <= 0 or ang > 3.05:
            out.append(tuple(p))
            continue
        d = min(q / math.tan(ang / 2), .49 * np.linalg.norm(a - p), .49 * np.linalg.norm(b - p))
        q = d * math.tan(ang / 2)
        c = p + unit(u + w) * q / math.sin(ang / 2)
        s, e = p + u * d - c, p + w * d - c
        t = math.acos(max(-1, min(1, float(s @ e) / (q * q))))
        for j in range(n + 1):
            x = j / n
            out.append(tuple(c + (s * math.sin((1 - x) * t) + e * math.sin(x * t)) / math.sin(t)))
    return out


def rect(w, d, r=0., x=0., y=0., n=4):
    q = [(x - w / 2, y - d / 2), (x + w / 2, y - d / 2), (x + w / 2, y + d / 2), (x - w / 2, y + d / 2)]
    return fillet(q, r, n) if r else q


def ring(r, x=0., y=0., n=20):
    return [(x + math.cos(i / n * TAU) * r, y + math.sin(i / n * TAU) * r) for i in range(n)]


def plate(outline, holes=(), th=.0015, s=GREY, b=.0008, dice=0., seg=1):
    """Sheet metal: an outline in (x, z), holes, thickness upwards, bevelled rims. `dice` cuts large sheets so that baked shade has points to live on."""
    cu = bpy.data.curves.new('plate', 'CURVE')
    cu.dimensions, cu.fill_mode, cu.extrude, cu.bevel_depth, cu.bevel_resolution, cu.offset = '2D', 'BOTH', max(1e-5, th / 2 - b), b, seg - 1, -b
    for pts in (outline, *holes):
        sp = cu.splines.new('POLY')
        sp.points.add(len(pts) - 1)
        for q, (x, y) in zip(sp.points, pts):
            q.co = (x, y, 0, 1)
        sp.use_cyclic_u = True
    ob = bpy.data.objects.new('plate', cu)
    me = bpy.data.meshes.new_from_object(ob)
    bm = bmesh.new()
    bm.from_mesh(me)
    bpy.data.objects.remove(ob)
    bpy.data.curves.remove(cu)
    bpy.data.meshes.remove(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.dissolve_limit(bm, angle_limit=.01, verts=bm.verts, edges=bm.edges)
    bm.normal_update()
    if dice:
        co = np.array([v.co[:2] for v in bm.verts])
        for a in (0, 1):
            lo, hi = co[:, a].min(), co[:, a].max()
            for k in range(1, max(1, math.ceil((hi - lo) / dice))):
                at, no = [0, 0, 0], [0, 0, 0]
                at[a], no[a] = lo + (hi - lo) * k / math.ceil((hi - lo) / dice), 1
                bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=at, plane_no=no)
    bm.normal_update()
    p = from_bm(bm, lambda f: s.worn() if .15 < abs(f.normal.z) < .97 else s)
    m = np.eye(4)
    m[:3, :3] = [[1, 0, 0], [0, 0, 1], [0, 1, 0]]
    q = p.map(m)
    return q.move(0, th / 2, 0).project()


def spline(pts, step=.012, closed=False):
    """A smooth line through points, in even steps."""
    p = [np.array(q, float) for q in pts]
    p = [p[-1], *p, p[0], p[1]] if closed else [2 * p[0] - p[1], *p, 2 * p[-1] - p[-2]]
    out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        n = max(2, math.ceil(np.linalg.norm(c - b) / step))
        ta, tb = (c - a) / 2, (d - b) / 2
        for i in range(n):
            t = i / n
            out.append((2 * t ** 3 - 3 * t * t + 1) * b + (t ** 3 - 2 * t * t + t) * ta + (3 * t * t - 2 * t ** 3) * c + (t ** 3 - t * t) * tb)
    if not closed:
        out.append(p[-2])
    return out


def polyline(pts, step=.03):
    out = []
    for a, b in zip(pts, pts[1:]):
        a, b = np.array(a, float), np.array(b, float)
        n = max(1, math.ceil(np.linalg.norm(b - a) / step))
        out += [a + (b - a) * i / n for i in range(n)]
    return out + [np.array(pts[-1], float)]


def sweep(path, sec, s=GREY, up=None, worn=(), closed=False, ends=True, strip=None, sizes=None, round_=False):
    """Draws a closed section [(a, b), ...] along a path; b points to `up` (one vector or one for each point), a to the side. `strip` lays a strip of the trim sheet along it, `sizes` scales the section on the way, `s` may be a list, one for each side."""
    p = np.array(path, float)
    n, m = len(p), len(sec)
    t = np.gradient(p, axis=0)
    if closed:
        t = np.roll(p, -1, 0) - np.roll(p, 1, 0)
    t = np.array([unit(q) for q in t])
    if up is None:
        u = unit(np.cross(t[0], (0, 1, 0) if abs(t[0][1]) < .9 else (1, 0, 0)))
        ups = []
        for q in t:
            u = unit(u - q * (u @ q))
            ups.append(u)
    else:
        given = np.broadcast_to(np.array(up, float), (n, 3))
        ups = [unit(g - q * (g @ q)) for g, q in zip(given, t)]
    v = []
    for i in range(n):
        side, k = np.cross(ups[i], t[i]), 1 if sizes is None else sizes[i]
        v += [p[i] + side * a * k + ups[i] * b * k for a, b in sec]
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    sq = np.array([*sec, sec[0]], float)
    around = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(sq, axis=0), axis=1))])
    f, uv, mat = [], [], []
    off = _rng.random(2)
    rows = n if closed else n - 1
    total = run[-1] + (np.linalg.norm(p[0] - p[-1]) if closed else 0)
    for i in range(rows):
        j = (i + 1) % n
        x0, x1 = run[i], run[i + 1] if i + 1 < n else total
        for k in range(m):
            l = (k + 1) % m
            sk = s[k] if isinstance(s, (list, tuple)) else s
            f.append((i * m + k, j * m + k, j * m + l, i * m + l))
            mat.append(sk.worn() if k in worn else sk)
            if strip and sk.layer == TRIM:
                q = LABELS[strip]
                a0, a1 = (around[k] / around[-1], around[k + 1] / around[-1]) if round_ else (0, 1) if k == 0 else (1, 0) if k == 2 else (0, .06)
                v0, v1 = (q['v0'] + (q['v1'] - q['v0']) * (.02 + .96 * a) for a in (a0, a1))
                uv.append([(x0 / q['long'], v0), (x1 / q['long'], v0), (x1 / q['long'], v1), (x0 / q['long'], v1)])
            else:
                r = REPEAT.get(sk.layer, .3)
                uv.append([(x0 / r + off[0], around[k] / r + off[1]), (x1 / r + off[0], around[k] / r + off[1]), (x1 / r + off[0], around[k + 1] / r + off[1]), (x0 / r + off[0], around[k + 1] / r + off[1])])
    turned = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(sec, [*sec[1:], sec[0]])) > 0
    if turned:
        f, uv = [q[::-1] for q in f], [q[::-1] for q in uv]
    if ends and not closed:
        first, last = list(range(m)), list(range((n - 1) * m, n * m))
        for q in (first[::-1], last) if turned else (first, last[::-1]):
            f.append(q)
            sk = s[0] if isinstance(s, (list, tuple)) else s
            mat.append(S(BAKE, sk.hex) if sk.layer == TRIM else sk)
            uv.append([(sec[i % m][0] / .2 + off[0], sec[i % m][1] / .2 + off[1]) for i in q])
    return P(v, f, uv, mat)


def circle(r, n=8):
    return [(math.cos(i / n * TAU) * r, math.sin(i / n * TAU) * r) for i in range(n)]


def tube(pts, r, s=STEEL, n=8, step=.02, strip=None, smooth=True, ends=True):
    return sweep(spline(pts, step) if smooth else pts, circle(r, n), s, strip=strip, round_=True, ends=ends)


def bar(w, h, b=.001):
    """Section of a flat bar with broken edges; sides 1, 3, 5, 7 are the edges."""
    x, y = w / 2, h / 2
    return [(-x + b, -y), (x - b, -y), (x, -y + b), (x, y - b), (x - b, y), (-x + b, y), (-x, y - b), (-x, -y + b)]


EDGES = (1, 3, 5, 7)


def grid(fn, nu, nv, s, uv=None, both=0.):
    """A sheet given by fn(u, v), u and v from 0 to 1; `both` gives it a back that many metres behind."""
    v = [fn(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
    f = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i) for j in range(nv) for i in range(nu)]
    p = P(v, f, [], [s] * len(f))
    a = np.array(v).reshape(nv + 1, nu + 1, 3)
    wu = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(a, axis=1), axis=2).mean(0))])
    wv = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(a, axis=0), axis=2).mean(1))])
    r, off = REPEAT.get(s.layer, .3), _rng.random(2)
    at = lambda i, j: uv(i / nu, j / nv) if uv else (wu[i] / r + off[0], wv[j] / r + off[1])
    p.uv = [[at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)] for j in range(nv) for i in range(nu)]
    if both:
        n = vertex_normals(p)
        back = P(p.v - n * both, [q[::-1] for q in p.f], [q[::-1] for q in p.uv], p.mat)
        p = p + back
    return p


def vertex_normals(p):
    n = np.zeros_like(p.v)
    for q in p.f:
        n[list(q)] += newell(p.v[list(q)])
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def rivet(r=.0026, s=GREY):
    return lathe([(r, 0), (r * .74, r * .42), (0, r * .58)], s, 6, (1,))


def screw(r=.0042, washer=False, key='screw'):
    p = lathe([(r, 0), (r, r * .32)], S(METAL, 0x7a6c5a), 8)
    p = cap(p, r, r * .32, key, 8, r * .16, float(_rng.random() * TAU))
    return p.move(0, .0008, 0) + lathe([(r * 1.6, 0), (r * 1.6, .0008), (r * .9, .0008)], STEEL, 10) if washer else p


def row(part, a, b, step, up=(0, 1, 0), inset=True):
    """The same small part in even steps along a line."""
    a, b = np.array(a, float), np.array(b, float)
    l = np.linalg.norm(b - a)
    n = max(1, round(l / step))
    at = [(i + .5) / n for i in range(n)] if inset else [i / n for i in range(n + 1)]
    m = basis((0, 0, 0), up, b - a)
    one = [part() if callable(part) else part for _ in at]
    return every([q.map(m).move(*(a + (b - a) * t)) for q, t in zip(one, at)])


def label(key, th=.0008, size=1.3):
    """A printed plate lying on a surface, read with +z as its top."""
    l = LABELS[key]
    w, h, b = l['w'] * size, l['h'] * size, .0004
    x, z = w / 2, h / 2
    v = [(-x, 0, -z), (x, 0, -z), (x, 0, z), (-x, 0, z), (-x + b, th, -z + b), (x - b, th, -z + b), (x - b, th, z - b), (-x + b, th, z - b)]
    top = [(l['u1'], l['v0']), (l['u0'], l['v0']), (l['u0'], l['v1']), (l['u1'], l['v1'])]
    side = [(l['u0'] + .002, l['v0'] + .002)] * 4
    f = [(7, 6, 5, 4)] + [((i + 1) % 4, i, 4 + i, 4 + (i + 1) % 4) for i in range(4)]
    return P(v, f, [top[::-1]] + [side] * 4, [S(PRINT)] * 5)


def lamp(key='lampred', r=.006):
    p = lathe([(r * 1.5, 0), (r * 1.5, .003), (r * 1.3, .004), (r, .004)], BLACK, 12, (1,))
    return cap(p, r, .004, key, 12, r * .5)


def button(r=.007, s=BAKELITE, h=.006):
    return lathe([(r * 1.5, 0), (r * 1.5, .002), (r * 1.1, .0026)], BLACK, 14, (1,)) + lathe([(r, .001), (r, h - .001), (r * .86, h), (0, h * .92)], s, 14, (1,))


def toggle(lean=25, s=ALU):
    foot = lathe([(.0085, 0), (.0085, .002), (.006, .0028), (.0055, .007), (.0036, .0075)], STEEL, 12)
    arm = lathe([(.0018, 0), (.0021, .012), (.0034, .019), (.0030, .0225), (0, .0238)], s, 10).turn('x', lean).move(0, .006, 0)
    return foot + arm


def switch_box(w, d, h=.012, s=BLACK, screws=True):
    p = plate(rect(w, d, .006), (), h, s, .0014)
    if screws:
        p += every([screw(.0032).move(x * (w / 2 - .007), h, z * (d / 2 - .007)) for x in (-1, 1) for z in (-1, 1)])
    return p


def pointer_knob(r=.021, spin=0, flange=True):
    """Bakelite selector with a raised grip, on a round foot with four lugs."""
    p = P()
    if flange:
        p += plate(fillet([(math.cos(a) * r * q, math.sin(a) * r * q) for k in range(4) for a, q in ((k * TAU / 4 + TAU / 8, 1.62), (k * TAU / 4 + TAU / 4, 1.24))], r * .22, 3), (), .004, BAKELITE, .001)
        p += every([screw(.0036).move(math.cos(a) * r * 1.42, .004, math.sin(a) * r * 1.42) for a in (TAU / 8, TAU * 3 / 8, TAU * 5 / 8, TAU * 7 / 8)])
    p += lathe([(r * 1.12, .004), (r * 1.12, .007), (r * 1.02, .009), (r * .98, .013), (r * .86, .0155), (0, .0165)], BAKELITE, 24, (1, 3))
    grip = plate(fillet([(-r * .30, -r * .78), (r * .30, -r * .78), (r * .34, r * .5), (0, r * 1.06), (-r * .34, r * .5)], r * .14, 3), (), .013, BAKELITE, .0022, seg=2).move(0, .0145, 0)
    mark = box(.0014, .0004, r * .5, S(PAINT, 0xdddccf), 0).move(0, .0275, r * .55)
    return p + (grip + mark).turn('y', spin)


def star_knob(r=.024, s=BAKELITE, h=.014, n=6):
    """Hand wheel with lobes."""
    pts = [(math.cos(i / 48 * TAU) * r * (1 + .13 * math.cos(i / 48 * TAU * n)), math.sin(i / 48 * TAU) * r * (1 + .13 * math.cos(i / 48 * TAU * n))) for i in range(48)]
    return cyl(r * .42, .008, STEEL, 12) + cap(plate(pts, (), h, s, .0028, seg=2).move(0, .007, 0), r * .26, .0072 + h, 'nut', 10, .001)


def round_knob(r=.011, h=.014, s=BAKELITE):
    q = LABELS['knurl']
    p = lathe([(r * 1.25, 0), (r * 1.25, .0015), (r, .002), (r, h - .0015), (r * .86, h), (0, h)], s, 18, (4,))
    for k, f in enumerate(p.f):
        y = p.v[list(f), 1]
        if y.min() > .0018 and y.max() < h - .001 and y.max() - y.min() > h * .4:
            p.mat[k] = S(TRIM, s.hex)
            a = np.arctan2(p.v[list(f), 2], p.v[list(f), 0]) / TAU
            if a.max() - a.min() > .5:
                a = np.where(a < 0, a + 1, a)
            p.uv[k] = [(x * TAU * r / q['long'], q['v0'] + (q['v1'] - q['v0']) * (.05 + .9 * (z - .002) / (h - .0035))) for x, z in zip(a, y)]
    return p + box(.0012, .0004, r * .8, S(PAINT, 0xdddccf), 0).move(0, h, r * .38)


def fuse():
    """Push-pull circuit breaker with the white ring, and its small release knob."""
    p = lathe([(.0105, 0), (.0105, .004), (.0092, .005), (.0086, .017), (.0078, .0185)], BAKELITE, 16, (1, 3))
    p = cap(p, .0078, .0185, 'fuse', 14, -.0006)
    return p + (lathe([(.0042, 0), (.0042, .010), (.0034, .0112), (0, .0112)], BAKELITE, 10, (1,)) + lathe([(.0018, .0112), (.0018, .0118), (0, .0118)], S(PAINT, 0x9c2219), 8)).move(0, 0, .0165)


def small_gauge(key, r=.019, s=BLACK):
    p = lathe([(r * 1.24, 0), (r * 1.24, .003), (r * 1.14, .0052), (r * 1.02, .0056), (r, .002)], s, 22, (1, 2))
    return cap(p, r, .002, key, 22)


def bezel(r, s=BLACK, lugs=True, n=24):
    """Rim of an instrument whose face the game draws; four lugs with screws."""
    p = lathe([(r * 1.16, 0), (r * 1.16, .0045), (r * 1.10, .0068), (r * 1.02, .0072), (r * .985, .0056), (r * .985, .0005)], s, n, (1, 2))
    if lugs:
        for k in range(4):
            a = TAU / 8 + k * TAU / 4
            c, d = math.cos(a), math.sin(a)
            ear = fillet([(r * 1.02, -r * .34), (r * 1.20, -r * .20), (r * 1.42, 0), (r * 1.20, r * .20), (r * 1.02, r * .34)], [0, r * .1, r * .16, r * .1, 0], 3)
            ear = plate([(x * c - y * d, x * d + y * c) for x, y in ear], (), .0038, s, .0008)
            p += ear + screw(r * .095 + .0008).move(c * r * 1.27, .0038, d * r * 1.27)
    return p


def clip(r=.006, s=STEEL):
    """Clamp that holds a cable or a pipe of radius r on a wall; the pipe runs along z, its middle r above the foot."""
    arc = [np.array((math.cos(a) * (r + .001), r + math.sin(a) * (r + .001), 0)) for a in np.linspace(math.pi * 1.1, -.1 * math.pi, 8)]
    path = [np.array((-r - .012, .0008, 0)), np.array((-r - .003, .0008, 0)), *arc, np.array((r + .003, .0008, 0))]
    return sweep(path, bar(.009, .0012, .0003), s, up=(0, 0, 1)).turn('y', 0) + screw(.003).move(-r - .008, .0014, 0)


def cable(pts, r=.0045, s=None, n=7, step=.018):
    return tube(pts, r, s or S(TRIM, 0x3a3831), n, step, 'braid' if (s is None or s.layer == TRIM) else None)


def conduit(pts, r=.007, n=9, step=.014, s=S(TRIM, 0x8f8a7e)):
    return tube(pts, r, s, n, step, 'conduit')


def plug(r=.013, s=S(METAL, 0x77797a)):
    """Cable connector standing on a box."""
    return lathe([(r * 1.25, 0), (r * 1.25, .003), (r, .0036), (r, .014), (r * 1.1, .015), (r * 1.1, .023), (r * .95, .0245), (r * .55, .031), (r * .42, .040)], s, 14, (1, 4, 5))


def grab(l=.09, h=.03, r=.0055, s=GREY):
    p = tube([(0, 0, -l / 2), (0, h * .7, -l / 2), (0, h, -l / 2 + h * .35), (0, h, l / 2 - h * .35), (0, h * .7, l / 2), (0, 0, l / 2)], r, s, 10, .01)
    return p + every([lathe([(r * 2, 0), (r * 2, .002), (r * 1.1, .0035)], s, 12, (1,)).move(0, 0, z * l / 2) for z in (-1, 1)])


def lid(w, d, s=GREY, depth=.004, dice=.05):
    """Pressed cover plate with a sunken field."""
    p = plate(rect(w, d, .008), (rect(w - .022, d - .022, .006),), .0022, s, .0008, dice)
    tray = lathe_rect(w - .022, d - .022, .006, [(0, .0022), (.004, .0022 - depth)], s)
    floor = plate(rect(w - .030, d - .030, .005), (), .001, s, .0003, dice).move(0, .0012 - depth + .001, 0)
    return p + tray + floor + every([rivet(.0024, s).move(x * (w / 2 - .0055), .0022, z) for x in (-1, 1) for z in np.linspace(-d / 2 + .012, d / 2 - .012, max(2, round(d / .035)))])


def lathe_rect(w, d, r, prof, s, n=4):
    """Rounded rectangle whose rim follows prof = [(inwards, height), ...]."""
    rows = [np.array(rect(w - 2 * i, d - 2 * i, max(.0005, r - i * .5), n=n)) for i, _ in prof]
    v = [(x, h, z) for q, (_, h) in zip(rows, prof) for x, z in q]
    m = len(rows[0])
    f = [(k * m + i, k * m + (i + 1) % m, (k + 1) * m + (i + 1) % m, (k + 1) * m + i) for k in range(len(prof) - 1) for i in range(m)]
    return P(v, [q[::-1] for q in f], [], [s] * len(f)).project()


def belt(path, up, w=.045, s=WEB, th=.0026):
    """Webbing along a line; `up` is the way it faces."""
    x = w / 2
    sec = [(-x, th / 2), (x, th / 2), (x, -th / 2), (-x, -th / 2)]
    return sweep(path, sec, s, up=up, strip='webbing', ends=False)


def buckle(w=.052, l=.034, r=.0028):
    """Wire frame with a middle bar, lying in the x-z plane."""
    q = [(-w / 2, 0, -l / 2), (w / 2, 0, -l / 2), (w / 2, 0, l / 2), (-w / 2, 0, l / 2)]
    out = [np.array((x, 0, z)) for x, z in fillet([(a, c) for a, _, c in q], .007, 4)]
    return (sweep(out, circle(r, 8), ALU, up=(0, 1, 0), closed=True) + tube([(-w / 2, 0, 0), (w / 2, 0, 0)], r * .8, ALU, 7, smooth=False)).move(0, r, 0)


def harness_lock():
    """Quick release plate of the shoulder belts."""
    p = plate(fillet([(-.032, -.022), (.032, -.022), (.036, .012), (.018, .034), (-.018, .034), (-.036, .012)], .008, 4), (ring(.004, 0, .024, 10),), .004, ALU, .001)
    return p + lathe([(.017, .004), (.017, .008), (.015, .0095), (.004, .010), (0, .010)], STEEL, 20, (1,)) + every([screw(.003).move(x, .004, -.013) for x in (-.022, .022)])


def cushion(w, d, h, s=HIDE, nx=22, nz=22, ribs=0, across=False, sag=.25, edge=None):
    """Stuffed cushion, foot at y 0. `ribs` quilts it into rolls."""
    def top(u, v):
        x, z = u * 2 - 1, v * 2 - 1
        k = (1 - abs(x) ** 7) ** .42 * (1 - abs(z) ** 7) ** .42 if max(abs(x), abs(z)) < 1 else 0
        q = v if across else u
        roll = abs(math.sin(q * math.pi * ribs)) ** .5 if ribs else 1
        dent = sag * math.exp(-(x * x + z * z) * 2.2)
        lump = .05 * math.sin(x * 7.1 + z * 3.3) * math.sin(z * 5.7 - x * 2)
        y = h * (.30 + .70 * k * (.80 + .20 * roll) * (1 - dent * .6 + lump)) if k else h * .30
        shrink = .985 + .015 * k
        return (x * w / 2 * shrink, y, -z * d / 2 * shrink)
    p = grid(top, nx, nz, s)
    rim = [np.array((x, h * .30, z)) for x, z in fillet(rect(w * .985, d * .985), .012, 3)]
    p += sweep(rim, circle(.0042, 7), edge or s, up=(0, 1, 0), closed=True)
    p += lathe_rect(w * .97, d * .97, .012, [(0, 0), (0, h * .3)], s, 3)
    return p


def pad_roll(path, r, s=PADDING, up=(0, 0, 1), lumps=.035, n=12, seam=True):
    """Padded, leather-bound tube with folds; the seam runs on the side away from `up`."""
    path = spline(path, .012)
    run = np.arange(len(path))
    size = 1 + lumps * (.6 * np.sin(run * .98) * np.sin(run * .25 + 1) + .4 * np.sin(run * .55 + 2))
    size[0] = size[-1] = .82
    p = sweep(path, circle(r, n), s, up=up, sizes=size, round_=True)
    if seam:
        q = LABELS['stitch']
        side = np.array(up, float)
        t = np.gradient(np.array(path), axis=0)
        ups = [unit(-side + unit(np.cross(a, side)) * .5) for a in t]
        line = [a + u * r * k * .985 for a, u, k in zip(path, ups, size)]
        p += sweep(line, [(-.008, .0012), (.008, .0012), (.008, -.002), (-.008, -.002)], S(TRIM, s.hex), up=ups, strip='stitch', ends=False)
    return p


def bucket_seat(w=.40, d=.40, back=.52, lean=14, s=GREY):
    """Pressed metal seat: pan with a rolled front, high sides, back with lightening slots. Foot of the back at the origin, the pan runs ahead to z = d."""
    a = math.radians(lean)

    def pan(u, v):
        x = u * 2 - 1
        z = d * v
        up = .055 * abs(x) ** 5 * (1 - .45 * v) + .012 * x * x
        roll = max(0, (v - .88) / .12)
        return (x * w / 2, up - .020 * roll ** 2 + .010 * math.sin(math.pi * min(1, v / .88)) * -1 + .008, z - .004 * roll)
    p = grid(pan, 18, 13, s, both=.002)

    def rear(u, v):
        x = u * 2 - 1
        y = back * v
        k = abs(x) ** 5
        ww = w / 2 * (1 - .10 * v ** 3)
        return (-x * ww, y + .006, -math.sin(a) * y + .06 * k * (1 - .5 * v) + .016 * (1 - min(1, v * 8)) ** 2 - .012 * (1 - x * x) * math.sin(math.pi * v))
    p += grid(rear, 18, 14, s, both=.002)
    rim = [np.array(rear(0, t)) for t in np.linspace(.1, 1, 12)] + [np.array(rear(t, 1)) for t in np.linspace(.08, .92, 12)] + [np.array(rear(1, t)) for t in np.linspace(1, .1, 12)]
    p += sweep(rim, circle(.0052, 8), s.worn(.8), up=(0, 0, 1))
    lip = [np.array(pan(0, t)) for t in np.linspace(.02, 1, 12)] + [np.array(pan(t, 1)) for t in np.linspace(.08, .92, 12)] + [np.array(pan(1, t)) for t in np.linspace(1, .02, 12)]
    p += sweep(lip, circle(.0052, 8), s.worn(.8), up=(0, 1, 0))
    p += every([rivet(.0028, s).move(x, .013, .018) for x in np.linspace(-w * .4, w * .4, 9)])
    return p


def stick_kg13(h=.47):
    """German stick grip KG 13 A on its column, hinge at the origin. Returns the column with grip."""
    y0 = h - .165
    lean = .035
    p = lathe([(.017, .02), (.017, y0 * .52), (.0215, y0 * .53), (.0215, y0 * .60), (.017, y0 * .61), (.0165, y0 - .02)], [ALU, ALU, STEEL, STEEL, ALU], 18, (3,))
    p += lathe([(.0215, y0 - .045), (.0225, y0 - .043), (.0225, y0 - .004), (.020, y0)], [STEEL, S(METAL, 0x6d7072), STEEL], 18, (0, 2)) + screw(.004).on((0, y0 - .024, -.0225), (0, 0, -1))
    path = [np.array((0, y0 + .125 * t, -.004 * math.sin(t * math.pi) + lean * t * .25)) for t in np.linspace(0, 1, 15)]
    k = np.arange(15)
    p += sweep(path, [(math.cos(a) * .0175, math.sin(a) * .0215) for a in np.linspace(0, TAU, 17)[:-1]], S(CLOTH, 0x24241f), up=(0, 0, 1), sizes=1 + .07 * np.sin(k / 14 * math.pi) + .018 * np.sin(k * 2.4), round_=True)
    p += every([sweep([np.array((math.cos(a) * .0185, y0 + .012 + .100 * i / 5 + math.sin(a) * .0035, math.sin(a) * .0228 + lean * .25 * i / 5)) for a in np.linspace(0, TAU, 19)[:-1]], circle(.0008, 4), S(CLOTH, 0x3a392f), up=(0, 1, 0), closed=True) for i in range(6)])
    top = y0 + .125
    head = box(.041, .040, .052, S(METAL, 0x6b6f72), .009, 3).turn('x', -14).move(0, top - .006, .012)
    p += head + cyl(.021, .006, S(METAL, 0x6b6f72), 18).move(0, top - .008, .008)
    p += (lathe([(.0095, 0), (.0095, .005), (.008, .0066), (0, .0062)], BAKELITE, 16, (1,))).on((.004, top + .030, .008), (0, 1, -.35))
    p += screw(.0034).on((-.0207, top + .014, .012), (-1, 0, 0)) + screw(.0034).on((.0207, top + .014, .012), (1, 0, 0))
    p += sweep(spline([(0, top + .036, .020), (0, top + .043, .036), (0, top + .034, .048), (0, top + .010, .052), (0, top - .014, .048)], .006), bar(.015, .0035, .0009), S(METAL, 0x5a5d5f), up=(0, 0, 1), worn=EDGES)
    p += box(.021, .010, .014, STEEL, .002).move(0, top + .030, .022)
    p += conduit([(-.012, y0 - .03, .021), (-.016, y0 - .09, .032), (-.018, .15, .038), (-.024, .06, .05), (-.03, .0, .06)], .0055)
    return p


def boot(r0=.075, r1=.024, h=.085):
    """Rubber bellows round the foot of the stick."""
    prof = [(r0 * 1.12, 0), (r0 * 1.12, .003), (r0, .0035)]
    for i in range(6):
        t = i / 5
        r = r0 + (r1 - r0) * t ** .8
        prof += [(r, .006 + (h - .012) * t), (max(r1, r - .009), .006 + (h - .012) * (t + .1))]
    return lathe(prof, [BLACK, BLACK] + [RUBBER] * (len(prof) - 3), 22) + every([screw().move(math.cos(a) * r0 * 1.05, .003, math.sin(a) * r0 * 1.05) for a in np.linspace(0, TAU, 9)[:-1]])


def pedal(s=S(METAL, 0x777d80)):
    """Fw rudder pedal: pressed plate with holes, heel plate, strap. Hinge at the origin (top), it hangs down 0.27 m; the sole faces -z."""
    out = fillet([(-.036, .0), (.036, .0), (.047, .045), (.047, .105), (.030, .130), (.030, .165), (.052, .200), (.052, .245), (.034, .272), (-.034, .272), (-.052, .245), (-.052, .200), (-.030, .165), (-.030, .130), (-.047, .105), (-.047, .045)], .010, 3)
    holes = [fillet([(-.010, .030), (.010, .030), (.012, .078), (0, .092), (-.012, .078)], .004, 3), ring(.013, 0, .148, 16), ring(.0095, -.030, .222, 12), ring(.0095, .030, .222, 12), fillet([(-.011, .200), (.011, .200), (.011, .250), (-.011, .250)], .010, 4)]
    m = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, -1, 0, 0], [0, 0, 0, 1.]])
    p = plate(out, holes, .003, s, .0009, .06, 1).map(m)
    lip = [np.array((x, -y, -.004)) for x, y in out]
    p += sweep(lip, bar(.010, .0022, .0006), s, up=[unit((x, -(y - .14), 0)) for x, y in out], worn=EDGES, closed=True)
    p += every([box(.050, .004, .005, S(TRIM, 0x4a4c4c), .001).tint(RUBBER).move(0, -y, -.006) for y in (.186, .260)])
    p += every([screw(.0036).on((x, -y, -.003), (0, 0, -1)) for x, y in ((-.038, .060), (.038, .060), (-.038, .092), (.038, .092), (0, .016), (-.021, .118), (.021, .118))])
    arc = [np.array((.050 * math.cos(a), -.105 - .012 * math.sin(a), -.012 - .070 * math.sin(a))) for a in np.linspace(0, math.pi, 17)]
    p += belt(arc, [unit((math.cos(a), 0, -math.sin(a) - .001)) for a in np.linspace(0, math.pi, 17)], .024, S(TRIM, 0x8a6c40))
    return p


def pedal_arm(l=.20):
    return tube([(0, 0, 0), (0, l * .5, .01), (0, l, .04)], .011, GREY, 12) + lathe([(.017, -.02), (.017, .02), (.012, .022)], STEEL, 14, (1,)).turn('z', 90)


def throttle_fw(l=.15, w=.075):
    """Throttle of the Fw 190: an arm that rises from its slot and a lying cylinder grip with thumb switches. Hinge at the origin, grip towards -x."""
    p = sweep(spline([(0, .0, 0), (.002, l * .5, 0), (-.004, l * .86, 0), (-.016, l, 0)], .015), bar(.020, .007, .0014), GREY, up=(1, 0, 0), worn=EDGES)
    p += lathe([(.013, -.006), (.013, .006), (.010, .008), (0, .008)], STEEL, 14, (1,)).turn('z', 90)
    grip = lathe([(.0185, 0), (.0205, .003), (.0215, .012), (.0215, w * .55), (.0195, w * .60), (.0195, w * .66), (.0215, w * .71), (.0215, w - .004), (.018, w), (0, w + .001)], [GREY, GREY, S(PAINT, 0x4c555b), GREY, DARK, GREY, GREY, GREY, GREY], 22, (1, 3, 5, 7))
    p += grip.turn('z', 90).move(-.012, l + .004, 0)
    p += button(.0062, RED).on((-.012 - w * .30, l + .0255, 0)) + toggle(18).scale(.8).on((-.012 - w * .82, l + .025, .002))
    p += round_knob(.010, .012).turn('z', -90).move(-.002, l + .004, 0)
    return p


def quadrant(l=.17, h=.028, w=.030, s=DARK):
    """Slotted housing a lever moves in, the slot along z."""
    side = fillet([(-l / 2, 0), (l / 2, 0), (l / 2 - .02, h), (-l / 2 + .02, h)], [0, 0, .02, .02], 5)
    m = np.array([[0, 1, 0, 0], [0, 0, 1, 0], [1, 0, 0, 0], [0, 0, 0, 1.]])
    half = plate([(a, b) for a, b in side], (), w * .36, s, .0012).map(m)
    return half.move(w * .14, 0, 0) + half.move(-w * .5, 0, 0) + box(w * .3, h * .5, l * .9, BLACK, 0)


def lever(h=.10, knob=RED, r=.013, flat=False):
    p = sweep(polyline([(0, 0, 0), (0, h, 0)], .05), bar(.012, .004, .001), STEEL, up=(1, 0, 0), worn=EDGES)
    return p + (lathe([(.004, h - .014), (r * .7, h - .010), (r, h), (r * .92, h + .008), (r * .5, h + .0135), (0, h + .015)], knob, 16, (2,)) if not flat else box(.010, .030, .022, knob, .004, 2).move(0, h - .010, 0))


def hand_crank(r=.070, s=S(METAL, 0x70757a)):
    """Crank wheel of the sliding hood: disc with holes on the wall, arm and turning grip. Axis along y."""
    disc = plate(ring(r, n=40), [ring(.011, math.cos(a) * r * .62, math.sin(a) * r * .62, 14) for a in np.linspace(0, TAU, 7)[:-1]], .004, s, .0012)
    p = disc + lathe([(.020, .004), (.020, .010), (.014, .013), (.014, .020), (0, .0205)], STEEL, 18, (1, 3)) + every([screw(.004).move(math.cos(a) * r * .87, .004, math.sin(a) * r * .87) for a in np.linspace(.4, .4 + TAU, 9)[:-1]])
    arm = plate(fillet([(-.012, -.018), (.012, -.018), (.009, r * 1.12), (-.009, r * 1.12)], .009, 4), (), .006, s, .0015).move(0, .018, 0)
    knob = lathe([(.0075, .022), (.0075, .030), (.012, .033), (.0165, .046), (.0165, .058), (.0120, .068), (0, .070)], [STEEL, GREY, GREY, GREY, GREY, GREY], 18, (3,)).move(0, 0, r * 1.02)
    return p + arm + knob


def trim_wheel(r=.085, w=.018, s=BAKELITE):
    """Spoked hand wheel standing on its hub, axis along y."""
    rim = [np.array((math.cos(a) * r, w / 2, math.sin(a) * r)) for a in np.linspace(0, TAU, 41)[:-1]]
    n = 40
    p = sweep(rim, circle(w * .5, 9), s, up=(0, 1, 0), closed=True, sizes=[1 + .07 * math.cos(i / n * TAU * 10) for i in range(n)])
    return p + lathe([(.018, -.004), (.018, w), (.014, w + .003), (0, w + .003)], STEEL, 16, (1,)) + every([tube([(0, w / 2, 0), (math.cos(a) * r * .95, w / 2, math.sin(a) * r * .95)], .0045, STEEL, 7, smooth=False, ends=False) for a in np.linspace(0, TAU, 5)[:-1]])


def revi16(s=S(PAINT, 0x2d3032)):
    """Gun sight Revi 16 B, foot of its bracket at the origin, optical axis along z at y = 0.165. The pane itself is drawn by the game."""
    y = .074
    p = box(.030, .040, .022, GREY, .003, 2).move(0, 0, .004) + box(.050, .008, .040, STEEL, .0015).move(0, .036, .004)
    body = fillet([(-.036, -.050), (.036, -.050), (.036, .040), (.024, .062), (-.024, .062), (-.036, .040)], .008, 4)
    p += plate(body, (), .052, s, .0040, seg=2).move(0, .042, .012)
    p += lathe([(.033, 0), (.033, .008), (.030, .0105), (.0285, .0105), (.0285, .006)], S(PAINT, 0x222425), 28, (1, 2)).move(0, y + .020, .010)
    p += cap(P(), .0285, .006, 'lens', 26, .003).move(0, y + .020, .010)
    for x in (-1, 1):
        cheek = plate(fillet([(.044, .010), (.052, .030), (.006, .088), (-.006, .084), (-.014, .010)], [.004, .006, .006, .006, .004], 3), (), .0028, s, .0008)
        m = np.array([[0, 1, 0, 0], [0, 0, 1, 0], [1, 0, 0, 0], [0, 0, 0, 1.]])
        p += cheek.map(m).move(x * .0405 - .0014, y + .012, .0)
        p += screw(.0036).on((x * .0425, y + .026, .022), (x, 0, 0)) + screw(.0036).on((x * .0425, y + .078, .002), (x, 0, 0))
    p += round_knob(.012, .013).on((.036, y - .004, .006), (1, 0, 0)) + round_knob(.009, .010).on((-.036, y - .012, .016), (-1, 0, 0))
    p += lathe([(.017, 0), (.017, .004), (.0145, .006), (.0145, .022), (.0125, .025), (0, .025)], [RUBBER, RUBBER, s, s, s], 18, (3,)).on((0, y - .008, -.036), (0, 0, -1))
    p += plug(.008).scale(.8).on((.012, y - .010, .074), (.2, 0, 1)) + every([screw(.003).on((q * .027, .083, -.0365), (0, 0, -1)) for q in (-1, 1)])
    p += label('verdunkler').scale(.8).on((0, .062, -.0385), (0, 0, -1), (0, 1, 0))
    return p


def flap_box(w=.062, d=.05):
    """Push buttons of flaps and undercarriage with their lamps."""
    p = switch_box(w, d, .013)
    for i, k in enumerate(('ein', 'aus')):
        z = (.5 - i) * .019
        p += button(.0058, S(PAINT, 0xc79a2c)).move(.013, .013, z) + label(k).scale(.72).move(-.008, .013, z)
    return p


def frame_channel(path, up, w=.042, d=.018, s=GREY, seal=True, lip=.0065):
    """Window frame: hat section with folded lips, rubber bead against the pane. `up` points to the pilot."""
    x, b = w / 2, .0022
    sec = [(-x, -d), (-x, -d + .003), (-x + lip, -d + .003), (-x + lip + .002, -b), (-x + lip + .002 + b, 0), (x - lip - .002 - b, 0), (x - lip - .002, -b), (x - lip, -d + .003), (x, -d + .003), (x, -d)]
    p = sweep(path, sec, s, up=up, worn=(1, 3, 5, 7))
    if seal:
        t = np.gradient(np.array(path, float), axis=0)
        ups = [unit(np.array(u) - unit(q) * (np.array(u) @ unit(q))) for u, q in zip(np.broadcast_to(np.array(up, float), (len(path), 3)), t)]
        for k in (-1, 1):
            line = [np.array(q) + np.cross(u, unit(a)) * k * (x - .0012) - u * (d - .001) for q, u, a in zip(path, ups, t)]
            p += sweep(line, circle(.0036, 6), RUBBER, up=ups, round_=True)
    return p


def along(path, up, part, step, side=0., lift=0., skip=0.):
    """Puts a small part every `step` metres on a path."""
    p = np.array(path, float)
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    t = np.gradient(p, axis=0)
    ups = np.broadcast_to(np.array(up, float), p.shape)
    n = max(1, round((run[-1] - 2 * skip) / step))
    out = []
    for i in range(n + 1):
        at = skip + (run[-1] - 2 * skip) * i / n
        q = [np.interp(at, run, p[:, k]) for k in range(3)]
        a, u = unit([np.interp(at, run, t[:, k]) for k in range(3)]), [np.interp(at, run, ups[:, k]) for k in range(3)]
        u = unit(np.array(u) - a * (np.array(u) @ a))
        out.append((part() if callable(part) else part).on(np.array(q) + np.cross(u, a) * side + u * lift, u, a))
    return every(out)


class Body:
    """Outline of a fuselage or a canopy as in src/content/air/lines.ts."""
    F = ('x', 'y', 'w', 't', 'b', 'n', 'm')

    def __init__(self, rows):
        self.rows = sorted(rows, key=lambda r: r['z'])

    def at(self, z):
        s = self.rows
        if z <= s[0]['z']:
            return dict(s[0], z=z)
        if z >= s[-1]['z']:
            return dict(s[-1], z=z)
        i = 0
        while s[i + 1]['z'] < z:
            i += 1
        a, b = s[i], s[i + 1]
        h = b['z'] - a['z']
        u = (z - a['z']) / h
        p, q = s[i - 1] if i else None, s[i + 2] if i + 2 < len(s) else None
        out = dict(z=z)
        mono = lambda l, r, hl, hr: 0 if l * r <= 0 else 3 * (hl + hr) / ((2 * hr + hl) / l + (hr + 2 * hl) / r)
        for f in self.F:
            d = (b[f] - a[f]) / h
            m0 = mono((a[f] - p[f]) / (a['z'] - p['z']), d, a['z'] - p['z'], h) if p else d
            m1 = mono(d, (q[f] - b[f]) / (q['z'] - b['z']), h, q['z'] - b['z']) if q else d
            out[f] = (2 * u ** 3 - 3 * u * u + 1) * a[f] + (u ** 3 - 2 * u * u + u) * h * m0 + (3 * u * u - 2 * u ** 3) * b[f] + (u ** 3 - u * u) * h * m1
        return out

    def wall(self, z, y, side=1, inset=0.):
        """x of the wall at a height."""
        s = self.at(z)
        dy = y - s['y']
        n, h = (s['n'], s['t']) if dy >= 0 else (s['m'], s['b'])
        return side * (s['w'] * max(0, 1 - min(1, abs(dy) / h) ** n) ** (1 / n) - inset) + s['x']

    def ring(self, z, a, inset=0.):
        """Point at the angle a (0 left, quarter turn up), moved inwards."""
        s = self.at(z)
        c, d = math.cos(a), math.sin(a)
        e = 2 / (s['n'] if d >= 0 else s['m'])
        w, h = s['w'] - inset, (s['t'] if d >= 0 else s['b']) - inset
        return np.array((s['x'] + w * math.copysign(abs(c) ** e, c), s['y'] + h * math.copysign(abs(d) ** e, d), z))


class Cabin:
    """Groups of parts. 'still' never moves; other groups turn about their pivot in the game (see interior.ts). Names that end in '+' are fine things a weak PC leaves out."""
    def __init__(self, shape):
        self.shape, self.groups, self.pivots, self.dark = json.loads(Path(shape).read_text()), {}, {}, []
        self.eye, self.cost = np.array(self.shape['eye']), collections.Counter()

    def add(self, *parts, to='still', pivot=None):
        self.groups.setdefault(to, []).extend(parts)
        at = sys._getframe(1)
        while Path(at.f_code.co_filename).name == 'kit.py' or at.f_code.co_name in ('<lambda>', 'fine'):
            at = at.f_back
        self.cost[at.f_lineno] += sum(len(q) - 2 for p in parts for q in p.f)
        if pivot is not None:
            self.pivots[to] = tuple(map(float, pivot))

    def shade(self, *parts):
        """What keeps the light out and is never drawn: the skin of the aircraft."""
        self.dark += parts

    def meshes(self):
        out = {}
        for name, parts in self.groups.items():
            out[name] = to_mesh(name, every(parts), self.pivots.get(name))
        if self.dark:
            out['shade'] = to_mesh('shade', every(self.dark), None)
        return out


def to_mesh(name, p, pivot):
    at = np.array(pivot or (0, 0, 0))
    me = bpy.data.meshes.new(name)
    me.from_pydata((p.v if pivot is None else p.v + at).tolist(), [], [list(q) for q in p.f])
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    uv, kind, tint = me.uv_layers.new(name='uv'), me.uv_layers.new(name='kind'), me.color_attributes.new('tint', 'FLOAT_COLOR', 'CORNER')
    me.color_attributes.new('light', 'FLOAT_COLOR', 'CORNER')
    a = np.array([c for q in p.uv for c in q], np.float32)
    n = np.array([len(q) for q in p.f])
    b = np.repeat(np.array([(m.layer, m.wear) for m in p.mat], np.float32), n, 0)
    c = np.repeat(np.array([(*m.tint, 1) for m in p.mat], np.float32), n, 0)
    uv.data.foreach_set('uv', a.ravel())
    kind.data.foreach_set('uv', b.ravel())
    tint.data.foreach_set('color', c.ravel())
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    me.set_sharp_from_angle(angle=math.radians(50))
    me.update()
    if me.validate():
        print('repaired', name)
    bpy.context.view_layer.objects.active = ob
    m = ob.modifiers.new('n', 'WEIGHTED_NORMAL')
    m.keep_sharp, m.weight = True, 60
    t = ob.modifiers.new('t', 'TRIANGULATE')
    t.keep_custom_normals = True
    dg = bpy.context.evaluated_depsgraph_get()
    new = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear()
    ob.data = new
    return ob


def bake_light(obs, samples=192):
    """Light of an even sky that reaches each corner through the glass, two bounces included, in the colour attribute `light`."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'OPTIX'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type == 'OPTIX'
        sc.cycles.device = 'GPU'
    except Exception as e:
        print('no graphics card for Cycles:', e)
    sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.max_bounces, sc.cycles.diffuse_bounces = samples, False, 3, 3
    w = bpy.data.worlds.new('sky')
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes['Background']
    bg.inputs['Color'].default_value = (1, 1, 1, 1)
    geo, sep, mr = nt.nodes.new('ShaderNodeTexCoord'), nt.nodes.new('ShaderNodeSeparateXYZ'), nt.nodes.new('ShaderNodeMapRange')
    nt.links.new(geo.outputs['Generated'], sep.inputs[0])
    nt.links.new(sep.outputs['Y'], mr.inputs['Value'])
    for k, v in (('From Min', -.25), ('From Max', .25), ('To Min', .45), ('To Max', 1.0)):
        mr.inputs[k].default_value = v
    nt.links.new(mr.outputs[0], bg.inputs['Strength'])
    m = bpy.data.materials.new('wall')
    m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.2, .21, .22, 1)
    m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1
    m.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0
    for o in obs.values():
        o.data.materials.clear()
        o.data.materials.append(m)
    todo = [o for k, o in obs.items() if k != 'shade']
    for o in todo:
        o.data.attributes.active_color = o.data.color_attributes['light']
        o.data.color_attributes.render_color_index = o.data.color_attributes.find('light')
    sc.render.bake.target = 'VERTEX_COLORS'
    sc.render.bake.use_pass_direct = sc.render.bake.use_pass_indirect = True
    sc.render.bake.use_pass_color = False
    for o in todo:
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='DIFFUSE')


def seen(obs, eye, slack=.035):
    """For every triangle of the still parts: can the pilot see it with the head where it is, or a little to any side? The head never leaves the seat, so the rest need not be sent."""
    from mathutils.bvhtree import BVHTree
    still = [k for k in ('still', 'still+') if k in obs]
    pos = {}
    for k in still:
        me = obs[k].data
        co, vi = np.empty(len(me.vertices) * 3, np.float32), np.empty(len(me.loops), np.int32)
        me.vertices.foreach_get('co', co)
        me.loops.foreach_get('vertex_index', vi)
        pos[k] = co.reshape(-1, 3)[vi].reshape(-1, 3, 3).astype(float)
    every_ = np.concatenate([pos[k] for k in still])
    tree = BVHTree.FromPolygons(every_.reshape(-1, 3).tolist(), np.arange(len(every_) * 3).reshape(-1, 3).tolist())
    heads = [np.array(eye) + slack * np.array(d) for d in ((0, 0, 0), (1, 0, 0), (-1, 0, 0), (0, .6, 0), (0, -.6, .3))]
    out = {}
    for k in still:
        t = pos[k]
        n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
        mid = t.mean(1)
        keep = np.zeros(len(t), bool)
        spots = np.concatenate([mid[:, None], t * .97 + mid[:, None] * .03, (t + np.roll(t, 1, 1)) * .49 + mid[:, None] * .02], 1)
        wide = np.linalg.norm(t - np.roll(t, 1, 1), axis=2).max(1) > .025
        fine_ = np.array([(i, j, 7 - i - j) for i in range(8) for j in range(8 - i)]) / 7 * .98 + .02 / 3
        for h in heads:
            facing = np.einsum('ij,ij->i', n, h - mid) > 0
            a = Vector(h)
            for i in np.flatnonzero(facing & ~keep):
                for q in (fine_ @ t[i] if wide[i] else spots[i]):
                    d = Vector(q) - a
                    l = d.length
                    if tree.ray_cast(a, d, l - .0012)[0] is None:
                        keep[i] = True
                        break
        far = np.array(eye) - mid
        near_ = np.einsum('ij,ij->i', n, far) > -.05 * np.linalg.norm(n, axis=1) * np.linalg.norm(far, axis=1)
        key = np.unique(np.round(t.reshape(-1, 3) * 2e4).astype(np.int64), axis=0, return_inverse=True)[1].ravel().reshape(-1, 3)
        e = np.sort(np.stack([key, np.roll(key, 1, 1)], 2), 2).reshape(-1, 2)
        code = np.unique(e, axis=0, return_inverse=True)[1].ravel().reshape(-1, 3)
        hit = np.zeros(code.max() + 1, bool)
        hit[code[keep].ravel()] = True
        if k == 'still':
            keep = keep | (near_ & hit[code].any(1))
        out[k] = keep
        print(f'{k}: {keep.sum()} of {len(keep)} triangles are in sight')
    for k, ob in obs.items():
        if k in still or k == 'shade':
            continue
        me = ob.data
        n, m = np.empty(len(me.polygons) * 3), np.empty(len(me.polygons) * 3)
        me.polygons.foreach_get('normal', n)
        me.polygons.foreach_get('center', m)
        d = np.array(eye) - m.reshape(-1, 3)
        out[k] = np.einsum('ij,ij->i', n.reshape(-1, 3), d) > -.35 * np.linalg.norm(d, axis=1)
    return out


def arrays(ob, pivot, keep=None, lift=0.):
    me = ob.data
    n = len(me.loops)
    get = lambda c, k, d: (lambda a: (c.foreach_get(k, a), a.reshape(n, d))[1])(np.empty(n * d, np.float32))
    vi = np.empty(n, np.int32)
    me.loops.foreach_get('vertex_index', vi)
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    pos = co.reshape(-1, 3)[vi] - np.array(pivot or (0, 0, 0), np.float32)
    nor = get(me.corner_normals, 'vector', 3)
    uv, kind = get(me.uv_layers['uv'].data, 'uv', 2), get(me.uv_layers['kind'].data, 'uv', 2)
    tint, light = get(me.color_attributes['tint'].data, 'color', 4), get(me.color_attributes['light'].data, 'color', 4)
    lum = light[:, :3].mean(1)
    key = np.round(np.hstack([co.reshape(-1, 3)[vi] * 5000, nor * 24])).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.ravel()
    lum = np.clip((np.bincount(inv, lum) / np.bincount(inv))[inv], 0, 1) ** (1 - lift)
    grey = np.where(tint[:, :3] < .0031308, tint[:, :3] * 12.92, 1.055 * np.maximum(tint[:, :3], 0) ** (1 / 2.4) - .055)
    col = np.hstack([grey, np.sqrt(np.clip(lum, 0, 1))[:, None]])
    all_ = np.hstack([np.round(pos * 20000) / 20000, np.round(nor * 100) / 100, np.round(uv * 4096) / 4096, kind, np.round(col * 255) / 255]).astype(np.float32)
    u, ix = np.unique(all_, axis=0, return_inverse=True)
    tri = ix.reshape(-1, 3)
    if keep is not None:
        used, tri = np.unique(tri[keep], return_inverse=True)
        u, tri = u[used], tri.reshape(-1, 3)
    tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
    return u, tri.astype(np.uint32)


def write(cabin, obs, raw, out, lift=0.):
    """GLB with position, normal, uv, kind (layer, wear) and colour (tint, root of the light), then packed for the web."""
    views, acc, nodes, meshes, blob = [], [], [], [], b''

    def put(a, ctype, kind, target, **more):
        nonlocal blob
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=target))
        blob += a.tobytes() + b'\0' * (-a.nbytes % 4)
        acc.append(dict(bufferView=len(views) - 1, componentType=ctype, count=len(a), type=kind, **more))
        return len(acc) - 1
    keep = seen(obs, cabin.eye)
    for name, ob in obs.items():
        pv = cabin.pivots.get(name)
        u, tri = arrays(ob, pv, keep.get(name), lift)
        at = dict(POSITION=put(u[:, :3].copy(), 5126, 'VEC3', 34962, min=u[:, :3].min(0).tolist(), max=u[:, :3].max(0).tolist()))
        if name != 'shade':
            at |= dict(NORMAL=put(u[:, 3:6].copy(), 5126, 'VEC3', 34962), TEXCOORD_0=put(u[:, 6:8].copy(), 5126, 'VEC2', 34962), TEXCOORD_1=put(u[:, 8:10].copy(), 5126, 'VEC2', 34962), COLOR_0=put(u[:, 10:14].copy(), 5126, 'VEC4', 34962))
        meshes.append(dict(name=name, primitives=[dict(attributes=at, indices=put(tri.reshape(-1), 5125, 'SCALAR', 34963))]))
        nodes.append(dict(name=name, mesh=len(meshes) - 1, **({'translation': list(pv)} if pv else {})))
        print(f'{name}: {len(tri)} triangles, {len(u)} points')
    doc = json.dumps(dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(blob))])).encode()
    doc += b' ' * (-len(doc) % 4)
    head = lambda *a: b''.join(int(x).to_bytes(4, 'little') for x in a)
    Path(raw).write_bytes(head(0x46546c67, 2, 28 + len(doc) + len(blob), len(doc), 0x4e4f534a) + doc + head(len(blob), 0x4e4942) + blob)
    r = subprocess.run(['node', str(ROOT / 'tools/blender/pack.mjs'), str(raw), str(out), '--keep', ','.join(obs)], capture_output=True, text=True, cwd=ROOT)
    print(r.stdout, r.stderr)
    if r.returncode:
        raise SystemExit('pack.mjs failed')


def finish(cabin, samples=192, lift=0.):
    """Last line of an aircraft script: python arguments after `--` are shape.json and a folder for what is only needed on the way. `lift` (0 to 0.4) brightens the shade of a cabin with little glass, as the eye does."""
    tmp = Path(sys.argv[sys.argv.index('--') + 2])
    print('dearest lines:', ', '.join(f'{l}: {n}' for l, n in cabin.cost.most_common(40)))
    if 'count' in sys.argv:
        return
    obs = cabin.meshes()
    bake_light(obs, samples)
    write(cabin, obs, tmp / 'cabin.glb', ROOT / f"public/assets/air/cabin/{cabin.shape['id']}.glb", lift)


def start():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    c = Cabin(sys.argv[sys.argv.index('--') + 1])
    LABELS.update(json.loads((Path(__file__).parent / f"labels_{c.shape['team']}.json").read_text()))
    return c
