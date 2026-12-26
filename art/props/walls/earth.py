"""Kinds mudwall (0 whole, 1 broken corner, 2 low and washed out, 3 cast concrete), terrace (0 dry stone, 1 with steps, 2 and 3 limed town wall) and rebar. python art/props/walls/earth.py [kind] [--look]"""
import json
import math
import sys

import numpy as np

import hf
import wall
import wl
from wl import C, M, Rx, Ry, Rz, blob, body, bounds, box, crate, earth, fan, fit, grid, lay, lip, mound, noise, part, quad, ring, rod, strew, strip, total

FOOT = -0.55
MUD = (0.98, 0.95, 0.90)
CLOD = (0.86, 0.66, 0.44)
SAND = (1.0, 0.84, 0.62)
HEAP, SOIL = (0.62, 0.45, 0.27), (0.62, 0.54, 0.42)


def mudwall(seed, look, L, H, T):
    g, n, m = np.random.default_rng(seed), noise(seed), noise(seed + 1)
    calm = lambda x: 1 - abs(x / L) ** 6
    uv = g.uniform(0, 3, 2)
    crack = -L + 2 * L * g.uniform(0.3, 0.7)

    def top(x):
        if look == 2:
            return H * (0.52 + calm(x) * (0.26 * n(x * 1.4) + 0.08 * m(x * 5)))
        y = H * (1 - 0.025 * calm(x) * (1 + n(x * 1.6)))
        return y - (0.62 * H * max(0.0, (x - 0.25 * L) / (0.75 * L)) ** 1.3 + 0.05 * m(x * 7) * (x > 0.25 * L) if look == 1 else 0)
    tone = np.array(MUD)
    dirt = lambda x, y, z: tone * (1 - 0.38 * math.exp(-max(y, 0) / 0.22)) * (1 - 0.10 * math.exp(-max(top(x) - y, 0) / 0.10))

    def outline(x, rich):
        """Half of a cut through the wall, from the foot to the ridge: (depth, height)."""
        h, w = top(x), 0.018 * n(x * 2.2 + 3) * calm(x)
        low = min(1.0, h / H)
        if rich:
            q = [(T, FOOT), (T * 0.99, 0.02), (T * 0.86 + w, 0.20), (T * (0.92 - 0.16 * low) + w, h * 0.62), (T * 0.72 + w * 0.5, h - 0.10), (T * 0.42, h - 0.015)]
        else:
            q = [(T, FOOT), (T * 0.90, 0.15), (T * 0.72, h - 0.09)]
        return q

    def shell(xs, rich):
        out = []
        for s in (1, -1):
            rows = [[(x, y, s * z) for z, y in outline(x, rich)] + [(x, top(x) + 0.0, 0.0)] for x in (xs if s > 0 else xs[::-1])]
            up = lambda i, j, r=rows: (s * r[i][j][0] + uv[0] + (s < 0) * 1.1, r[i][j][1] + uv[1] + 0.12 * (j == len(r[i]) - 1))
            out.append(grid(rows, 'mason_mud', up, dirt))
        for s in (1, -1):
            x = s * L
            cut_ = outline(x, rich)[(3 if rich else 1):]
            p = [(T, FOOT)] + cut_ + [(0.0, top(x))] + [(-z, y) for z, y in cut_[::-1]] + [(-T, FOOT)]
            f = [quad((x, a[1], s * a[0]), (x, b[1], s * b[0]), (x, c[1], s * c[0]), (x, c[1], s * c[0]), 'mason_mud', (a[0], a[1]), (0, 0, -s), colour=0.8) for a, b, c in fan([(z, y) for z, y in p][::-1])]
            out.append(total(f))
        return total(out)
    xs = np.linspace(-L, L, 10)
    near = [shell(xs, True)]
    side = g.choice([-1, 1])
    crumbs = strew(['lump2', 'stone4', 'lump1', 'stone2', 'lump2'], 5 if look in (1, 2) else 2, L * 0.8, 0.45, lambda x, z: 0.0, seed + 5, (0.6, 1.0), sink=0.35, tilt=0.2).paint(CLOD)
    bricks = []
    for i in range(4 if look in (1, 2) else 0):
        x = L * (0.42 + 0.13 * i) if look == 1 else g.uniform(-0.8, 0.8) * L
        w, h, d = 0.40, 0.11, 0.26
        b = box(-w / 2, w / 2, 0, h, -d / 2, d / 2, 'mason_mud', u=(1.5, 1.5), skip='y', colour=0.95)
        bricks.append(b.move(M(Ry(g.normal(0, 0.12)), x, top(x) - 0.03, 0)) if i < 3 else b.move(M(Ry(g.uniform(0, 3)) @ Rz(0.08), x * 0.8, -0.02, side * (T + 0.3))))
    near += [crumbs.at(0, 0, 0)] + bricks
    mid = shell(np.linspace(-L, L, 5), False)
    far = []
    f = [-L, 0.2 * L, L] if look == 1 else [-L, 0.0, L]
    for s in (1, -1):
        r = [[(x, FOOT, s * T * 0.95), (x, top(x) - 0.05, s * T * 0.66)] for x in (f if s > 0 else f[::-1])]
        far.append(grid(r, 'mason_mud', lambda i, j, r=r: (s * r[i][j][0] + uv[0], r[i][j][1] + uv[1]), np.array(MUD) * 0.92))
    far.append(grid([[(x, top(x) - 0.05, T * 0.66), (x, top(x) - 0.05, -T * 0.66)] for x in f], 'mason_mud', lambda i, j: (f[i], j * 0.3), 0.95))
    far += [quad((s * L, FOOT, s * T * 0.95), (s * L, FOOT, -s * T * 0.95), (s * L, top(s * L) - 0.05, -s * T * 0.66), (s * L, top(s * L) - 0.05, s * T * 0.66), 'mason_mud', colour=0.8) for s in (1, -1)]
    return total(near), mid, total(far)


