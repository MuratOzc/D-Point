"""Leaf sheets: sprays of real leaf geometry, seen from straight above, as colour, normal and occlusion.
blender -b -P art/nature/sprays.py -- <scratch dir> [sheet ...]    then: python art/nature/sheets.py <scratch dir>
A sheet holds `cells` = (columns, rows) sprays that grow from the bottom centre of their cell upwards; `size` = width and height of a cell in metres.
"""
import json
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from treegen import frames, norm, spline

ART = Path(__file__).resolve().parents[1] / '_work/library'
LEAVES, TEX = ART / 'blender/hdenv/_cache/leaves', ART / 'out/env/_textures'
PIXELS = 2048


class Buf:
    def __init__(self):
        self.v, self.f, self.uv, self.c, self.m, self.n = [], [], [], [], [], 0

    def add(self, V, T, col, uv=None, mat=0):
        V, T = np.asarray(V, float).reshape(-1, 3), np.asarray(T, int).reshape(-1, 3)
        self.v.append(V)
        self.f.append(T + self.n)
        self.uv.append(np.zeros((len(V), 2)) if uv is None else uv)
        self.c.append(np.broadcast_to(np.asarray(col, float), (len(V), 3)))
        self.m.append(np.full(len(T), mat))
        self.n += len(V)


def path(rng, start, d, length, n=6, wob=0.1, pull=(0, 0, 0)):
    P, d = [np.asarray(start, float)], norm(np.asarray(d, float))
    for _ in range(n):
        d = norm(d + rng.normal(0, wob, 3) * [1, 0.6, 1] + np.asarray(pull))
        P.append(P[-1] + d * length / n)
    return np.array(P)


def stick(b, P, r0, r1, col, sides=5):
    Q, R = spline(np.asarray(P, float), np.linspace(r0, r1, len(P)), lambda r: 0.03)
    _, X, Y = frames(Q)
    a = np.arange(sides) / sides * 2 * np.pi
    V = Q[:, None] + R[:, None, None] * (np.cos(a)[None, :, None] * X[:, None] + np.sin(a)[None, :, None] * Y[:, None])
    i, j = np.meshgrid(np.arange(len(Q) - 1), np.arange(sides), indexing='ij')
    p, q = (i * sides + j).ravel(), (i * sides + (j + 1) % sides).ravel()
    b.add(V, np.concatenate([np.stack([p, q, q + sides], 1), np.stack([p, q + sides, p + sides], 1)]), col)


def outline(kind):
    """Leaf of length 1 along +y: outline to the right of the midrib."""
    t = np.linspace(0, 1, 9)
    if kind == 'lance':
        w = 0.085 * np.sin(np.pi * t ** 0.8) ** 0.8
    elif kind == 'willow':
        w = 0.068 * np.sin(np.pi * t ** 0.7) ** 0.9
    elif kind == 'oval':
        w = 0.27 * np.sin(np.pi * t ** 0.85) ** 0.75
    else:
        w = 0.17 * np.sin(np.pi * t ** 0.9)
    return np.stack([w, t], 1)


def drawn_leaf(kind, col):
    R = outline(kind)
    n = len(R)
    V = np.concatenate([np.stack([np.zeros(n), R[:, 1]], 1), R, R * [-1, 1]])
    T = []
    for i in range(n - 1):
        T += [(i, n + i, n + i + 1), (i, n + i + 1, i + 1), (i, i + 1, 2 * n + i + 1), (i, 2 * n + i + 1, 2 * n + i)]
    c = np.asarray(col) * np.concatenate([np.full(n, 1.35), np.full(2 * n, 0.95)])[:, None]
    return V, np.array(T), c, None


def lobed_leaf(col):
    """Vine leaf: five lobes with teeth round the stalk at the origin."""
    a = np.linspace(-2.65, 2.65, 53)
    r = 0.42 + 0.17 * np.cos(a * 2.45) ** 2 + 0.1 * np.exp(-a * a * 2) + 0.022 * np.cos(a * 29)
    V = np.concatenate([[[0, 0.0]], np.stack([np.sin(a) * r, np.cos(a) * r], 1), np.stack([np.sin(a) * r * 0.55, np.cos(a) * r * 0.55], 1)])
    k, T = len(a), []
    for i in range(k - 1):
        T += [(0, 1 + k + i + 1, 1 + k + i), (1 + k + i, 1 + k + i + 1, 1 + i + 1), (1 + k + i, 2 + i, 1 + i)]
    vein = np.exp(-((np.abs(np.sin(a * 2.45 / 2 * 1.0))) / 0.2) ** 2)
    c = np.asarray(col) * np.concatenate([[1.4], np.full(k, 0.95) + 0.1 * vein, 1 + 0.3 * vein])[:, None]
    return V, np.array(T)[:, ::-1], c, None


