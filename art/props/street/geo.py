"""Pieces for street things. Blender frame, metres. Every piece carries charts: flat pictures of its faces in metres. Pieces with the same key share their picture, also between the steps of distance and the broken state."""
import math
import zlib

import bmesh
import bpy
import numpy as np
from mathutils import Matrix

CHARTS = {}
_next = [0]


def tick():
    _next[0] += 1
    return _next[0]


def rnd(*key):
    """0..1, the same for the same words."""
    return zlib.crc32(repr(key).encode()) / 0xffffffff


def rng(*key):
    return np.random.default_rng(zlib.crc32(repr(key).encode()))


def chart(key, w, h, mat, d=1.0):
    c = CHARTS.get(key)
    if c:
        c[0], c[1] = max(c[0], w), max(c[1], h)
    else:
        CHARTS[key] = [w, h, mat, d]
    return key


def _hash(i, seed):
    h = np.sin(i @ np.array([127.1, 311.7, 74.7]) + seed * 17.13) * 43758.5453
    return h - np.floor(h)


def noise(p, size=1.0, seed=0):
    """Smooth noise, -1..1, for an array of points."""
    q = np.asarray(p, float) / size
    i, f = np.floor(q), q - np.floor(q)
    f = f * f * (3 - 2 * f)
    out = 0
    for c in range(8):
        o = np.array([c & 1, c >> 1 & 1, c >> 2 & 1])
        out = out + _hash(i + o, seed) * np.prod(np.where(o, f, 1 - f), -1)
    return out * 2 - 1


def T(x=0, y=0, z=0):
    return Matrix.Translation((x, y, z))


def R(axis, deg):
    return Matrix.Rotation(math.radians(deg), 4, axis)


def S(x, y=None, z=None):
    y, z = x if y is None else y, x if z is None else z
    return Matrix.Diagonal((x, y, z, 1))


