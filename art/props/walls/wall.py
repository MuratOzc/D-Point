"""Kind wall: brick, dry stone, plaster with a tile cap, concrete panels. python art/props/walls/wall.py [--look]"""
import json
import math
import sys

import numpy as np

import hf
import wl
from wl import C, M, SPOT, Rx, Ry, Rz, Soup, blob, body, bounds, box, crate, earth, fan, lay, lip, mound, noise, part, quad, ring, rod, strew, strip, total

FOOT = -0.55
WARM = (1.0, 0.92, 0.80)


def split(n, L, seed, spread=0.3):
    """n + 1 places from -L to L with uneven steps."""
    g = np.random.default_rng(seed)
    w = np.cumsum(1 + spread * g.uniform(-1, 1, n))
    return np.concatenate([[-L], -L + 2 * L * w / w[-1]])


def visible(s, half, L):
    """Without the triangles that lie inside a wall from -L to L."""
    p = s.p
    deep = np.array([[max(abs(z) - half(x, y, 1 if z > 0 else -1), abs(x) - L) for x, y, z in t] for t in p])
    return s.keep(deep.max(1) > 0.006)


def stone(seed, L, H, T):
    g, bend = np.random.default_rng(seed), noise(seed + 5)
    cap = 0.13
    half = lambda x, y, s: T * (1.02 - 0.15 * max(y, 0) / H) - 0.012 + 0.022 * bend(x * 1.4 + 3 * s) * (1 - (x / L) ** 4) * (0.2 < y < H - 0.2)
    sh, uv = earth(0.5, 0.30), (1, g.uniform(0, 2.5), g.uniform(0, 2.5))
    back = 'mason_stone', (1, g.uniform(0, 2.5), g.uniform(0, 2.5))
    xs = split(9, L, seed + 1, 0.35)
    tops = np.array([H - cap + 0.03 * bend(x) for x in xs])
    tops[0] = tops[-1] = H - cap
    cols = [(xs[i], xs[j], tops[i], tops[j]) for i, j in ((0, 2), (2, 4), (4, 7), (7, 9))]
    near = [body(cols, (FOOT, 0.45 * H), half, 'mason_stone', uv, back, shade=sh)]
    mid = [body([(xs[i], xs[j], tops[i], tops[j]) for i, j in ((0, 4), (4, 9))], (FOOT,), half, 'mason_stone', uv, back, shade=sh, top=False)]
    ends = []
    for i in range(9):
        a, b = xs[i], xs[i + 1]
        nm = f'cope{g.integers(4)}'
        lo, hi = bounds(nm)
        high = cap * g.uniform(0.85, 1.5)
        m = M(Rz(math.atan2(tops[i + 1] - tops[i], b - a) + g.normal(0, 0.05)) @ Ry(g.normal(0, 0.06) + math.pi * g.integers(2)) @ Rx(g.normal(0, 0.04)), (a + b) / 2, (tops[i] + tops[i + 1]) / 2 + high * 0.42, g.normal(0, 0.012),
              ((b - a) * 1.02 / (hi[0] - lo[0]), high / (hi[1] - lo[1]), 2 * T * g.uniform(0.93, 1.05) / (hi[2] - lo[2])))
        tone = g.uniform(0.8, 1.12)
        near.append(part(nm).move(m).paint(tone))
        mid.append(crate(nm, 'y').move(m).paint(min(1.0, tone * 1.3)))
        ends.append((tops[i] + tops[i + 1]) / 2 + high * 0.9)
    held = []
    for s in (1, -1):
        for x, levels in ((0.05 - L, (0.20, 0.62)), (L - 0.05, (0.41, 0.80)), (g.uniform(-1.6, -0.5), (g.uniform(0.3, 0.75),)), (g.uniform(0.4, 1.6), (g.uniform(0.25, 0.7),))):
            for l in levels:
                nm = f'stone{g.integers(3)}'
                y = l * (H - cap)
                r = Ry(math.pi * g.integers(2)) @ Rz(math.pi * g.integers(2) + g.normal(0, 0.05))
                p = part(nm).move(M(r, 0, 0, 0, (1.15, 1.1, 1)))
                out = p.p[..., 2].max()
                held.append(visible(p.at(s * x, y, s * (half(x, y, s) + 0.035 - out)), half, L).paint(g.uniform(0.85, 1.1)))
    near += held
    near.append(strew(['stone0', 'stone2', 'stone4'], 3, L * 0.9, T + 0.28, lambda x, z: 0.0, seed + 7, near=0.0, sink=0.25, tilt=0.2, tint=(0.6, 0.85)).move(M(np.eye(3), 0, 0, (T + 0.02) * g.choice([-1, 1]))))
    e = lambda i, j: float(np.mean(ends[i:j]))
    far = body([(xs[0], xs[3], e(0, 2), e(2, 4)), (xs[3], xs[6], e(2, 4), e(5, 7)), (xs[6], xs[9], e(5, 7), e(7, 9))], (FOOT,), half, 'mason_stone', uv, back, shade=sh)
    return tuple(s.paint(WARM) for s in (total(near), total(mid), far))