def mud_down(seed, L, H, T):
    """Mud melts back to earth: a soft heap, some bricks that held, clods."""
    g = np.random.default_rng(seed)
    heap, top = mound(L + 0.04, 0.75, 0.24, seed, 9, 5, 'mason_plaster', tint=HEAP, u=(seed * 0.37, 1.9), ragged=0.35)
    small, _ = mound(L + 0.04, 0.75, 0.24, seed, 5, 3, 'mason_plaster', tint=HEAP, u=(seed * 0.37, 1.9), ragged=0.35)
    near, mid = [], []
    for i in range(11):
        x, z = ((i * 0.618 + 0.2) % 1 * 2 - 1) * (L - 0.25), g.normal(0, 0.3)
        w, h, d = 0.40 * (1 if i % 3 else 0.6), 0.11, 0.26
        b = box(-w / 2, w / 2, -h / 2, h / 2, -d / 2, d / 2, 'mason_mud', u=(1.5, 1.5), skip='', colour=g.uniform(0.85, 1.0))
        b = b.move(M(Ry(g.uniform(0, 3)) @ Rx(g.normal(0, 0.25)) @ Rz(g.normal(0, 0.25)), x, min(top(x, z) + 0.03, 0.24), z))
        near.append(b)
        if i < 6:
            mid.append(b)
    clods = strew(['lump2', 'stone4', 'lump1', 'stone2', 'lump0'], 9, L - 0.2, 0.8, top, seed + 5, (0.6, 1.0), sink=0.3, tilt=0.3, limit=0.32).paint(CLOD)
    return fit(heap, near + [clods], 400), fit(small, mid, 120), mound(L + 0.04, 0.8, 0.27, seed, 3, 2, 'mason_plaster', tint=HEAP)[0]


def coping(x0, x1, y0, y1, T, u, bite=None):
    """Flat slab on top of a wall; `bite` = place along the front edge where a piece has broken off."""
    front = [(x0, T), (x1, T)] if bite is None else [(x0, T), (bite - 0.17, T), (bite - 0.10, T - 0.055), (bite + 0.02, T - 0.085), (bite + 0.09, T - 0.04), (bite + 0.15, T), (x1, T)]
    loop = front + [(x1, -T), (x0, -T)]
    tops = [((x0, -T), *p) for p in zip(front, front[1:])] + [((x0, -T), front[-1], (x1, -T))]
    out = [quad(*((x, y1, z) for x, z in (*p, p[2])), 'mason_concrete', (p[0][0] + u, p[0][1]), (1, 0, 0), colour=(1.0, 0.97, 0.90)) for p in tops]
    for a, b in zip(loop, loop[1:] + loop[:1]):
        raw = bite is not None and min(a[1], b[1]) > 0 and a[1] + b[1] < 2 * T - 0.001
        out.append(quad((a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1]), 'mason_concrete', (a[0] + u, 0.7), colour=(0.72, 0.64, 0.54) if raw else (0.96, 0.93, 0.86)))
    out += [quad((x0, y0, z), (x1, y0, z), (x1, y0, z + 0.12), (x0, y0, z + 0.12), 'mason_concrete', colour=0.5) for z in (-T, T - 0.12)]
    return total(out)