def scanned(species):
    from mathutils import Vector
    from mathutils.geometry import delaunay_2d_cdt
    out = []
    for l in json.loads((LEAVES / f'{species}.json').read_text()):
        p, (cx, cy, cs), sq = np.array(l['xy']), l['cell'], l['squeeze']
        y0, y1, n = p[:, 1].min(), p[:, 1].max(), len(p)
        mid = np.stack([np.zeros(5), np.linspace(y0 + 0.12 * (y1 - y0), y1 - 0.08 * (y1 - y0), 5)], 1)
        vv, _, ff, *_ = delaunay_2d_cdt([Vector(q) for q in np.concatenate([p, mid])], [(i, (i + 1) % n) for i in range(n)] + [(n + i, n + i + 1) for i in range(4)], [list(range(n))], 1, 1e-6)
        V, T = np.array([tuple(q) for q in vv]), np.array([f for f in ff if len(f) == 3])
        a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
        flip = (b - a)[:, 0] * (c - a)[:, 1] - (b - a)[:, 1] * (c - a)[:, 0] < 0
        T[flip] = T[flip][:, ::-1]
        out.append((V, T, None, np.stack([cx + (V[:, 0] / sq * 0.94 + 0.5) * cs, cy + (0.03 + 0.94 * V[:, 1]) * cs], 1)))
    return out


def leaf(b, shape, p, d, up, size, rng, tint, fold=0.3, curl=0.5):
    V, T, c, uv = shape
    x, y, f, a = V[:, 0], V[:, 1], fold * rng.uniform(0.4, 1.5), curl * rng.uniform(-0.2, 1.4) * V[:, 1]
    L = np.stack([x * np.cos(f), y * np.sinc(a / np.pi / 2), np.abs(x) * np.sin(f) - y * a / 2], 1) * size
    d = norm(d)
    n = norm(up - d * (up @ d))
    col = np.asarray(tint) * rng.uniform(0.8, 1.2) * (1 + rng.normal(0, 0.05, 3))
    b.add(p + L @ np.stack([np.cross(d, n), d, n], 1).T, T, np.ones((len(V), 3)) * col if c is None else c * col, uv, 0 if c is not None else 1)


def along(P, t):
    t = np.clip(np.asarray(t, float), 0, 0.9999) * (len(P) - 1)
    k = t.astype(int)
    return P[k] + (P[k + 1] - P[k]) * (t % 1)[..., None], norm(P[k + 1] - P[k])


def leafy(b, P, shapes, rng, o, first=0.15):
    L = np.linalg.norm(np.diff(P, axis=0), axis=1).sum()
    n = max(3, int(L * (1 - first) / o['gap']))
    for j in range(n):
        t = first + (1 - first) * (j + rng.uniform(0.2, 0.8)) / n
        if o.get('whorl'):
            t = 1 - (1 - t) ** 1.6
        q, ax = along(P, t)
        a = j * np.pi + rng.uniform(-0.5, 0.5) if not o.get('whorl') else j * 2.4
        side = norm(np.cross(ax, [0.05, 1, 0.05]))
        out = np.cos(a) * side + np.sin(a) * np.cross(ax, side) * o.get('deep', 0.6)
        hang = np.array([0, -0.15, 0]) if not o.get('hang') else np.array([0, 0, o['hang']])
        up = np.array([0, 1.0, 0]) + rng.normal(0, o.get('mess', 0.45), 3)
        d = out + ax * (o.get('rake', 0.6) + 0.5 * t) + hang
        leaf(b, shapes[rng.integers(len(shapes))], q + norm(d) * o.get('stalk', 0.004), d, up, rng.uniform(*o['leaf']), rng, o['tint'], o.get('fold', 0.3), o.get('curl', 0.5))