def stone_down(seed, L, H, T):
    big = min(1.15, 0.8 + 0.25 * H)
    heap, top = mound(L + 0.02, 0.55 + 0.25 * H, 0.17 * big, seed, 8, 4, 'mason_stone', tint=0.8, u=(seed * 0.37, seed * 0.71))
    small, top2 = mound(L + 0.02, 0.55 + 0.25 * H, 0.17 * big, seed, 5, 2, 'mason_stone', tint=0.8, u=(seed * 0.37, seed * 0.71))
    kinds = ['stone0', 'stone1', 'stone2', 'cope3', 'stone3', 'cope1', 'stone4']
    s = seed + 3
    many = strew(kinds, 20, L - 0.2, 0.62 + 0.28 * H, top, s, (0.95, 1.3), limit=0.31 * big)
    few = strew(kinds, 9, L - 0.2, 0.62 + 0.28 * H, top, s, (0.95, 1.3), limit=0.31 * big, plain=True)
    far = mound(L + 0.02, 0.6 + 0.25 * H, 0.22 * big, seed, 3, 2, 'mason_stone', tint=0.85)[0]
    return tuple(s.paint(WARM) for s in (total([heap, many]), total([small, few]), far))


def slab(x0, x1, y, T, high, seed, over=0.045, ends='xX', lean=0.0, plain=False):
    g = np.random.default_rng(seed)
    b = box(-(x1 - x0) / 2, (x1 - x0) / 2, 0, high, -T - over, T + over, 'mason_concrete', u=tuple(g.uniform(0, 2.5, 2)), skip='' if not plain else 'xXy', colour=(1.0, 0.97, 0.90))
    return b.move(M(Rz(lean) @ Ry(g.normal(0, 0.012)), (x0 + x1) / 2, y, g.normal(0, 0.008)))