def cast(seed, worn, L, H, T):
    """Panels between posts on a plinth, under a straight coping."""
    g = np.random.default_rng(seed)
    t, P, post = 0.13, H - 0.11, 0.19
    half = lambda x, y, s: t + (0.045 if y < 0.28 else 0)
    dust = earth(0.45, 0.30, (0.80, 0.68, 0.50))
    dye = lambda x, y, s: np.array((1.0, 0.97, 0.90)) * dust(x, y, s) * (0.80 if y > P - 0.02 else 1)
    uv, back = (1, *g.uniform(0, 2.5, 2)), ('mason_concrete', (1, *g.uniform(0, 2.5, 2)))
    wall_ = lambda x, rows: body([(a, b, P, P) for a, b in zip(x, x[1:])], rows, half, 'mason_concrete', uv, back, shade=dye, top=False)
    posts = total([box(x - 0.13, x + 0.13, FOOT, P, -post, post, 'mason_concrete', u=tuple(g.uniform(0, 2.5, 2)), skip='yY', long=1).paint(lambda p, n: np.array([dye(q[0], q[1], 0) for q in p]) * 0.97) for x in (-L / 2, L / 2)])
    side = 1 if worn else -1
    near = [wall_([-L, -L / 2, L / 2, L], (FOOT, 0.0, 0.27, 0.31, P - 0.2)), posts, coping(-L, -0.004, P, H, T, 0.4, -0.62 if worn else None), coping(0.004, L, P, H, T, 1.7),
            box(-0.004, 0.004, P, H - 0.012, -T + 0.012, T - 0.012, 'mason_concrete', skip='xXy', colour=0.35)]
    if worn:
        x, y = 0.35, 0.52 * H
        near.append(lay(fan(blob(x, y, 0.21, 0.13, 9, seed, 0.35)), 1, t + 0.004, 'mason_concrete', (1, 0.8, 0.3), lambda x, y, s: np.array((0.66, 0.57, 0.46))))
        near += [rod((x - 0.15, y + d, t + 0.006), (x + 0.16, y + d + 0.01, t + 0.006), 0.007, 0.0, seed) for d in (-0.045, 0.05)]
        near.append(strew(['lump2', 'lump1'], 2, 0.5, 0.15, lambda x, z: 0.0, seed + 5, (0.5, 0.8), sink=0.35, tilt=0.2, tint=(0.8, 0.95)).at(-0.6, 0, T + 0.2))
    drift = lambda nx, nz: mound(L, 0.42, 0.17, seed, nx, nz, 'mason_plaster', tint=SAND, u=(seed * 0.37, 1.9), ragged=0.45)[0].at(0, 0, side * 0.16)
    lid = box(-L, L, P, H, -T, T, 'mason_concrete', u=(0.4, 0.7), skip='', colour=(0.98, 0.95, 0.88))
    return total(near + [drift(8, 4)]), total([wall_([-L, L], (FOOT, 0.0, 0.29, P - 0.2)), posts, lid, drift(5, 2)]), wall_([-L, L], (FOOT,)) + lid


def cast_down(seed, L, H, T):
    near, mid, far = (s.keep(s.s != 'mason_rubble').move(M(np.eye(3), 0, 0, 0, (L / 2.25, 1, 1))) for s in wall.concrete_down(seed, 2.25, H, T))
    heap = lambda nx, nz: mound(L + 0.02, 0.62, 0.11, seed, nx, nz, 'mason_plaster', tint=np.array(SAND) * 0.82, u=(seed * 0.37, 1.9))[0]
    return near + heap(6, 3), mid + heap(4, 2), far


WARM = (1.0, 0.92, 0.78)
DEEP = -1.0