def broad(b, rng, o, shapes, w, h):
    """Main stem with shoots left and right, each with its own small shoots."""
    H = h * rng.uniform(0.7, 0.78)
    main = path(rng, (0, 0, 0), (rng.uniform(-0.1, 0.1), 0, 1), H, 8, o.get('wob', 0.09))
    r = o.get('r', 0.006)
    stick(b, main, r, r * o.get('thin', 0.3), o['wood'])
    lines, n = [main], rng.integers(*o['shoots'])
    for i in range(n):
        t = 0.1 + 0.82 * (i + rng.uniform(0, 0.6)) / n
        q, ax = along(main, t)
        s = 1 if i % 2 else -1
        l = w * 0.5 * rng.uniform(0.62, 0.95) * (1 - 0.45 * t ** 2) * (0.55 + 0.45 * min(1, t * 4))
        side = path(rng, q, np.array([s * rng.uniform(0.7, 1.0), rng.uniform(-0.35, 0.35), 0]) + ax * o.get('up', 0.75), l, 6, o.get('wob', 0.09) * 1.3, (0, 0, o.get('lift', 0.04)))
        stick(b, side, r * 0.55 * o.get('stout', 1), r * 0.22 * o.get('stout', 1), o['wood'], 4)
        lines.append(side)
        for k in range(rng.integers(*o['sub'])):
            q2, a2 = along(side, rng.uniform(0.25, 0.85))
            v = np.array([rng.choice([-1, 1]) * 0.6, rng.uniform(-0.5, 0.5), rng.uniform(0, 0.8)]) + a2 * 0.5
            sub = path(rng, q2, v, l * rng.uniform(0.28, 0.5), 4, 0.15)
            stick(b, sub, r * 0.32 * o.get('stout', 1), r * 0.17 * o.get('stout', 1), o['wood'], 3)
            lines.append(sub)
    if shapes:
        for i, P in enumerate(lines):
            leafy(b, P, shapes, rng, o, 0.3 if i == 0 else 0.12)
    for _ in range(o.get('fruit', 0)):
        q, _ = along(lines[rng.integers(1, len(lines))], rng.uniform(0.2, 0.9))
        ball(b, q + [0, 0.03, -0.045], rng.uniform(0.028, 0.036), o['fruit_col'], rng)


def ball(b, p, r, col, rng):
    i, j = np.meshgrid(np.linspace(0, np.pi, 9), np.linspace(0, 2 * np.pi, 13), indexing='ij')
    V = p + r * np.stack([np.sin(i) * np.cos(j), np.sin(i) * np.sin(j), np.cos(i) * 0.92], 2).reshape(-1, 3)
    a, c = np.meshgrid(np.arange(8), np.arange(12), indexing='ij')
    q = (a * 13 + c).ravel()
    blush = np.clip(0.5 + 0.6 * np.sin(j.ravel() + rng.uniform(0, 6)), 0, 1)[:, None]
    b.add(V, np.concatenate([np.stack([q, q + 13, q + 14], 1), np.stack([q, q + 14, q + 1], 1)]), np.asarray(col[0]) * (1 - blush) + np.asarray(col[1]) * blush)


def needles(b, P, rng, o, first=0.0):
    L = np.linalg.norm(np.diff(P, axis=0), axis=1).sum()
    n = int(L * o['dense'])
    t = first + (1 - first) * rng.random(n) ** o.get('tip', 1)
    q, ax = along(P, t)
    a = rng.uniform(0, 2 * np.pi, n)
    side = norm(np.cross(ax, [0.31, 0.9, 0.2]))
    out = np.cos(a)[:, None] * side + np.sin(a)[:, None] * np.cross(ax, side) * o.get('deep', 0.8)
    d = norm(out * rng.uniform(0.6, 1.0, n)[:, None] + ax * rng.uniform(*o['rake'], n)[:, None])
    l = rng.uniform(*o['needle'], n)[:, None]
    w = norm(np.cross(d, rng.normal(size=(n, 3)) * 0.35 + [0, 1, 0])) * o['thick']
    cv = out * -0.1 * l
    V = np.stack([q - w, q + w, q + d * l * 0.6 + w + cv, q + d * l * 0.6 - w + cv, q + d * l], 1).reshape(-1, 3)
    i = np.arange(n)[:, None] * 5
    T = np.concatenate([i + [0, 1, 2], i + [0, 2, 3], i + [3, 2, 4]])
    c = np.asarray(o['tint']) * (rng.uniform(0.7, 1.3, n)[:, None] * (1 + 0.45 * (t[:, None] > 0.86)))
    c[rng.random(n) < o.get('brown', 0.02)] = [0.16, 0.09, 0.035]
    b.add(V, T, np.repeat(c, 5, 0) * np.tile([0.8, 0.8, 1, 1, 1.15], n)[:, None])


