"""Kind bridge: road bridges of stone (looks 0) and of steel (looks 1), whole and lying in the river. python art/props/walls/bridge.py [--look]"""
import json
import math
import sys

import numpy as np

import hf
import wl
from arch import bar, block, curve, voussoirs
from wl import M, Rx, Ry, Rz, Soup, box, grid, lay, mound, quad, stick, strip, total

A, K, S, TOP, LOW = 'mason_ashlar', 'mason_concrete', 'mason_steel', 1.1, -7.6
KINDS = [(0, (26.14, 0.55, 3.7), -3.1), (1, (26.46, 0.55, 3.7), -3.1), (0, (19.0, 0.55, 6.5), -4.6), (0, (19.0, 0.55, 5.5), -4.6), (1, (19.0, 0.55, 5.75), -4.6)]
TONE = np.array((0.90, 0.85, 0.74))


def bed(hx):
    """Ground under the bridges of the two maps by x."""
    far = -3.5 if hx > 22 else -1.3
    return lambda x: float(np.interp(abs(x) / hx, (0, 0.36, 0.67, 1.0), (-5.9, -5.8, far, 0.9)))


def wet(water, tone):
    """Dark and green at the water line, paler above."""
    def f(x, y, s=0):
        k = math.exp(-max(0.0, y - water - 0.2) / 0.7)
        return np.minimum(1, np.asarray(tone, float) * ((1 - k) * np.ones(3) + k * np.array((0.42, 0.47, 0.32))))
    return f


def soak(s, water):
    f = wet(water, (1, 1, 1))
    return s.paint(lambda p, n: np.array([f(0, q[1]) for q in p]))


def flip(s, want):
    """Turns a surface so that it looks along `want`."""
    return s if (s.n.reshape(-1, 3).mean(0) @ np.array(want, float)) > 0 else Soup(*(getattr(s, q)[:, ::-1] * (-1 if q == 'n' else 1) for q in 'pntcg'), s.s)


def tri(a, b, c, sheet, u=(0, 0), colour=1.0):
    return quad(a, b, c, np.array(c, float) + (0, 1e-6, 0), sheet, u, colour=colour).keep(np.array([True, False]))


def aim(a, b, roll=0.0):
    a, b = np.array(a, float), np.array(b, float)
    x = (b - a) / np.linalg.norm(b - a)
    z = np.cross(x, (0, 1, 0)) if abs(x[1]) < 0.999 else np.array((0.0, 0.0, 1.0))
    z /= np.linalg.norm(z)
    return M(np.column_stack([x, np.cross(z, x), z]) @ Rx(roll), *a), float(np.linalg.norm(b - a))


def setts(x0, x1, hz, y, n, m, seed, edge=None):
    """Small paving stones: the ashlar sheet at a third of its size, worn dark where the wheels run."""
    f = wl.noise(seed)
    xs, zs = np.linspace(x0, x1, n + 1), np.linspace(hz, -hz, m + 1)
    P = [[(x + (edge(i, j) if edge else 0), y, z) for j, z in enumerate(zs)] for i, x in enumerate(xs)]
    rut = lambda x, y, z: np.array((0.60, 0.57, 0.52)) * (0.82 + 0.16 * f(x * 0.5 + z * 0.7)) * (1 - 0.28 * math.exp(-((abs(z) - 1.25) / 0.5) ** 2)) * (1 - 0.25 * smooth01((abs(z) - hz + 0.9) / 0.8))
    return grid(P, A, lambda i, j: (P[i][j][2] * 2.6, P[i][j][0] * 2.6), rut)