def drystone(seed, steps, L, H, T):
    """Dry stone that leans into the slope; the ground lies against its back."""
    g, bend = np.random.default_rng(seed), noise(seed + 2)
    n, cap = 13, 0.16
    w = np.cumsum(1 + 0.3 * g.uniform(-1, 1, n))
    xs = np.concatenate([[-L], -L + 2 * L * w / w[-1]])
    tops = np.array([H - cap - 0.02 + 0.045 * bend(x) * (1 - abs(x / L) ** 6) for x in xs])
    face = lambda x, y: T * (1 - 0.24 * max(y, 0) / H) + 0.035 * bend(x * 0.9 + y * 1.3) * (1 - abs(x / L) ** 6) * (0.1 < y < H - 0.3)
    uv, sh = g.uniform(0, 2.5, 2), earth(0.42, 0.5)
    tone = lambda x, y, z: np.array(WARM) * sh(x, y, 1)

    def shell(cols, rows, slim=0.0):
        P = [[(xs[i], y if y < 9 else tops[i], face(xs[i], y if y < 9 else tops[i])) for y in rows + [9]] for i in cols]
        out = [grid(P, 'mason_stone', lambda i, j: (P[i][j][0] + uv[0], P[i][j][1] + uv[1]), tone)]
        flat = [(xs[i], tops[i]) for i in cols]
        out += [quad((a, p, face(a, p)), (b, q, face(b, q)), (b, q, -T), (a, p, -T), 'mason_stone', (a, 0), (1, 0, 0), colour=(0.62, 0.58, 0.48)) for (a, p), (b, q) in zip(flat, flat[1:])]
        out.append(quad((L, DEEP, -T), (-L, DEEP, -T), (-L, tops[0], -T), (L, tops[-1], -T), 'mason_stone', uv, colour=0.7))
        for s, i in ((1, -1), (-1, 0)):
            a, b, c, d = (s * L, DEEP, T), (s * L, DEEP, -T), (s * L, tops[i], -T), (s * L, tops[i], face(s * L, tops[i]))
            out.append(quad(*((a, b, c, d) if s > 0 else (b, a, d, c)), 'mason_stone', uv, colour=(0.8, 0.74, 0.62)))
        return total(out)
    copes, boxes = [], []
    for i in range(n):
        a, b, nm = xs[i], xs[i + 1], f'cope{g.integers(4)}'
        lo, hi = bounds(nm)
        high, deep = cap * g.uniform(0.9, 1.7), T * g.uniform(1.25, 1.6)
        m = M(Rz(math.atan2(tops[i + 1] - tops[i], b - a) + g.normal(0, 0.03)) @ Ry(g.normal(0, 0.06) + math.pi * g.integers(2)), (a + b) / 2, (tops[i] + tops[i + 1]) / 2 + high * 0.42, T * 0.76 - deep / 2 + g.uniform(0.0, 0.07),
              ((b - a) * 1.02 / (hi[0] - lo[0]), high / (hi[1] - lo[1]), deep / (hi[2] - lo[2])))
        k = g.uniform(0.85, 1.12)
        copes.append(part(nm).move(m).paint(np.array(WARM) * k))
        c = crate(nm, 'yxX').move(m).paint(np.minimum(1, np.array(WARM) * k * 1.3))
        boxes.append(c)
    held = []
    for i in range(9):
        x = (L - 0.1) * (1 if i % 2 else -1) if i < 4 else g.uniform(-0.85, 0.85) * L
        y = (0.45, 0.8, 1.35, 1.75)[i] if i < 4 else g.uniform(0.25, H - 0.6)
        p = part(f'stone{g.integers(3)}').move(M(Ry(math.pi * g.integers(2)) @ Rz(g.normal(0, 0.06)), 0, 0, 0, 1.35))
        held.append(p.at(x, y, face(x, y) + 0.05 - p.p[..., 2].max()).paint(np.array(WARM) * g.uniform(0.85, 1.1)))
    stairs = []
    for i in range(5 if steps else 0):
        k = i / 4
        s = crate('cope2', '').move(M(Rz(g.normal(0, 0.02)) @ Ry(g.normal(0, 0.05)), -1.1 + i * 0.44, 0.38 + k * (H - 1.05), face(0, 0.5 + k * 2) + 0.10, (0.95, 1.1, 1.25)))
        stairs.append(s.paint(np.array(WARM)))
    loose = strew(['stone1', 'stone3', 'stone2', 'stone0'], 3, L * 0.85, 0.3, lambda x, z: 0.0, seed + 7, sink=0.3, tilt=0.2, tint=(0.7, 0.95)).at(0, 0, T + 0.35).paint(WARM)
    near = fit(total([shell(range(0, n + 1), [DEEP, 0.0, 0.5 * H])] + copes), stairs + held + [loose], 400)
    mid = fit(total([shell(range(0, n + 1, 3) if n % 3 == 0 else [0, 4, 9, n], [DEEP])] + boxes), [], 120)
    e = tops + cap * 1.1
    P = [[(xs[i], DEEP, T), (xs[i], e[i], T * 0.78)] for i in (0, 4, 9, n)]
    far = [grid(P, 'mason_stone', lambda i, j: (P[i][j][0] + uv[0], P[i][j][1] + uv[1]), lambda x, y, z: tone(x, y, z) * 0.95)]
    far += [quad((xs[a], e[a], T * 0.78), (xs[b], e[b], T * 0.78), (xs[b], e[b], -T), (xs[a], e[a], -T), 'mason_stone', (a, 0), (1, 0, 0), colour=np.array(WARM) * 0.95) for a, b in ((0, 4), (4, 9), (9, n))]
    far.append(quad((L, DEEP, -T), (-L, DEEP, -T), (-L, e[0], -T), (L, e[-1], -T), 'mason_stone', uv, colour=0.8))
    far.append(quad((L, DEEP, T), (L, DEEP, -T), (L, e[-1], -T), (L, e[-1], T * 0.78), 'mason_stone', colour=0.8))
    far.append(quad((-L, DEEP, -T), (-L, DEEP, T), (-L, e[0], T * 0.78), (-L, e[0], -T), 'mason_stone', colour=0.8))
    return near, mid, total(far)