def fir(b, rng, o, _s, w, h):
    """Flat branch: a leader with opposite shoots that shorten towards the tip and carry shoots of their own."""
    H = h * rng.uniform(0.86, 0.92)
    main = path(rng, (0, 0, 0), (rng.uniform(-0.06, 0.06), 0, 1), H, 9, 0.035)
    stick(b, main, 0.008, 0.0022, o['wood'])
    needles(b, main, rng, o, 0.12)
    n = o['pairs']
    for i in range(n):
        t = 0.06 + 0.88 * (i + 0.5) / n
        for s in (-1, 1):
            q, ax = along(main, np.clip(t + rng.uniform(-0.025, 0.025), 0, 1))
            l = w * 0.5 * (1 - t) ** 0.55 * rng.uniform(0.75, 1.05) * min(1, 0.45 + t * 4) + 0.04
            v = np.array([s, rng.uniform(-0.18, 0.12), 0]) + ax * rng.uniform(0.55, 0.85)
            side = path(rng, q, v, l, 5, 0.06, (0, -0.02, 0.05))
            stick(b, side, 0.0035, 0.0013, o['wood'], 4)
            needles(b, side, rng, o)
            for k in range(int(l / o['twig'])):
                q2, a2 = along(side, rng.uniform(0.15, 0.85))
                sub = path(rng, q2, a2 * 0.75 + np.array([0, rng.uniform(-0.2, 0.2), rng.choice([-1, 1]) * 0.7 + 0.15]), l * rng.uniform(0.18, 0.36), 3, 0.06)
                stick(b, sub, 0.0018, 0.001, o['wood'], 3)
                needles(b, sub, rng, o)


def tufted(b, rng, o, _s, w, h):
    """Pine: bare shoots with brushes of long needles at their ends."""
    H = h * rng.uniform(0.6, 0.68)
    main = path(rng, (0, 0, 0), (rng.uniform(-0.1, 0.1), 0, 1), H, 7, 0.08)
    stick(b, main, 0.011, 0.005, o['wood'])
    needles(b, main, rng, o, 0.55)
    for i in range(o['shoots']):
        t = 0.15 + 0.8 * (i + rng.uniform(0, 0.6)) / o['shoots']
        q, ax = along(main, t)
        l = w * 0.5 * rng.uniform(0.55, 0.85) * (1 - 0.4 * t)
        side = path(rng, q, np.array([(1 if i % 2 else -1) * rng.uniform(0.6, 1), rng.uniform(-0.3, 0.45), 0]) + ax * 0.7, l, 5, 0.09, (0, 0.03, 0.12))
        stick(b, side, 0.006, 0.0035, o['wood'], 4)
        needles(b, side, rng, o, 0.4)
        for k in range(rng.integers(1, 4)):
            q2, a2 = along(side, rng.uniform(0.3, 0.8))
            sub = path(rng, q2, a2 * 0.6 + np.array([rng.uniform(-0.7, 0.7), rng.uniform(-0.2, 0.5), 0.7]), l * rng.uniform(0.3, 0.5), 3, 0.08, (0, 0.03, 0.1))
            stick(b, sub, 0.0045, 0.003, o['wood'], 4)
            needles(b, sub, rng, o, 0.25)