def smooth01(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def cutwater(x, hz, w, up, step, water, tone=TONE):
    """Pointed ends of a pier with their caps."""
    out = []
    for s in (1, -1):
        z, t = s * hz, s * (hz + 1.3)
        a, b, c = (x - w / 2, z), (x, t), (x + w / 2, z)
        for p, q in ((a, b), (b, c)):
            f = [(p[0], LOW, p[1]), (q[0], LOW, q[1]), (q[0], up, q[1]), (p[0], up, p[1])]
            out.append(quad(*(f if s > 0 else [f[1], f[0], f[3], f[2]]), A, (x + p[0], (-LOW) % 0.45), colour=tone))
            g = [(p[0], up, p[1]), (q[0], up, q[1]), (x, up + 0.9, z)]
            out.append(tri(*(g if s > 0 else [g[1], g[0], g[2]]), A, (p[0], 0.1), tone * 0.95))
        if step == 0:
            for p, q in ((a, b), (b, c)):
                d = np.array([q[0] - p[0], 0, q[1] - p[1]])
                o = np.array([-d[2], 0, d[0]]) * (-s) / np.linalg.norm(d) * 0.07
                f = [np.array((p[0], up - 0.22, p[1])) + o, np.array((q[0], up - 0.22, q[1])) + o, np.array((q[0], up + 0.02, q[1])) + o, np.array((p[0], up + 0.02, p[1])) + o]
                out.append(quad(*(f if s > 0 else [f[1], f[0], f[3], f[2]]), A, (p[0], 0.02), colour=tone))
                f = [f[3], f[2], np.array((q[0], up + 0.02, q[1])), np.array((p[0], up + 0.02, p[1]))]
                out.append(quad(*(f if s > 0 else [f[1], f[0], f[3], f[2]]), A, (p[0], 0.02), colour=tone))
    return soak(total(out), water)


def parapet(x0, x1, hz, step, seed, hurt=(), posts=()):
    out, n = [], max(1, round((x1 - x0) / 1.05)) if step == 0 else 1
    d = (x1 - x0) / n
    for s in (1, -1):
        c = s * (hz + 0.02)
        for i in range(n):
            a, b = x0 + i * d, x0 + (i + 1) * d
            low = {0: 0.85, 1: 0.52, 2: 0.24}[hurt[(s, i)] if step == 0 and (s, i) in hurt else 0]
            k = TONE * (0.92 + 0.10 * ((i * 7 + (s > 0) * 3) % 5) / 4)
            skip = 'y' + ('' if (s, i - 1) in hurt or i == 0 else 'x') + ('' if (s, i + 1) in hurt or i == n - 1 else 'X')
            out.append(bar(a, b, TOP, TOP + low, c - 0.18, c + 0.18, k, u=(a, 0.0), skip=skip if step == 0 else 'y'))
            if low > 0.8:
                g = 0.006 if step == 0 else 0
                out.append(bar(a + g, b - g, TOP + 0.85, TOP + 0.99, c - 0.25, c + 0.25, TONE * (0.98 + 0.08 * ((i * 5) % 3 - 1)), u=(i * 0.7, 0.05), skip='' if step == 0 else 'y'))
        for x in posts if step == 0 else ():
            out.append(bar(x - 0.42, x + 0.42, TOP - 0.05, TOP + 1.06, c - 0.28, c + 0.28, TONE, u=(x, 0), skip='y'))
            out.append(bar(x - 0.50, x + 0.50, TOP + 1.06, TOP + 1.20, c - 0.36, c + 0.36, TONE * 1.05, u=(x, 0.1)))
            p = [(x - 0.50, c + 0.36), (x + 0.50, c + 0.36), (x + 0.50, c - 0.36), (x - 0.50, c - 0.36)]
            out += [tri((p[i][0], TOP + 1.20, p[i][1]), (p[(i + 1) % 4][0], TOP + 1.20, p[(i + 1) % 4][1]), (x, TOP + 1.42, c), A, (i, 0.1), TONE) for i in range(4)]
    return total(out)


def shape(hx, water):
    span, spring = 2 * hx / 3, min(-1.6, water + 0.5)
    return span, spring, span / 2 - 1.1, -0.35 - spring


def stone(hx, hz, water, step):
    L, (span, spring, rx, ry), n = hx + 2.5, shape(hx, water), (18, 9, 5)[step]
    tone, out = wet(water, TONE), []
    for a in (-1, 0, 1):
        cx, pts = a * span, curve(rx, ry, spring, n)
        for s in (1, -1):
            out.append(lay(strip(pts, [(p[0], TOP - 0.02) for p in pts]), s, hz, A, (1, 0.7 * (s < 0) + a * 1.3, -spring % 0.45), tone).at(cx))
            if step < 2:
                out.append(voussoirs(curve(rx, ry, spring, 23 if step == 0 else n), rx, ry, spring, hz, 0.55, 0.08, s, TONE * 1.04).at(cx))
        run = [math.pi * i / n * (rx + ry) / 2 for i in range(n + 1)]
        P = [[(p[0], p[1], z) for z in (hz, -hz)] for p in pts]
        u = grid(P, A, lambda i, j: (2 * hz * j, run[i]), TONE * 0.60)
        out.append(flip(u.keep(np.arange(len(u)) >= 0), (0, -1, 0)).at(cx))
    for a in (-1.5, -0.5, 0.5, 1.5):
        x, end = a * span, abs(a) > 1
        x0, x1 = (x - 2.5, x + 1.1) if a < -1 else (x - 1.1, x + 2.5) if a > 1 else (x - 1.1, x + 1.1)
        out += [lay(strip([(x0, spring), (x1, spring)], [(x0, TOP - 0.02), (x1, TOP - 0.02)]), s, hz, A, (1, 0.7 * (s < 0) + a, -spring % 0.45), tone) for s in (1, -1)]
        out.append(soak(bar(x0 - 0.15, x1 + 0.15, LOW, spring, -hz - 0.15, hz + 0.15, TONE, u=(a, (-LOW) % 0.45), skip='y'), water))
        if step == 0:
            out.append(bar(x0 - 0.22, x1 + 0.22, spring - 0.14, spring + 0.12, -hz - 0.22, hz + 0.22, TONE * 0.9, u=(a, 0.05)))
        if end:
            e = 1 if a > 0 else -1
            out.append(quad((e * L, LOW, e * hz), (e * L, LOW, -e * hz), (e * L, TOP, -e * hz), (e * L, TOP, e * hz), A, colour=TONE * 0.8))
        else:
            out.append(cutwater(x, hz, 2.2, spring + 1.4, step, water))
    for s in (1, -1):
        out.append(bar(-L, L, TOP - 0.30, TOP - 0.04, *sorted((s * (hz - 0.01), s * (hz + 0.16))), TONE, u=(0, 0.05), skip='z' if s > 0 else 'Z'))
        if step < 2:
            out.append(bar(-L, L, TOP, TOP + 0.10, *sorted((s * (hz - 0.52), s * (hz - 0.15))), TONE * 0.8, K, u=(0, 0.2), skip='yxX'))
    n = round(2 * L / 1.05)
    hurt = {(1, n // 4): 1, (1, n // 4 + 1): 2, (1, n // 4 + 2): 1, (-1, 2 * n // 3): 2, (-1, 2 * n // 3 + 1): 1, (-1, n // 5): 1}
    out.append(parapet(-L, L, hz, step, 5, hurt, (-L + 0.45, -span / 2, span / 2, L - 0.45)))
    out.append(setts(-L, L, hz - 0.1, TOP, (26, 8, 2)[step], (8, 4, 2)[step], 3))
    return total(out)


def slab(l, w, thick, step, seed):
    """Piece of an arch with its road on top, broken all round. Lies from x = 0 to l, its top at y = 0."""
    g = np.random.default_rng(seed)
    n, m = ((6, 5), (3, 2), (1, 1))[step]
    ex = lambda j, e: g.uniform(-0.45, 0.45) if e else 0.0
    xs, zs = np.linspace(0, l, n + 1), np.linspace(w / 2, -w / 2, m + 1)
    P = np.array([[(x + ex(j, i in (0, n)), 0.0, z + (g.uniform(-0.12, 0.12) if j in (0, m) else 0)) for j, z in enumerate(zs)] for i, x in enumerate(xs)])
    Q = P.copy()
    Q[..., 1] = [[-thick - 0.5 * thick * (2 * i / n - 1) ** 2 for _ in zs] for i in range(n + 1)]
    top = grid(P, A, lambda i, j: (P[i, j, 2] * 2.6, P[i, j, 0] * 2.6), (0.58, 0.55, 0.50))
    low = flip(grid(Q, A, lambda i, j: (Q[i, j, 2], Q[i, j, 0]), TONE * 0.8), (0, -1, 0))
    out = [top, low]
    for line, want in ((0, (-1, 0, 0)), (n, (1, 0, 0))):
        out.append(flip(grid([[Q[line, j], (Q[line, j] + P[line, j]) / 2 + (g.uniform(-0.15, 0.15) if step == 0 else 0, 0, 0), P[line, j]] if step == 0 else [Q[line, j], P[line, j]] for j in range(m + 1)], 'mason_stone', lambda i, k: (zs[i], k * thick), TONE * 0.75), want))
    for line, want in ((0, (0, 0, 1)), (m, (0, 0, -1))):
        out.append(flip(grid([[Q[i, line], P[i, line]] for i in range(n + 1)], A, lambda i, k: (xs[i], k * thick), TONE * 0.9), want))
    return total(out)


def stonefall(hx, hz, water, step):
    L, (span, spring, rx, ry) = hx + 2.5, shape(hx, water)
    g, out, floor = np.random.default_rng(int(hx * 10 + hz)), [], bed(hx)
    m, tone = (7, 3, 1)[step], wet(water, TONE)
    zs = np.linspace(hz, -hz, m + 1)
    for s in (1, -1):
        rough = lambda a: g.uniform(-a, a)
        reach = 1.9 + g.uniform(-0.3, 0.5)
        rows = [(1.25, LOW), (1.25, spring + 0.2)] + ([(1.05 + (reach - 1.05) * t, spring + 0.2 + (TOP - spring - 0.2) * t) for t in ((0.25, 0.5, 0.75, 1.0) if step == 0 else (0.5, 1.0) if step == 1 else (1.0,))])
        E = [[(hx - r - (0 if i < 2 else rough(0.3)), y, z) for z in zs] for i, (r, y) in enumerate(rows)]
        part = [flip(grid(E[1:], 'mason_stone', lambda i, j: (zs[j], E[1:][i][j][1]), TONE * 0.8), (-1, 0, 0)), soak(flip(grid(E[:2], A, lambda i, j: (zs[j], E[i][j][1]), TONE), (-1, 0, 0)), water)]
        for k, e in ((0, 1), (-1, -1)):
            l = [r[k][:2] for r in E]
            t = [q for a, b in zip(l, l[1:]) for q in ((a, (L, a[1]), (L, b[1])), (a, (L, b[1]), b))]
            part.append(lay(t, e, hz, A, (1, 0.7 * (e < 0), -spring % 0.45), tone))
        part.append(quad((L, LOW, hz), (L, LOW, -hz), (L, TOP, -hz), (L, TOP, hz), A, colour=TONE * 0.8))
        road = E[-1]
        part += [quad(a, (L, TOP, a[2]), (L, TOP, b[2]), b, A, uv=[(q[2] * 2.6 / 3.6, q[0] * 2.6 / 3.6) for q in (a, (L, 0, a[2]), (L, 0, b[2]), b)], colour=(0.55, 0.52, 0.47)) for a, b in zip(road, road[1:])]
        for e in (1, -1):
            x0, c = road[0 if e > 0 else -1][0] + 0.3, e * (hz + 0.02)
            part.append(bar(x0, L, TOP, TOP + 0.62, c - 0.18, c + 0.18, TONE, u=(0, 0), skip='y'))
            part.append(bar(x0 + 1.1, L, TOP + 0.62, TOP + 0.85, c - 0.18, c + 0.18, TONE, u=(0.4, 0.17), skip='y'))
            part.append(bar(x0 + 1.5, L, TOP + 0.85, TOP + 0.99, c - 0.25, c + 0.25, TONE, u=(0, 0.05)))
        out.append(total(part) if s > 0 else total(part).move(M(Ry(math.pi))))
    for a in (-0.5, 0.5):
        x, up = a * span, spring + 0.5 + g.uniform(-0.4, 0.6)
        n, k = ((5, 7), (2, 3), (1, 1))[step]
        P = [[(x + 1.25 * (2 * i / n - 1), up + g.uniform(-0.28, 0.28), (hz + 0.15) * (1 - 2 * j / k)) for j in range(k + 1)] for i in range(n + 1)]
        out.append(flip(grid(P, 'mason_stone', lambda i, j: (P[i][j][0], P[i][j][2]), TONE * 0.85), (0, 1, 0)))
        rim = [[P[i][0] for i in range(n + 1)], [P[n][j] for j in range(k + 1)], [P[i][k] for i in range(n, -1, -1)], [P[0][j] for j in range(k, -1, -1)]]
        for l, want in zip(rim, ((0, 0, 1), (1, 0, 0), (0, 0, -1), (-1, 0, 0))):
            along = 0 if want[0] == 0 else 2
            out.append(soak(flip(grid([[(p[0], LOW, p[2]), p] for p in l], A, lambda i, j: (l[i][along], [LOW, l[i][1]][j] - LOW), TONE), want), water))
        out.append(cutwater(x, hz + 0.15, 1.6, up - 1.9, step, water))
    for a in (-1, 0, 1):
        cx, d = a * span, 1 if a <= 0 else -1
        high, x2, x3 = spring + 1.1 if floor(cx) > spring else min(TOP - 1.2, max(floor(cx) + 2.4, water + 1.5)), cx - d * span * 0.10, cx - d * span * 0.38
        m1, l1 = aim((cx + d * span * 0.38, high, g.uniform(-0.5, 0.5)), (cx - d * span * 0.08, floor(cx) + 0.7, g.uniform(-0.6, 0.6)), g.normal(0, 0.08))
        m2, l2 = aim((x2, floor(x2) + (1.5 if a == 0 else 0.9), g.uniform(-1, 1)), (x3, max(floor(x3) + 0.5, water + 0.45), g.uniform(-1, 1)), g.normal(0, 0.10))
        out += [soak(slab(l1, hz * 1.6, 0.75, step, 40 + a).move(m1), water), soak(slab(l2, hz * 1.15, 0.7, step, 50 + a).move(m2), water)]
    for a in (-0.5, 0.5):
        x, y = a * span, floor(a * span) - 0.4
        heap, top = mound(4.4, hz + 1.9, water + 0.35 - y, int(hx) + (a > 0), *((7, 7), (4, 4), (2, 2))[step], sheet='mason_stone', tint=0.75)
        out.append(soak(heap.at(x, y), water))
        for i in range((22, 5, 0)[step]):
            u, z = g.uniform(1.2, 3.6) * g.choice((-1, 1)), g.uniform(-hz - 0.9, hz + 0.9)
            p, q, r = g.uniform(0.35, 0.7), g.uniform(0.2, 0.26), g.uniform(0.25, 0.4)
            out.append(soak(bar(-p, p, -q, q, -r, r, TONE * g.uniform(0.85, 1.05), u=(i * 0.7, 0.02)).move(M(Ry(g.uniform(0, 6.3)) @ Rx(g.normal(0, 0.3)) @ Rz(g.normal(0, 0.3)), x + u, y + top(u, z) + 0.12, z)), water))
    return total(out)


def beam(a, b, w, h, tone=1.0, ends=False):
    """Steel bar in a plane across z: w along z, h within the plane; rivets on the faces that look along z."""
    m, l = aim(a, b)
    out = []
    for z, s in ((w / 2, 1), (-w / 2, -1)):
        f = [(0, -h / 2, z), (l, -h / 2, z), (l, h / 2, z), (0, h / 2, z)]
        t = [(0, 0.0), (l / 2, 0.0), (l / 2, 0.125), (0, 0.125)]
        o = (0, 1, 2, 3) if s > 0 else (1, 0, 3, 2)
        out.append(quad(*(f[i] for i in o), S, uv=[t[i] for i in o], colour=tone))
    for y, s in ((h / 2, 1), (-h / 2, -1)):
        f = [(0, y, w / 2), (l, y, w / 2), (l, y, -w / 2), (0, y, -w / 2)]
        t = [(0, 0.82), (l / 2, 0.82), (l / 2, 0.82 + w / 2), (0, 0.82 + w / 2)]
        o = (0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)
        out.append(quad(*(f[i] for i in o), S, uv=[t[i] for i in o], colour=tone * (1.0 if s > 0 else 0.8)))
    if ends:
        out += [quad((l, -h / 2, w / 2), (l, -h / 2, -w / 2), (l, h / 2, -w / 2), (l, h / 2, w / 2), S, (0, 1.65), colour=tone), quad((0, -h / 2, -w / 2), (0, -h / 2, w / 2), (0, h / 2, w / 2), (0, h / 2, -w / 2), S, (0, 1.65), colour=tone)]
    return total(out).move(m)


def plate(x, y, z, a, b, s):
    """Gusset with its rivets."""
    f = [(x - a, y - b, z), (x + a, y - b, z), (x + a, y + b, z), (x - a, y + b, z)]
    t = [(0, 0.18), (a, 0.18), (a, 0.18 + b), (0, 0.18 + b)]
    o = (0, 1, 2, 3) if s > 0 else (1, 0, 3, 2)
    return quad(*(f[i] for i in o), S, uv=[t[i] for i in o])


def truss(l, hz, step, seed, torn=0.0, flat=False):
    """Superstructure from x = 0 to l, its road at y = 0. torn = share of the planks that are gone, flat = slopes at the ends of a whole bridge."""
    g, out = np.random.default_rng(seed), []
    n = max(2, round(l / 2.6))
    st, high = l / n, 1.75
    if step == 0:
        for i, x in enumerate(np.arange(0, l - 0.2, 0.3)):
            if g.random() >= torn:
                s = stick((x + 0.14, -0.06 + g.normal(0, 0.006), -hz), (g.normal(0, 0.012), 0, 1), 2 * hz, 0.275, 0.12, ('grey0', 'grey1', 'grey2', 'grey3', 'brown0')[int(g.integers(5))], i, True)
                out.append(s.keep(s.n[:, 0, 1] > -0.5 if not torn else np.ones(len(s), bool)).paint(g.uniform(0.62, 0.95)))
        if not torn:
            for z in (-1.55, -1.25, -0.95, 0.95, 1.25, 1.55):
                x = -g.uniform(0, 3)
                while x < l:
                    a, b = max(0, x), min(l, x + 4.2)
                    s = stick((a + 0.01, 0.012, z), (1, 0, 0), b - a - 0.02, 0.285, 0.05, ('grey1', 'brown0', 'grey3')[int(g.integers(3))], int(g.integers(99)), True)
                    out.append(s.keep(s.n[:, 0, 1] > -0.5).paint(g.uniform(0.7, 0.95)))
                    x += 4.2
    else:
        lo, k = wl.SPOT['grey1']
        m = max(1, round(l / (2.6 if step == 1 else 14)))
        for i in range(m):
            a, b = l * i / m, l * (i + 1) / m
            for y, o in ((0, (0, 1, 2, 3)), (-0.12, (3, 2, 1, 0))) if torn else ((0, (0, 1, 2, 3)),):
                f, t = [(a, y, hz), (b, y, hz), (b, y, -hz), (a, y, -hz)], [(0, lo), (0, lo + k), (hz * 0.8, lo + k), (hz * 0.8, lo)]
                out.append(quad(*(f[q] for q in o), 'mason_timber', uv=[t[q] for q in o], colour=0.7 + 0.08 * (i % 3)))
    for s in (1, -1):
        z = s * (hz - 0.3)
        for e in (1, -1):
            f = [(0, -1.40, z + e * 0.03), (l, -1.40, z + e * 0.03), (l, -0.16, z + e * 0.03), (0, -0.16, z + e * 0.03)]
            t = [(0, 0.155), (l / 2, 0.155), (l / 2, 0.77), (0, 0.77)]
            o = (0, 1, 2, 3) if e > 0 else (1, 0, 3, 2)
            out.append(quad(*(f[q] for q in o), S, uv=[t[q] for q in o], colour=0.9 if e == s else 0.6))
        if step < 2:
            out += [beam((0, y, z), (l, y, z), 0.40, 0.05, 1.0, True) for y in (-1.40, -0.16)]
        if step == 0:
            out += [box(i * st - 0.03 if i else 0, i * st + 0.03, -1.36, -0.18, *sorted((z + s * 0.03, z + s * 0.19)), S, (0, 1.65), skip='yYz' if s > 0 else 'yYZ') for i in range(n + 1)]
        z = s * (hz + 0.05)
        x0, x1 = (st, l - st) if flat else (st * 0.5, l - st * 0.4)
        out.append(beam((x0, high, z), (x1, high, z), 0.26, 0.24, 1.0, True))
        for i in range(n + 1):
            x = i * st
            if 0 < i < n and step < 2:
                out.append(beam((x, -0.9, z), (x, high, z), 0.12, 0.17, 0.95, False))
            if i < n:
                a, b = ((x, -0.4 if i % 2 == 0 else high, z), (x + st, high if i % 2 == 0 else -0.4, z))
                if step < 2:
                    out.append(beam(a, b, 0.11, 0.20, 0.95, False))
                else:
                    d = np.array([b[1] - a[1], -st, 0]) / math.hypot(st, b[1] - a[1]) * 0.13
                    f = [np.array(a) + d, np.array(b) + d, np.array(b) - d, np.array(a) - d]
                    f = f if b[1] - a[1] > -99 else f[::-1]
                    out += [quad(*f, S, (0, 0.02)), quad(*f[::-1], S, (0, 0.02))]
            if step == 0 and 0 < i < n:
                out += [plate(x, y, z + e * 0.068, 0.34, 0.24, e) for y in (high - 0.16, -0.36) for e in (1, -1) if (y > 0) == (i % 2 == 1)]
        if step == 0:
            out += [beam((0, y, s * (hz - 0.12)), (l, y, s * (hz - 0.12)), 0.05, 0.05, 0.9, True) for y in (0.55, 1.0)]
            out += [beam((i * st, 0, s * (hz - 0.12)), (i * st, 1.02, s * (hz - 0.12)), 0.05, 0.06, 0.9, False) for i in range(n + 1)]
    if step == 0:
        for i in range(n + 1):
            x = min(l - 0.08, max(0.08, i * st))
            out.append(box(x - 0.07, x + 0.07, -1.05, -0.14, -hz + 0.3, hz - 0.3, S, (0, 0.9), skip='zZY', colour=0.7))
    return total(out)


def legs(hx, hz, water, step):
    out, n = [], (14, 8, 4)[step]
    for q in (-1, -0.36, 0.36, 1):
        x = q * hx
        out.append(box(x - 0.75, x + 0.75, -0.92, -0.32, -hz - 0.25, hz + 0.25, K, (q, 0.1), colour=0.95))
        if abs(q) == 1:
            out.append(soak(box(x + q * 1.1 - 1.3, x + q * 1.1 + 1.3, LOW, -0.4, -hz - 0.3, hz + 0.3, K, (q, 0.4), skip='y', colour=0.95), water))
            if step == 0:
                out += [box(x + q * 1.6 - 0.8, x + q * 1.6 + 0.8, -0.4, TOP - 0.02, *sorted((s * (hz + 0.02), s * (hz + 0.3))), K, (q, 0.2), skip='y') for s in (1, -1)]
            continue
        for s in (-1, 1):
            a = [2 * math.pi * i / n for i in range(n + 1)]
            ys = (LOW, water - 0.1, water + 0.7, -0.92) if step == 0 else (LOW, water + 0.5, -0.92)
            P = [[(x + math.cos(t) * r, y, s * hz * 0.55 - math.sin(t) * r) for y in ys for r in (0.75 - 0.13 * (y - LOW) / (-0.92 - LOW),)] for t in a]
            c = grid(P, K, lambda i, j: (a[i] * 0.7, ys[j]), 0.95)
            out.append(soak(c if c.n[0, 0] @ (c.p[0].mean(0) - (x, c.p[0, :, 1].mean(), s * hz * 0.55)) > 0 else Soup(*(getattr(c, q_)[:, ::-1] * (-1 if q_ == 'n' else 1) for q_ in 'pntcg'), c.s), water))
        if step == 0:
            out.append(soak(box(x - 0.28, x + 0.28, water + 0.55, water + 1.05, -hz * 0.55, hz * 0.55, K, (q, 0.3), skip='zZ', colour=0.9), water))
    return total(out)


def steel(hx, hz, water, step):
    L = hx + 2.5
    return total([truss(2 * L, hz, step, 7, flat=True).at(-L, TOP), legs(hx, hz, water, step)])


def steelfall(hx, hz, water, step):
    L, p, low = hx + 2.5, 0.36 * hx, bed(hx)
    floor = lambda x: low(x) + 1.7
    out = [legs(hx, hz, water, step)]
    for i, (a, b, roll) in enumerate((((-L, TOP - 0.06, 0.2), (-p - 3.4, floor(p + 3.4), 0.6), 0.05), ((-p + 0.9, 0.5, -0.3), (0.6, floor(0), 0.4), -0.16), ((p + 0.2, 0.6, 0.3), (1.9, floor(0) + 0.2, -0.6), 0.22), ((L, TOP - 0.06, -0.2), (p + 2.6, floor(p + 2.6), 0.5), -0.10))):
        m, l = aim(a, b, roll)
        out.append(soak(truss(l, hz * (1 if i in (0, 3) else 0.97), step, 20 + i, torn=0.2).move(m), water - 0.4))
    return total(out)


def build():
    out = {}
    for k, (look, (hx, _, hz), water) in enumerate(KINDS):
        for name, make in ((f'v{k}', (stone, steel)[look]), (f'v{k}x', (stonefall, steelfall)[look])):
            out[name] = tuple(make(hx, hz, water, i) for i in range(3))
    return out


if __name__ == '__main__':
    v = build()
    for n, l in v.items():
        print(f'bridge {n:5}', ' / '.join(str(len(s)) for s in l), 'y', round(float(l[0].p[..., 1].min()), 2), round(float(l[0].p[..., 1].max()), 2))
    print('size:', json.dumps([k[1] for k in KINDS]))
    if '--look' in sys.argv:
        import view
        look = hf.RAW.parent / 'look'
        view.draw_all([(look / f'bridge_{n}_{i}.jpg', v[n][i].at(0, 6.2), eye, (0, 3.6, 0), {'size': (1300, 640), 'fov': 50}) for n in ('v0', 'v2x', 'v1', 'v1x') for i, eye in ((0, (-17, 9, 26)), (1, (-17, 9, 26)), (2, (-17, 9, 26)))] + [(look / 'bridge_road0.jpg', v['v0'][0].at(0, 6.2), (-24, 10, 1.2), (0, 7, 0), {'size': (1300, 640), 'fov': 60}), (look / 'bridge_road1.jpg', v['v1'][0].at(0, 6.2), (-24, 10, 1.2), (0, 7, 0), {'size': (1300, 640), 'fov': 60})])
    else:
        wl.finish('bridge', v)