def townwall(seed, look, L, H, T):
    """Limed wall of the harbour town: stone shows where the lime has come off, slabs on top."""
    g = np.random.default_rng(seed)
    top, t = H - 0.14, T - 0.05
    damp = earth(0.35, 0.55, (0.72, 0.68, 0.55))
    dye = lambda x, y, s: np.array(LIME) * damp(x, y, s) * (1 - 0.16 * math.exp(-max(top - y, 0) / 0.18))
    uv, suv = (1, *g.uniform(0, 3, 2)), (1, *g.uniform(0, 2.5, 2))
    warm = lambda x, y, s: np.array(WARM) * damp(x, y, s)
    stone = lay(strip([(-L, 0.4), (L, 0.4)], [(-L, top), (L, top)]), 1, t - 0.025, 'mason_stone', suv, warm)
    X = np.linspace(-L, L, 5) + [0, *g.uniform(-0.25, 0.25, 3), 0]
    rich, plain = [], []
    for i in range(4):
        a, b = X[i], X[i + 1]
        base = [(a, 0.4), (b, 0.4)]
        if (i + seed) % 2 == 0:
            c = blob((a + b) / 2 + g.uniform(-0.3, 0.3), g.uniform(0.40, 0.68) * H, g.uniform(0.35, 0.75), g.uniform(0.25, 0.5), 13, seed * 7 + i, 0.45)
            rich.append((base, [(a, top), (b, top)], [c]))
            plain.append((base, [(a, top), (b, top)], [c[::2]]))
        else:
            rich.append((base, [(a, top), (b, top)], []))
            plain.append(rich[-1])

    def lime(cells, deep):
        out = []
        for low, high, holes in cells:
            for h in holes:
                out.append(lay(ring(low + high[::-1], h), 1, t, 'mason_plaster', uv, dye))
                if deep:
                    out.append(lip(h + h[:1], 1, t, 0.03, 'mason_plaster', 0.6))
            if not holes:
                out.append(lay(strip(low, high), 1, t, 'mason_plaster', uv, dye))
        return total(out)
    k = 6
    px = np.linspace(-L, L, k * 2 + 1)
    line = [(float(x), 0.62 if i in (0, k * 2) else float(g.uniform(0.45, 0.85))) for i, x in enumerate(px)]
    skirt = lambda l: total([lay(strip([(-L, DEEP), (L, DEEP)], l), 1, T, 'mason_stone', suv, warm), total([quad((p[0], p[1], T), (q[0], q[1], T), (q[0], q[1], t - 0.02), (p[0], p[1], t - 0.02), 'mason_stone', (p[0], 0.4), (1, 0, 0), colour=0.7) for p, q in zip(l, l[1:])])])
    back = quad((L, DEEP, -T), (-L, DEEP, -T), (-L, top, -T), (L, top, -T), 'mason_plaster', (0.3, 0.2), colour=np.array(LIME) * 0.85)
    ends = total([quad((s * L, DEEP, s * T), (s * L, DEEP, -s * T), (s * L, top, -s * T), (s * L, top, s * (t if s > 0 else T)), 'mason_plaster', colour=np.array(LIME) * 0.8) for s in (1, -1)])
    slabs, plainly = [], []
    n = 6
    for i in range(n):
        a, b = -L + 2 * L * i / n, -L + 2 * L * (i + 1) / n
        s = box(a + 0.006, b - 0.006, top, H + g.uniform(-0.01, 0.012), -T - 0.05, T + 0.06, 'mason_concrete', u=tuple(g.uniform(0, 2.5, 2)), colour=(1.0, 0.96, 0.86))
        slabs.append(s.move(M(np.eye(3), 0, 0, g.normal(0, 0.008))))
    plainly = box(-L, L, top, H, -T - 0.05, T + 0.06, 'mason_concrete', colour=(1.0, 0.96, 0.86))
    props = []
    for x in ((-L + 0.75, L * 0.36) if look == 0 else (L * 0.08,)):
        w, h = 0.34, H - 0.62
        f = [(x - w, DEEP, T + 0.42), (x + w, DEEP, T + 0.42), (x + w, h, t + 0.02), (x - w, h, t + 0.02)]
        tone = [np.array(LIME) * c for c in (0.62, 0.62, 0.95, 0.95)]
        q = quad(*f, 'mason_plaster', (x, 0.4), (1, 0, 0))
        q.c = np.where(q.p[..., 1:2] < 0, np.array(LIME) * 0.62, np.array(LIME) * 0.95)
        side = [quad((x + s * w, DEEP, T + 0.42), (x + s * w, DEEP, t), (x + s * w, h, t + 0.02), (x + s * w, h, t + 0.02), 'mason_plaster', (0.2, 0.3), (0, 0, -1), colour=np.array(LIME) * 0.8) if s > 0 else
                quad((x - w, DEEP, t), (x - w, DEEP, T + 0.42), (x - w, h, t + 0.02), (x - w, h, t + 0.02), 'mason_plaster', (0.2, 0.3), (0, 0, 1), colour=np.array(LIME) * 0.8) for s in (1, -1)]
        props.append(total([q] + side))
    drains = []
    for i in range(3):
        x, y = (i - 1) * L * 0.62 + g.uniform(-0.35, 0.35), 1.12
        drains.append(quad((x - 0.08, y - 0.08, t + 0.004), (x + 0.08, y - 0.08, t + 0.004), (x + 0.08, y + 0.08, t + 0.004), (x - 0.08, y + 0.08, t + 0.004), 'mason_concrete', colour=0.03))
        drains.append(box(x - 0.11, x + 0.11, y - 0.14, y - 0.08, t - 0.01, t + 0.16, 'mason_concrete', skip='z', colour=(0.85, 0.80, 0.70)))
    bits = strew(['flake0', 'flake1', 'stone4', 'flake2'], 5, L * 0.85, 0.25, lambda x, z: 0.0, seed + 7, (1.0, 1.6), sink=0.2, tilt=0.12, tint=(0.85, 1.0)).at(0, 0, T + 0.3)
    near = fit(total([stone, lime(rich, True), skirt(line), back, ends] + slabs + props), drains + [bits], 400)
    mid = total([stone, lime(plain, False), skirt(line[::4]), back, ends, plainly] + props)
    far = total([lay(strip([(-L, DEEP), (L, DEEP)], [(-L, 0.55), (L, 0.55)]), 1, t, 'mason_stone', suv, warm), lay(strip([(-L, 0.55), (L, 0.55)], [(-L, top), (L, top)]), 1, t, 'mason_plaster', uv, dye), back, ends, plainly])
    return near, mid, far


