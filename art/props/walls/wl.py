"""Puts light wall pieces together out of the shared sheets. The stones are in the sheets; triangles go into the outline only.
Game frame everywhere: +Y up, x along the wall, +z the front. Every step of detail is written by hand from the same outline."""
import json
import math
import shutil
import struct
import subprocess
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt

import hf

PARTS = hf.RAW / 'parts'
TILE = {'mason_stone': 2.5, 'mason_brick': 2.6, 'mason_plaster': 3.0, 'mason_concrete': 2.5, 'mason_rubble': 2.5, 'mason_timber': 2.5, 'mason_mud': 3.0, 'mason_ashlar': 3.6, 'mason_rooms': 6.4, 'mason_snow': 3.0, 'mason_steel': 2.0, 'mason_ballast': 2.5}
F = 'pntcg'


class Soup:
    """Loose triangles: position, normal, uv (in repeats of the sheet), colour, tangent for each corner, and the sheet."""

    def __init__(self, p=None, n=None, t=None, c=None, g=None, s=None):
        z = lambda a, k: np.zeros((0, 3, k)) if a is None else np.asarray(a, float)
        self.p, self.n, self.t, self.c, self.g = z(p, 3), z(n, 3), z(t, 2), z(c, 3), z(g, 4)
        self.s = np.zeros(0, object) if s is None else (np.full(len(self.p), s, object) if isinstance(s, str) else s)

    def __add__(self, o):
        return total([self, o])

    def __len__(self):
        return len(self.p)

    def keep(self, m):
        return Soup(*(getattr(self, k)[m] for k in F), self.s[m])

    def move(self, m):
        """m = 3 x 3 or 4 x 4, scale allowed."""
        m = np.asarray(m, float)
        a = m[:3, :3]
        n = self.n @ np.linalg.inv(a)
        n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
        g = self.g[..., :3] @ a.T
        g /= np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-9)
        side = -1 if np.linalg.det(a) < 0 else 1
        q = Soup(self.p @ a.T + (m[:3, 3] if m.shape == (4, 4) else 0), n, self.t, self.c, np.concatenate([g, self.g[..., 3:] * side], -1), self.s)
        return q if side > 0 else Soup(*(getattr(q, k)[:, ::-1] for k in F), q.s)

    def at(self, x=0, y=0, z=0):
        return Soup(self.p + [x, y, z], self.n, self.t, self.c, self.g, self.s)

    def paint(self, c):
        """A colour, or a function of positions and normals (n, 3) that gives colours; multiplies."""
        k = np.asarray(c(self.p.reshape(-1, 3), self.n.reshape(-1, 3))).reshape(-1, 3, 3) if callable(c) else np.asarray(c, float)
        return Soup(self.p, self.n, self.t, np.clip(self.c * k, 0, 1), self.g, self.s)


def total(l):
    l = [s for s in l if s is not None and len(s)]
    return Soup(*(np.concatenate([getattr(s, k) for s in l]) for k in F), np.concatenate([s.s for s in l])) if l else Soup()