def brick(seed, L, H, T):
    g = np.random.default_rng(seed)
    ku = 4.42 / 4.5
    t = T - 0.065
    n = int((H - 0.06) / C)
    y0 = n * C
    sh = earth(0.45, 0.28)
    uv, back = (ku, L * ku + 0.26 * g.integers(10), 2 * C * g.integers(17)), ('mason_brick', (ku, L * ku + 0.26 * g.integers(10), 2 * C * g.integers(17)))
    J = 0.13 / ku
    half = lambda x, y, s: t
    at = lambda i: -L + i * J
    a = int(g.integers(4, 9)) if seed % 2 else int(g.integers(21, 25))
    steps = [0, a, a + 1, a + 3, a + 5, a + 6, 34]
    down = [0, 1, 3, 2 + int(g.integers(3)), 1, 0]
    cols = [(at(p), at(q), y0 - d * C, y0 - d * C) for p, q, d in zip(steps, steps[1:], down)]
    near = [body(cols, (FOOT,), half, 'mason_brick', uv, back, shade=sh)]
    less = [(at(0), at(a), y0, y0), (at(a), at(a + 6), y0 - 2 * C, y0 - 2 * C), (at(a + 6), at(34), y0, y0)]
    mid = [body(less, (FOOT,), half, 'mason_brick', uv, back, shade=sh)]
    foot = lambda s: body([(-L, L, 2.2 * C, 2.2 * C)], (FOOT,), lambda x, y, s: t + 0.03, 'mason_brick', uv, back, shade=sh, ends=False)
    near.append(foot(0))
    pier = body([(-0.265, 0.265, y0 + 0.05, y0 + 0.05)], (FOOT,), lambda x, y, s: T - 0.01, 'mason_brick', (ku, uv[1], uv[2]), ('mason_brick', back[1]), shade=sh, top=False)
    near.append(pier)
    mid.append(pier)
    near += [slab(-0.31, 0.31, y0 + 0.05, T, 0.05, seed, 0.03), box(-0.24, 0.24, y0 + 0.10, y0 + 0.14, -T + 0.03, T - 0.03, 'mason_concrete', skip='y', colour=(0.95, 0.92, 0.85))]
    mid.append(slab(-0.31, 0.31, y0 + 0.05, T, 0.07, seed, 0.03))
    for lo, hi in ((-L, -0.27), (0.27, L)):
        k = 3 if hi - lo > 1.5 else 2
        cut = np.linspace(lo, hi, k + 1)
        for i in range(k):
            p, q = cut[i] + 0.004, cut[i + 1] - 0.004
            if q > at(a) - 0.1 and p < at(a + 6) + 0.1:
                if p < at(a) - 0.25:
                    q = at(a) + 0.07
                elif q > at(a + 6) + 0.25:
                    p = at(a + 6) - 0.05
                else:
                    continue
            near.append(slab(p, q, y0, t, 0.055, seed + i * 3 + (lo > 0) * 40, lean=g.normal(0, 0.004)))
            mid.append(slab(p, q, y0, t, 0.055, seed + i * 3 + (lo > 0) * 40, plain=True))
    for i in range(5):
        x = at(a + 0.6 + i * 1.1)
        c = next(c for c in cols if c[0] <= x <= c[1])
        near.append(part(f'brick{g.integers(4)}' if i % 2 else f'half{g.integers(3)}').move(M(Ry(g.normal(0, 0.35)), x, c[2] + 0.030, g.uniform(-0.08, 0.08))).paint(0.95))
    side = g.choice([-1, 1])
    near.append(strew(['brick0', 'half1', 'brick2', 'half0'], 6, 0.8, 0.45, lambda x, z: 0.0, seed + 9, sink=0.2, tilt=0.15, tint=(0.7, 0.95)).at(at(a + 3), 0, side * (T + 0.22)))
    far = body([(-L, L, y0 + 0.05, y0 + 0.05)], (FOOT,), lambda x, y, s: t + 0.01, 'mason_brick', uv, back, core='mason_concrete', shade=sh) + body([(-0.28, 0.28, y0 + 0.13, y0 + 0.13)], (FOOT,), lambda x, y, s: T, 'mason_brick', uv, back, core='mason_concrete', shade=sh)
    return total(near), total(mid), far


def brick_down(seed, L, H, T):
    g = np.random.default_rng(seed)
    big = min(1.2, 0.8 + 0.2 * H)
    heap, top = mound(L + 0.02, 0.5 + 0.25 * H, 0.19 * big, seed, 7, 4, 'mason_rubble', u=(seed * 0.37, seed * 0.71))
    small, _ = mound(L + 0.02, 0.5 + 0.25 * H, 0.19 * big, seed, 5, 2, 'mason_rubble', u=(seed * 0.37, seed * 0.71))
    J = 0.13
    i = int(g.integers(2, 20))
    stump = body([(-L + J * i, -L + J * (i + 3), 3 * C, 3 * C), (-L + J * (i + 3), -L + J * (i + 7), 4 * C, 4 * C), (-L + J * (i + 7), -L + J * (i + 9), 2 * C, 2 * C)], (-0.1,), lambda x, y, s: T - 0.065, 'mason_brick', (1, 0, 0), shade=earth(0.4, 0.2))
    kinds = ['brick0', 'half0', 'clump0', 'brick1', 'half1', 'brick2', 'half2', 'clump1', 'brick3', 'half0']
    many = strew(kinds, 15, L - 0.2, 0.6 + 0.3 * H, top, seed + 3, (1.0, 1.1), sink=0.25, limit=0.32 * big, tint=(0.75, 1.05))
    few = strew(kinds, 6, L - 0.2, 0.6 + 0.3 * H, top, seed + 3, (1.1, 1.25), sink=0.25, limit=0.32 * big, plain=True)
    far = mound(L + 0.02, 0.55 + 0.25 * H, 0.22 * big, seed, 3, 2, 'mason_rubble')[0]
    return total([heap, stump, many]), total([small, stump.keep(stump.n[:, 0, 1] < 2), few]), far