def terrace_down(seed, look, L, H, T):
    """The slope has come through: a tongue of earth with the stones of the wall on it, the lowest courses still stand at both ends."""
    g = np.random.default_rng(seed)
    town = look >= 2
    hz, high = 1.35, 0.80
    make = lambda nx, nz: mound(L + 0.02, hz, high, seed, nx, nz, 'mason_plaster', tint=SOIL, u=(seed * 0.37, 1.9), ragged=0.22, peak=-0.35)
    (heap, top), (small, _) = make(10, 5), make(5, 3)
    stumps = []
    for s in (1, -1):
        cols = [(L - 1.5, L - 0.9, 0.35, 0.55), (L - 0.9, L, 0.75, 0.80)] if s > 0 else [(-L, -L + 0.8, 0.8, 0.70), (-L + 0.8, -L + 1.3, 0.5, 0.3)]
        stumps.append(body(cols, (-0.3,), lambda x, y, k: T * 0.9, 'mason_stone', (1, g.uniform(0, 2), 0.3), shade=lambda x, y, k: np.array(WARM) * earth(0.4, 0.4)(x, y, k)))
    kinds = ['stone0', 'stone1', 'cope3', 'stone2', 'cope1', 'stone3', 'cope0'] if not town else ['stone0', 'flake0', 'stone2', 'flake1', 'stone1', 'lump2']
    many = [strew([kinds[i % len(kinds)]], 1, 0.35, 1.1, lambda x, z, m=m: top(x + m, z), seed + 3 + i, (1.0, 1.4) if not kinds[i % len(kinds)].startswith('flake') else (1.6, 2.4), sink=0.25, limit=0.85, tint=(0.8, 1.1)).at(m, 0, 0.15).paint(WARM) for i in range(26) for m in [float(((i * 0.618 + 0.2) % 1 * 2 - 1) * (L - 0.4))]]
    few = [strew([kinds[i % 3 if not town else 0]], 1, 0.35, 1.1, lambda x, z, m=m: top(x + m, z), seed + 3 + i, (1.1, 1.5), sink=0.25, limit=0.85, plain=True).at(m, 0, 0.15).paint(WARM) for i in range(5) for m in [float(((i * 0.618 + 0.2) % 1 * 2 - 1) * (L - 0.4))]]
    slabs = []
    for i in range(3 if town else 0):
        x, z = g.uniform(-0.75, 0.75) * L, g.uniform(-0.2, 0.7)
        slabs.append(box(-0.7, 0.7, -0.07, 0.07, -0.36, 0.36, 'mason_concrete', u=tuple(g.uniform(0, 2, 2)), colour=(1.0, 0.96, 0.86)).move(M(Ry(g.uniform(-0.6, 0.6)) @ Rx(0.25) @ Rz(g.normal(0, 0.12)), x, min(0.7, top(x, z) + 0.05), z)))
    return fit(total([heap] + stumps + slabs), many, 400), fit(total([small] + stumps + slabs[:1]), few, 120), make(4, 3)[0]