def aim(a, b, roll=0):
    """Moves a piece that runs along +X from the origin so that it starts at a and points at b; its +Z stays up."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    x = (b - a) / np.linalg.norm(b - a)
    up = np.array([0, 0, 1.0]) if abs(x[2]) < 0.98 else np.array([1.0, 0, 0])
    y = np.cross(up, x)
    y /= np.linalg.norm(y)
    z = np.cross(x, y)
    m = Matrix.Identity(4)
    for i in range(3):
        m[i][0], m[i][1], m[i][2], m[i][3] = x[i], y[i], z[i], a[i]
    return m @ R('X', roll)


class Piece:
    __slots__ = ('v', 'f', 'uv', 'ch', 'g')

    def __init__(self, v, f, uv, ch, g):
        self.v, self.f, self.uv, self.ch, self.g = np.asarray(v, float), f, uv, ch, g


class Geo:
    def __init__(self, pieces=()):
        self.p = list(pieces)

    def __add__(self, o):
        return Geo(self.p + o.p)

    def __iadd__(self, o):
        self.p += o.p
        return self

    def __matmul__(self, m):
        raise TypeError('write geo.at(matrix)')

    def at(self, m, y=None, z=0):
        """A copy moved by a matrix or by x, y, z."""
        if y is not None or not isinstance(m, Matrix):
            m = T(m, y or 0, z)
        a = np.array(m)
        flip = np.linalg.det(a[:3, :3]) < 0
        out = []
        for p in self.p:
            q = Piece(p.v @ a[:3, :3].T + a[:3, 3], p.f, p.uv, _again(p.ch), p.g)
            if flip:
                q.f, q.uv = [f[::-1] for f in p.f], [u[::-1] for u in p.uv]
            out.append(q)
        return Geo(out)

    def map(self, fn):
        """A copy bent by a function of all points."""
        return Geo([Piece(fn(p.v.copy()), p.f, p.uv, _again(p.ch), p.g) for p in self.p])

    def copy(self):
        """The same thing once more; it uses the picture of the first one."""
        return Geo([Piece(p.v.copy(), p.f, p.uv, _again(p.ch), p.g) for p in self.p])

    def tris(self):
        return sum(len(f) - 2 for p in self.p for f in p.f)

    def box(self):
        v = np.concatenate([p.v for p in self.p])
        return v.min(0), v.max(0)


def _again(ch):
    new = {i: tick() for i in {i for _, i in ch}}
    return [(c, new[i]) for c, i in ch]


def _outward(v, f, uv, mid):
    a = v[f]
    n = np.cross(a[1] - a[0], a[2] - a[0])
    if n @ (a.mean(0) - mid) < 0:
        return f[::-1], uv[::-1]
    return f, uv


def box(key, sx, sy, sz, mat, bev=0.0, grain=0, own=False, skip='', end=None, d=1.0, under=0.35):
    """Centred block. grain = axis of the fibres. own = every side has its own picture. skip = sides left out, e.g. '-z'."""
    h = np.array([sx, sy, sz]) / 2
    names, inst, uvax = {}, {}, {}
    for a in range(3):
        rest = [i for i in range(3) if i != a]
        u = grain if grain != a else max(rest, key=lambda i: h[i])
        w = next(i for i in rest if i != u)
        uvax[a] = (u, w)
        for s in (-1, 1):
            m = end if end is not None and a == grain else mat
            q = d * (under if own and a == 2 and s < 0 else 1)
            names[a, s] = chart(f'{key}.{a}' + ('' if not own else '+' if s > 0 else '-'), 2 * h[u], 2 * h[w], m, q)
            inst[a, s] = tick()

    def uvs(a, s, pts):
        u, w = uvax[a]
        e = np.cross(np.eye(3)[u], np.eye(3)[w])[a] * s
        q = np.stack([(h[u] + e * pts[:, u]), h[w] + pts[:, w]], 1)
        return q
    drop = {('xyz'.index(t[-1]), -1 if t[0] == '-' else 1) for t in skip.split()} if skip else set()
    V, F, U, C, G = [], [], [], [], []

    def face(idx, a, s, g):
        if (a, s) in drop:
            return
        arr = np.array([V[i] for i in idx])
        f, uv = _outward(np.array(V), list(idx), uvs(a, s, arr), np.zeros(3))
        F.append(f)
        U.append(np.array(uv))
        C.append((names[a, s], inst[a, s]))
        G.append(g)
    corners = [(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    b = min(bev, *(h * 0.9))
    if b <= 0:
        V = [h * c for c in corners]
        at = {(c, a): i for i, c in enumerate(corners) for a in range(3)}
    else:
        at = {}
        for c in corners:
            for a in range(3):
                q = (h - b) * c
                q[a] = h[a] * c[a]
                at[c, a] = len(V)
                V.append(q)
    for a in range(3):
        i, j = [x for x in range(3) if x != a]
        for s in (-1, 1):
            ring = []
            for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                c = [0, 0, 0]
                c[a], c[i], c[j] = s, p, q
                ring.append(at[tuple(c), a])
            face(ring, a, s, tick())
    if b > 0:
        for e in range(3):
            a, q = [x for x in range(3) if x != e]
            big = a if h[q] >= h[a] else q
            for s in (-1, 1):
                for t in (-1, 1):
                    c0, c1 = [0, 0, 0], [0, 0, 0]
                    c0[e], c1[e] = -1, 1
                    c0[a] = c1[a] = s
                    c0[q] = c1[q] = t
                    c0, c1 = tuple(c0), tuple(c1)
                    face([at[c0, a], at[c1, a], at[c1, q], at[c0, q]], big, s if big == a else t, tick())
        for c in corners:
            big = int(np.argmin(h))
            face([at[c, 0], at[c, 1], at[c, 2]], big, c[big], tick())
    return Geo([Piece(np.array(V), F, U, C, G)])


def _keep(pts, tol):
    """Douglas-Peucker on an open line of points of any dimension."""
    n = len(pts)
    if tol <= 0 or n < 3:
        return list(range(n))
    on, work = {0, n - 1}, [(0, n - 1)]
    while work:
        a, b = work.pop()
        if b - a < 2:
            continue
        ab, m = pts[b] - pts[a], pts[a + 1:b]
        t = np.clip((m - pts[a]) @ ab / max(ab @ ab, 1e-12), 0, 1)
        e = np.linalg.norm(m - pts[a] - t[:, None] * ab, axis=1)
        i = int(np.argmax(e))
        if e[i] > tol:
            on.add(a + 1 + i)
            work += [(a, a + 1 + i), (a + 1 + i, b)]
    return sorted(on)


def _cuts(pts, s, folds):
    """The line with a point on every edge between two lengths of its picture."""
    at = np.array(sorted({round(x, 6) for x in s} | {round(s[-1] * q / folds, 6) for q in range(1, folds)}))
    at = at[np.r_[True, np.diff(at) > 1e-4]]
    return np.stack([np.interp(at, s, c) for c in np.asarray(pts, float).T], 1), at


def _rings(key, rings, s, circ, mat, folds, V, d):
    """Skin over closed rings of equal size; `s` = metres along, `folds` = the picture is cut into that many lengths."""
    F, U, C, G = [], [], [], []
    m, n = len(rings), len(rings[0])
    L = max(s[-1], 1e-6)
    cut = [L * (i + 1) / folds for i in range(folds)]
    g, inst = tick(), [tick() for _ in range(folds)]
    spot = [tuple(q) for q in np.round(np.asarray(V) * 1e6).astype(int)]
    for i in range(folds):
        chart(f'{key}.s{i}' if folds > 1 else f'{key}.s', L / folds, circ, mat, d)
    for i in range(m - 1):
        f = next(q for q in range(folds) if (s[i] + s[i + 1]) / 2 <= cut[q] + 1e-9)
        s0 = L * f / folds
        for j in range(n):
            a, b, c, e = rings[i][j], rings[i][(j + 1) % n], rings[i + 1][(j + 1) % n], rings[i + 1][j]
            idx = [a, b, c, e]
            uv = [(s[i] - s0, j / n * circ), (s[i] - s0, (j + 1) / n * circ), (s[i + 1] - s0, (j + 1) / n * circ), (s[i + 1] - s0, j / n * circ)]
            keep = [q for q in range(4) if not any(spot[idx[q]] == spot[idx[r]] for r in range(q))]
            if len(keep) < 3:
                continue
            F.append([idx[q] for q in keep][::-1])
            U.append(np.clip(np.array([uv[q] for q in keep][::-1]), 0, None))
            C.append((f'{key}.s{f}' if folds > 1 else f'{key}.s', inst[f]))
            G.append(g)
    return F, U, C, G


def tube(key, path, r, mat, n=8, cap=None, tol=0.0, folds=1, d=1.0, flat=1.0, up=None, turn=0.0, ends='both', wave=None):
    """Round bar along a line of points. r = radius or one per point. flat = height of the section against its width. cap = material of the ends."""
    path = np.asarray(path, float)
    r = np.broadcast_to(np.asarray(r, float), len(path)).copy()
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    circ = 2 * math.pi * r.max()
    keep = _keep(np.c_[path, r], tol)
    line, s = _cuts(np.c_[path, r][keep], s[keep], folds)
    path, r = line[:, :3], line[:, 3]
    m = len(path)
    t = np.gradient(path, axis=0) if m > 2 else np.repeat(path[1:] - path[:1], 2, 0)
    if m > 2:
        e = np.diff(path, axis=0)
        e /= np.maximum(np.linalg.norm(e, axis=1), 1e-9)[:, None]
        t[1:-1] = e[1:] + e[:-1]
        t[0], t[-1] = e[0], e[-1]
    t /= np.maximum(np.linalg.norm(t, axis=1), 1e-9)[:, None]
    a = np.array(up, float) if up is not None else (np.array([0, 0, 1.0]) if abs(t[0][2]) < 0.9 else np.array([1.0, 0, 0]))
    V, rings = [], []
    for i in range(m):
        a = a - t[i] * (a @ t[i])
        a /= np.linalg.norm(a)
        b = np.cross(t[i], a)
        k = 1.0
        if 0 < i < m - 1:
            k = 1 / max(0.5, math.sqrt((1 + e[i - 1] @ e[i]) / 2)) if m > 2 else 1
        ring = []
        for j in range(n):
            w = 2 * math.pi * (j + turn) / n
            q = r[i] * (1 + (wave(w, s[i]) if wave else 0))
            ring.append(len(V))
            V.append(path[i] + (b * math.cos(w) * k + a * math.sin(w) * flat) * q)
        rings.append(ring)
    F, U, C, G = _rings(key, rings, s, circ, mat, folds, V, d)
    if cap is not None and n > 2:
        for i, sgn in ((0, 1), (m - 1, -1)):
            if (ends == 'last' and i == 0) or (ends == 'first' and i) or r[i] < 1e-4:
                continue
            q = r[i]
            c = chart(f'{key}.c', 2 * q, 2 * q, cap, d)
            w = [2 * math.pi * (j + turn) / n for j in range(n)]
            uv = np.array([(q + q * math.cos(x), q + q * math.sin(x)) for x in w])
            F.append(rings[i][::sgn])
            U.append(uv[::sgn])
            C.append((c, tick()))
            G.append(tick())
    return Geo([Piece(np.array(V), F, U, C, G)])


def bar(key, a, b, r, mat, n=6, cap=None, **kw):
    """Straight round bar from a to b, drawn along +X so that equal bars share their picture."""
    L = float(np.linalg.norm(np.subtract(b, a)))
    return tube(key, [(0, 0, 0), (L, 0, 0)], r, mat, n, cap, **kw).at(aim(a, b))


def lathe(key, prof, mat, n=24, tol=0.0, d=1.0, folds=1, wave=None, arc=1.0):
    """Turned body around Z. prof = (radius, height) from the lower middle outwards and up; it closes where the radius is 0. wave(angle, z) = share of the radius."""
    prof = np.asarray(prof, float)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))]
    circ = 2 * math.pi * prof[:, 0].max()
    keep = _keep(prof, tol)
    prof, s = _cuts(prof[keep], s[keep], folds)
    V, rings = [], []
    for r, z in prof:
        ring = []
        for j in range(n):
            w = -2 * math.pi * j / n * arc
            q = r * (1 + (wave(w, z) if wave else 0))
            ring.append(len(V))
            V.append((q * math.cos(w), q * math.sin(w), z))
        rings.append(ring)
    F, U, C, G = _rings(key, rings, s, circ, mat, folds, np.array(V), d)
    if arc < 1:
        hit = [q for q, f in enumerate(F) if not any({r[0], r[-1]} <= set(f) for r in rings)]
        F, U, C, G = [[x[q] for q in hit] for x in (F, U, C, G)]
    return Geo([Piece(np.array(V), F, U, C, G)])


def under(key, r, z, mat, n, d=1.0):
    """Closes a turned body from below; for those that lie on their side."""
    return lathe(key, [(0, z), (r, z)], mat, n, d=d)


def arc2(cx, cy, r, a0, a1, n):
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def _inset(o, b):
    o = np.asarray(o, float)
    e = np.roll(o, -1, 0) - o
    L = np.linalg.norm(e, axis=1)
    e = e / np.maximum(L, 1e-9)[:, None]
    n = np.stack([-e[:, 1], e[:, 0]], 1)
    p = np.roll(n, 1, 0)
    c = np.maximum(1 + (n * p).sum(1), 0.35)
    return o + (n + p) / c[:, None] * b


def prism(key, outline, t, mat, side=None, bev=0.0, back=True, edges=None, d=1.0, own=False, size=None, sided=1.0):
    """Board with any outline (counter-clockwise in x, y), t thick, lying from z = 0 to t. edges(i, a, b) may return (chart, uv of a, uv of b) for a side. size = (x0, y0, w, h) of the picture, when it is larger than the outline. own = True: the back has its own picture, 'read': the same one, so that writing can be read on both sides."""
    o = np.asarray(outline, float)
    n = len(o)
    lo, hi = o.min(0), o.max(0)
    if size:
        lo, hi = np.array(size[:2]), np.array(size[:2]) + size[2:]
    top = chart(f'{key}.t', *(hi - lo), mat, d)
    low = chart(f'{key}.b', *(hi - lo), mat, d) if own is True and back else top
    i0 = _inset(o, bev) if bev > 0 else o
    V = [(x, y, 0) for x, y in o] + [(x, y, t - bev) for x, y in o] + ([(x, y, t) for x, y in i0] if bev > 0 else [])
    head = 2 * n if bev > 0 else n
    F, U, C, G = [], [], [], []
    ti, bi, si = tick(), tick(), tick()
    F.append([head + i for i in range(n)])
    U.append(i0 - lo)
    C.append((top, ti))
    G.append(tick())
    if back:
        F.append(list(range(n))[::-1])
        U.append(np.stack([hi[0] - o[:, 0] if own else o[:, 0] - lo[0], o[:, 1] - lo[1]], 1)[::-1])
        C.append((low, bi))
        G.append(tick())
    L = np.linalg.norm(np.roll(o, -1, 0) - o, axis=1)
    s = np.r_[0, np.cumsum(L)]
    sc = None
    for i in range(n):
        j = (i + 1) % n
        if bev > 0:
            F.append([n + i, n + j, 2 * n + j, 2 * n + i])
            U.append(np.clip(np.array([o[i] - lo, o[j] - lo, i0[j] - lo, i0[i] - lo]), 0, None))
            C.append((top, ti))
            G.append(tick())
        own_edge = edges(i, o[i], o[j]) if edges else None
        if own_edge:
            c, ua, ub = own_edge
            C.append((c, si))
            U.append(np.array([(ua[0], ua[1]), (ub[0], ub[1]), (ub[0], ub[1] + t), (ua[0], ua[1] + t)]))
        else:
            sc = sc or chart(f'{key}.e', s[-1], t, side or mat, d * sided)
            C.append((sc, si))
            U.append(np.array([(s[i], 0), (s[i + 1], 0), (s[i + 1], t - bev), (s[i], t - bev)]))
        F.append([i, j, n + j, n + i])
        G.append(-2 - i // 1000)
    g = tick()
    G = [g if x < 0 else x for x in G]
    e = np.roll(o, -1, 0) - o
    turn = [abs(np.degrees(np.arctan2(e[i - 1][0] * e[i][1] - e[i - 1][1] * e[i][0], e[i - 1] @ e[i]))) for i in range(n)]
    q, seen = g, 0
    for x in range(len(F)):
        if G[x] == g:
            if turn[seen] > 50:
                q = tick()
            G[x] = q
            seen += 1
    return Geo([Piece(np.array(V), F, U, C, G)])


def plank(key, L, W, H, mat, fresh=None, snap=0.0, seed=0, end=None, bev=0.0):
    """Board along +X from 0 to L, W wide (y), H thick (z), both centred. snap = metres broken off its far end; the torn end shows `fresh` wood."""
    if not snap:
        return box(key, L, W, H, mat, bev, end=end).at(L / 2, 0, 0)
    g, n = rng(key, seed, 'snap'), max(5, int(W / 0.022))
    ys = np.linspace(W / 2, -W / 2, n)
    x1 = L - snap
    jag = np.clip(0.05 + 0.45 * W, 0.05, 0.22)
    xs = x1 + jag * (g.random(n) - 0.6) * np.where(np.arange(n) % 2, 1.2, 0.4)
    o = [(0, W / 2), (0, -W / 2)] + [(float(np.clip(x, 0.02, L)), float(y)) for x, y in zip(xs[::-1], ys[::-1])]
    side, butt = chart(f'{key}.1', L, H, mat), chart(f'{key}.0', W, H, end or mat)
    tip = chart('splint', 0.25, 0.08, fresh or mat)

    def edges(i, a, b):
        if i == 0:
            return butt, (0, 0), (W, 0)
        if i in (1, len(o) - 1):
            return side, (min(a[0], L), 0), (min(b[0], L), 0)
        q = g.random() * 0.12
        return tip, (q, 0.0), (q + 0.05, 0.0)
    p = prism(key + '~', o, H, mat, side=end, edges=edges, size=(0, -W / 2, L, W))
    a = chart(f'{key}.2', L, W, mat)
    for q in p.p:
        q.ch = [(a, i) if c == key + '~.t' else (c, i) for c, i in q.ch]
        q.uv = [np.clip(u, 0, None) for u in q.uv]
    CHARTS.pop(key + '~.t', None)
    return p.at(0, 0, -H / 2)


def grid(key, nu, nv, fn, w, h, mat, back=True, d=1.0, mask=None, gap=0.002):
    """Sheet: fn(u, v) with u, v in 0..1 as arrays gives points. The front is the side from which u runs right and v up. mask(u, v) = keep the field."""
    u, v = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1), indexing='ij')
    P = np.stack(np.broadcast_arrays(*fn(u.ravel(), v.ravel())), 1).astype(float)
    c = chart(key, w, h, mat, d)
    i1, i2, g1, g2 = tick(), tick(), tick(), tick()
    F, U, C, G = [], [], [], []
    N = len(P)
    if back:
        a = P.reshape(nu + 1, nv + 1, 3)
        du, dv = np.gradient(a, axis=0), np.gradient(a, axis=1)
        nn = np.cross(du, dv)
        nn /= np.maximum(np.linalg.norm(nn, axis=2), 1e-9)[..., None]
        P = np.r_[P, P - nn.reshape(-1, 3) * gap]
    uvw = np.stack([u.ravel() * w, v.ravel() * h], 1)
    for i in range(nu):
        for j in range(nv):
            if mask is not None and not mask((i + 0.5) / nu, (j + 0.5) / nv):
                continue
            q = [i * (nv + 1) + j, (i + 1) * (nv + 1) + j, (i + 1) * (nv + 1) + j + 1, i * (nv + 1) + j + 1]
            q = [a for n, a in enumerate(q) if not any(np.allclose(P[a], P[b], atol=1e-6) for b in q[:n])]
            if len(q) < 3:
                continue
            flat = len(q) < 4 or abs(np.linalg.det(P[q[1:]] - P[q[0]])) < 1e-7
            for q in [q] if flat else [q[:3], [q[0], q[2], q[3]]]:
                F.append(q)
                U.append(uvw[q])
                C.append((c, i1))
                G.append(g1)
                if back:
                    F.append([x + N for x in q[::-1]])
                    U.append(uvw[q[::-1]])
                    C.append((c, i2))
                    G.append(g2)
    return Geo([Piece(P, F, U, C, G)])


def rail(key, sec, a, b, mat, d=1.0, roll=0, folds=1, L=None, cap=True):
    """Rolled steel: a closed section (y, z) drawn from a to b."""
    sec = np.asarray(sec, float)
    n, L0 = len(sec), float(np.linalg.norm(np.subtract(b, a)))
    e = np.linalg.norm(np.roll(sec, -1, 0) - sec, axis=1)
    s = np.r_[0, np.cumsum(e)]
    w = (L or L0) / folds
    c = chart(f'{key}.s', w, s[-1], mat, d)
    V, F, U, C, G = [], [], [], [], []
    for f in range(folds):
        base = len(V)
        x0, x1 = L0 * f / folds, L0 * (f + 1) / folds
        V += [(x0, y, z) for y, z in sec] + [(x1, y, z) for y, z in sec]
        inst = tick()
        for i in range(n):
            j = (i + 1) % n
            F.append([base + i, base + n + i, base + n + j, base + j])
            U.append(np.array([(0, s[i]), (x1 - x0, s[i]), (x1 - x0, s[i + 1]), (0, s[i + 1])]))
            C.append((c, inst))
            G.append(tick())
    if cap:
        lo = sec.min(0)
        cc = chart(f'{key}.c', *(sec.max(0) - lo), mat, d * 0.6)
        F += [list(range(n)), [len(V) - n + i for i in range(n)][::-1]]
        U += [sec - lo, (sec - lo)[::-1]]
        C += [(cc, tick()), (cc, tick())]
        G += [tick(), tick()]
    q = Piece(np.array(V), F, U, C, G)
    area = sum(sec[i][0] * sec[(i + 1) % n][1] - sec[(i + 1) % n][0] * sec[i][1] for i in range(n))
    if area > 0:
        q.f, q.uv = [f[::-1] for f in q.f], [u[::-1] for u in q.uv]
    return Geo([q]).at(aim(a, b, roll))


def ell(w, t):
    """Section of angle iron with its corner at the origin."""
    return [(0, 0), (w, 0), (w, t), (t, t), (t, w), (0, w)]


def chunk(key, sx, sy, sz, mat, seed=0, n=13, d=1.0, keyed=3):
    """Broken lump: hull of random points. Lumps share `keyed` pictures per side."""
    g = rng(key, seed)
    p = g.normal(size=(n, 3))
    p /= np.linalg.norm(p, axis=1)[:, None]
    p *= (0.72 + 0.28 * g.random((n, 1)))
    p = np.sign(p) * abs(p) ** 0.75
    p = p / abs(p).max(0) * np.array([sx, sy, sz]) / 2
    bm = bmesh.new()
    for q in p:
        bm.verts.new(q)
    bmesh.ops.convex_hull(bm, input=bm.verts)
    bm.verts.ensure_lookup_table()
    loose = [v for v in bm.verts if not v.link_faces]
    for v in loose:
        bm.verts.remove(v)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(14), verts=bm.verts, edges=bm.edges)
    bm.verts.index_update()
    V = np.array([v.co[:] for v in bm.verts])
    F, U, C, G = [], [], [], []
    inst = {}
    h = np.array([sx, sy, sz]) / 2
    for f in bm.faces:
        nn = np.array(f.normal[:])
        a = int(np.argmax(abs(nn)))
        s = 1 if nn[a] > 0 else -1
        u, w = [i for i in range(3) if i != a]
        q = [v.index for v in f.verts]
        F.append(q)
        U.append(np.clip(np.stack([V[q][:, u] + h[u], V[q][:, w] + h[w]], 1), 0, None))
        c = chart(f'{key}.{a}{"+" if s > 0 else "-"}{seed % keyed}', 2 * h[u], 2 * h[w], mat, d)
        C.append((c, inst.setdefault((a, s), tick())))
        G.append(tick())
    bm.free()
    return Geo([Piece(V, F, U, C, G)])


_soft = {}


def soft(key, make, mat, tris, lod, d=1.0, angle=70):
    """Free form: make() returns a Blender object once. It gets one unwrapped picture; the steps are thinned out of the same mesh. The object itself is kept as the source of the fine normals."""
    import dpkit as k
    if key not in _soft:
        high = make()
        steps = []
        for i, n in enumerate(tris):
            o = k.copy(steps[0] if i else high, f'{key}_{i}')
            if i == 0:
                k.decimate(o, n, 0, angle)
                k.unwrap(o, 0.006, 55)
            else:
                k.decimate(o, n, 0, angle)
            steps.append(o)
        me = steps[0].data
        area = sum(p.area for p in me.polygons)
        uv = np.empty(len(me.loops) * 2, np.float32)
        me.uv_layers[0].uv.foreach_get('vector', uv)
        uv = uv.reshape(-1, 2)
        me.calc_loop_triangles()
        ua = sum(abs(np.cross(np.r_[uv[t.loops[1]] - uv[t.loops[0]], 0], np.r_[uv[t.loops[2]] - uv[t.loops[0]], 0])[2]) / 2 for t in me.loop_triangles)
        side = math.sqrt(area / max(ua, 1e-9))
        chart(key, side, side, mat, d)
        out = []
        for o in steps:
            me = o.data
            v = np.empty(len(me.vertices) * 3, np.float32)
            me.vertices.foreach_get('co', v)
            uv = np.empty(len(me.loops) * 2, np.float32)
            me.uv_layers[0].uv.foreach_get('vector', uv)
            uv = np.clip(uv.reshape(-1, 2), 0, 1) * side
            out.append((v.reshape(-1, 3), [list(p.vertices) for p in me.polygons], [uv[list(p.loop_indices)] for p in me.polygons]))
            bpy.data.objects.remove(o)
        high.hide_render = True
        high.location = (0, 0, 0)
        _soft[key] = (high, out)
    v, f, uv = _soft[key][1][min(lod, len(tris) - 1)]
    i, g = tick(), tick()
    return Geo([Piece(v.copy(), f, uv, [(key, i)] * len(f), [g] * len(f))])


def corner_normals(p, limit=50.0):
    """Normals per corner: weighted by area, so that large faces stay flat and narrow chamfers carry the turn."""
    nf = len(p.f)
    fn, area = np.zeros((nf, 3)), np.zeros(nf)
    for i, f in enumerate(p.f):
        a = p.v[f]
        c = np.cross(a, np.roll(a, -1, 0)).sum(0) / 2
        area[i] = np.linalg.norm(c)
        fn[i] = c / max(area[i], 1e-12)
    ids = {}
    vid = [ids.setdefault(tuple(q), len(ids)) for q in np.round(p.v * 2e4).astype(int)]
    at = {}
    for i, f in enumerate(p.f):
        for x in f:
            at.setdefault(vid[x], []).append(i)
    cl, g = math.cos(math.radians(limit)), p.g
    out = []
    for i, f in enumerate(p.f):
        for x in f:
            n = np.zeros(3)
            for j in set(at[vid[x]]):
                dot = fn[i] @ fn[j]
                if j == i or (g[i] == g[j] and dot > -0.2) or dot > cl:
                    n += fn[j] * area[j]
            L = np.linalg.norm(n)
            out.append(n / L if L > 1e-12 else fn[i])
    return np.array(out)


def torus(key, R0, r, mat, n=32, m=8, d=1.0, flat=1.0):
    """Ring around Z."""
    a = np.linspace(-math.pi, math.pi, m + 1)
    return lathe(key, np.stack([R0 + r * np.cos(a), r * flat * np.sin(a)], 1), mat, n, d=d)


def snapped(key, path, r, mat, fresh, n=10, tooth=0.12, seed=0, **kw):
    """Tube whose far end is torn off: long splinters for wood, short teeth for metal."""
    g = tube(key, path, r, mat, n, **kw)
    p = g.p[0]
    a, b = np.asarray(path[-2], float), np.asarray(path[-1], float)
    t = (b - a) / np.linalg.norm(b - a)
    i = np.arange(len(p.v) - n, len(p.v))
    q = rng(key, seed, 'tooth')
    push = tooth * (q.random(n) * 0.9 - 0.45) * np.where(np.arange(n) % 2, 1.0, 0.35)
    p.v[i] += t * push[:, None]
    mid = len(p.v)
    p.v = np.r_[p.v, [p.v[i].mean(0) - t * tooth * 0.25]]
    c, inst, grp = chart('splint', 0.25, 0.08, fresh), tick(), tick()
    for j in range(n):
        p.f.append([int(i[(j + 1) % n]), int(i[j]), mid])
        u = q.random() * 0.15
        p.uv.append(np.array([(u + 0.02, 0.0), (u, 0), (u + 0.01, 0.06)]))
        p.ch.append((c, inst))
        p.g.append(grp)
    return g


def lay(g, floor=0.0):
    """Moves a thing up or down until it touches the ground."""
    return g.at(0, 0, floor - g.box()[0][2])


def card(key, w, h, mat, d=1.0, back=True):
    """Flat piece standing in the plane y = 0, front towards -Y, foot in the middle of the lower edge. Four triangles with its back."""
    return grid(key, 1, 1, lambda u, v: ((u - 0.5) * w, 0 * u, v * h), w, h, mat, back=back, d=d)


def ring2(key, R1, R0, mat, n=8, d=1.0):
    """Flat ring in the plane y = 0, seen from both sides."""
    f = lambda u, v: ((R0 + (R1 - R0) * v) * np.cos(-u * math.tau), 0 * u, (R0 + (R1 - R0) * v) * np.sin(-u * math.tau))
    return grid(key, n, 1, f, math.tau * R1, R1 - R0, mat, d=d)