def tiles(x, y0, z0, y1, z1, n, sag, shade=1.0):
    """Two slopes of hollow tiles from the eaves (y0, z0) to the ridge (y1, z1), in n pieces between the places x."""
    lo, w = SPOT['tiles']
    out = []
    v0, v1 = lo + 0.002, lo + w - 0.002
    for s in (1, -1):
        for i in range(n):
            a, b = x[i], x[i + 1]
            A, B = sag(a), sag(b)
            p = [(a, y0 + A, z0), (b, y0 + B, z0), (b, y1 + B, z1), (a, y1 + A, z1)] if s > 0 else [(b, y0 + B, -z0), (a, y0 + A, -z0), (a, y1 + A, -z1), (b, y1 + B, -z1)]
            u = [q[0] * s / 2.5 for q in p]
            q = quad(*p, 'mason_timber', uv=[(u[0], v0), (u[1], v0), (u[2], v1), (u[3], v1)], along=(s, 0, 0), colour=shade)
            out.append(q)
    return total(out)


def ridge(x, y, r, n, sag):
    """Half-round tiles along the top."""
    lo, w = SPOT['tiles']
    out = []
    pts = [(-r, y - 0.035), (-r * 0.45, y + r * 0.45), (r * 0.45, y + r * 0.45), (r, y - 0.035)]
    for i in range(n):
        a, b = x[i], x[i + 1]
        for (z0, h0), (z1, h1) in zip(pts, pts[1:]):
            m = lambda q, z: ((0.5 + z / r * 0.34) / 12, lo + w * (0.15 + 0.8 * ((q * 2.4) % 1)))
            c = quad((a, h1 + sag(a), z1), (b, h1 + sag(b), z1), (b, h0 + sag(b), z0), (a, h0 + sag(a), z0), 'mason_timber', uv=[((0.5 + z1 / r * 0.34) / 12, lo + w * 0.1), ((0.5 + z1 / r * 0.34) / 12, lo + w * 0.95), ((0.5 + z0 / r * 0.34) / 12, lo + w * 0.95), ((0.5 + z0 / r * 0.34) / 12, lo + w * 0.1)], along=(1, 0, 0), colour=0.9)
            c.g[..., :3], c.g[..., 3] = (0, 0, 1), 1
            out.append(c)
    return total(out)


def skin(cells, side, z, colour, uv, core, depth=0.022, rich=True):
    """Plaster in cells [(lower line, upper line, holes)] over a wall whose bricks show where it has come off."""
    out = []
    for low, high, holes, ragged in cells:
        if holes:
            outer = low + high[::-1]
            for h in holes:
                out.append(lay(ring(outer, h), side, z, 'mason_plaster', uv, colour))
                if rich:
                    out.append(lip(h + h[:1], side, z, depth, 'mason_plaster', 0.6))
        else:
            out.append(lay(strip(low, high), side, z, 'mason_plaster', uv, colour))
        if ragged and rich:
            out.append(lip(low, side, z, depth, 'mason_plaster', 0.55))
    return total(out)