def slab(seed, w, d, bars, plain=0, t=0.10):
    """Broken piece of a floor, lying level around the origin; bars stick out at +x."""
    g = np.random.default_rng(seed)
    r = blob(0, 0, w, d, 10, seed, 0.22)
    r = [(max(-w, min(w, x * 1.18)), max(-d, min(d, y * 1.18))) for x, y in r]
    r = [r, r[::2], [r[i] for i in (0, 2, 5, 7)]][plain]
    u = g.uniform(0, 2.5, 2)
    flat = M(Rx(-math.pi / 2))
    top = lay(fan(r), 1, t, 'mason_concrete', (1, *u))
    under = lay(fan(r), -1, t, 'mason_concrete', (1, *u[::-1]), lambda x, y, s: 0.62)
    rim = total([quad((p[0], p[1], t), (p[0], p[1], -t), (q[0], q[1], -t), (q[0], q[1], t), 'mason_concrete', (p[0], p[1]), colour=(0.86, 0.80, 0.70)) for p, q in zip(r, r[1:] + r[:1])])
    steel = []
    for i in range(bars):
        y = -d * 0.7 + 1.4 * d * i / max(1, bars - 1)
        x = max((p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) for p, q in zip(r, r[1:] + r[:1]) if (p[1] - y) * (q[1] - y) < 0), default=w * 0.7)
        steel.append(rod((x - 0.08, y, 0), (x + g.uniform(0.25, 0.7), y + g.normal(0, 0.12), g.uniform(-0.25, 0.4)), 0.012, 0.0 if plain else 0.09, seed + i))
    return total([top, under, rim]).move(flat), total(steel).move(flat) if steel else None


def rebar(seed, look, L, H, D, down=False):
    g = np.random.default_rng(seed)
    big, small = (L * 0.88, D * 0.74), (L * 0.5, D * 0.48)
    tilt = 0.05 if down else 0.10 if look == 1 else 0.27
    a = M(Ry(g.uniform(-0.25, 0.25)) @ Rz(tilt), -0.1, 0.10 + big[0] * math.sin(tilt), 0)
    b = M(Ry(1.2 + g.uniform(0, 1)) @ Rz(-0.10 if not down else 0.04) @ Rx(0.08), L * 0.32, 0.13 if not down else 0.27, D * 0.42)
    c = M(Ry(g.uniform(0, 3)) @ Rz(0.09), -L * 0.45, 0.12, -D * 0.5)
    near, mid, far = [], [], []
    for i, (m, size, bars) in enumerate(((a, big, 7), (b, small, 4), (c, (0.55, 0.42), 2))):
        s, steel = slab(seed + i, *size, bars)
        near += [s.move(m), steel.move(m)]
        if i < 2:
            s, steel = slab(seed + i, *size, 3 if i == 0 else 2, 1)
            mid += [s.move(m), steel.move(m)]
            far.append(slab(seed + i, *size, 0, 2)[0].move(m))
    if not down:
        x, y, z, _ = a @ (big[0] * 0.55, 0, 0, 1)
        for l, n in ((near, (5, 4)), (mid, (2, 2))):
            l.append(mound(0.95, 0.95, y - 0.02, seed + 5, *n)[0].at(x, 0, z))
    kinds = ['lump0', 'brick0', 'lump2', 'half0', 'lump1', 'brick2', 'lump2', 'brick1']
    bits = [strew([k], 1, 0.4, D * 0.95, lambda x, z: 0.0, seed + 9 + i, (0.7, 1.0), sink=0.25, tilt=0.25).at(float((i * 0.618 % 1 * 2 - 1) * L * 0.8)) for i, k in enumerate(kinds)]
    return fit(total(near), bits, 400), fit(total(mid), [], 120), total(far)