def Ry(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def Rx(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def Rz(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def M(rot=np.eye(3), x=0, y=0, z=0, scale=1.0):
    m = np.eye(4)
    m[:3, :3] = np.asarray(rot) @ np.diag(np.broadcast_to(scale, 3))
    m[:3, 3] = x, y, z
    return m


def quad(a, b, c, d, sheet, u=(0, 0), along=None, colour=1.0, normal=None, uv=None):
    """Four corners, counterclockwise from outside. The sheet lies on it in metres, u along `along` (default a -> b), starting at `u` in a."""
    p = np.array([a, b, c, d], float)
    n = np.cross(p[1] - p[0], p[3] - p[0]) + np.cross(p[3] - p[2], p[1] - p[2])
    n /= max(np.linalg.norm(n), 1e-12)
    x = p[1] - p[0] if along is None else np.array(along, float)
    x = x - n * (x @ n)
    x /= max(np.linalg.norm(x), 1e-12)
    y = np.cross(n, x)
    k = TILE[sheet]
    t = np.stack([((p - p[0]) @ x + u[0]) / k, ((p - p[0]) @ y + u[1]) / k], -1) if uv is None else np.array(uv, float)
    col = np.broadcast_to(np.asarray(colour, float).reshape(-1, 1) if np.ndim(colour) == 1 and len(colour) == 4 else np.asarray(colour, float), (4, 3))
    i = np.array([[0, 1, 2], [0, 2, 3]])
    nn = np.broadcast_to(n if normal is None else np.array(normal, float), (4, 3))
    g = np.broadcast_to(np.append(x, 1.0), (4, 4))
    s = Soup(p[i], nn[i], t[i], col[i], g[i], sheet)
    area = np.linalg.norm(np.cross(s.p[:, 1] - s.p[:, 0], s.p[:, 2] - s.p[:, 0]), axis=1)
    return s.keep(area > 1e-7)


def box(x0, x1, y0, y1, z0, z1, sheet, u=(0, 0), skip='', colour=1.0, long=0):
    """Straight box; `skip` leaves out faces by letter (x X y Y z Z, lower case = low side). `long` = axis the sheet runs along."""
    P = lambda i, j, k: (x1 if i else x0, y1 if j else y0, z1 if k else z0)
    f = {'Z': ((0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)), 'z': ((1, 0, 0), (0, 0, 0), (0, 1, 0), (1, 1, 0)), 'X': ((1, 0, 1), (1, 0, 0), (1, 1, 0), (1, 1, 1)), 'x': ((0, 0, 0), (0, 0, 1), (0, 1, 1), (0, 1, 0)),
         'Y': ((0, 1, 1), (1, 1, 1), (1, 1, 0), (0, 1, 0)), 'y': ((0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1))}
    ax = np.eye(3)[long]
    return total([quad(*(P(*q) for q in c), sheet, u, None if k in ('Xx', 'yY', 'zZ')[long] or k.lower() == 'xyz'[long] else ax, colour) for k, c in f.items() if k not in skip])


def lay(tris, side, z, sheet, uv=(1, 0, 0), shade=None):
    """Flat triangles [(x, y) * 3] drawn as seen from the front, put on the front (side 1) or the back (-1) of a wall at depth z(x, y).
    uv = (stretch along the wall, start along it, start upwards), metres."""
    if not len(tris):
        return Soup()
    q = np.array(tris, float)
    f = z if callable(z) else (lambda x, y: z)
    c = np.ones(q.shape[:2] + (3,)) if shade is None else np.array([[np.broadcast_to(shade(x, y, side), 3) for x, y in t] for t in q], float)
    p = np.array([[(x, y, side * f(x, y)) for x, y in t] for t in q])
    k = TILE[sheet]
    t = np.stack([(q[..., 0] * side * uv[0] + uv[1]) / k, (q[..., 1] + uv[2]) / k], -1)
    n, g = np.zeros_like(p), np.zeros(p.shape[:2] + (4,))
    n[..., 2], g[..., 0], g[..., 3] = side, side, 1
    o = Soup(p, n, t, c, g, sheet)
    if side < 0:
        o = Soup(*(getattr(o, k)[:, ::-1] for k in F), o.s)
    area = np.linalg.norm(np.cross(o.p[:, 1] - o.p[:, 0], o.p[:, 2] - o.p[:, 0]), axis=1)
    return o.keep(area > 1e-7)


def strip(low, high):
    """Triangles between two lines that run from left to right, `low` under `high`."""
    i, j, out = 0, 0, []
    while i < len(low) - 1 or j < len(high) - 1:
        if j == len(high) - 1 or (i < len(low) - 1 and low[i + 1][0] <= high[j + 1][0]):
            out.append((low[i], low[i + 1], high[j]))
            i += 1
        else:
            out.append((low[i], high[j + 1], high[j]))
            j += 1
    return out


def ring(outer, hole):
    """Triangles between two loops, both counterclockwise around the middle of the hole."""
    c = np.mean(hole, 0)
    ang = lambda l: np.unwrap([math.atan2(y - c[1], x - c[0]) for x, y in l])
    a, b = ang(outer), ang(hole)
    k = int(np.argmin(np.abs((b - a[0] + math.pi) % (2 * math.pi) - math.pi)))
    hole = list(hole[k:]) + list(hole[:k])
    b = ang(hole)
    b += 2 * math.pi * round((a[0] - b[0]) / (2 * math.pi))
    a, b = np.append(a, a[0] + 2 * math.pi), np.append(b, b[0] + 2 * math.pi)
    outer, hole, i, j, out = list(outer) + [outer[0]], hole + [hole[0]], 0, 0, []
    while i < len(outer) - 1 or j < len(hole) - 1:
        if j == len(hole) - 1 or (i < len(outer) - 1 and a[i + 1] <= b[j + 1]):
            out.append((outer[i], outer[i + 1], hole[j]))
            i += 1
        else:
            out.append((outer[i], hole[j + 1], hole[j]))
            j += 1
    return out


def fan(loop):
    return [(loop[0], loop[i], loop[i + 1]) for i in range(1, len(loop) - 1)]


def lip(line, side, z, depth, sheet, colour=1.0):
    """Broken edge along a line of (x, y), the material on its left as seen from the front, going `depth` into the wall."""
    f = z if callable(z) else (lambda x, y: z)
    out = []
    for (x0, y0), (x1, y1) in zip(line, line[1:]):
        a, b = (x0, y0, side * f(x0, y0)), (x1, y1, side * f(x1, y1))
        c, d = (x1, y1, side * (f(x1, y1) - depth)), (x0, y0, side * (f(x0, y0) - depth))
        out.append(quad(*((a, d, c, b) if side > 0 else (a, b, c, d)), sheet, (x0, y0), colour=colour))
    return total(out)


def blob(x, y, rx, ry, n, seed, ragged=0.25):
    """Ragged round loop, counterclockwise."""
    g = np.random.default_rng(seed)
    a = np.sort((np.arange(n) + g.uniform(-0.3, 0.3, n)) / n * 2 * math.pi)
    r = 1 + ragged * g.uniform(-1, 0.6, n)
    return [(x + rx * k * math.cos(t), y + ry * k * math.sin(t)) for t, k in zip(a, r)]


def body(cols, rows, half, sheet, uv=(1, 0, 0), back=None, core=None, shade=None, ends=True, top=True):
    """Upright wall of columns [(x0, x1, top at x0, top at x1), ...] from the lowest of `rows` up. half(x, y, side) = depth of a face.
    back = (sheet, uv) of the other face, core = sheet of the top, steps and ends."""
    core = core or sheet
    sh = shade or (lambda x, y, side: 1.0)
    dye = lambda q: q.paint(lambda p, n: np.array([np.broadcast_to(sh(c[0], c[1], 0), 3) for c in p]))
    P = lambda x, y, s: (x, y, s * half(x, y, s))
    out = []
    for side in (1, -1):
        name, m = (sheet, uv) if side > 0 or back is None else back
        tris = []
        for x0, x1, h0, h1 in cols:
            ys = [y for y in rows if y < min(h0, h1) - 0.04]
            for i, y in enumerate(ys):
                a0, a1 = (h0, h1) if i == len(ys) - 1 else (ys[i + 1],) * 2
                tris += [((x0, y), (x1, y), (x1, a1)), ((x0, y), (x1, a1), (x0, a0))]
        out.append(lay(tris, side, lambda x, y, s=side: half(x, y, s), name, m, sh))
    if top:
        out += [dye(quad(P(x0, h0, 1), P(x1, h1, 1), P(x1, h1, -1), P(x0, h0, -1), core, (x0 + uv[1], 0.3), (1, 0, 0))) for x0, x1, h0, h1 in cols]
    foot = rows[0]

    def edge(x, lo, hi, s):
        a, b, c, d = P(x, lo, 1), P(x, lo, -1), P(x, hi, -1), P(x, hi, 1)
        out.append(dye(quad(*((a, b, c, d) if s > 0 else (b, a, d, c)), core, (uv[1] + 0.4, lo + uv[2]))))
    for a, b in zip(cols, cols[1:]):
        if abs(a[1] - b[0]) > 1e-4:
            edge(a[1], foot, a[3], 1)
            edge(b[0], foot, b[2], -1)
        elif a[3] > b[2] + 0.01:
            edge(a[1], b[2], a[3], 1)
        elif b[2] > a[3] + 0.01:
            edge(a[1], a[3], b[2], -1)
    if ends:
        edge(cols[0][0], foot, cols[0][2], -1)
        edge(cols[-1][1], foot, cols[-1][3], 1)
    return total(out)


C = 2.6 / 34
SPOT = json.loads((hf.RAW / 'timber.json').read_text())


def jag(a, b, n, seed, drop=0.0):
    """Broken edge from a to b in steps of whole bricks, n steps."""
    g = np.random.default_rng(seed)
    xs = np.linspace(a[0], b[0], n + 1)
    xs[1:-1] += g.uniform(-0.3, 0.3, n - 1) * abs(b[0] - a[0]) / n
    out = [a]
    for i in range(1, n):
        y = a[1] + (b[1] - a[1]) * i / n + g.uniform(-0.22, 0.22) - drop * math.sin(math.pi * i / n)
        y = round(y / C) * C
        if abs(y - out[-1][1]) > 0.12 and i % 2:
            out.append((float(xs[i]) + g.uniform(-0.03, 0.03), out[-1][1] + g.uniform(-0.04, 0.04)))
        out.append((float(xs[i]), y))
    return out + [b]


def simple(line, n):
    """The n points of a line that carry its shape, ends included."""
    l = list(line)
    while len(l) > n:
        a = [abs((q[0] - p[0]) * (s[1] - p[1]) - (s[0] - p[0]) * (q[1] - p[1])) for p, q, s in zip(l, l[1:], l[2:])]
        l.pop(int(np.argmin(a)) + 1)
    return l


def rod(a, b, r, bend=0.0, seed=0):
    """Three-sided bar of rusty steel, bent in the middle."""
    a, b = np.array(a, float), np.array(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    u = np.cross(d, [0.3, 0.2, 0.9])
    u /= np.linalg.norm(u)
    v = np.cross(d, u)
    g = np.random.default_rng(seed)
    path = [a, (a + b) / 2 + (u * g.uniform(-1, 1) + v * g.uniform(-1, 1)) * bend, b] if bend else [a, b]
    lo, w = SPOT['steel']
    rim = [u * r * math.cos(k * 2.094) + v * r * math.sin(k * 2.094) for k in range(4)]
    out = []
    for p, q in zip(path, path[1:]):
        for i in range(3):
            out.append(quad(p + rim[i], p + rim[i + 1], q + rim[i + 1], q + rim[i], 'mason_timber', uv=[(0.1 + i * 0.1, lo + 0.005), (0.12 + i * 0.1, lo + 0.005), (0.12 + i * 0.1, lo + 0.9 * w), (0.1 + i * 0.1, lo + 0.9 * w)], along=d))
    return total(out)


def across(d):
    """Level direction across d; along x when d points straight up."""
    u = np.cross((0, 1, 0) if abs(d[1]) < 0.999 else (0, 0, -1), d)
    return u / np.linalg.norm(u)


def stick(p, d, l, w, h, strip_, seed=0, close=False):
    """Beam from p along d, w wide and h high, in a strip of the timber sheet."""
    lo, k = SPOT[strip_]
    g = np.random.default_rng(seed)
    d = np.array(d, float) / np.linalg.norm(d)
    u = across(d)
    v = np.cross(d, u)
    p = np.array(p, float)
    c = [u * w / 2 * a + v * h / 2 * b for a, b in ((1, -1), (1, 1), (-1, 1), (-1, -1))]
    x = g.uniform(0, 1)
    out = []
    for i in range(4):
        a, b = c[i], c[(i + 1) % 4]
        out.append(quad(p + a, p + b, p + b + d * l, p + a + d * l, 'mason_timber', along=d, uv=[(x + i * 0.13, lo + 0.92 * k), (x + i * 0.13, lo + 0.08 * k), (x + i * 0.13 + l / 2.5, lo + 0.08 * k), (x + i * 0.13 + l / 2.5, lo + 0.92 * k)]))
    lo, k = SPOT['ends']
    e = 5 + int(g.integers(3)) if strip_.startswith('char') else int(g.integers(5))
    f = lambda q: ((e + 0.5) / 8 + (q @ u) / 2.5 * 0.9, lo + k / 2 + (q @ v) / 2.5 * 0.9)
    out.append(quad(*(p + d * l + q for q in (c[3], c[0], c[1], c[2])), 'mason_timber', uv=[f(q) for q in (c[3], c[0], c[1], c[2])], along=u))
    if close:
        out.append(quad(*(p + q for q in (c[0], c[3], c[2], c[1])), 'mason_timber', uv=[f(q) for q in (c[0], c[3], c[2], c[1])], along=-u))
    return total(out)


def fit(must, may, most):
    """All of `must`, and of `may` whatever finds room, first come first served."""
    out, n = [must], len(must)
    for s in may:
        if n + len(s) <= most:
            out.append(s)
            n += len(s)
    return total(out)


_parts = {}


def part(name):
    if name not in _parts:
        d = np.load(PARTS / f'{name}_0.npz', allow_pickle=True)
        _parts[name] = Soup(d['p'], d['n'], d['t'], np.ones_like(d['p']), d['g'], str(d['s']))
    return _parts[name]


_spot = {}


def crate(name, skip='y'):
    """A part as a plain box that shows the widest patch of its picture on every side."""
    lo, hi = bounds(name)
    if name not in _spot:
        d = cv2.distanceTransform(cv2.copyMakeBorder(island(name), 1, 1, 1, 1, cv2.BORDER_CONSTANT), cv2.DIST_L2, 5)
        y, x = np.unravel_index(np.argmax(d), d.shape)
        _spot[name] = (x - 1) / 1024, 1 - (y - 1) / 1024, d.max() * 0.72 / 1024
    x, y, r = _spot[name]
    b = box(lo[0], hi[0], lo[1], hi[1], lo[2], hi[2], 'mason_stone', skip=skip)
    for i in range(len(b)):
        k = (b.p[i] - lo) / (hi - lo) * 2 - 1
        a = [j for j in range(3) if j != int(np.argmax(np.abs(b.n[i, 0])))]
        b.t[i] = np.column_stack([x + r * k[:, a[0]], y + r * k[:, a[1]]])
        g = np.eye(3)[a[0]]
        b.g[i] = np.append(g, np.sign(np.cross(b.n[i, 0], g)[a[1]]))
    b.s[:] = 'mason_bits'
    return b


def bounds(name):
    p = part(name).p.reshape(-1, 3)
    return p.min(0), p.max(0)


def earth(foot=0.55, high=0.4, tone=(0.52, 0.50, 0.34)):
    """Splashed earth and damp at the foot of a wall, for `body(shade=...)`."""
    t = np.array(tone)
    return lambda x, y, side: 1 - foot * math.exp(-max(y, 0) / high) * (1 - t)


def noise(seed):
    """Smooth random function of x, about -1..1."""
    g = np.random.default_rng(seed)
    a, w = g.uniform(0, 6.283, 4), g.uniform(0.8, 1.25, 4) * np.array([1.1, 2.3, 4.7, 9.1])
    return lambda x: float(sum(math.sin(x * w[i] + a[i]) * k for i, k in enumerate((0.45, 0.3, 0.17, 0.08))))


def mound(hx, hz, high, seed, nx, nz, sheet='mason_rubble', tint=1.0, ragged=0.3, u=(0.0, 0.0), peak=0.0, x0=None):
    """Heap that runs out flat to all sides. Returns the triangles and its height as a function (x, z)."""
    f, h = noise(seed), noise(seed + 1)

    def top(x, z):
        a = max(0.0, 1 - abs(x / hx) ** 6) if x0 is None else 1.0
        b = max(0.0, 1 - ((z - peak) / (hz * (1 + 0.12 * h(x * 1.3)))) ** 2)
        return high * a * b ** 0.8 * (1 + ragged * f(x * 1.7 + z * 2.1)) - 0.10 * (1 - min(1.0, a * b * 6)) - 0.02
    xs, zs = np.linspace(-hx, hx, nx + 1), peak + np.sin(np.linspace(-1, 1, nz + 1) * math.pi / 2) * hz * 1.12
    out, d = [], 0.12
    nrm = lambda x, z: np.array([top(x - d, z) - top(x + d, z), 2 * d, top(x, z - d) - top(x, z + d)])
    k = TILE[sheet]
    rows = [np.mean([top(x, z) for x in np.linspace(-hx * 0.6, hx * 0.6, 7)]) for z in zs]
    along = dict(zip(zs, np.concatenate([[0], np.cumsum(np.hypot(np.diff(zs), np.diff(rows)))])))
    for i in range(nx):
        for j in range(nz):
            c = [(xs[i], zs[j + 1]), (xs[i + 1], zs[j + 1]), (xs[i + 1], zs[j]), (xs[i], zs[j])]
            p = [(x, top(x, z), z) for x, z in c]
            q = quad(*p, sheet, along=(1, 0, 0), colour=tint, uv=[((x + u[0]) / k, (u[1] - along[z]) / k) for x, z in c])
            n = np.array([v / np.linalg.norm(v) for v in (nrm(x, z) for x, z in c)])
            q.n = n[np.array([[0, 1, 2], [0, 2, 3]])] if len(q) == 2 else q.n
            out.append(q)
    return total(out), top


def strew(names, n, hx, hz, top, seed, size=(0.8, 1.15), near=0.0, sink=0.35, tint=(0.8, 1.1), tilt=0.5, limit=9.0, plain=False):
    """Loose parts lying on a heap, thicker towards the wall they came from; `plain` = as boxes. The first ones stay the same when n shrinks."""
    g, out = np.random.default_rng(seed), []
    for i in range(n):
        nm = names[g.integers(len(names))]
        lo, hi = bounds(nm)
        x = ((i * 0.618 + 0.3) % 1 * 2 - 1) * hx
        z = near + g.choice([-1, 1]) * abs(g.triangular(0, 0.35, 1)) * (hz - 0.05)
        s = g.uniform(*size)
        lean = tilt * (0.3 if plain else 1)
        m = Ry(g.uniform(0, 6.283)) @ Rx(g.normal(0, lean)) @ Rz(g.normal(0, lean * 0.6))
        t = (crate(nm) if plain else part(nm)).move(M(m, 0, 0, 0, s))
        h = t.p[..., 1].max() - t.p[..., 1].min()
        y = top(x, z) - t.p[..., 1].min() - sink * h
        y -= max(0.0, y + t.p[..., 1].max() - limit)
        out.append(t.at(x, y, z).paint(g.uniform(*tint)))
    return total(out)


def grid(P, sheet, uv, colour=1.0):
    """Smooth surface through the places P[i][j]: i runs along u, j upwards as seen from outside. uv(i, j) in metres; `colour` a number, a colour or a function of the place."""
    P = np.asarray(P, float)
    a, b = np.gradient(P, axis=0), np.gradient(P, axis=1)
    n = np.cross(a, b)
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
    a = a - n * (a * n).sum(-1, keepdims=True)
    a /= np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)
    nu, nv = P.shape[0], P.shape[1]
    T = np.array([[uv(i, j) for j in range(nv)] for i in range(nu)], float) / TILE[sheet]
    C_ = np.array([[np.broadcast_to(colour(*P[i, j]) if callable(colour) else colour, 3) for j in range(nv)] for i in range(nu)], float)
    G = np.concatenate([a, np.ones(P.shape[:2] + (1,))], -1)
    k = [c for i in range(nu - 1) for j in range(nv - 1) for c in (((i, j), (i + 1, j), (i + 1, j + 1)), ((i, j), (i + 1, j + 1), (i, j + 1)))]
    I, J = np.array(k)[..., 0], np.array(k)[..., 1]
    s = Soup(P[I, J], n[I, J], T[I, J], C_[I, J], G[I, J], sheet)
    return s.keep(np.linalg.norm(np.cross(s.p[:, 1] - s.p[:, 0], s.p[:, 2] - s.p[:, 0]), axis=1) > 1e-7)


def glb(path, models):
    """models = {name: Soup}. One node each, one primitive per sheet, equal corners shared."""
    buf, views, acc, meshes, nodes, mats = bytearray(), [], [], [], [], []

    def put(a, kind, target, lim=False):
        a = np.ascontiguousarray(a)
        while len(buf) % 4:
            buf.append(0)
        views.append({'buffer': 0, 'byteOffset': len(buf), 'byteLength': a.nbytes, 'target': target})
        buf.extend(a.tobytes())
        d = {'bufferView': len(views) - 1, 'componentType': 5126 if a.dtype == np.float32 else 5125, 'count': len(a), 'type': kind}
        if lim:
            d.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        acc.append(d)
        return len(acc) - 1
    for name, s in models.items():
        prims = []
        for sheet in sorted(set(s.s)):
            q = s.keep(s.s == sheet)
            v = np.column_stack([getattr(q, k).reshape(-1, getattr(q, k).shape[-1]) for k in 'pntcg']).astype(np.float32)
            v[:, 6:8] -= np.floor(v[:, 6:8].min(0))
            _, first, inv = np.unique(np.round(v * np.array([5e3] * 3 + [60] * 3 + [5e3] * 2 + [128] * 3 + [30] * 4)).astype(np.int64), axis=0, return_index=True, return_inverse=True)
            v, t = v[first], inv.reshape(-1, 3)
            t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
            if sheet not in mats:
                mats.append(sheet)
            v[:, 7] = 1 - v[:, 7]
            v[:, 7] -= math.floor(v[:, 7].min())
            prims.append({'attributes': {'POSITION': put(v[:, :3], 'VEC3', 34962, True), 'NORMAL': put(v[:, 3:6], 'VEC3', 34962), 'TANGENT': put(v[:, 11:15], 'VEC4', 34962), 'TEXCOORD_0': put(v[:, 6:8], 'VEC2', 34962), 'COLOR_0': put(v[:, 8:11], 'VEC3', 34962)},
                          'indices': put(t.astype(np.uint32).ravel(), 'SCALAR', 34963), 'material': mats.index(sheet)})
        meshes.append({'name': name, 'primitives': prims})
        nodes.append({'name': name, 'mesh': len(meshes) - 1})
    while len(buf) % 4:
        buf.append(0)
    doc = {'asset': {'version': '2.0', 'generator': 'dpoint walls'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'materials': [{'name': m} for m in mats],
           'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(buf)}]}
    j = json.dumps(doc).encode()
    j += b' ' * (-len(j) % 4)
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(buf)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(buf), 0x004E4942) + bytes(buf))
    return mats


def finish(kind, models):
    """models = {'v0': (near, middle, far), 'v0x': ...}. Writes the file and the sheets it uses that are newer than the ones in the game."""
    flatly = {f'{n}_lod{i}': s for n, l in models.items() for i, s in enumerate(l)}
    raw = hf.RAW / f'{kind}.glb'
    used = glb(raw, flatly)
    hf.OUT.mkdir(parents=True, exist_ok=True)
    r = subprocess.run([shutil.which('node'), 'tools/blender/pack.mjs', str(raw), str(hf.OUT / f'{kind}.glb')], cwd=hf.ROOT, capture_output=True, text=True)
    print(r.stdout[-300:] + r.stderr[-600:])
    sheets(used)
    for n, l in models.items():
        print(f'  {n:6}', ' / '.join(str(len(s)) for s in l))
    print(kind, 'sheets', used, 'most triangles', [max(len(l[i]) for l in models.values()) for i in range(3)])


def sheets(names):
    for n in names:
        if n == 'rock':
            continue
        if n == 'mason_bits':
            bits()
        for k in ('', '_n'):
            src, dst = hf.RAW / f'{n}{k}.png', hf.OUT / f'{n}{k}.webp'
            if not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime:
                im = cv2.imread(str(src), cv2.IMREAD_UNCHANGED)
                Image.fromarray(im[..., [2, 1, 0, 3]], 'RGBA').save(dst, quality=82, alpha_quality=70, method=5, exact=True)
                print(dst.name, dst.stat().st_size // 1024, 'KB')


def bits():
    """The bake of parts.py as colour + roughness and normal + occlusion. The pictures parts.py wrapped around the pieces have a cast, taken out here; the gaps are filled from the nearest piece."""
    a, dst = hf.RAW / 'mason_bits.npz', hf.RAW / 'mason_bits.png'
    if dst.exists() and dst.stat().st_mtime > a.stat().st_mtime:
        return
    d = np.load(a)
    c, n, own = d['EMIT'].copy(), d['NORMAL'].copy(), np.zeros((1024, 1024), np.uint8)
    for f in sorted(PARTS.glob('*_0.npz')):
        name = f.name[:-6]
        m = island(name)
        tex = hf.source('tile' if name.startswith('tile') else 'concrete' if name.startswith('lump') else 'stone')[0].reshape(-1, 3).mean(0)
        c[m > 0] *= tex.mean() / tex * (0.82 if name.startswith(('stone', 'cope')) else 1)
        own |= m
    own[c.sum(-1) < 1e-4] = 0
    y, x = distance_transform_edt(own == 0, return_distances=False, return_indices=True)
    c, n = c[y, x], n[y, x]
    lum = c.mean(-1)
    for name, im in (('', np.dstack([hf.srgb(np.clip(c, 0, 1)), np.clip(0.92 - 0.25 * lum, 0, 1)])), ('_n', np.dstack([n[..., :2], 0 * lum, 0 * lum + 1]))):
        cv2.imwrite(str(hf.RAW / f'mason_bits{name}.png'), (np.clip(im, 0, 1)[..., [2, 1, 0, 3]] * 255 + 0.5).astype(np.uint8))


def island(name):
    """Where a part lies on the sheet of loose parts."""
    m = np.zeros((1024, 1024), np.uint8)
    for t in part(name).t:
        cv2.fillConvexPoly(m, np.round(np.column_stack([t[:, 0], 1 - t[:, 1]]) * 1024 * 16).astype(np.int32), 1, shift=4)
    return m