def plaster(seed, L, H, T, tint=(0.80, 0.70, 0.52)):
    g, sag = np.random.default_rng(seed), noise(seed + 2)
    sink = lambda x: 0.012 * sag(x * 1.3) * (1 - (x / L) ** 4)
    eave, t = H - 0.20, T - 0.045
    warm = earth(0.35, 0.35, (0.70, 0.62, 0.46))
    dye = lambda x, y, s: np.array(tint) * warm(x, y, s) * (1 - 0.16 * math.exp(-max(eave - y, 0) / 0.12))
    brickuv, dirt = (1, g.uniform(0, 2.6), C * g.integers(34)), earth(0.4, 0.3)
    near, mid = [], []
    flat = lambda x, y, s: t - 0.02
    near.append(body([(-L, L, eave, eave)], (FOOT,), flat, 'mason_brick', brickuv, shade=dirt, top=False, ends=False))
    mid.append(near[0])
    X = [-L, -L / 3 + g.uniform(-0.2, 0.2), L / 3 + g.uniform(-0.2, 0.2), L]
    for side in (1, -1):
        uv = (1, g.uniform(0, 3), g.uniform(0, 3))
        rich, plain = [], []
        for i in range(3):
            a, b = X[i], X[i + 1]
            kind = g.choice(['hole', 'foot', 'whole'], p=[0.45, 0.35, 0.2]) if i != 1 or side < 0 else 'hole'
            if kind == 'foot':
                e0, e1 = 0.0 if i == 0 else FOOT, 0.0 if i == 2 else FOOT
                k = 6
                px = np.linspace(a, b, k + 1)
                rise = [FOOT] + [g.uniform(0.18, 0.5) * math.sin(math.pi * (j / k)) ** 0.5 for j in range(1, k)] + [FOOT]
                low = [(float(px[j] + (g.uniform(-0.05, 0.05) if 0 < j < k else 0)), rise[j]) for j in range(k + 1)]
                rich.append((low, [(a, eave), (b, eave)], [], True))
                plain.append(([low[0], low[2], low[4], low[6]], [(a, eave), (b, eave)], [], False))
            elif kind == 'hole':
                w, h = g.uniform(0.26, 0.52), g.uniform(0.18, 0.36)
                c = blob((a + b) / 2 + g.uniform(-0.15, 0.15), g.uniform(0.40, 0.68) * eave, w, h, 13, seed * 7 + i + side, 0.45)
                rich.append(([(a, FOOT), (b, FOOT)], [(a, eave), (b, eave)], [c], False))
                plain.append(([(a, FOOT), (b, FOOT)], [(a, eave), (b, eave)], [[c[j] for j in (0, 2, 4, 6, 8, 10, 12)]], False))
            else:
                rich.append(([(a, FOOT), (b, FOOT)], [(a, eave), (b, eave)], [], False))
                plain.append(rich[-1])
        near.append(skin(rich, side, t, dye, uv, brickuv))
        mid.append(skin(plain, side, t, dye, uv, brickuv, rich=False))
    ends = lambda: total([quad(*((s * L, FOOT, -s * -t), (s * L, FOOT, s * -t), (s * L, eave, s * -t), (s * L, eave, s * t)), 'mason_plaster', colour=np.array(tint) * 0.8) for s in (1, -1)])
    near.append(ends())
    x = split(4, L, seed + 4, 0.15)
    out = T + 0.055
    near += [tiles(x, eave - 0.035, out, H - 0.04, 0.03, 4, sink), ridge(x, H - 0.045, 0.085, 4, sink)]
    under = total([quad((-L, eave - 0.035, s * out), (L, eave - 0.035, s * out), (L, eave - 0.01, s * (t - 0.01)), (-L, eave - 0.01, s * (t - 0.01)), 'mason_brick', colour=0.35) if s < 0 else quad((L, eave - 0.035, out), (-L, eave - 0.035, out), (-L, eave - 0.01, t - 0.01), (L, eave - 0.01, t - 0.01), 'mason_brick', colour=0.35) for s in (1, -1)])
    near.append(under)
    gable = total([quad((s * L, eave - 0.035, s * out), (s * L, eave - 0.035, -s * out), (s * L, H - 0.03, 0), (s * L, H - 0.03, 0), 'mason_brick', colour=0.6) for s in (1, -1)])
    near.append(gable)
    mid += [tiles([-L, 0, L], eave - 0.035, out, H, 0.0, 2, sink), under, ends(), gable]
    slope = math.atan2(H - eave, out)
    for i in range(2):
        s, nm = g.choice([-1, 1]), ('tile0', 'tileb', 'tile1')[(seed + i) % 3]
        lift = Ry(0 if s > 0 else math.pi) @ Rx(slope) @ Ry(g.normal(0, 0.30))
        near.append(part(nm).move(M(lift, g.uniform(-L + 0.4, L - 0.4), eave + 0.115, s * out * 0.42)).paint(0.95))
    s = g.choice([-1, 1])
    near.append(strew(['flake0', 'tileb'], 2, 1.2, 0.3, lambda x, z: 0.0, seed + 9, sink=0.1, tilt=0.12, tint=(0.75, 0.95)).at(g.uniform(-0.6, 0.6), 0, s * (T + 0.22)))
    uv = (1, 0.0, 0.0)
    far = total([lay(strip([(-L, FOOT), (L, FOOT)], [(-L, eave), (L, eave)]), s, t, 'mason_plaster', uv, lambda x, y, s: dye(x, y, s) * 0.92) for s in (1, -1)] + [tiles([-L, 0, L], eave - 0.035, out, H + 0.02, 0.0, 2, sink), ends(), gable])
    return total(near), total(mid), far