KINDS = {
    'mudwall': [(0, 700, (2.0, 1.1, 0.24)), (0, 701, (2.0, 1.1, 0.24)), (0, 702, (2.0, 1.1, 0.24)), (0, 703, (1.5, 0.96, 0.24)), (1, 704, (2.0, 1.1, 0.24)), (1, 705, (2.0, 1.1, 0.24)), (2, 706, (2.0, 1.1, 0.24)), (2, 707, (2.0, 1.1, 0.24)), (2, 708, (2.0, 1.1, 0.24)), (3, 709, (2.0, 1.2, 0.24)), (3, 710, (2.0, 1.2, 0.24))],
    'terrace': [(0, 720, (5.05, 1.44, 0.40)), (0, 721, (5.05, 1.44, 0.40)), (1, 722, (5.05, 1.44, 0.40)), (1, 723, (5.05, 1.44, 0.40)), (2, 724, (5.05, 1.88, 0.34)), (2, 725, (5.05, 1.88, 0.34)), (3, 726, (5.05, 1.88, 0.34)), (3, 727, (5.05, 1.88, 0.34))],
    'rebar': [(0, 740, (1.9, 0.6, 1.4)), (0, 741, (1.9, 0.6, 1.4)), (1, 742, (1.9, 0.6, 1.4)), (2, 743, (1.9, 0.6, 1.4)), (2, 744, (1.9, 0.6, 1.4))],
}


def build(kind):
    out = {}
    for i, (look, seed, (x, y, z)) in enumerate(KINDS[kind]):
        if kind == 'mudwall':
            up, down = (cast(seed, seed % 2 == 0, x, 2 * y, z), cast_down(seed + 20, x, 2 * y, z)) if look == 3 else (mudwall(seed, look, x, 2 * y, z), mud_down(seed + 20, x, 2 * y, z))
        elif kind == 'terrace':
            up, down = drystone(seed, look == 1, x, 2 * y, z) if look < 2 else townwall(seed, look - 2, x, 2 * y, z), terrace_down(seed + 20, look, x, 2 * y, z)
        else:
            up, down = rebar(seed, look, x, 2 * y, z), rebar(seed + 20, look, x, 2 * y, z, True)
        out[f'v{i}'], out[f'v{i}x'] = up, down
    return out


if __name__ == '__main__':
    jobs = []
    for kind in [a for a in sys.argv[1:] if a[0] != '-'] or KINDS:
        v = build(kind)
        for n, l in v.items():
            print(f'{kind} {n:5}', ' / '.join(str(len(s)) for s in l), 'high', round(float(l[0].p[..., 1].max()), 2))
        if '--look' in sys.argv:
            out = hf.RAW.parent / 'look'
            w = 2 * KINDS[kind][0][2][0]
            pick = {'mudwall': (0, 6, 9, 10), 'terrace': (0, 2, 4, 6), 'rebar': (0, 2, 3)}[kind]
            rows = [total([v[f'v{i}'][0].at((k - (len(pick) - 1) / 2) * w) for k, i in enumerate(pick)]),
                    total([v[f'v{i}x'][0].at((k - (len(pick) - 1) / 2) * w) for k, i in enumerate(pick)]),
                    total([v[f'v{i}'][s].at((k - (len(pick) - 1) / 2) * w, 0, -3.5 * (s - 1)) for k, i in enumerate(pick) for s in (1, 2)]),
                    total([v[f'v{i}x'][s].at((k - (len(pick) - 1) / 2) * w, 0, -3.5 * (s - 1)) for k, i in enumerate(pick) for s in (1, 2)])]
            d = w * len(pick) * 0.5
            for n, s in zip('abcd', rows):
                jobs.append((out / f'{kind}_{n}.jpg', s, (-0.12 * d, 1.2 + d * 0.22, d * 1.18), (0, 0.6, 0), {'size': (1500, 520), 'fov': 28 if kind == 'terrace' else 34}))
        else:
            wl.finish(kind, v)
            print('size:', json.dumps([k[2] for k in KINDS[kind]]), 'looks:', [k[0] for k in KINDS[kind]])
    if jobs:
        import view
        view.draw_all(jobs)