def scaly(b, rng, o, _s, w, h):
    """Cypress: upright plumes of thin green threads."""
    for k in range(o['plumes']):
        x = rng.uniform(-0.3, 0.3) * w
        main = path(rng, (x * 0.3, rng.uniform(-0.05, 0.05), 0), (x / h * 1.4, 0, 1), h * rng.uniform(0.6, 0.94) * (1 - 0.5 * abs(x) / w), 7, 0.05, (0, 0, 0.1))
        stick(b, main, 0.005, 0.0015, o['wood'], 4)
        for i in range(22):
            q, ax = along(main, 0.08 + 0.9 * i / 22)
            v = np.array([rng.uniform(-1, 1), rng.uniform(-0.6, 0.6), 0.2]) + ax * 0.9
            side = path(rng, q, v, rng.uniform(0.09, 0.2) * h * (1 - 0.6 * i / 22), 4, 0.07, (0, 0, 0.16))
            needles(b, side, rng, o)
            for _ in range(5):
                q2, a2 = along(side, rng.uniform(0.1, 0.85))
                needles(b, path(rng, q2, a2 + rng.normal(0, 0.55, 3), rng.uniform(0.03, 0.07) * h, 3, 0.06, (0, 0, 0.1)), rng, o)


def strand(b, rng, o, shapes, w, h):
    """Hanging shoots: upwards in the picture is down the shoot."""
    for k in range(o['strands']):
        x = (k - (o['strands'] - 1) / 2) / o['strands'] * w * 0.62 + rng.uniform(-0.02, 0.02)
        P = path(rng, (x * 0.35, rng.uniform(-0.05, 0.05), 0), (x / h * 1.2, 0, 1), h * rng.uniform(0.62, 0.95), 9, 0.035)
        stick(b, P, 0.0035, 0.001, o['wood'], 4)
        leafy(b, P, shapes, rng, o, 0.04)
        for _ in range(o.get('side', 3)):
            q, ax = along(P, rng.uniform(0.08, 0.7))
            s = path(rng, q, ax + np.array([rng.uniform(-0.6, 0.6), rng.uniform(-0.3, 0.3), 0]), h * rng.uniform(0.12, 0.3), 5, 0.05, (0, 0, 0.12))
            stick(b, s, 0.0018, 0.0008, o['wood'], 3)
            leafy(b, s, shapes, rng, o, 0.05)


def pinnate(b, rng, o, shapes, w, h):
    """Acacia: zigzag thorny shoots with feathery double leaves."""
    base = dict(o, gap=1e9)
    H = h * 0.74
    main = path(rng, (0, 0, 0), (rng.uniform(-0.1, 0.1), 0, 1), H, 8, 0.13)
    stick(b, main, 0.006, 0.002, o['wood'])
    lines = [main]
    for i in range(9):
        q, ax = along(main, 0.08 + 0.88 * i / 9)
        s = path(rng, q, np.array([1 if i % 2 else -1, rng.uniform(-0.2, 0.2), 0]) + ax * 0.6, w * 0.5 * rng.uniform(0.6, 0.92) * (1 - 0.35 * i / 9), 6, 0.14)
        stick(b, s, 0.0035, 0.0014, o['wood'], 4)
        lines.append(s)
    for P in lines:
        L = np.linalg.norm(np.diff(P, axis=0), axis=1).sum()
        for t in np.arange(0.06, 1, 0.036 / L):
            q, ax = along(P, t)
            if rng.random() < 0.35:
                for s in (-1, 1):
                    v = norm(np.array([-ax[2], 0.1, ax[0]]) * s + ax * 0.2) * rng.uniform(0.02, 0.05)
                    stick(b, [q, q + v * 0.5, q + v], 0.0014, 0.0002, [0.42, 0.36, 0.27], 3)
            for _ in range(2):
                d = norm(rng.normal(0, 1, 3) * [1, 0.35, 1] + ax * 0.5)
                rib = path(rng, q, d, rng.uniform(0.05, 0.085), 3, 0.08)
                for u in np.linspace(0.15, 1, 7):
                    q2, a2 = along(rib, u)
                    for s in (-1, 1):
                        leaf(b, shapes[0], q2, np.array([-a2[2], 0, a2[0]]) * s + a2 * 0.55, np.array([0, 1.0, 0]) + rng.normal(0, 0.2, 3), rng.uniform(0.016, 0.026), rng, o['tint'], 0.1, 0.1)