def plaster_down(seed, L, H, T, tint=(0.80, 0.70, 0.52)):
    a, b, c = brick_down(seed + 50, L, H, T)
    top = lambda x, z: 0.13 * max(0, 1 - (z / 0.8) ** 2)
    light = lambda s: s.paint(np.array(tint) * 1.15)
    near = a.keep(np.arange(len(a)) < 230) + light(strew(['flake0', 'flake1', 'flake2'], 5, L - 0.3, 0.75, top, seed + 11, (1.1, 1.7), sink=0.1, tilt=0.25)) + strew(['tile0', 'tileb', 'tile1'], 4, L - 0.4, 0.8, top, seed + 12, (1, 1), sink=0.2, tilt=0.3)
    mid = b.keep(np.arange(len(b)) < 80) + light(strew(['flake0', 'flake1'], 3, L - 0.3, 0.75, top, seed + 11, (1.1, 1.7), sink=0.1, tilt=0.25, plain=True))
    return near, mid, c


def concrete(seed, L, H, T):
    g = np.random.default_rng(seed)
    t, post = 0.065, 0.10
    sh = earth(0.4, 0.3)
    near, mid = [], []
    X = [-L, -L / 2, L / 2, L]
    P = H - 0.05
    for i in range(3):
        a, b = X[i], X[i + 1]
        u = tuple(g.uniform(0, 2.5, 2))
        z = g.normal(0, 0.012) if i == 1 else 0.0
        both = lambda tris, rim=None, u=u, z=z: total([lay(tris, s, lambda x, y, s=s: t + s * z, 'mason_concrete', (1, u[0] + (s < 0), u[1]), sh) for s in (1, -1)])
        cap = lambda line, z=z: total([quad((p[0], p[1], t + z), (q[0], q[1], t + z), (q[0], q[1], -t + z), (p[0], p[1], -t + z), 'mason_concrete', (p[0], 0.2), (1, 0, 0), colour=0.9) for p, q in zip(line, line[1:])])
        if i == 1 and seed % 2:
            hole = blob(g.uniform(-0.45, 0.45), H * g.uniform(0.5, 0.68), g.uniform(0.28, 0.38), g.uniform(0.24, 0.32), 12, seed, 0.3)
            outer = [(a, FOOT), (b, FOOT), (b, P), (a, P)]
            near += [both(ring(outer, hole)), cap([(a, P), (b, P)])]
            rim = [quad((q[0], q[1], -t + z), (p[0], p[1], -t + z), (p[0], p[1], t + z), (q[0], q[1], t + z), 'mason_concrete', (p[0], p[1]), colour=(0.8, 0.74, 0.66)) for p, q in zip(hole, hole[1:] + hole[:1])]
            near.append(total(rim))
            small = hole[::2]
            mid += [both(ring(outer, small)), cap([(a, P), (b, P)]), total([quad((q[0], q[1], -t + z), (p[0], p[1], -t + z), (p[0], p[1], t + z), (q[0], q[1], t + z), 'mason_concrete', (p[0], p[1]), colour=0.75) for p, q in zip(small, small[1:] + small[:1])])]
            cx, cy = np.mean(hole, 0)
            r = np.ptp(np.array(hole), 0) / 2 * 0.98
            for d in (-0.45, 0.35):
                near += [rod((cx + d * r[0], cy - r[1], z), (cx + d * r[0], cy + r[1], z), 0.007, 0.05, seed + 5), rod((cx - r[0], cy + d * r[1], z), (cx + r[0], cy + d * r[1], z), 0.007, 0.05, seed + 6)]
        elif i == 1:
            s = g.choice([-1, 1])
            line = [(a, P), (a + 0.9, P), (a + 1.15, P - 0.09), (a + 1.42, P - 0.13), (a + 1.6, P - 0.34), (a + 1.95, P - 0.42), (b, P - 0.62)]
            if s < 0:
                line = [(a + b - x, y) for x, y in line[::-1]]
            near += [both(strip([(a, FOOT), (b, FOOT)], line)), cap(line)]
            less = [line[0], line[2], line[4], line[6]]
            mid += [both(strip([(a, FOOT), (b, FOOT)], less)), cap(less)]
            for k in (3, 4, 5):
                x, y = line[k]
                near.append(rod((x, y - 0.03, z), (x + g.uniform(-0.12, 0.12), y + g.uniform(0.14, 0.34), z + g.uniform(-0.15, 0.15)), 0.007, 0.04, seed + k))
        else:
            near += [both(strip([(a, FOOT), (b, FOOT)], [(a, P), (b, P)])), cap([(a, P), (b, P)])]
            mid.append(near[-2])
            mid.append(near[-1])
        for s in (1, -1):
            y = 0.50 * H
            near.append(quad(*[(x, y + d, s * (t + s * z + 0.004)) for x, d in (((a, -0.009), (b, -0.009), (b, 0.009), (a, 0.009)) if s > 0 else ((b, -0.009), (a, -0.009), (a, 0.009), (b, 0.009)))], 'mason_concrete', colour=0.18) if i != 1 or not seed % 2 else None)
    for x in (-L / 2, L / 2):
        lean = g.normal(0, 0.008)
        top = H + g.uniform(-0.02, 0.02)
        p = box(-post, post, FOOT, top, -post * 1.15, post * 1.15, 'mason_concrete', u=tuple(g.uniform(0, 2.5, 2)), skip='y', long=1).paint(lambda p, n: np.array([sh(q[0], q[1], 0) for q in p]) * 0.95)
        near.append(p.move(M(Rz(lean), x)))
        mid.append(p.move(M(Rz(lean), x)))
        near.append(box(-post * 0.7, post * 0.7, top, top + 0.045, -post * 0.8, post * 0.8, 'mason_concrete', skip='y', colour=0.9).move(M(Rz(lean), x)))
    ends = total([quad((s * L, FOOT, s * t), (s * L, FOOT, -s * t), (s * L, P, -s * t), (s * L, P, s * t), 'mason_concrete', colour=0.8) for s in (1, -1)])
    near.append(ends)
    mid.append(ends)
    near.append(strew(['lump2', 'lump1', 'lump2'], 3, 0.8, 0.3, lambda x, z: 0.0, seed + 9, (0.6, 1.0), sink=0.3, tint=(0.7, 0.95)).at(0, 0, g.choice([-1, 1]) * 0.35))
    drop = 0.18 if not seed % 2 else 0.0
    far = body([(-L, 0, P, P - drop * 0.3), (0, L, P - drop * 0.3, P)], (FOOT,), lambda x, y, s: t + 0.02, 'mason_concrete', (1, 0.3, 0.2), shade=sh)
    return total(near), total(mid), far