def frond(b, rng, o, shapes, w, h):
    """Feather palm leaf; the lower fifth of the cell is the bare stalk."""
    main = path(rng, (0, 0, 0), (0, 0, 1), h * 0.93, 10, 0.012)
    stick(b, main, 0.022, 0.004, o['wood'], 6)
    n = 58
    for i in range(n):
        t = 0.17 + 0.82 * i / n
        q, ax = along(main, t)
        l = w * 0.62 * np.sin(np.pi * np.clip(0.16 + 0.84 * (t - 0.17) / 0.83, 0, 1) ** 0.75) ** 0.6 * rng.uniform(0.85, 1.05) + 0.05
        for s in (-1, 1):
            d = np.array([s, rng.uniform(0.0, 0.4), 0]) * rng.uniform(0.85, 1) + ax * (0.75 + 0.9 * t)
            leaf(b, shapes[0], q, d, np.array([s * -0.9, 1.0, 0]) + rng.normal(0, 0.25, 3), l, rng, o['tint'], 0.5, rng.uniform(0.1, 0.5))


GREEN = 1.0
SHEETS = {
    'oak': dict(make=broad, cells=(2, 2), size=(1.1, 1.1), shapes='oak', shoots=(10, 14), sub=(4, 7), leaf=(0.048, 0.078), gap=0.0155, whorl=True, mess=0.4, tint=(1.0, 1.0, 1.0), wood=(0.12, 0.095, 0.07), r=0.007),
    'birch': dict(make=strand, cells=(2, 2), size=(0.8, 0.8), shapes='birch', strands=6, side=3, leaf=(0.032, 0.048), gap=0.024, hang=0.5, mess=0.6, deep=0.9, tint=(0.80, 0.88, 0.85), wood=(0.10, 0.06, 0.05)),
    'linden': dict(make=broad, cells=(2, 2), size=(1.1, 1.1), shapes='hazel', shoots=(11, 15), sub=(4, 7), leaf=(0.044, 0.068), gap=0.0205, mess=0.35, tint=(1.25, 1.2, 1.0), wood=(0.13, 0.09, 0.07)),
    'poplar': dict(make=broad, cells=(2, 2), size=(0.9, 1.1), shapes='birch', shoots=(8, 11), sub=(2, 4), up=1.5, lift=0.12, leaf=(0.05, 0.08), gap=0.028, mess=0.7, deep=0.9, tint=(0.62, 0.76, 0.75), wood=(0.17, 0.14, 0.10)),
    'willow': dict(make=strand, cells=(4, 1), size=(0.5, 2.0), shapes='willow', strands=4, side=3, leaf=(0.07, 0.11), gap=0.026, hang=0.9, mess=0.6, deep=0.9, tint=(0.115, 0.180, 0.062), wood=(0.24, 0.20, 0.07), fold=0.2),
    'apple': dict(make=broad, cells=(2, 2), size=(0.8, 0.8), shapes='hornbeam', shoots=(9, 12), sub=(2, 4), leaf=(0.055, 0.085), gap=0.024, whorl=True, mess=0.55, tint=(1.0, 1.0, 1.05), wood=(0.14, 0.11, 0.09), fruit=2, fruit_col=((0.42, 0.40, 0.07), (0.46, 0.07, 0.03))),
    'hazel': dict(make=broad, cells=(2, 2), size=(1.0, 1.0), shapes='hazel', shoots=(10, 14), sub=(4, 7), leaf=(0.040, 0.066), gap=0.0195, mess=0.45, tint=(1.05, 1.0, 0.9), wood=(0.13, 0.09, 0.06)),
    'hornbeam': dict(make=broad, cells=(2, 2), size=(0.8, 0.8), shapes='hornbeam', shoots=(12, 16), sub=(5, 8), leaf=(0.030, 0.049), gap=0.0135, mess=0.5, tint=(1.1, 1.05, 1.0), wood=(0.12, 0.10, 0.085)),
    'olive': dict(make=broad, cells=(2, 2), size=(0.9, 0.9), shapes='lance', shoots=(11, 14), sub=(3, 5), up=1.1, lift=0.02, leaf=(0.045, 0.07), gap=0.0125, mess=0.75, deep=0.9, tint=(0.135, 0.150, 0.085), wood=(0.24, 0.22, 0.18), fold=0.25, silver=True),
    'scrub': dict(make=broad, cells=(2, 2), size=(0.7, 0.7), shapes='oval', shoots=(10, 13), sub=(3, 6), wob=0.16, leaf=(0.014, 0.026), gap=0.0085, mess=0.8, deep=1.0, tint=(0.135, 0.160, 0.078), wood=(0.22, 0.17, 0.12), r=0.005),
    'vine': dict(make=broad, cells=(2, 2), size=(1.0, 1.0), shapes='vine', shoots=(6, 8), sub=(1, 3), leaf=(0.11, 0.17), gap=0.06, mess=0.45, stalk=0.05, tint=(0.110, 0.180, 0.035), wood=(0.18, 0.11, 0.06)),
    'bare': dict(make=broad, cells=(2, 2), size=(1.2, 1.2), shapes=None, shoots=(6, 9), sub=(2, 4), up=1.0, lift=0.07, wob=0.13, wood=(0.085, 0.072, 0.064), r=0.0125, stout=1.6),
    'pine': dict(make=tufted, cells=(2, 2), size=(1.1, 1.1), shoots=8, dense=1500, needle=(0.05, 0.075), rake=(0.4, 1.0), thick=0.0011, tint=(0.058, 0.100, 0.056), wood=(0.20, 0.12, 0.07), tip=0.7),
    'stonepine': dict(make=tufted, cells=(2, 2), size=(1.2, 1.2), shoots=9, dense=1100, needle=(0.10, 0.15), rake=(0.5, 1.2), thick=0.0013, tint=(0.085, 0.135, 0.042), wood=(0.24, 0.15, 0.09), tip=0.6),
    'spruce': dict(make=fir, cells=(2, 2), size=(1.0, 1.3), pairs=15, twig=0.046, dense=1500, needle=(0.013, 0.022), rake=(0.35, 0.9), thick=0.0012, deep=0.6, tint=(0.050, 0.084, 0.040), wood=(0.15, 0.09, 0.05)),
    'cypress': dict(make=scaly, cells=(2, 2), size=(0.6, 0.9), plumes=4, dense=2100, needle=(0.006, 0.012), rake=(0.9, 1.6), thick=0.0013, tint=(0.050, 0.080, 0.032), wood=(0.12, 0.08, 0.05), brown=0.01),
    'acacia': dict(make=pinnate, cells=(2, 2), size=(1.1, 1.1), shapes='oval', tint=(0.135, 0.165, 0.065), wood=(0.23, 0.17, 0.11)),
    'palm': dict(make=frond, cells=(4, 1), size=(0.95, 3.8), shapes='lance', tint=(0.105, 0.140, 0.060), wood=(0.20, 0.19, 0.08)),
}