def concrete_down(seed, L, H, T):
    """Panels lie broken in plates over their own crumbs, posts snapped off."""
    g = np.random.default_rng(seed)
    heap, top = mound(L + 0.02, 0.62, 0.11, seed, 6, 3, 'mason_rubble', tint=(0.85, 0.92, 0.95), u=(seed * 0.37, seed * 0.71))
    small, _ = mound(L + 0.02, 0.62, 0.11, seed, 4, 2, 'mason_rubble', tint=(0.85, 0.92, 0.95), u=(seed * 0.37, seed * 0.71))
    near, mid = [heap], [small]
    for i, x in enumerate((-1.75, -0.85, 0.1, 1.0, 1.8)):
        r = blob(0, 0, g.uniform(0.45, 0.62), g.uniform(0.36, 0.5), 7, seed * 5 + i, 0.3)
        m = M(Ry(g.uniform(0, 6.28)) @ Rx(g.normal(0, 0.06)) @ Rz(g.normal(0, 0.06)) @ Rx(-math.pi / 2), x, 0.12 + 0.03 * (i % 2), g.uniform(-0.3, 0.3))
        u = tuple(g.uniform(0, 2.5, 2))
        face = lay(fan(r), 1, 0.05, 'mason_concrete', (1, *u))
        rim = total([quad((p[0], p[1], 0.05), (p[0], p[1], -0.05), (q[0], q[1], -0.05), (q[0], q[1], 0.05), 'mason_concrete', (p[0], p[1]), colour=(0.85, 0.80, 0.72)) for p, q in zip(r, r[1:] + r[:1])])
        tone = g.uniform(0.75, 1.0)
        near.append((face + rim).move(m).paint(tone))
        mid.append((face + (rim if i % 2 else Soup())).move(m).paint(tone))
        for k in range(2):
            p = r[(i + 3 * k) % 7]
            near.append(rod((p[0] * 0.9, p[1] * 0.9, 0), (p[0] * 1.3, p[1] * 1.3, g.uniform(-0.05, 0.12)), 0.008).move(m))
    for x in (-L / 2, L / 2):
        s = g.choice([-1, 1])
        p = box(-0.10, 0.10, -0.12, 0.10, 0.0, 0.85, 'mason_concrete', skip='y', long=2).move(M(Ry(g.normal(0, 0.5) + (math.pi if s < 0 else 0)) @ Rx(-0.03), x + g.uniform(-0.2, 0.2), 0.16, -0.1 * s)).paint(0.9)
        near.append(p)
        mid.append(p)
    near.append(strew(['lump0', 'lump1', 'lump2', 'lump2'], 4, L - 0.3, 0.75, top, seed + 3, (0.7, 1.05), sink=0.3, limit=0.33))
    far = mound(L + 0.02, 0.66, 0.18, seed, 3, 2, 'mason_concrete', tint=0.85)[0]
    return total(near), total(mid), far