def shapes_of(kind):
    if kind in ('oak', 'birch', 'hazel', 'hornbeam'):
        return scanned(kind)
    if kind == 'vine':
        return [lobed_leaf((1, 1, 1))]
    return [drawn_leaf(kind, (1, 1, 1))] if kind else None


def build(name):
    o = SHEETS[name]
    (cw, ch), (w, h) = o['cells'], o['size']
    shapes, all_ = shapes_of(o.get('shapes')), Buf()
    seed = sum(map(ord, name)) * 17
    for k in range(cw * ch):
        b, rng = Buf(), np.random.default_rng(seed + k)
        o['make'](b, rng, o, shapes, w, h)
        V = np.concatenate(b.v)
        x = np.abs(V[:, 0]).max() / (w * 0.485)
        z = V[:, 2].max() / (h * 0.985)
        V = V / [max(x, 0.8), 1, z]
        V[:, 2] = np.where(V[:, 2] < 0, V[:, 2] * 0.1, V[:, 2])
        V += [-((k % cw) + 0.5) * w, 0, (k // cw) * h + 0.004 * h]
        all_.add(V, np.concatenate(b.f), np.concatenate(b.c), np.concatenate(b.uv))
        all_.m[-1] = np.concatenate(b.m)
    return all_, o, cw * w, ch * h


def material(mode, tex, silver):
    m = bpy.data.materials.new(mode)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    N = lambda k, **p: [setattr(x := t.nodes.new(k), a, v) for a, v in p.items()] and x or x
    out, em = t.nodes.new('ShaderNodeOutputMaterial'), t.nodes.new('ShaderNodeEmission')
    t.links.new(em.outputs[0], out.inputs[0])
    if mode == 'color':
        c = t.nodes.new('ShaderNodeVertexColor')
        c.layer_name = 'Col'
        src = c.outputs[0]
        if tex:
            im, mul = t.nodes.new('ShaderNodeTexImage'), t.nodes.new('ShaderNodeVectorMath')
            im.image = bpy.data.images.load(str(tex))
            mul.operation = 'MULTIPLY'
            t.links.new(im.outputs[0], mul.inputs[0])
            t.links.new(src, mul.inputs[1])
            src = mul.outputs[0]
        if silver:
            g, mix = t.nodes.new('ShaderNodeNewGeometry'), t.nodes.new('ShaderNodeMix')
            mix.data_type = 'RGBA'
            t.links.new(g.outputs['Backfacing'], mix.inputs['Factor'])
            t.links.new(src, mix.inputs[6])
            mix.inputs[7].default_value = (0.30, 0.32, 0.25, 1)
            src = mix.outputs[2]
        t.links.new(src, em.inputs[0])
    elif mode == 'normal':
        g, half = t.nodes.new('ShaderNodeNewGeometry'), t.nodes.new('ShaderNodeVectorMath')
        half.operation = 'MULTIPLY_ADD'
        half.inputs[1].default_value = half.inputs[2].default_value = (0.5, 0.5, 0.5)
        t.links.new(g.outputs['Normal'], half.inputs[0])
        t.links.new(half.outputs[0], em.inputs[0])
    else:
        a = t.nodes.new('ShaderNodeAmbientOcclusion')
        a.samples = 6
        a.inputs['Distance'].default_value = 0.16
        t.links.new(a.outputs['AO'], em.inputs[0])
    return m


def render(name, out):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    b, o, W, H = build(name)
    me = bpy.data.meshes.new(name)
    V, T = np.concatenate(b.v), np.concatenate(b.f)
    me.vertices.add(len(V))
    me.vertices.foreach_set('co', V.astype(np.float32).ravel())
    me.loops.add(T.size)
    me.loops.foreach_set('vertex_index', T.astype(np.int32).ravel())
    me.polygons.add(len(T))
    me.polygons.foreach_set('loop_start', np.arange(len(T), dtype=np.int32) * 3)
    me.polygons.foreach_set('loop_total', np.full(len(T), 3, np.int32))
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.concatenate(b.uv)[T].astype(np.float32).ravel())
    me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.concatenate([np.concatenate(b.c), np.ones((len(V), 1))], 1).astype(np.float32).ravel())
    me.update(calc_edges=True)
    me.polygons.foreach_set('use_smooth', np.ones(len(T), bool))
    ob = bpy.data.objects.new(name, me)
    s = bpy.context.scene
    s.collection.objects.link(ob)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type, cam.data.ortho_scale = 'ORTHO', max(W, H)
    cam.location, cam.rotation_euler = (-W / 2, 5, H / 2), (np.pi / 2, 0, np.pi)
    s.collection.objects.link(cam)
    s.camera, s.render.engine = cam, 'CYCLES'
    s.cycles.samples, s.cycles.use_denoising, s.cycles.max_bounces = 12, False, 0
    s.cycles.filter_width = 1.0
    s.render.film_transparent = True
    s.render.resolution_x = PIXELS
    s.render.resolution_y = PIXELS
    s.render.pixel_aspect_x, s.render.pixel_aspect_y = (1, H / W) if W >= H else (W / H, 1)
    s.view_settings.view_transform = 'Raw'
    s.render.image_settings.file_format, s.render.image_settings.color_depth = 'OPEN_EXR', '32'
    s.render.image_settings.color_mode = 'RGBA'
    leafy_ = o.get('shapes')
    tex = {'oak': 'OakLeaf', 'birch': 'BirchLeaf', 'hazel': 'HazelLeaf', 'hornbeam': 'HornbeamLeaf'}.get(leafy_)
    tex = TEX / tex / f'{tex}_BaseColor.png' if tex else None
    for mode in ('color', 'normal', 'ao'):
        me.materials.clear()
        me.materials.append(material(mode, None, o.get('silver')))
        me.materials.append(material(mode, tex, False))
        me.polygons.foreach_set('material_index', np.concatenate(b.m).astype(np.int32))
        s.render.filepath = str(out / f'{name}_{mode}.exr')
        bpy.ops.render.render(write_still=True)
    print('SHEET', name, len(T), 'tris', flush=True)


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]
    out = Path(a[0])
    out.mkdir(parents=True, exist_ok=True)
    for n in a[1:] or SHEETS:
        render(n, out)