MAKE = {'brick': (brick, brick_down), 'stone': (stone, stone_down), 'plaster': (plaster, plaster_down), 'concrete': (concrete, concrete_down)}
LOOKS = ['brick', 'stone', 'plaster', 'concrete']
MODELS = [('brick', 11, (2.25, 0.8, 0.24)), ('brick', 12, (2.25, 0.8, 0.24)), ('brick', 15, (2.25, 0.8, 0.24)),
          ('stone', 21, (2.30, 0.62, 0.30)), ('stone', 22, (2.30, 0.62, 0.30)), ('stone', 23, (2.30, 0.62, 0.30)), ('stone', 24, (2.25, 0.8, 0.26)), ('stone', 25, (2.25, 0.8, 0.26)), ('stone', 26, (2.30, 1.25, 0.30)),
          ('plaster', 31, (2.25, 0.8, 0.24)), ('plaster', 32, (2.25, 0.8, 0.24)), ('plaster', 33, (2.25, 1.0, 0.22)), ('plaster', 34, (2.25, 1.0, 0.22)), ('plaster', 35, (1.60, 0.75, 0.20)),
          ('concrete', 41, (2.25, 0.8, 0.24)), ('concrete', 42, (2.25, 0.8, 0.24)), ('concrete', 43, (2.25, 1.0, 0.22)), ('concrete', 44, (2.25, 1.0, 0.22))]


def build():
    out = {}
    for i, (kind, seed, (x, y, z)) in enumerate(MODELS):
        up, down = MAKE[kind]
        out[f'v{i}'], out[f'v{i}x'] = up(seed, x, 2 * y, z), down(seed, x, 2 * y, z)
    return out


if __name__ == '__main__':
    models = build()
    for n, l in models.items():
        print(f'{n:5}', ' / '.join(str(len(s)) for s in l), 'high', round(float(l[0].p[..., 1].max()), 2))
    if '--look' in sys.argv:
        import view
        out = hf.RAW.parent / 'look'
        for kind in LOOKS:
            own = [i for i, m in enumerate(MODELS) if m[0] == kind][:3]
            l, x = [], -MODELS[own[0]][2][0] * 2
            for i in own[:3]:
                l.append(models[f'v{i}'][0].at(x))
                x += 2 * MODELS[i][2][0]
            view.draw(out / f'wall_{kind}.jpg', total(l), (-2.2, 1.9, 5.2), (-0.6, 0.55, 0))
            i = own[0]
            view.draw(out / f'wall_{kind}_steps.jpg', total([models[f'v{i}x'][0].at(-2.6, 0, 1.8), models[f'v{i}'][1].at(-2.6, 0, -1.2), models[f'v{i}'][2].at(2.4, 0, -1.2), models[f'v{i}x'][1].at(2.4, 0, 1.8)]), (0, 3.6, 8.6), (0, 0.3, 0))
    else:
        wl.finish('wall', models)
        print('size:', json.dumps([m[2] for m in MODELS]), 'looks:', [LOOKS.index(m[0]) for m in MODELS])
